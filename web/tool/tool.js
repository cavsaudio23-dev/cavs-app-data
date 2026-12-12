/* CAVS Tool – bản web: giao diện. Tab Quy trình · Đo · Vang số · Công cụ · Học như app Android. */
'use strict';
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = (v, d = 1) => Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '--';
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2800); };
const probe = document.createElement('i'); probe.style.display = 'none'; document.body.appendChild(probe);
const css = n => { probe.style.color = `var(${n})`; return getComputedStyle(probe).color; };
const S = E.store;
const st = Object.assign({ weight: 'A', res: 3, target: 'karaoke', avg: 'medium', hold: false, eqMode: 'peq8', fftSize: 16384 }, S.get('settings', {}));
const saveSt = () => S.set('settings', { weight: st.weight, res: st.res, target: st.target, avg: st.avg, hold: st.hold, eqMode: st.eqMode });
const fhz = f => f >= 1000 ? fmt(f / 1000, f >= 10000 ? 0 : 1) + 'k' : String(Math.round(f));

/* ---------- vẽ chung ---------- */
function setupCanvas(cv) { const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; if (cv.width !== Math.round(r.width * d) || cv.height !== Math.round(r.height * d)) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); } const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return [g, r.width, r.height]; }
function axes(g, W, H, top, bot, step = 10, padL = 32, padB = 20, unit = '') {
  g.clearRect(0, 0, W, H); g.strokeStyle = css('--grid'); g.fillStyle = css('--mut'); g.lineWidth = 1; g.font = '11px "Be Vietnam Pro",sans-serif';
  const x = f => padL + Math.log10(f / 20) / 3 * (W - padL - 8), y = d => 8 + (top - d) / (top - bot) * (H - 8 - padB);
  for (let d = Math.ceil(bot / step) * step; d <= top; d += step) { g.beginPath(); g.moveTo(padL, y(d)); g.lineTo(W - 8, y(d)); g.stroke(); g.fillText(d + unit, 2, y(d) + 4); }
  const tk = W < 520 ? [31.5, 125, 500, 2000, 8000] : [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  for (const f of tk) { g.beginPath(); g.moveTo(x(f), 8); g.lineTo(x(f), H - padB); g.stroke(); const t = fhz(f); g.fillText(t, x(f) - g.measureText(t).width / 2, H - 5); }
  return [x, y];
}
const drawLine = (g, pts, x, y, color, w = 2, dash) => { g.strokeStyle = color; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); let first = true; for (const [f, d] of pts) { if (!Number.isFinite(d)) { first = true; continue; } first ? g.moveTo(x(f), y(d)) : g.lineTo(x(f), y(d)); first = false; } g.stroke(); g.setLineDash([]); };
function idle(cv, text) { const [g, W, H] = setupCanvas(cv); g.clearRect(0, 0, W, H); g.fillStyle = css('--mut'); g.font = '14px "Be Vietnam Pro",sans-serif'; g.fillText(text, (W - g.measureText(text).width) / 2, H / 2); }

/* ---------- điều hướng ---------- */
const R = {}; let view = null, cur = '';
const TABS = { 'quy-trinh': 'quy-trinh', vang: 'vang', 'cong-cu': 'cong-cu', hoc: 'hoc' };
const tabOf = h => h.startsWith('do-') ? 'do' : h.startsWith('cc-') ? 'cong-cu' : h.startsWith('hoc') ? 'hoc' : (h === 'pm' || h.startsWith('pm-')) ? 'vang' : TABS[h] || '';
$('#back').onclick = () => history.length > 1 ? history.back() : (location.hash = 'quy-trinh');
function render() {
  const h = location.hash.slice(1) || 'quy-trinh';
  let key = R[h] ? h : Object.keys(R).filter(k => k.endsWith('-') && h.startsWith(k)).sort((a, b) => b.length - a.length)[0] || 'quy-trinh';
  view?.leave?.(); view = null; cur = h;
  const v = R[key](key.endsWith('-') ? h.slice(key.length) : '') || {};
  document.body.classList.toggle('sub', !!v.sub);
  $('#ttl').textContent = v.title || 'CAVS Tool';
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.t === tabOf(h)));
  const old = $('#main'), m = old.cloneNode(false); old.replaceWith(m); m.innerHTML = (wfBanner(h) || '') + (v.html || '');
  window.scrollTo(0, 0); view = v; v.after?.(); bindWf();
}
addEventListener('hashchange', render);

/* ---------- quy trình 7 bước ---------- */
const STEPS = [
  ['Hiệu chuẩn micro', 'Bù độ nhạy mic, nạp file .cal', 'Mic chuẩn thì mọi phép đo sau mới đúng.', 'cc-hieu-chuan'],
  ['Kiểm tra phân cực', 'Phát xung, báo loa nào đấu ngược', 'Sửa dây ngược trước, nếu không đo EQ sẽ sai.', 'cc-phan-cuc'],
  ['Đo RT60', 'Vỗ tay, biết phòng vang nhiều hay ít', 'Phòng vang nhiều thì không tăng dải trầm khi EQ.', 'cc-rt60'],
  ['Delay / căn sub', 'Đo pha, tìm độ trễ sub với loa full', 'Căn thời gian xong mới chỉnh tần số.', 'do-pha'],
  ['RTA + Auto EQ', 'Đo nhiều điểm, tính EQ theo đường chuẩn', 'Chọn đường chuẩn karaoke hoặc hội trường theo RT60.', 'do-autoeq'],
  ['Chống hú', 'Tìm tần số hú, gợi ý cắt EQ', 'EQ làm đổi điểm hú, nên chống hú sau EQ.', 'do-hu'],
  ['Đo SPL cuối', 'Chốt mức dBA tại chỗ người nghe', 'Kiểm tra lần cuối trước khi bàn giao.', 'do-rta'],
];
let done = new Set(S.get('wfDone', [])); let wfStep = S.get('wfStep', -1);
const saveWf = () => { S.set('wfDone', [...done]); S.set('wfStep', wfStep); };
function wfBanner(h) {
  if (wfStep < 0 || STEPS[wfStep][3] !== h) return '';
  return `<div class="warn row" id="wfb"><span class="grow"><b>Bước ${wfStep + 1}: ${STEPS[wfStep][0]}</b><br><span class="small">${STEPS[wfStep][2]}</span></span>${done.has(wfStep) ? '<button class="btn sm ghost" id="wfUndo">Chưa xong (bỏ dấu)</button>' : '<button class="btn sm" id="wfDone">Bước này xong</button>'}<a class="btn sm ghost" href="#quy-trinh">Quay lại quy trình</a></div>`;
}
function bindWf() { const u = $('#wfUndo'); if (u) u.onclick = () => { done.delete(wfStep); wfStep = -1; saveWf(); toast('Đã bỏ dấu xong của bước này'); location.hash = 'quy-trinh'; }; const b = $('#wfDone'); if (b) b.onclick = () => { done.add(wfStep); const nx = STEPS.findIndex((_, i) => !done.has(i)); wfStep = -1; saveWf(); toast(nx < 0 ? 'Đã xong cả 7 bước' : `Tiếp theo: Bước ${nx + 1}`); location.hash = 'quy-trinh'; }; }
R['quy-trinh'] = () => {
  const next = STEPS.findIndex((_, i) => !done.has(i));
  return {
    title: 'Quy trình căn chỉnh',
    html: `<div class="card"><h2 style="margin-top:0">Quy trình căn chỉnh</h2><p class="small mut" style="margin:0 0 10px">${next < 0 ? 'Đã xong cả 7 bước. Hệ thống sẵn sàng bàn giao.' : done.size ? `Đã xong ${done.size} bước · tiếp: bước ${next + 1}` : 'Làm theo thứ tự 1 → 7. Bấm vào bước bất kỳ để làm riêng bước đó.'}</p>
        ${next >= 0 ? `<button class="btn full" data-go="${next}">${done.size ? `Làm tiếp: Bước ${next + 1} →` : 'Bắt đầu: Bước 1 →'}</button>` : ''}</div>
      ${STEPS.map((s, i) => `<div class="card"><a class="step ${done.has(i) ? 'done' : ''}" href="#" data-go="${i}"><span class="no">${done.has(i) ? '✓' : i + 1}</span><span class="grow"><b>${s[0]}</b><br><span class="small mut">${s[1]}</span><br><span class="tiny mut">${s[2]}</span></span></a></div>`).join('')}
      <button class="btn ghost full" id="wfReset">Làm lại từ đầu (công trình mới)</button>
      <p class="hint">Tra bảo hành, quét QR sản phẩm: <a href="../connect/">mở CAVS Connect</a>.</p>`,
    after() {
      $('#main').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; e.preventDefault(); wfStep = +b.dataset.go; saveWf(); location.hash = STEPS[wfStep][3]; });
      $('#wfReset').onclick = () => { done = new Set(); wfStep = -1; saveWf(); render(); };
    },
  };
};

