#!/usr/bin/env node
/**
 * 构建产物自检脚本 —— 神策埋点
 *
 * 用途：在 `vite build` 产出后，快速校验构建产物中是否正确内联了
 *       神策数据接收地址（server_url），避免线上无声退化为"仅日志"模式。
 *
 * 校验项（对应 requirements.md 需求 8.1）：
 *   1) dist/assets/*.js 中必须至少出现一次 "sensors.cloud.tencent.com" 子串
 *      —— 说明 VITE_SENSORS_SERVER_URL 被正确注入、神策地址被内联到产物
 *   2) dist/assets/*.js 中不得出现 send_type:"none" 或 send_type:'none'
 *      —— 避免 SDK 退化为不发送数据的模式
 *   3) dist/assets/*.js 中不得出现 server_url:"" 或 server_url:''
 *      —— 避免 server_url 被注入为空字符串
 *
 * 退出码：
 *   0  全部通过
 *   1  任一校验失败
 *
 * 用法：
 *   node scripts/check-build-analytics.mjs
 *   npm run verify:build   # 先 build 再执行本脚本
 */

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROJECT_ROOT = join(__dirname, '..');
const ASSETS_DIR = join(PROJECT_ROOT, 'dist', 'assets');

const EXPECTED_HOST = 'sensors.cloud.tencent.com';
// 需要规避的退化配置（正则形式，兼容单双引号与可能的空白）
const FORBIDDEN_PATTERNS = [
  { name: 'send_type:"none"', regex: /send_type\s*:\s*['"]none['"]/ },
  { name: 'server_url:""',   regex: /server_url\s*:\s*['"]{2}/ },
];

function fail(msg) {
  console.error(`\n❌ [verify:build] ${msg}\n`);
  process.exit(1);
}

function ok(msg) {
  console.log(`✅ [verify:build] ${msg}`);
}

if (!existsSync(ASSETS_DIR)) {
  fail(`未找到构建产物目录：${ASSETS_DIR}\n请先执行 \`npm run build\`。`);
}

const jsFiles = readdirSync(ASSETS_DIR).filter((f) => f.endsWith('.js'));
if (jsFiles.length === 0) {
  fail(`目录 ${ASSETS_DIR} 下没有 .js 产物，构建可能失败。`);
}

let hostHitFile = null;
const forbiddenHits = []; // { file, pattern }

for (const file of jsFiles) {
  const abs = join(ASSETS_DIR, file);
  const content = readFileSync(abs, 'utf8');

  if (!hostHitFile && content.includes(EXPECTED_HOST)) {
    hostHitFile = file;
  }
  for (const { name, regex } of FORBIDDEN_PATTERNS) {
    if (regex.test(content)) {
      forbiddenHits.push({ file, pattern: name });
    }
  }
}

if (!hostHitFile) {
  fail(
    `构建产物中未发现神策接入地址子串 "${EXPECTED_HOST}"。\n` +
    `可能原因：\n` +
    `  1) edgeone-assistant/.env 未被 Git 跟踪或未提交\n` +
    `  2) .env 中的 VITE_SENSORS_SERVER_URL 被 .env.local 覆盖为其他值\n` +
    `  3) CI/CD 构建时缺失 .env\n` +
    `请参阅 docs/analytics-smoke-check.md 与 README "神策埋点配置" 小节。`
  );
}
ok(`已在产物 ${hostHitFile} 中命中 "${EXPECTED_HOST}"`);

if (forbiddenHits.length > 0) {
  const detail = forbiddenHits
    .map((h) => `  - ${h.file}: 匹配到 ${h.pattern}`)
    .join('\n');
  fail(
    `构建产物中检测到退化配置，说明神策 SDK 可能无法正常上报：\n${detail}`
  );
}
ok('产物中未检测到 send_type:"none" / server_url:"" 等退化配置');

console.log('\n🎉 [verify:build] 构建产物神策配置自检通过。\n');
process.exit(0);
