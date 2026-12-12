/* CAVS · Form "Tìm cửa hàng gần bạn" để nhúng vào web cavsaudio.vn (và web khác của CAVS).
   Khách để lại số → hệ thống CAVS chuyển cho đại lý gần nhất (cùng tỉnh trước), đại lý gọi lại; nhân viên kinh doanh CAVS theo dõi.

   Cách dùng (dán vào trang, chỗ muốn hiện):
     Form hiện sẵn:
       <div data-cavs-lead></div>
     Nút bấm mở form (vd trang sản phẩm, điền sẵn tên sản phẩm):
       <div data-cavs-lead="button" data-product="CAVS X600" data-label="Tìm cửa hàng gần bạn"></div>
     Cuối trang (một lần):
       <script src="https://cavsaudio23-dev.github.io/cavs-app-data/web/khach-hoi-mua.js" defer></script>
   Tùy chọn: data-title (tiêu đề form), data-api (địa chỉ máy chủ, mặc định lấy từ server.json). */
(() => {
  'use strict';
  if (window.__cavsLead) return; window.__cavsLead = true;
  const SRC = document.currentScript && document.currentScript.src;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let apiP = null, provP = null;
  const api = el => {
    if (el.dataset.api) return Promise.resolve(el.dataset.api.replace(/\/$/, ''));
    if (!apiP) apiP = fetch(new URL('../server.json', SRC || location.href), { cache: 'no-cache' }).then(r => r.json()).then(j => String(j.api || '').replace(/\/$/, ''));
    return apiP;
  };
  const provinces = el => {
    if (!provP) provP = api(el).then(a => fetch(a + '/public/connect/provinces')).then(r => r.json()).then(j => j.data || []).catch(() => { provP = null; return []; });
    return provP;
  };

  const CSS = `
    :host{all:initial;display:block;font-family:inherit;color:#121a26;line-height:1.45}
    *{box-sizing:border-box;font-family:inherit}
    .box{background:#fff;border:1px solid #e1e6ee;border-radius:16px;padding:18px;max-width:520px}
    h3{margin:0 0 4px;font-size:20px;color:#13294b}
    p{margin:0 0 12px;font-size:14px;color:#556173}
    label{display:block;font-size:14px;font-weight:600;margin:10px 0 4px;color:#13294b}
    input,select,textarea{width:100%;font-size:16px;padding:11px 12px;border:1px solid #cfd7e3;border-radius:10px;background:#fff;color:#121a26}
    input:focus,select:focus,textarea:focus{outline:2px solid #13294b33;border-color:#13294b}
    textarea{min-height:84px;resize:vertical}
    .g2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    @media (max-width:480px){.g2{grid-template-columns:1fr}}
    button{cursor:pointer;border:0;border-radius:12px;font-size:16px;font-weight:700;min-height:48px;padding:0 20px}
    .go{width:100%;margin-top:14px;background:#13294b;color:#fff}
    .go:disabled{opacity:.6;cursor:default}
    .open{background:#13294b;color:#fff}
    .note{font-size:12.5px;color:#556173;margin-top:10px}
    .err{color:#c0392b;font-size:14px;margin-top:10px}
    .ok{text-align:center;padding:10px 0}.ok b{display:block;font-size:18px;color:#13294b;margin:6px 0}
    .tick{width:52px;height:52px;border-radius:50%;background:#e6f4ec;color:#1f6b3f;font-size:30px;line-height:52px;margin:0 auto}
    .hp{position:absolute;left:-9999px;width:1px;height:1px;opacity:0}
    .ov{position:fixed;inset:0;background:rgba(10,18,32,.55);display:flex;align-items:center;justify-content:center;padding:16px;z-index:2147483000}
    .ov .box{width:100%;max-height:92vh;overflow:auto;position:relative}
    .x{position:absolute;top:8px;right:8px;background:none;color:#556173;font-size:26px;min-height:40px;padding:0 10px}`;

  function form(el, root, onDone) {
    const prod = el.dataset.product || '';
    const box = document.createElement('div'); box.className = 'box';
    box.innerHTML = `<h3>${esc(el.dataset.title || 'Tìm cửa hàng CAVS gần bạn')}</h3>
      <p>Để lại số điện thoại, cửa hàng CAVS gần anh/chị nhất sẽ gọi lại tư vấn, báo giá, lắp đặt tận nơi.</p>
      <form novalidate>
        <div class="g2"><div><label for="n">Tên anh/chị *</label><input id="n" autocomplete="name" required minlength="2" maxlength="120"></div>
          <div><label for="p">Số điện thoại *</label><input id="p" type="tel" inputmode="tel" autocomplete="tel" required></div></div>
        <div class="g2"><div><label for="v">Tỉnh / thành *</label><select id="v" required><option value="">Đang tải…</option></select></div>
          <div><label for="d">Phường / xã, quận / huyện</label><input id="d" maxlength="120"></div></div>
        <label for="x">Anh/chị cần gì *</label><textarea id="x" required maxlength="2000" placeholder="VD: dàn karaoke gia đình phòng 25m², tầm 30 triệu">${prod ? esc('Quan tâm ' + prod) : ''}</textarea>
        <input class="hp" id="w" tabindex="-1" autocomplete="off" aria-hidden="true">
        <button class="go" type="submit">Nhờ cửa hàng gần nhất gọi lại</button>
        <div class="err" role="alert" hidden></div>
        <div class="note">Số điện thoại chỉ dùng để cửa hàng CAVS liên hệ tư vấn cho anh/chị.</div>
      </form>`;
    root.appendChild(box);
    const $ = s => box.querySelector(s), err = $('.err'), go = $('.go');
    provinces(el).then(list => { $('#v').innerHTML = '<option value="">Chọn tỉnh / thành</option>' + list.map(p => `<option>${esc(p)}</option>`).join(''); });
    const fail = m => { err.textContent = m; err.hidden = false; };
    $('form').onsubmit = async e => {
      e.preventDefault(); err.hidden = true;
      const g = s => $(s).value.trim();
      if (g('#w')) return;
      if (g('#n').length < 2) return fail('Vui lòng nhập tên.');
      if (g('#p').replace(/\D/g, '').length < 9) return fail('Số điện thoại chưa đúng.');
      if (!g('#v')) return fail('Vui lòng chọn tỉnh / thành.');
      if (g('#x').length < 5) return fail('Vui lòng ghi nhu cầu (ít nhất vài chữ).');
      go.disabled = true; go.textContent = 'Đang gửi…';
      try {
        const a = await api(el);
        const r = await fetch(a + '/public/connect/leads', { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: g('#n'), phone: g('#p'), province: g('#v'), ...(g('#d') ? { district: g('#d') } : {}), need: g('#x'),
            ...(prod ? { products: prod.slice(0, 500) } : {}), source: 'web' }) });
        const j = await r.json().catch(() => null);
        if (!r.ok) throw new Error((j && j.error && j.error.message) || 'Chưa gửi được, vui lòng thử lại.');
        const dl = j.data.dealer;
        box.innerHTML = `<div class="ok"><div class="tick">✓</div><b>${dl ? `Cửa hàng ${esc(dl.name)}${dl.province ? ' (' + esc(dl.province) + ')' : ''} sẽ gọi lại anh/chị sớm.` : 'CAVS đã nhận, nhân viên CAVS sẽ gọi lại anh/chị sớm.'}</b>
          <p>Mã yêu cầu ${esc(j.data.code)}</p></div>`;
        if (onDone) onDone();
      } catch (ex) {
        fail(ex && ex.message && !/fetch/i.test(ex.message) ? ex.message : 'Không kết nối được, vui lòng thử lại hoặc gọi hotline CAVS.');
        go.disabled = false; go.textContent = 'Nhờ cửa hàng gần nhất gọi lại';
      }
    };
    return box;
  }

  function mount(el) {
    if (el.__cavs) return; el.__cavs = true;
    const root = el.attachShadow ? el.attachShadow({ mode: 'open' }) : el;
    const st = document.createElement('style'); st.textContent = CSS; root.appendChild(st);
    if (el.dataset.cavsLead !== 'button') { form(el, root); return; }
    const b = document.createElement('button'); b.className = 'open'; b.type = 'button'; b.textContent = el.dataset.label || 'Tìm cửa hàng gần bạn';
    root.appendChild(b);
    b.onclick = () => {
      const ov = document.createElement('div'); ov.className = 'ov'; root.appendChild(ov);
      const close = () => { ov.remove(); document.removeEventListener('keydown', key); };
      const key = e => { if (e.key === 'Escape') close(); };
      document.addEventListener('keydown', key);
      ov.onclick = e => { if (e.target === ov) close(); };
      const x = document.createElement('button'); x.className = 'x'; x.type = 'button'; x.setAttribute('aria-label', 'Đóng'); x.textContent = '×'; x.onclick = close;
      const box = form(el, ov, () => box.appendChild(x));
      box.appendChild(x);
      setTimeout(() => { const n = box.querySelector('#n'); if (n) n.focus(); }, 30);
    };
  }
  const scan = () => document.querySelectorAll('[data-cavs-lead]').forEach(mount);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
  window.CAVSLead = { scan };
})();