/* ---------- vòng đo ---------- */
let raf = 0, last = performance.now(), fastE = 0, leqSum = 0, leqN = 0, maxL = -Infinity;
const resetMeter = () => { leqSum = leqN = 0; maxL = -Infinity; };
function loop() {
  raf = requestAnimationFrame(loop); if (!E.running || !E.an) return;
  const now = performance.now(), dt = Math.min(.2, (now - last) / 1000); last = now;
  const e = E.frame(st.weight); fastE += (1 - Math.exp(-dt / .125)) * (e - fastE); leqSum += e * dt; leqN += dt;
  const off = E.cal ?? 0, L = 10 * Math.log10(Math.max(fastE, 1e-14)) + 3.01 + off; if (L > maxL) maxL = L;
  E.levelNow = L;
  const u = (E.cal == null ? 'dBFS ' : 'dB') + st.weight;
  if ($('#mFast')) { $('#mFast').textContent = fmt(L); $('#mLeq').textContent = fmt(10 * Math.log10(Math.max(leqSum / leqN, 1e-14)) + 3.01 + off); $('#mMax').textContent = fmt(maxL); document.querySelectorAll('.mu').forEach(x => x.textContent = u); }
  view?.frame?.(dt);
}
E.onState = () => { document.querySelectorAll('.micBtn').forEach(b => { b.textContent = E.running ? '■ Tắt micro' : '● Bật micro'; b.classList.toggle('on', E.running); }); if (E.running && !raf) loop(); if (!E.running) { cancelAnimationFrame(raf); raf = 0; view?.idle?.(); } };
const micBtn = () => `<button class="btn micBtn ${E.running ? 'on' : ''}">${E.running ? '■ Tắt micro' : '● Bật micro'}</button>`;
document.addEventListener('click', async e => { if (e.target.closest('.micBtn')) { const err = await E.toggle(); if (err) toast(err); } });
const meterHtml = () => `${E.cal == null ? '<div class="warn small">Mức đang hiện là <b>dBFS</b> (chưa hiệu chuẩn). <a href="#cc-hieu-chuan">Hiệu chuẩn micro</a> để đọc ra dB SPL.</div>' : ''}
  <div class="meter"><div class="m"><div class="l">Mức tức thời (Fast)</div><div class="v" id="mFast">--</div><div class="u mu"></div></div><div class="m"><div class="l">Leq</div><div class="v" id="mLeq">--</div><div class="u mu"></div></div><div class="m"><div class="l">Max</div><div class="v" id="mMax">--</div><div class="u mu"></div></div>
  <div class="m"><div class="l">Trọng số</div><div class="seg" data-seg="weight" style="margin-top:4px">${['A', 'C', 'Z'].map(w => `<button data-v="${w}" class="${st.weight === w ? 'on' : ''}">${w}</button>`).join('')}</div></div></div>`;
const MODES = [['do-rta', 'RTA'], ['do-fft', 'FFT'], ['do-pho', 'Quang phổ'], ['do-hu', 'Cắt hú'], ['do-pha', 'Phase'], ['do-autoeq', 'Auto EQ'], ['do-phat', 'Phát']];
const modesHtml = h => `<div class="modes">${MODES.map(([k, l]) => `<a href="#${k}" class="${k === h ? 'on' : ''}">${l}</a>`).join('')}</div>`;
const seg = (k, opts) => `<div class="seg" data-seg="${k}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(st[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
function bindSeg(onChange) { $('#main').addEventListener('click', e => { const b = e.target.closest('[data-seg] [data-v]'); if (!b) return; const k = b.closest('[data-seg]').dataset.seg; st[k] = /^(res)$/.test(k) ? +b.dataset.v : b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); if (k === 'weight') resetMeter(); saveSt(); onChange?.(k); }); }
const sel = (k, opts) => `<select class="f" data-sel="${k}" style="width:auto;padding:6px 10px">${opts.map(([v, l]) => `<option value="${v}" ${st[k] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
function bindSel(onChange) { $('#main').addEventListener('change', e => { const s = e.target.closest('[data-sel]'); if (!s) return; st[s.dataset.sel] = s.value; saveSt(); onChange?.(s.dataset.sel); }); }

/* ---------- RTA ---------- */
let rtaPow = null, holdDb = null, snapA = S.get('snapA', null), snapB = S.get('snapB', null), points = [];
R['do-rta'] = () => {
  const bandsOf = () => E.bandsFor(st.res);
  const reset = () => { rtaPow = null; holdDb = null; };
  return {
    title: 'RTA',
    html: `${modesHtml('do-rta')}${meterHtml()}
      <div class="card" style="margin-top:12px"><div class="row" style="margin-bottom:10px">${micBtn()}${seg('res', [[1, '1/1'], [3, '1/3'], [6, '1/6']])}${sel('target', E.TARGETS.map(([k, l]) => [k, 'Mục tiêu: ' + l]))}${sel('avg', E.AVG.map(([k, l]) => [k, 'Trung bình: ' + l]))}</div>
        <div class="fig"><canvas id="cv"></canvas></div>
        <div class="legend"><span><i style="background:var(--bar)"></i>Hiện tại</span><span><i style="background:var(--peak)"></i>Giữ đỉnh</span><span><i style="background:var(--tg)"></i>Đường chuẩn</span><span><i style="background:var(--b)"></i>A</span><span><i style="background:#a855f7"></i>B</span><span><i style="background:#ec4899"></i>TB nhiều điểm</span></div>
        <div class="row" style="margin-top:10px"><button class="btn sm ghost ${st.hold ? 'on' : ''}" id="hold">Giữ đỉnh</button><button class="btn sm ghost" id="sa">Lưu A</button><button class="btn sm ghost" id="sb">Lưu B</button><button class="btn sm ghost" id="mp">Đo nhiều điểm (${points.length})</button><button class="btn sm ghost" id="mpc">Xóa điểm</button><button class="btn sm ghost" id="rs">Đặt lại</button></div>
        <p class="hint">Phát pink noise (tab Phát hoặc bộ phát ngoài) qua dàn, đặt điện thoại ở vị trí nghe. "Đo nhiều điểm": đổi chỗ đứng, bấm thêm điểm, app lấy trung bình công suất các điểm.</p></div>
      <div class="card" id="rtaTable"></div>`,
    after() {
      bindSeg(k => { if (k === 'res') { reset(); points = []; $('#mp').textContent = 'Đo nhiều điểm (0)'; } });
      bindSel(() => {});
      $('#hold').onclick = e => { st.hold = !st.hold; e.target.classList.toggle('on', st.hold); if (!st.hold) holdDb = null; saveSt(); };
      const snap = k => { if (!rtaPow) return toast('Bật micro và đo trước'); const v = { res: st.res, db: rtaPow.map(p => 10 * Math.log10(p)) }; if (k === 'A') { snapA = v; S.set('snapA', v); } else { snapB = v; S.set('snapB', v); } toast('Đã lưu ' + k); };
      $('#sa').onclick = () => snap('A'); $('#sb').onclick = () => snap('B');
      $('#mp').onclick = () => { if (!rtaPow) return toast('Bật micro và đo trước'); points.push(rtaPow.slice()); $('#mp').textContent = `Đo nhiều điểm (${points.length})`; toast(`Đã thêm điểm ${points.length}`); };
      $('#mpc').onclick = () => { points = []; $('#mp').textContent = 'Đo nhiều điểm (0)'; };
      $('#rs').onclick = () => { reset(); resetMeter(); snapA = snapB = null; S.set('snapA', null); S.set('snapB', null); };
      this.idle();
    },
    idle() { const c = $('#cv'); if (c) idle(c, 'Bấm "Bật micro" để bắt đầu đo'); },
    frame() {
      const bands = bandsOf(), p = E.bandPower(bands), a = E.AVG.find(x => x[0] === st.avg)[2];
      if (!rtaPow || rtaPow.length !== p.length) rtaPow = p.slice(); else for (let i = 0; i < p.length; i++) rtaPow[i] += a * (p[i] - rtaPow[i]);
      const off = E.cal ?? 0, dbs = rtaPow.map(v => 10 * Math.log10(Math.max(v, 1e-16)) + off);
      if (st.hold) holdDb = holdDb && holdDb.length === dbs.length ? dbs.map((v, i) => Math.max(v, holdDb[i])) : dbs.slice();
      const [g, W, H] = setupCanvas($('#cv')); const top = E.cal == null ? 0 : 120, bot = top - 90; const [x, y] = axes(g, W, H, top, bot);
      const cy = d => y(Math.max(bot, Math.min(top, d))), bw = (W - 40) / bands.length;
      g.fillStyle = css('--bar'); dbs.forEach((v, i) => { const X = x(bands[i]) - bw * .4, Y = cy(v); g.fillRect(X, Y, bw * .8, H - 20 - Y); });
      if (holdDb) { g.fillStyle = css('--peak'); holdDb.forEach((v, i) => g.fillRect(x(bands[i]) - bw * .4, cy(v) - 1.5, bw * .8, 3)); }
      const lineOf = (arr, b) => arr.map((v, i) => [b[i], v]);
      if (snapA) drawLine(g, lineOf(snapA.db.map(v => v + off), E.bandsFor(snapA.res)), x, cy, css('--b'), 2);
      if (snapB) drawLine(g, lineOf(snapB.db.map(v => v + off), E.bandsFor(snapB.res)), x, cy, '#a855f7', 2);
      let avgDb = null;
      if (points.length) { avgDb = points[0].map((_, i) => 10 * Math.log10(points.reduce((s, q) => s + q[i], 0) / points.length) + off); drawLine(g, lineOf(avgDb, bands), x, cy, '#ec4899', 2.5); }
      if (st.target !== 'off') { const base = avgDb || dbs; let s = 0, n = 0; bands.forEach((f, i) => { if (f >= 200 && f <= 4000) { s += base[i] - E.target(st.target, f); n++; } }); const lvl = n ? s / n : 0; drawLine(g, bands.map(f => [f, E.target(st.target, f) + lvl]), x, cy, css('--tg'), 2, [6, 4]); }
      if (!this._t || performance.now() - this._t > 700) { this._t = performance.now(); const show = avgDb || dbs; const t = $('#rtaTable'); if (t && st.res === 3) t.innerHTML = `<h3>Mức theo dải 1/3 octave${avgDb ? ' (trung bình ' + points.length + ' điểm)' : ''}</h3><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:6px">${bands.map((f, i) => `<div class="small" style="background:var(--card2);border-radius:8px;padding:4px 6px"><span class="mut tiny">${fhz(f)}</span><br><b style="font-family:'JetBrains Mono',monospace">${fmt(show[i], 1)}</b></div>`).join('')}</div>`; else if (t) t.innerHTML = '<p class="small mut" style="margin:0">Bảng số theo dải hiện ở độ phân giải 1/3 octave.</p>'; }
    },
  };
};

