/**
 * 统一埋点模块（神策 Sensors Analytics Web SDK）
 *
 * 设计要点：
 * - 所有业务代码只调用本模块导出的函数，禁止直接引用 sensors.track。
 * - SDK 初始化前调用 trackEvent/trackPageView 会进入内存队列，初始化完成后顺序补发；队列上限 50。
 * - 任何异常全部 try/catch 兜底，DEV 环境下 console.warn；生产环境静默。
 * - 未配置 VITE_SENSORS_SERVER_URL 时退化为"仅打印日志"模式，不向任何生产地址上报。
 */

import sensors from 'sa-sdk-javascript';

// ---------- 常量 ----------

const APP_NAME = 'edgeone-assistant';
// 版本号会在构建时从 package.json 注入（通过 vite define），缺失时兜底为 'unknown'
const APP_VERSION =
  (typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__) || 'unknown';

const PAGE_NAME_MAP = {
  home: '导航主页',
  chat: 'EO 助手对话页',
  leaderboard: '调用排行榜',
};

const QUEUE_LIMIT = 50;
const PAGEVIEW_DEDUP_MS = 300;

// ---------- 内部状态 ----------

let sdkReady = false;
let sdkInitFailed = false;
const pendingQueue = []; // [{ type: 'event'|'pageview', name, props }]
let lastPageView = { key: null, ts: 0 };

const isDev =
  typeof import.meta !== 'undefined' &&
  import.meta.env &&
  import.meta.env.DEV === true;

// ---------- 工具函数 ----------

function safeWarn(...args) {
  if (isDev) {
    // 仅开发环境打印，避免污染生产控制台
    console.warn('[analytics]', ...args);
  }
}

function readEnv(key) {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env) {
      return import.meta.env[key];
    }
  } catch (_) {
    /* noop */
  }
  return undefined;
}

function enqueue(item) {
  if (pendingQueue.length >= QUEUE_LIMIT) {
    pendingQueue.shift(); // 丢弃最老的
  }
  pendingQueue.push(item);
}

function flushQueue() {
  while (pendingQueue.length > 0) {
    const item = pendingQueue.shift();
    try {
      if (item.type === 'event') {
        sensors.track(item.name, item.props || {});
      } else if (item.type === 'pageview') {
        sensors.quick('autoTrackSinglePage', item.props || {});
      }
    } catch (err) {
      safeWarn('flush queue error', err);
    }
  }
}

// ---------- 对外 API ----------

/**
 * 初始化神策 SDK。应用入口只需调用一次。
 * @param {string} [username] 已知内网账号时传入，SDK 会绑定 distinct_id
 */
export function initAnalytics(username) {
  if (sdkReady || sdkInitFailed) return;

  try {
    const serverUrl = readEnv('VITE_SENSORS_SERVER_URL') || '';

    const config = {
      server_url: serverUrl,
      is_track_single_page: false, // 本项目为 hash 路由，手动触发 pageview
      show_log: isDev, // 开发环境自动开启日志
      send_type: serverUrl ? 'beacon' : 'none', // 未配置地址时不上报
      heatmap: {
        clickmap: 'not_collect',
        scroll_notice_map: 'not_collect',
      },
    };

    sensors.init(config);

    // 注册公共属性（所有事件自动携带）
    // env：区分生产/开发流量，便于在神策后台过滤；由 Vite 的 import.meta.env.PROD 推导
    // page_url_host：辅助按域名筛选（如 eo-assistant.pages.woa.com vs localhost）
    const isProd =
      typeof import.meta !== 'undefined' &&
      import.meta.env &&
      import.meta.env.PROD === true;
    const pageUrlHost =
      typeof location !== 'undefined' && location.hostname
        ? location.hostname
        : 'unknown';
    sensors.registerPage({
      app_name: APP_NAME,
      app_version: APP_VERSION,
      env: isProd ? 'prod' : 'dev',
      page_url_host: pageUrlHost,
    });

    if (username) {
      try {
        sensors.login(username);
      } catch (err) {
        safeWarn('sensors.login failed', err);
      }
    }

    sdkReady = true;
    flushQueue();

    if (!serverUrl) {
      // 环境变量缺失是线上排查"无数据"的首要信号，必须在生产控制台也可见，
      // 因此这里直接使用 console.warn 而非仅 DEV 生效的 safeWarn。
      // eslint-disable-next-line no-console
      console.warn(
        '[analytics] 未配置 VITE_SENSORS_SERVER_URL，SDK 处于仅日志模式，不会上报生产数据。',
      );
    }
  } catch (err) {
    sdkInitFailed = true;
    safeWarn('initAnalytics failed', err);
  }
}

/**
 * 绑定/升级用户身份，常用于登录态后置识别场景。
 * @param {string} username
 */
export function identifyUser(username) {
  if (!username) return;
  try {
    if (sdkReady) {
      sensors.login(username);
    } else {
      // 初始化前先缓存，初始化完成后调用 initAnalytics 传入即可
      safeWarn('identifyUser called before SDK ready, ignored:', username);
    }
  } catch (err) {
    safeWarn('identifyUser error', err);
  }
}

/**
 * 上报自定义事件。
 * @param {string} name 事件英文名
 * @param {object} [props] 事件属性
 */
export function trackEvent(name, props = {}) {
  if (!name) return;
  try {
    // DEV-only 稳定前缀日志，供 E2E 脚本用 page.on('console') 捕获
    if (isDev) console.info('[analytics]', name, props);
    if (!sdkReady) {
      enqueue({ type: 'event', name, props });
      return;
    }
    sensors.track(name, props);
  } catch (err) {
    safeWarn('trackEvent error', name, err);
  }
}

/**
 * 上报页面浏览事件（$pageview）。带 300ms 去重。
 * @param {string} pageKey home | chat | leaderboard
 * @param {string} [fromPage] 上一页的 pageKey，首次为 'direct'
 */
export function trackPageView(pageKey, fromPage) {
  if (!pageKey) return;
  try {
    const now = Date.now();
    if (
      lastPageView.key === pageKey &&
      now - lastPageView.ts < PAGEVIEW_DEDUP_MS
    ) {
      return; // 抖动去重
    }
    lastPageView = { key: pageKey, ts: now };

    const props = {
      page_key: pageKey,
      page_name: PAGE_NAME_MAP[pageKey] || pageKey,
      from_page: fromPage || 'direct',
      $url: typeof location !== 'undefined' ? location.href : '',
      $referrer: typeof document !== 'undefined' ? document.referrer : '',
    };

    // DEV-only 稳定前缀日志，供 E2E 脚本捕获 $pageview
    if (isDev) console.info('[analytics]', '$pageview', props);

    if (!sdkReady) {
      enqueue({ type: 'pageview', props });
      return;
    }
    sensors.quick('autoTrackSinglePage', props);
  } catch (err) {
    safeWarn('trackPageView error', pageKey, err);
  }
}

/**
 * 判断是否允许上报用户提问原文（默认关闭，合规要求）。
 */
export function isQuestionLoggingEnabled() {
  const flag = readEnv('VITE_SENSORS_LOG_QUESTION');
  return flag === 'true' || flag === true;
}

export default {
  initAnalytics,
  identifyUser,
  trackEvent,
  trackPageView,
  isQuestionLoggingEnabled,
};
