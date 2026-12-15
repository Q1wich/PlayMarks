import assert from 'node:assert/strict';
import { test } from 'node:test';
import { request, friendlyError, safeReturn, validNickname } from '../src/services.js';

test('profile request sends bearer and nickname only', async () => {
    const result = await request('/api/profile', { token:'token', nickname:'Нік', fetcher:async (path, options) => {
        assert.equal(path, '/api/profile');
        assert.equal(options.method, 'POST');
        assert.deepEqual(options.headers, { Accept:'application/json', Authorization:'Bearer token','Content-Type':'application/json' });
        assert.deepEqual(JSON.parse(options.body), { nickname:'Нік' });
        return Response.json({ id:'profile' },{status:201});
    } });
    assert.deepEqual(result,{id:'profile'});
});
test('profile-required and nickname conflict preserve server codes', async () => {
    for (const [status,code] of [[403,'profile_required'],[409,'nickname_taken']]) {
        await assert.rejects(request('/api/profile',{fetcher:async()=>Response.json({error:{code}},{status})}),
            error=>error.status===status&&error.code===code);
    }
    assert.match(friendlyError({code:'nickname_taken'}), /зайнятий/);
    assert.equal(typeof friendlyError({code:'__proto__'}), 'string');
});
test('nickname validation agrees with backend, including Unicode', () => {
    assert.equal(validNickname('  Гравець  '),true);
    assert.equal(validNickname('😀😀😀'),true);
    assert.equal(validNickname('  а '),false);
    assert.equal(validNickname('аб\u0000в'),false);
    assert.equal(validNickname('і'.repeat(25)),false);
});
test('auth redirects only to the local catalogue, optionally with query', () => {
    assert.equal(safeReturn('/?q=Dota+2&page=2'),'/?q=Dota+2&page=2');
    for(const path of ['//example.com','https://example.com','/login','/\\example.com','/?q=a\nb',null]) {
        assert.equal(safeReturn(path),'/');
    }
});
