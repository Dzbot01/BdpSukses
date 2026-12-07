-- ============================================================================
-- Uji regresi RLS & alur komunitas (izin, kontribusi QRIS, room chat PIN, sorotan).
-- Membuat fungsi sementara SECURITY INVOKER, menjalankannya, lalu membersihkan
-- seluruh data uji. Aman dijalankan di SQL Editor / `supabase db test` (menggunakan
-- peran postgres; data dummy auth.users dihapus di akhir fungsi).
-- ============================================================================
create or replace function public.__tmp_verify_community()
returns jsonb
language plpgsql
security invoker
set search_path = public, extensions, pg_temp
as $$
declare
  u1 constant uuid := '00000000-0000-4000-8000-0000000000a1';
  u2 constant uuid := '00000000-0000-4000-8000-0000000000a2';
  u3 constant uuid := '00000000-0000-4000-8000-0000000000a3';
  res jsonb := '{}'::jsonb;
  r record;
  v_room uuid;
  v_closed_room uuid;
  v_contrib uuid;
  v_blocked text;
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    ('00000000-0000-0000-0000-000000000000', u1, 'authenticated', 'authenticated', 'bdp-test-u1@example.com', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Uji Satu"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', u2, 'authenticated', 'authenticated', 'bdp-test-u2@example.com', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Uji Admin"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', u3, 'authenticated', 'authenticated', 'bdp-test-u3@example.com', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Uji Tiga"}', now(), now());
  update public.profiles set role = 'admin' where id = u2;

  set local role authenticated;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u1, 'email', 'bdp-test-u1@example.com', 'role', 'authenticated')::text, true);

  update public.profiles
  set can_write = true, can_upload = true, role = 'admin', bio = 'Bio edit sendiri', headline = 'Siswa BDP',
      links = '[{"label":"Portofolio","url":"https://example.com/porto"},{"label":"Jahat","url":"javascript:alert(1)"}]'::jsonb
  where id = u1;
  select can_write, can_upload, role, bio, profile_customized, jsonb_array_length(links) as link_count into r from public.profiles where id = u1;
  res := res || jsonb_build_object('self_escalation_blocked', (not r.can_write) and (not r.can_upload) and r.role = 'user' and r.bio = 'Bio edit sendiri' and r.profile_customized and r.link_count = 1);

  v_blocked := '';
  begin
    insert into public.contributions (user_id, donor_name, domain_choice, amount) values (u1, 'Uji Satu', 'com', 3111);
  exception when insufficient_privilege then v_blocked := 'RLS_BLOCKED_NO_PERM';
  end;
  res := res || jsonb_build_object('contrib_no_perm', v_blocked);

  v_blocked := '';
  begin
    insert into public.highlights (user_id, kind, body) values (u1, 'thread', 'Coba tanpa izin');
  exception when insufficient_privilege then v_blocked := 'BLOCKED_NO_WRITE_PERM';
  end;
  res := res || jsonb_build_object('highlight_no_perm', v_blocked);

  v_blocked := '';
  begin
    perform public.create_chat_room('Room PIN Salah', 3, true, '12ab');
  exception when invalid_parameter_value or raise_exception then v_blocked := sqlerrm;
  end;
  res := res || jsonb_build_object('room_bad_pin_rejected', v_blocked);

  v_room := public.create_chat_room('Ruang Privat Uji', 2, true, '123456');
  v_closed_room := v_room;
  insert into public.chat_messages (room_id, user_id, body) values (v_room, u1, 'Pesan dari U1');

  perform set_config('request.jwt.claims', jsonb_build_object('sub', u2, 'email', 'bdp-test-u2@example.com', 'role', 'authenticated')::text, true);
  update public.profiles set can_write = true, can_upload = true where id = u1;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', u3, 'email', 'bdp-test-u3@example.com', 'role', 'authenticated')::text, true);
  v_blocked := '';
  begin
    perform public.join_chat_room(v_room, '999999');
  exception when sqlstate '28P01' or raise_exception then v_blocked := sqlerrm;
  end;
  res := res || jsonb_build_object('wrong_pin_rejected', v_blocked);

  perform public.join_chat_room(v_room, '123456');
  v_blocked := '';
  begin
    perform public.close_chat_room(v_room);
  exception when insufficient_privilege then v_blocked := 'NON_CREATOR_CLOSE_BLOCKED';
  end;
  res := res || jsonb_build_object('non_creator_close', v_blocked);

  perform set_config('request.jwt.claims', jsonb_build_object('sub', u1, 'email', 'bdp-test-u1@example.com', 'role', 'authenticated')::text, true);
  insert into public.contributions (user_id, donor_name, domain_choice, amount, status)
  values (u1, 'Uji Satu', 'com', 99999, 'sukses')
  returning id into v_contrib;
  select amount, status into r from public.contributions where id = v_contrib;
  res := res || jsonb_build_object('contrib_com_forced', r.amount = 3111 and r.status = 'proses');

  v_blocked := '';
  begin
    update public.contributions set status = 'sukses' where id = v_contrib;
  exception when others then v_blocked := 'USER_CANNOT_CONFIRM(' || sqlstate || ')';
  end;
  select status into r from public.contributions where id = v_contrib;
  res := res || jsonb_build_object('user_self_confirm_blocked', r.status = 'proses', 'user_self_confirm_sqlstate', v_blocked);

  insert into public.highlights (user_id, kind, title, body) values (u1, 'thread', 'Utasan Uji', 'Paragraf pertama.');
  v_blocked := '';
  begin
    insert into public.highlights (user_id, kind, title, body) values (u1, 'thread', 'Utasan Kedua', 'Harusnya ditolak karena PK user_id.');
  exception when unique_violation then v_blocked := 'MAX_ONE_HIGHLIGHT_ENFORCED';
  end;
  res := res || jsonb_build_object('second_highlight', v_blocked);

  perform public.close_chat_room(v_room);
  res := res || jsonb_build_object(
    'messages_after_close', (select count(*) from public.chat_messages where room_id = v_closed_room),
    'members_after_close', (select count(*) from public.room_members where room_id = v_closed_room)
  );

  perform set_config('request.jwt.claims', jsonb_build_object('sub', u2, 'email', 'bdp-test-u2@example.com', 'role', 'authenticated')::text, true);
  update public.contributions set status = 'sukses' where id = v_contrib returning status, confirmed_at is not null as ok into r;
  res := res || jsonb_build_object('admin_confirmed_contrib', r.status = 'sukses' and r.ok);

  v_room := public.create_chat_room('Room Penuh', 2, false, '');
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u1, 'email', 'bdp-test-u1@example.com', 'role', 'authenticated')::text, true);
  perform public.join_chat_room(v_room, '');

  perform set_config('request.jwt.claims', jsonb_build_object('sub', u3, 'email', 'bdp-test-u3@example.com', 'role', 'authenticated')::text, true);
  v_blocked := '';
  begin
    perform public.join_chat_room(v_room, '');
  exception when raise_exception or invalid_parameter_value then v_blocked := sqlerrm;
  end;
  res := res || jsonb_build_object('full_room_rejected', v_blocked);

  reset role;
  perform set_config('request.jwt.claims', '', true);
  res := res || jsonb_build_object(
    'secrets_after_close', (select count(*) from public.chat_room_secrets where room_id = v_closed_room),
    'wall_count', (select count(*) from public.contribution_wall where donor_name = 'Uji Satu')
  );
  delete from auth.users where id in (u1, u2, u3);
  res := res || jsonb_build_object(
    'leftover_test_rooms', (select count(*) from public.chat_rooms where id = v_room),
    'catalog_total', (select count(*) from public.asset_catalog),
    'buckets', (select jsonb_agg(id) from storage.buckets where id in ('article-media','user-media'))
  );
  return res;
end;
$$;

select public.__tmp_verify_community() as result;
drop function if exists public.__tmp_verify_community();
