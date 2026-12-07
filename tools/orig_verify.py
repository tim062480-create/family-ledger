# 經文原本逐字驗證：網站上的段落檔（books/<書>/*.json）和來源比對，確認沒有漏字、多字、錯字。
# 比對時去掉空白、換行和頁碼（版面用的，不是經文）；品名的 CJK 相容字碼先轉成標準字碼（字形相同）。
# 用法：python3 orig_verify.py <books 資料夾> <02wlsg_word.pdf> <19-14g_word.pdf>
import sys, os, re, json, hashlib, unicodedata
import pymupdf as fitz

BOOKS, WLSG_PDF, SXG_PDF = sys.argv[1:4]
idx = {b["id"]: b for b in json.load(open(os.path.join(BOOKS, "index.json"), encoding="utf-8"))["books"]}
norm = lambda s: re.sub(r"\s", "", unicodedata.normalize("NFC", s))


def site_text(bid, with_titles=True):
    out = ""
    for e in idx[bid]["eps"]:
        j = json.load(open(os.path.join(BOOKS, bid, f"{e[0]}.json"), encoding="utf-8"))
        out += (j["t"] if with_titles else "") + "".join(j["p"])
    return norm(out)


def report(name, src, site):
    same = src == site
    line = f"{name}：來源 {len(src)} 字，網站 {len(site)} 字，{'完全一致' if same else '不一致'}"
    if not same:
        k = next((i for i, (a, b) in enumerate(zip(src, site)) if a != b), min(len(src), len(site)))
        line += f"\n  第一個不同在第 {k} 字：來源「{src[max(0,k-15):k+15]}」／網站「{site[max(0,k-15):k+15]}」"
    print(line); return same


ok = True
# 1. 無量壽經（原文）：PDF 第 2 頁起（第 1 頁是目錄），去掉頁碼、經題一次（已當作書名）、最後一頁的製作單位
doc = fitz.open(WLSG_PDF)
pages = [norm(doc[i].get_text()) for i in range(1, doc.page_count)]
pages = [re.sub(r"[０-９]+$", "", p) for p in pages]
pages[8] = pages[8].replace("佛說大乘無量壽莊嚴清淨平等覺經", "", 1)
src = "".join(pages).replace("淨空法師專集網站(簡)製作", "")
ok &= report("無量壽經（原文） 02wlsg", src, site_text("wlsg"))

# 2. 十善業道經（原文）：去掉頁碼、第 1 頁頂端的書名、最後的製作單位
doc = fitz.open(SXG_PDF)
pages = [re.sub(r"^\d+", "", norm(doc[i].get_text())) for i in range(doc.page_count)]
pages[0] = pages[0].replace("佛說十善業道經", "", 1)
pages[-1] = pages[-1].replace("淨空法師專集網站(簡)製作", "")
ok &= report("十善業道經（原文） 19-14g", "".join(pages), site_text("sxg"))

# 3. 太上感應篇（原文）：網頁段落（讀取時在瀏覽器算 sha256）→ 存檔 → 網站
s = json.load(open(os.path.join(os.path.dirname(__file__), "tsg_source.json"), encoding="utf-8"))
h = hashlib.sha256(json.dumps(s["p"], ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()
print(f"太上感應篇（原文） 存檔指紋 {'和網頁相符' if h == s['sha256'] else '和網頁不符！'}"); ok &= h == s["sha256"]
ok &= report("太上感應篇（原文） bfnn 0477", norm("".join(s["p"])), site_text("tsg", with_titles=False))

print("全部通過" if ok else "有不一致，請檢查")
sys.exit(0 if ok else 1)
