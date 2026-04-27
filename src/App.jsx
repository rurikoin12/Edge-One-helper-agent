import { useState, useRef, useEffect, useCallback } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import mermaid from 'mermaid'
import DOMPurify from 'dompurify'
import './App.css'
import { trackEvent, trackPageView } from './analytics.js'

// Mermaid 初始化
mermaid.initialize({ startOnLoad: false, theme: 'neutral', securityLevel: 'sandbox', htmlLabels: false })

let mermaidId = 0
function MermaidChart({ code }) {
  const ref = useRef(null)
  const [status, setStatus] = useState('rendering') // 'rendering' | 'success' | 'failed'
  
  useEffect(() => {
    if (!ref.current || !code.trim()) return
    const id = `mermaid-${++mermaidId}`
    let cancelled = false
    
    // 先校验语法，失败不渲染（避免浏览器出现炸弹图标）
    mermaid.parse(code.trim()).then(() => {
      return mermaid.render(id, code.trim())
    }).then(({ svg }) => {
      if (cancelled || !ref.current) return
      ref.current.innerHTML = DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, ADD_TAGS: ['foreignObject'] })
      setStatus('success')
    }).catch(() => {
      // 渲染失败：不显示错误，只标记状态（外层会显示"图表生成中..."）
      if (cancelled) return
      setStatus('failed')
      // 清空可能被 mermaid 写入的错误内容
      if (ref.current) ref.current.textContent = ''
    })
    
    return () => { cancelled = true }
  }, [code])
  
  return (
    <div className="mermaid-wrap">
      <div ref={ref} className={`mermaid-chart ${status === 'success' ? 'visible' : 'hidden'}`} />
      {status !== 'success' && (
        <div className="mermaid-placeholder">
          <span className="mermaid-spinner">⚙️</span>
          <span>图表生成中...</span>
        </div>
      )}
    </div>
  )
}

const MERMAID_KEYWORDS = ['graph ', 'graph\n', 'flowchart ', 'sequenceDiagram', 'classDiagram', 'stateDiagram', 'erDiagram', 'gantt', 'pie ', 'pie\n', 'gitGraph']

function isMermaidCode(code) {
  const trimmed = (code || '').trim()
  return MERMAID_KEYWORDS.some(kw => trimmed.startsWith(kw))
}

const KNOT_API = 'https://knot.woa.com/apigw/api/v1/agents/agui'
const TOKEN = 'd1a237d8216b4383ac83f069154d7aa3'
const ROUTER_ID = '9bc7bbbc6f854814a8600bc16ee1d357'
const EO_WORKSPACE_UUID = 'eb4e06f3-04e3-4464-bb05-1e1f87131ff4'

// === 反馈问卷（腾讯问卷）===
// 未配置时入口按钮会置灰。配置方式见 docs/反馈问卷配置指南.md
const FEEDBACK_FORM_URL = import.meta.env.VITE_FEEDBACK_FORM_URL || ''

const AGENT_MAP = {
  security: { id: '23cf01620ef8478e9b8629c55f26f918', name: 'EdgeOne 安全分析专家', emoji: '🛡️' },
  conf_duty: { id: 'd318db6305534140b29590bba3bba917', name: 'EdgeOne 配置排障专家', emoji: '🔧' },
  ticket_helper: { id: 'a676f6f11833472f9410e71f13edcbdf', name: 'EdgeOne 工单录入助手', emoji: '📋' },
  ticket_check: { id: 'f2cb33d2bc724f9b932b1810a77715f6', name: 'EdgeOne 工单预检助手', emoji: '✅' },
  test_analyzer: { id: '21992a67d6d5466391072ac397849b68', name: 'EdgeOne 测试分析助手', emoji: '🧪' },
  tf_analyzer: { id: '0612bc3e4f854e01a7a8abdf572c8ff9', name: 'EdgeOne TF接入分析助手', emoji: '🔌' },
  duty_helper: { id: 'a7e7747e84f14b62883313fdd7dc3592', name: 'EdgeOne 故障诊断专家', emoji: '🔍' },
  troubleshoot: { id: 'ac71991e2c0d4f57947c70eb689da1ba', name: 'EdgeOne 运维指导专家', emoji: '📖' },
  op_assistant: { id: 'cf6f7df00b84416c87812c74d91438d5', name: 'EdgeOne 运营助手', emoji: '⚡' },
  eo_helper: { id: '6e1b492a9119438080f3e28d2fd7353f', name: 'EdgeOne 接入指引助手', emoji: '🧭' },
  frontend: { id: '652fb9ad6006492a96b55a931bac221c', name: 'EdgeOne 前端助手', emoji: '💻' },
}

