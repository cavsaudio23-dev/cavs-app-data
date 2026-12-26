"""Tạo web/data/products.json cho bản web CAVS Connect từ web_products.json (repo app) + overrides.json."""
import json, re, sys
src = sys.argv[1] if len(sys.argv) > 1 else '../cavs-audio-tools/assets/data/web_products.json'
P = json.load(open(src))['products']
O = json.load(open('overrides.json'))
hide = {str(x) for x in O.get('hide', [])}
new = {str(x) for x in O.get('new', [])}
if not new:  # dự phòng khi bản web không lấy được ngày đăng: 6 mẫu có mã lớn nhất (đăng gần nhất)
    new = {str(i) for i in sorted((int(p['id']) for p in P if str(p['id']) not in hide), reverse=True)[:6]}
def fix(s):
    for a, b in O.get('replace', []):
        s = re.sub(a, b.replace('$', '\\'), s)
    return s
out = []
for p in P:
    p['id'] = str(p['id'])
    if p['id'] in hide: continue
    lines = p['lines'] or O.get('lines', {}).get(p['id'], [])
    cats = p['cats'] or O.get('cats', {}).get(p['id'], [])
    price = int(p['price'] or 0)
    out.append({'id': p['id'], 'name': fix(p['name']), 'url': p['url'], 'price': price or None,
                'lines': lines, 'cats': cats, 'new': p['id'] in new, 'date': p.get('date', ''), 'thumb': p['thumbUrl'],
                'images': p['images'], 'html': fix(p['html'])})
out.sort(key=lambda p: (not p['new'], p['name']))
json.dump(out, open('web/data/products.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'sản phẩm,', sum(1 for p in out if p['price']), 'có giá,', sum(p['new'] for p in out), 'mới')
