#!/usr/bin/env python3
"""全站最近搜索服务（独立于 panhub 主后端，避免动线上搜索链路）。

接口：
  GET  /recent-searches?limit=50   -> 最近搜索词（按时间倒序、去重）
  POST /recent-searches {"term": "..."}  -> 记录一次搜索

数据落盘：/opt/pan/data/recent-searches.json（原子写 + 进程内锁）
只依赖 Python 标准库。
"""
import json
import os
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

DATA_DIR = os.environ.get("RECENT_DATA_DIR", "/opt/pan/data")
FILE_PATH = os.path.join(DATA_DIR, "recent-searches.json")
MAX_STORED = 500          # 落盘保留条数（去重后）
MAX_LIMIT = 50            # 单次最多返回条数
MAX_TERM_LEN = 32
HOST = os.environ.get("RECENT_HOST", "127.0.0.1")
PORT = int(os.environ.get("RECENT_PORT", "4003"))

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
        if parsed.path.rstrip("/") not in ("/recent-searches", ""):
            return self._send(404, {"code": -1, "message": "not found", "data": None})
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
        if parsed.path.rstrip("/") != "/recent-searches":
            return self._send(404, {"code": -1, "message": "not found", "data": None})
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0 or length > 8192:
            return self._send(400, {"code": -1, "message": "缺少搜索词参数", "data": None})
        try:
            raw = self.rfile.read(length)
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            return self._send(400, {"code": -1, "message": "请求体格式错误", "data": None})
        term = body.get("term") if isinstance(body, dict) else None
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
