-- ============================================================================
-- BDP 2023-2026 Portal — Skema Database Supabase
-- Jalankan file ini di Supabase Dashboard -> SQL Editor pada proyek:
--   https://bsfiluespnzvrsdzkipj.supabase.co
-- Setelah itu jalankan `supabase/seed.sql` untuk mengisi 4 artikel awal & katalog 99 aset.
-- Idempoten: aman dijalankan ulang.
-- ============================================================================

create extension if not exists pgcrypto;

-- Konstanta email admin utama (dapat ditambah admin lain lewat halaman Data User).
create or replace function public.primary_admin_email()
returns text
language sql
immutable
as $$
  select 'servindo342@gmail.com';
$$;

-- ============================================================================
-- 1. PROFILES (Data User — terhubung ke auth.users)
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  avatar_url text not null default '',
  role text not null default 'user' check (role in ('admin', 'user')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  last_sign_in_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_email_lower_idx on public.profiles (lower(email));
create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_last_sign_in_idx on public.profiles (last_sign_in_at desc nulls last);

-- Sinkronisasi otomatis saat user baru dibuat / login lewat Supabase Auth (termasuk Google OAuth).
create or replace function public.sync_profile_from_auth()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, role, last_sign_in_at, created_at, updated_at)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture', ''),
    case when lower(coalesce(new.email, '')) = public.primary_admin_email() then 'admin' else 'user' end,
    coalesce(new.last_sign_in_at, now()),
    coalesce(new.created_at, now()),
    now()
  )
  on conflict (id) do update set
    email = excluded.email,
    full_name = case when excluded.full_name <> '' then excluded.full_name else public.profiles.full_name end,
    avatar_url = case when excluded.avatar_url <> '' then excluded.avatar_url else public.profiles.avatar_url end,
    role = case when lower(excluded.email) = public.primary_admin_email() then 'admin' else public.profiles.role end,
    last_sign_in_at = coalesce(new.last_sign_in_at, public.profiles.last_sign_in_at),
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_sync_profile on auth.users;
create trigger on_auth_user_sync_profile
after insert or update of last_sign_in_at, email, raw_user_meta_data on auth.users
for each row execute function public.sync_profile_from_auth();

-- Backfill user yang sudah pernah login sebelum migrasi.
insert into public.profiles (id, email, full_name, avatar_url, role, last_sign_in_at, created_at, updated_at)
select
  u.id,
  coalesce(u.email, ''),
  coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', ''),
  coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture', ''),
  case when lower(coalesce(u.email, '')) = public.primary_admin_email() then 'admin' else 'user' end,
  u.last_sign_in_at,
  coalesce(u.created_at, now()),
  now()
from auth.users u
on conflict (id) do update set
  role = case when lower(public.profiles.email) = public.primary_admin_email() then 'admin' else public.profiles.role end;

-- Helper cek admin berdasarkan JWT Supabase (dipakai oleh RLS).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    lower(coalesce(auth.jwt() ->> 'email', '')) = public.primary_admin_email()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin' and p.status = 'active'
    ),
    false
  );
$$;

-- ============================================================================
-- 2. SITE SETTINGS (musik latar, kustomisasi modal AI, branding)
-- ============================================================================
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 3. ASSET CATALOG & OVERRIDES (katalog judul/letak semua gambar + penggantian oleh admin)
-- ============================================================================
create table if not exists public.asset_catalog (
  slot_key text primary key,
  page text not null,
  page_label text not null,
  section text not null,
  title text not null,
  kind text not null default 'image' check (kind in ('image', 'video', 'audio', 'favicon')),
  default_url text not null,
  alt text not null default ''
);
create index if not exists asset_catalog_page_idx on public.asset_catalog (page);

