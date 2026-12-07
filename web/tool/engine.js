/* CAVS Tool – bản web: phần âm thanh và xử lý số (cùng thuật toán với app Android). */
'use strict';
const E = window.E = {};
{
/* ---------- FFT radix-2 (tại chỗ) ---------- */
E.fft = (re, im, inverse) => {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (inverse ? 2 : -2) * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const a = i + k, b = a + len / 2; const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
};
E.nextPow2 = x => { let n = 1; while (n < x) n <<= 1; return n; };
const db10 = p => p > 1e-20 ? 10 * Math.log10(p) : -160;
E.db10 = db10;

/* ---------- trọng số A / C ---------- */
E.wA = f => { const f2 = f * f; const r = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2)); return 20 * Math.log10(r) + 2.0; };
E.wC = f => { const f2 = f * f; const r = (12194 ** 2 * f2) / ((f2 + 20.6 ** 2) * (f2 + 12194 ** 2)); return 20 * Math.log10(r) + 0.06; };

/* ---------- đường chuẩn RTA ---------- */
E.TARGETS = [['off', 'Tắt'], ['flat', 'Phẳng'], ['karaoke', 'Karaoke GĐ'], ['event', 'Sự kiện'], ['speech', 'Hội trường']];
E.target = (name, f) => {
  const shelf = (g, c) => g / (1 + (f / c) ** 2), tilt = t => t * Math.min(1, Math.max(0, Math.log10(f / 2000)));
  return { karaoke: shelf(5, 90) + tilt(-3), event: shelf(8, 100) + tilt(-4), speech: shelf(2, 120) + tilt(-2) }[name] || 0;
};
E.AVG = [['off', 'Tắt', 1], ['fast', 'Nhanh', .5], ['medium', 'Vừa', .2], ['slow', 'Chậm', .07]];

/* ---------- lưu trữ ---------- */
E.store = {
  get(k, d) { try { const v = localStorage.getItem('cavs-tool-' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem('cavs-tool-' + k, JSON.stringify(v)); } catch (_) {} },
};

/* ---------- hiệu chuẩn mic ---------- */
E.cal = E.store.get('cal', null); // dB cộng vào dBFS
E.calCurve = E.store.get('calCurve', []); // [[Hz, dB sai lệch]] từ file .cal
E.micDev = f => {
  const c = E.calCurve; if (!c.length) return 0;
  if (f <= c[0][0]) return c[0][1]; if (f >= c[c.length - 1][0]) return c[c.length - 1][1];
  let i = 1; while (c[i][0] < f) i++;
  const [f0, d0] = c[i - 1], [f1, d1] = c[i], t = (Math.log(f) - Math.log(f0)) / (Math.log(f1) - Math.log(f0));
  return d0 + t * (d1 - d0);
};
E.parseCal = text => {
  const out = []; let sens = null;
  for (const line of text.split(/\r?\n/)) {
    const s = line.trim(); if (!s) continue;
    const m = /sens(?:itivity)?\s*(?:factor)?\s*[=:]?\s*(-?[\d.]+)/i.exec(s); if (m && !/^\d/.test(s)) { sens = +m[1]; continue; }
    const p = s.replace(/[,;\t]+/g, ' ').split(/\s+/).map(Number);
    if (p.length >= 2 && p[0] > 0 && Number.isFinite(p[1])) out.push([p[0], p[1]]);
  }
  out.sort((a, b) => a[0] - b[0]); return { curve: out, sens };
};

/* ---------- âm thanh ---------- */
E.ac = null; E.an = null; E.running = false; E.listeners = new Set(); E.fs = 48000;
let stream = null, src = null, proc = null, demo = null;
E.ensure = async () => { if (!E.ac) { E.ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); E.fs = E.ac.sampleRate; } if (E.ac.state === 'suspended') await E.ac.resume(); };
E.start = async () => {
  await E.ensure(); const ac = E.ac;
  if (/[?&]demo\b/.test(location.search)) {
    const n = ac.createBufferSource(); n.buffer = E.noiseBuffer('pink'); n.loop = true; const o = ac.createOscillator(); o.frequency.value = 2500; const og = ac.createGain(); og.gain.value = 0.15;
    src = ac.createGain(); const ng = ac.createGain(); ng.gain.value = 0.3; n.connect(ng).connect(src); o.connect(og).connect(src); n.start(); o.start(); demo = [n, o]; demo.noise = ng;
  } else {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Trình duyệt không hỗ trợ micro');
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    src = ac.createMediaStreamSource(stream);
  }
  E.an = ac.createAnalyser(); E.an.fftSize = 16384; E.an.smoothingTimeConstant = 0; E.an.minDecibels = -160; E.an.maxDecibels = 0;
  src.connect(E.an);
  proc = ac.createScriptProcessor(4096, 1, 1);
  proc.onaudioprocess = e => { const b = e.inputBuffer.getChannelData(0); if (E.listeners.size) { const c = new Float32Array(b); for (const l of E.listeners) l(c); } };
  const mute = ac.createGain(); mute.gain.value = 0; src.connect(proc); proc.connect(mute).connect(ac.destination);
  E.fbin = new Float32Array(E.an.frequencyBinCount); E.td = new Float32Array(E.an.fftSize);
  E.running = true; E.onState?.();
};
E.stop = () => { E.running = false; stream?.getTracks().forEach(t => t.stop()); stream = null; demo?.forEach(x => x.stop()); demo = null; try { proc?.disconnect(); src?.disconnect(); } catch (_) {} E.onState?.(); };
E.toggle = async () => { try { E.running ? E.stop() : await E.start(); return null; } catch (e) { return 'Không mở được micro: ' + (e.message || e) + '. Cho phép trình duyệt dùng micro rồi thử lại.'; } };