/* ---------- FFT ---------- */
let fftAvg = null, fftHold = null;
R['do-fft'] = () => ({
  title: 'FFT',
  html: `${modesHtml('do-fft')}${meterHtml()}<div class="card" style="margin-top:12px"><div class="row" style="margin-bottom:10px">${micBtn()}${sel('avg', E.AVG.map(([k, l]) => [k, 'Trung bình: ' + l]))}<button class="btn sm ghost ${st.hold ? 'on' : ''}" id="hold">Giữ đỉnh</button><button class="btn sm ghost" id="rs">Đặt lại</button></div><div class="fig"><canvas id="cv"></canvas></div><p class="hint" id="pk">Đỉnh: --</p></div>`,
  after() { bindSeg(); bindSel(); $('#hold').onclick = e => { st.hold = !st.hold; e.target.classList.toggle('on', st.hold); fftHold = null; saveSt(); }; $('#rs').onclick = () => { fftAvg = fftHold = null; resetMeter(); }; this.idle(); },
  idle() { const c = $('#cv'); if (c) idle(c, 'Bấm "Bật micro" để bắt đầu đo'); },
  frame() {
    const a = E.AVG.find(x => x[0] === st.avg)[2], fb = E.fbin; if (!fftAvg || fftAvg.length !== fb.length) fftAvg = Float32Array.from(fb, v => 10 ** (v / 10)); else for (let i = 0; i < fb.length; i++) fftAvg[i] += a * (10 ** (fb[i] / 10) - fftAvg[i]);
    const [g, W, H] = setupCanvas($('#cv')), off = E.cal ?? 0, top = E.cal == null ? 0 : 120, bot = top - 110, [x, y] = axes(g, W, H, top, bot), hz = E.fs / E.an.fftSize, cy = d => y(Math.max(bot, Math.min(top, d)));
    const pts = []; let pk = [0, -999];
    for (let px = 0; px < W - 40; px += 2) { const f = 20 * 1000 ** (px / (W - 40)), i = Math.round(f / hz); if (i < 1 || i >= fb.length) continue; let m = 0; for (let k = Math.max(1, Math.round(i * .985)); k <= Math.min(fb.length - 1, Math.round(i * 1.015)); k++) m = Math.max(m, fftAvg[k]); const d = 10 * Math.log10(Math.max(m, 1e-20)) + off - E.micDev(f); pts.push([f, d]); if (d > pk[1]) pk = [f, d]; }
    if (st.hold) fftHold = fftHold && fftHold.length === pts.length ? pts.map((p, i) => [p[0], Math.max(p[1], fftHold[i][1])]) : pts.map(p => [...p]);
    if (fftHold) drawLine(g, fftHold, x, cy, css('--peak'), 1.5); drawLine(g, pts, x, cy, css('--bar'), 2);
    $('#pk').textContent = `Đỉnh: ${fhz(pk[0])} Hz · ${fmt(pk[1])} dB · độ phân giải ${fmt(hz, 1)} Hz/vạch`;
  },
});

/* ---------- Quang phổ ---------- */
R['do-pho'] = () => {
  let img = null;
  return {
    title: 'Quang phổ',
    html: `${modesHtml('do-pho')}<div class="card"><div class="row" style="margin-bottom:10px">${micBtn()}<span class="small mut">Trục ngang: thời gian (mới nhất bên phải) · trục dọc: tần số 20 Hz – 20 kHz · màu: mức âm.</span></div><div class="fig" style="height:clamp(260px,52vh,480px)"><canvas id="cv"></canvas></div></div>`,
    after() { this.idle(); },
    idle() { const c = $('#cv'); if (c) idle(c, 'Bấm "Bật micro" để xem quang phổ'); img = null; },
    frame() {
      const cv = $('#cv'), r = cv.getBoundingClientRect(), d = devicePixelRatio || 1, W = Math.round(r.width * d), H = Math.round(r.height * d);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; img = null; }
      const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0);
      if (img) g.putImageData(img, -2, 0); else { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); }
      const fb = E.fbin, hz = E.fs / E.an.fftSize, col = g.createImageData(2, H);
      for (let yy = 0; yy < H; yy++) { const f = 20 * 1000 ** (1 - yy / H), i = Math.min(fb.length - 1, Math.max(1, Math.round(f / hz))); const t = Math.max(0, Math.min(1, (fb[i] + 110) / 90)); const c = heat(t); for (let k = 0; k < 2; k++) { const o = (yy * 2 + k) * 4; col.data[o] = c[0]; col.data[o + 1] = c[1]; col.data[o + 2] = c[2]; col.data[o + 3] = 255; } }
      g.putImageData(col, W - 2, 0); img = g.getImageData(0, 0, W, H);
      g.fillStyle = '#fff'; g.font = `${11 * d}px sans-serif`; for (const f of [100, 1000, 10000]) g.fillText(fhz(f), 4, H * (1 - Math.log10(f / 20) / 3) - 3);
    },
  };
};
function heat(t) { const S = [[0, [0, 0, 0]], [.25, [40, 20, 120]], [.5, [200, 40, 80]], [.75, [255, 170, 30]], [1, [255, 255, 210]]]; for (let i = 1; i < S.length; i++) if (t <= S[i][0]) { const a = S[i - 1], b = S[i], u = (t - a[0]) / (b[0] - a[0]); return a[1].map((p, k) => Math.round(p + (b[1][k] - p) * u)); } return S[4][1]; }

/* ---------- Cắt hú ---------- */
let fbHist = S.get('fb', []), cand = {};
R['do-hu'] = () => {
  const list = () => { const k = f => { const i = E.nearestIso(f); return (i >= 1000 ? String(i / 1000) + 'k' : String(i)).replace('.', ','); };
    $('#fbList').innerHTML = fbHist.length ? fbHist.map(h => `<div style="display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid var(--line)"><b style="font:700 20px 'JetBrains Mono',monospace;color:var(--gold)">${h.f >= 1000 ? fmt(h.f / 1000, 2) + ' kHz' : h.f + ' Hz'}</b><span class="small" style="text-align:right">EQ 31 band: <b>${k(h.f)} −6 dB</b><br>PEQ: <b>${h.f} Hz −6 dB Q 8</b></span></div>`).join('') + '<p class="hint">Cắt từng nốt 3–6 dB rồi thử lại; không cắt quá 9 dB một nốt. Nhiều nốt hú gần nhau thường do vị trí micro, loa chứ không phải do EQ.</p>' : '<p class="small mut">Chưa có tần số nào hú.</p>'; };
  return {
    title: 'Cắt hú',
    html: `${modesHtml('do-hu')}<div class="card"><p class="small mut" style="margin-top:0">Bật micro, mở nhỏ micro karaoke rồi tăng dần đến khi vừa chớm hú. Tần số hú lâu hơn nửa giây được ghi lại kèm gợi ý cắt EQ.</p><div class="row">${micBtn()}<button class="btn ghost" id="fbc">Xóa danh sách</button></div></div>
      <div class="card"><div class="fig" style="height:200px"><canvas id="cv"></canvas></div></div><div class="card"><h3>Tần số đã hú</h3><div id="fbList"></div></div>`,
    after() { list(); $('#fbc').onclick = () => { fbHist = []; cand = {}; S.set('fb', fbHist); list(); }; this.idle(); },
    idle() { const c = $('#cv'); if (c) idle(c, 'Bấm "Bật micro" để bắt đầu'); },
    frame(dt) {
      const fb = E.fbin, hz = E.fs / E.an.fftSize, [g, W, H] = setupCanvas($('#cv')), [x, y] = axes(g, W, H, 0, -100, 20);
      const pts = []; for (let px = 0; px < W - 40; px += 2) { const f = 20 * 1000 ** (px / (W - 40)), i = Math.round(f / hz); if (i >= 1 && i < fb.length) pts.push([f, Math.max(-100, fb[i])]); } drawLine(g, pts, x, y, css('--bar'), 1.6);
      const lo = Math.round(80 / hz), hi = Math.round(12000 / hz); let best = -1, bv = -200; for (let i = lo; i < hi; i++) if (fb[i] > bv) { bv = fb[i]; best = i; }
      const seen = {};
      if (best > 0 && bv > -60) { let s = 0, n = 0; for (let k = Math.round(best / 1.26); k <= Math.round(best * 1.26); k++) if (Math.abs(k - best) > 3) { s += fb[k]; n++; }
        if (bv - s / n >= 18) { const f = Math.round(best * hz), key = Math.round(Math.log2(f) * 24); seen[key] = 1; cand[key] = (cand[key] || 0) + dt;
          if (cand[key] > .5 && !fbHist.some(h => Math.abs(Math.log2(h.f / f)) < 1 / 24)) { fbHist.unshift({ f }); fbHist = fbHist.slice(0, 12); S.set('fb', fbHist); list(); }
          g.fillStyle = css('--peak'); g.beginPath(); g.arc(x(f), y(Math.max(-100, bv)), 6, 0, 7); g.fill(); } }
      for (const k in cand) if (!seen[k]) cand[k] = Math.max(0, cand[k] - dt);
    },
  };
};

