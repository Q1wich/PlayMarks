import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { openDemoDatabase } from '../src/demo-db.js';
import { createAuthVerifier, createProfileStore } from '../src/profile.js';

const a = '44000000-0000-0000-0000-000000000021';
const b = '44000000-0000-0000-0000-000000000022';
const blocked = '44000000-0000-0000-0000-000000000012';
const gone = '44000000-0000-0000-0000-000000000016';

test('auth verification delegates token to the fixed Supabase Auth endpoint', async () => {
    const settings = { projectRef: 'abcdefghijklmnopqrst', publishableKey: 'sb_publishable_test' };
    const verify = createAuthVerifier({ ...settings, fetcher: async (url, options) => {
        assert.equal(url, 'https://abcdefghijklmnopqrst.supabase.co/auth/v1/user');
        assert.equal(options.headers.Authorization, 'Bearer a.b.c');
        assert.equal(options.redirect, 'error');
        return Response.json({ id: a, role: 'admin' });
    } });
    assert.equal(await verify('a.b.c'), a);
    assert.equal(await createAuthVerifier({ ...settings, fetcher: async () => new Response(null,{status:401}) })('a.b.c'), null);
    await assert.rejects(createAuthVerifier({ ...settings, fetcher: async () => new Response(null,{status:502}) })('a.b.c'));
});

test('profile permissions, authentication, idempotency and visibility over HTTP', async t => {
    const db = await openDemoDatabase();
    let server;
    t.after(async () => {
        if (server?.listening) await new Promise(resolve => server.close(resolve));
        await db.close();
    });
    await db.query('INSERT INTO auth.users(id) VALUES ($1), ($2)', [a, b]);
    await db.exec(await readFile(new URL('../../database/drafts/004_profile_write.draft.sql', import.meta.url), 'utf8'));
    const audit = await db.exec(await readFile(new URL('../../database/drafts/004_profile_write.verify.sql', import.meta.url), 'utf8'));
    assert.deepEqual(audit[0].rows[0], {
        rolname:'profile_write', rolcanlogin:false, rolbypassrls:false,
        can_insert_auth_id:true, can_insert_nickname:true, can_access_role:false,
        can_access_reviews:false, can_access_reports:false, can_access_log:false, profile_policies:4,
    });
    const withProfileRole = fn => db.transaction(async tx => {
        await tx.exec('SET LOCAL ROLE profile_write');
        return fn(tx);
    });
    assert.deepEqual((await withProfileRole(tx => tx.query('SELECT id FROM public.users'))).rows, []);
    for (const sql of [
        'SELECT role FROM public.users', 'SELECT id FROM auth.users', 'SELECT id FROM public.reviews',
        'SELECT id FROM public.reports', 'SELECT id FROM public.moderation_log',
        "UPDATE public.users SET nickname = 'bad'",
        "INSERT INTO public.users(auth_user_id,nickname,role) VALUES (gen_random_uuid(),'bad','admin')",
    ]) await assert.rejects(withProfileRole(tx => tx.query(sql)), error => error.code === '42501');
    await assert.rejects(withProfileRole(async tx => {
        await tx.query("SELECT set_config('app.profile_auth_id',$1,true)",[a]);
        return tx.query("INSERT INTO public.users(auth_user_id,nickname) VALUES ($1,'wrong identity')",[b]);
    }), error => error.code === '42501');
    server = createApp(db, { profile: {
        profiles: createProfileStore(withProfileRole),
        verifyAccessToken: async token => {
            if (token === 'down.auth.test') throw new Error('unavailable');
            return ({ 'a.profile.test':a, 'b.profile.test':b, 'blocked.profile.test':blocked, 'gone.profile.test':gone })[token] ?? null;
        },
    } }).listen(0, '127.0.0.1');
    await once(server,'listening');
    async function call(token, body) {
        const headers = {};
        if (token) headers.Authorization = 'Bearer ' + token;
        if (body !== undefined) headers['Content-Type']='application/json';
        const r = await fetch('http://127.0.0.1:'+server.address().port+'/api/profile',{
            method:body === undefined?'GET':'POST', headers,
            body:body === undefined?undefined:JSON.stringify(body),
        });
        return { status:r.status, body:await r.json() };
    }
    await t.test('missing, fake and temporarily unverifiable sessions fail closed', async () => {
        assert.equal((await call()).status,401);
        assert.equal((await call('forged.jwt.test')).status,401);
        assert.equal((await call('down.auth.test')).status,503);
        assert.equal((await call('a.profile.test')).status,403);
        assert.equal((await call('gone.profile.test')).status,403);
    });
    await t.test('body cannot set Auth ID or role', async () => {
        assert.equal((await call('a.profile.test',{nickname:'Valid name', authId:b})).status,400);
        assert.equal((await call('a.profile.test',{nickname:'Valid name', role:'admin'})).status,400);
    });
    await t.test('two HTTP requests create one profile; later nickname conflicts are 409', async () => {
        const pair = await Promise.all([call('a.profile.test',{nickname:'   Unique A   '}),call('a.profile.test',{nickname:'Different A'})]);
        assert.deepEqual(pair.map(x=>x.status).sort(),[200,201]);
        assert.deepEqual(pair[0].body,pair[1].body);
        const row = (await db.query('SELECT id, role FROM public.users WHERE auth_user_id=$1',[a])).rows;
        assert.deepEqual(row,[{id:pair[0].body.id,role:'user'}]);
        const retry=await call('a.profile.test',{nickname:'New name ignored'});
        assert.equal(retry.body.nickname,pair[0].body.nickname);
        const collision=await call('b.profile.test',{nickname:pair[0].body.nickname.toUpperCase()});
        assert.equal(collision.status,409);
        assert.equal(collision.body.error.code,'nickname_taken');
        assert.equal((await call('b.profile.test')).status,403);
    });
    await t.test('blocked users can access their own profile; transaction context is cleared', async () => {
        const response=await call('blocked.profile.test');
        assert.equal(response.status,200);
        assert.equal(response.body.blocked,true);
        assert.equal(Object.hasOwn(response.body,'block_reason'),false);
        assert.deepEqual((await withProfileRole(tx => tx.query('SELECT id FROM public.users'))).rows, []);
    });
});