/* ---------- phát tín hiệu ---------- */
E.noiseBuffer = type => {
  const ac = E.ac, n = ac.sampleRate * 4, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  if (type === 'white') for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  else { let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852; b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362) * .11; b6 = w * .115926; } }
  let m = 0; for (let i = 0; i < n; i++) m += d[i] * d[i]; const r = Math.sqrt(m / n); for (let i = 0; i < n; i++) d[i] = Math.max(-1, Math.min(1, d[i] / r * 0.25));
  return b;
};
let player = null;
E.playing = () => !!player;
E.stopPlay = () => { if (player) { try { player.node.stop(); } catch (_) {} player = null; } E.onPlay?.(); };
/** Phát mẫu Float32Array (lặp nếu loop). level = hệ số biên độ. */
E.playSamples = async (samples, loop, level = 1) => {
  await E.ensure(); E.stopPlay();
  const ac = E.ac, b = ac.createBuffer(1, samples.length, ac.sampleRate); b.copyToChannel(samples, 0);
  const node = ac.createBufferSource(); node.buffer = b; node.loop = !!loop; const g = ac.createGain(); g.gain.value = level;
  node.connect(g).connect(ac.destination); node.onended = () => { if (player?.node === node) { player = null; E.onPlay?.(); } }; node.start(); player = { node, gain: g }; E.onPlay?.();
  if (demo && src) { demo.noise.gain.value = 0.02; node.addEventListener('ended', () => { if (demo) demo.noise.gain.value = 0.3; }); const dl = ac.createDelay(1); dl.delayTime.value = 0.0042; const lp = ac.createBiquadFilter(); lp.type = 'peaking'; lp.frequency.value = 160; lp.gain.value = 6; lp.Q.value = 1.2; g.connect(dl).connect(lp).connect(src); } // bản thử: giả lập phòng
};
E.playSignal = async (sig, opt) => {
  await E.ensure(); E.stopPlay();
  const ac = E.ac, g = ac.createGain(); let node;
  if (sig === 'pink' || sig === 'white') { node = ac.createBufferSource(); node.buffer = E.noiseBuffer(sig); node.loop = true; g.gain.value = 10 ** ((opt.level + 12) / 20); }
  else { node = ac.createOscillator(); node.type = 'sine'; g.gain.value = 10 ** ((opt.level + 3) / 20);
    if (sig === 'sine') node.frequency.value = opt.freq;
    else { node.frequency.setValueAtTime(20, ac.currentTime); node.frequency.exponentialRampToValueAtTime(20000, ac.currentTime + opt.dur); node.stop(ac.currentTime + opt.dur); } }
  node.connect(g).connect(ac.destination); node.onended = () => { if (player?.node === node) { player = null; E.onPlay?.(); } }; node.start(); player = { node, gain: g, sig }; E.onPlay?.();
};
E.setLevel = (lv, sig) => { if (player) player.gain.gain.setTargetAtTime(10 ** ((lv + (sig === 'pink' || sig === 'white' ? 12 : 3)) / 20), E.ac.currentTime, .03); };
E.setFreq = f => { if (player && player.sig === 'sine') player.node.frequency.setTargetAtTime(f, E.ac.currentTime, .02); };

