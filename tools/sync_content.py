"""Cập nhật 2 file cho app CAVS Connect (chạy trên máy GitHub mỗi ngày):

- projects.json     : bài "Công trình" trên nhathoang.vn có nhắc tới CAVS (ảnh, nội dung đã làm gọn)
- dealer_files.json : danh sách preset vang số + tài liệu trong thư mục Drive "CAVS – Kho đại lý"
                      (thư mục phải chia sẻ "Bất kỳ ai có đường liên kết – Người xem")
- presets.json      : thư viện preset của CAVS Tool = bộ preset chung (presets_cavs.json) + preset trong CÙNG thư mục Drive "1. Preset vang số/<Model>/":
                      file .json xuất từ CAVS Tool (Chia sẻ preset). Một nguồn duy nhất cho cả 2 app.
- videos.json       : video YouTube giới thiệu / hướng dẫn từng sản phẩm, lấy từ bài sản phẩm trên cavsaudio.vn
                      (chỉ nhận video có TÊN trên YouTube chứa đúng model của sản phẩm; xem video_kind)
                      + danh sách ghép tay video_links.json (đã đối chiếu mã tập, không cần nhúng trên web trước)

Lỗi mạng → giữ nguyên file cũ, không ghi file rỗng.
"""
import json
import pathlib
import re
import sys
import time
import unicodedata
import urllib.error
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


MODEL_IDS = ('x600', 'x900', 'x500', 'qp60', 'z1000', 'fx480', 'af38')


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


def builtin_presets():
    """Bộ preset chung CAVS cho karaoke gia đình (5 Nhạc · 6 Mic · 6 Effect), sinh từ cavs-audio-tools/test/preset_chung_test.dart. Luôn đứng đầu thư viện."""
    try:
        return json.loads((ROOT / 'presets_cavs.json').read_text(encoding='utf-8'))['items']
    except Exception as e:
        print('bỏ qua presets_cavs.json:', e)
        return []


# ---------------- Video sản phẩm ----------------
WEB_CAVS = 'https://cavsaudio.vn'
YT_RE = re.compile(r'(?:youtu\.be/|youtube(?:-nocookie)?\.com/(?:embed/|shorts/|live/|v/|watch\?(?:[^"\'\s<>]*?(?:&amp;|&|&#038;))?v=))([\w-]{11})(?![\w-])')


def fold(s):
    s = unicodedata.normalize('NFD', str(s)).replace('đ', 'd').replace('Đ', 'D')
    return ''.join(c for c in s if not unicodedata.combining(c)).lower()


def model_re(model):
    """Model đứng riêng trong tên video: X900 khớp "Vang X900", không khớp "DX900", "X9000"; "QX4.16" khớp "QX 4.16"."""
    parts = re.findall(r'[a-z]+|\d+(?:\.\d+)*', fold(model))
    return re.compile(r'(?<![a-z0-9.])' + r'[\s\-_.]*'.join(re.escape(x) for x in parts) + r'(?![a-z0-9]|\.\d)')


def names_of(model, others):
    """Các cách gọi được chấp nhận: "QX4.16 / QX4.15" → từng model; "FX480 Pro" → cả "FX480" nếu không có sản phẩm nào khác tên FX480…"""
    out = []
    for m in (x.strip() for x in model.split('/')):
        if not m:
            continue
        out.append(m)
        base = m.split()[0]
        if base != m and not any(o != model and fold(o).split()[0] == fold(base) for o in others if o):
            out.append(base)
    return out


def video_match(title, model, others):
    """Tên video có đúng model này không. Tên chứa model dài hơn (X600 Grand) thì không tính cho model ngắn (X600)."""
    t = fold(title)
    for o in others:
        if o != model and fold(o).startswith(fold(model)) and len(o) > len(model):
            t = model_re(o).sub(' ', t)
    return any(model_re(m).search(t) for m in names_of(model, others))


