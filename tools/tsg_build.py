# 《太上感應篇》原文：把 tools/tsg_source.json（從 book.bfnn.org/books/0477.htm 讀下來的段落）做成 books/tsg/*.json
# 不改字。網頁上一個段落＝一段，標題取每段第一個句讀前的文字。
# 先核對 sha256（讀網頁時在瀏覽器算的），確定存下來的文字和網頁一字不差才轉檔。
# 用法：python3 tsg_build.py <輸出資料夾，例如 books/tsg>
import sys, os, json, hashlib, re
OUT = sys.argv[1]
src = json.load(open(os.path.join(os.path.dirname(__file__), "tsg_source.json"), encoding="utf-8"))
h = hashlib.sha256(json.dumps(src["p"], ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()
assert h == src["sha256"], "tsg_source.json 和網頁讀到的不一樣"
os.makedirs(OUT, exist_ok=True)
toc = []
for n, p in enumerate(src["p"], 1):
    t = re.split(r"[，；。：、]", p.replace("「", ""), maxsplit=1)[0]
    if n == 1: t = "太上曰：禍福無門"
    with open(os.path.join(OUT, f"{n}.json"), "w", encoding="utf-8") as fp:
        json.dump({"n": n, "t": t, "vol": 0, "p": [p]}, fp, ensure_ascii=False)
    toc.append([n, t, len(p)])
print(len(toc), "段，", sum(x[2] for x in toc), "字")
IDX = os.path.join(OUT, "..", "index.json")
idx = json.load(open(IDX, encoding="utf-8"))
b = next((x for x in idx["books"] if x["id"] == "tsg"), None)
if b is None:
    b = {"id": "tsg", "kind": "orig", "name": "太上感應篇（原文）", "author": "book.bfnn.org", "role": "版本",
         "unit": "段", "titled": True, "vols": ["本文"], "code": "0477", "srcName": "book.bfnn.org"}
    idx["books"].append(b)
b["eps"] = toc; b["total"] = len(toc)
with open(IDX, "w", encoding="utf-8") as fp:
    json.dump(idx, fp, ensure_ascii=False, separators=(",", ":"))
