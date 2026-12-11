# PanHub · 全网最全的网盘搜索

> 一个搜索框，搜遍全网网盘资源 —— 即搜即得、聚合去重、免费开源、零广告、轻量部署

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fzhoujianjian%2Fpanhub&project-name=panhub&repository-name=panhub)
[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/zhoujianjian/panhub)
[![Docker Hub](https://img.shields.io/badge/docker-ghcr.io-blue?logo=docker)](https://github.com/zhoujianjian/panhub/pkgs/container/panhub)

**在线体验**：<https://panhub.shenzjd.com>

---

## ✨ 核心特性

### 🔍 智能搜索

- **多源聚合**：同时搜索 Telegram 80+ 频道 + 10+ 第三方插件
- **优先级调度**：高优先级频道优先返回，首屏结果提速 50%+
- **批量并发**：独立配置优先/普通频道并发数，充分利用网络带宽
- **暂停/继续**：搜索过程可随时暂停，找到目标立即停止
- **自动重试**：网络请求失败自动重试（指数退避策略）
- **智能缓存**：LRU 淘汰 + 内存监控 + 过期清理

### 📊 豆瓣影视榜单

- **四大榜单**：Top250、新片榜、口碑榜、北美票房
- **无限滚动**：滚动到底部自动加载更多内容
- **骨架屏加载**：流畅的视觉反馈，分类切换立即响应
- **一键搜索**：点击任意影视名称，自动发起网盘搜索
- **智能封面**：自动过滤UI标记图标，展示真实电影海报

### 🔥 热门搜索

- **实时热搜**：展示其他用户搜索词，点击即可搜索
- **数据持久化**：JSON 文件本地存储（Vercel/CF 自动降级内存）
- **搜索统计**：实时展示热搜榜使用次数

### 🎨 用户体验

- **深色模式**：完整支持深色主题，自动跟随系统偏好
- **响应式设计**：完美适配桌面、平板、手机
- **密码门**：可配置 `SEARCH_PASSWORD`，搜索时输入密码解锁（Cookie 30 天有效）
- **优雅降级**：单个插件/频道失败不影响整体

### 🛡️ 稳定性

- **超时控制**：可配置超时，避免无限等待
- **图片代理**：内置图片代理，解决跨域问题
- **60+ 测试用例**：核心逻辑 >90% 覆盖率

### 🔗 网盘链接体检（新增）

- **批量判活**：一次检查数千条夸克 / UC / 百度 / 阿里云盘分享链接是否有效
- **真实元信息**：夸克接口直接返回真实标题、分享者昵称、到期时间（永久分享显示 `2099-12-31`）
- **台账导出**：输出 UTF-8 BOM 的 CSV，Excel 直接打开筛选失效链接
- **零依赖**：Node 18+ 全局 fetch 即可运行，可接入定时任务做定期巡检

```bash
node scripts/check-share-links.mjs links.txt --out 台账.csv --concurrency 3
```

详细说明见 [网盘资源出链 → 转存 → 分发实操手册](docs/netdisk-share-playbook.md)。

### 📁 自有索引源（新增）

把自己网盘里的资源清单作为一路搜索源，结果排在最前，链接全部是**你自己创建的分享链接**。

- **零风控**：不调用任何网盘接口，只对打包进来的静态索引做匹配，不会限流、不会封号
- **归因正确**：用户转存 / 拉新的收益落在你的账号上，而不是原分享者
- **可打包部署**：索引编译成 TS 模块，Node / Docker / Vercel / CF Workers 都能跑
- **匹配有阈值**：标题 > 标签 > 多词 > 中文双字覆盖，低于 55 分不返回，不制造噪声
- **结果有徽章**：自有条目在小程序里显示绿色「自有」标记，来源写作「我的资源库」

```bash
# 清单用 CSV 或 JSON 维护，生成后重启 dev server 生效
pnpm build:own-index
node scripts/build-own-index.mjs --input data/own-index.csv --check
```

关闭：环境变量 `PANHUB_OWN_INDEX=off`。格式说明与「清单从哪来」见 [自有网盘作为搜索源](docs/own-index.md)，示例见 `data/own-index.example.json`。

### 🛠 后台维护自有资源（免重新部署）

线上改资源不用再重新打包镜像：容器挂载 `data/` 后，后台保存即刻生效。

- **后台地址**：`https://<你的域名>/admin/`
- **令牌**：环境变量 `ADMIN_TOKEN`（未设置时默认 `5i-admin-2026`，上线务必改掉）
- **写入位置**：`PANHUB_RESOURCES_FILE`，缺省 `<cwd>/data/my-resources.json` —— 与自有索引插件读同一个文件
- **两种提交**：整表替换（`items` 数组）或粘贴文本批量追加（`text` + `append:true`）

```bash
# 读取当前清单
curl "http://127.0.0.1:4010/api/admin/resources?token=$ADMIN_TOKEN"

# 追加一行（标题 + 链接 + 可选提取码）
curl -X POST http://127.0.0.1:4010/api/admin/resources \
  -H "x-admin-token: $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"text":"资源标题 https://pan.quark.cn/s/xxxx 提取码 abcd","append":true}'
```

> Docker 部署务必挂载 `-v /path/data:/app/data`，否则容器重建后清单会丢；同时 nginx 需要放行 `/api/admin/resources` 到盘搜端口，并**关闭该站点的 `proxy_cache`**，否则首页会被缓存成旧版本。

---

## 🔎 SEO 配置

站点所有 SEO 相关的东西都集中在三处，换域名只需要改一个环境变量。

| 位置 | 作用 |
|---|---|
| `NUXT_PUBLIC_SITE_URL`（缺省 `https://mctd.online`） | canonical、og:url、sitemap、JSON-LD 的绝对地址来源 |
| `server/routes/robots.txt.get.ts` | 动态 robots（含 Sitemap 地址、后台与接口禁止抓取） |
| `server/routes/sitemap.xml.get.ts` | 动态站点地图：首页 + API 文档 + 关键词落地页 |
| `server/utils/seoKeywords.ts` | 关键词池（精选主题词 + 站内热搜），落地页与首页链接共用 |
| `pages/s/[kw].vue` | 关键词落地页 `/s/:kw`，服务端渲染真实搜索结果 |
| `components/SeoChips.vue` | 首页「热门资源关键词」，服务端渲染成可爬取的 `<a>` |
| `components/SeoIntro.vue` | 首页站点说明 + 常见问题（带 FAQPage 结构化数据） |

几点约定：

- **落地页只收录真有内容的词**：`/api/seo/landing` 会对上游结果做相关性过滤，命中数为 0 时页面自动输出 `noindex, follow`，不进索引
- **后台不进索引**：`/admin/**` 通过 `X-Robots-Tag: noindex, nofollow` 屏蔽
- **分享图必须是位图**：`public/og.png`（1200×630），微信/微博/Twitter 都不支持 SVG 的 og:image
- **结果页 `/?q=关键词` 可直接出结果**，`SearchAction` 结构化数据指向这里
- 新增搜索源后，记得同步 `config/plugins.ts` 的白名单，否则网页端搜不到（与 SEO 无关但同样容易漏）

```bash
# 本地检查
curl -s localhost:4100/robots.txt
curl -s localhost:4100/sitemap.xml | head -c 300
curl -s "localhost:4100/api/seo/landing?kw=电影" | head -c 200
curl -s "localhost:4100/s/电影" | grep -o "<title>.*</title>"
```

---

## 🚀 快速开始

### 方式一：Vercel 一键部署（推荐）

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fzhoujianjian%2Fpanhub&project-name=panhub&repository-name=panhub)

### 方式二：Cloudflare Workers 一键部署

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/zhoujianjian/panhub)

