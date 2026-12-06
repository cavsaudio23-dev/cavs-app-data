"""Cập nhật 2 file cho app CAVS Connect (chạy trên máy GitHub mỗi ngày):

- projects.json     : bài "Công trình" trên nhathoang.vn có nhắc tới CAVS (ảnh, nội dung đã làm gọn)
- dealer_files.json : danh sách preset vang số + tài liệu trong thư mục Drive "CAVS – Kho đại lý"
                      (thư mục phải chia sẻ "Bất kỳ ai có đường liên kết – Người xem")
- presets.json      : thư viện preset của CAVS Tool, lấy từ CÙNG thư mục Drive "1. Preset vang số/<Model>/":
                      file .json xuất từ CAVS Tool (Chia sẻ preset). Một nguồn duy nhất cho cả 2 app.

Lỗi mạng → giữ nguyên file cũ, không ghi file rỗng.
"""
import json
import pathlib
import re
import sys
import time
import urllib.request

from bs4 import BeautifulSoup, Comment

ROOT = pathlib.Path(__file__).resolve().parent.parent
UA = {'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36 CAVS-App-Sync'}

PROJ_SITE = 'https://nhathoang.vn'
PROJ_CAT = 733  # Công trình
SUBCATS = {707: 'Biệt thự', 708: 'Karaoke', 709: 'Cafe, nhà hàng', 712: 'Hội trường, sân khấu'}
KHO_ROOT = '1unr86biH2EqNrrQMjPionf8B0ds1Xaif'  # CAVS – Kho đại lý (preset & tài liệu)


def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            if e.code in (400, 404, 410):
                return e.code, b''
            time.sleep(2 + i)
        except Exception:
            time.sleep(2 + i)
    return 0, b''


def text(el):
    return re.sub(r'\s+', ' ', el.get_text(' ', strip=True)).strip()


# ---------------- Công trình ----------------
def clean(html):
    soup = BeautifulSoup(html or '', 'lxml')
    body = soup.body or soup
    for c in body.find_all(string=lambda s: isinstance(s, Comment)):
        c.extract()
    for t in body.find_all(['script', 'style', 'noscript', 'form', 'button', 'svg']):
        t.decompose()
    for tag in body.find_all(True):
        keep = {}
        if tag.name == 'a' and tag.get('href'):
            keep['href'] = tag['href'].replace('http://', 'https://')
        if tag.name == 'img':
            src = tag.get('data-src') or tag.get('data-lazy-src') or tag.get('src') or ''
            if src.startswith('data:'):
                src = tag.get('data-src') or ''
            if not src:
                tag.decompose()
                continue
            keep['src'] = src.replace('http://', 'https://')
            for k in ('width', 'height', 'alt'):
                if tag.get(k):
                    keep[k] = tag[k]
        if tag.name == 'iframe' and tag.get('src'):
            keep['src'] = tag['src']
        if tag.name in ('td', 'th') and tag.get('colspan'):
            keep['colspan'] = tag['colspan']
        tag.attrs = keep
    for t in body.find_all(['span', 'font']):
        t.unwrap()
    out = ''.join(str(c) for c in body.contents)
    return re.sub(r'\n\s*\n+', '\n', out).strip()


RAW = 'https://raw.githubusercontent.com/cavsaudio23-dev/cavs-app-data/main/'


def is_icon(url):
    """Biểu tượng cảm xúc 16px (Facebook) trong bài: không dùng làm ảnh đại diện."""
    return 'emoji.php' in url or '/images/emoji/' in url