/* ---------- Phase / delay / căn sub ---------- */
const SLOT = ['A', 'B', 'C', 'D'], SLOTC = ['#2563eb', '#a855f7', '#16a34a', '#ec4899'];
R['do-pha'] = () => {
  const T = E.TF;
  const status = () => { $('#tfs').innerHTML = `${T.running ? `Đang đo · ${T.frames} khung` : 'Chưa đo'} · bù trễ <b>${fmt(T.delayMs, 2)} ms</b>${T.found != null ? ` (tìm được ${fmt(T.found, 2)} ms)` : ''}`;
    $('#slots').innerHTML = T.slots.map((s, i) => s ? `<div class="small">${SLOT[i]}: trễ <b>${fmt(s.delay, 2)} ms</b> <span class="mut">(lần đo ${s.run})</span></div>` : '').join('') + subAdvice(); $('#tfb').textContent = T.running ? '■ Dừng' : '▶ Bắt đầu đo'; $('#tfb').classList.toggle('on', T.running); };
  const subAdvice = () => { const a = T.slots[0], b = T.slots[1]; if (!a || !b) return '<p class="hint">Căn sub: tắt sub đo loa full → Lưu A; tắt loa full đo sub → Lưu B (cùng một lần đo). App báo cần delay loa nào.</p>'; if (a.run !== b.run) return '<p class="hint">A và B ở 2 lần đo khác nhau nên không so được trễ. Đo lại cả hai trong cùng một lần bấm Bắt đầu.</p>'; const d = b.delay - a.delay; return `<div class="warn" style="margin-top:8px">Sub ${d > 0 ? 'đến chậm' : 'đến sớm'} hơn loa full <b>${fmt(Math.abs(d), 2)} ms</b> → delay <b>${d > 0 ? 'loa full' : 'sub'}</b> thêm ${fmt(Math.abs(d), 2)} ms (≈ ${fmt(Math.abs(d) * .343, 2)} m). Sau đó kiểm tra pha quanh tần số cắt (80–120 Hz) gần trùng nhau.</div>`; };
  const draw = () => {
    const c1 = $('#cvm'), c2 = $('#cvp'); if (!c1) return;
    let [g, W, H] = setupCanvas(c1); let [x, y] = axes(g, W, H, 10, -40, 10);
    const pick = (arr, cut) => T.freqs.map((f, i) => [f, T.coh[i] < cut ? NaN : arr[i]]);
    let ref = 0; { let s = 0, n = 0; T.freqs.forEach((f, i) => { if (f > 300 && f < 3000 && T.mag[i] > -150) { s += T.mag[i]; n++; } }); ref = n ? s / n : 0; }
    T.slots.forEach((s, i) => s && drawLine(g, T.freqs.map((f, k) => [f, s.mag[k] - ref]), x, y, SLOTC[i], 1.5));
    if (T.frames) drawLine(g, T.freqs.map((f, i) => [f, T.mag[i] - ref]), x, y, css('--bar'), 2);
    [g, W, H] = setupCanvas(c2); [x, y] = axes(g, W, H, 180, -180, 90, 34, 20, '°');
    T.slots.forEach((s, i) => s && drawLine(g, T.freqs.map((f, k) => [f, s.coh[k] < .5 ? NaN : s.phase[k]]), x, y, SLOTC[i], 1.5));
    if (T.frames) { drawLine(g, pick(T.phase, .5).map(([f, p], i, a) => i && Math.abs(p - a[i - 1][1]) > 180 ? [f, NaN] : [f, p]), x, y, css('--bar'), 2); g.globalAlpha = .5; drawLine(g, T.freqs.map((f, i) => [f, T.coh[i] * 360 - 180]), x, y, css('--tg'), 1); g.globalAlpha = 1; }
  };
  return {
    title: 'Đo pha · delay',
    html: `${modesHtml('do-pha')}<div class="card"><p class="small mut" style="margin-top:0">App tự phát pink noise tuần hoàn qua loa (cắm điện thoại vào vang/mixer, hoặc để loa điện thoại cạnh mic của dàn) và so với tiếng thu được: ra biên độ, pha, độ tin cậy (coherence) và độ trễ.</p>
      <div class="row"><button class="btn" id="tfb">▶ Bắt đầu đo</button><button class="btn ghost" id="fd">Tìm trễ</button><button class="btn sm ghost" id="dm">−0,1 ms</button><button class="btn sm ghost" id="dp">+0,1 ms</button>${seg('smoothTF', [[3, '1/3'], [6, '1/6'], [12, '1/12'], [24, '1/24']])}</div>
      <p class="small" id="tfs" style="margin:10px 0 0"></p></div>
      <div class="card"><h3>Biên độ (dB, tương đối)</h3><div class="fig" style="height:220px"><canvas id="cvm"></canvas></div><h3 style="margin-top:12px">Pha (°) · đường xanh mờ: coherence</h3><div class="fig" style="height:220px"><canvas id="cvp"></canvas></div>
        <div class="row" style="margin-top:10px">${SLOT.map((s, i) => `<button class="btn sm ghost" data-slot="${i}" style="border-left:4px solid ${SLOTC[i]}">Lưu ${s}</button>`).join('')}<button class="btn sm ghost" id="clr">Xóa đường lưu</button></div><div id="slots" style="margin-top:8px"></div></div>`,
    after() {
      st.smoothTF = T.smoothing;
      bindSeg(k => { if (k === 'smoothTF') { T.smoothing = +st.smoothTF; E.tfCompute(); draw(); } });
      $('#tfb').onclick = async () => { if (T.running) E.tfStop(); else { const err = await E.tfStart(); if (err) toast(err); } status(); };
      $('#fd').onclick = () => { if (E.tfFindDelay() == null) toast('Bắt đầu đo trước'); status(); draw(); };
      $('#dm').onclick = () => { T.delayMs -= .1; E.tfCompute(); status(); draw(); }; $('#dp').onclick = () => { T.delayMs += .1; E.tfCompute(); status(); draw(); };
      $('#main').addEventListener('click', e => { const b = e.target.closest('[data-slot]'); if (!b) return; if (!T.frames) return toast('Bắt đầu đo trước'); const i = +b.dataset.slot; T.slots[i] = { mag: Float64Array.from(T.mag), phase: Float64Array.from(T.phase), coh: Float64Array.from(T.coh), delay: T.found ?? T.delayMs, run: T.run }; status(); draw(); });
      $('#clr').onclick = () => { T.slots = [null, null, null, null]; status(); draw(); };
      E.onTF = () => { status(); draw(); }; status(); draw();
    },
    leave() { E.onTF = null; },
  };
};

