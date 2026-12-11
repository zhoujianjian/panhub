#!/usr/bin/env python3
"""轻量管理接口服务（独立于 panhub 主后端，避免动线上搜索链路）。

接口：
  GET  /recent-searches?limit=50   -> 最近搜索词（按时间倒序、去重）
  POST /recent-searches {"term": "..."}  -> 记录一次搜索
  GET  /my-resources               -> 管理员维护的资源清单（小程序启动时拉取）
  POST /my-resources {"text": "..."} 或 {"items": [...]}  -> 覆盖更新资源清单

数据落盘：/opt/pan/data/recent-searches.json、/opt/pan/data/my-resources.json
（原子写 + 进程内锁）。只依赖 Python 标准库。
"""
import ipaddress
import json
import os
import re
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs, unquote

DATA_DIR = os.environ.get("RECENT_DATA_DIR", "/opt/pan/data")
FILE_PATH = os.path.join(DATA_DIR, "recent-searches.json")
MY_RES_FILE = os.path.join(DATA_DIR, "my-resources.json")
MAX_STORED = 500          # 落盘保留条数（去重后）
MAX_LIMIT = 50            # 单次最多返回条数
MAX_TERM_LEN = 32
MAX_MY_RESOURCES = 1000   # 资源清单最多条数
HOST = os.environ.get("RECENT_HOST", "127.0.0.1")
PORT = int(os.environ.get("RECENT_PORT", "4003"))
LINK_RE = re.compile(r"https?://[^\s\t\"'<>，,；;)]+", re.IGNORECASE)

# 与小程序端 miniappSafety 的展示/搜索拦截规则保持一致，服务端再兜一层
BLOCKED_PATTERNS = [
    r"电影", r"电视剧", r"综艺", r"动漫", r"动画", r"番剧", r"美剧", r"韩剧", r"日剧", r"泰剧",
    r"纪录片", r"未删减", r"全集", r"磁力", r"种子", r"torrent", r"bt下载", r"在线看片",
    r"网盘资源", r"资源", r"小说", r"电子书", r"听书", r"评书", r"漫画", r"numberblock", r"阿甘",
    r"三体", r"狂飙", r"政治", r"暴力", r"色情", r"赌博", r"毒品",
    r"fuck", r"shit", r"bitch",
]
BLOCKED_RE = re.compile("|".join(BLOCKED_PATTERNS), re.IGNORECASE)

_lock = threading.Lock()


def is_blocked(term: str) -> bool:
    return bool(BLOCKED_RE.search(term))