// 导航页 Agent 分组（按使用频率排序）
const NAV_AGENTS = [
  { key: 'duty_helper', desc: '查日志、诊断故障' },
  { key: 'security', desc: '攻击分析、策略排查' },
  { key: 'troubleshoot', desc: '操作指导、最佳实践' },
  { key: 'conf_duty', desc: 'Lego 配置、配置下发' },
  { key: 'ticket_helper', desc: '录工单、格式化' },
  { key: 'ticket_check', desc: '工单预检、信息核查' },
  { key: 'op_assistant', desc: '手工配置、代码检索' },
  { key: 'eo_helper', desc: '售前咨询、迁移方案' },
  { key: 'frontend', desc: '前端开发、控制台问题' },
  { key: 'test_analyzer', desc: 'QTA 测试用例分析' },
  { key: 'tf_analyzer', desc: 'TerraForm 接入检查' },
]

const NAV_TOOLS = [
  { name: '💰 报价项目指引', url: 'https://rickyrcwang.devcloud.woa.com/cpq.html', desc: '套餐选择 + 费用测算' },
  { name: '📊 刊例价查询', url: 'https://rickyrcwang.devcloud.woa.com/price-list.html', desc: '全量计费项价格表' },
  { name: '🔑 企业版开通指引', url: 'https://rickyrcwang.devcloud.woa.com/enterprise-activation.html', desc: '兑换码开通流程' },
  { name: '📈 日志费用计算器', url: 'https://eo-log-cost-calculator.pages.woa.com/', desc: '日志服务费用对比' },
]

// 分阶段滚动文案池
const STATUS_PHASES = {
  routing: [
    '🧠 容我想想该派谁去处理这事儿...',
    '🔮 正在翻通讯录找最靠谱的人...',
    '🎯 收到！让我看看谁最擅长这个...',
    '📋 来了来了，我先看看这活儿归谁管...',
    '🏃 老板别急，我跑步去找人！',
    '💡 嗯...这个问题我知道该找谁，稍等！',
    '🤔 让我想想...对了！我知道找谁了',
  ],
  connecting: [
    '📡 已经拍了拍 {name} 的肩膀，TA 正在赶来...',
    '🤝 {name} 接单了！正在放下手里的奶茶赶过来',
    '📞 正在呼叫 {name}，电话响了第二声...',
    '🏃 {name} 收到消息，正在小跑赶来的路上！',
    '✋ {name}：收到！我来处理，两秒钟',
    '📋 已经把工单递给 {name} 了，TA 正在看...',
    '🎯 好消息！{name} 说这事儿 TA 熟，马上搞',
  ],
  working: [
    '🔍 {name} 已就位，正在翻箱倒柜找线索...',
    '🔧 工程师戴上眼镜开始干活了，正在调数据...',
    '📊 正在查阅相关记录，工程师看得很认真...',
    '💻 键盘敲击声响起，工程师进入了专注模式...',
    '🗂️ 正在扒拉日志和配置，一条一条核对中...',
    '📝 专家正在写分析报告的草稿，别催 TA...',
    '🧐 工程师眉头紧锁，说"这个我得仔细看看"',
  ],
  waiting: [
    '⏳ 问题有点复杂，工程师申请了加班处理...',
    '🧐 数据量比预想的大，工程师还在翻第二页...',
    '📝 已经分析到一半了，正在整理结论...',
    '🔬 工程师说"快了快了"（工程师的"快了"你懂的）',
    '☕ 工程师太专注忘了喝水，我帮 TA 倒了杯咖啡',
    '🤓 报告写到一半了，工程师说质量比速度重要',
    '💪 复杂问题就得慢工出细活，请再给一点时间~',
  ],
  longWait: [
    '💪 工程师还在埋头苦干，向您保证没有摸鱼！',
    '🧑‍💻 已经催了三次了，工程师说"真的马上好"',
    '☕ 要不您先喝口水？结论已经在路上了',
    '🏋️ 这道题确实够硬核的，但难不倒我们的专家',
    '😅 工程师让我转告：这个问题值得等一等',
    '🌙 虽然等得有点久，但结果一定不会让您失望！',
    '🫡 工程师表示正在全力以赴，请老板再给点时间',
  ],
}

function getPhaseForTime(seconds) {
  if (seconds < 5) return 'routing'
  if (seconds < 10) return 'connecting'
  if (seconds < 20) return 'working'
  if (seconds < 40) return 'waiting'
  return 'longWait'
}

function getStatusText(phase, agentName) {
  const pool = STATUS_PHASES[phase]
  const text = pool[Math.floor(Math.random() * pool.length)]
  return agentName ? text.replace(/\{name\}/g, agentName) : text
}

