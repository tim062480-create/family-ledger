# 把「經文」資料夾裡的講記 PDF 轉成 books/<代號>/<集>.json（只重新分段，不改字）。
# 用法：python3 books_extract.py <經文資料夾> <輸出的 books 資料夾> [書代號 ...]
#   例：python3 books_extract.py ~/mnt/家庭記帳本/data/經文 books sx      ← 只轉十善業道經
#   不給書代號＝五本全轉。books/index.json 只更新有轉的書的每集字數與日期，其他書（例如 hb）原樣保留。
# 需要：pdftotext（poppler）、pymupdf（pip install pymupdf）
#
# 2026-12-01 修正（逐字驗證發現的問題）：
#   1. 標題區（講題、集數、檔名、日期、地點）改用 PyMuPDF 依閱讀順序判斷：第一個含句讀（。，！？：；【「）
#      且不是「檔名」的區塊之前都是標題區。地點＝標題區裡「日期」和「檔名：編號」中間那段。
#      舊版把標題區的零碎字直接拼起來，地點會混進檔名、編號，甚至本文開頭的句子。
#   2. 本文開頭只跳過「空行」和「標題區裡有的字」。舊版會把本文開頭不到 14 字的短句
#      （例如「諸位同學，大家好！」「【佛說十善業道經】」）當成標題跳過，造成網站漏字。
import os, re, json, subprocess, sys, glob
from collections import Counter
import pymupdf as fitz

BOOKS = [("gy", "太上感應篇", "淨空法師", "太上感應篇_淨空法師", "19-012"),
         ("dzg", "弟子規", "蔡禮旭老師", "弟子規_蔡禮旭老師", "52-116"),
         ("wls", "無量壽經（淨土大經解演義）", "淨空法師", "無量壽經_淨土大經解演義_淨空法師", "02-039"),
         ("sx", "十善業道經", "淨空法師", "十善業道經_淨空法師", "19-014"),
         ("lf", "了凡四訓", "淨空法師", "了凡四訓_淨空法師", "19-016")]
WS = re.compile(r"\s+")
PUNC = re.compile(r"[。，！？：；【「]")
DATE = re.compile(r"\d{4}/\d{1,2}/\d{1,2}")


def header(pdf, sn):
    """回傳 (標題區文字, 日期, 地點)。標題區＝第 1 頁第一個本文區塊之前的區塊。"""
    doc = fitz.open(pdf)
    blocks = [WS.sub("", b[4]) for b in doc[0].get_text("blocks", sort=True) if b[6] == 0]
    k = next((i for i, t in enumerate(blocks) if PUNC.search(t) and "檔名" not in t), len(blocks))
    head = "".join(blocks[:k])
    m = re.search(r"(\d{4}/\d{1,2}/\d{1,2})(.*?)檔名：?" + re.escape(sn), head)
    if m:
        return head, m.group(1), m.group(2)
    d = DATE.search(head)
    return head, (d.group(0) if d else None), ""


def parse(pdf, sn):
    head, date, place = header(pdf, sn)
    t = subprocess.run(["pdftotext", pdf, "-"], capture_output=True, text=True).stdout
    lines = t.replace("\r", "").replace("\f", "\n").split("\n")
    acc = ""; ci = None
    for k, l in enumerate(lines[:40]):
        acc += WS.sub("", l)
        if sn in acc: ci = k; break
    i = (ci + 1) if ci is not None else 0
    # 只跳過空行，以及整行都是標題區裡的字（日期、地點的片段）
    while i < len(lines) and (not lines[i].strip() or WS.sub("", lines[i]) in head):
        i += 1
    bl = [l.strip() for l in lines[i:] if l.strip()]
    L = Counter(len(l) for l in bl).most_common(1)[0][0] if bl else 30
    paras = []; cur = ""
    for l in bl:
        cur += l
        if len(l) <= L - 3 and re.search(r"[。！？」』…）：\]】]$", l):
            paras.append(cur); cur = ""
    if cur: paras.append(cur)
    # 段落開頭是收尾標點（換頁時句子被切開）就併回上一段
    out = []
    for p in paras:
        if out and re.match(r"^[。，、；：？！」』）)…]", p): out[-1] += p
        else: out.append(p)
    return date, place, out


def main():
    root, outdir = sys.argv[1], sys.argv[2]
    only = set(sys.argv[3:])
    ipath = os.path.join(outdir, "index.json")
    idx = json.load(open(ipath, encoding="utf-8")) if os.path.exists(ipath) else {"books": []}
    byid = {b["id"]: b for b in idx["books"]}
    for bid, name, author, folder, pre in BOOKS:
        if only and bid not in only: continue
        d = os.path.join(outdir, bid); os.makedirs(d, exist_ok=True)
        files = {}
        for f in glob.glob(os.path.join(root, folder, "*", "*.pdf")) + glob.glob(os.path.join(root, folder, "*.pdf")):
            m = re.search(re.escape(pre) + r"-(\d{4})\.pdf$", f)
            if m: files[int(m.group(1))] = f
        eps = []
        for n in sorted(files):
            sn = f"{pre}-{n:04d}"
            date, place, paras = parse(files[n], sn)
            with open(os.path.join(d, f"{n}.json"), "w", encoding="utf-8") as fp:
                json.dump({"n": n, "code": sn, "date": date, "place": place, "p": paras}, fp, ensure_ascii=False, separators=(",", ":"))
            eps.append([n, date or "", sum(len(x) for x in paras)])
        if bid in byid:
            byid[bid]["eps"] = eps                     # 書名、作者、總集數等沿用原本的設定
        else:
            byid[bid] = {"id": bid, "name": name, "author": author, "code": pre, "total": len(eps), "eps": eps}
            idx["books"].append(byid[bid])
        print(bid, name, len(eps), "集")
    with open(ipath, "w", encoding="utf-8") as fp:
        json.dump(idx, fp, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
