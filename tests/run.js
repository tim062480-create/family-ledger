// End-to-end smoke test with a mock Firebase: node tests/run.js
{ const r = require("child_process").spawnSync(process.execPath, [__dirname + "/note_harness.js"], { encoding: "utf8" }); console.log((r.status === 0 ? "PASS " : "FAIL ") + "記事本一句話解析：" + r.stdout.trim().split("\n").pop()); if (r.status) { console.log(r.stdout); process.exitCode = 1; } }
{ const r = require("child_process").spawnSync(process.execPath, [__dirname + "/parse_harness.js"], { encoding: "utf8" }); console.log((r.status === 0 ? "PASS " : "FAIL ") + "記帳句子解析：" + r.stdout.trim().split("\n").pop()); if (r.status) console.log(r.stdout); }
// Needs Playwright (and a Chromium it can launch). Optional: BACKUP=path/to/backup.json to test importing it.
{ const r = require("child_process").spawnSync(process.execPath, [__dirname + "/recite_harness.js"], { encoding: "utf8" }); console.log((r.status === 0 ? "PASS " : "FAIL ") + "背誦讀音比對：" + r.stdout.trim().split("\n").pop()); if (r.status) { console.log(r.stdout, r.stderr); process.exitCode = 1; } }
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, ".."), PORT = 8765, BASE = `http://localhost:${PORT}/family-ledger/`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json", ".txt": "text/plain", ".xml": "application/xml" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, BASE).pathname).replace(/^\/family-ledger/, "");
  if (p.endsWith("/")) p += "index.html";
  if (p === "/config.js") { res.writeHead(200, { "content-type": "text/javascript" }); return res.end('window.FIREBASE_CONFIG={apiKey:"test",authDomain:"x",projectId:"x"};'); }
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end("nf"); }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
let errs = [];
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) { process.exitCode = 1; if (errs.length) console.log("     page errors so far:", JSON.stringify(errs)); } };
(async () => {
  await new Promise(r => server.listen(PORT, r));
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }).catch(() => chromium.launch());
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const mock = fs.readFileSync(path.join(__dirname, "mock-firebase.js"), "utf8");
  await ctx.route("https://www.gstatic.com/**", r => r.fulfill({ contentType: "text/javascript", body: r.request().url().includes("app-compat") ? mock : "" }));
  await ctx.route("https://fonts.googleapis.com/**", r => r.fulfill({ contentType: "text/css", body: "" }));
  await ctx.route("https://vod.amtb.de/**", r => r.fulfill({ status: 204, body: "" }));   // 測試沒有網路：讀影片長度的請求回空的
  const pg = await ctx.newPage(); pg.on("pageerror", e => errs.push(e.message)); pg.on("console", m => { if (m.type() === "error") errs.push("console: " + m.text()) });
  const shot = n => pg.screenshot({ path: path.join(process.env.SHOTS || "/tmp", n + ".png") });
  const wait = ms => pg.waitForTimeout(ms);
  const noPin = async () => { await wait(450); if (await pg.isVisible("#fsheet") && (await pg.innerText("#fsheet")).includes("要幫你的帳設密碼")) { await pg.click("#fsCancel"); await wait(150); } };
  const tab = async sel => { await pg.evaluate(() => window.scrollTo(0, 0)); await wait(350); await pg.click(sel); };
  const loginAs = async (uid, name, pickSelf = true) => {
    await pg.evaluate(([u, n]) => localStorage.setItem("__nextuser", JSON.stringify({ uid: u, name: n })), [uid, name]);
    if (await pg.isVisible("#who .tile:has-text('其他帳號')")) await pg.click("#who .tile:has-text('其他帳號')"); else await pg.click(".loginBtn >> nth=0");
    await wait(700);
    if (pickSelf && await pg.isVisible("#whoBtns")) { await pg.click("#whoBtns .tile >> nth=0"); await wait(300); }
  };

  // 1. landing
  await pg.goto(BASE); await wait(400);
  ok(await pg.isVisible("#landing"), "landing page shows when signed out");
  ok(await pg.isVisible("#lpSkit") && await pg.isVisible("#lpPromo"), "landing page shows the AI skit and promo video");
  ok((await pg.title()).includes("家庭記帳本"), "title has 家庭記帳本");
  await shot("01-landing");

  // 2. sign in as u1 -> wizard
  await pg.evaluate(() => localStorage.setItem("__nextuser", JSON.stringify({ uid: "u1", name: "測試弟弟" })));
  await pg.click(".loginBtn >> nth=0"); await wait(500);
  ok(await pg.isVisible("#wizard"), "wizard after first sign-in");
  ok(await pg.isHidden("#quote"), "每日一句 is not shown above the setup wizard");
  await pg.click("#acctBtn"); await wait(300);
  ok(await pg.isVisible("#who") && await pg.isHidden("#wizard"), "account button works even before setup is finished");
  ok(await pg.isVisible("#whoSwitch"), "picker offers switching to another Google account");
  ok(await pg.isVisible("#whoAuto"), "picker offers to skip it next time");
  await pg.click("#whoBtns .tile >> nth=0"); await wait(300);
  ok(await pg.isVisible("#wizard"), "picking yourself goes back to setup");
  ok((await pg.isVisible("#fsheet")) && (await pg.innerText("#fsheet")).includes("要幫你的帳設密碼嗎"), "new account is asked once whether to set a password");
  await pg.click("#fsCancel"); await wait(200);
  ok((await pg.innerText("#wzBody")).includes("你想用哪些功能") && (await pg.$$("#wzBody .opt.feat.on")).length === 5, "first question asks which features to use (all on by default)");
  await pg.click("#wizard button:has-text('下一題')"); await wait(100);
  await pg.fill("#wzBody input", "14000"); await pg.click("#wizard button:has-text('下一題')");
  await wait(100); await pg.click("#wizard button:has-text('下一題')"); await wait(100);
  await pg.click("#wizard button:has-text('下一題')"); await wait(100);
  const [ics] = await Promise.all([pg.waitForEvent("download"), pg.click("#wizard button:has-text('好，加到行事曆')")]);
  ok(ics.suggestedFilename().endsWith(".ics"), "reminder downloads a calendar file");
  const icsText = fs.readFileSync(await ics.path(), "utf8"); ok(/RRULE:FREQ=DAILY/.test(icsText) && /TZID=Asia\/Taipei/.test(icsText), "calendar file repeats daily in Taipei time");
  await pg.click("#wizard button:has-text('完成')"); await wait(400);
  ok(await pg.isVisible("#voice"), "home with 記一筆 after wizard");
  ok(await pg.evaluate(() => { const q = document.getElementById("quote"); return !q.classList.contains("qpick") || document.getElementById("voice").nextElementSibling === q; }), "每日一句 picker sits below 記一筆, not above it");
  await wait(400);
  ok(!(await pg.isVisible("#fsheet")), "password offer is not repeated");

  // 3. rule-based parsing
  await pg.fill("#vtext", "午餐一百二十元 備註好吃，捷運 30"); await pg.click("#parse"); await wait(150);
  const pv = await pg.$$eval("#preview .pv", rs => rs.map(r => [...r.querySelectorAll("input,select")].map(i => i.value).join("|")));
  ok(pv.length === 2 && pv[0].includes("|120|") && pv[1].includes("|30|"), "parses 中文數字 and two items: " + JSON.stringify(pv));
  await pg.click("#confirm"); await wait(300);
  ok((await pg.innerText("#vmsg")).includes("已記帳"), "confirm writes entries");
  await pg.fill("#vtext", "退貨 -350"); await pg.click("#parse"); await wait(150);
  ok((await pg.$eval("#preview .pv select", s => s.value)) === "inc:", "退貨 shows as 收入 in the preview");
  await pg.click("#confirm"); await wait(300);
  ok(await pg.evaluate(() => Object.entries(__store).some(([k, v]) => /^users\/u1\/ledgers\/main\/incomes\//.test(k) && v.amount === 350 && v.note === "退貨")), "退貨 is saved as 收入 350");
  await pg.fill("#vtext", "沒有數字"); await pg.click("#parse"); await wait(150);
  ok((await pg.innerText("#vmsg")).includes("沒有看到金額"), "typed text without an amount gets a typing hint (not 聽)");
  ok(JSON.stringify(await pg.evaluate(() => localParse("活大素食 62 晚餐").map(x => [x.note, x.amount, x.remark]))) === JSON.stringify([["活大素食", 62, "晚餐"]]), "text after the amount becomes 備註");
  ok(JSON.stringify(await pg.evaluate(() => localParse("豆花 65 下午茶 小時堂 100 午餐 蛋餅 25 早餐").map(x => [x.note, x.amount, x.remark, x.category]))) === JSON.stringify([["豆花", 65, "下午茶", "餐飲"], ["小時堂", 100, "午餐", "餐飲"], ["蛋餅", 25, "早餐", "餐飲"]]), "meal words without commas stay with their own item; 豆花 is 餐飲");
  ok(await pg.evaluate(() => ["回台北 150", "回家車錢 200", "客運 120", "統聯 280"].every(x => localParse(x)[0].category === "交通")), "回台北、客運 count as 交通");

  // 3b. 記事本：頁面、行程、總日曆、提醒、行事曆檔、筆記
  await pg.evaluate(() => { localStorage.setItem("fl_fold_remind", "1"); localStorage.setItem("fl_fold_month", "1"); });
  await tab("#tabNote"); await wait(200);
  ok(await pg.isVisible("#nlView") && await pg.isVisible("#ncGrid") && await pg.isVisible("#nTabCal"), "notebook tab shows the overall calendar and page buttons");
  ok(await pg.isHidden("#nRemind") && await pg.isVisible("#nMemoSum"), "總日曆 has no separate 今明後天 card; 未來一個月 covers it");
  // 記一件事：一句話解析
  ok(await pg.evaluate(() => { const q = document.getElementById("nQuick"), c = document.querySelector(".ncal"); return !!(q.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING); }), "記一件事 sits above the 總日曆");
  await pg.fill("#nqText", "亂打的字"); await pg.click("#nqParse"); await wait(100); await pg.click("#nqClear"); await wait(100);
  ok((await pg.inputValue("#nqText")) === "" && (await pg.$$("#nqPrev .nqi")).length === 0, "清空 next to 解析 clears the text and the preview");
  await pg.fill("#nqText", "asdfgh"); await pg.click("#nqParse"); await wait(100);
  ok((await pg.innerText("#nqPrev")).includes("看起來像亂打的字"), "random typing gets a gentle 確定要記嗎？ hint (still savable)"); await pg.click("#nqClear"); await wait(100);
  await pg.fill("#nqText", "明天下午3點看牙醫，買牛奶"); await pg.click("#nqParse"); await wait(200);
  ok((await pg.$$("#nqPrev .nqi")).length === 2 && (await pg.innerText("#nqPrev")).includes("要加入總日曆嗎") && (await pg.innerText("#nqPrev")).includes("沒有寫日期，要加日期嗎"), "preview asks 加入總日曆? for dated items and 要加日期? for undated ones");
  await pg.click("#nqOk"); await wait(200);
  ok((await pg.innerText("#nqMsg")).includes("請選要不要加入總日曆"), "must answer 加入總日曆 before saving");
  await pg.locator("#nqPrev .nqi >> nth=0").locator(".seg button:has-text('是')").click(); await wait(100);
  await pg.click("#nqOk"); await wait(500);
  ok((await pg.innerText("#nqMsg")).includes("記好了 2 件"), "both items saved");
  const tmrQ = await pg.evaluate(() => new Date(Date.now() + 8 * 3600e3 + 864e5).toISOString().slice(0, 10));
  ok(await pg.evaluate(d => notes.some(p => (p.items || []).some(i => i.title === "看牙醫" && i.date === d && i.time === "15:00" && i.star)) && notes.some(p => p.kind === "todo" && (p.items || []).some(i => i.title === "買牛奶" && i.date === "" && i.todo)), tmrQ), "看牙醫 goes on the calendar tomorrow 15:00 ★; 買牛奶 goes to 待辦 with no date");
  ok(await pg.isHidden("#appTitle"), "app title hidden outside the home page");
  ok(await pg.isHidden("#nTabsMore"), "other pages fold under 其他");
  await pg.evaluate(() => { document.body.style.minHeight = "4000px"; window.scrollTo(0, 120); }); await wait(100);
  const yb = await pg.evaluate(() => document.getElementById("nTabs").getBoundingClientRect().top);
  await pg.evaluate(() => document.querySelector("#nTabs .ntab:nth-child(2)").click()); await wait(300);
  ok(Math.abs(await pg.evaluate(() => document.getElementById("nTabs").getBoundingClientRect().top) - yb) < 2, "switching pages keeps the screen where it was");
  await pg.evaluate(() => { document.getElementById("nTabCal").click(); document.body.style.minHeight = ""; window.scrollTo(0, 0); }); await wait(300);
  if (await pg.isHidden("#npAdd")) await pg.click("#nTabMore"); await pg.click("#npAdd"); await pg.fill("#fs_t", "期中考"); await pg.click("#fsSave"); await wait(400);
  ok(await pg.isVisible("#npView") && (await pg.innerText("#nHead")) === "期中考", "new page opens");
  const tmr = await pg.evaluate(() => new Date(Date.now() + 8 * 3600e3 + 864e5).toISOString().slice(0, 10));
  await pg.click("#npItemAdd"); await pg.fill("#fs_d", tmr); await pg.fill("#fs_ti", "普化期中考"); await pg.fill("#fs_no", "第 1-5 章");
  await pg.selectOption("#fs_rm", "1"); await pg.click("#fsSave"); await wait(400);
  ok((await pg.innerText("#npItems")).includes("普化期中考"), "item listed on its page");
  await pg.click("#npItemAdd"); await pg.fill("#fs_d", tmr); await pg.fill("#fs_ti", "還書");
  ok((await pg.inputValue("#fs_st")) === "0", "ordinary item is not starred by default"); await pg.click("#fsSave"); await wait(400);
  await pg.click("#npItemAdd"); await pg.fill("#fs_d", tmr); await pg.fill("#fs_ti", "第三次作業");
  ok((await pg.inputValue("#fs_st")) === "1", "作業 is starred automatically"); await pg.click("#fsSave"); await wait(400);
  ok((await pg.$$eval("#npItems .ntbl tbody tr", r => r.length)) >= 1, "page shows a table by default");
  await pg.click("#npItemAdd"); await pg.fill("#fs_d", tmr); await pg.fill("#fs_ti", "小組討論"); await pg.fill("#fs_sec", "小組討論"); await pg.click("#fsSave"); await wait(400);
  ok(JSON.stringify(await pg.$$eval("#npItems .nsec", s => s.map(x => x.textContent))) === JSON.stringify(["課程", "小組討論"]) && (await pg.$$eval("#npItems .ntbl", t => t.length)) === 2, "a page can be split into sections, each with its own table");
  await pg.check("#npStarOnly"); await wait(300);
  ok(!(await pg.innerText("#npItems")).includes("還書") && (await pg.innerText("#npItems")).includes("普化期中考"), "只看 ★ hides items that are not on the calendar");
  await pg.uncheck("#npStarOnly"); await wait(200);
  await pg.check("#npPastLast"); await wait(300);
  ok(await pg.evaluate(() => { const rs = [...document.querySelectorAll("#npItems .ntbl tbody tr")]; const i = rs.findIndex(r => r.classList.contains("sep")); return i < 0 || rs.slice(0, i).every(r => !r.classList.contains("past")); }), "過去的放最後 moves past weeks to the end");
  await pg.uncheck("#npPastLast"); await wait(200);
  await pg.click("#npTools"); await wait(100);
  await pg.click("#npStarNone"); await pg.click("#npStarNone"); await wait(400);
  ok((await pg.$$eval("#npItems .nl.star", r => r.length)) === 0, "☆ 全部清除 removes every star on the page");
  await pg.click("#npStarAll"); await pg.click("#npStarAll"); await wait(400);
  ok((await pg.$$eval("#npItems .nl:not(.star)", r => r.length)) === 0, "★ 全部標上 stars every item");
  await pg.locator("#npItems .nl", { hasText: "還書" }).locator(".nstar").click(); await wait(400);
  await pg.locator("#npItems .nl", { hasText: "還書" }).locator(".ntd").click(); await wait(400);
  ok(await pg.evaluate(() => notes.some(p => (p.items || []).some(i => i.title === "還書" && i.todo))), "table row can be put into 待辦 directly");
  await pg.locator("#npItems .nl", { hasText: "還書" }).locator(".ntd").click(); await wait(400);
  const rowStar = pg.locator("#npItems .nl", { hasText: "第三次作業" }).locator(".nstar");
  await rowStar.click(); await wait(400);
  ok((await rowStar.getAttribute("aria-pressed")) === "false", "row ★ button turns the star off directly");
  await pg.click("#npModeL"); await wait(200);
  ok((await pg.$$eval("#npItems .nit", r => r.length)) >= 1 && !(await pg.$("#npItems .ntbl")), "list view still available");
  await pg.click("#npModeT"); await wait(200);
  await pg.fill("#npText", "考試範圍：第 1-5 章"); await wait(1200);
  ok((await pg.evaluate(() => Object.entries(__store).find(([k, v]) => /^users\/u1\/notes\/[^/]+$/.test(k) && v.title === "期中考")[1].text)) === "考試範圍：第 1-5 章", "notes text autosaves");
  await pg.click("#nTabCal"); await wait(300);
  ok(await pg.locator("#nMemoSum .msr.soon", { hasText: "普化期中考" }).count() === 1 && (await pg.locator("#nMemoSum .msr.soon", { hasText: "普化期中考" }).innerText()).includes("明天"), "未來一個月 highlights items in the next 3 days (明天)");
  const lbl = await pg.$$eval("#ncGrid .pli", ls => ls.map(l => l.lastChild.textContent));
  ok(lbl.some(x => x.startsWith("普化")) && !lbl.some(x => x.includes("還書")), "only ★ items label the calendar: " + JSON.stringify(lbl));
  ok((await pg.$$eval("#ncGrid .pli b", ts => ts.map(x => x.textContent))).includes("期中"), "calendar shows which page (course) an item is from");
  ok(await pg.isHidden("#ncDay"), "day details hidden until a date is tapped");
  await pg.click(`#ncGrid .cday[data-key="${tmr}"]`); await wait(200);
  ok(await pg.isVisible("#ncDay") && (await pg.innerText("#ncDay")).includes("普化期中考"), "tapping a date pops up its items over the calendar");
  ok(await pg.evaluate(() => { const b = document.getElementById("ncDay").getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width / 2, b.top + 20); return document.getElementById("ncDay").contains(e) && b.bottom <= innerHeight; }), "day pop-up sits on top of everything, inside the screen");
  ok(await pg.isVisible("#ncDayAdd") && await pg.isVisible("#ncAdd"), "add buttons are visible on the calendar and in the day pop-up");
  await pg.click("#ncDay .npx2"); await wait(150);
  ok(await pg.isHidden("#ncDay"), "pop-up closes");
  await pg.click("#ncNext"); await wait(300);
  ok(await pg.evaluate(() => { const h = document.querySelector("#nMemoSum h2").textContent, m = ncM; return h.includes(m + " 月的事") && h.includes(m + "/1–"); }), "moving the calendar to next month lists that month from the 1st");
  await pg.click("#ncToday"); await wait(300);
  ok((await pg.innerText("#nMemoSum h2")).includes("未來一個月"), "back to today shows the next 30 days again");
  const [nics] = await Promise.all([pg.waitForEvent("download"), pg.click("#nIcs")]);
  const nt = fs.readFileSync(await nics.path(), "utf8");
  ok(/SUMMARY:普化期中考/.test(nt) && /TRIGGER:-PT15H/.test(nt) && /TRIGGER:-P1DT15H/.test(nt) && !/還書/.test(nt), "calendar file holds ★ items with 3-day alarms");
  await pg.uncheck("#nSoon"); await wait(300);
  ok((await pg.innerText("#nMemoSum")).includes("普化期中考"), "explicit 通知 still shows in 未來一個月 with the 3-day reminder off");
  await pg.check("#nSoon"); await wait(200);
  ok((await pg.$$eval("#nTabsMore .ntab", b => b.map(x => x.textContent))).includes("期中考"), "page has its own button under 其他");
  ok((await pg.$$eval("#nTabs .ntab", b => b.map(x => x.textContent))).length === 3, "top row is just 總日曆 / 待辦 / 其他");
  ok((await pg.$$eval("#nTabs .ntab", b => b.map(x => x.textContent)))[1] === "✅ 待辦", "everyone gets a 待辦 page, first after 總日曆");
  ok(await pg.evaluate(() => { const r = document.getElementById("nMemoSum"), c = document.querySelector(".ncal"); return !!(c.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING); }), "未來一個月 sits under the calendar");
  const toTodo = async () => { await pg.click("#nTabs .ntab:has-text('待辦')"); await wait(300); };
  await toTodo();
  await pg.click("#nTodoAdd"); await pg.fill("#fs_ti", "領貨");
  ok((await pg.inputValue("#fs_pr")) === "a", "non-school to-do defaults to 雜事"); await pg.click("#fsSave"); await wait(400);
  await pg.click("#nTodoAdd"); await pg.fill("#fs_ti", "AI 作業");
  ok((await pg.inputValue("#fs_pr")) === "s", "homework to-do defaults to 功課"); await pg.click("#fsSave"); await wait(400);
  ok((await pg.innerText("#nTodoList")).includes("📚 功課") && (await pg.innerText("#nTodoList")).includes("📌 雜事"), "to-dos grouped into 雜事 and 功課");
  await pg.click("#nTodoTabs button:has-text('功課')"); await wait(300);
  ok((await pg.innerText("#nTodoList")).includes("AI 作業") && !(await pg.innerText("#nTodoList")).includes("領貨"), "功課 tab shows only homework");
  await pg.click("#nTodoTabs button:has-text('全部')"); await wait(300);
  ok(await pg.isHidden("#nRemind"), "今明後天 only on 總日曆, not on pages");
  await pg.click("#nTabCal"); await wait(300);
  await pg.locator("#nMemoSum .msr", { hasText: "普化期中考" }).locator(".ntodo").click(); await wait(400);
  await toTodo();
  ok((await pg.innerText("#nTodoList")).includes("普化期中考"), "dated item can be put into 待辦 from the calendar lists: " + (await pg.innerText("#nMemoSum")).replace(/\n/g," ") + " || " + (await pg.innerText("#nTodoList")).replace(/\n/g," "));
  ok(!(await pg.$("#nRemind .rseg")), "reminder shows only 今明後天 (no range buttons)");
  await pg.locator("#nTodoList .nit", { hasText: "領貨" }).locator(".ncheck").click(); await wait(400);
  ok((await pg.innerText("#nTodoList")).includes("做完了"), "ticking a to-do marks it done");
  await pg.click("#nTabCal"); await wait(300);
  const md5 = await pg.evaluate(() => { const d = new Date(Date.now() + 8 * 3600e3 + 5 * 864e5); return (d.getUTCMonth() + 1) + "/" + d.getUTCDate(); });
  await pg.fill("#nMemo", `學校 不要忘東忘西！\n\n活動：\n${md5} 17:40 看牙齒\n\n🔴事情\n ◦ 領貨\n ◦ 想主題`); await wait(1200);
  const ms = await pg.innerText("#nMemoSum");
  ok(ms.includes("未來一個月") && ms.includes("看牙齒") && ms.includes("普化期中考") && !ms.includes("領貨"), "未來一個月 lists dated memo lines and calendar items (incl. 待辦), not undated ones");
  await pg.locator("#nMemoSum .msr", { hasText: "看牙齒" }).locator(".ntodo").click(); await wait(600);
  ok((await pg.locator("#nMemoSum .msr", { hasText: "看牙齒" }).locator(".ntodo").innerText()) === "已在待辦", "to-do items stay in 未來一個月, ticked");
  await toTodo();
  ok((await pg.innerText("#nTodoList")).includes("看牙齒"), "checking a memo line puts it into 待辦");
  if (await pg.isHidden("#npAdd")) await pg.click("#nTabMore"); await pg.click("#npAdd"); await pg.fill("#fs_t", "行事曆"); await pg.click("#fsSave"); await wait(500);
  await pg.click("#npEdit"); await pg.selectOption("#fs_pos", "0"); await pg.click("#fsSave"); await wait(600);
  ok((await pg.$$eval("#nTabsMore .ntab", b => b.map(x => x.textContent)))[0] === "行事曆", "page can be moved to the front");
  await pg.click("#npEdit"); await pg.selectOption("#fs_kind", "todo"); await pg.click("#fsSave"); await wait(500);
  ok(await pg.isHidden("#npSched") && await pg.isVisible("#npView #nTodo") && (await pg.innerText("#nTodoList")).includes("領貨"), "a page can show the to-do list instead of a schedule");
  await pg.click("#nTabCal"); await wait(300);
  ok(await pg.isHidden("#nTodo"), "總日曆 hides 待辦 once a to-do page exists");
  await pg.click("#nTabCal"); await wait(200);
  ok((await pg.evaluate(() => __store["users/u1/prefs/memo"] && __store["users/u1/prefs/memo"].text)) .startsWith("學校 不要忘東忘西！"), "隨手記 autosaves");
  await tab("#tabCal"); await wait(300);
  ok((await pg.$$eval("#calGrid .l.plan", ls => ls.length)) === 0, "birthday calendar does not show notebook items");
  await pg.click("#bdQuickAdd"); await wait(200);
  ok(await pg.isVisible("#fsheet") && (await pg.innerText("#fsheet")).includes("新增生日"), "＋ 新增生日 on the 生日 page opens the form directly"); await pg.click("#fsCancel"); await wait(150);
  ok((await pg.innerText("#vCal .vhd h2")) === "朋友和家人生日", "birthday page has its heading");
  ok(JSON.stringify(await pg.$$eval("#tabbar .tab:not([hidden]) span", s => s.map(x => x.textContent))) === JSON.stringify(["記帳", "記事本", "日記", "讀經", "生日", "設定"]) && await pg.isHidden("#tabAi"), "tab order 記帳・記事本・日記・讀經・生日・設定; AI 輸入 is off by default");
  // 額度：改這個月的額度，過去沒有自己設額度的月份不能跟著變
  {
    const r = await pg.evaluate(() => {
      const s0 = settings, nowM = today().slice(0, 7);
      const mAdd = (m, k) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + k, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
      const p2 = mAdd(nowM, -2), p1 = mAdd(nowM, -1), n1 = mAdd(nowM, 1);
      settings = { allowance: { [p1]: 9000 }, defaultAllowance: 12000 };
      settings = { ...settings, ...allowPatch(nowM, 14000) };
      const a = [allowanceOf(p2), allowanceOf(p1), allowanceOf(nowM), allowanceOf(n1)];
      settings = { ...settings, ...allowPatch(p2, 5000) };          // 改過去的月份：只改那個月
      const b = [allowanceOf(p2), allowanceOf(p1), allowanceOf(nowM), allowanceOf(n1), settings.defaultAllowance];
      settings = s0; return { a, b };
    });
    ok(JSON.stringify(r.a) === "[12000,9000,14000,14000]", "changing this month's 額度 keeps past months unchanged: " + JSON.stringify(r.a));
    ok(JSON.stringify(r.b) === "[5000,9000,14000,14000,14000]", "changing a past month's 額度 only changes that month: " + JSON.stringify(r.b));
  }
  await tab("#tabRec"); await wait(300);
  ok(await pg.isHidden("#homeRemind"), "home page no longer shows the 3-day reminder");
  ok(await pg.isVisible("#appTitle"), "app title shows on the home page");
  ok((await pg.innerText("#tabCal")).trim() === "生日", "second tab is named 生日");
  await shot("03b-notes");

  // 3d. AI 幫你輸入（預設關閉）：到 設定→帳號 打開，貼上 AI 回的 JSON，一鍵加入
  await tab("#tabSet"); await wait(200); await pg.click("#setMenu .mi:has-text('帳號')"); await wait(300);
  ok(!(await pg.isChecked("#feat_ai").catch(() => false)) && (await pg.getAttribute("#feat_ai", "aria-pressed")) === "false", "帳號 page shows AI 幫你輸入 switched off");
  await pg.click("#feat_ai"); await wait(300);
  ok(await pg.isVisible("#tabAi") && JSON.stringify(await pg.$$eval("#tabbar .tab:not([hidden]) span", s => s.map(x => x.textContent))).includes("AI 輸入"), "turning AI on in 帳號 shows the AI 輸入 tab");
  await pg.click("#setBack").catch(() => {}); await wait(150);
  await tab("#tabAi"); await wait(300);
  ok(await pg.isVisible("#aiCopy") && await pg.isHidden("#aiApps"), "AI tab starts with the copy button only");
  await pg.click("#aiCopy"); await wait(200);
  ok(await pg.isVisible("#aiApps") && (await pg.$$eval("#aiApps a[target=_blank]", b => b.map(x => x.textContent))).join() === "ChatGPT,Claude,Gemini", "after copying, the three AIs appear");
  ok(await pg.evaluate(() => { const it = aiItem({ date: "2026-12-07", title: "完成 E", todo: true, cat: "功課" }); return it.todo === true && !!it.pri; }), "AI items can go straight into 待辦");
  ok(await pg.evaluate(() => { const p = notes.find(x => x.kind === "todo"); if (!p) return true; const t0 = (p.items || []).find(i => !i.done); if (!t0) return true; const pl = aiPlanOf([{ do: "addTodo", title: " " + t0.title + " ", cat: "雜事" }, { do: "addTodo", title: "全新的事情XYZ", cat: "雜事" }]); return pl[0].on === false && pl[1].on !== false; }), "AI import leaves out to-dos that are already there");
  ok((await pg.evaluate(() => aiPrompt())).includes("family-ledger-ai") && (await pg.evaluate(() => aiPrompt())).includes("期中考"), "prompt includes the format and my pages");
  const aiJson = '好的，整理如下：\n```json\n' + JSON.stringify({ app: "family-ledger-ai", v: 1, actions: [
    { do: "addExpense", date: "2026-11-02", category: "餐飲", amount: 88, note: "AI午餐", remark: "" },
    { do: "addIncome", date: "2026-11-02", amount: 300, note: "AI打工" },
    { do: "addPage", title: "AI課表", short: "AI", text: "週一上課", items: [{ date: "2026-11-16", time: "10:20", title: "期中考", note: "第 11 週", star: true }, { date: "2026-11-09", time: "", title: "上課", note: "", star: false }] },
    { do: "addTodo", title: "AI買文具", date: "", cat: "雜事", note: "" },
    { do: "addBirthday", name: "AI同學", group: "同學", solar: [12, 1], lunar: null, year: 0 },
    { do: "deleteAll" }] }) + '\n```';
  await pg.fill("#aiIn", aiJson); await pg.click("#aiRead"); await wait(300);
  ok((await pg.innerText("#aiPlan")).includes("要加入 5 筆") && (await pg.innerText("#aiPlan")).includes("看不懂"), "AI reply is previewed; unknown actions are skipped");
  await pg.click("#aiPlan button:has-text('全部加入')"); await wait(1200);
  ok((await pg.innerText("#aiMsg2")).includes("加入完成") && await pg.evaluate(() => Object.values(__store).some(v => v && v.note === "AI午餐" && v.amount === 88) && Object.values(__store).some(v => v && v.title === "AI課表" && v.items && v.items.length === 2) && notes.some(p => p.kind === "todo" && p.items.some(i => i.title === "AI買文具")) && bdays.some(b => b.name === "AI同學")), "AI data is added to the ledger, notebook, to-dos and birthdays");
  await shot("06-ai");

  // 3c0. 每日一句預設「道家智慧」
  await tab("#tabRec"); await wait(300);
  ok(!(await pg.innerText("#quote")).includes("選一種每日一句") && await pg.evaluate(() => { const t = document.querySelector("#quote .qt"); return !!t && QUOTE_SETS.find(s => s.k === "daojia").list.some(q => q.t === t.textContent); }), "每日一句 defaults to 道家智慧 (no picker)");
  await tab("#tabSet"); await pg.click("#setMenu .mi:has-text('背景與每日一句')"); await wait(200);
  ok((await pg.inputValue("#quoteSet")) === "daojia", "settings show 道家智慧 as the current theme");
  await pg.selectOption("#quoteSet", "qingsong"); await wait(400); await tab("#tabRec"); await wait(300);
  ok((await pg.innerText("#quote")).includes("輕鬆小品"), "picking another theme in settings shows its quote");
  // 3c. 自己的每日一句
  await tab("#tabSet"); await pg.click("#setMenu .mi:has-text('背景與每日一句')"); await wait(200);
  await pg.click("#myQuoteAdd"); await pg.fill("#fs_qt", "今天也要好好照顧自己。"); await pg.fill("#fs_qs", "自己"); await pg.click("#fsSave"); await wait(400);
  ok((await pg.innerText("#myQuoteList")).includes("今天也要好好照顧自己"), "own quote is listed in settings");
  await pg.click("#appIconGrid .aib:has-text('小豬撲滿')"); await wait(300);
  ok((await pg.getAttribute('link[rel="apple-touch-icon"]', "href")).includes("piggy"), "home-screen icon can be chosen");
  await pg.selectOption("#quoteSet", "my:我的句子"); await wait(400);
  ok((await pg.$$eval("#quoteSet option", o => o.map(x => x.value))).includes("daojia"), "more built-in themes (道家智慧 etc.)");
  await tab("#tabRec"); await wait(300);
  ok((await pg.innerText("#quote")).includes("今天也要好好照顧自己"), "home shows own quote when my theme is chosen");

  // 4. create a household + invite
  await tab("#tabSet"); await wait(150); await pg.click("#setMenu .mi:has-text('家庭成員與邀請')"); await wait(150);
  await pg.fill("#famCard input", "簡家"); await pg.click("#famCard button:has-text('建立')"); await wait(400);
  ok((await pg.innerText("#famCard")).includes("簡家"), "household created");
  await pg.click("#famCard button:has-text('產生邀請連結')"); await wait(300);
  const invite = await pg.inputValue("#famCard .invurl");
  ok(/\?join=[^.]+\.[0-9a-f]{32}&openExternalBrowser=1$/.test(invite), "invite link: " + invite);
  await shot("02-family");

  // 5. family ledger
  ok(await pg.isVisible("#ledgerSw"), "ledger switch appears after joining a household");
  await pg.click("#ledgerSw button[data-k=fam]"); await wait(300);
  ok(await pg.isVisible("#wizard"), "family ledger wizard");
  await pg.fill("#wzBody input", "30000"); await pg.click("#wizard button:has-text('下一題')"); await wait(100);
  await pg.click("#wizard button:has-text('下一題')"); await wait(100);
  await pg.click("#wizard button:has-text('完成')"); await wait(300);
  await pg.fill("#vtext", "全聯 478"); await pg.click("#parse"); await wait(100); await pg.click("#confirm"); await wait(300);
  const famExp = await pg.evaluate(() => Object.entries(__store).filter(([k]) => k.includes("/ledgers/main/expenses/") && k.startsWith("households/")).map(([, v]) => v));
  ok(famExp.length === 1 && famExp[0].byName === "測試弟弟", "family expense records who wrote it");
  await pg.click("#ledgerSw button[data-k=me]"); await wait(200);
  await tab("#tabSet"); await pg.click("#setMenu .mi:has-text('分享給家人')"); await pg.selectOption("#shareLevel", "full"); await wait(1200);

  // 5b. 自己新增的帳本（旅行帳）
  await pg.evaluate(() => window.scrollTo(0, 0)); await wait(300);
  ok(!(await pg.$("#ledgerSw button.add")), "ledger switch has no ＋ button");
  await tab("#tabSet"); await pg.click("#setMenu .mi:has-text('新增帳本')"); await wait(150);
  await pg.fill("#fs_n", "日本旅行"); await pg.fill("#fs_b", "30000"); await pg.click("#fsSave"); await wait(500);
  const tripKey = await pg.evaluate(() => Object.keys(__store).find(k => /^users\/u1\/ledgers\/[^/]+$/.test(k) && !k.endsWith("/main")));
  ok(!!tripKey && (await pg.evaluate(k => __store[k].kind === "trip" && __store[k].name === "日本旅行" && __store[k].defaultAllowance === 30000, tripKey)), "trip ledger created under the user");
  ok((await pg.innerText("#ledgerSw button.on")).includes("日本旅行") && (await pg.innerText("#subline")).includes("日本旅行"), "app switches into the new trip ledger");
  await shot("02a-trip-home");
  ok(await pg.isHidden("#wizard"), "trip ledger skips the setup wizard");
  await pg.fill("#vtext", "拉麵 1200"); await pg.click("#parse"); await wait(100); await pg.click("#confirm"); await wait(300);
  const tripExp = await pg.evaluate(k => Object.entries(__store).filter(([p]) => p.startsWith(k + "/expenses/")).map(([, v]) => v.amount), tripKey);
  const mainHas = await pg.evaluate(() => Object.entries(__store).some(([p, v]) => p.startsWith("users/u1/ledgers/main/expenses/") && v.amount === 1200));
  ok(tripExp.length === 1 && tripExp[0] === 1200 && !mainHas, "trip expense goes to the trip ledger, not 我的帳");
  ok((await pg.innerText("#subline")).includes("1,200") || (await pg.innerText("#subline")).includes("1200"), "trip ledger shows its running total");
  await tab("#tabSet"); await wait(150);
  const tripMenu = await pg.innerText("#setMenu");
  ok(tripMenu.includes("這本帳本") && !tripMenu.includes("分享給家人") && !tripMenu.includes("家庭存錢目標"), "trip ledger settings: rename/delete, no family sharing");
  await shot("02b-trip-ledger");
  await tab("#tabRec"); await pg.click("#ledgerSw button[data-k=me]"); await wait(300);
  ok(!(await pg.innerText("#subline")).includes("日本旅行"), "switch back to 我的帳");
  await pg.click("#ledgerSw button:has-text('日本旅行')"); await wait(300);
  await tab("#tabSet"); await pg.click("#setMenu .mi:has-text('這本帳本')"); await wait(150);
  await pg.click("#fsDel"); await pg.click("#fsDel"); await wait(600);
  ok(!(await pg.evaluate(k => Object.keys(__store).some(p => p === k || p.startsWith(k + "/")), tripKey)), "deleting the trip ledger removes it and its entries");
  ok(!(await pg.innerText("#ledgerSw")).includes("日本旅行") && (await pg.innerText("#ledgerSw button.on")).includes("我的帳"), "after delete, back in 我的帳");
  await tab("#tabRec"); await wait(200);

  // 5c. 開發者回饋收件匣：一般人看不到，admins 名單上的人看得到
  await tab("#tabSet"); await pg.click("#setMenu .mi:has-text('意見回饋')"); await wait(300);
  await pg.fill("#fbText", "很好用，希望可以加旅行帳"); await pg.click("#fbSend"); await wait(300);
  ok(await pg.isHidden("#fbInbox"), "feedback inbox hidden for normal users");
  ok((await pg.innerText("#fbMsg")).includes("謝謝您的評論，我們會繼續努力"), "after sending feedback it says 謝謝您的評論，我們會繼續努力");
  await pg.evaluate(() => { __store["admins/u1"] = { note: "dev" }; __store["feedback/old1"] = { uid: "x", rating: 4, text: "日曆很好用", date: "2026-11-20", ts: 1 }; });
  await pg.click("#setBack"); await pg.click("#setMenu .mi:has-text('意見回饋')"); await wait(400);
  const inbox = await pg.innerText("#fbInbox");
  ok(await pg.isVisible("#fbInbox") && inbox.includes("共 2 則") && inbox.includes("希望可以加旅行帳") && inbox.includes("日曆很好用") && inbox.indexOf("旅行帳") < inbox.indexOf("日曆很好用"), "developer sees all feedback, newest first");
  await pg.evaluate(() => { delete __store["admins/u1"]; });
  await pg.click("#setBack"); await tab("#tabRec"); await wait(200);

  // 6. second user joins with the invite link
  await pg.evaluate(() => firebase.auth().signOut()); await wait(200);
  ok(await pg.isVisible("#who") && (await pg.innerText("#who")).includes("選擇使用者") && (await pg.innerText("#who")).includes("測試弟弟"), "signed out -> this device remembers 測試弟弟");
  ok(await pg.isHidden("#landing"), "landing hidden when the device has a profile");
  await pg.evaluate(() => localStorage.setItem("__nextuser", JSON.stringify({ uid: "u2", name: "測試媽媽" })));
  const local = invite.replace(/^https?:\/\/[^/]+\/family-ledger\//, BASE);
  await pg.goto(local); await wait(400);
  ok(await pg.isVisible("#joinHint"), "invite hint on landing");
  await pg.click(".loginBtn >> nth=0"); await wait(600);
  ok((await pg.innerText("#joinCard")).includes("簡家"), "join card names the household");
  await shot("03-join");
  await pg.fill("#joinCard input", "媽媽"); await pg.click("#joinCard button:has-text('加入')"); await wait(600);
  ok(!pg.url().includes("join="), "join param removed from URL");
  ok(await pg.isVisible("#wizard"), "new member gets own ledger wizard");
  for (let i = 0; i < 4; i++) { await pg.click("#wizard button:has-text('下一題')"); await wait(80); }
  await pg.click("#wizard button:has-text('先不用')"); await pg.click("#wizard button:has-text('完成')"); await wait(300); await noPin();
  await pg.click("#ledgerSw button[data-k=fam]"); await wait(400);
  ok(!(await pg.isVisible("#wizard")) && (await pg.innerText("#monthList")).includes("花"), "member sees the shared family ledger");
  await pg.click(".mrow >> nth=0"); await wait(300);
  ok((await pg.innerText("#rows")).includes("測試弟弟"), "shows who recorded each family entry");
  await shot("04-family-ledger");
  await pg.click("#ledgerSw button[data-k=me]"); await wait(300);
  await pg.click(".mrow >> nth=0"); await wait(300);
  ok((await pg.isVisible("#fam")) && (await pg.innerText("#fam")).includes("測試弟弟") && (await pg.innerText("#famBody")).includes("本月已支出"), "member sees what the other shared");

  // 7. owner sees the new member
  await pg.evaluate(() => firebase.auth().signOut()); await wait(200);
  await loginAs("u1", "測試弟弟", false);
  ok(await pg.isVisible("#whoBtns") && (await pg.innerText("#who")).includes("誰要記帳") && (await pg.innerText("#whoBtns")).includes("媽媽"), "picker shows me and family members");
  await pg.click("#whoBtns .tile:has-text('新增')"); await pg.fill("#fs_n", "姐姐"); await pg.click("#fsSave"); await wait(600);
  ok((await pg.innerText("#whoBtns")).includes("姐姐") && (await pg.innerText("#whoBtns")).includes("待邀請"), "added family member shows as 待邀請");
  await shot("05-who");
  await pg.click("#whoBtns .tile >> nth=0"); await wait(300);
  ok(await pg.isVisible("#tabbar") && await pg.isHidden("#who"), "tapping my tile enters the app");
  await tab("#tabSet"); await pg.click("#setMenu .mi:has-text('帳號')"); await wait(200);
  await pg.click("#acctCard button:has-text('設定密碼')"); await pg.fill("#fs_p1", "2468"); await pg.fill("#fs_p2", "2468"); await pg.click("#fsSave"); await wait(400);
  await pg.click("#acctBtn"); await wait(300); await pg.click("#whoBtns .tile >> nth=0"); await wait(200);
  await pg.fill("#fs_pin", "1111"); await pg.click("#fsSave"); await wait(300);
  ok(await pg.isVisible("#who") && (await pg.innerText("#fsMsg")).includes("不對"), "wrong password keeps you out");
  await pg.fill("#fs_pin", "2468"); await pg.click("#fsSave"); await wait(400);
  ok(await pg.isHidden("#who") && await pg.isVisible("#tabbar"), "right password lets you in");
  await tab("#tabSet"); await pg.click("#setMenu .mi:has-text('帳號')"); await wait(200);
  await pg.click("#acctCard button:has-text('更改或取消密碼')"); await pg.click("#fsDel"); await pg.click("#fsDel"); await wait(400);
  ok(!(await pg.evaluate(() => __store["users/u1"].pinHash)), "password can be removed");
  await pg.click("#acctBtn"); await wait(300);
  await pg.click("#who .whoLock"); await pg.click("#fsSave"); await wait(400);
  ok(!(await pg.isVisible("#whoBtns .tile:has-text('新增')")) && !(await pg.isVisible("#whoBtns .tile:has-text('編輯')")), "新增 and 編輯 can be hidden");
  await pg.click("#whoBtns .tile >> nth=0"); await wait(300);
  await tab("#tabSet"); await pg.click("#setMenu .mi:has-text('帳號')"); await wait(200);
  await pg.click("#acctCard button:has-text('重新顯示')"); await wait(400);
  ok(!(await pg.evaluate(() => __store["users/u1"].whoLocked)), "settings can bring them back");
  await tab("#tabRec"); await wait(200);
  await pg.evaluate(() => { document.body.style.minHeight = "3000px"; window.scrollTo(0, 800); }); await wait(400);
  ok(await pg.evaluate(() => document.getElementById("tabbar").classList.contains("away")), "tab bar hides after scrolling down");
  await pg.evaluate(() => window.scrollTo(0, 0)); await wait(400);
  ok(await pg.evaluate(() => !document.getElementById("tabbar").classList.contains("away")), "tab bar comes back at the top");
  await pg.evaluate(() => { document.body.style.minHeight = ""; });
  // 7b. invite from the 待邀請 tile -> 姐姐 joins and takes over that tile
  await pg.click("#acctBtn"); await wait(300);
  await pg.click("#whoBtns .tile:has-text('姐姐')"); await pg.click("#fsSave"); await wait(600);
  const sisInv = await pg.evaluate(() => { const k = Object.keys(__store).find(k => /\/invites\//.test(k) && __store[k].pname === "姐姐"); return k ? k.split("/")[1] + "." + k.split("/")[3] : ""; });
  ok(!!sisInv, "invite link remembers which tile it is for");
  await pg.click("#whoBtns .tile >> nth=0"); await wait(200);
  await pg.evaluate(() => firebase.auth().signOut()); await wait(200);
  await pg.evaluate(() => localStorage.setItem("__nextuser", JSON.stringify({ uid: "u3", name: "測試姐姐" })));
  await pg.goto(BASE + "?join=" + sisInv); await wait(400); await pg.click(".loginBtn >> nth=0"); await wait(700);
  ok((await pg.inputValue("#joinCard input")) === "姐姐", "join form is pre-filled with the tile's name");
  await pg.click("#joinCard button:has-text('加入')"); await wait(800);
  ok(await pg.evaluate(() => { const k = Object.keys(__store).find(k => /^households\/[^/]+$/.test(k)); return !(__store[k].pending || []).length && __store[k.replace(/$/, "/members/u3")].name === "姐姐"; }), "joining takes over the 待邀請 tile");
  for (let i = 0; i < 4; i++) { await pg.click("#wizard button:has-text('下一題')"); await wait(80); }
  await pg.click("#wizard button:has-text('先不用')"); await pg.click("#wizard button:has-text('完成')"); await wait(300); await noPin();
  await pg.evaluate(() => firebase.auth().signOut()); await wait(200);
  await loginAs("u1", "測試弟弟");
  // 7b2. 音樂：古典樂
  await pg.evaluate(() => window.scrollTo(0, 0)); await pg.click("#musicBtn"); await wait(150);
  await pg.click("#mGenre button[data-g='classic']"); await wait(100);
  ok((await pg.innerText("#mQ")).includes("古典樂"), "music pop-up offers 古典樂");
  ok(await pg.evaluate(() => CLASSICS.length >= 10 && FOLK.length >= 4 && [...CLASSICS, ...FOLK].every(c => { const s = c.build(); return s.ev.length > 50 && s.ev.every(e => e.m > 20 && e.m < 100 && e.t >= 0 && e.d > 0); })), "every classical piece builds valid notes");
  const e0 = errs.length; await pg.click("#mYes"); await wait(700); await pg.click("#mNext"); await wait(500);
  ok(errs.length === e0 && (await pg.innerText("#mQ")).includes("CLASSICS" ? "《" : ""), "classical music plays and skips without errors");
  const nm1 = await pg.innerText("#mQ"); await pg.click("#mPrev"); await wait(300);
  ok((await pg.innerText("#mQ")) !== nm1 && (await pg.innerText("#mQ")).includes("巴哈"), "上一首 goes back a song");
  const e1 = errs.length; await pg.click("#mGenre button[data-g='folk']"); await wait(600);
  ok(errs.length === e1 && (await pg.innerText("#mQ")).includes("綠袖子"), "民謠 plays too");
  await pg.click("#mClose"); await wait(100);
  { const exp = await pg.evaluate(() => { const d = new Date(Date.now() + 5 * 864e5); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); });
    await pg.evaluate(() => addCoupon("")); await wait(200);
    ok(await pg.isVisible("#fsFields input[type=date] >> nth=1"), "新增優惠券 has a 到期日 field");
    await pg.evaluate(e => { const ins = [...document.querySelectorAll("#fsFields input")]; const set = (el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); };
      set(ins[0], "星巴克"); set(ins[1], "175"); set(ins[2], "1"); set(document.querySelectorAll("#fsFields input[type=date]")[1], e); }, exp);
    await pg.click("#fsSave"); await wait(500);
    const tx = await pg.innerText("#cpCard");
    ok(tx.includes("星巴克") && tx.includes("剩 5 天") && (await pg.$("#cpCard .cpexp.warn")) !== null, "coupon shows its expiry and warns when ≤7 days: " + tx.replace(/\n/g, " | ").slice(0, 120)); }
  await pg.fill("#vtext", "新增 發發券 188 12/31到期 葉承燁送的\nLINE禮物券 287"); await pg.click("#parse"); await wait(150); await pg.click("#confirm"); await wait(500);
  { const tx = await pg.innerText("#cpCard"); ok(tx.includes("發發") && tx.includes("12/31 到期") && tx.includes("LINE禮物") && tx.includes("287"), "記一筆 adds several coupons at once with expiry: " + tx.replace(/\n/g, " | ").slice(0, 200)); }
  await tab("#tabSet"); ok((await pg.innerText("#setMenu .mi:has-text('讀經專注模式')")).includes("關"), "設定 lists 讀經專注模式, off by default");
  await pg.click("#setMenu .mi:has-text('讀經專注模式')"); await wait(200);
  ok(!(await pg.isChecked("#rfOn")) && await pg.isHidden("#rfBox"), "讀經專注模式 page starts switched off");
  await pg.check("#rfOn"); await wait(300);
  ok(await pg.isVisible("#rfBox") && (await pg.evaluate(() => rdPref().focusMin)) === 15 && (await pg.innerText("#rfBox")).includes("捷徑"), "turning it on shows minutes and the iPhone 捷徑 setup steps");
  ok(await pg.isChecked("#rfOff") && (await pg.inputValue("#rfOffName")) === "讀經專注結束", "退出讀經時自動關掉 is on with a 關閉 shortcut name");
  await pg.uncheck("#rfOn"); await wait(300); ok((await pg.evaluate(() => rdPref().focusMin)) === 0, "turning it off saves 0");
  await tab("#tabSet"); await wait(300); await pg.click("#setMenu .mi:has-text('使用說明與示範')"); await wait(300);
  ok(await pg.isVisible("#guideVid") && (await pg.$$("[data-sub='guide'] details")).length >= 15, "設定 has 使用說明與示範 with the video and a guide");
  ok(await pg.isVisible("#gdSkit") && await pg.isVisible("#gdPromo"), "guide page also has the AI skit and the promo video");
  ok(await pg.isVisible("#share_demo") && await pg.isVisible("#share_skit") && await pg.isVisible("#share_promo"), "each guide video has a 分享影片 button");
  { const got = await pg.evaluate(async () => { let sh = null; const o = navigator.share; navigator.share = d => { sh = d; return Promise.resolve(); }; await shareVid("skit"); navigator.share = o; return sh; });
    ok(got && /media\/skit\.mp4$/.test(got.url) && got.title.includes("零用錢"), "分享影片 shares the video link: " + JSON.stringify(got)); }
  await pg.click("#setBack"); await wait(200); await pg.click("#setMenu .mi:has-text('帳號')"); await wait(300);
  ok(JSON.stringify(await pg.$$eval(".acch", h => h.map(x => x.textContent))) === JSON.stringify(["功能開關", "密碼鎖", "選人畫面", "刪除帳號"]), "帳號 page sections use heading-size titles, starting with 功能開關");
  ok((await pg.$$eval(".featSet .opt.feat small", s => s.map(x => x.textContent))).length === 6 && (await pg.innerText("#feat_rec small")).includes("記一筆"), "each feature switch has a short how-to in small text");
  await pg.click("#feat_rec"); await wait(200); await pg.click("#feat_bd"); await wait(300);
  ok(await pg.isHidden("#tabRec") && await pg.isHidden("#tabCal") && await pg.isVisible("#tabNote"), "turning off 記帳 and 生日 in 設定 hides their tabs");
  await pg.evaluate(() => { view = "home"; render(); }); await wait(300);
  ok(await pg.evaluate(() => view === "note"), "with 記帳 off, home goes to 記事本");
  await tab("#tabSet"); await wait(200); await pg.click("#setMenu .mi:has-text('帳號')"); await wait(300);
  await pg.click("#feat_rec"); await wait(200); await pg.click("#feat_bd"); await wait(300);
  ok(await pg.isVisible("#tabRec") && await pg.isVisible("#tabCal"), "turning them back on shows the tabs again");
  await pg.click("#feat_ai"); await wait(300);
  ok(await pg.isHidden("#tabAi") && await pg.isVisible("#tabRec"), "AI 幫你輸入 can be turned off on its own");
  await pg.evaluate(() => { view = "ai"; render(); }); await wait(300);
  ok(await pg.evaluate(() => view !== "ai"), "with AI off, the AI page is not shown");
  await tab("#tabSet"); await wait(200); await pg.click("#setMenu .mi:has-text('帳號')"); await wait(300);
  await pg.click("#feat_rec"); await wait(200); await pg.click("#feat_rec"); await wait(300);
  ok(await pg.isHidden("#tabAi"), "toggling another feature keeps AI off");
  await pg.click("#feat_ai"); await wait(300);
  ok(await pg.isVisible("#tabAi"), "turning AI back on shows its tab again");
  // 已移除的類別一鍵搬家
  await pg.evaluate(async () => { await col.add({ ...byFields(), date: cur + "-03", month: cur, category: "舊類別甲", amount: 77, note: "測試搬家" }); }); await wait(400);
  await pg.evaluate(() => openCat(ownCat("", true))); await wait(300);
  ok(await pg.isVisible("#csMove"), "removed-category sheet offers to move them");
  await pg.selectOption("#csMoveTo", await pg.evaluate(() => cats()[0].name)); await pg.click("#csMove"); await wait(600);
  ok(await pg.evaluate(() => Object.values(__store).some(v => v.note === "測試搬家" && v.category === cats()[0].name)), "moving puts them into the chosen category");
  // 預設直接進入
  await pg.evaluate(() => { setAutoWho(true); sessionStorage.removeItem("fl_picked"); whoAsk = false; render(); }); await wait(300);
  ok(await pg.evaluate(() => !needWho()) && await pg.isHidden("#who"), "with 直接進入 on, opening the site skips the picker");
  await pg.evaluate(() => { whoEdit = false; whoAsk = true; setPicked(false); render(); }); await wait(300);
  ok(await pg.isVisible("#who"), "the avatar button still opens the picker");
  await pg.evaluate(() => { setAutoWho(false); setPicked(true); render(); }); await wait(300);
  // 讀經
  // 沒設背景就沒有背景（不放預設照片）
  ok((await pg.$eval("#bgLayer", e => e.style.backgroundImage)) === "" && !(await pg.$eval("body", b => b.classList.contains("hasbg"))), "no background photo by default");
  await tab("#tabRead"); await wait(800);
  ok(await pg.isHidden("#ledgerSw"), "讀經 page hides the 我的帳/全家的帳 switch");
  ok(JSON.stringify(await pg.$$eval("#rdKind button", b => b.map(x => x.textContent))) === JSON.stringify(["講經版本（5）", "經文原本（4）"]) && (await pg.getAttribute("#rdKind button[data-k='talk']", "aria-pressed")) === "true", "讀經 has 講經版本／經文原本 categories, 講經版本 first");
  ok((await pg.$$("#rdMain .rdbook")).length === 5 && !(await pg.$("#rdMain .rdbook[data-id='hb']")) && await pg.isVisible("#rdHelp") && !(await pg.innerText("#rdHelp")).includes("簡琮諺"), "講經版本 shows the five lecture books with a short note");
  await pg.click("#rdKind button[data-k='orig']"); await wait(200);
  ok(JSON.stringify(await pg.$$eval("#rdMain .rdbook", b => b.map(x => x.dataset.id))) === JSON.stringify(["wlsg", "tsg", "hb", "sxg"]), "經文原本 shows 無量壽經、太上感應篇、彙編、十善業道經 原文");
  ok((await pg.$eval("#rdMain .rdbook[data-id='wlsg'] .rdcover", e => getComputedStyle(e).backgroundImage)).includes("books/wlsg/cover.jpg"), "無量壽經（原文） uses the book-cover photo");
  await shot("08a-orig-shelf");
  ok((await pg.evaluate(async () => (await fetch("books/wlsg/cover.jpg")).ok)), "cover photo file is there");
  await pg.click("#rdMain .rdbook[data-id='wlsg']"); await wait(300);
  ok((await pg.innerText("#rdMain")).includes("目錄") && (await pg.innerText("#rdMain .rdep >> nth=3")).includes("法會聖眾第一") && (await pg.innerText("#rdIntro")).includes("五種譯本"), "無量壽經（原文） book page lists 序 then the 48 品");
  await pg.click("#rdMain .rdep >> nth=6"); await wait(800);
  ok((await pg.innerText("#rdS7")).includes("法藏因地第四") && (await pg.innerText("#rdS7")).includes("經文") && (await pg.$$("#rdText p.rdverse[data-n='7']")).length === 20, "法藏因地第四 opens with its 20 verse lines shown as 偈頌");
  ok((await pg.$$("#rdText .rdsech")).length === 53 && await pg.evaluate(() => { const h = document.getElementById("rdS7").getBoundingClientRect().top; return h > 0 && h < 200; }), "經文原本 is one continuous text, opened at the chosen 段");
  await pg.evaluate(() => openEp("wlsg", 9)); await pg.waitForFunction(() => document.querySelectorAll("#rdText p.rdnote").length > 0, null, { timeout: 8000 }); await wait(200);
  { const h = await pg.innerText("#rdS9 h1"); ok(h.includes("發大誓願第六") && (await pg.innerText("#rdTitle")).includes("第 9 段"), "第 9 段 is 發大誓願第六: " + JSON.stringify(h)); }
  ok((await pg.$$("#rdText p.rdnote[data-n='9']")).length === 24, "發大誓願第六 has 24 small-text 願名 lines");
  ok((await pg.innerText("#rdText p.rdnote[data-n='9'] >> nth=0")).trim() === "一、國無惡道願。二、不墮惡趣願。", "願名 text is unchanged");
  await pg.evaluate(() => document.getElementById("rdClose").click()); await wait(300);
  await pg.click("#rdBack"); await wait(300);
  await pg.click("#rdKind button[data-k='talk']"); await wait(200);
  ok((await pg.getAttribute("#rdMain .rdbook", "data-id")) === "wls", "無量壽經 is first on the 讀經 shelf");
  ok((await pg.innerText("#rdHas")) === "目前收錄：" + (await pg.evaluate(() => rdIdx.books.map(b => b.name))).join("、") + "。" && (await pg.innerText("#rdHas")).includes("太上感應篇彙編"), "目前收錄 lists every shelf book in shelf order");
  // 太上感應篇彙編（不含筆記）：依經文分段、目錄顯示標題、缺字用原書字形圖片
  await pg.click("#rdKind button[data-k='orig']"); await wait(200);
  ok((await pg.innerText("#rdMain .rdbook[data-id='hb']")).includes("共 134 段"), "彙編 is on the shelf with 134 段");
  // 以前一段一份的重點，改成整本連續後要搬過來
  await pg.evaluate(() => localStorage.setItem(`fl_rdm_${myId}_hb_7`, JSON.stringify([{ id: "oldmk", p: 1, s: 0, pe: 1, e: 4, t: "舊的重點", note: "舊筆記", ts: 1 }])));
  await pg.click("#rdMain .rdbook[data-id='hb']"); await wait(300);
  ok((await pg.innerText("#rdMain")).includes("目錄") && (await pg.innerText("#rdMain .rdep >> nth=7")).includes("禍福無門") && (await pg.$$("#rdMain .rdr")).length === 7, "彙編 book page lists sections by their 經文 titles");
  ok(!(await pg.$("#rdVideo")) && (await pg.innerText("#rdIntro")).includes("不含個人筆記"), "彙編 intro, no video link");
  await pg.click("#rdMain .rdep >> nth=6"); await wait(800);
  ok((await pg.innerText("#rdTitle")).includes("第 7 段") && (await pg.innerText("#rdS7")).includes("卷一・前言") && (await pg.innerText("#rdS7")).includes("原書第 37 頁"), "彙編 section opens with its title and page");
  ok((await pg.$$("#rdText .rdsech")).length === 134 && (await pg.$$("#rdText .rdnav")).length === 0, "彙編 is one continuous text with all 134 段");
  ok(await pg.evaluate(() => { const m = rdMk.items.find(x => x.id === "oldmk"); return !!m && m.p === rdCur.offs[7] + 1 && m.note === "舊筆記"; }), "old per-section highlight moved onto the same sentence in the continuous text");
  const gl = await pg.evaluate(() => { const g = document.querySelector("#rdText .rdgl"); if (!g) return null; const r = new Image(); return { bg: g.style.backgroundImage, txt: g.closest("p").textContent.includes("病□久廢") }; });
  ok(gl && gl.bg.includes("books/hb/glyph/g1.png") && gl.txt, "missing character shows the original glyph image, text unchanged");
  ok(!(await pg.$("#rdText .fn")) && !(await pg.innerText("#rdText")).includes("ㄒㄧㄢ"), "no personal notes in the 彙編 text");
  await shot("08-hb-reader");
  await pg.evaluate(() => document.getElementById("rdChNext").click()); await wait(800);
  ok((await pg.innerText("#rdS8 h1")).includes("禍福無門") && (await pg.innerText("#rdTitle")).includes("第 8 段") && (await pg.innerText("#rdChNext")).includes("下一段") && await pg.evaluate(() => { const h = document.getElementById("rdS8").getBoundingClientRect().top; return h > 0 && h < 200; }), "下一段 jumps down to the first 經文 section");
  await pg.evaluate(() => { const o = document.getElementById("rdOver"); o.scrollTop += 300; }); await wait(400);
  ok(await pg.evaluate(() => { const p = rdPref().prog.hb; return p.n === 8 && p.pos > 0; }), "reading spot is saved as 段 + position inside it");
  ok((await pg.innerText("#rdText")).includes("禍福無門") && (await pg.innerText("#rdText")).includes("太上感應篇註講證案彙編序"), "scrolling up reaches the earlier 段 without pressing anything");
  // 語音背誦（假的語音辨識：__say 送出聽到的字）
  await pg.evaluate(() => { window.__recs = []; const F = class { start() { window.__recs.push(this) } stop() { this.abort() } abort() { if (this.x) return; this.x = 1; setTimeout(() => this.onend && this.onend(), 0) } };
    window.SpeechRecognition = window.webkitSpeechRecognition = F; window.__say = (...a) => { const r = window.__recs[window.__recs.length - 1], alt = a.map(t => ({ transcript: t })); r.onresult({ results: [alt] }) }; });
  await pg.evaluate(() => rdJump(22, 0, true)); await wait(300); await shot("08b-recite-btn");
  await pg.click("#rdS22 .rcgo"); await pg.waitForFunction(() => rcPy); await wait(200);
  ok(await pg.isVisible("#rcOver") && (await pg.innerText("#rcText .rcscr")) === "是道則進，非道則退。" && (await pg.innerText("#rcText")).includes("田夫"), "背誦 opens with the 經文 sentence and the whole 段 below");
  await shot("08c-recite-pick");
  await pg.click("#rcRange [data-r='all']"); await pg.click("#rcStart"); await wait(200);
  ok((await pg.$$eval("#rcText i.c", x => x.every(e => getComputedStyle(e).color === "rgba(0, 0, 0, 0)"))), "開始背誦 hides every character");
  await pg.evaluate(() => __say("是道")); ok(await pg.evaluate(() => rc.pos) === 2 && (await pg.$$("#rcText i.ok")).length === 2, "spoken characters appear as you go");
  await pg.evaluate(() => __say("世道澤近飛道")); ok(await pg.evaluate(() => rc.pos) === 6, "same-sound characters count");
  await pg.click("#rcLive [data-h='1']"); ok((await pg.$$("#rcText i.hint")).length === 1 && await pg.evaluate(() => rc.pos) === 6, "提示下一個字 shows one character without moving on");
  await pg.click("#rcLive [data-h='s']"); ok((await pg.$$("#rcText i.hint")).length === 2, "提示下一句 shows up to the next punctuation");
  await pg.evaluate(() => __say("別的東西", "世道澤近飛道澤退")); ok(await pg.evaluate(() => rc.pos) === 8, "a second guess from the recogniser is used when it fits");
  { const n0 = await pg.evaluate(() => __recs.length); await pg.evaluate(() => __recs[__recs.length - 1].abort()); await wait(1000); ok(await pg.evaluate(n => __recs.length > n && rcMicOn(), n0), "the microphone restarts by itself when the phone stops it"); }
  await pg.evaluate(() => __say("自此至三百善實言作善之事")); ok(await pg.evaluate(() => rc.pos) === 20, "carries on into the 註解");
  await wait(500); await shot("08d-recite-live");
  await pg.click("#rcPass"); await wait(200); ok(await pg.evaluate(() => rc.pos) === 26 && (await pg.$$("#rcText i.pass")).length === 6, "這句算過 moves past one clause");
  await pg.click("#rcKbBtn"); await wait(200); await pg.fill("#rcKb", "立有福報者也"); ok(await pg.evaluate(() => rc.pos) === 32 && await pg.isHidden("#rcMic") && !(await pg.evaluate(() => rcMicOn())), "keyboard mode uses the same matching, microphone off");
  await pg.click("#rcEnd"); await wait(200); ok(await pg.isVisible("#rcStart") && (await pg.$$("#rcText i.h")).length === 0 && await pg.evaluate(() => rdPref().recite.hb_22.pos === 32), "結束 shows the text again and remembers the spot");
  await pg.click("#rcText [data-s='0']"); await pg.click("#rcRange [data-r='sent']"); await pg.click("#rcStart"); await wait(200);
  await pg.evaluate(() => __say("是道則進非道則退")); ok((await pg.innerText("#rcTip")).includes("自己背出 8／8 字（100%）") && !(await pg.evaluate(() => rcMicOn())), "只背這一句 finishes with a score and turns the microphone off: " + await pg.innerText("#rcTip"));
  await shot("08e-recite-done");
  await pg.click("#rcAgain"); await wait(200); await pg.evaluate(() => __recs[__recs.length - 1].onerror({ error: "not-allowed" })); ok((await pg.innerText("#rcTip")).includes("麥克風沒有開放") && !(await pg.evaluate(() => rcMicOn())), "blocked microphone explains what to do");
  await pg.click("#rcEnd"); await pg.click("#rcHelpBtn"); await wait(200); await shot("08f-recite-help");
  await pg.click("#rcClose"); await wait(200); ok(await pg.isHidden("#rcOver") && await pg.isVisible("#rdOver"), "‹ goes back to the reader");
  await pg.evaluate(() => rcOpen("hb", 7)); await wait(300); ok(await pg.evaluate(() => !!document.querySelector("#rcText .rdgl") && !rc.T.includes("□")), "missing character keeps its glyph image and is not asked for");
  await pg.evaluate(() => rcClose()); { const ms = await pg.evaluate(() => { const t = performance.now(); rcOpen("hb", 26); const d = performance.now() - t; rcClose(); return d }); ok(ms < 3000, "longest 段 (2 萬字) opens in " + Math.round(ms) + " ms"); }
  await pg.evaluate(() => openEp("tsg", 1)); await wait(800);
  ok((await pg.innerText("#rdS1 h1")).includes("太上曰") && (await pg.innerText("#rdText")).includes("禍福無門，惟人自召") && (await pg.innerText("#rdText .rdsrc")).includes("book.bfnn.org"), "太上感應篇（原文） opens with its source shown as bfnn");
  await pg.evaluate(() => openEp("sxg", 2)); await wait(800);
  ok((await pg.innerText("#rdS2 h1")).includes("佛說十善業道經") && (await pg.innerText("#rdText p.rdnote[data-n='2']")).includes("實叉難陀") && (await pg.innerText("#rdText .rdsrc")).includes("amtb"), "十善業道經（原文） 經文 shows the translator");
  await pg.evaluate(() => document.getElementById("rdClose").click()); await wait(300);
  await pg.click("#rdBack"); await wait(300);
  ok((await pg.getAttribute("#rdKind button[data-k='orig']", "aria-pressed")) === "true", "going back to the shelf keeps the chosen category");
  await pg.click("#rdKind button[data-k='talk']"); await wait(200);
  await pg.click("#rdMain .rdbook[data-id='wls']"); await wait(300);
  ok((await pg.$$("#rdMain .rdr")).length === 30 && (await pg.$$("#rdMain .rdep")).length === 20, "book page has 1–20, 21–40 … and 20 episodes");
  ok(await pg.getAttribute("#rdVideo", "href") === "https://www.youtube.com/playlist?list=PLj3-6Dw0D3Q4LAmJ7x70Vf9u28UNIlgQ8" && await pg.getAttribute("#rdVideo", "target") === "_blank", "book page links to its YouTube playlist");
  ok(await pg.evaluate(() => { const i = document.getElementById("rdIntro"), v = document.getElementById("rdVideo"), g = document.querySelector(".rdeps"); return i && i.innerText.includes("夏蓮居") && (g.compareDocumentPosition(v) & Node.DOCUMENT_POSITION_FOLLOWING); }), "book page shows an intro, and the video link sits below the episodes");
  await pg.click("#rdMain .rdr >> nth=1"); await wait(200);
  ok((await pg.innerText("#rdMain .rdep >> nth=4")).startsWith("25"), "choosing 21–40 lists episodes 21–40");
  await pg.click("#rdMain .rdep >> nth=4"); await wait(800);
  ok(await pg.isVisible("#rdOver") && (await pg.innerText("#rdTitle")).includes("第 25 集") && (await pg.$$("#rdText p")).length > 5, "tapping an episode opens the reader");
  await pg.evaluate(() => { rdSet({ focusMin: 0 }); rdFocusAdd(60 * 60000); }); await wait(100);
  ok(await pg.isHidden("#rdFocus"), "讀經專注模式 is off by default: no prompt even after an hour");
  await pg.evaluate(() => { rdSet({ focusMin: 5 }); rdFocusAcc = 0; rdFocusShown = false; rdFocusAdd(4 * 60000); }); await wait(100);
  ok(await pg.isHidden("#rdFocus"), "no prompt before the set time");
  await pg.evaluate(() => rdFocusAdd(60001)); await wait(100);
  ok(await pg.isVisible("#rdFocus") && (await pg.innerText("#rdFocus")).includes("已經讀經 5 分鐘了"), "after reading longer than the set minutes, asks whether to turn on 專注模式");
  await pg.click("#rdFocusNo"); await wait(100);
  ok(await pg.isHidden("#rdFocus"), "不用 closes the prompt");
  ok(await pg.evaluate(() => rdFocusExit() === false), "exiting does not run the 關閉 shortcut if 專注模式 was not turned on by the app");
  ok(await pg.evaluate(() => { rdFocusOn = true; return rdFocusExit() === true && rdFocusOn === false; }), "exiting runs the 關閉 shortcut once when the app turned 專注模式 on");
  ok(await pg.evaluate(() => { rdSet({ focusOff: false }); rdFocusOn = true; const r = rdFocusExit(); rdSet({ focusOff: true }); return r === false; }), "auto 關閉 can be switched off");
  await pg.evaluate(() => rdSet({ focusMin: 0 }));
  // 到影片聽這一段（無量壽經）：影片長度用假的 100 分鐘測
  ok(await pg.evaluate(() => rdVidDur[rdCur.id + "/" + rdCur.n] === 7003), "video length comes from books/wls/video.json (no need to read the video; works on iPhone)");
  await pg.evaluate(() => { rdVidDur[rdCur.id + "/" + rdCur.n] = 6000; const o = document.getElementById("rdOver"); o.scrollTop = (o.scrollHeight - o.clientHeight) / 2; rdVidUpdate(); }); await wait(300);
  const vm = await pg.evaluate(() => [document.getElementById("rdVid").textContent, Math.floor(rdTextFrac() * 6000 / 60)]);
  ok(await pg.isVisible("#rdVid") && vm[0] === `▶ 到影片第 ${vm[1]} 分鐘聽` && vm[1] > 25 && vm[1] < 75, "middle of the text → 到影片第 N 分鐘聽 (N from the reading position): " + vm[0]);
  await pg.evaluate(() => document.getElementById("rdVid").click()); await wait(150);
  const ask = await pg.innerText("#rdVidAsk");
  ok(await pg.isVisible("#rdVidAsk") && ask.includes("不一定準確") && ask.includes(`第 ${vm[1]} 分鐘之後的 0～3 分鐘內`), "tapping ▶ first explains it may be off and to look 0–3 minutes after");
  await pg.click("#rdVidCancel"); await wait(100); ok(await pg.isHidden("#rdVidAsk"), "取消 closes the explanation");
  await pg.evaluate(() => { document.getElementById("rdVid").click(); document.getElementById("rdVidPlay").click(); }); await wait(200);
  ok(await pg.isVisible("#rdVidBox") && (await pg.$eval("#rdVidEl", v => v.src)).includes("02-039-0025.mp4"), "開始播放 opens that episode's video");
  ok((await pg.$eval("#rdVidEl", v => v.src)).includes("#t=") && (await pg.getAttribute("#rdVidOpen", "href")).includes("02-039-0025.mp4"), "video starts at the estimated time and has a direct-open backup link");
  await pg.evaluate(() => document.getElementById("rdVidEl").dispatchEvent(new Event("error"))); await wait(100);
  ok(await pg.isVisible("#rdVidErr") && (await pg.getAttribute("#rdVidYt", "href")).includes("youtube.com"), "if the video can't load, it shows backup ways to watch");
  await pg.click("#rdVidClose"); await wait(100); ok(await pg.isHidden("#rdVidBox"), "✕ closes the video");
  await pg.evaluate(() => { const o = document.getElementById("rdOver"); o.scrollTop = 0; }); await wait(400); await pg.evaluate(() => { const o = document.getElementById("rdOver"); o.classList.add("rdui"); rdBar = true; }); await wait(300);
  await pg.click("#rdSetBtn"); await pg.click("#rdThemes button[data-t='night']"); await pg.click("#rdBigger"); await wait(200);
  ok(await pg.evaluate(() => document.getElementById("rdOver").dataset.theme === "night" && rdPref().size === 20), "reader theme and font size can change");
  await pg.click("#rdSetBtn"); await pg.evaluate(() => document.getElementById("rdNext").click()); await wait(800);
  ok((await pg.innerText("#rdTitle")).includes("第 26 集"), "next episode button works");
  // 標重點、寫筆記
  await pg.evaluate(() => { const p = document.querySelector("#rdText p[data-i='1']"); const r = document.createRange(); r.setStart(p.firstChild, 2); r.setEnd(p.firstChild, 12); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.dispatchEvent(new Event("selectionchange")); }); await wait(200);
  ok(await pg.isVisible("#rdSelBar"), "selecting text shows 標重點 / 寫筆記");
  await pg.dispatchEvent("#rdHlNote", "pointerdown"); await wait(200);
  ok((await pg.$$("#rdText mark.rdhl")).length === 1 && await pg.isVisible("#rdNoteBox"), "寫筆記 saves the passage and opens the note box");
  await pg.fill("#rdNoteT", "這段要記住"); await pg.click("#rdNoteSave"); await wait(300);
  ok(await pg.evaluate(() => { const m = document.querySelector("#rdText mark.rdhl"); const p = document.querySelector("#rdText p[data-i='1']"); return m.classList.contains("hasnote") && m.textContent.length === 10 && p.textContent === rdMk.j.p[1]; }), "highlight keeps the scripture text unchanged and shows the note mark");
  ok(await pg.evaluate(() => getComputedStyle(document.querySelector("#rdText mark.rdhl")).backgroundColor === "rgba(0, 0, 0, 0)"), "highlights are not coloured while just reading");
  // 重疊再標一次：合併成一則
  await pg.evaluate(() => { const p = document.querySelector("#rdText p[data-i='1']"); const t = [...p.childNodes]; const r = document.createRange(); const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); let n = 0, a = null, b = null, ao = 0, bo = 0; for (let x = w.nextNode(); x; x = w.nextNode()) { if (!a && n + x.length > 6) { a = x; ao = 6 - n } if (!b && n + x.length >= 18) { b = x; bo = 18 - n } n += x.length } r.setStart(a, ao); r.setEnd(b, bo); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.dispatchEvent(new Event("selectionchange")); }); await wait(200);
  await pg.dispatchEvent("#rdHl", "pointerdown"); await wait(300);
  ok((await pg.innerText("#rdHint")).length > 0, "marking shows a light hint at the top: " + await pg.innerText("#rdHint"));
  ok(await pg.evaluate(() => rdMk.items.length === 1 && rdMk.items[0].s === 2 && rdMk.items[0].e === 18 && rdMk.items[0].note === "這段要記住"), "marking an overlapping passage merges into one highlight and keeps the note");
  await pg.evaluate(() => { document.getElementById("rdOver").classList.add("rdui"); }); await pg.click("#rdMkBtn"); await wait(200);
  ok(await pg.evaluate(() => getComputedStyle(document.querySelector("#rdText mark.rdhl")).backgroundColor !== "rgba(0, 0, 0, 0)"), "opening 重點筆記 colours the highlights in the text");
  ok((await pg.innerText("#rdMkList")).includes("這段要記住") && (await pg.innerText("#rdMkN")) === "1", "bottom 重點筆記 lists this episode's highlights and notes");
  await pg.click("#rdMkClose"); await wait(100);
  await pg.evaluate(() => openEp(rdCur.id, rdCur.n)); await wait(1200);
  ok((await pg.$$("#rdText mark.rdhl")).length === 1, "highlights are saved and come back when reopening the episode");
  await pg.click("#rdMkBtn"); await wait(200);
  await pg.click("#rdMkList .rdmkdel >> nth=0"); await pg.click("#rdMkList .rdmkdel >> nth=0"); await wait(300);
  ok(await pg.evaluate(() => rdMk.items.length === 1 && !rdMk.items[0].note), "刪筆記 in the list removes just the note");
  await pg.click("#rdMkList .rdmkdel >> nth=0"); await pg.click("#rdMkList .rdmkdel >> nth=0"); await wait(300); await pg.click("#rdMkClose"); await wait(100);
  ok((await pg.$$("#rdText mark.rdhl")).length === 0, "a highlight can be deleted");
  await pg.evaluate(() => { const o = document.getElementById("rdOver"); o.classList.add("rdui"); rdBar = true; o.scrollTop = 0; }); await wait(300);
  await pg.click("#rdPgNext"); await wait(900);
  ok(await pg.evaluate(() => document.getElementById("rdOver").scrollTop > 200 && document.getElementById("rdOver").classList.contains("rdui")), "下一頁 scrolls a page and keeps the toolbar open");
  const findFrom = await pg.evaluate(() => document.getElementById("rdOver").scrollTop);
  ok(await pg.evaluate(() => document.getElementById("rdFindBack").hidden), "↩ 回原處 stays hidden before searching");
  await pg.click("#rdFindBtn"); await wait(150); await pg.fill("#rdFindQ", "的"); await wait(500);
  { const n = await pg.innerText("#rdFindN"); const m = n.match(/^1\/(\d+)$/); ok(m && +m[1] > 1 && (await pg.$$("#rdText mark.rdf")).length === +m[1], "搜尋 finds and highlights the word in this episode: " + n);
    await pg.click("#rdFindDn"); await wait(100); ok((await pg.innerText("#rdFindN")).startsWith("2/"), "▼ goes to the next match");
    await pg.click("#rdFindDn"); await pg.click("#rdFindDn"); await pg.click("#rdFindDn"); await wait(150);
    ok(await pg.isVisible("#rdFindBack"), "↩ 回原處 shows after search jumps away");
    await pg.click("#rdFindBack"); await wait(300);
    ok(await pg.evaluate(f => Math.abs(document.getElementById("rdOver").scrollTop - f) <= 3 && document.getElementById("rdFind").hidden && !document.querySelector("#rdText mark.rdf"), findFrom), "↩ 回原處 jumps back to where you were reading and closes search");
    ok(await pg.evaluate(f => { const o = document.getElementById("rdOver"), p = rdPref().prog[rdCur.id]; return Math.abs(p.pos - f / (o.scrollHeight - o.clientHeight)) < 0.01; }, findFrom), "reading progress keeps the original spot, not the search result");
    await pg.click("#rdFindBtn"); await wait(150); await pg.fill("#rdFindQ", "的"); await wait(500);
    await pg.click("#rdFindDn"); await pg.click("#rdFindDn"); await pg.click("#rdFindDn"); await wait(150);
    await pg.click("#rdFindX"); await wait(150);
    ok(await pg.isVisible("#rdFindAsk") && await pg.isVisible("#rdFind"), "✕ after jumping away asks 要回到原本讀的地方嗎？ instead of closing");
    await pg.click("#rdFindAskBack"); await wait(300);
    ok(await pg.evaluate(f => Math.abs(document.getElementById("rdOver").scrollTop - f) <= 3 && document.getElementById("rdFind").hidden, findFrom), "回原位 in the question jumps back and closes search");
    await pg.click("#rdFindBtn"); await wait(150); await pg.fill("#rdFindQ", "的"); await wait(500);
    await pg.click("#rdFindDn"); await pg.click("#rdFindDn"); await wait(150);
    const stayAt = await pg.evaluate(() => document.getElementById("rdOver").scrollTop);
    await pg.click("#rdFindX"); await wait(150); await pg.click("#rdFindAskStay"); await wait(200);
    ok(await pg.evaluate(f => Math.abs(document.getElementById("rdOver").scrollTop - f) <= 3 && document.getElementById("rdFind").hidden, stayAt), "留在這裡 closes search and stays at the match");
    ok((await pg.$$("#rdText mark.rdf")).length === 0 && await pg.evaluate(() => document.querySelector("#rdText p[data-i='3']").textContent === rdMk.j.p[3]), "closing search removes the marks and leaves the text unchanged");
    await pg.click("#rdFindBtn"); await wait(150);
    await pg.click("#rdFindX"); await wait(100); ok(await pg.evaluate(() => document.getElementById("rdFind").hidden) && (await pg.$$("#rdText mark.rdf")).length === 0 && await pg.evaluate(() => document.querySelector("#rdText p[data-i='3']").textContent === rdMk.j.p[3]), "✕ without jumping away closes right away (no question)"); }
  { const b = await pg.$(".rdprog .rdbar"); const bb = await b.boundingBox(); await pg.mouse.move(bb.x + 2, bb.y + bb.height / 2); await pg.mouse.down(); await pg.mouse.move(bb.x + bb.width * 0.5, bb.y + bb.height / 2, { steps: 4 }); await pg.mouse.up(); await wait(200);
    const pct = await pg.innerText("#rdPct"); ok(Math.abs(parseInt(pct) - 50) <= 3 && await pg.evaluate(() => document.getElementById("rdOver").classList.contains("rdui")), "dragging the progress bar jumps to that % (" + pct + ")"); }
  ok(await pg.evaluate(() => document.querySelector("meta[name=viewport]").content.includes("maximum-scale=1")), "reader resets and locks pinch zoom while open");
  await pg.click("#rdSetBtn2"); await wait(200);
  ok(await pg.isVisible("#rdBright"), "bottom 設定 opens the settings with brightness");
  await pg.evaluate(() => { const r = document.getElementById("rdBright"); r.value = 60; r.dispatchEvent(new Event("input")); }); await wait(100);
  ok(await pg.evaluate(() => Math.abs(+getComputedStyle(document.getElementById("rdDim")).opacity - 0.4) < 0.01 && rdPref().bright === 60), "brightness dims the reader");
  await pg.click("#rdSetBtn2"); await pg.click("#rdChPrev"); await wait(900);
  ok((await pg.innerText("#rdTitle")).includes("第 25 集"), "上一集 in the bottom toolbar works");
  await pg.evaluate(() => document.getElementById("rdChNext").click()); await wait(900);
  await pg.click("#rdClose"); await wait(300);
  ok(await pg.evaluate(() => !document.querySelector("meta[name=viewport]").content.includes("maximum-scale")), "pinch zoom comes back after closing the reader");
  await pg.click("#rdContinue"); await wait(900);
  await pg.evaluate(() => { const o = document.getElementById("rdOver"); o.scrollTop = (o.scrollHeight - o.clientHeight) * 0.4; }); await wait(300);
  await pg.evaluate(() => closeEp()); await wait(300);
  ok(await pg.isHidden("#rdOver") && /第 26 集（4\d%）/.test(await pg.innerText("#rdContinue")), "closing remembers the episode and how far you read");
  await pg.click("#rdContinue"); await wait(900);
  ok(await pg.evaluate(() => { const o = document.getElementById("rdOver"); const f = o.scrollTop / (o.scrollHeight - o.clientHeight); return f > 0.35 && f < 0.45; }), "reopening jumps back to the same spot");
  await pg.evaluate(() => closeEp()); await wait(300);
  await pg.click("#rdBack"); await wait(200);
  // 日記
  await tab("#tabDiary"); await wait(400);
  ok(await pg.isVisible("#vDiary") && (await pg.innerText("#dyTitle")).includes("今天") && await pg.isDisabled("#dySave"), "日記 opens on today with a 儲存 button");
  await pg.fill("#dyText", "今天去攀岩，手好痠。"); await wait(1800);
  ok(await pg.evaluate(() => Object.entries(__store).some(([k, v]) => /^users\/u1\/diary\//.test(k) && (v.draft || "").includes("攀岩"))), "unsaved text is kept as a draft");
  await pg.click("#dyMoods .dymood >> nth=0"); await pg.click("#dySave"); await wait(500);
  ok((await pg.inputValue("#dyText")) === "" && (await pg.innerText("#dyEntries")).includes("今天去攀岩") && (await pg.innerText("#dyEntries")).includes("😄"), "儲存 adds it below and clears the box");
  await pg.fill("#dyText", "晚上吃火鍋"); await pg.click("#dySave"); await wait(500);
  ok((await pg.$$("#dyEntries .dyent")).length === 2, "can save several entries on the same day");
  await pg.click("#dyEntries .dyent >> nth=0"); await wait(200); await pg.fill("#fs_dt", "晚上吃麻辣火鍋"); await pg.click("#fsSave"); await wait(400);
  ok((await pg.innerText("#dyEntries")).includes("麻辣火鍋"), "a saved entry can be edited");
  await pg.fill("#dyJump", "2025-03-14"); await pg.dispatchEvent("#dyJump", "change"); await wait(300);
  ok((await pg.innerText("#dyTitle")).includes("2025 年 3 月 14 日") && await pg.isVisible("#dyToday"), "the small box can open any past date");
  await pg.fill("#dyText", "一年前的日記"); await pg.click("#dySave"); await wait(500); await pg.click("#dyToday"); await wait(400);
  ok(await pg.evaluate(() => ((__store["users/u1/diary/2025-03-14"] || {}).entries || []).some(e => e.t === "一年前的日記")), "can write for a past day");
  ok((await pg.innerText("#dyTitle")).includes("今天") && (await pg.innerText("#dyList")).includes("一年前的日記"), "back on today, the other day is listed below");
  await pg.click("#dyList .dypast >> nth=0"); await wait(300);
  ok((await pg.innerText("#dyTitle")).includes("2025 年 3 月 14 日"), "tapping a listed day opens it");
  await pg.click("#dyToday"); await wait(300);
  await pg.evaluate(async () => { await diaryRef.doc("2025-01-02").set({ text: "舊版的日記", mood: "🙂" }); }); await wait(400);
  ok((await pg.innerText("#dyList")).includes("舊版的日記"), "old single-text diaries still show up");
  await pg.click("#dyLockBtn"); await wait(200); await pg.fill("#fs_d1", "2468"); await pg.fill("#fs_d2", "2468"); await pg.click("#fsSave"); await wait(400);
  await pg.evaluate(() => { dyOpen = false; renderDiary(); }); await wait(200);
  ok(await pg.isVisible("#dyLocked") && await pg.isHidden("#dyBody"), "with a password the diary is locked");
  await pg.fill("#dyPin", "1111"); await pg.click("#dyUnlock"); await wait(300);
  ok((await pg.innerText("#dyPinMsg")).includes("不對") && await pg.isHidden("#dyBody"), "wrong diary password stays locked");
  await pg.fill("#dyPin", "2468"); await pg.click("#dyUnlock"); await wait(300);
  ok(await pg.isVisible("#dyBody"), "right password opens the diary");
  await pg.click("#dyLockBtn"); await wait(200); await pg.click("#fsDel"); await pg.click("#fsDel"); await wait(400);
  ok(await pg.evaluate(() => !curPrefs.diaryPin), "diary password can be removed");
  await tab("#tabSet"); await wait(200); await pg.click("#setMenu .mi:has-text('帳號')"); await wait(300);
  await pg.click("#setBack"); await wait(200); await tab("#tabRec"); await wait(200);
  // 7c. 一鍵邀請全家：一個連結，加入時選「我是哪一位」
  await pg.click("#acctBtn"); await wait(300);
  await pg.click("#whoBtns .tile:has-text('新增')"); await pg.fill("#fs_n", "爸爸"); await pg.click("#fsSave"); await wait(600);
  ok(await pg.isVisible("#who .whoAll"), "one-tap family invite button shows when someone is 待邀請");
  await pg.click("#who .whoAll"); await wait(600);
  const grpInv = await pg.evaluate(() => { const k = Object.keys(__store).find(k => /\/invites\//.test(k) && __store[k].group); return k ? k.split("/")[1] + "." + k.split("/")[3] : ""; });
  ok(!!grpInv && (await pg.innerText("#fsheet")).includes("傳到 LINE"), "group invite link is ready to send to LINE");
  await pg.click("#fsCancel"); await pg.click("#whoBtns .tile >> nth=0"); await wait(200);
  await pg.evaluate(() => firebase.auth().signOut()); await wait(200);
  await pg.evaluate(() => localStorage.setItem("__nextuser", JSON.stringify({ uid: "u4", name: "測試爸爸" })));
  await pg.goto(BASE + "?join=" + grpInv); await wait(400); await pg.click(".loginBtn >> nth=0"); await wait(700);
  ok((await pg.innerText("#joinCard")).includes("你是哪一位"), "group invite asks who you are");
  await pg.click("#joinCard .jt:has-text('爸爸')"); await pg.click("#joinCard button:has-text('加入')"); await wait(800);
  ok(await pg.evaluate(() => { const k = Object.keys(__store).find(k => /^households\/[^/]+$/.test(k)); return !(__store[k].pending || []).some(p => p.name === "爸爸") && __store[k + "/members/u4"].name === "爸爸"; }), "picking your tile takes it over");
  for (let i = 0; i < 4; i++) { await pg.click("#wizard button:has-text('下一題')"); await wait(80); }
  await pg.click("#wizard button:has-text('先不用')"); await pg.click("#wizard button:has-text('完成')"); await wait(300); await noPin();
  await pg.evaluate(() => firebase.auth().signOut()); await wait(200);
  await loginAs("u1", "測試弟弟");
  await tab("#tabSet"); await pg.click("#setMenu .mi:has-text('家庭成員與邀請')"); await wait(200);
  ok((await pg.innerText("#famCard")).includes("媽媽"), "owner sees the new member");

  // 8. import a backup (optional real file)
  if (process.env.BACKUP) {
    await pg.click("#setBack"); await pg.click("#setMenu .mi:has-text('匯出與備份')"); await wait(150);
    // Playwright drops change events for non-ASCII paths, so copy to an ASCII name first
    const tmp = path.join(require("os").tmpdir(), "fl-backup-test.json"); fs.copyFileSync(process.env.BACKUP, tmp);
    const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.click("#bkImport")]); await fc.setFiles(tmp); await wait(500);
    ok((await pg.innerText("#bkConfirm")).includes("筆支出"), "backup preview: " + (await pg.innerText("#bkConfirm")).slice(0, 60));
    await pg.click("#bkConfirm button:has-text('匯入')"); await wait(2500);
    ok((await pg.innerText("#bkMsg")).includes("匯入完成"), "import finished: " + await pg.innerText("#bkMsg"));
    const [dl] = await Promise.all([pg.waitForEvent("download"), pg.click("#bkExport")]);
    const back = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
    ok(back.app === "family-ledger" && back.expenses.length > 0, "backup export round-trips");
  }

  // 9. member leaves
  await pg.evaluate(() => firebase.auth().signOut()); await wait(200);
  await loginAs("u2", "測試媽媽");
  await tab("#tabSet"); await pg.click("#setMenu .mi:has-text('家庭成員與邀請')"); await wait(200);
  ok(/在線上/.test(await pg.innerText("#famCard")), "family page shows when other members were online: " + (await pg.innerText("#famCard")).replace(/\n/g, " ").slice(0, 120));
  await pg.click("#seenToggle"); await wait(400);
  ok((await pg.innerText("#famCard")).includes("家人看不到你在不在線上") && await pg.evaluate(() => Object.entries(__store).some(([k, v]) => /\/members\/u2$/.test(k) && v.hideOnline === true)), "a member can hide their own online status");
  await pg.click("#famCard button:has-text('離開這個家')"); await pg.click("#fsSave"); await wait(600);
  ok(!(await pg.evaluate(() => "households/" + Object.keys(__store).find(k => /^households\/[^/]+$/.test(k)).split("/")[1] + "/members/u2" in __store)), "member left the household");
  ok(await pg.isHidden("#ledgerSw"), "ledger switch hidden after leaving");

  await pg.evaluate(() => firebase.auth().signOut()); await wait(200);
  await pg.evaluate(() => localStorage.setItem("fl_bg", "data:image/gif;base64,R0lGODlhAQABAAAAACw="));
  await pg.reload(); await wait(150);
  ok((await pg.$eval("#bgLayer", e => e.style.backgroundImage)).includes("data:image/gif"), "while loading, the last background is shown right away (no default flash)");
  ok(await pg.evaluate(() => { const s = document.getElementById("status"); s.hidden = false; s.textContent = "載入中…"; const r = s.firstChild ? (() => { const g = document.createRange(); g.selectNodeContents(s); return g.getBoundingClientRect(); })() : s.getBoundingClientRect(); s.hidden = true; return Math.abs((r.left + r.right) / 2 - innerWidth / 2) < 3 && Math.abs((r.top + r.bottom) / 2 - innerHeight / 2) < 3; }), "載入中… is in the middle of the screen");
  ok(errs.length === 0, "no page errors " + JSON.stringify(errs));
  await b.close(); server.close();
})();
