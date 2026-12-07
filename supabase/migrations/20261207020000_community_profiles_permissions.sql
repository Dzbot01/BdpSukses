-- ============================================================================
-- BDP 2023-2026 Portal — Profil Pengguna, Izin per User, Kontribusi (QRIS),
-- Room Chat (PIN privat, hapus histori saat bubar), Sorotan (1 per user),
-- serta bucket storage `user-media`.
-- Jalankan setelah 20261206010000_grants_and_profile_rls_hardening.sql.
-- Idempoten: aman dijalankan ulang.
-- ============================================================================

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. PROFILES — biodata, tautan tambahan & izin per pengguna
-- ============================================================================
alter table public.profiles
  add column if not exists headline text not null default '',
  add column if not exists bio text not null default '',
  add column if not exists occupation text not null default '',
  add column if not exists banner_url text not null default '',
  add column if not exists links jsonb not null default '[]'::jsonb,
  add column if not exists profile_customized boolean not null default false,
  add column if not exists can_write boolean not null default false,
  add column if not exists can_edit boolean not null default false,
  add column if not exists can_upload boolean not null default false,
  add column if not exists permissions_updated_at timestamptz,
  add column if not exists permissions_updated_by uuid references auth.users (id) on delete set null;

-- Bersihkan & batasi daftar tautan profil (maks. 12 tautan http/https/mailto).
create or replace function public.sanitize_profile_links(raw jsonb)
returns jsonb
language plpgsql
immutable
as $$
declare
  item jsonb;
  out jsonb := '[]'::jsonb;
  lbl text;
  href text;
begin
  if raw is null or jsonb_typeof(raw) <> 'array' then
    return '[]'::jsonb;
  end if;
  for item in select value from jsonb_array_elements(raw) loop
    if jsonb_array_length(out) >= 12 then
      exit;
    end if;
    if jsonb_typeof(item) <> 'object' then
      continue;
    end if;
    lbl := left(trim(coalesce(item ->> 'label', '')), 80);
    href := left(trim(coalesce(item ->> 'url', '')), 500);
    if lbl = '' or href !~* '^https?://[^\s]+$' then
      continue;
    end if;
    out := out || jsonb_build_array(jsonb_build_object(
      'id', left(coalesce(nullif(item ->> 'id', ''), md5(href || lbl)), 64),
      'label', lbl,
      'url', href
    ));
  end loop;
  return out;
end;
$$;

revoke all on function public.sanitize_profile_links(jsonb) from public, anon, authenticated;

-- Saat login Google berikutnya, jangan timpa nama/foto yang sudah disunting user di halaman Profil.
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
    full_name = case
      when public.profiles.profile_customized then public.profiles.full_name
      when excluded.full_name <> '' then excluded.full_name
      else public.profiles.full_name
    end,
    avatar_url = case
      when public.profiles.profile_customized then public.profiles.avatar_url
      when excluded.avatar_url <> '' then excluded.avatar_url
      else public.profiles.avatar_url
    end,
    role = case when lower(excluded.email) = public.primary_admin_email() then 'admin' else public.profiles.role end,
    last_sign_in_at = coalesce(new.last_sign_in_at, public.profiles.last_sign_in_at),
    updated_at = now();
  return new;
end;
$$;

revoke all on function public.sync_profile_from_auth() from public, anon, authenticated, service_role;

-- Helper izin (SECURITY DEFINER agar dapat dipakai lintas tabel tanpa membuka RLS profiles).
create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    auth.uid() is not null and (
      lower(coalesce(auth.jwt() ->> 'email', '')) = public.primary_admin_email()
      or exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'active')
    ),
    false
  );
$$;

create or replace function public.can_user_write(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.is_admin()
    or (uid is not null and uid = auth.uid() and exists (
      select 1 from public.profiles p where p.id = uid and p.status = 'active' and p.can_write
    )),
    false
  );
$$;

