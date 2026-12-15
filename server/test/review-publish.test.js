import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { openDemoDatabase } from '../src/demo-db.js';
import { readReviewInput, createReviewPublisher } from '../src/review-publish.js';

const testGame='41000000-0000-0000-0000-000000000006';
const archived='41000000-0000-0000-0000-000000000005';
const missingGame='41000000-0000-0000-0000-999999999999';
const demoUser = n => '44000000-0000-0000-0000-' + String(n).padStart(12,'0');
const input={body:'Тестовий відгук',overallScore:0,scores:{gameplay:100}};
test('review validation distinguishes null optional scores from a zero rating', () => {
    assert.deepEqual(readReviewInput(input),{body:input.body,overallScore:0,scores:[null,100,null,null,null]});
    for(const payload of [
        {...input,overallScore:-1},{...input,overallScore:101},{...input,overallScore:'32'},
        {...input,body:'   '},{...input,body:'x'.repeat(5001)},
        {...input,role:'admin'},{...input,scores:{difficulty:4}},{...input,scores:{story:1.5}},
    ]) assert.equal(readReviewInput(payload),null);
});

test('publication is limited to one own review, and locks out blocked or archived cases', async t => {
    const db=await openDemoDatabase();
    let server;
    t.after(async()=>{if(server?.listening)await new Promise(resolve=>server.close(resolve));await db.close();});
    await db.exec(await readFile(new URL('../../database/drafts/003_catalog_read.draft.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('../../database/drafts/005_review_publish.draft.sql',import.meta.url),'utf8'));
    const asRole=(role,sql,params)=>db.transaction(async conn=>{
        assert.ok(['review_write','catalog_read'].includes(role));
        await conn.exec('SET LOCAL ROLE '+role);
        return conn.query(sql,params);
    });
    const { rows:[privileges] }=await db.query(`SELECT
        has_any_column_privilege('review_write','public.reviews','SELECT, INSERT, UPDATE') AS direct,
        has_function_privilege('catalog_read','review_private.publish_review(uuid,uuid,text,smallint,smallint,smallint,smallint,smallint,smallint)','EXECUTE') AS catalog_exec`);
    assert.deepEqual(privileges,{direct:false,catalog_exec:false});
    await assert.rejects(asRole('review_write','SELECT id FROM public.reviews',[]), e=>e.code==='42501');
    await assert.rejects(asRole('review_write','SELECT id FROM auth.users',[]), e=>e.code==='42501');
    const publisher=createReviewPublisher({query:(sql,params)=>asRole('review_write',sql,params)});
    server=createApp({query:(sql,params)=>asRole('catalog_read',sql,params)}, { reviewPublication:{
        publish:publisher,
        verifyAccessToken:async s=>({ 'author.a.jwt':demoUser(17),'author.b.jwt':demoUser(18),
            'author.c.jwt':demoUser(19),'author.d.jwt':demoUser(20),'author.e.jwt':demoUser(1),
            'blocked.a.jwt':demoUser(12),'deleted.a.jwt':demoUser(16) })[s] ?? null,
    }}).listen(0,'127.0.0.1');
    await once(server,'listening');
    const base='http://127.0.0.1:'+server.address().port+'/api/games/';
    async function post(token,id=testGame,body=input){
        const headers={'Content-Type':'application/json'};
        if(token) headers.Authorization='Bearer '+token;
        const response=await fetch(base+id+'/reviews',{method:'POST',headers,body:JSON.stringify(body)});
        return {status:response.status,body:await response.json()};
    }
    await t.test('authorization and validation fixtures',async()=>{
        for(const [token,game,status,code,body] of [
            [null,testGame,401,'unauthenticated'],['forged.a.jwt',testGame,401,'unauthenticated'],
            ['deleted.a.jwt',testGame,403,'profile_required'],['blocked.a.jwt',testGame,403,'account_blocked'],
            ['author.a.jwt',archived,409,'game_archived'],['author.a.jwt',missingGame,404,'game_not_found'],
            ['author.a.jwt',testGame,400,'invalid_review',{...input,userId:demoUser(20)}],
        ]){const output=await post(token,game,body);assert.equal(output.status,status);assert.equal(output.body.error.code,code);}
    });
    await t.test('simultaneous first publications yield one visible row and one duplicate',async()=>{
        const pair=await Promise.all([post('author.a.jwt'),post('author.a.jwt')]);
        assert.deepEqual(pair.map(x=>x.status).sort(),[201,409]);
        assert.equal(pair.find(x=>x.status===409).body.error.code,'review_exists');
        const response=await fetch(base+testGame+'/reviews');
        const visible=await response.json();
        assert.equal(visible.total,1);
        assert.equal(visible.items[0].overallScore,0);
        assert.equal(visible.items[0].scores.story,null);
        assert.equal(visible.items[0].scores.gameplay,100);
        assert.equal((await (await fetch(base+testGame)).json()).rating.average,null);
    });
    await t.test('fifth visible score makes the rating available and keeps criteria independent',async()=>{
        for(const token of ['author.b.jwt','author.c.jwt','author.d.jwt','author.e.jwt']) assert.equal((await post(token,testGame,{body:'Інший відгук',overallScore:100})).status,201);
        const game=await (await fetch(base+testGame)).json();
        assert.deepEqual(game.rating,{count:5,average:80});
        assert.deepEqual(game.criteria.gameplay,{count:1,average:null});
    });
});
