/* CAVS Connect – bản web. Khu vực đại lý: mở khóa bằng mã, báo giá, gợi ý cấu hình, ảnh quảng cáo,
   QR cửa hàng, ấn phẩm cửa hàng, tài liệu bán hàng, preset & tài liệu, nhân viên phụ trách, đặt hàng, bảo hành điện tử.
   Không có máy chủ: dữ liệu riêng lưu trong trình duyệt của máy đang dùng (như app lưu trên điện thoại). */
'use strict';
{
const { $, esc, vnd, store, toast, D, routes: R } = C;
const ORDER_STATUS = ['Đã gửi', 'KD đã xác nhận', 'Đang giao', 'Đã nhận hàng', 'Đã hủy'];
const WAR_STATUS = ['Chưa kích hoạt', 'Đã gửi SMS', 'Đã có xác nhận'];
const two = n => String(n).padStart(2, '0');

/* ---------- mã đại lý ---------- */
const normCode = raw => { let c = String(raw).toUpperCase().replace(/[\s\-_.]/g, ''); if (c.startsWith('CAVS') && c.length > 12) c = c.slice(4); return c; };
async function sha256(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
async function checkCode(code) {
  const c = normCode(code); if (c.length < 8) return ['short'];
  for (const k of (D.keys?.keys || [])) {
    if (!k.salt || !k.hash) continue;
    if (await sha256(`${k.salt}:${c}`) === k.hash.toLowerCase()) {
      if (k.active === false) return ['revoked', k];
      if (k.exp && new Date() > new Date(new Date(k.exp).getTime() + 864e5)) return ['expired', k];
      return ['ok', k];
    }
  }
  return ['wrong'];
}
const MSG = { ok: 'Đã mở khóa khu vực đại lý', wrong: 'Mã không đúng. Kiểm tra lại hoặc liên hệ phòng kinh doanh CAVS.', revoked: 'Mã này đã bị thu hồi. Liên hệ phòng kinh doanh CAVS để được cấp mã mới.', expired: 'Mã này đã hết hạn. Liên hệ phòng kinh doanh CAVS để gia hạn.', short: 'Mã gồm 12 ký tự, dạng CAVS-XXXX-XXXX-XXXX.' };
const unlocked = () => { if (C.srv?.on()) { const d = C.srv.dealer(); return d ? { id: d.code, name: d.name, exp: d.expires_on || null } : null; } const u = store.get('dealer', null); if (!u) return null; const k = (D.keys?.keys || []).find(x => x.id === u.id); if (k && (k.active === false || (k.exp && new Date() > new Date(new Date(k.exp).getTime() + 864e5)))) return null; return u; };
C.unlocked = unlocked;
const shop = () => store.get('shop', { name: '', phone: '', zalo: '', address: '', web: '', qrTarget: 'zalo' });

/* ---------- tiền thành chữ ---------- */
function inWords(v) {
  v = Math.round(v); if (v === 0) return 'Không đồng';
  const dg = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  const three = (n, full) => {
    const h = Math.floor(n / 100), t = Math.floor(n % 100 / 10), u = n % 10, o = [];
    if (full || h > 0) o.push(dg[h] + ' trăm');
    if (t === 0) { if (u > 0 && (full || h > 0)) o.push('lẻ'); }
    else if (t === 1) o.push('mười'); else o.push(dg[t] + ' mươi');
    if (u > 0) { if (u === 1 && t > 1) o.push('mốt'); else if (u === 5 && t > 0) o.push('lăm'); else if (u === 4 && t > 1) o.push('tư'); else o.push(dg[u]); }
    return o.join(' ');
  };
  const units = ['', ' nghìn', ' triệu', ' tỷ'];
  const read = n => {
    if (n >= 1e12) { const hi = Math.floor(n / 1e9), lo = n % 1e9; return read(hi) + ' tỷ' + (lo ? ' ' + read(lo) : ''); }
    const g = []; let x = n; while (x > 0) { g.push(x % 1000); x = Math.floor(x / 1000); }
    const parts = []; for (let i = g.length - 1; i >= 0; i--) { if (!g[i]) continue; parts.push(three(g[i], i < g.length - 1) + units[i]); }
    return parts.join(' ');
  };
  const t = read(Math.abs(v)).replace(/\s+/g, ' ').trim();
  return (v < 0 ? 'Âm ' + t : t[0].toUpperCase() + t.slice(1)) + ' đồng';
}
const docNo = (prefix, list) => { const d = new Date(), day = `${d.getFullYear() % 100}${two(d.getMonth() + 1)}${two(d.getDate())}`; const n = list.filter(x => x.number.includes(day)).length + 1; return `${prefix}-${day}-${two(n)}`; };
const dec = v => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const num = v => { const n = parseFloat(String(v).replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };

/* ---------- khung trang đại lý ---------- */
function guard(fn) {
  return p => {
    if (!unlocked()) return unlockPage();
    return fn(p);
  };
}
function unlockPage() {
  return {
    title: 'Dành cho đại lý', tab: 'dai-ly',
    html: `<div style="text-align:center;padding:10px 0 4px"><img src="../assets/cavs-logo-black.png" alt="CAVS" style="height:54px"></div>
      <h2 style="text-align:center">Khu vực riêng cho đại lý CAVS</h2>
      <p class="small mut" style="text-align:center">Tạo báo giá cho khách, đặt hàng, sổ bảo hành, tài liệu bán hàng và gợi ý cấu hình.</p>
      ${C.srv?.on() && store.get('dealer', null) && !C.srv.dealer() ? '<div class="warn">Khu vực đại lý đã nối hệ thống CAVS (trạng thái đơn, máy bảo hành, thông báo). Nhập lại mã đại lý một lần để kết nối.</div>' : ''}
      <form id="unl" class="card"><label class="l" for="code" style="margin-top:0">Mã đại lý</label><input class="f" id="code" placeholder="CAVS-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false">
        <div id="umsg" class="small" style="margin:8px 0;color:var(--red)"></div><button class="btn full" id="ubtn">Mở khóa</button></form>
      <p class="small mut">Mỗi đại lý có một mã riêng do phòng kinh doanh CAVS cấp. Không chia sẻ mã cho người ngoài: mã bị lộ sẽ bị thu hồi.</p>
      <a class="btn full alt" href="${esc(D.info?.contact?.dealerSignup || 'https://cavsaudio.vn')}" target="_blank" rel="noopener">Chưa là đại lý? Đăng ký làm đại lý CAVS</a>`,
    after() {
      $('#unl').onsubmit = async e => {
        e.preventDefault(); $('#ubtn').textContent = 'Đang kiểm tra…';
        if (C.srv?.on()) {
          try {
            await C.srv.login($('#code').value.trim()); const d = await C.srv.me();
            store.set('dealer', { id: d.code, name: d.name, exp: d.expires_on || null });
            const s = shop(); if (!s.name) { s.name = d.name; store.set('shop', s); }
            $('#ubtn').textContent = 'Mở khóa'; toast(MSG.ok); C.render(); return;
          } catch (err) {
            $('#ubtn').textContent = 'Mở khóa';
            if (err.status !== 0) { C.srv.signOut(); $('#umsg').textContent = err.code === 'WRONG_CODE' ? MSG.wrong : err.message; return; }
            // mất mạng: kiểm tra mã trên máy như trước (chỉ mã có trong danh sách)
          }
        }
        const [r, k] = await checkCode($('#code').value); $('#ubtn').textContent = 'Mở khóa';
        if (r !== 'ok') { $('#umsg').textContent = MSG[r]; return; }
        store.set('dealer', { id: k.id, name: k.name, exp: k.exp || null });
        const s = shop(); if (!s.name) { s.name = k.name; store.set('shop', s); }
        toast(MSG.ok); C.render();
      };
    },
  };
}
/* Nhân viên kinh doanh phụ trách đại lý: dealer_keys.json › kd (mã ghi ở từng đại lý); chưa gán thì hiện số chung kd_chung. */
const kdOf = () => { const sd = C.srv?.dealer(); if (sd?.staff?.name) return { name: sd.staff.name, role: 'Nhân viên phụ trách', phone: sd.staff.phone || '' }; const u = unlocked(); const k = u && (D.keys?.keys || []).find(x => x.id === u.id); const st = k && k.kd && (D.keys.kd || {})[k.kd]; return st && C.tel(st.phone).length >= 9 ? st : null; };
const kdZalo = st => 'https://zalo.me/' + C.tel(st.zalo || st.phone).replace(/^\+84/, '0');
const kdCard = () => {
  const st = kdOf(), list = st ? [st] : (D.keys?.kd_chung || []).filter(h => C.tel(h.phone).length >= 9); if (!list.length) return '';
  return `<div class="card"><div class="tiny mut" style="font-weight:800;letter-spacing:.5px">${st ? 'NHÂN VIÊN PHỤ TRÁCH' : 'PHÒNG KINH DOANH CAVS'}</div>${list.map(h => `<div style="margin-top:8px"><b>${esc(h.name)}</b><br><span class="small mut">${esc([h.role, h.phone].filter(Boolean).join(' · '))}</span>
    <div class="row" style="margin-top:8px"><a class="btn sm" href="tel:${esc(C.tel(h.phone))}">Gọi</a><a class="btn sm alt" href="${esc(kdZalo(h))}" target="_blank" rel="noopener">Zalo</a></div></div>`).join('')}
    ${st ? '<div class="tiny mut" style="margin-top:8px">Đặt hàng, hỏi giá, công nợ, bảo hành: liên hệ trực tiếp nhân viên này.</div>' : ''}</div>`;
};
const soon = (icon, title, sub) => `<a class="card li" href="#dl" data-soon="${esc(title)}"><span class="ic">${icon}</span><span class="grow"><b>${title}</b> <span class="pill o">Sắp ra mắt</span><br><span class="small mut">${sub}</span></span><span class="go">›</span></a>`;
const tile = (href, icon, title, sub, badge) => `<a class="card li" href="${href}"><span class="ic">${icon}</span><span class="grow"><b>${title}</b>${badge ? ` <span class="pill o">${badge}</span>` : ''}<br><span class="small mut">${sub}</span></span><span class="go">›</span></a>`;
R['dl'] = guard(() => {
  const u = unlocked(), s = shop(), qs = store.get('quotes', []), os = store.get('orders', []), ws = store.get('warranty', []);
  const on = !!C.srv?.dealer();
  return {
    title: 'Khu vực đại lý', tab: 'dai-ly',
    html: `<div class="card" style="background:var(--navy);color:#fff;border:0"><div class="tiny" style="opacity:.8">Mã đại lý ${esc(u.id)}${u.exp ? ' · hiệu lực đến ' + C.dmy(u.exp) : ''}</div><b style="font-size:18px">${esc(s.name || u.name)}</b>
        <div><a href="#dl-shop" style="color:#fff;font-size:14px">${s.phone ? esc(s.phone) + ' · ' : ''}Sửa thông tin cửa hàng</a></div></div>
      ${on && C.srv.isStaff?.() ? `<div class="tiny mut" style="margin:-4px 2px 8px">Đăng nhập: nhân viên ${esc(C.srv.dealer().me_name || '')}</div>` : ''}
      ${kdCard()}
      ${on ? '<h3>Khách hàng</h3>' + tile('#dl-kh', '☎', 'Khách hỏi mua', 'CAVS chuyển khách gần cửa hàng: nhận trong 4 giờ') : ''}
      <h3>Bán hàng</h3>
      ${tile('#dl-bg', '₫', 'Tạo báo giá', 'Thiết bị, chiết khấu, lắp đặt, phụ kiện, chi phí khác', qs.length ? qs.length + ' báo giá' : '')}
      ${tile('#dl-gy', '✦', 'Gợi ý cấu hình', 'Theo nhu cầu và diện tích phòng')}
      ${tile('#dl-anh', '▣', 'Ảnh quảng cáo', 'Ảnh sản phẩm + thông tin, QR cửa hàng để đăng MXH')}
      ${tile('#dl-qr', '⌗', 'Mã QR cửa hàng', 'In dán tại quầy, khách quét là liên hệ')}
      ${tile('#dl-kit', '❐', 'Tài liệu bán hàng', 'Ảnh thật, mô tả, caption mẫu')}
      ${tile('#dl-file', '⇩', 'Preset & tài liệu', 'Preset vang số, catalogue, hướng dẫn, CQ')}
      ${tile('#dl-ap', '✎', 'Ấn phẩm cửa hàng', 'Ảnh bìa Facebook, poster đại lý, thiệp chúc mừng: tự điền thông tin cửa hàng')}
      <h3>Với CAVS</h3>
      ${on && C.srv.pushAvailable() && !C.srv.pushOn() ? '<button class="card li" id="pushOn" style="width:100%;text-align:left;border-color:var(--navy)"><span class="grow"><b>🔔 Bật thông báo trên máy này</b><br><span class="small mut">Báo ngay khi đơn được duyệt, đang giao, máy bảo hành sửa xong</span></span></button>' : ''}
      ${on ? tile('#dl-tb', '✉', 'Thông báo', 'Đơn hàng, bảo hành, khách hỗ trợ, tin từ CAVS', store.get('srv-unread', 0) ? store.get('srv-unread', 0) + ' mới' : '') : ''}
      ${on ? `<span id="mmTile">${tile('#dl-mm', '🎡', 'Chương trình may mắn', 'Vòng quay, phong bao may mắn: quà từ CAVS', store.get('lucky-turns', 0) ? store.get('lucky-turns', 0) + ' lượt' : '')}</span>` : ''}
      ${on ? tile('#dl-th', '🏆', 'Chương trình thưởng', 'Đạt mốc doanh số, cộng dồn sản phẩm: nhận quà từ CAVS') : ''}
      ${tile('#dl-dh', '⇢', 'Đặt hàng', on ? 'Gửi thẳng cho nhân viên phụ trách, có trạng thái' : 'Gửi đơn cho nhân viên phụ trách, chờ xác nhận', os.length ? os.length + ' đơn' : '')}
      ${on ? tile('#dl-tt', '☑', 'Trạng thái đơn hàng', 'Đã duyệt, đã xuất kho, đang giao, đã giao') : soon('☑', 'Trạng thái đơn hàng', 'Đã duyệt, đang giao, đã giao xong')}
      ${on ? tile('#dl-mbh', '⚒', 'Máy gửi bảo hành', 'Báo gửi máy qua nhà xe, theo dõi đang sửa, đã trả') : soon('⚒', 'Máy gửi bảo hành', 'Máy đang sửa, đã trả về đại lý chưa')}
      ${on ? tile('#dl-kt', '?', 'Hỏi kỹ thuật CAVS', 'Chỉnh vang, phối ghép, lỗi khi lắp: kèm ảnh, video') : ''}
      ${on ? tile('#dl-lk', '⚙', 'Đặt linh kiện', 'Chiết áp, núm, IC, củ loa thay thế') : ''}
      ${on ? tile('#dl-ht', '☏', 'Khách cần hỗ trợ', 'Khách mua tại cửa hàng gửi yêu cầu qua CAVS Connect') : ''}
      ${tile('#dl-bh', '✓', 'Bảo hành điện tử', 'Kích hoạt khi bán, sổ bảo hành khách', ws.length ? ws.length + ' máy' : '')}
      ${on && C.srv.isStaff?.() ? '' : `${on ? tile('#dl-cn', '₫', 'Công nợ', 'Số dư công nợ, quá hạn, thanh toán gần đây') : soon('₫', 'Công nợ', 'Số dư công nợ, hạn thanh toán với CAVS')}
      ${on ? tile('#dl-ls', '≡', 'Lịch sử mua hàng', 'Hàng đã lấy từ CAVS, ngày, giá trị') : soon('≡', 'Lịch sử mua hàng', 'Các đơn đã mua từ CAVS, ngày giao, giá trị')}`}
      ${on ? '<h3>Cửa hàng</h3>' + tile('#dl-ch', '⌂', 'Cửa hàng trên Tìm đại lý', 'Địa chỉ, giờ mở cửa, ảnh: CAVS duyệt rồi hiện cho khách') + (C.srv.isStaff?.() ? '' : tile('#dl-nv', '☺', 'Nhân viên cửa hàng', 'Tối đa 3 tài khoản, mỗi người một mã')) : ''}
      <div class="warn">${on ? 'Báo giá, đơn tự lập, sổ bảo hành tự lưu lên hệ thống CAVS: đổi máy, cài app hay mở trình duyệt khác vẫn còn. Trạng thái đơn, máy bảo hành, thông báo lấy từ hệ thống CAVS.' : 'Báo giá, đơn hàng, sổ bảo hành lưu trong trình duyệt của máy này. Đổi máy, xóa dữ liệu trình duyệt sẽ mất: xuất hoặc gửi những gì cần giữ.'}</div>
      <div class="row"><button class="btn alt" id="bk">Sao lưu dữ liệu</button><button class="btn alt" id="rs">Khôi phục</button><button class="btn red" id="out">Thoát khu vực đại lý</button></div>
      <input type="file" id="rsf" accept=".json,application/json" hidden>`,
    after() {
      if (on && C.srv.lucky) C.srv.lucky().then(() => { const m = $('#mmTile'); if (m) m.innerHTML = tile('#dl-mm', '🎡', 'Chương trình may mắn', 'Vòng quay, phong bao may mắn: quà từ CAVS', store.get('lucky-turns', 0) ? store.get('lucky-turns', 0) + ' lượt' : ''); }, () => {});
      const pb = $('#pushOn'); if (pb) pb.onclick = async () => { try { await C.srv.enablePush(); toast('Đã bật thông báo'); C.render(); } catch (e) { toast(e.message); } };
      if (on) {   // cập nhật NV phụ trách, số thông báo; mã bị khóa / hết hạn thì thoát
        const before = JSON.stringify([store.get('srv-dealer', null), store.get('srv-unread', 0)]);
        C.srv.sync?.();
        Promise.all([C.srv.me(), C.srv.unread()]).then(() => { if (JSON.stringify([store.get('srv-dealer', null), store.get('srv-unread', 0)]) !== before && location.hash === '#dl') C.render(); },
          e => { if (e.status === 401 || e.status === 403) { C.srv.signOut(); store.set('dealer', null); toast(e.message); C.render(); } });
      }
      document.querySelectorAll('[data-soon]').forEach(el => el.onclick = e => { e.preventDefault(); C.modal(`<h3 style="margin-top:0">${esc(el.dataset.soon)}</h3><p class="small">Tính năng sắp ra mắt: số liệu sẽ lấy trực tiếp từ hệ thống của CAVS và cập nhật tự động. Hiện tại vui lòng liên hệ nhân viên phụ trách.</p><button class="btn full" data-close>Đã hiểu</button>`); });
      $('#out').onclick = () => C.modal(`<h3 style="margin-top:0">Thoát khu vực đại lý?</h3><p class="small">Lần sau cần nhập lại mã. Báo giá, đơn, sổ bảo hành vẫn giữ trên máy.</p><div class="row"><button class="btn alt" data-close>Hủy</button><button class="btn" id="okOut">Thoát</button></div>`) || ($('#okOut').onclick = () => { store.set('dealer', null); C.srv?.signOut(); C.closeModal(); C.go('dai-ly'); });
      $('#bk').onclick = () => { const data = { shop: shop(), quotes: store.get('quotes', []), orders: store.get('orders', []), warranty: store.get('warranty', []), at: new Date().toISOString() }; C.download(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), `CAVS-dai-ly-sao-luu-${C.isoDay(new Date())}.json`); };
      $('#rs').onclick = () => $('#rsf').click();
      $('#rsf').onchange = async e => { try { const d = JSON.parse(await e.target.files[0].text()); for (const k of ['shop', 'quotes', 'orders', 'warranty']) if (d[k]) store.set(k, d[k]); toast('Đã khôi phục dữ liệu'); C.render(); } catch (_) { toast('File sao lưu không đúng'); } };
    },
  };
});
R['dl-shop'] = guard(() => {
  const s = shop();
  const f = (k, l, ph = '', type = 'text') => `<label class="l" for="sh-${k}">${l}</label><input class="f" id="sh-${k}" type="${type}" value="${esc(s[k] || '')}" placeholder="${esc(ph)}">`;
  return {
    title: 'Thông tin cửa hàng', tab: 'dai-ly',
    html: `<p class="small mut">In trên báo giá, phiếu bảo hành, ảnh quảng cáo và mã QR cửa hàng.</p>
      <form id="shf" class="card">${f('name', 'Tên cửa hàng')}${f('phone', 'Số điện thoại', '', 'tel')}${f('zalo', 'Số Zalo', 'Để trống = dùng số điện thoại', 'tel')}${f('address', 'Địa chỉ')}${f('web', 'Trang web / Facebook cửa hàng', 'https://…', 'url')}
      <label class="l" for="sh-qr">Mã QR cửa hàng dẫn tới</label><select class="f" id="sh-qr"><option value="zalo">Zalo</option><option value="phone">Gọi điện</option><option value="web">Trang web / Facebook</option></select>
      <button class="btn full" style="margin-top:14px">Lưu</button></form>`,
    after() {
      $('#sh-qr').value = s.qrTarget || 'zalo';
      $('#shf').onsubmit = e => { e.preventDefault(); const n = {}; for (const k of ['name', 'phone', 'zalo', 'address', 'web']) n[k] = $('#sh-' + k).value.trim(); n.qrTarget = $('#sh-qr').value; store.set('shop', n); toast('Đã lưu thông tin cửa hàng'); history.back(); };
    },
  };
});
const needShop = what => { const s = shop(); return s.name && s.phone ? '' : `<a class="warn" href="#dl-shop" style="display:block;text-decoration:none;color:inherit">Chưa đủ thông tin cửa hàng để ${what}. Bấm để điền.</a>`; };

/* ---------- chọn sản phẩm ---------- */
function pickProduct(cb, filter) {
  const list = s => D.products.filter(p => (!filter || filter(p)) && (!s || p.name.toLowerCase().includes(s.toLowerCase()))).slice(0, 60)
    .map(p => `<button class="card li" data-id="${esc(p.id)}" style="margin-bottom:6px"><img src="${esc(C.thumb(p))}" alt="" style="width:48px;height:48px;object-fit:contain"><span class="grow small"><b>${esc(p.name)}</b><br>${C.money(p.price)}</span></button>`).join('') || '<p class="mut small">Không có sản phẩm phù hợp.</p>';
  C.modal(`<div class="row" style="margin-bottom:10px"><b class="grow">Chọn từ danh mục</b><button class="xbtn" data-close>×</button></div><input class="search" id="pps" type="search" placeholder="Tìm model…" autocomplete="off"><div id="ppl">${list('')}</div>`);
  $('#pps').oninput = e => $('#ppl').innerHTML = list(e.target.value);
  $('#ppl').onclick = e => { const b = e.target.closest('[data-id]'); if (b) { C.closeModal(); cb(C.prodById(b.dataset.id)); } };
  setTimeout(() => $('#pps')?.focus(), 50);
}

/* ---------- Báo giá ----------
   Nhiều phương án (tối đa 3): q.options[{name, items, accessories, discountKind, discountValue}], q.sel đang sửa, q.recommended khuyên dùng.
   Trường ngoài (items, accessories, discount…) là phương án đang sửa, để màn soạn cũ dùng nguyên. Công lắp, chi phí khác dùng chung. */
const OPT_KEYS = ['items', 'accessories', 'discountKind', 'discountValue'];
const OPT_NAMES = ['Tiết kiệm', 'Tiêu chuẩn', 'Cao cấp'];
const cloneOpt = o => JSON.parse(JSON.stringify({ name: o.name || '', items: o.items || [], accessories: o.accessories || [], discountKind: o.discountKind || 'percent', discountValue: o.discountValue || 0 }));
const normQ = q => {
  if (!Array.isArray(q.options) || !q.options.length) q.options = [cloneOpt(q)];
  if (!(q.sel >= 0 && q.sel < q.options.length)) q.sel = 0;
  if (q.recommended == null) q.recommended = -1;
  Object.assign(q, cloneOpt(q.options[q.sel]), { name: undefined });
  delete q.name;
  return q;
};
const keepOpt = q => { if (Array.isArray(q.options) && q.options[q.sel]) { const n = q.options[q.sel].name; q.options[q.sel] = Object.assign(cloneOpt(q), { name: n }); } };
const optName = (q, i) => q.options?.[i]?.name || (q.options?.length > 1 ? 'Phương án ' + (i + 1) : '');
const qTotalsOf = (q, i) => qTotals(Object.assign({}, q, cloneOpt(q.options[i])));
const qTotals = q => {
  const eq = q.items.reduce((s, l) => s + Math.round(l.qty * l.price), 0);
  let disc = 0; if (q.discountValue > 0) disc = q.discountKind === 'amount' ? Math.round(q.discountValue) : Math.round(eq * Math.min(100, q.discountValue) / 100); disc = Math.min(disc, eq);
  const acc = q.accessories.reduce((s, l) => s + Math.round(l.qty * l.price), 0), oth = q.others.reduce((s, f) => s + (f.amount || 0), 0);
  return { eq, disc, acc, oth, total: eq - disc + acc + (q.install.amount || 0) + oth };
};
const discLabel = q => q.discountKind === 'percent' ? `Chiết khấu ${String(q.discountValue).replace('.', ',')}% trên thiết bị` : 'Chiết khấu trên thiết bị';
function quoteText(q) {
  const t = qTotals(q), s = shop(); const b = [`BÁO GIÁ ${q.number} – ${s.name}`];
  if (q.customer) b.push(`Khách hàng: ${q.customer}${q.customerPhone ? ' · ' + q.customerPhone : ''}`);
  b.push(`Ngày: ${C.dmy(q.created)} · hiệu lực ${q.validDays} ngày`);
  if (q.room) b.push(q.room);
  if (q.options?.length > 1) { keepOpt(q); q.options.forEach((o, i) => { const t2 = qTotalsOf(q, i); b.push('', `▶ ${optName(q, i).toUpperCase()}${i === q.recommended ? ' (khuyên dùng)' : ''}`); [...o.items, ...o.accessories].forEach(l => b.push(`• ${l.name} × ${l.qty} = ${vnd(l.qty * l.price)}đ`)); if (t2.disc) b.push(`Chiết khấu: -${vnd(t2.disc)}đ`); b.push(`Tổng ${optName(q, i)}: ${vnd(t2.total)}đ`); }); if (q.install.amount) b.push(`${q.install.name}: ${vnd(q.install.amount)}đ (đã cộng vào tổng)`); if (q.shareUrl) b.push('Xem và đồng ý báo giá: ' + q.shareUrl); if (s.phone) b.push(`Liên hệ: ${s.phone}`); return b.join('\n'); }
  q.items.forEach((l, i) => b.push(`${i + 1}. ${l.name} × ${l.qty} = ${vnd(l.qty * l.price)}đ`));
  if (t.disc) b.push(`${discLabel(q)}: -${vnd(t.disc)}đ`);
  q.accessories.forEach(l => b.push(`${l.name} × ${l.qty} = ${vnd(l.qty * l.price)}đ`));
  if (q.install.amount) b.push(`${q.install.name}: ${vnd(q.install.amount)}đ`);
  q.others.forEach(f => f.amount && b.push(`${f.name}: ${vnd(f.amount)}đ`));
  b.push(`TỔNG CỘNG: ${vnd(t.total)}đ (${inWords(t.total)})`);
  if (q.vatNote) b.push(q.vatNote); if (q.note) b.push(`Ghi chú: ${q.note}`);
  if (s.phone) b.push(`Liên hệ: ${s.phone}`);
  return b.join('\n');
}
function quotePaper(q) {
  const t = qTotals(q), s = shop(); let i = 0;
  const rows = ls => ls.map(l => `<tr><td>${++i}</td><td>${esc(l.name)}${l.note ? `<br><small>${esc(l.note)}</small>` : ''}</td><td class="r">${String(l.qty).replace('.', ',')} ${esc(l.unit || 'cái')}</td><td class="r">${vnd(l.price)}</td><td class="r">${vnd(l.qty * l.price)}</td></tr>`).join('');
  return `<div class="paper"><table style="border:0;margin:0"><tr><td style="border:0;padding:0"><img src="../assets/cavs-logo-black.png" style="height:44px" alt="CAVS"></td><td style="border:0;text-align:right;padding:0"><b style="font-size:16px">${esc(s.name)}</b><br>${esc(s.address)}<br>${esc(s.phone)}</td></tr></table>
    <h1 style="text-align:center;font-size:24px;margin:16px 0 4px">BÁO GIÁ</h1>${q.options?.length > 1 ? `<p style="text-align:center;margin:0;font-weight:700">Phương án ${esc(optName(q, q.sel))}${q.recommended === q.sel ? ' (khuyên dùng)' : ''}</p>` : ''}<p style="text-align:center;margin:0">Số ${esc(q.number)} · Ngày ${C.dmy(q.created)} · Hiệu lực đến ${C.dmy(new Date(q.created).getTime() + q.validDays * 864e5)}</p>
    <p><b>Khách hàng:</b> ${esc(q.customer || '…')}${q.customerPhone ? ' · ' + esc(q.customerPhone) : ''}<br><b>Địa chỉ lắp đặt:</b> ${esc(q.customerAddress || '…')}${q.room ? '<br>' + esc(q.room) : ''}</p>
    <table><tr><th>STT</th><th>Thiết bị</th><th class="r">SL</th><th class="r">Đơn giá</th><th class="r">Thành tiền</th></tr>${rows(q.items)}
    <tr><td colspan="4" class="r"><b>Tiền thiết bị</b></td><td class="r"><b>${vnd(t.eq)}</b></td></tr>
    ${t.disc ? `<tr><td colspan="4" class="r">${esc(discLabel(q))}</td><td class="r">-${vnd(t.disc)}</td></tr>` : ''}
    ${q.accessories.length ? `<tr><th colspan="5">Phụ kiện</th></tr>${rows(q.accessories)}` : ''}
    ${q.install.amount ? `<tr><td colspan="4" class="r">${esc(q.install.name)}</td><td class="r">${vnd(q.install.amount)}</td></tr>` : ''}
    ${q.others.filter(f => f.amount).map(f => `<tr><td colspan="4" class="r">${esc(f.name)}</td><td class="r">${vnd(f.amount)}</td></tr>`).join('')}
    <tr><td colspan="4" class="r"><b style="font-size:15px">TỔNG CỘNG</b></td><td class="r"><b style="font-size:15px">${vnd(t.total)}</b></td></tr></table>
    <p><i>(${esc(inWords(t.total))})</i></p>${q.vatNote ? `<p>${esc(q.vatNote)}</p>` : ''}${q.note ? `<p><b>Ghi chú:</b> ${esc(q.note)}</p>` : ''}
    ${q.diagramData ? `<p><b>Sơ đồ bố trí</b><br><img src="${q.diagramData}" alt="" style="max-width:100%;max-height:420px"></p>` : ''}
    <p style="font-size:12px;color:#555">Thiết bị chính hãng CAVS Professional Audio, bảo hành theo chính sách CAVS, tra cứu tại baohanh.nhathoang.vn.</p>
    <table style="border:0;margin-top:30px"><tr><td style="border:0;text-align:center">Khách hàng</td><td style="border:0;text-align:center">${esc(s.name || 'Cửa hàng')}</td></tr></table></div>`;
}
const newQuote = items => { const qs = store.get('quotes', []); return normQ({ number: docNo('BG', qs), created: new Date().toISOString(), customer: '', customerPhone: '', customerAddress: '', items: items || [], accessories: [], install: { name: 'Công lắp đặt', amount: 0 }, others: [], discountKind: 'percent', discountValue: 0, validDays: 15, vatNote: 'Giá chưa gồm VAT', note: '', room: '' }); };
const saveQuote = q => { keepOpt(q); q.updated = Date.now(); const qs = store.get('quotes', []); const i = qs.findIndex(x => x.number === q.number); if (i >= 0) qs[i] = q; else qs.unshift(q); store.set('quotes', qs); };
C.newQuoteWith = items => { const q = newQuote(items); saveQuote(q); C.go('dl-bg-' + q.number); };
/* Từ Cấu hình dàn karaoke: báo giá đủ các phương án, đánh dấu phương án đang chọn là khuyên dùng */
C.newQuoteOptions = (opts, rec, room) => {
  const q = newQuote([]); q.options = opts.slice(0, 3).map(o => cloneOpt(o)); q.recommended = rec; q.sel = rec >= 0 && rec < q.options.length ? rec : 0; q.room = room || '';
  normQ(q); saveQuote(q); C.go('dl-bg-' + q.number);
};
/* Đặt hàng CAVS theo phương án đang xem / đặt lại đơn cũ: mở đơn mới điền sẵn hàng */
C.orderWith = (lines, note, source) => {
  const s = shop(); const o = { number: docNo('DH', store.get('orders', [])), created: new Date().toISOString(), lines, receiver: s.name, phone: s.phone, address: s.address, wantDate: '', note: note || '', status: 'Đã gửi', draft: true, source };
  const os = store.get('orders', []); os.unshift(o); store.set('orders', os); C.go('dl-dh-' + o.number);
};
C.reorder = d => C.orderWith(d.lines.filter(l => l.qty > 0).map(l => ({ name: l.name, qty: Math.max(1, Math.round(l.qty)) })), 'Đặt lại theo đơn ' + d.code, 'reorder');
R['dl-bg'] = guard(() => {
  const qs = store.get('quotes', []);
  return {
    title: 'Báo giá', tab: 'dai-ly',
    html: `${needShop('in báo giá')}<button class="btn full" id="nq">+ Tạo báo giá mới</button><h3>Đã lưu</h3>
      ${qs.map(q => { normQ(q); const n = q.options.length; const tot = n > 1 ? 'từ ' + vnd(Math.min(...q.options.map((_, i) => qTotalsOf(q, i).total))) : vnd(qTotals(q).total);
        return `<a class="card li" href="#dl-bg-${esc(q.number)}"><span class="grow"><b>${esc(q.customer || 'Khách lẻ')}</b><br><span class="small mut">${esc(q.number)} · ${C.dmy(q.created)} · ${n > 1 ? n + ' phương án' : q.items.length + ' thiết bị'}</span>${q.accepted ? `<br><b class="small" style="color:#1f6b3f">Khách đã đồng ý: ${esc(q.accepted)}</b>` : q.shareUrl ? '<br><span class="tiny mut">Đã gửi link cho khách</span>' : ''}</span><b style="color:var(--navy);white-space:nowrap">${tot}đ</b></a>`; }).join('') || '<p class="mut small">Chưa có báo giá nào.</p>'}`,
    after() { $('#nq').onclick = () => C.newQuoteWith([]); C.srv?.refreshShares?.().then(ch => { if (ch && location.hash === '#dl-bg') C.render(); }); },
  };
});
R['dl-bg-'] = guard(numb => {
  const q = store.get('quotes', []).find(x => x.number === numb); if (!q) return { title: 'Báo giá', html: '<div class="load">Không thấy báo giá.</div>' };
  normQ(q);
  const multi = q.options.length > 1;
  const optBar = () => `<div class="chips" style="flex-wrap:wrap">${multi ? q.options.map((o, i) => `<button class="chip ${i === q.sel ? 'on' : ''}" data-opt="${i}">${i === q.recommended ? '★ ' : ''}${esc(optName(q, i))} · ${vnd(qTotalsOf(q, i).total)}</button>`).join('') : ''}${q.options.length < 3 ? `<button class="chip" id="addOpt">+ ${multi ? 'Phương án' : 'Thêm phương án để khách so sánh'}</button>` : ''}</div>
    ${multi ? `<div class="row" style="margin-top:6px"><span class="tiny mut grow">Đang sửa: <b>${esc(optName(q, q.sel))}</b></span><button class="btn sm alt" id="renOpt">Đổi tên</button><button class="btn sm alt" id="recOpt">${q.recommended === q.sel ? 'Bỏ khuyên dùng' : '★ Khuyên dùng'}</button><button class="btn sm alt" id="delOpt">Xóa</button></div>` : ''}`;
  const kit = D.kit || {};
  const lineRow = (l, i, kind) => `<div class="line"><input class="f" data-k="${kind}" data-i="${i}" data-f="name" value="${esc(l.name)}" placeholder="Tên thiết bị"><input class="f" data-k="${kind}" data-i="${i}" data-f="qty" inputmode="decimal" value="${l.qty}" aria-label="Số lượng"><input class="f" data-k="${kind}" data-i="${i}" data-f="price" inputmode="numeric" value="${l.price ? vnd(l.price) : ''}" placeholder="Đơn giá" aria-label="Đơn giá"><button class="xbtn" data-del="${kind}" data-i="${i}" aria-label="Xóa dòng">×</button></div>`;
  const drawSum = () => {
    const t = qTotals(q);
    $('#qSum').innerHTML = `<div class="tot"><span>Tiền thiết bị</span><b>${vnd(t.eq)}đ</b></div>${t.disc ? `<div class="tot"><span>${esc(discLabel(q))}</span><b>-${vnd(t.disc)}đ</b></div>` : ''}<div class="tot"><span>Tiền phụ kiện</span><b>${vnd(t.acc)}đ</b></div><div class="tot"><span>${esc(q.install.name)}</span><b>${vnd(q.install.amount)}đ</b></div><div class="tot"><span>Chi phí khác</span><b>${vnd(t.oth)}đ</b></div><div class="tot big"><span>TỔNG CỘNG</span><span>${vnd(t.total)}đ</span></div><div class="small mut">(${esc(inWords(t.total))})</div>`;
    if (q.options?.length > 1) { keepOpt(q); document.querySelectorAll('[data-opt]').forEach(b => { const i = +b.dataset.opt; b.textContent = `${i === q.recommended ? '★ ' : ''}${optName(q, i)} · ${vnd(qTotalsOf(q, i).total)}`; }); }
  };
  const draw = () => {
    const t = qTotals(q);
    $('#qItems').innerHTML = q.items.map((l, i) => lineRow(l, i, 'items')).join('') || '<p class="mut small">Chưa có thiết bị.</p>';
    $('#qAcc').innerHTML = q.accessories.map((l, i) => lineRow(l, i, 'accessories')).join('');
    $('#qOth').innerHTML = q.others.map((f, i) => `<div class="line" style="grid-template-columns:minmax(0,1fr) 130px 34px"><input class="f" data-k="others" data-i="${i}" data-f="fname" value="${esc(f.name)}"><input class="f" data-k="others" data-i="${i}" data-f="amount" inputmode="numeric" value="${f.amount ? vnd(f.amount) : ''}" placeholder="Số tiền"><button class="xbtn" data-del="others" data-i="${i}">×</button></div>`).join('');
    $('#qSum').innerHTML = `<div class="tot"><span>Tiền thiết bị</span><b>${vnd(t.eq)}đ</b></div>${t.disc ? `<div class="tot"><span>${esc(discLabel(q))}</span><b>-${vnd(t.disc)}đ</b></div>` : ''}<div class="tot"><span>Tiền phụ kiện</span><b>${vnd(t.acc)}đ</b></div><div class="tot"><span>${esc(q.install.name)}</span><b>${vnd(q.install.amount)}đ</b></div><div class="tot"><span>Chi phí khác</span><b>${vnd(t.oth)}đ</b></div><div class="tot big"><span>TỔNG CỘNG</span><span>${vnd(t.total)}đ</span></div><div class="small mut">(${esc(inWords(t.total))})</div>`;
  };
  const save = () => { saveQuote(q); };
  return {
    title: 'Báo giá ' + q.number, tab: 'dai-ly',
    html: `${needShop('in báo giá')}<div class="card"><b>Khách hàng</b><label class="l" for="qc">Tên khách hàng</label><input class="f" id="qc" value="${esc(q.customer)}">
        <div class="g2"><div><label class="l" for="qp">Số điện thoại</label><input class="f" id="qp" inputmode="tel" value="${esc(q.customerPhone)}"></div><div><label class="l" for="qv">Hiệu lực (ngày)</label><input class="f" id="qv" type="number" value="${q.validDays}"></div></div>
        <label class="l" for="qa">Địa chỉ lắp đặt</label><input class="f" id="qa" value="${esc(q.customerAddress)}">
        <label class="l" for="qr">Phòng, nhu cầu (không bắt buộc)</label><input class="f" id="qr" value="${esc(q.room || '')}" placeholder="VD: Phòng 5×4 m, karaoke gia đình"></div>
      <div class="card"><b>Phương án</b><div style="margin-top:8px">${optBar()}</div></div>
      <div class="card"><div class="row"><b class="grow">Thiết bị${multi ? ' · ' + esc(optName(q, q.sel)) : ''}</b><button class="btn sm" id="addP">+ Chọn từ danh mục</button><button class="btn sm alt" id="addL">+ Thiết bị khác</button></div>
        <div class="tiny mut" style="margin:8px 0 4px">Tên thiết bị · số lượng · đơn giá (đ)</div><div id="qItems"></div>
        <label class="l">Chiết khấu cho khách</label><div class="row"><select class="f" id="dk" style="width:auto"><option value="percent">%</option><option value="amount">Số tiền</option></select><input class="f grow" id="dv" inputmode="decimal" value="${q.discountValue || ''}" placeholder="0"></div></div>
      <div class="card"><b>Phụ kiện</b><div id="qAcc" style="margin-top:8px"></div><div class="chips" style="flex-wrap:wrap">${(kit.accessories || []).map(a => `<button class="chip" data-acc="${esc(a)}">+ ${esc(a)}</button>`).join('')}</div></div>
      <div class="card"><b>Công lắp đặt</b><input class="f" id="qi" inputmode="numeric" style="margin-top:8px" value="${q.install.amount ? vnd(q.install.amount) : ''}" placeholder="0">
        <b style="display:block;margin-top:12px">Chi phí khác</b><div id="qOth" style="margin-top:8px"></div><div class="chips" style="flex-wrap:wrap">${[...(kit.fees || []), 'Khoản khác'].map(a => `<button class="chip" data-fee="${esc(a)}">+ ${esc(a)}</button>`).join('')}</div></div>
      <div class="card"><b>Điều khoản</b><select class="f" id="vat" style="margin-top:8px"><option>Giá chưa gồm VAT</option><option>Giá đã gồm VAT</option><option value="">Không ghi VAT</option></select>
        <label class="l" for="qn">Ghi chú</label><textarea class="f" id="qn">${esc(q.note)}</textarea></div>
      <div class="card"><b>Sơ đồ bố trí loa</b><p class="tiny mut" style="margin:6px 0">Chụp màn hình sơ đồ trong <a href="../sim/">Mô phỏng 3D</a> rồi chọn ảnh: in kèm báo giá, hiện trên link gửi khách.</p>
        ${q.diagramData ? `<img src="${q.diagramData}" alt="Sơ đồ" style="width:100%;max-height:220px;object-fit:contain;border-radius:8px;background:#f2f5fa">` : ''}
        <div class="row"><button class="btn sm alt" id="dgPick">${q.diagramData ? 'Đổi ảnh' : 'Chọn ảnh sơ đồ'}</button>${q.diagramData ? '<button class="btn sm alt" id="dgDel">Bỏ sơ đồ</button>' : ''}</div><input type="file" id="dgFile" accept="image/*" hidden></div>
      <div class="card"><b>Tóm tắt${multi ? ' · ' + esc(optName(q, q.sel)) : ''}</b><div id="qSum" style="margin-top:6px"></div></div>
      ${q.accepted ? `<div class="warn" style="border-color:#1f6b3f;color:#1f6b3f"><b>Khách đã bấm Đồng ý: ${esc(q.accepted)}</b></div>` : ''}
      ${C.srv?.dealer() ? `<div class="g2" style="margin-bottom:8px"><button class="btn org" id="qlink">${q.shareUrl ? 'Gửi lại link cho khách' : 'Gửi link cho khách'}</button><button class="btn alt" id="qord">Đặt hàng CAVS</button></div>` : ''}
      <div class="row"><button class="btn" id="pr">In / lưu PDF</button><button class="btn alt" id="sh">Gửi khách</button><button class="btn alt" id="cp">Copy nội dung</button><button class="btn red" id="dq">Xóa</button></div>`,
    after() {
      $('#dk').value = q.discountKind; $('#vat').value = q.vatNote;
      draw();
      const bind = (id, fn) => $(id).addEventListener('input', e => { fn(e.target.value); save(); draw(); });
      bind('#qc', v => q.customer = v); bind('#qp', v => q.customerPhone = v); bind('#qa', v => q.customerAddress = v); bind('#qv', v => q.validDays = Math.max(1, parseInt(v) || 15));
      bind('#dv', v => q.discountValue = dec(v)); $('#dk').onchange = e => { q.discountKind = e.target.value; save(); draw(); };
      bind('#qi', v => q.install.amount = Math.round(num(v))); $('#vat').onchange = e => { q.vatNote = e.target.value; save(); };
      bind('#qn', v => q.note = v); bind('#qr', v => q.room = v);
      const pickOpt = i => { keepOpt(q); q.sel = i; normQ(q); saveQuote(q); C.render(); };
      document.querySelectorAll('[data-opt]').forEach(b => b.onclick = () => pickOpt(+b.dataset.opt));
      const ao = $('#addOpt'); if (ao) ao.onclick = () => {
        const copy = confirm('Chép phương án đang xem sang phương án mới?\nOK = chép · Hủy = phương án trống');
        keepOpt(q); if (q.options.length === 1 && !q.options[0].name) q.options[0].name = OPT_NAMES[0];
        const n = cloneOpt(copy ? q.options[q.sel] : {}); n.name = OPT_NAMES[Math.min(q.options.length, 2)]; q.options.push(n); pickOpt(q.options.length - 1);
      };
      const ro = $('#renOpt'); if (ro) ro.onclick = () => { const n = prompt('Tên phương án', optName(q, q.sel)); if (n && n.trim()) { keepOpt(q); q.options[q.sel].name = n.trim().slice(0, 60); saveQuote(q); C.render(); } };
      const rc = $('#recOpt'); if (rc) rc.onclick = () => { q.recommended = q.recommended === q.sel ? -1 : q.sel; saveQuote(q); C.render(); };
      const dd = $('#delOpt'); if (dd) dd.onclick = () => { if (!confirm(`Xóa phương án ${optName(q, q.sel)}?`)) return; const i = q.sel; q.options.splice(i, 1); if (q.recommended === i) q.recommended = -1; else if (q.recommended > i) q.recommended--; if (q.options.length === 1 && q.options[0].name === OPT_NAMES[0]) q.options[0].name = ''; q.sel = 0; normQ(q); saveQuote(q); C.render(); };
      $('#dgPick').onclick = () => $('#dgFile').click();
      $('#dgFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const img = await createImageBitmap(f); const k = Math.min(1, 1400 / Math.max(img.width, img.height)); const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); q.diagramData = cv.toDataURL('image/jpeg', 0.82); saveQuote(q); C.render(); } catch (_) { toast('Không đọc được ảnh'); } };
      const dgd = $('#dgDel'); if (dgd) dgd.onclick = () => { delete q.diagramData; saveQuote(q); C.render(); };
      const ql = $('#qlink'); if (ql) ql.onclick = async () => { ql.disabled = true; try { const url = await C.srv.shareQuote(q, shop()); saveQuote(q); C.share(`Báo giá ${q.number}${q.customer ? ' gửi ' + q.customer : ''}: ${url}\nAnh/chị xem và bấm "Đồng ý" phương án chọn ngay trên trang.`, null, 'Báo giá ' + q.number); C.render(); } catch (e) { toast(e.message); ql.disabled = false; } };
      const qo = $('#qord'); if (qo) qo.onclick = () => { keepOpt(q); const lines = q.items.filter(l => l.name && l.qty > 0).map(l => ({ name: l.name, qty: Math.max(1, Math.ceil(l.qty)) })); if (!lines.length) return toast('Phương án này chưa có thiết bị'); C.orderWith(lines, `Theo báo giá ${q.number}${multi ? ' (' + optName(q, q.sel) + ')' : ''}${q.customer ? ' – khách ' + q.customer : ''}`, 'quote'); };
      // Sửa một ô: chỉ tính lại tổng, không vẽ lại các dòng (giữ con trỏ ở ô kế tiếp đang bấm)
      $('#main').addEventListener('change', e => { const t = e.target; if (!t.dataset.k) return; const o = q[t.dataset.k][+t.dataset.i]; const f = t.dataset.f; o[f === 'fname' ? 'name' : f] = (f === 'name' || f === 'fname') ? t.value : f === 'qty' ? (dec(t.value) || 1) : Math.round(num(t.value)); if (f === 'price' || f === 'amount') t.value = o[f] ? vnd(o[f]) : ''; save(); drawSum(); });
      $('#main').addEventListener('click', e => {
        const d = e.target.closest('[data-del]'); if (d) { q[d.dataset.del].splice(+d.dataset.i, 1); save(); draw(); return; }
        const a = e.target.closest('[data-acc]'); if (a) { q.accessories.push({ name: a.dataset.acc, qty: 1, price: 0, unit: 'bộ', note: '' }); save(); draw(); return; }
        const f = e.target.closest('[data-fee]'); if (f) { q.others.push({ name: f.dataset.fee, amount: 0 }); save(); draw(); }
      });
      $('#addP').onclick = () => pickProduct(p => { q.items.push({ name: p.name, qty: 1, price: p.price || 0, unit: 'cái', note: '', pid: p.id }); save(); draw(); });
      $('#addL').onclick = () => { q.items.push({ name: '', qty: 1, price: 0, unit: 'cái', note: '' }); save(); draw(); };
      $('#pr').onclick = () => C.print(quotePaper(q));
      $('#sh').onclick = () => C.share(quoteText(q), null, 'Báo giá ' + q.number);
      $('#cp').onclick = () => C.copy(quoteText(q), 'Đã copy nội dung báo giá');
      $('#dq').onclick = () => { store.set('quotes', store.get('quotes', []).filter(x => x.number !== q.number)); history.back(); };
    },
  };
});

/* ---------- Gợi ý cấu hình ---------- */
const guideMatch = (it, p) => {
  const n = p.name.toLowerCase();
  if (it.picks?.length) return it.picks.some(x => C.norm(p.name).includes(C.norm(x)));
  const inG = !it.groups?.length || p.cats.some(c => it.groups.includes(c));
  const hasN = !it.nameHas?.length || it.nameHas.some(x => n.includes(x.toLowerCase()));
  return inG && hasN && (it.groups?.length || it.nameHas?.length);
};
let gNeed = 0, gArea = 20;
R['dl-gy'] = guard(() => {
  const G = D.room; if (!G) return { title: 'Gợi ý cấu hình', html: '<div class="load">Không tải được dữ liệu gợi ý.</div>' };
  const chosen = {};
  const draw = () => {
    const need = G.needs[gNeed]; const tier = need.tiers.find(t => gArea <= (t.maxArea ?? Infinity)) || need.tiers[need.tiers.length - 1];
    $('#gt').innerHTML = `<h3>${esc(tier.title)}</h3>` + tier.items.map((it, i) => {
      const opts = D.products.filter(p => guideMatch(it, p));
      return `<div class="card"><div class="row"><b class="grow">${esc(it.role)}${it.optional ? ' <span class="pill">tùy chọn</span>' : ''}</b><span class="mut">× ${it.qty}</span></div><div class="small mut">${esc(it.spec)}</div>
        <select class="f" data-g="${i}" style="margin-top:8px"><option value="">Chọn model CAVS…</option>${opts.map(p => `<option value="${esc(p.id)}" ${chosen[i] === p.id ? 'selected' : ''}>${esc(p.name)} – ${C.money(p.price)}</option>`).join('')}</select></div>`;
    }).join('') + (tier.notes?.length ? `<div class="warn">${tier.notes.map(esc).join('<br>')}</div>` : '');
    const n = Object.values(chosen).filter(Boolean).length;
    $('#gq').textContent = n ? `Tạo báo giá (${n} mục)` : 'Chọn model để tạo báo giá'; $('#gq').disabled = !n;
    $('#gq').onclick = () => { const items = tier.items.map((it, i) => chosen[i] && C.prodById(chosen[i])).map((p, i) => p && { name: p.name, qty: tier.items[i].qty, price: p.price || 0, unit: 'cái', note: '', pid: p.id }).filter(Boolean); C.newQuoteWith(items); };
    $('#gt').onchange = e => { const s = e.target.closest('[data-g]'); if (s) { chosen[s.dataset.g] = s.value; draw(); } };
  };
  return {
    title: 'Gợi ý cấu hình', tab: 'dai-ly',
    html: `<p class="small mut">${esc(G.intro)}</p><b>Nhu cầu</b><div class="chips" id="gn" style="flex-wrap:wrap;margin-top:6px">${G.needs.map((n, i) => `<button class="chip ${i === gNeed ? 'on' : ''}" data-n="${i}">${esc(n.label)}</button>`).join('')}</div>
      <div class="card"><label class="l" style="margin-top:0" for="ga">Diện tích phòng / khu vực nghe: <b id="gav">${gArea}</b> m²</label><input id="ga" type="range" min="8" max="1000" step="1" value="${gArea}" style="width:100%">
        <div class="g2"><div><label class="l" for="gl">Dài (m)</label><input class="f" id="gl" inputmode="decimal"></div><div><label class="l" for="gw">Rộng (m)</label><input class="f" id="gw" inputmode="decimal"></div></div>
        <p class="tiny mut">Dài × rộng. Trần cao trên 3,5 m hoặc phòng nhiều kính nên chọn bậc lớn hơn.</p></div>
      <div id="gt"></div><button class="btn full" id="gq" disabled>Chọn model để tạo báo giá</button>
      <a class="btn full alt" href="../sim/" style="margin-top:10px">Kiểm tra độ phủ bằng Mô phỏng 3D</a>
      <div class="card" style="margin-top:12px"><b>Nguyên tắc chung</b><ul class="small" style="padding-left:20px">${G.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>`,
    after() {
      draw();
      $('#gn').onclick = e => { const b = e.target.closest('[data-n]'); if (!b) return; gNeed = +b.dataset.n; for (const k in chosen) delete chosen[k]; document.querySelectorAll('#gn .chip').forEach(c => c.classList.toggle('on', c === b)); draw(); };
      $('#ga').oninput = e => { gArea = +e.target.value; $('#gav').textContent = gArea; draw(); };
      const ar = () => { const l = num($('#gl').value), w = num($('#gw').value); if (l > 0 && w > 0) { gArea = Math.round(l * w); $('#ga').value = gArea; $('#gav').textContent = gArea; draw(); } };
      $('#gl').oninput = ar; $('#gw').oninput = ar;
    },
  };
});

/* ---------- QR cửa hàng ---------- */
const shopQrText = s => { const t = s.qrTarget || 'zalo'; if (t === 'web' && s.web) return s.web; if (t === 'phone' && s.phone) return 'tel:' + C.tel(s.phone); const z = C.tel(s.zalo || s.phone); return z ? 'https://zalo.me/' + z.replace(/^\+84/, '0') : ''; };
const qrDataUrl = (text, cell = 10) => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createDataURL(cell, cell * 2); };
const qrCanvas = (text, size) => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(), c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); const m = size / (n + 4); g.fillStyle = '#13294b'; for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect(Math.floor((k + 2) * m), Math.floor((r + 2) * m), Math.ceil(m), Math.ceil(m)); return c; };
R['dl-qr'] = guard(() => {
  const s = shop(), t = shopQrText(s);
  return {
    title: 'Mã QR cửa hàng', tab: 'dai-ly',
    html: `${needShop('tạo mã')}<p class="small mut">In dán tại quầy, trên thùng loa, xe giao hàng. Khách quét là liên hệ được cửa hàng.</p>
      ${t ? `<div class="card" style="text-align:center"><canvas id="qrc" class="banner" style="max-width:340px"></canvas><p class="small mut" style="word-break:break-all">${esc(t)}</p>
        <div class="row" style="justify-content:center"><button class="btn" id="qsv">Lưu ảnh</button><button class="btn alt" id="qsh">Chia sẻ</button><a class="btn alt" href="#dl-shop">Sửa thông tin</a></div></div>` : '<div class="card">Chưa đủ thông tin để tạo mã.</div>'}`,
    after() {
      if (!t) return;
      const W = 1080, H = 1350, cv = $('#qrc'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
      g.fillStyle = '#13294b'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.fillRect(90, 330, 900, 900);
      g.drawImage(qrCanvas(t, 820), 130, 370);
      const logo = new Image(); logo.onload = () => { const h = 120, w = logo.width * h / logo.height; g.drawImage(logo, (W - w) / 2, 50, w, h); }; logo.src = '../assets/cavs-logo-white.png';
      g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '800 52px "Be Vietnam Pro",sans-serif'; g.fillText(s.name.toUpperCase().slice(0, 30), W / 2, 240);
      g.font = '500 36px "Be Vietnam Pro",sans-serif'; g.fillText({ zalo: 'Quét để nhắn Zalo · ', phone: 'Quét để gọi · ', web: 'Quét để xem cửa hàng · ' }[s.qrTarget || 'zalo'] + (s.phone || ''), W / 2, 300);
      g.font = '600 30px "Be Vietnam Pro",sans-serif'; g.fillText('ĐẠI LÝ CHÍNH HÃNG CAVS', W / 2, 1300);
      const blob = () => new Promise(ok => cv.toBlob(ok, 'image/png'));
      $('#qsv').onclick = async () => C.download(await blob(), 'QR-cua-hang.png');
      $('#qsh').onclick = async () => C.share(s.name, [new File([await blob()], 'QR-cua-hang.png', { type: 'image/png' })]);
    },
  };
});

/* ---------- Ảnh quảng cáo ---------- */
const HEADS = ['Cắm là hát hay', 'Mua 1 lần, dùng nhiều năm', 'Bảo hành chính hãng an tâm', 'Setup nhanh, vận hành nhàn', 'Chạy xuyên đêm, không lo lắng', 'Linh kiện sẵn, kỹ thuật hỗ trợ nhanh'];
const SIZES = { sq: ['Vuông 1:1', 1080, 1080], p45: ['Đứng 4:5', 1080, 1350], st: ['Story 9:16', 1080, 1920] };
const BGS = { navy: ['#13294b', '#0b1a33', '#fff'], black: ['#1a1a1a', '#000', '#fff'], white: ['#ffffff', '#e9edf3', '#13294b'] };
R['dl-anh'] = guard(() => ({
  title: 'Ảnh quảng cáo', tab: 'dai-ly',
  html: `${needShop('in lên ảnh')}<p class="small mut">Chọn sản phẩm. Logo và bố cục cố định theo nhận diện CAVS, dùng ảnh sản phẩm thật.</p><input class="search" id="aq" type="search" placeholder="Tìm sản phẩm…"><div class="grid" id="al"></div>`,
  after() {
    const ok = D.products.filter(p => p.localThumb);
    const draw = s => $('#al').innerHTML = ok.filter(p => !s || p.name.toLowerCase().includes(s.toLowerCase())).map(p => C.card(p).replace(`href="#p-${p.id}"`, `href="#dl-anh-${p.id}"`)).join('');
    draw(''); $('#aq').oninput = e => draw(e.target.value);
  },
}));
const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const imgsOf = id => { const g = D.guideById[id]; return g ? [...(g.views || []).map(v => v.img), g.img].filter(Boolean) : []; };
const modelOf = p => (/CAVS\s+([A-Z0-9][\w.+\-]*)/i.exec(p.name) || [])[1] || p.name;
/* Chia vùng ảnh (x, y, w, h) thành 1–4 ô; khổ story xếp dọc. */
const cells = (n, X, Y, W, H, tall) => {
  const g = 18, r = (x, y, w, h) => ({ x, y, w, h });
  if (n === 2) return tall ? [r(X, Y, W, (H - g) / 2), r(X, Y + (H + g) / 2, W, (H - g) / 2)] : [r(X, Y, (W - g) / 2, H), r(X + (W + g) / 2, Y, (W - g) / 2, H)];
  if (n === 3) {
    if (tall) { const h1 = (H - g) * .6, h2 = H - g - h1; return [r(X, Y, W, h1), r(X, Y + h1 + g, (W - g) / 2, h2), r(X + (W + g) / 2, Y + h1 + g, (W - g) / 2, h2)]; }
    const w1 = (W - g) * .6, w2 = W - g - w1; return [r(X, Y, w1, H), r(X + w1 + g, Y, w2, (H - g) / 2), r(X + w1 + g, Y + (H + g) / 2, w2, (H - g) / 2)];
  }
  if (n === 4) { const w = (W - g) / 2, h = (H - g) / 2; return [r(X, Y, w, h), r(X + w + g, Y, w, h), r(X, Y + h + g, w, h), r(X + w + g, Y + h + g, w, h)]; }
  return [r(X, Y, W, H)];
};
R['dl-anh-'] = guard(id => {
  const p = C.prodById(id); if (!p || !imgsOf(id).length) return { title: 'Ảnh quảng cáo', html: '<div class="load">Chưa có ảnh cho sản phẩm này.</div>' };
  const st = Object.assign({ size: 'p45', bg: 'navy', head: 0, price: false, priceText: C.money(p.price).replace(' đ', 'đ'), qr: true }, store.get('banner', {}));
  const slots = [{ id, i: 0 }]; let sel = 0;
  const prods = () => [...new Set(slots.map(s => s.id))].map(C.prodById).filter(Boolean);
  const nextImg = pid => { const used = new Set(slots.filter(s => s.id === pid).map(s => s.i)), n = imgsOf(pid).length; for (let i = 0; i < n; i++) if (!used.has(i)) return i; return used.size % n; };
  async function paint() {
    const [, W, H] = SIZES[st.size], [c1, c2, ink] = BGS[st.bg], s = shop(), cv = $('#bn');
    cv.width = W; cv.height = H; const x = cv.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, c1); gr.addColorStop(1, c2); x.fillStyle = gr; x.fillRect(0, 0, W, H);
    try { const lg = await loadImg(st.bg === 'white' ? '../assets/cavs-logo-black.png' : '../assets/cavs-logo-white.png'); const lh = 92; x.drawImage(lg, 60, 56, lg.width * lh / lg.height, lh); } catch (_) {}
    x.fillStyle = '#f26b1d'; const bw = 330; x.beginPath(); x.roundRect(W - bw - 60, 70, bw, 64, 32); x.fill(); x.fillStyle = '#fff'; x.font = '700 30px "Be Vietnam Pro",sans-serif'; x.textAlign = 'center'; x.fillText('ĐẠI LÝ CHÍNH HÃNG', W - bw / 2 - 60, 113);
    const footH = 230, top = 190, areaH = H - top - footH - (st.size === 'st' ? 380 : 230);
    const multi = prods().length > 1, many = slots.length > 1;
    const cs = cells(slots.length, 60, top, W - 120, areaH, st.size === 'st');
    const ims = await Promise.all(slots.map(sl => loadImg('../../guides/' + imgsOf(sl.id)[sl.i]).catch(() => null)));
    cs.forEach((c, k) => {
      const im = ims[k], pad = many ? 22 : 24;
      if (many || st.bg !== 'white') { x.fillStyle = '#fff'; x.beginPath(); x.roundRect(c.x, c.y, c.w, c.h, many ? 22 : 28); x.fill(); }
      if (im) { const sc = Math.min((c.w - pad * 2) / im.width, (c.h - pad * 2) / im.height), iw = im.width * sc, ih = im.height * sc; x.drawImage(im, c.x + (c.w - iw) / 2, c.y + (c.h - ih) / 2, iw, ih); }
      if (multi) { const t = modelOf(C.prodById(slots[k].id)); x.font = '800 28px "Be Vietnam Pro",sans-serif'; const tw = x.measureText(t).width; x.fillStyle = '#13294b'; x.beginPath(); x.roundRect(c.x + 14, c.y + 14, tw + 28, 46, 12); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'left'; x.fillText(t, c.x + 28, c.y + 47); }
    });
    const name = multi ? 'Bộ âm thanh CAVS ' + prods().map(modelOf).join(' + ') : p.name;
    let y = top + areaH + 90; x.textAlign = 'left'; x.fillStyle = ink;
    x.font = '800 62px "Be Vietnam Pro",sans-serif'; x.fillText(HEADS[st.head], 60, y);
    y += 62; x.font = '500 38px "Be Vietnam Pro",sans-serif'; x.globalAlpha = .9; x.fillText(name.length > 46 ? name.slice(0, 45) + '…' : name, 60, y); x.globalAlpha = 1;
    if (st.price && st.priceText) { y += 70; x.fillStyle = '#f26b1d'; x.font = '800 54px "Be Vietnam Pro",sans-serif'; x.fillText(st.priceText, 60, y); }
    x.fillStyle = st.bg === 'white' ? '#13294b' : '#ffffff'; x.globalAlpha = st.bg === 'white' ? 1 : .12; x.fillRect(0, H - footH, W, footH); x.globalAlpha = 1;
    x.fillStyle = '#fff'; x.font = '800 44px "Be Vietnam Pro",sans-serif'; x.fillText((s.name || 'Tên cửa hàng').slice(0, 32), 60, H - footH + 72);
    x.font = '500 34px "Be Vietnam Pro",sans-serif'; if (s.phone) x.fillText('☎ ' + s.phone, 60, H - footH + 126);
    if (s.address) { x.font = '400 28px "Be Vietnam Pro",sans-serif'; x.fillText(s.address.slice(0, 48), 60, H - footH + 176); }
    const qt = shopQrText(s); if (st.qr && qt) x.drawImage(qrCanvas(qt, 190), W - 230, H - footH + 20);
    x.font = '600 24px "Be Vietnam Pro",sans-serif'; x.textAlign = 'right'; x.globalAlpha = .75; x.fillStyle = st.bg === 'white' ? '#13294b' : '#fff'; x.fillText('CHÍNH HÃNG · cavsaudio.vn', W - 60, H - footH - 24); x.globalAlpha = 1;
  }
  const seg = (k, opts, cur) => `<div class="chips" style="flex-wrap:wrap" data-seg="${k}">${opts.map(([v, l]) => `<button class="chip ${String(cur ?? st[k]) === String(v) ? 'on' : ''}" data-v="${v}">${esc(l)}</button>`).join('')}</div>`;
  const withImg = D.products.filter(q => imgsOf(q.id).length);
  const frameHtml = () => {
    const sl = slots[sel], imgs = imgsOf(sl.id);
    return `<b>Khung ảnh</b>${seg('frame', [1, 2, 3, 4].map(n => [n, n + ' hình']), slots.length)}
      ${slots.length > 1 ? `<b>Ô đang chọn</b>${seg('sel', slots.map((s, k) => [k, 'Ô ' + (k + 1) + ' · ' + modelOf(C.prodById(s.id))]), sel)}` : ''}
      <b>${slots.length > 1 ? 'Sản phẩm ô ' + (sel + 1) : 'Sản phẩm'}</b><select class="f" id="bprod">${withImg.map(q => `<option value="${q.id}" ${q.id === sl.id ? 'selected' : ''}>${esc(q.name)}</option>`).join('')}</select>
      ${imgs.length > 1 ? `<b>Ảnh</b>${seg('img', imgs.map((_, k) => [k, 'Ảnh ' + (k + 1)]), sl.i)}` : ''}`;
  };
  return {
    title: 'Ảnh quảng cáo cho sản phẩm', tab: 'dai-ly',
    html: `${needShop('in lên ảnh')}<canvas class="banner" id="bn"></canvas>
      <div class="row" style="justify-content:center;margin:12px 0"><button class="btn" id="bsv">Lưu vào máy</button><button class="btn alt" id="bsh">Đăng / chia sẻ</button></div>
      <div class="card" id="bfr">${frameHtml()}</div>
      <div class="card"><b>Khổ ảnh</b>${seg('size', Object.entries(SIZES).map(([k, v]) => [k, v[0]]))}<b>Màu nền</b>${seg('bg', [['navy', 'Xanh navy'], ['black', 'Đen'], ['white', 'Trắng']])}
        <b>Tiêu đề</b>${seg('head', HEADS.map((h, i) => [i, h]))}
        <b>Hiển thị</b><label class="row small" style="margin:8px 0"><input type="checkbox" id="bpr" ${st.price ? 'checked' : ''}> Hiện giá <span class="mut tiny">(mặc định tắt vì giá mỗi nơi khác nhau; nhiều sản phẩm = giá cả bộ)</span></label>
        <input class="f" id="bpt" value="${esc(st.priceText)}" placeholder="VD: 11.000.000đ hoặc Liên hệ">
        <label class="row small" style="margin:8px 0"><input type="checkbox" id="bqr" ${st.qr ? 'checked' : ''}> QR cửa hàng trên ảnh</label></div>`,
    after() {
      paint();
      const redrawFrame = () => { $('#bfr').innerHTML = frameHtml(); $('#bprod').onchange = onProd; };
      const onProd = e => { const sl = slots[sel]; sl.id = e.target.value; sl.i = -1; sl.i = nextImg(sl.id); redrawFrame(); paint(); };
      $('#bprod').onchange = onProd;
      const onSeg = e => {
        const b = e.target.closest('[data-seg] [data-v]'); if (!b) return; const k = b.closest('[data-seg]').dataset.seg, v = b.dataset.v;
        if (k === 'frame') { const n = +v; while (slots.length < n) { const pid = slots[sel].id; slots.push({ id: pid, i: nextImg(pid) }); } slots.length = n; sel = Math.min(sel, n - 1); return redrawFrame(), paint(); }
        if (k === 'sel') { sel = +v; return redrawFrame(); }
        if (k === 'img') { slots[sel].i = +v; return redrawFrame(), paint(); }
        st[k] = k === 'head' ? +v : v; b.parentNode.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b)); store.set('banner', { size: st.size, bg: st.bg, head: st.head, price: st.price, qr: st.qr }); paint();
      };
      $('#main').querySelectorAll('.card').forEach(c => c.onclick = onSeg);
      $('#bpr').onchange = e => { st.price = e.target.checked; paint(); }; $('#bpt').oninput = e => { st.priceText = e.target.value; paint(); }; $('#bqr').onchange = e => { st.qr = e.target.checked; paint(); };
      const fname = () => `CAVS-${prods().map(q => q.id).join('-')}-${st.size}.jpg`;
      const blob = () => new Promise(ok => $('#bn').toBlob(ok, 'image/jpeg', .92));
      $('#bsv').onclick = async () => C.download(await blob(), fname());
      $('#bsh').onclick = async () => C.share(prods().map(q => q.name).join(' + '), [new File([await blob()], fname(), { type: 'image/jpeg' })]);
    },
  };
});

