#!/usr/bin/env bash
set -euo pipefail

# ------------------------------------------------------------
# PanHub + MCTD Nginx 一键部署脚本
# 功能：
# 1) 拉起/更新 PanHub 容器 (127.0.0.1:3000)
# 2) 修改现有 Nginx 站点配置（默认 /etc/nginx/sites-available/mctd）
# 3) 暴露同域路径：
#    - /panhub/      -> PanHub Web
#    - /api/panhub/  -> PanHub API (/api/*)
# 4) nginx -t && reload
# ------------------------------------------------------------

APP_NAME="${APP_NAME:-panhub}"
IMAGE="${IMAGE:-ghcr.io/wu529778790/panhub.shenzjd.com:latest}"
PANHUB_PORT="${PANHUB_PORT:-3000}"
PANHUB_DATA_DIR="${PANHUB_DATA_DIR:-/opt/pan/data}"
SEARCH_PASSWORD="${SEARCH_PASSWORD:-}"

# 你的 mctd nginx 站点文件（按你当前脚本默认值）
NGINX_SITE_FILE="${NGINX_SITE_FILE:-auto}"
PRIMARY_DOMAIN="${PRIMARY_DOMAIN:-kongfanwen.com}"

echo "[1/7] 检查依赖..."
command -v docker >/dev/null 2>&1 || { echo "ERROR: docker 未安装"; exit 1; }
command -v nginx >/dev/null 2>&1 || { echo "ERROR: nginx 未安装"; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo "ERROR: python3 未安装"; exit 1; }

echo "[2/7] 准备 PanHub 数据目录: ${PANHUB_DATA_DIR}"
mkdir -p "${PANHUB_DATA_DIR}"

echo "[3/7] 部署/更新 PanHub 容器..."
docker pull "${IMAGE}"
if docker ps -a --format '{{.Names}}' | grep -q "^${APP_NAME}$"; then
  docker rm -f "${APP_NAME}" >/dev/null
fi

docker run -d \
  --name "${APP_NAME}" \
  -p "127.0.0.1:${PANHUB_PORT}:3000" \
  -v "${PANHUB_DATA_DIR}:/app/data" \
  -e NUXT_APP_BASE_URL="/panhub/" \
  -e NUXT_PUBLIC_API_BASE="/api/panhub" \
  -e SEARCH_PASSWORD="${SEARCH_PASSWORD}" \
  -e OPS_MODE="prod" \
  -e ALLOW_USER_SET_API_BASE="false" \
  -e ALLOW_USER_PICK_SOURCES="false" \
  -e ENABLE_TG="false" \
  --restart unless-stopped \
  "${IMAGE}" >/dev/null

echo "[4/7] 健康检查 PanHub..."
for i in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS "http://127.0.0.1:${PANHUB_PORT}/panhub/api/health" >/dev/null 2>&1; then
    echo "PanHub health check OK"
    break
  fi
  sleep 1
  if [[ "$i" -eq 10 ]]; then
    echo "ERROR: PanHub 健康检查失败，查看日志: docker logs --tail=200 ${APP_NAME}"
    exit 1
  fi
done

if [[ "${NGINX_SITE_FILE}" == "auto" ]]; then
  echo "[5/7] 自动定位生效 Nginx 站点配置..."
  NGINX_SITE_FILE="$(nginx -T 2>/dev/null | awk -v d="${PRIMARY_DOMAIN}" '
    /^# configuration file /{
      f=$4; sub(":$","",f)
    }
    $0 ~ ("server_name[[:space:]].*" d) {
      print f
    }
  ' | tail -1)"
fi

echo "[5/7] 修改 Nginx 站点配置: ${NGINX_SITE_FILE}"
if [[ -z "${NGINX_SITE_FILE}" || ! -f "${NGINX_SITE_FILE}" ]]; then
  echo "ERROR: 找不到生效的 Nginx 站点文件。"
  echo "你可以手动指定后重跑："
  echo "NGINX_SITE_FILE=/www/server/panel/vhost/nginx/kongfanwen.com.conf bash ./deploy-panhub-with-nginx.sh"
  exit 1
fi

cp "${NGINX_SITE_FILE}" "${NGINX_SITE_FILE}.bak.$(date +%Y%m%d_%H%M%S)"

python3 - "${NGINX_SITE_FILE}" "${PANHUB_PORT}" << 'PY'
import re
import sys
from pathlib import Path

site_file = Path(sys.argv[1])
port = sys.argv[2]
text = site_file.read_text(encoding="utf-8")

begin = "# >>> PANHUB_PROXY_BEGIN >>>"
end = "# <<< PANHUB_PROXY_END <<<"