def video_kind(title):
    """guide: hướng dẫn · intro: giới thiệu · other: video khác về đúng sản phẩm."""
    t = fold(title)
    if re.search(r'huong dan|cach (dung|su dung|dau|ket noi|chinh)|guide|tutorial', t):
        return 'guide'
    if re.search(r'gioi thieu|intro|3d|ra mat', t):
        return 'intro'
    return 'other'


def model_of(name, gid, guides):
    if gid in guides:
        return guides[gid]
    m = re.search(r'CAVS\s+([A-Za-z]*[\s-]?\d[\w.]*(?:\s+(?:Pro|Plus|Grand|Max|Mini))?)', name, re.I)
    return m.group(1).strip() if m else ''


YT_ID = re.compile(r'[\w-]{11}')


EP = re.compile(r'(HD\d{2})-T(\d{2})')


def read_links(d, episodes=None):
    """video_links.json → {id sản phẩm: {yt: {kind, set, part, parts, topic}}}. part/parts/topic chỉ có khi một bài hướng dẫn chia nhiều phần.
    Mã tập kiểu mới "HD13-T02" (tệp chia đôi thêm "file": 1, "files": 2): số thứ tự, tổng số và nội dung phần tự tính từ [episodes] (video_episodes.json).
    Dòng sai cấu trúc bị bỏ và in ra, không làm hỏng các dòng khác."""
    out, eps, new = {}, episodes or {}, []
    for x in (d.get('links') if isinstance(d, dict) else None) or []:
        ids = x.get('ids') if isinstance(x, dict) else None
        if not isinstance(ids, list) or not ids or not YT_ID.fullmatch(str(x.get('yt', ''))) or x.get('kind') not in ('intro', 'guide', 'other'):
            print('video_links.json: bỏ dòng sai', x)
            continue
        v, a, b = {'kind': x['kind']}, x.get('part'), x.get('parts')
        topic, code = str(x.get('topic') or '').strip(), str(x.get('code') or '').strip()
        if '-T' in code.upper():
            f, n = x.get('file', 1), x.get('files', 1)
            if code not in eps or not EP.fullmatch(code) or x['kind'] != 'guide' or a is not None or b is not None or topic \
                    or type(f) is not int or type(n) is not int or not 1 <= f <= n <= 3 or ('file' in x) != ('files' in x):
                print('video_links.json: bỏ dòng sai (mã tập HDxx-Tyy, file, files)', x)
                continue
            new.append((x, v, code, f, n))
        elif a is not None or b is not None:
            if type(a) is not int or type(b) is not int or not 1 <= a <= b or not 2 <= b <= 9 or not topic or not code:
                print('video_links.json: bỏ dòng sai (part, parts, topic, code)', x)
                continue
            v.update(set=code, part=a, parts=b, topic=topic)
        for i in ids:
            out.setdefault(str(i), {})[x['yt']] = v
    # Mã kiểu mới: số tệp thật của từng tập đã có video; tập chưa có video thì theo kế hoạch trong kịch bản.
    real, seen = {}, {}
    for x, v, code, f, n in new:
        real.setdefault(code, set()).add(n)
        seen.setdefault((code, f), set()).add(x['yt'])
    for x, v, code, f, n in new:
        if len(real[code]) > 1 or len(seen[(code, f)]) > 1:
            print('video_links.json: bỏ dòng sai (cùng mã tập mà trùng phần hoặc khác tổng số tệp)', x)
            for i in x['ids']:
                out.get(str(i), {}).pop(x['yt'], None)
            continue
        s = code[:4]
        count = {e: next(iter(real[e])) if e in real else int(eps[e]['files']) for e in sorted(eps) if e.startswith(s + '-')}
        total = sum(count.values())
        if total > 1:
            v.update(set=s, part=sum(k for e, k in count.items() if e < code) + f, parts=total,
                     # Tên tập trong kịch bản là "CAVS <model> | <nội dung>": trong trang của chính sản phẩm đó chỉ cần phần nội dung.
                     topic=eps[code]['topic'].split('|', 1)[-1].strip() + (f' ({f}/{n})' if n > 1 else ''))
    return {i: m for i, m in out.items() if m}


