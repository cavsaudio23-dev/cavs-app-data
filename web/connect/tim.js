/* CAVS Connect – bản web: trang Tìm kiếm (kính lúp trên đầu các tab chính). Cùng danh mục với app Android. */
'use strict';
{
const { esc, D, routes: R } = C;
const cut = (s, n = 300) => String(s || '').slice(0, n);
const T = (t, sub, href, ic, keys = '', rank = 0, kind = 'Công cụ') => ({ t, sub, href, ic, keys, rank, kind, tool: true });

function entries() {
  const I = D.info || {}, out = [
    T('Quét mã QR trên sản phẩm', 'Kiểm tra chính hãng, tra bảo hành', '#quet', '▣', 'tem bao hanh quet ma chinh hang that gia', 6),
    T('Cấu hình dàn karaoke', 'Gợi ý bộ dàn theo diện tích, ngân sách', '#cau-hinh', '≡', 'bo dan phoi ghep chon dan phong hat ngan sach dien tich goi y', 6),
    Object.assign(T('Tra cứu · kích hoạt bảo hành', 'Trung tâm bảo hành chính hãng', I.warrantyUrl || 'https://baohanh.nhathoang.vn/', '✓', 'bao hanh kich hoat tra cuu tem sms 8066', 5), { ext: true }),
    T('Cách kích hoạt và thời hạn bảo hành', 'Bảo hành bao lâu, kích hoạt thế nào', '#ho-tro', 'i', 'thoi han bao hanh 2 nam 1 nam dieu kien'),
    T('Gửi yêu cầu hỗ trợ', 'Máy lỗi, cần kỹ thuật hỗ trợ', '#yeu-cau', '✉', 'loi hong sua chua ky thuat goi ho tro bao loi', 5),
    T('Lỗi thường gặp', 'Tự xử lý lỗi hay gặp trước khi gọi kỹ thuật', '#ho-tro', '!', 'su co hong khong len tieng hu re'),
    T('Tìm đại lý gần bạn', 'Danh sách đại lý theo tỉnh', '#dai-ly', '⌖', 'mua o dau cua hang diem ban tinh thanh', 5),
    ...(C.srv?.on?.() ? [T('Nhờ cửa hàng gần nhất gọi lại', 'Để lại số, cửa hàng CAVS gần bạn tư vấn', '#tim-cua-hang', '☎', 'tu van goi lai de lai so mua hang bao gia lap dat', 4)] : []),
    T('Liên hệ CAVS', 'Hotline, showroom, mạng xã hội', '#lien-he', '☎', 'hotline dien thoai zalo facebook tiktok youtube dia chi showroom'),
    T('Sản phẩm CAVS', 'Toàn bộ sản phẩm, sản phẩm mới', '#san-pham', '▦', 'catalogue danh muc san pham moi'),
    T('Hướng dẫn sử dụng sản phẩm', 'Chạm vào ảnh máy để xem từng phần', '#hd', '◎', 'cach dung huong dan su dung mat may cong ket noi'),
    T('Hướng dẫn phần mềm vang số', 'Từng tính năng của phần mềm trên máy tính', '#pm', 'PC', 'phan mem vang so x600 x900 z1000 huong dan'),
    T('Phần mềm vang số cho máy tính', 'Tải phần mềm chỉnh vang (dành cho thợ)', '#phan-mem', '⬇', 'tai phan mem driver may tinh windows'),
    T('Công trình thực tế', 'Dự án CAVS đã lắp đặt', '#cong-trinh', '⌂', 'du an lap dat cong trinh'),
    T('Hiểu âm thanh (video)', 'Series video kỹ thuật 3D', '#hoc', '▶', 'hoc video series ky thuat'),
    T('CAVS Tool', 'Cho thợ: đo, căn chỉnh, chống hú', '../tool/', '♫', 'do am thanh rta chong hu tho ky thuat app'),
    T('Mô phỏng 3D', 'Mô phỏng âm thanh phòng, chọn bộ dàn', '../sim/', '◇', 'mo phong 3d spl phong app'),
    T('Khu vực đại lý', 'Báo giá, đặt hàng, ảnh quảng cáo, công nợ…', '#dl', '★', 'dai ly ma dai ly dang nhap', 2),
  ];
  // Công cụ đại lý: chỉ khi đã mở khóa
  if (C.unlocked?.()) {
    const dl = (t, sub, h, ic, keys = '') => T(t, sub, '#' + h, ic, keys, 0, 'Đại lý');
    out.push(
      dl('Tạo báo giá', 'Thiết bị, chiết khấu, lắp đặt, phụ kiện', 'dl-bg', '₫', 'bao gia gia khach'),
      dl('Gợi ý cấu hình (đại lý)', 'Theo nhu cầu và diện tích phòng', 'dl-gy', '≡', 'cau hinh bo dan'),
      dl('Ảnh quảng cáo', 'Ảnh sản phẩm + thông tin cửa hàng, 1–4 hình', 'dl-anh', '▣', 'banner anh dang facebook zalo tiktok quang cao khung hinh'),
      dl('Mã QR cửa hàng', 'In dán tại quầy', 'dl-qr', '▦', 'qr zalo cua hang'),
      dl('Ấn phẩm cửa hàng', 'Ảnh bìa, poster, thiệp, ảnh thật cửa hàng', 'dl-ap', '✎', 'anh bia facebook poster thiep an pham'),
      dl('Tài liệu bán hàng', 'Ảnh thật, mô tả, caption mẫu', 'dl-kit', '▤', 'anh mo ta caption dang bai'),
      dl('Preset & tài liệu', 'Preset vang số, catalogue, CQ', 'dl-file', '⬇', 'preset catalogue cq tai lieu'),
      dl('Đặt hàng', 'Gửi đơn cho nhân viên phụ trách', 'dl-dh', '⇪', 'dat hang don hang lay hang'),
      dl('Bảo hành điện tử (sổ bảo hành)', 'Máy đã bán, khách đã mua', 'dl-bh', '✓', 'so bao hanh khach mua'),
      dl('Thông tin cửa hàng', 'Tên, điện thoại, địa chỉ in trên ấn phẩm', 'dl-shop', 'i', 'sua thong tin cua hang'),
    );
    if (C.srv?.dealer?.()) out.push(
      dl('Thông báo đại lý', 'Đơn hàng, bảo hành, khách hỗ trợ', 'dl-tb', '◔'),
      dl('Trạng thái đơn hàng', 'Đã duyệt, xuất kho, đang giao', 'dl-tt', '⇢', 'don hang giao hang'),
      dl('Máy gửi bảo hành', 'Máy đang sửa, đã trả chưa', 'dl-mbh', '⚙', 'sua chua tra may'),
      dl('Khách cần hỗ trợ', 'Khách mua tại cửa hàng gửi yêu cầu', 'dl-ht', '✉'),
      ...(C.srv.isStaff?.() ? [] : [dl('Công nợ', 'Số dư, quá hạn, thanh toán', 'dl-cn', '₫', 'no thanh toan'),
        dl('Lịch sử mua hàng', 'Hàng đã lấy từ CAVS', 'dl-ls', '▤', 'hang da mua'),
        dl('Nhân viên cửa hàng', 'Tối đa 3 tài khoản, mỗi người một mã', 'dl-nv', '☺', 'tai khoan nhan vien ma dang nhap')]),
      dl('Khách hỏi mua', 'CAVS chuyển khách gần cửa hàng', 'dl-kh', '☎', 'khach moi khach le nhan khach'),
      dl('Chương trình may mắn', 'Vòng quay, phong bao', 'dl-mm', '★', 'vong quay phong bao qua'),
      dl('Chương trình thưởng', 'Đạt mốc doanh số, cộng dồn sản phẩm', 'dl-th', '★', 'thuong doanh so qua'),
      dl('Gửi máy bảo hành', 'Báo CAVS lấy máy ở nhà xe', 'dl-gbh', '⇢', 'gui may sua bao hanh nha xe chanh'),
      dl('Hỏi kỹ thuật CAVS', 'Kèm ảnh, link video', 'dl-kt', '?', 'hoi ky thuat chinh vang loi'),
      dl('Đặt linh kiện', 'Chiết áp, núm, IC, củ loa', 'dl-lk', '⚙', 'linh kien thay the chiet ap'),
      dl('Cửa hàng trên Tìm đại lý', 'Địa chỉ, giờ mở cửa, ảnh cửa hàng', 'dl-ch', '⌂', 'dia chi gio mo cua anh cua hang'),
    );
  }
  // Thông tin
  for (const p of D.products || []) out.push({ t: p.name, sub: C.money(p.price), kind: 'Sản phẩm', href: '#p-' + p.id, ic: '♪', keys: (p.cats || []).join(' ') });
  for (const g of D.guides?.products || []) out.push({ t: 'Hướng dẫn ' + g.model, sub: g.typeLabel || '', kind: 'Hướng dẫn sử dụng', href: '#hd-' + g.id, ic: '◎', keys: cut([...(g.hs || []).map(x => x.t), ...(g.ch || []).map(x => x.t)].join(' '), 600) });
  (D.faq?.groups || []).forEach((g, i) => {
    out.push({ t: g.title, sub: g.items.length + ' lỗi', kind: 'Lỗi thường gặp', href: '#loi-' + i, ic: '!' });
    for (const it of g.items) out.push({ t: it.q, sub: g.title, kind: 'Lỗi thường gặp', href: '#loi-' + i, ic: '!', keys: cut(it.cause + ' ' + it.fix) });
  });
  for (const g of (window.SWG?.guides?.() || [])) out.push({ t: 'Phần mềm ' + g.model, sub: g.kind || 'Hướng dẫn từng tính năng', kind: 'Hướng dẫn phần mềm', href: '#pm-' + g.id, ic: 'PC', keys: cut([...(g.match || []), ...(g.sections || []).map(s => s.h + ' ' + (s.feats || []).map(f => f[0]).join(' '))].join(' '), 800) });
  for (const x of D.projects?.posts || []) out.push({ t: x.title, sub: (x.cats || []).join(', '), kind: 'Công trình', href: x.link, ext: true, ic: '⌂', keys: cut(x.excerpt, 200) });
  for (const e of D.series || []) out.push({ t: `Tập ${e.ep}: ${e.title}`, sub: e.done ? e.about : 'Sắp ra mắt', kind: 'Video Hiểu âm thanh', href: e.done && e.url ? e.url : '#hoc', ext: !!(e.done && e.url), ic: '▶', keys: e.about });
  for (const g of D.dealers?.groups || []) for (const d of g.dealers) out.push({ t: d.name, sub: [g.area, d.addresses[0]].filter(Boolean).join(' · '), kind: 'Đại lý', href: '#dai-ly-' + encodeURIComponent(d.name), ic: '⌖', keys: `${d.tier || ''} ${d.addresses.join(' ')} ${d.phones.join(' ')}` });
  return out;
}

const row = e => `<a class="card li" href="${esc(e.href)}"${e.ext ? ' target="_blank" rel="noopener"' : ''}><span class="ic"${e.tool ? ' style="background:var(--navy);color:#fff"' : ''}>${esc(e.ic || '•')}</span><span><b>${esc(e.t)}</b><br><span class="small mut">${esc(e.sub ? e.kind + ' · ' + e.sub : e.kind)}</span></span><span class="go">›</span></a>`;
const head = t => `<h3>${esc(t)}</h3>`;
const SUGGEST = ['Quét mã QR trên sản phẩm', 'Cấu hình dàn karaoke', 'Tra cứu · kích hoạt bảo hành', 'Gửi yêu cầu hỗ trợ', 'Tìm đại lý gần bạn'];

R['tim'] = async () => {
  await window.SWG?.ready?.catch?.(() => {});
  const v = CS.view({ entries, suggest: SUGGEST, key: 'cavs-connect-search', row, head, esc });
  return { title: 'Tìm kiếm', html: v.html, after: v.after };
};
}
