#!/usr/bin/env bash
set -euo pipefail

# PanHub 一键部署脚本
# 用途：在服务器上执行本脚本即可完成拉取、重建、启动、健康检查
# 默认部署目录：/opt/pan
# 默认服务端口：3000

APP_NAME="panhub"
IMAGE="ghcr.io/wu529778790/panhub.shenzjd.com:latest"
APP_DIR="/opt/pan"
DATA_DIR="${APP_DIR}/data"
PORT="3000"

# 可通过环境变量覆盖以下配置，例如：
# SEARCH_PASSWORD=123456 ENABLE_TG=true ./deploy-pan.sh
SEARCH_PASSWORD="${SEARCH_PASSWORD:-Zach717826}"
OPS_MODE="${OPS_MODE:-prod}"
ALLOW_USER_SET_API_BASE="${ALLOW_USER_SET_API_BASE:-false}"
ALLOW_USER_PICK_SOURCES="${ALLOW_USER_PICK_SOURCES:-false}"
ENABLE_TG="${ENABLE_TG:-false}"

echo "==> [1/7] 检查 Docker"
command -v docker >/dev/null 2>&1 || {
  echo "ERROR: Docker 未安装，请先安装 Docker。"
  exit 1
}

echo "==> [2/7] 准备目录 ${DATA_DIR}"
mkdir -p "${DATA_DIR}"

echo "==> [3/7] 检查端口 ${PORT}"
if ss -ltn 2>/dev/null | grep -q ":${PORT} "; then
  echo "ERROR: 端口 ${PORT} 已被占用，请先释放后再部署。"
  ss -ltnp 2>/dev/null | grep ":${PORT} " || true
  exit 1
fi

echo "==> [4/7] 拉取镜像 ${IMAGE}"
docker pull "${IMAGE}"

echo "==> [5/7] 删除旧容器（如果存在）"
if docker ps -a --format '{{.Names}}' | grep -q "^${APP_NAME}$"; then
  docker rm -f "${APP_NAME}" >/dev/null
fi

echo "==> [6/7] 启动新容器"
docker run -d \
  --name "${APP_NAME}" \
  -p "${PORT}:3000" \
  -v "${DATA_DIR}:/app/data" \
  -e SEARCH_PASSWORD="${SEARCH_PASSWORD}" \
  -e OPS_MODE="${OPS_MODE}" \
  -e ALLOW_USER_SET_API_BASE="${ALLOW_USER_SET_API_BASE}" \
  -e ALLOW_USER_PICK_SOURCES="${ALLOW_USER_PICK_SOURCES}" \
  -e ENABLE_TG="${ENABLE_TG}" \
  --restart unless-stopped \
  "${IMAGE}" >/dev/null

echo "==> [7/7] 健康检查"
for i in 1 2 3 4 5; do
  if curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
    echo "✅ 部署成功"
    echo "服务地址: http://127.0.0.1:${PORT}"
    echo "健康检查: http://127.0.0.1:${PORT}/api/health"
    exit 0
  fi
  sleep 1
done

echo "❌ 健康检查失败，请执行以下命令查看日志："
echo "docker logs --tail=200 ${APP_NAME}"
exit 1
