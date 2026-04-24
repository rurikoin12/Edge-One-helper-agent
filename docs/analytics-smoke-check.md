# 线上神策埋点冒烟验证清单

> 本清单覆盖需求 8.2 / 8.6 / 8.7。每次将代码部署到 `https://eo-assistant.pages.woa.com/` 后，**由验证人逐项打勾**，任一项不通过即按"失败排查路径"处理。

## 前置条件

1. 最新 commit 已合入主干并被 EdgeOne Pages 拉取构建成功（控制台看到 `Ready` 状态）。
2. 验证人登录 <https://sensors.woa.com/>，已确认有"eo-assistant" 对应项目的查询权限。
3. 浏览器使用 Chrome/Edge，**关闭广告拦截插件**（AdGuard / uBlock 等均会拦截 `sa.gif`）。
4. 打开 DevTools → Network 面板，筛选 `sa`；DevTools → Console 面板保持可见，便于观察 `[analytics]` 日志。

## 构建产物自检（可选但推荐）

在本地或 CI 执行：

```bash
cd edgeone-assistant
npm ci
npm run verify:build
```

期望输出末行：`✅ 构建产物自检通过：server_url 已内联，send_type 未退化为 none`，非零退出码视为失败，先修正构建再继续冒烟。

---

## 冒烟四项核心验证

| # | 操作 | 期望 Console 日志 | 期望 Network 请求 | 期望神策后台事件 | 关键属性断言 | 通过? |
|---|---|---|---|---|---|---|
| 1 | 在新标签页打开 `https://eo-assistant.pages.woa.com/` 直到首屏渲染完成 | `[analytics] init ok`、`[analytics] track $pageview {page_key: "home", ...}` | 至少 1 条 `sa.gif?...` 请求，HTTP `200` | `$pageview` | `page_key=home`、`page_name=导航主页`、`from_page=direct`、`env=prod` | ☐ |
| 2 | 点击首页"直接找专家"区任一 Agent 卡片（例如"EdgeOne 故障诊断专家"） | `[analytics] track nav_item_click {item_type: "agent", ...}` | 新增 1 条 `sa.gif` 请求，HTTP `200` | `nav_item_click` | `item_type=agent`、`item_key=duty_helper`（或对应 key）、`position` 为数字、`env=prod` | ☐ |
| 3 | 进入对话页后在输入框输入一句测试问题（如"你是谁"）并点击"发送" | `[analytics] track chat_message_send {question_length: N, ...}` | 新增 1 条 `sa.gif` 请求，HTTP `200` | `chat_message_send` | `question_length` 为正整数、**不得包含 `trimmed` / 原问题字段**、`has_history=false`、`env=prod` | ☐ |
| 4 | 对话首轮回答结束后，在反馈区点击"🔄 换个专家"并确认切换 | `[analytics] track chat_agent_switch {from_agent_key, to_agent_key, ...}` | 新增 1 条 `sa.gif` 请求，HTTP `200` | `chat_agent_switch` | `from_agent_key` 与 `to_agent_key` 均非空且不相等、`is_recommended` 为布尔、`env=prod` | ☐ |

验证完毕在 `https://sensors.woa.com/` 的 "埋点管理 → 事件查询" 里：

- 时间范围选"近 15 分钟"
- 事件选以上 4 个事件名逐一查询，确认均有至少 1 条新数据入库
- 用"用户 distinct_id"过滤自己，定位刚刚这次测试产生的记录，核对属性值与本清单的"关键属性断言"一致

---

## 失败排查路径（需求 8.7）

任一项未通过时，按以下顺序排查，**不要跳步**：

### Step A · `.env` 与最新 commit 是否真的被构建使用

1. 在 EdgeOne Pages 控制台打开本次部署详情 → "构建日志"，确认拉取到的 commit hash 与本地 `git rev-parse HEAD` 一致。
2. 在浏览器 Sources 面板搜索 `sensors.cloud.tencent.com`，**必须能在某个 `assets/*.js` 里搜到**。搜不到代表 `.env` 未被 Vite 内联，通常是：
   - `.env` 文件未实际提交（在本地执行 `git log --all -- edgeone-assistant/.env` 应看得到提交记录）；
   - 或是 EdgeOne Pages 控制台配置了同名环境变量却留空，反而覆盖了 `.env`。
3. 如确认 `.env` 没进仓库，则重新提交并推送 → 触发新部署后重跑本清单。

### Step B · SDK 是否被广告拦截 / 域名拦截

1. 在无痕窗口打开线上站点，重跑清单第 1 项；若无痕可以看到 `sa.gif`，而普通窗口没有，则是本地广告拦截插件作祟。
2. 或 DevTools 切到 Console，若出现 `net::ERR_BLOCKED_BY_CLIENT`，亦属此类。
3. 处理方式：在插件白名单中加入 `eo-assistant.pages.woa.com` 与 `sensors.cloud.tencent.com`。

### Step C · 混合内容 / TLS 策略拦截

1. 在 Console 查找是否有 `Mixed Content: ... was loaded over HTTPS, but requested an insecure resource` 警告。
2. 当前 `.env` 中的 `server_url` 已使用 `https://`，不应命中此分支；若确实出现，说明 `.env` 被改成了 `http://` 的地址，回滚至 `https://sensors.cloud.tencent.com:8106/sa?project=default` 即可。

如三步排查后仍无数据，在本仓库 `requirements.md` 的"边界情况与降级"章节追加本次结论，供后续同类问题直接复用。

---

## 验证记录模板

每次冒烟复制下表填写，附在 PR 描述或发布日志中：

```
日期：2026-__-__
验证人：
Commit：
结果：
  1. 首页 $pageview            ☐ 通过 / ☐ 失败（原因： ）
  2. Agent 卡片 nav_item_click ☐ 通过 / ☐ 失败（原因： ）
  3. chat_message_send         ☐ 通过 / ☐ 失败（原因： ）
  4. chat_agent_switch         ☐ 通过 / ☐ 失败（原因： ）
神策后台事件查询截图：（附链接或图片）
```
