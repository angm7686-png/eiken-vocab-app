// LEXA ペア連続記録 API (Netlify Functions + Blobs) — Space版v1.6と同仕様
// GET  /.netlify/functions/pair?id=...            -> PairStatus
// POST /.netlify/functions/pair {id,name,days}    -> 招待コード発行 PairStatus(inviting)
// PUT  /.netlify/functions/pair {action:"join",code,id,name,days} -> ペア成立 PairStatus(paired)
// PUT  /.netlify/functions/pair {action:"report",id,name,days}    -> 学習日を報告して PairStatus
// PUT  /.netlify/functions/pair {action:"cancel"|"leave",id}      -> 招待取消/ペア解消(冪等)
// PairStatus={state,inviteCode,code,members,startDay,myName,partnerName,streakDays,
//   freezeUsed,totalBothDays,since,todayMe,todayPartner,week:[{date,weekday,me,partner,counted}]}
import { getStore } from "@netlify/blobs";
const STORE_NAME="lexa-pair";
const CHARS="ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CORS={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,PUT,OPTIONS","access-control-allow-headers":"content-type"};
function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",...CORS}});}
const validId=id=>typeof id==="string"&&/^[A-Za-z0-9-]{8,80}$/.test(id);
const validName=n=>typeof n==="string"&&n.trim()&&[...n.trim()].length<=20&&!/[\u0000-\u001f\u007f]/.test(n);
const jstToday=()=>new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
function shiftDay(key,n){const d=new Date(key+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function mondayOf(key){const d=new Date(key+"T00:00:00Z");d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);}
function cleanDays(days){
  if(!Array.isArray(days))return null;
  const today=jstToday(),out=new Set();
  for(const d of days){
    if(typeof d!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(d))return null;
    const dt=new Date(d+"T00:00:00Z");
    if(isNaN(dt)||dt.toISOString().slice(0,10)!==d)return null;
    if(d<=today)out.add(d);
  }
  return [...out].sort().slice(-400);
}
async function getMember(store,id){
  return (await store.get("member:"+id,{type:"json"}).catch(()=>null))||
    {id,name:"",days:[],inviteCode:null,pairId:null};
}
async function saveMember(store,m){await store.setJSON("member:"+m.id,m);}
function applyReport(m,body){
  if(body.name!==undefined){
    if(!validName(body.name))return false;
    m.name=body.name.trim();
  }
  if(body.days!==undefined){
    const days=cleanDays(body.days);
    if(!days)return false;
    m.days=[...new Set([...(m.days||[]),...days])].sort().slice(-400);
  }
  return true;
}
async function status(store,me){
  const today=jstToday(),mon=mondayOf(today),labels=["月","火","水","木","金","土","日"];
  const base={state:"none",inviteCode:null,code:null,members:null,startDay:null,
    myName:me.name||null,partnerName:null,streakDays:0,freezeUsed:false,totalBothDays:0,
    since:null,todayMe:(me.days||[]).includes(today),todayPartner:false,
    week:labels.map((weekday,i)=>{const date=shiftDay(mon,i);
      return {date,weekday,me:(me.days||[]).includes(date),partner:false,counted:false};})};
  if(me.inviteCode&&!me.pairId)
    return {...base,state:"inviting",inviteCode:me.inviteCode,code:me.inviteCode};
  if(!me.pairId)return base;
  const pair=await store.get("pair:"+me.pairId,{type:"json"}).catch(()=>null);
  if(!pair)return base;
  const partnerRef=pair.members.find(x=>x.id!==me.id);
  const partner=partnerRef?await getMember(store,partnerRef.id):{name:"",days:[]};
  const myDays=new Set(me.days||[]),ptDays=new Set(partner.days||[]);
  const both=d=>d>=pair.startDay&&myDays.has(d)&&ptDays.has(d);
  let totalBothDays=0;
  for(const d of myDays)if(both(d))totalBothDays++;
  let cur=both(today)?today:shiftDay(today,-1),streakDays=0,freezeUsed=false;
  for(let i=0;i<400;i++){
    if(both(cur)){streakDays++;cur=shiftDay(cur,-1);}
    else if(!freezeUsed&&streakDays>0&&both(shiftDay(cur,-1))){
      freezeUsed=true;cur=shiftDay(cur,-1);}
    else break;
  }
  return {...base,state:"paired",code:pair.code||null,
    members:pair.members.map(x=>({id:x.id,name:x.id===me.id?(me.name||x.name):(partner.name||x.name)})),
    startDay:pair.startDay,since:pair.startDay,
    partnerName:partner.name||partnerRef?.name||null,
    streakDays,freezeUsed,totalBothDays,
    todayPartner:ptDays.has(today),
    week:labels.map((weekday,i)=>{const date=shiftDay(mon,i);
      return {date,weekday,me:myDays.has(date),partner:ptDays.has(date),
        counted:date>=pair.startDay};})};
}
export default async(req)=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:CORS});
  const store=getStore({name:STORE_NAME,consistency:"strong"});
  const url=new URL(req.url);
  try{
    if(req.method==="GET"){
      const id=url.searchParams.get("id")||"";
      if(!validId(id))return json({error:"idが不正です"},400);
      return json(await status(store,await getMember(store,id)));
    }
    if(req.method!=="POST"&&req.method!=="PUT")
      return json({error:"Method not allowed"},405);
    let body;try{body=await req.json();}catch{return json({error:"JSONが不正です"},400);}
    if(!validId(body?.id))return json({error:"idが不正です"},400);
    const me=await getMember(store,body.id);
    const action=req.method==="POST"?"invite":(body.action||(body.code?"join":"report"));

    if(action==="invite"){
      if(!validName(body.name))return json({error:"ニックネームは1〜20文字にしてね"},400);
      if(me.pairId)return json({error:"もうペアを組んでるよ。組み直すときは先にペアを解消してね。"},409);
      if(!applyReport(me,body))return json({error:"学習日のデータが不正です"},400);
      if(me.inviteCode)await store.delete("invite:"+me.inviteCode).catch(()=>{});
      let code=null;
      for(let t=0;t<8&&!code;t++){
        const c=Array.from({length:6},()=>CHARS[Math.floor(Math.random()*CHARS.length)]).join("");
        const exists=await store.get("invite:"+c,{type:"json"}).catch(()=>null);
        if(!exists){code=c;await store.setJSON("invite:"+c,
          {code:c,member:{id:me.id,name:me.name},createdAt:new Date().toISOString()});}
      }
      if(!code)return json({error:"コード発行に失敗しました。もう一度試してね"},500);
      me.inviteCode=code;await saveMember(store,me);
      return json(await status(store,me),201);
    }
    if(action==="join"){
      const code=typeof body.code==="string"?body.code.trim().toUpperCase():"";
      if(!/^[A-Z0-9]{6}$/.test(code))return json({error:"ペアコードは6文字だよ"},400);
      if(!validName(body.name))return json({error:"ニックネームは1〜20文字にしてね"},400);
      const invite=await store.get("invite:"+code,{type:"json"}).catch(()=>null);
      if(!invite)return json({error:"そのペアコードが見つかりません"},404);
      if(invite.member.id===me.id)return json({error:"自分のコードではペアを組めないよ"},400);
      if(me.pairId)return json({error:"もうペアを組んでるよ。組み直すときは先にペアを解消してね。"},409);
      const partner=await getMember(store,invite.member.id);
      if(partner.pairId)return json({error:"相手はもうペアを組んでるよ"},409);
      if(!applyReport(me,body))return json({error:"学習日のデータが不正です"},400);
      partner.name=invite.member.name||partner.name;
      const pair={id:"p"+Date.now().toString(36)+code.toLowerCase(),code,
        members:[{id:partner.id,name:partner.name},{id:me.id,name:me.name}],
        startDay:jstToday(),createdAt:new Date().toISOString()};
      await store.setJSON("pair:"+pair.id,pair);
      partner.pairId=pair.id;partner.inviteCode=null;await saveMember(store,partner);
      me.pairId=pair.id;
      if(me.inviteCode&&me.inviteCode!==code)
        await store.delete("invite:"+me.inviteCode).catch(()=>{});
      me.inviteCode=null;await saveMember(store,me);
      await store.delete("invite:"+code).catch(()=>{});
      return json(await status(store,me));
    }
    if(action==="report"){
      if(body.name!==undefined&&!validName(body.name))
        return json({error:"ニックネームは1〜20文字にしてね"},400);
      if(!applyReport(me,body))return json({error:"学習日のデータが不正です"},400);
      await saveMember(store,me);
      return json(await status(store,me));
    }
    if(action==="cancel"){
      if(me.inviteCode)await store.delete("invite:"+me.inviteCode).catch(()=>{});
      me.inviteCode=null;await saveMember(store,me);
      return json(await status(store,me));
    }
    if(action==="leave"){
      if(me.pairId){
        const pair=await store.get("pair:"+me.pairId,{type:"json"}).catch(()=>null);
        if(pair)for(const ref of pair.members){
          const m=await getMember(store,ref.id);
          if(m.pairId===pair.id){m.pairId=null;await saveMember(store,m);}
        }
        await store.delete("pair:"+me.pairId).catch(()=>{});
      }
      me.pairId=null;await saveMember(store,me);
      return json(await status(store,me));
    }
    return json({error:"actionが不正です"},400);
  }catch(err){console.error("pair failed",err);
    return json({error:"ペア連続記録の処理に失敗しました"},500);}
};
