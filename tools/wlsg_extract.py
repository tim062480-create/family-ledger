# 把《佛說大乘無量壽莊嚴清淨平等覺經》（夏蓮居會集本）電子版（amtb 02wlsg_word.pdf）轉成 books/wlsg/*.json
# 只重新分段，不改字。依 PDF 第一頁目錄分段：
#   書前：初印原序、重印無量壽經五種原譯會集序、會校無量壽經粗竣敬題三偈
#   經文：48 品，每品一段（品名 15pt）
#   書後：敬跋三印大經會集本後、大經合讚
# 四十八願的願名在原書是小字（10pt），另外存成小字段落（cls = "rdnote"）；偈頌每句一行（cls = "rdverse"）。
# 用法：python3 wlsg_extract.py <02wlsg_word.pdf> <輸出資料夾，例如 books/wlsg>
import sys, os, json, re, unicodedata
import pymupdf as fitz

SRC, OUT = sys.argv[1], sys.argv[2]
doc = fitz.open(SRC)
TITLE, PIN, BODY, NOTE = 17.0, 15.0, 16.0, 10.0
PAGENUM = re.compile(r"^[０-９0-9]+$")

secs = []          # {"t","vol","pg","p":[],"cls":{}}
cur = None
para = None        # 正在接的段落 [文字, 類別]
mode = "prose"     # prose：書前書後（縮排開新段）；sutra：經文（短行結束一段）


def close():
    global para
    if para and cur is not None and para[0].strip():
        cur["p"].append(para[0].strip())
        if para[1]: cur["cls"][str(len(cur["p"]) - 1)] = para[1]
    para = None


def add(text, cls=None, new=False):
    global para
    if para is None or new or para[1] != cls:
        close(); para = [text, cls]
    else:
        para[0] += text


def start(t, vol, pg):
    global cur
    close(); cur = {"t": t, "vol": vol, "pg": pg, "p": [], "cls": {}}; secs.append(cur)


for pi in range(1, doc.page_count):          # 第 1 頁是目錄
    pg = pi + 1                               # 原書頁碼＝PDF 頁碼
    for b in doc[pi].get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            sp = [s for s in l["spans"] if s["text"].strip()]
            if not sp: continue
            x0, x1 = l["bbox"][0], l["bbox"][2]
            sizes = {round(s["size"], 1) for s in sp}
            for s_ in sp: s_["text"] = unicodedata.normalize("NFC", s_["text"])   # 品名用了 CJK 相容字碼（如 U+F9D1「六」），轉成標準字碼，字形不變，搜尋才找得到
            txt = "".join(s["text"] for s in sp)
            if sizes == {NOTE} and PAGENUM.match(txt.strip()): continue          # 頁碼
            if sizes == {14.0}: continue                                         # 最後一頁「淨空法師專集網站(簡)製作」
            if TITLE in sizes:
                t = txt.strip()
                if mode == "prose" and t.endswith("平等覺經"): mode = "sutra"; close(); continue   # 經題：後面是 48 品
                if mode == "sutra": mode = "back"
                start(t, 2 if mode == "back" else 0, pg); continue
            if PIN in sizes:
                start(txt.strip(), 1, pg); continue
            # 內文行：可能後面接小字願名
            body = "".join(s["text"] for s in sp if round(s["size"], 1) == BODY)
            note = "".join(s["text"] for s in sp if round(s["size"], 1) == NOTE).rstrip()
            if body:
                b2 = body.strip("　 ").rstrip()
                verse = mode == "sutra" and x1 < 330 and " " in b2 and "。" not in b2   # 偈頌：兩句中間空一格
                if verse:
                    add(b2, "rdverse", new=True); close()
                else:
                    new = x0 > 60 and mode != "sutra"          # 書前書後：縮排＝新段
                    add(b2, None, new=new)
                    if mode == "sutra" and not note and x1 < 520: close()   # 經文：短行＝一段結束
            if note:
                add(note, "rdnote")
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

# 同步更新 books/index.json 裡 wlsg 的目錄與字數（其他書原樣保留；第一次執行時新增在 hb 後面）
IDX = os.path.join(OUT, "..", "index.json")
idx = json.load(open(IDX, encoding="utf-8"))
b = next((x for x in idx["books"] if x["id"] == "wlsg"), None)
if b is None:
    b = {"id": "wlsg", "kind": "orig", "name": "無量壽經（原文）", "author": "夏蓮居老居士（會集五種原譯）", "role": "會集",
         "unit": "段", "titled": True, "vols": ["書前", "經文", "書後"], "code": "02wlsg"}
    k = next(i for i, x in enumerate(idx["books"]) if x["id"] == "hb")
    idx["books"].insert(k + 1, b)
b["eps"] = toc; b["total"] = len(toc)
with open(IDX, "w", encoding="utf-8") as fp:
    json.dump(idx, fp, ensure_ascii=False, separators=(",", ":"))