create or replace function public.can_user_edit(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.is_admin()
    or (uid is not null and uid = auth.uid() and exists (
      select 1 from public.profiles p where p.id = uid and p.status = 'active' and p.can_edit
    )),
    false
  );
$$;

create or replace function public.can_user_upload(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.is_admin()
    or (uid is not null and uid = auth.uid() and exists (
      select 1 from public.profiles p where p.id = uid and p.status = 'active' and p.can_upload
    )),
    false
  );
$$;

create or replace function public.has_any_permission(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.is_admin()
    or (uid is not null and uid = auth.uid() and exists (
      select 1 from public.profiles p
      where p.id = uid and p.status = 'active' and (p.can_write or p.can_edit or p.can_upload)
    )),
    false
  );
$$;

grant execute on function public.is_active_user() to anon, authenticated, service_role;
grant execute on function public.can_user_write(uuid) to anon, authenticated, service_role;
grant execute on function public.can_user_edit(uuid) to anon, authenticated, service_role;
grant execute on function public.can_user_upload(uuid) to anon, authenticated, service_role;
grant execute on function public.has_any_permission(uuid) to anon, authenticated, service_role;

-- Pelindung profil: non-admin TIDAK dapat mengubah role, status, email, maupun izinnya sendiri
-- (bahkan bila memanggil PostgREST /rest/v1/profiles secara langsung di luar Worker).
create or replace function public.protect_primary_admin_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if lower(coalesce(old.email, '')) = public.primary_admin_email() then
    if new.role <> 'admin'
       or new.status <> 'active'
       or lower(coalesce(new.email, '')) <> public.primary_admin_email() then
      raise exception 'Admin utama (%) tidak dapat diturunkan, disuspend, atau diubah emailnya.', public.primary_admin_email();
    end if;
  end if;

  if not public.is_admin() and auth.uid() = old.id then
    new.email := old.email;
    new.role := old.role;
    new.status := old.status;
    new.can_write := old.can_write;
    new.can_edit := old.can_edit;
    new.can_upload := old.can_upload;
    new.permissions_updated_at := old.permissions_updated_at;
    new.permissions_updated_by := old.permissions_updated_by;
  elsif public.is_admin() and (
    new.can_write is distinct from old.can_write
    or new.can_edit is distinct from old.can_edit
    or new.can_upload is distinct from old.can_upload
  ) then
    new.permissions_updated_at := now();
    new.permissions_updated_by := auth.uid();
  end if;

  new.full_name := left(trim(coalesce(new.full_name, '')), 120);
  new.headline := left(trim(coalesce(new.headline, '')), 160);
  new.bio := left(coalesce(new.bio, ''), 2000);
  new.occupation := left(trim(coalesce(new.occupation, '')), 120);
  new.links := public.sanitize_profile_links(new.links);

  if auth.uid() = old.id and (
    new.full_name is distinct from old.full_name
    or new.avatar_url is distinct from old.avatar_url
    or new.banner_url is distinct from old.banner_url
    or new.headline is distinct from old.headline
    or new.bio is distinct from old.bio
    or new.occupation is distinct from old.occupation
    or new.links is distinct from old.links
  ) then
    new.profile_customized := true;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.protect_primary_admin_profile() from public, anon, authenticated, service_role;

drop trigger if exists on_profile_protect_primary_admin on public.profiles;
create trigger on_profile_protect_primary_admin
before update on public.profiles
for each row execute function public.protect_primary_admin_profile();

-- Tampilan profil publik (tanpa email, role, status, dan izin) untuk kartu anggota/chat/sorotan.
create or replace view public.public_profiles as
select
  p.id,
  p.full_name,
  p.avatar_url,
  p.headline,
  p.bio,
  p.occupation,
  p.banner_url,
  p.links,
  p.updated_at
from public.profiles p
where p.status = 'active';

