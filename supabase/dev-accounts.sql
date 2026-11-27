-- DEV ONLY. Creates the three placeholder accounts directly in Supabase Auth.
-- Run this AFTER schema.sql and all migrations.
-- CHANGE THE PASSWORDS before any real deployment.
-- Auth users normally should be created through the Auth Admin API (npm run seed:accounts);
-- this SQL is provided for quick local testing in the Supabase SQL Editor.

create extension if not exists pgcrypto;

do $$
declare
  v record;
begin
  for v in
    select * from (values
      ('a1000000-0000-4000-8000-000000000001'::uuid, 'owner',    'owner@aqualink.local',    'ChangeMe123!', 'Station Owner',  '+63 900 000 0000'),
      ('a1000000-0000-4000-8000-000000000002'::uuid, 'rider',    'rider@aqualink.local',    'ChangeMe123!', 'Sample Rider',   '+63 900 000 0001'),
      ('a1000000-0000-4000-8000-000000000003'::uuid, 'customer', 'customer@aqualink.local', 'ChangeMe123!', 'Sample Customer','+63 900 000 0002')
    ) as a(id, role_name, email, password, full_name, phone)
  loop
    -- 1. Auth user (bcrypt password, email already confirmed).
    insert into auth.users (
      id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data,
      confirmation_token, recovery_token, email_change_token_new,
      email_change, reauthentication_token,
      created_at, updated_at
    ) values (
      v.id, 'authenticated', 'authenticated', v.email,
      crypt(v.password, gen_salt('bf', 10)), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object(
        'role', v.role_name,
        'full_name', v.full_name,
        'phone', v.phone
      ),
      '', '', '', '', '',
      now(), now()
    )
    on conflict (id) do nothing;

    -- 2. Email identity (needed for password sign-in on newer GoTrue versions).
    insert into auth.identities (
      id, user_id, identity_data, provider, provider_id,
      last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), v.id,
      jsonb_build_object(
        'sub', v.id::text,
        'email', v.email,
        'email_verified', true,
        'phone_verified', false,
        'full_name', v.full_name,
        'role', v.role_name
      ),
      'email', v.id::text, now(), now(), now()
    )
    on conflict (provider_id, provider) do nothing;

    -- 3. Role profile. The trigger from schema.sql creates this automatically,
    --    but this makes the script work even if the trigger was not installed.
    insert into public.profiles (id, email, full_name, phone, role, is_active)
    values (v.id, v.email, v.full_name, v.phone, v.role_name::public.user_role, true)
    on conflict (id) do update
      set role = excluded.role,
          is_active = true;

    -- 4. Role-specific row. id MUST equal the auth user id (schema invariant).
    if v.role_name = 'customer' then
      insert into public.customers (id, user_id, full_name, phone, email, address)
      values (v.id, v.id, v.full_name, v.phone, v.email, '123 Water Street, Your City')
      on conflict (id) do nothing;
    elsif v.role_name = 'rider' then
      insert into public.riders (id, user_id, full_name, phone, email, is_active)
      values (v.id, v.id, v.full_name, v.phone, v.email, true)
      on conflict (id) do nothing;
    end if;
  end loop;
end $$;

-- Verify the result.
select p.role, p.email, p.is_active
from public.profiles p
order by p.role;