/* ---------- Ấn phẩm cửa hàng: thông tin cửa hàng tự điền vào ô cố định ---------- */
const PRINTS = { poster: ['Poster đại lý chính hãng', 1080, 1440], cover: ['Ảnh bìa Facebook', 1640, 624], tet: ['Thiệp chúc mừng năm mới', 1080, 1080] };
/* Ảnh thật cửa hàng: thu nhỏ còn tối đa 1600 px, lưu trong trình duyệt của máy này. */
const shopPhotoFrom = file => new Promise((ok, no) => {
  const u = URL.createObjectURL(file), im = new Image();
  im.onload = () => { const sc = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', .82)); };
  im.onerror = () => { URL.revokeObjectURL(u); no(new Error('Không đọc được ảnh')); }; im.src = u;
});
const drawCover = (x, im, X, Y, W, H, al) => { const sc = Math.max(W / im.width, H / im.height), w = W / sc, h = H / sc, sx = (im.width - w) / 2, sy = (im.height - h) * (al === 'top' ? 0 : al === 'bottom' ? 1 : .5); x.drawImage(im, sx, sy, w, h, X, Y, W, H); };
R['dl-ap'] = guard(() => {
  const st = Object.assign({ kind: 'poster', bg: 'navy', qr: true, photo: true, align: 'center' }, store.get('prints', {}));
  let photo = store.get('shopPhoto', null);
  const F = (w, px) => `${w} ${px}px "Be Vietnam Pro",sans-serif`;
  const fit = (x, t, w) => { let r = String(t); while (r.length > 4 && x.measureText(r).width > w) r = r.slice(0, -2); return r === String(t) ? r : r.trimEnd() + '…'; };
  function shopBox(x, s, bx, by, bw, bh, onPhoto) {
    x.save(); x.beginPath(); x.roundRect(bx, by, bw, bh, 28);
    if (st.bg === 'white') { x.fillStyle = '#13294b'; x.fill(); } else { if (onPhoto) { x.fillStyle = BGS[st.bg][1]; x.globalAlpha = .88; x.fill(); } x.fillStyle = '#ffffff'; x.globalAlpha = .12; x.fill(); }
    x.restore();
    const qt = shopQrText(s), q = st.qr && qt ? bh - 40 : 0, tw = bw - 72 - (q ? q + 24 : 0);
    x.textAlign = 'left'; x.fillStyle = '#fff';
    x.font = F(800, 46); x.fillText(fit(x, s.name || 'Tên cửa hàng', tw), bx + 36, by + bh / 2 - 34);
    x.fillStyle = '#ffb27d'; x.font = F(800, 42); if (s.phone) x.fillText('☎ ' + s.phone, bx + 36, by + bh / 2 + 22);
    x.fillStyle = '#fff'; x.globalAlpha = .85; x.font = F(400, 28); if (s.address) x.fillText(fit(x, s.address, tw), bx + 36, by + bh / 2 + 68); x.globalAlpha = 1;
    if (q) x.drawImage(qrCanvas(qt, q), bx + bw - q - 20, by + 20);
  }
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  async function paint() {
    const [, W, H] = PRINTS[st.kind], [c1, c2, ink] = BGS[st.bg], s = shop(), cv = $('#apc');
    cv.width = W; cv.height = H; const x = cv.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, c1); gr.addColorStop(1, c2); x.fillStyle = gr; x.fillRect(0, 0, W, H);
    let lg = null; try { lg = await loadImg(st.bg === 'white' ? '../assets/cavs-logo-black.png' : '../assets/cavs-logo-white.png'); } catch (_) {}
    let ph = null; if (photo && st.photo) try { ph = await loadImg(photo); } catch (_) {}
    const logo = (lx, ly, lh) => lg && x.drawImage(lg, lx, ly, lg.width * lh / lg.height, lh);
    const check = (t, y) => { x.fillStyle = '#f26b1d'; x.font = F(800, 40); x.fillText('✓', 60, y); x.fillStyle = ink; x.font = F(600, 40); x.fillText(t, 116, y); };
    // Ảnh bìa và thiệp: ảnh cửa hàng làm nền, phủ màu nền để chữ vẫn rõ.
    if (ph && st.kind !== 'poster') {
      drawCover(x, ph, 0, 0, W, H, st.align);
      const o = st.kind === 'cover' ? x.createLinearGradient(0, 0, W, 0) : x.createLinearGradient(0, 0, 0, H);
      if (st.kind === 'cover') { o.addColorStop(0, rgba(c2, 1)); o.addColorStop(.42, rgba(c2, .85)); o.addColorStop(1, rgba(c2, .1)); }
      else { o.addColorStop(0, rgba(c2, .35)); o.addColorStop(.45, rgba(c2, .85)); o.addColorStop(1, rgba(c2, .95)); }
      x.fillStyle = o; x.fillRect(0, 0, W, H);
    }
    x.textAlign = 'left';
    if (st.kind === 'poster' && ph) {
      logo(60, 56, 96);
      x.save(); x.beginPath(); x.roundRect(60, 190, W - 120, 560, 36); x.clip(); drawCover(x, ph, 60, 190, W - 120, 560, st.align); x.restore();
      x.fillStyle = '#f26b1d'; x.font = F(800, 42); x.fillText('ĐẠI LÝ CHÍNH HÃNG', 60, 830);
      x.fillStyle = ink; x.font = F(800, 96); x.fillText('Âm thanh CAVS', 60, 930);
      HEADS.slice(0, 2).forEach((t, i) => check(t, 1010 + i * 60));
      shopBox(x, s, 60, H - 290, W - 120, 230);
    } else if (st.kind === 'poster') {
      logo(60, 64, 120);
      x.fillStyle = '#f26b1d'; x.font = F(800, 48); x.fillText('ĐẠI LÝ CHÍNH HÃNG', 60, 560);
      x.fillStyle = ink; x.font = F(800, 116); x.fillText('Âm thanh CAVS', 60, 690);
      HEADS.slice(0, 3).forEach((t, i) => check(t, 810 + i * 66));
      shopBox(x, s, 60, H - 290, W - 120, 230);
    } else if (st.kind === 'cover') {
      logo(60, 50, 84);
      x.fillStyle = '#f26b1d'; x.font = F(800, 36); x.fillText('ĐẠI LÝ CHÍNH HÃNG', 60, 400);
      x.fillStyle = ink; x.font = F(800, 92); x.fillText('Âm thanh CAVS', 60, 494);
      x.globalAlpha = .85; x.font = F(500, 32); x.fillText(HEADS[0] + ' · ' + HEADS[1], 60, 552); x.globalAlpha = 1;
      shopBox(x, s, W - 780, H - 280, 720, 220, !!ph);
    } else {
      logo(60, 60, 96);
      x.textAlign = 'center'; x.fillStyle = '#f26b1d'; x.font = F(800, 52); x.fillText('C H Ú C   M Ừ N G', W / 2, 400);
      x.fillStyle = ink; x.font = F(800, 124); x.fillText('NĂM MỚI 2027', W / 2, 530);
      x.globalAlpha = .88; x.font = F(500, 36); x.fillText('Cảm ơn quý khách đã tin dùng âm thanh CAVS.', W / 2, 620); x.fillText('Chúc một năm an khang, thịnh vượng!', W / 2, 672); x.globalAlpha = 1;
      shopBox(x, s, 60, H - 280, W - 120, 220, !!ph);
    }
  }
  const seg = (k, opts) => `<div class="chips" style="flex-wrap:wrap" data-seg="${k}">${opts.map(([v, l]) => `<button class="chip ${st[k] === v ? 'on' : ''}" data-v="${v}">${esc(l)}</button>`).join('')}</div>`;
  const photoHtml = () => photo
    ? `<div class="row" style="gap:10px;align-items:center;margin:8px 0"><img src="${photo}" alt="" style="width:96px;height:68px;object-fit:cover;border-radius:10px"><button class="btn alt" id="appick">Đổi ảnh</button><button class="btn alt" id="apdel">Xóa ảnh</button></div>
       <label class="row small" style="margin:8px 0"><input type="checkbox" id="apon" ${st.photo ? 'checked' : ''}> Đưa ảnh cửa hàng lên ấn phẩm</label>
       <span class="small mut">Căn ảnh</span>${seg('align', [['top', 'Phần trên'], ['center', 'Giữa'], ['bottom', 'Phần dưới']])}`
    : `<p class="small mut">Thêm ảnh mặt tiền hoặc showroom để khách nhận ra cửa hàng. Ảnh chỉ lưu trên máy này.</p><button class="btn full" id="appick">Tải ảnh cửa hàng lên</button>`;
  return {
    title: 'Ấn phẩm cửa hàng', tab: 'dai-ly',
    html: `${needShop('điền vào ấn phẩm')}<p class="small mut">Thông tin cửa hàng tự điền vào ô cố định trên ấn phẩm. <a href="#dl-shop">Sửa thông tin cửa hàng</a></p><canvas class="banner" id="apc"></canvas>
      <div class="row" style="justify-content:center;margin:12px 0"><button class="btn" id="apsv">Lưu vào máy</button><button class="btn alt" id="apsh">Đăng / chia sẻ</button></div>
      <div class="card"><b>Loại ấn phẩm</b>${seg('kind', Object.entries(PRINTS).map(([k, v]) => [k, v[0]]))}
        <b>Ảnh thật cửa hàng</b><div id="apph">${photoHtml()}</div><input type="file" id="apfile" accept="image/*" hidden>
        <b>Màu nền</b>${seg('bg', [['navy', 'Xanh navy'], ['black', 'Đen'], ['white', 'Trắng']])}
        <label class="row small" style="margin:8px 0"><input type="checkbox" id="apqr" ${st.qr ? 'checked' : ''}> QR cửa hàng trên ấn phẩm</label></div>`,
    after() {
      paint();
      const card = $('#apc').parentNode.querySelector('.card');
      card.onclick = e => { const b = e.target.closest('[data-seg] [data-v]'); if (!b) return; const box = b.closest('[data-seg]'); st[box.dataset.seg] = b.dataset.v; box.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b)); store.set('prints', st); paint(); };
      const bindPhoto = () => {
        $('#appick').onclick = () => $('#apfile').click();
        if ($('#apdel')) $('#apdel').onclick = () => { photo = null; try { localStorage.removeItem('cavs-connect-shopPhoto'); } catch (_) {} $('#apph').innerHTML = photoHtml(); bindPhoto(); paint(); };
        if ($('#apon')) $('#apon').onchange = e => { st.photo = e.target.checked; store.set('prints', st); paint(); };
      };
      bindPhoto();
      $('#apfile').onchange = async e => {
        const f = e.target.files[0]; e.target.value = ''; if (!f) return;
        try { photo = await shopPhotoFrom(f); st.photo = true; store.set('prints', st); store.set('shopPhoto', photo); $('#apph').innerHTML = photoHtml(); bindPhoto(); paint(); }
        catch (err) { C.toast(err.message || 'Không đọc được ảnh'); }
      };
      $('#apqr').onchange = e => { st.qr = e.target.checked; store.set('prints', st); paint(); };
      const blob = () => new Promise(ok => $('#apc').toBlob(ok, 'image/jpeg', .92));
      $('#apsv').onclick = async () => C.download(await blob(), `CAVS-${st.kind}.jpg`);
      $('#apsh').onclick = async () => C.share(shop().name, [new File([await blob()], `CAVS-${st.kind}.jpg`, { type: 'image/jpeg' })]);
    },
  };
});

