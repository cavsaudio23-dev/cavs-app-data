/* CAVS Mô phỏng 3D – bản web. Cùng mô hình với app Android (lib/sim/acoustics.dart). */
'use strict';
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = (v, d = 1) => Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '–';
const store = { get(k, d) { try { const v = localStorage.getItem('cavs-sim-' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem('cavs-sim-' + k, JSON.stringify(v)); return true; } catch (_) { return false; } } };
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2800); };
const num = v => parseFloat(String(v).replace(',', '.'));

/* ===== loa ===== */
const BASE = [
  ['FP10', 'CAVS FP10 (full 10")', 'full', 126, 80, 70, 70], ['FP12', 'CAVS FP12 (full 12")', 'full', 126, 70, 70, 60], ['VP12', 'CAVS VP12 (full 12")', 'full', 127, 80, 70, 60],
  ['Y12PRO', 'CAVS Y12 Pro (full 12")', 'full', 128, 80, 70, 55], ['Z12', 'CAVS Z12 (full 12")', 'full', 129, 85, 50, 55], ['HP15', 'CAVS HP15 (full 15")', 'full', 130, 80, 70, 50],
  ['HP215', 'CAVS HP215 (full 2×15")', 'full', 136, 100, 50, 45], ['FK10', 'CAVS FK10 (loa nằm 10")', 'full', 114, 150, 120, 70], ['ZL12', 'CAVS ZL12 (line array, 1 hộp)', 'line', 133, 120, 10, 60],
  ['HK12', 'CAVS HK12 (line array, 1 hộp)', 'line', 131, 110, 10, 60, true], ['ZS115', 'CAVS ZS115 Master (sub 15")', 'sub', 128, 360, 360, 40], ['HX118', 'CAVS HX118 (sub 18")', 'sub', 136, 360, 360, 35],
  ['ZX118', 'CAVS ZX118 Master (sub 18")', 'sub', 136, 360, 360, 35], ['HX218', 'CAVS HX218 (sub 2×18")', 'sub', 138, 360, 360, 33], ['ZLK218', 'CAVS ZLK218 (sub 2×18")', 'sub', 138, 360, 360, 33], ['THS12', 'CAVS THS12 Pro (sub 12")', 'sub', 125, 360, 360, 45],
].map(([id, name, kind, maxSpl, h, v, lowHz, est]) => ({ id, name: name + (est ? ' *' : ''), kind, maxSpl, h, v, lowHz }));
let LAB = store.get('lab', []);
let MODELS = [];
const refreshModels = () => { MODELS = [...BASE, ...LAB.map(p => ({ id: 'LAB-' + p.id, name: p.name + ' (Lab)', kind: p.kind, maxSpl: p.maxSpl, h: p.h, v: p.v, lowHz: p.lowHz }))]; };
refreshModels();
const M = id => MODELS.find(m => m.id === id) || BASE[1];
const FIN = [['Ngoài trời (không phản xạ)', 1], ['Có tiêu âm tốt (rèm, thảm, tấm tiêu âm)', .35], ['Hội trường bình thường', .2], ['Tường cứng, ít đồ (vang nhiều)', .08]];
const USES = ['Karaoke / gia đình', 'Hội trường', 'Sự kiện ngoài trời'];
const BAND = [63, 125, 250, 500, 1000, 2000, 4000, 8000], AW = [-26.2, -16.1, -8.6, -3.2, 0, 1.2, 1, -1.1], AIR = [.00012, .00044, .00131, .00273, .00466, .00989, .02967, .10529], C = 343, log10 = Math.log10;
function bandGain(m, b) { const f = BAND[b]; if (m.kind === 'sub') { const hi = f <= 100 ? 0 : -24 * Math.log2(f / 100), lo = f >= m.lowHz ? 0 : -24 * Math.log2(m.lowHz / f); return Math.max(-60, hi + lo); } const lo = f >= m.lowHz ? 0 : -12 * Math.log2(m.lowHz / f), hp = f >= 100 ? 0 : -24 * Math.log2(100 / f); return Math.max(-60, lo + hp); }
const activeBands = m => { let n = 0; for (let b = 0; b < 8; b++) if (bandGain(m, b) > -6) n++; return Math.max(1, n); };
const widen = f => f >= 1000 ? 1 : f >= 500 ? 1.4 : f >= 250 ? 2.2 : f >= 125 ? 3.5 : 6;
function dirDb(m, f, ah, av) { if (m.kind === 'sub') return 0; const w = widen(f), hh = Math.min(340, m.h * w) / 2, hv = Math.min(340, m.v * w) / 2, q = (ah / hh) ** 2 + (av / hv) ** 2; return -Math.min(26, 6 * q); }
const dirQ = (m, f) => m.kind === 'sub' ? 1 : Math.max(1, 41253 / (Math.min(360, m.h * widen(f)) * Math.min(180, m.v * widen(f))));
const srcDb = (s, b) => M(s.m).maxSpl - 6 + (s.trim || 0) - 10 * log10(activeBands(M(s.m))) + bandGain(M(s.m), b);
function offAxis(s, dx, dy, dz) { const yaw = (s.yaw || 0) * Math.PI / 180, p = (s.pitch || 0) * Math.PI / 180; const x1 = dx * Math.cos(yaw) + dy * Math.sin(yaw), y1 = -dx * Math.sin(yaw) + dy * Math.cos(yaw); const x2 = x1 * Math.cos(p) + dz * Math.sin(p), z2 = -x1 * Math.sin(p) + dz * Math.cos(p); return [Math.atan2(y1, x2) * 180 / Math.PI, Math.atan2(z2, Math.hypot(x2, y1)) * 180 / Math.PI]; }
function bandEnergy(sp, b, px, py, pz, pre) { let acc = 0; for (const o of [-1 / 3, 0, 1 / 3]) { const f = BAND[b] * 2 ** o, k = 2 * Math.PI * f; let re = 0, im = 0; for (let i = 0; i < sp.length; i++) { const s = sp[i], dx = px - s.x, dy = py - s.y, dz = pz - s.z, r = Math.max(.3, Math.hypot(dx, dy, dz)); const [ah, av] = offAxis(s, dx, dy, dz); const db = pre[i][b] + dirDb(M(s.m), f, ah, av) - 20 * log10(r) - AIR[b] * r; let a = 10 ** (db / 20); if (s.inv) a = -a; const t = r / C + (s.delay || 0) / 1000; re += a * Math.cos(k * t); im -= a * Math.sin(k * t); } acc += re * re + im * im; } return acc / 3; }
function revE(sp, room, b) { const a = FIN[room.fin][1]; if (a >= 1) return 0; const S = 2 * (room.L * room.W + room.L * room.H + room.W * room.H), Rc = S * a / (1 - a); let e = 0; for (const s of sp) { const lw = srcDb(s, b) + 11 - 10 * log10(dirQ(M(s.m), BAND[b])); e += 10 ** ((lw + 10 * log10(4 / Rc)) / 10); } return e; }
const rt60 = room => { const a = FIN[room.fin][1]; if (a >= 1) return 0; const V = room.L * room.W * room.H, S = 2 * (room.L * room.W + room.L * room.H + room.W * room.H); return .161 * V / (S * a); };
function grid(room, sp, band, whole, target = 2400) {
  const x0 = whole ? .3 : room.aud, x1 = room.L - (whole ? .3 : .5), y0 = whole ? .3 : .5, y1 = room.W - (whole ? .3 : .5), w = Math.max(.5, x1 - x0), h = Math.max(.5, y1 - y0);
  const step = Math.max(.2, Math.sqrt(w * h / target)), nx = Math.max(2, Math.floor(w / step) + 1), ny = Math.max(2, Math.floor(h / step) + 1);
  const bands = band < 0 ? [0, 1, 2, 3, 4, 5, 6, 7] : [band], rev = {}; for (const b of bands) rev[b] = revE(sp, room, b);
  const pre = sp.map(s => BAND.map((_, b) => srcDb(s, b))), db = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let e = 0; for (const b of bands) { const be = (sp.length ? bandEnergy(sp, b, x0 + i * step, y0 + j * step, room.ear, pre) : 0) + rev[b]; e += band < 0 ? be * 10 ** (AW[b] / 10) : be; } db[j * nx + i] = e <= 1e-12 ? -120 : 10 * log10(e); }
  return { nx, ny, x0, y0, step, db };
}
/** Thống kê trên vùng khán giả (dùng cho so sánh cấu hình). */
function stats(g) { const v = [...g.db].sort((a, b) => a - b); if (!v.length) return null; const med = v[v.length >> 1]; let e = 0, w = 0; for (const d of v) { e += 10 ** (d / 10); if (Math.abs(d - med) <= 3) w++; } return { max: v[v.length - 1], min: v[0], avg: 10 * log10(e / v.length), uni: w / v.length }; }
function heat(t) { t = Math.max(0, Math.min(1, t)); const S = [[0, [30, 40, 140]], [.2, [20, 110, 230]], [.4, [0, 190, 200]], [.6, [60, 200, 80]], [.8, [250, 220, 40]], [1, [230, 40, 30]]]; for (let i = 1; i < S.length; i++) if (t <= S[i][0]) { const a = S[i - 1], b = S[i], u = (t - a[0]) / (b[0] - a[0]); return a[1].map((p, k) => Math.round(p + (b[1][k] - p) * u)); } return S[5][1]; }
const ms = m => +(m / C * 1000).toFixed(2);
const SA_DEF = { endfire: 1, cardioid: .8, arc: 1 };
function subArray(kind, room, mid, n, sp, front = .8) {
  n = Math.min(12, Math.max(1, n)); const z = mid === 'THS12' || mid === 'ZS115' ? .3 : .35, cy = room.W / 2;
  const sub = (x, y, o = {}) => ({ m: mid, x: Math.max(.2, Math.min(room.L, x)), y: Math.max(.2, Math.min(room.W - .2, y)), z, yaw: o.yaw || 0, pitch: 0, trim: 0, delay: o.delay || 0, inv: !!o.inv });
  if (kind === 'lr') { const l = Math.ceil(n / 2), r = n - l; return [...Array(l)].map((_, k) => sub(front, .8 + k * sp)).concat([...Array(r)].map((_, k) => sub(front, room.W - .8 - k * sp))); }
  if (kind === 'center') return [...Array(n)].map((_, k) => sub(front, cy + (k - (n - 1) / 2) * sp));
  if (kind === 'endfire') { const rear = Math.max(.3, front - (n - 1) * sp); return [...Array(n)].map((_, k) => sub(rear + k * sp, cy, { delay: ms(k * sp) })); }
  if (kind === 'cardioid') { const pairs = Math.max(1, Math.ceil(n / 2)), xf = Math.max(front, .3 + sp), out = []; for (let k = 0; k < pairs; k++) { const y = cy + (k - (pairs - 1) / 2) * .75; out.push(sub(xf, y), sub(xf - sp, y, { delay: ms(sp), inv: true, yaw: 180 })); } return out; }
  const ys = [...Array(n)].map((_, k) => cy + (k - (n - 1) / 2) * sp), r = Math.max(2, (n - 1) * sp), d = ys.map(y => Math.hypot(r, y - cy)), dm = Math.min(...d);
  return ys.map((y, k) => sub(front, y, { delay: ms(d[k] - dm) }));
}
const SA = { lr: ['Sub 2 bên', 'Mỗi bên sân khấu một cụm. Dễ lắp, nhưng giữa phòng có dải bass lúc to lúc nhỏ.'], center: ['Sub giữa (mono)', 'Một hàng sub giữa sân khấu. Bass đều theo chiều ngang hơn 2 bên.'], endfire: ['Endfire', 'Sub xếp thẳng hàng từ sân khấu ra khán giả, sub phía trước delay theo khoảng cách. Bass dồn về khán giả, giảm mạnh phía sau.'], cardioid: ['Cardioid', 'Từng cặp sub: con trước quay ra khán giả, con sau quay ngược, đảo cực và delay. Giảm bass dội lên sân khấu.'], arc: ['Arc delay', 'Một hàng sub thẳng, delay tăng dần ra 2 đầu như xếp vòng cung. Phủ rộng và đều theo chiều ngang.'] };

