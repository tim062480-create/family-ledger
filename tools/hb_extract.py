# 把《太上感應篇註講證案彙編》電子版（amtb HZ28-018-01.pdf）轉成 books/hb/*.json
# 只重新分段，不改字。照《太上感應篇》經文分段：每一句經文標題（21pt 大字）＋後面的註解、故事＝一段。
# 用法：python3 hb_extract.py <HZ28-018-01.pdf> <輸出資料夾，例如 books/hb>
# 注意：輸出資料夾裡的 notes.json（手寫筆記）不是這支程式產生的，不會被覆蓋。
import sys, os, json, re
import pymupdf as fitz

SRC, OUT = sys.argv[1], sys.argv[2]
FIRST, LAST = 39, 627          # PDF 頁（0 起算）：卷一開頭 ～ 卷四最後一頁
BODY = (14.0, 9.0, 18.0)       # 內文、夾註小字、夾註括號
HEAD = 21.0                    # 經文標題
VOL = 20.0                     # 「太上感應篇註講證案彙編卷X」
VOLNAME = "一二三四"

doc = fitz.open(SRC)

# ---- 書前：序、印光大師談、本文（書 5–36 頁＝PDF 7–38）----
FRONT = [("太上感應篇註講證案彙編序（周邦道）", 7, 9), ("重刊序（林俠菴）", 10, 11), ("舊序（張炳炎）", 12, 12),
         ("勸讀感應篇彙編啟", 13, 14), ("印光大師談《感應篇》", 15, 31), ("太上感應篇（本文）", 32, 38)]
# 電子版整頁亂碼的頁 → 對照原書圖片人工補字（PDF 頁: [段落]）
# 2026-12-25 放大原書圖片重新核對，改 1 個字（凌→淩）和 1 個標點；核對程式：src/經文驗證/check_hb_garbled.py
FRONT_FILL = {
  34: ["侮君親；慢其先生，叛其所事；誑諸無識，謗諸同學；虛誣詐偽，攻訐宗親；剛強不仁，很戾自用；是非不當，向背乖宜；虐下取功，諂上希旨；受恩不感，念怨不休；輕蔑天民，擾亂國政；賞及非義，刑及無辜；殺人取財，傾人取位；誅降戮服，貶正排賢；淩孤逼寡，棄法受賂；以直為曲，以曲為直；入輕為重，見殺加怒；知過不改，知善不為；自罪引他，壅塞方術；訕謗聖賢，侵凌道德；射飛逐走，發蟄驚棲；填穴覆巢，傷胎破卵；願人有失，毀人成功；危人自安，減人自益；以惡易好，以私廢公；竊人之能，蔽人之善；"],
  38: ["乃計其妻子家口以當之，漸至死喪。若不死喪，則有水火盜賊、遺亡器物、疾病口舌諸事，以當妄取之直。又枉殺人者，是易刀兵而相殺也。取非義之財者，譬如漏脯救饑，鴆酒止渴，非不暫飽，死亦及之。夫心起於善，善雖未為，而吉神已隨之；或心起於惡，惡雖未為，而凶神已隨之。其有曾行惡事，後自改悔，諸惡莫作，眾善奉行，久久必獲吉慶，所謂轉禍為福也。故吉人語善、視善、行善，一日有三善，三年天必降之福；凶人語惡、視惡、行惡，一日有三惡，三年天必降之禍。胡不勉而行之！"],
}
# 書第 605 頁的經文標題，句尾印「？」；書第 36 頁本文的同一句印「！」，兩處都照原書
LASTHEAD = "故吉人語善、視善、行善，一日有三善，三年天必降之福；凶人語惡、視惡、行惡，一日有三惡，三年天必降之禍。胡不勉而行之？"
BADF = re.compile(r"[\x00-\x1f\x7f-\xff]")
front_secs = []
for title, a, z in FRONT:
    sec = {"t": title, "vol": 0, "pg": a - 2, "p": []}; buf = ""
    is_text = "本文" in title
    for i in range(a, z + 1):
        if i in FRONT_FILL:
            if is_text: buf += FRONT_FILL[i][0]         # 本文是連續的，接著下一頁
            else:
                if buf: sec["p"].append(buf); buf = ""
                sec["p"].extend(FRONT_FILL[i])
            continue
        for b in doc[i].get_text("dict")["blocks"]:
            for l in b.get("lines", []):
                sp = [x for x in l["spans"] if x["text"].strip()]
                if not sp: continue
                sizes = {round(x["size"], 1) for x in sp}
                t = "".join(x["text"] for x in l["spans"])
                if is_text:
                    if 21.0 in sizes or 21.1 in sizes: buf += t.strip()
                    continue
                if sizes & {20.0, 12.0, 10.5, 23.1}: continue          # 標題、頁首、頁碼
                if l["bbox"][0] < 40 or l["bbox"][0] >= 375: continue  # 版心外邊欄的 9.4pt 頁眉（2026-12-01 修正：舊版會把它插進內文）
                if sizes & {16.8, 14.7} and not sizes & {14.0}:        # 小標題、出處、落款：自成一段
                    if buf.strip(): sec["p"].append(buf.strip()); buf = ""
                    sec["p"].append(t.strip()); continue
                buf += BADF.sub("□", t.rstrip())
                if t.endswith(" "):
                    sec["p"].append(buf.strip()); buf = ""
    if buf.strip(): sec["p"].append(buf.strip())
    sec["p"] = [x for x in sec["p"] if x not in title]       # 拿掉重複的標題行
    front_secs.append(sec)