/* ---------- Auto EQ ---------- */
let eqRes = null;
R['do-autoeq'] = () => {
  const T = E.TF;
  const show = () => {
    if (!eqRes) { $('#eqOut').innerHTML = '<p class="small mut">Đo ít nhất 8 khung (khoảng 3 giây) rồi bấm Tính EQ.</p>'; return; }
    const r = eqRes, geq = st.eqMode === 'geq31';
    $('#eqOut').innerHTML = `<div class="row"><span class="pill">Sai lệch trước: ${fmt(r.rmsBefore, 1)} dB</span><span class="pill">Sau EQ (dự kiến): ${fmt(r.rmsAfter, 1)} dB</span><span class="pill">Dải chỉnh: ${fhz(r.lo)} – ${fhz(r.hi)} Hz</span></div>
      <div class="fig" style="height:240px;margin-top:10px"><canvas id="cve"></canvas></div><div class="legend"><span><i style="background:var(--bar)"></i>Đo được</span><span><i style="background:var(--tg)"></i>Đường chuẩn</span><span><i style="background:var(--b)"></i>Sau EQ (dự kiến)</span><span><i style="background:var(--peak)"></i>Đường EQ</span></div>
      ${r.bands.length ? `<table style="margin-top:10px"><thead><tr><th>#</th><th class="n">Tần số</th><th class="n">Gain</th>${geq ? '' : '<th class="n">Q</th>'}</tr></thead><tbody>${r.bands.map((b, i) => `<tr><td>${i + 1}</td><td class="n">${b.label ? b.label : fhz(b.f)} Hz</td><td class="n">${b.gain > 0 ? '+' : ''}${fmt(b.gain, 1)} dB</td>${geq ? '' : `<td class="n">${fmt(b.q, 1)}</td>`}</tr>`).join('')}</tbody></table>
      <div class="row" style="margin-top:10px"><button class="btn sm ghost" id="eqCopy">Copy bảng EQ</button></div>` : '<p class="small">Đáp tuyến đã sát đường chuẩn, không cần EQ.</p>'}
      <p class="hint">Bản web không nạp thẳng vào vang được: nhập các band này vào phần mềm vang (hoặc dùng app Android CAVS Tool để nạp tự động). Không tăng quá 6 dB; phòng vang nhiều thì không tăng dải trầm.</p>`;
    const [g, W, H] = setupCanvas($('#cve')), [x, y] = axes(g, W, H, 15, -25, 5), f = T.freqs;
    drawLine(g, f.map((v, i) => [v, r.measured[i] - r.offset]), x, y, css('--bar'), 2); drawLine(g, f.map((v, i) => [v, r.target[i]]), x, y, css('--tg'), 2, [6, 4]);
    drawLine(g, f.map((v, i) => [v, r.measured[i] - r.offset + r.eq[i]]), x, y, css('--b'), 2); drawLine(g, f.map((v, i) => [v, r.eq[i]]), x, y, css('--peak'), 1.5);
    const cp = $('#eqCopy'); if (cp) cp.onclick = async () => { const txt = `Auto EQ CAVS – ${E.EQ_MODES.find(m => m[0] === st.eqMode)[1]} – đường chuẩn ${E.TARGETS.find(t => t[0] === st.target)[1]}\n` + r.bands.map((b, i) => `${i + 1}. ${b.label || fhz(b.f)} Hz  ${b.gain > 0 ? '+' : ''}${fmt(b.gain, 1)} dB${geq ? '' : '  Q ' + fmt(b.q, 1)}`).join('\n'); try { await navigator.clipboard.writeText(txt); toast('Đã copy bảng EQ'); } catch (_) { toast('Không copy được'); } };
  };
  return {
    title: 'Auto EQ',
    html: `${modesHtml('do-autoeq')}<div class="card"><p class="small mut" style="margin-top:0">Đặt điện thoại ở vị trí nghe chính, app phát pink noise tuần hoàn và đo đáp tuyến, rồi tính EQ đưa dàn về đường chuẩn. Có thể dừng, đổi chỗ đứng, đo tiếp: kết quả lấy trung bình.</p>
      <div class="row">${sel('target', E.TARGETS.filter(t => t[0] !== 'off').map(([k, l]) => [k, 'Đường chuẩn: ' + l]))}${sel('eqMode', E.EQ_MODES.map(([k, l]) => [k, l]))}</div>
      <div class="row" style="margin-top:10px"><button class="btn" id="tfb">▶ Bắt đầu đo</button><button class="btn ghost" id="calc">Tính EQ</button><span class="small mut" id="tfs"></span></div></div>
      <div class="card" id="eqOut"></div>`,
    after() {
      bindSel(() => { if (eqRes) compute(); });
      const status = () => { $('#tfs').textContent = T.running ? `Đang đo · ${T.frames} khung` : T.frames ? `Đã đo ${T.frames} khung` : ''; $('#tfb').textContent = T.running ? '■ Dừng' : '▶ Bắt đầu đo'; $('#tfb').classList.toggle('on', T.running); };
      const compute = () => { if (T.frames < 4) return toast('Đo thêm vài giây rồi tính'); const [m, c] = E.tfPower(); eqRes = E.designEq({ f: T.freqs, m, coh: c, target: f => E.target(st.target, f), mode: st.eqMode }); show(); };
      $('#tfb').onclick = async () => { if (T.running) E.tfStop(); else { const err = await E.tfStart(); if (err) toast(err); } status(); };
      $('#calc').onclick = compute; E.onTF = status; status(); show();
    },
    leave() { E.onTF = null; },
  };
};

