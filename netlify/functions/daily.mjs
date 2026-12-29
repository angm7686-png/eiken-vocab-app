// LEXA 今日の1対1対戦 API (Netlify Functions + Blobs) — Space版v1.6と同仕様
// GET  /.netlify/functions/daily?id=...       -> DailyStatus
// POST /.netlify/functions/daily {id,name}    -> 参加・自動マッチ DailyStatus(playing)
// PUT  /.netlify/functions/daily {id,answers:[10]} -> サーバー採点して DailyStatus
// DailyStatus={date,state,myName,opponentName,myScore,opponentScore,outcome,
//   wordIds,questions:[{wordId}],review,record:{wins,losses,draws},recent:[...]}
// 問題はその日全員同じ英検2級 頻出・標準(level<=2)の10問。採点は下の解答表でサーバー側。
import { getStore } from "@netlify/blobs";
const STORE_NAME="lexa-daily";
const CORS={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,PUT,OPTIONS","access-control-allow-headers":"content-type"};
const ANSWERS={"1":"reduce","2":"increase","3":"environment","4":"pollution","5":"energy","6":"recycle","7":"government","8":"society","9":"population","10":"local","11":"health","12":"medicine","13":"disease","14":"exercise","15":"diet","16":"patient","17":"treat","18":"achieve","19":"improve","20":"education","21":"research","22":"experiment","23":"discover","24":"technology","25":"information","26":"company","27":"business","28":"customer","29":"price","30":"product","31":"sell","32":"support","33":"decide","34":"prepare","35":"opportunity","36":"experience","37":"important","38":"necessary","39":"possible","40":"reason","41":"result","42":"opinion","43":"agree","44":"forty","45":"worse","46":"receive","47":"believe","48":"foreign","49":"separate","50":"usually","51":"especially","52":"recently","53":"probably","54":"almost","55":"enough","56":"available","225":"citizen","226":"resident","227":"region","228":"nation","229":"capital","230":"culture","231":"tradition","232":"festival","233":"religion","234":"peace","235":"leader","236":"organization","237":"service","238":"system","239":"project","240":"century","241":"generation","242":"youth","243":"safety","244":"danger","245":"accident","246":"disaster","247":"earthquake","248":"flood","249":"nature","250":"forest","251":"ocean","252":"island","253":"weather","254":"temperature","255":"plastic","256":"law","257":"public","258":"private","259":"crime","260":"traffic","261":"national","262":"international","263":"human","264":"member","265":"brain","266":"heart","267":"blood","268":"bone","269":"muscle","270":"pain","271":"injury","272":"illness","273":"fever","274":"cough","275":"headache","276":"stomach","277":"dentist","278":"surgery","279":"drug","280":"alcohol","281":"smoking","282":"sleep","283":"weight","284":"physical","285":"medical","286":"care","287":"cure","288":"breathe","289":"vitamin","290":"protein","291":"sugar","292":"salt","293":"fresh","294":"active","295":"relax","296":"rest","297":"healthy","298":"sick","299":"tired","300":"breath","301":"subject","302":"grammar","303":"spelling","304":"exam","305":"score","306":"grade","307":"homework","308":"library","309":"novel","310":"author","311":"university","312":"college","313":"degree","314":"graduate","315":"skill","316":"training","317":"course","318":"internet","319":"website","320":"machine","321":"robot","322":"space","323":"planet","324":"animal","325":"plant","326":"insect","327":"remember","328":"forget","329":"understand","330":"practice","331":"lesson","332":"question","333":"answer","334":"problem","335":"example","336":"sentence","337":"letter","338":"science","339":"history","340":"geography","341":"office","342":"worker","343":"manager","344":"employee","345":"salary","346":"bank","347":"market","348":"trade","349":"cost","350":"spend","351":"borrow","352":"lend","353":"debt","354":"tax","355":"bill","356":"cash","357":"ticket","358":"travel","359":"hotel","360":"restaurant","361":"menu","362":"order","363":"farmer","364":"factory","365":"meeting","366":"report","367":"success","368":"effort","369":"goal","370":"dream","371":"fail","372":"job","373":"profit","374":"sale","375":"rent","376":"career","377":"afraid","378":"surprised","379":"excited","380":"interested","381":"boring","382":"funny","383":"polite","384":"honest","385":"brave","386":"shy","387":"quiet","388":"busy","389":"difficult","390":"simple","391":"beautiful","392":"careful","393":"early","394":"enjoy","395":"hope","396":"wish","397":"finish","398":"arrive","399":"leave","400":"return","401":"visit","402":"introduce","403":"speech","404":"notice","405":"emotion","406":"touch","407":"smell","408":"taste","409":"parent","410":"neighbor","411":"holiday","412":"pleasure","413":"however","414":"therefore","415":"although","416":"instead","417":"besides","418":"meanwhile","419":"otherwise","420":"finally","421":"suddenly","422":"immediately","423":"actually","424":"perhaps","425":"certain","426":"fact","427":"truth","428":"correct","429":"mistake","430":"choice","431":"choose","432":"purpose","433":"chance","434":"risk","435":"idea","436":"thought","437":"mind","438":"memory","439":"imagine","440":"explain","441":"describe","442":"discuss","443":"mention","444":"express","445":"realize","446":"recognize","447":"recommend","448":"promise","1331":"vote","1332":"court","1333":"victim","1334":"fuel","1335":"power","1337":"solar","1338":"storm","1339":"season","1340":"adult","1341":"birth","1342":"weapon","1343":"attack","1345":"defend","1346":"police","1347":"highway","1348":"bridge","1349":"tunnel","1350":"harbor","1352":"soil","1353":"village","1354":"virus","1355":"smoke","1356":"nurse","1357":"treatment","1358":"height","1360":"pharmacy","1361":"prescription","1362":"recovery","1363":"infant","1364":"fat","1365":"thirsty","1366":"hungry","1368":"delicious","1369":"flavor","1370":"ingredient","1371":"calorie","1372":"body","1373":"meal","1375":"tooth","1376":"shoulder","1377":"language","1378":"scientist","1379":"earth","1380":"lecture","1381":"textbook","1383":"pass","1384":"succeed","1385":"percent","1386":"total","1387":"level","1388":"type","1390":"form","1391":"shape","1392":"size","1393":"process","1394":"program","1395":"talent","1396":"principal","1398":"chapter","1399":"paragraph","1400":"payment","1401":"staff","1402":"team","1403":"schedule","1404":"store","1406":"trip","1407":"purchase","1408":"save","1409":"loss","1410":"economic","1411":"financial","1413":"commercial","1414":"credit","1415":"expensive","1416":"cheap","1417":"offer","1418":"delivery","1419":"worry","1421":"pleasant","1422":"comfortable","1423":"convenient","1424":"familiar","1425":"strange","1426":"ordinary","1427":"special","1429":"general","1430":"normal","1431":"usual","1432":"similar","1433":"different","1434":"main","1436":"major","1437":"minor","1438":"current","1439":"modern","1440":"global","1441":"tour","1442":"passport","1444":"luggage","1445":"various","1446":"aim","1447":"target","1448":"view","1449":"sense","1450":"meaning","1452":"value","1453":"quality","1454":"quantity","1455":"detail","1456":"article","1457":"term","1459":"expression","1460":"statement","1461":"topic","1462":"news","1463":"story","1464":"message","1465":"decision","1467":"conclusion","1468":"summary","57":"consume","58":"shortage","59":"waste","60":"issue","61":"affect","62":"effect","63":"protect","64":"develop","65":"prevent","66":"symptom","67":"recover","68":"mental","69":"stress","70":"habit","71":"benefit","72":"advantage","73":"employ","74":"industry","75":"economy","76":"advertise","77":"require","78":"particular","79":"extremely","80":"seldom","81":"ideal","82":"compare","83":"suggest","84":"consider","85":"solution","86":"challenge","87":"ability","88":"knowledge","89":"method","90":"data","91":"device","92":"communication","93":"behavior","94":"attitude","95":"confident","96":"nervous","97":"satisfied","98":"disappointed","99":"encourage","100":"influence","101":"community","102":"volunteer","103":"elderly","104":"facility","105":"transportation","106":"access","107":"resource","108":"climate","109":"species","110":"laboratory","111":"accurate","112":"efficient","505":"abroad","506":"border","507":"campaign","508":"ceremony","509":"charity","510":"coast","511":"crowd","512":"custom","513":"damage","514":"decrease","515":"demand","516":"destroy","517":"duty","518":"garbage","519":"gather","520":"guard","521":"harm","522":"immigrant","523":"inhabitant","524":"justice","525":"mayor","526":"military","527":"minister","528":"minority","529":"native","530":"origin","531":"passenger","532":"permission","533":"prison","534":"protest","535":"provide","536":"punish","537":"refuse","538":"rescue","539":"respect","540":"reward","541":"role","542":"rule","543":"shelter","544":"soldier","545":"ache","546":"ambulance","547":"appetite","548":"avoid","549":"bandage","550":"blind","551":"cancer","552":"chest","553":"clinic","554":"deaf","555":"death","556":"depressed","557":"digest","558":"disabled","559":"drown","560":"emergency","561":"faint","562":"fitness","563":"flu","564":"heal","565":"hospital","566":"hurt","567":"injure","568":"lung","569":"nerve","570":"operation","571":"organ","572":"poison","573":"pregnant","574":"remedy","575":"skin","576":"sore","577":"swallow","578":"sweat","579":"throat","580":"wound","581":"analyze","582":"ancient","583":"astronaut","584":"atmosphere","585":"atom","586":"audience","587":"average","588":"biology","589":"cell","590":"chemical","591":"chemistry","592":"continent","593":"create","594":"creature","595":"cycle","596":"design","597":"diagram","598":"dictionary","599":"direction","600":"disappear","601":"discovery","602":"distance","603":"divide","604":"ecology","605":"electricity","606":"element","607":"engineer","608":"entire","609":"evolution","610":"examine","611":"exist","612":"expand","613":"expert","614":"explore","615":"extinct","616":"factor","617":"figure","618":"fossil","619":"function","620":"galaxy","621":"account","622":"afford","623":"agency","624":"agreement","625":"amount","626":"bargain","627":"boss","628":"branch","629":"brand","630":"charge","631":"clerk","632":"client","633":"compete","634":"contract","635":"deal","636":"deliver","637":"department","638":"discount","639":"earn","640":"employer","641":"expense","642":"export","643":"fare","644":"finance","645":"firm","646":"goods","647":"hire","648":"import","649":"income","650":"insurance","651":"invest","652":"item","653":"license","654":"loan","655":"manufacture","656":"merchant","657":"admire","658":"adventure","659":"anger","660":"annoy","661":"anxious","662":"apologize","663":"appreciate","664":"ashamed","665":"astonish","666":"awkward","667":"blame","668":"bother","669":"calm","670":"celebrate","671":"cheer","672":"comfort","673":"complain","674":"compliment","675":"concern","676":"confuse","677":"congratulate","678":"courage","679":"cruel","680":"delight","681":"deny","682":"depend","683":"deserve","684":"desire","685":"disappoint","686":"doubt","687":"eager","688":"embarrass","689":"entertain","690":"envy","691":"excuse","692":"exhausted","693":"admit","694":"adopt","695":"advance","696":"alternative","697":"ambition","698":"announce","699":"apparent","700":"appeal","701":"approach","702":"appropriate","703":"approve","704":"argue","705":"aspect","706":"attempt","707":"aware","708":"balance","709":"barrier","710":"basis","711":"behave","712":"belong","713":"brief","714":"capable","715":"capacity","716":"category","717":"cause","718":"claim","719":"combine","720":"comment","721":"commit","722":"common","723":"complete","724":"complex","725":"concept","726":"condition","727":"confirm","728":"conflict","1791":"political","1792":"judge","1793":"criminal","1795":"punishment","1796":"penalty","1797":"arrest","1798":"witness","1799":"freedom","1800":"independence","1801":"revolution","1803":"treaty","1804":"district","1805":"suburb","1806":"transport","1807":"vehicle","1808":"parliament","1810":"congress","1811":"jury","1812":"party","1813":"nuclear","1814":"surgeon","1815":"dose","1816":"allergy","1818":"tissue","1819":"gene","1820":"relief","1821":"suffer","1822":"severe","1823":"fatal","1825":"lifespan","1826":"hormone","1827":"calcium","1828":"iron","1829":"oxygen","1830":"pulse","1831":"digestion","1833":"heartbeat","1834":"eyesight","1835":"hearing","1836":"tear","1837":"scholar","1838":"professor","1839":"seminar","1841":"thesis","1842":"essay","1843":"assignment","1844":"vocabulary","1845":"pronunciation","1846":"literature","1848":"poetry","1849":"mathematics","1850":"physics","1851":"proof","1852":"observe","1853":"measure","1854":"calculate","1856":"estimate","1857":"predict","1858":"invention","1859":"gravity","1860":"interest","1861":"stock","1862":"wage","1864":"pension","1865":"unemployment","1866":"union","1867":"strike","1868":"profession","1869":"occupation","1871":"qualification","1872":"supply","1873":"surplus","1874":"package","1875":"receipt","1876":"property","1877":"housing","1879":"apartment","1880":"employment","1881":"share","1882":"accommodation","1883":"mood","1884":"temper","1886":"personality","1887":"character","1888":"lifestyle","1889":"routine","1890":"appointment","1891":"marriage","1892":"wedding","1894":"divorce","1895":"couple","1896":"friendship","1897":"relationship","1898":"donation","1899":"advice","1900":"suggestion","1902":"request","1903":"invitation","1904":"conversation","1905":"gratitude","1906":"belief","1907":"faith","1909":"possibility","1910":"probability","1911":"consequence","1912":"procedure","1913":"strategy","1914":"principle","1915":"standard","1917":"rate","1918":"ratio","1919":"proportion","1920":"percentage","1921":"sum","1922":"difference","1923":"comparison","1925":"contrast","1926":"disadvantage","1927":"worth","1928":"significance"};
function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",...CORS}});}
const validId=id=>typeof id==="string"&&/^[A-Za-z0-9-]{8,80}$/.test(id);
const validName=n=>typeof n==="string"&&n.trim()&&[...n.trim()].length<=20&&!/[\u0000-\u001f\u007f]/.test(n);
const jstToday=()=>new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
const norm=s=>String(s??"").trim().toLowerCase().replace(/\s+/g," ");
async function loadDay(store,date){
  return await store.get("daily:"+date,{type:"json"}).catch(()=>null);
}
async function saveDay(store,rec){
  await store.setJSON("daily:"+rec.date,rec);
  const idx=(await store.get("index",{type:"json"}).catch(()=>null))||[];
  if(!idx.includes(rec.date)){
    idx.push(rec.date);idx.sort();
    await store.setJSON("index",idx.slice(-120));
  }
}
function matchOf(rec,id){
  const m=(rec?.matches||[]).find(x=>x.a===id||x.b===id);
  if(!m)return null;
  const oppId=m.a===id?m.b:m.a;
  return {match:m,oppId,
    me:rec.entries.find(e=>e.id===id)||null,
    opp:oppId?rec.entries.find(e=>e.id===oppId)||null:null};
}
function outcomeOf(rec,id,isToday){
  const f=matchOf(rec,id);
  if(!f||!f.me)return null;
  if(!f.oppId)return null; // 相手なしは決着なし
  if(f.me.score===null||f.me.score===undefined)
    return !isToday&&f.opp&&f.opp.score!==null&&f.opp.score!==undefined
      ?"lose":null; // 日付が過ぎて自分だけ未送信なら不戦敗
  if(!f.opp||f.opp.score===null||f.opp.score===undefined)
    return isToday?null:"win"; // 日付が過ぎたら不戦勝
  return f.me.score>f.opp.score?"win":f.me.score<f.opp.score?"lose":"draw";
}
async function status(store,id){
  const today=jstToday();
  const rec=await loadDay(store,today);
  const idx=(await store.get("index",{type:"json"}).catch(()=>null))||[];
  const record={wins:0,losses:0,draws:0},recent=[];
  for(const date of [...idx].sort().reverse()){
    if(date>=today)continue;
    const r=await loadDay(store,date);
    if(!r)continue;
    const f=matchOf(r,id);
    if(!f||!f.me)continue;
    const outcome=outcomeOf(r,id,false);
    if(outcome==="win")record.wins++;
    else if(outcome==="lose")record.losses++;
    else if(outcome==="draw")record.draws++;
    if(recent.length<5)recent.push({date,
      opponentName:f.opp?f.opp.name:null,
      myScore:f.me.score??null,
      opponentScore:f.opp?(f.opp.score??null):null,outcome});
  }
  const base={date:today,state:"not-started",myName:null,opponentName:null,
    myScore:null,opponentScore:null,outcome:null,wordIds:[],questions:[],
    review:[],record,recent};
  if(!rec)return base;
  const f=matchOf(rec,id);
  if(!f||!f.me)return base;
  const submitted=f.me.score!==null&&f.me.score!==undefined;
  const oppSubmitted=!!f.opp&&f.opp.score!==null&&f.opp.score!==undefined;
  const state=!submitted?"playing"
    :!f.oppId?"waiting-match"
    :!oppSubmitted?"waiting-opponent":"done";
  return {...base,state,myName:f.me.name,
    opponentName:f.opp?f.opp.name:null,
    myScore:submitted?f.me.score:null,
    opponentScore:oppSubmitted?f.opp.score:null,
    outcome:state==="done"?outcomeOf(rec,id,true):null,
    wordIds:rec.wordIds,
    questions:state==="playing"?rec.wordIds.map(wordId=>({wordId})):[],
    review:submitted?rec.wordIds.map((wordId,i)=>({wordId,
      word:ANSWERS[wordId],answer:f.me.answers?.[i]??"",
      correct:norm(f.me.answers?.[i])===norm(ANSWERS[wordId])})):[]};
}
export default async(req)=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:CORS});
  const store=getStore({name:STORE_NAME,consistency:"strong"});
  const url=new URL(req.url);
  try{
    if(req.method==="GET"){
      const id=url.searchParams.get("id")||"";
      if(!validId(id))return json({error:"idが不正です"},400);
      return json(await status(store,id));
    }
    if(req.method!=="POST"&&req.method!=="PUT")
      return json({error:"Method not allowed"},405);
    let body;try{body=await req.json();}catch{return json({error:"JSONが不正です"},400);}
    if(!validId(body?.id))return json({error:"idが不正です"},400);
    const today=jstToday();
    let rec=await loadDay(store,today);

    if(req.method==="POST"){
      if(!validName(body.name))return json({error:"ニックネームは1〜20文字にしてね"},400);
      if(!rec){
        const ids=Object.keys(ANSWERS).map(Number);
        for(let i=ids.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));
          [ids[i],ids[j]]=[ids[j],ids[i]];}
        rec={date:today,wordIds:ids.slice(0,10),entries:[],matches:[],
          createdAt:new Date().toISOString()};
      }
      let entry=rec.entries.find(e=>e.id===body.id);
      if(!entry){
        entry={id:body.id,name:body.name.trim(),score:null,answers:[],
          startedAt:new Date().toISOString(),finishedAt:null};
        rec.entries.push(entry);
        const waiting=rec.matches.find(m=>m.b===null&&m.a!==body.id);
        if(waiting)waiting.b=body.id;
        else rec.matches.push({a:body.id,b:null});
        await saveDay(store,rec);
      }else if(entry.name!==body.name.trim()&&entry.score===null){
        entry.name=body.name.trim();await saveDay(store,rec);
      }
      return json(await status(store,body.id));
    }
    // PUT: 答えを送信してサーバー採点
    if(!rec)return json({error:"今日の対戦にまだ参加してないよ"},400);
    const entry=rec.entries.find(e=>e.id===body.id);
    if(!entry)return json({error:"今日の対戦にまだ参加してないよ"},400);
    if(entry.score!==null&&entry.score!==undefined)
      return json({error:"今日の対戦スコアは記録済みだよ。また明日！"},409);
    const raw=Array.isArray(body.answers)?body.answers:null;
    if(!raw||raw.length>10)return json({error:"答えのデータが不正です"},400);
    const answers=rec.wordIds.map((_,i)=>{
      const a=raw[i];
      const v=typeof a==="string"?a:(a&&typeof a.answer==="string"?a.answer:"");
      return v.slice(0,60);
    });
    if(raw.some(a=>typeof a!=="string"&&!(a&&typeof a.answer==="string")))
      return json({error:"答えのデータが不正です"},400);
    entry.answers=answers;
    entry.score=rec.wordIds.reduce((n,wordId,i)=>
      n+(norm(answers[i])&&norm(answers[i])===norm(ANSWERS[wordId])?1:0),0);
    entry.finishedAt=new Date().toISOString();
    await saveDay(store,rec);
    return json(await status(store,body.id));
  }catch(err){console.error("daily failed",err);
    return json({error:"今日の1対1対戦の処理に失敗しました"},500);}
};