### 方式三：Docker 部署

```bash
# 快速启动
docker run --name panhub -p 3000:3000 -d ghcr.io/zhoujianjian/panhub:latest

# 数据持久化（推荐）
mkdir -p /root/panhub/data
docker run -d --name panhub -p 3000:3000 \
  -v /root/panhub/data:/app/data \
  ghcr.io/zhoujianjian/panhub:latest
```

### 方式四：本地开发

```bash
# 安装依赖
pnpm install

# 开发服务器
pnpm dev

# 运行测试
pnpm test

# 批量体检网盘分享链接
pnpm check:links links.txt --out 台账.csv

# 构建生产版本
pnpm build
```

---

## 📖 使用指南

### 搜索流程

1. **输入关键词并回车**开始搜索
2. **快速结果**：优先频道先返回（~50ms）
3. **深度结果**：剩余频道继续加载
4. **自动合并**：结果去重、按时间排序、分类型展示

### 操作按钮

| 按钮 | 功能 |
|------|------|
| **暂停/继续** | 随时控制搜索过程 |
| **重置** | 取消所有请求，清空结果和输入框 |
| **热搜词** | 点击直接搜索 |

### 设置面板

右上角设置按钮可配置：

- **插件管理**：启用/禁用第三方搜索插件
- **TG 频道**：配置优先/普通频道列表
- **性能参数**：并发数、超时时间、缓存时长

