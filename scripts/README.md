EdgeOne 提效助手 · E2E 脚本说明
================================

本目录仅存放**开发/验证用**脚本，不参与生产构建。

## e2e-analytics.mjs

用 Playwright 自动校验神策埋点是否按计划产生。

### 运行步骤

1. 安装依赖（首次需要，会自动下载 Chromium）：

   ```bash
   npm install
   npx playwright install chromium
   ```

2. 另开一个终端，启动开发服务器：

   ```bash
   npm run dev
   # 默认监听 http://localhost:5173
   ```

3. 回到当前终端，执行 E2E：

   ```bash
   npm run test:e2e
   # 或带参数：
   node scripts/e2e-analytics.mjs --url=http://localhost:5173 --headed --slowmo=120
   ```

### 参数

| 参数         | 默认值                    | 说明                             |
| ------------ | ------------------------- | -------------------------------- |
| `--url=`     | `http://localhost:5173`   | 被测页面 URL                     |
| `--headed`   | `false`（无头）           | 带 UI 运行，便于肉眼观察         |
| `--slowmo=`  | `0`                       | 每步延迟毫秒数，方便调试         |
| `--timeout=` | `15000`                   | 单步等待事件超时（毫秒）         |

环境变量 `E2E_URL` 与 `--url` 等价。

### 校验覆盖

脚本会自动完成以下操作并核对事件：

| 步骤                          | 期望事件                                     | 必选 |
| ----------------------------- | -------------------------------------------- | :--: |
| 打开首页                      | `$pageview` · `page_key=home`                | ✅   |
| 点击「🎯 直接对话」大按钮     | `nav_item_click` · `item_key=hero_chat_cta` | ✅   |
| 路由跳到对话页                | `$pageview` · `page_key=chat`                | ✅   |
| 发送一条消息                  | `chat_message_send`                          | ✅   |
| 后端 Router 返回              | `chat_route_hit` / `chat_route_clarify`      | ○    |
| 点击 agent-chip 切换专家      | `chat_agent_switch`                          | ○    |
| 返回首页并点击 Agent 卡片     | `nav_item_click` · `item_type=agent`         | ✅   |

> ○ 为可选事件，依赖后端 Router 可达性与反馈区渲染；缺失只告警不失败。

### 原理

`src/analytics.js` 在开发环境会打印：

```
[analytics] <event_name> <props_json>
```

脚本通过 `page.on('console')` 捕获并解析这些日志，**不依赖真实上报神策服务器**，
因此即使公司内网限制或账号未就绪也能跑通。

### 退出码

- `0` 全部必选事件命中
- `1` 任一必选事件缺失 / 页面加载异常