secs = []            # [{t:標題, vol:卷, pg:起始書頁, p:[段落...]}]
cur = None
para = ""
vol = 0
pending_head = None  # 標題可能折成兩行

def flush_para():
    global para
    if para.strip() and cur is not None:
        cur["p"].append(para.strip())
    para = ""

def new_sec(title, pg):
    global cur
    flush_para()
    cur = {"t": title, "vol": vol, "pg": pg, "p": []}
    secs.append(cur)

BAD = re.compile(r"[\x00-\x1f\x7f-\xff]")
# 卷一之後整頁亂碼的頁 → 對照原書圖片人工補字：書頁: (接在上一頁最後一段後面的字, 經文標題, 標題後面的字)
# 標題後面的字和下一頁是同一段，所以不分段，讓下一頁接著讀
FILL = {605: (
  "則既謫而召還，臨刑而頒赦，俄頃間喜怒頓殊，又何不可易哉！則知理數相為負勝，而古今陰德感應之事，昭然不誣矣。」",
  LASTHEAD,
  "此節總結全篇，實實教人以從善去惡之路也。「故」字通承上文而言。吉人者，以其為善即能得福也；凶人者，以其為惡即能得禍也。諸惡、眾善，不可勝窮。約而求之，語、視、行三端，正是切實下手處也。語善，如非禮勿言，樂道人善，開發人之善心是也；視善，如非禮勿視，樂見善人，樂觀善書，恆見己惡，不見人非是也；行善，如非禮勿動，非法不蹈，勇猛為善，時時行方便，種種作陰功，倡引一方，乃至四遠，感化同志，善與人同是也。惡則反是。三年，千日也，唐虞考績之法也，圓滿之期也，善積而惡盈也。人心至活，變化不常。若三")}
for i in range(FIRST, LAST + 1):
    book_pg = i - 2
    raw = doc[i].get_text().replace("\n", "")
    if len(BAD.findall(raw)) > len(raw) * 0.3:      # 整頁亂碼（書第 605 頁）
        if book_pg in FILL:
            tail, head, rest = FILL[book_pg]
            para += tail; new_sec(head, book_pg); para = rest
        else:
            flush_para()
            cur["p"].append(f"（書第 {book_pg} 頁電子版文字缺漏，待補）")
        continue
    for b in doc[i].get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            spans = [s for s in l["spans"] if s["text"].strip() or s["text"] == " "]
            if not spans:
                continue
            sizes = {round(s["size"], 1) for s in spans if s["text"].strip()}
            text = "".join(s["text"] for s in spans)
            if VOL in sizes:
                flush_para()
                if pending_head:
                    new_sec(pending_head, book_pg); pending_head = None
                t = text.strip()
                if re.search(r"卷[一二三四]$", t):
                    vol += 1
                    new_sec(f"卷{VOLNAME[vol-1]}・前言", book_pg)
                else:                   # 書末的跋、書後、頌
                    vol = 5
                    new_sec(t, book_pg)
                continue
            if HEAD in sizes:
                t = text.strip()
                pending_head = (pending_head or "") + t
                if re.search(r"[。！？」]$", t):
                    new_sec(pending_head, book_pg); pending_head = None
                continue
            if 14.7 in sizes and "終" in text:
                continue                # 「卷X終」
            if not (sizes & set(BODY)) and not (sizes & {14.7}):
                continue                # 頁首、頁碼、頁眉經文（標題跨頁時也不能打斷）
            if pending_head:            # 標題沒以句號結尾就遇到內文
                new_sec(pending_head, book_pg); pending_head = None
            keep = "".join(s["text"] for s in spans if round(s["size"], 1) in BODY + (14.7,))
            para += BAD.sub("□", keep.rstrip())   # 個別缺字（罕用字）先用 □
            if keep.endswith(" ") or 14.7 in sizes:
                flush_para()
