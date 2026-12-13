const express=require('express');
const db=require('../config/db');
const {requireGateway,getSession}=require('../lib/auth-security');
const router=express.Router();
router.use(requireGateway);
// 회원 전체와 password_hash를 공개하던 조회를 본인 정보 조회로 한정한다.
router.get('/',async(req,res)=>{
 try{
  const user=await getSession(db,req);
  if(!user)return res.status(401).json({error:'로그인 후 이용해 주세요.'});
  res.json({member_id:user.id,member_name:user.name,nickname:user.nickname,email:user.email});
 }catch{return res.status(500).json({error:'회원 정보를 불러오지 못했어요.'});}
});
module.exports=router;