revoke all on public.public_profiles from public, anon, authenticated;
grant select on public.public_profiles to anon, authenticated, service_role;

-- ============================================================================
-- 2. KONTRIBUSI — opini domain (.com Rp3.111 / my.id bebas) + QRIS, proses → sukses
-- ============================================================================
create table if not exists public.contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  donor_name text not null check (char_length(trim(donor_name)) between 1 and 120),
  domain_choice text not null check (domain_choice in ('com', 'myid')),
  amount integer not null check (
    (domain_choice = 'com' and amount = 3111)
    or (domain_choice = 'myid' and amount between 1 and 100000000)
  ),
  note text not null default '',
  status text not null default 'proses' check (status in ('proses', 'sukses')),
  confirmed_at timestamptz,
  confirmed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contributions_user_idx on public.contributions (user_id, created_at desc);
create index if not exists contributions_status_idx on public.contributions (status, created_at desc);

create or replace function public.guard_contribution_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.domain_choice = 'com' then
      new.amount := 3111;
    end if;
    new.note := left(coalesce(new.note, ''), 500);
    -- Kontributor selalu masuk sebagai 'proses'; hanya admin yang boleh menandai 'sukses'.
    if not public.is_admin() then
      new.user_id := auth.uid();
      new.status := 'proses';
    end if;
    if new.status = 'sukses' then
      new.confirmed_at := now();
      new.confirmed_by := auth.uid();
    else
      new.confirmed_at := null;
      new.confirmed_by := null;
    end if;
  elsif tg_op = 'UPDATE' then
    -- Non-admin ditolak oleh RLS contributions_admin_update (0 baris) & requireAdmin di Worker (HTTP 403).
    new.user_id := old.user_id;
    new.donor_name := old.donor_name;
    new.domain_choice := old.domain_choice;
    new.amount := old.amount;
    new.note := old.note;
    if new.status = 'sukses' and old.status is distinct from 'sukses' then
      new.confirmed_at := now();
      new.confirmed_by := auth.uid();
    elsif new.status = 'proses' then
      new.confirmed_at := null;
      new.confirmed_by := null;
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.guard_contribution_write() from public, anon, authenticated, service_role;

drop trigger if exists on_contribution_guard on public.contributions;
create trigger on_contribution_guard
before insert or update on public.contributions
for each row execute function public.guard_contribution_write();

alter table public.contributions enable row level security;

drop policy if exists "contributions_select_owner_or_admin" on public.contributions;
create policy "contributions_select_owner_or_admin" on public.contributions
for select to authenticated
using (auth.uid() = user_id or public.is_admin());

drop policy if exists "contributions_insert_permitted" on public.contributions;
create policy "contributions_insert_permitted" on public.contributions
for insert to authenticated
with check (auth.uid() = user_id and public.has_any_permission(auth.uid()) and status = 'proses');

drop policy if exists "contributions_admin_update" on public.contributions;
create policy "contributions_admin_update" on public.contributions
for update to authenticated
using (public.is_admin()) with check (public.is_admin());

drop policy if exists "contributions_admin_delete" on public.contributions;
create policy "contributions_admin_delete" on public.contributions
for delete to authenticated using (public.is_admin());

-- Papan apresiasi donatur sukses (tanpa nominal & user_id demi privasi).
create or replace view public.contribution_wall as
select
  c.donor_name,
  c.domain_choice,
  coalesce(c.confirmed_at, c.updated_at) as confirmed_at
from public.contributions c
where c.status = 'sukses'
order by coalesce(c.confirmed_at, c.updated_at) desc;

revoke all on public.contribution_wall from public, anon, authenticated;
grant select on public.contribution_wall to anon, authenticated, service_role;

-- ============================================================================
-- 3. ROOM CHAT — publik / privat (PIN 6 digit bcrypt), hapus histori saat ditutup
-- ============================================================================
create table if not exists public.chat_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  creator_id uuid not null references public.profiles (id) on delete cascade,
  max_members integer not null default 20 check (max_members between 2 and 100),
  is_private boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists chat_rooms_created_idx on public.chat_rooms (created_at desc);
