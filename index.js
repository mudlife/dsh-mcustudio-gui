/**
 * Host half of the McuStudio workbench (P2): read routes + token-gated write routes.
 *
 * Data comes from the extension's `dist/mcstudio-bridge.cjs` — the SAME
 * `ProjectContext`, `get*` and `set*` functions the MCP tools use.
 *
 * ## Idempotent registration (one prefix route, provider hand-off)
 * Replacing a bundle in a live profile can activate a new module generation before
 * the previous one's routes are released; registering the same exact route twice
 * throws (`duplicate exact route`), and a failed attempt leaves earlier routes bound.
 * So this half registers exactly ONE prefix route per process (flagged on
 * `globalThis`) and resolves behaviour through a PROVIDER object on `globalThis`
 * on every request. A later generation takes over by swapping the provider — no
 * new registration, no collision. The token is likewise minted once per process
 * and injected once, so a reloaded page keeps working across generations.
 *
 * ## Why a token
 * `webServer.register` routes are NOT behind the SPA's auth gate (an unregistered
 * path answers 404, not 401). The token is injected into the authenticated index
 * HTML via `tapIndex`, so only an authenticated page can read it. Writes require
 * `x-mcustudio-token`; reads stay open (server binds 127.0.0.1).
 *
 * Hardware actions (flash/debug) are user-confirmed in the panel: two-phase one-time
 * nonce via /action_intent + /action, on top of the token/same-origin gate.
 * The agent path stays on the MCP tools with DSH approval.
 */
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { copyFileSync, readFileSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { StringDecoder } from 'node:string_decoder'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const inject = ['webServer']

/** One prefix route; every API path lives under it. */
const API = '/mcustudio/api/v3'

const here = dirname(fileURLToPath(import.meta.url))
const configFile = join(here, 'bridge.config.json')
process.env.MCUSTUDIO_CACHE_DIR = process.env.MCUSTUDIO_CACHE_DIR || 'data-harness'
const config = JSON.parse(readFileSync(configFile, 'utf8').replace(/^\uFEFF/, ''))

// 路径解析顺序：环境变量 → 配置文件 → 由 extensionRoot 推导 → 空
// 这几项可变：面板的配置引导页写完会热更新（不必重启 DSH）
const env = process.env
let extensionRoot = (env.MCUSTUDIO_ROOT || config.extensionRoot || '').trim()
let bridgePath = (
  env.MCUSTUDIO_BRIDGE ||
  env.MCUSTUDIO_BRIDGE_MODULE ||
  config.bridgeModule ||
  (extensionRoot ? join(extensionRoot, 'dist', 'mcstudio-bridge.cjs') : '')
).trim()
const mcpServerPath = (
  env.MCUSTUDIO_MCP ||
  env.MCUSTUDIO_MCP_SERVER ||
  config.mcpServer ||
  (extensionRoot ? join(extensionRoot, 'dist', 'mcp-server.cjs') : '')
).trim()
let pointerPath = (env.MCUSTUDIO_POINTER || env.MCUSTUDIO_POINTER_PATH || config.pointerPath || '').trim()
const { existsSync, writeFileSync, mkdirSync } = await import('node:fs')
const require = createRequire(import.meta.url)

// 桥模块可以"未配置"：此时插件照样加载，面板会显示配置引导页（而不是整个插件起不来）
let bridgePathResolved = ''
let createBridge = null
let bridgeMtime = 0
const loadBridgeModule = () => {
  bridgePathResolved = ''
  createBridge = null
  bridgeMtime = 0
  if (!bridgePath) return false
  try {
    bridgePathResolved = require.resolve(bridgePath)
    bridgeMtime = statSync(bridgePath).mtimeMs
    // 桥模块是 CJS：每次加载都清缓存，否则重建过 dist 后拿到的还是上一次进程里缓存的那份
    delete require.cache[bridgePathResolved]
    createBridge = require(bridgePathResolved).createBridge
    return typeof createBridge === 'function'
  } catch (error) {
    console.error(`[mcustudio-gui] 加载桥模块失败（${bridgePath}）：${String(error?.message || error)}`)
    bridgePathResolved = ''
    createBridge = null
    return false
  }
}
if (!loadBridgeModule() && bridgePath === '') {
  console.error(
    '[mcustudio-gui] 桥未配置：bridge.config.json 的 bridgeModule 为空。' +
      '面板会显示配置引导页；也可用环境变量 MCUSTUDIO_BRIDGE（或 MCUSTUDIO_ROOT）指定。',
  )
}

/**
 * 宿主进程里模块不会随 dist 重建而重载，所以每次取 bridge 前比对 mtime：
 * 变了就清缓存重 require —— 这样改扩展的读函数后不用重启 Harness。
 */
const ensureBridgeModule = () => {
  if (!bridgePath) return
  let mtime = 0
  try {
    mtime = statSync(bridgePath).mtimeMs
  } catch {
    return
  }
  if (mtime === bridgeMtime) return
  loadBridgeModule()
  bridge = null
}

const MAX_BODY = 64 * 1024

// 写请求鉴权遥测 + 严格模式敏感路由
const SENSITIVE_ROUTES = new Set([
  '/flash',
  '/action',
  '/action_intent',
  '/debug/start',
  '/debug/stop',
  '/serial/open',
  '/serial/write',
  '/serial/signals',
  '/serial/close',
  '/rtt/open',
  '/rtt/write',
  '/rtt/close',
  '/sdk/update',
  '/template/update'
])
const authLog = []
const recordAuth = (route, via) => {
  authLog.push({ route, via, at: Date.now() })
  if (authLog.length > 30) authLog.splice(0, authLog.length - 30)
}

const PROVIDER_KEY = Symbol.for('@local/mcustudio-gui.provider')
const TOKEN_KEY = Symbol.for('@local/mcustudio-gui.token')

const token = globalThis[TOKEN_KEY] || (globalThis[TOKEN_KEY] = randomUUID())
/** 硬件动作确认令牌：POST /action_intent 发一个，POST /action 消费一次 */
const pendingActions = new Map()
/** 登录态文件：~/.mcustudio-auth.json（token + 用户信息，权限 600） */
const authFile = join(homedir(), '.mcustudio-auth.json')
const readAuth = () => {
  try {
    return JSON.parse(readFileSync(authFile, 'utf8'))
  } catch {
    return null
  }
}
const writeAuth = (value) => {
  writeFileSync(authFile, JSON.stringify(value, null, 2), { encoding: 'utf8', mode: 0o600 })
}
const clearAuth = () => {
  try {
    rmSync(authFile, { force: true })
  } catch {
    /* noop */
  }
}
const authToken = () => {
  const a = readAuth()
  return a && typeof a.token === 'string' ? a.token : ''
}

const normalizePointer = (raw) => String(raw || '').replace(/^\uFEFF/, '').trim()
/** 读指针：去 BOM/空白；损坏时返回空串由调用方报错，绝不返回半截路径 */
const readPointer = () => normalizePointer(readFileSync(pointerPath, 'utf8'))
const readPointerSafe = () => {
  try {
    return normalizePointer(readFileSync(pointerPath, 'utf8'))
  } catch {
    return ''
  }
}
/**
 * 原子写指针：同目录临时文件 + rename。
 * 面板与 MCP 是两个进程、共同读这个文件；直接覆盖会让对面读到半截内容或旧工程。
 */
const writePointer = (file) => {
  const value = normalizePointer(file)
  const tmp = pointerPath + '.tmp-' + process.pid + '-' + Date.now()
  writeFileSync(tmp, value ? value + '\n' : '', 'utf8')
  renameSync(tmp, pointerPath)
}
const recentFile = join(homedir(), '.mcustudio-recent.json')
/** 工作区目录 → 工程文件 的映射（关联后自动打开） */
const wsFile = join(homedir(), '.mcustudio-workspaces.json')
const readWsMap = () => {
  try {
    const v = JSON.parse(readFileSync(wsFile, 'utf8'))
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}
const writeWsMap = (map) => {
  try {
    writeFileSync(wsFile, JSON.stringify(map, null, 2), 'utf8')
  } catch {
    /* noop */
  }
}
/** 在目录内浅层查找 .mcustudio（跳过 node_modules/.git/build 等） */
const findProjects = (dir, depth = 4, out = []) => {
  if (depth < 0 || out.length > 50) return out
  let entries = []
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const e of entries) {
    if (e.name.startsWith('.')) continue
    if (['node_modules', 'build', 'DebugConfig', 'MDK-ARM', 'cmake-build'].includes(e.name)) continue
    const full = join(dir, e.name)
    if (e.isFile() && /\.mcustudio$/i.test(e.name)) out.push(full)
    else if (e.isDirectory()) findProjects(full, depth - 1, out)
  }
  return out
}
const readRecent = () => {
  try {
    const v = JSON.parse(readFileSync(recentFile, 'utf8'))
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}
const addRecent = (file) => {
  const list = [file, ...readRecent().filter((x) => x !== file)].slice(0, 10)
  try {
    writeFileSync(recentFile, JSON.stringify(list, null, 2), 'utf8')
  } catch {
    /* noop */
  }
}

let bridge = null
const currentBridge = () => {
  ensureBridgeModule()
  if (!createBridge) {
    throw new Error(
      'McuStudio 桥未配置：请先在面板里填写 bridgeModule（扩展 dist/mcstudio-bridge.cjs 的绝对路径）',
    )
  }
  const file = readPointer()
  if (!file) {
    // 无工程时也给出 bridge：芯片目录/新建工程等公共接口不依赖工程上下文
    if (!bridge) bridge = createBridge('')
    return bridge
  }
  if (!bridge) bridge = createBridge(file)
  else bridge.swap(file)
  return bridge
}

/** This generation's behaviour; later generations replace the global provider. */
globalThis[PROVIDER_KEY] = { bridge: currentBridge, token }

const provider = () => globalThis[PROVIDER_KEY]

// ---- 串口 / RTT：统一走扩展 SerialController（bridge 内部单例） ----
// 会话、缓冲、DTR/RTS 纪律、RTT 互斥都复用扩展实现；这里只保留“按行聚合”用于面板显示。
const serialSess = {
  connected: false,
  port: '',
  baud: 0,
  seq: 0,
  lines: [],
  err: '',
  source: 'serial',
  channel: 0,
  pendingRx: ''
}

const serialPushLine = (dir, text, hex) => {
  serialSess.seq += 1
  serialSess.lines.push({
    seq: serialSess.seq,
    dir,
    hex: hex || Buffer.from(String(text), 'utf8').toString('hex'),
    text: String(text === undefined ? '' : text),
    ts: Date.now()
  })
  if (serialSess.lines.length > 4000) serialSess.lines.splice(0, serialSess.lines.length - 4000)
}

/** RX：扩展已解码成文本，这里只按 \n 聚合行 */
const serialPushRxText = (text) => {
  if (!text) return
  serialSess.pendingRx += String(text)
  let i = serialSess.pendingRx.indexOf('\n')
  while (i >= 0) {
    const line = serialSess.pendingRx.slice(0, i + 1)
    serialSess.pendingRx = serialSess.pendingRx.slice(i + 1)
    serialPushLine('rx', line.replace(/\r?\n$/, ''), Buffer.from(line, 'utf8').toString('hex'))
    i = serialSess.pendingRx.indexOf('\n')
  }
  if (serialSess.pendingRx.length > 2000) {
    serialPushLine('rx', serialSess.pendingRx)
    serialSess.pendingRx = ''
  }
}

const serialPushTxText = (text) => {
  if (!text) return
  const s = String(text)
  const hex = Buffer.from(s, 'utf8').toString('hex')
  if (s.indexOf('\n') >= 0) {
    s.split(/\r?\n/).filter(Boolean).forEach((line) => serialPushLine('tx', line, Buffer.from(line, 'utf8').toString('hex')))
  } else {
    serialPushLine('tx', s, hex)
  }
}

const serialReset = () => {
  serialSess.seq = 0
  serialSess.lines = []
  serialSess.pendingRx = ''
}

const serialState = () => ({
  connected: serialSess.connected,
  port: serialSess.port,
  baud: serialSess.baud,
  source: serialSess.source,
  channel: serialSess.channel,
  lastSeq: serialSess.seq,
  err: serialSess.err
})

const sessionRead = async (after) => {
  if (!serialSess.connected) {
    return { ok: true, connected: false, lines: [], pending: '', pendingHex: '' }
  }
  const b = currentBridge()
  const r = await b.serialRead({ timeoutMs: 0, maxBytes: 16384 })
  if (!r || r.ok === false) {
    serialSess.connected = false
    serialSess.err = (r && r.error) || '读取失败'
    return { ok: false, connected: false, error: serialSess.err, code: r && r.code }
  }
  const text = (r.data && r.data.text) || ''
  if (text) serialPushRxText(text)
  return {
    ok: true,
    connected: true,
    ...serialState(),
    pending: serialSess.pendingRx,
    pendingHex: Buffer.from(serialSess.pendingRx || '', 'utf8').toString('hex'),
    lines: serialSess.lines.filter((l) => l.seq > (Number(after) || 0))
  }
}

const sessionWrite = async (body) => {
  if (!serialSess.connected) return { ok: false, error: '会话未打开' }
  const b = currentBridge()
  const r = await b.serialSend({
    data: String(body.text || ''),
    hex: Boolean(body.hex),
    crlf: Boolean(body.crlf)
  })
  if (!r || r.ok === false) return { ok: false, error: (r && r.error) || '发送失败', code: r && r.code }
  const echo = body.hex ? '' : String(body.text || '') + (body.crlf ? '\r\n' : '')
  if (echo) serialPushTxText(echo)
  return { ok: true, data: r.data }
}

const sessionClose = async () => {
  try {
    if (serialSess.connected) await currentBridge().serialClose()
  } catch {
    /* noop */
  }
  serialSess.connected = false
  serialSess.source = 'serial'
  serialSess.port = ''
  serialSess.baud = 0
  serialSess.pendingRx = ''
  return { ok: true }
}

// ---- 长操作 job（当前用于 RTT 打开：11s 内可取消，完成后释放探针） ----
const jobs = new Map()
const jobPrune = () => {
  if (jobs.size <= 50) return
  const finished = [...jobs.values()].filter((j) => j.status !== 'running' && j.status !== 'cancelling')
  finished.sort((a, b) => a.startedAt - b.startedAt)
  for (const j of finished.slice(0, jobs.size - 50)) jobs.delete(j.id)
}
const startJob = (kind, fn, hooks = {}) => {
  const id = randomUUID()
  const job = {
    id,
    kind,
    status: 'running',
    startedAt: Date.now(),
    endedAt: 0,
    result: null,
    error: null,
    cancelled: false,
    cancel: typeof hooks.cancel === 'function' ? hooks.cancel : null,
    progress: []
  }
  jobs.set(id, job)
  fn()
    .then((result) => {
      job.result = result
      job.status = job.cancelled ? 'cancelled' : result && result.ok === false ? 'error' : 'done'
      job.endedAt = Date.now()
      // 取消后如果会话已经建起来，立即收掉，避免探针被占
      if (job.cancelled && kind === 'rtt_open') sessionClose().catch(() => {})
      jobPrune()
    })
    .catch((e) => {
      job.error = String((e && e.message) || e)
      job.status = job.cancelled ? 'cancelled' : 'error'
      job.endedAt = Date.now()
      jobPrune()
    })
  return id
}

const doRttOpen = async (body) => {
  serialReset()
  serialSess.err = ''
  try {
    const r = await currentBridge().rttOpen(
      { channel: Number(body.channel) || 0, tcpPort: Number(body.port) || 19021 },
      'panel'
    )
    if (!r || r.ok === false) {
      serialSess.connected = false
      return { ok: false, error: (r && r.error) || 'RTT 打开失败', code: r && r.code, hint: r && r.hint }
    }
    serialSess.connected = true
    serialSess.source = 'rtt'
    serialSess.channel = Number(body.channel) || 0
    serialSess.port = 'RTT'
    serialSess.baud = 0
    return { ok: true, connected: true, ...serialState() }
  } catch (e) {
    serialSess.connected = false
    return { ok: false, error: String((e && e.message) || e) }
  }
}

const sendJson = (res, code, value) => {
  const body = JSON.stringify(value)
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store'
  })
  res.end(body)
}

