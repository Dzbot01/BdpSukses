-- ============================================================================
-- BDP 2023-2026 Portal — Grant Eksplisit & Hardening RLS Profil
-- Alasan: project Supabase baru dapat hanya mewariskan REFERENCES/TRIGGER/TRUNCATE
-- pada tabel baru (tanpa SELECT/INSERT/UPDATE/DELETE untuk anon/authenticated/service_role).
-- Selain itu TRUNCATE di PostgreSQL MELEWATI RLS sehingga wajib dicabut dari role API.
-- Idempoten: aman dijalankan ulang setelah 20261206000000_init_bdp_portal.sql.
-- ============================================================================

-- 1. Cabut TRUNCATE dari semua role API (TRUNCATE tidak tunduk pada RLS).
revoke truncate on
  public.profiles,
  public.site_settings,
  public.asset_catalog,
  public.asset_overrides,
  public.articles,
  public.article_revisions
from anon, authenticated, service_role;

-- 2. Privilege DML eksplisit (RLS tetap menjadi penjaga baris & aksi).
grant usage on schema public to anon, authenticated, service_role;

-- Baca publik: artikel non-published tetap tersembunyi oleh RLS articles_public_read_published.
grant select on
  public.site_settings,
  public.asset_catalog,
  public.asset_overrides,
  public.articles
to anon, authenticated;

-- User terautentikasi: profil sendiri (dibatasi RLS) & operasi admin (dibatasi is_admin()).
grant select, insert, update on public.profiles to authenticated;
grant insert, update, delete on public.articles to authenticated;
grant select, insert, update, delete on public.article_revisions to authenticated;
grant insert, update, delete on
  public.site_settings,
  public.asset_catalog,
  public.asset_overrides
to authenticated;

-- Service role (opsional bila SUPABASE_SECRET_KEY diisi di Cloudflare Secrets): BYPASSRLS tetap butuh ACL tabel.
grant select, insert, update, delete on
  public.profiles,
  public.site_settings,
  public.asset_catalog,
  public.asset_overrides,
  public.articles,
  public.article_revisions
to service_role;

-- Fungsi trigger tidak boleh dipanggil langsung dari API; helper RLS tetap bisa dieksekusi.
revoke all on function public.sync_profile_from_auth() from public, anon, authenticated, service_role;
grant execute on function public.is_admin() to anon, authenticated, service_role;
grant execute on function public.primary_admin_email() to anon, authenticated, service_role;

-- 3. Hardening RLS profiles:
--    - Self-insert wajib role='user', status='active', dan email sama persis dengan email di JWT.
--    - Self-update tidak boleh mengubah role maupun status (mencegah eskalasi & self-unsuspend).
drop policy if exists "profiles_insert_self_or_admin" on public.profiles;
create policy "profiles_insert_self_or_admin" on public.profiles
for insert to authenticated
with check (
  public.is_admin()
  or (
    auth.uid() = id
    and role = 'user'
    and status = 'active'
    and lower(email) <> public.primary_admin_email()
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
);

drop policy if exists "profiles_update_self_or_admin" on public.profiles;
create policy "profiles_update_self_or_admin" on public.profiles
for update to authenticated
using (auth.uid() = id or public.is_admin())
with check (
  public.is_admin()
  or (
    auth.uid() = id
    and lower(email) <> public.primary_admin_email()
    and role = (select p.role from public.profiles p where p.id = auth.uid())
    and status = (select p.status from public.profiles p where p.id = auth.uid())
  )
);

-- 4. Pelindung admin utama di level database (berlaku juga bila PostgREST diakses tanpa Worker),
--    sekaligus menjaga email profil non-admin tetap sinkron dengan auth.users & updated_at otomatis.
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
