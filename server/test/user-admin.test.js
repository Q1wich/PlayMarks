import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {openDemoDatabase} from '../src/demo-db.js';
const id=(n,base='45000000')=>base+'-0000-0000-0000-'+String(n).padStart(12,'0');
test('staff controls enforce authority and preserve exact hide batches',async t=>{
 const db=await openDemoDatabase();t.after(()=>db.close());
 await db.exec('CREATE ROLE playmarks_write NOLOGIN; CREATE SCHEMA playmarks_private; GRANT USAGE ON SCHEMA playmarks_private TO playmarks_write');
 await db.exec(await readFile(new URL('../../database/drafts/012_user_admin.draft.sql',import.meta.url),'utf8'));
 await db.query("UPDATE public.users SET role='admin' WHERE id=$1",[id(19)]);
 await db.query("UPDATE public.users SET role='moderator' WHERE id IN ($1,$2)",[id(17),id(18)]);
 async function run(n,act,subject=null,why=null,hide=false){
  return db.transaction(async tx=>{
   await tx.exec('SET LOCAL ROLE playmarks_write');
   return (await tx.query('SELECT playmarks_private.user_admin($1,$2,$3,$4,$5) AS res',[id(n,'44000000'),act,subject,why,hide])).rows[0].res;
  });
 }
 await assert.rejects(run(1,'list'),{code:'UA403'});
 await assert.rejects(run(17,'block',id(1),'Rules',true),{code:'UA403'});
 await assert.rejects(run(17,'propose',id(18),'Rules'),{code:'UA409'});
 const p=await run(17,'propose',id(1),'Rules');
 await assert.rejects(run(18,'withdraw',p.id),{code:'UA403'});
 const op=await run(19,'approve',p.id,null,true);
 assert.equal((await db.query('SELECT moderation_state FROM public.reviews WHERE user_id=$1 LIMIT 1',[id(1)])).rows[0].moderation_state,'hidden');
 await assert.rejects(run(19,'restore',op.operationId),{code:'UA409'});
 await run(19,'unblock',id(1));
 assert.ok((await run(19,'list')).batches.some(x=>x.id===op.operationId));
 assert.ok((await run(19,'restore',op.operationId)).restored>0);
 assert.equal((await run(19,'restore',op.operationId)).restored,0);
 const stale=await run(19,'block',id(1),'Rules',true);
 await run(19,'unblock',id(1));
 await db.query("UPDATE public.reviews SET updated_at=clock_timestamp()+interval '1 second' WHERE user_id=$1",[id(1)]);
 assert.equal((await run(19,'restore',stale.operationId)).restored,0);
 await run(19,'grant',id(20));
 assert.ok((await run(19,'list')).users.some(x=>x.id===id(20)&&x.role==='moderator'));
 await run(19,'revoke',id(20));
 const w=await run(17,'propose',id(2),'Rules');
 await run(17,'withdraw',w.id);
 const rejected=await run(17,'propose',id(2),'Rules');
 await run(19,'reject',rejected.id,'Insufficient evidence');
 assert.deepEqual((await run(19,'list')).proposals,[]);
});