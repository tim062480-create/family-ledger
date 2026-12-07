# 把《佛說十善業道經》電子版（amtb 19-14g_word.pdf）轉成 books/sxg/*.json
# 只重新分段，不改字。依 PDF 的三個標題分段：雍正皇帝上諭、佛說十善業道經（經文）、十善業道經節要（蕅益大師編訂）。
# 原書沒有縮排，用「短行＝一段結束」判斷段落；標題同一行的譯者、編者另存成小字段落（cls = "rdnote"）。
# 用法：python3 sxg_extract.py <19-14g_word.pdf> <輸出資料夾，例如 books/sxg>
import sys, os, json, unicodedata
import pymupdf as fitz

SRC, OUT = sys.argv[1], sys.argv[2]
doc = fitz.open(SRC)
SEC = 15.7                 # 段標題
BODY = 16.6
FULL = 545                 # 行尾超過這裡＝滿行（段落還沒結束）
VOLS = {"雍正皇帝上諭": 0, "佛說十善業道經": 1, "十善業道經節要": 2}

secs, cur, para = [], None, None


def close():
    global para
    if para and para[0].strip():
        cur["p"].append(para[0].strip())
        if para[1]: cur["cls"][str(len(cur["p"]) - 1)] = para[1]
    para = None


for pi in range(doc.page_count):
    for b in doc[pi].get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            sp = [s for s in l["spans"] if s["text"].strip()]
            if not sp: continue
            for s in sp: s["text"] = unicodedata.normalize("NFC", s["text"])
            sizes = [round(s["size"], 1) for s in sp]
            if sizes[0] == SEC:                                 # 段標題（同一行可能接譯者、編者）
                close(); t = sp[0]["text"].strip()
                cur = {"t": t, "vol": VOLS[t], "pg": pi + 1, "p": [], "cls": {}}; secs.append(cur)
                by = " ".join(s["text"].strip() for s in sp[1:])
                if by: para = [by, "rdnote"]; close()
                continue
            if set(sizes) != {BODY} or cur is None: continue    # 書名、頁碼、「淨空法師專集網站(簡)製作」
            txt = "".join(s["text"] for s in sp).strip()
            if l["bbox"][0] > 300:                               # 靠右的落款（日期、卷終）自成一段
                close(); para = [txt, None]; close(); continue
            para = [para[0] + txt, None] if para else [txt, None]
            if l["bbox"][2] < FULL: close()
close()

os.makedirs(OUT, exist_ok=True)
toc = []
for n, s in enumerate(secs, 1):
    d = {"n": n, "t": s["t"], "vol": s["vol"], "pg": s["pg"], "p": s["p"]}
    if s["cls"]: d["cls"] = s["cls"]
    with open(os.path.join(OUT, f"{n}.json"), "w", encoding="utf-8") as fp:
        json.dump(d, fp, ensure_ascii=False)
    toc.append([n, s["t"], sum(len(x) for x in s["p"])])
print(len(secs), "段，", sum(t[2] for t in toc), "字")

IDX = os.path.join(OUT, "..", "index.json")
idx = json.load(open(IDX, encoding="utf-8"))
b = next((x for x in idx["books"] if x["id"] == "sxg"), None)
if b is None:
    b = {"id": "sxg", "kind": "orig", "name": "十善業道經（原文）", "author": "唐・實叉難陀", "role": "譯者",
         "unit": "段", "titled": True, "vols": ["書前", "經文", "附錄"], "code": "19-14g"}
    idx["books"].append(b)
b["eps"] = toc; b["total"] = len(toc)
with open(IDX, "w", encoding="utf-8") as fp:
    json.dump(idx, fp, ensure_ascii=False, separators=(",", ":"))
