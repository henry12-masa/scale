# 共有用の画像 public/og.png(1200x630)を作る。使い方: python scripts/make-og.py
# 姉妹サイトと同じ形(上に帯、サイト名、説明2行、短い線)。帯はオリーブドラブの地に、塗料の小びんの色見本を並べたもの。
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
BG = (246, 244, 240)
RED = (77, 94, 31)
INK = (28, 25, 23)
SUB = (87, 83, 78)
FONTS = Path("C:/Windows/Fonts")


def font(names, size):
    for n in names:
        p = FONTS / n
        if p.exists():
            return ImageFont.truetype(str(p), size)
    raise SystemExit(f"フォントが見つかりません: {names}")


img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

# 帯: オリーブドラブの地に、よく使う色の丸い色見本(系統の目印の色)
d.rectangle([0, 0, W, 150], fill=RED)
SW = [(30, 30, 32), (245, 243, 238), (185, 188, 192), (240, 196, 25), (77, 122, 58), (122, 82, 50), (142, 146, 150), (47, 94, 158), (184, 38, 46), (232, 196, 162)]
for i, c in enumerate(SW):
    x = 88 + i * 108
    d.ellipse([x, 45, x + 60, 105], fill=c, outline=(255, 255, 255), width=3)

title = font(["yumindb.ttf", "YuGothB.ttc", "meiryob.ttc"], 104)
sub = font(["YuGothM.ttc", "meiryo.ttc"], 40)
small = font(["YuGothM.ttc", "meiryo.ttc"], 28)

d.text((88, 240), "彩り継ぐ", font=title, fill=INK)
d.text((88, 382), "タミヤのキットの色から、塗料の番号まで", font=sub, fill=SUB)
d.text((88, 452), "タミヤ スケールモデル名簿 / 使用する主なタミヤカラー / 他社塗料の対応番号", font=small, fill=SUB)
d.rectangle([88, 520, 152, 524], fill=RED)

out = Path(__file__).resolve().parent.parent / "public" / "og.png"
img.save(out, optimize=True)
print(f"書き出し: {out}")