/* ---------- Tài liệu bán hàng ---------- */
const fillCaption = (tpl, o) => {
  const t = tpl.replace(/\{ten\}/g, o.name).replace(/\{gia\}/g, o.price).replace(/\{link\}/g, o.link).replace(/\{shop\}/g, o.shop).replace(/\{sdt\}/g, o.phone);
  const out = [];
  for (const l of t.split('\n')) { const x = l.trim().replace(/(\s*[–-])+\s*$/, '').replace(/^\s*[–-]\s*/, ''); if (!l.trim()) out.push(''); else if (/:\s*$/.test(x)) continue; else if (/[\p{L}\p{N}]/u.test(x)) out.push(x); }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
};
R['dl-kit'] = guard(() => ({
  title: 'Tài liệu bán hàng', tab: 'dai-ly',
  html: `<p class="small mut">Tìm sản phẩm: ảnh, mô tả, caption đăng bài.</p><input class="search" id="kq" type="search" placeholder="Tìm sản phẩm…"><div class="grid" id="kl"></div>
    <h3>Kênh CAVS – chia sẻ lại bài, video</h3>${(D.info?.channels || []).map(ch => `<a class="card li" href="${esc(ch.url)}" target="_blank" rel="noopener"><span class="ic">${esc(ch.name[0])}</span><span><b>${esc(ch.name)}</b></span><span class="go">›</span></a>`).join('')}
    ${(D.kit?.docs || []).map(d => `<a class="card li" href="${esc(d.url)}" target="_blank" rel="noopener"><span class="ic">${C.ICON.file}</span><span><b>${esc(d.title)}</b><br><span class="small mut">${esc(d.sub)}</span></span><span class="go">›</span></a>`).join('')}`,
  after() { const draw = s => $('#kl').innerHTML = D.products.filter(p => !s || p.name.toLowerCase().includes(s.toLowerCase())).map(p => C.card(p).replace(`href="#p-${p.id}"`, `href="#dl-kit-${p.id}"`)).join(''); draw(''); $('#kq').oninput = e => draw(e.target.value); },
}));
R['dl-kit-'] = guard(id => {
  const p = C.prodById(id), g = D.guideById[id], s = shop(); if (!p) return { html: '' };
  const local = g ? [...(g.views || []).map(v => '../../guides/' + v.img)] : [];
  const desc = [p.name, g?.intro, ...(g?.feats || []).map(f => '• ' + f), `Giá niêm yết: ${C.money(p.price)}`, p.url].filter(Boolean).join('\n');
  const caps = (D.kit?.captions || []).map(c => ({ ...c, text: fillCaption(c.text, { name: p.name, price: p.price ? vnd(p.price) + 'đ' : '', link: p.url, shop: s.name, phone: s.phone }) }));
  return {
    title: 'Tài liệu: ' + (C.modelTokens(p.name)[0] || p.name), tab: 'dai-ly',
    html: `<div class="gal">${(local.length ? local : p.images).map(u => `<img src="${esc(u)}" alt="">`).join('')}</div>
      <p class="tiny mut">Ảnh sản phẩm thật. Dùng ảnh gốc, không chỉnh sửa logo, không ghép thêm chữ sai thông số.</p>
      <div class="row">${local.length ? `<button class="btn" id="kimg">Gửi ${local.length} ảnh gốc</button>` : ''}<a class="btn alt" href="#dl-anh-${esc(p.id)}">Tạo ảnh quảng cáo có thông tin cửa hàng</a></div>
      <div class="card" style="margin-top:12px"><div class="row"><b class="grow">Mô tả</b><button class="btn sm alt" id="kdesc">Copy mô tả</button></div><pre class="small" style="white-space:pre-wrap;font:inherit;margin:8px 0 0">${esc(desc)}</pre></div>
      <h3>Caption mẫu đăng Facebook / Zalo / TikTok</h3>${s.phone ? '' : '<div class="warn"><a href="#dl-shop">Điền SĐT cửa hàng</a> để caption có số liên hệ.</div>'}
      ${caps.map((c, i) => `<div class="card"><div class="row"><span class="pill">${esc(c.audience)}</span><b class="grow">${esc(c.title)}</b><button class="btn sm alt" data-cap="${i}">Copy</button></div><pre class="small" style="white-space:pre-wrap;font:inherit;margin:8px 0 0">${esc(c.text)}</pre></div>`).join('')}
      <a class="btn full alt" href="${esc(p.url)}" target="_blank" rel="noopener">Bài viết đầy đủ trên cavsaudio.vn</a>`,
    after() {
      $('#kdesc').onclick = () => C.copy(desc, 'Đã copy mô tả');
      $('#main').addEventListener('click', e => { const b = e.target.closest('[data-cap]'); if (b) C.copy(caps[+b.dataset.cap].text, 'Đã copy caption'); });
      const ki = $('#kimg'); if (ki) ki.onclick = async () => {
        ki.textContent = 'Đang tải ảnh…';
        try { const files = await Promise.all(local.slice(0, 9).map(async (u, i) => new File([await (await fetch(u)).blob()], `${C.modelTokens(p.name)[0] || 'CAVS'}-${i + 1}.jpg`, { type: 'image/jpeg' })));
          if (navigator.canShare && navigator.canShare({ files })) await navigator.share({ files, text: p.name }); else files.forEach(f => C.download(f, f.name));
        } catch (_) { toast('Không tải được ảnh. Kiểm tra mạng rồi thử lại.'); }
        ki.textContent = `Gửi ${local.length} ảnh gốc`;
      };
    },
  };
});