/* ---------- mức âm & dải ---------- */
E.weightTables = () => {
  if (E._wt && E._wt.n === E.fbin.length) return E._wt;
  const hz = E.fs / E.an.fftSize, A = new Float32Array(E.fbin.length), Cw = new Float32Array(E.fbin.length);
  for (let i = 1; i < A.length; i++) { const f = i * hz; A[i] = 10 ** (E.wA(f) / 10); Cw[i] = 10 ** (E.wC(f) / 10); }
  return E._wt = { n: E.fbin.length, A, C: Cw };
};
/** Đọc 1 khung: trả mức tức thời (dBFS, theo trọng số) và cập nhật fbin. */
E.frame = weight => {
  E.an.getFloatTimeDomainData(E.td); E.an.getFloatFrequencyData(E.fbin);
  let ms = 0; for (let i = 0; i < E.td.length; i++) ms += E.td[i] * E.td[i]; ms /= E.td.length;
  if (weight === 'Z') return ms;
  const W = E.weightTables()[weight]; let pz = 0, pw = 0;
  for (let i = 1; i < E.fbin.length; i++) { const p = 10 ** (E.fbin[i] / 10); pz += p; pw += p * W[i]; }
  return pz > 0 ? ms * pw / pz : ms;
};
E.bandsFor = perOct => { const out = []; const n0 = Math.ceil(perOct * Math.log2(20 / 1000)), n1 = Math.floor(perOct * Math.log2(20000 / 1000)); for (let i = n0; i <= n1; i++) out.push(1000 * 2 ** (i / perOct)); return out; };
/** Công suất theo dải (đã trừ sai lệch mic). */
E.bandPower = bands => {
  const hz = E.fs / E.an.fftSize, per = Math.log2(bands[1] / bands[0]), half = 2 ** (per / 2);
  return bands.map(fc => { let p = 0; const k0 = Math.max(1, Math.floor(fc / half / hz)), k1 = Math.min(E.fbin.length - 1, Math.ceil(fc * half / hz)); for (let k = k0; k <= k1; k++) p += 10 ** (E.fbin[k] / 10); return p * 10 ** (-E.micDev(fc) / 10); });
};
E.ISO31 = [20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000];
E.nearestIso = f => E.ISO31.reduce((a, b) => Math.abs(Math.log(b / f)) < Math.abs(Math.log(a / f)) ? b : a);

