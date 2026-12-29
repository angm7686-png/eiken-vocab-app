// LEXA デバイス間同期 API (Netlify Functions + Netlify Blobs, 無料枠)
// POST /.netlify/functions/sync            … 新規保存 {data} → {code:"XXXX-XXXX",updatedAt}
// GET  /.netlify/functions/sync?code=XXXX-XXXX … 取得 → {data,updatedAt}
// PUT  /.netlify/functions/sync            … 更新 {code,data} → {code,updatedAt}
//
// - アカウント不要。同期コードを知っている人だけが読み書きできる。
//   コードは紛らわしい文字 (I/L/O/0/1) を除いた英数字8文字。
// - data は進捗データ一式 (JSONオブジェクト)。上限2MB。
// - 保存先はサイト全体で共有される Blobs ストア "lexa-sync"。
// - Space版も同じAPIを使うので、仕様 (パス・入出力) を変えないこと。
import { getStore } from "@netlify/blobs";

const STORE_NAME = "lexa-sync";
const KEY_PREFIX = "sync:";
const MAX_BYTES = 2 * 1024 * 1024;
// I, L, O, 0, 1 を除いた紛らわしくない英数字
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
      "access-control-allow-headers": "content-type",
    },
  });
}

// "xxxx-xxxx" / "XXXXXXXX" どちらでも受け付け、8文字に正規化する
function normalizeCode(raw) {
  if (typeof raw !== "string") return null;
  const c = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return CODE_RE.test(c) ? c : null;
}

function formatCode(c) {
  return c.slice(0, 4) + "-" + c.slice(4);
}

function randomCode() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
}

// data の検証: JSONオブジェクトで、シリアライズ後2MB以内
function validateData(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return "dataが不正です";
  }
  let size;
  try {
    size = new TextEncoder().encode(JSON.stringify(data)).length;
  } catch {
    return "dataが不正です";
  }
  if (size > MAX_BYTES) return "データが大きすぎます（上限2MB）";
  return null;
}

async function readBody(req) {
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BYTES + 65536) {
    return { error: "データが大きすぎます（上限2MB）", status: 413 };
  }
  try {
    return { body: JSON.parse(text) };
  } catch {
    return { error: "JSONが不正です", status: 400 };
  }
}

export default async (req) => {
  if (req.method === "OPTIONS") return json({ ok: true });
  const store = getStore({ name: STORE_NAME, consistency: "strong" });
  const url = new URL(req.url);

  if (req.method === "GET") {
    const code = normalizeCode(url.searchParams.get("code") || "");
    if (!code) return json({ error: "同期コードの形式が不正です" }, 400);
    try {
      const rec = await store.get(KEY_PREFIX + code, { type: "json" });
      if (!rec || typeof rec !== "object" || !("data" in rec)) {
        return json({ error: "その同期コードのデータが見つかりません" }, 404);
      }
      return json({ data: rec.data, updatedAt: rec.updatedAt || null });
    } catch (err) {
      console.error("sync GET failed", err);
      return json({ error: "同期データの読み込みに失敗しました" }, 500);
    }
  }

  if (req.method === "POST") {
    const { body, error, status } = await readBody(req);
    if (error) return json({ error }, status);
    const invalid = validateData(body?.data);
    if (invalid) return json({ error: invalid }, invalid.includes("大き") ? 413 : 400);
    try {
      // コードの重複を避けて発行する
      let code = null;
      for (let i = 0; i < 20 && !code; i++) {
        const cand = randomCode();
        const exists = await store.get(KEY_PREFIX + cand, { type: "json" }).catch(() => null);
        if (!exists) code = cand;
      }
      if (!code) return json({ error: "同期コードを発行できませんでした" }, 500);
      const updatedAt = new Date().toISOString();
      await store.setJSON(KEY_PREFIX + code, { data: body.data, updatedAt });
      return json({ code: formatCode(code), updatedAt }, 201);
    } catch (err) {
      console.error("sync POST failed", err);
      return json({ error: "同期データの保存に失敗しました" }, 500);
    }
  }

  if (req.method === "PUT") {
    const { body, error, status } = await readBody(req);
    if (error) return json({ error }, status);
    const code = normalizeCode(body?.code || "");
    if (!code) return json({ error: "同期コードの形式が不正です" }, 400);
    const invalid = validateData(body?.data);
    if (invalid) return json({ error: invalid }, invalid.includes("大き") ? 413 : 400);
    try {
      const exists = await store.get(KEY_PREFIX + code, { type: "json" });
      if (!exists) return json({ error: "その同期コードのデータが見つかりません" }, 404);
      const updatedAt = new Date().toISOString();
      await store.setJSON(KEY_PREFIX + code, { data: body.data, updatedAt });
      return json({ code: formatCode(code), updatedAt });
    } catch (err) {
      console.error("sync PUT failed", err);
      return json({ error: "同期データの保存に失敗しました" }, 500);
    }
  }

  return json({ error: "Method not allowed" }, 405);
};