const fail = (status, message) => {
  const e = new Error(message)
  e.status = status
  throw e
}

const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('请求体过大'), { status: 413 }))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text ? JSON.parse(text) : {})
      } catch {
        reject(Object.assign(new Error('请求体不是合法 JSON'), { status: 400 }))
      }
    })
    req.on('error', reject)
  })

/**
 * 串行队列：所有 bridge 调用排队执行。
 * 静默刷新会并发打 project/peripherals/pins/clock/pin_matrix，而它们都会触发
 * ProjectContext.mount()；并发 mount 会互相踩缓存（实测 /clock 偶发 500，用户看到"刷新失败"）。
 */
let bridgeChain = Promise.resolve()
const serial = (fn) => {
  const run = bridgeChain.then(fn, fn)
  bridgeChain = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

async function handle(req, res) {
  // 系统目录对话框会一直挂起请求，不能占住 bridge 串行队列
  try {
    const u = new URL(req.url, 'http://localhost')
    if (
      u.pathname.endsWith('/fs/pick_dir') ||
      u.pathname.endsWith('/fs/pick_file') ||
      u.pathname.endsWith('/template/update') ||
      u.pathname.endsWith('/sdk/update')
    )
      return dispatch(req, res)
  } catch {
    /* noop */
  }
  return serial(() => dispatch(req, res))
}

async function dispatch(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost')
    const route = url.pathname.slice(API.length) || '/'
    const p = provider()
    // 延迟取 bridge：工程指针为空时（关闭工程）读路由不该 500
    const b = new Proxy(
      {},
      {
        get(_target, key) {
          const real = p.bridge()
          const value = real[key]
          return typeof value === 'function' ? value.bind(real) : value
        }
      }
    )

    const isWrite = req.method === 'POST'
    if (isWrite) {
      if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) {
        fail(415, 'Content-Type 必须是 application/json')
      }
      const viaToken = req.headers['x-mcustudio-token'] === p.token
      let via = 'token'
      if (!viaToken) {
        // 兜底：浏览器从同源页面发起的请求（自定义头 + sec-fetch-site/Origin 校验）。
        // sec-fetch-site 由浏览器写入、网页脚本改不了，能挡跨站 CSRF；
        // 本机进程伪造无意义——它能直接写文件。
        const sameOriginFetch =
          req.headers['x-mcustudio-client'] === 'web' &&
          (req.headers['sec-fetch-site'] === 'same-origin' ||
            !req.headers.origin ||
            req.headers.origin === `http://${req.headers.host}` ||
            req.headers.origin === `https://${req.headers.host}`)
        if (!sameOriginFetch) fail(403, '缺少或错误的 x-mcustudio-token')
        via = 'same-origin'
      }
      req.authVia = via
      recordAuth(route, via)
      if (config.authMode === 'strict' && via !== 'token' && SENSITIVE_ROUTES.has(route)) {
        fail(
          403,
          '严格模式：' + route + ' 需要页面写入令牌（当前请求走同源兜底）。刷新面板以恢复令牌注入，或在 bridge.config.json 把 authMode 改回 compat'
        )
      }
    } else if (req.method !== 'GET' && req.method !== 'HEAD') {
      fail(405, '仅支持 GET / POST')
    }

    switch (route) {
      case '/setup':
        // 配置引导页：GET 看当前生效值，POST 写入 bridge.config.json 并热重载桥（不用重启 DSH）
        if (req.method === 'GET') {
          return sendJson(res, 200, {
            configured: Boolean(createBridge),
            bridgeModule: bridgePath,
            extensionRoot,
            pointerPath,
            bridgeResolved: Boolean(bridgePathResolved),
            configFile,
            hints: {
              bridgeModule: 'McuStudio 扩展 dist/mcstudio-bridge.cjs 的绝对路径',
              extensionRoot: '扩展根目录（填了可自动推导 dist/mcstudio-bridge.cjs）',
              pointerPath: '一行 .mcustudio 工程文件路径（可留空，之后在面板里打开工程）'
            }
          })
        }
        if (!isWrite) fail(405, '该路径只接受 GET / POST')
        {
          const body = await readBody(req)
          // 以磁盘上的现有配置为基底：引导页只改三个路径，别把 mcpServer/authMode 等清掉
          let base = config
          try {
            base = JSON.parse(readFileSync(configFile, 'utf8').replace(/^\uFEFF/, ''))
          } catch {
            /* 读不到就用内存里的 */
          }
          const next = { ...base }
          if (typeof body.extensionRoot === 'string') next.extensionRoot = body.extensionRoot.trim()
          if (typeof body.pointerPath === 'string') next.pointerPath = body.pointerPath.trim()
          if (typeof body.bridgeModule === 'string') next.bridgeModule = body.bridgeModule.trim()
          const candidateRoot = next.extensionRoot || ''
          const candidateBridge =
            next.bridgeModule || (candidateRoot ? join(candidateRoot, 'dist', 'mcstudio-bridge.cjs') : '')
          if (!candidateBridge) fail(400, '请填写 bridgeModule，或填写 extensionRoot（其下应有 dist/mcstudio-bridge.cjs）')
          if (!/\.c?js$/i.test(candidateBridge)) fail(400, 'bridgeModule 需要指向 .cjs / .js 文件')
          if (!existsSync(candidateBridge)) fail(400, `找不到桥文件：${candidateBridge}`)
          if (next.pointerPath && !existsSync(next.pointerPath)) fail(400, `找不到工程文件：${next.pointerPath}`)
          writeFileSync(configFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
          Object.assign(config, next)
          extensionRoot = candidateRoot
          bridgePath = candidateBridge
          pointerPath = next.pointerPath || ''
          bridge = null
          const ok = loadBridgeModule()
          if (!ok) fail(400, `桥文件加载失败：${candidateBridge}`)
          return sendJson(res, 200, {
            ok: true,
            configured: true,
            bridgeModule: bridgePath,
            extensionRoot,
            pointerPath,
            bridgeResolved: Boolean(bridgePathResolved)
          })
        }
      case '/fs/list':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const rawDir = String(body.dir || '').trim()
          if (!rawDir) {
            const dirs = []
            for (let c = 65; c <= 90; c++) {
              const drive = String.fromCharCode(c) + ':\\'
              if (existsSync(drive)) dirs.push({ name: drive.slice(0, 2), path: drive })
            }
            return sendJson(res, 200, { dir: '', parent: '', dirs, files: [], home: homedir() })
          }
          const dir = rawDir
          if (!existsSync(dir)) fail(400, '目录不存在：' + dir)
          let entries = []
          try {
            entries = readdirSync(dir, { withFileTypes: true })
          } catch (e) {
            fail(400, '无法读取目录：' + String((e && e.message) || e))
          }
          const dirs = []
          const files = []
          for (const e of entries) {
            if (e.name.startsWith('.')) continue
            const full = join(dir, e.name)
            if (e.isDirectory()) dirs.push({ name: e.name, path: full })
            else if (e.isFile() && /\.mcustudio$/i.test(e.name)) files.push({ name: e.name, path: full })
          }
          dirs.sort((a, b) => a.name.localeCompare(b.name))
          files.sort((a, b) => a.name.localeCompare(b.name))
          return sendJson(res, 200, { dir, parent: dirname(dir) === dir ? '' : dirname(dir), dirs, files, home: homedir() })
        }
      case '/fs/pick_file':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          if (process.platform !== 'win32') {
            return sendJson(res, 200, { ok: false, reason: 'unavailable', error: '系统文件对话框仅支持 Windows' })
          }
          const body = await readBody(req)
          const kind = String(body.kind || 'project')
          const isFirmware = kind === 'firmware'
          const script = [
            'Add-Type -AssemblyName System.Windows.Forms | Out-Null',
            "$d = New-Object System.Windows.Forms.OpenFileDialog",
            isFirmware ? "$d.Title = '选择固件文件'" : "$d.Title = '选择 McuStudio 工程'",
            isFirmware
              ? "$d.Filter = '固件 (*.hex;*.axf;*.elf;*.bin)|*.hex;*.axf;*.elf;*.bin|所有文件 (*.*)|*.*'"
              : "$d.Filter = 'McuStudio 工程 (*.mcustudio)|*.mcustudio|所有文件 (*.*)|*.*'",
            "$d.CheckFileExists = $true",
            "$d.Multiselect = $false",
            "if ($d.ShowDialog() -eq 'OK') { [Console]::Out.Write($d.FileName) }"
          ].join('; ')
          const file = await new Promise((resolve) => {
            let out = ''
            let settled = false
            const finish = (value) => {
              if (settled) return
              settled = true
              try {
                child.kill()
              } catch {
                /* noop */
              }
              resolve(value)
            }
            const child = spawn(
              'powershell.exe',
              ['-NoProfile', '-STA', '-WindowStyle', 'Hidden', '-Command', script],
              { windowsHide: true }
            )
            const timer = setTimeout(() => finish(''), 300000)
            child.stdout.on('data', (c) => {
              out += c.toString('utf8')
            })
            child.on('error', () => {
              clearTimeout(timer)
              finish('')
            })
            child.on('close', () => {
              clearTimeout(timer)
              finish(out.trim())
            })
          })
          if (!file) return sendJson(res, 200, { ok: false, reason: 'cancelled' })
          const okExt = isFirmware ? /\.(hex|axf|elf|bin)$/i.test(file) : /\.mcustudio$/i.test(file)
          if (!okExt) {
            return sendJson(res, 200, {
              ok: false,
              reason: 'bad_type',
              error: isFirmware ? '选择的不是 .hex/.axf/.elf/.bin 固件' : '选择的不是 .mcustudio 文件'
            })
          }
          return sendJson(res, 200, { ok: true, file })
        }
      case '/fs/pick_dir':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          if (typeof p.pickDirectory === 'function') {
            const dir = await p.pickDirectory()
            if (!dir) return sendJson(res, 200, { ok: false, reason: 'cancelled' })
            return sendJson(res, 200, { ok: true, dir })
          }
          if (process.platform !== 'win32') {
            return sendJson(res, 200, { ok: false, reason: 'unavailable', error: '系统目录对话框仅支持 Windows' })
          }
          const script = [
            'Add-Type -AssemblyName System.Windows.Forms | Out-Null',
            '$d = New-Object System.Windows.Forms.FolderBrowserDialog',
            "$d.Description = '选择工程存放目录'",
            '$d.ShowNewFolderButton = $true',
            "if ($d.ShowDialog() -eq 'OK') { [Console]::Out.Write($d.SelectedPath) }"
          ].join('; ')
          const dir = await new Promise((resolve) => {
            let out = ''
            let settled = false
            const finish = (value) => {
              if (settled) return
              settled = true
              try { child.kill() } catch { /* noop */ }
              resolve(value)
            }
            const child = spawn('powershell.exe', ['-NoProfile', '-STA', '-WindowStyle', 'Hidden', '-Command', script], { windowsHide: true })
            const timer = setTimeout(() => finish(''), 300000)
            child.stdout.on('data', (c) => { out += c.toString('utf8') })
            child.on('error', () => { clearTimeout(timer); finish('') })
            child.on('close', () => { clearTimeout(timer); finish(out.trim()) })
          })
          if (!dir) return sendJson(res, 200, { ok: false, reason: 'cancelled' })
          return sendJson(res, 200, { ok: true, dir })
        }
      case '/fs/find':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const dir = String(body.dir || '').trim()
          if (!dir) fail(400, '需要 dir')
          if (!existsSync(dir)) fail(400, '目录不存在：' + dir)
          return sendJson(res, 200, { rows: findProjects(dir) })
        }
      case '/project/associate':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const dir = String(body.dir || '').trim()
          const file = String(body.file || '').trim()
          if (!dir || !file) fail(400, '需要 dir 与 file')
          if (!existsSync(file)) fail(400, '工程文件不存在：' + file)
          const map = readWsMap()
          map[dir] = file
          writeWsMap(map)
          return sendJson(res, 200, { ok: true, dir, file })
        }
      case '/project/auto':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const dir = String(body.dir || '').trim()
          if (!dir) fail(400, '需要 dir')
          const map = readWsMap()
          const mapped = map[dir]
          if (mapped && existsSync(mapped)) {
            writePointer(mapped)
            addRecent(mapped)
            return sendJson(res, 200, { ok: true, file: mapped, source: 'mapping' })
          }
          const found = findProjects(dir)
          if (found.length === 1) {
            map[dir] = found[0]
            writeWsMap(map)
            writePointer(found[0])
            addRecent(found[0])
            return sendJson(res, 200, { ok: true, file: found[0], source: 'scan' })
          }
          return sendJson(res, 200, { ok: true, file: '', candidates: found })
        }
      case '/sdk/status':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const vendor = String(body.vendor || '').trim()
          const serial = String(body.serial || '').trim()
          const firmversion = String(body.firmversion || '').trim()
          if (!vendor || !serial) fail(400, '需要 vendor 与 serial')
          ensureBridgeModule()
          const mod = require(bridgeResolved)
          return sendJson(res, 200, await mod.sdkStatusOf({ vendor, serial, firmversion, token: authToken() }))
        }
      case '/sdk/update':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const vendor = String(body.vendor || '').trim()
          const serial = String(body.serial || '').trim()
          const firmversion = String(body.firmversion || '').trim()
          if (!vendor || !serial || !firmversion) fail(400, '需要 vendor/serial/firmversion')
          ensureBridgeModule()
          const mod = require(bridgeResolved)
          const result = await mod.sdkUpdateOf({ vendor, serial, firmversion, token: authToken() })
          if (result && result.ok) bridge = null
          return sendJson(res, 200, result)
        }
      case '/template/update':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const vendor = String(body.vendor || '').trim()
          if (!vendor) fail(400, '需要 vendor')
          ensureBridgeModule()
          const mod = require(bridgeResolved)
          const result = await mod.templateUpdateOf(vendor, authToken())
          // 模板已换：丢掉旧 bridge，下次请求用新模板重新挂载
          if (result && result.ok) bridge = null
          return sendJson(res, 200, result)
        }
      case '/template/status':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const vendor = String(body.vendor || '').trim()
          if (!vendor) fail(400, '需要 vendor')
          ensureBridgeModule()
          const mod = require(bridgeResolved)
          return sendJson(res, 200, await mod.templateStatusOf(vendor, authToken()))
        }
      case '/project/raw':
        if (isWrite) fail(405, '该路径只读')
        {
          const file = readPointerSafe()
          if (!file || !existsSync(file)) fail(400, '当前没有打开工程')
          const raw = JSON.parse(readFileSync(file, 'utf8'))
          return sendJson(res, 200, {
            ok: true,
            file,
            fields: {
              name: raw.name,
              chip: raw.chip,
              firmversion: raw.firmversion,
              platform: raw.platform,
              minstack: raw.minstack,
              minheap: raw.minheap,
              default_firmware_location: raw.default_firmware_location,
              custom_firmware_location: raw.custom_firmware_location,
              library_copy: raw.library_copy,
              codegen: raw.codegen || {},
              ramSize: raw.ramSize,
              flashSize: raw.flashSize
            }
          })
        }
      case '/project/open_vscode':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          const pf = readPointerSafe()
          if (!pf || !existsSync(pf)) fail(400, '当前没有打开工程')
          const root = dirname(pf)
          const cmd = process.platform === 'win32' ? 'code.cmd' : 'code'
          try {
            const child = spawn(cmd, [root], { detached: true, stdio: 'ignore', windowsHide: true, shell: process.platform === 'win32' })
            child.on('error', () => { /* 忽略：VS Code 未安装时命令不存在 */ })
            child.unref()
          } catch (e) {
            return sendJson(res, 500, { ok: false, error: '启动 VS Code 失败：' + String(e && e.message || e) })
          }
          return sendJson(res, 200, { ok: true, summary: '已在 VS Code 打开：' + root })
        }
      case '/project/export':
        if (isWrite) fail(405, '该路径只读')
        {
          const file = readPointerSafe()
          if (!file || !existsSync(file)) fail(400, '当前没有打开工程')
          const text = readFileSync(file, 'utf8')
          return sendJson(res, 200, { ok: true, file, name: file.replace(/\.[^.]+$/, '').split(/[\\/]/).pop(), text })
        }
      case '/project/import':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const text = typeof body.text === 'string' ? body.text : body.text ? JSON.stringify(body.text) : ''
          if (!text) fail(400, '需要 text（工程 JSON）')
          if (text.length > 8 * 1024 * 1024) fail(400, '工程 JSON 过大（>8MB）')
          let raw
          try {
            raw = JSON.parse(text)
          } catch {
            fail(400, '不是合法 JSON')
          }
          if (!raw || !raw.name || !raw.chip) fail(400, '工程 JSON 缺少 name/chip 字段')
          const file = readPointerSafe()
          if (!file || !existsSync(file)) fail(400, '当前没有打开工程')
          const backup = file + '.bak-' + Date.now()
          copyFileSync(file, backup)
          const tmp = file + '.tmp-' + process.pid
          writeFileSync(tmp, JSON.stringify(raw, null, 2) + '\n', 'utf8')
          renameSync(tmp, file)
          return sendJson(res, 200, { ok: true, file, backup })
        }
      case '/project/update':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const fields = body.fields || {}
          const file = readPointerSafe()
          if (!file || !existsSync(file)) fail(400, '当前没有打开工程')
          const raw = JSON.parse(readFileSync(file, 'utf8'))
          const next = { ...raw }
          const platforms = ['MDK-ARM', 'CMake', 'IAR', 'EIDE']
          if (fields.platform !== undefined) {
            const p = platforms.find((x) => x.toLowerCase() === String(fields.platform).trim().toLowerCase())
            if (!p) fail(400, '不支持的平台：' + fields.platform)
            next.platform = p
          }
          const hexify = (v) => {
            if (typeof v === 'number') return '0x' + v.toString(16)
            const s = String(v == null ? '' : v).trim()
            if (!s) return undefined
            if (/^0x[0-9a-f]+$/i.test(s)) return '0x' + s.slice(2).toLowerCase()
            const n = parseInt(s, 10)
            if (Number.isNaN(n) || n < 0) fail(400, '不是合法大小：' + v)
            return '0x' + n.toString(16)
          }
          if (fields.minstack !== undefined) {
            const v = hexify(fields.minstack)
            if (v !== undefined) next.minstack = v
          }
          if (fields.codegen && typeof fields.codegen === 'object') {
            const codegen = { ...(raw.codegen || {}) }
            if (typeof fields.codegen.backup === 'boolean') codegen.backup = fields.codegen.backup
            if (typeof fields.codegen.deleteStale === 'boolean') codegen.deleteStale = fields.codegen.deleteStale
            next.codegen = codegen
          }
          if (fields.minheap !== undefined) {
            const v = hexify(fields.minheap)
            if (v !== undefined) next.minheap = v
          }
          if (fields.default_firmware_location !== undefined) {
            next.default_firmware_location = fields.default_firmware_location === true
          }
          if (fields.custom_firmware_location !== undefined) {
            next.custom_firmware_location = String(fields.custom_firmware_location || '')
          }
          if (fields.library_copy !== undefined) {
            const allowed = ['all', 'required', 'reference']
            if (!allowed.includes(String(fields.library_copy))) fail(400, 'library_copy 取值必须是 all/required/reference')
            next.library_copy = String(fields.library_copy)
          }
          next.lastTime = Date.now()
          const tmp = file + '.tmp-' + Date.now()
          writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8')
          renameSync(tmp, file)
          bridge = null
          return sendJson(res, 200, { ok: true, file, fields: {
            name: next.name,
            chip: next.chip,
            firmversion: next.firmversion,
            platform: next.platform,
            minstack: next.minstack,
            minheap: next.minheap,
            default_firmware_location: next.default_firmware_location,
            custom_firmware_location: next.custom_firmware_location,
            library_copy: next.library_copy,
            codegen: next.codegen || {}
          } })
        }
      case '/serial/stream':
        // 只读推送：EventSource 只能 GET；会话数据本就是只读接口口径
        if (isWrite) fail(405, '该路径只接受 GET')
        {
          res.writeHead(200, {
            'content-type': 'text/event-stream; charset=utf-8',
            'cache-control': 'no-store',
            connection: 'keep-alive',
            'x-accel-buffering': 'no'
          })
          res.write(': connected\n\n')
          let cursor = 0
          let closed = false
          let inFlight = false
          let lastSig = ''
          let lastSent = 0
          const tick = async () => {
            if (closed || inFlight) return
            inFlight = true
            try {
              const r = await sessionRead(cursor)
              if (r.lines && r.lines.length) cursor = r.lines[r.lines.length - 1].seq
              // 无变化时不重复推（保留 2s 一次心跳式快照，便于前端校准状态）
              const sig =
                String(r.connected) +
                '|' +
                (r.pending || '') +
                '|' +
                cursor +
                '|' +
                (r.lines && r.lines.length ? '1' : '0')
              const now = Date.now()
              if (sig === lastSig && now - lastSent < 2000) return
              lastSig = sig
              lastSent = now
              if (!closed) res.write('data: ' + JSON.stringify(r) + '\n\n')
            } catch (e) {
              if (!closed) res.write('event: error\ndata: ' + JSON.stringify({ error: String((e && e.message) || e) }) + '\n\n')
            } finally {
              inFlight = false
            }
          }
          const timer = setInterval(tick, 120)
          const beat = setInterval(() => {
            if (!closed) res.write(': ping\n\n')
          }, 15000)
          const stop = () => {
            if (closed) return
            closed = true
            clearInterval(timer)
            clearInterval(beat)
            try {
              res.end()
            } catch {
              /* noop */
            }
          }
          req.on('close', stop)
          res.on('close', stop)
          tick()
          return
        }
      case '/serial/list':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          try {
            const r = await currentBridge().serialList()
            if (!r || r.ok === false) return sendJson(res, 200, { ok: false, error: (r && r.error) || '枚举串口失败' })
            const ports = ((r.data && r.data.ports) || []).map((p) => ({
              path: p.path,
              friendlyName: p.friendlyName || p.manufacturer || '',
              manufacturer: p.manufacturer || '',
              vid: p.vendorId || '',
              pid: p.productId || ''
            }))
            return sendJson(res, 200, { ok: true, ports })
          } catch (e) {
            return sendJson(res, 200, { ok: false, error: String((e && e.message) || e) })
          }
        }
      case '/serial/open':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const port = String(body.port || '').trim()
          if (!port) fail(400, '需要 port')
          serialReset()
          serialSess.err = ''
          try {
            const r = await currentBridge().serialOpen(
              {
                port,
                baudRate: Number(body.baudRate) || 115200,
                dataBits: 8,
                stopBits: 1,
                parity: 'none'
              },
              'panel'
            )
            if (!r || r.ok === false) {
              serialSess.connected = false
              const err = (r && r.error) || '打开串口失败'
              const busy = /access is denied|access denied|permission denied|拒绝访问|被占用/i.test(err)
              return sendJson(res, 200, {
                ok: false,
                error: err,
                code: r && r.code,
                hint:
                  (r && r.hint) ||
                  (busy
                    ? '串口被其他程序占用：检查 VS Code 串口面板 / 串口助手 / 另一个 DSH 会话，或上一次会话未释放（先点断开）'
                    : undefined)
              })
            }
            serialSess.connected = true
            serialSess.port = port
            serialSess.baud = Number(body.baudRate) || 115200
            serialSess.source = 'serial'
            return sendJson(res, 200, { ok: true, ...serialState() })
          } catch (e) {
            serialSess.connected = false
            return sendJson(res, 200, { ok: false, error: String((e && e.message) || e) })
          }
        }
      case '/serial/plot': {
        const plot = (globalThis.__MCUSTUDIO_SERIAL_PLOT__ = globalThis.__MCUSTUDIO_SERIAL_PLOT__ || { version: 0, config: null })
        if (isWrite) {
          const body = await readBody(req)
          plot.config = body && body.config ? body.config : body
          plot.version += 1
          return sendJson(res, 200, { ok: true, version: plot.version, config: plot.config })
        }
        return sendJson(res, 200, { ok: true, version: plot.version, config: plot.config })
      }
      case '/serial/status':
        if (!isWrite) fail(405, '该路径只接受 POST')
        return sendJson(res, 200, { ok: true, ...serialState() })
      case '/serial/read':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          try {
            return sendJson(res, 200, await sessionRead(body.after))
          } catch (e) {
            return sendJson(res, 200, { ok: false, connected: false, error: String((e && e.message) || e) })
          }
        }
      case '/serial/write':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          try {
            const r = await sessionWrite(body)
            return sendJson(res, 200, r.ok ? { ok: true, ...serialState() } : r)
          } catch (e) {
            return sendJson(res, 200, { ok: false, error: String((e && e.message) || e) })
          }
        }
      case '/serial/signals':
        if (!isWrite) fail(405, '该路径只接受 POST')
        return sendJson(res, 200, {
          ok: false,
          error: 'DTR/RTS 由扩展会话在打开时统一拉高，运行中切换暂不支持'
        })
      case '/serial/close':
        if (!isWrite) fail(405, '该路径只接受 POST')
        await sessionClose()
        return sendJson(res, 200, { ok: true })
      case '/rtt/open':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          if (body.async === true) {
            const jobId = startJob('rtt_open', () => doRttOpen(body))
            return sendJson(res, 200, { ok: true, jobId })
          }
          return sendJson(res, 200, await doRttOpen(body))
        }
      case '/job/status':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const job = jobs.get(String(body.id || ''))
          if (!job) return sendJson(res, 200, { ok: false, error: 'job 不存在或已过期' })
          return sendJson(res, 200, {
            ok: true,
            id: job.id,
            kind: job.kind,
            status: job.status,
            startedAt: job.startedAt,
            endedAt: job.endedAt,
            elapsedMs: (job.endedAt || Date.now()) - job.startedAt,
            cancelable: typeof job.cancel === 'function' && job.status === 'running',
            progress: (job.progress || []).slice(-120),
            result: job.result,
            error: job.error
          })
        }
      case '/job/cancel':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const job = jobs.get(String(body.id || ''))
          if (!job) return sendJson(res, 200, { ok: false, error: 'job 不存在或已过期' })
          if (job.status !== 'running' && job.status !== 'cancelling') {
            return sendJson(res, 200, { ok: true, status: job.status, note: 'job 已结束，无需取消' })
          }
          job.cancelled = true
          job.status = 'cancelling'
          let aborted = false
          if (typeof job.cancel === 'function') {
            try {
              job.cancel()
              aborted = true
            } catch {
              /* noop */
            }
          }
          return sendJson(res, 200, {
            ok: true,
            status: 'cancelling',
            aborted,
            note: aborted
              ? '已请求后端终止（编译进程会被杀掉）'
              : '已标记取消；后台操作完成后会立即释放（RTT 会关闭会话/探针）'
          })
        }
      case '/rtt/read':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          try {
            return sendJson(res, 200, await sessionRead(body.after))
          } catch (e) {
            return sendJson(res, 200, { ok: false, connected: false, error: String((e && e.message) || e) })
          }
        }
      case '/rtt/write':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          try {
            const r = await sessionWrite(body)
            return sendJson(res, 200, r.ok ? { ok: true, ...serialState() } : r)
          } catch (e) {
            return sendJson(res, 200, { ok: false, error: String((e && e.message) || e) })
          }
        }
      case '/rtt/close':
        if (!isWrite) fail(405, '该路径只接受 POST')
        await sessionClose()
        return sendJson(res, 200, { ok: true })
      case '/env/install':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const target = String(body.target || '')
          if (target !== 'cmake' && target !== 'pyocd') fail(400, 'target 仅支持 cmake / pyocd')
          const jobId = startJob('env_install_' + target, () => currentBridge().installEnvironment(target))
          return sendJson(res, 200, { ok: true, jobId, target })
        }
      case '/env/check':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          try {
            const r = await currentBridge().checkEnvironment()
            return sendJson(res, 200, r)
          } catch (e) {
            return sendJson(res, 200, { ok: false, error: String((e && e.message) || e) })
          }
        }
      case '/health':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const statOf = (p) => {
            try {
              const st = statSync(p)
              return { path: p, exists: true, mtime: st.mtimeMs, size: st.size }
            } catch {
              return { path: p, exists: false }
            }
          }
          const readVersion = (extRoot) => {
            try {
              const pkg = JSON.parse(readFileSync(join(extRoot, 'package.json'), 'utf8'))
              return { version: pkg.version, name: pkg.name }
            } catch {
              return {}
            }
          }
          const runVersion = (cmd) =>
            new Promise((resolve) => {
              let out = ''
              let done = false
              const finish = (v) => {
                if (done) return
                done = true
                resolve(v)
              }
              try {
                const p = spawn(cmd, ['--version'], { windowsHide: true })
                const timer = setTimeout(() => {
                  try {
                    p.kill()
                  } catch {
                    /* noop */
                  }
                  finish({ ok: false, error: 'timeout' })
                }, 4000)
                p.stdout.on('data', (d) => {
                  out += String(d)
                })
                p.on('error', (e) => {
                  clearTimeout(timer)
                  finish({ ok: false, error: String(e.message || e) })
                })
                p.on('exit', (code) => {
                  clearTimeout(timer)
                  const first = out.split(/\r?\n/)[0].trim()
                  finish(code === 0 ? { ok: true, version: first } : { ok: false, error: 'exit ' + code })
                })
              } catch (e) {
                finish({ ok: false, error: String((e && e.message) || e) })
              }
            })
          const bridge = statOf(bridgePath)
          const mcp = statOf(mcpServerPath)
          const pointer = statOf(pointerPath)
          let project = null
          let projectFile = ''
          try {
            projectFile = readPointer()
            project = projectFile ? statOf(projectFile) : { exists: false, path: '' }
          } catch {
            project = { exists: false, path: '' }
          }
          const extRoot = extensionRoot || (bridgePath ? dirname(dirname(bridgePath)) : '')
          const extVersion = extRoot ? readVersion(extRoot) : {}
          const guiPkg = readVersion(dirname(fileURLToPath(import.meta.url)))
          const MIN_BRIDGE = '0.1.40'
          const semver = (v) =>
            String(v || '')
              .split(/[.-]/)
              .slice(0, 3)
              .reduce((n, x) => n * 1000 + (parseInt(x, 10) || 0), 0)
          const mismatch = []
          if (!bridge.exists) mismatch.push('bridge 产物不存在：' + (bridgePath || '(未配置)'))
          if (!extVersion.version) {
            mismatch.push('无法读取扩展版本（bridge 所在目录缺 package.json）')
          } else if (semver(extVersion.version) < semver(MIN_BRIDGE)) {
            mismatch.push('扩展版本过旧：' + extVersion.version + ' < 要求 ' + MIN_BRIDGE + '，请更新/重建扩展')
          }
          if (!mcp.exists) mismatch.push('MCP server 产物不存在：' + (mcpServerPath || '(未配置)'))
          if (bridge.exists && mcp.exists && Math.abs((bridge.mtime || 0) - (mcp.mtime || 0)) > 120000) {
            mismatch.push('bridge 与 MCP server 不是同一批构建（mtime 相差 >2 分钟），建议重新 build 并重启 MCP')
          }
          if (!pointer.exists) mismatch.push('工程指针文件不存在：' + (pointerPath || '(未配置)'))
          if (pointer.exists && !project.exists) mismatch.push('指针指向的工程不存在：' + projectFile)
          const [pyocd, gdb] = await Promise.all([runVersion('pyocd'), runVersion('arm-none-eabi-gdb')])
          if (!pyocd.ok) mismatch.push('pyocd 不可用：' + (pyocd.error || '未找到'))
          if (!gdb.ok) mismatch.push('arm-none-eabi-gdb 不可用：' + (gdb.error || '未找到'))
          return sendJson(res, 200, {
            ok: mismatch.length === 0,
            auth: {
              mode: config.authMode === 'strict' ? 'strict' : 'compat',
              last: authLog.slice(-10),
              fallbackCount: authLog.filter((a) => a.via === 'same-origin').length
            },
            config: { extensionRoot: extRoot, bridgePath, mcpServerPath, pointerPath },
            bridge: { ...bridge, ...extVersion },
            versions: {
              gui: guiPkg.version || '',
              extension: extVersion.version || '',
              minBridge: MIN_BRIDGE
            },
            compat: {
              ok: Boolean(extVersion.version) && semver(extVersion.version) >= semver(MIN_BRIDGE),
              minBridge: MIN_BRIDGE,
              extension: extVersion.version || ''
            },
            mcp: mcp,
            pointer: { ...pointer, project: project },
            toolchain: { pyocd, gdb },
            node: process.versions.node,
            mismatch
          })
        }
      case '/project/state':
        if (isWrite) fail(405, '该路径只读')
        {
          const file = readPointerSafe()
          return sendJson(res, 200, {
            file,
            exists: Boolean(file) && existsSync(file),
            mtimeMs: (() => {
              try {
                return file ? statSync(file).mtimeMs : 0
              } catch {
                return 0
              }
            })(),
            recent: readRecent().filter((p) => existsSync(p))
          })
        }
      case '/workspace/create':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const dir = String(body.path || '').trim()
          if (!dir || !existsSync(dir)) fail(400, '目录不存在：' + dir)
          const hctx = globalThis.__MCUSTUDIO_HOST_CTX__
          const svc = hctx && (typeof hctx.get === 'function' ? hctx.get('workspaceController') : hctx.workspaceController)
          if (!svc || typeof svc.create !== 'function') {
            return sendJson(res, 200, { ok: false, error: '当前 DSH 环境没有工作区服务' })
          }
          const out = await svc.create({ path: dir })
          return sendJson(res, 200, { ok: true, created: Boolean(out && out.created), workspace: out && out.workspace })
        }
      case '/project/open':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const file = String(body.file || '').trim()
          if (!file) fail(400, '需要 file')
          if (!/\.mcustudio$/i.test(file)) fail(400, '不是 .mcustudio 工程文件')
          if (!existsSync(file)) fail(400, '工程文件不存在：' + file)
          writePointer(file)
          addRecent(file)
          return sendJson(res, 200, { ok: true, file })
        }
      case '/project/close':
        if (!isWrite) fail(405, '该路径只接受 POST')
        writePointer('')
        return sendJson(res, 200, { ok: true })
      case '/project/recent':
        if (isWrite) fail(405, '该路径只读')
        return sendJson(res, 200, { rows: readRecent().filter((p) => existsSync(p)) })
      case '/project':
        if (isWrite) fail(405, '该路径只读')
        return sendJson(res, 200, await b.project())
      case '/peripherals':
        if (isWrite) fail(405, '该路径只读')
        return sendJson(res, 200, await b.peripherals(url.searchParams.get('group') || undefined))
      case '/enabled_map':
        if (isWrite) fail(405, '该路径只读')
        return sendJson(res, 200, await b.enabledMap())
      case '/pins':
        if (isWrite) fail(405, '该路径只读')
        return sendJson(res, 200, await b.pins())
      case '/auth/status':
        if (isWrite) fail(405, '该路径只读')
        {
          const a = readAuth()
          return sendJson(res, 200, {
            loggedIn: Boolean(a && a.token),
            user: a && a.user ? String(a.user.userName || a.user.nickName || '') : ''
          })
        }
      case '/auth/login':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          if (!body.username || !body.password) fail(400, '需要 username / password')
          const r = await b.login(String(body.username), String(body.password))
          if (!r || r.ok === false) return sendJson(res, 200, r || { ok: false, error: '登录失败' })
          writeAuth({ token: r.token, user: r.user || null, time: Date.now() })
          return sendJson(res, 200, { ok: true, user: r.user || null })
        }
      case '/auth/send_code':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          if (!body.email || !body.type) fail(400, '需要 email / type')
          const type = body.type === 'change_password' ? 'change_password' : 'register'
          const uuid = String(body.uuid || randomUUID())
          return sendJson(res, 200, await b.sendMailCode(String(body.email), type, uuid))
        }
      case '/auth/reg_options':
        if (isWrite) fail(405, '该路径只读')
        return sendJson(res, 200, await b.regOptions())
      case '/auth/reg_children':
        if (isWrite) fail(405, '该路径只读')
        {
          const parent = String(url.searchParams.get('parentCode') || '')
          if (!parent) fail(400, '需要 parentCode')
          return sendJson(res, 200, await b.regChildren(parent))
        }
      case '/auth/register':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          if (!body.email || !body.password || !body.code) fail(400, '需要 email / password / code')
          const r = await b.registerUser({
            email: String(body.email),
            password: String(body.password),
            confirmPassword: body.confirmPassword ? String(body.confirmPassword) : undefined,
            code: String(body.code),
            uuid: String(body.uuid || randomUUID()),
            company: body.company ? String(body.company) : undefined,
            positionCode: body.positionCode ? String(body.positionCode) : undefined,
            positionName: body.positionName ? String(body.positionName) : undefined,
            industryCode: body.industryCode ? String(body.industryCode) : undefined,
            industryName: body.industryName ? String(body.industryName) : undefined,
            countryCode: body.countryCode ? String(body.countryCode) : undefined,
            countryName: body.countryName ? String(body.countryName) : undefined,
            provinceCode: body.provinceCode ? String(body.provinceCode) : undefined,
            provinceName: body.provinceName ? String(body.provinceName) : undefined
          })
          return sendJson(res, 200, r)
        }
      case '/auth/reset_password':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          if (!body.email || !body.password || !body.code) fail(400, '需要 email / password / code')
          return sendJson(
            res,
            200,
            await b.resetPassword(String(body.email), String(body.password), String(body.code), String(body.uuid || randomUUID()))
          )
        }
      case '/auth/logout':
        if (!isWrite) fail(405, '该路径只接受 POST')
        clearAuth()
        return sendJson(res, 200, { ok: true })
      case '/chips':
        if (isWrite) fail(405, '该路径只读')
        return sendJson(
          res,
          200,
          await b.chipsSearch(
            {
              name: url.searchParams.get('name') || undefined,
              packageName: url.searchParams.get('package') || undefined,
              pageNum: Number(url.searchParams.get('page') || 1),
              pageSize: Number(url.searchParams.get('pageSize') || 20)
            },
            authToken()
          )
        )
      case '/chips/params':
        if (isWrite) fail(405, '该路径只读')
        return sendJson(res, 200, await b.chipFilterParams())
      case '/chips/tree':
        if (isWrite) fail(405, '该路径只读')
        return sendJson(
          res,
          200,
          await b.chipTree(
            String(url.searchParams.get('level') || 'manufacturers'),
            Number(url.searchParams.get('id') || 0) || undefined,
            authToken()
          )
        )
      case '/chips/search':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          return sendJson(res, 200, await b.chipsSearch(body && body.filter ? body.filter : body || {}, authToken()))
        }
      case '/chips/detail':
        if (isWrite) fail(405, '该路径只读')
        {
          const id = Number(url.searchParams.get('id') || 0)
          if (!id) fail(400, '缺少 id 参数')
          return sendJson(res, 200, await b.chipDetail(id, authToken()))
        }
      case '/project_defaults':
        if (isWrite) fail(405, '该路径只读')
        return sendJson(res, 200, { defaultDir: b.defaultProjectDir() })
      case '/project/create':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          if (!body.dir || !body.name || !body.chipId) fail(400, '需要 dir / name / chipId')
          return sendJson(res, 200, await b.createProject({
            dir: String(body.dir),
            name: String(body.name),
            chipId: Number(body.chipId),
            platform: body.platform ? String(body.platform) : undefined
          }))
        }
      case '/project/switch':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const file = String(body.file || '')
          if (!file) fail(400, '需要 file')
          if (!existsSync(file)) fail(400, '工程文件不存在：' + file)
          writePointer(file)
          addRecent(file)
          const r = currentBridge().switchProject(file)
          return sendJson(res, 200, r)
        }
      case '/clock_graph':
        if (isWrite) fail(405, '该路径只读')
        return sendJson(res, 200, await b.clockGraph())
      case '/clock':
        if (!isWrite) return sendJson(res, 200, await b.clock())
        {
          const body = await readBody(req)
          if (!body.cell || body.value === undefined) fail(400, '需要 cell 与 value')
          return sendJson(res, 200, await b.writeClock(String(body.cell), body.value))
        }
      case '/pin_options':
        if (isWrite) fail(405, '该路径只读')
        {
          const per = url.searchParams.get('peripheral') || ''
          if (per) return sendJson(res, 200, await b.peripheralOptions(per))
          const pin = url.searchParams.get('pin') || ''
          if (!pin) fail(400, '缺少 pin 或 peripheral 参数')
          return sendJson(res, 200, await b.pinOptions(pin))
        }
      case '/pin_matrix':
        if (isWrite) fail(405, '该路径只读')
        return sendJson(res, 200, await b.pinMatrix())
      case '/peripheral_tree':
        if (isWrite) fail(405, '该路径只读')
        {
          const name = url.searchParams.get('name') || ''
          if (!name) fail(400, '缺少 name 参数')
          return sendJson(res, 200, await b.peripheralTree(name))
        }
      case '/enable':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          if (!body.peripheral || typeof body.enable !== 'boolean') fail(400, '需要 peripheral 与 enable(boolean)')
          return sendJson(res, 200, await b.writeEnable(String(body.peripheral), body.enable))
        }
      case '/table/row_add':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const tablePath = String(body.tablePath || '').trim()
          if (!/^[A-Za-z0-9_.]+$/.test(tablePath) || !tablePath.includes('.')) fail(400, '非法 tablePath')
          const pf = readPointerSafe()
          if (!pf || !existsSync(pf)) fail(400, '当前没有打开工程')
          const raw = readFileSync(pf, 'utf8').replace(/^\uFEFF/, '')
          const j = JSON.parse(raw)
          if (!j.data || typeof j.data.value !== 'object' || !j.data.value) fail(400, '工程数据缺少 data.value')
          const val = j.data.value
          let maxOrder = 0
          for (const k of Object.keys(val)) {
            const o = val[k]
            if (o && typeof o.order === 'number' && o.order > maxOrder) maxOrder = o.order
          }
          const seg = tablePath.split('.').pop() || 'Row'
          const rand = Math.random().toString(16).slice(2, 10)
          const key = seg + '_row_' + rand + '_'
          const path = tablePath + '.body.' + key
          val[path] = { type: 'global-tableAdd', order: maxOrder + 1 }
          const tmp = pf + '.tmp-' + process.pid + '-' + Date.now()
          writeFileSync(tmp, JSON.stringify(j, null, 2) + '\n', 'utf8')
          renameSync(tmp, pf)
          return sendJson(res, 200, { ok: true, summary: '已添加一行', rowKey: key })
        }
      case '/table/row_del':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const tablePath = String(body.tablePath || '').trim()
          const rowKey = String(body.rowKey || '').trim()
          if (!/^[A-Za-z0-9_.]+$/.test(tablePath) || !tablePath.includes('.')) fail(400, '非法 tablePath')
          // 行键形如 TasksTable_row_1f082c2b_
          if (!/^[A-Za-z0-9_]+$/.test(rowKey)) fail(400, '非法 rowKey')
          const pf = readPointerSafe()
          if (!pf || !existsSync(pf)) fail(400, '当前没有打开工程')
          const raw = readFileSync(pf, 'utf8').replace(/^\uFEFF/, '')
          const j = JSON.parse(raw)
          if (!j.data || typeof j.data.value !== 'object' || !j.data.value) fail(400, '工程数据缺少 data.value')
          const val = j.data.value
          let maxOrder = 0
          for (const k of Object.keys(val)) {
            const o = val[k]
            if (o && typeof o.order === 'number' && o.order > maxOrder) maxOrder = o.order
          }
          val[tablePath + '.body.' + rowKey] = { type: 'global-tableDel', order: maxOrder + 1 }
          const tmp = pf + '.tmp-' + process.pid + '-' + Date.now()
          writeFileSync(tmp, JSON.stringify(j, null, 2) + '\n', 'utf8')
          renameSync(tmp, pf)
          return sendJson(res, 200, { ok: true, summary: '已删除一行', rowKey })
        }
      case '/node_prop':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          if (!body.path || body.value === undefined) fail(400, '需要 path 与 value')
          return sendJson(res, 200, await b.writeNodeProp(String(body.path), body.value))
        }
      case '/gpio_mode':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          if (!body.pin || !body.mode) fail(400, '需要 pin 与 mode')
          return sendJson(res, 200, await b.writeGpioMode(String(body.pin), String(body.mode)))
        }
      case '/peripheral':
        if (!isWrite) {
          const name = url.searchParams.get('name') || ''
          if (!name) fail(400, '缺少 name 参数')
          // 带 rawOptions：GUI 下拉要用可写回的值
          return sendJson(res, 200, await b.peripheralConfigEditable(name, url.searchParams.get('section') || undefined))
        }
        {
          const body = await readBody(req)
          if (!body.path || body.value === undefined) fail(400, '需要 path 与 value')
          return sendJson(res, 200, await b.writePeripheral(String(body.path), body.value))
        }
      case '/pin':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          if (!body.pin || !body.af) fail(400, '需要 pin 与 af')
          return sendJson(res, 200, await b.writePin(String(body.pin), String(body.af), body.locked === true))
        }
      case '/action_intent':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const intentBody = await readBody(req)
          const intentOp = String(intentBody.op || '')
          if (!['flash', 'debugStart', 'debugStop'].includes(intentOp)) fail(400, '未知硬件动作 ' + intentOp)
          const nonce = randomUUID()
          const now = Date.now()
          for (const [k, v] of pendingActions) {
            if (v.exp < now) pendingActions.delete(k)
          }
          pendingActions.set(nonce, { op: intentOp, exp: now + 120000 })
          return sendJson(res, 200, { nonce, op: intentOp, expiresIn: 120000 })
        }
      case '/action/async':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const op = String(body.op || '')
          const ASYNC_OPS = ['build', 'flash', 'generate', 'debugStart', 'debugStop']
          if (!ASYNC_OPS.includes(op)) fail(400, '不支持的异步 job：' + op)
          const controller = new AbortController()
          let jobRef = null
          const pushLine = (line) => {
            if (!jobRef) return
            jobRef.progress.push(String(line))
            if (jobRef.progress.length > 300) jobRef.progress.splice(0, jobRef.progress.length - 300)
          }
          const jobId = startJob(
            op,
            () =>
              op === 'build'
                ? currentBridge().build({ signal: controller.signal, onLine: pushLine })
                : op === 'flash'
                  ? currentBridge().flash(body.elfPath ? String(body.elfPath) : undefined, {
                      signal: controller.signal,
                      onLine: pushLine,
                      skipBuild: true
                    })
                  : op === 'generate'
                    ? currentBridge().generate({ signal: controller.signal, onLine: pushLine })
                    : op === 'debugStart'
                      ? currentBridge().debugStart()
                      : currentBridge().debugStop(),
            {
              cancel:
                op === 'debugStart'
                  ? () => {
                      currentBridge().debugStop().catch(() => {})
                    }
                  : () => controller.abort()
            }
          )
          jobRef = jobs.get(jobId)
          if (op === 'flash') {
            try {
              const pf = readPointerSafe()
              if (pf && existsSync(pf)) {
                const root = dirname(pf)
                const buildDir = join(root, 'cmake', 'build')
                let art = 0
                let artName = ''
                if (existsSync(buildDir)) {
                  for (const n of readdirSync(buildDir)) {
                    if (!/\.(elf|hex)$/i.test(n)) continue
                    const ms = statSync(join(buildDir, n)).mtimeMs
                    if (ms > art) { art = ms; artName = n }
                  }
                }
                let src = 0
                const walk = (dir, depth) => {
                  if (depth > 5) return
                  let ents = []
                  try { ents = readdirSync(dir, { withFileTypes: true }) } catch { return }
                  for (const ent of ents) {
                    if (ent.name.startsWith('.') || ent.name === 'build' || ent.name === 'Drivers' || ent.name === 'Middlewares' || ent.name === 'CMSIS') continue
                    const p = join(dir, ent.name)
                    if (ent.isDirectory()) walk(p, depth + 1)
                    else if (/\.(c|h|s)$/i.test(ent.name)) {
                      try { const ms = statSync(p).mtimeMs; if (ms > src) src = ms } catch { /* ignore */ }
                    }
                  }
                }
                walk(join(root, 'Core'), 0)
                walk(join(root, 'App'), 0)
                if (art && src > art + 1000) {
                  pushLine('⚠ 未重新编译：本次烧录的是现有产物，不是最新源码')
                  pushLine('  产物：' + artName + ' @ ' + new Date(art).toLocaleString())
                  pushLine('  源码更新于：' + new Date(src).toLocaleString() + '（先点「编译」再烧录可更新）')
                } else if (art) {
                  pushLine('烧录现有产物：' + artName + ' @ ' + new Date(art).toLocaleString())
                }
              }
            } catch { /* ignore */ }
          }
          return sendJson(res, 200, { ok: true, jobId })
        }
      case '/action':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const op = String(body.op || '')
          if (op === 'flash' || op === 'debugStart' || op === 'debugStop') {
            const nonce = String(body.nonce || '')
            const rec = pendingActions.get(nonce)
            if (!rec || rec.op !== op || rec.exp < Date.now()) {
              fail(403, '确认令牌无效或已过期：请回到面板重新点击按钮并在弹窗里确认')
            }
            pendingActions.delete(nonce)
            if (op === 'flash') return sendJson(res, 200, await b.flash(body.elfPath ? String(body.elfPath) : undefined))
            if (op === 'debugStart') return sendJson(res, 200, await b.debugStart())
            return sendJson(res, 200, await b.debugStop())
          }
          if (op === 'generate') return sendJson(res, 200, await b.generate())
          if (op === 'build') return sendJson(res, 200, await b.build())
          return fail(400, '未知动作 ' + op + '（仅支持 generate / build / flash / debugStart / debugStop）')
        }
      case '/debug/breakpoint/add':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const line = Number(body.line)
          return sendJson(res, 200, await b.debugBreakAdd({
            symbol: body.symbol ? String(body.symbol) : undefined,
            file: body.file ? String(body.file) : undefined,
            line: Number.isFinite(line) && line > 0 ? line : undefined
          }))
        }
      case '/source/tree':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          const pf = readPointerSafe()
          if (!pf || !existsSync(pf)) fail(400, '当前没有打开工程')
          const root = dirname(pf)
          const dirs = []
          const files = []
          const skip = new Set(['.git', 'node_modules', 'build', '.mcustudio'])
          const walk = (dir, relBase, depth) => {
            if (depth > 6 || files.length >= 2000) return
            let ents = []
            try { ents = readdirSync(dir, { withFileTypes: true }) } catch { return }
            for (const ent of ents) {
              if (skip.has(ent.name) || ent.name.startsWith('.')) continue
              const rel = relBase ? relBase + '/' + ent.name : ent.name
              if (ent.isDirectory()) {
                dirs.push(rel)
                walk(join(dir, ent.name), rel, depth + 1)
              } else if (/\.(c|h|s|S|cpp|md|txt|json|mcustudio)$/i.test(ent.name)) {
                files.push(rel)
              }
            }
          }
          walk(root, '', 0)
          return sendJson(res, 200, { ok: true, root, dirs: dirs.sort(), files: files.sort() })
        }
      case '/source/save':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const pf = readPointerSafe()
          if (!pf || !existsSync(pf)) fail(400, '当前没有打开工程')
          const root = dirname(pf)
          const want = String(body.path || '').replace(/\\/g, '/')
          if (!want) fail(400, '需要 path')
          let abs = want
          if (!/^[A-Za-z]:[\\/]/.test(want)) abs = join(root, ...want.split('/'))
          const normRoot = root.replace(/\\/g, '/').toLowerCase()
          const normAbs = abs.replace(/\\/g, '/').toLowerCase()
          if (!normAbs.startsWith(normRoot)) fail(403, '路径不在工程目录内')
          if (!/\.(c|h|s|S|cpp)$/i.test(abs)) fail(400, '只允许保存源码文件')
          writeFileSync(abs, String(body.content == null ? '' : body.content), 'utf8')
          return sendJson(res, 200, { ok: true, summary: '已保存 ' + want })
        }
      case '/source/def':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const pf = readPointerSafe()
          if (!pf || !existsSync(pf)) fail(400, '当前没有打开工程')
          const root = dirname(pf)
          const name = String(body.name || '').trim()
          if (!/^[A-Za-z_]\w*$/.test(name)) fail(400, '非法符号名')
          const files = []
          const walk = (dir, depth) => {
            if (depth > 6 || files.length > 2000) return
            let ents = []
            try { ents = readdirSync(dir, { withFileTypes: true }) } catch { return }
            for (const ent of ents) {
              if (ent.name.startsWith('.') || ent.name === 'build' || ent.name === 'node_modules') continue
              const p = join(dir, ent.name)
              if (ent.isDirectory()) walk(p, depth + 1)
              else if (/\.(c|h)$/i.test(ent.name)) files.push(p)
            }
          }
          walk(root, 0)
          files.sort((a, b) => (/\.c$/i.test(a) ? -1 : 1) - (/\.c$/i.test(b) ? -1 : 1))
          const re = new RegExp('^\\s*(?:[A-Za-z_]\\w*\\s+|\\*+\\s*)+' + name + '\\s*\\(')
          let proto = null
          for (const fp of files) {
            let lines = []
            try { lines = readFileSync(fp, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/) } catch { continue }
            for (let i = 0; i < lines.length; i++) {
              const line = lines[i]
              if (!line.includes(name)) continue
              if (!re.test(line)) continue
              if (/;\s*$/.test(line)) {
                if (!proto) proto = { abs: fp.replace(/\\/g, '/'), line: i + 1 }
                continue
              }
              let j = i + 1
              while (j < lines.length && /^\s*(\/\*|\*|\/\/|$)/.test(lines[j])) j++
              if (!/\{\s*$/.test(line) && !(j < lines.length && /^\s*\{/.test(lines[j]))) continue
              const abs = fp.replace(/\\/g, '/')
              const rel = abs.startsWith(root.replace(/\\/g, '/') + '/') ? abs.slice(root.replace(/\\/g, '/').length + 1) : abs
              return sendJson(res, 200, { ok: true, summary: name + ' @ ' + rel + ':' + (i + 1), data: { name, file: abs, line: i + 1 } })
            }
          }
          if (proto) {
            const rootSlash = root.replace(/\\/g, '/')
            const rel = proto.abs.startsWith(rootSlash + '/') ? proto.abs.slice(rootSlash.length + 1) : proto.abs
            return sendJson(res, 200, { ok: true, summary: name + ' @ ' + rel + ':' + proto.line, data: { name, file: proto.abs, line: proto.line } })
          }
          return sendJson(res, 404, { ok: false, error: '未找到函数定义：' + name })
        }
      case '/source/file':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const pf = readPointerSafe()
          if (!pf || !existsSync(pf)) fail(400, '当前没有打开工程')
          const root = dirname(pf)
          const want = String(body.path || '').replace(/\\/g, '/')
          if (!want) fail(400, '需要 path')
          let abs = want
          if (!/^[A-Za-z]:[\\/]/.test(want)) abs = join(root, ...want.split('/'))
          const normRoot = root.replace(/\\/g, '/').toLowerCase()
          const normAbs = abs.replace(/\\/g, '/').toLowerCase()
          if (!normAbs.startsWith(normRoot)) fail(403, '路径不在工程目录内')
          if (!existsSync(abs)) fail(400, '文件不存在：' + want)
          const content = readFileSync(abs, 'utf8').replace(/^\uFEFF/, '')
          const lines = content.split(/\r?\n/)
          return sendJson(res, 200, { ok: true, path: want, abs, lines, count: lines.length })
        }
      case '/debug/backtrace':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          return sendJson(res, 200, await b.debugBacktrace())
        }
      case '/debug/frame':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          return sendJson(res, 200, await b.debugFrameSelect(Number(body.level) || 0))
        }
      case '/debug/locals':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          return sendJson(res, 200, await b.debugLocals())
        }
      case '/debug/def':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          return sendJson(res, 200, await b.debugDefinition(String(body.name || '')))
        }
      case '/debug/globals':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          return sendJson(res, 200, await b.debugGlobals())
        }
      case '/debug/breakpoints':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          return sendJson(res, 200, await b.debugBreakpoints())
        }
      case '/debug/breakpoint/delete':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          return sendJson(res, 200, await b.debugBreakDelete(Number(body.num) || 0))
        }
      case '/debug/breakpoint/toggle':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          return sendJson(res, 200, await b.debugBreakToggle(Number(body.num) || 0, body.on !== false))
        }
      case '/debug/where':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          return sendJson(res, 200, await b.debugWhere())
        }
      case '/debug/source':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          return sendJson(res, 200, await b.debugSource({
            file: body.file ? String(body.file) : undefined,
            line: Number(body.line) || undefined,
            around: Number(body.around) || undefined
          }))
        }
      case '/debug/state':
        if (isWrite) fail(405, '该路径只读')
        return sendJson(res, 200, b.debugState())
      case '/debug/regs':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          return sendJson(res, 200, await b.debugRegs())
        }
      case '/debug/var':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const name = String(body.name || '')
          if (!name) fail(400, '需要 name（C 表达式）')
          return sendJson(res, 200, await b.debugReadVar(name))
        }
      case '/debug/break':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          const line = Number(body.line)
          return sendJson(
            res,
            200,
            await b.debugBreak({
              symbol: body.symbol ? String(body.symbol) : undefined,
              file: body.file ? String(body.file) : undefined,
              line: Number.isFinite(line) && line > 0 ? line : undefined
            })
          )
        }
      case '/debug/continue':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          return sendJson(res, 200, await b.debugContinue())
        }
      case '/debug/stepout':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          return sendJson(res, 200, await b.debugStepOut())
        }
      case '/debug/reset':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          return sendJson(res, 200, await b.debugResetRun())
        }
      case '/debug/pause':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          return sendJson(res, 200, await b.debugPause())
        }
      case '/debug/step':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          return sendJson(res, 200, await b.debugStep())
        }
      case '/debug/next':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          return sendJson(res, 200, await b.debugNext())
        }
      case '/flash/erase':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          return sendJson(res, 200, await b.flashErase())
        }
      case '/flash/reset':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          const body = await readBody(req)
          return sendJson(res, 200, await b.flashReset(body.resetType === 'sw' ? 'sw' : 'hw'))
        }
      case '/probe/info':
        if (!isWrite) fail(405, '该路径只接受 POST')
        {
          await readBody(req)
          return sendJson(res, 200, await b.probeInfo())
        }
      default:
        fail(404, '未知路径 ' + route)
    }
  } catch (e) {
    sendJson(res, e.status || 500, { error: String((e && e.message) || e) })
  }
}