/* ---------- đo đáp tuyến (pink noise tuần hoàn) ---------- */
const TN = 16384, PTS = 240;
E.TF = { n: TN, freqs: Array.from({ length: PTS }, (_, i) => 20 * 1000 ** (i / (PTS - 1))), mag: new Float64Array(PTS).fill(-200), phase: new Float64Array(PTS), coh: new Float64Array(PTS), frames: 0, averages: 8, smoothing: 6, delayMs: 0, found: null, running: false, slots: [null, null, null, null], run: 0 };
let ref = null, xx = null, gxyR, gxyI, gyy, buf, fill = 0, skip = 0;
function makeRef() {
  if (ref && ref.fs === E.fs) return;
  const n = TN, re = new Float64Array(n), im = new Float64Array(n); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const k0 = Math.ceil(20 * n / E.fs), k1 = Math.min(n / 2 - 1, Math.floor(20000 * n / E.fs));
  for (let k = k0; k <= k1; k++) { const mag = 1 / Math.sqrt(k), ph = rnd() * 2 * Math.PI; re[k] = mag * Math.cos(ph); im[k] = mag * Math.sin(ph); re[n - k] = re[k]; im[n - k] = -im[k]; }
  E.fft(re, im, true); let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(re[i]));
  const s = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = re[i] / m * 0.9;
  const sr = new Float64Array(n), si = new Float64Array(n); for (let i = 0; i < n; i++) sr[i] = s[i]; E.fft(sr, si);
  ref = { fs: E.fs, samples: s, re: sr, im: si }; xx = new Float64Array(n / 2 + 1); let mx = 0; for (let k = 0; k <= n / 2; k++) { xx[k] = sr[k] * sr[k] + si[k] * si[k]; mx = Math.max(mx, xx[k]); }
  for (let k = 0; k <= n / 2; k++) if (k < k0 || k > k1 || xx[k] < mx * 1e-6) xx[k] = 0; // ngoài dải 20 Hz–20 kHz: bỏ (tránh chia cho số rất nhỏ)
}
const tfRaw = b => {
  let i = 0; while (i < b.length) { const take = Math.min(TN - fill, b.length - i); buf.set(b.subarray(i, i + take), fill); fill += take; i += take; if (fill === TN) { fill = 0; if (skip > 0) skip--; else tfFrame(); } }
};
function tfFrame() {
  const T = E.TF, re = Float64Array.from(buf), im = new Float64Array(TN); E.fft(re, im);
  T.frames++; const a = 1 / Math.min(T.frames, T.averages);
  for (let k = 0; k <= TN / 2; k++) { const yr = re[k], yi = im[k], xr = ref.re[k], xi = ref.im[k]; const cr = yr * xr + yi * xi, ci = yi * xr - yr * xi; gxyR[k] += a * (cr - gxyR[k]); gxyI[k] += a * (ci - gxyI[k]); gyy[k] += a * (yr * yr + yi * yi - gyy[k]); }
  E.tfCompute(); E.onTF?.();
}
E.tfStart = async () => {
  if (!E.running) { const err = await E.toggle(); if (err) return err; }
  makeRef(); const T = E.TF; T.run++; T.frames = 0; fill = 0; skip = 2; gxyR = new Float64Array(TN / 2 + 1); gxyI = new Float64Array(TN / 2 + 1); gyy = new Float64Array(TN / 2 + 1); buf = new Float32Array(TN);
  E.listeners.add(tfRaw); T.running = true; await E.playSamples(ref.samples, true, 1); return null;
};
/** Dùng cho kiểm thử: khởi tạo và nạp tín hiệu thu mà không cần âm thanh thật. */
E._tfTest = { init() { makeRef(); const T = E.TF; T.frames = 0; fill = 0; skip = 0; gxyR = new Float64Array(TN / 2 + 1); gxyI = new Float64Array(TN / 2 + 1); gyy = new Float64Array(TN / 2 + 1); buf = new Float32Array(TN); return ref.samples; }, feed: b => tfRaw(b), dbg: () => ({ gxyR, gxyI, xx, ref }) };
E.tfStop = () => { E.listeners.delete(tfRaw); E.TF.running = false; E.stopPlay(); };
E.tfCompute = () => {
  const T = E.TF; if (!T.frames) return; const df = E.fs / TN, half = 2 ** (1 / (2 * T.smoothing)), tau = T.delayMs / 1000;
  for (let p = 0; p < PTS; p++) {
    const f = T.freqs[p], k0 = Math.max(1, Math.floor(f / half / df)), k1 = Math.min(TN / 2 - 1, Math.max(k0, Math.ceil(f * half / df)));
    let hr = 0, hi = 0, cs = 0;
    for (let k = k0; k <= k1; k++) { if (xx[k] <= 0) continue; const r = gxyR[k] / xx[k], i = gxyI[k] / xx[k], w = 2 * Math.PI * k * df * tau, c = Math.cos(w), s = Math.sin(w); hr += r * c - i * s; hi += r * s + i * c; if (gyy[k] > 0) cs += (gxyR[k] ** 2 + gxyI[k] ** 2) / (xx[k] * gyy[k]); }
    const cnt = k1 - k0 + 1; hr /= cnt; hi /= cnt; const m2 = hr * hr + hi * hi;
    T.mag[p] = m2 > 1e-30 ? 10 * Math.log10(m2) - E.micDev(f) : -200; T.phase[p] = Math.atan2(hi, hr) * 180 / Math.PI; T.coh[p] = Math.min(1, Math.max(0, cs / cnt));
  }
};
E.tfFindDelay = () => {
  const T = E.TF; if (!T.frames) return null; const n = TN, re = new Float64Array(n), im = new Float64Array(n);
  // H·coherence: bỏ bớt các vạch nhiễu (vạch tham chiếu yếu) để đỉnh đáp ứng xung rõ hơn
  for (let k = 1; k < n / 2; k++) { if (xx[k] <= 0 || gyy[k] <= 0) continue; const coh = (gxyR[k] ** 2 + gxyI[k] ** 2) / (xx[k] * gyy[k]); re[k] = gxyR[k] / xx[k] * coh; im[k] = gxyI[k] / xx[k] * coh; re[n - k] = re[k]; im[n - k] = -im[k]; }
  E.fft(re, im, true); let best = 0; for (let i = 1; i < n; i++) if (Math.abs(re[i]) > Math.abs(re[best])) best = i;
  T.found = (best > n / 2 ? best - n : best) / E.fs * 1000; T.delayMs = T.found; E.tfCompute(); return T.found;
};
/** Biên độ theo dải 1/24 octave, không phụ thuộc trễ (cho Auto EQ). */
E.tfPower = () => {
  const T = E.TF, out = new Float64Array(PTS).fill(-200), c = new Float64Array(PTS); if (!T.frames) return [out, c];
  const df = E.fs / TN, half = 2 ** (1 / 48);
  for (let p = 0; p < PTS; p++) { const f = T.freqs[p], k0 = Math.max(1, Math.floor(f / half / df)), k1 = Math.min(TN / 2 - 1, Math.max(k0, Math.ceil(f * half / df))); let m2 = 0, cs = 0, cnt = 0;
    for (let k = k0; k <= k1; k++) { if (xx[k] <= 0) continue; const g2 = gxyR[k] ** 2 + gxyI[k] ** 2; m2 += g2 / (xx[k] * xx[k]); if (gyy[k] > 0) cs += g2 / (xx[k] * gyy[k]); cnt++; }
    if (!cnt) continue; const v = m2 / cnt; out[p] = v > 1e-30 ? 10 * Math.log10(v) - E.micDev(f) : -200; c[p] = Math.min(1, Math.max(0, cs / cnt)); }
  return [out, c];
};

