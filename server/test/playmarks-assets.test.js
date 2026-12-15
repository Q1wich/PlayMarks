import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createPlatformServices} from '../src/playmarks-assets.js';
const projectRef='devproject0123456789';
const key='sb_secret_test_only_placeholder_12345678';
const png=Buffer.from('89504e470d0a1a0a0000000d4948445200000001','hex');
const uuid='729e45cd-cef8-4411-845e-8087b78d308f';

test('image upload rejects non-images and server removal stays in PlayMarks paths',async()=>{
    const calls=[];
    const svc=createPlatformServices({projectRef,secret:key,fetcher:async(url,opts)=>{
        calls.push([url,opts]);return new Response('{}',{status:200});
    }});
    await assert.rejects(svc.assets.save({kind:'avatars',bytes:Buffer.from('<html>unsafe</html>'),contentType:'image/png'}),{code:'invalid_image'});
    await assert.rejects(svc.assets.save({kind:'unknown',bytes:png,contentType:'image/png'}),{code:'invalid_image'});
    await svc.assets.remove('catalog/rabbit-and-steel/cover.jpg');
    await svc.assets.remove('avatars/../unrelated.png');
    assert.equal(calls.length,0);
    const path=await svc.assets.save({kind:'avatars',bytes:png,contentType:'image/png'});
    assert.match(path,/^avatars\/[0-9a-f-]{36}\.png$/);
    assert.ok(calls[0][0].endsWith('/storage/v1/object/playmarks-media/'+path));
    assert.equal(calls[0][1].redirect,'error');
    assert.equal(calls[0][1].headers.apikey,key);
    await svc.assets.remove(path);
    assert.deepEqual(JSON.parse(calls[1][1].body),{prefixes:[path]});
});

test('Auth cleanup only accepts a canonical ID and uses the admin endpoint internally',async()=>{
    const requests=[];
    const svc=createPlatformServices({projectRef,secret:key,fetcher:async(url,opts)=>{
        requests.push([url,opts]);return new Response('{}',{status:404});
    }});
    await assert.rejects(svc.deleteAuthUser('../settings'));
    await svc.deleteAuthUser(uuid);
    assert.equal(requests.length,1);
    assert.equal(requests[0][0],'https://'+projectRef+'.supabase.co/auth/v1/admin/users/'+uuid);
    assert.equal(requests[0][1].method,'DELETE');
    assert.equal(requests[0][1].headers.apikey,key);
});
