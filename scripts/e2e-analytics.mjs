#!/usr/bin/env node
/**
 * EdgeOne 提效助手 · 神策埋点 E2E 自动校验脚本
 *
 * 依赖：playwright（仅 devDependencies，非运行时依赖）
 * 用法：
 *   1. 另一个终端启动 dev server：   npm run dev
 *   2. 本终端执行：                   npm run test:e2e
 *      或带参数：                     node scripts/e2e-analytics.mjs --url=http://localhost:5173 --headed
 *
 * 原理：
 *   analytics.js 在 DEV 环境会打印 `[analytics] <event> <props>` 到 console，
 *   本脚本用 Playwright 启动浏览器，page.on('console') 捕获所有日志，
 *   自动点击 UI，最后核对期望事件是否全部命中。
 *
 * 退出码：
 *   0 = 全部通过；1 = 有事件缺失或页面加载失败
 */

import { chromium } from 'playwright';

// ----------------------------- CLI 参数解析 -----------------------------
const argv = process.argv.slice(2);
const arg = (k, def) => {
  const hit = argv.find((a) => a.startsWith(`--${k}=`));
  if (hit) return hit.split('=').slice(1).join('=');
  if (argv.includes(`--${k}`)) return true;
  return def;
};

const BASE_URL = arg('url', process.env.E2E_URL || 'http://localhost:5173');
const HEADED = arg('headed', false);
const SLOWMO = Number(arg('slowmo', 0));
const TIMEOUT_MS = Number(arg('timeout', 15000));

// ----------------------------- 事件收集器 -----------------------------
/** 捕获到的所有 analytics 事件 { name, props, at } */
const captured = [];

/** 从一条 console 文本里解析 `[analytics] <name> <props-json>` */
function parseAnalyticsLog(text) {
  // Playwright console message 的 text() 已把所有 arg 拼成一整段字符串
  // 例如：`[analytics] $pageview {"page_key":"home",...}`
  if (!text || !text.includes('[analytics]')) return null;
  const idx = text.indexOf('[analytics]');
  const tail = text.slice(idx + '[analytics]'.length).trim();
  // 事件名 + 空格 + 可选 JSON 对象
  const spaceIdx = tail.indexOf(' ');
  const name = spaceIdx === -1 ? tail : tail.slice(0, spaceIdx);
  let props = {};
  if (spaceIdx !== -1) {
    const rest = tail.slice(spaceIdx + 1).trim();
    if (rest.startsWith('{')) {
      try {
        props = JSON.parse(rest);
      } catch {
        // 解析失败忽略（可能是 console.info 以 Object 形式打印被 format 了）
      }
    }
  }
  return { name, props };
}

function hasEvent(predicate) {
  return captured.some(predicate);
}

function printCaptured() {
  console.log('\n————— 捕获到的 analytics 事件（按顺序） —————');
  captured.forEach((e, i) => {
    console.log(
      `  ${String(i + 1).padStart(2, ' ')}. ${e.name.padEnd(24, ' ')} ${JSON.stringify(e.props)}`
    );
  });
  console.log('————————————————————————————————————\n');
}

// ----------------------------- 工具函数 -----------------------------
async function waitForEvent(predicate, desc, timeout = TIMEOUT_MS) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (hasEvent(predicate)) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`等待事件超时：${desc}`);
}

async function safeClick(locator, desc) {
  try {
    await locator.first().click({ timeout: 5000 });
  } catch (err) {
    console.warn(`  · 点击失败（${desc}）：${err.message}`);
    throw err;
  }
}