create index if not exists chat_rooms_creator_idx on public.chat_rooms (creator_id);

-- Hash PIN dipisah ke tabel tanpa grant API agar tidak pernah terbaca lewat PostgREST.
create table if not exists public.chat_room_secrets (
  room_id uuid primary key references public.chat_rooms (id) on delete cascade,
  pin_hash text not null
);

create table if not exists public.room_members (
  room_id uuid not null references public.chat_rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create index if not exists room_members_user_idx on public.room_members (user_id);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.chat_rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_room_idx on public.chat_messages (room_id, created_at asc);

alter table public.chat_rooms enable row level security;
alter table public.chat_room_secrets enable row level security;
alter table public.room_members enable row level security;
alter table public.chat_messages enable row level security;

drop policy if exists "chat_rooms_public_read" on public.chat_rooms;
create policy "chat_rooms_public_read" on public.chat_rooms
for select to anon, authenticated using (true);

-- Tidak ada policy pada chat_room_secrets: hanya fungsi SECURITY DEFINER di bawah yang dapat mengaksesnya.

drop policy if exists "room_members_public_read" on public.room_members;
create policy "room_members_public_read" on public.room_members
for select to anon, authenticated using (true);

drop policy if exists "chat_messages_member_read" on public.chat_messages;
create policy "chat_messages_member_read" on public.chat_messages
for select to authenticated
using (
  public.is_admin()
  or exists (
    select 1 from public.room_members m
    where m.room_id = chat_messages.room_id and m.user_id = auth.uid()
  )
);

drop policy if exists "chat_messages_member_insert" on public.chat_messages;
create policy "chat_messages_member_insert" on public.chat_messages
for insert to authenticated
with check (
  auth.uid() = user_id
  and public.is_active_user()
  and exists (
    select 1 from public.room_members m
    where m.room_id = chat_messages.room_id and m.user_id = auth.uid()
  )
);

drop policy if exists "chat_messages_author_delete" on public.chat_messages;
create policy "chat_messages_author_delete" on public.chat_messages
for delete to authenticated
using (public.is_admin() or auth.uid() = user_id);

create or replace function public.create_chat_room(
  p_name text,
  p_max_members integer default 20,
  p_is_private boolean default false,
  p_pin text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_max integer := coalesce(p_max_members, 20);
  v_room_id uuid;
  v_active_count integer;
begin
  if not public.is_active_user() then
    raise exception 'Silakan masuk dengan akun aktif untuk membuat room.' using errcode = '42501';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'Nama room wajib 1–80 karakter.' using errcode = '22023';
  end if;
  if v_max < 2 or v_max > 100 then
    raise exception 'Maksimal anggota room harus antara 2 hingga 100 user.' using errcode = '22023';
  end if;
  if coalesce(p_is_private, false) and coalesce(p_pin, '') !~ '^[0-9]{6}$' then
    raise exception 'Room privat wajib memiliki PIN tepat 6 digit angka.' using errcode = '22023';
  end if;

  select count(*) into v_active_count from public.chat_rooms where creator_id = auth.uid();
  if v_active_count >= 5 then
    raise exception 'Maksimal 5 room aktif per pengguna. Tutup room lama Anda terlebih dahulu.' using errcode = '22023';
  end if;

  insert into public.chat_rooms (name, creator_id, max_members, is_private)
  values (v_name, auth.uid(), v_max, coalesce(p_is_private, false))
  returning id into v_room_id;

  if coalesce(p_is_private, false) then
    insert into public.chat_room_secrets (room_id, pin_hash)
    values (v_room_id, crypt(p_pin, gen_salt('bf')));
  end if;

  insert into public.room_members (room_id, user_id) values (v_room_id, auth.uid());
  return v_room_id;
end;
$$;

create or replace function public.join_chat_room(p_room_id uuid, p_pin text default '')
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_room public.chat_rooms%rowtype;
  v_count integer;
  v_already boolean;
begin
  if not public.is_active_user() then
    raise exception 'Silakan masuk dengan akun aktif untuk bergabung ke room.' using errcode = '42501';
  end if;

  -- Kunci baris room agar pengecekan kapasitas atomik saat banyak user join bersamaan.
  select * into v_room from public.chat_rooms where id = p_room_id for update;
  if not found then
    raise exception 'Room tidak ditemukan atau sudah ditutup.' using errcode = 'P0002';
  end if;

  select exists (
    select 1 from public.room_members where room_id = p_room_id and user_id = auth.uid()
  ) into v_already;

  if v_already then
    return jsonb_build_object('joined', true, 'alreadyMember', true, 'roomId', p_room_id);
  end if;

  if v_room.is_private then
    if coalesce(p_pin, '') !~ '^[0-9]{6}$' then
      raise exception 'Masukkan PIN 6 digit angka untuk room privat ini.' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.chat_room_secrets s
      where s.room_id = p_room_id and s.pin_hash = crypt(p_pin, s.pin_hash)
    ) then
      raise exception 'PIN room salah. Periksa kembali 6 digit PIN Anda.' using errcode = '28P01';
    end if;
  end if;

  select count(*) into v_count from public.room_members where room_id = p_room_id;
  if v_count >= v_room.max_members then
    raise exception 'Room sudah penuh (% / % anggota).', v_count, v_room.max_members using errcode = '22023';
  end if;

  insert into public.room_members (room_id, user_id) values (p_room_id, auth.uid());
  return jsonb_build_object('joined', true, 'alreadyMember', false, 'roomId', p_room_id);
end;
$$;

create or replace function public.leave_chat_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_creator uuid;
begin
  if auth.uid() is null then
    raise exception 'Silakan masuk terlebih dahulu.' using errcode = '42501';
  end if;
  select creator_id into v_creator from public.chat_rooms where id = p_room_id;
  if v_creator = auth.uid() then
    raise exception 'Pembuat room tidak dapat sekadar keluar. Gunakan "Tutup Room" untuk membubarkan room & menghapus histori chat.' using errcode = '22023';
  end if;
  delete from public.room_members where room_id = p_room_id and user_id = auth.uid();
end;
$$;

-- Menutup / membubarkan room: menghapus room -> CASCADE menghapus seluruh pesan, anggota & PIN.
create or replace function public.close_chat_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer;
begin
  if auth.uid() is null then
    raise exception 'Silakan masuk terlebih dahulu.' using errcode = '42501';
  end if;
  delete from public.chat_rooms r
  where r.id = p_room_id and (r.creator_id = auth.uid() or public.is_admin());
  get diagnostics v_deleted = row_count;
  if v_deleted = 0 then
    raise exception 'Hanya pembuat room atau admin yang dapat menutup room ini.' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.create_chat_room(text, integer, boolean, text) from public, anon;
revoke all on function public.join_chat_room(uuid, text) from public, anon;
revoke all on function public.leave_chat_room(uuid) from public, anon;
revoke all on function public.close_chat_room(uuid) from public, anon;
grant execute on function public.create_chat_room(text, integer, boolean, text) to authenticated, service_role;
grant execute on function public.join_chat_room(uuid, text) to authenticated, service_role;
grant execute on function public.leave_chat_room(uuid) to authenticated, service_role;
grant execute on function public.close_chat_room(uuid) to authenticated, service_role;

-- ============================================================================
-- 4. SOROTAN — maksimal 1 per user (video / gambar / utasan thread)
-- ============================================================================
create table if not exists public.highlights (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('video', 'image', 'thread')),
  title text not null default '',
  body text not null default '',
  media_url text not null default '',
  thread_items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint highlights_has_content check (
    (kind in ('image', 'video') and media_url ~* '^(https?://[^\s]+|/[^/\s][^\s]*)$')
    or (kind = 'thread' and (char_length(trim(body)) > 0 or jsonb_array_length(thread_items) > 0))
  )
);

