-- ============================================================================
-- BDP 2023-2026 Portal — Perbaikan search_path fungsi Room Chat untuk pgcrypto
-- (ekstensi pgcrypto di Supabase terinstal pada schema `extensions`).
-- Idempoten: aman dijalankan ulang.
-- ============================================================================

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

