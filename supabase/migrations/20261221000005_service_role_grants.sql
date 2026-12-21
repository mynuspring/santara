-- Newer Supabase projects no longer grant table access to the API roles by
-- default. The app reaches the database only with the service role, so grant
-- it data access explicitly. anon and authenticated get nothing (RLS stays on
-- with no policies as a second lock).
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public
  grant usage, select on sequences to service_role;
