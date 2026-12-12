/* CAVS Connect – bản web: nối máy chủ CAVS (dùng chung với Nhật Hoàng Work).
   Bật khi kho có server.json = {"api": "https://…/functions/v1/api/v1"}; chưa có thì mọi thứ chạy như cũ.
   Đại lý: đăng nhập bằng mã, trạng thái đơn, máy gửi bảo hành, khách cần hỗ trợ, thông báo.
   Người dùng: gửi yêu cầu hỗ trợ thẳng cho CAVS (kèm ảnh), xem yêu cầu đã gửi. */
'use strict';
{
const { $, esc, store, toast, routes: R } = C;
const S = C.srv = { base: null };
S.ready = (async () => {
  try {
    const r = await fetch('../../server.json', { cache: 'no-cache' });
    if (r.ok) { const j = await r.json(); if (typeof j.api === 'string' && j.api.startsWith('https://')) S.base = j.api.replace(/\/$/, ''); }
  } catch (_) {}
})();
const appReady = C.ready;
C.ready = Promise.all([appReady, S.ready]);
S.on = () => !!S.base;

class SrvError extends Error { constructor(status, code, msg) { super(msg); this.status = status; this.code = code; } }
S.Error = SrvError;
async function req(method, path, body, auth = true) {
  if (!S.base) throw new SrvError(0, 'NOT_CONFIGURED', 'Chưa kết nối máy chủ CAVS');
  const headers = { 'content-type': 'application/json' };
  const tk = store.get('srv-token', null);
  if (auth && tk) headers.authorization = 'Bearer ' + tk;
  let r;
  try { r = await fetch(S.base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch (_) { throw new SrvError(0, 'OFFLINE', 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'); }
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new SrvError(r.status, j?.error?.code || 'ERROR', j?.error?.message || `Máy chủ báo lỗi (${r.status})`);
  return j;
}
S.login = async code => {
  const j = await req('POST', '/public/connect/login', { code }, false);
  store.set('srv-token', j.data.token); store.set('dealer-code', code);
};
S.portal = async (method, path, body) => {
  try { return await req(method, '/portal' + path, body); }
  catch (e) {
    const code = store.get('dealer-code', null);
    if (e.status !== 401 || !code) throw e;
    await S.login(code);
    return req(method, '/portal' + path, body);
  }
};
S.pub = (method, path, body) => req(method, '/public/connect' + path, body, false);
S.me = async () => { const j = await S.portal('GET', '/me'); store.set('srv-dealer', j.data); return j.data; };
S.signOut = () => { const pt = store.get('push-token', null); if (pt && store.get('srv-token', null)) S.portal('POST', '/devices/remove', { token: pt }).catch(() => {}); store.set('push-token', null); store.set('srv-token', null); store.set('dealer-code', null); store.set('srv-dealer', null); };
S.dealer = () => (S.on() && store.get('srv-token', null)) ? store.get('srv-dealer', null) : null;

const when = v => { if (!v) return ''; const d = new Date(v); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${C.dmy(d)}`; };
const pill = (t, kind) => `<span class="pill" style="${kind === 'hot' ? 'background:#ffe9dc;color:#b2470c' : kind === 'ok' ? 'background:#e6f4ec;color:#1f6b3f' : ''}">${esc(t)}</span>`;
const notLinked = '<div class="card small mut">Tài khoản đại lý chưa được nối với hồ sơ khách hàng của CAVS. Nhờ nhân viên phụ trách nối để xem đơn hàng và máy gửi bảo hành tại đây.</div>';
const errBox = e => `<div class="card" style="color:var(--red)">${esc(e.message || 'Không tải được')}<br><button class="btn sm alt" onclick="C.render()" style="margin-top:8px">Thử lại</button></div>`;

/* ---------- Đơn hàng & trạng thái ---------- */
const DONE = ['delivered', 'completed'];
const REQ = { submitted: ['Đã gửi KD', 'hot'], seen: ['KD đã xem', ''], linked: ['Đã lên đơn', 'ok'], closed: ['KD đã đóng', ''], cancelled: ['Đã hủy', ''] };
const isOpenReq = r => r.status === 'submitted' || r.status === 'seen';
const reqCard = r => `<div class="card"><div class="row"><b class="grow">Đơn gửi ${esc(r.code)}</b>${pill(r.status_label || (REQ[r.status] || [r.status])[0], (REQ[r.status] || [])[1])}</div>
  <div class="tiny mut">${when(r.created_at)}</div>${r.lines.map(l => `<div class="small">• ${esc(l.name)} – SL ${l.qty}</div>`).join('')}
  ${r.reply ? `<div class="small" style="margin-top:4px"><b>CAVS: ${esc(r.reply)}</b></div>` : ''}${r.order_code ? `<div class="tiny mut">Thành đơn ${esc(r.order_code)}</div>` : ''}
  ${r.status === 'submitted' ? `<div style="text-align:right"><button class="btn sm alt" data-cancel="${esc(r.id)}" data-code="${esc(r.code)}">Hủy yêu cầu</button></div>` : ''}</div>`;
R['dl-tt'] = () => {
  if (!S.dealer()) { C.go('dl'); return { html: '' }; }
  return {
    title: 'Đơn hàng & trạng thái', tab: 'dai-ly', html: '<div id="sv"><div class="load">Đang tải…</div></div>',
    async after() {
      const box = $('#sv');
      try {
        const [r, o] = await Promise.all([S.portal('GET', '/order-requests'), S.portal('GET', '/orders')]);
        const open = r.data.filter(isOpenReq), rest = r.data.filter(x => !isOpenReq(x));
        box.innerHTML = `<p class="small mut">Đơn anh/chị gửi là thông tin cho nhân viên kinh doanh. Kinh doanh lên đơn thật trên hệ thống CAVS; đơn thật (kể cả khi đặt qua điện thoại, Zalo) tự hiện ở đây với ngày giao dự kiến, nhà xe, trạng thái kho và vận chuyển.</p>
          ${open.length ? '<h3>Đã gửi kinh doanh, chưa lên đơn</h3>' + open.map(reqCard).join('') : ''}
          <h3>Đơn hàng</h3>${o.linked === false ? notLinked : o.data.length ? o.data.map(x => `<a class="card li" href="#dl-tt-${esc(x.id)}"><span class="grow"><b>Đơn ${esc(x.code)}</b><br><span class="small mut">${x.line_count} mặt hàng · ${Math.round(x.qty_total)} sp · ${when(x.created_at)}</span>${x.expected_date && !DONE.includes(x.status) && x.status !== 'cancelled' ? `<br><b class="small">Dự kiến giao ${C.dmy(x.expected_date)}</b>` : ''}</span>${pill(x.status_label, DONE.includes(x.status) ? 'ok' : x.status === 'cancelled' ? 'hot' : '')}</a>`).join('') : '<div class="load">Chưa có đơn hàng</div>'}
          ${rest.length ? '<h3>Đơn đã gửi trước đây</h3>' + rest.map(reqCard).join('') : ''}`;
        box.querySelectorAll('[data-cancel]').forEach(b => b.onclick = async () => {
          if (!confirm(`Hủy yêu cầu ${b.dataset.code}?`)) return;
          try { await S.portal('POST', `/order-requests/${b.dataset.cancel}/cancel`, {}); toast('Đã hủy yêu cầu'); C.render(); } catch (e) { toast(e.message); }
        });
      } catch (e) { box.innerHTML = errBox(e); }
    },
  };
};
R['dl-tt-'] = id => {
  if (!S.dealer()) { C.go('dl'); return { html: '' }; }
  return {
    title: 'Đơn hàng', tab: 'dai-ly', html: '<div id="sv"><div class="load">Đang tải…</div></div>',
    async after() {
      const box = $('#sv');
      try {
        const d = (await S.portal('GET', '/orders/' + encodeURIComponent(id))).data;
        $('#ttl').textContent = 'Đơn ' + d.code;
        const live = !DONE.includes(d.status) && d.status !== 'cancelled';
        box.innerHTML = `<div class="card"><div class="row"><span class="grow mut">Trạng thái</span>${pill(d.status_label, DONE.includes(d.status) ? 'ok' : d.status === 'cancelled' ? 'hot' : '')}</div>
            ${d.expected_date && live ? `<div style="margin-top:6px;font-size:16px;font-weight:800;color:var(--navy)">Dự kiến giao: ${C.dmy(d.expected_date)}</div>` : ''}${d.request_code ? `<div class="tiny mut">Theo đơn anh/chị gửi ${esc(d.request_code)}</div>` : ''}</div>
          ${(d.shipments || []).length ? '<h3>Giao hàng</h3>' + d.shipments.map(sh => `<div class="card"><div class="row"><b class="grow">${esc(sh.label)}</b><span class="tiny mut">${when(sh.delivered_at || sh.handed_at)}</span></div>
            ${sh.bus_name ? `<div class="small">Nhà xe: ${esc(sh.bus_name)}</div>` : ''}${sh.receiver_name ? `<div class="small mut">Người nhận: ${esc(sh.receiver_name)}</div>` : ''}
            ${(sh.photos || []).length ? `<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px">${sh.photos.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="" style="width:96px;height:96px;object-fit:cover;border-radius:8px"></a>`).join('')}</div>` : ''}</div>`).join('') : ''}
          <h3>Hàng trong đơn</h3><div class="card">${d.lines.map(l => `<div class="row" style="padding:4px 0"><span class="grow">${esc(l.name)}</span><b>${Math.round(l.qty)} ${esc(l.unit || '')}</b>${l.qty_issued > 0 && l.qty_issued < l.qty ? `<span class="tiny mut">&nbsp;(đã xuất ${Math.round(l.qty_issued)})</span>` : ''}</div>`).join('')}</div>
          <h3>Tiến trình</h3>${d.events.map(e => `<div class="row small" style="padding:4px 2px"><span style="color:var(--navy)">✓</span><b class="grow">${esc(e.label)}</b><span class="tiny mut">${when(e.at)}</span></div>`).join('')}
          <button class="btn full alt" id="reord" style="margin-top:12px">↻ Đặt lại đơn này</button>`;
        $('#reord').onclick = () => C.reorder && C.reorder(d);
      } catch (e) { box.innerHTML = errBox(e); }
    },
  };
};

/* Gửi đơn trên máy lên hệ thống CAVS (dealer.js gọi) */
S.sendOrder = async o => {
  const note = [o.receiver || o.phone ? `Người nhận: ${[o.receiver, o.phone].filter(Boolean).join(' – ')}` : '', o.address ? `Giao tới: ${o.address}` : '',
    o.wantDate ? `Cần trước: ${C.dmy(o.wantDate)}` : '', o.note || '', `Số đơn trên máy đại lý: ${o.number}`].filter(Boolean).join('\n').slice(0, 1000);
  const units = o.lines.reduce((t, l) => t + (+l.qty || 1), 0);
  const j = await S.portal('POST', '/order-requests', { client_ref: `web-${o.number}-${o.lines.length}-${units}`, lines: o.lines.map(l => ({ name: l.name, qty: Math.max(1, +l.qty || 1) })), note,
    ...(o.source === 'reorder' || o.source === 'quote' ? { source: o.source } : {}) });
  return j.data.code;
};

/* ---------- Máy gửi bảo hành ---------- */
R['dl-mbh'] = () => {
  if (!S.dealer()) { C.go('dl'); return { html: '' }; }
  return {
    title: 'Máy gửi bảo hành', tab: 'dai-ly', html: '<div id="sv"><div class="load">Đang tải…</div></div>',
    async after() {
      const box = $('#sv');
      try {
        const d = await S.portal('GET', '/warranty');
        box.innerHTML = `<a class="btn full" href="#dl-gbh" style="margin-bottom:10px">⇢ Gửi máy bảo hành</a><p class="small mut">Máy anh/chị gửi về CAVS bảo hành: đã báo gửi, CAVS lấy máy, đang sửa, đã gửi trả. Có thay đổi sẽ có thông báo.</p>
          ${d.data.length ? d.data.map(t => `<div class="card"><div class="row"><b class="grow">${esc(t.product_name)}</b>${pill(t.status_label, ['returned', 'replaced', 'done'].includes(t.status) ? 'ok' : t.status === 'rejected' ? 'hot' : '')}</div>
            <div class="small mut">${['requested', 'picked_up'].includes(t.status) ? `${t.serial ? 'Serial ' + esc(t.serial) + ' · ' : ''}báo gửi ${when(t.created_at)}${t.carrier ? ' · ' + esc(t.carrier) : ''}` : `Serial ${esc(t.serial || '—')} · nhận ${t.received_at ? C.dmy(t.received_at) : ''}`}</div>
            ${t.promised_date && !['returned', 'replaced', 'rejected'].includes(t.status) ? `<div class="small"><b>Hẹn xong: ${C.dmy(t.promised_date)}</b></div>` : ''}
            <div class="small">Lỗi: ${esc(t.issue)}</div>${(t.events || []).map(e => `<div class="tiny mut">· ${esc(e.label)} – ${when(e.at)}</div>`).join('')}</div>`).join('') : '<div class="load">Chưa có máy gửi bảo hành</div>'}`;
      } catch (e) { box.innerHTML = errBox(e); }
    },
  };
};

/* ---------- Khách cần hỗ trợ ---------- */
const SUP = { new: ['Mới', 'hot'], contacted: ['Đã liên hệ', ''], resolved: ['Đã xử lý', 'ok'], closed: ['Đã đóng', ''], rejected: ['Đã đóng', ''] };
let supCache = [];
R['dl-ht'] = () => {
  if (!S.dealer()) { C.go('dl'); return { html: '' }; }
  return {
    title: 'Khách cần hỗ trợ', tab: 'dai-ly', html: '<div id="sv"><div class="load">Đang tải…</div></div>',
    async after() {
      const box = $('#sv');
      try {
        supCache = (await S.portal('GET', '/support')).data;
        box.innerHTML = `<p class="small mut">Khách mua tại cửa hàng gửi yêu cầu hỗ trợ trong CAVS Connect. Anh/chị liên hệ khách trước, CAVS hỗ trợ kỹ thuật khi cần.</p>
          ${supCache.length ? supCache.map(s => `<a class="card li" href="#dl-ht-${esc(s.id)}" style="display:block"><div class="row"><b class="grow">${esc(s.contact_name)}${s.model ? ' · ' + esc(s.model) : ''}</b>${pill(...SUP[s.status] || [s.status])}</div>
            <div class="tiny mut">${esc(s.code)} · ${when(s.created_at)}${s.mine ? ' · anh/chị gửi' : ''}</div><div class="small" style="margin-top:4px">${esc(s.issue.length > 160 ? s.issue.slice(0, 160) + '…' : s.issue)}</div></a>`).join('') : '<div class="load">Chưa có yêu cầu</div>'}`;
      } catch (e) { box.innerHTML = errBox(e); }
    },
  };
};
R['dl-ht-'] = id => {
  const s = supCache.find(x => x.id === id);
  if (!s || !S.dealer()) { C.go('dl-ht'); return { html: '' }; }
  const tel = C.tel(s.contact_phone), open = s.status === 'new' || s.status === 'contacted';
  return {
    title: 'Hỗ trợ ' + s.code, tab: 'dai-ly',
    html: `<div class="card"><b style="font-size:17px">${esc(s.contact_name)}</b> · ${esc(s.contact_phone)} ${pill(...SUP[s.status] || [s.status])}
        ${s.model || s.serial ? `<div class="small mut">${esc([s.model, s.serial ? 'serial / MBH ' + s.serial : ''].filter(Boolean).join(' · '))}</div>` : ''}
        <p style="white-space:pre-wrap">${esc(s.issue)}</p>${s.photo_count ? `<div class="tiny mut">Khách gửi kèm ${s.photo_count} ảnh (CAVS đang xem)</div>` : ''}
        <div class="row" style="margin-top:8px"><a class="btn" href="tel:${esc(tel)}">Gọi khách</a><a class="btn alt" href="https://zalo.me/${esc(tel.replace(/^\+84/, '0'))}" target="_blank" rel="noopener">Zalo</a></div></div>
      ${!s.mine && open ? `<div class="card"><label class="l" for="dn" style="margin-top:0">Ghi chú cho CAVS</label><input class="f" id="dn" value="${esc(s.dealer_note || '')}" placeholder="VD: đã hẹn khách mang máy ra cửa hàng">
        <div class="row" style="margin-top:10px">${s.status === 'new' ? '<button class="btn alt" data-st="contacted">Đã liên hệ</button>' : ''}<button class="btn" data-st="resolved">Đã xử lý xong</button></div></div>` : ''}`,
    after() {
      document.querySelectorAll('[data-st]').forEach(b => b.onclick = async () => {
        const note = $('#dn').value.trim();
        try { await S.portal('POST', `/support/${s.id}/update`, { status: b.dataset.st, ...(note ? { note } : {}) }); toast('Đã cập nhật'); C.go('dl-ht'); } catch (e) { toast(e.message); }
      });
    },
  };
};

/* ---------- Công nợ, lịch sử mua hàng (số MISA) ---------- */
const dText = v => v ? C.dmy(v) : '';
const money = v => Math.round(+v || 0).toLocaleString('vi-VN') + ' đ';
R['dl-cn'] = () => {
  if (!S.dealer()) { C.go('dl'); return { html: '' }; }
  return {
    title: 'Công nợ', tab: 'dai-ly', html: '<div id="sv"><div class="load">Đang tải…</div></div>',
    async after() {
      const box = $('#sv');
      try {
        const r = await S.portal('GET', '/debt');
        if (r.linked === false) { box.innerHTML = notLinked; return; }
        const x = r.data;
        box.innerHTML = `<div class="card"><div class="mut small">Số dư công nợ</div><div style="font-size:28px;font-weight:800;color:var(--navy)">${money(x.balance)}</div>
            ${x.overdue > 0 ? `<div style="color:#b2470c;font-weight:700">Quá hạn: ${money(x.overdue)}</div>${x.oldest_due_date ? `<div class="tiny mut">Khoản quá hạn sớm nhất: ${dText(x.oldest_due_date)}</div>` : ''}` : ''}
            <div class="tiny mut" style="margin-top:6px">Số liệu kế toán (MISA) cập nhật ${when(x.as_of)}. Cần đối chiếu, liên hệ nhân viên phụ trách.</div></div>
          ${x.entities.length > 1 ? '<h3>Theo công ty</h3>' + x.entities.map(e => `<div class="card row"><span class="grow small">${esc(e.entity)}</span><b>${money(e.balance)}</b></div>`).join('') : ''}
          ${x.payments.length ? '<h3>Thanh toán gần đây</h3><div class="card">' + x.payments.map(p => `<div class="row small" style="padding:3px 0"><span class="grow">${dText(p.line_date)} · ${esc(p.voucher_no || '')}</span><b style="color:#1f6b3f">${money(p.amount)}</b></div>`).join('') + '</div>' : ''}`;
      } catch (e) { box.innerHTML = errBox(e); }
    },
  };
};
R['dl-ls'] = () => {
  if (!S.dealer()) { C.go('dl'); return { html: '' }; }
  return {
    title: 'Lịch sử mua hàng', tab: 'dai-ly', html: '<div id="sv"><div class="load">Đang tải…</div></div>',
    async after() {
      const box = $('#sv');
      try {
        const r = await S.portal('GET', '/purchases?months=6');
        if (r.linked === false) { box.innerHTML = notLinked; return; }
        box.innerHTML = `<p class="small mut">Hàng anh/chị lấy từ CAVS trong 6 tháng gần đây, theo sổ bán hàng của kế toán (giá trị đã trừ chiết khấu, hàng trả lại).</p>
          ${r.data.length ? r.data.map(v => `<div class="card"><div class="row"><b class="grow">${dText(v.date)}${v.voucher_no ? ' · ' + esc(v.voucher_no) : ''}</b><b>${money(v.total)}</b></div>
            ${v.items.map(it => `<div class="small">• ${esc(it.name || it.code || '')} – ${Math.round(it.qty)} ${esc(it.unit || '')}${it.is_return ? ' (trả lại)' : ''}</div>`).join('')}</div>`).join('') : '<div class="load">Chưa có dữ liệu mua hàng</div>'}`;
      } catch (e) { box.innerHTML = errBox(e); }
    },
  };
};

/* ---------- Thông báo ---------- */
const NOTI_GO = { order: 'dl-tt', order_request: 'dl-tt', warranty: 'dl-mbh', support: 'dl-ht', lucky: 'dl-mm', lead: 'dl-kh', quote: 'dl-bg', tech: 'dl-kt', part: 'dl-lk', profile: 'dl-ch' };
R['dl-tb'] = () => {
  if (!S.dealer()) { C.go('dl'); return { html: '' }; }
  return {
    title: 'Thông báo', tab: 'dai-ly', html: '<div id="sv"><div class="load">Đang tải…</div></div>',
    async after() {
      const box = $('#sv');
      try {
        const n = (await S.portal('GET', '/notifications')).data;
        box.innerHTML = n.length ? n.map(x => (x.image || (C.linkHash && C.linkHash(x.link)) || (x.link || '').startsWith('url:')) ? C.newsCard(x, !x.read) : `<a class="card li" href="#${NOTI_GO[x.kind] || 'dl-tb'}" style="display:block;${x.read ? '' : 'border-color:var(--navy)'}"><b style="${x.read ? 'font-weight:600' : ''}">${esc(x.title)}</b><div class="small">${esc(x.body)}</div><div class="tiny mut">${when(x.created_at)}</div></a>`).join('') : '<div class="load">Chưa có thông báo</div>';
        if (C.bindLinks) C.bindLinks(box);
        S.portal('POST', '/notifications/read', {}).then(() => store.set('srv-unread', 0), () => {});
      } catch (e) { box.innerHTML = errBox(e); }
    },
  };
};
/* Số thông báo chưa đọc cho trang chính khu vực đại lý */
S.unread = async () => { try { const n = (await S.portal('GET', '/notifications')).data.filter(x => !x.read).length; store.set('srv-unread', n); return n; } catch (_) { return store.get('srv-unread', 0); } };

/* ---------- Thông báo đẩy trên trình duyệt (đại lý) ----------
   iPhone: chỉ nhận được khi đã "Thêm vào Màn hình chính" (iOS 16.4+). Phải bấm nút để trình duyệt cho phép hỏi quyền. */
const F = self.CAVS_FIREBASE;
S.pushAvailable = () => !!(F && F.vapidKey && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window && location.protocol === 'https:');
S.pushOn = () => S.pushAvailable() && Notification.permission === 'granted' && !!store.get('push-token', null);
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
S.enablePush = async () => {
  if (!S.pushAvailable()) throw new SrvError(0, 'NO_PUSH', 'Trình duyệt này chưa hỗ trợ thông báo. Trên iPhone: bấm Chia sẻ › Thêm vào Màn hình chính, mở CAVS Connect từ biểu tượng rồi bật lại.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new SrvError(0, 'DENIED', 'Chưa cho phép thông báo. Mở cài đặt trang web của trình duyệt để cho phép.');
  if (!window.firebase) { await loadScript(F.sdk + 'firebase-app-compat.js'); await loadScript(F.sdk + 'firebase-messaging-compat.js'); }
  if (!firebase.apps.length) firebase.initializeApp(F.config);
  const reg = await navigator.serviceWorker.ready;
  const token = await firebase.messaging().getToken({ vapidKey: F.vapidKey, serviceWorkerRegistration: reg });
  if (!token) throw new SrvError(0, 'NO_TOKEN', 'Không lấy được mã nhận thông báo, thử lại sau.');
  await S.portal('POST', '/devices', { token, platform: 'web' });
  store.set('push-token', token);
};

/* ---------- Người dùng: gửi hỗ trợ thẳng cho CAVS ---------- */
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
let srvDealers = null;
S.dealers = async () => { if (srvDealers) return srvDealers; try { srvDealers = (await S.pub('GET', '/dealers')).data; } catch (_) { srvDealers = []; } return srvDealers; };
async function matchDealer(typed) {
  const name = fold(String(typed).split(' – ')[0]); if (name.length < 2) return null;
  const list = await S.dealers();
  const ex = list.filter(d => fold(d.name) === name); if (ex.length === 1) return ex[0].id;
  const part = list.filter(d => fold(d.name).includes(name) || name.includes(fold(d.name))); return part.length === 1 ? part[0].id : null;
}
async function photoData(file) {
  if (!/^image\//.test(file.type)) return null;
  const img = await createImageBitmap(file); const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  const url = cv.toDataURL('image/jpeg', 0.8); return url.length < 1.9e6 ? url : null;
}
const origSupport = R['yeu-cau'];
R['yeu-cau'] = prefill => {
  const v = origSupport(prefill);
  if (!S.on()) return v;
  const after = v.after;
  v.html = v.html.replace('<button class="btn full" type="submit">Gửi qua Zalo CAVS</button>',
    '<button class="btn full org" type="button" id="srvSend">Gửi cho CAVS</button><div style="height:8px"></div><button class="btn full alt" type="submit">Gửi qua Zalo CAVS</button>');
  v.after = function () {
    after.call(this);
    S.dealers().then(list => { const dl = $('#dlr'); if (dl && list.length) dl.innerHTML = list.map(d => `<option value="${esc(d.name + (d.province ? ' – ' + d.province : ''))}">`).join('') + dl.innerHTML; });
    $('#srvSend').onclick = async () => {
      const f = $('#sup'); if (!f.reportValidity()) return;
      const g = k => $('#s-' + k).value.trim();
      const b = $('#srvSend'); b.disabled = true; b.textContent = 'Đang gửi…';
      try {
        // supFiles: tệp khách đã chọn trong form (app.js)
        const all = C.supFiles ? C.supFiles() : [];
        const photos = []; for (const fl of all) { if (photos.length >= 3) break; const d = await photoData(fl).catch(() => null); if (d) photos.push(d); }
        const dealerId = await matchDealer(g('buy'));
        const issue = [g('err'), g('tried') ? 'Đã thử: ' + g('tried') : '', g('buydate') ? 'Ngày mua: ' + C.dmy(g('buydate')) : '', g('addr') ? 'Địa chỉ: ' + g('addr') : ''].filter(Boolean).join('\n').slice(0, 2000);
        const j = await S.pub('POST', '/support', { contact_name: g('name'), contact_phone: g('phone'), ...(dealerId ? { purchase_dealer_id: dealerId } : { purchase_place: g('buy') }),
          ...(g('model') ? { model: g('model') } : {}), ...(g('serial') ? { serial: g('serial') } : {}), issue, photos });
        const sent = store.get('sup-sent', []); sent.unshift({ code: j.data.code, phone: g('phone'), model: g('model'), at: new Date().toISOString() }); store.set('sup-sent', sent.slice(0, 10));
        store.set('sup-draft', {});
        C.modal(`<h3 style="margin-top:0">Đã gửi yêu cầu ${esc(j.data.code)}</h3><p class="small">${dealerId ? 'CAVS và đại lý nơi bạn mua đã nhận yêu cầu, sẽ liên hệ bạn sớm.' : 'CAVS đã nhận yêu cầu và sẽ liên hệ bạn sớm.'} Xem trạng thái ở tab Hỗ trợ.</p><button class="btn full" data-close>Đóng</button>`);
        C.go('ho-tro');
      } catch (e) { toast(e.offline || e.status === 0 ? e.message + ' Hoặc gửi qua Zalo.' : e.message); }
      finally { b.disabled = false; b.textContent = 'Gửi cho CAVS'; }
    };
  };
  return v;
};
const origHelp = R['ho-tro'];
const SENT = { new: 'CAVS đã nhận', contacted: 'Đã liên hệ bạn', resolved: 'Đã xử lý', closed: 'Đã đóng', rejected: 'Đã đóng' };
R['ho-tro'] = () => {
  const v = origHelp();
  const sent = S.on() ? store.get('sup-sent', []).slice(0, 3) : [];
  if (!sent.length) return v;
  v.html = v.html.replace('<h3>Hỗ trợ</h3>', `<h3>Hỗ trợ</h3><div class="card"><div class="tiny mut" style="font-weight:800;letter-spacing:.5px">YÊU CẦU ĐÃ GỬI</div>${sent.map(s => `<div class="row" style="margin-top:6px"><b class="grow">${esc(s.code)}${s.model ? ' · ' + esc(s.model) : ''}</b><span class="small" id="st-${esc(s.code)}" style="color:var(--navy);font-weight:700">…</span></div>`).join('')}</div>`);
  const after = v.after;
  v.after = function () {
    if (after) after.call(this);
    for (const s of sent) S.pub('GET', `/support/${encodeURIComponent(s.code)}?phone=${encodeURIComponent(s.phone)}`).then(j => { const el = document.getElementById('st-' + s.code); if (el) el.textContent = SENT[j.data.status] || j.data.status; }, () => {});
  };
  return v;
};
R['bao-hanh'] = () => R['ho-tro']();
}