/* ---------- Preset & tài liệu ---------- */
R['dl-file'] = guard(() => {
  const F = D.files || { groups: [] }, P = D.presets?.items || [];
  const files = F.groups.flatMap(g => g.folders.flatMap(f => f.files));
  return {
    title: 'Preset & tài liệu', tab: 'dai-ly',
    html: (files.length || P.length ? '' : '<div class="warn">Chưa có preset hay tài liệu. CAVS đang cập nhật, mở lại sau.</div>')
      + (P.length ? `<h3>Preset CAVS Tool</h3>${P.map(x => `<div class="card"><b>${esc(x.name || x.title)}</b><div class="small mut">${esc(x.model || '')} ${esc(x.note || '')}</div>${x.url ? `<a class="btn sm alt" style="margin-top:8px" href="${esc(x.url)}" target="_blank" rel="noopener">Tải</a>` : ''}</div>`).join('')}` : '')
      + F.groups.map(g => `<h3>${esc(g.title)}</h3>` + g.folders.map(f => `<div class="card"><b>${esc(f.title)}</b>${f.files.length ? f.files.map(x => `<div class="row small" style="margin-top:8px"><span class="grow">${esc(x.name || x.title)}</span><a class="btn sm alt" href="${esc(x.url)}" target="_blank" rel="noopener">Tải &amp; gửi</a></div>`).join('') : '<div class="small mut">Đang cập nhật</div>'}</div>`).join('')).join('')
      + (F.updated ? `<p class="tiny mut">Cập nhật ${esc(F.updated)}</p>` : ''),
  };
});

