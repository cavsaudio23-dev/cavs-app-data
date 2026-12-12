/* CAVS Connect – bản web: tab Cấu hình – xây dựng cấu hình dàn karaoke.
   Combo trong ../../cau_hinh.json (cùng nguồn với app Android); giá lấy từ danh mục sản phẩm.
   Kết quả chỉ mang tính tham khảo. */
'use strict';
{
const { $, esc, D } = C;
const R = C.routes;
const ORDER = ['Loa full', 'Loa Hi-Fi', 'Sub điện', 'Vang số', 'Ampli 3 trong 1', 'Main công suất', 'Micro không dây', 'Quản lý nguồn'];
const rank = r => { const i = ORDER.indexOf(r); return i < 0 ? 99 : i; };
const num = v => { const x = parseFloat(String(v ?? '').trim().replace(',', '.')); return isFinite(x) ? x : NaN; };
const fmt = v => { const r = Math.round(v * 10) / 10; return String(r).replace('.', ','); };
const tr = v => fmt(v / 1e6) + ' triệu';
const st = Object.assign({ L: '5', W: '4', B: '40', use: 'k' }, C.store.get('cauhinh', {}));
let sel = null;

function build(G, use, tier) {
  return tier.options.map((list, i) => {
    const lines = [];
    for (const [id, q] of list) { const it = G.items[id]; if (it) lines.push({ id: String(id), q: q || 1, it, p: C.prodById(id) }); }
    const ms = tier.movieSub && G.items[tier.movieSub];
    if (use.addSub && ms && !lines.some(x => x.it.sub)) lines.push({ id: String(tier.movieSub), q: 1, it: ms, p: C.prodById(tier.movieSub) });
    lines.sort((a, b) => rank(a.it.role) - rank(b.it.role));
    for (const x of lines) x.price = x.p && x.p.price ? x.p.price : null;
    const known = lines.filter(x => x.price);
    return { lv: G.levels?.[i] || `Phương án ${i + 1}`, lines, total: known.reduce((s, x) => s + x.price * x.q, 0), miss: lines.length - known.length };
  });
}

function reasons(o, use, area) {
  const short = n => String(n).replace('CAVS ', '');
  const out = [], spk = o.lines.find(x => x.it.w)?.it, amp = o.lines.find(x => x.it.m)?.it;
  if (spk && amp && spk.rec) {
    const ok = amp.m >= spk.rec[0] && amp.m <= spk.rec[1];
    out.push(`${short(amp.name)} ${amp.m}W/kênh cho loa ${spk.w}W: ${ok ? 'đúng' : 'ngoài'} mức phối ghép CAVS khuyến nghị (${spk.rec[0]}–${spk.rec[1]}W/kênh).`);
  }
  if (spk && spk.room) out.push(`${short(spk.name)} phát huy tốt trong phòng dưới ${spk.room} m² (theo CAVS), phòng này ${fmt(area)} m².`);
  const sub = o.lines.find(x => x.it.sub);
  if (sub) out.push(`Sub điện có công suất riêng, không lấy công suất của main${sub.q > 1 ? '; 2 sub giúp bass đều hơn trong phòng lớn' : ''}.`);
  const tv = o.lines.find(x => x.it.tv);
  if ((use.addSub || use.sets === 'hifi') && tv) out.push(`Nối TV qua ${tv.it.tv}.`);
  if (o.lines.some(x => x.it.mic)) out.push('Ampli 3 trong 1 đã kèm micro không dây, không cần mua micro riêng.');
  if (o.lines.some(x => x.it.pw)) out.push('Quản lý nguồn bật, tắt thiết bị theo thứ tự để bảo vệ loa.');
  return out;
}

function results(G) {
  const L = num(st.L), W = num(st.W), B = num(st.B), box = $('#cfgRes');
  const bad = !(L >= 1 && L <= 30 && W >= 1 && W <= 30) ? 'Nhập chiều dài và rộng phòng (1–30 m).' : !(B >= 5) ? 'Nhập ngân sách (triệu đồng).' : '';
  $('#cfgArea').textContent = L > 0 && W > 0 ? fmt(L * W) + ' m²' : '? m²';
  if (bad) { box.innerHTML = `<p class="small" style="color:var(--red)">${esc(bad)}</p>`; return; }
  const area = L * W, use = G.uses.find(u => u.id === st.use) || G.uses[0], tiers = G.sets[use.sets] || [];
  const tier = tiers.find(t => area <= t.max), budget = B * 1e6;
  const i = G.note.indexOf('. ');
  let h = `<div class="cfgnote"><b>${esc(i < 0 ? G.note : G.note.slice(0, i + 1))}</b>${i < 0 ? '' : esc(G.note.slice(i + 1))}</div>
    <p class="small mut">Phòng <b>${fmt(L)} × ${fmt(W)} m = ${fmt(area)} m²</b> · ${esc(use.label)} · Ngân sách <b>${fmt(B)} triệu</b></p>`;
  if (!tier) {
    const max = Math.max(...tiers.map(t => t.max));
    box.innerHTML = h + `<div class="card"><h3 style="margin-top:0">Phòng trên ${fmt(max)} m² cần khảo sát thực tế</h3>
      <p class="small">Phòng lớn cần tính số loa, vị trí đặt và độ phủ âm. Bạn có thể thử trước bằng Mô phỏng 3D, sau đó nhờ đại lý CAVS gần nhất tư vấn.</p>
      <div class="g2"><a class="btn org" href="../sim/">Mở Mô phỏng 3D</a><a class="btn alt" href="#dai-ly">Tìm đại lý</a></div></div>`;
    return;
  }
  const opts = build(G, use, tier), priced = opts.every(o => !o.miss);
  let fit = -1; opts.forEach((o, k) => { if (!o.miss && o.total <= budget) fit = k; });
  if (sel == null) sel = priced ? Math.max(fit, 0) : 1;
  sel = Math.min(Math.max(sel, 0), opts.length - 1);
  if (priced && fit < 0) h += `<div class="warn">Ngân sách thấp hơn phương án ${esc(opts[0].lv)} (${tr(opts[0].total)}) cho phòng này. Có thể bắt đầu từ phương án ${esc(opts[0].lv)}, hoặc nhờ đại lý tư vấn cấu hình gọn hơn.</div>`;
  else if (!priced) h += '<div class="warn">Một số sản phẩm đang để giá Liên hệ nên chưa so được với ngân sách. Tổng chỉ cộng các sản phẩm đã có giá.</div>';
  const badge = o => o.miss ? '<span class="bd na">Có giá Liên hệ</span>' : o.total <= budget ? '<span class="bd ok">Vừa ngân sách</span>' : `<span class="bd ov">Vượt ${tr(o.total - budget)}</span>`;
  const o = opts[sel], spk = o.lines.find(x => x.it.w)?.it;
  h += `<p class="small" style="font-weight:600;margin:0 0 8px">${esc(tier.title)} · chọn 1 trong ${opts.length} phương án</p>
    <div class="opts" id="cfgOpts">${opts.map((x, k) => `<button class="opt ${k === sel ? 'on' : ''}" data-i="${k}" type="button"><span class="n">${esc(x.lv)}</span><span class="t">${x.total ? tr(x.total) + (x.miss ? ' +' : '') : 'Liên hệ'}</span>${badge(x)}</button>`).join('')}</div>
    <div class="card"><h3 style="margin-top:0">Phương án ${esc(o.lv)}</h3>
    ${o.lines.map(x => `<a class="cit" ${x.p ? `href="#p-${esc(x.id)}"` : ''}><span class="ph">${x.p ? `<img loading="lazy" src="${esc(C.thumb(x.p))}" alt="">` : ''}</span>
      <span><span class="r">${esc(x.it.role)}</span><br><b>${esc(x.it.name)}</b><br><span class="tiny mut">${esc(x.it.spec)}</span></span>
      <span class="pr">${x.price ? C.money(x.price * x.q) : '<span class="mut">Liên hệ</span>'}<span class="tiny mut" style="display:block;font-weight:500">${x.q} ${esc(x.it.unit)}</span></span></a>`).join('')}
    <div class="ctot"><span class="small">Tổng giá bán lẻ${o.miss ? ` (chưa gồm ${o.miss} sản phẩm giá Liên hệ)` : ''}</span><b>${o.total ? C.money(o.total) : 'Liên hệ'}</b></div>
    <p class="tiny mut" style="margin:6px 0 10px">${esc(G.extra || '')}</p>
    <ul class="why">${reasons(o, use, area).map(r => `<li>${esc(r)}</li>`).join('')}</ul>
    <div class="g2" style="margin-top:12px"><button class="btn alt" id="cfgCopy" type="button">Sao chép cấu hình</button><a class="btn" href="#dai-ly">Nhờ đại lý tư vấn</a></div>
    ${C.unlocked?.() && C.newQuoteOptions ? `<button class="btn full" id="cfgQuote" type="button" style="margin-top:8px;background:#1f8a4c">Tạo báo giá ${opts.length} phương án</button>` : ''}</div>
    <div class="card cfgsim"><span class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="#ff7a1a" stroke-width="2" stroke-linejoin="round"><path d="M4 16 12 20 20 16 20 8 12 4 4 8Z"/><path d="M4 8 12 12 20 8M12 12v8"/></svg></span>
      <div><h3 style="margin:0 0 4px">Xem cấu hình này trong phòng của bạn</h3><p class="small" style="margin:0 0 10px">Mở Mô phỏng 3D, nhập phòng ${fmt(L)} × ${fmt(W)} m${spk ? ' và chọn loa ' + esc(spk.name) : ''} để xem âm thanh phủ tới từng chỗ ngồi trước khi mua.</p>
      <a class="btn org" href="../sim/">Mở Mô phỏng 3D</a></div></div>`;
  box.innerHTML = h;
  $('#cfgOpts').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { sel = +b.dataset.i; results(G); } };
  const cq = $('#cfgQuote'); if (cq) cq.onclick = () => C.newQuoteOptions(opts.map(x => ({ name: x.lv, items: x.lines.map(l => ({ name: l.it.name, qty: l.q, price: l.price || 0, unit: l.it.unit || 'cái', note: '', pid: l.id })), accessories: [], discountKind: 'percent', discountValue: 0 })),
    sel, `Phòng ${fmt(L)} × ${fmt(W)} m (${fmt(area)} m²) · ${use.label}`);
  $('#cfgCopy').onclick = () => C.copy([
    'CẤU HÌNH KARAOKE CAVS – THAM KHẢO',
    `Phòng ${fmt(L)} × ${fmt(W)} m (${fmt(area)} m²) · ${use.label} · Phương án ${o.lv}`,
    ...o.lines.map(x => `- ${x.it.role} ${x.it.name} × ${x.q} ${x.it.unit}: ${x.price ? C.money(x.price * x.q) : 'Liên hệ'}`),
    `Tổng giá bán lẻ: ${o.total ? C.money(o.total) : 'Liên hệ'}${o.miss ? ' (chưa gồm sản phẩm giá Liên hệ)' : ''}`,
    'Cấu hình chỉ mang tính tham khảo, cần khảo sát thực tế không gian khi lắp đặt.',
  ].join('\n'), 'Đã sao chép. Dán vào Zalo hoặc Messenger để gửi đại lý.');
}

