'use strict';
/* Runs in the PAGE's own world on YouTube (the normal content script cannot see the player object).
   YouTube's player already holds every quality with its exact byte size; we only hand that over, as a string, when the panel asks. No network. */
(() => {
  if (window.__afaqYt) return; window.__afaqYt = 1;
  addEventListener('afaq-yt-req', (e) => {
    let want = ''; try { want = JSON.parse(e.detail).id || ''; } catch {}
    const okFor = (x) => !!(x && x.videoDetails && (!want || x.videoDetails.videoId === want));
    let pr = null;
    try { const mp = document.getElementById('movie_player') || document.querySelector('.html5-video-player'); if (mp && typeof mp.getPlayerResponse === 'function') pr = mp.getPlayerResponse(); } catch {}
    if (!okFor(pr)) { try { pr = window.ytInitialPlayerResponse; } catch {} }
    let out = null;
    if (okFor(pr)) {
      const vd = pr.videoDetails, sd = pr.streamingData || {};
      out = {
        id: vd.videoId, title: vd.title, author: vd.author, len: +vd.lengthSeconds || 0, live: !!(vd.isLive || vd.isLiveContent && !+vd.lengthSeconds),
        fm: (sd.adaptiveFormats || []).map((f) => ({ itag: f.itag, mime: f.mimeType, h: f.height || 0, fps: f.fps || 0, br: f.bitrate || 0, abr: f.averageBitrate || 0, len: f.contentLength || '' })),
      };
    }
    dispatchEvent(new CustomEvent('afaq-yt-res', { detail: JSON.stringify(out) }));
  });
})();
