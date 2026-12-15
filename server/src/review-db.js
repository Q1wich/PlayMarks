import { Pool } from 'pg';
import { DatabaseConfigError, databaseErrorCode, postgresConfig } from './postgres-db.js';

export async function openReviewDatabase(env = process.env) {
    const suffix = /^catalog_read\.([a-z0-9]{20})$/.exec(env.SUPABASE_DB_USER ?? '');
    if (!suffix) throw new DatabaseConfigError('Review mode requires catalog_read.<project-ref> for the catalog.');
    const config = await postgresConfig({ ...env, SUPABASE_DB_USER: 'review_write.' + suffix[1],
        SUPABASE_DB_PASSWORD: env.SUPABASE_REVIEW_DB_PASSWORD });
    const pool = new Pool({ ...config, max: 2 });
    pool.on('error', error => console.error('Idle review database connection error (' + databaseErrorCode(error) + ').'));
    try { await pool.query('SELECT 1'); }
    catch (error) { await pool.end().catch(() => {}); throw error; }
    return { query: (sql, parameters) => pool.query(sql, parameters), close: () => pool.end() };
}