MIN_KIND = 20   # anh Tung chốt 27/12/2026: video 3D mỗi loại đủ khoảng 20 video mới bắt đầu đưa lên Connect


def ready_links(links):
    """Giữ lại các dòng video_links.json của loại (kind) chưa đủ MIN_KIND video khác nhau. Đủ thì cả loại lên cùng lúc.
    Trả về (links được lên, {kind: số video đang chờ})."""
    by = {}
    for m in links.values():
        for yt, v in m.items():
            by.setdefault(v['kind'], set()).add(yt)
    wait = {k: len(s) for k, s in by.items() if len(s) < MIN_KIND}
    out = {i: {yt: v for yt, v in m.items() if v['kind'] not in wait} for i, m in links.items()}
    return {i: m for i, m in out.items() if m}, wait


def build_videos(posts, guides, old, title_of, links=None):
    """posts: sản phẩm từ web; guides: {id: model}; old: videos.json đang có; title_of(yt) → (mã HTTP, tên video);
    links: read_links(video_links.json), vẫn phải qua bộ lọc tên có đúng model."""
    links = links or {}
    known = {v['yt']: v['title'] for p in old.get('products', []) for v in p.get('videos', [])}
    models = {str(p['id']): model_of(BeautifulSoup(p['title']['rendered'], 'lxml').get_text(), str(p['id']), guides) for p in posts}
    others, titles, out, skipped = set(m for m in models.values() if m), {}, [], []
    for p in posts:
        pid = str(p['id'])
        name = BeautifulSoup(p['title']['rendered'], 'lxml').get_text().strip()
        html = (p.get('content') or {}).get('rendered', '') + ' ' + (p.get('excerpt') or {}).get('rendered', '')
        vids = []
        linked = links.get(pid, {})
        for yt in dict.fromkeys([*linked, *YT_RE.findall(html)]):
            if yt not in titles:
                titles[yt] = title_of(yt)
            st, title = titles[yt]
            if st == 0 or st >= 500 or st == 429:   # YouTube tạm không trả lời: giữ video đã nhận trước đó, không tự xóa
                title = known.get(yt, '')
                if not title:
                    skipped.append({'id': pid, 'name': name, 'yt': yt, 'why': 'YouTube chưa trả lời, lần sau thử lại'})
                    continue
            elif st != 200:
                skipped.append({'id': pid, 'name': name, 'yt': yt, 'why': 'video đã xóa, riêng tư hoặc tắt cho nhúng'})
                continue
            if not models[pid]:
                skipped.append({'id': pid, 'name': name, 'yt': yt, 'title': title, 'why': 'không đọc được model của sản phẩm'})
            elif not video_match(title, models[pid], others):
                skipped.append({'id': pid, 'name': name, 'yt': yt, 'title': title, 'why': f'tên video không có model {models[pid]}'})
            else:
                vids.append({'yt': yt, 'title': title, 'kind': video_kind(title), **linked.get(yt, {})})
        if vids:
            # các phần của cùng một bài đứng liền nhau, đúng thứ tự phần
            first = {}
            for n, v in enumerate(vids):
                first.setdefault(v.get('set') or v['yt'], n)
            vids.sort(key=lambda v: (('intro', 'guide', 'other').index(v['kind']), first[v.get('set') or v['yt']], v.get('part', 0)))
            out.append({'id': pid, 'model': models[pid], 'name': name, 'videos': vids})
    for pid in links.keys() - models.keys():
        for yt in links[pid]:
            skipped.append({'id': pid, 'name': f'id {pid}', 'yt': yt, 'why': 'video_links.json: không có sản phẩm này trên web'})
    return out, skipped


DRIVE_ID = re.compile(r'[\w-]{20,}')


def drive_files(d, links=None):
    """{mã YouTube: mã file Drive} gộp từ video_tai.json và ô "drive" của từng dòng trong video_links.json; dòng sai dạng bị bỏ."""
    m = dict((d.get('files') if isinstance(d, dict) else None) or {})
    m.update({x['yt']: x['drive'] for x in (links.get('links') if isinstance(links, dict) else None) or [] if isinstance(x, dict) and x.get('yt') and x.get('drive')})
    return {k: v for k, v in m.items() if YT_ID.fullmatch(str(k)) and DRIVE_ID.fullmatch(str(v))}