def album_posts():
    """Album ảnh công trình trong kho (albums.json + photos/cong-trinh/...), nối sau các bài trên web."""
    try:
        doc = json.loads((ROOT / 'albums.json').read_text(encoding='utf-8'))
    except Exception as e:
        print('albums.json lỗi, bỏ qua:', e)
        return []
    out = []
    for a in doc.get('albums', []):
        base = f"{RAW}photos/cong-trinh/{a['slug']}/"
        photos = [ph for ph in a.get('photos', []) if (ROOT / 'photos' / 'cong-trinh' / a['slug'] / ph['f']).exists()]
        if not photos:
            continue
        imgs = [base + ph['f'] for ph in photos]
        parts = [f"<p>Ảnh thực tế công trình: {a['title']}.</p>"]
        for ph, u in zip(photos, imgs):
            if ph.get('c'):
                parts.append(f"<p><strong>{ph['c']}</strong></p>")
            parts.append(f'<p><img src="{u}" alt="{a["title"]}"/></p>')
        out.append({'id': f"album-{a['slug']}", 'date': '', 'link': '', 'title': a['title'],
                    'excerpt': f"{len(imgs)} ảnh thực tế", 'cats': a.get('cats', []),
                    'thumb': imgs[0], 'images': imgs, 'html': '\n'.join(parts)})
    return out


def finish_projects(web_posts):
    """Bài web (bỏ ảnh biểu tượng) + album ảnh công trình."""
    posts = []
    for p in web_posts:
        imgs = [u for u in p.get('images', []) if not is_icon(u)]
        posts.append({**p, 'images': imgs, 'thumb': imgs[0] if imgs else ''})
    return posts + album_posts()


def sync_projects():
    posts = []
    for page in range(1, 6):
        st, data = get(f'{PROJ_SITE}/wp-json/wp/v2/posts?categories={PROJ_CAT}&per_page=50&page={page}'
                       '&_fields=id,date,link,title,excerpt,content,categories')
        if st == 400 and page > 1:
            break
        if st != 200:
            print('Công trình: không tải được trang', page, st)
            return None
        batch = json.loads(data)
        posts += batch
        if len(batch) < 50:
            break
    out = []
    for p in posts:
        title = BeautifulSoup(p['title']['rendered'], 'lxml').get_text().strip()
        html = clean(p['content']['rendered'])
        plain = BeautifulSoup(html, 'lxml').get_text(' ')
        if 'cavs' not in (title + ' ' + plain).lower():
            continue  # app CAVS chỉ hiện công trình có dùng CAVS
        imgs = [u for u in re.findall(r'<img[^>]+src="([^"]+)"', html) if not is_icon(u)]
        out.append({
            'id': p['id'],
            'date': p['date'][:10],
            'link': p['link'],
            'title': title,
            'excerpt': re.sub(r'\s+', ' ', BeautifulSoup(p['excerpt']['rendered'], 'lxml').get_text(' ')).strip()[:220],
            'cats': [SUBCATS[c] for c in p.get('categories', []) if c in SUBCATS],
            'thumb': imgs[0] if imgs else '',
            'images': imgs[:30],
            'html': html,
        })
    return out


# ---------------- Kho đại lý trên Drive ----------------
def drive_list(folder_id):
    st, data = get(f'https://drive.google.com/embeddedfolderview?id={folder_id}')
    if st != 200:
        return None
    soup = BeautifulSoup(data.decode('utf-8', 'replace'), 'lxml')
    out, seen = [], set()
    for a in soup.select('a[href]'):
        href = a['href']
        m = re.search(r'/drive/folders/([\w-]+)', href) or re.search(r'/file/d/([\w-]+)', href)
        if not m or m.group(1) in seen or m.group(1) == folder_id:
            continue
        t = a.select_one('.flip-entry-title')
        name = text(t) if t else text(a)
        if not name:
            continue
        seen.add(m.group(1))
        out.append({'id': m.group(1), 'name': name, 'folder': '/drive/folders/' in href})
    return out


def _sortkey(name):
    return re.sub(r'^\d+\.\s*', '', name).lower()


