import express from 'express';
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const actions=new Set(['propose','withdraw','approve','reject','block','unblock','restore','grant','revoke']);
export function createUserAdminRouter({db,verifyAccessToken}) {
 const router=express.Router();
 const path='/staff/accounts';
 const reply=(res,status,code,message)=>res.status(status).json({error:{code,message}});
 async function invoke(req,res,next,act,id,reason,hide) {
  const token=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(req.get('authorization')??'')?.[1];
  if(!token||token.length>8192)return reply(res,401,'unauthenticated','Увійди в акаунт.');
  try {
   const a=await verifyAccessToken(token);
   if(typeof a!=='string'||!uuid.test(a))return reply(res,401,'unauthenticated','Сесія недійсна.');
   const {rows}=await db.query('SELECT playmarks_private.user_admin($1,$2,$3,$4,$5) AS result',[a,act,id,reason,hide]);
   res.json(rows[0].result);
  } catch(e) {
   const found={UA400:[400,'Невірна дія або причина.'],UA403:[403,'Ця дія тобі недоступна.'],UA404:[404,'Запис не знайдено.'],UA409:[409,'Дія більше недоступна для цього запису.'],23505:[409,'Відкрита пропозиція вже існує.']}[e.code];
   if(found)return reply(res,found[0],String(e.code),found[1]);
   next(e);
  }
 }
 router.get(path,(req,res,next)=>invoke(req,res,next,'list',null,null,false));
 router.post(path,express.json({limit:'8kb'}),(req,res,next)=>{
  const b=req.body;
  if(!b||Array.isArray(b)||Object.keys(b).some(k=>!['action','id','reason','hide'].includes(k))||!actions.has(b.action)||!uuid.test(b.id??'')||b.reason!==undefined&&(typeof b.reason!=='string'||[...b.reason].length>1000||b.reason.includes('\0'))||b.hide!==undefined&&typeof b.hide!=='boolean')
   return reply(res,400,'invalid_input','Перевір дію та причину.');
  return invoke(req,res,next,b.action,b.id,b.reason??null,b.hide??false);
 });
 return router;
}