---

## ⚙️ 环境变量

| 变量名 | 默认值 | 说明 |
|--------|--------|------|
| `LOG_LEVEL` | `info` | 日志级别（debug/info/warn/error） |
| `NITRO_PRESET` | auto-detect | 部署预设（vercel/cloudflare/docker） |
| `PORT` | `3000` | 服务端口 |
| `SEARCH_PASSWORD` | 空 | 非空时启用密码门，搜索时需输入正确密码（Cookie 30 天有效） |
| `OPS_MODE` | `prod` | 小程序/运营端模式标识（用于 /api/client-config 下发） |
| `ANNOUNCEMENT` | 空 | 公告文案（/api/client-config 下发，小程序端可展示） |
| `ALLOW_USER_SET_API_BASE` | `false` | 是否允许小程序用户自定义 API Base |
| `ALLOW_USER_PICK_SOURCES` | `false` | 是否允许小程序用户自选插件/频道来源 |
| `ENABLE_TG` | `false` | 是否对小程序开放 TG 来源（合规风险自评后再开） |
| `WEIXIN_BANNER_UNIT_ID` | 空 | 微信流量主 banner 的 unit-id（小程序端使用） |
| `UNIAD_BANNER_ADPID` | 空 | DCloud uni-ad banner 的 adpid（如需） |

> 说明：`test/unit/tg-*.test.ts` 属于外网抓取类测试，默认跳过；需要时可在运行测试前设置 `RUN_TG_TESTS=true`。

---

## 📂 目录结构

项目由三部分组成：**Nuxt Web 端**（根目录）、**Nitro 后端**（`server/`）、**微信小程序**（`uniapp/`）。各主要目录/文件职责如下：

| 目录 / 文件 | 作用 |
|------|------|
| `pages/` | Web 端页面路由：搜索首页（`index/`）、API 说明页（`api/`）、iOS 测试页 |
| `components/` | Web 端可复用组件：搜索框、结果分组、热搜、设置抽屉、密码门、豆瓣榜单 |
| `composables/` | Web 端组合式逻辑：`useSearch`、`useSettings`、`useAuth` |
| `utils/` | Web 端通用工具：结果合并、聚合结果提取 |
| `public/` | Web 静态资源：站点图标、各家网盘 icon、favicon、`robots.txt`、`webmanifest` |
| `app.vue` | Nuxt 应用根组件（全局布局与入口） |
| `nuxt.config.ts` | Nuxt / Nitro 全局配置（运行时环境变量、部署预设、CORS） |
| `config/` | 后端数据源配置：TG 频道 `channels.json`、默认插件 `plugins.ts`、豆瓣榜单 `doubanHot.ts` |
| `server/` | Nitro 后端服务（结构见下方） |
| `uniapp/` | 微信小程序 / H5 客户端，独立子项目（结构见下方） |
| `data/` | 数据文件：自有资源清单、热搜持久化、自有索引示例 |
| `scripts/` | 运维脚本：生成自有索引、网盘链接体检、资源清单同步 |
| `deploy/` | 独立部署组件：全站最近搜索服务（Python）+ nginx 片段 + systemd 单元 |
| `docs/` | 文档与管理后台：自有索引说明、网盘实操手册、小程序规划、管理员资源维护页 |
| `test/` | 测试：Vitest 单元测试（`unit/`）、API 测试、TG 抓取测试 |
| `.github/workflows/` | CI：Docker 镜像构建、上游同步 |
| `Dockerfile` / `docker-compose.yml` | 容器化部署配置 |

### `server/` 后端

```
server/
├── api/                  # HTTP 接口：search / hot-search / client-config / health / img / douban-hot / auth
├── core/
│   ├── services/         # 核心编排：searchService（渐进式搜索）、tg（频道抓取）、doubanHotService
│   ├── plugins/          # 各搜索源插件：susu / muou / dapanso / kkkba / ownindex / pansearch …
│   ├── cache/            # LRU 内存缓存
│   ├── types/            # 结果与插件类型定义
│   └── utils/            # 后端工具函数（fetch、error 分类等）
├── routes/               # 非 /api 路由，如 sitemap.xml
└── utils/                # 鉴权等通用工具
```

### `uniapp/` 小程序