const STORAGE_KEYS = {
  messages: 'eo-assistant-messages',
  conversationIds: 'eo-assistant-conv-ids',
  currentAgent: 'eo-assistant-current-agent',
  feedback: 'eo-assistant-feedback',
  stats: 'eo-assistant-stats',
}

const DEFAULT_WELCOME = {
  role: 'assistant',
  content: '你好呀！我是你的 **EdgeOne 提效小助手** ⚡\n\n不管你是要排查故障、分析安全攻击、录工单、查价格还是找代码，告诉我就行，我来帮你找到最合适的专家 🎯\n\n试试直接描述你的问题吧～'
}

function loadFromStorage(key, fallback) {
  try {
    const saved = localStorage.getItem(key)
    return saved ? JSON.parse(saved) : fallback
  } catch { return fallback }
}

function saveToStorage(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch {}
}

function randomPick(arr) {
  return arr[Math.floor(Math.random() * arr.length)]
}

async function callKnotStream(agentId, message, conversationId, onChunk, abortSignal, workspaceUuid = null) {
  const inputBody = { message, conversation_id: conversationId, model: '', stream: true }
  if (workspaceUuid) {
    inputBody.chat_extra = { agent_client_uuid: workspaceUuid }
  }
  const response = await fetch(`${KNOT_API}/${agentId}`, {
    method: 'POST',
    headers: { 'x-knot-api-token': TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ input: inputBody }),
    signal: abortSignal,
  })

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let fullContent = ''
  let newConversationId = conversationId

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    const chunk = decoder.decode(value, { stream: true })
    for (const line of chunk.split('\n')) {
      const trimmed = line.replace(/^data:/, '').trim()
      if (!trimmed || trimmed === '[DONE]') continue
      try {
        const msg = JSON.parse(trimmed)
        if (msg.type === 'TEXT_MESSAGE_CONTENT') {
          fullContent += msg.rawEvent?.content || ''
          onChunk?.(fullContent)
        }
        if (msg.rawEvent?.conversation_id) newConversationId = msg.rawEvent.conversation_id
      } catch {}
    }
  }
  return { content: fullContent, conversationId: newConversationId }
}

function parseRouterResponse(text) {
  try { return JSON.parse(text.trim()) } catch {}
  const match = text.match(/\{[\s\S]*\}/)
  if (match) { try { return JSON.parse(match[0]) } catch {} }
  return null
}

// 记录使用数据
function trackUsage(agentKey, type) {
  // type: 'navClick' (导航页点击) 或 'routeHit' (路由命中)
  const stats = loadFromStorage(STORAGE_KEYS.stats, {})
  if (!stats[agentKey]) stats[agentKey] = { navClicks: 0, routeHits: 0 }
  if (type === 'navClick') stats[agentKey].navClicks += 1
  else if (type === 'routeHit') stats[agentKey].routeHits += 1
  saveToStorage(STORAGE_KEYS.stats, stats)
}