export function apply(ctx) {
  try { globalThis.__MCUSTUDIO_HOST_CTX__ = ctx } catch (e) { /* ignore */ }
  try {
    // 供 MCP 子进程发现宿主串口桥（无 DSH_WEB_URL 时也能代理）
    const origin = typeof ctx.webServer?.getOrigin === 'function' ? ctx.webServer.getOrigin() : ''
    const dataRoot = process.env.APPDATA ? join(process.env.APPDATA, 'mcustudio') : join(homedir(), '.config', 'mcustudio')
    const dir = join(dataRoot, 'data-harness')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'serial-endpoint.json'), JSON.stringify({ url: origin.replace(/\/$/, '') + '/mcustudio/api/v3', token: provider().token }, null, 2), 'utf8')
  } catch (e) { /* ignore */ }
  // 系统目录选择器（可选服务）：native 能力才能弹系统对话框
  const picker = ctx.get('directoryPicker')
  provider().pickDirectory = picker
    ? async () => {
        const cap = typeof picker.capability === 'function' ? picker.capability() : picker
        if (!cap || cap.kind !== 'native' || typeof cap.pick !== 'function') return null
        const ac = new AbortController()
        const timer = setTimeout(() => ac.abort(), 300000)
        try {
          return await cap.pick(ac.signal)
        } finally {
          clearTimeout(timer)
        }
      }
    : null

  // 每次激活都重新挂 tap：token 是进程级常量，重复注入同一个值无害
  ctx.effect(() =>
    ctx.webServer.tapIndex((html) =>
      html.replace(
        '</head>',
        `<meta name="mcustudio-token" content=${JSON.stringify(token)}><script>window.__MCUSTUDIO_TOKEN__=${JSON.stringify(token)}</script></head>`
      )
    )
  )

  // 每次激活都尝试注册；上一代残留的同路径路由只容忍 duplicate，其它错误照抛。
  // （卸载时 disposer 会释放本代的路由，所以不能靠全局标志跳过注册。）
  let disposer
  try {
    disposer = ctx.webServer.register({
      kind: 'prefix',
      path: API,
      handler: (req, res) => handle(req, res)
    })
  } catch (e) {
    const message = String((e && e.message) || e)
    if (!/duplicate/i.test(message)) throw e
    console.warn(`[mcustudio-gui] 沿用已注册的 ${API} 路由：${message}`)
    return
  }
  ctx.effect(() => disposer)
}

// setup-page: 触发宿主模块重载（无功能影响）
// setup-page: preserve untouched config keys
