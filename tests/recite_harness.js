// 背誦比對：node tests/recite_harness.js
const fs = require("fs"), path = require("path"), R = require("../recite.js"), B = path.join(__dirname, "../books/");
R.rcPyLoad(JSON.parse(fs.readFileSync(B + "pinyin.json", "utf8")));
const all = R.rcClean(JSON.parse(fs.readFileSync(B + "hb/6.json", "utf8")).p.join("")), at = s => all.join("").indexOf(s);
let bad = 0, n = 0; const eq = (m, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log("FAIL", m, "\n  得到", a, "\n  應該", b); } };
// [說明, 從哪一句開始, 聽到的字, 應該背到哪裡（含）]
const go = (m, from, heard, to) => { const p = at(from), r = R.rcMatch(all, p, heard, p); eq(m, all.slice(p, r.pos).join(""), to); return r; };
go("完全正確", "是道則進", "是道則進非道則退", "是道則進非道則退");
go("使用者實際的語音輸入（同音字、簡體、多講的字）", "凡人有過", "嗯，凡人有过，大则多计，小则多算。其过大小有数百事。欲求长生者，先驱必之。以及是道则进，非道则退", "凡人有過大則奪紀小則奪算其過大小有數百事欲求長生者先須避之是道則進非道則退");
go("阿拉伯數字", "欲求天仙者", "欲求天仙者當立1300善欲求地仙者當立300善", "欲求天仙者當立一千三百善欲求地仙者當立三百善");
go("台灣口音", "是以天地有", "四以天地有私過字神", "是以天地有司過之神");
go("講錯重來", "是道則進", "是道則是道則進", "是道則進");
go("手機重複送出同一段", "是道則進", "是是道是道則", "是道則");
go("不相干的話不會打開經文", "是道則進", "今天晚餐要吃什麼呢我想吃火鍋", "");
{ const p = at("非道則退"), b = p - 4; eq("停頓後從前一句重講，不會誤跳", R.rcMatch(all, p, "是道則進", p).pos, p); eq("停頓後從前一句連著講", R.rcMatch(all, p, "是道則進非道則退", p).pos, p + 4); }
{ const r = go("漏一個字", "欲求長生者", "欲求長生先須避之", "欲求長生者先須避之"); eq("漏的字標出來", r.st[4], "miss"); }
{ const p = at("是道則進"); eq("跳過很多字不會直接打開", R.rcMatch(all, p, "積德累功慈心於物", p).pos, p); eq("提醒跳過了幾個字", R.rcAhead(all, p, "積德累功慈心於物"), 18); }
// 一個字一個字進來、整篇背完（模擬邊講邊辨識，每 40 字重開一次麥克風）
{ let pos = 0, base = 0, h = ""; for (let i = 0; i < all.length; i++) { h += all[i]; const r = R.rcMatch(all, pos, h, base); if (r.pos > i + 1) { eq("不會超前 " + i, r.pos, i + 1); break } pos = r.pos; if (i % 40 === 39) { h = ""; base = pos } } eq("整篇本文背得完", pos, all.length); }
{ let pos = 0, h = ""; for (const c of all.slice(0, 600)) { h += c; pos = R.rcMatch(all, pos, h, 0).pos } eq("一口氣背 600 字不重開麥克風", pos, 600); }
eq("數字", [300, 1300, 105, 10, 12000].map(R.rcNum), ["三百", "一千三百", "一百零五", "十", "一萬二千"]);
console.log(`${n - bad}/${n}`); process.exitCode = bad ? 1 : 0;
