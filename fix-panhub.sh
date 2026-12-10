#!/bin/bash
# PanHub 一键修复 v3 - 2026-06-08
# 用法: bash fix-panhub.sh
#
# v3 改进:
#   - 加版本号 (跑的时候能看到)
#   - 强制重建容器，不依赖 deploy-pan.sh
#   - 不设 PORT 环境变量 → 用 Dockerfile 默认 3000 → 端口完美对齐
#   - 不设 NUXT_APP_BASE_URL → 容器直接服 / → nginx 用末尾 / 剥 /panhub 前缀
#   - 容器起不来时打印完整日志便于诊断
#   - 不依赖原 deploy 脚本，删它没影响

set +e
VERSION="v3-2026-06-08"

echo ""
echo "============================================"
echo "  PanHub 一键修复 ${VERSION}"
echo "============================================"
echo ""

# ---------- [1/8] 当前状态 ----------
echo "=== [1/8] 当前 panhub 容器 ==="
docker ps -a --format "{{.Names}}  ::  {{.Status}}  ::  {{.Ports}}" | grep -i pan || echo "  (无 panhub 容器)"
echo ""

# ---------- [2/8] 强制重建 ----------
echo "=== [2/8] 删除旧容器并重建 ==="
docker rm -f panhub 2>/dev/null
mkdir -p /opt/pan/data
chmod 777 /opt/pan/data 2>/dev/null

echo "  pulling 最新镜像..."
docker pull ghcr.io/wu529778790/panhub.shenzjd.com:latest 2>&1 | tail -3 | sed 's/^/    /'
echo ""

# 关键：不传 PORT、不传 NUXT_APP_BASE_URL 让镜像用默认 (3000，无前缀)
echo "  启动新容器 (端口 3000:3000，无 base 前缀，data 卷持久化)..."
docker run -d \
  --name panhub \
  --restart unless-stopped \
  -p 127.0.0.1:3000:3000 \
  -e HOST=0.0.0.0 \
  -e NODE_ENV=production \
  -v /opt/pan/data:/app/data \
  ghcr.io/wu529778790/panhub.shenzjd.com:latest

if [ $? -ne 0 ]; then
  echo "❌ docker run 失败，看上面输出"
  exit 1
fi
echo "  ✓ 容器启动指令完成"
echo ""

# ---------- [3/8] 等容器起来 ----------
echo "=== [3/8] 等容器启动 (最多 30 秒) ==="
for i in $(seq 1 30); do
  STATUS=$(docker inspect -f '{{.State.Status}}' panhub 2>/dev/null)
  if [ "$STATUS" = "running" ]; then
    # 看日志里有没有 "Listening"
    if docker logs panhub 2>&1 | grep -q "Listening on"; then
      echo "  ✓ ${i}s 后容器就绪"
      break
    fi
  fi
  if [ "$STATUS" = "exited" ] || [ "$STATUS" = "dead" ]; then
    echo "  ❌ 容器异常退出 (${STATUS})，看日志:"
    docker logs panhub 2>&1 | tail -40 | sed 's/^/    /'
    exit 1
  fi
  sleep 1
done
echo ""

# ---------- [4/8] 容器状态 + 日志 ----------
echo "=== [4/8] 新容器状态 + 日志 ==="
docker ps --format "{{.Names}}  ::  {{.Status}}  ::  {{.Ports}}" | grep -i pan | sed 's/^/  /'
echo ""
echo "  --- 容器日志 ---"
docker logs --tail 8 panhub 2>&1 | sed 's/^/    /'
echo ""

LISTEN_LINE=$(docker logs panhub 2>&1 | grep -oE "Listening on http://[^[:space:]]+" | tail -1)
echo "  容器实际监听: ${LISTEN_LINE}"
echo ""

# ---------- [5/8] 直连容器验证 + 自动决定路径 ----------
echo "=== [5/8] 直连容器，找出正确路径 ==="
WORKING_PATH=""
for path in "/api/health" "/panhub/api/health"; do
  body=$(curl -s --max-time 10 "http://127.0.0.1:3000${path}")
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "http://127.0.0.1:3000${path}")
  echo "  127.0.0.1:3000${path}  ->  HTTP ${code}"
  if [ "$code" = "200" ] && echo "$body" | grep -q '"status"'; then
    WORKING_PATH=$path
    echo "    ^ 可用，body: $(echo $body | head -c 130)..."
  fi
done

if [ -z "$WORKING_PATH" ]; then
  echo ""
  echo "❌ 容器跑起来了但 API 不响应，看完整日志:"
  docker logs panhub 2>&1 | tail -50 | sed 's/^/    /'
  echo ""
  echo "  端口映射详情:"
  docker port panhub | sed 's/^/    /'
  exit 1
fi
echo ""

# 决定 nginx proxy_pass 形式
if [ "$WORKING_PATH" = "/panhub/api/health" ]; then
  PROXY_TARGET="http://127.0.0.1:3000"   # 不带 / = 原样透传
  echo "  → panhub 内部带 /panhub 前缀，nginx proxy_pass 不能加末尾 /"
else
  PROXY_TARGET="http://127.0.0.1:3000/"  # 带 / = 剥前缀
  echo "  → panhub 内部不带前缀，nginx proxy_pass 末尾必须带 /"
fi
echo "  → proxy_pass 目标: ${PROXY_TARGET}"
echo ""

