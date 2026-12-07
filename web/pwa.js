/* Cài bản web thành "app" trên màn hình chính (iPhone, iPad, Android) + chạy được khi mất mạng. */
'use strict';
{
const KEY = 'cavs-pwa-hide-' + location.pathname;
const ua = navigator.userAgent;
const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const inApp = /Zalo|FBAN|FBAV|FB_IAB|Instagram|Line\//i.test(ua);
const safari = ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua) && !inApp;
const hidden = () => { try { return localStorage.getItem(KEY) === '1'; } catch (_) { return false; } };
const hide = () => { try { localStorage.setItem(KEY, '1'); } catch (_) {} };
const title = document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content || 'CAVS';
const icon = document.querySelector('link[rel="apple-touch-icon"]')?.href;

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

const SHARE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#0a84ff" stroke-width="2" style="vertical-align:-4px"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/></svg>';
const ADD = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-4px"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
function sheet(body, btn) {
  if (document.getElementById('pwaSheet')) return;
  const d = document.createElement('div'); d.id = 'pwaSheet';
  d.style.cssText = 'position:fixed;left:10px;right:10px;bottom:calc(74px + env(safe-area-inset-bottom));z-index:95;max-width:460px;margin:0 auto;background:#fff;color:#141518;border-radius:18px;box-shadow:0 12px 40px #0005;padding:14px 16px;font:15px/1.45 "Be Vietnam Pro",system-ui,sans-serif';
  d.innerHTML = `<div style="display:flex;gap:12px;align-items:center">${icon ? `<img src="${icon}" alt="" style="width:48px;height:48px;border-radius:12px">` : ''}<div style="flex:1"><b style="font-size:16px">Cài ${title} lên màn hình chính</b><div style="font-size:13.5px;color:#555">Mở nhanh như app, toàn màn hình, dùng được khi mạng yếu.</div></div><button id="pwaX" aria-label="Đóng" style="border:0;background:none;font-size:24px;color:#888;min-width:40px;min-height:40px;cursor:pointer">×</button></div><div style="margin-top:10px;font-size:14.5px">${body}</div>${btn ? `<button id="pwaGo" style="margin-top:12px;width:100%;min-height:46px;border:0;border-radius:12px;background:#13294b;color:#fff;font-weight:700;font-size:15.5px;cursor:pointer">${btn}</button>` : ''}`;
  document.body.appendChild(d);
  document.getElementById('pwaX').onclick = () => { hide(); d.remove(); };
  return d;
}
let deferred = null;
addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); deferred = e; if (standalone || hidden()) return;
  const d = sheet('Bấm nút dưới để cài. Icon app sẽ nằm trên màn hình chính.', 'Cài app');
  if (d) document.getElementById('pwaGo').onclick = async () => { d.remove(); deferred.prompt(); const r = await deferred.userChoice.catch(() => null); if (r?.outcome !== 'accepted') hide(); deferred = null; };
});
addEventListener('appinstalled', () => { hide(); document.getElementById('pwaSheet')?.remove(); });

/* iPhone / iPad: Apple không có nút cài tự động, hướng dẫn 2 bước. */
setTimeout(() => {
  if (standalone || hidden() || !ios) return;
  if (inApp) sheet('Đang mở trong Zalo / Facebook nên chưa cài được. Bấm <b>⋯</b> góc trên rồi chọn <b>Mở bằng trình duyệt</b> (Safari), sau đó làm theo hướng dẫn.');
  else if (safari) sheet(`<ol style="margin:0;padding-left:20px"><li>Bấm nút <b>Chia sẻ</b> ${SHARE} ở thanh dưới (iPad: góc trên bên phải)</li><li>Kéo xuống, chọn <b>Thêm vào MH chính</b> ${ADD}, rồi bấm <b>Thêm</b></li></ol>`);
  else sheet('Trên iPhone/iPad, mở link này bằng <b>Safari</b> để thêm vào màn hình chính.');
}, 2500);

/* Đang chạy như app: thêm lề trên cho thanh trạng thái. */
if (standalone) document.documentElement.classList.add('pwa');
}
