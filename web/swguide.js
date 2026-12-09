/* Hướng dẫn phần mềm vang số trên máy tính – dùng chung cho CAVS Connect và CAVS Tool bản web.
   Nội dung: software_guides.json ở gốc kho cavs-app-data (cùng nguồn với app Android).
   Sửa nội dung thì sửa file JSON đó, không sửa ở đây. */
'use strict';
window.SWG = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  /** Bỏ dấu để gõ "chong hu" vẫn tìm ra "chống hú". */
  const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
  const src = document.currentScript && document.currentScript.src;
  let data = null;
  const ready = fetch(new URL('../software_guides.json', src || location.href), { cache: 'no-cache' })
    .then(r => (r.ok ? r.json() : null))
    .then(j => { if (j && Array.isArray(j.guides) && j.guides.length) data = j; })
    .catch(() => {});

  const css = document.createElement('style');
  css.textContent = `
details.swg{background:var(--card,#fff);border:1px solid var(--line,transparent);border-radius:14px;margin:0 0 10px;padding:0 14px;box-shadow:var(--sh,none)}
details.swg summary{cursor:pointer;padding:13px 0;font-weight:700;list-style:none;display:flex;gap:10px;align-items:center}
details.swg summary::-webkit-details-marker{display:none}
details.swg summary>span:first-child{flex:1}
details.swg summary::after{content:"+";color:var(--mut);font-weight:400;font-size:20px;line-height:1}
details.swg[open] summary::after{content:"–"}
details.swg summary .n{color:var(--mut);font-weight:500;font-size:12.5px;white-space:nowrap}
.swg-b{padding:0 0 12px;font-size:15px;line-height:1.5}
.swg-b p{margin:0 0 10px;color:var(--mut)}
.swg-b ol,.swg-b ul{margin:0;padding-left:20px}
.swg-b li{margin:0 0 7px}
.swg-f{padding:9px 0;border-top:1px solid var(--line,rgba(128,128,128,.22))}
.swg-f b{display:block;color:var(--gold,var(--navy,inherit));font-size:14.5px}
.swg-f span{display:block;margin-top:2px}
.swg-b .warn{margin:10px 0 0}
.swg-meta{font-size:14px;line-height:1.55}
.swg-meta div{display:flex;gap:10px;padding:3px 0}
.swg-meta i{font-style:normal;color:var(--mut);flex:none;width:92px}
.swg-q{width:100%;box-sizing:border-box;border:1px solid var(--line,rgba(128,128,128,.3));border-radius:12px;background:var(--card,#fff);color:inherit;font:inherit;padding:11px 14px;margin:0 0 12px}
.swg-none{color:var(--mut);font-size:14.5px;padding:6px 2px 14px}`;
  document.head.appendChild(css);

  const guides = () => (data ? data.guides : []);
  const byId = id => guides().find(g => g.id === id);
  /** Tìm hướng dẫn theo tên model trong software.json, vd "CAVS X600". */
  const forModel = name => { const n = norm(name); return guides().find(g => (g.match || []).some(t => n.includes(norm(t)))); };
  const count = g => g.sections.reduce((a, s) => a + (s.feats ? s.feats.length : 0), 0);
  /** Model đã có trang chạm ảnh phần mềm thật (web/chamanh). */
  const TOUCH = ['X600', 'X900', 'X500', 'Z1000', 'G4', 'MP800', 'AF38', 'FX480'];
  const touchUrl = new URL('chamanh/', src || location.href).href;
  const touchOf = g => TOUCH.find(t => (g.match || [g.model]).some(m => norm(m).includes(t)));

  const sec = (s, open) => {
    const n = s.feats && s.feats.length;
    return `<details class="swg"${open ? ' open' : ''}><summary><span>${esc(s.h)}</span>${n ? `<span class="n">${n} mục</span>` : ''}</summary><div class="swg-b">`
      + (s.lead ? `<p>${esc(s.lead)}</p>` : '')
      + (s.steps && s.steps.length ? `<ol>${s.steps.map(x => `<li data-t="${esc(fold(x))}">${esc(x)}</li>`).join('')}</ol>` : '')
      + (n ? s.feats.map(f => `<div class="swg-f" data-t="${esc(fold(f[0] + ' ' + f[1]))}"><b>${esc(f[0])}</b><span>${esc(f[1])}</span></div>`).join('') : '')
      + (s.items && s.items.length ? `<ul>${s.items.map(x => `<li data-t="${esc(fold(x))}">${esc(x)}</li>`).join('')}</ul>` : '')
      + (s.note ? `<div class="warn">${esc(s.note)}</div>` : '')
      + '</div></details>';
  };

  /** Danh sách hướng dẫn. row(href, nhãn ô vuông, tiêu đề, dòng phụ) do từng app đưa vào để giữ đúng kiểu thẻ của app. */
  const list = (row, prefix) => {
    if (!data) return '<div class="swg-none">Đang tải hướng dẫn… Nếu chờ lâu, kiểm tra mạng rồi mở lại.</div>';
    return `<p class="small mut">${esc(data.intro || '')}</p>`
      + row(touchUrl, '☝', 'Chạm ảnh phần mềm thật', TOUCH.join(' · ') + ': chạm từng ô trên màn hình thật để xem giải thích, khoảng chỉnh')
      + row(`#${prefix}chung`, '✓', 'Quy tắc chung', 'Chuẩn bị, cách chỉnh EQ, các từ hay gặp, việc cần làm sau khi chỉnh')
      + guides().map(g => row(`#${prefix}${g.id}`, (g.match && g.match[0]) || g.model, g.model, `${g.kind} · ${g.conn} · ${count(g)} tính năng`)).join('');
  };

  /** Trang một hướng dẫn: { title, html }. */
  const page = id => {
    if (!data) return { title: 'Hướng dẫn phần mềm', html: '<div class="swg-none">Đang tải hướng dẫn…</div>' };
    if (id === 'chung') return { title: 'Quy tắc chung', html: (data.common || []).map((s, i) => sec(s, i === 0)).join('') };
    const g = byId(id);
    if (!g) return { title: 'Hướng dẫn phần mềm', html: '<div class="swg-none">Chưa có hướng dẫn cho phần mềm này.</div>' };
    const meta = [['Phần mềm', g.app], ['File', g.file], ['Kết nối', g.conn], ['Ngôn ngữ', g.lang], ['Điện thoại', g.phone]].filter(m => m[1]);
    return {
      title: `Phần mềm ${g.model}`,
      html: `<div class="card swg-meta"><b>${esc(g.model)}</b> <span class="pill">${esc(g.kind)}</span>${meta.map(m => `<div><i>${m[0]}</i><span>${esc(m[1])}</span></div>`).join('')}</div>`
        + (touchOf(g) ? `<p><a class="btn" href="${esc(touchUrl + '#' + touchOf(g).toLowerCase())}">☝ Chạm ảnh phần mềm thật</a></p>` : '')
        + (g.intro ? `<p class="small mut">${esc(g.intro)}</p>` : '')
        + `<input class="swg-q" id="swgq" type="search" placeholder="Tìm tính năng, ví dụ: chống hú, delay, limiter" autocomplete="off">`
        + g.sections.map((s, i) => sec(s, i === 0)).join('')
        + '<div class="swg-none" id="swgnone" hidden>Không thấy mục nào khớp.</div>',
    };
  };

  /** Gắn ô tìm kiếm sau khi trang đã vẽ. */
  const bind = root => {
    const q = root.querySelector('#swgq'); if (!q) return;
    q.oninput = () => {
      const s = fold(q.value.trim()); let shown = 0;
      root.querySelectorAll('details.swg').forEach(d => {
        const head = !!s && fold(d.querySelector('summary span').textContent).includes(s);
        let any = false;
        d.querySelectorAll('[data-t]').forEach(el => { const ok = !s || head || el.dataset.t.includes(s); el.hidden = !ok; any = any || ok; });
        d.hidden = !!s && !any; if (s) d.open = any; if (!d.hidden) shown++;
      });
      root.querySelector('#swgnone').hidden = shown > 0;
    };
  };

  return { ready, guides, byId, forModel, list, page, bind, get loaded() { return !!data; } };
})();
