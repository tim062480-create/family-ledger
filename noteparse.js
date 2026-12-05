// 記事本「一句話解析」：把「明天下午三點看牙醫」這種句子拆成記事本的事項。
// 只做文字處理，不碰畫面和資料庫；畫面在 notes.js（renderQuick），測試在 tests/note_cases.js。
// noteParse(text, {today:"YYYY-MM-DD", pages:[{id,title,tag,kind}]}) → [{title,date,time,end,note,remind,pageId,pageHit,star,todo}]
(function (G) {
  const pad = n => String(n).padStart(2, "0");
  const D = s => new Date(s + "T00:00:00Z");
  const iso = d => d.toISOString().slice(0, 10);
  const add = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const dow = s => D(s).getUTCDay();                      // 0=日
  const mk = (y, m, d) => { if (m < 1 || m > 12 || d < 1) return ""; const last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return d > last ? "" : `${y}-${pad(m)}-${pad(d)}`; };
  const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const CN = { "零": 0, "〇": 0, "一": 1, "二": 2, "兩": 2, "两": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9 };
  // 國字數字 → 數字（到 99 就夠：月、日、時、分）
  function cn(s) {
    if (/^\d+$/.test(s)) return +s;
    s = String(s).replace(/廿/g, "二十").replace(/卅/g, "三十");
    if (!/^[零〇一二兩两三四五六七八九十]+$/.test(s)) return NaN;
    if (s === "十") return 10;
    const i = s.indexOf("十");
    if (i < 0) return s.split("").reduce((t, c) => t * 10 + CN[c], 0);
    const a = i === 0 ? 1 : CN[s[0]], b = i === s.length - 1 ? 0 : CN[s[s.length - 1]];
    return a * 10 + b;
  }
  const NUM = "(?:\\d{1,2}|[零〇一二兩两三四五六七八九十廿卅]{1,3})";
  const WD = { "日": 0, "天": 0, "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6 };
  const EWD = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

  // ---- 找日期：回傳 {date, end, s, e}（s,e 是在字串裡的位置，之後要從標題拿掉）----
  function findDate(t, T) {
    const ty = +T.slice(0, 4), tm = +T.slice(5, 7), td = +T.slice(8, 10);
    // 沒寫年份的日期：比今天早超過 60 天，就當作明年（例如 11 月寫「1/3」）
    const md = (m, d) => { let k = mk(ty, m, d); if (k && k < add(T, -60)) k = mk(ty + 1, m, d); return k; };
    const monday = s => add(s, -((dow(s) + 6) % 7));       // 這週一（一週從週一開始）
    const R = [];
    const tryRe = (re, f) => { re.lastIndex = 0; let m; while ((m = re.exec(t))) { const v = f(m); if (v) R.push({ ...v, s: m.index, e: m.index + m[0].length }); if (!re.global) break; } };
    // 2026/12/5、2026年12月5日
    tryRe(/(20\d{2})\s*[\/\-.年]\s*(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})(?:\s*[日號号])?/g, m => { const d = mk(+m[1], +m[2], +m[3]); return d && { date: d }; });
    // 12/5、12月5日、十二月五號（可接「到 12/7」「-7」當結束日）
    tryRe(new RegExp(`(?<![\\d/])(${NUM})\\s*(?:月|\\/)\\s*(${NUM})(?:\\s*[日號号]|(?![\\d:]))(?:\\s*(?:-|~|～|到|至)\\s*(?:(${NUM})\\s*(?:月|\\/)\\s*)?(${NUM})(?:\\s*[日號号]|(?![\\d:])))?`, "g"), m => {
      const mo = cn(m[1]), d = cn(m[2]); const date = md(mo, d); if (!date) return null;
      let end = ""; if (m[4]) { end = m[3] ? md(cn(m[3]), cn(m[4])) : md(mo, cn(m[4])); if (end && end < date) end = ""; }
      return { date, end };
    });
    // 12-10 報告（橫線寫的日期；「3-5章」「2-4點」不算）
    tryRe(/(?<![\d\/\-.:])(1[0-2]|0?[1-9])-(3[01]|[12]\d|0?[1-9])(?![\d:點点時时章頁页節节人個个題题號号樓楼分班組组歲岁])/g, m => { if (m[0] === "7-11") return null; const d = md(+m[1], +m[2]); return d && { date: d }; });   // 7-11 是便利商店
    // 下個月 5 號、下個月底、月底、月初
    tryRe(new RegExp(`(下個?月|這個?月|本月)\\s*(${NUM})\\s*[日號号]`, "g"), m => { let y = ty, mo = tm; if (m[1][0] === "下") { mo++; if (mo > 12) { mo = 1; y++; } } const d = mk(y, mo, cn(m[2])); return d && { date: d }; });
    tryRe(/(下個?|這個?|本)?\s*月[底尾]/g, m => { let y = ty, mo = tm; if (m[1] && m[1][0] === "下") { mo++; if (mo > 12) { mo = 1; y++; } } return { date: mk(y, mo, lastDay(y, mo)) }; });
    // 5 號（同一個月；已經過了就是下個月）
    tryRe(new RegExp(`(?<![\\d/月])(${NUM})\\s*[號号](?![碼码樓楼線线公車车門门出口房機机球店窗館馆床位桌])`, "g"), m => { const d = cn(m[1]); if (!(d >= 1 && d <= 31)) return null; let y = ty, mo = tm; if (d < td) { mo++; if (mo > 12) { mo = 1; y++; } } const k = mk(y, mo, d); return k && { date: k }; });
    // 今天、明天、後天、大後天、昨天、前天（明早、明晚也算明天）
    tryRe(/大後天|後天|明天|明日|明早|明晚|今天|今日|今晚|今早|昨天|前天|tomorrow|tmr|tmrw|today|tonight/gi, m => {
      const w = m[0].toLowerCase(); const n = { "大後天": 3, "後天": 2, "明天": 1, "明日": 1, "明早": 1, "明晚": 1, "今天": 0, "今日": 0, "今晚": 0, "今早": 0, "昨天": -1, "前天": -2, tomorrow: 1, tmr: 1, tmrw: 1, today: 0, tonight: 0 }[w];
      return { date: add(T, n), part: /晚|tonight/.test(w) ? "pm" : /早/.test(w) ? "am" : "" };
    });
    // 3 天後、過兩天、一週後、兩個禮拜後
    tryRe(new RegExp(`(${NUM})\\s*天\\s*(?:後|之後|以後)|過\\s*(${NUM})\\s*天`, "g"), m => { const n = cn(m[1] || m[2]); return n >= 0 && n < 400 ? { date: add(T, n) } : null; });
    tryRe(new RegExp(`(${NUM}|一)\\s*個?\\s*(?:週|周|星期|禮拜)\\s*(?:後|之後|以後)`, "g"), m => { const n = cn(m[1]); return n > 0 && n < 60 ? { date: add(T, n * 7) } : null; });
    // 週五、下週三、這禮拜六、下下週一、星期天
    tryRe(/(下下|下個?|這個?|本|上個?)?\s*(?:週|周|星期|禮拜|拜)\s*([一二三四五六日天])/g, m => {
      const w = WD[m[2]], p = m[1] || ""; let base;
      if (!p) { let k = T; for (let i = 0; i < 7; i++) { if (dow(k) === w) return { date: k, wd: true }; k = add(k, 1); } }
      const mon = monday(T); base = p.startsWith("下下") ? add(mon, 14) : p.startsWith("下") ? add(mon, 7) : p.startsWith("上") ? add(mon, -7) : mon;
      let k = add(base, (w + 6) % 7);
      if (!p.startsWith("上") && !p.startsWith("下") && k < T) k = add(k, 7);   // 星期天說「這週五」＝接下來的週五
      return { date: k, wd: !p };
    });
    // 週末、下週末
    tryRe(/(下下|下個?|這個?|本)?\s*(?:週|周)末/g, m => { const p = m[1] || "", mon = monday(T); const base = p.startsWith("下下") ? add(mon, 14) : p.startsWith("下") ? add(mon, 7) : mon; let k = add(base, 5); if (!p.startsWith("下") && k < T) k = add(k, 7); return { date: k }; });
    // 下週、下禮拜（沒寫星期幾）＝下週一
    tryRe(/(下下|下)個?\s*(?:週|周|星期|禮拜)(?![一二三四五六日天末])/g, m => ({ date: add(monday(T), m[1] === "下下" ? 14 : 7) }));
    // 英文星期：fri、next mon
    tryRe(/\b(next\s+)?(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/gi, m => { const w = EWD[m[2].toLowerCase()]; if (m[1]) return { date: add(monday(T), 7 + (w + 6) % 7) }; let k = T; for (let i = 0; i < 7; i++) { if (dow(k) === w) return { date: k, wd: true }; k = add(k, 1); } });
    // 節日
    const HOL = { "元旦": [1, 1], "情人節": [2, 14], "父親節": [8, 8], "教師節": [9, 28], "國慶": [10, 10], "雙十": [10, 10], "萬聖節": [10, 31], "聖誕節": [12, 25], "聖誕": [12, 25], "耶誕": [12, 25], "跨年": [12, 31] };
    tryRe(/元旦|情人節|父親節|教師節|國慶|雙十|萬聖節|聖誕節|聖誕|耶誕|跨年/g, m => { const [mo, d] = HOL[m[0]]; return { date: md(mo, d), keep: true }; });
    tryRe(/母親節/g, () => { let y = ty; const f = yy => { let k = mk(yy, 5, 1); while (dow(k) !== 0) k = add(k, 1); return add(k, 7); }; let k = f(y); if (k < add(T, -60)) k = f(y + 1); return { date: k, keep: true }; });
    // 「每週三」「每天」：重複的事目前不支援，這個日期不算
    for (let i = R.length - 1; i >= 0; i--) if (/每\s*$/.test(t.slice(Math.max(0, R[i].s - 2), R[i].s))) R.splice(i, 1);
    // 最前面的那個；同一個位置被兩條規則找到時取比較長的
    R.sort((a, b) => a.s - b.s || (b.e - b.s) - (a.e - a.s));
    // 「12/10 週三」「12/10(三)」：日期後面緊接的星期幾只是說明，不是另一個日期
    for (let i = 1; i < R.length; i++) if (R[i].wd) { const pr = R.slice(0, i).reverse().find(x => !x.wd && x.e <= R[i].s); if (pr && /^[\s(（]*$/.test(t.slice(pr.e, R[i].s))) { R[i].date = pr.date; R[i].qual = true; } }
    return R;
  }

  // ---- 找時間：14:30、下午3點半、晚上7點、3pm、2點到4點 ----
  function findTime(t, part) {
    const PART = "(早上|上午|清晨|凌晨|中午|下午|傍晚|晚上|晚間|夜裡|半夜|午夜)?";
    const out = [];
    const hm = (p, h, mi, ap) => {
      if (isNaN(h) || h > 24 || mi > 59) return null;
      p = p || ""; ap = (ap || "").toLowerCase();
      if (ap === "pm" && h < 12) h += 12; else if (ap === "am" && h === 12) h = 0;
      else if (/下午|傍晚|晚上|晚間|夜裡/.test(p) && h < 12) h += 12;
      else if (/中午/.test(p) && h < 6) h += 12;
      else if (/凌晨|半夜|午夜|晚上|晚間|夜裡/.test(p) && h === 12) h = 0;   // 晚上 12 點＝半夜 00:00
      else if (!p && !ap) { if (part === "pm" && h < 12) h += 12; else if (!part && h >= 1 && h <= 6) h += 12; }  // 沒寫上下午：1～6 點當下午
      if (h === 24) h = 0;
      return `${pad(h)}:${pad(mi)}`;
    };
    let m;
    // 14:30、14：30（可接 - 16:00）
    const re1 = new RegExp(`${PART}\\s*(\\d{1,2})\\s*[:：]\\s*(\\d{2})\\s*(am|pm)?(?:\\s*(?:-|~|～|到|至)\\s*${PART}\\s*(\\d{1,2})\\s*[:：]\\s*(\\d{2})\\s*(am|pm)?)?`, "gi");
    while ((m = re1.exec(t))) { const a = hm(m[1], +m[2], +m[3], m[4]); if (a) out.push({ time: a, end: m[6] ? hm(m[5] || m[1], +m[6], +m[7], m[8] || m[4]) || "" : "", s: m.index, e: m.index + m[0].length }); }
    // 下午 3 點半、3 點 15 分、兩點到四點、下午 2-4 點
    const re2 = new RegExp(`${PART}\\s*(${NUM})\\s*(?:(?:-|~|～|到|至)\\s*(${NUM})\\s*)?(?:點|点|時|时)\\s*(半|(${NUM})\\s*分?)?(?:\\s*(?:-|~|～|到|至)\\s*${PART}\\s*(${NUM})\\s*(?:點|点|時|时)\\s*(半|(${NUM})\\s*分?)?)?`, "g");
    while ((m = re2.exec(t))) {
      const h = cn(m[2]); if (isNaN(h) || h > 24) continue;
      if (m[3]) { const a = hm(m[1], h, 0), b = hm(m[1], cn(m[3]), m[4] === "半" ? 30 : m[5] ? cn(m[5]) : 0); if (a) out.push({ time: a, end: b || "", s: m.index, e: m.index + m[0].length }); continue; }
      const mi = m[4] === "半" ? 30 : m[5] ? cn(m[5]) : 0; const a = hm(m[1], h, mi); if (!a) continue;
      const b = m[7] ? hm(m[6] || m[1], cn(m[7]), m[8] === "半" ? 30 : m[9] ? cn(m[9]) : 0) : "";
      out.push({ time: a, end: b || "", s: m.index, e: m.index + m[0].length });
    }
    // 3pm、10 am
    const re3 = /(?<![\d:])(\d{1,2})\s*(am|pm)\b/gi;
    while ((m = re3.exec(t))) { const a = hm("", +m[1], 0, m[2]); if (a) out.push({ time: a, end: "", s: m.index, e: m.index + m[0].length }); }
    // 只寫「中午」
    if (!out.length && (m = /中午/.exec(t))) out.push({ time: "12:00", end: "", s: m.index, e: m.index + 2 });
    out.sort((a, b) => a.s - b.s || (b.e - b.s) - (a.e - a.s));
    return out;
  }

  // ---- 通知：提醒我、前一天提醒、提前 2 天通知 ----
  function findRemind(t) {
    const m = new RegExp(`(?:(?:提前|前)\\s*(${NUM}|一)\\s*(天|日|晚|週|周|個?禮拜|個?星期)\\s*)?(?:要|記得|請)?\\s*(?:提醒|通知)(?:我|一下)?(?:\\s*(?:提前|前)\\s*(${NUM}|一)\\s*(天|日|晚|週|周|個?禮拜|個?星期))?`).exec(t);
    if (!m) return null;
    const n = m[1] || m[3], u = m[2] || m[4] || "";
    let r = 0; if (n) { const k = cn(n); r = /週|周|禮拜|星期/.test(u) ? 7 : k; }
    r = r >= 7 ? 7 : r > 3 ? 3 : r;
    return { remind: r, s: m.index, e: m.index + m[0].length };
  }

  // 看起來像亂打的字（只提醒、不擋）：規則只有四條，寫得清楚才不會誤判
  //   1. 只有符號或 emoji（沒有任何文字或數字）  2. 只有注音符號
  //   3. 英文字母照鍵盤順序連打 4 個以上（asdf、qwer、hjkl…）  4. 同一個英文字母連打 4 次以上（aaaa）
  const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
  function looksRandom(s) {
    s = String(s || "").trim(); if (!s) return false;
    if (!/[\p{L}\p{N}]/u.test(s)) return true;
    if (/^[\u3105-\u3129ˊˇˋ˙\s]+$/.test(s)) return true;
    const l = s.toLowerCase();
    for (const r of ROWS) for (const row of [r, [...r].reverse().join("")]) for (let i = 0; i + 4 <= row.length; i++) if (l.includes(row.slice(i, i + 4))) return true;
    return /([a-z])\1{3,}/.test(l);
  }
  function findPage(t, pages) {
    let best = null; const tl = t.toLowerCase();
    for (const p of pages || []) { if (p.kind === "todo") continue;
      for (const w of [p.tag, p.title].filter(x => x && String(x).trim().length >= 2)) {
        const lw = String(w).toLowerCase(); let k = tl.indexOf(lw);
        while (k >= 0 && /^[a-z0-9]/i.test(lw) && (/[a-z]/i.test(tl[k - 1] || "") || /[a-z]/i.test(tl[k + lw.length] || ""))) k = tl.indexOf(lw, k + 1);
        if (k >= 0 && (!best || lw.length > best.e - best.s)) best = { p, s: k, e: k + lw.length };
      }
      // 頁面名稱比較長（生物資訊學、植物病理學）：句子裡有其中連續 3 個字以上（中文）就算
      const ti = String(p.title || "");
      for (let L = Math.min(ti.length - 1, 12); L >= 3; L--) { let hit = null;
        for (let i = 0; i + L <= ti.length; i++) { const sub = ti.slice(i, i + L); if (/^[\x00-\x7f]+$/.test(sub) || /^[\x00-\x7f]/.test(sub)) continue; const k = tl.indexOf(sub.toLowerCase()); if (k >= 0) { hit = { p, s: k, e: k + L }; break; } }
        if (hit) { if (!best || L > best.e - best.s) best = { ...hit, partial: true }; break; } }
    }
    return best;
  }
  const STRIP_HEAD = /^(?:我們|我|記得|要記得|別忘了|不要忘記|要|得|需要|必須|準備|的|在|於|@)+\s*/;
  const STRIP_TAIL = /\s*(?:喔|哦|啊|呀|唷|囉|了|啦|的時候|左右|前後)+$/;
  const PUNCT = /^[\s,，、。．.…;；:：!！?？~～\-—_]+|[\s,，、。．.…;；:：!！?？~～\-—_]+$/g;
  const hasAnchor = (s, T) => findDate(s, T).length > 0 || findTime(s, "").length > 0;

  // 一段字 → 一件事
  function one(seg, ctx) {
    const T = ctx.today; let t = seg.replace(/\s+/g, " ").trim(); if (!t) return null;
    const cut = []; // 要從標題拿掉的位置
    let note = "";
    // 備註：「備註 xxx」「（xxx）」
    t = t.replace(/[（(]([^（）()]{1,60})[）)]/g, (m, x) => { if (/^\s*(?:(?:週|周|星期|禮拜)?[一二三四五六日天]|(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?)\s*$/i.test(x)) return " "; note = note ? note + "・" + x : x; return " "; });  // 「(三)」只是星期幾，不放備註
    { const k = t.search(/備註|備注|备注|note[:：]/i); if (k >= 0) { const x = t.slice(k).replace(/^(備註|備注|备注|note)\s*[:：]?\s*/i, "").trim(); if (x) note = note ? x + "・" + note : x; t = t.slice(0, k); } }
    const ds = findDate(t, T); let date = "", end = "", part = "";
    if (ds.length) { const d = ds.find(x => !x.qual) || ds[0]; date = d.date; end = d.end || ""; part = d.part || ""; ds.forEach(x => { if (x.date === d.date && !x.keep && !cut.some(([s, e]) => x.s < e && x.e > s)) cut.push([x.s, x.e]); }); }
    const ts = findTime(t, part).filter(x => !cut.some(([s, e]) => x.s < e && x.e > s)); let time = "", tend = "";
    if (ts.length) { time = ts[0].time; tend = ts[0].end; cut.push([ts[0].s, ts[0].e]); }
    const rm = findRemind(t); if (rm) cut.push([rm.s, rm.e]);
    // 頁面：句子裡有頁面名稱或標籤
    let pageId = "", pageHit = false, title;
    { const best = findPage(t, ctx.pages);
      if (best) { pageId = best.p.id; pageHit = true; }
      // 拿掉的地方先換成記號，方便處理旁邊的連接字（要在 12/10 前交 → 交）
      const mark = cs => t.split("").map((c, i) => cs.some(([s, e]) => i >= s && i < e) ? "\u0000" : c).join("").replace(/\u0000+/g, "\u0000")
        .replace(/(?:要在|要於|在|於|是|為|訂在|改到|到)\s*\u0000/g, "\u0000").replace(/\u0000\s*(?:之前|以前|前(?![往進进面後后天])|截止|為止)/g, "\u0000").replace(/\u0000\s*的/g, "\u0000").replace(/\u0000/g, " ");
      title = mark(cut);
      if (best && !best.partial) { const tt = mark(cut.concat([[best.s, best.e]])); if (tt.replace(PUNCT, "").replace(STRIP_HEAD, "").trim()) title = tt; }
    }
    // 其他還沒用到的日期字眼（例如第二個日期）留在標題裡
    title = title.replace(/\s+/g, " ").replace(PUNCT, "").trim();
    for (let i = 0; i < 3; i++) title = title.replace(STRIP_HEAD, "").replace(STRIP_TAIL, "").replace(PUNCT, "").trim();
    title = title.replace(/^(?:要|去)?(?:的)\s*/, "").trim();
    if (!time) { const pm = /^(早上|上午|清晨|下午|傍晚|晚上|晚間|半夜)(?![茶餐場场])\s*/.exec(title); if (pm) { note = note ? pm[1] + "・" + note : pm[1]; title = title.slice(pm[0].length).replace(STRIP_HEAD, "").trim(); } }
    title = title.replace(/^(?:at|on|by)\s+/i, "").replace(/\s+(?:at|on|by)$/i, "").trim();   // 英文的 at 3pm、on Friday
    if (!title && !date && !time) return null;
    if (title.length > 80) { note = (title.slice(80) + (note ? "・" + note : "")).slice(0, 120); title = title.slice(0, 80); }
    if (tend) note = (`到 ${tend}` + (note ? "・" + note : ""));
    if (end) note = (`到 ${+end.slice(5, 7)}/${+end.slice(8)}` + (note ? "・" + note : ""));
    const todoPage = (ctx.pages || []).find(p => p.kind === "todo");
    if (!pageHit) pageId = todoPage ? todoPage.id : "";
    return { title, date, time, end, note: note.slice(0, 120), remind: rm ? rm.remind : null, pageId, pageHit, star: !!date && !!(ctx.autoStar && ctx.autoStar(title)), todo: !date, odd: !date && !time && !pageHit && looksRandom(title) };
  }

  // 一句話 → 好幾件事：換行、句號、分號、「然後／還有／另外」分開；逗號分開的兩段各有自己的日期也分開
  function noteParse(text, ctx) {
    ctx = ctx || {}; const T = ctx.today;
    const glue = (m, pre, ds) => { for (const L of [2, 1]) { const d = +ds.slice(0, L), r = ds.slice(L); if (r && d >= 1 && d <= 31 && +r.slice(0, 2) <= 24) return pre + ds.slice(0, L) + " " + r; } return m; };
    const raw = String(text || "").replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/：/g, ":").slice(0, 2000)
      .replace(/[（(]\s*(?:(?:週|周|星期|禮拜)?[一二三四五六日天]|(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?)\s*[)）]/gi, " ")   // 日期後面括號寫的星期幾
      .replace(/((?:\d{4}\/)?\d{1,2}\/)(\d{2,4})(?=\s*(?:點|点|時|:|am|pm))/gi, glue);
    const segs = raw.split(/[\n\r]+|[；;。]|(?:然後|還有|另外|and then)/)
      .map(s => s.replace(/^\s*(?:[-–•*·・▪●○◆◇►▶➤✔✓☐☑□]+|\d{1,2}[.)、](?!\d)|[（(]\d{1,2}[)）])\s*/, "").trim())      // 條列符號：- • 1. 1、 (1)
      .map(s => s.replace(/^[【\[][^】\]]{1,20}[】\]]\s*/, m => /^[【\[][^】\]]*[】\]]\s*$/.test(s) ? "" : ""))        // 【通知】這種標題
      .map(s => s.trim()).filter(Boolean);
    const out = [];
    for (const seg of segs) {
      const before = out.length;
      // 開頭寫頁面名稱再接冒號或空白（「生資：12/10 報告、12/17 考試」）→ 這一段的每件都放那頁
      const hp = findPage(seg, ctx.pages), headPage = hp && hp.s === 0 && /^\s*[:：\s]/.test(seg.slice(hp.e)) ? hp.p.id : "";
      const pcs = [];
      for (const p0 of seg.split(/[，,、]/).map(s => s.trim()).filter(Boolean)) {
        const ds = findDate(p0, T).filter(d => !d.keep); let last = 0, prev = null;
        for (const d of ds) { if (prev && d.s >= prev.e && d.date !== prev.date && p0.slice(prev.e, d.s).trim() && p0.slice(last, d.s).trim()) { pcs.push(p0.slice(last, d.s).trim()); last = d.s; } if (!prev || d.s >= prev.e) prev = d; }
        pcs.push(p0.slice(last).trim());
      }
      const anyAnchor = pcs.some(p => hasAnchor(p, T));
      // 完全沒有日期時間、用頓號或逗號列了好幾件短的事 → 各是一件待辦（買牛奶、買蛋、繳電費）
      if (!anyAnchor && pcs.length > 1 && pcs.every(p => p.length <= 14)) { pcs.forEach(p => { const x = one(p, ctx); if (x) out.push(x); }); continue; }
      const groups = []; let cur = null;
      for (const p of pcs) {
        const a = findDate(p, T).length > 0, x = one(p, ctx), txt = !!(x && x.title);
        // 前一段是「主題」（提到頁面、沒有日期），這段有日期 → 同一件（生物資訊討論，12月10號報告）
        if (cur && cur.txt && !cur.d && cur.page && a && txt) { cur.parts.push(p); cur.d = true; continue; }
        // 前一件已經有要做的事，這段也有自己的事 → 另一件；這段只有時間或「提醒我」→ 併進前一件
        if (cur && cur.txt && txt) { groups.push(cur); cur = null; }
        // 前一件已經有日期和事情，這段只有另一個日期（羽球 12/2、12/9）→ 另一件同樣的事
        if (cur && cur.d && cur.txt && a && !txt && !cur.parts.some(q => findDate(q, T).some(d => findDate(p, T).some(e => e.date === d.date)))) { groups.push(cur); cur = { parts: [p], d: true, txt: false, page: false, prevCopy: true }; continue; }
        // 前一段只有日期，這段是另一個日期加事情（12/10、12/17 練球）→ 兩件都是這件事
        if (cur && cur.d && !cur.txt && a && txt) { cur.copy = true; groups.push(cur); cur = null; }
        if (!cur) cur = { parts: [], d: false, txt: false, page: false };
        cur.parts.push(p); cur.d = cur.d || a; if (txt) cur.txt = true; if (x && x.pageHit) cur.page = true;
      }
      if (cur) groups.push(cur);
      const items = groups.map(g => one(g.parts.join(" "), ctx));
      items.forEach((x, i) => { if (x && groups[i].copy && !x.title) { const nx = items.slice(i + 1).find(y => y && y.title); if (nx) Object.assign(x, { title: nx.title, pageId: nx.pageId, pageHit: nx.pageHit, time: x.time || nx.time, star: nx.star, odd: false }); } });
      items.forEach((x, i) => { if (x && groups[i].prevCopy && !x.title) { const pv = items.slice(0, i).reverse().find(y => y && y.title); if (pv) Object.assign(x, { title: pv.title, pageId: pv.pageId, pageHit: pv.pageHit, star: pv.star, odd: false }); } });
      items.forEach(x => { if (x) out.push(x); });
      if (headPage) out.slice(before).forEach(x => { if (!x.pageHit) { x.pageId = headPage; x.pageHit = true; x.odd = false; } });
    }
    return out.slice(0, 30);
  }
  G.noteParse = noteParse;
  G.noteParseHelpers = { findDate, findTime, findRemind, cn };
})(typeof window !== "undefined" ? window : globalThis);