create index if not exists highlights_updated_idx on public.highlights (updated_at desc);

create or replace function public.guard_highlight_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if not public.can_user_write(auth.uid()) then
      raise exception 'Anda memerlukan izin menulis dari admin untuk membuat Sorotan.' using errcode = '42501';
    end if;
    new.user_id := auth.uid();
  elsif tg_op = 'UPDATE' then
    if not public.is_admin() and not (public.can_user_write(auth.uid()) or public.can_user_edit(auth.uid())) then
      raise exception 'Anda memerlukan izin menulis/mengedit untuk mengubah Sorotan.' using errcode = '42501';
    end if;
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  end if;

  if new.media_url <> '' and new.media_url !~* '^(https?://[^\s]+|/[^/\s][^\s]*)$' then
    raise exception 'URL media tidak valid.' using errcode = '22023';
  end if;
  new.title := left(trim(coalesce(new.title, '')), 160);
  new.body := left(coalesce(new.body, ''), 8000);
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.guard_highlight_write() from public, anon, authenticated, service_role;

drop trigger if exists on_highlight_guard on public.highlights;
create trigger on_highlight_guard
before insert or update on public.highlights
for each row execute function public.guard_highlight_write();

alter table public.highlights enable row level security;

drop policy if exists "highlights_public_read" on public.highlights;
create policy "highlights_public_read" on public.highlights
for select to anon, authenticated using (true);

