import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';

export class DatabaseConfigError extends Error {}

export async function postgresConfig(env = process.env, read = readFile) {
    const host = env.SUPABASE_DB_HOST?.trim();
    const user = env.SUPABASE_DB_USER?.trim();
    const password = env.SUPABASE_DB_PASSWORD;
    const certificate = env.SUPABASE_DB_CA_FILE?.trim();

    if (!/^[a-z0-9-]+\.pooler\.supabase\.com$/i.test(host ?? '')) {
        throw new DatabaseConfigError('Set SUPABASE_DB_HOST to the host from Connect > Session pooler.');
    }
    if (!/^[a-z_][a-z0-9_]*\.[a-z0-9]+$/.test(user ?? '') || user.startsWith('postgres.')) {
        throw new DatabaseConfigError('Set SUPABASE_DB_USER to the dedicated catalog role followed by the project ref.');
    }
    if (!password?.trim()) throw new DatabaseConfigError('Set SUPABASE_DB_PASSWORD in server/.env.');
    if (!certificate) throw new DatabaseConfigError('Set SUPABASE_DB_CA_FILE to the downloaded CA certificate.');
    let ca;
    try {
        ca = await read(certificate, 'utf8');
    } catch {
        throw new DatabaseConfigError('Cannot read the CA certificate configured in SUPABASE_DB_CA_FILE.');
    }
    if (!ca.includes('-----BEGIN CERTIFICATE-----')) {
        throw new DatabaseConfigError('SUPABASE_DB_CA_FILE must contain a PEM certificate.');
    }
    return {
        host, user, password, database: 'postgres', port: 5432,
        ssl: { ca, rejectUnauthorized: true, servername: host },
        max: 3, connectionTimeoutMillis: 5000, idleTimeoutMillis: 10000,
        statement_timeout: 5000,
    };
}

export function databaseErrorCode(error) {
    return typeof error?.code === 'string' && /^[A-Z0-9_]{2,40}$/.test(error.code)
        ? error.code : 'UNKNOWN';
}

export async function openPostgresDatabase({ env = process.env, logger = console, PoolClass = Pool } = {}) {
    const pool = new PoolClass(await postgresConfig(env));
    pool.on('error', error => logger.error('Idle PostgreSQL connection error (' + databaseErrorCode(error) + ').'));
    try {
        await pool.query('SELECT 1');
    } catch (error) {
        await pool.end().catch(() => {});
        throw error;
    }
    return {
        query: (sql, parameters) => pool.query(sql, parameters),
        close: () => pool.end(),
    };
}