/* ---------- Auto EQ ---------- */
const FS = 48000, log2 = Math.log2;
E.peakingDb = (f, f0, gain, q) => {
  if (Math.abs(gain) < 1e-6) return 0; const a = 10 ** (gain / 40), w0 = 2 * Math.PI * f0 / FS, al = Math.sin(w0) / (2 * q), c = Math.cos(w0);
  const b0 = 1 + al * a, b1 = -2 * c, b2 = 1 - al * a, a0 = 1 + al / a, a1 = -2 * c, a2 = 1 - al / a, w = 2 * Math.PI * f / FS;
  const c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  const nr = b0 + b1 * c1 + b2 * c2, ni = -(b1 * s1 + b2 * s2), dr = a0 + a1 * c1 + a2 * c2, di = -(a1 * s1 + a2 * s2);
  return 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di));
};
const smoothLog = (f, y, oct) => { const lf = f.map(log2); return y.map((_, i) => { let s = 0, n = 0; for (let j = 0; j < y.length; j++) if (Math.abs(lf[j] - lf[i]) <= oct / 2) { s += y[j]; n++; } return n ? s / n : y[i]; }); };
const interpLog = (f, y, x) => { if (x <= f[0]) return y[0]; if (x >= f[f.length - 1]) return y[y.length - 1]; let lo = 0, hi = f.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (f[m] <= x) lo = m; else hi = m; } const t = (Math.log(x) - Math.log(f[lo])) / (Math.log(f[hi]) - Math.log(f[lo])); return y[lo] + t * (y[hi] - y[lo]); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
E.GEQ_LABELS = ['20', '25', '31,5', '40', '50', '63', '80', '100', '125', '160', '200', '250', '315', '400', '500', '630', '800', '1k', '1,25k', '1,6k', '2k', '2,5k', '3,15k', '4k', '5k', '6,3k', '8k', '10k', '12,5k', '16k', '20k'];
E.EQ_MODES = [['peq5', 'PEQ 5 band', 5], ['peq8', 'PEQ 8 band', 8], ['peq10', 'PEQ 10 band', 10], ['geq31', 'GEQ 31 băng', 31]];
E.designEq = ({ f, m, coh, target, mode, lo = 40, hi = 16000, maxBoost = 6, maxCut = 12 }) => {
  f = Array.from(f); const n = f.length, isGeq = mode === 'geq31', bandCount = E.EQ_MODES.find(x => x[0] === mode)[2];
  let valid = f.map((x, i) => x >= lo && x <= hi && coh[i] >= 0.5 && m[i] > -150);
  const s = smoothLog(f, f.map((_, i) => m[i] > -150 ? m[i] : -150), isGeq ? 1 / 3 : 1 / 6), t = f.map(target);
  let sum = 0, cnt = 0; for (let i = 0; i < n; i++) if (valid[i] && f[i] >= 200 && f[i] <= 4000) { sum += s[i] - t[i]; cnt++; }
  if (!cnt) return { bands: [], eq: new Array(n).fill(0), measured: s, rmsBefore: 0, rmsAfter: 0, lo, hi, offset: 0, target: t };
  const off = sum / cnt, e = f.map((_, i) => s[i] - t[i] - off);
  const w = smoothLog(f, f.map((_, i) => valid[i] ? e[i] : 0), 0.5);
  let i0 = f.findIndex(x => x >= 200), i1 = f.findIndex(x => x >= 4000); if (i0 < 0) i0 = 0; if (i1 < 0) i1 = n - 1;
  let k = i0; while (k > 0 && (!valid[k - 1] || w[k - 1] > -6)) k--; if (k > 0) lo = Math.max(lo, f[k] * 2 ** (1 / 6));
  k = i1; while (k < n - 1 && (!valid[k + 1] || w[k + 1] > -6)) k++; if (k < n - 1) hi = Math.min(hi, f[k] / 2 ** (1 / 6));
  valid = valid.map((v, i) => v && f[i] >= lo && f[i] <= hi);
  const wide = smoothLog(f, f.map((_, i) => valid[i] ? e[i] : 0), 1);
  const d = new Array(n).fill(0), llo = log2(lo), lhi = log2(hi);
  for (let i = 0; i < n; i++) { if (!valid[i]) continue; let v = -e[i]; if (v > 0) v = Math.min(v, Math.max(-wide[i], 0)); v = clamp(v, -maxCut, maxBoost); const lf = log2(f[i]);
    v *= v > 0 ? clamp(Math.min((lf - llo) / 1, (lhi - lf) / 0.5), 0, 1) : clamp(Math.min(lf - llo, lhi - lf) / (1 / 3), 0, 1); d[i] = v; }
  const total = (bs, at) => at.map(x => bs.reduce((a, b) => a + E.peakingDb(x, b.f, b.gain, b.q), 0));
  let bands = [];
  if (isGeq) {
    const fc = Array.from({ length: 31 }, (_, j) => 1000 * 10 ** ((j - 17) / 10)), inR = fc.map(x => x >= lo && x <= hi), want = fc.map((x, j) => inR[j] ? interpLog(f, d, x) : 0), g = [...want];
    for (let it = 0; it < 40; it++) { const h = total(fc.map((x, j) => ({ f: x, gain: g[j], q: 4.32 })), fc); for (let j = 0; j < 31; j++) g[j] = inR[j] ? clamp(g[j] + 0.6 * (want[j] - h[j]), -maxCut, maxBoost) : 0; }
    bands = fc.map((x, j) => ({ f: x, gain: Math.round(g[j] * 2) / 2, q: 4.3, label: E.GEQ_LABELS[j] }));
  } else {
    let r = [...d];
    for (let b = 0; b < bandCount; b++) {
      let best = -1, bv = 0; for (let i = 0; i < n; i++) { const v = Math.abs(r[i]) * (r[i] < 0 ? 1 : 0.7); if (v > bv) { bv = v; best = i; } }
      if (best < 0 || Math.abs(r[best]) < 1) break;
      const g0 = r[best], f0 = f[best], half = g0 / 2; let j = best, l = best;
      while (j > 0 && Math.sign(r[j]) === Math.sign(g0) && Math.abs(r[j]) > Math.abs(half)) j--;
      while (l < n - 1 && Math.sign(r[l]) === Math.sign(g0) && Math.abs(r[l]) > Math.abs(half)) l++;
      const bw = Math.max(log2(f[l] / f[j]), 1 / 12), p = 2 ** bw, q = clamp(Math.sqrt(p) / (p - 1), 0.7, g0 < 0 ? 8 : 2);
      const same = bands.find(x => Math.abs(log2(x.f / f0)) < 1 / 6 && Math.sign(x.gain) === Math.sign(g0));
      if (same) { same.gain = clamp(same.gain + g0, -maxCut, maxBoost); same.q = Math.min(same.q, q); } else bands.push({ f: f0, gain: g0, q });
      const h = total(bands, f); r = d.map((v, i) => v - h[i]);
    }
    for (let it = 0; it < 30; it++) { const h = total(bands, f), res = d.map((v, i) => v - h[i]); for (const b of bands) b.gain = clamp(b.gain + 0.5 * interpLog(f, res, b.f), -maxCut, maxBoost); }
    bands = bands.filter(b => !(Math.abs(b.gain) < 0.75 || (b.q > 4 && Math.abs(b.gain) < 1.5)));
    for (const b of bands) { b.f = b.f < 1000 ? Math.round(b.f) : Math.round(b.f / 10) * 10; b.gain = Math.round(b.gain * 2) / 2; b.q = Math.round(b.q * 10) / 10; }
    bands.sort((a, b) => a.f - b.f);
  }
  const h = total(bands, f); let sb = 0, sa = 0, nv = 0;
  for (let i = 0; i < n; i++) if (valid[i]) { sb += e[i] ** 2; sa += (e[i] + h[i]) ** 2; nv++; }
  return { bands, eq: h, measured: s, target: t, rmsBefore: nv ? Math.sqrt(sb / nv) : 0, rmsAfter: nv ? Math.sqrt(sa / nv) : 0, lo, hi, offset: off };
};