flush_para()

# 卷二開頭「卷二・前言」若是空的（標題緊接在卷名後），就拿掉
secs = front_secs + [s for s in secs if s["p"]]
# ---- 書前題辭：PDF 第 3 頁（電子版亂碼，照原書抄；核對程式 src/經文驗證/check_hb_front.py）和第 4 頁（題字，用原書圖片）----
# 2026-12-26 補上，以前漏收。編號用 0，原本 1～134 段的編號不變，背誦進度才不會跑掉
from PIL import Image
P4 = "glyph/xuesou.webp"
os.makedirs(os.path.join(OUT, "glyph"), exist_ok=True)
_p = doc[3].get_pixmap(dpi=200, clip=fitz.Rect(doc[3].get_image_info()[0]["bbox"]))
_im = Image.frombytes("RGB", (_p.width, _p.height), _p.samples); _im.save(os.path.join(OUT, P4), quality=88)
secs.insert(0, {"t": "書前題辭", "vol": 0, "pg": 0, "sub": "原書目次前的兩頁", "cls": {"1": "rdnote"}, "img": [P4, _im.width, _im.height, "雪叟題字（原書圖片）"], "p": [
  "一切佛經，及闡揚佛法諸書，無不令人趨吉避凶，改過遷善。明三世之因果，識本具之佛性。出生死之苦海，生極樂之蓮邦。讀者必須生感恩心，作難遭想。淨手潔案，主敬存誠。如面佛天，如臨師保。則無邊利益，自可親得。若肆無忌憚，任意褻瀆。及固執管見，妄生毀謗，則罪過彌天，苦報無盡。奉勸世人，當遠罪求益，離苦得樂也。",
  "—恭錄自《印光大師文鈔三編卷四：靈巖山寺念誦儀規題辭》"]})
os.makedirs(OUT, exist_ok=True)
toc = []
for n, s in enumerate(secs):
    with open(os.path.join(OUT, f"{n}.json"), "w", encoding="utf-8") as fp:
        json.dump({"n": n, "t": s["t"], "vol": s["vol"], "pg": s["pg"], "p": s["p"], **{k: s[k] for k in ("sub", "cls", "img") if k in s}}, fp, ensure_ascii=False)
    toc.append([n, s["t"], sum(len(x) for x in s["p"]), s["vol"], s["pg"]])
with open(os.path.join(OUT, "toc.json"), "w", encoding="utf-8") as fp:
    json.dump({"name": "太上感應篇彙編", "full": "太上感應篇註講證案彙編",
               "src": "淨空老法師專集網 amtb.tw（HZ28-018-01）", "eps": toc}, fp, ensure_ascii=False)
print(len(secs), "段，", sum(t[2] for t in toc), "字")

# 同步更新上一層 books/index.json 裡 hb 的每段字數（其他書、其他欄位原樣保留）
IDX = os.path.join(OUT, "..", "index.json")
if os.path.exists(IDX):
    idx = json.load(open(IDX, encoding="utf-8"))
    for b in idx["books"]:
        if b["id"] == "hb":
            b["eps"] = [[t[0], t[1], t[2]] for t in toc]; b["total"] = len(toc) - 1      # 書前題辭是第 0 段，不算在 134 段裡
    with open(IDX, "w", encoding="utf-8") as fp:
        json.dump(idx, fp, ensure_ascii=False, separators=(",", ":"))
