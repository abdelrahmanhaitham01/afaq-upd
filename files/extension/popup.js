'use strict';
const AR = /^ar/i.test(navigator.language);
document.documentElement.dir = AR ? 'rtl' : 'ltr';
const L = AR
  ? { off: 'البرنامج مش شغّال', offSub: 'هيتشغّل تلقائيًا عند الإرسال', miss: 'الإضافة مش مربوطة بالبرنامج. افتح Afaq Downloader مرة واحدة وجرّب تاني.', ph: 'الصق رابط وابعته للبرنامج', send: 'إرسال', sent: 'اتبعت ✔', open: 'فتح البرنامج', none: 'مفيش تنزيلات', retry: 'تحديث', page: 'الصفحة الحالية', found: 'فيديوهات اتلقت في الصفحة', dl: 'تحميل', show: 'إظهار زر التحميل في هذا الموقع' }
  : { off: 'The app is not running', offSub: 'It starts automatically when you send something', miss: 'The extension is not linked to the app. Open Afaq Downloader once and try again.', ph: 'Paste a link and send it to the app', send: 'Send', sent: 'Sent ✔', open: 'Open the app', none: 'No downloads', retry: 'Refresh', page: 'Current page', found: 'Videos found on this page', dl: 'Download', show: 'Show the download button on this site' };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const send = (m) => new Promise((r) => chrome.runtime.sendMessage(m, (x) => r(x || { ok: false })));
const $ = (s) => document.querySelector(s);
const bytes = (n) => { if (!n) return ''; const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (n >= 1024 && i < 3) { n /= 1024; i++; } return (n >= 100 || i === 0 ? n.toFixed(0) : n.toFixed(1)) + ' ' + u[i]; };
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
// one clear line per REAL video: format · quality · size · length
const lab = (m) => {
  const fmt = m.kind === 'hls' || m.kind === 'dash' ? (AR ? 'بث' : 'Stream') : (m.ext || (m.kind === 'audio' ? 'mp3' : 'mp4')).toUpperCase();
  const q = m.maxH ? (m.nq > 1 ? m.minH + 'p – ' + m.maxH + 'p' : m.maxH + 'p') : '';
  const hms = (n) => { n = Math.round(n); const h = Math.floor(n / 3600), mi = Math.floor((n % 3600) / 60), se = n % 60; return (h ? h + ':' + String(mi).padStart(2, '0') : mi) + ':' + String(se).padStart(2, '0'); };
  return { fmt, rest: [q, m.size && m.kind !== 'hls' && m.kind !== 'dash' ? bytes(m.size) : '', m.dur ? hms(m.dur) : ''].filter(Boolean).join(' · ') };
};
let timer;

async function render() {
  const st = await send({ type: 'status' });
  $('#dot').classList.toggle('on', !!st.running);
  const m = $('#m');
  let tab = null; try { const want = +new URLSearchParams(location.search).get('tab'); tab = want ? await chrome.tabs.get(want) : (await chrome.tabs.query({ active: true, currentWindow: true }))[0]; } catch {}
  const url = tab && /^https?:/.test(tab.url || '') ? tab.url : '';
  const med = tab ? ((await send({ type: 'media', tabId: tab.id })).items || []) : [];
  const warn = !st.running ? `<div class="m">${esc(st.hostMissing ? L.miss : L.off)}<br><small>${esc(L.offSub)}</small></div>` : '';
  m.innerHTML = `${warn}<input id="u" placeholder="${esc(L.ph)}" value="${esc(url)}"><button id="go">${esc(L.send)}</button>
    ${med.length ? `<div class="lb">${esc(L.found)}</div>` + med.slice(0, 5).map((x, i) => { const c = lab(x); return `<div class="t med" data-i="${i}"><div dir="auto"><b>${esc(c.fmt)}</b>${c.rest ? ' · ' + esc(c.rest) : ''}${x.drm ? ' · DRM' : ''}</div><small dir="ltr">${esc(hostOf(x.url))}</small></div>`; }).join('') : ''}
    <div id="list"></div><button class="s" id="showbtn" hidden>${esc(L.show)}</button><button class="s" id="open">${esc(L.open)}</button>`;
  try { const host = new URL(url).hostname; const st2 = await chrome.storage.local.get('fabHidden'); if ((st2.fabHidden || []).includes(host)) { const b = $('#showbtn'); b.hidden = false; b.onclick = async () => { await chrome.storage.local.set({ fabHidden: (st2.fabHidden || []).filter((h) => h !== host) }); b.hidden = true; }; } } catch {}
  $('#go').onclick = async () => { const u = $('#u').value.trim(); if (!/^https?:\/\//i.test(u)) return; const r = await send({ type: 'open', url: u }); if (r.ok) { $('#go').textContent = L.sent; setTimeout(() => ($('#go').textContent = L.send), 1500); } };
  m.querySelectorAll('.med').forEach((el) => (el.onclick = async () => { const r = await send({ type: 'open', url: med[+el.dataset.i].url, referer: url }); if (r.ok) el.querySelector('small').textContent = L.sent; }));
  $('#u').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#go').click(); });
  $('#open').onclick = () => send({ type: 'open', url: '' });
  if (!st.running) return;
  const tick = async () => {
    const r = await send({ type: 'tasks' }); const el = $('#list'); if (!el) return;
    const list = (r.tasks || []).slice(0, 4);
    el.innerHTML = list.length ? list.map((t) => `<div class="t"><div dir="auto">${esc(t.title)}</div><small>${esc(t.status)}${t.status === 'downloading' ? ' · ' + Math.round(t.pct * 100) + '%' : ''}</small><div class="bar"><i style="width:${Math.round((t.pct || 0) * 100)}%"></i></div></div>`).join('') : '';
  };
  tick(); clearInterval(timer); timer = setInterval(tick, 1200);
}
render();