def add_downloads(products, files):
    """files: drive_files(...) → thêm "dl" vào từng video để Connect hiện nút Tải video về máy.
    Trả về các video chưa có file gốc (chưa tải được) để in ra, không âm thầm bỏ qua."""
    missing = []
    for p in products:
        for v in p['videos']:
            v.pop('dl', None)
            if v['yt'] in files:
                v['dl'] = files[v['yt']]
            else:
                missing.append((p['model'], v['yt'], v['title']))
    return missing


def yt_title(yt):
    st, data = get('https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=' + yt)
    try:
        return st, json.loads(data)['title'] if st == 200 else ''
    except Exception:
        return 0, ''


def sync_videos():
    posts = []
    for page in range(1, 11):
        st, data = get(f'{WEB_CAVS}/wp-json/wp/v2/product?per_page=50&page={page}&_fields=id,title,content,excerpt')
        if st == 400 and page > 1:
            break
        if st != 200:
            print('Video sản phẩm: không tải được trang', page, st)
            return None
        batch = json.loads(data)
        posts += batch
        if len(batch) < 50:
            break
    if not posts:
        return None
    try:
        guides = {str(g['id']): g['model'] for g in json.loads((ROOT / 'guides.json').read_text(encoding='utf-8'))['products']}
    except Exception as e:
        print('guides.json lỗi, đọc model từ tên sản phẩm:', e)
        guides = {}
    try:
        old = json.loads((ROOT / 'videos.json').read_text(encoding='utf-8'))
    except Exception:
        old = {}
    try:
        links = read_links(json.loads((ROOT / 'video_links.json').read_text(encoding='utf-8')),
                           json.loads((ROOT / 'video_episodes.json').read_text(encoding='utf-8'))['episodes'])
    except Exception as e:   # danh sách hỏng hoặc thiếu: giữ videos.json cũ, không làm mất video đang có
        print('video_links.json hoặc video_episodes.json lỗi, giữ nguyên videos.json:', e)
        return None
    links, wait = ready_links(links)
    for k, n in wait.items():
        print(f'video loại {k}: mới có {n}/{MIN_KIND}, chưa đưa lên Connect')
    out, skipped = build_videos(posts, guides, old, yt_title, links)
    for x in skipped:
        print('video bỏ qua:', x['name'], x['yt'], '—', x['why'], '|', x.get('title', ''))
    try:
        dl = drive_files(json.loads((ROOT / 'video_tai.json').read_text(encoding='utf-8')), json.loads((ROOT / 'video_links.json').read_text(encoding='utf-8')))
    except Exception as e:   # danh sách hỏng: giữ videos.json cũ, không làm mất nút tải đang có
        print('video_tai.json lỗi, giữ nguyên videos.json:', e)
        return None
    for m, yt, t in add_downloads(out, dl):
        print('video CHƯA TẢI ĐƯỢC (thêm file Drive vào video_tai.json):', m, yt, '|', t)
    return out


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
        presets = builtin_presets() + build_presets(files)
        (ROOT / 'presets.json').write_text(json.dumps({'version': 1, 'synced': stamp, 'source': 'Drive: CAVS – Kho đại lý / 1. Preset vang số', 'items': presets}, ensure_ascii=False, indent=1))
        print('preset CAVS Tool:', len(presets))
    vids = sync_videos()
    if vids is not None:
        (ROOT / 'videos.json').write_text(json.dumps({'synced': stamp, 'source': WEB_CAVS, 'products': vids}, ensure_ascii=False, indent=1), encoding='utf-8')
        print('video sản phẩm:', sum(len(p['videos']) for p in vids), 'video /', len(vids), 'sản phẩm')
    if proj is None and files is None and vids is None:
        sys.exit(1)


if __name__ == '__main__':
    main()