drop policy if exists "highlights_writer_insert" on public.highlights;
create policy "highlights_writer_insert" on public.highlights
for insert to authenticated
with check (auth.uid() = user_id and public.can_user_write(auth.uid()));

drop policy if exists "highlights_owner_update" on public.highlights;
create policy "highlights_owner_update" on public.highlights
for update to authenticated
using (
  public.is_admin()
  or (auth.uid() = user_id and (public.can_user_write(auth.uid()) or public.can_user_edit(auth.uid())))
)
with check (
  public.is_admin()
  or (auth.uid() = user_id and (public.can_user_write(auth.uid()) or public.can_user_edit(auth.uid())))
);

drop policy if exists "highlights_owner_delete" on public.highlights;
create policy "highlights_owner_delete" on public.highlights
for delete to authenticated
using (public.is_admin() or auth.uid() = user_id);

-- ============================================================================
-- 5. ARTIKEL — buka akses tulis/edit untuk user dengan izin menulis / mengedit
-- ============================================================================
create or replace function public.guard_article_ownership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    if tg_op = 'INSERT' then
      if not public.can_user_write(auth.uid()) then
        raise exception 'Anda memerlukan izin menulis untuk membuat artikel.' using errcode = '42501';
      end if;
      new.author_id := auth.uid();
      new.is_featured := false;
      new.author_name := coalesce(nullif((select full_name from public.profiles where id = auth.uid()), ''), new.author_name);
    elsif tg_op = 'UPDATE' then
      if old.author_id is null or old.author_id <> auth.uid() then
        raise exception 'Anda hanya dapat mengedit artikel milik Anda sendiri.' using errcode = '42501';
      end if;
      if not (public.can_user_edit(auth.uid()) or public.can_user_write(auth.uid())) then
        raise exception 'Anda memerlukan izin mengedit untuk mengubah artikel.' using errcode = '42501';
      end if;
      new.author_id := old.author_id;
      new.is_featured := old.is_featured;
    elsif tg_op = 'DELETE' then
      if old.author_id is null or old.author_id <> auth.uid() or not public.can_user_write(auth.uid()) then
        raise exception 'Anda tidak memiliki izin menghapus artikel ini.' using errcode = '42501';
      end if;
    end if;
  end if;
  if tg_op <> 'DELETE' then
    new.updated_at := now();
    return new;
  end if;
  return old;
