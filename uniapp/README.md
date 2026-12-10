# PanHub UniApp（小程序 / H5）前端

`uniapp/` 是一个独立的 UniApp 项目，用来做“小程序版本的盘搜工具”，复用本仓库 Nuxt 服务端提供的接口（无需改后端即可使用）。

## 依赖的后端接口

- `GET /api/health`：服务检测（返回 plugins / channels）
- `GET /api/auth/status`：是否上锁（如果配置了 `searchPassword`）
- `POST /api/auth/unlock`：解锁（服务端下发 Cookie）
- `GET /api/search`：搜索（必填 `kw`，本前端使用 `merged_by_type` 结构）
- `GET /api/hot-searches`：热搜词
- `POST /api/hot-searches`：记录搜索词（用于热搜统计）
- `GET /api/plugin-health`：插件健康状态（可选）

## 运行方式（推荐）

用 HBuilderX 打开 `D:\workspace\panhub.shenzjd.com-main\uniapp`，然后运行到：

- 微信小程序
- H5
- App

## 首次使用（必做）

如果你做的是“运营版”（面向普通用户，上来就能搜）：

1. 修改 `uniapp/config/ops.ts` 的 `defaultApiBase` 指向你的线上后端（必须是 HTTPS 域名，且已加入小程序 request 白名单）
2. 重新编译发布小程序即可（普通用户无需再手动配置 API Base）

如果你要本地联调或允许用户自定义接口：

1. 打开「设置」页，配置 `API Base`
   - 本地调试 Nuxt：`http://localhost:3000/api`
   - 线上部署：`https://你的域名/api`
2. 点「检测服务」确认后端可用
3. 建议点一次「同步插件/频道」，让前端从后端拉取实际启用的 `plugins/channels` 列表（用于“默认全选”与列表展示）

> 说明：前端会尽量做到“默认全选”，当后端启用/新增插件或频道后，会在同步 runtime 后自动把新增项也勾选上（除非用户手动取消过全选）。

## 发行到微信小程序（交付 Checklist）

1. 修改 `uniapp/config/ops.ts`：把 `defaultApiBase` 改成你的线上后端（例如 `https://your-domain.com/api`）
2. 修改 `uniapp/manifest.json`：把 `appid` 改成你的微信小程序 AppID（否则无法正常发行/上传）
3. 微信小程序后台配置“request 合法域名”：把你的后端域名加入白名单（HTTPS + 证书）
4. （可选）广告位：在服务端配置 `WEIXIN_BANNER_UNIT_ID`，并确保 `/api/client-config` 已下发到小程序端
5. （可选）运营公告：在服务端配置 `ANNOUNCEMENT`，小程序端会自动展示

## 解锁（可选）

如果后端开启了 `searchPassword`：

1. 在「设置」页输入密码
2. 点「解锁」
3. 成功后会把服务端下发的 Cookie 保存到本地，并在后续请求中携带

## 搜索设置说明

在「设置」页可以配置：

- 搜索来源：`全部 / 仅插件 / 仅 TG`
- 插件选择（支持搜索/全选/全不选）
- TG 频道选择（支持搜索/全选/全不选）
- 并发数（1-16）
- 插件超时（ms）
- 强制刷新（绕过服务端缓存）

在「搜索」页：

- 支持平台筛选与排序
- 搜索中可点击“取消”中断请求

## 小程序域名白名单

微信/其它小程序平台需要在平台后台把请求域名加入“request 合法域名”白名单（且必须是 HTTPS + 合规证书）。

注意：手机端无法访问 `localhost/127.0.0.1`，本地联调需要使用局域网 IP 或公网域名。

## Cookie / CORS 说明

- 小程序端一般不会自动持久化 Cookie：本项目会尝试从响应中读取 `Set-Cookie` 或 `cookies[]`，保存后在后续请求里通过 `header.cookie` 手动带上。
- H5 端受浏览器同源/CORS 限制：跨域时通常无法读取 `Set-Cookie`，也无法手动设置 Cookie。建议同域部署或服务端正确配置 CORS + credentials。
