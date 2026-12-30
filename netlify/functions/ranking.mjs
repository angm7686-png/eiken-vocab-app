// LEXA ランキング API (Netlify Functions + Netlify Blobs, 無料枠)
// GET  /.netlify/functions/ranking          … ランキング一覧 (上位100件)
// GET  /.netlify/functions/ranking?id=<id>  … 一覧 + 自分の順位 (me フラグ付き)
// POST /.netlify/functions/ranking          … スコア登録・更新 {id,name,learned,settled,correct,answered}
//
// - アカウント不要。id は端末側で生成して localStorage に持つランダムIDで、
//   一覧レスポンスには含めない (他人のエントリを上書きできないようにするため)。
// - スコアはクライアント申告を信用せず、内訳からサーバー側で再計算する。
// - 保存先はサイト全体で共有される Blobs ストア "lexa-ranking" (デプロイをまたいで残る)。
import { getStore } from "@netlify/blobs";

const STORE_NAME = "lexa-ranking";
const KEY_PREFIX = "user:";
const MAX_ENTRIES = 100;
// 全デッキ合計の単語数 (英検2級 1,380 + 学校 DataBase 1700 1,054)
const MAX_WORDS = 2434;
const MAX_ANSWERED = 200000;

// スコア式 (index.html 側の表示と一致させること):
// 学習済み×10 + 定着(box>=3)×30 + 正解数×2
function calcScore({ learned, settled, correct }) {
  return learned * 10 + settled * 30 + correct * 2;
}

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
  "access-control-allow-headers": "content-type",
};
function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS },
  });
}

function isIntIn(v, min, max) {
  return Number.isInteger(v) && v >= min && v <= max;
}

// 保存済みエントリを検証しつつ公開用に整形する (id は出さない)
function currentWeekKey(){ const j=new Date(Date.now()+9*3600e3); const d=new Date(Date.UTC(j.getUTCFullYear(),j.getUTCMonth(),j.getUTCDate()));
  const dow=(d.getUTCDay()+6)%7; d.setUTCDate(d.getUTCDate()-dow); return d.toISOString().slice(0,10); }
function weekScoreOf(e){ const w=e&&e.week; if(!w||w.key!==currentWeekKey())return 0;
  return (w.correct||0)*5+(w.answered||0)+(w.days||0)*20; }
function publicEntry(e, myId) {
  if (!e || typeof e !== "object") return null;
  if (typeof e.name !== "string" || !e.name) return null;
  if (!isIntIn(e.learned, 0, MAX_WORDS) || !isIntIn(e.settled, 0, MAX_WORDS)) return null;
  if (!isIntIn(e.correct, 0, MAX_ANSWERED) || !isIntIn(e.answered, 0, MAX_ANSWERED)) return null;
  return {
    name: e.name,
    score: calcScore(e),
    learned: e.learned,
    settled: e.settled,
    correct: e.correct,
    answered: e.answered,
    updatedAt: typeof e.updatedAt === "string" ? e.updatedAt : null,
    weekScore: weekScoreOf(e),
    week: e.week && e.week.key===currentWeekKey() ? e.week : null,
    me: !!myId && e.id === myId,
  };
}

async function loadRanking(store, myId, scope) {
  const { blobs } = await store.list({ prefix: KEY_PREFIX });
  const raw = await Promise.all(
    blobs.map((b) => store.get(b.key, { type: "json" }).catch(() => null))
  );
  const entries = raw
    .map((e) => publicEntry(e, myId))
    .filter(Boolean)
    .sort((a, b) => scope==="week"
      ? b.weekScore - a.weekScore || b.score - a.score || a.name.localeCompare(b.name, "ja")
      : b.score - a.score || b.learned - a.learned || a.name.localeCompare(b.name, "ja"));
  const myIndex = entries.findIndex((e) => e.me);
  const shown = scope==="week" ? entries.filter(e=>e.weekScore>0) : entries;
  const myShownIndex = shown.findIndex((e) => e.me);
  return {
    entries: shown.slice(0, scope==="week"?20:MAX_ENTRIES),
    weekKey: currentWeekKey(),
    total: shown.length,
    myRank: scope==="week" ? (myShownIndex >= 0 ? myShownIndex + 1 : null)
                           : (myIndex >= 0 ? myIndex + 1 : null),
  };
}

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const store = getStore({ name: STORE_NAME, consistency: "strong" });
  const url = new URL(req.url);

  if (req.method === "GET") {
    const myId = url.searchParams.get("id") || null;
    try {
      return json(await loadRanking(store, myId, url.searchParams.get("scope")==="week"?"week":"total"));
    } catch (err) {
      console.error("ranking GET failed", err);
      return json({ error: "ランキングの読み込みに失敗しました" }, 500);
    }
  }

  if (req.method === "POST") {
    let body;
    try {
      body = await req.json();
    } catch {
      return json({ error: "JSONが不正です" }, 400);
    }
    const { id, learned, settled, correct, answered } = body ?? {};
    const name = typeof body?.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";

    if (typeof id !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
      return json({ error: "idが不正です" }, 400);
    }
    if (!name || [...name].length > 20 || /[\u0000-\u001f\u007f]/.test(name)) {
      return json({ error: "ニックネームは20文字以内で入れてください" }, 400);
    }
    if (
      !isIntIn(learned, 0, MAX_WORDS) ||
      !isIntIn(settled, 0, learned) ||
      !isIntIn(answered, 0, MAX_ANSWERED) ||
      !isIntIn(correct, 0, answered)
    ) {
      return json({ error: "スコアの内訳が不正です" }, 400);
    }

    let week=null;
    if(body?.week && typeof body.week==="object"){
      const w=body.week;
      if(typeof w.key!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(w.key)||
         !isIntIn(w.answered,0,MAX_ANSWERED)||!isIntIn(w.correct,0,w.answered)||!isIntIn(w.days,0,7)){
        return json({ error: "今週の記録が不正です" }, 400);
      }
      week={key:w.key,answered:w.answered,correct:w.correct,days:w.days};
    }
    const entry = {
      id,
      name,
      learned,
      settled,
      correct,
      answered,
      week,
      updatedAt: new Date().toISOString(),
    };
    try {
      await store.setJSON(KEY_PREFIX + id, entry);
      const ranking = await loadRanking(store, id);
      return json({ ok: true, score: calcScore(entry), ...ranking });
    } catch (err) {
      console.error("ranking POST failed", err);
      return json({ error: "スコアの登録に失敗しました" }, 500);
    }
  }

  return json({ error: "Method not allowed" }, 405);
};
