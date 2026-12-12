# 任务：为 mctd.online 增加 TvBox 资源导航页（不索引）

> 这份文档是完整执行指令，可直接交给任意 AI 或运维执行。所有约束都是与站主确认过的结论，**不要自行放宽**。

## 一、站点现状

| 项 | 值 |
|---|---|
| 站点 | https://mctd.online |
| 技术栈 | Nuxt 4 + Nitro（node-server preset），Docker 容器 `panhub-web`，监听 `127.0.0.1:4010` |
| 服务器 | 阿里云 `139.224.236.87`，宝塔 nginx |
| 站点配置 | `/www/server/nginx/conf/mctd.conf` |
| server 块 | 80 和 443 两个，均为 `server_name _`，`location /` 反代到 `127.0.0.1:4010` |
| 证书 | `/opt/mctd/certs/mctd.online.pem`，SAN 仅 `mctd.online` + `www.mctd.online`（非通配符） |
| 已有规则 | `www.mctd.online` → `mctd.online` 301 归一 |
| 备案 | 粤ICP备2026034966号-1（页脚已展示，链接 https://beian.miit.gov.cn/ ） |
| robots.txt | `Allow: /`，`Disallow: /admin/`、`/api/`，含 `Sitemap:` 声明 |
| sitemap | 59 条，动态生成：`server/routes/sitemap.xml.get.ts`，词池在 `server/utils/seoKeywords.ts` |
| 部署方式 | 本地 `NITRO_PRESET=node-server npx nuxi build` → 打包 `.output` → 上传 → `docker build` → 重启容器 |

## 二、目标

在 `https://mctd.online/tvbox/` 上线一个静态 TvBox 资源导航页（关键词搜索 + 分类筛选 + 接口源卡片列表 + 一键复制接口地址），**不参与搜索引擎索引**。

## 三、硬性约束（逐条不得更改）

1. **用主域目录 `/tvbox/`，不要开子域名。** 不开子域名就不用签新证书、不用加 server 块。
2. **页脚必须展示 `粤ICP备2026034966号-1`**，并链接到 `https://beian.miit.gov.cn/`。隐藏或删除备案号属于明确违规。
3. **页面必须 noindex，用 HTTP 头实现**：nginx 里加 `add_header X-Robots-Tag "noindex, nofollow" always;`（覆盖 HTML/JSON/图片等所有文件类型）。HTML 里再加 `<meta name="robots" content="noindex, nofollow">` 作双保险。
4. **robots.txt 绝对不要 `Disallow: /tvbox/`。** 一旦屏蔽，爬虫读不到 noindex 标签，该 URL 反而可能仅凭外链被收录。必须「允许抓取 + 页面声明 noindex」。
5. **不要把这个路径加入 sitemap**，也不要放在首页导航的显眼位置。
6. **不要镜像、抓取或抄袭 `tvbox.shenzjd.com` 的页面与数据。** 接口源数据从公开开源 TVBox 接口仓库获取，整理成本地静态 JSON。

## 四、nginx 配置

在 `mctd.conf` 的 **80 和 443 两个 server 块**中，均于 `location /` 之前插入：

```
location ^~ /tvbox/ {
  alias /opt/tvbox/;
  index index.html;
  try_files $uri $uri/ /tvbox/index.html;
  add_header X-Robots-Tag "noindex, nofollow" always;
}
```

注意：
- `^~` 必须保留，否则会被 `location /` 兜底反代抢走，页面会变成盘搜首页。
- 改前先 `cp mctd.conf mctd.conf.bak-tvbox-$(date +%Y%m%d-%H%M%S)`。
- 改后先 `nginx -t`，通过才 `nginx -s reload`；失败立即回滚备份。

## 五、内容实现

- 页面：纯 HTML + CSS + 原生 JS，无框架、无构建步骤、无外部 CDN 依赖（外部资源会拖慢首屏且增加失效点）。
- 目录：服务器 `/opt/tvbox/`，根目录 `index.html`。
- 数据：接口源列表存 `data.json`（同目录），页面启动时 `fetch('./data.json')` 读取，便于以后单独更新数据而不动页面。
- 每条数据字段建议：`name`（源名）、`url`（接口地址）、`type`（json/txt）、`status`（可用/失效）、`note`（备注）。
- 功能：搜索框（按源名过滤）、分类 tab、卡片列表、点击复制接口地址、失效源置灰。
- 样式：与主站 mctd.online 的深色金色调保持一致（主色 `#c9a961`，背景 `#0a0a0e`～`#1a1a20`）。

## 六、验收标准

1. `curl -I https://mctd.online/tvbox/` → `200`，响应头含 `X-Robots-Tag: noindex, nofollow`。
2. `curl https://mctd.online/robots.txt` → 内容中**不含** `tvbox`。
3. `curl https://mctd.online/sitemap.xml | grep -c "<loc>"` → 仍为 `59`，不含 `/tvbox/`。
4. 页面 HTML 源码含 `<meta name="robots" content="noindex, nofollow">` 与备案号 `粤ICP备2026034966号-1`。
5. `https://mctd.online/`、`https://mctd.online/s/电影` 访问正常，未被新 location 影响。
6. `nginx -t` 通过；`panhub-web` 容器未重启、日志无异常。

## 七、风险说明（供执行者知悉，不必再向站主重复）

- noindex 只影响搜索引擎，**不影响备案核查与版权投诉**，追溯依据是域名实名、服务器 IP 实名与备案系统登记，与页面是否标注备案号无关。
- 因此备案号必须照常展示：它是合规主体的证明，摘掉只会增加一条「未标注备案号」的独立违规事实。
- 该页面定位为站内工具页，**不要指望它带来搜索流量**。
