-- ============================================================================
-- BDP 2023-2026 Portal — Penyederhanaan trigger kontribusi & view agregat opini
-- Otorisasi UPDATE kontribusi dijaga RLS contributions_admin_update; view ini
-- mengekspos agregat opini domain & dana sukses tanpa data perorangan.
-- Idempoten: aman dijalankan ulang.
-- ============================================================================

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
