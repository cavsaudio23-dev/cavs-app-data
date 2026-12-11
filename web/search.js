/* Tìm kiếm chung cho CAVS Connect và CAVS Tool (bản web): một ô tìm, kết quả chia Công cụ / Thông tin.
   Cùng cách tìm với app Android: gõ không dấu, hiểu từ đồng nghĩa, nhớ các lần tìm gần đây.
   Mỗi mục: { t: tiêu đề, sub, kind: loại, href, tool: true|false, keys: từ khóa thêm, rank, ext: mở tab mới } */
'use strict';
window.CS = (() => {
  const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const SYN = [
    ['hu', 'rit', 'feedback', 'chong hu', 'hu mic'],
    ['echo', 'reverb', 'vang tieng', 'nhai'],
    ['main', 'cuc day', 'cong suat', 'ampli', 'amply', 'amp'],
    ['vang so', 'vang', 'dsp', 'xu ly'],
    ['bao hanh', 'warranty', 'sua', 'hong', 'tem'],
    ['loi', 'hong', 'su co', 'khong len', 'mat tieng', 'nhieu'],
    ['dai ly', 'cua hang', 'noi ban', 'mua o dau', 'diem ban', 'npp', 'phan phoi'],
    ['gia', 'bao gia', 'bang gia'],
    ['do', 'rta', 'pho', 'eq', 'can chinh', 'can am'],
    ['pha', 'phan cuc', 'nguoc day', 'dao day', 'polarity'],
    ['sub', 'sieu tram', 'bass', 'tram'],
    ['delay', 'tre', 'can sub', 'do tre'],
    ['mic', 'micro'],
    ['day', 'day loa', 'tiet dien', 'cap'],
    ['tro khang', 'ohm', 'dau loa', 'song song', 'noi tiep'],
    ['preset', 'cai san', 'file', 'cau hinh vang'],
    ['phan mem', 'app', 'software', 'tai ve', 'driver'],
    ['cau hinh', 'bo dan', 'phoi ghep', 'dan karaoke', 'chon dan'],
    ['cong trinh', 'du an', 'lap dat'],
    ['qr', 'quet', 'ma qr'],
    ['don', 'dat hang', 'don hang', 'order'],
    ['cong no', 'no'],
    ['huong dan', 'cach dung', 'su dung', 'hoc'],
    ['video', 'clip', 'hieu am thanh', 'series'],
    ['lien he', 'hotline', 'dien thoai', 'zalo', 'showroom'],
    ['rt60', 'do vang', 'thoi gian vang'],
    ['spl', 'db', 'do on', 'am luong'],
  ];
  const PHRASES = new Set(SYN.flat().filter(w => w.includes(' ')));
  const alts = t => { const o = new Set([t]); for (const g of SYN) if (g.some(w => w === t || (t.length >= 3 && w.startsWith(t)))) g.forEach(w => o.add(w)); return [...o]; };
  const tokens = q => {
    const w = q.split(' '), out = [];
    for (let i = 0; i < w.length; i++) {
      const three = w.slice(i, i + 3).join(' '), two = w.slice(i, i + 2).join(' ');
      if (i + 2 < w.length && PHRASES.has(three)) { out.push(three); i += 2; } else if (i + 1 < w.length && PHRASES.has(two)) { out.push(two); i += 1; } else out.push(w[i]);
    }
    return out;
  };
  const prep = e => { if (!e._t) { e._t = ' ' + fold(e.t) + ' '; e._h = ' ' + fold(`${e.t} ${e.sub || ''} ${e.keys || ''} ${e.kind || ''}`) + ' '; } return e; };
  function search(all, query, limit = 60) {
    const q = fold(query); if (!q) return [];
    const ts = tokens(q), as = ts.map(alts), out = [];
    for (const e0 of all) {
      const e = prep(e0); let sc = 0, ok = true;
      for (let i = 0; i < ts.length; i++) {
        const t = ts[i];
        if (e._t.includes(' ' + t + ' ')) sc += 16; else if (e._t.includes(' ' + t)) sc += 10;
        else if (e._h.includes(' ' + t + ' ')) sc += 6; else if (e._h.includes(' ' + t)) sc += 4;
        else if (as[i].some(a => e._h.includes(' ' + a))) sc += 2; else { ok = false; break; }
      }
      if (!ok) continue;
      if (e._t.startsWith(' ' + q + ' ')) sc += 40; else if (e._t.startsWith(' ' + q)) sc += 20;
      if (e._t.includes(' ' + q + ' ')) sc += 15;
      out.push([sc + (e.rank || 0), e]);
    }
    return out.sort((a, b) => b[0] - a[0]).slice(0, limit).map(x => x[1]);
  }

  /* Trang tìm. opt: { entries: () => mục[], suggest: [tiêu đề], key: khóa localStorage, row: e => html, head: t => html, esc } */
  function view(opt) {
    const esc = opt.esc, KEY = opt.key || 'cavs-search-recent';
    const getRecent = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (_) { return []; } };
    const remember = q => { q = q.trim(); if (!q) return; const r = [q, ...getRecent().filter(x => fold(x) !== fold(q))].slice(0, 8); try { localStorage.setItem(KEY, JSON.stringify(r)); } catch (_) {} };
    let filter = 'all';
    const CH = opt.chip || 'chip', CHS = opt.chips || 'chips';
    const html = `<input class="${opt.inputClass || 'search'}" id="csq" type="search" placeholder="Tìm công cụ, sản phẩm, lỗi…" autocomplete="off" enterkeyhint="search" style="margin-bottom:8px">
      <div id="csf" class="${opt.chips || 'chips'}"></div><div id="csr"></div>`;
    function after() {
      const all = opt.entries(), inp = document.getElementById('csq'), out = document.getElementById('csr'), chips = document.getElementById('csf');
      const chip = (k, l) => `<button class="${CH} ${filter === k ? 'on' : ''}" data-f="${k}">${esc(l)}</button>`;
      const draw = () => {
        const q = inp.value, found = search(all, q), tools = found.filter(e => e.tool), infos = found.filter(e => !e.tool);
        if (!fold(q)) {
          chips.innerHTML = '';
          const rec = getRecent(), sug = (opt.suggest || []).map(t => all.find(e => e.t === t)).filter(Boolean);
          out.innerHTML = (rec.length ? opt.head('Tìm gần đây') + `<div class="${CHS}">${rec.map(r => `<button class="${CH}" data-q="${esc(r)}">↺ ${esc(r)}</button>`).join('')}</div>` : '')
            + (sug.length ? opt.head('Hay dùng') + sug.map(opt.row).join('') : '')
            + '<p class="small mut" style="text-align:center;margin-top:14px">Gõ tên công cụ, model sản phẩm, lỗi đang gặp… Không cần gõ dấu.</p>';
          return;
        }
        if (!found.length) { chips.innerHTML = ''; out.innerHTML = `<p class="mut" style="text-align:center;margin-top:24px">Không thấy kết quả cho "${esc(q)}". Thử từ ngắn hơn, VD tên model hoặc một chữ chính.</p>`; return; }
        chips.innerHTML = chip('all', `Tất cả (${found.length})`) + chip('tool', `Công cụ (${tools.length})`) + chip('info', `Thông tin (${infos.length})`);
        out.innerHTML = (filter !== 'info' && tools.length ? opt.head(`Công cụ (${tools.length})`) + tools.map(opt.row).join('') : '')
          + (filter !== 'tool' && infos.length ? opt.head(`Thông tin (${infos.length})`) + infos.map(opt.row).join('') : '');
      };
      inp.oninput = draw;
      inp.onkeydown = e => { if (e.key === 'Enter') { const f = search(all, inp.value)[0]; if (f) { remember(inp.value); if (f.ext) window.open(f.href, '_blank', 'noopener'); else if (f.href.startsWith('#')) location.hash = f.href.slice(1); else location.href = f.href; } } };
      chips.onclick = e => { const b = e.target.closest('[data-f]'); if (b) { filter = b.dataset.f; draw(); } };
      out.onclick = e => {
        const r = e.target.closest('[data-q]'); if (r) { inp.value = r.dataset.q; draw(); return; }
        if (e.target.closest('a')) remember(inp.value);
      };
      draw(); setTimeout(() => inp.focus(), 50);
    }
    return { html, after };
  }
  return { fold, search, view };
})();
