'use strict';
/**
 * Afaq Downloader - service worker.
 *  - talks to the desktop app over plain HTTP on 127.0.0.1 (answers in milliseconds, nothing to register). Native Messaging is only the
 *    "doorbell": when the app is not running it starts it, then the HTTP channel takes over;
 *  - sniffs media requests (mp4 / webm / m3u8 / mpd / mp3 ...) per tab so ANY site's video can be caught, like IDM;
 *  - answers the page panel and the popup.
 */
const HOST = 'com.afaq.downloader';
const PORTS = [47865, 47866, 47867, 47868, 47869, 47870, 47871, 47872, 47873, 47874];
let port = 0;                                   // the port the app answered on last time

function native(msg, ms = 30000) {
  return new Promise((resolve) => {
    let done = false;
    const t = setTimeout(() => { if (!done) { done = true; resolve({ ok: false, offline: true, error: 'timeout' }); } }, ms);
    try {
      chrome.runtime.sendNativeMessage(HOST, msg, (r) => {
        if (done) return; done = true; clearTimeout(t);
        if (chrome.runtime.lastError || !r) return resolve({ ok: false, offline: true, error: (chrome.runtime.lastError && chrome.runtime.lastError.message) || 'no reply' });
        resolve(r);
      });
    } catch (e) { done = true; clearTimeout(t); resolve({ ok: false, offline: true, error: String(e) }); }
  });
}

// null = nobody listens (app not running); {ok:false,timeout:true} = it listens but did not answer in time
async function http(msg, ms) {
  const order = port ? [port, ...PORTS.filter((x) => x !== port)] : PORTS;
  for (const p of order) {
    try {
      const r = await fetch(`http://127.0.0.1:${p}/cmd`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(msg), signal: AbortSignal.timeout(p === port ? ms : Math.min(ms, 3000)) });
      const j = await r.json(); port = p; return j;
    } catch (e) {
      if (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) return { ok: false, timeout: true, error: 'timeout' };
      if (p === port) port = 0;
    }
  }
  return null;
}

// One call for everything. launch=false never starts the app (status checks, heartbeat).
async function call(msg, ms = 20000, launch = true) {
  let r = await http(msg, ms);
  if (r) return r;
  if (!launch) return { ok: false, offline: true, error: 'app-not-running' };
  const n = await native({ cmd: 'ping' }, 35000);                // the helper starts the app and waits until it is ready
  if (!n.ok) return { ok: false, offline: true, error: n.error || 'app-not-reachable' };
  r = await http(msg, ms);
  return r || { ok: false, offline: true, error: 'app-not-reachable' };
}

/* ---------------------------------------------------------------- url helpers */
const YT = /(^|\.)youtube\.com$/;
const isListUrl = (u) => { try { const x = new URL(u); if (!YT.test(x.hostname)) return false; return /\/playlist$/.test(x.pathname) || /^\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)(\/(videos|shorts|streams|playlists))?\/?$/.test(x.pathname) || (x.searchParams.has('list') && !x.searchParams.has('v')); } catch { return false; } };
const ytId = (u) => { try { const x = new URL(u); if (x.hostname === 'youtu.be') return x.pathname.slice(1); if (YT.test(x.hostname)) { if (x.searchParams.get('v')) return x.searchParams.get('v'); const m = x.pathname.match(/^\/(shorts|embed|live)\/([\w-]{6,})/); return m && m[2]; } } catch {} return null; };
const toSec = (s) => { if (s == null || s === '') return null; const p = String(s).split(':').map(Number); if (p.some(isNaN)) return null; return p.reduce((a, b) => a * 60 + b, 0); };

/* ---------------------------------------------------------------- media sniffer
 * Like IDM: the user must see the REAL videos of the page (format, quality, size), never the pieces a player downloads to build one.
 *  - segments (.ts / .m4s / init / chunk-N ...), subtitles, thumbnails and ads are dropped;
 *  - an HLS/DASH manifest is read, and the quality playlists that belong to a master are folded into it;
 *  - range requests of one progressive file count once. */