function Leaderboard({ onBack }) {
  const stats = loadFromStorage(STORAGE_KEYS.stats, {})
  
  // 合并所有 Agent + 工具的数据，按总次数排序
  const allItems = [
    ...Object.keys(AGENT_MAP).map(key => ({
      key,
      name: AGENT_MAP[key].name,
      emoji: AGENT_MAP[key].emoji,
      navClicks: stats[key]?.navClicks || 0,
      routeHits: stats[key]?.routeHits || 0,
      total: (stats[key]?.navClicks || 0) + (stats[key]?.routeHits || 0),
    })),
    ...NAV_TOOLS.map((tool, idx) => {
      const key = `tool_${idx}`
      return {
        key,
        name: tool.name,
        emoji: '',
        navClicks: stats[key]?.navClicks || 0,
        routeHits: stats[key]?.routeHits || 0,
        total: (stats[key]?.navClicks || 0) + (stats[key]?.routeHits || 0),
      }
    }),
  ].sort((a, b) => b.total - a.total)

  const top3 = allItems.slice(0, 3)
  const rest = allItems.slice(3)
  const totalAll = allItems.reduce((s, i) => s + i.total, 0)

  return (
    <div className="home-page">
      <div className="leaderboard-header">
        <button className="back-btn" onClick={() => { trackEvent('leaderboard_back_click'); onBack() }}>← 返回</button>
        <h1>📊 Agent 调用排行榜</h1>
        <p className="home-subtitle">总调用 {totalAll} 次 · 数据来源：本浏览器</p>
      </div>

      {/* 冠军台 */}
      {totalAll > 0 && (
        <div className="podium">
          {/* 第二名 */}
          <div className="podium-item second">
            {top3[1] ? (
              <>
                <span className="podium-medal">🥈</span>
                <span className="podium-emoji">{top3[1].emoji}</span>
                <span className="podium-name">{top3[1].name}</span>
                <span className="podium-count">{top3[1].total} 次</span>
                <div className="podium-bar second-bar" />
              </>
            ) : <div className="podium-bar second-bar empty" />}
          </div>
          {/* 第一名 */}
          <div className="podium-item first">
            {top3[0] ? (
              <>
                <span className="podium-medal">🥇</span>
                <span className="podium-emoji">{top3[0].emoji}</span>
                <span className="podium-name">{top3[0].name}</span>
                <span className="podium-count">{top3[0].total} 次</span>
                <div className="podium-bar first-bar" />
              </>
            ) : <div className="podium-bar first-bar empty" />}
          </div>
          {/* 第三名 */}
          <div className="podium-item third">
            {top3[2] ? (
              <>
                <span className="podium-medal">🥉</span>
                <span className="podium-emoji">{top3[2].emoji}</span>
                <span className="podium-name">{top3[2].name}</span>
                <span className="podium-count">{top3[2].total} 次</span>
                <div className="podium-bar third-bar" />
              </>
            ) : <div className="podium-bar third-bar empty" />}
          </div>
        </div>
      )}

      {totalAll === 0 && (
        <div className="leaderboard-empty">
          <p>🏟️ 排行榜还是空的～</p>
          <p>开始使用后数据会自动出现</p>
        </div>
      )}

      {/* 完整排行 */}
      {rest.length > 0 && (
        <div className="leaderboard-list">
          {rest.map((item, idx) => (
            <div key={item.key} className="leaderboard-row">
              <span className="leaderboard-rank">{idx + 4}</span>
              <span className="leaderboard-emoji">{item.emoji}</span>
              <span className="leaderboard-name">{item.name}</span>
              <div className="leaderboard-bar-wrap">
                <div className="leaderboard-bar-fill" style={{ width: `${top3[0]?.total ? (item.total / top3[0].total * 100) : 0}%` }} />
              </div>
              <span className="leaderboard-count">{item.total} 次</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function HomePage({ onStartChat, onOpenLeaderboard }) {
  const handleHeroClick = () => {
    trackEvent('nav_item_click', {
      item_type: 'cta',
      item_key: 'hero_chat_cta',
      item_name: '🎯 不确定找谁？直接对话，智能推荐',
    })
    onStartChat()
  }

  const handleLeaderboardEntryClick = () => {
    trackEvent('nav_item_click', {
      item_type: 'entry',
      item_key: 'leaderboard_entry',
      item_name: '📊 Agent 调用排行榜',
    })
    onOpenLeaderboard()
  }

  const handleAgentCardClick = (key, agent, position) => {
    trackEvent('nav_item_click', {
      item_type: 'agent',
      item_key: key,
      item_name: agent.name,
      item_url: `https://knot.woa.com/chat?web_key=${agent.id}`,
      position,
    })
    trackUsage(key, 'navClick')
  }

  const handleToolCardClick = (idx, tool) => {
    const key = `tool_${idx}`
    trackEvent('nav_item_click', {
      item_type: 'tool',
      item_key: key,
      item_name: tool.name,
      item_url: tool.url,
      position: idx,
    })
    trackUsage(key, 'navClick')
  }

  return (
    <div className="home-page">
      <div className="home-hero">
        <div className="home-logo">
          <img src="/avatar-agent.png" alt="助手" className="home-logo-img" />
        </div>
        <h1>EdgeOne 提效助手</h1>
        <p className="home-subtitle">内部团队统一答疑入口，智能匹配最合适的专家</p>
        <button className="home-cta" onClick={handleHeroClick}>
          🎯 不确定找谁？直接对话，智能推荐
        </button>
      </div>

      <div className="home-section">
        <h2>🔧 直接找专家</h2>
        <p className="home-section-desc">清楚自己的问题类型？直接点对应专家</p>
        <div className="home-grid">
          {NAV_AGENTS.map(({ key, desc }, idx) => {
            const agent = AGENT_MAP[key]
            return (
              <a key={key} className="home-card" href={`https://knot.woa.com/chat?web_key=${agent.id}`} target="_blank" rel="noopener noreferrer" onClick={() => handleAgentCardClick(key, agent, idx)}>
                <span className="home-card-emoji">{agent.emoji}</span>
                <div className="home-card-info">
                  <span className="home-card-name">{agent.name}</span>
                  <span className="home-card-desc">{desc}</span>
                </div>
              </a>
            )
          })}
        </div>
      </div>

      <div className="home-section">
        <h2>🔗 实用工具</h2>
        <p className="home-section-desc">报价、查价、费用计算等交互工具</p>
        <div className="home-grid tools">
          {NAV_TOOLS.map((tool, idx) => (
            <a key={idx} className="home-card tool" href={tool.url} target="_blank" rel="noopener noreferrer" onClick={() => handleToolCardClick(idx, tool)}>
              <div className="home-card-info">
                <span className="home-card-name">{tool.name}</span>
                <span className="home-card-desc">{tool.desc}</span>
              </div>
            </a>
          ))}
        </div>
      </div>

      <div className="home-footer">
        <button className="leaderboard-link" onClick={handleLeaderboardEntryClick}>
          📊 Agent 调用排行榜
        </button>
      </div>
    </div>
  )
}

function App() {
  const [page, setPage] = useState(() => {
    const h = window.location.hash.replace('#', '')
    return ['chat', 'leaderboard'].includes(h) ? h : 'home'
  })
  // 保存上一页 pageKey，用于 PV 事件的 from_page 属性
  const previousPageRef = useRef(null)

  // 页面切换时更新 URL hash
  const navigateTo = useCallback((target) => {
    setPage(prev => {
      previousPageRef.current = prev
      return target
    })
    window.history.pushState(null, '', `#${target}`)
  }, [])

  // 监听浏览器前进/后退
  useEffect(() => {
    const handlePopState = () => {
      const h = window.location.hash.replace('#', '')
      const next = ['chat', 'leaderboard'].includes(h) ? h : 'home'
      setPage(prev => {
        previousPageRef.current = prev
        return next
      })
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  // 页面切换后触发 $pageview 事件（含首次挂载）
  useEffect(() => {
    trackPageView(page, previousPageRef.current || 'direct')
  }, [page])

  const [messages, setMessages] = useState(() => {
    const saved = loadFromStorage(STORAGE_KEYS.messages, null)
    return saved && saved.length > 0 ? saved.map(m => ({ ...m, isStreaming: false })) : [DEFAULT_WELCOME]
  })
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [status, setStatus] = useState('')
  const [conversationIds, setConversationIds] = useState(() => loadFromStorage(STORAGE_KEYS.conversationIds, {}))
  const [currentAgent, setCurrentAgent] = useState(() => loadFromStorage(STORAGE_KEYS.currentAgent, null))
  const [feedbackVisible, setFeedbackVisible] = useState(false)
  const [feedbackExpanded, setFeedbackExpanded] = useState(false)
  const [lastRouteContext, setLastRouteContext] = useState(null) // {question, agent, alternatives, agentKey}
  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)
  const abortControllerRef = useRef(null)
  const statusTimerRef = useRef(null)
  const statusStartRef = useRef(0)
  // 记录发送时间戳，用于 chat_stop 事件的 elapsed_seconds 计算
  const sendStartRef = useRef(0)

  // 启动滚动状态文案（必须在 switchAgent 之前声明）
  const stopStatusScroll = useCallback(() => {
    if (statusTimerRef.current) {
      clearInterval(statusTimerRef.current)
      statusTimerRef.current = null
    }
    setStatus('')
  }, [])

  const startStatusScroll = useCallback((agentName = null) => {
    stopStatusScroll()
    statusStartRef.current = Date.now()
    const tick = () => {
      const elapsed = (Date.now() - statusStartRef.current) / 1000
      const phase = getPhaseForTime(elapsed)
      setStatus(getStatusText(phase, agentName))
    }
    tick()
    statusTimerRef.current = setInterval(tick, 2500)
  }, [stopStatusScroll])

  // 记录反馈到 localStorage
  const saveFeedback = useCallback((question, routedTo, userChoice) => {
    const feedbacks = loadFromStorage(STORAGE_KEYS.feedback, [])
    feedbacks.push({ question, routedTo, userChoice, timestamp: new Date().toISOString() })
    saveToStorage(STORAGE_KEYS.feedback, feedbacks)
  }, [])

  // 用户选了另一个 Agent，重新调用
  const switchAgent = useCallback(async (agentKey) => {
    if (!lastRouteContext) return
    const agentInfo = AGENT_MAP[agentKey]
    if (!agentInfo) return

    saveFeedback(lastRouteContext.question, lastRouteContext.agentKey, agentKey)
    trackEvent('chat_agent_switch', {
      from_agent_key: lastRouteContext.agentKey,
      to_agent_key: agentKey,
      to_agent_name: agentInfo.name,
      is_recommended: Array.isArray(lastRouteContext.alternatives)
        && lastRouteContext.alternatives.includes(agentKey),
    })

    setFeedbackVisible(false)
    setFeedbackExpanded(false)
    setIsLoading(true)
    setCurrentAgent(agentKey)

    const abortController = new AbortController()
    abortControllerRef.current = abortController
    startStatusScroll(agentInfo.name)

    setMessages(prev => [...prev, {
      role: 'assistant',
      content: `🔄 已切换到 **${agentInfo.name}**，重新回答中...`,
      isRouter: true, isStreaming: false
    }, { role: 'assistant', content: '', isStreaming: true }])

    try {
      const result = await callKnotStream(agentInfo.id, lastRouteContext.question, '',
        (c) => setMessages(prev => { const u = [...prev]; u[u.length-1] = { role: 'assistant', content: c, isStreaming: true }; return u }),
        abortController.signal, EO_WORKSPACE_UUID)

      if (!abortController.signal.aborted) {
        setConversationIds(prev => ({ ...prev, [agentKey]: result.conversationId }))
        setMessages(prev => { const u = [...prev]; u[u.length-1] = { role: 'assistant', content: result.content || '暂时没收到回复，再试一次？', isStreaming: false }; return u })
        setFeedbackVisible(true)
        setFeedbackExpanded(false)
        setLastRouteContext(prev => ({ ...prev, agentKey }))
      }
    } catch (error) {
      if (error.name !== 'AbortError') {
        setMessages(prev => { const u = [...prev]; u[u.length-1] = { role: 'assistant', content: '⚠️ 切换专家失败，请重试~', isStreaming: false }; return u })
      }
    } finally {
      setIsLoading(false)
      stopStatusScroll()
      abortControllerRef.current = null
    }
  }, [lastRouteContext, saveFeedback, startStatusScroll, stopStatusScroll])

  // 自动保存到 localStorage
  useEffect(() => {
    const toSave = messages.map(m => ({ ...m, isStreaming: false }))
    saveToStorage(STORAGE_KEYS.messages, toSave)
  }, [messages])

  useEffect(() => { saveToStorage(STORAGE_KEYS.conversationIds, conversationIds) }, [conversationIds])
  useEffect(() => { saveToStorage(STORAGE_KEYS.currentAgent, currentAgent) }, [currentAgent])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleStop = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    const elapsedSeconds = sendStartRef.current
      ? Math.round((Date.now() - sendStartRef.current) / 100) / 10
      : 0
    trackEvent('chat_stop', {
      current_agent_key: currentAgent || 'unknown',
      elapsed_seconds: elapsedSeconds,
    })
    setIsLoading(false)
    stopStatusScroll()
    if (lastRouteContext) {
      setFeedbackVisible(true)
      setFeedbackExpanded(false)
    }
    // 标记最后一条消息为非流式
    setMessages(prev => {
      const updated = [...prev]
      const last = updated[updated.length - 1]
      if (last && last.isStreaming) {
        updated[updated.length - 1] = { ...last, isStreaming: false, content: last.content + '\n\n*（回答已终止）*' }
      }
      return updated
    })
  }, [])

  const sendMessage = async () => {
    const trimmed = input.trim()
    if (!trimmed || isLoading) return

    const abortController = new AbortController()
    abortControllerRef.current = abortController
    sendStartRef.current = Date.now()

    // 合规：仅上报字数与会话状态，不上报用户原文
    trackEvent('chat_message_send', {
      question_length: trimmed.length,
      has_history: messages.length > 1,
    })

    setFeedbackVisible(false)
    setFeedbackExpanded(false)
    setMessages(prev => [...prev, { role: 'user', content: trimmed }])
    setInput('')
    setIsLoading(true)

    try {
      // Step 1: Router
      startStatusScroll()
      setMessages(prev => [...prev, { role: 'assistant', content: '', isStreaming: true, isRouter: true }])

      const routerResult = await callKnotStream(ROUTER_ID, trimmed, '', null, abortController.signal)
      const route = parseRouterResponse(routerResult.content)

      if (abortController.signal.aborted) return

      if (!route) {
        // 兜底
        startStatusScroll(AGENT_MAP.op_assistant.name)
        setMessages(prev => {
          const updated = [...prev]
          updated[updated.length - 1] = { role: 'assistant', content: '🧭 没完全听懂，先帮你找万能助手看看~', isRouter: true, isStreaming: false }
          return [...updated, { role: 'assistant', content: '', isStreaming: true }]
        })
        const r = await callKnotStream(AGENT_MAP.op_assistant.id, trimmed, conversationIds.op_assistant || '',
          (c) => setMessages(prev => { const u = [...prev]; u[u.length-1] = { role: 'assistant', content: c, isStreaming: true }; return u }),
          abortController.signal, EO_WORKSPACE_UUID)
        if (!abortController.signal.aborted) {
          setConversationIds(prev => ({ ...prev, op_assistant: r.conversationId }))
          setCurrentAgent('op_assistant')
          setMessages(prev => { const u = [...prev]; u[u.length-1] = { role: 'assistant', content: r.content || '暂时没收到回复，再试一次？', isStreaming: false }; return u })
        }
        return
      }

      // Web 工具
      if (route.agent === 'web_tool') {
        trackEvent('chat_route_hit', {
          agent_key: 'web_tool',
          tool_url: route.url,
          tool_display_name: route.display_name,
        })
        setMessages(prev => {
          const u = [...prev]; u[u.length-1] = {
            role: 'assistant',
            content: `🔗 **${route.display_name}**\n\n👉 [点击打开](${route.url})\n\n${route.description || ''}`,
            isStreaming: false
          }; return u
        })
        return
      }

      // 追问
      if (route.agent === 'clarify') {
        trackEvent('chat_route_clarify', {
          // 合规：只上报 Router 返回的追问文本，不包含用户原问
          clarify_question: route.question || '',
        })
        setMessages(prev => {
          const u = [...prev]; u[u.length-1] = { role: 'assistant', content: `🤔 ${route.question}`, isStreaming: false }; return u
        })
        return
      }

      // Step 2: 调子 Agent
      const agentInfo = AGENT_MAP[route.agent] || AGENT_MAP.op_assistant
      const agentKey = route.agent in AGENT_MAP ? route.agent : 'op_assistant'
      startStatusScroll(agentInfo.name)
      setCurrentAgent(agentKey)

      // 保存路由上下文（用于反馈切换）
      setLastRouteContext({
        question: trimmed,
        agentKey,
        alternatives: route.alternatives || [],
      })
      trackUsage(agentKey, 'routeHit')
      trackEvent('chat_route_hit', {
        agent_key: agentKey,
        agent_name: agentInfo.name,
        alternatives: route.alternatives || [],
        tip_shown: Boolean(route.tip),
      })

      setMessages(prev => {
        const u = [...prev]
        u[u.length-1] = {
          role: 'assistant',
          content: `${agentInfo.emoji} **${agentInfo.name}** 来帮你啦！${route.tip ? `\n\n💡 ${route.tip}` : ''}`,
          isRouter: true, isStreaming: false
        }
        return [...u, { role: 'assistant', content: '', isStreaming: true }]
      })

      const agentResult = await callKnotStream(agentInfo.id, trimmed, conversationIds[agentKey] || '',
        (c) => setMessages(prev => { const u = [...prev]; u[u.length-1] = { role: 'assistant', content: c, isStreaming: true }; return u }),
        abortController.signal, EO_WORKSPACE_UUID)

      if (!abortController.signal.aborted) {
        setConversationIds(prev => ({ ...prev, [agentKey]: agentResult.conversationId }))
        setMessages(prev => { const u = [...prev]; u[u.length-1] = { role: 'assistant', content: agentResult.content || '暂时没收到回复，再试一次？', isStreaming: false }; return u })
        setFeedbackVisible(true)
        setFeedbackExpanded(false)
      }

    } catch (error) {
      if (error.name === 'AbortError') return // 用户主动终止
      console.error('Error:', error)
      setMessages(prev => { const u = [...prev]; u[u.length-1] = { role: 'assistant', content: '⚠️ 网络连接异常，请检查内网连接后重试~', isStreaming: false }; return u })
    } finally {
      setIsLoading(false)
      stopStatusScroll()
      abortControllerRef.current = null
      inputRef.current?.focus()
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() }
  }

  const handleNewChat = () => {
    trackEvent('chat_new_conversation', {
      previous_agent_key: currentAgent || '',
    })
    if (abortControllerRef.current) abortControllerRef.current.abort()
    const newMessages = [{ role: 'assistant', content: '新对话开始啦 ✨ 有什么我可以帮你的？' }]
    setMessages(newMessages)
    setConversationIds({})
    setCurrentAgent(null)
    setInput('')
    setStatus('')
    setIsLoading(false)
    setFeedbackVisible(false)
    setFeedbackExpanded(false)
    setLastRouteContext(null)
    // 清除 localStorage（保留反馈记录）
    const feedbackData = loadFromStorage(STORAGE_KEYS.feedback, [])
    Object.values(STORAGE_KEYS).forEach(k => localStorage.removeItem(k))
    saveToStorage(STORAGE_KEYS.messages, newMessages)
    saveToStorage(STORAGE_KEYS.feedback, feedbackData)
  }

  if (page === 'home') {
    return <HomePage onStartChat={() => navigateTo('chat')} onOpenLeaderboard={() => navigateTo('leaderboard')} />
  }

  if (page === 'leaderboard') {
    return <Leaderboard onBack={() => navigateTo('home')} />
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-left">
          <div className="logo" onClick={() => navigateTo('home')} style={{cursor: 'pointer'}}>
            <div className="logo-icon">⚡</div>
            <h1>EdgeOne 提效助手</h1>
          </div>
          <span className="badge">BETA</span>
          {currentAgent && AGENT_MAP[currentAgent] && (
            <span className="current-agent">{AGENT_MAP[currentAgent].name}</span>
          )}
        </div>
        <button className="new-chat-btn" onClick={handleNewChat}>+ 新对话</button>
      </header>

      <main className="chat-container">
        <div className="messages">
          {messages.map((msg, idx) => (
            <div key={idx} className={`message ${msg.role} ${msg.isRouter ? 'router' : ''}`}>
              <div className="message-avatar">
                {msg.role === 'assistant'
                  ? <img src="/avatar-agent.png" alt="助手" className="avatar-img" />
                  : <img src="/avatar-user.png" alt="用户" className="avatar-img" />}
              </div>
              <div className="message-content">
                {msg.role === 'assistant' ? (
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      a: ({ node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
                      code: ({ node, inline, className, children, ...props }) => {
                        if (inline) return <code className="inline-code" {...props}>{children}</code>
                        const codeStr = String(children).replace(/\n$/, '')
                        // 检测 Mermaid 图表
                        if (isMermaidCode(codeStr) || (className && className.includes('mermaid'))) {
                          return <MermaidChart code={codeStr} />
                        }
                        return <pre className="code-block"><code {...props}>{children}</code></pre>
                      }
                    }}
                  >{msg.content}</ReactMarkdown>
                ) : <p>{msg.content}</p>}
                {msg.isStreaming && <span className="cursor-blink">▊</span>}
              </div>
            </div>
          ))}
          
          {/* 路由反馈区域 */}
          {feedbackVisible && !isLoading && lastRouteContext && (
            <div className="feedback-area">
              <div className="feedback-prompt">
                <span>🎯 找到你想要的专家了吗？</span>
              <div className="feedback-actions">
                  <button className="feedback-btn good" onClick={() => {
                    trackEvent('chat_feedback_positive', {
                      agent_key: lastRouteContext?.agentKey || currentAgent || 'unknown',
                    })
                    setFeedbackVisible(false)
                    setFeedbackExpanded(false)
                  }}>
                    👍 是的
                  </button>
                  <button className="feedback-btn switch" onClick={() => setFeedbackExpanded(!feedbackExpanded)}>
                    🔄 换个专家
                  </button>
                </div>
              </div>
              {feedbackExpanded && (
                <div className="feedback-agents">
                  <span className="feedback-label">选择更合适的专家：</span>
                  <div className="agent-chips">
                    {/* 先按 alternatives 排序，再列其他 Agent */}
                    {[
                      ...(lastRouteContext.alternatives || []),
                      ...Object.keys(AGENT_MAP).filter(k => 
                        k !== lastRouteContext.agentKey && 
                        !(lastRouteContext.alternatives || []).includes(k)
                      )
                    ].map(key => {
                      const agent = AGENT_MAP[key]
                      if (!agent) return null
                      const isAlt = (lastRouteContext.alternatives || []).includes(key)
                      return (
                        <button 
                          key={key} 
                          className={`agent-chip ${isAlt ? 'recommended' : ''}`}
                          onClick={() => switchAgent(key)}
                        >
                          {agent.emoji} {agent.name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>
      </main>

      <footer className="input-area">
        {/* 反馈入口 */}
        <div className="feedback-entry-row">
          <button
            className="feedback-entry"
            onClick={() => {
              if (!FEEDBACK_FORM_URL) return
              trackEvent('nav_item_click', {
                item_type: 'feedback',
                item_key: 'feedback_form',
                item_name: '反馈问题｜帮我们变得更好',
                item_url: FEEDBACK_FORM_URL,
              })
              window.open(FEEDBACK_FORM_URL, '_blank', 'noopener')
            }}
            disabled={!FEEDBACK_FORM_URL}
            title={FEEDBACK_FORM_URL ? '提交产品反馈 / 问题建议' : '问卷未配置，请联系管理员'}
          >
            <span className="feedback-entry-icon">💬</span>
            <span className="feedback-entry-text">
              {FEEDBACK_FORM_URL ? '反馈问题｜帮我们变得更好' : '反馈问题（问卷未配置）'}
            </span>
          </button>
        </div>
        {status && <div className="status-bar" key={status}>{status}</div>}
        <div className="input-wrapper">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="描述你的问题，我来帮你找专家~"
            rows={1}
            disabled={isLoading}
          />
          {isLoading ? (
            <button className="stop-btn" onClick={handleStop}>
              <span className="stop-icon" />
              停止
            </button>
          ) : (
            <button className="send-btn" onClick={sendMessage} disabled={!input.trim()}>
              发送
            </button>
          )}
        </div>
      </footer>

    </div>
  )
}

export default App
