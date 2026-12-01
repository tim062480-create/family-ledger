# 把《太上感應篇註講證案彙編》電子版（amtb HZ28-018-01.pdf）轉成 books/hb/*.json
# 只重新分段，不改字。照《太上感應篇》經文分段：每一句經文標題（21pt 大字）＋後面的註解、故事＝一段。
# 用法：python3 hb_extract.py <HZ28-018-01.pdf> <輸出資料夾，例如 books/hb>
import sys, os, json, re
import pymupdf as fitz

SRC, OUT = sys.argv[1], sys.argv[2]
FIRST, LAST = 39, 627          # PDF 頁（0 起算）：卷一開頭 ～ 卷四最後一頁
BODY = (14.0, 9.0, 18.0)       # 內文、夾註小字、夾註括號
HEAD = 21.0                    # 經文標題
VOL = 20.0                     # 「太上感應篇註講證案彙編卷X」
VOLNAME = "一二三四"

doc = fitz.open(SRC)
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
FILL = {}   # 電子版文字壞掉的頁 → 人工補字（書頁: [段落...]），補好後填在這裡
for i in range(FIRST, LAST + 1):
    book_pg = i - 2
    raw = doc[i].get_text().replace("\n", "")
    if len(BAD.findall(raw)) > len(raw) * 0.3:      # 整頁亂碼（例如書第 605 頁）
        flush_para()
        cur["p"].extend(FILL.get(book_pg, [f"（書第 {book_pg} 頁電子版文字缺漏，待補）"]))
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
secs = [s for s in secs if s["p"]]
os.makedirs(OUT, exist_ok=True)
toc = []
for n, s in enumerate(secs, 1):
    with open(os.path.join(OUT, f"{n}.json"), "w", encoding="utf-8") as fp:
        json.dump({"n": n, "t": s["t"], "vol": s["vol"], "pg": s["pg"], "p": s["p"]}, fp, ensure_ascii=False)
    toc.append([n, s["t"], sum(len(x) for x in s["p"]), s["vol"], s["pg"]])
with open(os.path.join(OUT, "toc.json"), "w", encoding="utf-8") as fp:
    json.dump({"name": "太上感應篇彙編", "full": "太上感應篇註講證案彙編",
               "src": "淨空老法師專集網 amtb.tw（HZ28-018-01）", "eps": toc}, fp, ensure_ascii=False)
print(len(secs), "段，", sum(t[2] for t in toc), "字")