const MEDIA_EXT = /\.(m3u8|mpd|mp4|m4v|webm|mkv|mov|flv|f4v|3gp|ogv|mpg|mpeg|avi|wmv|mp3|m4a|aac|ogg|opus|wav|ism)(\?|#|$)/i;
const MEDIA_CT = /^(video\/|audio\/|application\/(x-mpegurl|vnd\.apple\.mpegurl|dash\+xml))/i;
const SKIP_HOST = /(^|\.)(googlevideo\.com|doubleclick\.net|googlesyndication\.com|google-analytics\.com|imasdk\.googleapis\.com|adsystem\.com|moatads\.com)$/;
const SEG_EXT = /\.(ts|m4s|m4f|cmfv|cmfa|cmft|fmp4|vtt|webvtt|srt|key|jpg|jpeg|png|webp|gif|svg)(\?|#|$)/i;
const SEG_CT = /^(video\/mp2t|video\/iso\.segment|audio\/aacp?$|image\/|text\/vtt|application\/x-subrip)/i;
const SEG_NAME = /(^|[\/_\-.])(seg(ment)?s?|chunk|frag(ment)?|piece|part)[-_.]?\d+|\/\d{1,6}\.(ts|m4s|aac|mp4)(\?|$)|\/(init|header)[-_.\w]*\.(mp4|m4s|m4a)(\?|$)|[-_]\d+[-_]v\d+[-_]a\d+|\/video\d+\.(ts|m4s)/i;
const RANGE_PARAMS = ['bytestart', 'byteend', 'range', 'rn', 'rbuf', 'sq', 'start_byte', 'end_byte'];
const sniffed = new Map();        // tabId -> Map(key -> item)
const urlKey = (u) => { try { const x = new URL(u); for (const k of RANGE_PARAMS) x.searchParams.delete(k); x.hash = ''; return x.toString(); } catch { return u; } };
const pathKey = (u) => { try { const x = new URL(u); return x.hostname + x.pathname; } catch { return u; } };
const fbAudio = (url) => { try { const e = new URL(url).searchParams.get('efg'); return !!e && /audio/i.test(atob(e.replace(/-/g, '+').replace(/_/g, '/'))); } catch { return false; } };    // Facebook/Instagram name the track kind inside the link
const kindOf = (url, ct) => (fbAudio(url) ? 'audio' : /m3u8|mpegurl/i.test(url + ct) ? 'hls' : /\.mpd|dash\+xml/i.test(url + ct) ? 'dash' : /^audio\/|\.(mp3|m4a|aac|ogg|opus|wav)(\?|$)/i.test(ct + ' ' + url) ? 'audio' : 'video');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function load() { try { const s = await chrome.storage.session.get('sn'); for (const [k, v] of Object.entries(s.sn || {})) sniffed.set(+k, new Map(v)); } catch {} }
const ready = load();
let saveT = null;
function persist() { clearTimeout(saveT); saveT = setTimeout(() => { try { const o = {}; for (const [k, v] of sniffed) o[k] = [...v]; chrome.storage.session.set({ sn: o }); } catch {} }, 400); }
const badgeT = new Map();
function badge(tabId) {                              // the counter on the icon = the real videos, not the requests
  clearTimeout(badgeT.get(tabId));
  badgeT.set(tabId, setTimeout(async () => {
    try { const n = (await cleanList(tabId, 1500)).length; chrome.action.setBadgeText({ tabId, text: n ? String(n) : '' }); chrome.action.setBadgeBackgroundColor({ tabId, color: '#2f7bff' }); } catch {}
  }, 700));
}
function isSegment(url, ct, len) {
  const path = (() => { try { return new URL(url).pathname; } catch { return url; } })();
  if (/\.(m3u8|mpd)$/i.test(path) || /mpegurl|dash\+xml/i.test(ct || '')) return false;
  if (SEG_CT.test(ct || '')) return true;
  if (SEG_EXT.test(path)) return !(/\.ts$/i.test(path) && len > 6e7);      // a whole .ts movie is rare; anything else of these is a piece
  if (SEG_NAME.test(path)) return true;
  if (/\.aac$/i.test(path) && len < 2e6) return true;
  return false;
}
function seen(d, ct, len) {
  if (d.tabId < 0) return;
  let h; try { h = new URL(d.url).hostname; } catch { return; }
  if (SKIP_HOST.test(h) || d.url.startsWith('blob:')) return;
  if (isSegment(d.url, ct, len)) return;
  const big = /octet-stream|binary/i.test(ct || '') && len > 1500000 && /video|media|stream|play|cdn|mp4|file/i.test(d.url);   // players that serve video with a generic content-type
  const ok = MEDIA_EXT.test(d.url) || MEDIA_CT.test(ct || '') || big;
  if (!ok) return;
  const kind = kindOf(d.url, ct || '');
  if (((kind === 'video' && len < 150000) || (kind === 'audio' && len < 20000)) && len) return;                  // ads, pixels, tiny pieces
  ready.then(() => {
    let m = sniffed.get(d.tabId); if (!m) sniffed.set(d.tabId, (m = new Map()));
    if (m.size > 60) m.delete(m.keys().next().value);
    const key = urlKey(d.url), prev = m.get(key);
    m.set(key, { url: key, kind, ct: ct || '', size: Math.max(len || 0, (prev && prev.size) || 0), t: Date.now(), first: prev ? prev.first : Date.now() });
    badge(d.tabId); persist();
  });
}
chrome.webRequest.onHeadersReceived.addListener((d) => {
  let ct = '', len = 0;
  for (const h of d.responseHeaders || []) { const n = h.name.toLowerCase(); if (n === 'content-type') ct = h.value || ''; else if (n === 'content-length') len = Math.max(len, +h.value || 0); else if (n === 'content-range') { const t = /\/(\d+)$/.exec(h.value || ''); if (t) len = +t[1]; } }
  seen(d, ct, len);
}, { urls: ['<all_urls>'], types: ['media', 'xmlhttprequest', 'other'] }, ['responseHeaders']);
chrome.tabs.onUpdated.addListener((id, ch) => { if (ch.status === 'loading' && ch.url) { sniffed.delete(id); chrome.action.setBadgeText({ tabId: id, text: '' }).catch(() => {}); persist(); } });
chrome.tabs.onRemoved.addListener((id) => { sniffed.delete(id); persist(); });

/* what is inside a manifest: qualities, duration, protection */
const insp = new Map();         // url -> Promise<info|null>
const absUrl = (base, u) => { try { return new URL(u, base).toString(); } catch { return u; } };
function parseHls(txt, base) {
  const L = txt.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  if (!L.length || !L[0].startsWith('#EXTM3U')) return null;
  const attr = (line, k) => { const m = new RegExp('[,:]' + k + '=("([^"]*)"|[^,]*)', 'i').exec(line); return m ? (m[2] != null ? m[2] : m[1]) : ''; };
  if (L.some((l) => l.startsWith('#EXT-X-STREAM-INF'))) {
    const variants = [], audios = [];
    for (let i = 0; i < L.length; i++) {
      if (L[i].startsWith('#EXT-X-STREAM-INF')) {
        const res = /^(\d+)x(\d+)$/.exec(attr(L[i], 'RESOLUTION')); const next = L[i + 1] && !L[i + 1].startsWith('#') ? L[i + 1] : '';
        if (next) variants.push({ url: absUrl(base, next), w: res ? +res[1] : 0, h: res ? +res[2] : 0, bw: +attr(L[i], 'AVERAGE-BANDWIDTH') || +attr(L[i], 'BANDWIDTH') || 0 });
      } else if (L[i].startsWith('#EXT-X-MEDIA:') || L[i].startsWith('#EXT-X-I-FRAME-STREAM-INF')) { const u = attr(L[i], 'URI'); if (u) audios.push({ url: absUrl(base, u) }); }
    }
    return { type: 'master', variants, audios, drm: L.some((l) => /METHOD=SAMPLE-AES|KEYFORMAT="?(com\.widevine|com\.microsoft\.playready|com\.apple\.streamingkeydelivery)/i.test(l)) };
  }
  let dur = 0, n = 0, live = true;
  for (const l of L) { if (l.startsWith('#EXTINF:')) dur += parseFloat(l.slice(8)) || 0; else if (!l.startsWith('#')) n++; else if (l.startsWith('#EXT-X-ENDLIST')) live = false; }
  return { type: 'media', dur, segs: n, live, drm: L.some((l) => /METHOD=SAMPLE-AES|KEYFORMAT="?(com\.widevine|com\.microsoft\.playready|com\.apple\.streamingkeydelivery)/i.test(l)) };
}
function parseMpd(txt) {
  if (!/<MPD[\s>]/.test(txt)) return null;
  const dm = /mediaPresentationDuration="P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?"/.exec(txt);
  const dur = dm ? (+dm[1] || 0) * 86400 + (+dm[2] || 0) * 3600 + (+dm[3] || 0) * 60 + (+dm[4] || 0) : 0;
  const variants = [];
  for (const m of txt.matchAll(/<Representation\b[^>]*>/g)) {
    const a = m[0]; const w = /\bwidth="(\d+)"/.exec(a), h = /\bheight="(\d+)"/.exec(a), bw = /\bbandwidth="(\d+)"/.exec(a);
    if (h) variants.push({ w: w ? +w[1] : 0, h: +h[1], bw: bw ? +bw[1] : 0 });
  }
  return { type: 'dash', dur, variants, live: /type="dynamic"/.test(txt), drm: /<ContentProtection\b[^>]*(widevine|playready|edef8ba9|9a04f079)/i.test(txt) };
}
function inspect(url, kind) {
  if (insp.has(url)) return insp.get(url);
  const p = (async () => {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 6000);
    try {
      const r = await fetch(url, { credentials: 'include', signal: ctl.signal });
      if (!r.ok) return null;
      const txt = (await r.text()).slice(0, 600000);
      return kind === 'dash' ? parseMpd(txt) : parseHls(txt, r.url || url);
    } catch { return null; } finally { clearTimeout(tm); }
  })();
  insp.set(url, p);
  if (insp.size > 80) insp.delete(insp.keys().next().value);
  p.then((v) => { if (!v) insp.delete(url); });          // retry later when it failed
  return p;
}
const fileExt = (u) => { try { const m = /\.([a-z0-9]{2,4})$/i.exec(new URL(u).pathname); return m ? m[1].toLowerCase() : ''; } catch { return ''; } };
/* the clean list: one entry per real video / stream, best first */
async function cleanList(tabId, wait = 2500) {
  await ready;
  const items = [...(sniffed.get(tabId) || new Map()).values()];
  const mans = items.filter((i) => i.kind === 'hls' || i.kind === 'dash');
  await Promise.race([Promise.all(mans.map(async (i) => { i.info = await inspect(i.url, i.kind); })), sleep(wait)]);
  const owned = new Set();
  for (const i of mans) if (i.info && i.info.type === 'master') for (const v of [...(i.info.variants || []), ...(i.info.audios || [])]) owned.add(pathKey(v.url));
  const out = [];
  for (const i of items) {
    if (i.kind === 'hls' && owned.has(pathKey(i.url))) continue;                 // a quality of a master that is listed itself
    if (i.info && i.info.type === 'media' && i.info.dur && i.info.dur < 6 && mans.length > 1) continue;     // a short clip/ad playlist
    const hs = ((i.info && i.info.variants) || []).map((v) => v.h).filter(Boolean);
    out.push({ url: i.url, kind: i.kind, ext: i.kind === 'hls' || i.kind === 'dash' ? '' : fileExt(i.url) || (i.kind === 'audio' ? 'mp3' : 'mp4'), size: i.size || 0, t: i.t, ct: i.ct,
      dur: (i.info && i.info.dur) || 0, live: !!(i.info && i.info.live), drm: !!(i.info && i.info.drm), vars: [...new Map(((i.info && i.info.variants) || []).filter((v) => v.h).map((v) => [v.h, { h: v.h, bw: v.bw || 0 }])).values()].sort((a, b) => b.h - a.h), minH: hs.length ? Math.min(...hs) : 0, maxH: hs.length ? Math.max(...hs) : 0, nq: new Set(hs).size });
  }
  // files that are tiny next to the main video are previews, not the video
  const bigV = Math.max(0, ...out.filter((x) => x.kind === 'video').map((x) => x.size));
  const keep = out.filter((x) => !(x.kind === 'video' && bigV > 0 && x.size && x.size < bigV * 0.04));
  const rank = (x) => (x.kind === 'hls' || x.kind === 'dash' ? 4e12 : x.kind === 'video' ? 3e12 : 1e12) + (x.maxH || 0) * 1e8 + (x.size || 0) / 1e3;
  return keep.sort((a, b) => rank(b) - rank(a)).slice(0, 6);
}

/* ---------------------------------------------------------------- link heartbeat: the app shows "connected" only while this keeps pinging */
async function beat() {
  const r = await call({ cmd: 'ping' }, 4000, false).catch(() => null);
  // the app ships a newer extension: its folder was already refreshed, so reloading picks it up (no manual step)
  try { if (r && r.extVersion && r.extVersion !== chrome.runtime.getManifest().version) setTimeout(() => chrome.runtime.reload(), 800); } catch {}
}
try {
  chrome.alarms.create('afaq-beat', { periodInMinutes: 0.5 });
  chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'afaq-beat') beat(); });
} catch {}
chrome.runtime.onStartup.addListener(beat);
chrome.runtime.onInstalled.addListener(beat);
beat();

/* ---------------------------------------------------------------- handlers */
const anCache = new Map();           // url -> { t, p }  (the app caches too)
function analyzeCached(url, referer = '') {
  const c = anCache.get(url);
  if (c && Date.now() - c.t < 600000) return c.p;
  const p = call({ cmd: 'analyze', url, referer }, 150000);
  anCache.set(url, { t: Date.now(), p });
  p.then((r) => { if (!r || !r.ok) anCache.delete(url); });
  if (anCache.size > 20) anCache.delete(anCache.keys().next().value);
  return p;
}
const handlers = {
  async status() {
    const r = await call({ cmd: 'ping' }, 4000, false);
    if (!r.ok) return { ok: true, running: false, error: r.error };
    return { ok: true, running: true, version: r.version, tools: r.tools };
  },
  // instant facts (no app needed): YouTube oEmbed is ~100 ms
  async quick(m) {
    const id = ytId(m.url);
    if (id) {
      try {
        const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
        if (r.ok) { const j = await r.json(); return { ok: true, title: j.title, by: j.author_name, thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }; }
      } catch {}
      return { ok: true, title: '', by: '', thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
    }
    return { ok: true };
  },
  // real qualities and sizes from the app (yt-dlp), arrives a few seconds later
  async analyze(m) { return analyzeCached(m.url, m.referer || ''); },
  // the page already has the numbers (YouTube): just let the app warm its cache so the download starts at once; never starts the app by itself
  async warm(m) { call({ cmd: 'analyze', url: m.url }, 150000, false); return { ok: true }; },
  async media(m, sender) { const id = m.tabId ?? (sender && sender.tab && sender.tab.id); return { ok: true, items: await cleanList(id, m.fast ? 200 : 2500) }; },
  async download(m, sender) {
    const p = m.payload || {}; const sel = { ...(p.sel || {}) };
    if (p.clip) { sel.clipStart = toSec(p.clip.start); sel.clipEnd = toSec(p.clip.end); }
    if (sel.height == null) delete sel.height;
    const r = await call({ cmd: 'add', url: p.url, title: p.title, thumb: p.thumb, sel, referer: p.referer || '', ua: p.ua || '', playlist: !!p.playlist || isListUrl(p.url) });
    return r.ok ? { ok: true, id: r.id || '' } : { ok: false, error: r.error, offline: r.offline };
  },
  // a short test clip of the video, played inside the app: if it plays well the download will be fine, if not the video is protected or broken
  async prefetch(m) { call({ cmd: 'prefetch', url: m.url }, 4000, false).catch(() => {}); return { ok: true }; },
  async preview(m) { const r = await call({ cmd: 'preview', url: m.url, referer: m.referer || '' }); return r.ok ? { ok: true } : { ok: false, error: r.error, offline: r.offline }; },
  async open(m) { return m.url ? call({ cmd: 'add', url: m.url, sel: {}, referer: m.referer || '', playlist: isListUrl(m.url) }) : call({ cmd: 'show' }); },
  // story saver: the browser downloads the sniffed file itself (cookies/referrer are the page's own, so it works where yt-dlp cannot)
  async saveUrl(m) {
    let url = m.url; try { const u = new URL(url); u.searchParams.delete('bytestart'); u.searchParams.delete('byteend'); url = u.toString(); } catch {}
    return new Promise((res) => chrome.downloads.download({ url, filename: m.name || undefined, saveAs: false }, (id) => res(id ? { ok: true } : { ok: false, error: (chrome.runtime.lastError && chrome.runtime.lastError.message) || 'failed' })));
  },
  // a story whose picture and sound are separate files: the app joins them
  async mergeStory(m) { return call({ cmd: 'mergeStory', v: m.v, a: m.a, name: m.name, ua: navigator.userAgent, referer: m.referer || '' }); },
  async tasks() {
    const r = await call({ cmd: 'list' }, 4000, false);
    if (!r.ok) return r;
    return { ok: true, tasks: (r.tasks || []).map((t) => ({ id: t.id, title: t.title || '…', status: t.status, pct: t.progress })) };
  },
  async cookies(m) {
    let host; try { host = new URL(m.url).hostname.replace(/^(www|m|web|music)\./, ''); } catch { return { ok: false, error: 'bad url' }; }
    const domains = new Set([host]); if (/youtube\.com$/.test(host)) domains.add('google.com');
    let all = [];
    for (const d of domains) { try { all = all.concat(await chrome.cookies.getAll({ domain: d })); } catch {} }
    if (!all.length) return { ok: false, error: 'no cookies (are you signed in?)' };
    const lines = ['# Netscape HTTP Cookie File'];
    for (const c of all) lines.push([c.httpOnly ? '#HttpOnly_' + c.domain : c.domain, c.domain.startsWith('.') ? 'TRUE' : 'FALSE', c.path, c.secure ? 'TRUE' : 'FALSE', Math.floor(c.expirationDate || 0), c.name, c.value].join('\t'));
    return call({ cmd: 'cookies', text: lines.join('\n') + '\n' });
  },
};
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const h = handlers[msg && msg.type]; if (!h) return false;
  h(msg, sender).then(sendResponse).catch((e) => sendResponse({ ok: false, error: String(e && e.message || e) }));
  return true;
});

/* ---------------------------------------------------------------- right-click menu on any page / link / video */
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'afaq-link', title: 'Download with Afaq / حمّل بأفق', contexts: ['page', 'link', 'video', 'audio'] });
});
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  let url = info.linkUrl || info.srcUrl || info.pageUrl;
  if (url && url.startsWith('blob:') && tab) { const f = (await cleanList(tab.id, 800))[0]; url = f ? f.url : info.pageUrl; }
  if (url && /^https?:/.test(url)) call({ cmd: 'add', url, sel: {}, playlist: isListUrl(url) });
});