/* ---------- RT60 (vỗ tay) ---------- */
E.RT_BANDS = [125, 250, 500, 1000, 2000, 4000];
E.rt60Arm = (onDone, onState) => {
  const fs = E.fs; let pre = [], cap = null, capFill = 0, noise = 1e-6;
  const raw = b => {
    if (cap) { const take = Math.min(b.length, cap.length - capFill); cap.set(b.subarray(0, take), capFill); capFill += take; if (capFill >= cap.length) { E.listeners.delete(raw); onState('analyzing'); setTimeout(() => onDone(analyze(cap)), 30); } return; }
    let ms = 0; for (const v of b) ms += v * v; ms /= b.length;
    if (ms > noise * 316 && ms > 1e-4) { cap = new Float32Array(Math.round(fs * 3)); const head = pre.slice(Math.max(0, pre.length - Math.round(fs * .02))); cap.set(head, 0); capFill = head.length; const take = Math.min(b.length, cap.length - capFill); cap.set(b.subarray(0, take), capFill); capFill += take; onState('capturing'); }
    else { noise = noise === 1e-6 ? ms : noise * .9 + ms * .1; for (const v of b) pre.push(v); const keep = Math.round(fs * .05); if (pre.length > keep) pre = pre.slice(pre.length - keep); }
  };
  E.listeners.add(raw); return () => E.listeners.delete(raw);
  function analyze(x) {
    const n = E.nextPow2(x.length), re = new Float64Array(n), im = new Float64Array(n); re.set(x); E.fft(re, im); const df = fs / n;
    const bandSig = (lo, hi) => { const r = new Float64Array(n), i = new Float64Array(n), k0 = Math.max(1, Math.ceil(lo / df)), k1 = Math.min(n / 2 - 1, Math.floor(hi / df)); for (let k = k0; k <= k1; k++) { r[k] = re[k]; i[k] = im[k]; r[n - k] = re[n - k]; i[n - k] = im[n - k]; } E.fft(r, i, true); return r.subarray(0, x.length); };
    let lastMethod = null, curve = null;
    const rtOf = (s, keep) => {
      lastMethod = null; let pk = 0; for (let i = 0; i < s.length; i++) if (Math.abs(s[i]) > Math.abs(s[pk])) pk = i;
      const e = new Float64Array(s.length - pk); for (let i = 0; i < e.length; i++) e[i] = s[pk + i] ** 2;
      const tail = Math.round(e.length * .15); let nz = 0; for (let i = e.length - tail; i < e.length; i++) nz += e[i]; nz /= Math.max(1, tail);
      const win = Math.round(fs * .01); let cut = e.length - tail, acc = 0;
      for (let i = 0; i < e.length - tail; i++) { acc += e[i]; if (i >= win) acc -= e[i - win]; if (i > win && acc / win < nz * 2) { cut = i; break; } }
      const sch = new Float64Array(cut); let sum = 0; for (let i = cut - 1; i >= 0; i--) { sum += Math.max(0, e[i] - nz); sch[i] = sum; }
      if (!sch.length || sch[0] <= 0) return null;
      const dbs = new Float64Array(cut); for (let i = 0; i < cut; i++) dbs[i] = sch[i] > 0 ? 10 * Math.log10(sch[i] / sch[0]) : -100;
      if (keep) { const st = Math.round(fs * .005); curve = []; for (let i = 0; i < cut; i += st) curve.push(dbs[i]); }
      const fit = (top, bot) => { const xs = [], ys = []; for (let i = 0; i < cut; i++) if (dbs[i] <= top && dbs[i] >= bot) { xs.push(i / fs); ys.push(dbs[i]); } if (xs.length < 10 || dbs[cut - 1] > bot) return null;
        const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length; let sxy = 0, sxx = 0; for (let i = 0; i < xs.length; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; } if (!sxx) return null; const sl = sxy / sxx; return sl < 0 ? -60 / sl : null; };
      const t20 = fit(-5, -25); if (t20 != null) { lastMethod = 'T20'; return t20; } const t10 = fit(-5, -15); if (t10 != null) lastMethod = 'T10'; return t10;
    };
    const results = {}, methods = {};
    for (const fc of E.RT_BANDS) { results[fc] = rtOf(bandSig(fc / Math.SQRT2, fc * Math.SQRT2)); if (lastMethod) methods[fc] = lastMethod; }
    let broadband = rtOf(bandSig(100, 8000), true);
    const ok = Object.values(results).filter(v => v != null);
    if (!ok.length) return { ok: false, message: 'Tiếng vỗ chưa đủ to so với tiếng ồn. Vỗ to hơn, giữ phòng yên lặng rồi đo lại.' };
    const mid = [results[500], results[1000]].filter(v => v != null), avg = (mid.length ? mid : ok).reduce((a, b) => a + b) / (mid.length || ok.length);
    broadband = broadband ?? avg;
    return { ok: true, results, methods, broadband, mid: avg, curve, message: avg > .8 ? 'Phòng vang nhiều. Nên xử lý tiêu âm (rèm dày, thảm, tấm tiêu âm) để hát rõ chữ.' : avg > .5 ? 'Phòng hơi vang. Thêm rèm dày hoặc tấm tiêu âm sẽ hát rõ chữ hơn.' : 'Độ vang phù hợp cho karaoke.' };
  }
};