/* ===== cấu hình đề nghị (như recommendSetups trong app) ===== */
const aim = (x, y, z, tx, ty, tz) => [Math.round(Math.atan2(ty - y, tx - x) * 180 / Math.PI), Math.round(Math.max(-45, Math.min(20, Math.atan2(tz - z, Math.hypot(tx - x, ty - y)) * 180 / Math.PI)))];
const P = (m, x, y, z, yaw, pitch, o = {}) => ({ m, x, y, z, yaw, pitch, trim: o.trim || 0, delay: o.delay || 0, inv: false });
function mains(r, id, z, side = .9) { z = Math.min(z, r.H - .4); const tx = r.aud + (r.L - r.aud) * .6; return [[side, r.W * .4], [r.W - side, r.W * .6]].map(([y, ty]) => { const [yaw, pitch] = aim(.8, y, z, tx, ty, r.ear); return P(id, .8, y, z, yaw, pitch); }); }
function delays(r, id, z, xf, side = .6) { z = Math.min(z, r.H - .3); const x = r.L * xf; return [side, r.W - side].map(y => { const [yaw, pitch] = aim(x, y, z, r.L - 1, r.W / 2, r.ear); return P(id, x, y, z, yaw, pitch, { trim: -4, delay: +((x - .8) / C * 1000 + 8).toFixed(1) }); }); }
function lineArrays(r, id, n) { const top = Math.min(r.H - .5, 3 + n * .36), splay = [0, 1, 2, 3, 4, 6, 8, 10], out = []; for (const y of [1.2, r.W - 1.2]) { const ty = y < r.W / 2 ? r.W * .4 : r.W * .6; let [yaw, pitch] = aim(1, y, top, r.L - 1, ty, r.ear); for (let k = 0; k < n; k++) { pitch -= splay[Math.min(k, splay.length - 1)]; out.push(P(id, 1, y, +(top - k * .36).toFixed(2), yaw, Math.max(-45, Math.min(20, pitch)))); } } return out; }
function recommend(r, use) {
  const big = r.L > 18 || r.W > 16, sf = Math.min(1.5, Math.max(.6, r.aud - .5)), subs = (k, id, n) => subArray(k, r, id, n, SA_DEF[k] ?? .7, sf);
  if (use === 0) { const small = r.L <= 6 && r.W <= 5, z = Math.min(1.8, r.H - .5);
    return [['Tiết kiệm', 'Đủ hát cho phòng gia đình, gọn, dễ lắp.', [...mains(r, 'FP10', z, .6), ...subs('center', 'THS12', 1)]], ['Cân bằng', 'Tiếng dày hơn, bass chắc, hợp phòng karaoke phổ thông.', [...mains(r, 'FP12', z, .6), ...subs('center', 'ZS115', 1)]], ['Cao cấp', small ? 'Loa 12" cao cấp, 2 sub 15" cho bass sâu và đều.' : 'Loa 12" cao cấp, 2 sub 15" 2 bên cho phòng rộng.', [...mains(r, 'Z12', z, .6), ...subs(small ? 'center' : 'lr', 'ZS115', 2)]]]; }
  if (use === 2) return [['Tiết kiệm', 'Loa full 2×15" 2 bên, sub 2 bên. Hợp sự kiện vừa.', [...mains(r, 'HP215', 4.5, 2), ...subs('lr', 'HX218', 4)]], ['Cân bằng', 'Line array 4 hộp mỗi bên, sub cardioid giữa sân khấu: bass ra khán giả, giảm dội sân khấu.', [...lineArrays(r, 'ZL12', 4), ...subs('cardioid', 'HX218', 4)]], ['Cao cấp', 'Line array 6 hộp mỗi bên, 8 sub arc delay phủ đều, thêm cột delay giữa bãi.', [...lineArrays(r, 'ZL12', 6), ...subs('arc', 'ZLK218', 8), ...(r.L > 30 ? delays(r, 'HP15', 4.5, .5, r.W * .25) : [])]]];
  return [['Tiết kiệm', 'Loa full 15" 2 bên, sub 2 bên. Đủ cho hội nghị, phát biểu.', [...mains(r, 'HP15', 3.2), ...subs('lr', 'HX118', 2)]], ['Cân bằng', big ? 'Loa chính + loa delay giữa phòng cho hàng ghế cuối, sub giữa sân khấu.' : 'Loa chính 15", sub giữa sân khấu cho bass đều.', [...mains(r, 'HP15', 3.2), ...(big ? delays(r, 'FP12', 3, .55) : []), ...subs('center', 'HX118', 2)]], ['Cao cấp', 'Line array treo 2 bên, sub cardioid giảm bass dội lên sân khấu (micro đỡ hú).', [...lineArrays(r, big ? 'ZL12' : 'HK12', big ? 6 : 4), ...subs('cardioid', 'HX218', 4), ...(r.L > 24 ? delays(r, 'FP12', 3, .6) : [])]]];
}
const summary = sp => { const c = {}; for (const s of sp) c[M(s.m).name] = (c[M(s.m).name] || 0) + 1; return Object.entries(c).map(([k, v]) => `${v} × ${k}`); };

