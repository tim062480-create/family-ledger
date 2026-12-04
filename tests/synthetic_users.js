// 模擬使用者（synthetic users）：用手機尺寸的瀏覽器，讓 100 位不同身分的人各自照自己的習慣使用 App，收集遇到的問題。
// 用法：node tests/synthetic_users.js [人數=100] [同時跑幾位=6]   → 結果寫到 /tmp/synthetic/results.json 與每人截圖
// 和 tests/run.js 一樣用假的 Firebase（資料只在瀏覽器裡），不會碰到真的資料庫。
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, ".."), PORT = 8766, BASE = `http://localhost:${PORT}/family-ledger/`;
const OUT = process.env.OUT || "/tmp/synthetic"; fs.mkdirSync(OUT, { recursive: true });
const N = +(process.argv[2] || 100), PAR = +(process.argv[3] || 6);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".webmanifest": "application/manifest+json", ".mp4": "video/mp4" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, BASE).pathname).replace(/^\/family-ledger/, "");
  if (p.endsWith("/")) p += "index.html";
  if (p === "/config.js") { res.writeHead(200, { "content-type": "text/javascript" }); return res.end('window.FIREBASE_CONFIG={apiKey:"test",authDomain:"x",projectId:"x"};'); }
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("nf"); }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});

// ---- 身分設計 ----
const DEVICES = [
  { d: "iPhone SE (舊小螢幕)", w: 320, h: 568, s: 2 }, { d: "iPhone 8", w: 375, h: 667, s: 2 }, { d: "iPhone 13/14", w: 390, h: 844, s: 3 },
  { d: "iPhone Pro Max", w: 430, h: 932, s: 3 }, { d: "Android 中階機", w: 360, h: 800, s: 3 }, { d: "Android 大螢幕", w: 412, h: 915, s: 2.6 },
  { d: "折疊機(外螢幕)", w: 344, h: 882, s: 3 }, { d: "平板直拿", w: 768, h: 1024, s: 2 },
];
const ROLES = [
  { r: "退休長輩", age: "65-80", zoom: 1.3, tech: "低", say: [["買菜三百五", [350]], ["早上菜市場 買魚 280 青菜 60", [280, 60]], ["掛號費150", [150]], ["孫子紅包兩千", [2000]], ["香油錢 一百", [100]]], diary: "今天去公園散步，遇到老朋友。", feat: "all" },
  { r: "國小學生", age: "9-12", zoom: 1, tech: "中", say: [["文具 45", [45]], ["零食二十五元", [25]], ["扭蛋 50", [50]]], diary: "今天考試考一百分😆", feat: "less" },
  { r: "國高中生", age: "13-17", zoom: 1, tech: "高", say: [["手搖 55", [55]], ["補習班講義 120", [120]], ["公車 15 捷運 20", [15, 20]]], diary: "期中考好難QQ", feat: "all" },
  { r: "大學生", age: "19-23", zoom: 1, tech: "高", say: [["活大 75 午餐", [75]], ["珍奶55", [55]], ["影印 3.5", [3.5]], ["10/2 活大素食60 備註晚餐，捷運30", [60, 30]]], diary: "社團成發彩排到很晚。", feat: "all" },
  { r: "上班族", age: "25-45", zoom: 1, tech: "高", say: [["午餐 120 晚餐 180 停車 40", [120, 180, 40]], ["加油 1,200", [1200]], ["咖啡$85", [85]], ["NT$300 計程車", [300]]], diary: "加班到九點，好累。", feat: "all" },
  { r: "全職媽媽", age: "30-50", zoom: 1.1, tech: "中", say: [["尿布 899", [899]], ["補習費 4500", [4500]], ["全聯 1023 好市多 3560", [1023, 3560]], ["家長會費 1000", [1000]]], diary: "小孩今天第一次自己綁鞋帶。", feat: "all" },
  { r: "爸爸(很少用手機打字)", age: "45-60", zoom: 1.15, tech: "低", say: [["油錢1200", [1200]], ["保險 一萬二", [12000]], ["電費 1.2萬", [12000]]], diary: "工作順利。", feat: "all" },
  { r: "外籍看護", age: "25-40", zoom: 1, tech: "中", say: [["lunch 100", [100]], ["nasi 80", [80]], ["買菜 200元", [200]], ["sim card 300", [300]]], diary: "Hari ini ibu sehat.", feat: "less" },
  { r: "視力不好的人", age: "50-75", zoom: 1.5, tech: "低", say: [["藥 350", [350]], ["計程車 二百五", [250]]], diary: "眼睛很酸。", feat: "all" },
  { r: "小店老闆", age: "35-60", zoom: 1, tech: "中", say: [["進貨 15800", [15800]], ["房租 18000", [18000]], ["瓦斯 ８５０", [850]]], diary: "今天生意不錯。", feat: "all" },
  { r: "出國旅行中", age: "20-50", zoom: 1, tech: "高", say: [["拉麵 1200日圓", [1200]], ["Suica 3000", [3000]], ["🍜 拉麵 260", [260]]], diary: "在大阪吃到超好吃的章魚燒。", feat: "all", tz: "Asia/Tokyo" },
  { r: "海外家人(時差)", age: "25-60", zoom: 1, tech: "高", say: [["groceries 85", [85]], ["gas 40", [40]]], diary: "Weekend hike.", feat: "all", tz: "America/Los_Angeles" },
  { r: "打字常打錯的人", age: "20-70", zoom: 1, tech: "中", say: [["午餐120元元", [120]], ["１２０ 午餐", [120]], ["早餐 25 + 豆漿 20", [25, 20]], ["晚餐  ,  200", [200]]], diary: "今天天氣號好。", feat: "all" },
  { r: "退貨/還錢的人", age: "20-50", zoom: 1, tech: "中", say: [["退貨 -350", [350], "inc"], ["同學還我 200", [200], "inc"]], diary: "把衣服退掉了。", feat: "all" },
  { r: "讀經的長輩", age: "60-85", zoom: 1.4, tech: "低", say: [["香油錢 500", [500]]], diary: "今天讀了無量壽經。", feat: "read" },
];
// 第二輪新增的 20 種身分（後 50 位）
const ROLES2 = [
  { r: "新住民媽媽（越南）", age: "28-45", zoom: 1, tech: "中", say: [["chợ 300", [300]], ["買菜 二百五", [250]], ["sữa 450", [450]]], diary: "Hôm nay con đi học vui.", feat: "all" },
  { r: "社團幹部（記公帳）", age: "19-22", zoom: 1, tech: "高", say: [["場地 2400 便當 1,600", [2400, 1600]], ["社費收入 3000", [3000], "inc"]], diary: "社大會議通過預算。", feat: "all" },
  { r: "家教老師", age: "20-30", zoom: 1, tech: "高", say: [["家教收入 1200", [1200], "inc"], ["講義影印 85", [85]]], diary: "學生數學進步了。", feat: "all" },
  { r: "外送員", age: "20-50", zoom: 1, tech: "中", say: [["油錢 150 罰單 600", [150, 600]], ["機車保養 1,350", [1350]]], diary: "今天跑了三十單。", feat: "less" },
  { r: "夜市攤販", age: "35-60", zoom: 1.1, tech: "低", say: [["批貨 3500 塑膠袋 120", [3500, 120]], ["攤位租金 一萬五", [15000]]], diary: "下雨，客人少。", feat: "all" },
  { r: "單親爸爸", age: "35-50", zoom: 1, tech: "中", say: [["安親班 6000", [6000]], ["學校午餐費 1,050", [1050]]], diary: "陪小孩寫功課。", feat: "all" },
  { r: "研究生", age: "23-30", zoom: 1, tech: "高", say: [["論文印刷 1,250", [1250]], ["期刊投稿費 USD 50", [50]]], diary: "實驗終於有結果。", feat: "all" },
  { r: "慢性病長輩", age: "65-85", zoom: 1.3, tech: "低", say: [["回診 掛號 200 藥費 50", [200, 50]], ["血壓計 一千二", [1200]]], diary: "血壓正常。", feat: "all" },
  { r: "新婚夫妻", age: "26-35", zoom: 1, tech: "高", say: [["家具 2萬3", [23000]], ["喜餅 8,800", [8800]]], diary: "一起去 IKEA。", feat: "all" },
  { r: "養貓的人", age: "20-45", zoom: 1, tech: "中", say: [["貓砂 399 飼料 1,280", [399, 1280]], ["獸醫 850", [850]]], diary: "貓咪今天很黏人。", feat: "all" },
  { r: "健身族", age: "20-40", zoom: 1, tech: "高", say: [["健身房月費 1499", [1499]], ["乳清 1,890", [1890]]], diary: "深蹲進步了。", feat: "all" },
  { r: "投資小白", age: "22-35", zoom: 1, tech: "中", say: [["定期定額 3000", [3000]], ["股利 560", [560], "inc"]], diary: "第一次領股利。", feat: "all" },
  { r: "遠距工作者（倫敦）", age: "25-40", zoom: 1, tech: "高", say: [["coffee 3.5", [3.5]], ["train 12.8", [12.8]]], diary: "Rainy day in London.", feat: "all", tz: "Europe/London" },
  { r: "退休志工", age: "60-75", zoom: 1.2, tech: "低", say: [["捐款 一千", [1000]], ["志工背心 350", [350]]], diary: "在醫院當志工。", feat: "all" },
  { r: "手遊玩家", age: "16-30", zoom: 1, tech: "高", say: [["課金 990", [990]], ["宵夜 鹽酥雞 160", [160]]], diary: "抽到 SSR 了！", feat: "less" },
  { r: "環島旅人（橫拿手機）", age: "20-35", zoom: 1, tech: "高", say: [["民宿 2200 早餐 80", [2200, 80]], ["火車 783", [783]]], diary: "今天騎到台東。", feat: "all", land: true },
  { r: "宜蘭農家二代", age: "25-45", zoom: 1, tech: "中", say: [["肥料 1,800 農藥 650", [1800, 650]], ["賣菜收入 4200", [4200], "inc"]], diary: "颱風前搶收。", feat: "all" },
  { r: "孕婦", age: "25-40", zoom: 1, tech: "中", say: [["產檢 300 葉酸 450", [300, 450]], ["孕婦裝 1,290", [1290]]], diary: "寶寶踢了一下。", feat: "all" },
  { r: "極度放大字體的長輩（200%）", age: "70-90", zoom: 2, tech: "低", say: [["藥 120", [120]], ["菜 一百五", [150]]], diary: "今天天氣好。", feat: "read" },
  { r: "宗教團體義工", age: "40-70", zoom: 1.15, tech: "中", say: [["香油錢 五百", [500]], ["光明燈 600", [600]]], diary: "法會很圓滿。", feat: "all" },
];
const NAMES = ["阿嬤", "小明", "Mei", "王大明", "陳美玲", "林志豪🙂", "Siti Nurhaliza", "張", "歐陽娜娜娜娜娜娜娜娜", "Tom", "黃爸爸", "李媽媽", "阿公", "小芸", "Ana Santos", "吳家豪", "😀", "鄭"];
const NETS = ["正常", "正常", "正常", "慢速網路", "途中斷網"];
function personas(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const R = i < 50 ? ROLES[i % ROLES.length] : ROLES2[(i - 50) % ROLES2.length], D = DEVICES[(i * 3 + Math.floor(i / ROLES.length)) % DEVICES.length];
    out.push({ id: i + 1, name: NAMES[(i * 7) % NAMES.length], ...R, dev: D, dark: i % 3 === 0, net: NETS[(i * 5) % NETS.length], tz: R.tz || "Asia/Taipei", landscape: !!R.land || i % 23 === 11 });
  }
  return out;
}

