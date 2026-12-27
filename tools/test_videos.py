"""Kiểm tra bộ lọc video sản phẩm (không cần mạng): python -m unittest tools/test_videos.py"""
import json, pathlib, sys, unittest
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import sync_content as s

P = lambda i, name, html: {'id': i, 'title': {'rendered': name}, 'content': {'rendered': html}}
A, B, X, G = 'AAAAAAAAAAA', 'BBBBBBBBBBB', 'XXXXXXXXXXX', 'GGGGGGGGGGG'


class T(unittest.TestCase):
    def test_link(self):
        for u in (f'https://youtu.be/{A}', f'https://www.youtube.com/embed/{A}?rel=0', f'https://www.youtube.com/watch?v={A}', f'https://www.youtube.com/watch?list=1&#038;v={A}', f'//www.youtube-nocookie.com/embed/{A}', f'https://youtube.com/shorts/{A}'):
            self.assertEqual(s.YT_RE.findall(f'<iframe src="{u}">'), [A], u)

    def test_model(self):
        M = {'X600', 'X600 Grand', 'X900', 'QX4.16', 'QX4.1', 'DX900', 'C300 Pro'}
        ok = lambda t, m: s.video_match(t, m, M)
        self.assertTrue(ok('Giới thiệu vang số CAVS X900 | 3D', 'X900'))
        self.assertTrue(ok('CAVS QX 4.16 hướng dẫn', 'QX4.16'))
        self.assertFalse(ok('CAVS DX900', 'X900'))
        self.assertFalse(ok('CAVS X9000', 'X900'))
        self.assertFalse(ok('CAVS QX4.16', 'QX4.1'))
        self.assertFalse(ok('CAVS X600 Grand giới thiệu', 'X600'))
        self.assertTrue(ok('CAVS X600 Grand giới thiệu', 'X600 Grand'))
        self.assertTrue(ok('So sánh X600 và X600 Grand', 'X600'))
        self.assertTrue(ok('CAVS C300 giới thiệu', 'C300 Pro'))
        self.assertFalse(s.video_match('CAVS DG2600', 'DG2600 Pro', {'DG2600', 'DG2600 Pro'}))
        self.assertTrue(s.video_match('CAVS QX4.16 3D', 'QX4.16 / QX4.15', {'QX2.28'}))
        self.assertFalse(ok('Dàn karaoke CAVS đẳng cấp', 'X900'))

    def test_kind(self):
        self.assertEqual([s.video_kind(t) for t in ('Hướng dẫn sử dụng X900 3D', 'Giới thiệu X900', 'X900 | Video 3D', 'Test X900')], ['guide', 'intro', 'intro', 'other'])

    def test_build(self):
        posts = [P(1, 'Vang số CAVS X900', f'youtu.be/{G} youtu.be/{B} youtu.be/{A} youtu.be/{A}'), P(2, 'Loa CAVS TX12', f'youtu.be/{G}'), P(3, 'Loa CAVS Z12', '')]
        T = {A: (200, 'CAVS X900 giới thiệu'), B: (200, 'CAVS X900 hướng dẫn'), G: (200, 'CAVS sự kiện 2019')}
        out, sk = s.build_videos(posts, {'1': 'X900'}, {}, T.get)
        self.assertEqual([(p['id'], [v['kind'] for v in p['videos']]) for p in out], [('1', ['intro', 'guide'])])
        self.assertEqual(len(sk), 2)
        old = {'products': out}
        self.assertEqual(s.build_videos(posts, {'1': 'X900'}, old, lambda y: (0, ''))[0], out)      # YouTube lỗi: giữ
        self.assertEqual(s.build_videos(posts, {'1': 'X900'}, old, lambda y: (404, ''))[0], [])      # video bị xóa: bỏ

    def test_links(self):
        posts = [P(1, 'Vang số CAVS X900', f'youtu.be/{A}'), P(2, 'Loa CAVS TX12', '')]
        T = {A: (200, 'CAVS X900 ra mắt'), B: (200, 'Vang số X900: đấu nối và vận hành'), G: (200, 'CAVS TX12 lắp đặt')}
        L = s.read_links({'links': [{'ids': [1], 'yt': B, 'kind': 'guide', 'code': 'HD03'}, {'ids': ['2'], 'yt': G, 'kind': 'guide'}, {'ids': [2], 'yt': B, 'kind': 'guide'},
                                    {'ids': [99], 'yt': A, 'kind': 'intro'}, {'ids': [1], 'yt': 'ngan', 'kind': 'guide'}, {'ids': [], 'yt': A, 'kind': 'guide'}, {'ids': [1], 'yt': A, 'kind': 'la'}, 'x']})
        out, sk = s.build_videos(posts, {}, {}, T.get, L)
        self.assertEqual([(p['id'], [(v['yt'], v['kind']) for v in p['videos']]) for p in out], [('1', [(A, 'intro'), (B, 'guide')]), ('2', [(G, 'guide')])])
        self.assertEqual(len(sk), 2)      # ghép nhầm máy (tên không có TX12) và sản phẩm không tồn tại đều bị bỏ, có báo
        posts[0] = P(1, 'Vang số CAVS X900', f'youtu.be/{A} youtu.be/{B}')      # đã nhúng cả trên web: không lặp
        self.assertEqual(s.build_videos(posts, {}, {}, T.get, L)[0], out)
        self.assertEqual(s.build_videos(posts, {}, {'products': out}, lambda y: (404, ''), L)[0], [])      # xóa hoặc riêng tư: bỏ
        self.assertEqual(s.read_links({}), {}); self.assertEqual(s.read_links([]), {})

    def test_parts(self):
        posts = [P(1, 'Vang số CAVS X900', '')]
        T = {y: (200, 'Hướng dẫn CAVS X900') for y in (A, B, X, G)}
        r = lambda yt, **k: {'ids': [1], 'yt': yt, 'kind': 'guide', **k}
        L = s.read_links({'links': [r(B, code='HD03', part=2, parts=3, topic='Chỉnh âm'), r(G, code='3C'), r(A, code='HD03', part=1, parts=3, topic='Đấu nối')]})
        v = s.build_videos(posts, {}, {}, T.get, L)[0][0]['videos']
        self.assertEqual([(x['yt'], x.get('part')) for x in v], [(A, 1), (B, 2), (G, None)])
        self.assertEqual((v[0]['set'], v[0]['parts'], v[0]['topic']), ('HD03', 3, 'Đấu nối'))
        self.assertNotIn('set', v[2])
        for bad in ({'part': 4, 'parts': 3}, {'part': 1}, {'part': 0, 'parts': 2}, {'part': 1, 'parts': 1}, {'part': '1', 'parts': 2}, {'part': True, 'parts': 2}, {'part': 1, 'parts': 2, 'topic': ' '}):
            self.assertEqual(s.read_links({'links': [r(X, **{'code': 'HD03', 'topic': 't', **bad})]}), {}, bad)

    def test_episode_codes(self):
        """Mã tập kiểu mới HDxx-Tyy (kịch bản V3.2): tự tính thứ tự phần, tổng số và nội dung."""
        E = {'HD13-T01': {'topic': 'Đặt loa', 'files': 1}, 'HD13-T02': {'topic': 'Ghép sub', 'files': 2}, 'HD03-T01': {'topic': 'Đấu nối', 'files': 1}, 'HD03-T02': {'topic': 'Cân giọng', 'files': 1}, 'HD03-T03': {'topic': 'Sự cố', 'files': 1}}
        r = lambda yt, code, **k: {'ids': [1], 'yt': yt, 'kind': 'guide', 'code': code, **k}
        go = lambda *l: s.read_links({'links': list(l)}, E)
        got = lambda *l: {y: (v['set'], v['part'], v['parts'], v['topic']) for y, v in go(*l).get('1', {}).items()}
        self.assertEqual(got(r(A, 'HD03-T03'), r(B, 'HD03-T01')), {A: ('HD03', 3, 3, 'Sự cố'), B: ('HD03', 1, 3, 'Đấu nối')})
        # Tập chia đôi theo kế hoạch: chỉ có tập 1 thì đã báo tổng 3 phần
        self.assertEqual(got(r(A, 'HD13-T01')), {A: ('HD13', 1, 3, 'Đặt loa')})
        self.assertEqual(got(r(A, 'HD13-T01'), r(B, 'HD13-T02', file=1, files=2), r(X, 'HD13-T02', file=2, files=2)),
                         {A: ('HD13', 1, 3, 'Đặt loa'), B: ('HD13', 2, 3, 'Ghép sub (1/2)'), X: ('HD13', 3, 3, 'Ghép sub (2/2)')})
        # Thực tế không chia: tổng còn 2
        self.assertEqual(got(r(A, 'HD13-T01'), r(B, 'HD13-T02')), {A: ('HD13', 1, 2, 'Đặt loa'), B: ('HD13', 2, 2, 'Ghép sub')})
        # Sai thì bỏ, không đoán
        for bad in (r(X, 'HD99-T01'), r(X, 'hd03-t01'), r(X, 'HD03-T1'), r(X, 'HD03-T01', part=1, parts=3, topic='t'), r(X, 'HD03-T01', file=1), r(X, 'HD03-T01', files=2), r(X, 'HD03-T01', file=3, files=2),
                    r(X, 'HD03-T01', file=True, files=2), {**r(X, 'HD03-T01'), 'kind': 'intro'}):
            self.assertEqual(go(bad), {}, bad)
            self.assertEqual(list(go(bad, r(B, 'HD03-T02'))['1']), [B])
        self.assertEqual(go(r(A, 'HD13-T02', file=1, files=2), r(B, 'HD13-T02', file=1, files=2)), {})      # trùng phần
        self.assertEqual(go(r(A, 'HD13-T02', file=1, files=2), r(B, 'HD13-T02')), {})                       # khác tổng số tệp
        # Tên tập dạng "CAVS X900 | Nội dung": trong trang sản phẩm chỉ hiện phần nội dung
        E2 = {'HD03-T01': {'topic': 'CAVS X900 | Đấu nối | micro', 'files': 1}, 'HD03-T02': {'topic': 'CAVS X900 | Cân giọng', 'files': 2}}
        v2 = s.read_links({'links': [r(A, 'HD03-T01'), r(B, 'HD03-T02', file=2, files=2)]}, E2)['1']
        self.assertEqual((v2[A]['topic'], v2[B]['topic']), ('Đấu nối | micro', 'Cân giọng (2/2)'))
        self.assertEqual(got(r(A, 'HD03-T01'), {**r(B, 'HD03'), 'part': 2, 'parts': 3, 'topic': 'cũ'}), {A: ('HD03', 1, 3, 'Đấu nối'), B: ('HD03', 2, 3, 'cũ')})      # kiểu cũ vẫn chạy
        v = s.build_videos([P(1, 'Vang số CAVS X900', '')], {}, {}, lambda y: (200, 'Hướng dẫn CAVS X900'), go(r(A, 'HD03-T02'), r(B, 'HD03-T01')))[0][0]['videos']
        self.assertEqual([(x['yt'], x['part']) for x in v], [(B, 1), (A, 2)])

    def test_episode_file(self):
        """video_episodes.json: đủ mã, đúng dạng, chạy được với từng mã."""
        E = json.loads((s.ROOT / 'video_episodes.json').read_text(encoding='utf-8'))['episodes']
        self.assertEqual(len(E), 111)
        for c, e in E.items():
            self.assertTrue(s.EP.fullmatch(c) and e['topic'] and e['files'] in (1, 2), c)
            v = s.read_links({'links': [{'ids': [1], 'yt': A, 'kind': 'guide', 'code': c}]}, E)['1'][A]
            self.assertTrue(1 <= v['part'] <= v['parts'] <= 9 and v['parts'] > 1, c)

    def test_downloads(self):
        """Nút tải: chỉ gắn khi mã YouTube và mã file Drive đúng dạng; video thiếu file thì báo ra."""
        F = '1fYaHfP9LVSBHDCLUA07RnOSzFK6tclLz'
        ps = lambda: [{'id': '1', 'model': 'X900', 'videos': [{'yt': A, 'title': 'a'}, {'yt': B, 'title': 'b', 'dl': 'cu'}]}]
        p = ps()
        self.assertEqual(s.add_downloads(p, s.drive_files({'files': {A: F, 'ngan': F}})), [('X900', B, 'b')])
        self.assertEqual([v.get('dl') for v in p[0]['videos']], [F, None])
        for bad in ({}, [], {'files': {A: 'x'}}, {'files': {A: 'https://evil.test/' + F}}):
            self.assertEqual(len(s.add_downloads(ps(), s.drive_files(bad))), 2)
        self.assertEqual(s.drive_files({}, {'links': [{'yt': B, 'drive': F}, {'yt': A}, 'x']}), {B: F})
        d = json.loads((s.ROOT / 'video_tai.json').read_text(encoding='utf-8'))
        self.assertTrue(all(s.YT_ID.fullmatch(k) and s.DRIVE_ID.fullmatch(v) for k, v in d['files'].items()))
        # Anh Tung chốt 27/12/2026: video nào lên Connect cũng phải tải được. Thiếu thì thêm "drive": "<mã file Drive>" vào dòng đó.
        L = json.loads((s.ROOT / 'video_links.json').read_text(encoding='utf-8'))
        self.assertEqual([x['yt'] for x in L['links'] if x['yt'] not in s.drive_files(d, L)], [], 'dòng trong video_links.json thiếu "drive"')

    def test_min_kind(self):
        """Loại chưa đủ 20 video khác nhau thì chờ; một video gắn 2 sản phẩm chỉ đếm một lần; đủ thì lên cả loại."""
        y = lambda n: f'{n:011d}'
        L = lambda n: {'1': {y(i): {'kind': 'guide'} for i in range(n)}, '2': {y(0): {'kind': 'guide'}, A: {'kind': 'intro'}}}
        self.assertEqual(s.ready_links(L(19)), ({}, {'guide': 19, 'intro': 1}))
        out, wait = s.ready_links(L(20))
        self.assertEqual((len(out['1']), list(out['2']), wait), (20, [y(0)], {'intro': 1}))
        self.assertEqual(s.ready_links({}), ({}, {}))

    def test_real_names(self):
        """Mọi sản phẩm trên web đều đọc được model và tự khớp với chính tên mình."""
        gs = {str(g['id']): g['model'] for g in json.loads((s.ROOT / 'guides.json').read_text(encoding='utf-8'))['products']}
        ps = json.loads((s.ROOT / 'web/data/products.json').read_text(encoding='utf-8'))
        ms = {p['id']: s.model_of(p['name'], str(p['id']), gs) for p in ps}
        bad = [p['name'] for p in ps if not ms[p['id']] or not s.video_match(f"CAVS {ms[p['id']].split('/')[0]} giới thiệu", ms[p['id']], set(ms.values()))]
        self.assertEqual(bad, [])
        # Tên một máy không bao giờ khớp sang máy khác (trừ tên gọi tắt đã cho phép)
        cross = [(a, b) for a in ms.values() for b in ms.values() if a != b and s.video_match(f'Giới thiệu CAVS {a}', b, set(ms.values()))]
        self.assertEqual(cross, [])


if __name__ == '__main__':
    unittest.main()
