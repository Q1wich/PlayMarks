import express from 'express';

const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const messages={
 permission_denied:'Ця дія тобі недоступна.', self_action:'Не можна виконати цю дію щодо себе.',
 target_missing:'Матеріал більше недоступний.', duplicate_report:'Твоя скарга вже очікує на розгляд.',
 state_changed:'Стан уже змінився. Онови список.', game_archived:'Розгляд призупинено, поки гра в архіві.',
 action_required:'Спочатку застосуй дію модерації.', invalid_report:'Перевір категорію та пояснення.',
};
export function createReportFeaturesRouter({db,verifyAccessToken,assets}){
 const router=express.Router();
 const json=express.json({limit:'8kb'});
 const fail=(res,status,code,message=messages[code]??'Не вдалося виконати дію.')=>res.status(status).json({error:{code,message}});
 function act(action,{id=false,body=false,status=200}={}){
  return async(req,res,next)=>{
   const token=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(req.get('authorization')??'')?.[1];
   if(!token||token.length>8192)return fail(res,401,'unauthenticated','Потрібно увійти в акаунт.');
   let auth;
   try{auth=await verifyAccessToken(token);}catch{return fail(res,503,'auth_unavailable','Не вдалося перевірити сесію.');}
   if(!uuid.test(auth??''))return fail(res,401,'unauthenticated','Потрібно увійти в акаунт.');
   const key=id?req.params.id:action==='create'?req.body?.targetId:null;
   if((id||action==='create')&&!uuid.test(key??''))return fail(res,400,'invalid_target');
   const data=body?req.body??{}:{};
   const allowed=action==='create'?['targetId','targetType','profilePart','category','explanation']:action==='resolve'?['resolution','reason']:['reason','reportId'];
   if(typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!allowed.includes(k)||typeof data[k]!=='string'||data[k].includes('\0')||[...data[k]].length>1000)
    || (data.reportId!==undefined&&!uuid.test(data.reportId)))return fail(res,400,'invalid_action');
   try{
    const {rows:[row]}=await db.query('SELECT playmarks_private.report_action($1::uuid,$2::text,$3::uuid,$4::jsonb) AS result',[auth,action,key,JSON.stringify(data)]);
    if(action==='reset_avatar'){
     let cleanupPending=Boolean(row.result.assetToRemove && !assets?.remove);
     if(row.result.assetToRemove && assets?.remove){
      try{await assets.remove(row.result.assetToRemove);}catch{cleanupPending=true;}
     }
     return res.status(status).json({state:row.result.state,cleanupPending});
    }
    return res.status(status).json(row.result);
   }catch(e){const known={RM400:400,RM403:403,RM404:404,RM409:409}[e.code];if(known)return fail(res,known,e.message);next(e);}
  };
 }
 router.post('/reports',json,act('create',{body:true,status:201}));
 router.get('/moderation/reports',act('queue'));
 router.post('/moderation/reports/:id/resolve',json,act('resolve',{id:true,body:true}));
 for(const op of ['submit','withdraw'])router.post('/review-moderation/:id/'+op,act(op,{id:true}));
 for(const op of ['approve','reject','hide'])router.post('/moderation/reviews/:id/'+op,json,act(op,{id:true,body:true}));
 for(const part of ['nickname','avatar'])router.post('/moderation/profiles/:id/reset-'+part,json,act('reset_'+part,{id:true,body:true}));
 router.use((e,_req,res,next)=>['entity.parse.failed','entity.too.large'].includes(e.type)?fail(res,400,'invalid_action'):next(e));
 return router;
}

