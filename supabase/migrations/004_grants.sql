-- Supabase API role grants.
-- Tables created through the SQL Editor may not inherit Supabase's default
-- privileges, so run this after schema.sql (and again after adding tables).
-- RLS still controls what anon/authenticated users can see; service_role
-- bypasses RLS and is used only by the Node server.

grant usage on schema public to anon, authenticated, service_role;

grant select on all tables in schema public to anon;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;

grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;

alter default privileges in schema public
  grant select on tables to anon;
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public
  grant usage, select on sequences to authenticated, service_role;