end;
$$;

revoke all on function public.guard_article_ownership() from public, anon, authenticated, service_role;

drop trigger if exists on_article_guard_ownership on public.articles;
create trigger on_article_guard_ownership
before insert or update or delete on public.articles
for each row execute function public.guard_article_ownership();

drop policy if exists "articles_public_read_published" on public.articles;
create policy "articles_public_read_published" on public.articles
for select to anon, authenticated
using (status = 'published' or public.is_admin() or author_id = auth.uid());

drop policy if exists "articles_writer_insert" on public.articles;
create policy "articles_writer_insert" on public.articles
for insert to authenticated
with check (public.is_admin() or (author_id = auth.uid() and public.can_user_write(auth.uid())));

drop policy if exists "articles_writer_update" on public.articles;
create policy "articles_writer_update" on public.articles
for update to authenticated
using (
  public.is_admin()
  or (author_id = auth.uid() and (public.can_user_edit(auth.uid()) or public.can_user_write(auth.uid())))
)
with check (
  public.is_admin()
  or (author_id = auth.uid() and (public.can_user_edit(auth.uid()) or public.can_user_write(auth.uid())))
);

drop policy if exists "articles_writer_delete" on public.articles;
create policy "articles_writer_delete" on public.articles
for delete to authenticated
using (public.is_admin() or (author_id = auth.uid() and public.can_user_write(auth.uid())));

drop policy if exists "article_revisions_writer_all" on public.article_revisions;
create policy "article_revisions_writer_all" on public.article_revisions
for all to authenticated
using (
  public.is_admin()
  or (editor_id = auth.uid() and exists (select 1 from public.articles a where a.id = article_id and a.author_id = auth.uid()))
)
with check (
  public.is_admin()
  or (editor_id = auth.uid() and exists (select 1 from public.articles a where a.id = article_id and a.author_id = auth.uid()))
);

-- ============================================================================
-- 6. SUPABASE STORAGE — bucket publik `user-media` (profil, banner, sorotan, artikel user)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'user-media',
  'user-media',
  true,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/mp4', 'video/webm']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 10485760,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "user_media_public_read" on storage.objects;
create policy "user_media_public_read" on storage.objects
for select to anon, authenticated using (bucket_id = 'user-media');

drop policy if exists "user_media_owner_insert" on storage.objects;
create policy "user_media_owner_insert" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'user-media'
  and (public.is_admin() or ((storage.foldername(name))[1] = auth.uid()::text and public.is_active_user()))
);

drop policy if exists "user_media_owner_update" on storage.objects;
create policy "user_media_owner_update" on storage.objects
for update to authenticated
using (
  bucket_id = 'user-media'
  and (public.is_admin() or ((storage.foldername(name))[1] = auth.uid()::text and public.is_active_user()))
);

drop policy if exists "user_media_owner_delete" on storage.objects;
create policy "user_media_owner_delete" on storage.objects
for delete to authenticated
using (
  bucket_id = 'user-media'
  and (public.is_admin() or ((storage.foldername(name))[1] = auth.uid()::text and public.is_active_user()))
);

-- ============================================================================
-- 7. PENGATURAN KONTRIBUSI & SINKRONISASI KATALOG ASET BARU (logo, roadmap, QRIS)
-- ============================================================================
insert into public.site_settings (key, value)
values (
  'kontribusi',
  jsonb_build_object(
    'bannerUrl', '',
    'developerNote', 'Terima kasih sudah menjadi bagian dari perjalanan BDP 2023–2026. Kontribusi teman-teman membantu biaya perpanjangan domain, server, dan pengembangan fitur portal kelas (Room Chat, Sorotan, Artikel, hingga arsip kenangan kita). Pilih opini domain di bawah — setiap dukungan sangat berarti agar rumah digital kita tetap hidup!'
  )
)
on conflict (key) do nothing;

