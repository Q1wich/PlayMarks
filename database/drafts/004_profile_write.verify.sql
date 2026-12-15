-- Read-only verification. Run after 004, as the SQL Editor administrator.
SELECT rolname, rolcanlogin, rolbypassrls,
    has_column_privilege(rolname, 'public.users', 'auth_user_id', 'INSERT') AS can_insert_auth_id,
    has_column_privilege(rolname, 'public.users', 'nickname', 'INSERT') AS can_insert_nickname,
    has_column_privilege(rolname, 'public.users', 'role', 'SELECT, INSERT, UPDATE') AS can_access_role,
    has_any_column_privilege(rolname, 'public.reviews', 'SELECT, INSERT, UPDATE') AS can_access_reviews,
    has_any_column_privilege(rolname, 'public.reports', 'SELECT, INSERT, UPDATE') AS can_access_reports,
    has_any_column_privilege(rolname, 'public.moderation_log', 'SELECT, INSERT, UPDATE') AS can_access_log,
    (SELECT count(*) FROM pg_policies WHERE 'profile_write' = ANY (roles)) AS profile_policies
FROM pg_roles
WHERE rolname = 'profile_write';
