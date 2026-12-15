import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { openDemoDatabase } from '../src/demo-db.js';

const draft = new URL('../../database/drafts/003_catalog_read.draft.sql', import.meta.url);
const arena = '41000000-0000-0000-0000-000000000001';
const archive = '41000000-0000-0000-0000-000000000005';
const deleted = '45000000-0000-0000-0000-000000000016';

test('catalog_read runs all four HTTP routes with column grants and RLS', async t => {
    const db = await openDemoDatabase();
    let server;
    t.after(async () => {
        if (server?.listening) await new Promise(resolve => server.close(resolve));
        await db.close();
    });
    await db.exec(await readFile(draft, 'utf8'));
    const { rows: [role] } = await db.query(
        "SELECT rolcanlogin, rolbypassrls, rolcreaterole FROM pg_roles WHERE rolname = 'catalog_read'"
    );
    assert.deepEqual(role, { rolcanlogin: false, rolbypassrls: false, rolcreaterole: false });

    // Simulate future permissive policies: the role's restrictive filters must still hold.
    await db.exec('CREATE POLICY test_permissive ON public.users FOR SELECT USING (true);'
        + 'CREATE POLICY test_permissive ON public.reviews FOR SELECT USING (true);');
    await db.exec('SET ROLE catalog_read');

    const { rows: [publicReviewCount] } = await db.query(
        'SELECT count(id)::integer AS total FROM public.reviews WHERE game_id = $1', [arena]);
    assert.equal(publicReviewCount.total, 12);
    const { rows: authors } = await db.query('SELECT id FROM public.users WHERE id = $1', [deleted]);
    assert.deepEqual(authors, []);
    for (const sql of [
        'SELECT * FROM public.users',
        'SELECT block_reason FROM public.users',
        'SELECT auth_user_id FROM public.users',
        'SELECT id FROM auth.users',
        'SELECT id FROM public.reports',
        'SELECT id FROM public.game_proposals',
        'SELECT id FROM public.ban_proposals',
        'SELECT id FROM public.moderation_log',
        "UPDATE public.games SET title = 'not permitted'",
        'DELETE FROM public.reviews',
    ]) {
        await assert.rejects(db.query(sql), error => error.code === '42501', sql);
    }

    server = createApp(db).listen(0, '127.0.0.1');
    await once(server, 'listening');
    async function get(path) {
        const response = await fetch('http://127.0.0.1:' + server.address().port + path);
        const result = await response.json();
        assert.equal(response.status, 200, JSON.stringify(result));
        return result;
    }
    const cards = await get('/api/games');
    assert.equal(cards.total, 15);
    assert.ok(cards.items.every(card => card.id !== archive));
    assert.equal((await get('/api/catalog/filters')).genres.length, 2);
    assert.equal((await get('/api/games/' + archive)).archived, true);
    assert.equal((await get('/api/games/' + arena)).reviewCount, 12);
    const reviews = await get('/api/games/' + arena + '/reviews');
    assert.equal(reviews.total, 12);
    assert.equal(reviews.items[0].author.isBlocked, true);
    assert.equal(reviews.items[0].author.avatarPath, null);
    assert.doesNotMatch(JSON.stringify(reviews), /PRIVATE_/);
});

test('unexpected write grant to PUBLIC rolls back the role and policies', async t => {
    const db = await openDemoDatabase();
    t.after(() => db.close());
    await db.exec('GRANT UPDATE(title) ON public.games TO PUBLIC');
    await assert.rejects(db.exec(await readFile(draft, 'utf8')), /unexpected public-table privileges/);
    await db.exec('ROLLBACK');
    assert.deepEqual((await db.query("SELECT rolname FROM pg_roles WHERE rolname = 'catalog_read'")).rows, []);
    assert.deepEqual((await db.query("SELECT policyname FROM pg_policies WHERE policyname = 'catalog_read_select'")).rows, []);
});
