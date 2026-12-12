// 家庭記帳本：把網頁本身的檔案存在手機裡，下次打開不用每個檔案都等網路。
// - 有版本號的 js / css（例如 app.js?v=20261212a）：直接用手機裡的，版本號變了才重新下載
// - 其他（首頁、經文 JSON、圖示）：先用手機裡的立刻打開，同時在背景抓新的，下次打開就是新的
// - 記帳資料走 Firebase，不經過這裡；影片、試做頁也不存
const CACHE = "fl-shell-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || r.cache === "no-store" || r.headers.has("range")) return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;
  if (/\.(mp4|webm|mov)$/i.test(u.pathname) || u.pathname.includes("/trial/") || u.pathname.endsWith("/sw.js")) return;
  const nav = r.mode === "navigate";
  // 「有新版本」按鈕會帶 ?u= 重新打開：這時一定要抓最新的
  if (nav && u.searchParams.has("u")) { e.respondWith(netFirst(r, keyOf(u, true))); return; }
  const key = keyOf(u, nav);
  if (!nav && u.searchParams.has("v") && /\.(js|css)$/i.test(u.pathname)) { e.respondWith(cacheFirst(r, key)); return; }
  e.respondWith(staleWhileRevalidate(r, key, e));
});
function keyOf(u, nav) { let p = u.pathname; if (p.endsWith("/")) p += "index.html"; return u.origin + p + (nav ? "" : u.search); }
async function put(key, res) { if (res && res.ok && res.type === "basic") { const c = await caches.open(CACHE); await c.put(key, res.clone()); } return res; }
async function cacheFirst(r, key) { const hit = await caches.match(key); if (hit) return hit; return put(key, await fetch(r)); }
async function netFirst(r, key) { try { return await put(key, await fetch(r)); } catch (err) { const hit = await caches.match(key); if (hit) return hit; throw err; } }
async function staleWhileRevalidate(r, key, e) {
  const hit = await caches.match(key);
  const net = fetch(r).then(res => put(key, res)).catch(() => null);
  if (hit) { e.waitUntil(net); return hit; }
  return (await net) || fetch(r);
}