create table if not exists public.asset_overrides (
  slot_key text primary key,
  page text not null default '',
  section text not null default '',
  title text not null default '',
  default_url text not null default '',
  url text not null,
  alt text not null default '',
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 4. ARTICLES & REVISIONS (mendukung blok bawaan & HTML editor WYSIWYG ala Word)
-- ============================================================================
create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  short_title text not null default '',
  excerpt text not null default '',
  category text not null default 'Umum',
  tags text[] not null default '{}',
  author_name text not null default 'Admin BDP',
  author_id uuid references auth.users (id) on delete set null,
  thumbnail_url text not null default '',
  thumbnail_alt text not null default '',
  thumbnail_credit text not null default '',
  read_minutes integer not null default 3 check (read_minutes > 0),
  content_format text not null default 'html' check (content_format in ('html', 'blocks')),
  content_html text not null default '',
  content_blocks jsonb not null default '[]'::jsonb,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  is_featured boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists articles_status_published_idx on public.articles (status, published_at desc nulls last);
create index if not exists articles_category_idx on public.articles (category);
create index if not exists articles_author_idx on public.articles (author_id);

create table if not exists public.article_revisions (
  id uuid primary key default gen_random_uuid(),
  article_id uuid references public.articles (id) on delete cascade,
  editor_id uuid references auth.users (id) on delete set null,
  title text not null default '',
  content_html text not null default '',
  content_blocks jsonb not null default '[]'::jsonb,
  snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists article_revisions_article_idx on public.article_revisions (article_id, created_at desc);

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.site_settings enable row level security;
alter table public.asset_catalog enable row level security;
alter table public.asset_overrides enable row level security;
alter table public.articles enable row level security;
alter table public.article_revisions enable row level security;

-- Profiles: publik tidak bisa membaca daftar email user; pemilik & admin dapat membaca.
drop policy if exists "profiles_select_self_or_admin" on public.profiles;
create policy "profiles_select_self_or_admin" on public.profiles
for select to authenticated
using (auth.uid() = id or public.is_admin());

drop policy if exists "profiles_insert_self_or_admin" on public.profiles;
create policy "profiles_insert_self_or_admin" on public.profiles
for insert to authenticated
with check (auth.uid() = id or public.is_admin());

drop policy if exists "profiles_update_self_or_admin" on public.profiles;
create policy "profiles_update_self_or_admin" on public.profiles
for update to authenticated
using (auth.uid() = id or public.is_admin())
with check (
  (auth.uid() = id and lower(email) = public.primary_admin_email())
  or public.is_admin()
  or (auth.uid() = id and role = (select p.role from public.profiles p where p.id = auth.uid()))
);

-- Site settings: dapat dibaca publik (anon & authenticated), ditulis hanya admin.
drop policy if exists "site_settings_public_read" on public.site_settings;
create policy "site_settings_public_read" on public.site_settings
for select to anon, authenticated using (true);

drop policy if exists "site_settings_admin_write" on public.site_settings;
create policy "site_settings_admin_write" on public.site_settings
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Asset catalog & overrides: baca publik, tulis admin.
drop policy if exists "asset_catalog_public_read" on public.asset_catalog;
create policy "asset_catalog_public_read" on public.asset_catalog
for select to anon, authenticated using (true);

drop policy if exists "asset_catalog_admin_write" on public.asset_catalog;
create policy "asset_catalog_admin_write" on public.asset_catalog
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "asset_overrides_public_read" on public.asset_overrides;
create policy "asset_overrides_public_read" on public.asset_overrides
for select to anon, authenticated using (true);

drop policy if exists "asset_overrides_admin_write" on public.asset_overrides;
create policy "asset_overrides_admin_write" on public.asset_overrides
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Articles: publik hanya membaca status published; admin dapat membaca/menulis semua.
drop policy if exists "articles_public_read_published" on public.articles;
create policy "articles_public_read_published" on public.articles
for select to anon, authenticated
using (status = 'published' or public.is_admin());

drop policy if exists "articles_admin_insert" on public.articles;
create policy "articles_admin_insert" on public.articles
for insert to authenticated with check (public.is_admin());

drop policy if exists "articles_admin_update" on public.articles;
create policy "articles_admin_update" on public.articles
for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "articles_admin_delete" on public.articles;
create policy "articles_admin_delete" on public.articles
for delete to authenticated using (public.is_admin());

drop policy if exists "article_revisions_admin_all" on public.article_revisions;
create policy "article_revisions_admin_all" on public.article_revisions
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ============================================================================
-- 6. SUPABASE STORAGE — bucket publik `article-media` untuk thumbnail/gambar/audio
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'article-media',
  'article-media',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'audio/mpeg', 'audio/ogg', 'audio/wav']
)
on conflict (id) do update set public = true;

drop policy if exists "article_media_public_read" on storage.objects;
create policy "article_media_public_read" on storage.objects
for select to anon, authenticated using (bucket_id = 'article-media');

drop policy if exists "article_media_admin_insert" on storage.objects;
create policy "article_media_admin_insert" on storage.objects
for insert to authenticated with check (bucket_id = 'article-media' and public.is_admin());

drop policy if exists "article_media_admin_update" on storage.objects;
create policy "article_media_admin_update" on storage.objects
for update to authenticated using (bucket_id = 'article-media' and public.is_admin());

drop policy if exists "article_media_admin_delete" on storage.objects;
create policy "article_media_admin_delete" on storage.objects
for delete to authenticated using (bucket_id = 'article-media' and public.is_admin());

-- ============================================================================
-- Selesai. Lanjutkan dengan menjalankan `supabase/seed.sql`.
-- ============================================================================