/* ---------- Phát tín hiệu ---------- */
const gen = Object.assign({ sig: 'pink', level: -18, f: 500, dur: 10 }, S.get('gen', {}));
const sineHz = () => Math.round(20 * 1000 ** (gen.f / 1000));
R['do-phat'] = () => ({
  title: 'Phát tín hiệu',
  html: `${modesHtml('do-phat')}<div class="card"><p class="small mut" style="margin-top:0">Vặn nhỏ âm lượng dàn trước khi phát. Cắm điện thoại vào mixer hoặc vang bằng dây 3,5 ly hoặc USB để có tín hiệu sạch.</p>
    <div class="seg" id="sg">${[['pink', 'Pink noise'], ['white', 'White noise'], ['sine', 'Sine'], ['sweep', 'Sweep']].map(([k, l]) => `<button data-s="${k}" class="${gen.sig === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div id="sineBox" ${gen.sig === 'sine' ? '' : 'hidden'}><label class="l" for="sf">Tần số: <b id="sv">${sineHz()}</b> Hz</label><input id="sf" type="range" min="0" max="1000" value="${gen.f}"><div class="row">${[50, 100, 1000, 4000].map(f => `<button class="btn sm ghost" data-hz="${f}">${fhz(f)} Hz</button>`).join('')}</div></div>
    <div id="swBox" ${gen.sig === 'sweep' ? '' : 'hidden'}><label class="l" for="sw">Thời gian quét 20 Hz → 20 kHz: <b id="swv">${gen.dur}</b> s</label><input id="sw" type="range" min="3" max="30" value="${gen.dur}"></div>
    <label class="l" for="lv">Mức phát: <b id="lvv">${gen.level}</b> dBFS</label><input id="lv" type="range" min="-40" max="-6" value="${gen.level}">
    <button class="btn full" id="play" style="margin-top:8px">▶ Phát</button></div>`,
  after() {
    const save = () => S.set('gen', gen), upd = () => { $('#play').textContent = E.playing() ? '■ Dừng' : '▶ Phát'; $('#play').classList.toggle('on', E.playing()); };
    E.onPlay = upd; upd();
    const play = () => E.playSignal(gen.sig, { level: gen.level, freq: sineHz(), dur: gen.dur });
    $('#sg').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; gen.sig = b.dataset.s; save(); $('#sg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('#sineBox').hidden = gen.sig !== 'sine'; $('#swBox').hidden = gen.sig !== 'sweep'; if (E.playing()) play(); };
    $('#sf').oninput = e => { gen.f = +e.target.value; $('#sv').textContent = sineHz(); E.setFreq(sineHz()); save(); };
    $('#main').addEventListener('click', e => { const b = e.target.closest('[data-hz]'); if (!b) return; gen.f = Math.round(Math.log10(+b.dataset.hz / 20) / 3 * 1000); $('#sf').value = gen.f; $('#sv').textContent = sineHz(); E.setFreq(sineHz()); save(); });
    $('#sw').oninput = e => { gen.dur = +e.target.value; $('#swv').textContent = gen.dur; save(); };
    $('#lv').oninput = e => { gen.level = +e.target.value; $('#lvv').textContent = gen.level; E.setLevel(gen.level, gen.sig); save(); };
    $('#play').onclick = () => E.playing() ? E.stopPlay() : play();
  },
  leave() { E.onPlay = null; },
});

/* ---------- Vang số ---------- */
let D = {};
fetch('../../presets.json', { cache: 'no-cache' }).then(r => r.json()).then(j => D.presets = j).catch(() => {});
fetch('../../tech_notes.json', { cache: 'no-cache' }).then(r => r.json()).then(j => { D.notes = j; if (cur.startsWith('hoc')) render(); }).catch(() => {});
fetch('../../series.json', { cache: 'no-cache' }).then(r => r.json()).then(j => { D.series = j; if (cur === 'hoc') render(); }).catch(() => {});
const VANG = [['X600', 'Vang số karaoke · WiFi', 'Sẵn sàng'], ['X900', 'Vang số karaoke · WiFi', 'Sẵn sàng'], ['X500', 'Vang số karaoke · Bluetooth', 'Chỉ trên điện thoại'], ['Z1000', 'Vang số đa năng · WiFi', 'Sắp có'], ['AF38', 'Ampli 3 trong 1 · WiFi', 'Sẵn sàng'], ['FX480', 'Crossover số 4 vào / 8 ra · LAN/WiFi', 'Sẵn sàng']];
R['vang'] = () => {
  const P = D.presets?.items || [];
  return {
    title: 'Vang số',
    html: `<div class="warn">Trình duyệt web không kết nối trực tiếp tới vang qua WiFi/Bluetooth được, nên phần <b>chỉnh vang</b>, Auto EQ nạp thẳng vào vang, preset và QR cấu hình chỉ có trên <b>app Android CAVS Tool</b> và <b>bản Windows</b>. Liên hệ CAVS để nhận file cài.</div>
      <h3>Vang số CAVS hỗ trợ trên app</h3>${VANG.map(([m, s, t]) => `<div class="card li"><span class="ic" style="font-size:13px">${m}</span><span class="grow"><b>CAVS ${m}</b><br><span class="small mut">${s}</span></span><span class="pill">${t}</span></div>`).join('')}
      <h3>Thư viện preset CAVS</h3>${P.length ? P.map(x => `<div class="card"><b>${esc(x.name || x.title)}</b><div class="small mut">${esc(x.model || '')} ${esc(x.note || '')}</div>${x.url ? `<a class="btn sm ghost" style="margin-top:8px" href="${esc(x.url)}" target="_blank" rel="noopener">Tải preset</a>` : ''}</div>`).join('') : '<p class="small mut">CAVS đang chuẩn bị bộ preset. Mở lại sau.</p>'}
      <h3>Trên bản web vẫn dùng được</h3><div class="card"><a class="li" href="#do-autoeq"><span class="ic">EQ</span><span class="grow"><b>Auto EQ</b><br><span class="small mut">Đo và tính bảng EQ để nhập tay vào phần mềm vang</span></span><span class="go">›</span></a></div>
      <h3>Phần mềm trên máy tính</h3>
      <div class="card"><a class="li" href="#pm"><span class="ic">?</span><span class="grow"><b>Hướng dẫn phần mềm vang số</b><br><span class="small mut">Kết nối và từng tính năng: X400, X600, X900, Z1000, FX480 Pro, AF38</span></span><span class="go">›</span></a></div>
      <div class="card"><a class="li" href="../connect/#phan-mem"><span class="ic">⬇</span><span class="grow"><b>Phần mềm vang số cho máy tính</b><br><span class="small mut">Tải trong CAVS Connect</span></span><span class="go">›</span></a></div>`,
  };
};
/* Hướng dẫn phần mềm trên máy tính (nội dung chung với CAVS Connect: software_guides.json) */
const swRow = (href, ic, t, sub) => `<div class="card"><a class="li" href="${esc(href)}"><span class="ic" style="font-size:${String(ic).length > 3 ? 11.5 : 14}px">${esc(ic)}</span><span class="grow"><b>${esc(t)}</b><br><span class="small mut">${esc(sub)}</span></span><span class="go">›</span></a></div>`;
SWG.ready.then(() => { if (cur === 'pm' || cur.startsWith('pm-')) render(); });
R['pm'] = () => ({ title: 'Hướng dẫn phần mềm', sub: true, html: SWG.list(swRow, 'pm-') });
R['pm-'] = id => { const v = SWG.page(id); return { title: v.title, sub: true, html: v.html, after() { SWG.bind($('#main')); } }; };

/* ---------- Công cụ ---------- */
const TOOLS = [['cc-hieu-chuan', 'Hiệu chuẩn mic', 'Theo máy đo SPL chuẩn hoặc nạp file .cal'], ['cc-phan-cuc', 'Kiểm tra phân cực', 'Báo loa nào đấu ngược dây'], ['cc-rt60', 'Thời gian vang RT60', 'Vỗ tay, biết phòng vang nhiều hay ít'],
  ['cc-delay', 'Delay theo khoảng cách', 'Nhập mét, ra mili giây, bù nhiệt độ'], ['cc-tro-khang', 'Trở kháng', 'Đấu song song, nối tiếp bao nhiêu loa'], ['cc-cong-suat', 'Công suất cần thiết', 'Theo khoảng cách và mức âm mong muốn'], ['cc-day', 'Tiết diện dây loa', 'Chọn cỡ dây theo chiều dài và tải'], ['cc-mode', 'Mode phòng', 'Dài × rộng × cao ra các tần số ù']];
R['cong-cu'] = () => ({
  title: 'Công cụ',
  html: `<h3>Đo bổ sung</h3>${TOOLS.slice(0, 3).map(t => `<div class="card"><a class="li" href="#${t[0]}"><span class="ic">◎</span><span class="grow"><b>${t[1]}</b><br><span class="small mut">${t[2]}</span></span><span class="go">›</span></a></div>`).join('')}
    <h3>Tính nhanh</h3>${TOOLS.slice(3).map(t => `<div class="card"><a class="li" href="#${t[0]}"><span class="ic">∑</span><span class="grow"><b>${t[1]}</b><br><span class="small mut">${t[2]}</span></span><span class="go">›</span></a></div>`).join('')}
    <h3>Ghi chú kỹ thuật</h3><div class="card"><a class="li" href="#hoc"><span class="ic">✎</span><span class="grow"><b>Ghi chú kỹ thuật &amp; Hiểu âm thanh</b><br><span class="small mut">Phối ghép loa – main, echo/reverb, setup loa, line array</span></span><span class="go">›</span></a></div>`,
});
const num = id => parseFloat(String($('#' + id).value).replace(',', '.'));
const calcPage = (title, body, fn) => ({ title, sub: true, html: `<div class="card">${body}<div class="res" id="out"></div></div>`, after() { $('#main').addEventListener('input', fn); fn(); } });
R['cc-delay'] = () => calcPage('Delay theo khoảng cách', `<div class="g2"><div><label class="l" for="dA">Loa A tới người nghe (m)</label><input class="f" id="dA" type="number" value="8" step="0.1" inputmode="decimal"></div><div><label class="l" for="dB">Loa B tới người nghe (m)</label><input class="f" id="dB" type="number" value="5" step="0.1" inputmode="decimal"></div></div>
  <label class="l" for="tC">Nhiệt độ phòng (°C)</label><input class="f" id="tC" type="number" value="28" inputmode="decimal"><div id="tbl"></div>`, () => {
  const a = num('dA'), b = num('dB'), t = num('tC') || 20, c = 331.3 + .606 * t, ms = Math.abs(a - b) / c * 1000;
  $('#out').innerHTML = `${fmt(ms, 2)} ms<small>Cần delay loa ${a < b ? 'A' : 'B'} (loa gần hơn) · tốc độ âm ${fmt(c, 1)} m/s ở ${fmt(t, 0)} °C</small>`;
  $('#tbl').innerHTML = `<h3 style="margin-top:14px">Bảng tra nhanh (${fmt(t, 0)} °C)</h3><table>${[1, 2, 3, 5, 8, 10, 15, 20, 30].map(m => `<tr><td>${m} m</td><td class="n">${fmt(m / c * 1000, 2)} ms</td></tr>`).join('')}</table>`;
});
R['cc-tro-khang'] = () => calcPage('Trở kháng', `<label class="l" for="zN">Số loa trên 1 kênh</label><input class="f" id="zN" type="number" value="2" min="1" max="16" inputmode="numeric">
  <label class="l" for="zR">Trở kháng mỗi loa (Ω)</label><select class="f" id="zR"><option>4</option><option selected>8</option><option>16</option></select>
  <label class="l" for="zM">Cách đấu</label><select class="f" id="zM"><option value="p">Song song</option><option value="s">Nối tiếp</option><option value="sp">Nối tiếp-song song (từng cặp nối tiếp, các cặp song song)</option></select>`, () => {
  const n = Math.max(1, Math.round(num('zN'))), r = num('zR'), m = $('#zM').value;
  const z = m === 'p' ? r / n : m === 's' ? r * n : (n % 2 ? NaN : (2 * r) / (n / 2));
  $('#out').innerHTML = Number.isFinite(z) ? `${fmt(z, z < 10 ? 2 : 0)} Ω<small>${z < 2 ? 'Quá thấp — nguy cơ quá tải, hỏng main. Không nên đấu như vậy.' : z < 4 ? 'Chỉ dùng với main ghi rõ chịu được tải ' + fmt(z, 1) + ' Ω.' : 'Tải an toàn với đa số main công suất (≥ 4 Ω).'}</small>` : '--<small>Nối tiếp-song song cần số loa chẵn.</small>';
});
R['cc-cong-suat'] = () => calcPage('Công suất cần thiết', `<div class="g2"><div><label class="l" for="pS">Độ nhạy loa (1W/1m, dB)</label><input class="f" id="pS" type="number" value="97" inputmode="decimal"></div><div><label class="l" for="pD">Khoảng cách (m)</label><input class="f" id="pD" type="number" value="8" inputmode="decimal"></div>
  <div><label class="l" for="pL">Mức âm mong muốn (dB)</label><input class="f" id="pL" type="number" value="100" inputmode="decimal"></div><div><label class="l" for="pH">Dự phòng (headroom, dB)</label><input class="f" id="pH" type="number" value="6" inputmode="decimal"></div></div>`, () => {
  const s = num('pS'), d = Math.max(.5, num('pD')), l = num('pL'), h = num('pH'), need = l + h - s + 20 * Math.log10(d), w = 10 ** (need / 10);
  $('#out').innerHTML = `${w >= 10000 ? '>' + Math.round(w / 1000) + 'k' : Math.round(w).toLocaleString('vi-VN')} W<small>Công suất cần cho mỗi loa để đạt ${fmt(l, 0)} dB ở ${fmt(d, 1)} m, có dư ${fmt(h, 0)} dB. Mỗi lần gấp đôi số loa (cùng hướng) được thêm khoảng 3 dB.</small>`;
});
R['cc-day'] = () => calcPage('Tiết diện dây loa', `<label class="l" for="wL">Chiều dài dây 1 chiều (m)</label><input class="f" id="wL" type="number" value="20" inputmode="decimal"><label class="l" for="wR">Trở kháng tải (Ω)</label><select class="f" id="wR"><option>2</option><option selected>4</option><option>8</option></select>`, () => {
  const L = num('wL'), R0 = num('wR'), mm = 2 * L * .0172 / (R0 * .06), std = [.75, 1, 1.5, 2.5, 4, 6, 10].find(s => s >= mm) || 10;
  $('#out').innerHTML = `≥ ${fmt(mm, 2)} mm²<small>Nên dùng dây tối thiểu ${String(std).replace('.', ',')} mm² để hao dưới 0,5 dB (dây đồng, tính cả 2 chiều).</small>`;
});
R['cc-mode'] = () => calcPage('Mode phòng', `<div class="g3"><div><label class="l" for="rL">Dài (m)</label><input class="f" id="rL" type="number" value="6" inputmode="decimal"></div><div><label class="l" for="rW">Rộng (m)</label><input class="f" id="rW" type="number" value="4" inputmode="decimal"></div><div><label class="l" for="rH">Cao (m)</label><input class="f" id="rH" type="number" value="3" inputmode="decimal"></div></div>`, () => {
  const dims = [['Dài', num('rL')], ['Rộng', num('rW')], ['Cao', num('rH')]]; if (dims.some(d => !(d[1] > 0))) return;
  const all = dims.flatMap(([, d]) => [1, 2, 3].map(k => 343 * k / (2 * d))).sort((a, b) => a - b), close = all.filter((f, i) => i && f / all[i - 1] < 1.06 && f < 300);
  $('#out').innerHTML = `<table style="font:400 15px 'Be Vietnam Pro'">${dims.map(([n, d]) => `<tr><td>${n}</td>${[1, 2, 3].map(k => `<td class="n">${Math.round(343 * k / (2 * d))} Hz</td>`).join('')}</tr>`).join('')}</table><small>Các tần số này dễ bị ù hoặc hụt bass. ${close.length ? `Có ${close.length} cặp mode trùng nhau dưới 300 Hz (${close.map(f => Math.round(f)).join(', ')} Hz): phòng khó chỉnh bass.` : 'Các mode tách nhau, phòng dễ chỉnh bass hơn.'}</small>`;
});
R['cc-hieu-chuan'] = () => ({
  title: 'Hiệu chuẩn mic', sub: true,
  html: `${meterHtml()}<div class="card" style="margin-top:12px"><h3>Theo máy đo SPL chuẩn</h3><p class="small mut">Đặt điện thoại sát máy đo SPL chuẩn, phát pink noise. Nhập số đọc trên máy đo (dBA) rồi bấm Hiệu chuẩn.</p>
      <div class="row">${micBtn()}</div><label class="l" for="calIn">Máy đo chuẩn đang đọc (dBA)</label><input class="f" id="calIn" type="number" inputmode="decimal" placeholder="Ví dụ 85">
      <div class="row" style="margin-top:10px"><button class="btn" id="calBtn">Hiệu chuẩn</button><button class="btn ghost" id="calClr">Bỏ hiệu chuẩn</button></div><div class="res" id="calRes">${E.cal != null ? `Đang bù ${fmt(E.cal, 1)} dB` : ''}</div></div>
    <div class="card"><h3>Nạp file .cal của micro đo</h3><p class="small mut">File văn bản 2 cột: tần số (Hz) và sai lệch (dB), như file đi kèm micro đo miniDSP UMIK, Dayton iMM-6.</p>
      <input type="file" id="calFile" accept=".cal,.txt,.frd,text/plain" hidden><div class="row"><button class="btn ghost" id="calLoad">Chọn file .cal</button><button class="btn ghost" id="calCurveClr">Bỏ file .cal</button></div><p class="small" id="calInfo">${E.calCurve.length ? `Đang dùng file .cal: ${E.calCurve.length} điểm, ${fhz(E.calCurve[0][0])}–${fhz(E.calCurve[E.calCurve.length - 1][0])} Hz` : 'Chưa nạp file .cal.'}</p></div>`,
  after() {
    $('#calBtn').onclick = () => { const v = num('calIn'); if (!E.running) return toast('Bật micro trước'); if (!(v > 30 && v < 140)) return toast('Nhập mức đọc trên máy đo, 30–140 dB'); st.weight = 'A'; E.cal = v - (E.levelNow - (E.cal ?? 0)); S.set('cal', E.cal); $('#calRes').innerHTML = `Đã hiệu chuẩn<small>Bù ${fmt(E.cal, 1)} dB cho micro máy này, lưu trên trình duyệt.</small>`; };
    $('#calClr').onclick = () => { E.cal = null; S.set('cal', null); $('#calRes').textContent = ''; };
    $('#calLoad').onclick = () => $('#calFile').click();
    $('#calFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; const { curve, sens } = E.parseCal(await f.text()); if (curve.length < 3) return toast('File không đúng dạng .cal'); E.calCurve = curve; S.set('calCurve', curve); $('#calInfo').textContent = `Đã nạp ${f.name}: ${curve.length} điểm${sens != null ? ` · độ nhạy ghi trong file ${sens}` : ''}`; };
    $('#calCurveClr').onclick = () => { E.calCurve = []; S.set('calCurve', []); $('#calInfo').textContent = 'Chưa nạp file .cal.'; };
  },
});
const SPK = ['Loa full trái', 'Loa full phải', 'Sub', 'Loa monitor', 'Loa khác'];
let polRes = S.get('pol', []);
R['cc-phan-cuc'] = () => {
  const show = () => { const ref = polRes[0]; $('#pr').innerHTML = polRes.length ? `<table>${polRes.map((r, i) => `<tr><td>${esc(r.name)}</td><td>${r.positive ? 'Xung dương' : 'Xung âm'} <span class="tiny mut">(${r.votes} xung)</span></td><td>${i === 0 ? '<span class="pill">Chuẩn so sánh</span>' : r.positive === ref.positive ? '<span class="ok">Cùng cực ✓</span>' : '<span class="bad">NGƯỢC CỰC</span>'}</td></tr>`).join('')}</table><p class="hint">So với loa đo đầu tiên. Loa báo ngược cực: đảo lại dây + / − ở loa đó.</p>` : '<p class="small mut">Chưa đo loa nào.</p>'; };
  return {
    title: 'Kiểm tra phân cực', sub: true,
    html: `<div class="card"><p class="small mut" style="margin-top:0">Chỉ cho 1 loa kêu, đặt điện thoại trước loa khoảng 1 m, phát xung từ điện thoại vào dàn. Đo lần lượt từng loa, app so cực với loa đầu tiên.</p>
      <label class="l" for="spk">Loa đang đo</label><select class="f" id="spk">${SPK.map(s => `<option>${s}</option>`).join('')}</select>
      <div class="row" style="margin-top:10px"><button class="btn" id="run">Phát xung &amp; đo</button><button class="btn ghost" id="clr">Xóa kết quả</button></div><p class="small" id="msg"></p></div><div class="card" id="pr"></div>`,
    after() { show(); $('#clr').onclick = () => { polRes = []; S.set('pol', polRes); show(); };
      $('#run').onclick = async () => { const b = $('#run'); b.disabled = true; b.textContent = 'Đang đo… (4 giây)'; const r = await E.polarityRun(); b.disabled = false; b.textContent = 'Phát xung & đo'; if (r.error) { $('#msg').textContent = r.error; return; } $('#msg').textContent = ''; const name = $('#spk').value; polRes = polRes.filter(x => x.name !== name); polRes.push({ name, ...r }); S.set('pol', polRes); show(); }; },
  };
};
R['cc-rt60'] = () => {
  let cancel = null;
  const showR = r => {
    if (!r.ok) { $('#rt').innerHTML = `<p class="bad">${esc(r.message)}</p>`; return; }
    $('#rt').innerHTML = `<div class="res">${fmt(r.mid, 2)} s<small>RT60 trung bình 500 Hz – 1 kHz</small></div><p>${esc(r.message)}</p><table>${E.RT_BANDS.map(f => `<tr><td>${fhz(f)} Hz</td><td class="n">${r.results[f] != null ? fmt(r.results[f], 2) + ' s' : '—'}</td><td class="tiny mut">${r.methods[f] || ''}</td></tr>`).join('')}</table><div class="fig" style="height:180px;margin-top:10px"><canvas id="cvr"></canvas></div><p class="hint">Đường suy giảm Schroeder (dải rộng 100 Hz – 8 kHz).</p>`;
    if (r.curve) { const c = $('#cvr'), [g, W, H] = setupCanvas(c); g.clearRect(0, 0, W, H); g.strokeStyle = css('--grid'); g.fillStyle = css('--mut'); g.font = '11px sans-serif'; const tMax = r.curve.length * .005, x = t => 30 + t / tMax * (W - 40), y = d => 8 + (-d) / 60 * (H - 28); for (let d = 0; d >= -60; d -= 20) { g.beginPath(); g.moveTo(30, y(d)); g.lineTo(W - 8, y(d)); g.stroke(); g.fillText(d, 2, y(d) + 4); } g.fillText(fmt(tMax, 1) + ' s', W - 40, H - 4); drawLine(g, r.curve.map((d, i) => [i * .005, Math.max(-60, d)]), t => x(t), y, css('--bar'), 2); }
  };
  return {
    title: 'Thời gian vang RT60', sub: true,
    html: `<div class="card"><p class="small mut" style="margin-top:0">Giữ phòng yên lặng, bấm Sẵn sàng rồi vỗ tay thật mạnh 1 cái (hoặc nổ bóng bay) cách điện thoại 2–3 m. App ghi 3 giây tiếng vang và tính RT60 theo từng dải.</p>
      <div class="row"><button class="btn" id="arm">Sẵn sàng – vỗ tay</button><span class="small" id="rs"></span></div></div><div class="card" id="rt"><p class="small mut">Chưa đo.</p></div>`,
    after() {
      $('#arm').onclick = async () => { if (!E.running) { const e = await E.toggle(); if (e) return toast(e); } cancel?.(); $('#rs').textContent = 'Đang chờ tiếng vỗ tay…'; cancel = E.rt60Arm(r => { $('#rs').textContent = ''; showR(r); }, s => $('#rs').textContent = s === 'capturing' ? 'Đang ghi tiếng vang…' : 'Đang phân tích…'); };
    },
    leave() { cancel?.(); },
  };
};

/* ---------- Học ---------- */
R['hoc'] = () => {
  const N = D.notes?.notes || [], Sr = D.series || [];
  return {
    title: 'Học',
    html: `<h3>Ghi chú kỹ thuật</h3>${N.length ? N.map((n, i) => `<div class="card"><a class="li" href="#hoc-${i}"><span class="ic">✎</span><span class="grow"><b>${esc(n.title)}</b><br><span class="small mut">${esc(n.sub || '')}</span></span><span class="go">›</span></a></div>`).join('') : '<p class="small mut">Đang tải…</p>'}
      <h3>Hiểu âm thanh · series video 3D</h3>${Sr.map(e => `<div class="card">${e.done && e.url ? `<a class="li" href="${esc(e.url)}" target="_blank" rel="noopener">` : '<div class="li">'}<span class="ic">${e.ep}</span><span class="grow"><b>${esc(e.title)}</b><br><span class="small mut">${esc(e.about)}</span></span>${e.done && e.url ? '<span class="go">▶</span></a>' : '</div>'}</div>`).join('')}`,
  };
};
R['hoc-'] = i => {
  const n = D.notes?.notes?.[+i]; if (!n) return { title: 'Ghi chú', sub: true, html: '<p class="mut">Đang tải…</p>' };
  return { title: n.title, sub: true, html: `<h2>${esc(n.title)}</h2><p class="mut">${esc(n.sub || '')}</p>${(n.sections || []).map(s => `<div class="card"><h3>${esc(s.h)}</h3><ul>${s.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}` };
};
R['do-'] = () => R['do-rta']();
/* ---------- Tìm kiếm (kính lúp trên đầu các tab) ---------- */
function searchEntries() {
  const T = (t, sub, h, ic, keys = '', rank = 0, kind = 'Công cụ') => ({ t, sub, href: '#' + h, ic, keys, rank, kind, tool: true });
  const out = [
    T('Quy trình căn chỉnh 7 bước', 'Mic chuẩn → phân cực → RT60 → delay → EQ → chống hú → SPL', 'quy-trinh', '✓', 'quy trinh can chinh tung buoc ban giao nghiem thu', 6),
    T('RTA · phân tích phổ', 'Đo phổ, SPL dBA', 'do-rta', 'dB', 'rta pho do eq spl dba db am luong nhieu diem duong chuan', 6, 'Đo'),
    T('FFT', 'Phổ chi tiết', 'do-fft', 'F', 'fft pho chi tiet tan so', 0, 'Đo'),
    T('Quang phổ', 'Phổ theo thời gian', 'do-pho', '≋', 'quang pho spectrogram thac nuoc', 0, 'Đo'),
    T('Chống hú', 'Tìm tần số hú, gợi ý cắt EQ', 'do-hu', '!', 'hu rit feedback cat hu mic hu notch', 6, 'Đo'),
    T('Đo pha · delay · căn sub', 'Tìm độ trễ giữa sub và loa full', 'do-pha', 'φ', 'pha phase delay tre can sub crossover thoi gian', 4, 'Đo'),
    T('Auto EQ', 'Tự tính EQ theo đường chuẩn karaoke / hội trường', 'do-autoeq', 'EQ', 'eq tu dong can bang am karaoke hoi truong duong chuan', 5, 'Đo'),
    T('Phát tín hiệu', 'Pink noise, sine, sweep', 'do-phat', '∿', 'tin hieu pink noise white noise sine sweep tone phat thu loa', 0, 'Đo'),
    ...TOOLS.map(([h, t, sub]) => T(t, sub, h, h.startsWith('cc-') && ['cc-hieu-chuan', 'cc-phan-cuc', 'cc-rt60'].includes(h) ? '◎' : '∑', {
      'cc-hieu-chuan': 'hieu chuan micro mic do cal spl chuan', 'cc-phan-cuc': 'phan cuc nguoc day dao day polarity am duong', 'cc-rt60': 'rt60 vang phong tieng vong hoi am',
      'cc-delay': 'delay tre khoang cach ms toc do am', 'cc-tro-khang': 'tro khang ohm dau loa song song noi tiep', 'cc-cong-suat': 'cong suat watt do nhay main ampli',
      'cc-day': 'day loa tiet dien cap mm2', 'cc-mode': 'mode phong u bass dung' }[h] || '', 0, ['cc-hieu-chuan', 'cc-phan-cuc', 'cc-rt60'].includes(h) ? 'Đo' : 'Tính nhanh')),
    T('Vang số CAVS', 'Model hỗ trợ, thư viện preset', 'vang', '≡', 'vang so preset dieu khien ket noi x600 x900 x500 z1000 af38 fx480', 4, 'Vang số'),
    T('Hướng dẫn phần mềm vang số', 'Từng tính năng của phần mềm trên máy tính', 'pm', 'PC', 'phan mem may tinh huong dan', 0, 'Vang số'),
    T('Học kỹ thuật', 'Ghi chú kỹ thuật, video Hiểu âm thanh', 'hoc', '▶', 'hoc video series ky thuat ghi chu'),
  ];
  for (const g of (window.SWG?.guides?.() || [])) out.push({ t: 'Phần mềm ' + g.model, sub: g.kind || 'Hướng dẫn từng tính năng', kind: 'Hướng dẫn phần mềm', href: '#pm-' + g.id, ic: 'PC', keys: [...(g.match || []), ...(g.sections || []).map(s => s.h + ' ' + (s.feats || []).map(f => f[0]).join(' '))].join(' ').slice(0, 800) });
  (D.notes?.notes || []).forEach((n, i) => out.push({ t: n.title, sub: n.sub || '', kind: 'Ghi chú kỹ thuật', href: '#hoc-' + i, ic: '✎', keys: (n.sections || []).map(s => s.h + ' ' + s.items.join(' ')).join(' ').slice(0, 600) }));
  for (const e of D.series || []) out.push({ t: `Tập ${e.ep}: ${e.title}`, sub: e.done ? e.about : 'Sắp ra mắt', kind: 'Video Hiểu âm thanh', href: e.done && e.url ? e.url : '#hoc', ext: !!(e.done && e.url), ic: '▶', keys: e.about });
  for (const x of D.presets?.items || []) out.push({ t: x.name || x.title || 'Preset', sub: x.model || '', kind: 'Preset', href: '#vang', ic: '≡', keys: `preset ${x.note || ''}` });
  return out;
}
const sRow = e => `<div class="card" style="padding:10px 14px;margin-bottom:8px"><a class="li" href="${esc(e.href)}"${e.ext ? ' target="_blank" rel="noopener"' : ''}><span class="ic"${e.tool ? ' style="background:var(--gold);color:#16130b"' : ''}>${esc(e.ic || '•')}</span><span class="grow"><b>${esc(e.t)}</b><br><span class="small mut">${esc(e.sub ? e.kind + ' · ' + e.sub : e.kind)}</span></span><span class="go">›</span></a></div>`;
R['tim'] = () => {
  const v = CS.view({ entries: searchEntries, suggest: ['Quy trình căn chỉnh 7 bước', 'RTA · phân tích phổ', 'Chống hú', 'Auto EQ', 'Vang số CAVS'], key: 'cavs-tool-search', row: sRow, head: t => `<h3>${esc(t)}</h3>`, esc, inputClass: 'f' });
  return { title: 'Tìm kiếm', sub: true, html: v.html, after: v.after };
};


new ResizeObserver(() => { if (!E.running) view?.idle?.(); }).observe(document.body);
render();
}
