"""Một lần: tải ảnh công trình từ Drive (thư mục "Ảnh Dự án tiêu biểu", chia sẻ bằng link),
thu nhỏ còn cạnh dài 1600px để app tải nhanh, kèm ảnh ghép xem trước. Kết quả để trong artifact, chưa đăng."""
import io, json, pathlib, sys, time, urllib.request
from PIL import Image, ImageDraw, ImageOps

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / '_albums'
src = json.load(open(ROOT / 'tools' / 'albums_src.json', encoding='utf-8'))
fail = []
for a in src:
    d = OUT / a['slug']; d.mkdir(parents=True, exist_ok=True)
    thumbs = []
    for n, fid in enumerate(a['ids'], 1):
        data = b''
        for t in range(3):
            try:
                with urllib.request.urlopen(f'https://drive.google.com/uc?export=download&id={fid}', timeout=60) as r:
                    data = r.read()
                break
            except Exception as e:
                time.sleep(2 + t)
        try:
            im = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert('RGB')
        except Exception:
            fail.append((a['slug'], fid)); continue
        im.thumbnail((1600, 1600))
        im.save(d / f'{n:02d}.jpg', 'JPEG', quality=82, optimize=True, progressive=True)
        t = im.copy(); t.thumbnail((300, 300)); thumbs.append((n, t))
    cols = 5; rows = (len(thumbs) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * 310, max(rows, 1) * 330), 'white')
    dr = ImageDraw.Draw(sheet)
    for i, (n, t) in enumerate(thumbs):
        x, y = (i % cols) * 310 + 5, (i // cols) * 330 + 5
        sheet.paste(t, (x, y)); dr.text((x + 4, y + 305), f'{n:02d}', fill='black')
    sheet.save(OUT / f'_xem_{a["slug"]}.jpg', quality=80)
print('lỗi:', fail)
(OUT / '_loi.json').write_text(json.dumps(fail))
