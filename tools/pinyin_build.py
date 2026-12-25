"""產生 books/pinyin.json：讀音（不含聲調）→ 有這個讀音的字。
背誦功能用它比對「聽到的字」和「經文的字」讀音是否相同。
用法：uv run --with pypinyin python tools/pinyin_build.py [books 資料夾]   （不寫就用 books）
新增經文原本以後要重跑一次：原文的異體字（例如了凡四訓的「衆」「朞」）沒有讀音的話，背對了也不算。
資料來源：pypinyin（https://github.com/mozillazg/python-pinyin）"""
import json, glob, os, sys
from pypinyin import pinyin, Style
sys.stdout.reconfigure(encoding="utf-8")
ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "books")
def can(c, enc):
    try: c.encode(enc); return True
    except UnicodeEncodeError: return False
chars = {chr(c) for c in range(0x4E00, 0xA000) if can(chr(c), "big5") or can(chr(c), "gb2312")}
orig = [b["id"] for b in json.load(open(os.path.join(ROOT, "index.json"), encoding="utf-8"))["books"] if b.get("kind") == "orig"]
for f in [f for b in orig for f in glob.glob(os.path.join(ROOT, b, "[0-9]*.json"))]:
    j = json.load(open(f, encoding="utf-8"))
    chars |= {c for c in j["t"] + "".join(j["p"]) if "\u3400" <= c <= "\u9fff" or c >= "\U00020000"}
# 台灣讀音：pypinyin 只收大陸讀音，照台灣讀音背會被算錯，所以補上（只加不減，2026-12-25 用 src/經文驗證/check_pinyin.py 查出）
# 䥴 是「鐫」的異體，彙編序文「命工䥴刻」，pypinyin 沒有這個字
TW = {"剎": "cha", "驟": "zou", "轍": "che", "腋": "yi", "謔": "nve", "淆": "yao", "櫛": "jie", "吶": "ne", "浣": "wan", "䥴": "juan"}
out, missing = {}, []
for c in sorted(chars):
    ps = {p for p in pinyin(c, style=Style.NORMAL, heteronym=True)[0] if p.isascii() and p.isalpha()} | ({TW[c]} if c in TW else set())
    if not ps: missing.append(c)
    for p in ps: out[p] = out.get(p, "") + c
json.dump(dict(sorted(out.items())), open(os.path.join(ROOT, "pinyin.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("經文原本：", "、".join(orig)); print(len(chars), "字", len(out), "音；沒有讀音：", "".join(missing))