/* ---------- kiểm tra phân cực ---------- */
E.polarityRun = async () => {
  if (!E.running) { const err = await E.toggle(); if (err) return { error: err }; }
  const fs = E.fs, len = Math.round(4 * fs), sig = new Float32Array(len), w = Math.round(.001 * fs);
  for (let p = 0; p < 4; p++) { const st = Math.round(p * fs + .2 * fs); for (let i = 0; i < w && st + i < len; i++) sig[st + i] = .95 * Math.sin(Math.PI * i / w); }
  const signs = []; let noise = 1e-6, hold = 0; const hist = [];
  const raw = b => { for (let i = 0; i < b.length; i++) { hist.push(b[i]); if (hist.length > 8) hist.shift(); const v = hist.reduce((a, c) => a + c, 0) / hist.length; if (hold > 0) { hold--; continue; }
    if (v * v > noise * 400 && Math.abs(v) > .01) { const end = Math.min(b.length, i + Math.round(fs * .003)); let best = v; for (let j = i; j < end; j++) if (Math.abs(b[j]) > Math.abs(best)) best = b[j]; signs.push(best > 0 ? 1 : -1); hold = Math.round(fs * .6); }
    else noise = noise * .999 + v * v * .001; } };
  E.listeners.add(raw); await E.playSamples(sig, false, 1);
  await new Promise(r => setTimeout(r, 4300)); E.listeners.delete(raw); E.stopPlay();
  if (signs.length < 2) return { error: 'Không bắt được xung. Tăng âm lượng, đặt điện thoại trước loa khoảng 1 m.' };
  const pos = signs.filter(s => s > 0).length; return { positive: pos * 2 >= signs.length, votes: signs.length };
};
}
