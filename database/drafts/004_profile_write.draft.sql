-- Test Supabase only; review before applying. No credential or login is created here.
BEGIN;
CREATE ROLE profile_write NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO profile_write;
GRANT INSERT (auth_user_id, nickname) ON public.users TO profile_write;
GRANT SELECT (id, auth_user_id, nickname, avatar_path, blocked_at, deleted_at) ON public.users TO profile_write;

-- The server sets this transaction-local value from the verified Supabase Auth user.
-- The credential for profile_write is trusted server infrastructure, never a browser credential.
CREATE POLICY profile_write_select ON public.users FOR SELECT TO profile_write USING (true);
CREATE POLICY profile_write_own_row ON public.users AS RESTRICTIVE FOR SELECT TO profile_write
    USING (deleted_at IS NULL AND auth_user_id = nullif(current_setting('app.profile_auth_id', true), '')::uuid);
CREATE POLICY profile_write_insert ON public.users FOR INSERT TO profile_write WITH CHECK (true);
CREATE POLICY profile_write_insert_own ON public.users AS RESTRICTIVE FOR INSERT TO profile_write
    WITH CHECK (deleted_at IS NULL AND auth_user_id = nullif(current_setting('app.profile_auth_id', true), '')::uuid);

DO $guard$
BEGIN
    IF has_schema_privilege('profile_write', 'public', 'CREATE')
       OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.users'::regclass)
       OR has_column_privilege('profile_write', 'public.users', 'role', 'SELECT, INSERT, UPDATE')
       OR has_column_privilege('profile_write', 'public.users', 'block_reason', 'SELECT, INSERT, UPDATE')
       OR has_any_column_privilege('profile_write', 'auth.users', 'SELECT, INSERT, UPDATE, REFERENCES')
       OR EXISTS (
           SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relkind IN ('r','p')
           AND (
               has_table_privilege('profile_write', c.oid, 'UPDATE, DELETE, TRUNCATE, TRIGGER')
               OR has_any_column_privilege('profile_write', c.oid, 'UPDATE')
               OR (c.oid <> 'public.users'::regclass
                   AND has_any_column_privilege('profile_write', c.oid, 'SELECT, INSERT'))
           )
       )
    THEN
        RAISE EXCEPTION 'profile_write has unexpected privileges or users RLS is off';
    END IF;
END;
$guard$;
COMMIT;