/* ---------- Đặt hàng ---------- */
const orderText = o => { const u = unlocked() || {}, s = shop(); const b = [`ĐƠN ĐẶT HÀNG ${o.number}`, `Đại lý: ${s.name || u.name}${u.id ? ` (mã ${u.id})` : ''}`, `Ngày đặt: ${C.dmy(o.created)}`];
  o.lines.forEach((l, i) => b.push(`${i + 1}. ${l.name} – SL: ${l.qty}`)); b.push(`Tổng: ${o.lines.length} mã, ${o.lines.reduce((x, l) => x + l.qty, 0)} sản phẩm`);
  if (o.wantDate) b.push(`Mong nhận hàng: ${C.dmy(o.wantDate)}`); if (o.receiver || o.phone) b.push(`Người nhận: ${o.receiver}${o.phone ? ' · ' + o.phone : ''}`); if (o.address) b.push(`Giao tới: ${o.address}`); if (o.note) b.push(`Ghi chú: ${o.note}`);
  b.push('Giá theo chính sách đại lý – nhờ phòng kinh doanh xác nhận giá và ngày giao.'); return b.join('\n'); };
const saveOrder = o => { const os = store.get('orders', []); const i = os.findIndex(x => x.number === o.number); if (i >= 0) os[i] = o; else os.unshift(o); store.set('orders', os); };
R['dl-dh'] = guard(() => {
  const os = store.get('orders', []);
  return {
    title: 'Đặt hàng', tab: 'dai-ly',
    html: `<p class="small mut">Đơn gửi cho nhân viên kinh doanh phụ trách qua Zalo / tin nhắn. Nhân viên kiểm tra hàng rồi xác nhận lại đơn và giá.</p><button class="btn full" id="no">+ Tạo đơn mới</button><h3>Đơn đã tạo</h3>
      ${os.map(o => `<a class="card li" href="#dl-dh-${esc(o.number)}"><span class="grow"><b>${esc(o.number)}</b> <span class="pill ${o.status === 'Đã nhận hàng' ? 'g' : o.status === 'Đã hủy' ? '' : 'o'}">${esc(o.status)}</span><br><span class="small mut">${C.dmy(o.created)} · ${o.lines.length} mã · ${o.lines.reduce((x, l) => x + l.qty, 0)} sp</span></span><span class="go">›</span></a>`).join('') || '<p class="mut small">Chưa có đơn nào.</p>'}`,
    after() { $('#no').onclick = () => { const s = shop(); const o = { number: docNo('DH', store.get('orders', [])), created: new Date().toISOString(), lines: [], receiver: s.name, phone: s.phone, address: s.address, wantDate: '', note: '', status: 'Đã gửi', draft: true }; saveOrder(o); C.go('dl-dh-' + o.number); }; },
  };
});
R['dl-dh-'] = guard(numb => {
  const o = store.get('orders', []).find(x => x.number === numb); if (!o) return { html: '<div class="load">Không thấy đơn.</div>' };
  const cfg = D.kit?.order || {}, I = D.info || {};
  const kd = kdOf();
  const zalo = kd ? kdZalo(kd) : (cfg.zalo || C.zaloUrl()), zl = kd ? 'Zalo ' + kd.name : (cfg.zaloLabel || 'Zalo CAVS'), email = cfg.email || I.contact?.email || '', phones = cfg.phones || (I.contact?.offices || []).map(x => ({ label: x.name, phone: x.phone }));
  const draw = () => { $('#ol').innerHTML = o.lines.map((l, i) => `<div class="line" style="grid-template-columns:minmax(0,1fr) 70px 34px;border:0;padding:0;margin-bottom:6px"><span class="small">${esc(l.name)}</span><input class="f" type="number" min="1" data-q="${i}" value="${l.qty}"><button class="xbtn" data-x="${i}">×</button></div>`).join('') || '<p class="mut small">Thêm ít nhất 1 sản phẩm.</p>'; save(); };
  const save = () => saveOrder(o);
  return {
    title: 'Đơn ' + o.number, tab: 'dai-ly',
    html: `<div class="card"><div class="row"><b class="grow">Sản phẩm</b><button class="btn sm" id="oa">+ Thêm sản phẩm</button></div><div id="ol" style="margin-top:8px"></div></div>
      <div class="card"><b>Giao hàng</b><div class="g2"><div><label class="l" for="or">Người nhận</label><input class="f" id="or" value="${esc(o.receiver)}"></div><div><label class="l" for="op">Số điện thoại *</label><input class="f" id="op" inputmode="tel" value="${esc(o.phone)}"></div></div>
        <label class="l" for="od">Địa chỉ giao *</label><input class="f" id="od" value="${esc(o.address)}">
        <label class="l" for="ow">Mong nhận hàng</label><input class="f" id="ow" type="date" value="${esc(o.wantDate ? C.isoDay(o.wantDate) : '')}"><div class="tiny mut">Để trống = càng sớm càng tốt</div>
        <label class="l" for="on">Ghi chú</label><input class="f" id="on" value="${esc(o.note)}" placeholder="VD: xuất hóa đơn, gửi chành xe…"></div>
      <div class="card"><label class="l" for="os" style="margin-top:0">Trạng thái đơn (anh/chị tự cập nhật)</label><select class="f" id="os">${ORDER_STATUS.map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
      ${C.srv?.dealer() && !o.srvCode ? '<button class="btn full org" id="osrv">Gửi đơn cho CAVS</button><div style="height:8px"></div>' : ''}${o.srvCode ? `<div class="warn">Đã gửi lên hệ thống: yêu cầu <b>${esc(o.srvCode)}</b>. Xem ở <a href="#dl-tt">Trạng thái đơn hàng</a>.</div>` : ''}
      <button class="btn full${C.srv?.dealer() ? ' alt' : ''}" id="osend">${o.draft ? 'Gửi đơn qua Zalo' : 'Gửi lại qua Zalo'}</button>
      <div class="row" style="margin-top:10px"><button class="btn alt" id="oshare">Chia sẻ</button>${email ? `<a class="btn alt" id="omail" href="#">Email</a>` : ''}${kd ? `<a class="btn alt" href="tel:${esc(C.tel(kd.phone))}">Gọi ${esc(kd.name)}</a>` : phones.map(p => `<a class="btn alt" href="tel:${esc(C.tel(p.phone))}">Gọi KD ${esc(p.label.replace(/^Văn phòng\s*/i, ''))}</a>`).join('')}<button class="btn red" id="odel">Xóa đơn</button></div>`,
    after() {
      draw();
      $('#oa').onclick = () => pickProduct(p => { o.lines.push({ name: p.name, qty: 1, pid: p.id }); draw(); });
      $('#ol').addEventListener('input', e => { const i = e.target.dataset.q; if (i != null) { o.lines[+i].qty = Math.max(1, parseInt(e.target.value) || 1); save(); } });
      $('#ol').addEventListener('click', e => { const x = e.target.closest('[data-x]'); if (x) { o.lines.splice(+x.dataset.x, 1); draw(); } });
      for (const [id, k] of [['#or', 'receiver'], ['#op', 'phone'], ['#od', 'address'], ['#on', 'note'], ['#ow', 'wantDate']]) $(id).oninput = e => { o[k] = e.target.value; save(); };
      $('#os').onchange = e => { const was = o.status; o.status = e.target.value; save();
        if (o.status === ORDER_STATUS[4] && was !== o.status && !o.draft && confirm('Đổi trạng thái chỉ lưu trên máy này. Gửi tin báo hủy qua Zalo để phòng kinh doanh không giao đơn này?')) sendCancel(); };
      const valid = () => { if (!o.lines.length) { toast('Thêm ít nhất 1 sản phẩm'); return false; } if (!o.address || !o.phone) { toast('Điền địa chỉ giao và số điện thoại người nhận'); return false; } return true; };
      // Đơn đã gửi rồi mà gửi lại: ghi rõ là bản sửa để KD bỏ tin cũ.
      const sendText = () => (!o.draft || o.sentOnce ? `SỬA ĐƠN ${o.number} – thay cho tin đã gửi trước\n\n` : '') + orderText(o);
      const sendCancel = async () => { const s = shop(), u = unlocked() || {}; await C.copy(`HỦY ĐƠN ${o.number} – ${s.name || u.name || ''}\nNhờ phòng kinh doanh bỏ đơn này, không giao.`, `Đã copy tin báo hủy. Trong ${zl}, dán và gửi.`); window.open(zalo, '_blank'); };
      const srv = $('#osrv'); if (srv) srv.onclick = async () => {
        if (!valid()) return; srv.disabled = true; srv.textContent = 'Đang gửi…';
        try { o.srvCode = await C.srv.sendOrder(o); o.draft = false; o.sentOnce = true; save(); toast(`Đã gửi yêu cầu ${o.srvCode}`); C.render(); }
        catch (e) { toast(e.message); srv.disabled = false; srv.textContent = 'Gửi đơn cho CAVS'; }
      };
      $('#osend').onclick = async () => { if (!valid()) return; const t = sendText(); o.draft = false; o.sentOnce = true; save(); await C.copy(t, `Đã copy đơn. Trong ${zl}, dán và gửi.`); window.open(zalo, '_blank'); };
      $('#oshare').onclick = () => { if (!valid()) return; const t = sendText(); o.draft = false; o.sentOnce = true; save(); C.share(t, null, 'Đơn ' + o.number); };
      const m = $('#omail'); if (m) m.onclick = e => { e.preventDefault(); if (valid()) location.href = `mailto:${email}?subject=${encodeURIComponent('Đơn đặt hàng ' + o.number)}&body=${encodeURIComponent(orderText(o))}`; };
      $('#odel').onclick = () => { if (!confirm(`Xóa đơn ${o.number} khỏi danh sách trên máy này?` + (o.draft ? '' : '\nĐơn đã gửi KD: muốn hủy thì chọn trạng thái "Đã hủy" để gửi tin báo hủy trước.'))) return; store.set('orders', store.get('orders', []).filter(x => x.number !== o.number)); history.back(); };
    },
  };
});