/* ===== trạng thái ===== */
const PRESETS = [['Hội trường 20×12 m', { L: 20, W: 12, H: 6, aud: 3, ear: 1.2, fin: 2 }, 1], ['Phòng karaoke 6×4 m', { L: 6, W: 4, H: 3, aud: 1.5, ear: 1.2, fin: 1 }, 0], ['Sân khấu ngoài trời 40×24 m', { L: 40, W: 24, H: 12, aud: 4, ear: 1.7, fin: 0 }, 2]];
let st = store.get('state2', null);
if (!st) { const p = PRESETS[0]; st = { room: { ...p[1] }, use: p[2], sp: recommend(p[1], p[2])[1][2], sel: 0, band: -1, view: '3d', whole: false, sym: false, roomId: null }; }
let G = null, lo = 0, hi = 1; const save = () => store.set('state2', st);
let rooms = store.get('rooms', []);
const curRoom = () => rooms.find(r => r.id === st.roomId);

/* ===== giao diện mô phỏng ===== */
$('#rF').innerHTML = $('#cpF').innerHTML = FIN.map((f, i) => `<option value="${i}">${esc(f[0])}</option>`).join('');
const modelOptions = () => { $('#addModel').innerHTML = MODELS.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join(''); $('#saM').innerHTML = MODELS.filter(m => m.kind === 'sub').map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join(''); };
modelOptions();
$('#saK').innerHTML = Object.entries(SA).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('');
$('#presets').innerHTML = PRESETS.map((p, i) => `<button class="btn ghost" data-p="${i}">${esc(p[0])}</button>`).join('');
$('#useSeg').innerHTML = USES.map((u, i) => `<button data-u="${i}">${u}</button>`).join('');
function roomUI() { const r = st.room; $('#rL').value = r.L; $('#rW').value = r.W; $('#rH').value = r.H; $('#rA').value = r.aud; $('#rF').value = r.fin; $('#earSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.e === r.ear)); $('#useSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.u === st.use)); $('#roomTitle').textContent = curRoom() ? 'Phòng · ' + curRoom().name : 'Phòng'; $('#sym').checked = st.sym; }
function spUI() {
  $('#spTitle').textContent = `Loa (${st.sp.length})`;
  $('#spList').innerHTML = st.sp.map((s, i) => { const m = M(s.m); const f = (k, l, step, extra = '') => `<div><label for="s${i}${k}">${l}</label><input class="f" id="s${i}${k}" data-i="${i}" data-k="${k}" type="number" step="${step}" value="${s[k]}" inputmode="decimal" ${extra}></div>`;
    return `<div class="sp ${i === st.sel ? 'sel' : ''}"><div class="hd" data-sel="${i}"><b>${i + 1}. ${esc(m.name)}${s.inv ? '<span class="badge">đảo cực</span>' : ''}${s.delay ? `<span class="badge" style="background:var(--btn);color:var(--btnink)">${fmt(s.delay, 1)} ms</span>` : ''}</b><button class="x" data-del="${i}" aria-label="Xóa loa">×</button></div>
    <div class="bd"><label for="s${i}m">Model</label><select class="f" id="s${i}m" data-i="${i}" data-k="m">${MODELS.map(x => `<option value="${x.id}" ${x.id === s.m ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
    <div class="g3">${f('x', 'Vị trí dọc (x, m)', .1)}${f('y', 'Vị trí ngang (y, m)', .1)}${f('z', 'Độ cao (m)', .1)}${m.kind === 'sub' ? '' : f('yaw', 'Hướng ngang (°)', 1) + f('pitch', 'Góc chúc (°)', 1)}${f('trim', 'Giảm mức (dB)', .5, 'max="0"')}${f('delay', 'Delay (ms)', .1, 'min="0"')}</div>
    <label class="chk"><input type="checkbox" data-i="${i}" data-k="inv" ${s.inv ? 'checked' : ''}> Đảo cực (polarity)</label>
    <p class="note">SPL tối đa ${m.maxSpl} dB @1 m${m.kind === 'sub' ? ' · phát dưới 100 Hz' : ` · góc phủ ${m.h}° × ${m.v}°`}</p></div></div>`; }).join('') || '<p class="note">Chưa có loa. Chọn model rồi bấm Thêm loa.</p>';
}
function recUI() {
  const recs = recommend(st.room, st.use), aud = grid(st.room, st.sp, -1, false, 700), now = stats(aud);
  const res = recs.map(r => stats(grid(st.room, r[2], -1, false, 700)));
  const best = res.reduce((b, s, i) => s && (!res[b] || s.max - s.min < res[b].max - res[b].min) ? i : b, 1);
  $('#recs').innerHTML = recs.map((r, i) => `<div class="rec ${i === best ? 'best' : ''}"><div class="row"><b style="flex:1">${r[0]}${i === best ? ' <span class="badge">Nên chọn</span>' : ''}</b><button class="btn ghost" data-rec="${i}">Dùng cấu hình ${r[0]}</button></div><p class="note" style="margin:4px 0">${esc(r[1])}</p><div class="note">${summary(r[2]).map(esc).join(' · ')}</div>${res[i] && now ? `<div class="note">Chênh lệch trong khán giả: ${fmt(now.max - now.min, 0)} → ${fmt(res[i].max - res[i].min, 0)} dB · TB ${fmt(res[i].avg, 0)} dBA</div>` : ''}</div>`).join('');
}
const note = sp => sp <= 6 ? 'Phủ đều tốt.' : sp <= 10 ? 'Phủ tạm được.' : 'Chênh lệch lớn: chỉnh hướng, góc chúc hoặc thêm loa delay.';
let tmr = 0, rtmr = 0;
function recompute() {
  clearTimeout(tmr); tmr = setTimeout(() => {
    G = grid(st.room, st.sp, st.band, st.whole, st.sp.length > 10 ? 1400 : 2400);
    const s = stats(G); if (s) { hi = Math.ceil(s.max); lo = Math.min(hi - 6, Math.floor(Math.max(s.min, s.max - 30))); }
    const u = st.band < 0 ? ' dBA' : ' dB';
    $('#sMax').textContent = s ? fmt(s.max, 0) : '–'; $('#sMin').textContent = s ? fmt(s.min, 0) : '–'; $('#sAvg').textContent = s ? fmt(s.avg, 0) : '–'; $('#sUni').textContent = s ? Math.round(s.uni * 100) + '%' : '–';
    const rt = rt60(st.room); $('#sRt').textContent = rt ? fmt(rt, 2) + ' s' : '—';
    $('#lgLo').textContent = lo + u; $('#lgHi').textContent = hi + u;
    $('#verdict').textContent = !st.sp.length ? 'Thêm loa để xem mức âm.' : `${st.whole ? 'Cả phòng' : 'Vùng khán giả'} · ${st.band < 0 ? 'Tổng dBA' : 'dải ' + BAND[st.band] + ' Hz'}: chênh lệch ${fmt(s.max - s.min, 1)} dB. ${note(s.max - s.min)} ${rt ? `RT60 ước tính: ${fmt(rt, 2)} s (Sabine).` : 'Ngoài trời: chỉ tính âm trực tiếp.'}`;
    draw(); save();
    clearTimeout(rtmr); rtmr = setTimeout(recUI, 300);
  }, 60);
}
function heatCanvas() { const c = document.createElement('canvas'); if (!G) return c; c.width = G.nx; c.height = G.ny; const g = c.getContext('2d'), im = g.createImageData(G.nx, G.ny); for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) { const [r, gg, b] = heat((G.db[j * G.nx + i] - lo) / (hi - lo || 1)), k = (j * G.nx + i) * 4; im.data[k] = r; im.data[k + 1] = gg; im.data[k + 2] = b; im.data[k + 3] = 255; } g.putImageData(im, 0, 0); return c; }
function draw2d() {
  const cv = $('#c2d'), r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = r.width * d; cv.height = r.height * d; const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
  const R = st.room, pad = 48, top = 74, sc = Math.min((r.width - 2 * pad) / R.W, (r.height - top - 60) / R.L), ox = (r.width - R.W * sc) / 2, oy = top;
  g.clearRect(0, 0, r.width, r.height); const ink = getComputedStyle(document.body).color;
  g.fillStyle = '#8884'; g.fillRect(ox, oy, R.W * sc, R.L * sc);
  if (G) { const hc = heatCanvas(); g.save(); g.translate(ox, oy); g.transform(0, 1, 1, 0, 0, 0); g.drawImage(hc, (G.x0 - G.step / 2) * sc, (G.y0 - G.step / 2) * sc, G.nx * G.step * sc, G.ny * G.step * sc); g.restore(); }
  g.strokeStyle = ink; g.lineWidth = 1.5; g.strokeRect(ox, oy, R.W * sc, R.L * sc);
  g.fillStyle = ink; g.font = '12px "Be Vietnam Pro",sans-serif'; g.fillText('SÂN KHẤU', ox + 4, oy - 8); g.fillText(`${fmt(R.W, 1)} m`, ox + R.W * sc / 2 - 14, oy + R.L * sc + 18);
  if (!st.whole) { g.setLineDash([5, 4]); g.beginPath(); g.moveTo(ox, oy + R.aud * sc); g.lineTo(ox + R.W * sc, oy + R.aud * sc); g.stroke(); g.setLineDash([]); }
  st.sp.forEach((s, i) => { const X = ox + s.y * sc, Y = oy + s.x * sc, m = M(s.m); g.save(); g.translate(X, Y); g.rotate(-(s.yaw || 0) * Math.PI / 180); g.fillStyle = i === st.sel ? '#ff5a1f' : ink; if (m.kind === 'sub') g.fillRect(-7, -7, 14, 14); else { g.beginPath(); g.moveTo(-8, -6); g.lineTo(8, -6); g.lineTo(5, 8); g.lineTo(-5, 8); g.closePath(); g.fill(); } g.restore(); g.fillStyle = ink; g.fillText(String(i + 1), X + 9, Y - 8); });
}
let R3 = null;
function init3d() {
  if (!window.THREE) return null; const vb = $('#vb'); const ren = new THREE.WebGLRenderer({ antialias: true, alpha: true }); ren.setPixelRatio(Math.min(2, devicePixelRatio || 1)); vb.insertBefore(ren.domElement, vb.firstChild);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 1, .1, 800); scene.add(new THREE.AmbientLight(0xffffff, .75)); const dl = new THREE.DirectionalLight(0xffffff, .6); dl.position.set(10, 20, 8); scene.add(dl);
  const grp = new THREE.Group(); scene.add(grp); const orb = { th: -.9, ph: .85, dist: 30 }; let drag = null, pinch = 0; const el = ren.domElement;
  el.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => { if (!drag || pinch) return; orb.th -= (e.clientX - drag.x) * .008; orb.ph = Math.max(.15, Math.min(1.5, orb.ph - (e.clientY - drag.y) * .008)); drag = { x: e.clientX, y: e.clientY }; place(); });
  el.addEventListener('pointerup', () => drag = null);
  el.addEventListener('wheel', e => { e.preventDefault(); orb.dist = Math.max(3, Math.min(300, orb.dist * (1 + Math.sign(e.deltaY) * .1))); place(); }, { passive: false });
  el.addEventListener('touchmove', e => { if (e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) { orb.dist = Math.max(3, Math.min(300, orb.dist * pinch / d)); place(); } pinch = d; e.preventDefault(); } }, { passive: false });
  el.addEventListener('touchend', () => pinch = 0);
  function place() { const R = st.room, c = new THREE.Vector3(R.W / 2, R.H * .3, R.L / 2); cam.position.set(c.x + orb.dist * Math.cos(orb.ph) * Math.sin(orb.th), c.y + orb.dist * Math.sin(orb.ph), c.z + orb.dist * Math.cos(orb.ph) * Math.cos(orb.th)); cam.lookAt(c); render(); }
  function size() { const r = vb.getBoundingClientRect(); ren.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); render(); }
  function render() { ren.render(scene, cam); }
  new ResizeObserver(() => { size(); if (st.view === '2d') draw2d(); }).observe(vb);
  return { ren, scene, cam, grp, orb, place, size, render };
}
const texCache = {};
function draw3d() {
  if (!R3) return; const { grp } = R3; while (grp.children.length) { const o = grp.children.pop(); o.traverse?.(n => { n.geometry?.dispose(); if (n.material && !n.material.userData?.keep) { n.material.map && !n.material.map._keep && n.material.map.dispose(); n.material.dispose(); } }); }
  const R = st.room, dark = matchMedia('(prefers-color-scheme: dark)').matches, lineC = dark ? 0xdddddd : 0x222222;
  const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(R.W, R.H, R.L)), new THREE.LineBasicMaterial({ color: lineC, transparent: true, opacity: .55 })); box.position.set(R.W / 2, R.H / 2, R.L / 2); grp.add(box);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(R.W, R.L), new THREE.MeshBasicMaterial({ color: dark ? 0x2a2b2f : 0xd9dadd })); floor.rotation.x = -Math.PI / 2; floor.position.set(R.W / 2, 0, R.L / 2); grp.add(floor);
  const stD = Math.max(.5, R.aud - .3), stage = new THREE.Mesh(new THREE.BoxGeometry(R.W, .05, stD), new THREE.MeshLambertMaterial({ color: dark ? 0x3a3b40 : 0xbfc1c6 })); stage.position.set(R.W / 2, .03, stD / 2); grp.add(stage);
  // ảnh 4 bức tường của phòng đã chụp
  const room = curRoom();
  if (room?.photos) {
    const walls = [[0, R.W, R.H, [R.W / 2, R.H / 2, 0], 0], [1, R.W, R.H, [R.W / 2, R.H / 2, R.L], Math.PI], [2, R.L, R.H, [0, R.H / 2, R.L / 2], Math.PI / 2], [3, R.L, R.H, [R.W, R.H / 2, R.L / 2], -Math.PI / 2]];
    for (const [k, w, h, pos, rot] of walls) { const src = room.photos[k]; if (!src) continue; const key = room.id + k; let tex = texCache[key]; if (!tex) { tex = texCache[key] = new THREE.TextureLoader().load(src, () => R3.render()); tex._keep = true; }
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false })); m.position.set(...pos); m.rotation.y = rot; grp.add(m); }
  }
  if (G) { const tex = new THREE.CanvasTexture(heatCanvas()); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; const pw = G.ny * G.step, pl = G.nx * G.step, pg = new THREE.PlaneGeometry(pw, pl), uv = pg.attributes.uv; for (let k = 0; k < uv.count; k++) { const u = uv.getX(k), v = uv.getY(k); uv.setXY(k, 1 - v, 1 - u); }
    const hm = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: .92, side: THREE.DoubleSide })); hm.rotation.x = -Math.PI / 2; hm.position.set(G.y0 - G.step / 2 + pw / 2, R.ear, G.x0 - G.step / 2 + pl / 2); grp.add(hm); }
  st.sp.forEach((s, i) => { const m = M(s.m), sub = m.kind === 'sub', line = m.kind === 'line'; const w = sub ? .6 : line ? .6 : .38, h = sub ? .55 : line ? .35 : .6, d = sub ? .65 : .4;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: i === st.sel ? 0xff5a1f : (dark ? 0x9a9ca3 : 0x1b1c20) })); mesh.position.set(s.y, Math.max(h / 2, s.z), s.x); mesh.rotation.order = 'YXZ'; mesh.rotation.y = -(s.yaw || 0) * Math.PI / 180; mesh.rotation.x = (s.pitch || 0) * Math.PI / 180; grp.add(mesh);
    if (!sub) { const cone = new THREE.Mesh(new THREE.ConeGeometry(Math.tan(Math.min(170, m.h) * Math.PI / 360) * 1.2, 1.2, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: i === st.sel ? .18 : .07, side: THREE.DoubleSide, depthWrite: false })); cone.rotation.x = -Math.PI / 2; cone.position.z = .6 + d / 2; const holder = new THREE.Group(); holder.add(cone); holder.position.copy(mesh.position); holder.rotation.copy(mesh.rotation); holder.scale.set(1, Math.max(.05, m.v / m.h), 1); grp.add(holder); } });
  if (!R3.fitted || R3.fitted !== R.L + 'x' + R.W) { R3.orb.dist = Math.max(R.L, R.W) * 1.5; R3.fitted = R.L + 'x' + R.W; }
  R3.place(); R3.size();
}
function draw() { const is3 = st.view === '3d' && R3; $('#c2d').style.display = is3 ? 'none' : 'block'; if (R3) R3.ren.domElement.style.display = is3 ? 'block' : 'none'; is3 ? draw3d() : draw2d(); }

/* đối xứng: loa đối diện = cùng model, cùng x/z, y phản chiếu */
const mirrorOf = i => { const s = st.sp[i]; return st.sp.findIndex((o, k) => k !== i && o.m === s.m && Math.abs(o.x - s.x) < .05 && Math.abs(o.y - (st.room.W - s.y)) < .05); };

['rL', 'rW', 'rH', 'rA', 'rF'].forEach(id => $('#' + id).addEventListener('input', () => { const r = st.room, v = num($('#' + id).value); if (!Number.isFinite(v)) return;
  ({ rL: () => r.L = Math.max(2, Math.min(120, v)), rW: () => r.W = Math.max(2, Math.min(80, v)), rH: () => r.H = Math.max(2, Math.min(30, v)), rA: () => r.aud = Math.max(.5, Math.min(r.L - 1, v)), rF: () => r.fin = v | 0 })[id](); recompute(); }));
$('#earSeg').onclick = e => { const b = e.target.closest('[data-e]'); if (!b) return; st.room.ear = +b.dataset.e; roomUI(); recompute(); };
$('#useSeg').onclick = e => { const b = e.target.closest('[data-u]'); if (!b) return; st.use = +b.dataset.u; roomUI(); save(); recUI(); };
$('#areaSeg').onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; st.whole = b.dataset.a === 'all'; $('#areaSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); recompute(); };
$('#sym').onchange = e => { st.sym = e.target.checked; save(); };
$('#presets').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; const p = PRESETS[+b.dataset.p]; st.room = { ...p[1] }; st.use = p[2]; st.roomId = null; st.sp = recommend(st.room, st.use)[1][2]; st.sel = 0; roomUI(); spUI(); recompute(); });
$('#recs').addEventListener('click', e => { const b = e.target.closest('[data-rec]'); if (!b) return; st.sp = recommend(st.room, st.use)[+b.dataset.rec][2]; st.sel = 0; spUI(); recompute(); toast('Đã dùng cấu hình ' + recommend(st.room, st.use)[+b.dataset.rec][0]); });
$('#addBtn').onclick = () => { const m = M($('#addModel').value), R = st.room; st.sp.push(m.kind === 'sub' ? P(m.id, .8, R.W / 2, .35, 0, 0) : P(m.id, .8, R.W / 2, Math.min(R.H - .5, 2.5), 0, -5)); st.sel = st.sp.length - 1; spUI(); recompute(); };
$('#spList').addEventListener('click', e => { const d = e.target.closest('[data-del]'); if (d) { if (!confirm(`Xóa loa ${+d.dataset.del + 1}. ${M(st.sp[+d.dataset.del].m).name}?`)) return; st.sp.splice(+d.dataset.del, 1); st.sel = Math.min(st.sel, st.sp.length - 1); spUI(); recompute(); return; } const h = e.target.closest('[data-sel]'); if (h) { st.sel = +h.dataset.sel; spUI(); draw(); } });
$('#spList').addEventListener('input', e => {
  const t = e.target; if (!t.dataset.k || t.dataset.k === 'm') return; const i = +t.dataset.i, s = st.sp[i], k = t.dataset.k, mi = st.sym ? mirrorOf(i) : -1;
  if (t.type === 'checkbox') { s.inv = t.checked; if (mi >= 0) st.sp[mi].inv = t.checked; }
  else { const v = num(t.value); if (!Number.isFinite(v)) return; const R = st.room; s[k] = { x: Math.max(.1, Math.min(R.L, v)), y: Math.max(.1, Math.min(R.W, v)), z: Math.max(.1, Math.min(R.H, v)), yaw: Math.max(-180, Math.min(180, v)), pitch: Math.max(-60, Math.min(60, v)), trim: Math.min(0, Math.max(-30, v)), delay: Math.max(0, Math.min(200, v)) }[k];
    if (mi >= 0) { const o = st.sp[mi]; if (k === 'y') o.y = +(R.W - s.y).toFixed(2); else if (k === 'yaw') o.yaw = -s.yaw; else o[k] = s[k]; } }
  recompute();
});
$('#spList').addEventListener('change', e => { const t = e.target; if (t.dataset.k === 'm') { st.sp[+t.dataset.i].m = t.value; } spUI(); recompute(); });
$('#delayBtn').onclick = () => { const R = st.room, px = (R.aud + R.L) / 2, py = R.W / 2, pz = R.ear, t = st.sp.map(s => Math.hypot(px - s.x, py - s.y, pz - s.z) / C * 1000), tm = Math.max(...t); st.sp.forEach((s, i) => { if (!(M(s.m).kind === 'sub' && s.inv)) s.delay = +(tm - t[i]).toFixed(1); }); spUI(); recompute(); };
const saUI = () => { const k = $('#saK').value; $('#saNote').textContent = SA[k][1]; $('#saSl').textContent = k === 'endfire' || k === 'cardioid' ? 'Cách nhau trước–sau (m)' : 'Khoảng cách giữa sub (m)'; };
$('#saK').onchange = () => { saUI(); $('#saS').value = SA_DEF[$('#saK').value] ?? .7; };
$('#saBtn').onclick = () => { const subs = subArray($('#saK').value, st.room, $('#saM').value, Math.round(num($('#saN').value)) || 4, num($('#saS').value) || 1, num($('#saF').value) || .8); st.sp = st.sp.filter(s => M(s.m).kind !== 'sub').concat(subs); st.sel = st.sp.length - 1; $('#saDel').textContent = 'Delay từng sub (ms): ' + subs.map(s => fmt(s.delay, 2)).join(' · '); spUI(); recompute(); };
$('#band').onchange = () => { st.band = +$('#band').value; recompute(); };
$('#viewSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; st.view = b.dataset.v; $('#viewSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); draw(); save(); });

/* ===== chụp phòng ===== */
const WALLS = ['Tường sân khấu', 'Tường cuối phòng', 'Tường bên trái', 'Tường bên phải'];
let cp = { photos: [null, null, null, null], use: 1 }, cpSlot = 0;
$('#cpF').value = 2;
const cpUI = () => { $('#cpPhotos').innerHTML = WALLS.map((w, i) => `<div class="ph" data-ph="${i}">${cp.photos[i] ? `<img src="${cp.photos[i]}" alt="">` : 'Chụp ảnh<br>hoặc chọn ảnh có sẵn'}<b>${w}</b></div>`).join(''); $('#cpUse').innerHTML = USES.map((u, i) => `<button data-u="${i}" class="${cp.use === i ? 'on' : ''}">${u}</button>`).join(''); };
cpUI();
$('#cpPhotos').onclick = e => { const b = e.target.closest('[data-ph]'); if (!b) return; cpSlot = +b.dataset.ph; $('#cpFile').click(); };
$('#cpUse').onclick = e => { const b = e.target.closest('[data-u]'); if (!b) return; cp.use = +b.dataset.u; cpUI(); };
$('#cpFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { cp.photos[cpSlot] = await shrink(f, 900); cpUI(); } catch (_) { toast('Không lấy được ảnh'); } };
function shrink(file, max) { return new Promise((ok, no) => { const img = new Image(); img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); ok(c.toDataURL('image/jpeg', .72)); }; img.onerror = no; img.src = URL.createObjectURL(file); }); }
$('#cpGo').onclick = () => {
  const L = num($('#cpL').value), W = num($('#cpW').value), H = num($('#cpH').value);
  if (!(L > 0 && W > 0 && H > 0)) return toast('Nhập đủ dài, rộng, cao (mét).');
  if (L < 2 || L > 120 || W < 2 || W > 80 || H < 2 || H > 30) return toast('Số đo chưa hợp lý: dài 2–120 m, rộng 2–80 m, cao 2–30 m.');
  const a = num($('#cpA').value), aud = Number.isFinite(a) && a > 0 ? Math.min(L - 1, a) : +Math.min(L * .3, Math.max(1, L * (cp.use === 0 ? .25 : .15))).toFixed(1), d = new Date();
  const room = { id: Date.now().toString(36), name: $('#cpName').value.trim() || `Phòng ${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, L, W, H, aud, use: cp.use, fin: +$('#cpF').value, photos: cp.photos, created: d.toISOString() };
  rooms.unshift(room); if (!store.set('rooms', rooms)) { room.photos = [null, null, null, null]; store.set('rooms', rooms); toast('Bộ nhớ trình duyệt đầy: đã lưu số đo, không lưu được ảnh.'); }
  openRoom(room); cp = { photos: [null, null, null, null], use: 1 }; cpUI(); $('#cpF').value = 2; window.scrollTo(0, 0); ['cpName', 'cpL', 'cpW', 'cpH', 'cpA'].forEach(i => $('#' + i).value = '');
};
function openRoom(r) { st.roomId = r.id; st.use = r.use; st.room = { L: r.L, W: r.W, H: r.H, aud: r.aud, ear: r.use === 2 ? 1.7 : 1.2, fin: r.fin }; st.sp = recommend(st.room, st.use)[1][2]; st.sel = 0; st.view = '3d'; location.hash = 'mo-phong'; roomUI(); spUI(); recompute(); }
function savedUI() {
  $('#savedList').innerHTML = rooms.length ? rooms.map(r => `<div class="card"><div class="row"><div style="flex:1"><h2 style="margin:0">${esc(r.name)}</h2><div class="note">${fmt(r.L, 1)} × ${fmt(r.W, 1)} × ${fmt(r.H, 1)} m · ${USES[r.use]} · ${new Date(r.created).toLocaleDateString('vi-VN')}</div></div><button class="btn" data-open="${r.id}">Mở</button><button class="btn ghost" data-editr="${r.id}">Sửa</button><button class="btn ghost" data-delr="${r.id}">Xóa</button></div>${r.photos?.some(Boolean) ? `<div class="photos" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-top:10px">${r.photos.map((p, i) => p ? `<div class="ph" style="aspect-ratio:1"><img src="${p}" alt="${WALLS[i]}"></div>` : '').join('')}</div>` : ''}</div>`).join('')
    : '<div class="card"><h2>Chưa có phòng nào</h2><a class="btn org" href="#chup-phong">Chụp phòng đầu tiên</a></div>';
}
$('#savedList').onclick = e => { const o = e.target.closest('[data-open]'); if (o) return openRoom(rooms.find(r => r.id === o.dataset.open));
  // Sửa tên, kích thước khi nhập nhầm số đo
  const ed = e.target.closest('[data-editr]'); if (ed) { const r = rooms.find(x => x.id === ed.dataset.editr); if (!r) return;
    const nm = prompt('Tên phòng', r.name); if (nm === null) return;
    const v = prompt('Dài × rộng × cao (mét), cách nhau bằng dấu x', `${fmt(r.L, 1)} x ${fmt(r.W, 1)} x ${fmt(r.H, 1)}`); if (v === null) return;
    const [L, W, H] = v.split(/[x×*]/i).map(num);
    if (!(L >= 2 && L <= 120 && W >= 2 && W <= 80 && H >= 2 && H <= 30)) return toast('Số đo chưa hợp lý: dài 2–120 m, rộng 2–80 m, cao 2–30 m.');
    Object.assign(r, { name: nm.trim() || r.name, L, W, H, aud: Math.min(r.aud, L - 1) }); store.set('rooms', rooms);
    if (st.roomId === r.id) { st.room = { ...st.room, L, W, H, aud: r.aud }; roomUI(); recompute(); }
    savedUI(); toast('Đã sửa phòng'); return; } const d = e.target.closest('[data-delr]'); if (d && confirm('Xóa phòng này và ảnh của phòng?')) { rooms = rooms.filter(r => r.id !== d.dataset.delr); store.set('rooms', rooms); if (st.roomId === d.dataset.delr) st.roomId = null; savedUI(); } };

/* ===== Lab đo loa ===== */
const lab = { axis: 'h', curves: { h: {}, v: {} }, kind: 'full' };
const ANGLES = [0, 15, 30, 45, 60, 75, 90];
$('#labAng').innerHTML = ANGLES.map(a => `<option value="${a}">${a}°</option>`).join('');
const bandAvg = (f, m, a, b) => { let s = 0, n = 0; f.forEach((x, i) => { if (x >= a && x <= b && m[i] > -150) { s += 10 ** (m[i] / 10); n++; } }); return n ? 10 * log10(s / n) : NaN; };
const coverage = rel => { const pts = rel.filter(p => p[0] >= 0 && Number.isFinite(p[1])).sort((a, b) => a[0] - b[0]); for (let i = 1; i < pts.length; i++) { const [a0, d0] = pts[i - 1], [a1, d1] = pts[i]; if (d1 <= -6 && d0 > -6) return 2 * (a0 + (a1 - a0) * (-6 - d0) / (d1 - d0)); } return null; };
const lowCut = (f, m) => { const ref = bandAvg(f, m, 200, 2000); if (!Number.isFinite(ref)) return null; let s = -1; for (let i = f.length - 1; i >= 0; i--) if (f[i] <= 200) { s = i; break; } if (s < 0) return null; for (let i = s; i >= 0; i--) if (m[i] < ref - 3) return f[i]; return f[0]; };
function labUI() {
  const T = E.TF, c = lab.curves[lab.axis], f = T.freqs, ref = c[0] ? bandAvg(f, c[0], 1000, 4000) : NaN;
  const rel = Object.entries(c).map(([a, m]) => [+a, bandAvg(f, m, 1000, 4000) - ref]);
  $('#labCurves').innerHTML = Object.keys(c).length ? `<table class="t"><tr><th>Góc</th><th>Mức 1–4 kHz so với 0°</th></tr>${rel.sort((a, b) => a[0] - b[0]).map(([a, d]) => `<tr><td>${a}°</td><td>${Number.isFinite(d) ? fmt(d, 1) + ' dB' : '—'}</td></tr>`).join('')}</table>` : '<p class="note">Chưa ghi góc nào.</p>';
  const cov = Number.isFinite(ref) ? coverage(rel) : null; if (cov) $(lab.axis === 'h' ? '#labH' : '#labVv').value = Math.round(cov);
  if (lab.curves.h[0] || lab.curves.v[0]) { const lc = lowCut(f, lab.curves.h[0] || lab.curves.v[0]); if (lc && !$('#labLow').value) $('#labLow').value = Math.round(lc); }
  $('#labRec').textContent = `Ghi góc ${$('#labAng').value}°`;
  $('#labCalNote').textContent = E.cal == null ? 'Cần hiệu chuẩn mic (CAVS Tool → Hiệu chuẩn) mới đo được độ nhạy.' : `Mic đã hiệu chuẩn (bù ${fmt(E.cal, 1)} dB).`;
  $('#labList').innerHTML = LAB.length ? LAB.map(p => `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)"><div style="flex:1"><b>${esc(p.name)} (Lab)</b><div class="note">${Math.round(p.h)}° × ${Math.round(p.v)}° · từ ${Math.round(p.lowHz)} Hz · max ${Math.round(p.maxSpl)} dB${p.sens ? ` · ${fmt(p.sens, 1)} dB/W/m` : ''}</div></div><button class="btn ghost" data-el="${p.id}">Sửa</button><button class="btn ghost" data-dl="${p.id}">Xóa</button></div>`).join('') : '<p class="note">Chưa có loa nào.</p>';
}
const labStatus = () => { const T = E.TF; $('#labRun').textContent = T.running ? 'Dừng đo' : 'Bắt đầu đo'; $('#labSt').textContent = T.running ? `Đang đo: ${Math.min(T.frames, T.averages)}/${T.averages} lần trung bình` : T.frames ? 'Đã dừng' : 'Bấm Bắt đầu đo (phát pink noise ra loa qua jack / sound card).'; };
$('#labRun').onclick = async () => { if (E.TF.running) E.tfStop(); else { const err = await E.tfStart(); if (err) toast(err); } labStatus(); };
E.onTF = labStatus;
$('#labAxis').onclick = e => { const b = e.target.closest('[data-ax]'); if (!b) return; lab.axis = b.dataset.ax; $('#labAxis').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); labUI(); };
$('#labAng').onchange = labUI;
$('#labRec').onclick = () => { const T = E.TF; if (T.frames < T.averages) return toast('Chờ đo ổn định (đủ số lần trung bình) rồi mới ghi.'); const [m] = E.tfPower(); lab.curves[lab.axis][+$('#labAng').value] = Array.from(m); const i = ANGLES.indexOf(+$('#labAng').value); if (i < ANGLES.length - 1) $('#labAng').value = ANGLES[i + 1]; labUI(); };
$('#labSens').onclick = () => { if (E.cal == null) return toast('Cần hiệu chuẩn mic trước'); const v = num($('#labV').value), r = num($('#labR').value), d = num($('#labD').value); if (!(v > 0 && r > 0 && d > 0) || !Number.isFinite(E.levelNow)) return toast('Bắt đầu đo và nhập đủ điện áp, trở kháng, khoảng cách'); lab.sens = E.levelNow + 20 * log10(d) - 10 * log10(v * v / r); $('#labSensOut').textContent = fmt(lab.sens, 1) + ' dB/1W/1m'; };
$('#labKind').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; lab.kind = b.dataset.k; $('#labKind').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
$('#labSave').onclick = () => { const nm = $('#labName').value.trim(), h = num($('#labH').value), v = num($('#labVv').value), low = num($('#labLow').value), mx = num($('#labMax').value);
  if (!nm || !Number.isFinite(mx) || !Number.isFinite(low) || (lab.kind !== 'sub' && (!Number.isFinite(h) || !Number.isFinite(v)))) return toast('Điền đủ: tên, SPL tối đa, tần số thấp; loa full/line cần góc phủ ngang và dọc.');
  const same = LAB.find(p => p.name.toLowerCase() === nm.toLowerCase() && p.id !== lab.editId);
  if (same && !confirm(`Đã có "${same.name} (Lab)". Ghi đè bằng số liệu mới?`)) return;
  LAB = LAB.filter(p => p !== same && p.id !== lab.editId); lab.editId = null; $('#labSave').textContent = 'Lưu hồ sơ loa';
  LAB.push({ id: Date.now().toString(36), name: nm, kind: lab.kind, maxSpl: mx, h: lab.kind === 'sub' ? 360 : Math.max(5, Math.min(360, h)), v: lab.kind === 'sub' ? 360 : Math.max(5, Math.min(360, v)), lowHz: Math.max(15, Math.min(500, low)), sens: lab.sens ?? null, at: new Date().toISOString() });
  store.set('lab', LAB); refreshModels(); modelOptions(); spUI(); labUI(); toast(`Đã lưu "${nm} (Lab)". Chọn được trong danh sách loa của Mô phỏng.`); };
$('#labList').onclick = e => {
  const ed = e.target.closest('[data-el]'); if (ed) { const p = LAB.find(x => x.id === ed.dataset.el); if (!p) return;
    lab.editId = p.id; lab.kind = p.kind; lab.sens = p.sens ?? undefined;
    $('#labName').value = p.name; $('#labMax').value = Math.round(p.maxSpl); $('#labLow').value = Math.round(p.lowHz);
    $('#labH').value = p.kind === 'sub' ? '' : Math.round(p.h); $('#labVv').value = p.kind === 'sub' ? '' : Math.round(p.v);
    $('#labKind').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.k === p.kind));
    $('#labSensOut').textContent = p.sens ? fmt(p.sens, 1) + ' dB/1W/1m' : ''; $('#labSave').textContent = 'Lưu sửa hồ sơ loa';
    $('#labName').scrollIntoView({ behavior: 'smooth', block: 'center' }); toast(`Đang sửa "${p.name}". Sửa số liệu rồi bấm Lưu sửa.`); return; }
  const b = e.target.closest('[data-dl]'); if (!b) return; const p = LAB.find(x => x.id === b.dataset.dl); if (!p || !confirm(`Xóa hồ sơ "${p.name} (Lab)"? Không khôi phục được, phải đo lại.`)) return; if (lab.editId === p.id) { lab.editId = null; $('#labSave').textContent = 'Lưu hồ sơ loa'; } LAB = LAB.filter(p => p.id !== b.dataset.dl); store.set('lab', LAB); refreshModels(); modelOptions(); labUI(); };
// mức âm cho phép đo độ nhạy (trọng số Z, cập nhật mỗi khung khi đang đo)
let labRaf = 0; const labLoop = () => { labRaf = requestAnimationFrame(labLoop); if (E.running && E.an && location.hash === '#lab') { const e = E.frame('Z'); E.levelNow = 10 * log10(Math.max(e, 1e-14)) + 3.01 + (E.cal ?? 0); } }; labLoop();

/* ===== điều hướng ===== */
function route() { let h = location.hash.slice(1); if (!['mo-phong', 'chup-phong', 'phong-da-luu', 'lab'].includes(h)) h = 'mo-phong';
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.id === 'p-' + h)); document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.p === h));
  if (h === 'phong-da-luu') savedUI(); if (h === 'lab') labUI(); if (h === 'mo-phong') setTimeout(() => { R3?.size(); draw(); }, 30); if (h !== 'lab' && E.TF.running) { E.tfStop(); labStatus(); } }
addEventListener('hashchange', route);
R3 = init3d(); if (!R3) st.view = '2d';
$('#viewSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === st.view));
$('#areaSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', (x.dataset.a === 'all') === st.whole));
$('#band').value = st.band; roomUI(); spUI(); saUI(); route(); recompute();
}
