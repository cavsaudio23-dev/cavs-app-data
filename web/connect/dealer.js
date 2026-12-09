/* CAVS Connect – bản web. Khu vực đại lý: mở khóa bằng mã, báo giá, gợi ý cấu hình, ảnh quảng cáo,
   QR cửa hàng, tài liệu bán hàng, preset & tài liệu, đặt hàng, bảo hành điện tử.
   Dữ liệu riêng (báo giá, sổ bảo hành) lưu trong trình duyệt của máy đang dùng (như app lưu trên điện thoại).
   Đặt hàng & công nợ: kết nối Nhật Hoàng Work bằng mã NH-… do nhân viên kinh doanh cấp (đơn, công nợ lưu trên máy chủ công ty). */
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
const unlocked = () => {
  const u = store.get('dealer', null);
  if (u) { const k = (D.keys?.keys || []).find(x => x.id === u.id); if (!(k && (k.active === false || (k.exp && new Date() > new Date(new Date(k.exp).getTime() + 864e5))))) return u; }
  const w = work(); return w ? { id: '', name: w.profile?.name || '', exp: null, work: true } : null;
};

/* ---------- kết nối Nhật Hoàng Work (mã NH-…): đặt hàng thẳng cho KD, xem công nợ, theo dõi đơn ---------- */
const WCODE = /NH[\s\-_.]?([2-9A-HJKMNP-TV-Z]{4})[\s\-_.]?([2-9A-HJKMNP-TV-Z]{4})[\s\-_.]?([2-9A-HJKMNP-TV-Z]{4})(?![0-9A-Z])/g;
const normApi = raw => { try { let s = String(raw || '').trim(); const u = new URL(s); if (u.protocol !== 'https:' || !u.host) return null; s = s.replace(/\/+$/, ''); if (s.endsWith('/api/v1')) s = s.slice(0, -7); return s; } catch (_) { return null; } };
/** Mã NH từ mã gõ tay, QR (cavsconnect://dealer-link?code=…&api=…), đường link hoặc nguyên tin nhắn NVKD gửi. */
const parseWork = raw => {
  const t = String(raw || '').trim(), up = t.toUpperCase(); let m = null;
  for (const x of up.matchAll(WCODE)) { if (x.index > 0 && /[0-9A-Z]/.test(up[x.index - 1])) continue; m = x; break; }
  if (!m) return null;
  const a = /[?&#]api=([^&#\s]+)/.exec(t); let api = null; if (a) { try { api = normApi(decodeURIComponent(a[1])); } catch (_) {} }
  return { code: `NH-${m[1]}-${m[2]}-${m[3]}`, api };
};
const work = () => { const w = store.get('work', null); return w && w.token && w.api ? w : null; };
async function wfetch(api, token, method, path, body) {
  let r;
  try {
    r = await fetch(`${api}/api/v1${path}${path.includes('?') ? '&' : '?'}forceFunctionRegion=ap-southeast-1`, { method,
      headers: { accept: 'application/json', ...(token ? { authorization: 'Dealer ' + token } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined });
  } catch (_) { throw { status: 0, message: 'Không có mạng hoặc không kết nối được máy chủ công ty.' }; }
  let j = null; try { j = await r.json(); } catch (_) {}
  if (!r.ok) throw { status: r.status, code: j?.error?.code, message: j?.error?.message || `Máy chủ báo lỗi ${r.status}. Thử lại sau.` };
  return j ? j.data : null;
}
const wget = path => { const w = work(); return wfetch(w.api, w.token, 'GET', path); };
const wpost = (path, body) => { const w = work(); return wfetch(w.api, w.token, 'POST', path, body || {}); };
const WNOTICE = 'Máy này đã bị thu hồi quyền đặt hàng và xem công nợ. Xin mã mới từ nhân viên kinh doanh.';
const wdrop = () => { store.set('work', null); store.set('workCache', null); store.set('workNotice', WNOTICE); };
async function linkWork(input) {
  const api = input.api || normApi(D.kit?.work_api) || work()?.api;
  if (!api) return 'Máy chưa biết địa chỉ máy chủ công ty. Bấm đường link trong tin nhắn nhân viên kinh doanh gửi, hoặc dán nguyên tin nhắn vào ô mã.';
  try {
    const dev = `${navigator.userAgentData?.platform || navigator.platform || 'Máy'} · trình duyệt`.slice(0, 100);
    const d = await wfetch(api, null, 'POST', '/dealer/link', { code: input.code, device: dev });
    const old = work();
    store.set('work', { api, token: d.token, profile: d.dealer || {}, at: new Date().toISOString() }); store.set('workNotice', null);
    if (old && old.token !== d.token) wfetch(old.api, old.token, 'POST', '/dealer/logout', {}).catch(() => {});
    const s = shop(); let ch = false;
    for (const [k, v] of [['name', d.dealer?.name], ['phone', d.dealer?.phone], ['address', d.dealer?.address]]) if (!s[k] && v) { s[k] = v; ch = true; }
    if (ch) store.set('shop', s);
    return null;
  } catch (e) { return e.message || 'Không kết nối được máy chủ công ty.'; }
}
const unlinkWork = () => { const w = work(); if (w) wfetch(w.api, w.token, 'POST', '/dealer/logout', {}).catch(() => {}); store.set('work', null); store.set('workCache', null); };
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
      <p class="small mut" style="text-align:center">Tạo báo giá cho khách, đặt hàng, xem công nợ, sổ bảo hành, tài liệu bán hàng và gợi ý cấu hình.</p>
      ${store.get('workNotice', null) ? `<div class="warn">${esc(store.get('workNotice', ''))}</div>` : ''}
      <form id="unl" class="card"><label class="l" for="code" style="margin-top:0">Mã đại lý</label><input class="f" id="code" placeholder="CAVS-XXXX-… hoặc NH-XXXX-…" autocomplete="off" autocapitalize="characters" spellcheck="false">
        <div id="umsg" class="small" style="margin:8px 0;color:var(--red)"></div><button class="btn full" id="ubtn">Mở khóa</button></form>
      <p class="small mut">Mỗi đại lý có một mã riêng do phòng kinh doanh CAVS cấp. Mã NH-… dùng 1 lần cho 1 máy, mở thêm đặt hàng và công nợ (dán được nguyên tin nhắn nhân viên gửi). Không chia sẻ mã cho người ngoài: mã bị lộ sẽ bị thu hồi.</p>
      <a class="btn full alt" href="${esc(D.info?.contact?.dealerSignup || 'https://cavsaudio.vn')}" target="_blank" rel="noopener">Chưa là đại lý? Đăng ký làm đại lý CAVS</a>`,
    after() {
      $('#unl').onsubmit = async e => {
        e.preventDefault(); $('#ubtn').textContent = 'Đang kiểm tra…';
        const wl = parseWork($('#code').value);
        if (wl) {
          const err = await linkWork(wl); $('#ubtn').textContent = 'Mở khóa';
          if (err) { $('#umsg').textContent = err; return; }
          toast('Đã kết nối ' + (work()?.profile?.name || '')); C.render(); return;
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
const tile = (href, icon, title, sub, badge) => `<a class="card li" href="${href}"><span class="ic">${icon}</span><span class="grow"><b>${title}</b>${badge ? ` <span class="pill o">${badge}</span>` : ''}<br><span class="small mut">${sub}</span></span><span class="go">›</span></a>`;
R['dl'] = guard(() => {
  const u = unlocked(), s = shop(), qs = store.get('quotes', []), os = store.get('orders', []), ws = store.get('warranty', []), w = work();
  const sub = [u.id ? `Mã đại lý ${esc(u.id)}${u.exp ? ' · hiệu lực đến ' + C.dmy(u.exp) : ''}` : '', w ? `Đã kết nối đặt hàng${w.profile?.tier ? ' · hạng ' + esc(w.profile.tier) : ''}` : ''].filter(Boolean).join(' · ');
  return {
    title: 'Khu vực đại lý', tab: 'dai-ly',
    html: `<div class="card" style="background:var(--navy);color:#fff;border:0"><div class="tiny" style="opacity:.8">${sub}</div><b style="font-size:18px">${esc(s.name || u.name)}</b>
        <div><a href="#dl-shop" style="color:#fff;font-size:14px">${s.phone ? esc(s.phone) + ' · ' : ''}Sửa thông tin cửa hàng</a></div></div>
      <h3>Bán hàng</h3>
      ${tile('#dl-bg', '₫', 'Tạo báo giá', 'Thiết bị, chiết khấu, lắp đặt, phụ kiện, chi phí khác', qs.length ? qs.length + ' báo giá' : '')}
      ${tile('#dl-gy', '✦', 'Gợi ý cấu hình', 'Theo nhu cầu và diện tích phòng')}
      ${tile('#dl-anh', '▣', 'Ảnh quảng cáo', 'Ảnh sản phẩm + thông tin, QR cửa hàng để đăng MXH')}
      ${tile('#dl-qr', '⌗', 'Mã QR cửa hàng', 'In dán tại quầy, khách quét là liên hệ')}
      ${tile('#dl-kit', '❐', 'Tài liệu bán hàng', 'Ảnh thật, mô tả, caption mẫu')}
      ${tile('#dl-file', '⇩', 'Preset & tài liệu', 'Preset vang số, catalogue, hướng dẫn, CQ')}
      <h3>Với CAVS</h3>
      ${w ? tile('#dl-cn', '≡', 'Đơn hàng & công nợ', 'Đặt thẳng cho kinh doanh, xem công nợ, theo dõi đơn')
        : tile('#dl-cn', '⛓', 'Kết nối đặt hàng & công nợ', 'Nhập mã NH-… nhân viên kinh doanh cấp')}
      ${!w || os.length ? tile('#dl-dh', '⇢', w ? 'Đơn gửi qua Zalo (cũ)' : 'Đặt hàng qua Zalo', w ? 'Đơn tự lưu trên máy trước khi kết nối' : 'Gửi đơn cho phòng kinh doanh qua tin nhắn', os.length ? os.length + ' đơn' : '') : ''}
      ${tile('#dl-bh', '✓', 'Bảo hành điện tử', 'Kích hoạt khi bán, sổ bảo hành khách', ws.length ? ws.length + ' máy' : '')}
      <div class="warn">${w ? 'Đơn hàng & công nợ lưu trên máy chủ công ty. Báo giá, sổ bảo hành' : 'Báo giá, đơn hàng, sổ bảo hành'} lưu trong trình duyệt của máy này. Đổi máy, xóa dữ liệu trình duyệt sẽ mất: xuất hoặc gửi những gì cần giữ.</div>
      <div class="row"><button class="btn alt" id="bk">Sao lưu dữ liệu</button><button class="btn alt" id="rs">Khôi phục</button><button class="btn red" id="out">Thoát khu vực đại lý</button></div>
      <input type="file" id="rsf" accept=".json,application/json" hidden>`,
    after() {
      $('#out').onclick = () => C.modal(`<h3 style="margin-top:0">Thoát khu vực đại lý?</h3><p class="small">${w ? 'Máy sẽ ngắt kết nối đặt hàng & công nợ; muốn dùng lại cần xin mã mới từ nhân viên kinh doanh. Báo giá, sổ bảo hành vẫn giữ trên máy.' : 'Lần sau cần nhập lại mã. Báo giá, đơn, sổ bảo hành vẫn giữ trên máy.'}</p><div class="row"><button class="btn alt" data-close>Hủy</button><button class="btn" id="okOut">Thoát</button></div>`) || ($('#okOut').onclick = () => { store.set('dealer', null); unlinkWork(); C.closeModal(); C.go('dai-ly'); });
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

/* ---------- Báo giá ---------- */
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
    <h1 style="text-align:center;font-size:24px;margin:16px 0 4px">BÁO GIÁ</h1><p style="text-align:center;margin:0">Số ${esc(q.number)} · Ngày ${C.dmy(q.created)} · Hiệu lực đến ${C.dmy(new Date(q.created).getTime() + q.validDays * 864e5)}</p>
    <p><b>Khách hàng:</b> ${esc(q.customer || '…')}${q.customerPhone ? ' · ' + esc(q.customerPhone) : ''}<br><b>Địa chỉ lắp đặt:</b> ${esc(q.customerAddress || '…')}</p>
    <table><tr><th>STT</th><th>Thiết bị</th><th class="r">SL</th><th class="r">Đơn giá</th><th class="r">Thành tiền</th></tr>${rows(q.items)}
    <tr><td colspan="4" class="r"><b>Tiền thiết bị</b></td><td class="r"><b>${vnd(t.eq)}</b></td></tr>
    ${t.disc ? `<tr><td colspan="4" class="r">${esc(discLabel(q))}</td><td class="r">-${vnd(t.disc)}</td></tr>` : ''}
    ${q.accessories.length ? `<tr><th colspan="5">Phụ kiện</th></tr>${rows(q.accessories)}` : ''}
    ${q.install.amount ? `<tr><td colspan="4" class="r">${esc(q.install.name)}</td><td class="r">${vnd(q.install.amount)}</td></tr>` : ''}
    ${q.others.filter(f => f.amount).map(f => `<tr><td colspan="4" class="r">${esc(f.name)}</td><td class="r">${vnd(f.amount)}</td></tr>`).join('')}
    <tr><td colspan="4" class="r"><b style="font-size:15px">TỔNG CỘNG</b></td><td class="r"><b style="font-size:15px">${vnd(t.total)}</b></td></tr></table>
    <p><i>(${esc(inWords(t.total))})</i></p>${q.vatNote ? `<p>${esc(q.vatNote)}</p>` : ''}${q.note ? `<p><b>Ghi chú:</b> ${esc(q.note)}</p>` : ''}
    <p style="font-size:12px;color:#555">Thiết bị chính hãng CAVS Professional Audio, bảo hành theo chính sách CAVS, tra cứu tại baohanh.nhathoang.vn.</p>
    <table style="border:0;margin-top:30px"><tr><td style="border:0;text-align:center">Khách hàng</td><td style="border:0;text-align:center">${esc(s.name || 'Cửa hàng')}</td></tr></table></div>`;
}
const newQuote = items => { const qs = store.get('quotes', []); return { number: docNo('BG', qs), created: new Date().toISOString(), customer: '', customerPhone: '', customerAddress: '', items: items || [], accessories: [], install: { name: 'Công lắp đặt', amount: 0 }, others: [], discountKind: 'percent', discountValue: 0, validDays: 15, vatNote: 'Giá chưa gồm VAT', note: '' }; };
const saveQuote = q => { const qs = store.get('quotes', []); const i = qs.findIndex(x => x.number === q.number); if (i >= 0) qs[i] = q; else qs.unshift(q); store.set('quotes', qs); };
C.newQuoteWith = items => { const q = newQuote(items); saveQuote(q); C.go('dl-bg-' + q.number); };
R['dl-bg'] = guard(() => {
  const qs = store.get('quotes', []);
  return {
    title: 'Báo giá', tab: 'dai-ly',
    html: `${needShop('in báo giá')}<button class="btn full" id="nq">+ Tạo báo giá mới</button><h3>Đã lưu</h3>
      ${qs.map(q => `<a class="card li" href="#dl-bg-${esc(q.number)}"><span class="grow"><b>${esc(q.customer || 'Khách lẻ')}</b><br><span class="small mut">${esc(q.number)} · ${C.dmy(q.created)} · ${q.items.length} thiết bị</span></span><b style="color:var(--navy);white-space:nowrap">${vnd(qTotals(q).total)}đ</b></a>`).join('') || '<p class="mut small">Chưa có báo giá nào.</p>'}`,
    after() { $('#nq').onclick = () => C.newQuoteWith([]); },
  };
});
R['dl-bg-'] = guard(numb => {
  const q = store.get('quotes', []).find(x => x.number === numb); if (!q) return { title: 'Báo giá', html: '<div class="load">Không thấy báo giá.</div>' };
  const kit = D.kit || {};
  const lineRow = (l, i, kind) => `<div class="line"><input class="f" data-k="${kind}" data-i="${i}" data-f="name" value="${esc(l.name)}" placeholder="Tên thiết bị"><input class="f" data-k="${kind}" data-i="${i}" data-f="qty" inputmode="decimal" value="${l.qty}" aria-label="Số lượng"><input class="f" data-k="${kind}" data-i="${i}" data-f="price" inputmode="numeric" value="${l.price ? vnd(l.price) : ''}" placeholder="Đơn giá" aria-label="Đơn giá"><button class="xbtn" data-del="${kind}" data-i="${i}" aria-label="Xóa dòng">×</button></div>`;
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
        <label class="l" for="qa">Địa chỉ lắp đặt</label><input class="f" id="qa" value="${esc(q.customerAddress)}"></div>
      <div class="card"><div class="row"><b class="grow">Thiết bị</b><button class="btn sm" id="addP">+ Chọn từ danh mục</button><button class="btn sm alt" id="addL">+ Thiết bị khác</button></div>
        <div class="tiny mut" style="margin:8px 0 4px">Tên thiết bị · số lượng · đơn giá (đ)</div><div id="qItems"></div>
        <label class="l">Chiết khấu cho khách</label><div class="row"><select class="f" id="dk" style="width:auto"><option value="percent">%</option><option value="amount">Số tiền</option></select><input class="f grow" id="dv" inputmode="decimal" value="${q.discountValue || ''}" placeholder="0"></div></div>
      <div class="card"><b>Phụ kiện</b><div id="qAcc" style="margin-top:8px"></div><div class="chips" style="flex-wrap:wrap">${(kit.accessories || []).map(a => `<button class="chip" data-acc="${esc(a)}">+ ${esc(a)}</button>`).join('')}</div></div>
      <div class="card"><b>Công lắp đặt</b><input class="f" id="qi" inputmode="numeric" style="margin-top:8px" value="${q.install.amount ? vnd(q.install.amount) : ''}" placeholder="0">
        <b style="display:block;margin-top:12px">Chi phí khác</b><div id="qOth" style="margin-top:8px"></div><div class="chips" style="flex-wrap:wrap">${[...(kit.fees || []), 'Khoản khác'].map(a => `<button class="chip" data-fee="${esc(a)}">+ ${esc(a)}</button>`).join('')}</div></div>
      <div class="card"><b>Điều khoản</b><select class="f" id="vat" style="margin-top:8px"><option>Giá chưa gồm VAT</option><option>Giá đã gồm VAT</option><option value="">Không ghi VAT</option></select>
        <label class="l" for="qn">Ghi chú</label><textarea class="f" id="qn">${esc(q.note)}</textarea></div>
      <div class="card"><b>Tóm tắt</b><div id="qSum" style="margin-top:6px"></div></div>
      <div class="row"><button class="btn" id="pr">In / lưu PDF</button><button class="btn alt" id="sh">Gửi khách</button><button class="btn alt" id="cp">Copy nội dung</button><button class="btn red" id="dq">Xóa</button></div>`,
    after() {
      $('#dk').value = q.discountKind; $('#vat').value = q.vatNote;
      draw();
      const bind = (id, fn) => $(id).addEventListener('input', e => { fn(e.target.value); save(); draw(); });
      bind('#qc', v => q.customer = v); bind('#qp', v => q.customerPhone = v); bind('#qa', v => q.customerAddress = v); bind('#qv', v => q.validDays = Math.max(1, parseInt(v) || 15));
      bind('#dv', v => q.discountValue = dec(v)); $('#dk').onchange = e => { q.discountKind = e.target.value; save(); draw(); };
      bind('#qi', v => q.install.amount = Math.round(num(v))); $('#vat').onchange = e => { q.vatNote = e.target.value; save(); };
      bind('#qn', v => q.note = v);
      $('#main').addEventListener('change', e => { const t = e.target; if (!t.dataset.k) return; const o = q[t.dataset.k][+t.dataset.i]; const f = t.dataset.f; o[f === 'fname' ? 'name' : f] = (f === 'name' || f === 'fname') ? t.value : f === 'qty' ? (dec(t.value) || 1) : Math.round(num(t.value)); save(); draw(); });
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
R['dl-anh-'] = guard(id => {
  const p = C.prodById(id), g = D.guideById[id]; if (!p || !g) return { title: 'Ảnh quảng cáo', html: '<div class="load">Chưa có ảnh cho sản phẩm này.</div>' };
  const st = Object.assign({ size: 'p45', bg: 'navy', head: 0, price: false, priceText: C.money(p.price).replace(' đ', 'đ'), qr: true }, store.get('banner', {}));
  const imgs = [...(g.views || []).map(v => v.img), g.img];
  let imgI = 0;
  async function paint() {
    const [, W, H] = SIZES[st.size], [c1, c2, ink] = BGS[st.bg], s = shop(), cv = $('#bn');
    cv.width = W; cv.height = H; const x = cv.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, c1); gr.addColorStop(1, c2); x.fillStyle = gr; x.fillRect(0, 0, W, H);
    try { const lg = await loadImg(st.bg === 'white' ? '../assets/cavs-logo-black.png' : '../assets/cavs-logo-white.png'); const lh = 92; x.drawImage(lg, 60, 56, lg.width * lh / lg.height, lh); } catch (_) {}
    x.fillStyle = '#f26b1d'; const bw = 330; x.beginPath(); x.roundRect(W - bw - 60, 70, bw, 64, 32); x.fill(); x.fillStyle = '#fff'; x.font = '700 30px "Be Vietnam Pro",sans-serif'; x.textAlign = 'center'; x.fillText('ĐẠI LÝ CHÍNH HÃNG', W - bw / 2 - 60, 113);
    const footH = 230, top = 190, areaH = H - top - footH - (st.size === 'st' ? 380 : 230);
    try {
      const im = await loadImg('../../guides/' + imgs[imgI]); const sc = Math.min((W - 120) / im.width, areaH / im.height); const iw = im.width * sc, ih = im.height * sc;
      x.save(); x.fillStyle = st.bg === 'white' ? '#fff' : '#ffffff'; x.globalAlpha = st.bg === 'white' ? 0 : 1; x.beginPath(); x.roundRect((W - iw) / 2 - 24, top + (areaH - ih) / 2 - 24, iw + 48, ih + 48, 28); x.fill(); x.restore();
      x.drawImage(im, (W - iw) / 2, top + (areaH - ih) / 2, iw, ih);
    } catch (_) {}
    let y = top + areaH + 90; x.textAlign = 'left'; x.fillStyle = ink;
    x.font = '800 62px "Be Vietnam Pro",sans-serif'; x.fillText(HEADS[st.head], 60, y);
    y += 62; x.font = '500 38px "Be Vietnam Pro",sans-serif'; x.globalAlpha = .9; x.fillText(p.name.length > 46 ? p.name.slice(0, 45) + '…' : p.name, 60, y); x.globalAlpha = 1;
    if (st.price && st.priceText) { y += 70; x.fillStyle = '#f26b1d'; x.font = '800 54px "Be Vietnam Pro",sans-serif'; x.fillText(st.priceText, 60, y); }
    x.fillStyle = st.bg === 'white' ? '#13294b' : '#ffffff'; x.globalAlpha = st.bg === 'white' ? 1 : .12; x.fillRect(0, H - footH, W, footH); x.globalAlpha = 1;
    x.fillStyle = st.bg === 'white' ? '#fff' : '#fff'; x.font = '800 44px "Be Vietnam Pro",sans-serif'; x.fillText((s.name || 'Tên cửa hàng').slice(0, 32), 60, H - footH + 72);
    x.font = '500 34px "Be Vietnam Pro",sans-serif'; if (s.phone) x.fillText('☎ ' + s.phone, 60, H - footH + 126);
    if (s.address) { x.font = '400 28px "Be Vietnam Pro",sans-serif'; x.fillText(s.address.slice(0, 48), 60, H - footH + 176); }
    const qt = shopQrText(s); if (st.qr && qt) x.drawImage(qrCanvas(qt, 190), W - 230, H - footH + 20);
    x.font = '600 24px "Be Vietnam Pro",sans-serif'; x.textAlign = 'right'; x.globalAlpha = .75; x.fillStyle = st.bg === 'white' ? '#13294b' : '#fff'; x.fillText('CHÍNH HÃNG · cavsaudio.vn', W - 60, H - footH - 24); x.globalAlpha = 1;
  }
  const seg = (k, opts) => `<div class="chips" style="flex-wrap:wrap" data-seg="${k}">${opts.map(([v, l]) => `<button class="chip ${String(st[k]) === String(v) ? 'on' : ''}" data-v="${v}">${esc(l)}</button>`).join('')}</div>`;
  return {
    title: 'Ảnh quảng cáo cho sản phẩm', tab: 'dai-ly',
    html: `${needShop('in lên ảnh')}<canvas class="banner" id="bn"></canvas>
      <div class="row" style="justify-content:center;margin:12px 0"><button class="btn" id="bsv">Lưu vào máy</button><button class="btn alt" id="bsh">Đăng / chia sẻ</button></div>
      <div class="card"><b>Khổ ảnh</b>${seg('size', Object.entries(SIZES).map(([k, v]) => [k, v[0]]))}<b>Màu nền</b>${seg('bg', [['navy', 'Xanh navy'], ['black', 'Đen'], ['white', 'Trắng']])}
        <b>Tiêu đề</b>${seg('head', HEADS.map((h, i) => [i, h]))}${imgs.length > 1 ? `<b>Ảnh</b>${seg('img', imgs.map((_, i) => [i, 'Ảnh ' + (i + 1)]))}` : ''}
        <b>Hiển thị</b><label class="row small" style="margin:8px 0"><input type="checkbox" id="bpr" ${st.price ? 'checked' : ''}> Hiện giá <span class="mut tiny">(mặc định tắt vì giá mỗi nơi khác nhau)</span></label>
        <input class="f" id="bpt" value="${esc(st.priceText)}" placeholder="VD: 11.000.000đ hoặc Liên hệ">
        <label class="row small" style="margin:8px 0"><input type="checkbox" id="bqr" ${st.qr ? 'checked' : ''}> QR cửa hàng trên ảnh</label></div>`,
    after() {
      paint();
      $('#main').addEventListener('click', e => { const b = e.target.closest('[data-seg] [data-v]'); if (!b) return; const k = b.closest('[data-seg]').dataset.seg; if (k === 'img') imgI = +b.dataset.v; else st[k] = k === 'head' ? +b.dataset.v : b.dataset.v; b.parentNode.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b)); store.set('banner', { size: st.size, bg: st.bg, head: st.head, price: st.price, qr: st.qr }); paint(); });
      $('#bpr').onchange = e => { st.price = e.target.checked; paint(); }; $('#bpt').oninput = e => { st.priceText = e.target.value; paint(); }; $('#bqr').onchange = e => { st.qr = e.target.checked; paint(); };
      const blob = () => new Promise(ok => $('#bn').toBlob(ok, 'image/jpeg', .92));
      $('#bsv').onclick = async () => C.download(await blob(), `CAVS-${p.id}-${st.size}.jpg`);
      $('#bsh').onclick = async () => C.share(p.name, [new File([await blob()], `CAVS-${p.id}.jpg`, { type: 'image/jpeg' })]);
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
    html: `<p class="small mut">Đơn gửi cho phòng kinh doanh qua Zalo / tin nhắn. Giá theo chính sách đại lý, KD xác nhận lại.</p><button class="btn full" id="no">+ Tạo đơn mới</button><h3>Đơn đã tạo</h3>
      ${os.map(o => `<a class="card li" href="#dl-dh-${esc(o.number)}"><span class="grow"><b>${esc(o.number)}</b> <span class="pill ${o.status === 'Đã nhận hàng' ? 'g' : o.status === 'Đã hủy' ? '' : 'o'}">${esc(o.status)}</span><br><span class="small mut">${C.dmy(o.created)} · ${o.lines.length} mã · ${o.lines.reduce((x, l) => x + l.qty, 0)} sp</span></span><span class="go">›</span></a>`).join('') || '<p class="mut small">Chưa có đơn nào.</p>'}`,
    after() { $('#no').onclick = () => { const s = shop(); const o = { number: docNo('DH', store.get('orders', [])), created: new Date().toISOString(), lines: [], receiver: s.name, phone: s.phone, address: s.address, wantDate: '', note: '', status: 'Đã gửi', draft: true }; saveOrder(o); C.go('dl-dh-' + o.number); }; },
  };
});
R['dl-dh-'] = guard(numb => {
  const o = store.get('orders', []).find(x => x.number === numb); if (!o) return { html: '<div class="load">Không thấy đơn.</div>' };
  const cfg = D.kit?.order || {}, I = D.info || {};
  const zalo = cfg.zalo || C.zaloUrl(), zl = cfg.zaloLabel || 'Zalo CAVS', email = cfg.email || I.contact?.email || '', phones = cfg.phones || (I.contact?.offices || []).map(x => ({ label: x.name, phone: x.phone }));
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
      <button class="btn full" id="osend">${o.draft ? 'Gửi đơn qua Zalo' : 'Gửi lại qua Zalo'}</button>
      <div class="row" style="margin-top:10px"><button class="btn alt" id="oshare">Chia sẻ</button>${email ? `<a class="btn alt" id="omail" href="#">Email</a>` : ''}${phones.map(p => `<a class="btn alt" href="tel:${esc(C.tel(p.phone))}">Gọi KD ${esc(p.label.replace(/^Văn phòng\s*/i, ''))}</a>`).join('')}<button class="btn red" id="odel">Xóa đơn</button></div>`,
    after() {
      draw();
      $('#oa').onclick = () => pickProduct(p => { o.lines.push({ name: p.name, qty: 1, pid: p.id }); draw(); });
      $('#ol').addEventListener('input', e => { const i = e.target.dataset.q; if (i != null) { o.lines[+i].qty = Math.max(1, parseInt(e.target.value) || 1); save(); } });
      $('#ol').addEventListener('click', e => { const x = e.target.closest('[data-x]'); if (x) { o.lines.splice(+x.dataset.x, 1); draw(); } });
      for (const [id, k] of [['#or', 'receiver'], ['#op', 'phone'], ['#od', 'address'], ['#on', 'note'], ['#ow', 'wantDate']]) $(id).oninput = e => { o[k] = e.target.value; save(); };
      $('#os').onchange = e => { o.status = e.target.value; save(); };
      const valid = () => { if (!o.lines.length) { toast('Thêm ít nhất 1 sản phẩm'); return false; } if (!o.address || !o.phone) { toast('Điền địa chỉ giao và số điện thoại người nhận'); return false; } return true; };
      $('#osend').onclick = async () => { if (!valid()) return; o.draft = false; save(); await C.copy(orderText(o), `Đã copy đơn. Trong ${zl}, dán và gửi.`); window.open(zalo, '_blank'); };
      $('#oshare').onclick = () => valid() && C.share(orderText(o), null, 'Đơn ' + o.number);
      const m = $('#omail'); if (m) m.onclick = e => { e.preventDefault(); if (valid()) location.href = `mailto:${email}?subject=${encodeURIComponent('Đơn đặt hàng ' + o.number)}&body=${encodeURIComponent(orderText(o))}`; };
      $('#odel').onclick = () => { store.set('orders', store.get('orders', []).filter(x => x.number !== o.number)); history.back(); };
    },
  };
});

/* ---------- Đơn hàng & công nợ (Nhật Hoàng Work) ---------- */
const wtime = d => { d = new Date(d); return `${two(d.getHours())}:${two(d.getMinutes())} ${two(d.getDate())}/${two(d.getMonth() + 1)}`; };
const qtyT = q => Number.isInteger(+q) ? String(+q) : String(+q).replace('.', ',');
const toneOf = o => ['Đã giao', 'Hoàn tất'].includes(o.status_label) ? 'g' : ['Đã hủy', 'KD không nhận'].includes(o.status_label) ? 'bad' : 'o';
const wpill = o => { const t = toneOf(o); return `<span class="pill ${t === 'bad' ? '' : t}"${t === 'bad' ? ' style="background:#fdecea;color:var(--red)"' : ''}>${esc(o.status_label || o.status)}</span>`; };
const debtHtml = (d, link) => {
  if (!d) return '';
  const lim = d.credit_limit, room = lim == null ? null : lim - d.balance;
  const notes = [d.as_of ? 'Sổ kế toán đến ' + C.dmy(d.as_of) : '', d.unposted_sales ? `đã cộng ${vnd(d.unposted_sales)} đ đơn mới` : '', d.unposted_receipts ? `đã trừ ${vnd(d.unposted_receipts)} đ tiền đã trả` : ''].filter(Boolean).join(' · ');
  return `<${link ? 'a href="#dl-cn-no"' : 'div'} class="card" style="display:block;color:inherit;text-decoration:none">
    <div class="small mut"><b>Công nợ hiện tại</b>${link ? '<span style="float:right;color:var(--navy);font-weight:700">Chi tiết 90 ngày ›</span>' : ''}</div>
    <div style="font-size:24px;font-weight:800;color:var(--navy)">${d.balance < 0 ? 'Dư có ' + vnd(-d.balance) : vnd(d.balance)} đ</div>
    ${d.overdue > 0 ? `<div class="small" style="color:var(--red);font-weight:700">Quá hạn ${vnd(d.overdue)} đ${d.oldest_due_date ? ' · hạn sớm nhất ' + C.dmy(d.oldest_due_date) : ''}</div>` : ''}
    ${lim != null ? `<div class="small" style="${room < 0 ? 'color:var(--red)' : ''}">Hạn mức ${vnd(lim)} đ · ${room >= 0 ? 'còn ' + vnd(room) : 'đã vượt ' + vnd(-room)} đ</div>` : ''}
    ${notes ? `<div class="tiny mut" style="margin-top:4px">${notes}</div>` : ''}</${link ? 'a' : 'div'}>`;
};
/** Trang nhập mã NH khi chưa kết nối (đã mở khu đại lý bằng mã CAVS). */
const linkForm = () => ({
  title: 'Kết nối đặt hàng', tab: 'dai-ly',
  html: `<h2 style="text-align:center">Đặt hàng & xem công nợ với công ty</h2>
    <p class="small mut" style="text-align:center">Đặt hàng thẳng cho phòng kinh doanh, xem công nợ, theo dõi đơn đến khi giao. Không cần gọi hay nhắn tin riêng.</p>
    <form id="wlf" class="card"><label class="l" for="wcode" style="margin-top:0">Mã kết nối</label><input class="f" id="wcode" placeholder="NH-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false">
      <div id="wmsg" class="small" style="margin:8px 0;color:var(--red)"></div><button class="btn full" id="wbtn">Kích hoạt</button></form>
    <p class="small mut">Mã do nhân viên kinh doanh phụ trách cấp, dùng 1 lần cho 1 máy và có hạn dùng. Gõ mã, hoặc dán nguyên tin nhắn nhân viên gửi vào ô trên.</p>`,
  after() {
    $('#wlf').onsubmit = async e => {
      e.preventDefault(); const inp = parseWork($('#wcode').value);
      if (!inp) { $('#wmsg').textContent = 'Mã gồm chữ NH và 12 ký tự, dạng NH-XXXX-XXXX-XXXX.'; return; }
      $('#wbtn').textContent = 'Đang kết nối…'; const err = await linkWork(inp); $('#wbtn').textContent = 'Kích hoạt';
      if (err) { $('#wmsg').textContent = err; return; }
      toast('Đã kết nối ' + (work()?.profile?.name || '')); C.render();
    };
  },
});
// Đường link trong tin nhắn NVKD gửi: #dl-link-code=NH-…&api=… (mở được trước khi mở khóa)
R['dl-link-'] = p => {
  const inp = parseWork(p);
  if (!inp) return { title: 'Kết nối đặt hàng', tab: 'dai-ly', html: '<div class="load">Đường link không có mã kết nối. Xin nhân viên kinh doanh gửi lại.</div>' };
  const app = `cavsconnect://dealer-link?code=${encodeURIComponent(inp.code)}${inp.api ? '&api=' + encodeURIComponent(inp.api) : ''}`;
  const w = work();
  return {
    title: 'Kết nối đặt hàng', tab: 'dai-ly',
    html: `<h2 style="text-align:center">Kết nối đặt hàng & công nợ</h2>
      <div class="card"><div class="small mut">Mã kết nối</div><b style="font-size:20px;letter-spacing:1px">${esc(inp.code)}</b>
        ${w ? `<p class="small">Máy đang kết nối: ${esc(w.profile?.name || '')}. Kích hoạt mã mới sẽ thay kết nối cũ.</p>` : ''}
        <div id="lmsg" class="small" style="margin:8px 0;color:var(--red)"></div>
        <button class="btn full" id="lgo">Kích hoạt trên trình duyệt này</button>
        <a class="btn full alt" style="margin-top:8px" href="${esc(app)}">Mở bằng app CAVS Connect (Android)</a></div>
      <p class="small mut">Mã chỉ dùng 1 lần: chọn kích hoạt trên trình duyệt này <b>hoặc</b> mở bằng app. Dùng app thì đặt hàng, xem công nợ ngay trên điện thoại.</p>`,
    after() {
      $('#lgo').onclick = async () => {
        $('#lgo').textContent = 'Đang kết nối…'; const err = await linkWork(inp); $('#lgo').textContent = 'Kích hoạt trên trình duyệt này';
        if (err) { $('#lmsg').textContent = err; return; }
        toast('Đã kết nối ' + (work()?.profile?.name || '')); history.replaceState(null, '', '#dl-cn'); C.render();
      };
    },
  };
};
R['dl-cn'] = guard(async () => {
  if (!work()) return linkForm();
  let debt = null, orders = null, err = null, at = new Date().toISOString();
  try {
    const [d, o, me] = await Promise.all([wget('/dealer/debt'), wget('/dealer/orders'), wget('/dealer/me')]);
    debt = d; orders = o; store.set('workCache', { debt, orders, at }); const w = work(); if (w && me) { w.profile = me; store.set('work', w); }
  } catch (e) {
    if (e.status === 401) { wdrop(); return unlockPage(); }
    err = e.message; const c = store.get('workCache', null); if (c) { debt = c.debt; orders = c.orders; at = c.at; } else at = null;
  }
  const pr = work()?.profile || {};
  return {
    title: 'Đơn hàng & công nợ', tab: 'dai-ly', act: '<a class="act" href="#dl-cn" id="wre">Tải lại</a>',
    html: `${err ? `<div class="warn">${esc(err)}${at ? ' Đang xem số liệu lúc ' + wtime(at) + '.' : ''}</div>` : ''}
      <div class="card" style="background:var(--navy);color:#fff;border:0"><b style="font-size:17px">${esc(pr.name || '')}</b>
        <div class="tiny" style="opacity:.8">${[pr.tier ? 'Hạng ' + esc(pr.tier) : '', pr.code ? 'mã ' + esc(pr.code) : '', esc(pr.company_name || '')].filter(Boolean).join(' · ')}</div>
        ${pr.sales ? `<div class="small" style="margin-top:6px">Nhân viên phụ trách: ${esc(pr.sales.name)}${pr.sales.phone ? ` · <a href="tel:${esc(C.tel(pr.sales.phone))}" style="color:#fff">Gọi ${esc(pr.sales.phone)}</a>` : ''}</div>` : ''}</div>
      ${debtHtml(debt, true)}
      <a class="btn full" href="#dl-cn-new">+ Đặt hàng mới</a>
      <h3>Đơn hàng${at ? ` <span class="tiny mut" style="font-weight:400">cập nhật ${wtime(at)}</span>` : ''}</h3>
      ${(orders || []).map(o => `<a class="card li" href="#dl-cn-o-${esc(o.id)}"><span class="grow"><b>${esc(o.order_code && o.order_code !== o.code ? o.code + ' · ' + o.order_code : o.code)}</b> ${wpill(o)}<br><span class="small mut">${C.dmy(o.created_at)} · ${o.lines.length} mã · ${qtyT(o.lines.reduce((x, l) => x + (+l.qty || 0), 0))} sp${o.total != null ? ' · ' + vnd(o.total) + ' đ' : ''}</span></span><span class="go">›</span></a>`).join('') || '<p class="mut small">Chưa có đơn nào. Bấm "Đặt hàng mới" để gửi đơn cho phòng kinh doanh.</p>'}
      <p class="tiny mut">Giá theo chính sách đại lý, phòng kinh doanh xác nhận khi lên đơn. Công nợ lấy theo sổ kế toán, cộng thêm đơn đã giao và tiền đã xác nhận mà sổ chưa kịp ghi.</p>`,
    after() { const b = $('#wre'); if (b) b.onclick = e => { e.preventDefault(); C.render(); }; },
  };
});
R['dl-cn-no'] = guard(() => {
  const c = store.get('workCache', null), d = c?.debt; if (!work() || !d) return { title: 'Công nợ', tab: 'dai-ly', html: '<div class="load">Chưa có số liệu. Mở trang Đơn hàng & công nợ trước.</div>' };
  const g = new Map(); for (const l of d.history || []) { const k = `${l.date ? C.dmy(l.date) : ''}|${l.voucher_no || ''}`; if (!g.has(k)) g.set(k, []); g.get(k).push(l); }
  return {
    title: 'Công nợ 90 ngày', tab: 'dai-ly',
    html: `${debtHtml(d, false)}<h3>Mua hàng và thanh toán</h3>
      ${[...g].map(([k, ls]) => `<div class="card"><div class="row"><b class="grow">${esc(k.split('|').filter(Boolean).join(' · '))}</b><b>${vnd(ls.reduce((x, l) => x + l.amount, 0))} đ</b></div>
        ${ls.filter(l => l.product_name).map(l => `<div class="small mut">${esc(l.product_name)} × ${qtyT(l.qty)}</div>`).join('')}
        ${ls.some(l => l.paid) ? `<div class="small" style="color:var(--ok);font-weight:700">Đã trả ${vnd(ls.reduce((x, l) => x + l.paid, 0))} đ</div>` : ''}</div>`).join('') || '<p class="mut small">Chưa có phát sinh trong 90 ngày.</p>'}
      <p class="tiny mut">Số liệu theo sổ kế toán. Thấy sai lệch, báo nhân viên kinh doanh phụ trách để đối chiếu.</p>`,
  };
});
R['dl-cn-o-'] = guard(id => {
  const o = (store.get('workCache', null)?.orders || []).find(x => x.id === id); if (!o) return { title: 'Đơn', tab: 'dai-ly', html: '<div class="load">Không thấy đơn. Mở lại trang Đơn hàng & công nợ.</div>' };
  return {
    title: o.code, tab: 'dai-ly',
    html: `<div class="card"><div class="row"><b class="grow" style="font-size:18px">${esc(o.code)}</b>${wpill(o)}</div>
        <div class="small mut">${['Gửi ' + C.dmy(o.created_at), o.order_code && o.order_code !== o.code ? 'đơn ' + esc(o.order_code) : '', o.want_date ? 'muốn nhận ' + C.dmy(o.want_date) : ''].filter(Boolean).join(' · ')}</div>
        ${o.reject_reason ? `<div class="warn">Lý do: ${esc(o.reject_reason)}</div>` : ''}</div>
      <div class="card"><b>Sản phẩm</b>${o.lines.map(l => `<div class="row" style="margin-top:6px"><span class="grow small">${esc(l.name)}</span><b>× ${qtyT(l.qty)}</b></div>`).join('')}
        ${o.total != null ? `<div class="row" style="margin-top:10px"><span class="grow mut">Tổng đơn</span><b style="font-size:17px">${vnd(o.total)} đ</b></div>` : ''}</div>
      ${o.note ? `<div class="card small">Ghi chú: ${esc(o.note)}</div>` : ''}
      ${o.can_cancel ? '<button class="btn red full" id="wcx">Hủy yêu cầu này</button><p class="tiny mut">Chỉ hủy được khi kinh doanh chưa nhận đơn.</p>' : ''}`,
    after() {
      const b = $('#wcx'); if (!b) return;
      b.onclick = () => C.modal(`<h3 style="margin-top:0">Hủy yêu cầu ${esc(o.code)}?</h3><div class="row"><button class="btn alt" data-close>Không</button><button class="btn" id="wcxok">Hủy đơn</button></div>`) || ($('#wcxok').onclick = async () => {
        C.closeModal();
        try { await wpost(`/dealer/orders/${encodeURIComponent(o.id)}/cancel`); toast('Đã hủy ' + o.code); C.go('dl-cn'); }
        catch (e) { if (e.status === 401) { wdrop(); C.go('dai-ly'); } else toast(e.message); }
      });
    },
  };
});
R['dl-cn-new'] = guard(async () => {
  if (!work()) return linkForm();
  let prods = store.get('workProducts', null), err = null;
  try { prods = await wget('/dealer/products'); store.set('workProducts', prods); }
  catch (e) { if (e.status === 401) { wdrop(); return unlockPage(); } err = e.message; }
  const s = shop(), lines = [], ref = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join('');
  const fold = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  return {
    title: 'Đặt hàng mới', tab: 'dai-ly',
    html: `<p class="small mut">Đơn vào thẳng phòng kinh doanh. Giá theo chính sách đại lý, KD xác nhận khi lên đơn; trạng thái tự cập nhật ở trang Đơn hàng & công nợ.</p>
      ${err && !prods ? `<div class="warn">Chưa tải được danh mục: ${esc(err)}</div>` : ''}
      <div class="card"><div class="row"><b class="grow">Sản phẩm</b><button class="btn sm" id="wa">+ Thêm sản phẩm</button></div><div id="wl" style="margin-top:8px"></div></div>
      <div class="card"><b>Giao hàng</b><div class="g2"><div><label class="l" for="wr">Người nhận</label><input class="f" id="wr" value="${esc(s.name)}"></div><div><label class="l" for="wp">Số điện thoại</label><input class="f" id="wp" inputmode="tel" value="${esc(s.phone)}"></div></div>
        <label class="l" for="wd">Địa chỉ giao</label><input class="f" id="wd" value="${esc(s.address)}">
        <label class="l" for="ww">Mong nhận hàng</label><input class="f" id="ww" type="date" min="${C.isoDay(new Date())}"><div class="tiny mut">Để trống = càng sớm càng tốt</div>
        <label class="l" for="wn">Ghi chú</label><input class="f" id="wn" maxlength="1000" placeholder="VD: xuất hóa đơn, gửi chành xe…"></div>
      <button class="btn full" id="wsend">Gửi đơn</button>`,
    after() {
      const draw = () => {
        $('#wl').innerHTML = lines.map((l, i) => `<div class="line" style="grid-template-columns:minmax(0,1fr) 70px 34px;border:0;padding:0;margin-bottom:6px"><span class="small">${esc(l.p.name)}${l.p.code ? ` <span class="tiny mut">${esc(l.p.code)}</span>` : ''}</span><input class="f" type="number" min="1" max="10000" data-q="${i}" value="${l.qty}"><button class="xbtn" data-x="${i}">×</button></div>`).join('') || '<p class="mut small">Thêm ít nhất 1 sản phẩm.</p>';
        const n = lines.reduce((x, l) => x + l.qty, 0); $('#wsend').textContent = lines.length ? `Gửi đơn · ${lines.length} mã, ${n} sp` : 'Gửi đơn';
      };
      draw();
      $('#wl').addEventListener('input', e => { const i = e.target.dataset.q; if (i != null) { lines[+i].qty = Math.min(10000, Math.max(1, parseInt(e.target.value) || 1)); const n = lines.reduce((x, l) => x + l.qty, 0); $('#wsend').textContent = `Gửi đơn · ${lines.length} mã, ${n} sp`; } });
      $('#wl').addEventListener('click', e => { const x = e.target.closest('[data-x]'); if (x) { lines.splice(+x.dataset.x, 1); draw(); } });
      $('#wa').onclick = () => {
        if (!prods) { toast(err || 'Đang tải danh mục…'); return; }
        C.modal(`<h3 style="margin-top:0">Chọn sản phẩm</h3><input class="f" id="wq" placeholder="Tên hoặc mã, VD: K5000, loa sub" autocomplete="off"><div id="wqr" style="max-height:55vh;overflow:auto;margin-top:8px"></div><button class="btn full alt" data-close style="margin-top:8px">Đóng</button>`);
        const show = () => { const q = fold($('#wq').value.trim()); const list = (q ? prods.filter(p => fold(`${p.name} ${p.code || ''} ${p.category || ''}`).includes(q)) : prods).slice(0, 150);
          $('#wqr').innerHTML = list.map(p => `<a class="card li" href="#" data-p="${esc(p.id)}" style="margin-bottom:6px"><span class="grow"><b class="small">${esc(p.name)}</b><br><span class="tiny mut">${esc([p.code, p.category, p.unit].filter(Boolean).join(' · '))}</span></span><span class="go">+</span></a>`).join('') || '<p class="mut small">Không thấy sản phẩm phù hợp.</p>'; };
        show(); $('#wq').oninput = show; $('#wq').focus();
        $('#wqr').onclick = e => { const a = e.target.closest('[data-p]'); if (!a) return; e.preventDefault(); const p = prods.find(x => x.id === a.dataset.p); const same = lines.find(l => l.p.id === p.id); if (same) same.qty += 1; else if (lines.length < 60) lines.push({ p, qty: 1 }); C.closeModal(); draw(); };
      };
      $('#wsend').onclick = async () => {
        if (!lines.length) { toast('Thêm ít nhất 1 sản phẩm'); return; }
        const v = id => $(id).value.trim() || undefined;
        const body = { lines: lines.map(l => ({ product_id: l.p.id, qty: l.qty })), client_ref: ref, note: v('#wn'), want_date: v('#ww'), receiver: v('#wr'), phone: v('#wp'), address: v('#wd') };
        $('#wsend').disabled = true; $('#wsend').textContent = 'Đang gửi…';
        try { const d = await wpost('/dealer/orders', body); toast(`Đã gửi yêu cầu ${d?.code || ''}. Kinh doanh sẽ xác nhận và lên đơn.`); history.replaceState(null, '', '#dl-cn'); C.render(); }
        catch (e) { $('#wsend').disabled = false; draw(); if (e.status === 401) { wdrop(); C.go('dai-ly'); } else toast(e.status === 0 ? e.message + ' Đơn chưa gửi: bấm Gửi đơn lại khi có mạng.' : e.message); }
      };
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
        <a class="btn full ok" id="wsms" href="#">Gửi SMS kích hoạt tới ${esc(kit.smsTo)}</a></div>
      <div class="row"><button class="btn" type="submit">Lưu sổ</button><button type="button" class="btn alt" id="wslip">Phiếu cho khách</button><button type="button" class="btn alt" id="wshare">Gửi khách</button>${isNew ? '' : '<button type="button" class="btn red" id="wdel">Xóa khỏi sổ</button>'}</div></form>`,
    after() {
      const read = () => Object.assign(w, { code: $('#wc').value.trim(), model: $('#wm').value.trim(), saleDate: $('#wd').value || C.isoDay(new Date()), termMonths: Math.max(1, parseInt($('#wt').value) || 12), customer: $('#wn').value.trim(), phone: $('#wp').value.trim(), address: $('#wa').value.trim(), status: $('#ws').value });
      const saveW = () => { read(); const list = store.get('warranty', []); if (isNew) { if (!w._saved) { list.unshift(w); w._saved = true; } else list[0] = w; } else list[+idx] = w; store.set('warranty', list.map(x => { const { _saved, ...r } = x; return r; })); };
      $('#wscan').onclick = () => C.scanOnce(code => { $('#wc').value = code; const p = C.matchProduct(code); if (p) { $('#wm').value = C.modelTokens(p.name)[0] || p.name; $('#wt').value = C.termOf(p); } });
      $('#wpick').onclick = () => pickProduct(p => { $('#wm').value = C.modelTokens(p.name)[0] || p.name; $('#wt').value = C.termOf(p); });
      $('#wsms').onclick = e => { e.preventDefault(); read(); if (!w.code) { toast('Cần mã tem bảo hành'); return; } $('#ws').value = WAR_STATUS[1]; saveW(); location.href = smsLink(kit.smsTo, kit.smsBody.replace('{code}', w.code.toUpperCase())); };
      $('#wf').onsubmit = e => { e.preventDefault(); saveW(); toast('Đã lưu vào sổ bảo hành'); C.go('dl-bh'); };
      $('#wslip').onclick = () => { read(); if (!w.code || !w.model) { toast('Cần mã tem bảo hành và model'); return; } C.print(warrantyPaper(w)); };
      $('#wshare').onclick = () => { read(); const s = shop(); C.share(`PHIẾU BẢO HÀNH CAVS\nSản phẩm: ${w.model}\nMã tem: ${w.code}\nKhách: ${w.customer} · ${w.phone}\nNgày mua: ${C.dmy(w.saleDate)}\nThời hạn: ${w.termMonths} tháng (dự kiến đến ${C.dmy(expiry(w))})\nNơi mua: ${s.name} · ${s.phone}\nTra cứu: ${D.info?.warrantyUrl || 'https://baohanh.nhathoang.vn/'}`); };
      const d = $('#wdel'); if (d) d.onclick = () => { const l = store.get('warranty', []); l.splice(+idx, 1); store.set('warranty', l); C.go('dl-bh'); };
    },
  };
});

R['yeu-cau-'] = R['yeu-cau'];
C.start();
}