def sync_dealer_files():
    root = drive_list(KHO_ROOT)
    if root is None:
        print('Kho đại lý: không đọc được (thư mục chưa chia sẻ bằng link?) → giữ file cũ')
        return None
    groups = []
    for g in sorted([e for e in root if e['folder']], key=lambda e: e['name']):
        folders = []
        for sub in sorted([e for e in (drive_list(g['id']) or []) if e['folder']], key=lambda e: _sortkey(e['name'])):
            files = [{'name': f['name'], 'id': f['id'],
                      'view': f'https://drive.google.com/file/d/{f["id"]}/view',
                      'download': f'https://drive.google.com/uc?export=download&id={f["id"]}'}
                     for f in (drive_list(sub['id']) or []) if not f['folder']]
            folders.append({'title': sub['name'], 'url': f'https://drive.google.com/drive/folders/{sub["id"]}', 'files': files})
        loose = [{'name': f['name'], 'id': f['id'],
                  'view': f'https://drive.google.com/file/d/{f["id"]}/view',
                  'download': f'https://drive.google.com/uc?export=download&id={f["id"]}'}
                 for f in (drive_list(g['id']) or []) if not f['folder']]
        if loose:
            folders.insert(0, {'title': 'Chung', 'url': f'https://drive.google.com/drive/folders/{g["id"]}', 'files': loose})
        groups.append({'title': re.sub(r'^\d+\.\s*', '', g['name']), 'preset': 'preset' in g['name'].lower(), 'folders': folders})
    return groups


MODEL_IDS = ('x600', 'x900', 'x500', 'z1000', 'fx480', 'af38')


def model_id(folder_title):
    m = re.match(r'\s*([A-Za-z]+\d+)', folder_title)
    mid = m.group(1).lower() if m else ''
    return mid if mid in MODEL_IDS else None


def build_presets(groups):
    """Đọc từng file .json trong thư mục preset → mục thư viện CAVS Tool. File sai thì bỏ qua, ghi rõ lý do."""
    items = []
    for g in groups:
        if not g['preset']:
            continue
        for f in g['folders']:
            mid = model_id(f['title'])
            for file in f['files']:
                if not file['name'].lower().endswith('.json'):
                    continue  # file preset của phần mềm máy tính: chỉ cho tải, không đưa vào CAVS Tool
                if mid is None:
                    print('bỏ qua (thư mục không phải model vang):', f['title'], file['name'])
                    continue
                st, data = get(file['download'])
                if st != 200 or len(data) > 300_000:
                    print('bỏ qua (không tải được / quá lớn):', file['name'])
                    continue
                try:
                    j = json.loads(data.decode('utf-8-sig'))
                except Exception:
                    print('bỏ qua (không phải JSON):', file['name'])
                    continue
                if not isinstance(j, dict) or j.get('cavs') != 'vang-preset' or not isinstance(j.get('raw'), dict) or not j['raw']:
                    print('bỏ qua (không phải preset CAVS Tool):', file['name'])
                    continue
                if j.get('model') != mid:
                    print(f"bỏ qua (preset của {j.get('model')} để nhầm thư mục {f['title']}):", file['name'])
                    continue
                name = re.sub(r'\.json$', '', file['name'], flags=re.I).strip()  # đổi tên file = đổi tên preset
                group, _, title = name.partition(' - ') if ' - ' in name else ('', '', name)
                items.append({'cavs': 'vang-preset', 'model': mid, 'name': title.strip() or name, 'group': group.strip(),
                              'note': str(j.get('note') or ''), 'at': j.get('at') or '2026-01-01T00:00:00.000',
                              'raw': j['raw'], 'source': file['view']})
    return items


def main():
    stamp = time.strftime('%Y-%m-%d')
    proj = sync_projects()
    if proj is not None:
        proj = finish_projects(proj)
        (ROOT / 'projects.json').write_text(json.dumps({'synced': stamp, 'source': f'{PROJ_SITE}/danhmuc/cong-trinh/', 'posts': proj}, ensure_ascii=False, indent=1))
        print('công trình:', len(proj))
    files = sync_dealer_files()
    if files is not None:
        (ROOT / 'dealer_files.json').write_text(json.dumps({'synced': stamp, 'folder': f'https://drive.google.com/drive/folders/{KHO_ROOT}', 'groups': files}, ensure_ascii=False, indent=1))
        print('kho đại lý:', sum(len(f['files']) for g in files for f in g['folders']), 'file')
        presets = build_presets(files)
        (ROOT / 'presets.json').write_text(json.dumps({'version': 1, 'synced': stamp, 'source': 'Drive: CAVS – Kho đại lý / 1. Preset vang số', 'items': presets}, ensure_ascii=False, indent=1))
        print('preset CAVS Tool:', len(presets))
    if proj is None and files is None:
        sys.exit(1)


if __name__ == '__main__':
    main()