/* ---------- Bảo hành điện tử ---------- */
const expiry = w => { const d = new Date(w.saleDate); const t = new Date(d.getFullYear(), d.getMonth() + w.termMonths + 1, 0).getDate(); return new Date(d.getFullYear(), d.getMonth() + w.termMonths, Math.min(d.getDate(), t)); };
const smsLink = (to, body) => `sms:${to}${/iPhone|iPad/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(body)}`;
function warrantyPaper(w) {
  const s = shop(), url = D.info?.warrantyUrl || 'https://baohanh.nhathoang.vn/';
  return `<div class="paper" style="max-width:600px;border:2px solid #13294b;padding:22px"><img src="../assets/cavs-logo-black.png" style="height:42px" alt="CAVS"><h1 style="font-size:22px;margin:12px 0">PHIẾU BẢO HÀNH</h1>
    <table><tr><td>Sản phẩm</td><td><b>${esc(w.model)}</b></td></tr><tr><td>Mã tem / serial</td><td><b>${esc(w.code)}</b></td></tr><tr><td>Khách hàng</td><td>${esc(w.customer)} · ${esc(w.phone)}</td></tr><tr><td>Địa chỉ</td><td>${esc(w.address)}</td></tr>
    <tr><td>Ngày mua</td><td>${C.dmy(w.saleDate)}</td></tr><tr><td>Thời hạn</td><td>${w.termMonths} tháng (đến khoảng ${C.dmy(expiry(w))})</td></tr><tr><td>Nơi mua</td><td>${esc(s.name)} · ${esc(s.phone)}<br>${esc(s.address)}</td></tr></table>
    <p style="font-size:12px">Bảo hành chính hãng theo chính sách CAVS. Thời hạn chính thức theo kết quả tra cứu tại ${esc(url)}.</p></div>`;
}
R['dl-bh'] = guard(() => {
  const ws = store.get('warranty', []);
  return {
    title: 'Bảo hành điện tử', tab: 'dai-ly',
    html: `<p class="small mut">Quét tem → gửi SMS kích hoạt → lưu vào sổ → gửi phiếu cho khách. Sổ lưu trong trình duyệt của máy này.</p>
      <a class="btn full" href="#dl-bh-moi">+ Kích hoạt máy vừa bán</a>
      <div class="row" style="margin:12px 0"><b class="grow">Sổ bảo hành ${ws.length} máy</b>${ws.length ? '<button class="btn sm alt" id="csv">Xuất sổ (Excel)</button>' : ''}</div>
      ${ws.map((w, i) => `<a class="card li" href="#dl-bh-${i}"><span class="grow"><b>${esc(w.model)} · ${esc(w.code)}</b><br><span class="small mut">${esc(w.customer || 'Khách')} · ${C.dmy(w.saleDate)} · hạn ${C.dmy(expiry(w))}</span></span><span class="pill ${w.status === WAR_STATUS[2] ? 'g' : 'o'}">${esc(w.status)}</span></a>`).join('') || '<p class="mut small">Chưa có máy nào trong sổ.</p>'}
      <a class="btn full alt" href="${esc(D.info?.warrantyUrl || 'https://baohanh.nhathoang.vn/')}" target="_blank" rel="noopener">Tra cứu trên trang bảo hành</a>`,
    after() {
      const b = $('#csv'); if (b) b.onclick = () => {
        const qq = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const rows = ['Ngày bán;Model;Mã tem/serial;Khách hàng;SĐT;Địa chỉ;Bảo hành (tháng);Hạn dự kiến;Trạng thái', ...ws.map(w => [C.dmy(w.saleDate), w.model, w.code, w.customer, w.phone, w.address, w.termMonths, C.dmy(expiry(w)), w.status].map(qq).join(';'))];
        C.download(new Blob(['﻿' + rows.join('\n')], { type: 'text/csv;charset=utf-8' }), `So-bao-hanh-${C.isoDay(new Date())}.csv`);
      };
    },
  };
});
R['dl-bh-'] = guard(idx => {
  const ws = store.get('warranty', []), isNew = idx === 'moi';
  const w = isNew ? { created: new Date().toISOString(), code: '', model: '', customer: '', phone: '', address: '', saleDate: C.isoDay(new Date()), termMonths: 12, status: WAR_STATUS[0] } : ws[+idx];
  if (!w) return { html: '<div class="load">Không thấy máy này trong sổ.</div>' };
  const kit = D.kit?.warranty || { smsTo: '8066', smsBody: 'BH {code}' };
  return {
    title: isNew ? 'Kích hoạt bảo hành' : 'Phiếu bảo hành ' + w.model, tab: 'dai-ly',
    html: `<form id="wf"><div class="card"><b>Sản phẩm</b>
        <label class="l" for="wc">Mã tem bảo hành / serial *</label><div class="row"><input class="f grow" id="wc" value="${esc(w.code)}" required><button type="button" class="btn sm alt" id="wscan">Quét tem</button></div>
        <label class="l" for="wm">Model *</label><div class="row"><input class="f grow" id="wm" value="${esc(w.model)}" placeholder="VD: X600, QX4.16" required><button type="button" class="btn sm alt" id="wpick">Chọn từ danh mục</button></div>
        <div class="g2"><div><label class="l" for="wd">Ngày bán</label><input class="f" id="wd" type="date" value="${esc(C.isoDay(w.saleDate))}"></div><div><label class="l" for="wt">Thời hạn (tháng)</label><input class="f" id="wt" type="number" min="1" value="${w.termMonths}"></div></div></div>
      <div class="card"><b>Khách hàng</b><label class="l" for="wn">Tên khách</label><input class="f" id="wn" value="${esc(w.customer)}">
        <label class="l" for="wp">Số điện thoại khách *</label><input class="f" id="wp" inputmode="tel" value="${esc(w.phone)}" required><div class="tiny mut">Nhập số điện thoại khách để tra cứu bảo hành sau này.</div>
        <label class="l" for="wa">Địa chỉ</label><input class="f" id="wa" value="${esc(w.address)}"></div>
      <div class="card"><b>Trạng thái kích hoạt</b><select class="f" id="ws" style="margin-top:8px">${WAR_STATUS.map(s => `<option ${s === w.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <p class="tiny mut">Chỉ chọn "Đã có xác nhận" khi đã nhận SMS phản hồi hoặc tra cứu thấy máy trên trang bảo hành.</p>
        <a class="btn full ok" id="wsms" href="#">Gửi SMS kích hoạt tới ${esc(kit.smsTo)}</a>
        <div id="wwrong" class="warn" style="display:none;margin-top:10px"><b>Đã gửi SMS kích hoạt với mã ${esc(w.smsCode || '')}</b><br><span class="small">Sửa mã ở đây không đổi được bảo hành đã kích hoạt. Báo CAVS chuyển sang mã đúng, rồi gửi SMS lại với mã đúng.</span><br><button type="button" class="btn sm" id="wfix" style="margin-top:8px">Báo CAVS sửa mã qua Zalo</button></div></div>
      <div class="row"><button class="btn" type="submit">Lưu sổ</button><button type="button" class="btn alt" id="wslip">Phiếu cho khách</button><button type="button" class="btn alt" id="wshare">Gửi khách</button>${isNew ? '' : '<button type="button" class="btn red" id="wdel">Xóa khỏi sổ</button>'}</div></form>`,
    after() {
      const read = () => Object.assign(w, { code: $('#wc').value.trim(), model: $('#wm').value.trim(), saleDate: $('#wd').value || C.isoDay(new Date()), termMonths: Math.max(1, parseInt($('#wt').value) || 12), customer: $('#wn').value.trim(), phone: $('#wp').value.trim(), address: $('#wa').value.trim(), status: $('#ws').value });
      const saveW = () => { read(); const list = store.get('warranty', []); if (isNew) { if (!w._saved) { list.unshift(w); w._saved = true; } else list[0] = w; } else list[+idx] = w; store.set('warranty', list.map(x => { const { _saved, ...r } = x; return r; })); };
      $('#wscan').onclick = () => C.scanOnce(code => { $('#wc').value = code; const p = C.matchProduct(code); if (p) { $('#wm').value = C.modelTokens(p.name)[0] || p.name; $('#wt').value = C.termOf(p); } });
      $('#wpick').onclick = () => pickProduct(p => { $('#wm').value = C.modelTokens(p.name)[0] || p.name; $('#wt').value = C.termOf(p); });
      const wrongUI = () => { $('#wwrong').style.display = w.smsCode && w.smsCode !== $('#wc').value.trim().toUpperCase() ? '' : 'none'; };
      $('#wc').addEventListener('input', wrongUI); wrongUI();
      $('#wfix').onclick = async () => { read(); const s = shop(), u = unlocked() || {}, kd = kdOf();
        await C.copy(`NHỜ SỬA KÍCH HOẠT BẢO HÀNH – ${s.name || u.name || ''}\nĐã gửi SMS kích hoạt nhầm mã: ${w.smsCode}\nMã đúng: ${w.code.toUpperCase()}\nModel: ${w.model} · Bán ngày ${C.dmy(w.saleDate)}`, 'Đã copy tin. Dán vào Zalo và gửi.');
        window.open(kd ? kdZalo(kd) : (D.kit?.order?.zalo || C.zaloUrl()), '_blank'); };
      $('#wsms').onclick = e => { e.preventDefault(); read(); if (!w.code) { toast('Cần mã tem bảo hành'); return; } $('#ws').value = WAR_STATUS[1]; w.smsCode = w.code.toUpperCase(); saveW(); location.href = smsLink(kit.smsTo, kit.smsBody.replace('{code}', w.code.toUpperCase())); };
      $('#wf').onsubmit = e => { e.preventDefault(); saveW(); toast('Đã lưu vào sổ bảo hành'); C.go('dl-bh'); };
      $('#wslip').onclick = () => { read(); if (!w.code || !w.model) { toast('Cần mã tem bảo hành và model'); return; } C.print(warrantyPaper(w)); };
      $('#wshare').onclick = () => { read(); const s = shop(); C.share(`PHIẾU BẢO HÀNH CAVS\nSản phẩm: ${w.model}\nMã tem: ${w.code}\nKhách: ${w.customer} · ${w.phone}\nNgày mua: ${C.dmy(w.saleDate)}\nThời hạn: ${w.termMonths} tháng (dự kiến đến ${C.dmy(expiry(w))})\nNơi mua: ${s.name} · ${s.phone}\nTra cứu: ${D.info?.warrantyUrl || 'https://baohanh.nhathoang.vn/'}`); };
      const d = $('#wdel'); if (d) d.onclick = () => { if (!confirm('Xóa máy này khỏi sổ bảo hành?' + (w.smsCode ? '\nBảo hành đã kích hoạt ở CAVS vẫn giữ. Gửi nhầm mã thì bấm "Báo CAVS sửa mã" trước.' : ''))) return; const l = store.get('warranty', []); l.splice(+idx, 1); store.set('warranty', l); C.go('dl-bh'); };
    },
  };
});

R['yeu-cau-'] = R['yeu-cau'];
C.start();
}
