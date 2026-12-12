/* CAVS Connect – bản web. Phần chung + các tab công khai.
   Dữ liệu đọc trực tiếp từ kho cavs-app-data (cùng nguồn với app Android). */
'use strict';
const C = window.C = {};
{
const $ = C.$ = s => document.querySelector(s);
const esc = C.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const vnd = C.vnd = v => new Intl.NumberFormat('vi-VN').format(Math.round(v || 0)).replace(/,/g, '.');
C.money = v => v ? vnd(v) + ' đ' : 'Liên hệ';
const two = n => String(n).padStart(2, '0');
C.dmy = d => { d = new Date(d); return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`; };
C.isoDay = d => { d = new Date(d); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
C.store = {
  get(k, d) { try { const v = localStorage.getItem('cavs-connect-' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem('cavs-connect-' + k, JSON.stringify(v)); } catch (_) { C.toast('Trình duyệt không cho lưu dữ liệu'); } },
};
C.toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2800); };
C.copy = async (txt, msg) => {
  try { await navigator.clipboard.writeText(txt); C.toast(msg || 'Đã copy'); return true; }
  catch (_) { C.modal(`<h3 style="margin-top:0">Chép nội dung</h3><textarea class="f" style="min-height:220px" readonly>${esc(txt)}</textarea><p class="tiny mut">Chạm giữ để chọn tất cả rồi chép.</p><button class="btn full" data-close>Đóng</button>`); return false; }
};
/** Chia sẻ văn bản (+ tệp nếu máy hỗ trợ). Không có Web Share thì copy. */
C.share = async (text, files, title) => {
  try {
    if (files && files.length && navigator.canShare && navigator.canShare({ files })) { await navigator.share({ files, text, title }); return true; }
    if (navigator.share) { await navigator.share({ text, title }); return true; }
  } catch (e) { if (e && e.name === 'AbortError') return false; }
  return C.copy(text, 'Đã copy nội dung để dán vào Zalo, Messenger');
};
C.download = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); };
C.modal = html => { $('#mbox').innerHTML = html; $('#modal').classList.add('on'); };
C.closeModal = () => { $('#modal').classList.remove('on'); $('#mbox').innerHTML = ''; };
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) C.closeModal(); });
C.print = html => { $('#printArea').innerHTML = html; setTimeout(() => window.print(), 50); };
C.norm = s => String(s || '').toUpperCase().replace(/[\s\-_/]/g, '');
C.tel = p => String(p || '').replace(/[^\d+]/g, '');
C.ICON = {
  arrow: '›',
  file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/></svg>',
};
/* ---------- dữ liệu ---------- */
const D = C.D = {};
async function j(u) { try { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw 0; return await r.json(); } catch (_) { return null; } }
C.ready = (async () => {
  const files = { products: '../data/products.json', cfg: '../../cau_hinh.json', dealers: '../../dealers.json', faq: '../../faq.json', info: '../../info.json', series: '../../series.json', projects: '../../projects.json', albums: '../../albums.json', guides: '../../guides.json', software: '../../software.json', kit: '../../dealer_kit.json', keys: '../../dealer_keys.json', room: '../../room_guide.json', files: '../../dealer_files.json', presets: '../../presets.json' };
  const vals = await Promise.all(Object.values(files).map(j));
  Object.keys(files).forEach((k, i) => D[k] = vals[i]);
  D.products = D.products || [];
  D.guideById = {};
  for (const g of (D.guides?.products || [])) D.guideById[String(g.id)] = g;
  for (const p of D.products) { const g = D.guideById[p.id]; p.localThumb = g?.img ? '../../guides/' + g.img : null; }
  try { const ov = await (await fetch('../../overrides.json')).json(); D.products = C.orderByPriceList(D.products, ov.priceList || []); } catch (_) {}
  C.autoNew();
})();
/* Thứ tự hiển thị: (1) sản phẩm trong bảng báo giá đang lưu hành, (2) sản phẩm có đề giá, (3) còn lại. Giữ thứ tự web trong từng nhóm. */
C.modelPattern = m => new RegExp('(?<![A-Za-z0-9.])' + String(m).trim().split(/\s+/).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s-]*') + '(?:PRO)?(?![A-Za-z0-9]|\\.\\d)', 'i');
C.orderByPriceList = (list, models) => {
  const pats = models.map(C.modelPattern), rank = p => pats.some(r => r.test(p.name)) ? 0 : (p.price > 0 ? 1 : 2);
  return list.map((p, i) => [rank(p), i, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(k => k[2]);
};
/* Sản phẩm mới tự động (dải cam): sản phẩm đăng trên cavsaudio.vn trong 30 ngày gần nhất, mới nhất trước;
   chưa đủ 4 mẫu thì lấy thêm mẫu đăng gần nhất. Không lấy được ngày đăng thì giữ danh sách có sẵn trong products.json. */
C.pickNew = (products, now, days = 30, min = 4) => {
  const t = p => (p.date ? Date.parse(p.date) : 0) || 0, cut = now - days * 864e5, out = [];
  for (const p of [...products].sort((a, b) => t(b) - t(a) || (+b.id || 0) - (+a.id || 0))) {
    const fresh = t(p) > cut;
    if (fresh || out.length < min) out.push(p);
    if (!fresh && out.length >= min) break;
  }
  return out;
};
C.autoNew = async () => {
  try {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch('https://cavsaudio.vn/wp-json/wp/v2/product?per_page=100&orderby=date&order=desc&_fields=id,date', { signal: ctl.signal });
    clearTimeout(tm); if (!r.ok) return;
    const dates = {}; for (const e of await r.json()) dates[String(e.id)] = e.date;
    if (!Object.keys(dates).length) return;
    for (const p of D.products) p.date = dates[p.id] || p.date || '';
    const nw = C.pickNew(D.products, Date.now());
    D.products.forEach(p => { p.new = nw.includes(p); p.newRank = nw.indexOf(p); });
    if ((location.hash.slice(1) || 'san-pham') === 'san-pham' && C.render) C.render();
  } catch (_) {}
};
C.prodById = id => D.products.find(p => p.id === String(id));
C.thumb = p => p.localThumb || p.thumb;
/** Mã model trong tên sản phẩm (X600, QX4.16, TX12…). */
C.modelTokens = name => (String(name).match(/[A-Za-z]*\d[\w.]*/g) || []).filter(t => t.length >= 3 && /[A-Za-z]/.test(t));
C.matchProduct = code => {
  const c = C.norm(code); let best = null, bl = 0;
  for (const p of D.products) for (const t of C.modelTokens(p.name)) { const n = C.norm(t); if (n.length > bl && c.includes(n)) { best = p; bl = n.length; } }
  return best;
};
C.softwareFor = p => {
  const tokens = C.modelTokens(p.name).map(C.norm);
  return (D.software?.models || []).find(m => tokens.some(t => C.norm(m.model).includes(t)));
};
/** Thời hạn bảo hành của sản phẩm (từ thông số), mặc định 12 tháng. */
C.termOf = p => {
  const g = p && D.guideById[p.id]; const spec = g?.specs?.find(s => /bảo hành/i.test(s[0]));
  const m = spec && /(\d+)\s*(năm|tháng)/i.exec(spec[1]); if (!m) return 12;
  return m[2].toLowerCase() === 'năm' ? +m[1] * 12 : +m[1];
};
C.zaloUrl = () => (D.info?.channels || []).find(c => c.icon === 'zalo')?.url || 'https://zalo.me/291015914574739970';

/* ---------- điều hướng ---------- */
const R = C.routes = {};
let current = '';
C.go = h => { location.hash = h; };
C.back = () => { if (history.length > 1 && current && !TABS.includes(current)) history.back(); else C.go('san-pham'); };
const TABS = ['san-pham', 'cau-hinh', 'quet', 'dai-ly', 'ho-tro', 'bao-hanh', 'lien-he'];
$('#back').onclick = () => C.back();
async function render() {
  await C.ready;
  const h = decodeURIComponent(location.hash.slice(1)) || 'san-pham';
  let key = Object.keys(R).find(k => k === h) || Object.keys(R).filter(k => k.endsWith('-') && h.startsWith(k)).sort((a, b) => b.length - a.length)[0];
  if (!key) key = 'san-pham';
  const param = key.endsWith('-') ? h.slice(key.length) : '';
  if (C.onLeave) { try { C.onLeave(); } catch (_) {} C.onLeave = null; }
  current = h;
  const v = await R[key](param) || {};
  const tab = v.tab || (TABS.includes(key) ? key : '');
  document.body.classList.toggle('sub', !TABS.includes(key));
  $('#ttl').textContent = v.title || 'CAVS Connect';
  $('#hact').innerHTML = v.act || '';
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.t === tab));
  const old = $('#main'), m = old.cloneNode(false); old.replaceWith(m); m.innerHTML = v.html || '';
  window.scrollTo(0, 0);
  if (v.after) v.after();
}
addEventListener('hashchange', render);
C.render = render;
C.start = () => render();

/* ---------- Sản phẩm ---------- */
const LINES = [['all', 'Tất cả'], ['karaoke', 'Karaoke'], ['hifi', 'Karaoke Hi-Fi'], ['event', 'Sự kiện'], ['mobile', 'Di động']];
let line = 'all', q = '';
C.card = p => `<a class="prod" href="#p-${esc(p.id)}"><div class="im"><img loading="lazy" src="${esc(C.thumb(p))}" alt=""></div><div class="tx">${p.new ? '<span class="tag">MỚI</span>' : ''}<span class="nm">${esc(p.name)}</span><span class="pr ${p.price ? '' : 'ct'}">${C.money(p.price)}</span></div></a>`;
function productList() {
  const s = q.trim().toLowerCase(), band = !s && line === 'all';
  const list = D.products.filter(p => (line === 'all' || p.lines.includes(line)) && (!s || (p.name + ' ' + p.cats.join(' ')).toLowerCase().includes(s)) && !(band && p.new));
  if (!list.length) return '<div class="load">Không có sản phẩm phù hợp.</div>';
  if (s) return `<div class="grid">${list.map(C.card).join('')}</div>`;
  const groups = {};
  for (const p of list) { const c = p.cats[0] || 'Khác'; (groups[c] = groups[c] || []).push(p); }
  return Object.entries(groups).sort((a, b) => b[1].length - a[1].length).map(([c, ps]) => `<div class="area">${esc(c)} <span class="mut small" style="font-weight:500">· ${ps.length} mẫu</span></div><div class="grid">${ps.map(C.card).join('')}</div>`).join('');
}
R['san-pham'] = () => {
  const nw = D.products.filter(p => p.new).sort((a, b) => (a.newRank ?? 0) - (b.newRank ?? 0));
  return {
    title: 'Sản phẩm CAVS',
    act: '<a class="act" href="#cong-trinh">Công trình</a>',
    html: `${nw.length ? `<div class="newband" id="nb"><h3>SẢN PHẨM MỚI</h3><div class="hrow">${nw.map(C.card).join('')}</div></div>` : ''}
      <input class="search" id="q" type="search" placeholder="Tìm model, ví dụ QX4.16" value="${esc(q)}" autocomplete="off">
      <div class="chips" id="lines">${LINES.map(([k, v]) => `<button class="chip ${k === line ? 'on' : ''}" data-l="${k}">${v}</button>`).join('')}</div>
      <div id="plist">${productList()}</div>
      <p class="tiny mut">Nội dung theo cavsaudio.vn. Giá là giá bán lẻ niêm yết; sản phẩm chưa có giá hiện "Liên hệ".</p>`,
    after() {
      const upd = () => { $('#plist').innerHTML = productList(); const nb = $('#nb'); if (nb) nb.style.display = q.trim() || line !== 'all' ? 'none' : ''; };
      $('#q').oninput = e => { q = e.target.value; upd(); };
      $('#lines').onclick = e => { const b = e.target.closest('[data-l]'); if (!b) return; line = b.dataset.l; document.querySelectorAll('#lines .chip').forEach(c => c.classList.toggle('on', c === b)); upd(); };
      upd();
    },
  };
};
function clean(html) {
  const d = new DOMParser().parseFromString(html || '', 'text/html');
  d.querySelectorAll('script,style,iframe,form,noscript,link,meta').forEach(n => n.remove());
  d.querySelectorAll('*').forEach(n => {
    for (const a of [...n.attributes]) if (/^on/i.test(a.name) || (/^(href|src)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) n.removeAttribute(a.name);
    if (n.tagName === 'A') { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener'); }
    if (n.tagName === 'IMG') { n.setAttribute('loading', 'lazy'); n.removeAttribute('srcset'); n.removeAttribute('sizes'); }
  });
  return d.body.innerHTML;
}
R['p-'] = id => {
  const p = C.prodById(id); if (!p) return { title: 'Sản phẩm', html: '<div class="load">Không tìm thấy sản phẩm.</div>' };
  const g = D.guideById[p.id], sw = C.softwareFor(p);
  return {
    title: 'Chi tiết sản phẩm', tab: 'san-pham',
    html: `<div class="gal">${(p.images.length ? p.images : [C.thumb(p)]).map(u => `<img src="${esc(u)}" alt="">`).join('')}</div>
      <h2 style="margin-top:14px">${esc(p.name)} ${p.new ? '<span class="tag">MỚI</span>' : ''}</h2>
      <p style="margin:0 0 12px"><b style="font-size:21px;color:var(--navy)">${C.money(p.price)}</b> ${p.price ? '<span class="mut small">giá bán lẻ</span>' : ''}</p>
      <div class="row" style="margin-bottom:6px"><a class="btn" href="#dai-ly">Tìm đại lý</a><button class="btn alt" id="shareP">Gửi khách</button>
      ${g ? `<a class="btn alt" href="#hd-${esc(p.id)}">Hướng dẫn sử dụng</a>` : ''}${sw ? `<a class="btn alt" href="${esc(sw.url)}" target="_blank" rel="noopener">Tải phần mềm</a>` : ''}</div>
      <div class="art">${clean(p.html)}</div>
      <p class="small"><a href="${esc(p.url)}" target="_blank" rel="noopener">Xem bài viết trên cavsaudio.vn</a></p>`,
    after() { $('#shareP').onclick = () => C.share(`${p.name}\nGiá bán lẻ: ${C.money(p.price)}\n${p.url}`, null, p.name); },
  };
};

/* ---------- Đại lý (danh sách) ---------- */
let dq = '';
function dealerList() {
  const G = D.dealers?.groups; if (!G) return '<div class="load">Không tải được danh sách đại lý.</div>';
  const s = dq.trim().toLowerCase();
  const html = G.map(g => {
    const ds = g.dealers.filter(d => !s || (g.area + ' ' + d.name + ' ' + d.addresses.join(' ')).toLowerCase().includes(s)); if (!ds.length) return '';
    return `<div class="area">${esc(g.area)} · ${ds.length}</div>` + ds.map(d => `<div class="card"><div class="tiny" style="color:var(--org);font-weight:700">${esc(d.tier || '')}</div><b>${esc(d.name)}</b>${d.addresses.map(a => `<div class="small">${esc(a)} · <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}" target="_blank" rel="noopener">Chỉ đường</a></div>`).join('')}${d.phones.map(ph => `<div class="small">☎ <a href="tel:${esc(C.tel(ph))}">${esc(ph)}</a></div>`).join('')}</div>`).join('');
  }).join('');
  return html || '<div class="load">Không tìm thấy đại lý phù hợp.</div>';
}
R['dai-ly'] = () => ({
  title: 'Đại lý CAVS',
  html: `<a class="card li" href="#dl" style="background:var(--navy);color:#fff;border:0"><span class="ic" style="background:#ffffff22;color:#fff">★</span><span><b>Dành cho đại lý</b><br><span class="small" style="opacity:.85">Báo giá, đặt hàng, bảo hành điện tử, ảnh quảng cáo</span></span><span class="go" style="color:#fff">›</span></a>
    <input class="search" id="dq" type="search" placeholder="Tìm theo tỉnh, tên cửa hàng…" value="${esc(dq)}" autocomplete="off">
    <div id="dlist">${dealerList()}</div>
    <div class="card small mut">Chưa thấy đại lý gần bạn? Gọi <b>0967.6886.05</b> (Bắc) · <b>0973.965.165</b> (Nam).</div>`,
  after() { $('#dq').oninput = e => { dq = e.target.value; $('#dlist').innerHTML = dealerList(); }; },
});

R['dai-ly-'] = q => { dq = decodeURIComponent(q || ''); return Object.assign(R['dai-ly'](), { tab: 'dai-ly' }); };

/* ---------- Hỗ trợ ---------- */
/* Tab "Hỗ trợ" gộp Bảo hành (trên) + Hỗ trợ (dưới). #bao-hanh mở cùng trang. */
R['ho-tro'] = () => {
  const F = D.faq || { groups: [], safety: [] };
  return {
    title: 'Hỗ trợ & bảo hành', tab: 'ho-tro',
    html: `<h3 style="margin-top:2px">Bảo hành</h3>${warrantyHtml()}
      <h3>Hỗ trợ</h3><a class="card li" href="#hd"><span class="ic">◎</span><span><b>Hướng dẫn sử dụng sản phẩm</b><br><span class="small mut">Chọn máy, chạm vào từng bộ phận trên ảnh thật</span></span><span class="go">›</span></a>
      <a class="card li" href="#pm"><span class="ic">PC</span><span><b>Hướng dẫn phần mềm vang số</b><br><span class="small mut">Từng tính năng của phần mềm chỉnh vang trên máy tính</span></span><span class="go">›</span></a>
      <h3>Lỗi thường gặp</h3><p class="small mut">${esc(F.intro || 'Chọn một nhóm lỗi')}</p>
      ${F.groups.map((g, i) => `<a class="card li" href="#loi-${i}"><span class="ic">${i + 1}</span><span><b>${esc(g.title)}</b><br><span class="small mut">${g.items.length} lỗi</span></span><span class="go">›</span></a>`).join('')}
      <a class="btn full" href="#yeu-cau" style="margin-top:6px">Gửi yêu cầu bảo hành / hỗ trợ</a>
      <h3>Học kỹ thuật</h3>
      <a class="card li" href="#hoc"><span class="ic">▶</span><span><b>Hiểu âm thanh</b><br><span class="small mut">Series video 3D – mỗi tập 1 phút</span></span><span class="go">›</span></a>`,
  };
};
R['loi-'] = i => {
  const F = D.faq, g = F?.groups[+i]; if (!g) return { html: '' };
  return {
    title: g.title, tab: 'ho-tro',
    html: `<div class="warn"><b>An toàn trước khi kiểm tra</b><ul style="margin:6px 0 0;padding-left:20px">${F.safety.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>
      ${g.items.map(it => `<details class="q"><summary>${esc(it.q)}</summary><p><b>Nguyên nhân thường gặp:</b> ${esc(it.cause)}</p><p><b>Cách xử lý:</b> ${esc(it.fix)}</p></details>`).join('')}
      <a class="btn full" href="#yeu-cau" style="margin-top:8px">Vẫn lỗi? Gửi yêu cầu hỗ trợ</a>`,
  };
};
let supFiles = [];
C.supFiles = () => supFiles;   // server.js gửi kèm ảnh lên máy chủ
R['yeu-cau'] = prefill => {
  const pre = C.store.get('sup-draft', {}); if (prefill) Object.assign(pre, JSON.parse(decodeURIComponent(prefill) || '{}'));
  const dealerNames = (D.dealers?.groups || []).flatMap(g => g.dealers.map(d => `${d.name} – ${g.area}`));
  supFiles = [];
  return {
    title: 'Yêu cầu hỗ trợ', tab: 'ho-tro',
    html: `<form id="sup">
      <div class="card">
        <label class="l" for="s-buy">Nơi mua *</label><input class="f" id="s-buy" list="dlr" required placeholder="Gõ tên đại lý để chọn" value="${esc(pre.buy || '')}">
        <datalist id="dlr">${dealerNames.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <p class="tiny mut" style="margin:4px 0 0">Ghi nơi mua để CAVS chuyển đúng đại lý xử lý.</p>
        <div class="g2"><div><label class="l" for="s-model">Model *</label><input class="f" id="s-model" required placeholder="VD: X600, QX4.16, TX12" value="${esc(pre.model || '')}"></div>
        <div><label class="l" for="s-serial">Mã tem / serial</label><input class="f" id="s-serial" placeholder="Quét tem để điền tự động" value="${esc(pre.serial || '')}"></div></div>
        <button type="button" class="btn sm alt" id="scanSerial" style="margin-top:8px">Quét tem</button>
        <label class="l" for="s-buydate">Ngày mua</label><input class="f" id="s-buydate" type="date" value="${esc(pre.buydate || '')}">
        <label class="l" for="s-err">Mô tả lỗi *</label><textarea class="f" id="s-err" required placeholder="Lỗi xảy ra khi nào, đèn trên máy báo gì…">${esc(pre.err || '')}</textarea>
        <label class="l" for="s-tried">Đã thử</label><input class="f" id="s-tried" placeholder="VD: đã thay pin mic, cắm lại dây" value="${esc(pre.tried || '')}">
      </div>
      <div class="card"><b>Ảnh / video lỗi</b><p class="small mut" style="margin:4px 0 8px">Quay 10–30 giây có tiếng, thấy rõ lúc lỗi và đèn trên máy.</p>
        <input type="file" id="s-files" accept="image/*,video/*" multiple hidden><button type="button" class="btn sm alt" id="addF">+ Thêm ảnh / video</button><div id="flist" class="small" style="margin-top:8px"></div></div>
      <div class="card"><div class="g2"><div><label class="l" for="s-name">Họ tên *</label><input class="f" id="s-name" required value="${esc(pre.name || '')}"></div>
        <div><label class="l" for="s-phone">Số điện thoại *</label><input class="f" id="s-phone" inputmode="tel" required value="${esc(pre.phone || '')}"></div></div>
        <label class="l" for="s-addr">Địa chỉ</label><input class="f" id="s-addr" value="${esc(pre.addr || '')}"></div>
      <button class="btn full" type="submit">Gửi qua Zalo CAVS</button>
      <p class="tiny mut">Máy hỗ trợ chia sẻ: chọn Zalo, gửi kèm ảnh, video. Máy không hỗ trợ: nội dung được copy, Zalo CAVS mở ra để bạn dán và gửi ảnh.</p>
      <div class="row">${(D.info?.contact?.offices || []).map(o => `<a class="btn sm alt" href="tel:${esc(C.tel(o.phone))}">Hotline ${esc(o.name.replace(/^Văn phòng\s*/i, ''))}</a>`).join('')}</div>
    </form>`,
    after() {
      const ids = ['buy', 'model', 'serial', 'buydate', 'err', 'tried', 'name', 'phone', 'addr'];
      const val = () => Object.fromEntries(ids.map(k => [k, $('#s-' + k).value.trim()]));
      $('#sup').oninput = () => C.store.set('sup-draft', val());
      $('#addF').onclick = () => $('#s-files').click();
      $('#s-files').onchange = e => { supFiles.push(...e.target.files); $('#flist').innerHTML = supFiles.map((f, i) => `Tệp ${i + 1}: ${esc(f.name)} (${(f.size / 1048576).toFixed(1)} MB)`).join('<br>'); };
      $('#scanSerial').onclick = () => C.scanOnce(code => { $('#s-serial').value = code; const p = C.matchProduct(code); if (p && !$('#s-model').value) $('#s-model').value = C.modelTokens(p.name)[0] || p.name; C.store.set('sup-draft', val()); });
      $('#sup').onsubmit = async e => {
        e.preventDefault(); const v = val();
        const txt = `YÊU CẦU HỖ TRỢ CAVS\nNơi mua: ${v.buy}\nModel: ${v.model}\nMã tem/serial: ${v.serial || '-'}\nNgày mua: ${v.buydate ? C.dmy(v.buydate) : '-'}\nLỗi: ${v.err}\nĐã thử: ${v.tried || '-'}\nHọ tên: ${v.name}\nSĐT: ${v.phone}\nĐịa chỉ: ${v.addr || '-'}`;
        if (supFiles.length && navigator.canShare && navigator.canShare({ files: supFiles })) { await C.share(txt, supFiles, 'Yêu cầu hỗ trợ CAVS'); return; }
        await C.copy(txt, 'Đã copy nội dung. Dán vào Zalo CAVS và gửi kèm ảnh, video.');
        window.open(C.zaloUrl(), '_blank');
      };
    },
  };
};

/* ---------- Hướng dẫn sử dụng (ảnh thật + điểm chạm) ---------- */
let hq = '';
R['hd'] = () => {
  const G = D.guides?.products || [], T = D.guides?.types || {};
  const list = () => {
    const s = hq.trim().toLowerCase();
    const items = G.filter(g => !s || (g.model + ' ' + (g.typeLabel || '')).toLowerCase().includes(s));
    const by = {}; for (const g of items) (by[g.typeLabel || T[g.type] || 'Khác'] = by[g.typeLabel || T[g.type] || 'Khác'] || []).push(g);
    return Object.entries(by).map(([t, gs]) => `<div class="area">${esc(t)} · ${gs.length}</div><div class="grid">${gs.map(g => `<a class="prod" href="#hd-${g.id}"><div class="im"><img loading="lazy" src="../../guides/${esc(g.img)}" alt=""></div><div class="tx">${g.isNew ? '<span class="tag">MỚI</span>' : ''}<span class="nm"><b>${esc(g.model)}</b></span><span class="tiny mut">${(g.hs || []).length} điểm chạm</span></div></a>`).join('')}</div>`).join('') || '<div class="load">Không có máy phù hợp.</div>';
  };
  return {
    title: 'Hướng dẫn sử dụng', tab: 'ho-tro',
    html: `<input class="search" id="hq" type="search" placeholder="Tìm model…" value="${esc(hq)}"><div id="hl">${list()}</div>`,
    after() { $('#hq').oninput = e => { hq = e.target.value; $('#hl').innerHTML = list(); }; },
  };
};
R['hd-'] = id => {
  const g = D.guideById[id]; if (!g) return { title: 'Hướng dẫn', html: '<div class="load">Chưa có hướng dẫn cho máy này.</div>' };
  const views = g.views?.length ? g.views : [{ n: 'Ảnh', img: g.img }];
  let vi = 0, sel = -1;
  const info = h => `<div class="card" style="border-color:var(--navy)"><b style="font-size:17px">${esc(h.t)}</b><p class="small" style="margin:4px 0">${esc(h.lead)}</p>${h.steps?.length ? `<ol class="small" style="margin:6px 0;padding-left:20px">${h.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}${h.note ? `<div class="warn" style="margin:8px 0 0">${esc(h.note)}</div>` : ''}</div>`;
  const draw = () => {
    const v = views[vi], hs = (g.hs || []).map((h, i) => [h, i]).filter(([h]) => (h.v || 0) === vi);
    $('#hsv').innerHTML = `<img src="../../guides/${esc(v.img)}" alt="${esc(g.model)} – ${esc(v.n)}">${hs.map(([h, i]) => `<button class="dot ${i === sel ? 'on' : ''}" data-i="${i}" style="left:${h.x * 100}%;top:${h.y * 100}%" aria-label="${esc(h.t)}">${i + 1}</button>`).join('')}`;
    $('#hsInfo').innerHTML = sel >= 0 ? info(g.hs[sel]) : '<p class="small mut">Chạm vào số trên ảnh để xem từng bộ phận.</p>';
    $('#hsList').innerHTML = hs.map(([h, i]) => `<button class="chip ${i === sel ? 'on' : ''}" data-i="${i}">${i + 1}. ${esc(h.t)}</button>`).join('');
    document.querySelectorAll('#views .chip').forEach((c, k) => c.classList.toggle('on', k === vi));
  };
  return {
    title: `Hướng dẫn ${g.model}`, tab: 'ho-tro',
    html: `<h2>${esc(g.model)} <span class="mut small" style="font-weight:500">${esc(g.typeLabel || '')}</span></h2>
      ${views.length > 1 ? `<div class="chips" id="views">${views.map((v, k) => `<button class="chip" data-v="${k}">${esc(v.n)}</button>`).join('')}</div>` : ''}
      <div class="hs" id="hsv"></div><div class="chips" id="hsList" style="margin-top:10px;flex-wrap:wrap"></div><div id="hsInfo"></div>
      ${g.intro ? `<div class="card small">${esc(g.intro)}</div>` : ''}
      ${(g.ch || []).map(c => `<div class="card"><b>${esc(c.t)}</b>${c.steps ? `<ol class="small" style="padding-left:20px;margin:8px 0 0">${c.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}${c.faq ? c.faq.map(([qq, a]) => `<p class="small" style="margin:8px 0 0"><b>${esc(qq)}</b><br>${esc(a)}</p>`).join('') : ''}</div>`).join('')}
      ${g.feats?.length ? `<div class="card"><b>Tính năng</b><ul class="small" style="padding-left:20px;margin:8px 0 0">${g.feats.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>` : ''}
      ${g.specs?.length ? `<div class="card"><b>Thông số</b><table class="small" style="width:100%;border-collapse:collapse;margin-top:6px">${g.specs.map(s => `<tr><td style="padding:6px 8px 6px 0;border-bottom:1px solid var(--line);color:var(--mut);width:42%">${esc(s[0])}</td><td style="border-bottom:1px solid var(--line)">${esc(s[1])}</td></tr>`).join('')}</table></div>` : ''}
      <div class="row"><a class="btn alt" href="${esc(g.url)}" target="_blank" rel="noopener">Bài viết đầy đủ</a><a class="btn" href="#yeu-cau">Gửi yêu cầu hỗ trợ</a></div>`,
    after() {
      draw();
      $('#hsv').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { sel = +b.dataset.i; draw(); } };
      $('#hsList').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { sel = +b.dataset.i; draw(); $('#hsInfo').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } };
      const vv = $('#views'); if (vv) vv.onclick = e => { const b = e.target.closest('[data-v]'); if (b) { vi = +b.dataset.v; sel = -1; draw(); } };
    },
  };
};

/* ---------- Bảo hành ---------- */
function warrantyHtml() {
  const I = D.info || {};
  return `<div class="card" style="background:var(--navy);color:#fff;border:0"><b style="font-size:18px">Tra cứu · Kích hoạt · Yêu cầu bảo hành</b>
        <div class="row" style="margin-top:12px"><a class="btn" style="background:#fff;color:var(--navy)" href="${esc(I.warrantyUrl || 'https://baohanh.nhathoang.vn/')}" target="_blank" rel="noopener">Mở trang bảo hành</a><a class="btn" style="background:#ffffff22" href="#quet">Quét mã QR trên sản phẩm</a></div></div>
      <div class="card"><h3 style="margin-top:0">Kích hoạt bảo hành</h3><ol class="small" style="padding-left:20px;margin:0">${(I.activation || []).map(a => `<li>${esc(a)}</li>`).join('')}</ol>
        <p class="small mut">Tem bảo hành cũng là tem xác thực hàng chính hãng CAVS.</p></div>
      <div class="card"><h3 style="margin-top:0">Thời hạn bảo hành</h3><table style="width:100%;border-collapse:collapse">${(I.terms || []).map(t => `<tr><td style="padding:8px 0;border-bottom:1px solid var(--line)">${esc(t[0])}</td><td style="text-align:right;font-weight:700;white-space:nowrap;border-bottom:1px solid var(--line)">${esc(t[1])}</td></tr>`).join('')}</table></div>
      <div class="card small mut">${esc(I.support || '')}</div>`;
}
R['bao-hanh'] = () => R['ho-tro']();

/* ---------- Liên hệ ---------- */
R['lien-he'] = () => {
  const I = D.info || {}, c = I.contact || {};
  return {
    title: 'Liên hệ',
    html: `<p class="small mut">${esc(c.company || '')}</p>
      ${(c.offices || []).map(o => `<div class="card"><b>${esc(o.name)}</b><div class="small">${esc(o.address)}</div><div class="row" style="margin-top:8px"><a class="btn sm" href="tel:${esc(C.tel(o.phone))}">☎ ${esc(o.phone)}</a><a class="btn sm alt" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.address)}" target="_blank" rel="noopener">Chỉ đường</a></div></div>`).join('')}
      <div class="card small"><b>Giờ làm việc</b><br>${esc(c.hours || '')}<br>Email: <b>${esc(c.email || '')}</b></div>
      <h3>Kênh CAVS</h3>
      ${(I.channels || []).map(ch => `<a class="card li" href="${esc(ch.url)}" target="_blank" rel="noopener"><span class="ic">${esc(ch.name[0])}</span><span><b>${esc(ch.name)}</b><br><span class="small mut">${esc(ch.sub)}</span></span><span class="go">›</span></a>`).join('')}
      <h3>Ứng dụng CAVS</h3>
      <a class="card li" href="../tool/"><img src="../assets/tool-icon.png" alt="" style="width:44px;height:44px;border-radius:12px"><span><b>CAVS Tool</b><br><span class="small mut">Đo, chống hú, căn chỉnh – cho thợ</span></span><span class="go">›</span></a>
      <a class="card li" href="../sim/"><img src="../assets/sim-icon.png" alt="" style="width:44px;height:44px;border-radius:12px"><span><b>CAVS Mô phỏng 3D</b><br><span class="small mut">Thử bố trí loa trước khi lắp</span></span><span class="go">›</span></a>
      <a class="card li" href="#phan-mem"><span class="ic">⬇</span><span><b>Phần mềm vang số cho máy tính</b><br><span class="small mut">Dành cho thợ</span></span><span class="go">›</span></a>
      <a class="card li" href="#hoc"><span class="ic">▶</span><span><b>Hiểu âm thanh</b><br><span class="small mut">Series video kỹ thuật 3D</span></span><span class="go">›</span></a>
      <div class="row" style="margin-top:6px"><a class="btn alt" href="${esc(c.dealerSignup || 'https://cavsaudio.vn')}" target="_blank" rel="noopener">Đăng ký làm đại lý CAVS</a><a class="btn alt" href="../privacy.html">Điều khoản &amp; chính sách bảo mật</a></div>`,
  };
};
const swRow = (href, ic, t, sub) => `<a class="card li" href="${esc(href)}"><span class="ic" style="font-size:${String(ic).length > 3 ? 11.5 : 14}px">${esc(ic)}</span><span><b>${esc(t)}</b><br><span class="small mut">${esc(sub)}</span></span><span class="go">›</span></a>`;
R['pm'] = async () => { await SWG.ready; return { title: 'Hướng dẫn phần mềm vang số', tab: 'ho-tro', html: SWG.list(swRow, 'pm-') }; };
R['pm-'] = async id => { await SWG.ready; const v = SWG.page(id); return { title: v.title, tab: 'ho-tro', html: v.html, after() { SWG.bind($('#main')); } }; };
R['phan-mem'] = async () => {
  await SWG.ready;
  const S = D.software || { models: [] };
  const guide = m => { const g = SWG.forModel(m.model); return g ? `<a class="btn sm alt" style="margin-top:10px" href="#pm-${esc(g.id)}">Hướng dẫn sử dụng</a>` : ''; };
  return {
    title: 'Phần mềm vang số', tab: 'lien-he',
    html: `<div class="warn">Phần mềm chạy trên máy tính Windows. Kết nối vang qua USB hoặc mạng LAN theo hướng dẫn của từng model.</div>
      <a class="card li" href="${esc(S.folder)}" target="_blank" rel="noopener"><span class="ic">▤</span><span><b>Thư mục phần mềm</b><br><span class="small mut">Thư mục Google Drive, luôn có bản mới nhất</span></span><span class="go">›</span></a>
      <a class="card li" href="#pm"><span class="ic">?</span><span><b>Hướng dẫn sử dụng phần mềm</b><br><span class="small mut">Kết nối và từng tính năng: X400, X600, X900, Z1000, FX480 Pro, AF38</span></span><span class="go">›</span></a>
      ${S.models.map(m => `<div class="card"><b>${esc(m.model)}</b> <span class="pill">${esc(m.kind || '')}</span>${(m.files || []).map(f => `<div class="small" style="margin-top:6px"><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name)}</a></div>`).join('')}${guide(m)}</div>`).join('')}
      <p class="tiny mut">Cập nhật ${esc(S.synced || '')}.</p>`,
  };
};
R['hoc'] = () => {
  const S = D.series || [], t = C.isoDay(new Date());
  return {
    title: 'Hiểu âm thanh', tab: 'ho-tro',
    html: `<p class="small mut">Mỗi tập khoảng 1 phút, giải thích một vấn đề kỹ thuật bằng hình 3D.</p>` + S.map(e => {
      const ok = e.done && e.url;
      return `<div class="card">${ok ? `<a class="ep" href="${esc(e.url)}" target="_blank" rel="noopener">` : '<div class="ep">'}<span class="n ${ok ? '' : 'off'}">${e.ep}</span><span><b>${esc(e.title)}</b><br><span class="small mut">${esc(e.about)} · ${ok ? 'Xem video' : 'Ra mắt ' + C.dmy(e.date)}</span></span>${ok ? '</a>' : '</div>'}</div>`;
    }).join(''),
  };
};
R['cong-trinh'] = () => {
  const P = D.projects?.posts || [], A = D.albums?.albums || [];
  return {
    title: 'Công trình thực tế', tab: 'san-pham',
    html: A.map(al => `<div class="card"><b>${esc(al.title)}</b><div class="gal" style="margin-top:8px">${al.photos.slice(0, 15).map(ph => `<img loading="lazy" src="../../photos/cong-trinh/${esc(al.slug)}/${esc(ph.f)}" alt="">`).join('')}</div></div>`).join('')
      + P.map(x => `<div class="card"><a class="proj" href="${esc(x.link)}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(x.thumb)}" alt=""><span><b class="small">${esc(x.title)}</b><br><span class="tiny mut">${esc((x.cats || []).join(', '))} · ${esc(String(x.date).split('-').reverse().join('/'))}</span></span></a></div>`).join('') || '<div class="load">Chưa có công trình.</div>',
  };
};

/* ---------- Quét QR ---------- */
let scanStream = null, scanTimer = 0;
function stopScan() { clearInterval(scanTimer); scanStream?.getTracks().forEach(t => t.stop()); scanStream = null; }
async function loadJsQR() { if (window.jsQR) return; await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
/** Mở camera trong phần tử video, gọi cb(code) khi đọc được mã. */
async function startScan(video, cb, onErr) {
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    video.srcObject = scanStream; await video.play();
    let det = null;
    if ('BarcodeDetector' in window) { try { det = new BarcodeDetector({ formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8', 'data_matrix'] }); } catch (_) {} }
    if (!det) await loadJsQR();
    const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    scanTimer = setInterval(async () => {
      if (!video.videoWidth) return;
      try {
        let code = null;
        if (det) { const r = await det.detect(video); code = r[0]?.rawValue; }
        else { cv.width = video.videoWidth; cv.height = video.videoHeight; g.drawImage(video, 0, 0); const r = jsQR(g.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height); code = r?.data; }
        if (code) { stopScan(); navigator.vibrate?.(60); cb(code.trim()); }
      } catch (_) {}
    }, 250);
  } catch (e) { onErr(e); }
}
C.scanOnce = cb => {
  C.modal(`<h3 style="margin-top:0">Quét tem / mã QR</h3><video id="scanv2" playsinline muted style="width:100%;border-radius:12px;background:#000"></video><p class="small mut" id="scanMsg">Đưa mã vào khung hình.</p><button class="btn full alt" data-close>Đóng</button>`);
  const v = $('#scanv2');
  const msg = $('#scanMsg');
  startScan(v, code => { C.closeModal(); cb(code); }, () => { msg.textContent = 'Không mở được camera. Cho phép trình duyệt dùng camera rồi thử lại.'; });
  const obs = new MutationObserver(() => { if (!$('#scanv2')) { stopScan(); obs.disconnect(); } }); obs.observe($('#mbox'), { childList: true });
};
function scanResult(code) {
  const isLink = /^https?:\/\//i.test(code), p = C.matchProduct(code), sw = p && C.softwareFor(p);
  const I = D.info || {};
  return `<div class="card"><div class="tiny mut">Nội dung mã</div><div style="font-weight:700;word-break:break-all">${esc(code)}</div></div>
    ${p ? `<a class="card li" href="#p-${esc(p.id)}"><img src="${esc(C.thumb(p))}" alt="" style="width:64px;height:64px;object-fit:contain;border-radius:10px;background:#fff"><span><b>${esc(p.name)}</b><br><span class="small">${C.money(p.price)}</span></span><span class="go">›</span></a>`
      : `<div class="card"><b>Chưa nhận ra model từ mã này</b><p class="small mut" style="margin:4px 0 0">Bạn vẫn tra bảo hành hoặc gửi yêu cầu hỗ trợ được bằng mã này.</p></div>`}
    <div class="row">
      <button class="btn" id="rsWar">Tra bảo hành</button>
      <a class="btn alt" href="#yeu-cau-${encodeURIComponent(JSON.stringify({ serial: code, model: p ? (C.modelTokens(p.name)[0] || '') : '' }))}">Gửi yêu cầu hỗ trợ cho máy này</a>
      ${p && D.guideById[p.id] ? `<a class="btn alt" href="#hd-${esc(p.id)}">Hướng dẫn sử dụng</a>` : ''}
      ${sw ? `<a class="btn alt" href="${esc(sw.url)}" target="_blank" rel="noopener">Tải phần mềm</a>` : ''}
      ${isLink ? `<a class="btn alt" href="${esc(code)}" target="_blank" rel="noopener">Mở liên kết</a>` : ''}
    </div>
    <button class="btn full alt" id="rsAgain" style="margin-top:10px">Quét mã khác</button>
    <script></script>`.replace('<script></script>', '') + `<input type="hidden" id="rsCode" value="${esc(code)}"><input type="hidden" id="rsUrl" value="${esc(I.warrantyUrl || 'https://baohanh.nhathoang.vn/')}">`;
}
R['quet'] = () => ({
  title: 'Quét mã QR sản phẩm',
  html: `<div id="scanBox"><video id="scanv" playsinline muted></video>
      <p class="small mut" id="scanMsg" style="text-align:center">Đưa mã QR hoặc mã vạch trên tem sản phẩm vào khung</p>
      <form id="manual" class="card"><label class="l" for="mcode" style="margin-top:0">Nhập số serial / mã sản phẩm</label><div class="row"><input class="f grow" id="mcode" placeholder="VD: X600-2412…" autocomplete="off"><button class="btn">Xem</button></div></form></div>
    <div id="scanRes"></div>`,
  after() {
    const show = code => {
      stopScan(); $('#scanBox').style.display = 'none'; $('#scanRes').innerHTML = scanResult(code);
      $('#rsAgain').onclick = () => C.render();
      $('#rsWar').onclick = async () => { await C.copy(code, 'Đã copy mã. Dán vào ô tra cứu trên trang bảo hành.'); window.open($('#rsUrl').value, '_blank'); };
    };
    $('#manual').onsubmit = e => { e.preventDefault(); const v = $('#mcode').value.trim(); if (v) show(v); };
    if (!navigator.mediaDevices?.getUserMedia) { $('#scanMsg').textContent = 'Trình duyệt này không mở được camera. Nhập mã bên dưới.'; $('#scanv').style.display = 'none'; return; }
    const msg = $('#scanMsg'), vid = $('#scanv');
    startScan(vid, code => { if (document.body.contains(vid)) show(code); else stopScan(); }, () => { msg.textContent = 'Không mở được camera. Cho phép trình duyệt dùng camera, hoặc nhập mã bên dưới.'; vid.style.display = 'none'; });
    C.onLeave = stopScan;
  },
});
}
