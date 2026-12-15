import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { openDemoDatabase } from '../src/demo-db.js';
import { createReviewPublisher,createReviewOwnerActions } from '../src/review-publish.js';

const game='41000000-0000-0000-0000-000000000001';
const archive='41000000-0000-0000-0000-000000000005';
const auth=n=>'44000000-0000-0000-0000-'+String(n).padStart(12,'0');
const changed={body:'Виправлений текст',overallScore:0,scores:{story:90}};
test('own review can be edited or erased without changing moderation', async t=>{
    const db=await openDemoDatabase();
    let server;
    t.after(async()=>{if(server?.listening)await new Promise(ok=>server.close(ok));await db.close();});
    for(const number of ['005_review_publish','006_review_owner','007_review_republish']){
        await db.exec(await readFile(new URL('../../database/drafts/'+number+'.draft.sql',import.meta.url),'utf8'));
    }
    const limited={query:(sql,params)=>db.transaction(async c=>{await c.exec('SET LOCAL ROLE review_write');return c.query(sql,params);})};
    server=createApp(db,{reviewPublication:{publish:createReviewPublisher(limited),owner:createReviewOwnerActions(limited),
        verifyAccessToken:async token=>({ 'victim.a.jwt':auth(1),'empty.a.jwt':auth(20),'hidden.a.jwt':auth(13),
            'pending.a.jwt':auth(14),'blocked.a.jwt':auth(12) })[token]??null
    }}).listen(0,'127.0.0.1');
    await once(server,'listening');
    const base='http://127.0.0.1:'+server.address().port+'/api/games/';
    async function request(token,method='GET',gameId=game,input){
        const headers={};
        if(token)headers.Authorization='Bearer '+token;
        if(input)headers['Content-Type']='application/json';
        const res=await fetch(base+gameId+'/reviews/mine',{method,headers,body:input&&JSON.stringify(input)});
        return {status:res.status,body:await res.json()};
    }
    await t.test('only own row is returned; fields cannot be smuggled into edits',async()=>{
        assert.equal((await request()).status,401);
        assert.equal((await request('empty.a.jwt')).body.review,null);
        assert.equal((await request('empty.a.jwt','DELETE')).status,404);
        assert.equal((await request('victim.a.jwt','PUT',game,{...changed,moderationState:'visible'})).status,400);
    });
    await t.test('visible edit preserves ID, created state and explicit zero',async()=>{
        const before=(await request('victim.a.jwt')).body.review;
        assert.equal((await request('victim.a.jwt','PUT',game,changed)).status,200);
        const result=(await request('victim.a.jwt')).body.review;
        assert.equal(result.id,before.id);
        assert.equal(result.body,changed.body);
        assert.equal(result.overallScore,0);
        assert.equal(result.scores.gameplay,null);
        assert.equal(result.moderationState,'visible');
    });
    await t.test('hidden edits stay hidden; pending and archived edits are declined',async()=>{
        assert.equal((await request('hidden.a.jwt','PUT',game,changed)).status,200);
        const hidden=(await request('hidden.a.jwt')).body.review;
        assert.equal(hidden.moderationState,'hidden');
        const published=await (await fetch(base+game+'/reviews')).json();
        assert.ok(!published.items.some(x=>x.id===hidden.id));
        assert.equal((await request('pending.a.jwt','PUT',game,changed)).body.error.code,'review_pending');
        assert.equal((await request('victim.a.jwt','PUT',archive,changed)).body.error.code,'game_archived');
        assert.equal((await request('blocked.a.jwt','PUT',game,changed)).body.error.code,'account_blocked');
    });
    await t.test('blocked, archived and pending deletion clears content; repeated deletion is harmless',async()=>{
        for(const [token,g] of [['blocked.a.jwt',game],['victim.a.jwt',archive],['pending.a.jwt',game]]){
            assert.equal((await request(token,'DELETE',g)).status,200);
            assert.equal((await request(token,'DELETE',g)).status,200);
            const after=(await request(token,'GET',g)).body.review;
            assert.equal(after.deleted,true);assert.equal(after.body,null);assert.equal(after.overallScore,null);
            assert.ok(Object.values(after.scores).every(score=>score===null));
        }
        const pending=(await request('pending.a.jwt')).body.review;
        assert.equal(pending.moderationState,'pending_review');
        const {rows:[row]}=await db.query('SELECT submitted_for_review_at FROM public.reviews WHERE id=$1',[pending.id]);
        assert.equal(row.submitted_for_review_at,null);
        const archivedGame=await (await fetch(base+archive)).json();
        assert.deepEqual(archivedGame.rating,{count:0,average:null});
    });
    await t.test('republication reuses the row and never makes a moderated draft public', async()=>{
        async function repost(token,g=game){
            return fetch(base+g+'/reviews',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(changed)});
        }
        for(const [token,state] of [['victim.a.jwt','visible'],['hidden.a.jwt','hidden'],['pending.a.jwt','hidden']]){
            const before=(await request(token)).body.review;
            await request(token,'DELETE');
            const attempts=await Promise.all([repost(token),repost(token)]);
            assert.deepEqual(attempts.map(x=>x.status).sort(),[201,409]);
            const row=(await request(token)).body.review;
            assert.equal(row.id,before.id);
            assert.equal(row.deleted,false);
            assert.equal(row.moderationState,state);
            assert.equal(row.overallScore,0);
            const {rows:[submission]}=await db.query('SELECT submitted_for_review_at FROM public.reviews WHERE id=$1',[row.id]);
            assert.equal(submission.submitted_for_review_at,null);
            const feed=await (await fetch(base+game+'/reviews')).json();
            const items=[...feed.items];
            for(let page=2;page<=feed.totalPages;page++){
                items.push(...(await (await fetch(base+game+'/reviews?page='+page)).json()).items);
            }
            assert.equal(items.some(x=>x.id===row.id),state==='visible');
        }
        assert.equal((await repost('blocked.a.jwt')).status,403);
        assert.equal((await repost('victim.a.jwt',archive)).status,409);
    });
});