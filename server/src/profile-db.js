import { Pool } from 'pg';
import { DatabaseConfigError, databaseErrorCode, postgresConfig } from './postgres-db.js';

export async function openProfileDatabase(env = process.env) {
    const suffix = /^catalog_read\.([a-z0-9]{20})$/.exec(env.SUPABASE_DB_USER ?? '');
    if (!suffix) throw new DatabaseConfigError('Profile mode requires catalog_read.<project-ref> for the catalog.');
    const config = await postgresConfig({
        ...env,
        SUPABASE_DB_USER: 'profile_write.' + suffix[1],
        SUPABASE_DB_PASSWORD: env.SUPABASE_PROFILE_DB_PASSWORD,
    });
    const pool = new Pool({ ...config, max: 2 });
    pool.on('error', error => console.error('Idle profile database connection error (' + databaseErrorCode(error) + ').'));
    try { await pool.query('SELECT 1'); }
    catch (error) { await pool.end().catch(() => {}); throw error; }
    return {
        projectRef: suffix[1],
        close: () => pool.end(),
        async withTransaction(work) {
            const client = await pool.connect();
            let discard = false;
            try {
                await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
                const result = await work(client);
                await client.query('COMMIT');
                return result;
            } catch (error) {
                try { await client.query('ROLLBACK'); }
                catch { discard = true; }
                throw error;
            } finally {
                client.release(discard);
            }
        },
    };
}