// ----------------------------- 主流程 -----------------------------
async function main() {
  console.log(`▶ 启动浏览器访问 ${BASE_URL}`);
  const browser = await chromium.launch({ headless: !HEADED, slowMo: SLOWMO });
  const context = await browser.newContext();
  const page = await context.newPage();

  page.on('console', (msg) => {
    const text = msg.text();
    const parsed = parseAnalyticsLog(text);
    if (parsed) {
      captured.push({ ...parsed, at: Date.now() });
    }
  });

  page.on('pageerror', (err) => {
    console.warn('  · page error:', err.message);
  });

  // 1. 打开首页 → 预期 $pageview(home)
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: TIMEOUT_MS });
  await page.waitForSelector('button.home-cta', { timeout: TIMEOUT_MS });

  await waitForEvent(
    (e) => e.name === '$pageview' && e.props.page_key === 'home',
    '首页 $pageview(home)'
  );
  console.log('✔ 首页 PV 上报');

  // 2. 点击 "🎯 不确定找谁？直接对话" 大按钮 → 预期 nav_item_click(hero_chat_cta) + $pageview(chat)
  await safeClick(page.locator('button.home-cta'), 'Hero CTA');
  await waitForEvent(
    (e) => e.name === 'nav_item_click' && e.props.item_key === 'hero_chat_cta',
    'nav_item_click(hero_chat_cta)'
  );
  await waitForEvent(
    (e) => e.name === '$pageview' && e.props.page_key === 'chat',
    '$pageview(chat)'
  );
  console.log('✔ Hero CTA 点击 & 对话页 PV 上报');

  // 3. 在对话页发送一条消息 → 预期 chat_message_send
  //    路由结果事件（chat_route_hit / chat_route_clarify）依赖后端是否可达，做降级处理
  await page.waitForSelector('.input-wrapper textarea', { timeout: TIMEOUT_MS });
  await page.fill('.input-wrapper textarea', 'CDN 回源 403 怎么排查？');
  await safeClick(page.locator('button.send-btn'), '发送按钮');
  await waitForEvent(
    (e) => e.name === 'chat_message_send',
    'chat_message_send'
  );
  console.log('✔ 发送消息事件上报');

  // 等待 Router 路由事件（最多 10s）；后端不可用时允许缺失
  let routeHit = false;
  try {
    await waitForEvent(
      (e) =>
        e.name === 'chat_route_hit' ||
        e.name === 'chat_route_clarify',
      'chat_route_hit / chat_route_clarify',
      10000
    );
    routeHit = true;
    console.log('✔ Router 路由事件上报');
  } catch {
    console.log('⚠ 未捕获到 chat_route_hit / chat_route_clarify（后端可能不可达，跳过）');
  }

  // 4. 切换专家：若页面出现 agent-chip，则点击第一个 → 预期 chat_agent_switch
  let switched = false;
  try {
    // "🔄 换个专家" 若存在则先展开
    const switchBtn = page.locator('button.feedback-btn.switch');
    if (await switchBtn.count()) {
      await safeClick(switchBtn, '换个专家按钮');
    }
    const chip = page.locator('button.agent-chip');
    if (await chip.count()) {
      await safeClick(chip, 'agent-chip');
      await waitForEvent(
        (e) => e.name === 'chat_agent_switch',
        'chat_agent_switch',
        8000
      );
      switched = true;
      console.log('✔ 切换专家事件上报');
    } else {
      console.log('⚠ 未出现 agent-chip（反馈区可能未渲染，跳过 chat_agent_switch 校验）');
    }
  } catch (err) {
    console.log(`⚠ 切换专家流程失败：${err.message}`);
  }

  // 5. 返回首页 → 再次点击 Agent 卡片（target=_blank 会打开新标签页，只验证埋点）
  //    先改回 home：通过 popstate（修改 hash）
  await page.evaluate(() => {
    window.location.hash = 'home';
  });
  await page.waitForSelector('a.home-card', { timeout: TIMEOUT_MS });
  await waitForEvent(
    (e) => e.name === '$pageview' && e.props.page_key === 'home',
    '返回首页 $pageview(home)',
    8000
  );

  // 点击第一个 Agent 卡片（阻止新标签页打开，只验证事件）
  await page.evaluate(() => {
    const card = document.querySelector('a.home-card');
    if (card) card.setAttribute('target', '_self');
  });
  // 拦截导航请求，阻止跳出
  await context.route('https://knot.woa.com/**', (route) => route.abort());
  await safeClick(page.locator('a.home-card').first(), 'Agent 卡片');
  await waitForEvent(
    (e) =>
      e.name === 'nav_item_click' &&
      e.props.item_type === 'agent',
    "nav_item_click(item_type='agent')",
    5000
  );
  console.log('✔ Agent 卡片点击事件上报');

  // ---------- 汇总 ----------
  printCaptured();

  const summary = [
    { key: '首页 PV', ok: hasEvent((e) => e.name === '$pageview' && e.props.page_key === 'home') },
    { key: '对话页 PV', ok: hasEvent((e) => e.name === '$pageview' && e.props.page_key === 'chat') },
    { key: 'Hero CTA 点击', ok: hasEvent((e) => e.name === 'nav_item_click' && e.props.item_key === 'hero_chat_cta') },
    { key: 'Agent 卡片点击', ok: hasEvent((e) => e.name === 'nav_item_click' && e.props.item_type === 'agent') },
    { key: '发送消息', ok: hasEvent((e) => e.name === 'chat_message_send') },
    { key: 'Router 路由事件', ok: routeHit, optional: true },
    { key: '切换专家', ok: switched, optional: true },
  ];

  console.log('————————————— 校验结果 —————————————');
  let failed = 0;
  for (const s of summary) {
    const mark = s.ok ? '✔' : s.optional ? '○' : '✘';
    console.log(`  ${mark} ${s.key}${s.optional ? '（可选）' : ''}`);
    if (!s.ok && !s.optional) failed += 1;
  }
  console.log('——————————————————————————————————\n');

  await browser.close();

  if (failed > 0) {
    console.error(`❌ 校验未通过：${failed} 个必选事件缺失`);
    process.exit(1);
  }
  console.log('✅ 全部必选事件已命中');
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ 脚本执行异常：', err);
  printCaptured();
  process.exit(1);
});
