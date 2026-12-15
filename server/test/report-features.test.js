import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import express from 'express';
import {once} from 'node:events';
import {createReportFeaturesRouter} from '../src/report-features.js';
import {openDemoDatabase} from '../src/demo-db.js';

const u=n=>'44000000-0000-0000-0000-'+String(n).padStart(12,'0');
test('report and recheck workflow as the restricted web role',async()=>{
 const db=await openDemoDatabase();
 try{
  await db.exec('CREATE ROLE test_report_gateway NOLOGIN; CREATE SCHEMA IF NOT EXISTS playmarks_private; GRANT USAGE ON SCHEMA playmarks_private TO test_report_gateway;');
  const sql=(await readFile(new URL('../../database/drafts/010_reports.draft.sql',import.meta.url),'utf8')).replace(/TO playmarks_write;/g,'TO test_report_gateway;');
  await db.exec(sql);
  await db.query("UPDATE public.users SET role='moderator' WHERE auth_user_id=$1",[u(19)]);
  const review=async n=>(await db.query('SELECT r.id FROM public.reviews r JOIN public.users u ON u.id=r.user_id WHERE u.auth_user_id=$1',[u(n)])).rows[0].id;
  const act=(actor,action,id,data={})=>db.transaction(async tx=>{
   await tx.exec('SET LOCAL ROLE test_report_gateway');
   const {rows:[{result}]}=await tx.query('SELECT playmarks_private.report_action($1,$2,$3,$4) AS result',[u(actor),action,id,JSON.stringify(data)]);
   return result;
  });
  const visible=await review(1),hidden=await review(13);
  await assert.rejects(act(1,'queue',null),{code:'RM403'});
  await assert.rejects(act(1,'create',visible,{targetType:'review',category:'spam'}),{code:'RM403'});
  const payload={targetType:'review',category:'spam'};
  const report=await act(20,'create',visible,payload);
  await assert.rejects(act(20,'create',visible,payload),{code:'RM409'});
  assert.ok((await act(19,'queue',null)).reports.some(r=>r.id===report.id));
  await assert.rejects(act(19,'resolve',report.id,{resolution:'action_taken'}),{code:'RM409'});
  await assert.rejects(act(19,'hide',hidden,{reportId:report.id}),{code:'RM409'});
  assert.equal((await act(19,'hide',visible,{reportId:report.id})).state,'hidden');
  assert.equal((await act(19,'resolve',report.id,{resolution:'action_taken'})).state,'resolved');
  assert.equal((await act(13,'submit',hidden)).state,'pending_review');
  assert.equal((await act(13,'withdraw',hidden)).state,'hidden');
  await act(13,'submit',hidden);
  await db.query('UPDATE public.games SET archived_at=now() WHERE id=(SELECT game_id FROM public.reviews WHERE id=$1)',[hidden]);
  await assert.rejects(act(19,'approve',hidden),{code:'RM409'});
  await db.query('UPDATE public.games SET archived_at=NULL WHERE id=(SELECT game_id FROM public.reviews WHERE id=$1)',[hidden]);
  assert.equal((await act(19,'approve',hidden)).state,'visible');
  const profile=(await db.query('SELECT id FROM public.users WHERE auth_user_id=$1',[u(1)])).rows[0].id;
  const rp=await act(20,'create',profile,{targetType:'profile',profilePart:'avatar',category:'inappropriate'});
  assert.equal((await act(19,'reset_avatar',profile,{reportId:rp.id})).state,'reset');
  assert.equal((await db.query('SELECT avatar_path FROM public.users WHERE id=$1',[profile])).rows[0].avatar_path,null);
  const dbRole={query:(sql,args)=>db.transaction(async tx=>{
   await tx.exec('SET LOCAL ROLE test_report_gateway');return tx.query(sql,args);
  })};
  const app=express(); app.use('/api',createReportFeaturesRouter({db:dbRole,verifyAccessToken:async token=>token==='staff.a.jwt'?u(19):null}));
  const server=app.listen(0,'127.0.0.1');
  try{
    await once(server,'listening');
    const base='http://127.0.0.1:'+server.address().port+'/api/moderation/reports';
    assert.equal((await fetch(base)).status,401);
    const res=await fetch(base,{headers:{Authorization:'Bearer staff.a.jwt'}});
    assert.equal(res.status,200);
    assert.ok((await res.json()).reports.some(r=>r.id===rp.id));
  }finally{await new Promise(resolve=>server.close(resolve));}
 }finally{await db.close();}
});

