import express from 'express';
const uuid=/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const maxAvatar=2*1024*1024;
function imageMatches(b,t){
 if(t==='image/png')return b.length>=33&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 if(t==='image/jpeg')return b.length>=16&&b[0]===255&&b[1]===216&&b[2]===255&&b.at(-2)===255&&b.at(-1)===217;
 return t==='image/webp'&&b.length>=20&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';
}
function error(res,status,code){
 if(status===401)res.set('WWW-Authenticate','Bearer');
 return res.status(status).json({error:{code}});
}
export function createProfileFeaturesRouter({db,verifyAccessToken,assets,deleteAuthUser}){
 const router=express.Router(), json=express.json({limit:'3mb'});
 const noCache=(_req,res,next)=>{res.set('Cache-Control','no-store');next();};
 const get=async(sql,params)=>(await db.query(sql,params)).rows[0]?.value;
 async function auth(req,res,next){
  const token=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(req.get('authorization')??'')?.[1];
  if(!token||token.length>8192)return error(res,401,'unauthenticated');
  let id;
  try{id=await verifyAccessToken(token);}catch{return error(res,503,'auth_unavailable');}
  if(typeof id!=='string'||!uuid.test(id))return error(res,401,'unauthenticated');
  req.profileAuthId=id;next();
 }
 router.get('/profiles/:id',noCache,async(req,res)=>{
  const page=req.query.page??'1';
  if(!uuid.test(req.params.id)||typeof page!=='string'||!/^[1-9]\d{0,5}$/.test(page))return error(res,400,'invalid_profile');
  const value=await get('SELECT playmarks_private.public_profile($1::uuid,$2::int) AS value',[req.params.id,Number(page)]);
  return value?res.json(value):error(res,404,'profile_not_found');
 });
 router.get('/account/me',noCache,auth,async(req,res)=>{
  const value=await get('SELECT playmarks_private.own_profile($1::uuid) AS value',[req.profileAuthId]);
  return value?res.json(value):error(res,404,'profile_not_found');
 });
 const removeAsset=async(path)=>{
  if(!path||!path.startsWith('avatars/'))return true;
  if(!assets?.remove)return false;
  try{await assets.remove(path);return true;}catch{return false;}
 };
 router.patch('/account/me',noCache,auth,json,async(req,res)=>{
  const b=req.body;
  if(!b||typeof b!=='object'||Array.isArray(b)||!Object.keys(b).length||Object.keys(b).some(k=>!['nickname','removeAvatar','avatar'].includes(k))
   ||(b.removeAvatar!==undefined&&b.removeAvatar!==true)||(b.removeAvatar&&b.avatar!==undefined))return error(res,400,'invalid_body');
  let nick=null,picture=null;
  if(b.nickname!==undefined){
   if(typeof b.nickname!=='string')return error(res,400,'invalid_nickname');
   nick=b.nickname.trim();
   if([...nick].length<3||[...nick].length>24||/[\p{Cc}\p{Cf}]/u.test(nick))return error(res,400,'invalid_nickname');
  }
  if(b.avatar!==undefined){
   if(!b.avatar||typeof b.avatar.contentType!=='string'||typeof b.avatar.data!=='string'
    ||b.avatar.data.length>Math.ceil(maxAvatar/3)*4||!b.avatar.data.length||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.avatar.data)
    ||b.avatar.data.length%4!==0)return error(res,400,'invalid_avatar');
   const bytes=Buffer.from(b.avatar.data,'base64');
   if(bytes.length>maxAvatar||!imageMatches(bytes,b.avatar.contentType))return error(res,400,'invalid_avatar');
   const current=await get('SELECT playmarks_private.own_profile($1::uuid) AS value',[req.profileAuthId]);
   if(!current)return error(res,404,'profile_not_found');
   if(current.blocked)return error(res,403,'account_blocked');
   if(!assets?.save)return error(res,503,'assets_unavailable');
   try{picture=await assets.save({kind:'avatars',bytes,contentType:b.avatar.contentType});}catch{return error(res,503,'assets_unavailable');}
   if(!picture?.startsWith('avatars/'))return error(res,503,'assets_unavailable');
  }
  let updated;
  try{updated=await get('SELECT playmarks_private.update_profile($1::uuid,$2::text,$3::boolean,$4::text) AS value',
   [req.profileAuthId,nick,Boolean(b.removeAvatar||picture),picture]);}
  catch(e){await removeAsset(picture);throw e;}
  const cleanupPending=updated?.previousAvatar!==picture&&!(await removeAsset(updated?.previousAvatar));
  res.json({profile:await get('SELECT playmarks_private.own_profile($1::uuid) AS value',[req.profileAuthId]),cleanupPending});
 });
 router.delete('/account/me',noCache,auth,json,async(req,res)=>{
  if(req.body?.confirm!==true)return error(res,400,'confirmation_required');
  if(typeof deleteAuthUser!=='function')return error(res,503,'account_cleanup_unavailable');
  const result=await get('SELECT playmarks_private.delete_account($1::uuid) AS value',[req.profileAuthId]);
  const outcomes=await Promise.allSettled([Promise.resolve().then(()=>deleteAuthUser(req.profileAuthId)),removeAsset(result?.previousAvatar)]);
  const cleanupPending=outcomes.some(x=>x.status==='rejected'||x.value===false);
  res.json({deleted:true,cleanupPending});
 });
 router.use((e,_req,res,next)=>{
  if(e.code==='PF404')return error(res,404,'profile_not_found');
  if(e.code==='PF403')return error(res,403,'account_blocked');
  if(e.code==='23505'&&e.constraint==='users_nickname_ci_uq')return error(res,409,'nickname_taken');
  if(e.type==='entity.parse.failed'||e.type==='entity.too.large')return error(res,400,'invalid_body');
  next(e);
 });
 return router;
}
