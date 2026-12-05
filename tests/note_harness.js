// 記事本一句話解析的測試：node tests/note_harness.js
// 成功的定義：
//   1. 件數一樣；每件的 標題、日期、時間、頁面、通知、待辦、備註 都和標準答案完全一樣
//      （題目沒寫的欄位：日期、時間、備註要是空的，通知要是沒有，頁面要是待辦頁，待辦＝沒有日期）
//   2. 每一題都不能讓程式出錯；日期一定是 YYYY-MM-DD 或空的、時間一定是 HH:MM 或空的
//   3. 標題裡不能留下已經被當成日期或時間的字（例如「明天」「下午三點」）
require("../noteparse.js");
const cases = require("./note_cases.js");
const PAGES = [{ id: "py", title: "Python", tag: "Py" }, { id: "bio", title: "生物資訊學", tag: "生資" }, { id: "pp", title: "植物病理學", tag: "植病" }, { id: "pe", title: "植物病蟲害實驗", tag: "植實" }, { id: "cp", title: "作物生理學", tag: "作物" }, { id: "bad", title: "羽球", tag: "羽球" }, { id: "fam", title: "家裡", tag: "家" }, { id: "todo", title: "待辦", kind: "todo" }];
const ctx = { today: "2026-11-15", pages: PAGES, autoStar: t => /考|作業|報告/.test(t) };
let bad = 0;
// 4. 亂打的字要提醒（odd），正常的句子一個都不能被誤判成亂打
const want1 = w => ({ t: w.t, d: w.d || "", tm: w.tm || "", pg: w.pg || "todo", rm: w.rm === undefined ? null : w.rm, td: w.td !== undefined ? w.td : !w.d, no: w.no || "" });
for (const c of cases) {
  let got, err = "";
  let odd = [];
  try { const raw = noteParse(c.in, { ...ctx, today: c.today || ctx.today }); odd = raw.map(x => !!x.odd); got = raw.map(x => ({ t: x.title, d: x.date, tm: x.time, pg: x.pageId, rm: x.remind, td: x.todo, no: x.note })); } catch (e) { err = e.message; }
  const exp = c.want.map(want1);
  const probs = [];
  if (err) probs.push("程式出錯：" + err);
  else {
    if (JSON.stringify(got) !== JSON.stringify(exp)) probs.push("結果不對");
    const wantOdd = c.want.map(w => !!w.odd); if (!err && JSON.stringify(odd) !== JSON.stringify(wantOdd)) probs.push("亂打提醒不對（得到 " + JSON.stringify(odd) + "）");
    got.forEach(g => { if (g.d && !/^\d{4}-\d{2}-\d{2}$/.test(g.d)) probs.push("日期格式"); if (g.tm && !/^\d{2}:\d{2}$/.test(g.tm)) probs.push("時間格式");
      if (/(^|[^週])(今天|明天|後天)|下午\s*\d|晚上\s*\d|\d{1,2}:\d{2}/.test(g.t) && !c.want.some(w => w.t === g.t)) probs.push("標題留下日期時間字"); });
  }
  if (probs.length) { bad++; if (bad <= 60) console.log("✗", JSON.stringify(c.in), probs.join("、"), "\n   得到", JSON.stringify(got), "\n   應為", JSON.stringify(exp)); }
}
console.log(`${cases.length - bad}/${cases.length} 通過`);
process.exit(bad ? 1 : 0);
