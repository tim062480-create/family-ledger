"""產生 books/pinyin.json：讀音（不含聲調）→ 有這個讀音的字。
背誦功能用它比對「聽到的字」和「經文的字」讀音是否相同。
用法：pip install pypinyin && python3 tools/pinyin_build.py
資料來源：pypinyin（https://github.com/mozillazg/python-pinyin）"""
import json, glob, os
from pypinyin import pinyin, Style
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "books")
def can(c, enc):
    try: c.encode(enc); return True
    except UnicodeEncodeError: return False
chars = {chr(c) for c in range(0x4E00, 0xA000) if can(chr(c), "big5") or can(chr(c), "gb2312")}
for f in glob.glob(os.path.join(ROOT, "hb", "[0-9]*.json")):
    j = json.load(open(f, encoding="utf-8"))
    chars |= {c for c in j["t"] + "".join(j["p"]) if "\u3400" <= c <= "\u9fff" or c >= "\U00020000"}
out, missing = {}, []
for c in sorted(chars):
    ps = {p for p in pinyin(c, style=Style.NORMAL, heteronym=True)[0] if p.isascii() and p.isalpha()}
    if not ps: missing.append(c)
    for p in ps: out[p] = out.get(p, "") + c
json.dump(dict(sorted(out.items())), open(os.path.join(ROOT, "pinyin.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(chars), "字", len(out), "音；沒有讀音：", "".join(missing))
