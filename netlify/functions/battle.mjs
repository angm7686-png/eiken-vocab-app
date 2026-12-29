// LEXA 友だち対戦 API (Netlify Functions + Blobs)
// POST /.netlify/functions/battle {name,wordIds:[10],answers:[10],score} -> {code,...} 対戦作成(作成者の結果つき)
// GET  /.netlify/functions/battle?code=XXXXXX -> 対戦情報(作成者スコア含む)
// PUT  /.netlify/functions/battle {code,name,answers,score} -> 挑戦者の結果を登録(1人だけ・再提出不可)
import { getStore } from "@netlify/blobs";
const STORE_NAME="lexa-battle";
const CHARS="ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","access-control-allow-origin":"*"}});}
function validName(n){return typeof n==="string"&&n.trim()&&[...n.trim()].length<=20&&!/[\u0000-\u001f\u007f]/.test(n);}
function validPlay(b){
  return validName(b?.name)&&Array.isArray(b.answers)&&b.answers.length===10&&
    b.answers.every(a=>typeof a==="string"&&a.length<=60)&&
    Number.isInteger(b.score)&&b.score>=0&&b.score<=10;
}
function pub(e){return {code:e.code,deck:e.deck||"eiken2",wordIds:e.wordIds,
  host:{name:e.host.name,score:e.host.score,answers:e.host.answers},
  guest:e.guest?{name:e.guest.name,score:e.guest.score,answers:e.guest.answers}:null,
  createdAt:e.createdAt};}
export default async(req)=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,PUT,OPTIONS","access-control-allow-headers":"content-type"}});
  const store=getStore({name:STORE_NAME,consistency:"strong"});
  const url=new URL(req.url);
  try{
    if(req.method==="GET"){
      const code=(url.searchParams.get("code")||"").trim().toUpperCase();
      if(!/^[A-Z0-9]{6}$/.test(code))return json({error:"対戦コードが不正です"},400);
      const e=await store.get("battle:"+code,{type:"json"}).catch(()=>null);
      if(!e)return json({error:"その対戦コードが見つかりません"},404);
      return json(pub(e));
    }
    if(req.method==="POST"||req.method==="PUT"){
      let body; try{body=await req.json();}catch{return json({error:"JSONが不正です"},400);}
      if(req.method==="POST"){
        if(!validPlay(body)||!Array.isArray(body.wordIds)||body.wordIds.length!==10||
           !body.wordIds.every(id=>Number.isInteger(id)&&id>0)||new Set(body.wordIds).size!==10)
          return json({error:"対戦データが不正です"},400);
        let code=null,entry=null;
        for(let t=0;t<8&&!code;t++){
          const c=Array.from({length:6},()=>CHARS[Math.floor(Math.random()*CHARS.length)]).join("");
          const exists=await store.get("battle:"+c,{type:"json"}).catch(()=>null);
          if(!exists){code=c;entry={code:c,deck:"eiken2",wordIds:body.wordIds,
            host:{name:body.name.trim(),score:body.score,answers:body.answers},guest:null,
            createdAt:new Date().toISOString()};
            await store.setJSON("battle:"+c,entry);}
        }
        if(!code)return json({error:"コード発行に失敗しました。もう一度試してね"},500);
        return json(pub(entry),201);
      }
      const code=typeof body?.code==="string"?body.code.trim().toUpperCase():"";
      if(!/^[A-Z0-9]{6}$/.test(code)||!validPlay(body))return json({error:"対戦データが不正です"},400);
      const e=await store.get("battle:"+code,{type:"json"}).catch(()=>null);
      if(!e)return json({error:"その対戦コードが見つかりません"},404);
      if(e.guest)return json({error:"この対戦はもう挑戦済みです"},409);
      e.guest={name:body.name.trim(),score:body.score,answers:body.answers};
      await store.setJSON("battle:"+code,e);
      return json(pub(e));
    }
    return json({error:"Method not allowed"},405);
  }catch(err){console.error("battle failed",err);return json({error:"対戦の処理に失敗しました"},500);}
};
