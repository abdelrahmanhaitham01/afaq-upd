'use strict';
/* Afaq Downloader - page button + panel. Works on known sites (YouTube, Facebook, ...), on playlist/channel pages,
   and on ANY page that plays a video (the button sits on the video, and the sniffed stream URL is what gets sent). */
(() => {
  if (window.__afaqDL3) return; window.__afaqDL3 = true;
  const AR = /^ar/i.test(navigator.language);
  const S = {
    ar: { idmHead: 'فيديوهات اتلقت في الصفحة', idmNone: 'لسه مفيش فيديو اتلقط. شغّل الفيديو في الصفحة وهيظهر هنا.', sent: 'اتبعت ✔', idmFmt: 'الصيغة', preview: 'معاينة', bestAvail: 'الأفضل', sizeUnknown: 'غير معروف', page: 'من الصفحة', hideBtn: 'إخفاء الزر في هذا الموقع', btn: 'تحميل بأفق', video: 'فيديو', audio: 'صوت فقط', best: 'أعلى جودة', quality: 'الجودة', format: 'الصيغة', reading: 'بقرأ الجودات والأحجام الحقيقية…', slow: 'القراءة بتاخد وقت. تقدر تضغط تحميل دلوقتي بأعلى جودة، والأحجام هتظهر لو خلصت.', dl: 'تحميل', added: 'اتضاف للتنزيلات', clip: 'تحميل جزء من الفيديو', from: 'من', to: 'إلى', now: 'الوقت الحالي', off: 'البرنامج مش شغّال', offSub: 'افتح Afaq Downloader وجرّب تاني', retry: 'إعادة المحاولة', fail: 'مقدرتش أقرأ الفيديو', anyway: 'ابعت للبرنامج على أي حال', login: 'استخدم تسجيل دخولي من المتصفح', loginSent: 'اتبعت. بجرّب تاني…', list: 'قائمة / قناة', all: 'تحميل الكل', choose: 'اختيار فيديوهات من البرنامج', items: 'فيديو', found: 'اتلقى على الصفحة', open: 'فتح البرنامج', invalid: 'اكتب الوقت بالشكل 1:30', close: 'إغلاق', exact: 'حجم دقيق', est: 'تقريبي', orig: 'الأصلي', done: 'اكتمل ✔', failed: 'فشل', downloading: 'بيتحمّل', queued: 'في الانتظار', processing: 'بيتدمج…', stream: 'بث مباشر/مقاطع', file: 'ملف', story: 'حفظ القصة', saving: 'بحفظ…', saved: 'اتحفظت في التنزيلات ✔', noStory: 'مقدرتش ألقط القصة. جرّب تفتحها تاني أو ابعت الرابط للبرنامج.' },
    en: { idmHead: 'Videos found on this page', idmNone: 'No video caught yet. Play the video on the page and it will show up here.', sent: 'Sent ✔', idmFmt: 'Format', preview: 'Preview', bestAvail: 'Best', sizeUnknown: 'Unknown', page: 'From the page', hideBtn: 'Hide the button on this site', btn: 'Download with Afaq', video: 'Video', audio: 'Audio only', best: 'Best quality', quality: 'Quality', format: 'Format', reading: 'Reading the real qualities and sizes…', slow: 'Reading is taking a while. You can press Download now (best quality); sizes will appear if it finishes.', dl: 'Download', added: 'Added to downloads', clip: 'Download only part of the video', from: 'From', to: 'To', now: 'Current time', off: 'The app is not running', offSub: 'Open Afaq Downloader and try again', retry: 'Retry', fail: 'Could not read this video', anyway: 'Send to the app anyway', login: 'Use my browser login', loginSent: 'Sent. Retrying…', list: 'Playlist / channel', all: 'Download all', choose: 'Choose videos in the app', items: 'videos', found: 'Found on this page', open: 'Open the app', invalid: 'Use a time like 1:30', close: 'Close', exact: 'exact size', est: 'estimated', orig: 'Original', done: 'Done ✔', failed: 'Failed', downloading: 'Downloading', queued: 'Queued', processing: 'Merging…', stream: 'Stream', file: 'File', story: 'Save story', saving: 'Saving…', saved: 'Saved to Downloads ✔', noStory: 'Could not capture the story. Reopen it, or send the link to the app.' },
  };
  const t = (k) => (AR ? S.ar : S.en)[k] || k;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const send = (m) => new Promise((res) => { try { chrome.runtime.sendMessage(m, (r) => res(r || { ok: false, error: (chrome.runtime.lastError && chrome.runtime.lastError.message) || 'no response' })); } catch (e) { res({ ok: false, error: String(e) }); } });
  const ltr = (s) => '\u2066' + s + '\u2069';
  const bytes = (n) => { if (!n) return ''; const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (n >= 1024 && i < 3) { n /= 1024; i++; } return ltr((n >= 100 || i === 0 ? n.toFixed(0) : n.toFixed(1)) + ' ' + u[i]); };
  const hms = (s) => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  const parseTime = (v) => { if (v == null || String(v).trim() === '') return null; const p = String(v).trim().split(':').map(Number); if (p.length > 3 || p.some((n) => isNaN(n) || n < 0)) return null; return p.reduce((a, b) => a * 60 + b, 0); };

  /* ---------- what is "the video" here ---------- */
  const YT = /(^|\.)youtube\.com$/;
  function target() {
    if (window !== window.top) return genericVideo();          // inside an embedded player frame: its own <video> only
    const u = new URL(location.href); const h = u.hostname.replace(/^(www|m|web|music)\./, ''); const p = u.pathname;
    if (YT.test(u.hostname)) {
      if (p === '/watch' && u.searchParams.get('v')) return { kind: 'video', url: `https://www.youtube.com/watch?v=${u.searchParams.get('v')}` };
      const m = p.match(/^\/(shorts|live)\/([\w-]{6,})/); if (m) return { kind: 'video', url: `https://www.youtube.com/${m[1]}/${m[2]}` };
      if (/\/playlist$/.test(p) || (u.searchParams.has('list') && p === '/playlist') || /^\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)(\/(videos|shorts|streams|playlists))?\/?$/.test(p)) return { kind: 'list', url: location.href };
      return null;
    }
    const known = (re, ok) => (re.test(h) ? (ok ? { kind: 'video', url: location.href.split('#')[0] } : null) : undefined);
    if (FBH.test(u.hostname)) {         // Facebook always gets the first window: a video page, or the permalink of the video that is playing in the feed
      if (/^\/stories\//.test(p)) return storyTarget();
      if (/^\/(watch|reel\/|[^/]+\/videos\/|share\/(v|r)\/|video\.php|videos\/)/.test(p) || /fb\.watch$/.test(u.hostname)) return { kind: 'video', url: location.href.split('#')[0] };
      const v = videoEls()[0]; if (v) return { kind: 'video', url: fbPermalink(v) || location.href.split('#')[0], el: v };
      return null;
    }
    if (/web\.whatsapp\.com$/.test(u.hostname) || (/instagram\.com$/.test(h) && /^\/stories\//.test(p))) return storyTarget();
    let r;
    if ((r = known(/instagram\.com$/, /^\/(reel|reels|p|tv|stories)\//.test(p) || /^\/[^/]+\/(reel|p)\//.test(p))) !== undefined) return r ? { kind: 'video', url: location.href.split('?')[0] } : genericVideo();
    if ((r = known(/tiktok\.com$/, /\/video\/\d+/.test(p))) !== undefined) return r ? { kind: 'video', url: location.href.split('?')[0] } : null;
    if ((r = known(/(x|twitter)\.com$/, /\/status\/\d+/.test(p))) !== undefined) return r ? { kind: 'video', url: location.href.split('?')[0] } : null;
    if ((r = known(/vimeo\.com$/, /^\/(\d+|channels\/[^/]+\/\d+)/.test(p))) !== undefined) return r ? { kind: 'video', url: location.href.split('?')[0] } : null;
    if ((r = known(/twitch\.tv$/, /^\/(videos\/\d+|[^/]+\/clip\/)/.test(p))) !== undefined) return r ? { kind: 'video', url: location.href.split('?')[0] } : null;
    if ((r = known(/dailymotion\.com$/, /^\/video\//.test(p))) !== undefined) return r ? { kind: 'video', url: location.href.split('?')[0] } : null;
    if ((r = known(/reddit\.com$/, /\/comments\//.test(p) && document.querySelector('shreddit-player, video'))) !== undefined) return r ? { kind: 'video', url: location.href.split('?')[0] } : null;
    if (/web\.whatsapp\.com$/.test(u.hostname)) return genericVideo(true);
    return genericVideo();
  }
  function storyTarget() {
    let best = null, area = 0;
    for (const e of document.querySelectorAll('video, img')) {
      const r = e.getBoundingClientRect(); const a = r.width * r.height;
      const src = e.currentSrc || e.src || '';
      if (e.tagName === 'IMG' && !/^blob:|fbcdn|cdninstagram|whatsapp/.test(src)) continue;
      if (r.width >= 180 && r.height >= 180 && r.bottom > 0 && r.top < innerHeight && a > area) { best = e; area = a; }
    }
    return best ? { kind: 'story', url: location.href.split('#')[0], el: best } : null;
  }
  async function saveStory(f) {
    const el = tgt && tgt.el; const say = (x) => { f.btn.classList.remove('busy'); sayTip(f, x); };
    if (!el) return say(t('noStory'));
    f.btn.classList.add('busy');
    const src = el.currentSrc || el.src || ''; const ext = (b) => (/video/.test(b.type) ? 'mp4' : /png/.test(b.type) ? 'png' : /webp/.test(b.type) ? 'webp' : /jpe?g/.test(b.type) ? 'jpg' : 'mp4');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const dl = (blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'Afaq-story-' + stamp + '.' + ext(blob); document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); };
    try { if (src.startsWith('blob:') || (el.tagName === 'IMG' && src)) { const r = await fetch(src); if (r.ok) { const b = await r.blob(); if (b.size > 2000) { dl(b); return say(t('saved')); } } } } catch {}
    // MediaSource videos cannot be fetched: take the real file the page downloaded (sniffed by the background script)
    if (el.tagName === 'VIDEO') {
      const r = await send({ type: 'media' }); const list = (r.items || []).filter((m) => m.kind === 'video' && !/\.(m3u8|mpd)/.test(m.url)).sort((a, b) => (b.size || 0) - (a.size || 0));
      const clean = (u) => { try { const x = new URL(u); x.searchParams.delete('bytestart'); x.searchParams.delete('byteend'); return x.toString(); } catch { return u; } };
      const aud = (r.items || []).filter((m) => m.kind === 'audio' && !/\.(m3u8|mpd)/.test(m.url)).sort((a, b) => (b.size || 0) - (a.size || 0));
      // Facebook/Instagram stories: picture and sound come as two files. Join them in the app so the story keeps its sound.
      if (list.length && aud.length) { const s = await send({ type: 'mergeStory', v: clean(list[0].url), a: clean(aud[0].url), name: 'Afaq-story-' + stamp + '.mp4', referer: location.href }); if (s && s.ok) return say(t('saved')); }
      if (list.length) { const s = await send({ type: 'saveUrl', url: list[0].url, name: 'Afaq-story-' + stamp + '.mp4' }); if (s.ok) return say(t('saved')); }
    }
    send({ type: 'open', url: tgt.url }); say(t('noStory'));
  }
  let vidEl = null, tabMedia = 0;
  // every <video>/<audio> on the page, including inside open shadow roots (custom players)
  function allMedia(root, out) {
    out = out || [];
    for (const n of root.querySelectorAll('video,audio')) out.push(n);
    for (const h of root.querySelectorAll('*')) if (h.shadowRoot) allMedia(h.shadowRoot, out);
    return out;
  }
  function genericVideo(any) {
    let best = null, area = 0;
    for (const v of allMedia(document)) {
      const r = v.getBoundingClientRect(); const a = r.width * r.height;
      const minW = v.tagName === 'AUDIO' ? 0 : 200;
      if (v.tagName === 'AUDIO' && !(v.currentSrc || v.src)) continue;
      if (v.tagName === 'AUDIO') { if (!best) best = v; continue; }
      if (r.width >= minW && r.height >= 110 && r.bottom > 0 && r.top < innerHeight && a > area) { best = v; area = a; }
    }
    vidEl = best;
    if (best) return { kind: 'generic', url: location.href.split('#')[0], el: best };
    // nothing visible to attach to (player inside a cross-origin frame, canvas player...): the network sniffer still saw media on this tab
    if (window === window.top && tabMedia > 0 && !document.querySelector('iframe')) return { kind: 'generic', url: location.href.split('#')[0], el: null };
    return null;
  }

  /* ---------- floating button: the app's logo, glued to the top of each video (like IDM) ---------- */
  const FBH = /(^|\.)(facebook\.com|fb\.watch|fb\.com)$/;
  const isYT = () => YT.test(location.hostname), isFB = () => FBH.test(location.hostname);
  const LOGO = chrome.runtime.getURL('icons/128.png');
  const FCSS = `:host{all:initial}*{box-sizing:border-box;font-family:"Segoe UI","Cairo","Tajawal",system-ui,sans-serif}
    .w{position:relative;width:36px;height:36px}
    .b{all:unset;display:block;width:36px;height:36px;border-radius:11px;cursor:pointer;opacity:.2;background:url(${LOGO}) center/100% 100% no-repeat;
      box-shadow:0 2px 8px rgba(0,0,0,.28);transition:opacity .2s ease,transform .2s cubic-bezier(.3,1.5,.5,1),box-shadow .2s ease}
    .w:hover .b,.b.on{opacity:1;transform:scale(1.1);box-shadow:0 8px 20px rgba(0,0,0,.4)}
    .b:active{transform:scale(.94)}
    .b.busy{opacity:1;animation:pl 1s ease-in-out infinite}@keyframes pl{50%{transform:scale(1.14)}}
    .x{position:absolute;top:-7px;inset-inline-start:-7px;width:16px;height:16px;border-radius:8px;border:0;background:#15171f;color:#fff;font-size:9px;line-height:16px;text-align:center;cursor:pointer;display:none;padding:0}
    .w:hover .x{display:block}.x:hover{background:#ff5c6c}
    .tip{position:absolute;top:50%;inset-inline-end:44px;transform:translateY(-50%);white-space:nowrap;background:#15171f;color:#fff;font-size:12px;padding:6px 10px;border-radius:9px;display:none}
    .tip.on{display:block}
  `;
  const fabs = new Map();                // key (video element or 'main'/'page') -> { host, root, btn, tgt, el, noVideo, vis, k }
  let tgt = null, lastKey = '', hiddenHosts = [], activeFab = null, siteDark = true;
  try { chrome.storage.local.get(['fabHidden'], (r) => { hiddenHosts = r.fabHidden || []; scan(); }); chrome.storage.onChanged.addListener((ch) => { if (ch.fabHidden) { hiddenHosts = ch.fabHidden.newValue || []; scan(); } }); } catch {}
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  function makeFab(key) {
    const host = document.createElement('afaq-dl-fab'); const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${FCSS}</style><div class="w"><button class="b" title="${esc(t('btn'))}" aria-label="${esc(t('btn'))}"></button><button class="x" title="${esc(t('hideBtn'))}">✕</button><div class="tip"></div></div>`;
    host.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483646;margin:0;padding:0;width:36px;height:36px;display:none;will-change:transform;contain:layout style;';
    const f = { key, host, root, btn: root.querySelector('.b'), tip: root.querySelector('.tip'), tgt: null, el: null, noVideo: false, vis: false, k: '' };
    f.btn.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); onFabClick(f); });
    root.querySelector('.x').addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); hiddenHosts = [...new Set([...hiddenHosts, location.hostname])]; try { chrome.storage.local.set({ fabHidden: hiddenHosts }); } catch {} closePanel(); scan(); });
    ['mousedown', 'mouseup', 'dblclick', 'pointerdown', 'pointerup', 'contextmenu', 'touchstart'].forEach((ev) => host.addEventListener(ev, (e) => e.stopPropagation()));
    fabs.set(key, f); return f;
  }
  function dropFab(f) { if (activeFab === f) closePanel(); f.host.remove(); fabs.delete(f.key); }
  function onFabClick(f) {
    tgt = f.tgt; activeFab = f;
    if (tgt && tgt.kind === 'story') return saveStory(f);
    if (phost && panelFab === f) closePanel(); else { if (phost) closePanel(); openPanel(); }
  }
  function say(f, text) { f.tip.textContent = text; f.tip.classList.add('on'); clearTimeout(f.tipT); f.tipT = setTimeout(() => f.tip.classList.remove('on'), 2800); }
  // every playing/visible video of the page, biggest first
  function videoEls() {
    const out = [];
    for (const v of allMedia(document)) {
      if (v.tagName === 'AUDIO') continue;
      const r = v.getBoundingClientRect();
      if (r.width >= 200 && r.height >= 110 && r.bottom > 0 && r.top < innerHeight) out.push([r.width * r.height, v]);
    }
    return out.sort((a, b) => b[0] - a[0]).map((x) => x[1]);
  }
  function fbPermalink(el) {
    let n = el;
    for (let i = 0; n && i < 14; i++, n = n.parentElement) {
      const a = n.querySelector && n.querySelector('a[href*="/videos/"], a[href*="/reel/"], a[href*="/watch/?v="], a[href*="/watch?v="], a[href*="/share/v/"], a[href*="/share/r/"]');
      if (a && a.href) return a.href.split('#')[0];
    }
    return '';
  }
  // what buttons the page needs right now
  function wanted() {
    const out = [];
    if (hiddenHosts.includes(location.hostname)) return out;
    const base = target();
    if (isYT() || isFB()) {
      if (!base) return out;
      let el = base.el || null;
      if (!el && base.kind !== 'list') el = (isYT() && document.querySelector('#movie_player video, video.html5-main-video')) || videoEls()[0] || null;
      out.push({ key: 'main', tgt: { kind: base.kind, url: base.url, el: base.kind === 'story' ? base.el : undefined }, el, noVideo: !el });
      return out;
    }
    const vids = videoEls().slice(0, 4);
    vids.forEach((v, i) => out.push({ key: v, tgt: { kind: i === 0 && base && base.kind !== 'generic' ? base.kind : 'generic', url: i === 0 && base && base.url ? base.url : location.href.split('#')[0], el: v }, el: v, noVideo: false }));
    if (!vids.length && base) out.push({ key: 'page', tgt: { kind: base.kind, url: base.url, el: base.el || null }, el: base.el || null, noVideo: !base.el });
    return out;
  }
  let lastPrefetch = '';
  function scan() {
    const list = wanted(); const keep = new Set();
    for (const w of list) {
      keep.add(w.key);
      const f = fabs.get(w.key) || makeFab(w.key);
      f.tgt = w.tgt; f.el = w.el; f.noVideo = w.noVideo;
      if (f.host.parentElement !== document.documentElement) document.documentElement.appendChild(f.host);
    }
    for (const f of [...fabs.values()]) if (!keep.has(f.key)) dropFab(f);
    // the panel belongs to one page address: moving to another video closes it
    const main = list[0]; const key = main ? main.tgt.kind + main.tgt.url : '';
    if (main && main.tgt.url && main.tgt.url !== lastPrefetch) { lastPrefetch = main.tgt.url; try { send({ type: 'prefetch', url: main.tgt.url }); } catch {} } if (key !== lastKey) { lastKey = key; closePanel(); }
    layout();
  }
  // one write per frame at most, and only when the position really changed: no flicker, no trembling
  function layout() {
    if (document.hidden) return;
    const fs = fsEl();
    for (const f of fabs.values()) {
      let show = true, x = 0, y = 0; const el = f.el;
      if (f.noVideo) { x = innerWidth - 52; y = isYT() ? 72 : 96; }
      else if (!el || !el.isConnected) show = false;
      else {
        const r = el.getBoundingClientRect();
        if (r.width < 120 || r.height < 70 || r.bottom < 70 || r.top > innerHeight - 24 || r.right < 50 || r.left > innerWidth - 50) show = false;
        else {
          x = Math.max(6, Math.min(innerWidth - 44, r.right - 44));
          const above = r.top - 42, need = isYT() || isFB() ? 64 : 0;       // sits on top of the video (not on the picture) when there is room, else inside its top corner
          y = above >= need ? above : r.top + 10;
          y = Math.max(6, Math.min(y, innerHeight - 42));
        }
      }
      // fullscreen of the VIDEO hides it; fullscreen of the whole page does not
      if (show && fs && fs !== document.documentElement && fs !== document.body && (f.noVideo || !el || fs === el || fs.contains(el))) show = false;
      if (show !== f.vis) { f.vis = show; f.host.style.display = show ? 'block' : 'none'; }
      if (show) { const k = Math.round(x) + ',' + Math.round(y); if (k !== f.k) { f.k = k; f.host.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; } }
    }
  }
  // light site -> light panel, dark site -> dark panel
  function detectDark() {
    const lum = (c) => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(c || ''); if (!m || (m[4] !== undefined && +m[4] < 0.1)) return null; return (0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3]) / 255; };
    for (const [px, py] of [[innerWidth * 0.5, innerHeight * 0.55], [innerWidth * 0.15, innerHeight * 0.5], [innerWidth * 0.5, 8]]) {
      let n = document.elementFromPoint(px, py);
      for (let i = 0; n && i < 12; i++, n = n.parentElement) { const l = lum(getComputedStyle(n).backgroundColor); if (l !== null) return l < 0.5; }
    }
    for (const e of [document.body, document.documentElement]) { if (!e) continue; const l = lum(getComputedStyle(e).backgroundColor); if (l !== null) return l < 0.5; }
    return matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function applyTheme() { siteDark = detectDark(); if (proot) { const p = proot.querySelector('.p'); if (p) p.dataset.theme = siteDark ? 'dark' : 'light'; } }
  (function loop() { layout(); requestAnimationFrame(loop); })();


  /* ---------- panel ---------- */
  const PCSS = `:host{all:initial}*{box-sizing:border-box;font-family:"Segoe UI","Cairo","Tajawal",system-ui,sans-serif}
    .p[data-theme=dark],.p:not([data-theme]){--bg:rgba(14,17,30,.97);--bg0:rgba(14,17,30,0);--bgo:#14172a;--fg:#eef0ff;--fg2:#cfd3f5;--mut:#98a0c4;--c1:rgba(255,255,255,.055);--ln:rgba(255,255,255,.12)}
    .p[data-theme=light]{--bg:rgba(255,255,255,.985);--bg0:rgba(255,255,255,0);--bgo:#fff;--fg:#171a2b;--fg2:#3a4060;--mut:#6a7194;--c1:rgba(20,30,70,.05);--ln:rgba(20,30,70,.13);box-shadow:0 24px 60px -24px rgba(20,30,70,.45)!important}
    .p{position:fixed;overflow-x:hidden;transform-origin:var(--ox,100%) var(--oy,0);width:370px;max-width:calc(100vw - 20px);max-height:calc(100vh - 20px);overflow:auto;color:var(--fg);background:var(--bg);backdrop-filter:blur(18px);border:1px solid var(--ln);border-radius:20px;box-shadow:0 30px 80px -20px #000;padding:16px;scrollbar-width:thin;scrollbar-color:#3a4166 transparent;direction:${AR ? 'rtl' : 'ltr'};animation:in .34s cubic-bezier(.2,.9,.25,1.12);font-size:13.5px;line-height:1.5}
    @keyframes in{from{opacity:0;transform:translateY(-8px) scale(.92);filter:blur(4px)}}@keyframes rowin{from{opacity:0;transform:translateY(8px)}}
    .h{display:flex;align-items:center;gap:8px;margin-bottom:12px}.h b{font-size:14px;background:linear-gradient(90deg,#2f7bff,#19d3e8);-webkit-background-clip:text;background-clip:text;color:transparent}
    .h .x{margin-inline-start:auto;width:28px;height:28px;border-radius:9px;border:0;background:transparent;color:var(--mut);cursor:pointer;font-size:16px}.h .x:hover{background:var(--ln);color:#fff}
    .media{display:flex;gap:12px;align-items:flex-start;margin-bottom:14px}.meta{min-width:0;flex:1}
    .thumb{position:relative;width:132px;flex:none;aspect-ratio:16/9;border-radius:10px;overflow:hidden;background:var(--c1)}.thumb img{width:100%;height:100%;object-fit:cover;display:block}
    .thumb span{position:absolute;bottom:4px;inset-inline-end:4px;background:rgba(0,0,0,.78);padding:0 6px;border-radius:5px;font-size:11px}
    .ti{overflow-wrap:anywhere;word-break:break-word;font-weight:700;font-size:13.5px;line-height:1.35;margin-bottom:3px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.by{color:var(--mut);font-size:12px}
    .row{display:flex;align-items:center;gap:10px;margin:2px 0 12px}.row .lbl{margin:0}
    select{flex:1;padding:8px 10px;border-radius:10px;border:1px solid var(--ln);background:var(--c1);color:#fff;font-size:13px;outline:none;cursor:pointer}select option{background:var(--bgo);color:#fff}
    .foot{position:sticky;bottom:-16px;margin:0 -16px -16px;padding:12px 16px 16px;background:linear-gradient(180deg,var(--bg0),var(--bg) 28%)}
    .seg{display:flex;padding:3px;border-radius:12px;background:var(--c1);margin-bottom:12px;gap:2px}.seg button{flex:1;padding:7px;border-radius:9px;border:0;background:transparent;color:var(--mut);cursor:pointer}.seg button.on{background:#2f7bff;color:#fff;font-weight:700}
    .lbl{color:var(--mut);font-size:12px;margin-bottom:8px}.chips{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:14px}
    .chip{position:relative;padding:7px 6px;border-radius:12px;border:1.5px solid var(--ln);background:var(--c1);color:var(--fg);cursor:pointer;min-width:0;text-align:center;transition:transform .2s,border-color .2s}
    .chip:hover{transform:translateY(-2px);border-color:#2f7bff}.chip.on{border-color:#2f7bff;background:rgba(47,123,255,.25)}.chip b{display:block;font-size:14px}.chip small{display:block;color:var(--mut);font-size:10.5px;min-height:14px}
    .chip small.ex{color:#3dd68c}
    .clip{margin:0 0 12px;padding:0}.clip.on{padding:10px;border-radius:12px;background:var(--c1)}.clip label{color:var(--mut);font-size:12.5px}.clip label{display:flex;align-items:center;gap:8px;cursor:pointer}.clip .r{display:flex;gap:8px;margin-top:10px}.clip .r>div{flex:1}
    .clip input[type=text]{width:100%;padding:7px 9px;border-radius:9px;border:1px solid var(--ln);background:var(--c1);color:#fff;direction:ltr;outline:none}
    .clip button.n{margin-top:6px;padding:3px 8px;border-radius:8px;border:0;background:var(--ln);color:var(--fg2);font-size:11px;cursor:pointer}
    .go{width:100%;padding:13px;border:0;border-radius:14px;cursor:pointer;color:#fff;font-weight:800;font-size:15px;background:linear-gradient(135deg,#2f7bff,#19d3e8);box-shadow:0 12px 28px -12px #2f7bff;transition:transform .2s}.go:hover{transform:translateY(-2px)}.go:active{transform:scale(.97)}.go:disabled{opacity:.6}
    .sec{width:100%;margin-top:8px;padding:9px;border-radius:12px;border:1px solid var(--ln);background:transparent;color:var(--fg2);cursor:pointer}
    .c{text-align:center;padding:10px 4px}.c h3{margin:6px 0 4px;font-size:15px}.c p{margin:0 0 14px;color:var(--mut)}
    .sk{border-radius:12px;background:linear-gradient(100deg,var(--c1) 30%,var(--ln) 50%,var(--c1) 70%);background-size:300% 100%;animation:sk 1.3s linear infinite}@keyframes sk{to{background-position:-300% 0}}
    .bar{height:8px;border-radius:99px;background:var(--ln);overflow:hidden;margin:10px 0 6px}.bar i{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#2f7bff,#19d3e8);transition:width .5s}
    .ok{color:#3dd68c;font-weight:700}.err{color:#ff5c6c}
    .med{display:flex;gap:8px;align-items:center;padding:8px 10px;border-radius:11px;border:1.5px solid var(--ln);background:var(--c1);cursor:pointer;margin-bottom:6px;font-size:12px}.med.on{border-color:#2f7bff;background:rgba(47,123,255,.18)}
    .opt{display:flex;gap:8px;align-items:center;padding:9px 10px;border-radius:14px;border:1.5px solid var(--ln);background:var(--c1);margin-bottom:7px;font-size:12.5px;min-width:0;animation:rowin .32s both;animation-delay:calc(var(--i,0)*45ms);transition:border-color .2s,transform .2s}.opt:hover{border-color:#2f7bff;transform:translateY(-1px)}
    .opt em{font-style:normal;background:#2f7bff;color:#fff;border-radius:7px;padding:2px 8px;font-size:11px;font-weight:800;flex:none}
    .opt .mid{flex:1 1 70px;min-width:0}.opt .mid b{display:block;font-size:14.5px;overflow-wrap:anywhere}.opt .mt{color:var(--mut);font-size:10.5px;overflow-wrap:anywhere;line-height:1.35}
    .opt .sz{flex:none;font-weight:700;font-size:12.5px;color:var(--fg2);text-align:end;max-width:84px;white-space:normal}.opt .sz.ex{color:#2fb877}
    .opt button{flex:none;border:0;cursor:pointer;font-weight:700;font-size:12px}
    .opt .dl{padding:7px 13px;border-radius:10px;color:#fff;background:linear-gradient(135deg,#2f7bff,#19d3e8)}.opt .dl:disabled{opacity:.75;background:#2a8f5f}
    .opt .pv{width:30px;height:30px;border-radius:9px;background:var(--c1);color:var(--fg);border:1px solid var(--ln);display:flex;align-items:center;justify-content:center}.opt .pv:hover{background:#2f7bff;color:#fff}.opt .pv.busy{animation:sk 1s infinite}
    .med em{font-style:normal;background:#2f7bff;color:#fff;border-radius:6px;padding:0 6px;font-size:10.5px}.med span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.med small{color:#ffb4b4;font-size:10px}`;
  let panelFab = null, phost = null, proot = null, P = null, poll = null, outside = null, token = 0, idmTimer = null;
  const $ = (s) => proot && proot.querySelector(s);
  function closePanel() { panelFab = null; token++; clearInterval(poll); poll = null; clearInterval(idmTimer); idmTimer = null; if (outside) { document.removeEventListener('mousedown', outside, true); outside = null; } if (phost) { phost.remove(); phost = proot = null; } for (const f of fabs.values()) f.btn.classList.remove('on'); }
  function position() {
    if (!phost || !panelFab) return; const p = $('.p'); const r = panelFab.btn.getBoundingClientRect(); const w = Math.min(370, innerWidth - 20);
    let left = Math.max(10, Math.min(r.right - w, innerWidth - w - 10)); let top = r.bottom + 10; const h = p.offsetHeight;
    if (top + h > innerHeight - 10) top = Math.max(10, innerHeight - h - 10);
    p.style.left = left + 'px'; p.style.top = top + 'px'; p.style.setProperty('--ox', Math.max(0, Math.min(w, r.left + r.width / 2 - left)) + 'px'); p.style.setProperty('--oy', Math.max(0, r.top - top) + 'px');
  }
  function body(html) {
    if (!proot) return; const p = $('.p');
    p.innerHTML = `<div class="h"><img src="${chrome.runtime.getURL('icons/32.png')}" width="22" height="22" style="border-radius:6px"><b>Afaq Downloader</b><button class="x" title="${esc(t('close'))}">✕</button></div>${html}`;
    p.querySelector('.x').onclick = closePanel; position(); return p;
  }
  function openPanel() {
    if (!tgt || !activeFab) return;
    panelFab = activeFab; activeFab.btn.classList.add('on');
    P = { tgt, url: tgt.url, mode: 'video', height: null, container: 'mp4', afmt: 'mp3', kbps: null, clip: false, start: '0:00', end: '', title: document.title, thumb: '', by: '', dur: 0, an: null, media: [], pick: null };
    phost = document.createElement('afaq-dl-panel'); proot = phost.attachShadow({ mode: 'open' });
    proot.innerHTML = `<style>${PCSS}</style><div class="p"></div>`;
    phost.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
    document.documentElement.appendChild(phost); $('.p').style.pointerEvents = 'auto'; applyTheme();
    outside = (e) => { const path = e.composedPath(); if (!path.includes(phost) && !(panelFab && path.includes(panelFab.host))) closePanel(); };
    document.addEventListener('mousedown', outside, true);
    start();
  }
  async function start() {
    const my = ++token;
    const og = document.querySelector('meta[property="og:image"]'); P.thumb = og ? og.content : '';
    P.title = (document.querySelector('meta[property="og:title"]') || {}).content || document.title.replace(/^\(\d+\)\s*/, '').replace(/\s*[-–]\s*YouTube.*$/, '');
    if (P.tgt.kind === 'generic' || idmMode()) {      // every site except YouTube/Facebook gets the IDM-style list, whatever kind the page was recognised as
      const r = await send({ type: 'media' }); P.media = r.items || [];
      const hint = P.tgt.el ? (P.tgt.el.currentSrc || P.tgt.el.src || '') : (P.tgt.kind === 'video' ? P.tgt.url : '');
      const pathOf = (u) => { try { const x = new URL(u); return x.hostname + x.pathname; } catch { return u; } };
      if (P.media.length) { const pl = hint && P.media.find((m) => pathOf(m.url) === pathOf(hint)); P.pick = pl || P.media[0]; P.url = P.pick.url; }
      else if (hint && /^https?:/.test(hint)) { P.url = hint; }
      if (P.tgt.el && P.tgt.el.duration && isFinite(P.tgt.el.duration)) P.dur = P.tgt.el.duration;
      if (idmMode()) return idmStart(my, hint);
    }
    if (P.tgt.kind === 'list') { body(`<div class="sk" style="height:90px;margin-bottom:10px"></div><div class="lbl">${esc(t('reading'))}</div>`); return analyze(my); }
    renderMain();                                  // instantly: the panel is usable before anything is analysed
    send({ type: 'quick', url: P.url }).then((q) => { if (my !== token || !q || !q.ok) return; if (q.title) P.title = q.title; if (q.by) P.by = q.by; if (q.thumb) P.thumb = q.thumb; refreshHead(); });
    analyze(my);
  }
  async function analyze(my) {
    P.an = null; P.anState = 'busy'; refreshQual();
    // YouTube: the page's own player already knows every quality and its exact size: instant, no network, no app needed
    if (P.tgt.kind === 'video' && YT.test(location.hostname)) {
      const f = await pageCard(P.url);
      if (my !== token || !phost) return;
      if (f) {
        P.an = f; P.anState = 'ok'; if (f.title) P.title = f.title; if (f.by) P.by = f.by; if (f.dur) { P.dur = f.dur; if (!P.end) P.end = hms(f.dur); }
        refreshHead(); refreshQual();
        send({ type: 'warm', url: P.url });                    // the app prepares the download in the background (only if it is already running)
        return;
      }
    }
    const slowT = setTimeout(() => { if (my === token && P.anState === 'busy') { P.anState = 'slow'; refreshQual(); } }, 12000);   // never leave the user staring at a skeleton
    const pageUrl = location.href.split('#')[0], ref = location.href;
    const good = (x) => x && x.ok && !x.playlist && ((x.vopts && x.vopts.length) || (x.aopts && x.aopts.has));
    let r;
    if (P.tgt.kind === 'generic' && P.pick && P.forced) {
      r = await send({ type: 'analyze', url: P.pick.url, referer: ref }); P.url = P.pick.url;                // the user chose this one
    } else if (P.tgt.kind === 'generic' && P.pick && P.pick.url !== pageUrl) {
      // a site yt-dlp knows (Facebook, Vimeo ...) is best read from its page; any other site from the stream the player really loads
      const pPage = send({ type: 'analyze', url: pageUrl }), pCand = send({ type: 'analyze', url: P.pick.url, referer: ref });
      const rp = await Promise.race([pPage, new Promise((ok) => setTimeout(() => ok(null), 4500))]);
      if (good(rp)) { r = rp; P.url = pageUrl; }
      else {
        const rc = await pCand;
        if (good(rc)) { r = rc; P.url = P.pick.url; }
        else { const rp2 = rp || await pPage; if (good(rp2) || !(rc && rc.ok)) { r = rp2; P.url = pageUrl; } else { r = rc; P.url = P.pick.url; } }
      }
    } else r = await send({ type: 'analyze', url: P.url, referer: P.tgt.kind === 'generic' ? ref : '' });
    clearTimeout(slowT);
    if (my !== token || !phost) return;
    if (P.tgt.kind === 'generic' && !r.ok && !r.offline && P.url !== pageUrl && !/app-not-reachable|timeout|Specified native|not found/i.test(r.error || '')) {
      P.url = pageUrl; r = await send({ type: 'analyze', url: P.url });                  // the caught stream could not be read: let the app work from the page itself
      if (my !== token || !phost) return;
    }
    if (r.offline || (!r.ok && /app-not-reachable|timeout|Specified native|not found/i.test(r.error || ''))) return renderOffline();
    if (!r.ok) { P.anState = 'fail'; P.anErr = r.error || ''; return refreshQual(); }
    P.an = r; P.anState = 'ok'; if (r.title) P.title = r.title; if (r.by) P.by = r.by; if (r.thumb) P.thumb = r.thumb; if (r.dur) { P.dur = r.dur; if (!P.end) P.end = hms(r.dur); }
    if (r.playlist) return renderList(); refreshHead(); refreshQual();
  }
  /* what the YouTube page itself holds for this video, turned into the same card the app would give (exact bytes per quality) */
  function pageData(id) {
    return new Promise((resolve) => {
      const done = (v) => { clearTimeout(tm); removeEventListener('afaq-yt-res', on); resolve(v); };
      const on = (e) => { try { done(JSON.parse(e.detail)); } catch { done(null); } };
      const tm = setTimeout(() => done(null), 1200);
      addEventListener('afaq-yt-res', on);
      dispatchEvent(new CustomEvent('afaq-yt-req', { detail: JSON.stringify({ id }) }));
    });
  }
  async function pageCard(url) {
    let id = ''; try { const u = new URL(url); id = u.searchParams.get('v') || (u.pathname.match(/^\/(shorts|live)\/([\w-]{6,})/) || [])[2] || ''; } catch {}
    if (!id) return null;
    const d = await pageData(id);
    if (!d || d.live || !(d.fm || []).length) return null;
    const aud = d.fm.filter((f) => /^audio\//.test(f.mime) && +f.len > 0).sort((a, b) => ((/mp4a/.test(b.mime) ? 1 : 0) - (/mp4a/.test(a.mime) ? 1 : 0)) || (b.br - a.br));
    const bestA = aud[0];
    const byH = new Map();
    for (const f of d.fm) {
      if (!/^video\//.test(f.mime) || !f.h || !(+f.len > 0)) continue;
      const cur = byH.get(f.h); const avc = /avc1/.test(f.mime);
      if (!cur) { byH.set(f.h, f); continue; }
      const cavc = /avc1/.test(cur.mime);
      const better = f.h <= 1080 && avc !== cavc ? avc : f.fps !== cur.fps ? f.fps > cur.fps : f.br > cur.br;
      if (better) byH.set(f.h, f);
    }
    if (!byH.size) return null;                              // sizes not published for this video: the app will find them
    const vopts = [...byH.keys()].sort((a, b) => b - a).map((h) => {
      const f = byH.get(h);
      return { h, label: h + 'p' + (f.fps >= 50 ? Math.round(f.fps) : ''), fps: f.fps || 0, vid: String(f.itag), aid: bestA ? String(bestA.itag) : '', bytes: +f.len + (bestA ? +bestA.len : 0), exact: true };
    });
    const abr = bestA ? Math.round((bestA.abr || bestA.br) / 1000) : 128;
    const std = [64, 96, 128, 160, 192, 256, 320]; let cap = 320; for (const s of std) if (s + 1 >= abr) { cap = s; break; }
    return { ok: true, fast: true, title: d.title || '', by: d.author || '', dur: d.len || 0, vopts, aopts: { has: !!bestA, srcAbr: abr, choices: std.filter((s) => s <= cap) } };
  }
  function headHTML() {
    const th = P.thumb ? `<div class="thumb"><img src="${esc(P.thumb)}" referrerpolicy="no-referrer" alt="">${P.dur ? `<span>${ltr(hms(P.dur))}</span>` : ''}</div>` : '';
    const sub = [P.by, !P.thumb && P.dur ? ltr(hms(P.dur)) : ''].filter(Boolean).join(' · ');
    return `<div class="media">${th}<div class="meta"><div class="ti" dir="auto">${esc(P.title)}</div><div class="by">${esc(sub)}</div></div></div>`;
  }
  function refreshHead() { const h = $('#head'); if (h) h.innerHTML = headHTML(); position(); }
  const VF = ['mp4', 'mkv', 'webm', 'mov', 'avi', 'wmv', 'ts'], AF = ['mp3', 'm4a', 'aac', 'opus', 'ogg', 'flac', 'wav', 'wma', 'aiff'];
  function qualHTML() {
    const an = P.an;
    const fm = (P.mode === 'audio' ? AF : VF), cur = P.mode === 'audio' ? P.afmt : P.container, def = P.mode === 'audio' ? 'mp3' : 'mp4';
    let h = `<div class="lbl">${esc(t('quality'))}</div><div class="chips">`;
    if (P.mode === 'video') {
      h += `<button class="chip q ${P.height == null ? 'on' : ''}" data-h=""><b>${esc(t('best'))}</b><small>&nbsp;</small></button>`;
      for (const q of (an && an.vopts) || []) h += `<button class="chip q ${P.height === q.h ? 'on' : ''}" data-h="${q.h}"><b>${esc(q.label || q.h + 'p')}</b><small class="${q.exact ? 'ex' : ''}">${q.bytes ? (q.exact ? '' : '~') + bytes(q.bytes) : '&nbsp;'}</small></button>`;
    } else {
      const ch = (an && an.aopts && an.aopts.choices) || [];
      h += `<button class="chip q ${P.kbps == null ? 'on' : ''}" data-k=""><b>${esc(t('best'))}</b><small>&nbsp;</small></button>`;
      for (const k of ch) h += `<button class="chip q ${P.kbps === k ? 'on' : ''}" data-k="${k}"><b>${ltr(k + ' kbps')}</b><small>&nbsp;</small></button>`;
    }
    h += '</div>';
    if (P.anState === 'slow') h += `<div class="lbl" style="margin-top:-6px">${esc(t('slow'))}</div>`;
    if (P.anState === 'busy') h += `<div class="sk" style="height:12px;width:70%;margin:-6px 0 12px"></div>`;
    // (no format picker: the extension downloads what the site offers, as MP4 / MP3)
    return h;
  }
  // the big button says what you will get, including the real size
  function goLabel() {
    let sz = '';
    if (P.mode === 'video' && P.an && P.an.vopts && P.an.vopts.length) { const q = P.height == null ? P.an.vopts[0] : P.an.vopts.find((x) => x.h === P.height); if (q && q.bytes) sz = ' · ' + (q.exact ? '' : '~') + bytes(q.bytes); }
    return t('dl') + sz;
  }
  function refreshQual() { const q = $('#qual'); if (q) { q.innerHTML = qualHTML(); const g = $('#go'); if (g && !g.disabled) g.textContent = goLabel(); position(); } }
  // one clear line per REAL video on the page: format, quality, size, length (never the pieces a player downloads)
  function candLabel(m) {
    const fmt = m.kind === 'hls' || m.kind === 'dash' ? (AR ? 'بث' : 'Stream') : (m.ext || (m.kind === 'audio' ? 'mp3' : 'mp4')).toUpperCase();
    const q = m.maxH ? (m.nq > 1 ? m.minH + 'p – ' + m.maxH + 'p' : m.maxH + 'p') : '';
    const sz = m.size && m.kind !== 'hls' && m.kind !== 'dash' ? bytes(m.size) : '';
    return { fmt, rest: [q, sz, m.dur ? hms(m.dur) : ''].filter(Boolean).join(' · '), audio: m.kind === 'audio' };
  }
  function mediaHTML() {
    if (P.tgt.kind !== 'generic' || P.media.length < 2) return '';
    return `<div class="lbl">${esc(t('found'))}</div>` + P.media.slice(0, 5).map((m, i) => { const c = candLabel(m); return `<div class="med ${P.pick && P.pick.url === m.url ? 'on' : ''}" data-i="${i}"><em>${esc(c.fmt)}</em><span dir="auto">${esc(c.rest || (c.audio ? t('audio') : t('video')))}</span>${m.drm ? '<small>DRM</small>' : ''}</div>`; }).join('') + '<div style="height:8px"></div>';
  }

  /* ---------- every site except YouTube / Facebook: an IDM-style list of what the page really offers ---------- */
  function idmMode() { return !!P.tgt && P.tgt.kind !== 'list' && P.tgt.kind !== 'story' && !isYT() && !isFB(); }
  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const keyOf = (u) => { try { const x = new URL(u); return x.hostname + x.pathname; } catch { return u; } };
  const FAILRX = /app-not-reachable|timeout|Specified native|not found/i;
  function idmAdd(c) {
    if (P.cands.some((x) => keyOf(x.url) === keyOf(c.url))) return;
    c.state = 'busy'; P.cands.push(c);
    send({ type: 'analyze', url: c.url, referer: c.page ? '' : location.href }).then((r) => {
      if (!phost) return;
      if (r && (r.offline || (!r.ok && FAILRX.test(r.error || '')))) { P.offline = true; return idmRefresh(); }
      c.an = r && r.ok && !r.playlist ? r : null; c.state = c.an ? 'ok' : 'fail';
      if (c.an) { if (c.an.thumb && !P.thumb) P.thumb = c.an.thumb; if (c.an.dur) P.dur = P.dur || c.an.dur; if (c.an.title && !P.titleSet) { P.title = c.an.title; P.titleSet = true; refreshHead(); } }
      idmRefresh(); idmPageFallback();
    });
    idmRefresh();
  }
  // nothing readable from the caught streams: let the app read the page itself
  function idmPageFallback() {
    if (P.pageTried || P.cands.some((c) => c.state === 'busy') || P.cands.some((c) => c.an && ((c.an.vopts && c.an.vopts.length) || (c.an.aopts && c.an.aopts.has)))) return;
    P.pageTried = true; const u = location.href.split('#')[0];
    send({ type: 'analyze', url: u }).then((r) => { if (!phost || !r || !r.ok || r.playlist || !((r.vopts && r.vopts.length) || (r.aopts && r.aopts.has))) return; P.cands.push({ url: u, an: r, state: 'ok', page: true }); idmRefresh(); });
  }
  // rows: one per REAL option. Sizes come from the app's reading (exact when the site tells, "~" when it is an estimate); a manifest's own numbers fill in when the app could not read it.
  function idmRows() {
    const okAny = P.cands.some((c) => c.an && ((c.an.vopts && c.an.vopts.length) || (c.an.aopts && c.an.aopts.has)));
    const pageOk = P.cands.some((c) => c.page && c.an && c.an.vopts && c.an.vopts.length);
    const rows = [];
    P.cands.forEach((c, ci) => {
      const a = c.an, m = c.m || {};
      if (pageOk && !c.page) return;                                   // the page itself was read fully: the loose streams are only pieces of it
      if (a && a.vopts && a.vopts.length) { a.vopts.forEach((q) => rows.push({ ci, kind: 'video', q, bytes: q.bytes || 0, exact: !!q.exact, dur: a.dur || m.dur || 0 })); return; }
      if (a && a.aopts && a.aopts.has) { rows.push({ ci, kind: 'audio', bytes: 0, exact: false, dur: a.dur || m.dur || 0 }); return; }
      if (c.state === 'busy') { if (!okAny) rows.push({ ci, skel: true }); return; }
      if (okAny) return;                                               // others were read: an unreadable leftover is noise
      const d = m.dur || 0;
      if (m.vars && m.vars.length) { m.vars.forEach((v) => rows.push({ ci, kind: 'video', q: { h: v.h, label: v.h + 'p' }, bytes: v.bw && d ? Math.round(v.bw * d / 8) : 0, exact: false, dur: d, unverified: true })); return; }
      const progressive = m.kind === 'video' || m.kind === 'audio';
      rows.push({ ci, kind: m.kind === 'audio' ? 'audio' : 'video', best: true, bytes: progressive && m.size > 200000 ? m.size : 0, exact: progressive && m.size > 200000, dur: d, unverified: true });
    });
    // identical qualities of the same video appear once
    const seen = new Set();
    return rows.filter((r) => { if (r.skel) return true; const k = r.kind + (r.q ? r.q.h : 'b') + '|' + Math.round((r.bytes || 0) / 4e6); if (seen.has(k)) return false; seen.add(k); return true; });
  }
  const PLAY = '<svg viewBox="0 0 24 24" width="14" height="14"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
  function idmHTML() {
    const rows = P.rows = idmRows(); let h = '';
    rows.forEach((r, i) => {
      if (r.skel) { h += `<div class="opt" style="--i:${i}"><div class="sk" style="height:22px;flex:1"></div></div>`; return; }
      const c = P.cands[r.ci];
      const ql = r.kind === 'audio' ? t('audio') : r.q ? (r.q.label || r.q.h + 'p') : t('bestAvail');
      const sz = r.bytes ? (r.exact ? '' : '~') + bytes(r.bytes) : t('sizeUnknown');
      const meta = [r.dur ? ltr(hms(r.dur)) : '', r.bytes ? (r.exact ? t('exact') : t('est')) : '', hostOf(c.url)].filter(Boolean).join(' · ');
      h += `<div class="opt" style="--i:${i}"><em>${r.kind === 'audio' ? 'MP3' : 'MP4'}</em>
        <div class="mid"><b>${ltr(ql)}</b><div class="mt">${esc(meta)}</div></div>
        <div class="sz ${r.exact ? 'ex' : ''}">${ltr(sz)}</div>
        <button class="pv" data-p="${i}" title="${esc(t('preview'))}">${PLAY}</button>
        <button class="dl" data-r="${i}" ${r.sent ? 'disabled' : ''}>${esc(r.sent ? t('sent') : t('dl'))}</button></div>`;
    });
    if (!rows.length) h = `<div class="lbl" style="padding:6px 2px 14px">${esc(t('idmNone'))}</div>`;
    return h;
  }
  function idmRefresh() { const l = $('#idmList'); if (l) { l.innerHTML = P.offline ? '' : idmHTML(); position(); } if (P.offline) renderOffline(); }
  async function idmStart(my, hint) {
    P.cands = []; P.rows = [];
    const p = body(`<div id="head">${headHTML()}</div><div class="lbl">${esc(t('idmHead'))}</div><div id="idmList"></div>`);
    p.addEventListener('click', (e) => { const b = e.target.closest('button[data-r]'); if (b) return idmGo(+b.dataset.r); const v = e.target.closest('button[data-p]'); if (v) idmPreview(+v.dataset.p); });
    ['keydown', 'keyup', 'keypress'].forEach((ev) => p.addEventListener(ev, (e) => e.stopPropagation()));
    const addAll = (list) => list.slice(0, 6).forEach((m) => idmAdd({ url: m.url, m }));
    if (P.tgt.kind === 'video' && /^https?:/.test(P.tgt.url || '')) idmAdd({ url: P.tgt.url, m: { kind: 'video' }, page: true });      // a recognised video page (Vimeo, Instagram...) is read by its page address first
    if (P.media.length) addAll(P.pick ? [P.pick].concat(P.media.filter((m) => m !== P.pick)) : P.media); else if (hint && /^https?:/.test(hint)) idmAdd({ url: hint, m: { kind: 'video' } });
    else idmRefresh();
    send({ type: 'quick', url: P.pick ? P.pick.url : P.url }).then((q) => { if (my !== token || !q || !q.ok) return; if (q.title) { P.title = q.title; P.titleSet = true; } if (q.by) P.by = q.by; if (q.thumb) P.thumb = q.thumb; refreshHead(); });
    clearInterval(idmTimer);
    idmTimer = setInterval(async () => {                                   // new streams caught while the window is open join the list
      if (!phost) return clearInterval(idmTimer);
      const r = await send({ type: 'media', fast: true }); if (!phost) return;
      (r.items || []).slice(0, 8).forEach((m) => { if (P.cands.length < 8 && !P.cands.some((c) => keyOf(c.url) === keyOf(m.url))) idmAdd({ url: m.url, m }); });
    }, 2500);
  }
  async function idmPreview(i) {
    const r = P.rows[i]; if (!r) return; const c = P.cands[r.ci];
    const b = $(`button[data-p="${i}"]`); if (b) b.classList.add('busy');
    const res = await send({ type: 'preview', url: c.url, referer: c.page ? '' : location.href });
    if (res && res.offline) { P.offline = true; return idmRefresh(); }
    if (b) setTimeout(() => b.classList.remove('busy'), 1200);
  }
  async function idmGo(i) {
    const r = P.rows[i]; if (!r || r.sent) return; const c = P.cands[r.ci];
    const sel = r.kind === 'audio' ? { kind: 'audio', fmt: P.afmt } : { kind: 'video', height: r.q ? r.q.h : null, container: 'mp4' };
    if (r.q && r.q.vid) { sel.vid = r.q.vid; sel.aid = r.q.aid || ''; sel.bytes = r.q.bytes; sel.exact = !!r.q.exact; }
    r.sent = true; idmRefresh();
    const res = await send({ type: 'download', payload: { url: c.url, title: P.title, thumb: P.thumb, sel, clip: null, referer: c.page ? '' : location.href, ua: navigator.userAgent } });
    if (res && res.offline) { r.sent = false; P.offline = true; return idmRefresh(); }
    if (!res || !res.ok) { r.sent = false; idmRefresh(); }
  }


  function renderMain() {
    const p = body(`<div id="head">${headHTML()}</div>${mediaHTML()}
      <div class="seg"><button data-mode="video" class="${P.mode === 'video' ? 'on' : ''}">${esc(t('video'))}</button><button data-mode="audio" class="${P.mode === 'audio' ? 'on' : ''}">${esc(t('audio'))}</button></div>
      <div id="qual">${qualHTML()}</div>
      <div class="clip"><label><input type="checkbox" id="clipOn" ${P.clip ? 'checked' : ''}> ${esc(t('clip'))}</label>
        <div class="r" id="clipRow" ${P.clip ? '' : 'hidden'}><div><div class="lbl" style="margin-bottom:4px">${esc(t('from'))}</div><input type="text" id="cs" value="${esc(P.start)}"><button class="n" id="csNow">${esc(t('now'))}</button></div>
        <div><div class="lbl" style="margin-bottom:4px">${esc(t('to'))}</div><input type="text" id="ce" value="${esc(P.end)}"><button class="n" id="ceNow">${esc(t('now'))}</button></div></div></div>
      <div class="foot"><button class="go" id="go">${esc(goLabel())}</button></div>`);
    p.addEventListener('click', (e) => {
      const m = e.target.closest('[data-mode]'); if (m) { P.mode = m.dataset.mode; p.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b === m)); refreshQual(); return; }
      const q = e.target.closest('.chip.q'); if (q) { if (P.mode === 'audio') P.kbps = q.dataset.k === '' ? null : +q.dataset.k; else P.height = q.dataset.h === '' ? null : +q.dataset.h; refreshQual(); return; }
      const md = e.target.closest('.med'); if (md) { P.pick = P.media[+md.dataset.i]; P.url = P.pick.url; P.forced = true; p.querySelectorAll('.med').forEach((x) => x.classList.toggle('on', x === md)); P.height = null; P.an = null; analyze(++token); return; }
      const v = P.tgt.el || document.querySelector('video');
      if (e.target.id === 'csNow' && v) { $('#cs').value = P.start = hms(v.currentTime); return; }
      if (e.target.id === 'ceNow' && v) { $('#ce').value = P.end = hms(v.currentTime); return; }
      if (e.target.id === 'go') return go();
    });
    p.addEventListener('change', (e) => { if (e.target.id === 'fmtSel') { if (P.mode === 'audio') P.afmt = e.target.value; else P.container = e.target.value; } });
    p.querySelector('#clipOn').onchange = (e) => { P.clip = e.target.checked; $('#clipRow').hidden = !P.clip; $('.clip').classList.toggle('on', P.clip); position(); };
    p.querySelector('#cs').oninput = (e) => (P.start = e.target.value); p.querySelector('#ce').oninput = (e) => (P.end = e.target.value);
    ['keydown', 'keyup', 'keypress'].forEach((ev) => p.addEventListener(ev, (e) => e.stopPropagation()));
  }
  async function go() {
    const btn = $('#go'); let clip = null;
    if (P.clip) { const a = parseTime(P.start), b = parseTime(P.end); if (a == null || b == null || b <= a) { btn.textContent = t('invalid'); setTimeout(() => btn && (btn.textContent = goLabel()), 1800); return; } clip = { start: P.start, end: P.end }; }
    btn.disabled = true;
    const sel = P.mode === 'audio' ? { kind: 'audio', fmt: P.afmt, kbps: P.kbps || undefined } : { kind: 'video', height: P.height, container: P.container };
    if (P.mode === 'video' && P.an && P.an.vopts && P.an.vopts.length) {            // the exact streams (and bytes) the panel showed: size on screen = size on disk
      const q = P.height == null ? P.an.vopts[0] : P.an.vopts.find((x) => x.h === P.height);
      if (q && q.vid) { sel.vid = q.vid; sel.aid = q.aid || ''; sel.bytes = q.bytes; sel.exact = !!q.exact; }
    }
    const r = await send({ type: 'download', payload: { url: P.url, title: P.title, thumb: P.thumb, sel, clip, referer: P.tgt.kind === 'generic' ? location.href : '', ua: navigator.userAgent } });
    if (r.ok) renderAdded(r.id); else if (r.offline) renderOffline(); else { btn.disabled = false; btn.textContent = (r.error || t('fail')).slice(0, 60); }
  }
  function renderAdded(id) {
    const p = body(`<div class="c"><div style="font-size:36px">✅</div><h3 class="ok">${esc(t('added'))}</h3><p dir="auto" style="margin:0">${esc(P.title)}</p><div class="bar"><i id="pb"></i></div><div id="ps" style="color:#98a0c4;font-size:12px">&nbsp;</div><button class="sec" id="openapp">${esc(t('open'))}</button></div>`);
    p.querySelector('#openapp').onclick = () => send({ type: 'open', url: '' });
    clearInterval(poll);
    poll = setInterval(async () => {
      const r = await send({ type: 'tasks' }); if (!phost) return clearInterval(poll);
      const tk = (r.tasks || []).find((x) => x.id === id); if (!tk) return; const pb = $('#pb'), ps = $('#ps'); if (!pb) return;
      pb.style.width = Math.round((tk.pct || 0) * 100) + '%';
      ps.textContent = (t(tk.status) !== tk.status ? t(tk.status) : tk.status) + (tk.status === 'downloading' ? ' ' + ltr(Math.round((tk.pct || 0) * 100) + '%') : '');
      if (tk.status === 'done') { ps.className = 'ok'; ps.textContent = t('done'); clearInterval(poll); }
      if (tk.status === 'failed') { ps.className = 'err'; ps.textContent = t('failed'); clearInterval(poll); }
    }, 1000);
  }
  function renderList() {
    const a = P.an || {};
    const p = body(`<div class="c"><div style="font-size:34px">📚</div><h3>${esc(a.title || P.title)}</h3><p>${a.count != null ? esc(a.count + ' ' + t('items')) : ''}</p><button class="go" id="all">${esc(t('all'))}</button><button class="sec" id="pick">${esc(t('choose'))}</button></div>`);
    p.querySelector('#all').onclick = async (e) => { e.target.disabled = true; const r = await send({ type: 'download', payload: { url: P.url, playlist: true, sel: { kind: 'video', height: null } } }); if (r.ok) renderAdded(''); else if (r.offline) renderOffline(); else e.target.disabled = false; };
    p.querySelector('#pick').onclick = async () => { await send({ type: 'open', url: P.url }); closePanel(); };
  }
  function renderOffline() {
    const p = body(`<div class="c"><div style="font-size:34px">🔌</div><h3>${esc(t('off'))}</h3><p>${esc(t('offSub'))}</p><button class="go" id="retry">${esc(t('retry'))}</button></div>`);
    p.querySelector('#retry').onclick = () => start();
  }

  /* ---------- lifecycle ---------- */
  const sayTip = (f, x) => say(f, x);
  let scanT = 0; const soon = () => { clearTimeout(scanT); scanT = setTimeout(scan, 250); };
  addEventListener('resize', () => { position(); soon(); });
  document.addEventListener('fullscreenchange', () => { closePanel(); layout(); soon(); });
  addEventListener('yt-navigate-finish', soon); addEventListener('popstate', () => setTimeout(scan, 300));
  let lastHref = location.href;
  new MutationObserver(() => { if (location.href !== lastHref) { lastHref = location.href; soon(); } }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('play', soon, true); document.addEventListener('loadedmetadata', soon, true);
  setInterval(scan, 1500); setInterval(applyTheme, 2500); applyTheme(); scan();
  // pages whose player we cannot see (cross-origin frames, canvas players): watch what the network sniffer caught
  setInterval(async () => { if (fabs.size) return; const r = await send({ type: 'media', fast: true }); const n = (r.items || []).length; if (n !== tabMedia) { tabMedia = n; scan(); } }, 2500);
})();