def load_items():
    try:
        with open(FILE_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        items = data.get("items") if isinstance(data, dict) else None
        if not isinstance(items, list):
            return []
        out = []
        for it in items:
            if isinstance(it, dict) and isinstance(it.get("term"), str) and it["term"].strip():
                out.append({
                    "term": it["term"].strip(),
                    "lastSearched": int(it.get("lastSearched") or 0),
                })
        return out
    except Exception:
        return []


def save_items(items):
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp = FILE_PATH + ".tmp"
    payload = {"items": items, "updatedAt": int(time.time() * 1000)}
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    os.replace(tmp, FILE_PATH)


def record(term: str):
    term = (term or "").strip()
    if not term or len(term) > MAX_TERM_LEN:
        return False
    if is_blocked(term):
        return False
    now = int(time.time() * 1000)
    with _lock:
        items = load_items()
        items = [it for it in items if it["term"] != term]
        items.insert(0, {"term": term, "lastSearched": now})
        if len(items) > MAX_STORED:
            items = items[:MAX_STORED]
        save_items(items)
    return True


def recent(limit: int):
    limit = max(1, min(int(limit or MAX_LIMIT), MAX_LIMIT))
    with _lock:
        items = load_items()
    items.sort(key=lambda it: it.get("lastSearched", 0), reverse=True)
    return items[:limit]


# ---------------- 管理员维护的资源清单 ----------------

def load_my_resources():
    """返回 (items, version, updatedAt)。文件不存在/损坏时返回空清单。"""
    try:
        with open(MY_RES_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        raw = data.get("items") if isinstance(data, dict) else None
        if not isinstance(raw, list):
            return [], 0, 0
        out = []
        for it in raw:
            if not isinstance(it, dict):
                continue
            url = str(it.get("url") or "").strip()
            if not url.lower().startswith(("http://", "https://")):
                continue
            tags = it.get("tags") if isinstance(it.get("tags"), list) else []
            out.append({
                "title": str(it.get("title") or url)[:120],
                "url": url[:1000],
                "platform": str(it.get("platform") or "others")[:20],
                "tags": [str(x)[:20] for x in tags][:5] or ["精选"],
            })
        return out, int(data.get("version") or 0), int(data.get("updatedAt") or 0)
    except Exception:
        return [], 0, 0


def parse_my_resource_text(text: str):
    """与小程序 parseResourceText 同规则：每行「标题 + 链接」，去重。"""
    out, seen = [], set()
    for raw in str(text or "").splitlines():
        line = raw.strip()
        if not line:
            continue
        m = LINK_RE.search(line)
        if not m:
            continue
        url = m.group(0).rstrip("，,；;。、）)")
        if not url or url in seen:
            continue
        seen.add(url)
        head = line[:m.start()].strip().split("\t")[0].strip()
        if len(head) > 60:
            parts = [x.strip() for x in re.split(r"[，,。；;]", head) if x.strip()]
            if parts:
                head = parts[-1]
        title = (head or url)[:120]
        if "pan.quark.cn" in url:
            platform = "quark"
        elif "pan.baidu.com" in url:
            platform = "baidu"
        elif "alipan.com" in url:
            platform = "aliyun"
        else:
            platform = "others"
        out.append({"title": title, "url": url[:1000], "platform": platform, "tags": ["精选"]})
    return out


def save_my_resources(items):
    _, version, _ = load_my_resources()
    payload = {
        "items": items[:MAX_MY_RESOURCES],
        "version": version + 1,
        "updatedAt": int(time.time() * 1000),
    }
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp = MY_RES_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    os.replace(tmp, MY_RES_FILE)
    return payload


# ---------------- 视频中转下载 ----------------
# 小程序 downloadFile 必须走已备案的合法域名；平台 CDN 域名不固定，
# 因此统一经自有域名中转，后台只需配置一次 kongfanwen.com。

REFERERS = (
    ("xiaohongshu.com", "https://www.xiaohongshu.com/"),
    ("xhscdn.com", "https://www.xiaohongshu.com/"),
    ("douyin.com", "https://www.douyin.com/"),
    ("bytecdn.", "https://www.douyin.com/"),
    ("kuaishou.com", "https://www.kuaishou.com/"),
    ("bilibili.com", "https://www.bilibili.com/"),
    ("bilivideo.com", "https://www.bilibili.com/"),
    ("weibo.com", "https://weibo.com/"),
)


def proxy_headers(target: str):
    host = urlparse(target).hostname or ""
    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
    for needle, referer in REFERERS:
        if needle in host:
            headers["Referer"] = referer
            break
    return headers


def is_safe_target(target: str) -> bool:
    try:
        p = urlparse(target)
    except Exception:
        return False
    if p.scheme not in ("http", "https") or not p.hostname:
        return False
    host = p.hostname.lower()
    if host in ("localhost",) or host.endswith(".local") or host.endswith(".internal"):
        return False
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            return False
    except ValueError:
        pass
    return True


def stream_video(handler, target: str):
    req = urllib.request.Request(target, headers=proxy_headers(target))
    with urllib.request.urlopen(req, timeout=60) as upstream:
        ctype = upstream.headers.get("Content-Type") or "video/mp4"
        length = upstream.headers.get("Content-Length")
        handler.send_response(200)
        handler.send_header("Content-Type", ctype)
        if length:
            handler.send_header("Content-Length", length)
        handler.send_header("Content-Disposition", 'attachment; filename="video.mp4"')
        handler.send_header("Access-Control-Allow-Origin", "*")
        handler.send_header("Cache-Control", "no-store")
        handler.end_headers()
        total = 0
        while True:
            chunk = upstream.read(64 * 1024)
            if not chunk:
                break
            total += len(chunk)
            if total > 300 * 1024 * 1024:  # 单文件上限 300MB
                break
            handler.wfile.write(chunk)


class Handler(BaseHTTPRequestHandler):
    server_version = "panhub-recent/1.0"

    def log_message(self, fmt, *args):  # 静音访问日志
        pass

    def _send(self, status: int, body: dict):
        raw = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        if path == "/video-proxy":
            target = unquote(parse_qs(parsed.query).get("url", [""])[0])
            if not is_safe_target(target):
                return self._send(400, {"code": -1, "message": "视频地址无效", "data": None})
            try:
                stream_video(self, target)
            except Exception as exc:
                try:
                    self._send(502, {"code": -1, "message": "视频源不可达", "data": {"detail": str(exc)[:120]}})
                except Exception:
                    pass
            return
        if path not in ("/recent-searches", "/my-resources"):
            return self._send(404, {"code": -1, "message": "not found", "data": None})
        if path == "/my-resources":
            with _lock:
                items, version, updated = load_my_resources()
            return self._send(200, {
                "code": 0,
                "message": "success",
                "data": {
                    "items": items,
                    "total": len(items),
                    "version": version,
                    "updatedAt": updated,
                },
            })
        qs = parse_qs(parsed.query)
        try:
            limit = int(qs.get("limit", [str(MAX_LIMIT)])[0])
        except (TypeError, ValueError):
            limit = MAX_LIMIT
        terms = recent(limit)
        return self._send(200, {
            "code": 0,
            "message": "success",
            "data": {"terms": terms, "total": len(terms)},
        })

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        if path not in ("/recent-searches", "/my-resources"):
            return self._send(404, {"code": -1, "message": "not found", "data": None})
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        max_len = 2 * 1024 * 1024 if path == "/my-resources" else 8192
        if length <= 0 or length > max_len:
            return self._send(400, {"code": -1, "message": "请求体为空或过大", "data": None})
        try:
            raw = self.rfile.read(length)
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            return self._send(400, {"code": -1, "message": "请求体格式错误", "data": None})
        if not isinstance(body, dict):
            return self._send(400, {"code": -1, "message": "请求体格式错误", "data": None})

        if path == "/my-resources":
            items = body.get("items")
            if not isinstance(items, list):
                items = parse_my_resource_text(body.get("text"))
            normalized = []
            seen = set()
            for it in items:
                if not isinstance(it, dict):
                    continue
                url = str(it.get("url") or "").strip()
                if not url.lower().startswith(("http://", "https://")) or url in seen:
                    continue
                seen.add(url)
                tags = it.get("tags") if isinstance(it.get("tags"), list) else []
                normalized.append({
                    "title": str(it.get("title") or url)[:120],
                    "url": url[:1000],
                    "platform": str(it.get("platform") or "others")[:20],
                    "tags": [str(x)[:20] for x in tags][:5] or ["精选"],
                })
            if not normalized:
                return self._send(400, {"code": -1, "message": "没有识别到有效链接", "data": None})
            with _lock:
                payload = save_my_resources(normalized)
            return self._send(200, {
                "code": 0,
                "message": "success",
                "data": {
                    "total": len(payload["items"]),
                    "version": payload["version"],
                    "updatedAt": payload["updatedAt"],
                },
            })

        term = body.get("term")
        if not isinstance(term, str) or not term.strip():
            return self._send(400, {"code": -1, "message": "缺少搜索词参数", "data": None})
        ok = record(term)
        return self._send(200, {"code": 0, "message": "success", "data": {"recorded": ok}})


def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print("panhub-recent listening on %s:%d data=%s" % (HOST, PORT, FILE_PATH), flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