update public.site_settings
set value = jsonb_set(value, '{avatarUrl}', to_jsonb('/assets/portal/logo-smk-globin.png'::text)),
    updated_at = now()
where key = 'ai_modal'
  and value ->> 'avatarUrl' = 'https://cdn.phototourl.com/free/2026-04-23-7c5b3087-d424-412c-83d9-43f7388cabf9.jpg';

insert into public.asset_catalog (slot_key, page, page_label, section, title, kind, default_url, alt)
values
  ('global.header-logo', 'global', 'Global / Semua Halaman', 'Header atas (kiri) — di samping judul BDP 2023-2026 & avatar Tanya AI', 'Logo SMK Globin Bogor di Header', 'image', '/assets/portal/logo-smk-globin.png', 'Logo SMK Globin Bogor di Header'),
  ('challenge-success.roadmap', 'challenge-success', 'Challenge Success (/challenge-success)', 'Peta perjalanan utama (tanpa kartu) — 1 Kunjungan Industri → 2 PKL → 3 Sidang → 4 Ujian', 'Roadmap Challenge Success', 'image', '/assets/portal/challenge-roadmap.webp', 'Roadmap Challenge Success: Kunjungan Industri, PKL, Sidang, dan Ujian — Successfully Passed'),
  ('kontribusi.banner', 'kontribusi', 'Kontribusi (/kontribusi)', 'Banner modal di bagian atas halaman Kontribusi', 'Foto Banner Halaman Kontribusi', 'image', 'https://cdn.phototourl.com/free/2026-04-23-e8e1f57a-6426-409c-bb44-cc0048394005.jpg', 'Banner Kontribusi BDP 2023-2026'),
  ('kontribusi.qris', 'kontribusi', 'Kontribusi (/kontribusi)', 'Modal pembayaran "Bayar" — kode QRIS Boosteryuk', 'QRIS Pembayaran Kontribusi (Boosteryuk)', 'image', '/assets/portal/qris-kontribusi.png', 'QRIS Boosteryuk untuk pembayaran kontribusi BDP')
on conflict (slot_key) do update set
  page = excluded.page,
  page_label = excluded.page_label,
  section = excluded.section,
  title = excluded.title,
  default_url = excluded.default_url,
  alt = excluded.alt;

-- ============================================================================
-- 8. GRANTS EKSPLISIT & CABUT TRUNCATE (RLS tetap penjaga baris)
-- ============================================================================
revoke truncate on
  public.contributions,
  public.chat_rooms,
  public.chat_room_secrets,
  public.room_members,
  public.chat_messages,
  public.highlights
from anon, authenticated, service_role;

grant select on public.chat_rooms, public.room_members, public.highlights to anon, authenticated;
grant select, insert, update, delete on public.contributions to authenticated;
grant select, insert, delete on public.chat_messages to authenticated;
grant insert, update, delete on public.highlights to authenticated;

grant select, insert, update, delete on
  public.contributions,
  public.chat_rooms,
  public.chat_room_secrets,
  public.room_members,
  public.chat_messages,
  public.highlights
to service_role;

-- Agregat opini domain & progres kontribusi (tanpa data perorangan).
create or replace view public.contribution_stats as
select
  count(*)::integer as total,
  count(*) filter (where status = 'sukses')::integer as sukses,
  count(*) filter (where status = 'proses')::integer as proses,
  count(*) filter (where domain_choice = 'com')::integer as com_votes,
  count(*) filter (where domain_choice = 'myid')::integer as myid_votes,
  coalesce(sum(amount) filter (where status = 'sukses'), 0)::bigint as sukses_amount
from public.contributions;

revoke all on public.contribution_stats from public, anon, authenticated;
grant select on public.contribution_stats to anon, authenticated, service_role;
