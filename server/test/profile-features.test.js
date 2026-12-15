import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import express from 'express';
import {openDemoDatabase} from '../src/demo-db.js';
import {createProfileFeaturesRouter} from '../src/profile-features.js';

test('profiles preserve access boundaries and erase account data transactionally',async t=>{
 const auth=n=>'44000000-0000-0000-0000-'+String(n).padStart(12,'0');
 const db=await openDemoDatabase();
 let server;
 t.after(async()=>{if(server?.listening)await new Promise(ok=>server.close(ok));await db.close();});
 await db.exec('CREATE ROLE playmarks_write; CREATE SCHEMA playmarks_private; GRANT USAGE ON SCHEMA playmarks_private TO playmarks_write;');
 const sql=await readFile(new URL('../../database/drafts/009_profiles.draft.sql',import.meta.url),'utf8');
 await db.exec(sql);await db.exec(sql);
 const deleted=[];
 const router=createProfileFeaturesRouter({
  db:{query:(sql,params)=>db.transaction(async c=>{await c.exec('SET LOCAL ROLE playmarks_write');return c.query(sql,params);})},
  verifyAccessToken:async token=>({'good.a.jwt':auth(1),'blocked.a.jwt':auth(12)})[token]??null,
  deleteAuthUser:async id=>deleted.push(id)
 });
 server=express().use('/api',router).listen(0,'127.0.0.1');
 await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port+'/api';
 async function req(path,token='good.a.jwt',method='GET',payload){
  const res=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(payload?{'Content-Type':'application/json'}:{})},body:payload?JSON.stringify(payload):undefined});
  return {status:res.status,value:await res.json()};
 }
 const owner=(await req('/account/me')).value;
 assert.equal(owner.role,'user');
 const pub=(await req('/profiles/'+owner.id,null)).value;
 assert.equal(pub.id,owner.id);assert.ok(pub.reviews.length>0);assert.ok(pub.reviews.every(x=>x.gameTitle));assert.ok(!Object.hasOwn(pub,'role'));
 assert.equal((await req('/account/me',null)).status,401);
 const blocked=(await req('/account/me','blocked.a.jwt')).value;
 assert.equal(blocked.blocked,true);
 const masked=(await req('/profiles/'+blocked.id,null)).value;
 assert.notEqual(masked.nickname,blocked.nickname);assert.equal(masked.avatarPath,null);
 assert.equal((await req('/account/me','blocked.a.jwt','PATCH',{nickname:'Valid Nick'})).status,403);
 assert.equal((await req('/account/me','good.a.jwt','PATCH',{role:'admin'})).status,400);
 assert.equal((await req('/account/me','good.a.jwt','PATCH',{avatar:{data:'AAAA',contentType:'image/jpeg'}})).status,400);
 const changed=await req('/account/me','good.a.jwt','PATCH',{nickname:'New Tester'});
 assert.equal(changed.value.profile.nickname,'New Tester');
 assert.equal((await req('/account/me','good.a.jwt','DELETE',{})).status,400);
 const before=(await db.query('SELECT id,deleted_by_author_at FROM public.reviews WHERE user_id=$1',[owner.id])).rows;
 assert.equal((await req('/account/me','good.a.jwt','DELETE',{confirm:true})).value.deleted,true);
 assert.deepEqual(deleted,[auth(1)]);
 assert.equal((await req('/profiles/'+owner.id,null)).status,404);
 assert.equal((await req('/account/me')).status,404);
 assert.equal((await db.query("SELECT count(*)::int n FROM public.reviews WHERE user_id=$1 AND (body IS NOT NULL OR overall_score IS NOT NULL OR deleted_by_author_at IS NULL)",[owner.id])).rows[0].n,0);
 for(const r of before.filter(x=>x.deleted_by_author_at)){
  const after=(await db.query('SELECT deleted_by_author_at FROM public.reviews WHERE id=$1',[r.id])).rows[0];
  assert.deepEqual(after.deleted_by_author_at,r.deleted_by_author_at);
 }
 await assert.rejects(db.query("INSERT INTO public.users(auth_user_id,nickname) VALUES($1,'Recreated')",[auth(1)]),{code:'PF404'});
});
