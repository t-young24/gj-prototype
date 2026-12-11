"""
포스터 템플릿 → 웹용 이미지 스크립트(poster-images.js) 만들기

- 원본(poster/templates/*.png)은 건드리지 않고, 가로 1080px로 '비율 그대로' 줄인 JPEG를
  data URI로 담아 poster/poster-images.js 를 만듭니다.
- 이렇게 하는 이유: index.html을 파일로 바로 열면(file://) 브라우저가 캔버스 이미지 저장을 막기 때문.
  웹 서버에 올릴 때는 이 단계 없이 템플릿 PNG를 직접 불러와도 됩니다.
- 템플릿을 추가·교체한 뒤 다시 실행:  python poster/build_poster_images.py
"""
import base64, io, json, pathlib
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "templates"
OUT = ROOT / "poster-images.js"
WIDTH = 1080

data = {}
for f in sorted(SRC.glob("poster_all_v2_*.png")):
    key = f.stem.split("_")[-1]  # "01" ...
    im = Image.open(f).convert("RGB")
    h = round(im.height * WIDTH / im.width)  # 비율 유지 (늘리거나 찌그러뜨리지 않음)
    im = im.resize((WIDTH, h), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=88, optimize=True, progressive=True)
    data[key] = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()
    print(f"{f.name}: {WIDTH}x{h}, {len(buf.getvalue()) // 1024}KB")

OUT.write_text("/* 자동 생성 파일 — 직접 고치지 마세요. build_poster_images.py로 다시 만드세요. */\n"
               "window.POSTER_IMAGES = " + json.dumps(data) + ";\n", encoding="utf-8")
print("→", OUT, f"{OUT.stat().st_size // 1024}KB")
