create schema auth;
create role authenticated;
create role anon;
create role service_role;
create table auth.users (id uuid primary key, aud text, role text, email text, email_confirmed_at timestamptz, phone text, phone_confirmed_at timestamptz, created_at timestamptz, updated_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to authenticated, anon, service_role;