// ---- 每個畫面都做的檢查 ----
async function audit(pg, where) {
  return pg.evaluate(where => {
    const out = [], W = innerWidth;
    const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && r.bottom > 0 && r.top < innerHeight; };
    if (document.documentElement.scrollWidth > W + 2) out.push({ k: "整頁可以左右滑（內容比螢幕寬）", where, v: document.documentElement.scrollWidth - W + "px" });
    const wide = [...document.querySelectorAll("body *")].filter(e => vis(e) && e.getBoundingClientRect().right > W + 2 && !e.closest("[style*=overflow],.ledsw,#tabbar,.ntabs,.rdtags,.rdranges,table,pre")).slice(0, 3);
    wide.forEach(e => out.push({ k: "元素超出螢幕右邊", where, v: (e.id ? "#" + e.id : e.className || e.tagName) + "：" + (e.innerText || "").slice(0, 20) }));
    const small = [...document.querySelectorAll("button,a,input[type=checkbox],select,.tab,.mi")].filter(e => vis(e) && !e.closest("p,li") && (e.getBoundingClientRect().height < 30 || e.getBoundingClientRect().width < 30));
    small.slice(0, 4).forEach(e => out.push({ k: "按鈕太小不好按（<30px）", where, v: (e.id ? "#" + e.id : (e.className || e.tagName)) + " " + Math.round(e.getBoundingClientRect().width) + "×" + Math.round(e.getBoundingClientRect().height) + "「" + (e.innerText || e.getAttribute("aria-label") || "").trim().slice(0, 12) + "」" }));
    const tiny = [...document.querySelectorAll("body *")].filter(e => vis(e) && e.childNodes.length && [...e.childNodes].some(c => c.nodeType === 3 && c.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12);
    tiny.slice(0, 3).forEach(e => out.push({ k: "字太小（<12px）", where, v: (e.id ? "#" + e.id : e.className || e.tagName) + " " + getComputedStyle(e).fontSize + "「" + e.innerText.trim().slice(0, 12) + "」" }));
    const cut = [...document.querySelectorAll("#tabbar .tab span,button,h2,h3,.mi")].filter(e => vis(e) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== "visible");
    cut.slice(0, 3).forEach(e => out.push({ k: "文字被截斷", where, v: (e.id ? "#" + e.id : e.className || e.tagName) + "「" + e.innerText.trim().slice(0, 14) + "」" }));
    const tb = document.getElementById("tabbar");
    const ov = document.getElementById("rdOver"); if (tb && vis(tb) && !(ov && vis(ov))) { const tr = tb.getBoundingClientRect(); const btn = [...document.querySelectorAll("main button, .card button, #confirm, #parse, #dySave")].filter(vis).find(b => { const r = b.getBoundingClientRect(); return r.bottom > tr.top + 4 && r.top < tr.top && document.documentElement.scrollHeight <= innerHeight + 2; }); if (btn) out.push({ k: "按鈕被下方分頁列蓋住且無法捲動", where, v: btn.id || btn.innerText.slice(0, 10) }); }
    return out;
  }, where);
}

