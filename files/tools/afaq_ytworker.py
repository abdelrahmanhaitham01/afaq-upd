# Afaq resident extractor: yt-dlp stays imported and warm in this process, so a link is answered in network time only
# (no interpreter start, no module import, no antivirus scan of a fresh process). One JSON request per line in, one JSON reply per line out.
import sys, os, json, threading
_src = os.environ.get("AFAQ_YT_SRC")
if _src:
    sys.path.insert(0, _src)
_out = sys.__stdout__
_lock = threading.Lock()
import yt_dlp
from yt_dlp import YoutubeDL, parse_options


def reply(o):
    with _lock:
        _out.write(json.dumps(o, ensure_ascii=True) + "\n")
        _out.flush()


class Log:
    def __init__(self): self.lines = []
    def debug(self, m): pass
    def info(self, m): pass
    def warning(self, m): self.lines.append("WARNING: " + str(m))
    def error(self, m): self.lines.append(str(m) if str(m).startswith("ERROR") else "ERROR: " + str(m))


def handle(req):
    rid, args = req["id"], req["args"]
    log = Log()
    try:
        po = parse_options(args)
        opts = dict(po.ydl_opts)
        opts.update(quiet=True, no_warnings=True, logger=log)
        if not po.urls:
            return reply({"id": rid, "code": 2, "out": "", "err": "ERROR: no url"})
        with YoutubeDL(opts) as ydl:
            info = ydl.extract_info(po.urls[0], download=False)
            if info is None:
                return reply({"id": rid, "code": 1, "out": "", "err": "\n".join(log.lines)})
            reply({"id": rid, "code": 0, "out": json.dumps(ydl.sanitize_info(info)), "err": "\n".join(log.lines)})
    except BaseException as e:
        reply({"id": rid, "code": 1, "out": "", "err": "\n".join(log.lines + ["ERROR: " + str(e)])})


reply({"ready": True, "version": yt_dlp.version.__version__})
for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    try:
        threading.Thread(target=handle, args=(json.loads(line),), daemon=True).start()
    except Exception:
        pass
