import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { openPostgresDatabase, postgresConfig } from '../src/postgres-db.js';

const exec = promisify(execFile);
const pem = '-----BEGIN CERTIFICATE-----\nplaceholder\n-----END CERTIFICATE-----';
const env = {
    SUPABASE_DB_HOST: 'aws-0-eu-central-1.pooler.supabase.com',
    SUPABASE_DB_USER: 'catalog_read.testproject',
    SUPABASE_DB_PASSWORD: 'password:@#%',
    SUPABASE_DB_CA_FILE: 'fake.crt',
};

test('pooler config requires verified TLS and preserves the literal password', async () => {
    const config = await postgresConfig(env, async path => {
        assert.equal(path, 'fake.crt');
        return pem;
    });
    assert.equal(config.port, 5432);
    assert.equal(config.user, env.SUPABASE_DB_USER);
    assert.equal(config.password, env.SUPABASE_DB_PASSWORD);
    assert.deepEqual(config.ssl, { ca: pem, rejectUnauthorized: true, servername: env.SUPABASE_DB_HOST });
});

test('invalid config rejects admin, missing CA, and non-Supabase hosts', async () => {
    await assert.rejects(postgresConfig({ ...env, SUPABASE_DB_USER: 'postgres.testproject' }), /dedicated catalog role/);
    await assert.rejects(postgresConfig({ ...env, SUPABASE_DB_CA_FILE: '' }), /CA_FILE/);
    await assert.rejects(postgresConfig({ ...env, SUPABASE_DB_HOST: 'pooler.example.com' }), /DB_HOST/);
    await assert.rejects(postgresConfig(env, async () => 'not a certificate'), /PEM/);
});

test('pool checks readiness, forwards parameters, and can close', async t => {
    const directory = await mkdtemp(join(tmpdir(), 'game-reviews-pg-'));
    const path = join(directory, 'test.crt');
    t.after(async () => { await rm(path, { force: true }); await rmdir(directory); });
    await writeFile(path, pem);
    const calls = [];
    class FakePool extends EventEmitter {
        async query(...args) { calls.push(args); return { rows: [{ ok: true }] }; }
        async end() { calls.push('end'); }
    }
    const input = { ...env, SUPABASE_DB_CA_FILE: path };
    const db = await openPostgresDatabase({ env: input, PoolClass: FakePool });
    assert.deepEqual(await db.query('SELECT $1', [42]), { rows: [{ ok: true }] });
    await db.close();
    assert.deepEqual(calls, [['SELECT 1'], ['SELECT $1', [42]], 'end']);

    let ended = false;
    class FailingPool extends FakePool {
        async query() { throw new Error('connection unavailable'); }
        async end() { ended = true; }
    }
    await assert.rejects(openPostgresDatabase({ env: input, PoolClass: FailingPool }), /connection unavailable/);
    assert.equal(ended, true);
});

test('Supabase mode exits on invalid config without starting demo', async () => {
    await assert.rejects(exec(process.execPath, ['src/start.js', 'supabase'], {
        env: { ...process.env, SUPABASE_DB_HOST: '' },
    }), error => error.code === 1 && /SUPABASE_DB_HOST/.test(error.stderr) && error.stdout === '');
});
