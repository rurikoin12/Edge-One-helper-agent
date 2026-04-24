# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## 神策埋点配置（Sensors Analytics）

本项目通过神策 Web SDK 采集 PV / UV 与关键交互事件，数据查询平台：<https://sensors.woa.com/>。

### 环境变量

埋点的接入地址通过 Vite 环境变量注入，位于项目根目录的 `.env` 文件：

```dotenv
# edgeone-assistant/.env
VITE_SENSORS_SERVER_URL=https://sensors.cloud.tencent.com:8106/sa?project=default
VITE_SENSORS_LOG_QUESTION=false
```

**合规前提（重要）**：

- `.env` 文件**允许提交到 Git 仓库**，但前提是仅包含**公共非敏感配置**（例如上述神策公共接入地址）。
- **严禁**将 token、API Key、账号密码、私钥等敏感信息写入 `.env`。如未来需要注入敏感信息，必须改用：
  1. 本地未入库的 `.env.local` 文件，或
  2. EdgeOne Pages 控制台的"环境变量"配置项。
- Vite 的加载优先级为 `.env.local` > `.env`，本地开发者可通过 `.env.local` 覆写为测试项目地址而不影响线上。

### 运行环境区分

所有事件都会自动附带公共属性 `env`（取值 `dev` / `prod`，由 `import.meta.env.PROD` 推导）和 `page_url_host`（页面域名），便于在神策后台按环境/域名过滤，避免本地调试数据污染生产报表。

### 线上生效验证

部署到 <https://eo-assistant.pages.woa.com/> 后，按以下步骤验证埋点是否生效：

1. 打开线上域名，按 F12 打开 DevTools → Network 面板，过滤 `sa`。
2. 首屏加载完成后应观测到至少一次 `sa.gif` 请求，HTTP 状态码为 `200`。
3. 登录 <https://sensors.woa.com/> → "埋点管理 → 事件查询"，确认 `$pageview`、`nav_item_click`、`chat_message_send`、`chat_agent_switch` 等事件有数据到达。

如线上无 `sa.gif` 请求或 Console 出现 `[analytics] VITE_SENSORS_SERVER_URL is not set ...` 警告，依次排查：

- `.env` 是否已入库且 EdgeOne Pages 已拉到最新 commit；
- SDK 是否被浏览器广告拦截 / 域名策略拦截；
- HTTPS 页面请求 HTTP 接口导致的混合内容拦截。

详细冒烟清单见 [`docs/analytics-smoke-check.md`](./docs/analytics-smoke-check.md)。
