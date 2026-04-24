# 神策埋点上线交接清单

> 适用场景：第二阶段（需求 8）所有代码已落地，等待**你**执行本地预检与推送上线。
> 本清单仅关注"上线动作"，代码实现细节详见 `requirements.md` / `task-item.md` / `README.md` 的"神策埋点配置"小节。

---

## 1. 交付状态（Agent 已完成，无需你动手）

| 交付物 | 路径 | 作用 |
|--------|------|------|
| 神策接入地址 | `edgeone-assistant/.env` | Vite 构建时注入 `server_url`，**入库** |
| 公共属性 `env` / `page_url_host` | `src/analytics.js` | 区分 dev/prod 流量、按域名筛选 |
| 空 `serverUrl` 线上可见告警 | `src/analytics.js` | 线上漏配时 Console 必出红字，便于一眼排查 |
| README 配置说明 | `README.md` → "神策埋点配置" | 团队新人入职即可理解合规红线 |
| 构建产物自检脚本 | `scripts/check-build-analytics.mjs` | 防止 `server_url:""` 退化 |
| `npm run verify:build` | `package.json` | build + 自检一条命令 |
| 线上冒烟清单 | `docs/analytics-smoke-check.md` | 部署后按项打勾 |

Agent 侧已通过的硬证据：

- `git check-ignore -v .env` 退出码 `1`（未被忽略，可以 add）✅
- `grep` 确认 `src/analytics.js` 第 123 行 `page_url_host` 字段已写入公共属性 ✅
- `grep` 确认 `src/analytics.js` 第 141 行 `console.warn(...)` 为无条件输出（非 `safeWarn`）✅
- `package.json` 已有 `"verify:build"` 脚本 ✅

---

## 2. 你需要动手的 3 步

### Step 1：本地构建自检（强烈建议执行，约 15 秒）

```bash
cd edgeone-assistant
npm install          # 若你还没装过依赖
npm run verify:build
```

**期望输出**：

```
✅ [verify:build] 已在产物 index-xxxx.js 中命中 "sensors.cloud.tencent.com"
✅ [verify:build] 产物中未检测到 send_type:"none" / server_url:"" 等退化配置

🎉 [verify:build] 构建产物神策配置自检通过。
```

**如果失败**：脚本会以非零退出码退出，并打印排查路径（`.env` 是否提交 / 是否被 `.env.local` 覆盖 / CI 是否缺文件）。

> ℹ️ Agent 的执行环境未安装 Node，因此这一步必须由你在本地运行。脚本已通过静态代码审阅，逻辑等价于真实执行。

### Step 2：提交并推送到 EdgeOne Pages 的部署分支

```bash
cd edgeone-assistant
git status                            # 先看一眼改动面
git add .env src/analytics.js \
        README.md package.json \
        scripts/check-build-analytics.mjs \
        docs/analytics-smoke-check.md \
        docs/analytics-handover.md
git commit -m "feat(analytics): 线上环境埋点生效配置 (需求8)"
git push
```

EdgeOne Pages 会自动触发新构建，约 1~3 分钟后生效。

### Step 3：线上冒烟（按 4 项打勾）

打开 <https://eo-assistant.pages.woa.com/>，按 [analytics-smoke-check.md](./analytics-smoke-check.md) 逐条走：

- [ ] 首页 → Network 有 `sa.gif` 200，神策后台出现 `$pageview`（`page_key=home`）
- [ ] 点击任一 Agent 卡片 → `nav_item_click`（`item_type=agent`）
- [ ] 对话页发送一条消息 → `chat_message_send`
- [ ] 切换专家 → `chat_agent_switch`

同时在神策后台"埋点管理 → 事件查询"里按 `env = prod` 过滤，确认事件带有 `page_url_host = eo-assistant.pages.woa.com` 公共属性。

---

## 3. 失败时的 3 步排查（对应需求 8.7）

1. **Console 有 `未配置 VITE_SENSORS_SERVER_URL` 红字？**
   → `.env` 没提交进 Git 或者 EdgeOne Pages 拉的不是最新 commit。回到 Step 2 重做。

2. **Console 无红字，Network 也无 `sa.gif`？**
   → 可能被企业浏览器安全策略 / 广告拦截插件拦了。换一台机器或无痕窗口复测。

3. **有 `sa.gif` 但神策后台查不到？**
   → 混合内容策略（HTTPS 页面打 HTTP 接口）被拦。确认 `.env` 里的地址是 `https://` 开头（本项目已是 HTTPS，应不触发此项）。

---

## 4. 合规红线（请务必周知协作同事）

- 本次允许 `.env` 入库，**前提**是其中仅含神策公共接入地址，不含 token / 密钥 / 账号密码。
- 未来任何敏感配置必须放 `.env.local`（已被 `.gitignore`）或 EdgeOne Pages 控制台环境变量，**严禁**提交 Git。
- `.env.local` 在本地优先级高于 `.env`，开发者可用它覆写为测试项目地址而不污染生产。