async function runOne(b, P, mock) {
  const t0 = Date.now(), issues = [], steps = [], errs = [];
  const W0 = P.landscape ? P.dev.h : P.dev.w, H0 = P.landscape ? P.dev.w : P.dev.h, vw = { width: Math.round(W0 / P.zoom), height: Math.round(H0 / P.zoom) };
  const ctx = await b.newContext({ viewport: vw, deviceScaleFactor: P.dev.s * P.zoom, isMobile: P.dev.w < 700, hasTouch: true, colorScheme: P.dark ? "dark" : "light", timezoneId: P.tz, locale: P.tz === "America/Los_Angeles" ? "en-US" : "zh-TW", acceptDownloads: true });
  await ctx.route("https://www.gstatic.com/**", r => r.fulfill({ contentType: "text/javascript", body: r.request().url().includes("app-compat") ? mock : "" }));
  await ctx.route("https://fonts.googleapis.com/**", r => r.fulfill({ contentType: "text/css", body: "" }));
  await ctx.route(/youtube|googlevideo|ytimg/, r => r.abort());
  if (P.net === "慢速網路") await ctx.route(/\/books\//, async r => { await new Promise(x => setTimeout(x, 1500)); r.continue(); });
  const pg = await ctx.newPage(); pg.setDefaultTimeout(6000);
  pg.on("pageerror", e => errs.push(e.message)); pg.on("console", m => { if (m.type() === "error" && !/Failed to load resource|ERR_|net::/.test(m.text())) errs.push("console: " + m.text()) });
  pg.on("dialog", d => { issues.push({ k: "跳出瀏覽器對話框（alert/confirm）", where: "-", v: d.message().slice(0, 40) }); d.dismiss().catch(() => {}); });
  const wait = ms => pg.waitForTimeout(ms);
  const zoom = async () => {};
  const step = async (name, fn) => { const s = Date.now(); if (await pg.isVisible("#fsheet").catch(() => false)) await pg.click("#fsCancel").catch(() => {}); try { await fn(); steps.push([name, "ok", Date.now() - s]); } catch (e) { steps.push([name, "fail", Date.now() - s]); await pg.screenshot({ path: path.join(OUT, `p${String(P.id).padStart(3, "0")}-fail-${steps.length}.png`) }).catch(() => {}); issues.push({ k: "做不到：" + name, where: name, v: String(e.message || e).split("\n")[0].slice(0, 120) }); } issues.push(...await audit(pg, name).catch(() => [])); };
  const tab = async sel => { await pg.evaluate(() => window.scrollTo(0, 0)); await wait(250); if (await pg.isHidden(sel)) throw new Error(sel + " 分頁不見了"); await pg.click(sel); await wait(400); };
  try {
    await step("打開首頁", async () => { await pg.goto(BASE); await wait(500); await zoom(); if (!(await pg.isVisible("#landing"))) throw new Error("沒有看到登入頁"); });
    await step("登入與設定精靈", async () => {
      await pg.evaluate(([u, n]) => localStorage.setItem("__nextuser", JSON.stringify({ uid: u, name: n })), ["s" + P.id, P.name]);
      await pg.click(".loginBtn >> nth=0"); await wait(600); await zoom();
      for (let k = 0; k < 12 && await pg.isVisible("#wizard"); k++) {
        if (await pg.isVisible("#fsheet")) { await pg.click("#fsCancel"); await wait(150); continue; }
        const txt = await pg.innerText("#wzBody");
        if (k === 0 && P.feat !== "all" && txt.includes("哪些功能")) { const keep = P.feat === "read" ? ["讀經"] : ["記帳", "日記"]; for (const name of ["記帳", "記事本", "生日", "日記", "讀經"].filter(x => !keep.includes(x))) { const o = pg.locator("#wzBody .opt.feat.on", { hasText: name }).first(); if (await o.count()) { await o.click(); await wait(150); } } }
        const inp = await pg.$("#wzBody input[type=number],#wzBody input:not([type])"); if (inp && await inp.isVisible() && !(await inp.inputValue())) await inp.fill(P.tech === "低" ? "5000" : "12000");
        if (txt.includes("提醒你記帳") && await pg.isVisible("#wizard button:has-text('先不用')")) { await pg.click("#wizard button:has-text('先不用')"); await wait(200); }
        const btn = (await pg.$("#wizard button:has-text('下一題')")) || (await pg.$("#wizard button:has-text('完成')"));
        if (!btn) throw new Error("精靈卡住：找不到下一步按鈕"); await btn.click(); await wait(250);
      }
      if (await pg.isVisible("#wizard")) throw new Error("精靈按了 12 次還沒結束");
      await wait(400); if (await pg.isVisible("#fsheet")) { await pg.click("#fsCancel"); await wait(150); }
    });
    if (P.net === "途中斷網") await ctx.setOffline(true);
    if (P.feat !== "read") for (const [s, amts, kind] of P.say) await step("記帳：" + s, async () => {
      await tab("#tabRec"); await pg.fill("#vtext", s); await pg.click("#parse"); await wait(250);
      const got = await pg.$$eval("#preview .pv", rs => rs.map(r => { const v = [...r.querySelectorAll("input")].map(i => i.value); return v; }));
      const nums = got.map(v => v.map(Number).find(x => !isNaN(x) && x !== 0 && !/^\d{4}-/.test(String(x))));
      const amtsGot = got.map(v => { const n = v.filter(x => /^-?\d+(\.\d+)?$/.test(x)).map(Number); return n.length ? n[n.length - 1] : null; });
      if (JSON.stringify(amtsGot) !== JSON.stringify(amts)) issues.push({ k: "記帳解析結果不對", where: s, v: "預期 " + JSON.stringify(amts) + "，得到 " + JSON.stringify(amtsGot) });
      if (!got.length) throw new Error("解析後沒有任何一筆");
      const cats_ = await pg.$$eval("#preview .pv select", ss => ss.map(x => x.value));
      if (kind === "inc" && !cats_.every(c => c === "inc:")) issues.push({ k: "收入被記成支出", where: s, v: JSON.stringify(cats_) });
      if (kind !== "inc" && cats_.some(c => c === "inc:")) issues.push({ k: "支出被記成收入", where: s, v: JSON.stringify(cats_) });
      await pg.click("#confirm"); await wait(400);
      const msg = await pg.innerText("#vmsg").catch(() => ""); if (!/已記帳/.test(msg)) issues.push({ k: "按確認後沒有「已記帳」", where: s, v: msg.slice(0, 40) });
    });
    if (P.feat === "all" || P.feat === "less") await step("寫日記", async () => {
      await tab("#tabDiary"); await pg.fill("#dyText", P.diary); await wait(300);
      if (await pg.isDisabled("#dySave")) throw new Error("儲存按鈕不能按"); await pg.click("#dySave"); await wait(500);
      if (!(await pg.innerText("#dyEntries")).includes(P.diary.slice(0, 4))) throw new Error("按了儲存，日記沒有存進去");
    });
    if (P.feat === "all") await step("記事本加一件事", async () => {
      await tab("#tabNote"); if (await pg.isHidden("#npAdd")) await pg.click("#nTabMore").catch(() => {}); await pg.click("#npAdd"); await pg.fill("#fs_t", "家裡的事"); await pg.click("#fsSave"); await wait(400);
      await pg.click("#npItemAdd"); await pg.fill("#fs_ti", "繳水費"); await pg.click("#fsSave"); await wait(400);
      if (!(await pg.innerText("#npItems")).includes("繳水費")) throw new Error("新增後沒看到");
    });
    if (P.feat === "all") await step("加家人生日", async () => {
      await tab("#tabCal"); await pg.click("#vCal button:has-text('生日名單')"); await wait(300); await pg.click("#bdList button:has-text('＋ 新增')"); await wait(250);
      await pg.fill("#fs_name", "媽媽"); await pg.fill("#fs_sm", "3"); await pg.fill("#fs_sd", "15"); await pg.click("#fsSave"); await wait(400);
      if (!(await pg.innerText("body")).includes("媽媽")) throw new Error("存完沒看到");
    });
    if (P.feat === "all" || P.feat === "read") await step("讀經：打開無量壽經第 1 集", async () => {
      await tab("#tabRead"); await pg.waitForSelector("#rdMain .rdbook", { timeout: 8000 });
      const first = await pg.getAttribute("#rdMain .rdbook", "data-id"); if (first !== "wls") issues.push({ k: "書架第一本不是無量壽經", where: "讀經", v: first });
      await pg.click("#rdMain .rdbook[data-id='wls']"); await wait(400);
      const ep = await pg.$("#rdMain .rdep, #rdMain button:has-text('第 1'), #rdMain [data-n='1']"); if (!ep) throw new Error("找不到集數按鈕"); await ep.click();
      await pg.waitForFunction(() => { const t = document.getElementById("rdText"); return t && t.innerText.length > 200; }, null, { timeout: 9000 });
      await pg.evaluate(() => { const o = document.getElementById("rdOver"); if (o) o.scrollTop = o.scrollHeight / 2; }); await wait(300);
      issues.push(...await audit(pg, "讀經閱讀畫面"));
      await pg.evaluate(() => document.getElementById("rdClose").click()); await wait(300); await pg.evaluate(() => { const b = document.getElementById("rdBack"); if (b) b.click(); }); await wait(200);
    });
    await step("看設定", async () => { await tab("#tabSet"); if (!(await pg.isVisible("#setMenu"))) throw new Error("設定選單沒出現"); });
    if (P.net === "途中斷網") { await ctx.setOffline(false); await wait(800); await step("恢復網路後回首頁", async () => { await tab(P.feat === "read" ? "#tabRead" : "#tabRec"); }); }
    await pg.screenshot({ path: path.join(OUT, `p${String(P.id).padStart(3, "0")}.png`) }).catch(() => {});
  } catch (e) { issues.push({ k: "模擬中斷", where: "-", v: String(e.message).slice(0, 120) }); }
  errs.forEach(e => issues.push({ k: "程式錯誤（頁面報錯）", where: "-", v: e.slice(0, 160) }));
  await ctx.close();
  return { ...P, ms: Date.now() - t0, steps, issues };
}

(async () => {
  await new Promise(r => server.listen(PORT, r));
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }).catch(() => chromium.launch());
  const mock = fs.readFileSync(path.join(__dirname, "mock-firebase.js"), "utf8");
  const ps = personas(N).filter(p => !process.env.ONLY || process.env.ONLY.split(",").includes(String(p.id))), res = []; let i = 0;
  await Promise.all(Array.from({ length: PAR }, async () => { while (i < ps.length) { const P = ps[i++]; const r = await runOne(b, P, mock); res.push(r); process.stdout.write(`#${P.id} ${P.r} ${P.dev.d} ${r.issues.length} 個問題 (${Math.round(r.ms / 1000)}s)\n`); } }));
  res.sort((a, b) => a.id - b.id);
  fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(res, null, 1));
  await b.close(); server.close();
})();
