/* CAVS Connect – bản web · đợt 1 khu đại lý (giống app Android):
   đồng bộ báo giá / đơn tự lập / sổ bảo hành lên máy chủ, nhân viên của đại lý (tối đa 3), cửa hàng trên Tìm đại lý (CAVS duyệt),
   gửi máy bảo hành, hỏi kỹ thuật, đặt linh kiện, khách hỏi mua (CAVS chuyển cửa hàng gần nhất), báo giá gửi link cho khách. */
'use strict';
{
const { $, esc, store, toast, routes: R } = C;
const S = C.srv;
if (S) {
const when = v => { if (!v) return ''; const d = new Date(v); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${C.dmy(d)}`; };
const pill = (t, kind) => `<span class="pill" style="${kind === 'hot' ? 'background:#ffe9dc;color:#b2470c' : kind === 'ok' ? 'background:#e6f4ec;color:#1f6b3f' : ''}">${esc(t)}</span>`;
const errBox = e => `<div class="card" style="color:var(--red)">${esc(e.message || 'Không tải được')}<br><button class="btn sm alt" onclick="C.render()" style="margin-top:8px">Thử lại</button></div>`;
const need = () => { if (!S.dealer()) { C.go('dl'); return true; } return false; };
const page = (title, load, opts = {}) => {
  if (need()) return { html: '' };
  return { title, tab: 'dai-ly', html: `${opts.top || ''}<div id="sv"><div class="load">Đang tải…</div></div>`,
    async after() { const box = $('#sv'); try { await load(box); } catch (e) { box.innerHTML = errBox(e); } } };
};
S.isStaff = () => S.dealer()?.role === 'staff';
const origSet = store.set.bind(store);
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* Ảnh chọn từ máy → data URL thu nhỏ (≤ 1600 px, JPEG) */
async function photoData(file, max = 1600) {
  if (!/^image\//.test(file.type)) return null;
  const img = await createImageBitmap(file); const k = Math.min(1, max / Math.max(img.width, img.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  const url = cv.toDataURL('image/jpeg', 0.8); return url.length < 1.9e6 ? url : null;
}
const photoBox = (id, max = 3, label = 'Ảnh') => `<div class="row" style="flex-wrap:wrap;gap:6px" id="${id}-prev"></div><button type="button" class="btn sm alt" id="${id}-btn">+ ${label} (tối đa ${max})</button><input type="file" id="${id}" accept="image/*" ${max > 1 ? 'multiple' : ''} hidden>`;
function photoPicker(id, max = 3) {
  const files = [];
  const draw = () => { $(`#${id}-prev`).innerHTML = files.map((u, i) => `<span style="position:relative"><img src="${u}" alt="" style="width:76px;height:76px;object-fit:cover;border-radius:8px"><button type="button" class="xbtn" data-px="${i}" style="position:absolute;top:0;right:0">×</button></span>`).join(''); $(`#${id}-btn`).hidden = files.length >= max; };
  $(`#${id}-btn`).onclick = () => $('#' + id).click();
  $('#' + id).onchange = async e => { for (const f of e.target.files) { if (files.length >= max) break; const d = await photoData(f).catch(() => null); if (d) files.push(d); } e.target.value = ''; draw(); };
  $(`#${id}-prev`).onclick = e => { const b = e.target.closest('[data-px]'); if (b) { files.splice(+b.dataset.px, 1); draw(); } };
  draw();
  return files;
}
const imgs = urls => (urls || []).length ? `<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px">${urls.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="" style="width:84px;height:84px;object-fit:cover;border-radius:8px"></a>`).join('')}</div>` : '';
const busy = (b, t) => { b.disabled = true; b.dataset.t = b.textContent; b.textContent = t || 'Đang gửi…'; };
const free = b => { b.disabled = false; b.textContent = b.dataset.t || b.textContent; };

/* ======================= ĐỒNG BỘ DỮ LIỆU ĐẠI LÝ =======================
   Mỗi mục có giờ sửa (updated, ms). Lần đồng bộ: gửi mục đã đổi so với bản đã đồng bộ trước (và mục đã xóa), nhận phần máy khác sửa. Bản sửa sau cùng thắng. */
const KINDS = { quote: ['quotes', q => q.number], order: ['orders', o => o.number], warranty: ['warranty', w => 'w' + Date.parse(w.created)] };
const OK_ID = /^[A-Za-z0-9_-]{4,64}$/;
const strip = (kind, x) => { const r = Object.assign({}, x); delete r._saved; if (kind === 'quote') delete r.diagramData; return r; };
let syncing = null, timer = null;
const OLD = 1700000000000;   // mục cũ chưa có giờ sửa: coi là cũ, bản trên máy chủ (nếu có) thắng
S.sync = () => {
  if (!S.dealer()) return Promise.resolve(false);
  if (syncing) return syncing;
  syncing = (async () => {
    let changed = false;
    for (const [kind, [key, idOf]] of Object.entries(KINDS)) {
      const snap = store.get('sync-snap-' + kind, null);   // {id: JSON đã đồng bộ lần trước (không tính giờ sửa)}
      const cur = store.get(key, []);
      const now = Date.now(), items = [], ids = new Set();
      let stamped = false;
      for (const x of cur) {
        const id = idOf(x); if (!OK_ID.test(id)) continue; ids.add(id);
        const j = JSON.stringify(strip(kind, Object.assign({}, x, { updated: 0 })));
        if (snap && snap[id] === j) continue;
        // Đã đồng bộ rồi mà nội dung khác: vừa sửa trên máy này. Mục mới / lần đầu: giữ giờ sửa có sẵn
        const t = snap && snap[id] !== undefined ? Math.max(now, x.updated || 0) : (x.updated || (snap ? now : OLD));
        if (x.updated !== t) { x.updated = t; stamped = true; }
        items.push({ client_id: id, data: strip(kind, x), client_updated: t });
      }
      if (snap) for (const id of Object.keys(snap)) if (!ids.has(id)) items.push({ client_id: id, data: {}, client_updated: now, deleted: true });
      let res = null, i = 0;
      const since = store.get('sync-at-' + kind, null);
      do {
        const batch = []; let size = 0;
        while (i < items.length && batch.length < 50) { const n = JSON.stringify(items[i]).length; if (batch.length && size + n > 3e6) break; batch.push(items[i++]); size += n; }
        res = (await S.portal('POST', '/docs/sync', { kind, since, items: batch })).data;
      } while (i < items.length);
      // Ghép phần máy chủ trả về (kể cả bản máy này vừa gửi: giống nhau thì bỏ qua)
      const local = new Map(cur.map(x => [idOf(x), x]));
      let got = false;
      for (const c of res.changes) {
        const x = local.get(c.client_id);
        if (x && (x.updated || 0) >= c.client_updated) continue;
        if (c.deleted) { if (x) { local.delete(c.client_id); got = true; } continue; }
        const n = Object.assign({}, c.data, { updated: c.client_updated });
        if (kind === 'quote' && x?.diagramData) n.diagramData = x.diagramData;
        local.set(c.client_id, n); got = true;
      }
      const merged = got ? [...local.values()].sort((a, b) => String(b.created).localeCompare(String(a.created))) : cur;
      if (got || stamped) origSet(key, merged);
      changed = changed || got;
      const ns = {}; for (const x of merged) { const id = idOf(x); if (OK_ID.test(id)) ns[id] = JSON.stringify(strip(kind, Object.assign({}, x, { updated: 0 }))); }
      origSet('sync-snap-' + kind, ns); origSet('sync-at-' + kind, res.cursor);
    }
    origSet('sync-last', new Date().toISOString());
    return changed;
  })().catch(e => { console.warn('Đồng bộ chưa được:', e.message); return false; }).finally(() => { syncing = null; });
  return syncing;
};
// Sửa báo giá / đơn / sổ bảo hành → đồng bộ sau vài giây
store.set = (k, v) => { origSet(k, v); if (['quotes', 'orders', 'warranty'].includes(k) && S.dealer()) { clearTimeout(timer); timer = setTimeout(() => S.sync().then(ch => { if (ch && /^#dl-(bg|dh|bh)$/.test(location.hash)) C.render(); }), 4000); } };
S.signOut = (orig => () => { orig(); for (const k of Object.keys(KINDS)) { store.set('sync-snap-' + k, null); store.set('sync-at-' + k, null); } })(S.signOut);

/* ======================= BÁO GIÁ GỬI LINK ======================= */
S.shareQuote = async (q, shop) => {
  const opts = q.options.map((o, i) => {
    const t = (() => { const eq = o.items.reduce((s, l) => s + Math.round(l.qty * l.price), 0); let d = 0; if (o.discountValue > 0) d = o.discountKind === 'amount' ? Math.round(o.discountValue) : Math.round(eq * Math.min(100, o.discountValue) / 100); d = Math.min(d, eq); const acc = o.accessories.reduce((s, l) => s + Math.round(l.qty * l.price), 0); return { d, total: eq - d + acc }; })();
    const extra = (q.install.amount || 0) + q.others.reduce((s, f) => s + (f.amount || 0), 0);
    const lines = [...o.items, ...o.accessories].filter(l => (l.name || '').trim()).map(l => ({ name: l.name.trim().slice(0, 200), qty: +l.qty || 0, unit: (l.unit || 'cái').slice(0, 20), price: Math.max(0, Math.round(+l.price || 0)), ...(l.note ? { note: l.note.slice(0, 300) } : {}) }));
    if (!lines.length) throw new S.Error(0, 'EMPTY', `${o.name || 'Báo giá'} chưa có thiết bị`);
    return { id: 'p' + (i + 1), name: (o.name || (q.options.length > 1 ? 'Phương án ' + (i + 1) : 'Báo giá')).slice(0, 80), lines, ...(t.d ? { discount: t.d } : {}), ...(extra ? { install: extra } : {}), total: t.total + extra };
  });
  const quote = { title: `Báo giá ${q.number}${q.customer ? ' – ' + q.customer : ''}`.slice(0, 200), number: q.number, date: C.dmy(q.created),
    customer: { ...(q.customer ? { name: q.customer } : {}), ...(q.customerPhone ? { phone: q.customerPhone } : {}), ...(q.customerAddress ? { address: q.customerAddress } : {}) },
    ...(q.room ? { room: q.room.slice(0, 300) } : {}), options: opts, ...(q.recommended >= 0 && q.recommended < opts.length ? { recommended: 'p' + (q.recommended + 1) } : {}),
    valid_days: Math.min(90, Math.max(1, q.validDays || 15)), ...([q.vatNote, q.note].some(Boolean) ? { note: [q.vatNote, q.note].filter(Boolean).join('\n').slice(0, 1500) } : {}),
    dealer: { ...(shop.name ? { name: shop.name } : {}), ...(shop.phone ? { phone: shop.phone } : {}), ...(shop.address ? { address: shop.address } : {}) } };
  const j = await S.portal('POST', '/quotes/share', { client_id: q.number, quote, ...(q.diagramData ? { diagram: q.diagramData } : {}) });
  q.shareUrl = j.data.url; return q.shareUrl;
};
/* Khách đã bấm Đồng ý báo giá nào: ghi vào báo giá trên máy */
S.refreshShares = async () => {
  const qs = store.get('quotes', []); if (!S.dealer() || !qs.some(q => q.shareUrl)) return false;
  try {
    const rows = (await S.portal('GET', '/quotes/shares')).data; let ch = false;
    for (const x of rows) {
      const q = qs.find(q => q.number === x.client_id); if (!q || !x.accepted_option) continue;
      const i = (parseInt(String(x.accepted_option).slice(1)) || 1) - 1, o = q.options?.[i];
      const label = (o?.name || (q.options?.length > 1 ? 'Phương án ' + (i + 1) : 'báo giá')) + (x.customer_name ? ` (${x.customer_name})` : '');
      if (q.accepted !== label) { q.accepted = label; q.updated = Date.now(); ch = true; }
    }
    if (ch) store.set('quotes', qs);
    return ch;
  } catch (_) { return false; }
};

/* ======================= NHÂN VIÊN CỦA ĐẠI LÝ ======================= */
const codeModal = (name, code) => C.modal(`<h3 style="margin-top:0">Mã đăng nhập của ${esc(name)}</h3><div style="font-size:22px;font-weight:800;letter-spacing:1px;text-align:center;padding:10px 0;color:var(--navy)">${esc(code)}</div>
  <p class="small" style="color:var(--red)">Mã chỉ hiện một lần. Gửi ngay cho nhân viên qua Zalo. Nhân viên mở CAVS Connect › Đại lý › nhập mã này.</p>
  <div class="row"><button class="btn alt" id="cpCode">Copy mã</button><button class="btn" data-close>Xong</button></div>`) || ($('#cpCode').onclick = () => C.copy(`Mã CAVS Connect của ${name}: ${code}\nMở CAVS Connect › Đại lý › nhập mã.`, 'Đã copy'));
R['dl-nv'] = () => S.isStaff() ? (C.go('dl'), { html: '' }) : page('Nhân viên cửa hàng', async box => {
  const r = await S.portal('GET', '/staff');
  box.innerHTML = `<p class="small mut">Mỗi nhân viên một mã riêng: làm báo giá, ảnh quảng cáo, sổ bảo hành, gửi máy bảo hành, hỏi kỹ thuật. Nhân viên không xem công nợ, lịch sử mua hàng. Người nghỉ việc: bấm Khóa, mã hết hiệu lực ngay.</p>
    <form class="card" id="nvf"><b>Thêm nhân viên (tối đa ${r.max})</b><div class="g2"><div><label class="l" for="nvn">Tên</label><input class="f" id="nvn" required minlength="2"></div><div><label class="l" for="nvp">Số điện thoại</label><input class="f" id="nvp" inputmode="tel"></div></div><button class="btn full" style="margin-top:10px">Tạo mã</button></form>
    ${r.data.length ? r.data.map(s => `<div class="card"><div class="row"><span class="grow"><b>${esc(s.name)}</b><br><span class="tiny mut">${esc(s.phone || '')} · ${s.last_login_at ? 'vào ' + when(s.last_login_at) : 'chưa đăng nhập'}</span></span>${pill(s.status === 'active' ? 'Đang dùng' : 'Đã khóa', s.status === 'active' ? 'ok' : 'hot')}</div>
      <div class="row" style="margin-top:6px">${s.status === 'active' ? `<button class="btn sm alt" data-nv="lock" data-id="${esc(s.id)}" data-n="${esc(s.name)}">Khóa</button>` : `<button class="btn sm alt" data-nv="unlock" data-id="${esc(s.id)}">Mở khóa</button>`}<button class="btn sm alt" data-nv="new-code" data-id="${esc(s.id)}" data-n="${esc(s.name)}">Cấp mã mới</button></div></div>`).join('') : '<div class="load">Chưa có nhân viên</div>'}`;
  $('#nvf').onsubmit = async e => { e.preventDefault(); const b = e.submitter; busy(b); try { const name = $('#nvn').value.trim(), phone = $('#nvp').value.trim(); const j = await S.portal('POST', '/staff', { name, ...(phone ? { phone } : {}) }); C.render(); setTimeout(() => codeModal(name, j.data.code), 50); } catch (er) { toast(er.message); free(b); } };
  box.querySelectorAll('[data-nv]').forEach(b => b.onclick = async () => {
    if (b.dataset.nv === 'lock' && !confirm(`Khóa ${b.dataset.n}? Nhân viên bị đăng xuất khỏi mọi máy.`)) return;
    try { const j = await S.portal('POST', `/staff/${b.dataset.id}/${b.dataset.nv}`, {}); C.render(); if (j.data.code) setTimeout(() => codeModal(b.dataset.n, j.data.code), 50); } catch (er) { toast(er.message); }
  });
});

/* ======================= CỬA HÀNG TRÊN TÌM ĐẠI LÝ ======================= */
R['dl-ch'] = () => page('Cửa hàng trên Tìm đại lý', async box => {
  const d = (await S.portal('GET', '/profile')).data, c = d.current || {}, rq = d.request, pend = rq?.status === 'pending';
  const src = (pend ? rq.data : null) || c, sh = store.get('shop', {});
  const v = k => esc(src[k] || (k === 'address' ? sh.address : k === 'phone' ? sh.phone : k === 'zalo' ? sh.zalo : '') || '');
  box.innerHTML = `<p class="small mut">Khách tìm cửa hàng trong CAVS Connect và web CAVS sẽ thấy địa chỉ, điện thoại, giờ mở cửa, ảnh cửa hàng. Sửa ở đây, CAVS duyệt rồi mới hiện.</p>
    ${pend ? `<div class="warn">Đang chờ CAVS duyệt (gửi ${when(rq.created_at)}).</div>` : ''}${rq?.status === 'rejected' ? `<div class="warn" style="color:var(--red)">CAVS trả lại để sửa: ${esc(rq.note || '')}</div>` : ''}
    ${c.address ? `<h3>Khách đang thấy</h3><div class="card">${c.photo ? `<img src="${esc(c.photo)}" alt="" style="width:100%;max-height:180px;object-fit:cover;border-radius:10px">` : ''}<b>${esc(c.address)}</b><div class="small mut">${esc([c.phone, c.zalo ? 'Zalo ' + c.zalo : '', c.hours].filter(Boolean).join(' · '))}</div></div>` : ''}
    ${S.isStaff() ? '<p class="mut small">Chỉ chủ cửa hàng sửa được mục này.</p>' : `<form class="card" id="chf"><b>Sửa thông tin</b>
      <label class="l" for="ch-a">Địa chỉ cửa hàng *</label><input class="f" id="ch-a" required minlength="5" value="${v('address')}">
      <div class="g2"><div><label class="l" for="ch-p">Điện thoại *</label><input class="f" id="ch-p" required inputmode="tel" value="${v('phone')}"></div><div><label class="l" for="ch-z">Zalo</label><input class="f" id="ch-z" inputmode="tel" value="${v('zalo')}"></div></div>
      <label class="l" for="ch-h">Giờ mở cửa</label><input class="f" id="ch-h" value="${v('hours')}" placeholder="VD: 8h–21h, cả tuần">
      <label class="l">Ảnh mặt tiền / trưng bày</label>${photoBox('ch-ph', 1, 'Chọn ảnh')}
      <button class="btn full" style="margin-top:12px">${pend ? 'Gửi lại (thay bản chờ duyệt)' : 'Gửi CAVS duyệt'}</button></form>`}`;
  const f = $('#chf'); if (!f) return;
  const ph = photoPicker('ch-ph', 1);
  f.onsubmit = async e => { e.preventDefault(); const b = e.submitter; busy(b);
    try { const g = id => $(id).value.trim(); await S.portal('POST', '/profile', { address: g('#ch-a'), phone: g('#ch-p'), ...(g('#ch-z') ? { zalo: g('#ch-z') } : {}), ...(g('#ch-h') ? { hours: g('#ch-h') } : {}), ...(ph[0] ? { photo: ph[0] } : {}) }); toast('Đã gửi. CAVS duyệt xong, khách sẽ thấy ở Tìm đại lý.'); C.render(); }
    catch (er) { toast(er.message); free(b); } };
});

/* ======================= GỬI MÁY BẢO HÀNH ======================= */
R['dl-gbh'] = () => page('Gửi máy bảo hành', async box => {
  const prods = (await S.portal('GET', '/products')).data;
  box.innerHTML = `<p class="small mut">Gửi máy ra nhà xe / chành rồi báo ở đây: CAVS nhận ngay, vận chuyển ra lấy, bảo hành tiếp nhận. Mỗi bước có thông báo.</p>
    <form class="card" id="gbf"><label class="l" for="gb-p" style="margin-top:0">Model *</label><input class="f" id="gb-p" list="gb-pl" required placeholder="Gõ để tìm model"><datalist id="gb-pl">${prods.map(p => `<option value="${esc(p.name)}">${esc(p.misa_code || '')}</option>`).join('')}</datalist>
      <label class="l" for="gb-s">Serial / mã tem (nếu có)</label><input class="f" id="gb-s">
      <label class="l" for="gb-i">Lỗi khách báo *</label><textarea class="f" id="gb-i" required minlength="5" placeholder="VD: mất tiếng kênh trái khi mở to"></textarea>
      <label class="l" for="gb-c">Nhà xe / chành *</label><input class="f" id="gb-c" required minlength="2" placeholder="VD: Chành Kim Mã, xe Phương Trang">
      <label class="l" for="gb-n">Số phiếu gửi, SĐT nhà xe</label><input class="f" id="gb-n">
      <label class="l">Ảnh máy, phiếu gửi</label>${photoBox('gb-ph')}
      <button class="btn full" style="margin-top:12px">Báo CAVS lấy máy</button></form>`;
  const ph = photoPicker('gb-ph');
  $('#gbf').onsubmit = async e => { e.preventDefault(); const b = e.submitter, g = id => $(id).value.trim();
    const p = prods.find(x => x.name === g('#gb-p')) || prods.find(x => fold(x.name) === fold(g('#gb-p')) || (x.misa_code && fold(x.misa_code) === fold(g('#gb-p'))));
    if (!p) return toast('Chọn model trong danh sách gợi ý');
    busy(b);
    try { await S.portal('POST', '/warranty/send', { product_id: p.id, ...(g('#gb-s').length >= 3 ? { serial: g('#gb-s') } : {}), issue: g('#gb-i'), carrier: g('#gb-c'), ...(g('#gb-n') ? { carrier_note: g('#gb-n') } : {}), ...(ph.length ? { photos: ph } : {}) });
      toast('Đã báo CAVS. Vận chuyển CAVS sẽ ra chành lấy máy.'); C.go('dl-mbh'); }
    catch (er) { toast(er.message); free(b); } };
});

/* ======================= HỎI KỸ THUẬT ======================= */
const TECH = { open: ['Chờ CAVS trả lời', ''], answered: ['CAVS đã trả lời', 'hot'], closed: ['Đã đóng', 'ok'] };
R['dl-kt'] = () => page('Hỏi kỹ thuật CAVS', async box => {
  const rows = (await S.portal('GET', '/tech')).data;
  box.innerHTML = `<a class="btn full" href="#dl-kt-moi" style="margin-bottom:10px">+ Đặt câu hỏi</a><p class="small mut">Chỉnh vang, phối ghép, lỗi lạ khi lắp đặt: hỏi kỹ thuật CAVS kèm ảnh, link video. Trả lời có thông báo.</p>
    ${rows.length ? rows.map(t => `<a class="card li" href="#dl-kt-${esc(t.id)}" style="display:block"><div class="row"><b class="grow">${esc(t.topic)}</b>${pill(...TECH[t.status] || [t.status])}</div><div class="tiny mut">${esc(t.code)}${t.model ? ' · ' + esc(t.model) : ''} · ${when(t.updated_at)}</div>${t.last_body ? `<div class="small">${esc(t.last_body.slice(0, 140))}</div>` : ''}</a>`).join('') : '<div class="load">Chưa có câu hỏi</div>'}`;
});
R['dl-kt-moi'] = () => page('Đặt câu hỏi kỹ thuật', async box => {
  box.innerHTML = `<form class="card" id="ktf"><label class="l" for="kt-t" style="margin-top:0">Tiêu đề *</label><input class="f" id="kt-t" required minlength="3" placeholder="VD: X600 hú khi mở micro to">
    <label class="l" for="kt-m">Thiết bị liên quan</label><input class="f" id="kt-m" placeholder="VD: X600 + TX12 + QX4.16">
    <label class="l" for="kt-b">Mô tả *</label><textarea class="f" id="kt-b" required rows="5" placeholder="Phòng bao nhiêu m², đấu nối thế nào, đã chỉnh gì…"></textarea>
    <label class="l" for="kt-v">Link video</label><input class="f" id="kt-v" type="url" placeholder="https://…">
    <label class="l">Ảnh</label>${photoBox('kt-ph')}<button class="btn full" style="margin-top:12px">Gửi kỹ thuật CAVS</button></form>`;
  const ph = photoPicker('kt-ph');
  $('#ktf').onsubmit = async e => { e.preventDefault(); const b = e.submitter, g = id => $(id).value.trim();
    if (g('#kt-v') && !g('#kt-v').startsWith('https://')) return toast('Link video phải bắt đầu bằng https://');
    busy(b);
    try { const j = await S.portal('POST', '/tech', { topic: g('#kt-t'), ...(g('#kt-m') ? { model: g('#kt-m') } : {}), body: g('#kt-b'), ...(g('#kt-v') ? { video_url: g('#kt-v') } : {}), ...(ph.length ? { photos: ph } : {}) }); toast('Đã gửi câu hỏi ' + j.data.code); C.go('dl-kt-' + j.data.id); }
    catch (er) { toast(er.message); free(b); } };
});
R['dl-kt-'] = id => id === 'moi' ? R['dl-kt-moi']() : page('Câu hỏi kỹ thuật', async box => {
  const d = (await S.portal('GET', '/tech/' + encodeURIComponent(id))).data;
  $('#ttl').textContent = 'Câu hỏi ' + d.code;
  box.innerHTML = `<div class="card"><b style="font-size:16px">${esc(d.topic)}</b><div class="tiny mut">${d.model ? esc(d.model) + ' · ' : ''}${(TECH[d.status] || [d.status])[0]}</div></div>
    ${d.messages.map(m => `<div class="card" style="${m.from_side === 'cavs' ? 'border-left:4px solid #1f6b3f' : 'background:#eef3fb'}"><div class="tiny" style="font-weight:700;color:${m.from_side === 'cavs' ? '#1f6b3f' : 'var(--navy)'}">${m.from_side === 'cavs' ? 'Kỹ thuật CAVS' + (m.cavs_name ? ' · ' + esc(m.cavs_name) : '') : esc(m.staff_name || 'Cửa hàng')}</div>
      <div style="white-space:pre-wrap">${esc(m.body)}</div>${imgs(m.photos)}${m.video_url ? `<a href="${esc(m.video_url)}" target="_blank" rel="noopener">▶ Xem video</a>` : ''}<div class="tiny mut">${when(m.created_at)}</div></div>`).join('')}
    ${d.status !== 'closed' ? `<form class="card" id="ktr"><textarea class="f" id="ktr-b" rows="3" required placeholder="Hỏi thêm…"></textarea>${photoBox('ktr-ph')}<div class="row" style="margin-top:8px"><button class="btn">Gửi</button><button type="button" class="btn alt" id="ktc">Đã xong, đóng câu hỏi</button></div></form>` : ''}`;
  const f = $('#ktr'); if (!f) return;
  const ph = photoPicker('ktr-ph');
  f.onsubmit = async e => { e.preventDefault(); const b = e.submitter; busy(b); try { await S.portal('POST', `/tech/${d.id}/messages`, { body: $('#ktr-b').value.trim(), ...(ph.length ? { photos: ph } : {}) }); C.render(); } catch (er) { toast(er.message); free(b); } };
  $('#ktc').onclick = async () => { try { await S.portal('POST', `/tech/${d.id}/close`, {}); C.render(); } catch (er) { toast(er.message); } };
});

/* ======================= LINH KIỆN ======================= */
R['dl-lk'] = () => page('Đặt linh kiện', async box => {
  const rows = (await S.portal('GET', '/parts')).data;
  box.innerHTML = `<form class="card" id="lkf"><b>Yêu cầu linh kiện</b><div class="g2"><div><label class="l" for="lk-m">Model máy *</label><input class="f" id="lk-m" required placeholder="VD: X600"></div><div><label class="l" for="lk-q">Số lượng</label><input class="f" id="lk-q" type="number" min="1" value="1"></div></div>
      <label class="l" for="lk-p">Linh kiện cần *</label><input class="f" id="lk-p" required minlength="2" placeholder="VD: chiết áp volume, núm echo">
      <label class="l" for="lk-n">Ghi chú</label><input class="f" id="lk-n"><label class="l">Ảnh linh kiện / vị trí trên bo</label>${photoBox('lk-ph')}
      <button class="btn full" style="margin-top:10px">Gửi CAVS</button></form>
    ${rows.length ? '<h3>Đã gửi</h3>' + rows.map(p => `<div class="card"><div class="row"><b class="grow">${p.qty} × ${esc(p.part_name)}</b>${pill(p.status_label, p.status === 'quoted' ? 'hot' : ['shipped', 'closed'].includes(p.status) ? 'ok' : '')}</div>
      <div class="tiny mut">${esc(p.code)} · máy ${esc(p.product_name || p.model)} · ${when(p.created_at)}</div>${p.price != null ? `<div><b>Giá: ${C.money(+p.price)}</b></div>` : ''}${p.reply ? `<div class="small">CAVS: ${esc(p.reply)}</div>` : ''}
      ${p.status === 'new' ? `<div style="text-align:right"><button class="btn sm alt" data-lkc="${esc(p.id)}">Hủy</button></div>` : ''}</div>`).join('') : ''}`;
  const ph = photoPicker('lk-ph');
  $('#lkf').onsubmit = async e => { e.preventDefault(); const b = e.submitter, g = id => $(id).value.trim(); busy(b);
    try { const j = await S.portal('POST', '/parts', { model: g('#lk-m'), part_name: g('#lk-p'), qty: Math.max(1, parseInt(g('#lk-q')) || 1), ...(g('#lk-n') ? { note: g('#lk-n') } : {}), ...(ph.length ? { photos: ph } : {}) }); toast('Đã gửi yêu cầu ' + j.data.code); C.render(); }
    catch (er) { toast(er.message); free(b); } };
  box.querySelectorAll('[data-lkc]').forEach(b => b.onclick = async () => { if (!confirm('Hủy yêu cầu này?')) return; try { await S.portal('POST', `/parts/${b.dataset.lkc}/cancel`, {}); C.render(); } catch (er) { toast(er.message); } });
});

/* ======================= KHÁCH HỎI MUA ======================= */
R['dl-kh'] = () => page('Khách hỏi mua', async box => {
  const rows = (await S.portal('GET', '/leads')).data;
  box.innerHTML = `<p class="small mut">Khách để lại số trên CAVS Connect, web, fanpage CAVS được chuyển cho cửa hàng gần nhất. Bấm Nhận khách trong 4 giờ làm việc (8h–20h), quá hạn CAVS chuyển cửa hàng khác. Nhân viên kinh doanh CAVS theo dõi cùng.</p>
    ${rows.length ? rows.map(l => `<div class="card" style="${l.status === 'assigned' ? 'border-color:var(--navy)' : ''}"><div class="row"><b class="grow">${esc(l.name)} · ${esc(l.province)}</b>${pill(l.status_label, l.status === 'assigned' ? 'hot' : l.status === 'sold' ? 'ok' : '')}</div>
      <div class="tiny mut">${esc(l.code)}${l.district ? ' · ' + esc(l.district) : ''} · ${when(l.created_at)}</div><div style="margin-top:4px">${esc(l.need)}</div>${l.products ? `<div class="small mut">Quan tâm: ${esc(l.products)}</div>` : ''}
      ${l.status === 'assigned' && l.deadline_at ? `<div class="small" style="color:#b2470c;font-weight:700">Nhận trước ${when(l.deadline_at)}</div>` : ''}${l.result_note ? `<div class="small mut">Ghi chú: ${esc(l.result_note)}</div>` : ''}
      <div class="row" style="margin-top:8px">${l.status === 'assigned' ? `<button class="btn" data-ld="accept" data-id="${esc(l.id)}">Nhận khách</button><button class="btn alt" data-ld="decline" data-id="${esc(l.id)}">Không nhận</button>`
        : ['accepted', 'contacted'].includes(l.status) ? `<a class="btn" href="tel:${esc(C.tel(l.phone))}">Gọi ${esc(l.phone)}</a><a class="btn alt" href="https://zalo.me/${esc(C.tel(l.phone).replace(/^\+84/, '0'))}" target="_blank" rel="noopener">Zalo</a><button class="btn alt" data-ldu="${esc(l.id)}" data-n="${esc(l.name)}">Cập nhật</button>` : `<span class="small mut">${esc(l.phone)}</span>`}</div></div>`).join('') : '<div class="load">Chưa có khách</div>'}`;
  box.querySelectorAll('[data-ld]').forEach(b => b.onclick = async () => {
    if (b.dataset.ld === 'decline' && !confirm('Trả khách? CAVS sẽ chuyển khách cho cửa hàng khác gần đó.')) return;
    try { await S.portal('POST', `/leads/${b.dataset.id}/${b.dataset.ld}`, {}); C.render(); } catch (er) { toast(er.message); }
  });
  box.querySelectorAll('[data-ldu]').forEach(b => b.onclick = () => {
    C.modal(`<h3 style="margin-top:0">Kết quả với ${esc(b.dataset.n)}</h3><input class="f" id="ldn" placeholder="VD: đã bán bộ 32 triệu"><div class="row" style="margin-top:10px;flex-wrap:wrap"><button class="btn" data-r="contacted">Đã liên hệ</button><button class="btn" data-r="sold" style="background:#1f6b3f">Đã bán</button><button class="btn alt" data-r="lost">Không mua</button></div>`);
    document.querySelectorAll('[data-r]').forEach(x => x.onclick = async () => { const note = $('#ldn').value.trim(); try { await S.portal('POST', `/leads/${b.dataset.ldu}/update`, { status: x.dataset.r, ...(note ? { note } : {}) }); C.closeModal(); C.render(); } catch (er) { toast(er.message); } });
  });
});

/* ---------- Khách lẻ: để lại số, cửa hàng gần nhất gọi lại ---------- */
R['tim-cua-hang'] = () => ({
  title: 'Tìm cửa hàng gần bạn',
  html: `<p class="small mut">Để lại số điện thoại, CAVS chuyển cho cửa hàng CAVS gần anh/chị nhất để tư vấn, báo giá, lắp đặt tận nơi.</p>
    <form class="card" id="tch"><label class="l" for="tc-n" style="margin-top:0">Tên anh/chị *</label><input class="f" id="tc-n" required minlength="2" autocomplete="name">
      <label class="l" for="tc-p">Số điện thoại *</label><input class="f" id="tc-p" required inputmode="tel" autocomplete="tel">
      <label class="l" for="tc-v">Tỉnh / thành *</label><select class="f" id="tc-v" required><option value="">Chọn…</option></select>
      <label class="l" for="tc-d">Phường / xã, quận / huyện</label><input class="f" id="tc-d">
      <label class="l" for="tc-x">Cần gì *</label><textarea class="f" id="tc-x" required minlength="5" placeholder="VD: dàn karaoke gia đình phòng 25m², tầm 30 triệu"></textarea>
      <label class="l" for="tc-s">Sản phẩm quan tâm</label><input class="f" id="tc-s">
      <input id="tc-w" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
      <button class="btn full org" style="margin-top:12px">Nhờ cửa hàng gần nhất gọi lại</button></form>`,
  after() {
    S.pub('GET', '/provinces').then(j => { $('#tc-v').innerHTML = '<option value="">Chọn…</option>' + j.data.map(p => `<option>${esc(p)}</option>`).join(''); }, () => {});
    $('#tch').onsubmit = async e => { e.preventDefault(); const b = e.submitter, g = id => $(id).value.trim(); if (g('#tc-w')) return; busy(b);
      try {
        const j = await S.pub('POST', '/leads', { name: g('#tc-n'), phone: g('#tc-p'), province: g('#tc-v'), ...(g('#tc-d') ? { district: g('#tc-d') } : {}), need: g('#tc-x'), ...(g('#tc-s') ? { products: g('#tc-s') } : {}), source: 'connect' });
        const d = j.data.dealer;
        $('#main').innerHTML = `<div class="card" style="text-align:center"><div style="font-size:48px;color:#1f6b3f">✓</div><b style="font-size:17px">${d ? `Cửa hàng ${esc(d.name)}${d.province ? ' (' + esc(d.province) + ')' : ''} sẽ gọi lại anh/chị sớm.` : 'CAVS đã nhận. Nhân viên CAVS sẽ gọi lại sớm.'}</b><div class="small mut">Mã yêu cầu ${esc(j.data.code)}</div></div>`;
      } catch (er) { toast(er.message); free(b); } };
  },
});

/* ---------- Tìm đại lý: thông tin cửa hàng đã duyệt + nút để lại số ---------- */
const origDl = R['dai-ly'];
R['dai-ly'] = () => {
  const v = origDl();
  if (!S.on()) return v;
  v.html = v.html.replace(/<div class="card small mut">Chưa thấy đại lý gần bạn\?/, '<a class="btn full org" href="#tim-cua-hang" style="margin:8px 0">Nhờ cửa hàng gần nhất gọi lại</a><div class="card small mut">Chưa thấy đại lý gần bạn?');
  const after = v.after;
  v.after = function () {
    if (after) after.call(this);
    const decorate = () => S.dealers().then(list => {
      const by = new Map(list.filter(d => d.shop_address).map(d => [fold(d.name), d]));
      if (!by.size) return;
      document.querySelectorAll('#dlist .card').forEach(card => {
        const b = card.querySelector('b'); const d = b && by.get(fold(b.textContent)); if (!d || card.dataset.sv) return; card.dataset.sv = 1;
        card.insertAdjacentHTML('beforeend', `${d.shop_photo ? `<img src="${esc(d.shop_photo)}" alt="" style="width:100%;max-height:140px;object-fit:cover;border-radius:10px;margin-top:6px">` : ''}<div class="small" style="margin-top:4px"><b>${esc(d.shop_address)}</b> · <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.name + ', ' + d.shop_address)}" target="_blank" rel="noopener">Chỉ đường</a></div>${d.shop_phone ? `<div class="small">☎ <a href="tel:${esc(C.tel(d.shop_phone))}">${esc(d.shop_phone)}</a></div>` : ''}${d.shop_hours ? `<div class="tiny mut">Mở cửa: ${esc(d.shop_hours)}</div>` : ''}`);
      });
    });
    decorate();
    const q = $('#dq'); if (q) q.addEventListener('input', () => setTimeout(decorate, 0));
  };
  return v;
};
}
}