block = f"""
    {begin}
    # 兼容无尾斜杠访问: /panhub -> /panhub/
    location = /panhub {{
        return 301 /panhub/;
    }}

    # PanHub Web: https://your-domain/panhub/
    location /panhub/ {{
        proxy_pass http://127.0.0.1:{port}/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Prefix /panhub;
        proxy_set_header Connection "";
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
        proxy_buffering off;
    }}

    # PanHub API: https://your-domain/api/panhub/*
    # 转发到:      http://127.0.0.1:{port}/api/*
    location /api/panhub/ {{
        # CORS (H5/联调友好)
        if ($request_method = OPTIONS) {{
            add_header Access-Control-Allow-Origin $http_origin always;
            add_header Access-Control-Allow-Credentials "true" always;
            add_header Access-Control-Allow-Methods "GET, POST, PUT, DELETE, OPTIONS" always;
            add_header Access-Control-Allow-Headers "Authorization, Content-Type, X-Requested-With, Cookie" always;
            add_header Access-Control-Max-Age 86400 always;
            return 204;
        }}

        proxy_pass http://127.0.0.1:{port}/panhub/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Cookie $http_cookie;
        proxy_pass_header Set-Cookie;

        add_header Access-Control-Allow-Origin $http_origin always;
        add_header Access-Control-Allow-Credentials "true" always;
        add_header Access-Control-Allow-Methods "GET, POST, PUT, DELETE, OPTIONS" always;
        add_header Access-Control-Allow-Headers "Authorization, Content-Type, X-Requested-With, Cookie" always;
        add_header Vary "Origin" always;

        proxy_connect_timeout 30s;
        proxy_send_timeout 120s;
        proxy_read_timeout 120s;
        proxy_buffering off;
    }}

    # 兼容部分前端在 /panhub 下拼出来的 API 路径：
    # /panhub/api/panhub/* -> /panhub/api/*
    location /panhub/api/panhub/ {{
        proxy_pass http://127.0.0.1:{port}/panhub/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Cookie $http_cookie;
        proxy_pass_header Set-Cookie;
        proxy_connect_timeout 30s;
        proxy_send_timeout 120s;
        proxy_read_timeout 120s;
        proxy_buffering off;
    }}

    # 兼容 /panhub/api/* 直接访问
    location /panhub/api/ {{
        proxy_pass http://127.0.0.1:{port}/panhub/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Cookie $http_cookie;
        proxy_pass_header Set-Cookie;
        proxy_connect_timeout 30s;
        proxy_send_timeout 120s;
        proxy_read_timeout 120s;
        proxy_buffering off;
    }}

    # 兼容页面初始化时直接请求 /api/douban-hot 与 /api/hot-searches
    location = /api/douban-hot {{
        proxy_pass http://127.0.0.1:{port}/panhub/api/douban-hot;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }}

    location = /api/hot-searches {{
        proxy_pass http://127.0.0.1:{port}/panhub/api/hot-searches;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }}
    {end}
"""

if begin in text and end in text:
    text = re.sub(
        re.escape(begin) + r".*?" + re.escape(end),
        block.strip(),
        text,
        flags=re.S,
    )
else:
    # 优先插在 location / 之前，确保 /panhub 路由优先级更高
    anchor = "    location / {"
    if anchor in text:
        text = text.replace(anchor, block + "\n\n" + anchor, 1)
    else:
        # 次选：插在“错误页面”注释前（mctd 模板常见）
        anchor = "    # 错误页面"
        if anchor in text:
            text = text.replace(anchor, block + "\n\n" + anchor, 1)
        else:
            # 兜底：插到最后一个 server 块结尾前
            idx = text.rfind("}")
            if idx == -1:
                raise RuntimeError("Nginx 配置文件格式异常，未找到 '}'")
            text = text[:idx] + "\n" + block + "\n" + text[idx:]

site_file.write_text(text, encoding="utf-8")
print("Nginx config updated:", site_file)
PY

echo "[6/7] 校验并重载 Nginx..."
nginx -t
systemctl reload nginx

echo "[7/7] 部署完成"
echo "---------------------------------------------"
echo "PanHub 容器: ${APP_NAME}"
echo "PanHub 本机: http://127.0.0.1:${PANHUB_PORT}"
echo "PanHub 健康: http://127.0.0.1:${PANHUB_PORT}/panhub/api/health"
echo ""
echo "域名访问（由 Nginx 反代）："
echo "  Web: https://你的域名/panhub/"
echo "  API: https://你的域名/api/panhub/health"
echo "---------------------------------------------"