R['cau-hinh'] = () => {
  const G = D.cfg;
  if (!G || !G.sets || !G.items) return { title: 'Cấu hình dàn karaoke', html: '<div class="load">Không tải được dữ liệu cấu hình. Kiểm tra mạng rồi mở lại.</div>' };
  sel = null;
  return {
    title: 'Cấu hình dàn karaoke',     html: `<div class="card"><h2 style="margin:2px 0 4px">${esc(G.title)}</h2><p class="small mut" style="margin:0">${esc(G.intro || '')}</p>
      <label class="l" for="cfgL">Kích thước phòng</label>
      <div class="cfgdim"><input class="f" id="cfgL" inputmode="decimal" placeholder="Dài (m)" aria-label="Chiều dài phòng (m)" value="${esc(st.L)}"><input class="f" id="cfgW" inputmode="decimal" placeholder="Rộng (m)" aria-label="Chiều rộng phòng (m)" value="${esc(st.W)}"><b id="cfgArea">? m²</b></div>
      <label class="l" for="cfgB">Ngân sách (triệu đồng)</label><input class="f" id="cfgB" inputmode="numeric" placeholder="Ví dụ 40" value="${esc(st.B)}">
      <div class="chips" id="cfgBc" style="flex-wrap:wrap;margin-top:8px">${(G.budgets || []).map(v => `<button class="chip" data-b="${v}" type="button">${v} triệu</button>`).join('')}</div>
      <label class="l">Mục đích dùng</label>
      <div class="chips" id="cfgU" style="flex-wrap:wrap">${G.uses.map(u => `<button class="chip ${u.id === st.use ? 'on' : ''}" data-u="${esc(u.id)}" type="button">${esc(u.label)}</button>`).join('')}</div>
      <button class="btn full" id="cfgGo" type="button" style="margin-top:6px">Xem cấu hình gợi ý</button></div>
      <div id="cfgRes"></div>`,
    after() {
      const save = () => { try { localStorage.setItem('cavs-connect-cauhinh', JSON.stringify({ L: st.L, W: st.W, B: st.B, use: st.use })); } catch (_) {} };
      const marks = () => document.querySelectorAll('#cfgBc .chip').forEach(c => c.classList.toggle('on', num(st.B) === +c.dataset.b));
      const upd = () => { sel = null; save(); marks(); results(G); };
      $('#cfgL').oninput = e => { st.L = e.target.value; upd(); };
      $('#cfgW').oninput = e => { st.W = e.target.value; upd(); };
      $('#cfgB').oninput = e => { st.B = e.target.value; upd(); };
      $('#cfgBc').onclick = e => { const b = e.target.closest('[data-b]'); if (!b) return; st.B = b.dataset.b; $('#cfgB').value = st.B; upd(); };
      $('#cfgU').onclick = e => { const b = e.target.closest('[data-u]'); if (!b) return; st.use = b.dataset.u; document.querySelectorAll('#cfgU .chip').forEach(c => c.classList.toggle('on', c === b)); upd(); };
      $('#cfgGo').onclick = () => $('#cfgRes').scrollIntoView({ behavior: 'smooth', block: 'start' });
      marks(); results(G);
    },
  };
};
}
