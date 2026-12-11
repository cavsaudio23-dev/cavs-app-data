/* CAVS Connect – bản web: Tin mới cho mọi người dùng, popup tin ghim, mở màn theo liên kết của bài đăng,
   chương trình may mắn cho đại lý (vòng quay, rút phong bao). Cùng máy chủ, cùng luật với app Android.
   Nội dung, ảnh, chương trình đều do Nhật Hoàng Work đăng: không cần sửa trang này khi đổi nội dung. */
'use strict';
{
const { $, esc, store, toast, routes: R } = C;
const S = C.srv;
const when = v => { if (!v) return ''; const d = new Date(v); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${C.dmy(d)}`; };
const vnd = v => Math.round(+v || 0).toLocaleString('vi-VN') + ' đ';

/* ---------- Liên kết trong bài đăng → trang ---------- */
const TAB = { products: 'san-pham', config: 'cau-hinh', dealers: 'dai-ly', support: 'ho-tro', contact: 'lien-he' };
const DL = { home: 'dl', order: 'dl-dh', orders: 'dl-tt', debt: 'dl-cn', purchases: 'dl-ls', files: 'dl-file', warranty: 'dl-mbh', support: 'dl-ht', notifications: 'dl-tb', lucky: 'dl-mm', targets: 'dl-th' };
C.linkHash = link => {
  if (!link) return null;
  const i = link.indexOf(':'); if (i < 0) return null;
  const k = link.slice(0, i), v = link.slice(i + 1);
  if (k === 'tab') return TAB[v] || null;
  if (k === 'product') return 'p-' + v;
  if (k === 'dealer') return DL[v] || null;
  if (k === 'lucky') return 'dl-mm-' + v;
  if (k === 'target') return 'dl-th-' + v;
  return null;
};
C.openLink = link => {
  if (!link) return;
  if (link.startsWith('url:https://')) { window.open(link.slice(4), '_blank', 'noopener'); return; }
  const h = C.linkHash(link); if (h) C.go(h);
};
const canOpen = link => !!link && (link.startsWith('url:https://') || !!C.linkHash(link));
C.newsCard = (n, bold) => `<div class="card" style="padding:0;overflow:hidden;${bold ? 'border-color:var(--navy)' : ''}">
  ${n.image ? `<img src="${esc(n.image)}" alt="" loading="lazy" style="width:100%;max-height:220px;object-fit:cover;display:block" onerror="this.remove()">` : ''}
  <div style="padding:12px 14px"><b>${esc(n.title)}</b><div class="small" style="white-space:pre-wrap">${esc(n.body)}</div>
  <div class="row" style="margin-top:6px"><span class="tiny mut grow">${when(n.created_at)}</span>${canOpen(n.link) ? `<button class="btn sm" data-link="${esc(n.link)}">Xem ngay ›</button>` : ''}</div></div></div>`;
C.bindLinks = box => box.querySelectorAll('[data-link]').forEach(b => b.onclick = e => { e.preventDefault(); C.openLink(b.dataset.link); });

/* ---------- Tin mới (mọi người dùng) ---------- */
let news = null;
const seenMax = () => +store.get('news-seen', 0) || 0;
async function loadNews() {
  if (!S?.on()) return [];
  try { news = (await S.pub('GET', '/news')).data; } catch (_) { news = news || []; }
  bell();
  return news;
}
function bell() {
  let b = $('#bell');
  if (!b) {
    b = document.createElement('a');
    b.id = 'bell'; b.className = 'act'; b.href = '#tin-moi'; b.setAttribute('aria-label', 'Tin mới');
    b.style.cssText = 'position:relative;padding:7px 10px';
    $('header.top').appendChild(b);
  }
  const n = (news || []).filter(x => +x.id > seenMax()).length;
  b.innerHTML = `🔔${n ? `<span style="position:absolute;top:-4px;right:-4px;background:var(--org);color:#fff;border-radius:10px;font-size:11px;font-weight:800;padding:0 5px;min-width:18px;text-align:center">${n > 9 ? '9+' : n}</span>` : ''}`;
}
R['tin-moi'] = () => ({
  title: 'Tin mới', html: '<div id="nw"><div class="load">Đang tải…</div></div>',
  async after() {
    const box = $('#nw');
    if (!S?.on()) { box.innerHTML = '<div class="load">Chưa kết nối máy chủ CAVS.</div>'; return; }
    const list = await loadNews();
    const dl = S.dealer();
    box.innerHTML = (dl ? `<a class="card li" href="#dl-tb"><span class="grow"><b>Thông báo riêng cho đại lý</b>${store.get('srv-unread', 0) ? ` <span class="pill o">${store.get('srv-unread', 0)} mới</span>` : ''}</span><span class="go">›</span></a>` : '')
      + (list.length ? list.map(n => C.newsCard(n)).join('') : '<div class="load">Chưa có tin mới</div>');
    C.bindLinks(box);
    if (list.length) { store.set('news-seen', Math.max(...list.map(n => +n.id))); bell(); }
  },
});

/* ---------- Popup tin ghim: mỗi tin 1 lần trên mỗi trình duyệt ---------- */
async function pinnedPopup() {
  const list = await loadNews();
  const shown = new Set(store.get('news-popup', []));
  const cands = list.filter(n => n.pinned);
  if (S.dealer()) {
    try { (await S.portal('GET', '/notifications')).data.filter(n => n.pinned && !n.broadcast).forEach(n => cands.push(n)); } catch (_) {}
  }
  const n = cands.find(x => !shown.has(String(x.id)));
  if (!n) return;
  store.set('news-popup', [...shown, String(n.id)].slice(-200));
  C.modal(`${n.image ? `<img src="${esc(n.image)}" alt="" style="width:100%;max-height:260px;object-fit:cover;border-radius:12px;display:block;margin-bottom:10px" onerror="this.remove()">` : ''}
    <h3 style="margin-top:0">${esc(n.title)}</h3><p class="small" style="white-space:pre-wrap">${esc(n.body)}</p>
    <div class="row">${canOpen(n.link) ? `<button class="btn grow" id="popGo">Xem ngay</button>` : ''}<button class="btn alt grow" data-close>Đóng</button></div>`);
  const g = $('#popGo'); if (g) g.onclick = () => { C.closeModal(); C.openLink(n.link); };
}
C.ready.then(() => setTimeout(() => pinnedPopup().catch(() => {}), 1500));
// Mở trang từ thông báo đẩy trên trình duyệt: ...#lk=<liên kết>
addEventListener('hashchange', () => { const h = decodeURIComponent(location.hash.slice(1)); if (h.startsWith('lk=')) { const l = h.slice(3); history.replaceState(null, '', '#san-pham'); C.openLink(l); } });

/* ---------- Chương trình may mắn (đại lý) ---------- */
const THEME = {
  red: { top: '#C8102E', bot: '#6E0614', acc: '#F7C948', slices: ['#E3262F', '#F7C948', '#B0101E', '#FFF4D6'] },
  navy: { top: '#13306E', bot: '#06122E', acc: '#F2C14E', slices: ['#0B1F4B', '#F2C14E', '#1D4E9E', '#FFFFFF'] },
  gold: { top: '#8A6A1F', bot: '#2E2108', acc: '#FFE08A', slices: ['#C9A227', '#7A1F12', '#F5E6B8', '#3D2C08'] },
};
const lum = hex => { const n = parseInt(hex.slice(1), 16), f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
const ink = c => lum(c) > 0.55 ? '#3A0A0A' : '#fff';
const ref = () => [...crypto.getRandomValues(new Uint8Array(10))].map(b => b.toString(16).padStart(2, '0')).join('');
const earnText = p => {
  const e = p.earn || {}, parts = [];
  if (e.per_value) parts.push(`mỗi ${vnd(e.per_value)} doanh số`);
  if (e.per_voucher != null) parts.push(e.per_voucher > 0 ? `mỗi đơn hàng từ ${vnd(e.per_voucher)}` : 'mỗi đơn hàng');
  const base = parts.length ? parts.join(' và ') + ' trong thời gian chương trình = 1 lượt' : 'lượt do nhân viên kinh doanh CAVS cấp';
  return base[0].toUpperCase() + base.slice(1) + (e.max ? ` · tối đa ${e.max} lượt` : '');
};
const stateText = p => p.live ? (p.turns.left > 0 ? `Còn ${p.turns.left} lượt` : 'Hết lượt') : p.upcoming ? 'Bắt đầu ' + C.dmy(p.starts_at) : p.status === 'paused' ? 'Tạm dừng' : 'Đã kết thúc';
S.lucky = async () => { const l = (await S.portal('GET', '/lucky')).data; store.set('lucky-turns', l.filter(p => p.live).reduce((t, p) => t + p.turns.left, 0)); return l; };

R['dl-mm'] = () => {
  if (!S.dealer()) { C.go('dl'); return { html: '' }; }
  return {
    title: 'Chương trình may mắn', tab: 'dai-ly', html: '<div id="mm"><div class="load">Đang tải…</div></div>',
    async after() {
      const box = $('#mm');
      try {
        const l = await S.lucky();
        box.innerHTML = l.length ? l.map(p => { const t = THEME[p.theme] || THEME.red, hot = p.live && p.turns.left > 0;
          return `<a href="#dl-mm-${esc(p.id)}" style="display:flex;gap:12px;align-items:center;text-decoration:none;color:#fff;border-radius:18px;padding:16px;margin-bottom:12px;background:linear-gradient(135deg,${t.top},${t.bot})">
            <span style="font-size:40px">${p.kind === 'wheel' ? '🎡' : '🧧'}</span><span class="grow"><b style="font-size:17px">${esc(p.name)}</b>${p.intro ? `<br><span class="small" style="color:#FCE9D8">${esc(p.intro)}</span>` : ''}
            <br><span class="tiny" style="color:#FCE9D8">${p.kind === 'wheel' ? 'Vòng quay' : 'Phong bao'} · đến ${C.dmy(p.ends_at)}</span></span>
            <span style="border-radius:20px;padding:6px 10px;font-size:12.5px;font-weight:800;white-space:nowrap;background:${hot ? t.acc : '#ffffff3d'};color:${hot ? '#3A0A0A' : '#fff'}">${stateText(p)}</span></a>`; }).join('')
          : '<div class="load">Hiện chưa có chương trình nào. CAVS sẽ báo khi có vòng quay hoặc phong bao may mắn mới.</div>';
      } catch (e) { box.innerHTML = `<div class="card" style="color:var(--red)">${esc(e.message)}</div>`; }
    },
  };
};

R['dl-mm-'] = id => {
  if (!S.dealer()) { C.go('dl'); return { html: '' }; }
  return { title: 'Chương trình may mắn', tab: 'dai-ly', html: '<div id="mp"><div class="load">Đang tải…</div></div>', after: () => playPage(id) };
};

async function playPage(id) {
  const box = $('#mp');
  let p;
  try { p = (await S.lucky()).find(x => x.id === id); } catch (e) { box.innerHTML = `<div class="card" style="color:var(--red)">${esc(e.message)}</div>`; return; }
  if (!p) { box.innerHTML = '<div class="load">Chương trình không còn.</div>'; return; }
  $('#ttl').textContent = p.name;
  const t = THEME[p.theme] || THEME.red;
  const can = () => p.live && p.turns.left > 0;
  const note = () => !p.live ? (p.upcoming ? 'Chương trình bắt đầu ' + C.dmy(p.starts_at) : p.status === 'paused' ? 'Chương trình đang tạm dừng' : 'Chương trình đã kết thúc') : p.turns.left > 0 ? `Bạn còn ${p.turns.left} lượt ${p.kind === 'wheel' ? 'quay' : 'rút phong bao'}` : 'Bạn đã hết lượt';
  const panel = (title, html) => `<div style="background:#00000040;border-radius:16px;padding:12px 14px;margin-top:12px"><b style="color:${t.acc}">${title}</b><div style="margin-top:6px">${html}</div></div>`;
  const draw = () => {
    if (!box.isConnected) return;   // đã chuyển sang trang khác
    box.innerHTML = `<div style="margin:-14px -14px 0;padding:14px 14px 28px;min-height:80vh;color:#fff;background:linear-gradient(${t.top},${t.bot})">
      ${p.intro ? `<p class="small" style="color:#FCE9D8;margin:0 4px 8px">${esc(p.intro)}</p>` : ''}
      <div style="text-align:center"><span id="mmNote" style="display:inline-block;border:1.5px solid ${t.acc};color:${t.acc};background:#00000042;border-radius:24px;padding:8px 16px;font-weight:800">${note()}</span></div>
      <div id="game" style="margin-top:14px"></div>
      ${p.live && p.turns.left === 0 ? `<p class="small" style="text-align:center;color:#FCE9D8">${p.earn.linked || (!p.earn.per_value && p.earn.per_voucher == null) ? 'Nhập thêm hàng để có thêm lượt. ' + esc(earnText(p)) + '.' : 'Tài khoản đại lý chưa nối dữ liệu bán hàng: liên hệ nhân viên kinh doanh để được cộng lượt.'}</p>` : ''}
      ${panel('Giải thưởng', p.prizes.filter(z => !z.is_lose).map(z => `<div class="row" style="padding:4px 0">${z.image ? `<img src="${esc(z.image)}" alt="" style="width:40px;height:40px;object-fit:cover;border-radius:8px">` : '<span style="font-size:24px">🎁</span>'}<b class="grow">${esc(z.name)}</b><span class="small" style="color:${z.left === 0 ? '#ffffff88' : t.acc};font-weight:700">${z.left === 0 ? 'Đã hết' : 'Còn ' + z.left}</span></div>`).join(''))}
      ${panel('Cách nhận lượt', `<div class="small">${esc(earnText(p))}</div>${p.earn.linked && (p.earn.per_value || p.earn.per_voucher != null) ? `<div class="tiny" style="color:#FCE9D8">Doanh số đã ghi nhận: ${vnd(p.turns.sales)}</div>` : ''}<div class="tiny" style="color:#FCE9D8">Thời gian: ${C.dmy(p.starts_at)} – ${C.dmy(p.ends_at)}</div>`)}
      ${p.plays.length ? panel('Kết quả của bạn', p.plays.map(x => `<div class="row small" style="padding:3px 0"><span>${x.is_lose ? '🍀' : '🎁'}</span><span class="grow">${esc(x.prize_name)}</span><span class="tiny" style="color:${x.delivered_at ? t.acc : '#FCE9D8'}">${x.is_lose ? when(x.created_at) : x.delivered_at ? 'Đã trao' : 'Chờ trao'}</span></div>`).join('')) : ''}
      ${p.rules ? panel('Thể lệ', `<div class="small" style="white-space:pre-wrap">${esc(p.rules)}</div>`) : ''}</div>`;
    if (p.kind === 'wheel') wheel(); else envelopes();
  };
  const refresh = async () => { try { const np = (await S.lucky()).find(x => x.id === id); if (np) p = np; } catch (_) {} draw(); };
  let busy = false;
  // Máy chủ quyết định kết quả. Mất mạng giữa chừng: gửi lại cùng mã lượt, không mất 2 lượt.
  async function play() {
    const r = ref();
    for (let i = 0; i < 2; i++) {
      try { return (await S.portal('POST', `/lucky/${id}/play`, { client_ref: r })).data; }
      catch (e) { if (e.status === 0 && i === 0) continue; toast(e.message); refresh(); return null; }
    }
    return null;
  }
  const result = (lose, name, img) => new Promise(done => {
    C.modal(`<div style="text-align:center"><div style="font-size:56px">${lose ? '🍀' : '🎉'}</div><h3 style="margin:6px 0">${lose ? 'Chưa trúng lần này' : 'Chúc mừng quý đại lý!'}</h3>
      ${img && !lose ? `<img src="${esc(img)}" alt="" style="max-height:130px;border-radius:12px">` : ''}
      <div style="font-size:${lose ? 15 : 20}px;font-weight:800;color:${lose ? 'var(--mut)' : '#C8102E'};margin:6px 0">${esc(name)}</div>
      <p class="small mut">${lose ? 'Chúc may mắn ở lượt sau.' : 'Nhân viên kinh doanh phụ trách sẽ liên hệ trao giải. Giải được lưu trong mục "Kết quả của bạn".'}</p>
      <button class="btn full" data-close>Đóng</button></div>`);
    const obs = new MutationObserver(() => { if (!$('#modal').classList.contains('on')) { obs.disconnect(); done(); } });
    obs.observe($('#modal'), { attributes: true });
  });

  function wheel() {
    const g = box.querySelector('#game'), n = p.prizes.length, W = Math.min(g.clientWidth || 340, 380);
    g.innerHTML = `<div style="position:relative;width:${W}px;height:${W + 14}px;margin:0 auto">
      <canvas id="wc" width="${W * 2}" height="${W * 2}" style="position:absolute;top:14px;left:0;width:${W}px;height:${W}px"></canvas>
      <svg width="34" height="44" viewBox="0 0 34 44" style="position:absolute;top:0;left:${W / 2 - 17}px;filter:drop-shadow(0 2px 3px #0008)"><path d="M17 44 0 11Q17 -6 34 11Z" fill="#fff" stroke="${t.acc}" stroke-width="3"/><circle cx="17" cy="14" r="5" fill="${t.acc}"/></svg>
      <button id="spin" style="position:absolute;top:${14 + W / 2 - 38}px;left:${W / 2 - 38}px;width:76px;height:76px;border-radius:50%;border:4px solid #fff;font-weight:900;font-size:17px;letter-spacing:1px;cursor:pointer;box-shadow:0 4px 10px #0006;
        background:${can() ? `radial-gradient(#FFF1B8,${t.acc})` : '#9ca3af'};color:${can() ? '#6E0614' : '#fff'}" ${can() ? '' : 'disabled'}>QUAY</button></div>`;
    const cv = $('#wc'), x = cv.getContext('2d'), sweep = 2 * Math.PI / n;
    let angle = +(store.get('wheel-angle-' + id, 0)) || 0;
    const paint = a => {
      const r = W, c = W, rim = r * 0.09, inner = r - rim;
      x.clearRect(0, 0, 2 * W, 2 * W);
      x.fillStyle = t.bot; x.beginPath(); x.arc(c, c, r, 0, 2 * Math.PI); x.fill();
      const gr = x.createRadialGradient(c, c, 0, c, c, r); gr.addColorStop(0, t.acc); gr.addColorStop(1, t.top);
      x.fillStyle = gr; x.beginPath(); x.arc(c, c, r - 4, 0, 2 * Math.PI); x.fill();
      const lights = Math.max(16, n * 2);
      for (let i = 0; i < lights; i++) { const b = i * 2 * Math.PI / lights; x.fillStyle = i % 2 ? '#fff' : '#FFE9A8'; x.beginPath(); x.arc(c + Math.cos(b) * (r - rim / 2), c + Math.sin(b) * (r - rim / 2), rim * 0.22, 0, 2 * Math.PI); x.fill(); }
      x.save(); x.translate(c, c); x.rotate(a);
      p.prizes.forEach((z, i) => {
        const col = z.color || (z.is_lose ? '#6B7280' : t.slices[i % t.slices.length]), st = -Math.PI / 2 + i * sweep;
        x.fillStyle = col; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, inner, st, st + sweep); x.closePath(); x.fill();
        x.strokeStyle = '#ffffffb3'; x.lineWidth = 3; x.stroke();
        x.save(); x.rotate(st + sweep / 2); x.fillStyle = ink(col); x.textAlign = 'right'; x.textBaseline = 'middle';
        const fs = n > 8 ? 22 : 25; x.font = `800 ${fs}px "Be Vietnam Pro",sans-serif`;
        const words = z.name.split(' '), lines = []; let ln = '';
        for (const w of words) { const tr = ln ? ln + ' ' + w : w; if (x.measureText(tr).width > inner * 0.62 && ln) { lines.push(ln); ln = w; } else ln = tr; }
        lines.push(ln); const show = lines.slice(0, 2); if (lines.length > 2) show[1] += '…';
        show.forEach((l, k) => x.fillText(l, inner - 24, (k - (show.length - 1) / 2) * fs * 1.1));
        x.restore();
      });
      x.restore();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(c, c, r * 0.24, 0, 2 * Math.PI); x.fill();
    };
    paint(angle);
    $('#spin').onclick = async () => {
      if (busy || !can()) return; busy = true; $('#spin').disabled = true;
      const r = await play(); if (!r) { busy = false; return; }
      const idx = Math.max(0, p.prizes.findIndex(z => z.id === r.play.prize_id));
      const center = (idx + 0.5) * sweep + (Math.random() - 0.5) * sweep * 0.6;
      const base = ((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      const end = angle + 6 * 2 * Math.PI + ((((2 * Math.PI - center - base) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
      const from = angle, t0 = performance.now(), dur = 5200;
      await new Promise(ok => { const step = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - (1 - k) ** 4; paint(from + (end - from) * e); if (k < 1) requestAnimationFrame(step); else ok(); }; requestAnimationFrame(step); });
      angle = end; store.set('wheel-angle-' + id, angle % (2 * Math.PI));
      const z = p.prizes.find(q => q.id === r.play.prize_id);
      await result(r.play.is_lose, r.play.prize_name, z?.image);
      busy = false; refresh();
    };
  }

  function envelopes() {
    const g = box.querySelector('#game');
    g.innerHTML = `<p style="text-align:center;font-weight:700;color:${t.acc};margin:0 0 10px">${can() ? 'Chọn 1 phong bao' : '&nbsp;'}</p>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;max-width:380px;margin:0 auto">${Array.from({ length: 9 }, (_, i) => `
      <button data-e="${i}" style="aspect-ratio:.72;border-radius:12px;border:1.5px solid ${t.acc};cursor:${can() ? 'pointer' : 'default'};position:relative;overflow:hidden;padding:0;transition:transform .45s,opacity .3s;
        background:linear-gradient(${t.top},${t.bot});box-shadow:0 3px 6px #0006;${can() ? `animation:wob 1.4s ease-in-out ${i * 0.12}s infinite` : ''}">
        <span style="position:absolute;left:0;right:0;top:0;height:30%;background:#0000002e;border-bottom-left-radius:50% 40%;border-bottom-right-radius:50% 40%"></span>
        <span style="position:absolute;left:26%;right:26%;top:36%;aspect-ratio:1;border-radius:50%;background:${t.acc};border:2px solid #fffb;display:grid;place-items:center;font-weight:900;color:${t.bot};font-size:13px">LỘC</span>
        <span style="position:absolute;bottom:8px;left:0;right:0;text-align:center;color:${t.acc};font-weight:900;letter-spacing:2px;font-size:11px">CAVS</span></button>`).join('')}</div>
      <style>@keyframes wob{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(2deg)}}</style>`;
    g.querySelectorAll('[data-e]').forEach(b => b.onclick = async () => {
      if (busy || !can()) return; busy = true;
      const r = await play(); if (!r) { busy = false; return; }
      g.querySelectorAll('[data-e]').forEach(o => { o.style.animation = 'none'; if (o !== b) o.style.opacity = '.45'; });
      b.style.transform = 'scaleX(0)';
      await new Promise(ok => setTimeout(ok, 450));
      b.style.background = '#FFF8E6';
      b.innerHTML = `<span style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;padding:6px"><span style="font-size:30px">${r.play.is_lose ? '🍀' : '🎁'}</span><b style="font-size:12.5px;color:${r.play.is_lose ? '#6B7280' : '#B0101E'};line-height:1.2">${esc(r.play.prize_name)}</b></span>`;
      b.style.transform = 'scale(1.08)';
      await new Promise(ok => setTimeout(ok, 800));
      const z = p.prizes.find(q => q.id === r.play.prize_id);
      await result(r.play.is_lose, r.play.prize_name, z?.image);
      busy = false; refresh();
    });
  }
  draw();
}

/* ---------- Chương trình thưởng (đại lý): đạt mốc doanh số / cộng dồn sản phẩm → quà ---------- */
const tFmt = (p, v) => p.metric === 'sales' ? vnd(v) : Math.round(v) + ' sp';
const targetCard = (p, hi) => {
  const top = p.tiers.length ? p.tiers[p.tiers.length - 1].threshold : 1;
  const st = p.live ? 'Đang chạy' : p.status === 'paused' ? 'Tạm dừng' : new Date(p.starts_at) > new Date() ? 'Sắp bắt đầu' : 'Đã kết thúc';
  const what = p.metric === 'sales' ? 'Doanh số' + (p.product_label ? ' ' + p.product_label : '') : 'Cộng dồn ' + (p.product_label || 'sản phẩm');
  return `<div class="card" style="${hi ? 'border-color:var(--navy);border-width:2px' : ''}">
    <div class="row"><span style="font-size:24px">${p.metric === 'sales' ? '🏆' : '📦'}</span><b class="grow" style="font-size:16.5px">${esc(p.name)}</b><span class="pill" style="${p.live ? 'background:#ffe9dc;color:#b2470c' : ''}">${st}</span></div>
    ${p.intro ? `<div class="small" style="margin-top:4px">${esc(p.intro)}</div>` : ''}
    <div class="tiny mut">${esc(what)} · ${C.dmy(p.starts_at)} – ${C.dmy(p.ends_at)}</div>
    ${!p.linked ? '<p class="small mut">Tài khoản đại lý chưa nối dữ liệu bán hàng của CAVS: nhờ nhân viên phụ trách nối để xem tiến độ.</p>' : `
      <div class="row" style="margin-top:10px"><span class="small mut grow">Đã đạt</span><b style="font-size:17px;color:var(--navy)">${tFmt(p, p.value)}</b></div>
      <div style="height:10px;border-radius:6px;background:var(--bg);overflow:hidden;margin:6px 0"><div style="height:100%;width:${Math.min(100, p.value / top * 100)}%;background:var(--navy)"></div></div>
      <b class="small" style="color:var(--navy)">${p.next ? `Còn ${tFmt(p, p.next.remaining)} nữa để nhận: ${esc(p.next.gift)}` : p.tiers.length ? 'Đã đạt mốc cao nhất 🎉' : ''}</b>`}
    <div style="margin-top:8px">${p.tiers.map(t => `<div class="row small" style="padding:3px 0"><span style="color:${t.earned || t.delivered ? 'var(--ok)' : 'var(--mut)'}">${t.delivered ? '✔' : t.earned ? '🎁' : t.reached ? '✓' : '○'}</span>
      <span class="grow"><b style="color:var(--navy)">${tFmt(p, t.threshold)}</b> ${esc(t.gift)}</span><span class="tiny" style="font-weight:700;color:${t.earned || t.delivered ? 'var(--ok)' : 'var(--mut)'}">${t.delivered ? 'Đã trao' : t.earned ? 'Được quà' : t.reached ? 'Đã vượt' : ''}</span></div>`).join('')}</div>
    <div class="tiny mut">${p.stack ? 'Đạt mốc nào nhận quà mốc đó.' : 'Nhận quà của mốc cao nhất đạt được.'}</div>
    ${p.rules ? `<details style="margin-top:6px"><summary class="small" style="font-weight:700;color:var(--navy);cursor:pointer">Thể lệ</summary><div class="small" style="white-space:pre-wrap;margin-top:4px">${esc(p.rules)}</div></details>` : ''}</div>`;
};
const targetsRoute = id => {
  if (!S.dealer()) { C.go('dl'); return { html: '' }; }
  return {
    title: 'Chương trình thưởng', tab: 'dai-ly', html: '<div id="th"><div class="load">Đang tải…</div></div>',
    async after() {
      const box = $('#th');
      try {
        const l = (await S.portal('GET', '/targets')).data;
        if (id) l.sort((a, b) => (a.id === id ? 0 : 1) - (b.id === id ? 0 : 1));
        box.innerHTML = l.length ? l.map(p => targetCard(p, p.id === id)).join('') : '<div class="load">Hiện chưa có chương trình thưởng. CAVS sẽ báo khi có chương trình mới.</div>';
      } catch (e) { box.innerHTML = `<div class="card" style="color:var(--red)">${esc(e.message)}</div>`; }
    },
  };
};
R['dl-th'] = () => targetsRoute(null);
R['dl-th-'] = id => targetsRoute(id);
}