```
uniapp/
├── pages/                # 页面：index 搜索首页、tool 视频解析、settings 设置、discover、mine、tools
├── api/                  # 请求封装：search / hot / recent / parse / douban / myResources / auth
├── config/               # 配置：默认来源、运营开关、私有 token（secret.local.ts 不入库）
├── composables/          # 客户端配置与设置状态
├── utils/                # 链接解析、最近搜索、资源清单等工具
├── types/                # API 类型定义
├── static/               # 小程序静态资源（图标）
├── App.vue / main.ts / pages.json / manifest.json   # 小程序入口与全局配置
└── unpackage/            # 编译产物（不入库；微信开发者工具打开此目录）
```

---

## 🏗️ 技术架构

### 前端技术栈

- **框架**：Nuxt.js 4 + Vue 3
- **样式**：原生 CSS（无框架依赖）
- **状态管理**：Vue Composition API
- **类型安全**：TypeScript

### 后端技术栈

- **运行时**：Nitro（Nuxt 内置）
- **HTML 解析**：Cheerio
- **HTTP 客户端**：ofetch
- **测试框架**：Vitest

### 核心模块

后端 `server/` 与各目录职责见上方 [📂 目录结构](#-目录结构)，核心搜索编排在 `server/core/services/searchService.ts`，搜索源插件集中在 `server/core/plugins/`。

---

## 📦 支持的网盘平台

| 平台 | 图标 | 说明 |
|------|------|------|
| 阿里云盘 | ☁️ | 支持分享链接解析 |
| 夸克网盘 | 🔎 | 支持分享链接解析 |
| 百度网盘 | 🧰 | 支持分享链接解析 |
| 115网盘 | 📦 | 支持分享链接解析 |
| 迅雷云盘 | ⚡ | 支持分享链接解析 |
| UC网盘 | 🧭 | 支持分享链接解析 |
| 天翼云盘 | ☁️ | 支持分享链接解析 |
| 123网盘 | # | 支持分享链接解析 |
| 移动云盘 | 📱 | 支持分享链接解析 |

---

## 📱 uni-app 小程序端

`uniapp/` 目录是配套的微信小程序 / H5 客户端，与 Web 端共用同一套后端 API：

- **页面**：首页、搜索结果、设置、豆瓣榜单
- **配置**：`config/channels.json` 控制可用来源，`/api/client-config` 下发运营开关
- **能力开放**：通过 `OPS_MODE`、`ALLOW_USER_SET_API_BASE`、`ALLOW_USER_PICK_SOURCES`、`ENABLE_TG` 等环境变量控制小程序端可见能力；TG 来源默认关闭，需完成合规自评后再开
- **本地联调**：Nuxt 开发服务器已放行来自 H5 dev server 的跨域请求，线上同域部署无需额外配置

> uni-app 依赖需在 `uniapp/` 目录内单独安装，详见该目录下的 `README.md`。

---

## 🤝 贡献指南

欢迎提交 Issue 和 Pull Request！

### 开发规范

- 使用 TypeScript 编写
- 核心功能必须包含单元测试
- 提交前运行 `pnpm test`
- 遵循 [Conventional Commits](https://www.conventionalcommits.org/)

### 测试

```bash
# 运行所有测试
pnpm test

# 监听模式
pnpm test:watch

# 生成覆盖率报告
pnpm test:coverage
```

---

## 🛡️ 免责声明

- 本项目仅用于技术学习与搜索聚合演示
- 不存储、不传播任何受版权保护的内容
- 所有资源链接来自公开网络（Telegram 频道、第三方网站）
- 请遵守当地法律法规与平台使用条款
- 侵权问题请联系源站处理

---

## 📄 许可证

本项目继承上游的 **[PolyForm Noncommercial License 1.0.0](LICENSE)** —— 允许学习、研究、修改与再分发，但**禁止商业使用**。

> 注意：早期版本的 README 与 `package.json` 曾误标为 MIT，现已更正为上游实际许可。
> 如需商用，请先联系上游作者 <https://github.com/wu529778790> 取得单独授权。

---

## 🙏 鸣谢

- [Nuxt.js](https://nuxt.com/) - 渐进式 Vue 框架
- [Nitro](https://nitro.unjs.io/) - Web 服务器工具包
- [Cheerio](https://cheerio.js.org/) - 快速、灵活的 HTML 解析器
- [Vitest](https://vitest.dev/) - 下一代测试框架

---

**⭐ 如果觉得有用，请给个 Star 支持一下！**

**在线体验**：<https://panhub.shenzjd.com>
