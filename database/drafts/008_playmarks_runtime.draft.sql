-- Scope: PlayMarks server features, no direct access from browser roles.
BEGIN;
DO $bootstrap$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='playmarks_write') THEN
   CREATE ROLE playmarks_write NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
 END IF;
 IF (SELECT rolsuper OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication OR rolbypassrls
    FROM pg_roles WHERE rolname='playmarks_write') THEN
   RAISE EXCEPTION 'Unsafe PlayMarks server role';
 END IF;
END;
$bootstrap$;
CREATE SCHEMA IF NOT EXISTS playmarks_private;
REVOKE ALL ON SCHEMA playmarks_private FROM PUBLIC;
GRANT USAGE ON SCHEMA playmarks_private TO playmarks_write;
ALTER DEFAULT PRIVILEGES IN SCHEMA playmarks_private REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
COMMIT;