# ---------- [6/8] 找 nginx 配置 ----------
echo "=== [6/8] 找 nginx 里的 panhub 配置 ==="
NGINX_FILE=""
for candidate in \
  $(grep -RIl '/panhub' /etc/nginx/sites-enabled/ 2>/dev/null) \
  $(grep -RIl '/panhub' /etc/nginx/conf.d/ 2>/dev/null) \
  $(grep -RIl 'kongfanwen' /etc/nginx/sites-enabled/ /etc/nginx/conf.d/ 2>/dev/null); do
  if [ -f "$candidate" ]; then
    NGINX_FILE=$candidate
    break
  fi
done

# 宝塔: /www/server/panel/vhost/nginx
if [ -z "$NGINX_FILE" ]; then
  for candidate in $(grep -RIl '/panhub\|kongfanwen' /www/server/panel/vhost/nginx/ 2>/dev/null); do
    [ -f "$candidate" ] && NGINX_FILE=$candidate && break
  done
fi

if [ -z "$NGINX_FILE" ]; then
  echo "  ❌ 找不到 nginx 里 /panhub 的配置！"
  echo "  容器已修好，自己 grep 一下:"
  echo "    find /etc/nginx /www -type f 2>/dev/null | xargs grep -l panhub 2>/dev/null"
  echo ""
  echo "  容器健康，问题只剩 nginx。手动加 location:"
  cat << 'NGEOF'

      location /panhub/ {
          proxy_pass http://127.0.0.1:3000/;
          proxy_http_version 1.1;
          proxy_set_header Host $host;
          proxy_set_header X-Real-IP $remote_addr;
          proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
          proxy_set_header X-Forwarded-Proto $scheme;
          proxy_read_timeout 60s;
      }
NGEOF
  exit 1
fi
echo "  找到: ${NGINX_FILE}"
echo "  --- 原 /panhub location 块 ---"
awk '/location[^{]*\/panhub/,/^[[:space:]]*}/' "$NGINX_FILE" | sed 's/^/    /'
echo ""

# ---------- [7/8] 改 nginx ----------
BACKUP="${NGINX_FILE}.bak.$(date +%Y%m%d-%H%M%S)"
cp "$NGINX_FILE" "$BACKUP"
echo "=== [7/8] 修改 nginx (备份: ${BACKUP}) ==="

python3 - "$NGINX_FILE" "$PROXY_TARGET" << 'PYEOF'
import re, sys
fn, target = sys.argv[1], sys.argv[2]
with open(fn) as f:
    src = f.read()

def fix_block(m):
    block = m.group(0)
    return re.sub(r'proxy_pass\s+http://[^;]+;', f'proxy_pass {target};', block)

new = re.sub(
    r'location[^{]*\/panhub[^{]*\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}',
    fix_block,
    src,
    flags=re.DOTALL,
)

if new == src:
    print(f"  ⚠ 没匹配到 location /panhub 块，未做修改")
    sys.exit(2)

with open(fn, 'w') as f:
    f.write(new)
print(f"  ✓ proxy_pass 已改为 {target}")
PYEOF

PY_RC=$?
if [ $PY_RC -eq 2 ]; then
  echo "  正则没匹配到 location 块。检查 /etc/nginx 下其他文件..."
fi

echo "  --- 修改后的 /panhub location 块 ---"
awk '/location[^{]*\/panhub/,/^[[:space:]]*}/' "$NGINX_FILE" | sed 's/^/    /'
echo ""

echo "  nginx -t..."
TEST_OUT=$(nginx -t 2>&1)
echo "$TEST_OUT" | sed 's/^/    /'
if echo "$TEST_OUT" | grep -q "successful"; then
  nginx -s reload
  echo "  ✓ nginx reload OK"
else
  echo "  ❌ nginx 配置错误，回滚:"
  cp "$BACKUP" "$NGINX_FILE"
  echo "    已回滚 ${NGINX_FILE}"
  exit 1
fi
echo ""

# ---------- [8/8] 公网验证 ----------
echo "=== [8/8] 从公网验证 ==="
sleep 2

H_HTTP=$(curl -sk -o /tmp/panhub-h.txt --max-time 15 -w "%{http_code}" "https://kongfanwen.com/panhub/api/health")
echo "  GET /panhub/api/health  ->  HTTP ${H_HTTP}"
echo "  --- body 前 400 字节 ---"
head -c 400 /tmp/panhub-h.txt | sed 's/^/    /'
echo ""

S_HTTP=$(curl -sk -o /tmp/panhub-s.txt --max-time 25 -w "%{http_code}" "https://kongfanwen.com/panhub/api/search?kw=test&src=plugin&conc=4")
S_LEN=$(wc -c < /tmp/panhub-s.txt)
echo ""
echo "  GET /panhub/api/search?kw=test&src=plugin  ->  HTTP ${S_HTTP}  body=${S_LEN}字节"
echo "  --- body 前 200 字节 ---"
head -c 200 /tmp/panhub-s.txt | sed 's/^/    /'
echo ""
echo ""

if [ "$H_HTTP" = "200" ] && head -c 400 /tmp/panhub-h.txt | grep -q '"status"'; then
  echo "🎉🎉🎉 修复成功！小程序应该立即能用。"
  echo ""
  echo "  容器: $(docker ps --format '{{.Names}} ({{.Status}})' | grep panhub)"
  echo "  备份: ${BACKUP}"
  echo "  脚本版本: ${VERSION}"
else
  echo "⚠ 公网仍异常，HTTP=${H_HTTP}"
  echo "  回滚: cp ${BACKUP} ${NGINX_FILE} && nginx -s reload"
  echo "  把整段输出贴给 Claude"
fi
echo ""
