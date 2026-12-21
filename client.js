/* 由 build-client.mjs 从 client-src/*.js 拼接生成；请改分片后重新构建，不要直接编辑本文件。 */
// @part 01-head.js — 由 build-client.mjs 拼接；改这里，不要手改 client.js
/**
 * McuStudio workbench — client half (P2: token-gated editing).
 *
 * Seats (unchanged): `sidebar.panellist` id `mcustudio` + `main` key `mcustudio`.
 *
 * P2 adds editing for the two safe, option-bounded surfaces:
 *   - 引脚：每个已用引脚一个 AF 下拉（`GET /pin_options` → `POST /pin`）
 *   - 时钟：有 options 的单元格一个下拉（`POST /clock`）
 * Writes carry `x-mcustudio-token` (injected into the authenticated index HTML by
 * the Host half); the Host rejects without it. Peripheral parameter editing and
 * hardware actions stay out (actions need the DSH approval service).
 */
window.__ModuleLoader__.load({
  id: '@local/mcustudio-gui',
  factory(require) {
    const React = require('react')
    // 元素创建即翻译：所有组件内部生成的文案都经过这里（实现见 01a-i18n.js）。
    // 只包一次 h，比在每个组件里包 t() 覆盖面更完整。
    const hReact = React.createElement
    const h = function (...args) {
      return i18nCreateElement(hReact, args)
    }

    const TOKEN =
  typeof window !== 'undefined'
    ? window.__MCUSTUDIO_TOKEN__ ||
      (function () {
        try {
          const m = document.querySelector('meta[name="mcustudio-token"]')
          return m ? m.getAttribute('content') || undefined : undefined
        } catch {
          return undefined
        }
      })()
    : undefined
    const API = '/mcustudio/api/v3'
    /** 构建戳：build-client.mjs 在拼接时替换为真实时间，用于确认页面跑的是哪一版 */
    const MS_CLIENT_BUILD = '20261221T093312'
/** 滚轮缩放全局节流（跨实例共享）：避免多个监听器/脉冲叠加造成跳变 */
let __msWheelZoomAt = 0

// @part 01a-i18n.js — 运行时界面翻译（中文 → 英文）
//
// 设计：不在每处调用点包 t()，而是在视图根节点上做一次"文本替换"遍历：
//   i18nLocalize(ReactElement) 翻译文本子节点 + 少量展示属性（title/placeholder/aria-label）。
// 好处：拼接串（'读取失败：' + err）也能翻译；改动面只有本文件 + 各视图根。
// 词典按"最长优先"做子串替换，避免 "开" 这类单字误伤；1–2 字短词只做精确匹配。
    let I18N_LOCALE = 'zh'

    /** 语言变化监听：切换后要让视图重新渲染（否则文案还是旧的） */
    const I18N_LISTENERS = new Set()
    function i18nSubscribe(listener) {
      I18N_LISTENERS.add(listener)
      return () => I18N_LISTENERS.delete(listener)
    }

    /** 设置语言：en* → 英文，其余中文；变化时通知所有订阅者 */
    function i18nSetLocale(id) {
      const next = String(id || '').toLowerCase().indexOf('en') === 0 ? 'en' : 'zh'
      if (next === I18N_LOCALE) return next
      I18N_LOCALE = next
      I18N_LISTENERS.forEach((listener) => {
        try {
          listener()
        } catch {
          /* 单个订阅者出错不影响其它 */
        }
      })
      return next
    }

    /**
     * 探测当前界面语言：优先 DSH 的 locale 服务，其次 <html lang>、navigator.language。
     * 任一路径能拿到就返回，全部失败时回退中文。
     */
    function i18nProbeLocale(localeService) {
      try {
        if (localeService && typeof localeService.getLocale === 'function') {
          const snapshot = localeService.getLocale()
          const active = snapshot && (snapshot.active || snapshot.id || snapshot.locale)
          if (active) return String(active)
        }
        if (localeService && typeof localeService.getSnapshot === 'function') {
          const snapshot = localeService.getSnapshot()
          const active = snapshot && (snapshot.active || snapshot.id || snapshot.locale)
          if (active) return String(active)
        }
      } catch {
        /* 服务不可用就往下走 */
      }
      try {
        const docLang = document.documentElement.getAttribute('lang')
        if (docLang) return String(docLang)
      } catch {
        /* ignore */
      }
      try {
        if (typeof navigator !== 'undefined' && navigator.language) return String(navigator.language)
      } catch {
        /* ignore */
      }
      return 'zh'
    }

    /** 视图里调用：语言变化时强制重渲染一次 */
    function useI18nRevision() {
      const forceState = React.useState(0)
      const force = forceState[1]
      React.useEffect(() => i18nSubscribe(() => force((n) => n + 1)), [])
    }

    /** 中文 → 英文。键是源码里出现的中文片段。 */
    const I18N_DICT = {
      // —— 通用动作 ——
      完成: 'Done',
      取消: 'Cancel',
      关闭: 'Close',
      保存: 'Save',
      删除: 'Delete',
      重试: 'Retry',
      刷新: 'Refresh',
      复制: 'Copy',
      清空: 'Clear',
      清除: 'Clear',
      重置: 'Reset',
      重启: 'Restart',
      继续: 'Continue',
      暂停: 'Pause',
      停止: 'Stop',
      启动: 'Start',
      安装: 'Install',
      导出: 'Export',
      浏览: 'Browse',
      登录: 'Sign in',
      注册: 'Sign up',
      退出登录: 'Sign out',
      返回: 'Back',
      下一步: 'Next',
      确认: 'Confirm',
      是: 'Yes',
      否: 'No',
      无: 'None',
      确定: 'OK',
      收起: 'Collapse',
      展开: 'Expand',
      '全部展开': 'Expand all',
      '全部折叠': 'Collapse all',
      冻结: 'Freeze',
      解冻: 'Unfreeze',
      锁定: 'Lock',
      断开: 'Disconnect',
      连接: 'Connect',
      发送: 'Send',
      读取: 'Read',
      跳转: 'Go to',
      筛选: 'Filter',
      '自动滚动': 'Auto scroll',
      '追加 CRLF': 'Append CRLF',
      十六进制: 'Hexadecimal',
      十进制: 'Decimal',
      'HEX 发送': 'Send as HEX',
      'HEX，如 01 03 00 00': 'HEX, e.g. 01 03 00 00',

      // —— 状态 ——
      就绪: 'Ready',
      未启动: 'Not started',
      未登录: 'Not signed in',
      未连接: 'Not connected',
      未启用: 'Disabled',
      已启用: 'Enabled',
      已关闭: 'Closed',
      已删除: 'Deleted',
      已暂停: 'Paused',
      已锁定: 'Locked',
      已连接: 'Connected',
      已截断: 'Truncated',
      运行中: 'Running',
      执行中: 'Running',
      处理中: 'Processing',
      进行中: 'In progress',
      启动中: 'Starting',
      停止中: 'Stopping',
      连接中: 'Connecting',
      写入失败: 'Write failed',
      发送失败: 'Send failed',
      保存失败: 'Save failed',
      创建失败: 'Create failed',
      删除失败: 'Delete failed',
      打开失败: 'Open failed',
      切换失败: 'Switch failed',
      刷新失败: 'Refresh failed',
      更新失败: 'Update failed',
      查找失败: 'Lookup failed',
      查询失败: 'Query failed',
      读取失败: 'Read failed',
      安装失败: 'Install failed',
      检查失败: 'Check failed',
      检测失败: 'Check failed',
      登录失败: 'Sign-in failed',
      注册失败: 'Sign-up failed',
      启动失败: 'Start failed',
      暂停失败: 'Pause failed',
      重置失败: 'Reset failed',
      切换帧失败: 'Frame switch failed',
      删除断点失败: 'Delete breakpoint failed',
      设置断点失败: 'Set breakpoint failed',
      读取工程失败: 'Failed to read project',
      读取源码失败: 'Failed to read source',
      读取全局变量失败: 'Failed to read globals',
      读取任务状态失败: 'Failed to read job status',
      读取安装状态失败: 'Failed to read install status',
      读取烧录状态失败: 'Failed to read flash status',
      读取编译状态失败: 'Failed to read build status',
      读取账号状态: 'Reading account status',
      '获取到停机位置': 'halt location',

      // —— 面板与顶栏 ——
      环境: 'Environment',
      工程管理: 'Project',
      工程设置: 'Project settings',
      环境检查: 'Environment check',
      工具链环境检测: 'Toolchain check',
      生成: 'Generate',
      编译: 'Build',
      烧录: 'Flash',
      引脚: 'Pins',
      时钟: 'Clock',
      矩阵: 'Matrix',
      表格: 'Table',
      图形: 'Graph',
      波形: 'Waveform',
      曲线: 'Curve',
      文本: 'Text',
      原始数据: 'Raw data',
      高级设置: 'Advanced',
      代码生成: 'Code generation',
      生成代码: 'Generate code',
      生成工程: 'Generate project',
      生成文件: 'Generated files',
      配置: 'Configuration',
      参数: 'Parameters',
      动作: 'Action',
      状态: 'Status',
      名称: 'Name',
      版本: 'Version',
      来源: 'Source',
      路径: 'Path',
      端口: 'Port',
      频率: 'Frequency',
      颜色: 'Color',
      顺序: 'Order',
      格式: 'Format',
      通道: 'Channel',
      '通道名': 'Channel name',
      '通道类型': 'Channel type',
      驱动: 'Driver',
      封装: 'Package',
      封装脚: 'Package pin',
      厂商: 'Vendor',
      系列: 'Series',
      芯片: 'Chip',
      芯片名称: 'Chip name',
      芯片选择: 'Chip selection',
      工作区: 'Workspace',
      工具: 'Tools',
      工程: 'Project',
      工程名: 'Project name',
      工程名称: 'Project name',
      '工程文件': 'Project file',
      '工程路径': 'Project path',
      '当前值': 'Current value',
      '当前工作区': 'Current workspace',
      '用户目录': 'User directory',
      盘符: 'Drives',
      '驱动选择': 'Driver selection',
      开发平台: 'Platform',
      '引用路径': 'Include paths',
      'MCU 包': 'MCU pack',
      '固件包': 'Firmware pack',
      最小: 'Min',
      最大: 'Max',
      时间戳: 'Timestamp',
      操作: 'Action',
      错误: 'Error',
      警告: 'Warning',
      问题: 'Problems',
      输出: 'Output',
      日志: 'Log',
      源码: 'Source',
      变量: 'Variables',
      外设: 'Peripherals',
      监视: 'Watch',
      调用栈: 'Call stack',
      断点: 'Breakpoints',
      寄存器: 'Registers',
      串口: 'Serial',
      调试台: 'Debug',
      '调试会话': 'Debug session',
      调试中: 'Debugging',
      全局变量: 'Globals',
      局部变量: 'Locals',
      暂无断点: 'No breakpoints',
      暂无日志: 'No log yet',
      暂无原始数据: 'No raw data yet',
      暂无数据行: 'No data rows',
      没有错误或警告: 'No errors or warnings',
      没有打开的工程: 'No project open',
      暂无调用栈: 'No call stack',
      暂无调试输出: 'No debug output',
      无匹配: 'No match',
      无可用串口: 'No serial port available',
      无局部变量: 'No local variables',
      文件为空: 'File is empty',

      // —— 外设树 / 配置 ——
      '搜索外设…': 'Search peripherals…',
      全部: 'All',
      其它: 'Other',
      未分组: 'Ungrouped',
      '从左侧选择一个外设': 'Select a peripheral on the left',
      '搜索配置（Ctrl+F）': 'Search settings (Ctrl+F)',
      '外设树 / 引脚 / 时钟配置加载中': 'Loading peripherals / pins / clock…',
      '正在读取工程数据…': 'Loading project data…',
      '节点过多，树已截断显示': 'Too many nodes, tree truncated',
      '该外设没有 Parameter 配置（模板 visible:false）': 'No Parameter section (template visible:false)',
      '该外设没有 NVIC 配置': 'This peripheral has no NVIC settings',
      '该外设没有 DMA 配置': 'This peripheral has no DMA settings',
      '外设未启用：在上方 Mode 里选择模式即可启用，启用后显示其余配置项':
        'Peripheral disabled: pick a mode above to enable it',
      '使能状态由模板决定（is_ip_enable），在 Mode 里切换': 'Enablement comes from the template; switch it in Mode',
      '显示全部（含禁用/只读项）': 'Show all (including disabled/read-only)',
      '只读派生': 'Derived (read-only)',
      '只读派生（计算值）': 'Derived value (read-only)',
      '还没有已启用的外设；先在左侧外设树里启用外设': 'No peripheral enabled yet — enable one in the tree',
      '修改立即写入工程；下次生成工程时生效': 'Changes are written to the project and applied on next generate',
      '读取 GPIO 配置…': 'Loading GPIO config…',
      '读取外设配置…': 'Loading peripheral config…',
      '读取可选项…': 'Loading options…',
      'GPIO 没有已分配的引脚': 'No pins assigned to GPIO',
      'GPIO 模式': 'GPIO mode',
      'GPIO 上拉/下拉': 'GPIO pull',
      '引脚编号': 'Pin number',
      '引脚名称': 'Pin name',
      '用户标签': 'User label',
      '最大速度': 'Max speed',
      '输出电平': 'Output level',
      信号: 'Signal',
      功能: 'Function',
      'AF 功能': 'AF function',
      '该引脚没有可用 AF': 'This pin has no available AF',
      '该 IP 没有已分配的引脚（': 'No pins assigned to this IP (',
      '搜索引脚 / 功能…': 'Search pins / functions…',
      '全部启用': 'Enable all',
      '已用 ': 'Used ',
      '未使用': 'Unused',

      // —— 时钟 ——
      '搜索时钟节点…': 'Search clock nodes…',
      '时钟图读取失败：': 'Failed to read clock graph: ',
      '正在读取时钟图…': 'Loading clock graph…',
      '该工程没有时钟图数据': 'This project has no clock graph data',
      '时钟源：': 'Clock source: ',

      // —— 构建日志 ——
      '过滤日志': 'Filter log',
      '搜索日志…': 'Search log…',
      '点击展开': 'Click to expand',
      '点击展开日志；按住向上拖也可以': 'Click to expand the log, or drag up',
      '拖动调整高度（双击复位）': 'Drag to resize (double-click to reset)',
      '暂无日志：点「编译」/「生成」/「烧录」/「调试」后，这里会按时间追加结果与输出。':
        'No log yet. After Build / Generate / Flash / Debug, results appear here.',
      '编译中… ': 'Building… ',
      '编译失败': 'Build failed',
      '编译完成': 'Build finished',
      '正在编译…': 'Building…',
      '正在生成工程…': 'Generating project…',
      '正在烧录…': 'Flashing…',
      '正在烧录（直接使用现有产物，不重新编译）…': 'Flashing existing artifacts (no rebuild)…',
      '正在整片擦除…': 'Erasing whole flash…',
      '烧录中… ': 'Flashing… ',
      '烧录完成': 'Flash finished',
      '烧录失败': 'Flash failed',
      '烧录固件': 'Flash firmware',
      '确认烧录': 'Confirm flash',
      '点击「打开此工程」把面板切换到新工程。': 'Click "Open this project" to switch the panel to it.',
      '打开此工程': 'Open this project',
      '新建一个工程，或打开已有的 .mcustudio 工程文件。': 'Create a project, or open an existing .mcustudio file.',

      // —— 串口 / RTT / 波形 ——
      '波特率': 'Baud rate',
      '波特率需为正整数': 'Baud rate must be a positive integer',
      '波特率（可直接输入自定义值）': 'Baud rate (custom value allowed)',
      '刷新串口列表': 'Refresh port list',
      '请先选择串口': 'Select a serial port first',
      '枚举串口失败': 'Failed to enumerate serial ports',
      '无可用串口': 'No serial port available',
      '周期发送': 'Periodic send',
      '按固定间隔重复发送输入框内容': 'Repeat the input at a fixed interval',
      '周期（毫秒）': 'Period (ms)',
      '断开连接': 'Disconnect',
      'RTT 通道': 'RTT channel',
      'RTT TCP 端口': 'RTT TCP port',
      'RTT 已连接': 'RTT connected',
      'RTT 打开失败': 'Failed to open RTT',
      '姿态 RPY': 'Attitude RPY',
      '姿态 四元数': 'Attitude quaternion',
      '四元数 w x y z': 'Quaternion w x y z',
      'roll pitch yaw（度）': 'roll pitch yaw (deg)',
      '切换波形视图': 'Switch waveform view',
      '暂停显示（数据仍在后台缓冲）': 'Pause display (data keeps buffering)',
      '恢复后会把暂停期间的数据补显示': 'Buffered data appears after resuming',
      '导出当前日志为 txt': 'Export current log as txt',
      '窗口内统计': 'Window statistics',
      '来自 Agent 的图表标题': 'Chart title from the agent',
      '逗号分隔，如 temp,hum': 'Comma separated, e.g. temp,hum',
      '等待数字行…（如 1.65 25.3 / temp:25.3 / TEMP=45 TH=60）':
        'Waiting for numeric lines… (e.g. 1.65 25.3 / temp:25.3 / TEMP=45 TH=60)',

      // —— 账号 / 工程弹窗 ——
      'McuStudio 账号': 'McuStudio account',
      '账号（邮箱/用户名）': 'Account (email / username)',
      '邮箱 *': 'Email *',
      '密码 *': 'Password *',
      '验证码 *': 'Code *',
      '确认密码 *': 'Confirm password *',
      '新密码 *': 'New password *',
      '确认新密码 *': 'Confirm new password *',
      '公司 *': 'Company *',
      '国家 *': 'Country *',
      '省/州 *': 'State/Province *',
      '职位 *': 'Title *',
      '行业 *': 'Industry *',
      '工程名称 *': 'Project name *',
      '工程路径 *': 'Project path *',
      '先选国家': 'Pick a country first',
      '忘记密码': 'Forgot password',
      '重置密码': 'Reset password',
      '发送验证码': 'Send code',
      '邮箱验证码': 'Email code',
      '请先填写邮箱': 'Enter an email first',
      '请输入账号和密码': 'Enter account and password',
      '两次输入的密码不一致': 'Passwords do not match',
      '密码需至少 8 位，且包含数字、大小写字母和特殊字符': 'Password needs 8+ chars with digits, upper/lower case and a symbol',
      '请输入工程名称': 'Enter a project name',
      '请填写工程路径': 'Enter a project path',
      '请填写邮箱、验证码和密码': 'Fill in email, code and password',
      '请填写邮箱、验证码和新密码': 'Fill in email, code and new password',
      '请选择': 'Please select',
      '验证码已发送到 ': 'Code sent to ',
      '密码已重置，请用新密码登录': 'Password reset — sign in with the new one',
      '已登录 McuStudio 账号': 'Signed in to McuStudio',
      '已登录，刷新': 'Signed in, refresh',
      '打开工程': 'Open project',
      '新建工程': 'New project',
      '新建工程 · 登录': 'New project · Sign in',
      '新建工程 · 选择芯片': 'New project · Select chip',
      '新建工程 · 完成': 'New project · Done',
      '查找工程': 'Find project',
      '最近工程': 'Recent projects',
      '最近打开': 'Recently opened',
      '关联到当前工作区': 'Link to current workspace',
      '已关联工作区：': 'Linked workspace: ',
      '按工作区打开：': 'Open by workspace: ',
      '创建工程': 'Create project',
      '工程已创建：': 'Project created: ',
      '工程已关闭': 'Project closed',
      '已切换到 ': 'Switched to ',
      '使用默认固件路径': 'Use default firmware path',
      '自定义固件路径': 'Custom firmware path',

      // —— 环境 / 安装 ——
      '安装 CMake+Ninja': 'Install CMake+Ninja',
      '安装 pyocd': 'Install pyocd',
      '安装中… ': 'Installing… ',
      '安装完成，正在复检…': 'Installed, re-checking…',
      '重新检测': 'Re-check',
      '检测中…（CMake / ninja / arm-gcc / pyocd / gdb）': 'Checking… (CMake / ninja / arm-gcc / pyocd / gdb)',
      '见扩展 check_environment 指引': 'See the extension check_environment guide',

      // —— 调试台 ——
      '启动调试': 'Start debugging',
      '启动调试会话': 'Start debug session',
      '停止调试': 'Stop debugging',
      '重启调试': 'Restart debugging',
      '正在启动调试…': 'Starting debug session…',
      '正在停止调试…': 'Stopping debug session…',
      '正在启动调试（可能先烧录，请稍候）…': 'Starting (may flash first, please wait)…',
      '正在复位…': 'Resetting…',
      '正在读取探针…': 'Reading probe…',
      '单步调试': 'Step into',
      '单步跳出': 'Step out',
      '设断点并运行': 'Set breakpoint and run',
      '双击设置/取消断点': 'Double-click to toggle a breakpoint',
      '复位重新开始': 'Reset and start over',
      '停止调试会话并释放探针，之后才能重新烧录。': 'Stops the session and frees the probe so you can flash again.',
      '会先烧录一次固件，再用 gdb 附加并停机；会停止正在运行的 RTT 通道，并占用调试探针。':
        'Flashes once, then attaches gdb and halts; stops RTT and occupies the probe.',
      '✕ 当前没有调试会话，先点「启动调试」': '✕ No debug session — click Start debugging first',
      '✓ 调试会话已重启': '✓ Debug session restarted',

      // —— 补充的短词（1–2 字只做精确匹配）——
      '适应': 'Fit',
      '可配置': 'Configurable',
      '可写': 'Writable',
      '可编辑': 'Editable',
      '失败': 'Failed',
      '开': 'On',
      '关': 'Off',
      '项': 'items',
      '条': 'rows',
      '操作失败': 'Operation failed',
      '逐过程': 'Step over',
      '提示：': 'Hint: ',
      '未找到定义': 'Definition not found',
      '未找到源文件': 'Source file not found',
      '已写入：': 'Written: ',

      // —— 数量/单位片段（拼接串里出现）——
      ' / 共 ': ' / of ',
      '共 ': 'of ',
      ' 个引脚': ' pins',
      ' 个外设': ' peripherals',
      ' 个': ' items',
      ' 项': ' items',
      ' 条': ' rows',
      ' 列': ' cols',
      ' 行 × ': ' rows × ',
      ' 条/页': ' rows/page',
      '关闭工程': 'Close project',
      '关闭伴随栏': 'Close side panel',
      '（共 ': ' (total ',
      '命中 ': 'hits ',
      '共享组：': 'Shared group: ',
      ' 节点 · ': ' nodes · ',
      ' 连线': ' links',
      '上一个': 'Previous',
      '下一个': 'Next',
      '（矩阵数据缺失，退回表格）': ' (matrix data missing, falling back to table)',
      '＋ 添加行': '+ Add row',
      '添加中…': 'Adding…',
      '暂无数据行': 'No rows yet',
      '删除这一行': 'Delete this row',
      '删除失败': 'Delete failed',
      '添加失败': 'Add failed',
      '请到 设置 → McuStudio 账号 登录后再新建工程': 'Sign in via Settings → McuStudio account before creating a project',

      // —— 补全批次：模板 / SDK / 工程生成 ——
      ' 模板…': ' template…',
      ' 模板（约 6 MB）… 已用 ': ' template (~6 MB)… elapsed ',
      ' 模式 → ': ' mode → ',
      ' 配置树…': ' config tree…',
      ' 已更新': ' updated',
      '模板可更新': 'Template update available',
      '模板已更新（md5 ': 'Template updated (md5 ',
      'SDK 已更新（md5 ': 'SDK updated (md5 ',
      'SDK 有更新，正在下载并安装…': 'SDK update available — downloading and installing…',
      '正在检查 SDK 版本…': 'Checking SDK version…',
      '正在下载 ': 'Downloading ',
      '正在下载并更新 ': 'Downloading and updating ',
      '正在安装（': 'Installing (',
      '正在下载': 'Downloading',
      '取消后可指定 SDK/固件包目录': 'You can specify an SDK/pack folder after cancelling',
      '例如 C:/SDK/PY32F420': 'e.g. C:/SDK/PY32F420',
      '保存后需重新「生成」工程': 'Re-generate the project after saving',
      '保留 USER CODE': 'Keep USER CODE',
      'USER CODE 区域内的手改在重新生成时保留': 'Hand edits inside USER CODE are kept on regeneration',
      '重新生成前，把被覆盖的 .h/.c 备份到 .mcustudio/regen-backup/<时间戳>/':
        'Back up overwritten .h/.c files to .mcustudio/regen-backup/<timestamp>/ before regenerating',
      '重新生成时备份已生成文件': 'Back up generated files when regenerating',
      '不再重新生成的旧文件自动删除': 'Delete stale files that are no longer generated',
      '删除上次生成、本次未生成且未被手改的文件（由生成器执行）':
        'Delete files from the previous generation that are not regenerated or hand-edited',
      '不生成调用': 'Do not emit call',
      '驱动选择 / 生成函数调用': 'Driver selection / emit call',
      '仅需要的': 'Only the required',
      '生成中…': 'Generating…',
      '构建': 'Build',

      // —— 补全批次：写入 / 鉴权 / 探针 ——
      '写入鉴权：同源校验（页面未注入令牌）': 'Write auth: same-origin check (no token injected)',
      '写入鉴权：页面令牌': 'Write auth: page token',
      '写入中：': 'Writing: ',
      '将写入 ': 'Writes to ',
      '探针信息已读取': 'Probe info loaded',
      '未获取到停机位置': 'Halt location unavailable',
      '等待调试任务超时': 'Timed out waiting for the debug job',
      'job 状态不可用': 'Job status unavailable',
      '任务失败': 'Job failed',
      '（界面已切换/刷新，任务状态未知）': ' (UI switched/refreshed; job status unknown)',
      '中断': 'Interrupt',
      '切帧': 'Switch frame',
      '断点已设置': 'Breakpoint set',
      '✕ 填符号（如 main）': '✕ enter a symbol (e.g. main)',
      '✕ 先启动调试': '✕ start debugging first',
      '✕ 缺失': '✕ missing',
      '✓ 当前帧 #': '✓ current frame #',
      '✓ 已复制 ': '✓ Copied ',
      '暂无调用栈（目标运行中？）': 'No call stack (target running?)',
      '目标运行中：变量值将在停机时刷新（gdb 无法在 CPU 运行时读内存）':
        'Target running: values refresh on halt (gdb cannot read memory while the CPU runs)',
      '启动调试后显示': 'Shown after debugging starts',
      '数值显示': 'Number display',
      '数值格式（Decimal / Hexadecimal / No check）': 'Number format (Decimal / Hexadecimal / No check)',
      '输入变量名后点「读取」': 'Enter a variable name, then click Read',
      '输入全局变量名，如 g_att': 'Enter a global name, e.g. g_att',
      'C 表达式，如 uwTick': 'C expression, e.g. uwTick',
      'Ctrl+单击跳转定义': 'Ctrl+click to jump to definition',
      '未变化：': 'Unchanged: ',
      '跳转到 ': 'Go to ',
      '调试台渲染错误：': 'Debug pane render error: ',
      '面板渲染出错：': 'Panel render error: ',
      '[mcustudio-gui] 打开右栏串口失败：': '[mcustudio-gui] Failed to open serial pane: ',
      '[mcustudio-gui] 打开右栏工作台失败：': '[mcustudio-gui] Failed to open workbench pane: ',
      '在右侧栏打开串口控制台': 'Open the serial console in the right pane',
      '在右侧栏打开 McuStudio 工作台': 'Open the McuStudio workbench in the right pane',
      '｜手动步骤：': ' | manual steps: ',

      // —— 补全批次：串口 / 波形 ——
      '把文件按 HEX 原样发出': 'Send the file as raw HEX',
      '发送文件': 'Send file',
      '发送文件失败': 'Send file failed',
      '输入要发送的内容，回车发送': 'Type a message and press Enter to send',
      '停止周期': 'Stop periodic send',
      '扩展会话打开时统一拉高 DTR': 'Raise DTR on open',
      '扩展会话打开时统一拉高 RTS': 'Raise RTS on open',
      '留空 = 自动识别；自定义正则，如 temp=([0-9.]+) hum=([0-9.]+)':
        'Empty = auto-detect; custom regex, e.g. temp=([0-9.]+) hum=([0-9.]+)',
      '等待姿态行…每行需要 3 个数字（roll pitch yaw，度）或 4 个数字（四元数 w x y z）':
        'Waiting for attitude lines… 3 numbers (roll pitch yaw, deg) or 4 (quaternion w x y z) per line',
      '点击单元格改值 · 滚轮缩放 · 拖动平移 · 双击复位':
        'Click a cell to edit · wheel to zoom · drag to pan · double-click to reset',
      '姿态 · ': 'Attitude · ',
      '拖拽调整原始数据高度': 'Drag to resize raw data',
      '拖拽调整外设树宽度': 'Drag to resize the peripheral tree',
      '过滤日志（不区分大小写）': 'Filter log (case-insensitive)',
      '窗口': 'Window',

      // —— 补全批次：工程 / 目录 / 弹窗 ——
      '工程文件（.mcustudio 绝对路径）': 'Project file (.mcustudio absolute path)',
      '请填写 .mcustudio 文件路径': 'Enter the .mcustudio file path',
      '请选择 .mcustudio 文件': 'Select a .mcustudio file',
      '选择文件后自动打开；也可输入路径后回车': 'Selecting a file opens it; you can also type a path and press Enter',
      '选择左侧文件': 'Select a file on the left',
      '该目录下没有子目录或 .mcustudio 文件': 'No subfolders or .mcustudio files here',
      '当前环境没有系统目录选择器，请用下方浏览列表':
        'No system folder picker available — use the browser list below',
      '调用系统的文件夹选择对话框': 'Open the system folder dialog',
      '在面板内浏览文件夹': 'Browse folders in the panel',
      '输入目录后回车，或留空查看盘符': 'Type a folder and press Enter, or leave empty to list drives',
      '无法读取目录': 'Cannot read folder',
      '目录…': 'Folder…',
      '系统选择…': 'System…',
      '（在该目录下的工程会自动打开）': ' (projects in that folder open automatically)',
      '复制库到工程目录': 'Copy the library to the project',
      '链接配置': 'Link configuration',
      '未命名工程': 'Untitled project',
      '已保存工程设置': 'Project settings saved',
      '确定复位目标板？': 'Reset the target board?',
      '整片擦除会清空目标 Flash，确定继续？': 'Full erase clears the target flash. Continue?',
      '）。关闭并重新打开工程后生效。': '). Takes effect after reopening the project.',
      '）。烧录期间请勿断开调试探针。': '). Do not unplug the probe while flashing.',
      '将直接烧录现有固件产物（不重新编译；如需重编请先点「编译」）到当前工程的目标板（':
        'Flashes existing artifacts (no rebuild; click Build first if needed) to the target board (',
      '更多：环境检查 / 工程管理 / 关闭工程': 'More: environment check / project / close project',
      '已打开 ': 'Opened ',
      '已在 VS Code 打开工程': 'Project opened in VS Code',
      '打开 VS Code 失败：': 'Failed to open VS Code: ',
      '已取消：后台打开完成后会立即关闭 RTT 会话':
        'Cancelled: the RTT session closes as soon as the background open finishes',
      '已同步对话/外部修改，面板已刷新': 'Synced external edits; panel refreshed',
      '全部型号': 'All parts',

      // —— 补全批次：账号 ——
      '密码': 'Password',
      '密码需至少 8 位，且包含数字、大小写字母和特殊字符；带 * 的项都是必填。':
        'Password: 8+ chars with digits, upper/lower case and a symbol; * marks required fields.',
      '请填写职位、公司、行业、国家、省/州': 'Fill in title, company, industry, country, state',
      '注册并登录': 'Sign up and sign in',
      '注册成功，但自动登录失败，请手动登录': 'Signed up, but auto sign-in failed — please sign in manually',
      '验证码发送失败': 'Failed to send the code',
      '已登录：': 'Signed in: ',
      '用于芯片资源查询与新建工程。': 'For chip resource lookup and new projects.',
      '芯片目录需要 McuStudio 账号。请到「设置 → McuStudio 账号」登录或注册，然后重新打开本窗口。':
        'The chip catalog needs a McuStudio account. Sign in via Settings → McuStudio account, then reopen this window.',
      '芯片目录与新建工程需要 McuStudio 账号；登录、注册、找回密码都在这里。':
        'Chip catalog and new projects need a McuStudio account; sign in, sign up or reset the password here.',
      '最小堆大小（十六进制）': 'Min heap size (hex)',
      '最小栈大小（十六进制）': 'Min stack size (hex)',
      '始终开启': 'Always on',
      '启用 ': 'Enable ',
      '创建': 'Create',
      '查询': 'Query',
      '函数名': 'Function',
      '列': 'Column',
      '上一级': 'Up',
      '上一个': 'Previous',
      '下一个': 'Next',
      '（当前）': ' (current)',

      // —— 收尾批次：改成"精确匹配"后暴露出来的短文案 ——
      '读取失败：': 'Read failed: ',
      '进行中…': 'In progress…',
      '启动调试失败': 'Failed to start debugging',
      'SDK 版本': 'SDK version',
      '刷新失败：': 'Refresh failed: ',
      '（继续生成）': ' (continue generation)',
      '处理中…': 'Processing…',
      '（未使用）': ' (unused)',
      '（已锁定）': ' (locked)',
      '写入失败：': 'Write failed: ',
      '读取 ': 'Read ',
      '格式 → ': 'Format → ',
      ' 窗口内统计': ' in-window stats',
      '连接中…': 'Connecting…',
      '取消失败': 'Cancel failed',
      '导出 CSV': 'Export CSV',
      '通道 ': 'Channel ',
      ' 颜色': ' color',
      '读取账号状态…': 'Reading account status…',
      '全部厂商': 'All vendors',
      '全部系列': 'All series',
      '错误：': 'Error: ',
      '✓ 断点 ': '✓ Breakpoint ',
      ' 已删除': ' deleted',
      '局部变量 (': 'Locals (',
      '▶ 重启调试会话 …': '▶ Restart debug session …',
      '启动安装失败': 'Failed to start installation',
      '就绪 ': 'ready ',
      '路径 / 版本': 'Path / Version',
      '✓ 就绪': '✓ Ready',
      '关闭 ': 'Close ',
      ' 已启用': ' enabled',
      ' 已关闭': ' closed',
      '启动编译 job 失败': 'Failed to start build job',
      'SDK 检查失败：': 'SDK check failed: ',
      'SDK 更新失败': 'SDK update failed',
      '），继续生成…': '), continuing generation…',
      'SDK 更新失败：': 'SDK update failed: ',
      '启动 job 失败': 'Failed to start job',
      '启动烧录 job 失败': 'Failed to start flash job',
      '启动中…': 'Starting…',
      '停止中…': 'Stopping…',
      '浏览…': 'Browse…',
      '当前工作区：': 'Current workspace: ',
      '确认启动': 'Start',
      '确认停止': 'Stop',
      '执行中：': 'Running: ',
      'McuStudio 桥未配置': 'McuStudio bridge is not configured',
      '填好下面两项即可启用（保存后会立即热加载，不需要重启 DSH）。':
        'Fill in the two paths below to enable it (saved values are hot-reloaded, no DSH restart).',
      '扩展根目录（可选，填了可自动推导 bridge）': 'Extension root (optional; derives the bridge path)',
      '…/工程.mcustudio（可选）': '…/project.mcustudio (optional)',
      '保存中…': 'Saving…',
      '保存并启用': 'Save and enable',
      '配置文件：': 'Config file: ',
    }

    /**
     * 结构性片段：只用于「动态拼接的 UI 文案」（如 `已用 5 / 共 48 个引脚`、`3 行 × 4 列`）。
     *
     * 这里刻意是**手工挑选的短名单**，而不是把整本词典都拿来做子串替换——
     * 那样会把"数据"（工程名、外设描述、日志、用户输入）里恰好含词典词的内容也翻掉。
     * 固定文案一律走上面的精确匹配。
     */
    const I18N_SUBSTR = [
      [' / 共 ', ' / of '],
      ['已用 ', 'Used '],
      ['（共 ', ' (total '],
      ['共 ', 'of '],
      [' 个引脚', ' pins'],
      [' 个外设', ' peripherals'],
      [' 行 × ', ' rows × '],
      [' 列', ' cols'],
      [' 项', ' items'],
      [' 条', ' rows'],
      [' 个', ' items'],
      ['命中 ', 'hits '],
      [' 节点 · ', ' nodes · '],
      [' 连线', ' links'],
      ['调试台渲染错误：', 'Debug pane render error: '],
      // 客户端拼接前缀：'读取失败：' + Host 错误。Host 文案由 translateHostMessage 换掉，
      // 这里负责把前缀本身换掉（拼接后不再精确匹配）
      ['读取失败：', 'Read failed: '],
      ['刷新失败：', 'Refresh failed: '],
      ['写入失败：', 'Write failed: '],
      ['保存失败：', 'Save failed: '],
      ['加载失败：', 'Load failed: '],
      ['打开失败：', 'Open failed: '],
      ['删除失败：', 'Delete failed: '],
      ['同步失败：', 'Sync failed: '],
      ['编译失败：', 'Build failed: '],
      ['烧录失败：', 'Flash failed: '],
      ['错误：', 'Error: '],
    ].sort((a, b) => b[0].length - a[0].length)

    const I18N_CJK = /[\u4e00-\u9fa5]/
    /** 超长字符串多半是日志/描述块（数据），不翻译，避免性能和误翻问题 */
    const I18N_MAX_LENGTH = 200
    /** 翻译缓存：英文模式下每次创建元素都会调，同一文案只算一次 */
    const I18N_CACHE = new Map()
    const I18N_CACHE_LIMIT = 4000

    /** 翻译一个字符串：精确匹配优先，动态拼接串走结构性片段替换。 */
    function i18nText(text) {
      if (I18N_LOCALE !== 'en') return text
      if (typeof text !== 'string' || text === '') return text
      if (text.length > I18N_MAX_LENGTH) return text
      if (!I18N_CJK.test(text)) return text

      const cached = I18N_CACHE.get(text)
      if (cached !== undefined) return cached

      let out = I18N_DICT[text]
      if (out === undefined) {
        out = text
        for (let i = 0; i < I18N_SUBSTR.length; i += 1) {
          const pair = I18N_SUBSTR[i]
          if (out.indexOf(pair[0]) >= 0) out = out.split(pair[0]).join(pair[1])
        }
      }
      // 缓存别无限涨：到上限直接清空（重新计算成本很低）
      if (I18N_CACHE.size >= I18N_CACHE_LIMIT) I18N_CACHE.clear()
      I18N_CACHE.set(text, out)
      return out
    }

    /** 需要翻译的展示属性 */
    const I18N_ATTRS = new Set(['title', 'placeholder', 'aria-label', 'alt', 'label'])

    /**
     * Host 侧错误文案的英文映射（Host 只返回中文，英文界面在 fetch/post 这一层换掉）。
     * 先精确匹配，再用「前缀规则」处理带动态细节的（路径、平台名、动作名）。
     */
    const HOST_MSG_EN = {
      'Content-Type 必须是 application/json': 'Content-Type must be application/json',
      'library_copy 取值必须是 all/required/reference': 'library_copy must be all / required / reference',
      'target 仅支持 cmake / pyocd': 'target must be cmake or pyocd',
      '不是 .mcustudio 工程文件': 'Not a .mcustudio project file',
      '不是合法 JSON': 'Invalid JSON',
      '当前没有打开工程': 'No project is open',
      '非法 rowKey': 'Invalid rowKey',
      '非法 tablePath': 'Invalid tablePath',
      '非法符号名': 'Invalid symbol name',
      '该路径只读': 'This path is read-only',
      '该路径只接受 GET': 'This endpoint only accepts GET',
      '该路径只接受 GET / POST': 'This endpoint only accepts GET/POST',
      '该路径只接受 POST': 'This endpoint only accepts POST',
      '工程 JSON 过大（>8MB）': 'Project JSON is too large (>8 MB)',
      '工程 JSON 缺少 name/chip 字段': 'Project JSON is missing name/chip',
      '工程数据缺少 data.value': 'Project data has no data.value',
      '仅支持 GET / POST': 'Only GET/POST are supported',
      '路径不在工程目录内': 'Path is outside the project folder',
      '请填写 bridgeModule，或填写 extensionRoot（其下应有 dist/mcstudio-bridge.cjs）':
        'Fill in bridgeModule, or extensionRoot (which must contain dist/mcstudio-bridge.cjs)',
      '缺少 id 参数': 'Missing id',
      '缺少 name 参数': 'Missing name',
      '缺少 pin 或 peripheral 参数': 'Missing pin or peripheral',
      '缺少或错误的 x-mcustudio-token': 'Missing or wrong x-mcustudio-token',
      '确认令牌无效或已过期：请回到面板重新点击按钮并在弹窗里确认':
        'Confirmation token is invalid or expired — click the button again and confirm the dialog',
      '需要 cell 与 value': 'cell and value are required',
      '需要 dir': 'dir is required',
      '需要 dir / name / chipId': 'dir / name / chipId are required',
      '需要 dir 与 file': 'dir and file are required',
      '需要 email / password / code': 'email / password / code are required',
      '需要 email / type': 'email / type are required',
      '需要 file': 'file is required',
      '需要 name（C 表达式）': 'name (a C expression) is required',
      '需要 parentCode': 'parentCode is required',
      '需要 path': 'path is required',
      '需要 path 与 value': 'path and value are required',
      '需要 peripheral 与 enable(boolean)': 'peripheral and enable(boolean) are required',
      '需要 pin 与 af': 'pin and af are required',
      '需要 pin 与 mode': 'pin and mode are required',
      '需要 port': 'port is required',
      '需要 text（工程 JSON）': 'text (project JSON) is required',
      '需要 username / password': 'username / password are required',
      '需要 vendor': 'vendor is required',
      '需要 vendor 与 serial': 'vendor and serial are required',
      '需要 vendor/serial/firmversion': 'vendor / serial / firmversion are required',
      '只允许保存源码文件': 'Only source files can be saved',
      'bridgeModule 需要指向 .cjs / .js 文件': 'bridgeModule must point to a .cjs / .js file',
    }

    /** 带动态细节的前缀规则（长的在前，避免 "文件不存在：" 抢先命中 "工程文件不存在："） */
    const HOST_MSG_PREFIX_EN = [
      ['找不到工程文件：', 'Project file not found: '],
      ['工程文件不存在：', 'Project file not found: '],
      ['找不到桥文件：', 'Bridge file not found: '],
      ['桥文件加载失败：', 'Failed to load the bridge: '],
      ['目录不存在：', 'Folder not found: '],
      ['文件不存在：', 'File not found: '],
      ['无法读取目录：', 'Cannot read folder: '],
      ['不支持的平台：', 'Unsupported platform: '],
      ['不支持的异步 job：', 'Unsupported async job: '],
      ['未知硬件动作 ', 'Unknown hardware action '],
      ['未知动作 ', 'Unknown action '],
      ['未知路径 ', 'Unknown route '],
      ['不是合法大小：', 'Invalid size: '],
    ].sort((a, b) => b[0].length - a[0].length)

    /** 带动态细节的正则规则：先于前缀规则匹配，能连带去掉中文括注 */
    const HOST_MSG_REGEX_EN = [
      [/^未知动作 (.+?)（[^）]*）$/, 'Unknown action $1'],
      [/^未知路径 (.+?)（[^）]*）$/, 'Unknown route $1'],
      [/^未知硬件动作 (.+?)（[^）]*）$/, 'Unknown hardware action $1'],
      [/^不是合法大小：(.+)$/, 'Invalid size: $1'],
    ]

    /**
     * 把 Host 返回的中文错误文案换成英文（不匹配就原样返回）。
     * 只处理错误消息，不碰数据/日志。
     */
    function translateHostMessage(text) {
      if (I18N_LOCALE !== 'en') return text
      if (typeof text !== 'string' || text === '') return text
      if (!I18N_CJK.test(text)) return text
      const exact = HOST_MSG_EN[text]
      if (exact !== undefined) return exact
      for (const [pattern, replacement] of HOST_MSG_REGEX_EN) {
        if (pattern.test(text)) return text.replace(pattern, replacement)
      }
      for (const [from, to] of HOST_MSG_PREFIX_EN) {
        if (text.indexOf(from) === 0) return to + text.slice(from.length)
      }
      return text
    }

    /**
     * 元素创建即翻译：h() 的唯一实现入口都会走到这里。
     * - 文本 children（含数组、含拼接串）走 i18nText
     * - 展示属性（title/placeholder/aria-label…）走 i18nText
     * - 中文模式下原样返回，零开销
     * @param {Function} createElement React.createElement
     * @param {Array} args h() 的原始参数
     * @returns {*} React 元素
     */
    function i18nCreateElement(createElement, args) {
      if (I18N_LOCALE !== 'en') return createElement(...args)
      const type = args[0]
      const props = args[1]
      const children = args.length > 2 ? args.slice(2) : []
      let nextProps = props
      if (props && typeof props === 'object' && !Array.isArray(props)) {
        let changed = false
        nextProps = {}
        for (const key of Object.keys(props)) {
          const value = props[key]
          if (typeof value === 'string' && I18N_ATTRS.has(key)) {
            const translated = i18nText(value)
            nextProps[key] = translated
            if (translated !== value) changed = true
            continue
          }
          nextProps[key] = value
        }
        if (props.children !== undefined) {
          const mapped = i18nChild(props.children)
          if (mapped !== props.children) changed = true
          nextProps.children = mapped
        }
        if (!changed) nextProps = props
      }
      const nextChildren = children.length > 0 ? children.map(i18nChild) : children
      return createElement(type, nextProps, ...nextChildren)
    }

    /** 递归翻译 children（字符串、数组）；元素原样返回（它的 children 会由它自己的 h() 处理） */
    function i18nChild(child) {
      if (typeof child === 'string') return i18nText(child)
      if (Array.isArray(child)) {
        let changed = false
        const next = child.map((item) => {
          const mapped = i18nChild(item)
          if (mapped !== item) changed = true
          return mapped
        })
        return changed ? next : child
      }
      return child
    }

    /**
     * 递归翻译 React 元素树：文本子节点 + 展示属性。
     * 没变时返回原节点，避免多余渲染。
     * @param {*} node React 节点
     * @returns {*} 翻译后的节点
     */
    function i18nLocalize(node) {
      if (I18N_LOCALE !== 'en') return node
      if (node === null || node === undefined || typeof node === 'boolean') return node
      if (typeof node === 'string') return i18nText(node)
      if (typeof node === 'number') return node
      if (Array.isArray(node)) {
        let changed = false
        const next = node.map((child) => {
          const mapped = i18nLocalize(child)
          if (mapped !== child) changed = true
          return mapped
        })
        return changed ? next : node
      }
      if (typeof node === 'object' && node.props && typeof node.type !== 'undefined') {
        const props = node.props
        const nextProps = {}
        let changed = false
        for (const key of Object.keys(props)) {
          if (key === 'children') continue
          const value = props[key]
          if (typeof value === 'string' && I18N_ATTRS.has(key)) {
            const translated = i18nText(value)
            nextProps[key] = translated
            if (translated !== value) changed = true
            continue
          }
          nextProps[key] = value
        }
        const children = i18nLocalize(props.children)
        if (children !== props.children) changed = true
        nextProps.children = children
        return changed ? React.cloneElement(node, nextProps) : node
      }
      return node
    }
// @part 02-tokens.js — 由 build-client.mjs 拼接；改这里，不要手改 client.js

    const TOKENS = [
      ['--dsw-alias-bg-base', 'bg-base'],
      ['--dsw-alias-bg-layer-1', 'bg-layer-1'],
      ['--dsw-alias-bg-layer-2', 'bg-layer-2'],
      ['--dsw-alias-bg-overlay', 'bg-overlay'],
      ['--dsw-alias-border-l1', 'border-l1'],
      ['--dsw-alias-border-l2', 'border-l2'],
      ['--dsw-alias-brand-primary', 'brand'],
      ['--dsw-alias-label-primary', 'label-1'],
      ['--dsw-alias-label-secondary', 'label-2'],
      ['--dsw-alias-state-error-primary', 'error'],
      ['--dsw-alias-state-warn-primary', 'warn'],
      ['--dsw-alias-state-success-primary', 'ok'],
      ['--dsw-alias-state-idle-primary', 'idle'],
      ['--dsw-specific-sidebar-fill', 'sidebar-fill']
    ]

// @part 03-css.js — 由 build-client.mjs 拼接；改这里，不要手改 client.js
    const CSS = `
.mcustudio-gui { display:flex; flex-direction:column; height:100%; min-height:0; overflow:hidden;
  background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); font-size:12px; line-height:1.5; }
.mcustudio-gui .ms-bar { flex:0 0 auto; display:flex; align-items:center; flex-wrap:wrap; gap:6px 8px; min-height:48px; padding:4px 12px;
  border-bottom:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-dot { width:7px; height:7px; border-radius:50%; background:var(--dsw-alias-state-idle-primary); flex:0 0 auto; }
.mcustudio-gui .ms-dot[data-ok='1'] { background:var(--dsw-alias-state-success-primary); }
.mcustudio-gui .ms-dot[data-bad='1'] { background:var(--dsw-alias-state-error-primary); }
.mcustudio-gui .ms-title { font-weight:600; }
.mcustudio-gui .ms-chip-name { color: var(--dsw-alias-label-primary); font-weight:600; }
.mcustudio-gui .ms-chip { padding:0 7px; border-radius:3px; font-size:11px;
  background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-badge { margin-left:auto; padding:1px 7px; border-radius:999px; font-size:11px;
  border:1px solid var(--dsw-alias-border-l2); color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-tabs { flex:0 0 auto; display:flex; gap:4px; padding:6px 12px; border-bottom:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-tab { border:1px solid transparent; background:transparent; color:var(--dsw-alias-label-secondary);
  font:inherit; padding:3px 10px; border-radius:6px; cursor:pointer; }
.mcustudio-gui .ms-tab:hover { background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-tab[data-active='1'] { background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary);
  border-color:var(--dsw-alias-border-l2); }
.mcustudio-gui .ms-notice { flex:0 0 auto; padding:4px 12px; font-size:11px; border-bottom:1px solid var(--dsw-alias-border-l1);
  color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-notice[data-kind='ok'] { color:var(--dsw-alias-state-success-primary); }
.mcustudio-gui .ms-notice[data-kind='bad'] { color:var(--dsw-alias-state-error-primary); }
.mcustudio-gui .ms-body { flex:1; min-height:0; overflow:auto; padding:12px; }
.mcustudio-gui .ms-note { color:var(--dsw-alias-label-secondary); margin:0 0 12px; }
.mcustudio-gui .ms-group { border:1px solid var(--dsw-alias-border-l1); border-radius:8px;
  background:var(--dsw-alias-bg-layer-1); margin:0 0 10px; overflow:hidden; }
.mcustudio-gui .ms-group > header { display:flex; align-items:center; gap:8px; padding:8px 12px;
  border-bottom:1px solid var(--dsw-alias-border-l1); font-weight:600; }
.mcustudio-gui .ms-count { margin-left:auto; font-weight:400; color:var(--dsw-alias-label-secondary); font-size:11px; }
.mcustudio-gui .ms-items { display:flex; flex-wrap:wrap; gap:6px; padding:10px 12px; }
.mcustudio-gui .ms-item { display:inline-flex; align-items:center; gap:5px; padding:2px 8px; border-radius:6px;
  border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-item[data-on='1'] { border-color:var(--dsw-alias-state-success-primary); color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-item i { width:5px; height:5px; border-radius:50%; background:var(--dsw-alias-state-idle-primary); }
.mcustudio-gui .ms-item[data-on='1'] i { background:var(--dsw-alias-state-success-primary); }
.mcustudio-gui table { width:100%; border-collapse:collapse; font-size:12px; }
.mcustudio-gui th, .mcustudio-gui td { text-align:left; padding:5px 10px; border-bottom:1px solid var(--dsw-alias-border-l1); vertical-align:middle; }
.mcustudio-gui th { color:var(--dsw-alias-label-secondary); font-weight:500; position:sticky; top:0; background:var(--dsw-alias-bg-base); }
.mcustudio-gui tr:hover td { background:var(--dsw-alias-bg-layer-1); }
.mcustudio-gui code { font-family:ui-monospace, SFMono-Regular, Consolas, monospace; font-size:11px; }
.mcustudio-gui select { font:inherit; color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-1);
  border:1px solid var(--dsw-alias-border-l2); border-radius:6px; padding:2px 6px; max-width:320px; }
.mcustudio-gui .ms-input {
  font:inherit; font-size:11px; box-sizing:border-box; width:auto; min-width:120px; max-width:220px;
  color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-1);
  border:1px solid var(--dsw-alias-border-l2); border-radius:6px; padding:2px 6px;
}
.mcustudio-gui .ms-input:focus { outline:none; border-color:var(--dsw-alias-brand-primary); }
.mcustudio-gui .ms-check { display:inline-flex; align-items:center; gap:6px; cursor:pointer; }
.mcustudio-gui .ms-check input { accent-color:var(--dsw-alias-brand-primary); width:14px; height:14px; margin:0; }
.mcustudio-gui .ms-check span { color:var(--dsw-alias-label-secondary); font-size:11px; }
.mcustudio-gui .ms-swatches { display:grid; grid-template-columns:repeat(auto-fill,minmax(132px,1fr)); gap:8px; }
.mcustudio-gui .ms-swatch { display:flex; align-items:center; gap:8px; min-width:0; }
.mcustudio-gui .ms-swatch i { width:18px; height:18px; border-radius:4px; flex:0 0 auto;
  border:1px solid var(--dsw-alias-border-l1); background:var(--ms-color); }
.mcustudio-gui .ms-swatch span { color:var(--dsw-alias-label-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mcustudio-gui .ms-state { padding:24px; text-align:center; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-state[data-bad='1'] { color:var(--dsw-alias-state-error-primary); }
.mcustudio-gui .ms-btn { margin-top:8px; border:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-layer-1);
  color:var(--dsw-alias-label-primary); font:inherit; padding:3px 12px; border-radius:6px; cursor:pointer; }
.mcustudio-gui .ms-foot { flex:0 0 auto; padding:6px 12px; border-top:1px solid var(--dsw-alias-border-l1);
  color:var(--dsw-alias-label-secondary); font-size:11px; display:flex; gap:8px; }
.mcustudio-gui .ms-foot code { color:var(--dsw-alias-label-secondary); }
/* ---- 引脚矩阵：flex 三段式（上排 / 左右+芯片体 / 下排），不会互相覆盖 ---- */
.mcustudio-gui .ms-qfp { display:inline-flex; flex-direction:column; align-items:center; gap:8px; }
.mcustudio-gui .ms-qrow { display:flex; align-items:stretch; gap:10px; }
.mcustudio-gui .ms-edge { display:flex; }
.mcustudio-gui .ms-edge-l, .mcustudio-gui .ms-edge-r {
  flex-direction:column; justify-content:space-between; width:160px; height:360px;
}
.mcustudio-gui .ms-edge-l { align-items:flex-end; }
.mcustudio-gui .ms-edge-r { align-items:flex-start; }
.mcustudio-gui .ms-edge-t, .mcustudio-gui .ms-edge-b {
  flex-direction:row; justify-content:space-between; width:360px;
}
.mcustudio-gui .ms-edge-t { align-items:flex-end; }
.mcustudio-gui .ms-edge-b { align-items:flex-start; }
.mcustudio-gui .ms-body {
  flex:0 0 360px; width:360px; height:360px;
  position:relative;
  border:1px solid var(--dsw-alias-border-l2);
  border-radius:8px;
  background:var(--dsw-alias-bg-layer-1);
  display:flex; flex-direction:column; align-items:center; justify-content:center; gap:5px;
}
.mcustudio-gui .ms-brand { font-size:21px; font-weight:600; letter-spacing:0.6px; }
.mcustudio-gui .ms-pin1 {
  position:absolute; left:10px; top:10px; width:8px; height:8px; border-radius:50%;
  background:var(--dsw-alias-brand-primary);
}
.mcustudio-gui .ms-zoombar {
  display:flex; align-items:center; gap:4px; justify-content:center;
}
.mcustudio-gui .ms-zoombar button {
  border:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-layer-1);
  color:var(--dsw-alias-label-secondary); font:inherit; font-size:11px;
  min-width:26px; height:22px; border-radius:5px; cursor:pointer; padding:0 7px;
}
.mcustudio-gui .ms-zoombar button:hover { color:var(--dsw-alias-label-primary); border-color:var(--dsw-alias-brand-primary); }
.mcustudio-gui .ms-zoombar .ms-pct {
  min-width:48px; text-align:center; font-size:11px; color:var(--dsw-alias-label-secondary);
  font-variant-numeric:tabular-nums;
}
.mcustudio-gui .ms-cname { font-size:13px; font-weight:600; }
.mcustudio-gui .ms-cpkg { font-size:11px; color:var(--dsw-alias-label-secondary); }

/* 一个引脚 = 引脚片 +（可选的）AF 小片 */
.mcustudio-gui .ms-pin { display:flex; gap:3px; align-items:center; }
.mcustudio-gui .ms-pin-t, .mcustudio-gui .ms-pin-b { flex-direction:column; }

/* 引脚片：矩形、圆角、描边；脚号靠芯片一侧 */
.mcustudio-gui .ms-afs { display: flex; flex-direction: column; gap: 2px; align-items: flex-start; }
.mcustudio-gui .ms-lock { font-size: 10px; opacity: 0.75; }
.mcustudio-gui .ms-af-mark { width: 12px; text-align: center; flex: 0 0 12px; color: var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-af-mark-share { color: #4a9eff; }
.mcustudio-gui .ms-pl {
  display:inline-flex; align-items:center; justify-content:space-between; gap:8px;
  box-sizing:border-box;
  min-width:72px; height:22px; padding:0 7px;
  border:1px solid var(--dsw-alias-border-l2); border-radius:5px;
  background:var(--dsw-alias-bg-layer-1);
  font:inherit; font-size:11px; line-height:1;
  color:var(--dsw-alias-label-secondary); cursor:pointer; white-space:nowrap;
}
.mcustudio-gui .ms-pl:hover { border-color:var(--dsw-alias-brand-primary); color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-pl[data-used='1'] {
  border-color:var(--dsw-alias-state-success-primary); color:var(--dsw-alias-label-primary);
}
.mcustudio-gui .ms-pl[data-on='1'] { box-shadow:0 0 0 1px var(--dsw-alias-brand-primary) inset; }
.mcustudio-gui .ms-pl .n { opacity:0.55; font-variant-numeric:tabular-nums; font-size:10px; }
.mcustudio-gui .ms-pl .nm { font-weight:500; }
.mcustudio-gui .ms-pl[data-used='1'] .nm { color:var(--dsw-alias-state-success-primary); }

/* 上/下两边：引脚片竖起来 */
.mcustudio-gui .ms-edge-t .ms-pl, .mcustudio-gui .ms-edge-b .ms-pl {
  writing-mode:vertical-rl; width:22px; min-width:0; height:72px; padding:7px 0;
}
.mcustudio-gui .ms-edge-t .ms-pl { transform:rotate(180deg); }
/* 上下两排的 AF 小片也竖排，否则横排会把列撑宽、把引脚片挤变形 */
.mcustudio-gui .ms-edge-t .ms-af, .mcustudio-gui .ms-edge-b .ms-af {
  writing-mode:vertical-rl;
  padding:5px 3px; font-size:9px;
  max-width:22px; max-height:none; height:auto;
  overflow:visible; text-overflow:clip; white-space:nowrap;
}
.mcustudio-gui .ms-edge-t .ms-pin, .mcustudio-gui .ms-edge-b .ms-pin {
  width:22px; align-items:center;
}

/* 已分配的 AF：独立小片，和引脚片并排/上下 */
/* 已分配的 AF：中性小片（参考扩展的深色 chip，不用绿框抢戏） */
.mcustudio-gui .ms-af {
  display:inline-flex; align-items:center; justify-content:center;
  box-sizing:border-box;
  border:1px solid var(--dsw-alias-border-l1); border-radius:5px;
  color:var(--dsw-alias-label-secondary);
  background:var(--dsw-alias-bg-layer-2);
  font-size:9px; line-height:1; padding:3px 5px; white-space:nowrap;
  max-width:78px; overflow:hidden; text-overflow:ellipsis;
}
/* ---- 三栏工作台：外设树 / 配置 / 伴随栏 ---- */
.mcustudio-gui .ms-main { flex:1; min-height:0; display:flex; align-items:stretch; }
/* 外设树外层：宽度可拖拽（未拖过时用默认 210px） */
.mcustudio-gui .ms-treewrap { flex:0 0 210px; min-width:0; display:flex; overflow:hidden; }
.mcustudio-gui .ms-treewrap > .ms-tree { flex:1 1 auto; width:auto; min-width:0; }
/* 外设树与配置之间的拖拽条 */
.mcustudio-gui .ms-split-tree { flex:0 0 5px; border-left:none; border-right:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-split-tree:hover { background:color-mix(in srgb, var(--dsw-alias-label-primary) 14%, transparent); }
/* 顶栏「更多」菜单 */
.mcustudio-gui .ms-more { position:relative; display:inline-flex; }
.mcustudio-gui .ms-btn-more { min-width:34px; padding-left:10px; padding-right:10px; font-size:15px; line-height:1; letter-spacing:1px; }
.mcustudio-gui .ms-btn-more.ms-dotflag::after { content:''; position:absolute; top:3px; right:3px; width:5px; height:5px; border-radius:50%; background:var(--dsw-alias-state-warn-primary, #d29922); }
.mcustudio-gui .ms-more-panel { position:absolute; left:0; top:calc(100% + 4px); min-width:150px; padding:4px; z-index:60; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; background:var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-1)); box-shadow:0 10px 28px rgba(0,0,0,.38); }
.mcustudio-gui .ms-more-item { display:block; width:100%; text-align:left; appearance:none; border:none; background:transparent; color:var(--dsw-alias-label-primary); font:inherit; font-size:12px; padding:6px 8px; border-radius:6px; cursor:pointer; }
.mcustudio-gui .ms-more-item:hover { background:var(--dsw-alias-bg-layer-2, rgba(255,255,255,.06)); }
.mcustudio-gui .ms-more-danger { color:var(--dsw-alias-state-error-primary, #e5534b); }
.mcustudio-gui .ms-tree {
  flex:0 0 210px; min-width:0; overflow:auto; padding:8px;
  border-right:1px solid var(--dsw-alias-border-l1);
}
.mcustudio-gui .ms-search {
  width:100%; box-sizing:border-box; margin:0 0 8px;
  background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary);
  border:1px solid var(--dsw-alias-border-l1); border-radius:6px;
  font:inherit; font-size:11px; padding:4px 8px;
}
.mcustudio-gui .ms-tgroup { margin-bottom:6px; }
/* 外设树工具行：搜索框 + 展开/折叠全部 */
.mcustudio-gui .ms-tree-tools { display:flex; align-items:center; gap:4px; margin:0 0 8px; }
.mcustudio-gui .ms-tree-tools .ms-search { flex:1 1 auto; min-width:0; width:auto; margin:0; }
.mcustudio-gui .ms-tree-tool { flex:0 0 auto; display:inline-flex; align-items:center; justify-content:center; appearance:none; border:1px solid var(--dsw-alias-border-l1); border-radius:6px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-secondary); font-family:inherit; line-height:1; padding:4px 5px; cursor:pointer; }
.mcustudio-gui .ms-tree-tool:hover { color:var(--dsw-alias-label-primary); border-color:var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-layer-2); }
.mcustudio-gui .ms-thead {
  display:flex; align-items:center; gap:6px; width:100%;
  border:none; background:transparent; color:var(--dsw-alias-label-secondary);
  font:inherit; font-size:11px; font-weight:600; text-align:left;
  padding:3px 4px; border-radius:5px; cursor:pointer;
}
.mcustudio-gui .ms-thead:hover { background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-titems { display:flex; flex-direction:column; gap:1px; padding-left:10px; }
.mcustudio-gui .ms-titem {
  display:flex; align-items:center; gap:6px; width:100%;
  border:none; background:transparent; color:var(--dsw-alias-label-secondary);
  font:inherit; font-size:11px; text-align:left;
  padding:3px 6px; border-radius:5px; cursor:pointer;
}
.mcustudio-gui .ms-titem:hover { background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-titem[data-on='1'] {
  background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); font-weight:500;
}
.mcustudio-gui .ms-titem i { width:5px; height:5px; border-radius:50%; background:var(--dsw-alias-state-idle-primary); flex:0 0 auto; }
.mcustudio-gui .ms-titem i[data-on='1'] { background:var(--dsw-alias-state-success-primary); }
.mcustudio-gui .ms-config { flex:1; min-width:0; display:flex; flex-direction:column; min-height:0; overflow:hidden; padding:10px 12px; }
.mcustudio-gui .ms-csearch { flex:0 0 auto; display:flex; align-items:center; gap:6px; margin:0 0 8px; flex-wrap:wrap; }
.mcustudio-gui .ms-csearch .ms-search { width:180px; margin:0; }
.mcustudio-gui .ms-iptabs { display:flex; gap:2px; margin:0 0 8px; flex-wrap:wrap; border-bottom:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-cscroll { flex:1; min-height:0; overflow-y:auto; overflow-x:hidden; }
.mcustudio-gui .ms-hit {
  background:color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, transparent);
  color:inherit; border-radius:2px; padding:0 1px;
}
.mcustudio-gui .ms-node[data-active='1'] { background:var(--dsw-alias-bg-layer-2); border-radius:4px; }
.mcustudio-gui .ms-desc {
  flex:0 0 auto; margin-top:6px; padding-top:6px; font-size:11px; min-width:0; overflow:hidden;
  border-top:1px solid var(--dsw-alias-border-l1);
}
.mcustudio-gui .ms-desc-label { font-weight:600; }
.mcustudio-gui .ms-desc-path { color:var(--dsw-alias-label-secondary); font-family:ui-monospace, Consolas, monospace; font-size:10px; }
.mcustudio-gui .ms-desc-tips { color:var(--dsw-alias-label-secondary); margin-top:2px; }
.mcustudio-gui .ms-desc-warn { color:var(--dsw-alias-state-warn-primary); margin-top:2px; }
.mcustudio-gui .ms-chead { display:flex; align-items:center; gap:8px; margin:0 0 10px; flex-wrap:wrap; min-width:0; }
.mcustudio-gui .ms-ctitle { font-size:13px; font-weight:600; }
.mcustudio-gui .ms-cgroup { margin:0 0 12px; min-width:0; }
/* 可折叠节点（对齐扩展的分组行 ▾ 基本参数 / ▾ 高级参数） */
.mcustudio-gui .ms-sec {
  display:flex; align-items:center; gap:6px; width:100%;
  border:none; background:transparent; color:var(--dsw-alias-label-secondary);
  font:inherit; font-size:11px; font-weight:600; text-align:left;
  padding:5px 2px; cursor:pointer;
  border-bottom:1px solid var(--dsw-alias-border-l1);
}
.mcustudio-gui .ms-sec:hover { color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-caret { width:10px; flex:0 0 auto; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-caret + span { flex:1; }
/* 模式卡片：页签上方，样式比普通分组更醒目一点 */
.mcustudio-gui .ms-modecard {
  border:1px solid var(--dsw-alias-border-l2); border-radius:8px;
  background:var(--dsw-alias-bg-layer-1); padding:2px 10px 6px; margin-bottom:10px;
  min-width:0; overflow:hidden;
}
.mcustudio-gui .ms-modecard table { width:100%; }
.mcustudio-gui .ms-modecard > header { border-bottom:1px solid var(--dsw-alias-border-l1); padding:6px 0; }
.mcustudio-gui .ms-modecard td { padding:4px 0; }
/* ---- 配置节点行（递归渲染）：label | 控件 | 提示/告警/错误 ---- */
.mcustudio-gui .ms-node {
  display:grid; grid-template-columns:minmax(0, 46%) minmax(0, 1fr);
  gap:4px 10px; align-items:center; padding:3px 0; min-width:0;
}
.mcustudio-gui .ms-node + .ms-node { border-top:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-node[data-disabled='1'] { opacity:0.55; }
.mcustudio-gui .ms-node[data-bad='1'] select,
.mcustudio-gui .ms-node[data-bad='1'] .ms-input { border-color:var(--dsw-alias-state-error-primary); }
.mcustudio-gui .ms-nlabel { color:var(--dsw-alias-label-secondary); font-size:11px; overflow:hidden; text-overflow:ellipsis; }
.mcustudio-gui .ms-nval { min-width:0; overflow:hidden; }
.mcustudio-gui .ms-nval > select,
.mcustudio-gui .ms-nval > .ms-input,
.mcustudio-gui .ms-nval > .ms-fmtwrap { max-width:100%; box-sizing:border-box; }
.mcustudio-gui .ms-fmtwrap { max-width:100%; }
.mcustudio-gui .ms-fmtwrap .ms-input { min-width:0; flex:1 1 auto; }
.mcustudio-gui .ms-readonly { color:var(--dsw-alias-label-primary); font-size:11px; }
.mcustudio-gui .ms-fmtwrap { display:inline-flex; align-items:center; gap:4px; }
.mcustudio-gui .ms-fmt {
  font:inherit; font-size:10px; padding:1px 2px; width:60px;
  color:var(--dsw-alias-label-secondary); background:var(--dsw-alias-bg-layer-2);
  border:1px solid var(--dsw-alias-border-l1); border-radius:5px;
}
.mcustudio-gui .ms-nwarn { grid-column:2; color:var(--dsw-alias-state-warn-primary); font-size:10px; }
.mcustudio-gui .ms-nerr { grid-column:2; color:var(--dsw-alias-state-error-primary); font-size:10px; }
.mcustudio-gui .ms-enable {
  display:inline-flex; align-items:center; gap:6px; margin-left:auto;
  font-size:11px; color:var(--dsw-alias-label-secondary); cursor:pointer;
}
.mcustudio-gui .ms-enable input { accent-color:var(--dsw-alias-brand-primary); width:14px; height:14px; margin:0; }
.mcustudio-gui .ms-cnode { margin:0 0 6px; }
.mcustudio-gui .ms-cnode[data-depth='3'] > .ms-sec,
.mcustudio-gui .ms-cnode[data-depth='4'] > .ms-sec { font-weight:400; opacity:0.85; }
.mcustudio-gui .ms-cbody-inner {
  padding:4px 0 0 14px; margin-left:2px;
  border-left:1px solid var(--dsw-alias-border-l1);
}
.mcustudio-gui .ms-ctitle { flex:1; }
.mcustudio-gui .ms-modebody { padding-top:2px; }
/* ---- table / table-expanded 容器 ---- */
.mcustudio-gui .ms-tablecard {
  border:1px solid var(--dsw-alias-border-l1); border-radius:8px;
  background:var(--dsw-alias-bg-layer-1); margin:0 0 10px; overflow:hidden;
}
.mcustudio-gui .ms-tablecard > header {
  display:flex; align-items:center; gap:8px; padding:6px 12px;
  border-bottom:1px solid var(--dsw-alias-border-l1); font-weight:600; font-size:11px;
}
.mcustudio-gui .ms-tblwrap { overflow:auto; max-height:320px; }
.mcustudio-gui .ms-tbl { width:100%; border-collapse:collapse; font-size:11px; }
.mcustudio-gui .ms-tbl th {
  text-align:left; font-weight:500; color:var(--dsw-alias-label-secondary);
  padding:4px 10px; border-bottom:1px solid var(--dsw-alias-border-l1); white-space:nowrap;
  position:sticky; top:0; background:var(--dsw-alias-bg-base);
}
.mcustudio-gui .ms-tbl td {
  padding:2px 10px; border-bottom:1px solid var(--dsw-alias-border-l1); vertical-align:middle;
}
.mcustudio-gui .ms-tbl tr:hover td { background:var(--dsw-alias-bg-layer-2); }
.mcustudio-gui .ms-tbl select, .mcustudio-gui .ms-tbl .ms-input { min-width:90px; max-width:180px; }
.mcustudio-gui .ms-tbl .ms-input { width:100%; }
/* 行删除按钮（表格每行末尾） */
.mcustudio-gui .ms-rowdel-cell { text-align:center; width:34px; }
.mcustudio-gui .ms-rowdel {
  border:1px solid var(--dsw-alias-border-l1); background:transparent; color:var(--dsw-alias-label-secondary);
  border-radius:4px; width:20px; height:20px; line-height:1; cursor:pointer; font-size:13px; padding:0;
}
.mcustudio-gui .ms-rowdel:hover:not(:disabled) {
  color:var(--dsw-alias-state-error-primary); border-color:var(--dsw-alias-state-error-primary);
}
.mcustudio-gui .ms-rowdel:disabled { opacity:.5; cursor:default; }
/* 配置区顶部页签：Parameter / GPIO / NVIC / DMA */
.mcustudio-gui .ms-ctabs {
  display:flex; gap:2px; margin:2px 0 12px; border-bottom:1px solid var(--dsw-alias-border-l1);
  /* 单行横向滚动：页签多时不再折成好几行 */
  flex-wrap:nowrap; min-width:0; overflow-x:auto; overflow-y:hidden;
  scrollbar-width:thin;
}
.mcustudio-gui .ms-ctabs::-webkit-scrollbar { height:4px; }
.mcustudio-gui .ms-ctabs::-webkit-scrollbar-thumb { background:var(--dsw-alias-border-l2); border-radius:2px; }
.mcustudio-gui .ms-ctabs > .ms-ctab { flex:0 0 auto; white-space:nowrap; }
.mcustudio-gui .ms-ctab {
  display:flex; align-items:center; gap:5px;
  border:none; background:transparent; color:var(--dsw-alias-label-secondary);
  font:inherit; font-size:12px; padding:5px 10px; cursor:pointer;
  border-bottom:2px solid transparent; margin-bottom:-1px;
}
.mcustudio-gui .ms-ctab:hover { color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-ctab[data-active='1'] {
  color:var(--dsw-alias-label-primary); border-bottom-color:var(--dsw-alias-brand-primary); font-weight:500;
}
.mcustudio-gui .ms-ctab:disabled { opacity:0.4; cursor:default; }
.mcustudio-gui .ms-ccount {
  font-size:10px; padding:0 5px; border-radius:999px;
  background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-secondary);
}
.mcustudio-gui .ms-cgroup > header {
  display:flex; align-items:center; gap:8px;
  font-size:11px; font-weight:600; color:var(--dsw-alias-label-secondary);
  padding:4px 0; border-bottom:1px solid var(--dsw-alias-border-l1);
}
.mcustudio-gui .ms-flabel { color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-companion {
  flex:0 0 42%; min-width:240px; display:flex; flex-direction:column; min-height:0;
  border-left:1px solid var(--dsw-alias-border-l1);
}
.mcustudio-gui .ms-cbar {
  flex:0 0 auto; display:flex; align-items:center; gap:4px;
  padding:6px 8px; border-bottom:1px solid var(--dsw-alias-border-l1);
}
.mcustudio-gui .ms-cbody { flex:1; min-height:0; overflow:hidden; padding:8px; }
/* 引脚页：头部固定 / 画布滚动 / 底部条固定 */
.mcustudio-gui .ms-pins { display:flex; min-width:0; flex-direction:column; height:100%; min-height:0; }
.mcustudio-gui .ms-pins-body {
  flex:1; min-height:0; overflow:hidden;
  display:flex; align-items:center; justify-content:center;
  cursor:grab; touch-action:none;
}

.mcustudio-gui .ms-ctablebar { display:flex; align-items:center; gap:12px; margin:4px 0 8px; }
.mcustudio-gui .ms-ctableswitch { display:flex; align-items:center; gap:6px; font-size:11px; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-kdot { width:6px; height:6px; border-radius:50%; display:inline-block; flex:0 0 6px; background:var(--dsw-alias-border-l2); }
.mcustudio-gui .ms-kdot-select { background:#4a7ed8; }
.mcustudio-gui .ms-kdot-text { background:#3fb950; }
.mcustudio-gui .ms-kdot-readonly { background:#4db6ac; }
.mcustudio-gui .ms-kdot-disabled { background:#d17a7a; }
.mcustudio-gui .ms-legend { display:flex; align-items:center; gap:6px; font-size:11px; color:var(--dsw-alias-label-secondary); margin-left:auto; }
.mcustudio-gui .ms-legend .ms-kdot { margin-right:-2px; }
.mcustudio-gui .ms-cnameline { display:flex; align-items:center; gap:6px; }
.mcustudio-gui .ms-ctable tr[data-kind='select'] .ms-clabel,
.mcustudio-gui .ms-ctable tr[data-kind='mux'] .ms-clabel { color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-ctable tr[data-kind='text'] .ms-clabel { color:#3fb950; }
.mcustudio-gui .ms-ctable tr[data-kind='select'] .ms-kdot,
.mcustudio-gui .ms-ctable tr[data-kind='mux'] .ms-kdot { background:#4a7ed8; }
.mcustudio-gui .ms-ctable tr[data-kind='text'] .ms-kdot { background:#3fb950; }
.mcustudio-gui .ms-ctable tr[data-kind='readonly'] .ms-kdot { background:#4db6ac; }
.mcustudio-gui .ms-ctable tr[data-kind='disabled'] .ms-kdot { background:#d17a7a; }
.mcustudio-gui .ms-ctable tr[data-kind='readonly'] .ms-clabel { color:#4db6ac; }
.mcustudio-gui .ms-ctable tr[data-kind='disabled'] .ms-clabel { color:#d17a7a; }
.mcustudio-gui .ms-ctable tr[data-kind='disabled'] { opacity:.55; }
.mcustudio-gui .ms-cvalwrap { display:inline-flex; align-items:center; gap:6px; }
.mcustudio-gui .ms-ctable .ms-cnamecell { display:flex; flex-direction:column; gap:1px; }
.mcustudio-gui .ms-ctable .ms-clabel { color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-ctable .ms-cid { font-size:10px; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-ctable tr[data-disabled='1'] { opacity:.55; }
.mcustudio-gui .ms-clocktab { display:flex; flex-direction:column; height:100%; min-height:0; }
.mcustudio-gui .ms-clocktabs { display:flex; gap:2px; margin:0 0 8px; border-bottom:1px solid var(--dsw-alias-border-l1); flex-wrap:wrap; }
.mcustudio-gui .ms-clock { display:flex; flex-direction:column; flex:1; min-height:0; }
.mcustudio-gui .ms-clockbar { display:flex; align-items:center; gap:8px; padding:0 0 6px; min-width:0; }
.mcustudio-gui .ms-clockbar .ms-btn { height:22px; font-size:11px; }
.mcustudio-gui .ms-clockwrap { position:relative; flex:1; min-height:0; overflow:hidden; border:1px solid var(--dsw-alias-border-l1); border-radius:8px;
  background-color:var(--dsw-alias-bg-layer-1); background-image:radial-gradient(var(--dsw-alias-border-l2) 0.8px, transparent 0.8px); background-size:22px 22px;
  cursor:grab; touch-action:none; }

.mcustudio-gui .ms-clock-node { cursor: pointer; }
.mcustudio-gui .ms-clock-node[data-selected='1'] .ms-clock-rect { stroke: #4a7ed8; stroke-width: 2; }
.mcustudio-gui .ms-clock-pill { fill: #1f4ea3; }
.mcustudio-gui .ms-clock-pilltext { fill: #ffffff; font-size: 9px; font-weight: 600; font-family: inherit; }
.mcustudio-gui .ms-clock-freq { fill: #7fb0ff; font-size: 10px; font-weight: 600; font-family: inherit; }
.mcustudio-gui .ms-clock-node[data-disabled='1'] { opacity: 0.45; }
.mcustudio-gui .ms-clock-node[data-dim='1'] { opacity: 0.16; }
.mcustudio-gui .ms-clock-node[data-hit='1'] .ms-clock-rect { stroke: #f5a623; stroke-width: 2; }
.mcustudio-gui .ms-clock-edge.ms-on { stroke: #7fb0ff; stroke-width: 2.4; opacity: 1; }
.mcustudio-gui .ms-clock-edge.ms-dim { opacity: 0.12; }
.mcustudio-gui .ms-clock-opt.ms-off { fill: #5b6270; }
.mcustudio-gui .ms-clock-caption { fill: var(--dsw-alias-label-secondary); font-size: 9px; font-family: inherit; }
.mcustudio-gui .ms-clock-muxname { fill: var(--dsw-alias-label-secondary); font-size: 9px; font-family: inherit; }
.mcustudio-gui .ms-clock-opt { fill: var(--dsw-alias-label-secondary); font-size: 7px; font-family: inherit; }
.mcustudio-gui .ms-clock-opt.ms-on { fill: var(--dsw-alias-label-primary); font-weight: 600; }
.mcustudio-gui .ms-clock-optdot { fill: transparent; stroke: var(--dsw-alias-label-secondary); stroke-width: 1; }
.mcustudio-gui .ms-clock-optdot.ms-on { fill: #4a7ed8; stroke: #4a7ed8; }
.mcustudio-gui .ms-clock-menu { position: absolute; z-index: 20; background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; box-shadow: 0 8px 24px rgba(0,0,0,.35); padding: 6px; max-height: 320px; overflow: auto; }
.mcustudio-gui .ms-clock-menuhead { display: flex; gap: 6px; align-items: baseline; padding: 2px 4px 6px; border-bottom: 1px solid var(--dsw-alias-border-l1); margin-bottom: 4px; font-size: 11px; color: var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-clock-menurow { display: flex; align-items: center; gap: 8px; width: 100%; border: none; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 11px; padding: 4px 6px; border-radius: 5px; cursor: pointer; text-align: left; }
.mcustudio-gui .ms-clock-menurow:hover { background: var(--dsw-alias-bg-layer-2); }
.mcustudio-gui .ms-clock-menurow.ms-on { background: var(--dsw-alias-bg-layer-2); }
.mcustudio-gui .ms-clock-menuradio { width: 8px; height: 8px; border-radius: 50%; border: 1px solid var(--dsw-alias-border-l2); flex: 0 0 auto; }
.mcustudio-gui .ms-clock-menurow.ms-on .ms-clock-menuradio { background: #4a7ed8; border-color: #4a7ed8; }
.mcustudio-gui .ms-clock-menurow .ms-note { margin-left: auto; }

.mcustudio-gui .ms-clockwrap.ms-dragging { cursor:grabbing; }
.mcustudio-gui .ms-clockbody { position:absolute; inset:0; overflow:hidden; }
.mcustudio-gui .ms-clockcanvas { position:absolute; left:0; top:0; }
.mcustudio-gui .ms-clock-edge { fill:none; stroke:#4a7ed8; stroke-width:1.6; opacity:0.9; }
.mcustudio-gui .ms-clock-arrowhead { fill:#4a7ed8; }
.mcustudio-gui .ms-clock-dot { fill:#0c0f14; stroke:#4a7ed8; stroke-width:1.2; }
.mcustudio-gui .ms-clock-rect { fill:var(--dsw-alias-bg-layer-2); stroke:var(--dsw-alias-border-l2); stroke-width:1; }
.mcustudio-gui .ms-clock-rect-mux { fill:var(--dsw-alias-bg-layer-1); stroke:#4a7ed8; }
.mcustudio-gui .ms-clock-name { fill:var(--dsw-alias-label-primary); font-size:11px; font-family:inherit; }
.mcustudio-gui .ms-clock-value { fill:var(--dsw-alias-label-secondary); font-size:9px; font-family:inherit; }
.mcustudio-gui .ms-clock-label { fill:var(--dsw-alias-label-secondary); font-size:10px; font-family:inherit; }

.mcustudio-gui .ms-pins-body[data-drag='1'] { cursor:grabbing; }
.mcustudio-gui .ms-pins-foot {
  flex:0 0 auto; display:flex; align-items:center; gap:10px; flex-wrap:wrap;
  padding:6px 2px 2px; border-top:1px solid var(--dsw-alias-border-l1);
}
/* 引脚视图：状态/搜索/视图切换与缩放条合并成底部一条工具栏 */
.mcustudio-gui .ms-pins-foot-merged { align-items:center; gap:12px; }
.mcustudio-gui .ms-pins-foot-merged > .ms-note { flex:1 1 320px; min-width:0; margin:0; }
.mcustudio-gui .ms-pins-foot-merged > .ms-zoombar { flex:0 0 auto; }
.mcustudio-gui .ms-split {
  flex:0 0 4px; cursor:col-resize; background:transparent;
  border-left:1px solid var(--dsw-alias-border-l1);
}

.mcustudio-gui .ms-np-filters { border:1px solid var(--dsw-alias-border-l1); border-radius:8px; padding:10px; overflow:auto; }
.mcustudio-gui .ms-np-fhead { font-size:11px; font-weight:600; color:var(--dsw-alias-label-primary); margin:2px 0 6px; }
.mcustudio-gui .ms-np-field.ms-np-col { display:flex; flex-direction:column; align-items:stretch; gap:4px; margin-bottom:8px; }
.mcustudio-gui .ms-np-mm { display:flex; align-items:center; gap:4px; }
.mcustudio-gui .ms-np-mm .ms-input { width:0; flex:1; }
.mcustudio-gui .ms-np-ips { max-height: 220px; overflow:auto; border-top:1px solid var(--dsw-alias-border-l1); padding-top:6px; }
.mcustudio-gui .ms-np-iprow { display:grid; grid-template-columns: 62px 1fr 1fr; gap:4px; align-items:center; margin-bottom:4px; font-size:10px; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-np-iprow .ms-input { height: 22px; font-size: 11px; }
.mcustudio-gui .ms-np-fbtns { display:flex; gap:6px; margin-top:8px; }
.mcustudio-gui .ms-np-results { display:flex; flex-direction:column; min-height:0; gap:8px; }
.mcustudio-gui .ms-np-tablewrap { border:1px solid var(--dsw-alias-border-l1); border-radius:8px; overflow:auto; flex:1; min-height:0; }
.mcustudio-gui .ms-np-table { width:100%; border-collapse:collapse; font-size:11px; }
.mcustudio-gui .ms-np-table th { position:sticky; top:0; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-secondary); font-weight:600; text-align:left; padding:6px 8px; white-space:nowrap; }
.mcustudio-gui .ms-np-table td { padding:5px 8px; border-top:1px solid var(--dsw-alias-border-l1); color:var(--dsw-alias-label-primary); white-space:nowrap; }
.mcustudio-gui .ms-np-table tr.ms-on td { background: var(--dsw-alias-bg-layer-2); }
.mcustudio-gui .ms-np-strong { font-weight:600; }
.mcustudio-gui .ms-np-pager { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.mcustudio-gui .ms-np-pager .ms-btn.ms-on { border-color:#4a7ed8; color:#7fb0ff; }
.mcustudio-gui .ms-auth-grid { display:grid; grid-template-columns: 1fr 1fr; gap:0 10px; }
.mcustudio-gui .ms-auth-grid .ms-np-field { grid-template-columns: 64px 1fr; }
.mcustudio-gui .ms-auth-hint { font-size:10px; color:var(--dsw-alias-label-secondary); margin-top:4px; line-height:1.5; }
.mcustudio-gui .ms-chip-state { font-size:11px; }
.mcustudio-gui .ms-chip-on { color:var(--dsw-alias-state-success-primary); border-color:var(--dsw-alias-state-success-primary); }
.mcustudio-gui .ms-chip-btn { cursor:pointer; background:transparent; font:inherit; }
.mcustudio-gui .ms-chip-btn:hover { color:var(--dsw-alias-label-primary); border-color:var(--dsw-alias-brand-primary); }
.mcustudio-gui .ms-serial { display:flex; flex-direction:column; height:100%; min-height:0; gap:6px; padding:2px 2px 0; }
.mcustudio-gui .ms-serial-toolbar { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.mcustudio-gui .ms-serial-toolbar .ms-input { height:26px; }
.mcustudio-gui .ms-serial-opts { display:flex; align-items:center; gap:10px; flex-wrap:wrap; font-size:11px; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-serial-opts .ms-input { height:24px; }
.mcustudio-gui .ms-serial-state { font-size:11px; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-serial-on { color:var(--dsw-alias-state-success-primary); }
.mcustudio-gui .ms-serial-log { flex:1 1 auto; min-height:0; overflow:auto; border:1px solid var(--dsw-alias-border-l1); border-radius:6px; padding:6px 8px; font-family:ui-monospace,Consolas,monospace; font-size:11px; line-height:1.5; background:var(--dsw-alias-bg-layer-1); }
.mcustudio-gui .ms-serial-line { white-space:pre-wrap; word-break:break-all; }
.mcustudio-gui .ms-serial-tx { color:#7fb0ff; }
.mcustudio-gui .ms-serial-rx { color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-serial-ts { color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-serial-dir { display:inline-block; width:14px; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-wave { display:flex; flex-direction:column; height:100%; min-height:0; gap:4px; }
.mcustudio-gui .ms-wave-legend { display:flex; flex-wrap:wrap; gap:10px; font-size:11px; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-wave-lg { display:inline-flex; align-items:center; gap:4px; }
.mcustudio-gui .ms-wave-lg i { width:8px; height:8px; border-radius:2px; display:inline-block; }
.mcustudio-gui .ms-wave-lg b { color:var(--dsw-alias-label-primary); font-weight:600; }
.mcustudio-gui .ms-wave-svg { flex:1 1 auto; width:100%; min-height:0; background:var(--dsw-alias-bg-layer-1); border-radius:6px; }
.mcustudio-gui .ms-serial-inputrow { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
.mcustudio-gui .ms-serial-inputrow .ms-input { flex:1 1 auto; height:28px; }
.mcustudio-gui .ms-pm-tabs { display:flex; gap:4px; padding:4px 0 8px; border-bottom:1px solid var(--dsw-alias-border-l1); flex:0 0 auto; }
.mcustudio-gui .ms-pm-body { flex:1 1 auto; min-height:0; overflow:auto; padding:10px 2px 4px; }
.mcustudio-gui .ms-pm-section { font-size:12px; font-weight:600; color:var(--dsw-alias-label-secondary); margin:12px 0 8px; }
.mcustudio-gui .ms-pm-field { display:grid; grid-template-columns:140px 1fr; gap:10px; align-items:center; margin-bottom:8px; font-size:12px; }
.mcustudio-gui .ms-pm-label { color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-pm-ro { color:var(--dsw-alias-label-primary); word-break:break-all; }
.mcustudio-gui .ms-pm-note { font-size:11px; color:var(--dsw-alias-label-secondary); margin:4px 0; }
.mcustudio-gui .ms-pm-radios { display:flex; gap:14px; }
.mcustudio-gui .ms-pm-radio { display:flex; gap:6px; align-items:center; font-size:12px; }
.mcustudio-gui .ms-pm-table { width:100%; border-collapse:collapse; font-size:12px; }
.mcustudio-gui .ms-pm-table th, .mcustudio-gui .ms-pm-table td { border-bottom:1px solid var(--dsw-alias-border-l1); padding:6px 8px; text-align:left; }
.mcustudio-gui .ms-pm-table th { color:var(--dsw-alias-label-secondary); font-weight:500; }
.mcustudio-gui .ms-pm-msg { flex:0 0 auto; font-size:12px; padding:6px 8px; }
.mcustudio-gui .ms-pm-msg-ok { color:var(--dsw-alias-state-success-primary); }
.mcustudio-gui .ms-pm-msg-bad { color:var(--dsw-alias-state-error-primary); }
.mcustudio-gui .ms-chip-warn { color: #f0b13a; border-color: #8a6420; }
.mcustudio-gui .ms-open-dlg { padding: 18px 20px; background: var(--dsw-alias-bg-layer-1); border-color: var(--dsw-alias-border-l2); max-height: calc(100vh - 80px); overflow: auto; }
.mcustudio-gui .ms-open-dlg { position: relative; }
.mcustudio-gui .ms-open-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.mcustudio-gui .ms-open-x { border: none; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 18px; line-height: 1; cursor: pointer; padding: 2px 6px; border-radius: 6px; }
.mcustudio-gui .ms-open-x:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
.mcustudio-gui .ms-open-dlg .ms-np-list { max-width: 100%; overflow-x: hidden; }
.mcustudio-gui .ms-open-dlg .ms-np-row { min-width: 0; overflow: hidden; }
.mcustudio-gui .ms-open-dlg .ms-np-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mcustudio-gui .ms-open-field { display: flex; flex-direction: column; gap: 6px; margin: 10px 0 12px; }
.mcustudio-gui .ms-open-label { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-open-inputrow { display: flex; gap: 8px; align-items: center; }
.mcustudio-gui .ms-open-inputrow .ms-input { flex: 1; height: 30px; }
.mcustudio-gui .ms-browse-quick { display: flex; gap: 6px; padding: 6px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); flex-wrap: wrap; }
.mcustudio-gui .ms-browse-chip { border: 1px solid var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11px; padding: 2px 8px; border-radius: 10px; cursor: pointer; }
.mcustudio-gui .ms-browse-chip:hover { color: var(--dsw-alias-label-primary); border-color: #4a7ed8; }
.mcustudio-gui .ms-browse { border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; overflow: hidden; margin-bottom: 12px; background: var(--dsw-alias-bg-layer-2); }
.mcustudio-gui .ms-browse-head { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-browse-up { width: 22px; height: 22px; border-radius: 4px; border: 1px solid var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-primary); cursor: pointer; }
.mcustudio-gui .ms-browse-head .ms-input { flex: 1; height: 26px; }
.mcustudio-gui .ms-browse-list { max-height: 200px; overflow: auto; padding: 4px; }
.mcustudio-gui .ms-browse-row { display: flex; align-items: center; gap: 8px; width: 100%; border: none; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; padding: 6px 8px; border-radius: 5px; cursor: pointer; text-align: left; }
.mcustudio-gui .ms-browse-row:hover { background: var(--dsw-alias-bg-layer-1); }
.mcustudio-gui .ms-browse-row.ms-on { background: var(--dsw-alias-bg-layer-1); outline: 1px solid #4a7ed8; }
.mcustudio-gui .ms-browse-icon { color: var(--dsw-alias-label-secondary); width: 12px; }
.mcustudio-gui .ms-browse-file .ms-browse-icon { color: #4a7ed8; }
.mcustudio-gui .ms-browse-empty { padding: 10px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-open-dlg .ms-np-field { grid-template-columns: 120px 1fr; align-items: start; }
.mcustudio-gui .ms-open-dlg .ms-np-list { max-height: 180px; }
.mcustudio-gui .ms-closed { margin: auto; max-width: 560px; padding: 40px 24px; text-align: center; }
.mcustudio-gui .ms-closed-title { margin: 0 0 6px; font-size: 16px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-closed-actions { display: flex; gap: 10px; justify-content: center; margin-top: 16px; }
/* 配置引导页的表单（bridgeModule / extensionRoot / pointerPath） */
.mcustudio-gui .ms-form { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 8px 10px; align-items: center; text-align: left; margin-top: 14px; }
.mcustudio-gui .ms-form label { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.ms-acct-page { max-width: 760px; padding: 4px 0 24px; }
.ms-acct-title { margin: 0 0 4px; font-size: 16px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.ms-acct-sub { margin: 0 0 16px; font-size: 12px; color: var(--dsw-alias-label-secondary); line-height: 1.6; }
.ms-acct-card { border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; padding: 18px 20px; background: var(--dsw-alias-bg-layer-1); }
.ms-acct { display: flex; flex-direction: column; gap: 14px; }
.ms-acct-tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.ms-acct-tab { border: none; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; padding: 8px 14px; cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; }
.ms-acct-tab[data-active='1'] { color: var(--dsw-alias-label-primary); border-bottom-color: #4a7ed8; }
.ms-acct-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 16px; }
.ms-acct-field { display: flex; flex-direction: column; gap: 6px; }
.ms-acct-label { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.ms-acct input.ms-input, .ms-acct select.ms-input { width: 100%; height: 32px; box-sizing: border-box; }
.ms-acct-coderow { display: flex; gap: 8px; }
.ms-acct-coderow .ms-input { flex: 1; }
.ms-acct-hint { font-size: 11px; color: var(--dsw-alias-label-secondary); line-height: 1.7; margin-top: 4px; }
.ms-acct-err { color: #e07474; font-size: 12px; }
.ms-acct-ok { color: #7ddc9a; font-size: 12px; }
.ms-acct-actions { display: flex; gap: 8px; margin-top: 8px; }
.ms-acct-btn { height: 30px; padding: 0 14px; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; cursor: pointer; }
.ms-acct-btn:hover { background: var(--dsw-alias-bg-layer-2); }
.ms-acct-btn:disabled { opacity: 0.5; cursor: default; }
.ms-acct-primary { background: #2f6fd0; border-color: #2f6fd0; color: #fff; }
.ms-acct-primary:hover { background: #3a7ee0; }
.ms-acct-muted { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.ms-acct-user { display: flex; align-items: center; gap: 12px; }
.ms-acct-avatar { width: 38px; height: 38px; border-radius: 50%; background: #2f6fd0; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 600; font-size: 16px; }
.ms-acct-username { font-size: 14px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.ms-account { display:flex; flex-direction:column; gap:12px; max-width: 760px; }
.ms-account-card { border:1px solid var(--dsw-alias-border-l1); border-radius:10px; padding:14px 16px; background: var(--dsw-alias-bg-layer-1); }
.ms-account-name { font-size:14px; font-weight:600; color:var(--dsw-alias-label-primary); margin-bottom:4px; }
.ms-account-actions { display:flex; gap:8px; margin-top:10px; }
.ms-auth-embed { display:flex; flex-direction:column; gap:8px; }
.mcustudio-gui .ms-auth-tabs { display:flex; gap:2px; margin:6px 0 10px; border-bottom:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-auth-coderow { display:flex; gap:6px; }
.mcustudio-gui .ms-auth-coderow .ms-input { flex:1; }
.mcustudio-gui .ms-np-ok { color:#7ddc9a; font-size:11px; margin-bottom:8px; }
.mcustudio-gui .ms-np-authline { display:flex; align-items:center; gap:8px; margin-bottom:8px; }
.mcustudio-gui .ms-np-search { display:flex; gap:8px; align-items:center; }
.mcustudio-gui .ms-np-search .ms-input { flex:1; }
.mcustudio-gui .ms-np-list { max-height: 320px; overflow:auto; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; }
.mcustudio-gui .ms-np-row { display:grid; grid-template-columns: 1fr 1fr 1fr; gap:8px; width:100%; text-align:left; border:none; background:transparent; color:var(--dsw-alias-label-primary); font:inherit; font-size:11px; padding:7px 9px; cursor:pointer; border-bottom:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-np-row:hover { background: var(--dsw-alias-bg-layer-2); }
.mcustudio-gui .ms-np-row.ms-on { background: var(--dsw-alias-bg-layer-2); outline:1px solid #4a7ed8; }
.mcustudio-gui .ms-np-name { font-weight:600; }
.mcustudio-gui .ms-np-meta { color: var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-np-picked { margin: 2px 0 10px; font-size:12px; }
.mcustudio-gui .ms-np-field { display:grid; grid-template-columns: 76px 1fr; gap:8px; align-items:center; margin-bottom:8px; font-size:11px; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-np-field .ms-input { width:100%; }
.mcustudio-gui .ms-np-path { display:block; padding:8px; border-radius:6px; background:var(--dsw-alias-bg-layer-2); font-size:11px; word-break:break-all; }
.mcustudio-gui .ms-np-err { color:#e07474; font-size:11px; margin-bottom:8px; white-space:pre-wrap; }
.mcustudio-gui .ms-modal { position: fixed; inset: 0; z-index: 50; background: rgba(0,0,0,.45); display:flex; align-items:center; justify-content:center; }
.mcustudio-gui .ms-modalcard { width: 360px; max-width: calc(100vw - 32px); background: var(--dsw-alias-bg-overlay); border:1px solid var(--dsw-alias-border-l2); border-radius:10px; padding:14px 16px; box-shadow: 0 12px 40px rgba(0,0,0,.45); }
.mcustudio-gui .ms-modalcard-xl { width: 940px; max-width: calc(100vw - 40px); max-height: calc(100vh - 56px); overflow: hidden; display:flex; flex-direction:column; gap: 0; }
.mcustudio-gui .ms-modalcard-xl > * { min-height: 0; }
.mcustudio-gui .ms-np-body { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: auto; }
.mcustudio-gui .ms-np-wrap { display:grid; grid-template-columns: 250px minmax(0, 1fr); gap:12px; flex:1; min-height:0; overflow:hidden; }
.mcustudio-gui .ms-np-results { min-width: 0; }
.mcustudio-gui .ms-modalfoot { margin-top: 10px; flex: 0 0 auto; }
.mcustudio-gui .ms-modaltitle { font-size:13px; font-weight:600; color: var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-modalfoot { display:flex; gap:8px; justify-content:flex-end; }
.mcustudio-gui .ms-btn-danger { border-color:#b45454; color:#e07474; }
.mcustudio-gui .ms-split:hover { background:var(--dsw-alias-brand-primary); opacity:0.5; }
.mcustudio-gui .ms-buildlog { flex:0 0 auto; max-height:80%; display:flex; flex-direction:column; border-top:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); }
.mcustudio-gui .ms-buildlog-resizer { flex:0 0 5px; cursor:ns-resize; border-top:3px solid transparent; border-bottom:2px solid transparent; }
.mcustudio-gui .ms-buildlog-resizer:hover { border-top-color:var(--dsw-alias-brand-primary); opacity:.6; }
.mcustudio-gui .ms-buildlog-head { display:flex; align-items:center; gap:8px; padding:4px 10px; font-size:11px; border-bottom:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-buildlog-title { font-weight:600; color:var(--dsw-alias-label-primary); white-space:nowrap; }
.mcustudio-gui .ms-buildlog-sum { color:var(--dsw-alias-label-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin-right:auto; max-width:60%; }
.mcustudio-gui .ms-buildlog-body { flex:1 1 auto; min-height:0; margin:0; padding:6px 10px 8px; overflow:auto; font:11px/1.5 ui-monospace,Consolas,monospace; white-space:pre-wrap; word-break:break-word; color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-buildlog-tabs { display:flex; align-items:center; gap:2px; }
/* 日志着色：错误红 / 警告黄 / 成功绿 / 步骤灰 / 行首动作标记 */
.mcustudio-gui .ms-buildlog-body .ms-logline { white-space:pre-wrap; word-break:break-word; }
.mcustudio-gui .ms-buildlog-body .ms-logline[data-kind='error'] { color:var(--dsw-alias-state-error-primary); }
.mcustudio-gui .ms-buildlog-body .ms-logline[data-kind='warn'] { color:var(--dsw-alias-state-warn-primary); }
.mcustudio-gui .ms-buildlog-body .ms-logline[data-kind='ok'] { color:var(--dsw-alias-state-success-primary); }
.mcustudio-gui .ms-buildlog-body .ms-logline[data-kind='step'] { color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-buildlog-body .ms-logline[data-kind='section'] { color:var(--dsw-alias-label-primary); font-weight:600; opacity:.85; }
.mcustudio-gui .ms-buildlog-body .ms-log-tag { color:var(--dsw-alias-brand-primary); opacity:.9; }
.mcustudio-gui .ms-buildlog-tab { background:transparent; border:none; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11px; padding:4px 8px; cursor:pointer; border-bottom:2px solid transparent; }
.mcustudio-gui .ms-buildlog-tab:hover { color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-buildlog-tab[data-active='1'] { color:var(--dsw-alias-label-primary); border-bottom-color:var(--dsw-alias-brand-primary); }
.mcustudio-gui .ms-buildlog-status { margin-left:auto; color:var(--dsw-alias-label-secondary); font-size:11px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:42%; }
.mcustudio-gui .ms-loghandle { flex:0 0 auto; display:flex; align-items:center; gap:6px; height:22px; padding:0 12px; border-top:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-secondary); font-size:11px; cursor:ns-resize; user-select:none; }
.mcustudio-gui .ms-loghandle:hover { background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-loghandle-icon { font-size:9px; opacity:.8; }
.mcustudio-gui .ms-loghandle-sum { margin-left:auto; max-width:60%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; opacity:.85; }
.mcustudio-gui .ms-loading { flex:1; min-height:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; padding:24px; }
.mcustudio-gui .ms-loading-spinner { width:22px; height:22px; border-radius:50%; border:2px solid var(--dsw-alias-border-l2); border-top-color:var(--dsw-alias-brand-primary); animation:ms-spin .8s linear infinite; margin-bottom:6px; }
@keyframes ms-spin { to { transform:rotate(360deg); } }
.mcustudio-gui .ms-loading-text { font-size:12px; color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-loading-sub { font-size:11px; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-loading-skeleton { display:flex; gap:10px; width:min(840px, 92%); margin-top:14px; opacity:.5; }
.mcustudio-gui .ms-skel { border-radius:6px; background:var(--dsw-alias-bg-layer-2); animation:ms-pulse 1.4s ease-in-out infinite; }
.mcustudio-gui .ms-skel-tree { flex:0 0 200px; height:150px; }
.mcustudio-gui .ms-skel-config { flex:1; height:150px; padding:14px; display:flex; flex-direction:column; gap:10px; }
.mcustudio-gui .ms-skel-pins { flex:0 0 260px; height:150px; }
.mcustudio-gui .ms-skel-line { height:10px; border-radius:4px; background:var(--dsw-alias-bg-layer-3, rgba(255,255,255,.08)); }
@keyframes ms-pulse { 0%,100% { opacity:.55; } 50% { opacity:.9; } }
.mcustudio-gui .ms-debug { flex:0 0 auto; min-width:300px; display:flex; flex-direction:column; border-left:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); min-height:0; }
.mcustudio-gui .ms-debug-head { display:flex; align-items:center; gap:8px; padding:6px 10px; border-bottom:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-debug-title { font-weight:600; font-size:12px; color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-debug-tools { padding:8px 10px; display:flex; flex-direction:column; gap:6px; border-bottom:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-debug-row { display:flex; align-items:center; gap:6px; }
.mcustudio-gui .ms-debug-row > span { width:34px; font-size:11px; color:var(--dsw-alias-label-secondary); flex:0 0 auto; }
.mcustudio-gui .ms-debug-row .ms-input { flex:1 1 auto; min-width:0; }
.mcustudio-gui .ms-debug-out { flex:1 1 auto; min-height:0; margin:0; padding:8px 10px; overflow:auto; font:11px/1.5 ui-monospace,Consolas,monospace; white-space:pre-wrap; word-break:break-word; color:var(--dsw-alias-label-primary); border-top:0; }
.mcustudio-gui .ms-serial-mark { background: rgba(210,153,34,.35); color: var(--dsw-alias-label-primary); border-radius: 2px; }
.mcustudio-gui .ms-buildlog-filters { display:flex; align-items:center; gap:2px; }
.mcustudio-gui .ms-wave-stats { display:flex; flex-wrap:wrap; gap:8px 14px; padding:0 6px 4px; font-size:10px; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-wave-stat { display:inline-flex; align-items:center; gap:4px; white-space:nowrap; }
.mcustudio-gui .ms-wave-stat i { width:7px; height:7px; border-radius:50%; display:inline-block; }
.mcustudio-gui .ms-pm-proj { display:flex; flex-direction:column; gap:12px; }
.mcustudio-gui .ms-pm-hero { display:flex; align-items:center; gap:12px; padding:14px 16px; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; background:var(--dsw-alias-bg-layer-1); }
.mcustudio-gui .ms-pm-hero-icon { flex:0 0 36px; height:36px; border-radius:9px; display:flex; align-items:center; justify-content:center; background:var(--dsw-alias-bg-layer-3, rgba(255,255,255,.06)); color:var(--dsw-alias-brand-primary); font-size:18px; }
.mcustudio-gui .ms-pm-hero-main { min-width:0; flex:1 1 auto; display:flex; flex-direction:column; gap:3px; }
.mcustudio-gui .ms-pm-hero-name { font-size:15px; font-weight:600; color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-pm-hero-path { font-family:ui-monospace,Consolas,monospace; font-size:11px; color:var(--dsw-alias-label-secondary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.mcustudio-gui .ms-pm-hero-chips { display:flex; gap:6px; flex-wrap:wrap; justify-content:flex-end; }
.mcustudio-gui .ms-pm-tag { padding:2px 8px; border-radius:999px; border:1px solid var(--dsw-alias-border-l1); font-size:11px; color:var(--dsw-alias-label-secondary); background:var(--dsw-alias-bg-layer-2); }
.mcustudio-gui .ms-pm-card { border:1px solid var(--dsw-alias-border-l1); border-radius:10px; background:var(--dsw-alias-bg-layer-1); padding:12px 16px; }
.mcustudio-gui .ms-pm-card-head { font-size:12px; font-weight:600; color:var(--dsw-alias-label-primary); margin-bottom:10px; }
.mcustudio-gui .ms-pm-grid { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:10px 20px; }
.mcustudio-gui .ms-pm-item { display:flex; flex-direction:column; gap:4px; min-width:0; }
.mcustudio-gui .ms-pm-item-label { font-size:11px; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-pm-item .ms-pm-ro { font-size:12px; color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-pm-item-hint { font-size:10px; color:var(--dsw-alias-label-secondary); opacity:.8; }
.mcustudio-gui .ms-pm-item .ms-input { width:100%; }
.mcustudio-gui .ms-pm-check { display:flex; align-items:center; gap:8px; font-size:12px; color:var(--dsw-alias-label-primary); margin-bottom:10px; }
.mcustudio-gui .ms-pm-check .ms-pm-item-hint { margin-left:6px; }
.mcustudio-gui .ms-pm-card-body { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:10px 20px; }
.mcustudio-gui .ms-pm-info-row { display:flex; gap:10px; padding:7px 0; border-top:1px dashed var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-pm-info-row:first-of-type { border-top:none; }
.mcustudio-gui .ms-pm-info-icon { flex:0 0 18px; height:18px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:11px; margin-top:1px; border:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-pm-info-icon[data-ok='1'] { color:#3fb950; border-color:rgba(63,185,80,.5); background:rgba(63,185,80,.08); }
.mcustudio-gui .ms-pm-info-icon[data-ok='0'] { color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-pm-info-main { min-width:0; }
.mcustudio-gui .ms-pm-info-title { font-size:12px; color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-pm-info-text { font-size:11px; color:var(--dsw-alias-label-secondary); margin-top:2px; }
.mcustudio-gui .ms-pm-radio-cards { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:10px; margin-top:4px; }
.mcustudio-gui .ms-pm-radio-card { display:flex; gap:8px; padding:10px 12px; border:1px solid var(--dsw-alias-border-l1); border-radius:9px; background:var(--dsw-alias-bg-layer-2); cursor:pointer; }
.mcustudio-gui .ms-pm-radio-card[data-active='1'] { border-color:var(--dsw-alias-brand-primary); background:var(--dsw-alias-bg-layer-1); }
.mcustudio-gui .ms-pm-radio-title { font-size:12px; color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-pm-radio-desc { font-size:10px; color:var(--dsw-alias-label-secondary); margin-top:3px; line-height:1.5; }
.mcustudio-gui .ms-pm-table2 { width:100%; border-collapse:separate; border-spacing:0; font-size:11px; }
.mcustudio-gui .ms-pm-table2 th { position:sticky; top:0; background:var(--dsw-alias-bg-layer-2); font-weight:600; color:var(--dsw-alias-label-secondary); text-align:left; padding:7px 8px; border-bottom:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-pm-table2 td { padding:6px 8px; border-bottom:1px solid var(--dsw-alias-border-l1); vertical-align:middle; }
.mcustudio-gui .ms-pm-table2 tr:hover td { background:var(--dsw-alias-bg-layer-1); }
.mcustudio-gui .ms-pm-table2 td code { padding:1px 6px; border-radius:4px; background:var(--dsw-alias-bg-layer-2); }
.mcustudio-gui .ms-pm-table2 .ms-input { height:26px; padding:0 6px; min-width:0; }
.mcustudio-gui .ms-pm-toggle-row { display:flex; align-items:flex-start; gap:10px; padding:7px 0; cursor:pointer; }
.mcustudio-gui .ms-pm-toggle-row input { margin-top:2px; }
.mcustudio-gui .ms-pm-genset { display:flex; flex-direction:column; gap:8px; }
.mcustudio-gui .ms-pm-gen-title { margin:12px 2px 2px; font-size:14px; font-weight:600; color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-pm-gen-title:first-child { margin-top:0; }
.mcustudio-gui .ms-pm-gen-card { border:1px solid var(--dsw-alias-border-l1); border-radius:8px; background:var(--dsw-alias-bg-layer-1); padding:16px 20px; }
.mcustudio-gui .ms-pm-gen-row { display:flex; align-items:flex-start; gap:12px; cursor:pointer; }
.mcustudio-gui .ms-pm-gen-row input { width:16px; height:16px; margin:2px 0 0; flex:0 0 auto; accent-color:var(--dsw-alias-brand-primary); }
.mcustudio-gui .ms-pm-gen-main { min-width:0; }
.mcustudio-gui .ms-pm-gen-label { font-size:13px; font-weight:600; color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-pm-gen-row input:checked + .ms-pm-gen-main .ms-pm-gen-label { color:var(--dsw-alias-brand-primary); }
.mcustudio-gui .ms-pm-gen-desc { margin-top:4px; font-size:12px; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-pm-gen-pkgrow { display:flex; flex-wrap:wrap; align-items:center; gap:10px 26px; }
.mcustudio-gui .ms-pm-gen-pkglabel { font-size:13px; color:var(--dsw-alias-label-primary); margin-right:8px; }
.mcustudio-gui .ms-pm-gen-radio { display:inline-flex; align-items:center; gap:7px; font-size:13px; color:var(--dsw-alias-label-primary); cursor:pointer; }
.mcustudio-gui .ms-pm-gen-radio input { margin:0; accent-color:var(--dsw-alias-brand-primary); }
.mcustudio-gui .ms-pm-gen-radio input:checked + span { color:var(--dsw-alias-brand-primary); }
.mcustudio-gui .ms-pm-gen-row + .ms-pm-gen-row, .mcustudio-gui .ms-pm-gen-row + .ms-pm-gen-row-disabled { margin-top:14px; }
.mcustudio-gui .ms-pm-gen-row-disabled { opacity:.55; cursor:not-allowed; }
.mcustudio-gui .ms-pm-gen-label { display:flex; align-items:center; gap:8px; }
.mcustudio-gui .ms-pm-gen-badge { padding:1px 7px; border-radius:4px; font-size:10px; font-weight:500; }
.mcustudio-gui .ms-pm-gen-badge-ok { color:#3fb950; border:1px solid rgba(63,185,80,.45); background:rgba(63,185,80,.08); }
.mcustudio-gui .ms-pm-gen-badge-muted { color:var(--dsw-alias-label-secondary); border:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui.ms-serial-host { flex:1 1 auto; min-height:0; display:flex; flex-direction:column; background:var(--dsw-alias-bg-base, transparent); }
.mcustudio-gui .ms-serial-view { flex:1 1 auto; min-height:0; display:flex; flex-direction:column; padding:8px 12px; overflow:hidden; }
.ms-view-host { flex:1 1 auto; min-height:0; display:flex; flex-direction:column; overflow:hidden; }
.ms-view-host > .mcustudio-gui { flex:1 1 auto; min-height:0; height:100%; }
/* 工作台要填满容器（放进右侧栏后 100vh 偏移不再成立，会留出底部空白） */
.ms-workbench-host { flex:1 1 auto; min-height:0; height:100%; max-height:none; }
.ms-workbench-host > .mcustudio-gui { flex:1 1 auto; min-height:0; height:100%; }
.mcustudio-gui .ms-debug-view { flex:1 1 auto; min-height:0; display:flex; flex-direction:column; padding:8px 12px; overflow:hidden; }
.mcustudio-gui .ms-debug-view .ms-debug { flex:1 1 auto; width:100%; min-width:0; border-left:none; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; }
.mcustudio-gui .ms-debug-src { flex:1 1 auto; min-height:0; display:flex; flex-direction:column; border-top:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-debug-src-head { display:flex; align-items:center; gap:8px; padding:5px 10px; border-bottom:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-debug-src-file { font-family:ui-monospace,Consolas,monospace; font-size:11px; color:var(--dsw-alias-label-primary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mcustudio-gui .ms-debug-src-func { font-size:11px; color:var(--dsw-alias-brand-primary); }
.mcustudio-gui .ms-debug-code { flex:1 1 auto; min-height:0; overflow:auto; padding:6px 0; background:var(--dsw-alias-bg-layer-1); font:12px/1.55 ui-monospace,Consolas,monospace; }
.mcustudio-gui .ms-debug-line { display:flex; align-items:baseline; white-space:pre; padding:0 10px; }
.mcustudio-gui .ms-debug-line-current { background:rgba(210,153,34,.14); border-left:2px solid #d29922; }
.mcustudio-gui .ms-debug-lineno { width:14px; flex:0 0 auto; color:#d29922; }
.mcustudio-gui .ms-debug-linenum { width:44px; flex:0 0 auto; text-align:right; padding-right:10px; color:var(--dsw-alias-label-secondary); user-select:none; }
.mcustudio-gui .ms-debug-codetext { color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-debug-src-empty { padding:18px; color:var(--dsw-alias-label-secondary); font-size:12px; }
.mcustudio-gui .ms-debug-out { flex:0 0 auto; max-height:110px; }
.mcustudio-gui .ms-debug-body { flex:1 1 auto; min-height:0; display:flex; align-items:stretch; overflow:hidden; }
.mcustudio-gui .ms-debug-side { flex:0 0 300px; min-width:0; display:flex; flex-direction:column; border-left:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-debug-side-tabs { flex:0 0 auto; display:flex; align-items:center; gap:2px; padding:3px 6px; border-bottom:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-debug-side-body { flex:1 1 auto; min-height:0; overflow:auto; font-size:11px; }
.mcustudio-gui .ms-debug-listrow { display:flex; align-items:center; gap:6px; padding:4px 8px; border-bottom:1px solid var(--dsw-alias-border-l1); cursor:default; }
.mcustudio-gui .ms-debug-listrow:hover { background:var(--dsw-alias-bg-layer-1); }
.mcustudio-gui .ms-debug-frame-no { color:var(--dsw-alias-brand-primary); flex:0 0 auto; }
.mcustudio-gui .ms-debug-frame-func { flex:0 0 auto; color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-debug-frame-at { margin-left:auto; color:var(--dsw-alias-label-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:55%; }
.mcustudio-gui .ms-debug-var-name { color:var(--dsw-alias-label-primary); flex:0 0 auto; }
.mcustudio-gui .ms-debug-var-val { margin-left:auto; color:var(--dsw-alias-label-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mcustudio-gui .ms-debug-listhead { padding:6px 8px 2px; color:var(--dsw-alias-label-secondary); font-size:10px; }
.mcustudio-gui .ms-debug-bp-row input { margin:0; }
.mcustudio-gui .ms-debug-bp-where { flex:1 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mcustudio-gui .ms-debug-bp-hit { color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-debug-watch-row { display:flex; align-items:center; gap:6px; padding:6px 8px; }
.mcustudio-gui .ms-debug-notice { flex:0 0 auto; margin:0 0 8px; padding:6px 10px; border-radius:6px; border:1px solid rgba(224,116,116,.45); background:rgba(224,116,116,.08); color:#e07474; font-size:11px; white-space:pre-wrap; }
.mcustudio-gui .ms-debug-editor { flex:1 1 auto; min-height:0; display:flex; align-items:stretch; }
.mcustudio-gui .ms-debug-tree { flex:0 0 170px; min-width:0; overflow:auto; border-right:1px solid var(--dsw-alias-border-l1); font-size:11px; padding:4px 0; height:100%; }
.mcustudio-gui .ms-debug-tree-item { padding:2px 8px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--dsw-alias-label-secondary); cursor:pointer; }
.mcustudio-gui .ms-debug-tree-item:hover { background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-debug-tree-active { background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-debug-linenum-bp { color:#d29922; font-weight:600; }
.mcustudio-gui .ms-debug-linenum { cursor:pointer; }
.mcustudio-gui .ms-debug-tree-dir { display:flex; align-items:center; gap:3px; padding:2px 6px; cursor:pointer; color:var(--dsw-alias-label-secondary); font-size:11px; user-select:none; }
.mcustudio-gui .ms-debug-tree-dir:hover { background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-debug-tree-arrow { width:10px; flex:0 0 auto; opacity:.8; }
.ms-debug-host { height: calc(100dvh - 310px); max-height: calc(100dvh - 310px); }
.mcustudio-gui .ms-debug { overflow:hidden; }
.mcustudio-gui .ms-debug-body { height: calc(100dvh - 420px); min-height: 320px; flex: 0 0 auto; overflow: hidden; }
.mcustudio-gui .ms-debug-src { height: 100%; }
.mcustudio-gui .ms-debug-editor { height: 100%; }
.mcustudio-gui .ms-debug-tree { height: 100%; }
.mcustudio-gui .ms-debug-side { height: 100%; }
.mcustudio-gui .ms-debug-code { height: 100%; }
.mcustudio-gui .ms-debug-side { flex-basis: 340px; }
.mcustudio-gui .ms-debug-var-row { display:grid; grid-template-columns: minmax(64px, 40%) 1fr; gap:8px; padding:4px 8px; border-bottom:1px solid var(--dsw-alias-border-l1); font:11px/1.55 ui-monospace,Consolas,monospace; align-items:start; }
.mcustudio-gui .ms-debug-var-name { color:var(--dsw-alias-label-primary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mcustudio-gui .ms-debug-var-val { color:var(--dsw-alias-label-secondary); word-break:break-all; white-space:pre-wrap; cursor:copy; }
.mcustudio-gui .ms-debug-var-val:hover { color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-debug-listhead { padding:7px 8px 3px; font-size:10px; font-weight:600; color:var(--dsw-alias-label-secondary); border-bottom:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); }
.mcustudio-gui .ms-debug-watch-row { padding:7px 8px; display:flex; gap:6px; align-items:center; border-bottom:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-debug-var-mode { display:flex; align-items:center; gap:4px; padding:5px 8px; border-bottom:1px solid var(--dsw-alias-border-l1); font-size:10px; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-debug-var-mode .ms-buildlog-tab { font-size:10px; padding:2px 6px; }
.mcustudio-gui .ms-debug-line-goto { background:rgba(74,126,216,.18); }
.mcustudio-gui .ms-debug-iconbtn { width:28px; height:26px; display:inline-flex; align-items:center; justify-content:center; padding:0; border:1px solid var(--dsw-alias-border-l1); border-radius:5px; background:transparent; color:var(--dsw-alias-label-primary); font-size:14px; line-height:1; cursor:pointer; margin-top:0; }
.mcustudio-gui .ms-debug-iconbtn:hover:not(:disabled) { background:var(--dsw-alias-bg-layer-1); }
.mcustudio-gui .ms-debug-iconbtn:disabled { opacity:.4; cursor:default; }
.mcustudio-gui .ms-debug-var-row { grid-template-columns: minmax(110px, 38%) minmax(0, 1fr); }
.mcustudio-gui .ms-debug-var-val { text-align:left; overflow-wrap:anywhere; }
.mcustudio-gui .ms-debug-var-row-complex { grid-template-columns: 1fr; row-gap:2px; }
.mcustudio-gui .ms-debug-var-row-complex .ms-debug-var-val { grid-column: 1; padding-left: 10px; color: var(--dsw-alias-label-secondary); white-space: pre-wrap; }
.mcustudio-gui .ms-debug-var-row, .mcustudio-gui .ms-debug-var-row-complex { grid-template-columns: minmax(110px, 34%) minmax(0, 1fr); }
.mcustudio-gui .ms-debug-var-val, .mcustudio-gui .ms-debug-var-row-complex .ms-debug-var-val { grid-column: auto; padding-left: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; word-break: normal; overflow-wrap: normal; }
.mcustudio-gui .ms-debug-var-row { grid-template-columns: 14px minmax(100px, 34%) minmax(0, 1fr); }
.mcustudio-gui .ms-debug-var-arrow { width:12px; color:var(--dsw-alias-label-secondary); cursor:pointer; user-select:none; font-size:10px; line-height:1.7; }
.mcustudio-gui .ms-debug-var-child .ms-debug-var-name { color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-debug-var-child .ms-debug-var-val { color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-debug-ctrl .ms-debug-codetext { cursor: pointer; }
.mcustudio-gui .ms-debug-ctrl .ms-debug-codetext:hover { text-decoration: underline; text-underline-offset: 2px; }
.mcustudio-gui .ms-debug-code { background:#1e1e1e; color:#d4d4d4; }
.mcustudio-gui .ms-debug-codetext { color:#d4d4d4; }
.mcustudio-gui .tok-comment { color:#6a9955; }
.mcustudio-gui .tok-keyword { color:#569cd6; }
.mcustudio-gui .tok-type { color:#4ec9b0; }
.mcustudio-gui .tok-string { color:#ce9178; }
.mcustudio-gui .tok-number { color:#b5cea8; }
.mcustudio-gui .tok-func { color:#dcdcaa; }
.mcustudio-gui .tok-macro { color:#c586c0; }
.mcustudio-gui .tok-pre { color:#c586c0; }
.mcustudio-gui .tok-punct { color:#d4d4d4; }
.mcustudio-gui .ms-debug-tree { padding:4px 0; }
.mcustudio-gui .ms-tree-row { display:flex; align-items:center; height:22px; padding:0 6px; margin:0 4px; border-radius:4px; cursor:pointer; white-space:nowrap; overflow:hidden; font-size:12px; color:var(--dsw-alias-label-primary); }
.mcustudio-gui .ms-tree-row:hover { background:#2a2d2e; }
.mcustudio-gui .ms-tree-active { background:#37373d; }
.mcustudio-gui .ms-tree-chev { flex:0 0 12px; width:12px; text-align:center; font-size:9px; color:#c5c5c5; user-select:none; }
.mcustudio-gui .ms-tree-icon { flex:0 0 15px; width:15px; height:15px; margin-right:4px; }
.mcustudio-gui .ms-ftype { flex:0 0 14px; width:14px; margin-right:4px; font:700 9px/1 ui-monospace,Consolas,monospace; text-align:center; }
.mcustudio-gui .ms-ftype[data-ext="c"] { color:#519aba; }
.mcustudio-gui .ms-ftype[data-ext="h"] { color:#a074c4; }
.mcustudio-gui .ms-ftype[data-ext="md"] { color:#519aba; }
.mcustudio-gui .ms-ftype[data-ext="json"] { color:#cbcb41; }
.mcustudio-gui .ms-ftype[data-ext="s"] { color:#cbcb41; }
.mcustudio-gui .ms-ftype[data-ext="txt"] { color:#9da5b4; }
.mcustudio-gui .ms-ftype[data-ext="mcustudio"] { color:#e37933; }
.mcustudio-gui .ms-ftype[data-ext="ld"] { color:#cc3e44; }
.mcustudio-gui .ms-tree-label { overflow:hidden; text-overflow:ellipsis; }
.mcustudio-gui .ms-tree-group { padding-left:10px; margin-left:12px; border-left:1px solid rgba(255,255,255,.07); }
.mcustudio-gui .ms-debug-search { display:flex; align-items:center; gap:4px; margin-left:auto; }
.mcustudio-gui .ms-debug-search .ms-input { width:190px; height:24px; }
.mcustudio-gui .ms-debug-search-count { min-width:40px; text-align:right; font:11px ui-monospace,Consolas,monospace; color:var(--dsw-alias-label-secondary); }
.mcustudio-gui .ms-debug-line-match { background: rgba(234,92,0,.16); }
.mcustudio-gui .ms-debug-line-match-cur { background: rgba(234,92,0,.32); outline: 1px solid rgba(234,92,0,.65); outline-offset: -1px; }
.mcustudio-gui .ms-debug-edit { width:100%; height:100%; box-sizing:border-box; resize:none; border:0; outline:none; background:#1e1e1e; color:#d4d4d4; font:12px/1.55 ui-monospace,Consolas,monospace; padding:6px 10px; tab-size:4; }
.mcustudio-gui .ms-wave-wrap { display:flex; flex-direction:column; min-height:0; overflow:hidden; }
.mcustudio-gui .ms-wave-main { flex:1 1 auto; min-height:0; overflow:hidden; display:flex; flex-direction:column; }
.mcustudio-gui .ms-wave-raw { flex:0 0 auto; min-height:80px; border-top:1px solid var(--dsw-alias-border-l1); display:flex; flex-direction:column; background:#1e1e1e; }
.mcustudio-gui .ms-wave-split { flex:0 0 5px; cursor:row-resize; background:transparent; }
.mcustudio-gui .ms-wave-split:hover { background:rgba(74,126,216,.35); }
.mcustudio-gui .ms-wave-raw-head { flex:0 0 auto; display:flex; align-items:center; justify-content:space-between; padding:3px 8px; font-size:10px; color:var(--dsw-alias-label-secondary); border-bottom:1px solid var(--dsw-alias-border-l1); }
.mcustudio-gui .ms-wave-raw-body { flex:1 1 auto; min-height:0; overflow:auto; padding:2px 0; }
.mcustudio-gui .ms-internal { position:absolute; left:12px; right:12px; bottom:12px; display:flex; flex-wrap:wrap; justify-content:center; gap:4px; max-height:96px; overflow:auto; }
.mcustudio-gui .ms-internal[title] { padding-top:4px; }
.mcustudio-gui .ms-pin-i { flex:0 0 auto; }
.mcustudio-gui .ms-pin-i .ms-pl { min-width:0; height:18px; padding:0 5px; font-size:9px; gap:4px; }
.mcustudio-gui .ms-pin-i .ms-pl .n { font-size:9px; }
.mcustudio-gui .ms-pin-i .ms-af { font-size:8px; padding:2px 4px; max-width:56px; }
.mcustudio-gui .ms-qfp .ms-body { padding:0; box-sizing:border-box; overflow:hidden; }
`
// @part 04-widgets.js — 由 build-client.mjs 拼接；改这里，不要手改 client.js

    function PanelIcon(props) {
      const size = (props && props.size) || 18
      const active = !!(props && props.active)
      const pins = []
      for (let i = 0; i < 3; i++) {
        const p = 8 + i * 4
        pins.push(
          h('path', { key: 't' + i, d: 'M' + p + ' 6V3', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
          h('path', { key: 'b' + i, d: 'M' + p + ' 18v3', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
          h('path', { key: 'l' + i, d: 'M6 ' + p + 'H3', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
          h('path', { key: 'r' + i, d: 'M18 ' + p + 'h3', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' })
        )
      }
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, style: { display: 'block', color: 'inherit' } },
        h('rect', { x: 6, y: 6, width: 12, height: 12, rx: 2, fill: 'none', stroke: 'currentColor', strokeWidth: active ? 2 : 1.6 }),
        h('rect', { x: 10.2, y: 10.2, width: 3.6, height: 3.6, rx: 0.6, fill: 'currentColor' }),
        pins
      )
    }

    /** 模板缓存缺失时自动下载一次再重试原请求（并发请求共享同一次下载） */
    let templateHealPromise = null
    const healTemplate = (err, retry, healed) => {
      const msg = String((err && err.message) || err)
      const templateErr = /模板未就绪|型号配置不存在|模板根/.test(msg)
      const m = msg.match(/vendor[=:：]\s*([A-Za-z0-9_]+)/) || msg.match(/[\\/]vendor[\\/]([A-Za-z0-9_]+)/)
      if (!templateErr || !m || healed) return Promise.reject(err)
      const emitHeal = function (detail) {
        try {
          window.dispatchEvent(new CustomEvent('mcustudio-template-heal', { detail: detail }))
        } catch (e) { /* ignore */ }
      }
      if (!templateHealPromise) {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
        const timer = ctrl ? setTimeout(function () { ctrl.abort() }, 180000) : null
        emitHeal({ active: true, vendor: m[1], startedAt: Date.now() })
        templateHealPromise = fetch(API + '/template/update', {
          method: 'POST',
          signal: ctrl ? ctrl.signal : undefined,
          headers: {
            'content-type': 'application/json',
            'x-mcustudio-token': TOKEN || '',
            'x-mcustudio-client': 'web',
            accept: 'application/json'
          },
          body: JSON.stringify({ vendor: m[1] })
        })
          .then(function (r) { return r.json().catch(function () { return null }) })
          .then(function (v) {
            if (!v || v.ok === false) throw err
            return v
          })
          .finally(function () {
            if (timer) clearTimeout(timer)
            templateHealPromise = null
            emitHeal({ active: false, vendor: m[1] })
          })
      }
      return templateHealPromise.then(function () { return retry() }).catch(function () { return Promise.reject(err) })
    }

    const fetchJsonOnce = (path) =>
      fetch(path, { headers: { accept: 'application/json' } }).then((r) =>
        r.text().then((text) => {
          let body = null
          try {
            body = text ? JSON.parse(text) : null
          } catch (_) {
            body = null
          }
          if (!r.ok) throw new Error(
            translateHostMessage(
              body && body.error ? body.error + '（' + path + ' HTTP ' + r.status + '）' : path + ' → HTTP ' + r.status
            )
          )
          return body
        })
      )

    const fetchJson = (path, healed) =>
      fetchJsonOnce(path).catch(function (e) {
        return healTemplate(e, function () { return fetchJson(path, true) }, healed)
      })

    const postJsonOnce = (path, body) =>
      fetch(path, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-mcustudio-token': TOKEN || '',
          'x-mcustudio-client': 'web',
          accept: 'application/json'
        },
        body: JSON.stringify(body)
      }).then((r) =>
        r.json().then((value) => {
          if (!r.ok) throw new Error(translateHostMessage((value && value.error) || 'HTTP ' + r.status))
          return value
        })
      )

    const postJson = (path, body, healed) =>
      postJsonOnce(path, body).catch(function (e) {
        return healTemplate(e, function () { return postJson(path, body, true) }, healed)
      })

    /** 下拉的 value 是字符串；写回前按 rawOptions 还原原始类型（boolean/number） */
    const coerceValue = (text, raws) => {
      const list = raws || []
      for (let i = 0; i < list.length; i++) {
        if (String(list[i].value) === text) return list[i].value
      }
      return text
    }

    /** 布尔控件（模板 type=checkbox/switch） */
    function BoolInput(props) {
      return h(
        'label',
        { className: 'ms-check' },
        h('input', {
          type: 'checkbox',
          checked: !!props.value,
          disabled: props.disabled,
          onChange: function (e) {
            props.onCommit(e.target.checked, e.target.checked ? '开' : '关')
          }
        }),
        h('span', null, props.value ? '开' : '关')
      )
    }

    /** 文本/数值控件（模板 type=input/text/number）；Enter 或失焦提交 */
    function TextInput(props) {
      const initial = props.value === undefined || props.value === null ? '' : String(props.value)
      const st = React.useState(initial)
      const local = st[0]
      const setLocal = st[1]
      React.useEffect(
        function () {
          setLocal(props.value === undefined || props.value === null ? '' : String(props.value))
        },
        [props.value]
      )
      const commit = function () {
        const cur = props.value === undefined || props.value === null ? '' : String(props.value)
        if (local === cur) return
        if (props.numeric) {
          const n = Number(local)
          if (!Number.isFinite(n)) return
          props.onCommit(n)
        } else {
          props.onCommit(local)
        }
      }
      return h('input', {
        className: 'ms-input',
        type: props.numeric ? 'number' : 'text',
        value: local,
        disabled: props.disabled,
        onChange: function (e) {
          setLocal(e.target.value)
        },
        onBlur: commit,
        onKeyDown: function (e) {
          if (e.key === 'Enter') e.currentTarget.blur()
        }
      })
    }

    function Select(props) {      return h(
        'select',
        {
          value: props.value,
          disabled: props.disabled,
          onChange: function (e) {
            props.onPick(e.target.value)
          }
        },
        props.options.map(function (o) {
          return h('option', { key: String(o.value), value: String(o.value) }, o.label)
        })
      )
    }

    // ---- 引脚矩阵：CSS 四边行列表（对齐 VS Code 扩展 PinView 的布局）----
    // 引脚图的设计尺寸；实际渲染按容器宽度等比缩放
    const QFP_DESIGN_W = 700
    const QFP_DESIGN_H = 640

// @part 05-pins.js — 由 build-client.mjs 拼接；改这里，不要手改 client.js
    function PinsTab(props) {
      const d = props.data.pins
      const matrix = props.data.matrix
      const modeState = React.useState('matrix')
      const mode = modeState[0]
      const setMode = modeState[1]
      const menuState = React.useState(null)
      const menu = menuState[0]
      const setMenu = menuState[1]
      const queryState = React.useState('')
      const query = queryState[0]
      const setQuery = queryState[1]
      /** 搜索：匹配引脚名或已分配的 AF 名（对齐扩展 PinView 的 searchMatch） */
      const matches = function (p) {
        const q = query.trim().toLowerCase()
        if (!q) return true
        const name = String(p.name || p.pin || '').toLowerCase()
        const af = String(p.af || '').toLowerCase()
        return name.indexOf(q) >= 0 || af.indexOf(q) >= 0
      }
      const wrapRef = React.useRef(null)
      const bodyRef = React.useRef(null)
      /** 当前封装的设计尺寸（来自 QFW/QFH），供自动适配使用；避免引用渲染后段变量 */
      const designRef = React.useRef({ w: 700, h: 640 })

      // 滚轮缩放（对齐扩展 DragZoom 的滚轮行为；原生监听才能 preventDefault）
      React.useEffect(function () {
        const el = bodyRef.current
        if (!el) return
        const onWheel = function (e) {
          // 复用功能菜单打开时，滚轮应滚动菜单而不是缩放矩阵
          const target = e.target
          if (target && target.closest && target.closest('.ms-afmenu')) return
          // 触控板双指捏合（Ctrl+wheel）与 Ctrl+滚轮也一并接管，避免浏览器页面缩放
          e.preventDefault()
          e.stopPropagation()
          const now = Date.now()
          if (now - __msWheelZoomAt < 200) return
          __msWheelZoomAt = now
          // 只按方向走固定一档（不看 deltaY 大小），保证一次滚轮 = 一档
          const factor = e.deltaY > 0 ? 1 / 1.1 : 1.1
          setZoom(function (z) {
            return Math.min(1.8, Math.max(0.4, Math.round(z * factor * 1000) / 1000))
          })
        }
        el.addEventListener('wheel', onWheel, { passive: false })
        return function () {
          el.removeEventListener('wheel', onWheel)
        }
      }, [])
      const outerRef = React.useRef(null)
      const scaleStore = React.useState(1)
      const scale = scaleStore[0]
      const setScale = scaleStore[1]
      const zoomStore = React.useState(1)
      const zoom = zoomStore[0]
      const setZoom = zoomStore[1]
      /** 自动适配 × 手动缩放 */
      const eff = Math.max(0.3, Math.min(2, scale * zoom))
      // 拖拽平移（扩展 DragZoom 的最小等价实现：拖空白处平移，双击复位）
      const panState = React.useState({ x: 0, y: 0 })
      const pan = panState[0]
      const setPan = panState[1]
      const dragState = React.useState(false)
      const dragging = dragState[0]
      const setDragging = dragState[1]
      const dragRef = React.useRef({ active: false, sx: 0, sy: 0, bx: 0, by: 0 })
      const panHandlers = {
        onPointerDown: function (e) {
          const t = e.target
          if (t && t.closest && t.closest('.ms-pl, .ms-af, .ms-afmenu, .ms-enable')) return
          dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, bx: pan.x, by: pan.y }
          setDragging(true)
          try {
            e.currentTarget.setPointerCapture(e.pointerId)
          } catch (_) {
            /* noop */
          }
        },
        onPointerMove: function (e) {
          const d = dragRef.current
          if (!d.active) return
          setPan({ x: d.bx + (e.clientX - d.sx), y: d.by + (e.clientY - d.sy) })
        },
        onPointerUp: function (e) {
          if (!dragRef.current.active) return
          dragRef.current.active = false
          setDragging(false)
          try {
            e.currentTarget.releasePointerCapture(e.pointerId)
          } catch (_) {
            /* noop */
          }
        },
        onDoubleClick: function () {
          setPan({ x: 0, y: 0 })
          setZoom(1)
        }
      }

      // 自动适配：只用「面板宽度 + 矩阵可视区高度」计算，观察面板根元素。
      // 旧实现观察矩阵自身：内容宽度随缩放变化 → 观察回调再改 scale → 正反馈，滚一格会跳到 100%+。
      React.useEffect(function () {
        const el = outerRef.current
        if (!el) return
        const measure = function () {
          const host = el.closest('.mcustudio-gui')
          const bodyEl = el.closest('.ms-pins-body')
          const w = (host ? host.clientWidth : el.clientWidth) - 8
          const h = (bodyEl ? bodyEl.clientHeight : 600) - 16
          const d = designRef.current || { w: 700, h: 640 }
          const byW = w / d.w
          const byH = h / d.h
          const next = Math.min(1, Math.max(0.3, Math.min(byW, byH)))
          setScale(Number.isFinite(next) ? Math.round(next * 1000) / 1000 : 1)
        }
        measure()
        let ro = null
        if (typeof ResizeObserver !== 'undefined') {
          const host = el.closest('.mcustudio-gui')
          if (host) {
            ro = new ResizeObserver(measure)
            ro.observe(host)
          }
        }
        window.addEventListener('resize', measure)
        return function () {
          window.removeEventListener('resize', measure)
          if (ro) ro.disconnect()
        }
      }, [mode])

      // 点空白处关闭菜单
      React.useEffect(
        function () {
          if (!menu) return
          const onDown = function (e) {
            const el = document.querySelector('.mcustudio-gui .ms-afmenu')
            if (el && el.contains(e.target)) return
            setMenu(null)
          }
          document.addEventListener('pointerdown', onDown, true)
          return function () {
            document.removeEventListener('pointerdown', onDown, true)
          }
        },
        [menu]
      )

      const openMenu = function (e, p) {
        const wrap = wrapRef.current
        if (!wrap) return
        const r = e.currentTarget.getBoundingClientRect()
        const wr = wrap.getBoundingClientRect()
        let x = r.right - wr.left + 6
        // 右侧放不下就翻到左边
        if (x + 200 > wr.width) x = Math.max(0, r.left - wr.left - 206)
        setMenu({ pin: p, x: x, y: Math.max(0, r.top - wr.top - 4), items: null })
        fetchJson(API + '/pin_options?pin=' + encodeURIComponent(p.name))
          .then(function (o) {
            const list = Array.isArray(o && o.af) ? o.af : []
            setMenu(function (m) {
              return m && m.pin.name === p.name ? Object.assign({}, m, { items: list }) : m
            })
          })
          .catch(function () {
            setMenu(function (m) {
              return m && m.pin.name === p.name ? Object.assign({}, m, { items: [] }) : m
            })
          })
      }

      const pick = function (af) {
        if (!menu) return
        const p = menu.pin
        setMenu(null)
        props.onWrite(API + '/pin', { pin: p.name, af: af }, p.name + ' → ' + af)
      }

      const head = h(
        'div',
        { className: 'ms-note', style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
        h('span', null, '已用 ' + d.usedCount + ' / 共 ' + d.total + ' 个引脚' + (matrix ? '' : '（矩阵数据缺失，退回表格）')),
        h('input', {
          className: 'ms-search',
          style: { width: 150, margin: 0 },
          placeholder: '搜索引脚 / 功能…',
          value: query,
          onChange: function (e) {
            setQuery(e.target.value)
          }
        }),
        query
          ? h(
              'span',
              { className: 'ms-note', style: { margin: 0 } },
              '命中 ' +
                (matrix ? (matrix.pins || []).filter(matches).length : rows.filter(matches).length) +
                ' 个'
            )
          : null,
        h(
          'span',
          { style: { marginLeft: 'auto', display: 'flex', gap: 4 } },
          ['matrix', 'table'].map(function (m) {
            return h(
              'button',
              {
                key: m,
                type: 'button',
                className: 'ms-tab',
                'data-active': mode === m ? '1' : '0',
                onClick: function () {
                  setMode(m)
                }
              },
              m === 'matrix' ? '矩阵' : '表格'
            )
          })
        )
      )

      const rows = d.pins || []
      const opts = props.data.pinOptions || {}

      if (mode === 'table' || !matrix) {
        return h(
          'div',
          null,
          head,
          h(
            'table',
            null,
            h('thead', null, h('tr', null, ['引脚', '端口', '封装脚', 'AF 功能', '来源', '锁定'].map(function (t) {
              return h('th', { key: t }, t)
            }))),
            h(
              'tbody',
              null,
              rows.filter(matches).map(function (p) {
                const list = opts[p.pin] && opts[p.pin].af ? opts[p.pin].af : null
                return h(
                  'tr',
                  { key: p.pin },
                  h('td', null, h('code', null, p.pin)),
                  h('td', null, p.port || '—'),
                  h('td', null, p.packagePin == null ? '—' : p.packagePin),
                  h(
                    'td',
                    null,
                    list
                      ? h(Select, {
                          value: p.af,
                          disabled: props.busy,
                          options: list.map(function (a) {
                            return { label: a.name, value: a.name }
                          }),
                          onPick: function (af) {
                            if (af !== p.af) props.onWrite(API + '/pin', { pin: p.pin, af: af }, p.pin + ' → ' + af)
                          }
                        })
                      : p.af
                  ),
                  h('td', null, p.source || 'history'),
                  h('td', null, p.locked ? '是' : '否')
                )
              })
            )
          )
        )
      }

      // 按模板 pins 的 dir 分边：left/right/up/down（up=上排，down=下排）
      const sideOf = function (d) {
        if (d === 'internal') return 'internal'
        return d === 'up' ? 'top' : d === 'down' ? 'bottom' : d === 'right' ? 'right' : 'left'
      }
      const sidePins = { left: [], bottom: [], right: [], top: [], internal: [] }
      ;(matrix.pins || []).forEach(function (p) {
        sidePins[sideOf(p.dir)].push(p)
      })
      sidePins.left.sort(function (a, b) { return (a.packagePin || 0) - (b.packagePin || 0) })
      sidePins.bottom.sort(function (a, b) { return (a.packagePin || 0) - (b.packagePin || 0) })
      sidePins.right.sort(function (a, b) { return (b.packagePin || 0) - (a.packagePin || 0) })
      sidePins.top.sort(function (a, b) { return (b.packagePin || 0) - (a.packagePin || 0) })
      sidePins.internal.sort(function (a, b) { return (a.packagePin || 0) - (b.packagePin || 0) })
      const seq = sidePins
      const CELL = 24
      const VERT_LEN = Math.max(360, Math.max(seq.left.length, seq.right.length) * CELL)
      const SIDE_LEN = Math.max(360, Math.max(seq.top.length, seq.bottom.length) * CELL)
      const QFW = SIDE_LEN + 340
      // 上/下排引脚是竖排的（高约 80px），要额外留空间，否则会压到体/底部工具栏
      const QFH = VERT_LEN + 220
      designRef.current = { w: QFW, h: QFH }

      const pinRow = function (p, side) {
        if (!p) return null
        const used = !!p.af
        const open = menu && menu.pin && menu.pin.name === p.name
        const hit = matches(p)
        // 脚号朝向芯片体：左/上 = 名字在前，右/下 = 脚号在前
        const num = h('span', { className: 'n', key: 'n' }, String(p.packagePin))
        const nm = h('span', { className: 'nm', key: 'm' }, p.name)
        const afNames =
          Array.isArray(p.alternates) && p.alternates.length ? p.alternates : p.af ? [p.af] : []
        const plate = h(
          'button',
          {
            key: 'plate',
            type: 'button',
            className: 'ms-pl',
            'data-used': used ? '1' : '0',
            'data-on': open ? '1' : '0',
            title:
              'P' +
              p.packagePin +
              ' ' +
              p.name +
              (afNames.length ? ' → ' + afNames.join(' / ') : '（未使用）') +
              (p.locked ? '（已锁定）' : ''),
            onClick: function (ev) {
              openMenu(ev, p)
            }
          },
          side === 'r' || side === 'b' || side === 't' ? [num, nm] : [nm, num]
        )
        const lock = p.locked ? h('span', { className: 'ms-lock', key: 'lock', title: '已锁定' }, '🔒') : null
        const af = afNames.length
          ? h(
              'span',
              { className: 'ms-afs', key: 'af' },
              afNames.map(function (name) {
                return h('span', { className: 'ms-af', key: name, title: name }, name)
              })
            )
          : null
        return h(
          'div',
          {
            key: p.name,
            className: 'ms-pin ms-pin-' + side,
            style: query && !hit ? { opacity: 0.18, pointerEvents: 'none' } : null
          },
          side === 'l'
            ? [af, lock, plate]
            : side === 'r'
              ? [lock, plate, af]
              : side === 't'
                ? [af, plate]
                : [plate, af]
        )
      }

      const edge = function (side, style) {
        return h(
          'div',
          { className: 'ms-edge ms-edge-' + side[0], style: style },
          seq[side].map(function (p) {
            return pinRow(p, side[0])
          })
        )
      }

      const menuEl =
        menu && menu.pin
          ? h(
              'div',
              {
                className: 'ms-afmenu',
                style: {
                  position: 'absolute',
                  left: menu.x,
                  top: menu.y,
                  zIndex: 30,
                  minWidth: 172,
                  maxHeight: 260,
                  overflow: 'auto',
                  padding: 4,
                  borderRadius: 8,
                  border: '1px solid var(--dsw-alias-border-l2)',
                  background: 'var(--dsw-alias-bg-overlay)',
                  boxShadow: '0 6px 18px rgba(0,0,0,0.18)'
                }
              },
              h(
                'div',
                { className: 'ms-note', style: { margin: '0 0 4px', padding: '2px 6px', fontSize: 11 } },
                menu.pin.name + ' · P' + (menu.pin.packagePin == null ? '?' : menu.pin.packagePin)
              ),
              menu.items === null
                ? h('div', { className: 'ms-note', style: { margin: 0, padding: '4px 6px' } }, '读取可选项…')
                : menu.items.length === 0
                  ? h('div', { className: 'ms-note', style: { margin: 0, padding: '4px 6px' } }, '该引脚没有可用 AF')
                  : (function () {
                      const alts = Array.isArray(menu.pin.alternates) ? menu.pin.alternates : []
                      const isActiveName = function (it) {
                        return (
                          alts.includes(it.name) ||
                          menu.pin.alternate === it.name ||
                          menu.pin.af === it.name ||
                          menu.pin.af === it.value
                        )
                      }
                      // 共享组里只要已选中任意一项，同组其余项才显示「+」
                      const activeNames = new Set(menu.items.filter(isActiveName).map((it) => it.name))
                      return menu.items.map(function (item) {
                      const isReset = item.name === 'Reset_State' || item.value === '-1'
                      const active = isActiveName(item)
                      const shared = !!item.share_group
                      const groupActive = shared
                        ? menu.items.some(function (it) {
                            return String(it.share_group) === String(item.share_group) && activeNames.has(it.name)
                          })
                        : false
                      const disabled = isReset && !menu.pin.af
                      return h(
                        'button',
                        {
                          key: item.name,
                          type: 'button',
                          disabled: disabled || props.busy,
                          style: {
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            width: '100%',
                            textAlign: 'left',
                            font: 'inherit',
                            padding: '3px 6px',
                            border: 'none',
                            borderRadius: 4,
                            cursor: disabled ? 'default' : 'pointer',
                            opacity: disabled ? 0.45 : 1,
                            background: active ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
                            color: active ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-label-primary)'
                          },
                          onMouseEnter: function (ev) {
                            if (!disabled) ev.currentTarget.style.background = 'var(--dsw-alias-bg-layer-1)'
                          },
                          onMouseLeave: function (ev) {
                            ev.currentTarget.style.background = active ? 'var(--dsw-alias-bg-layer-2)' : 'transparent'
                          },
                          onClick: function () {
                            if (active && !shared) {
                              setMenu(null)
                              return
                            }
                            // 共享项：允许继续点击其它共享选项（模板按 is_multiple 处理）
                            pick(item.name)
                          }
                        },
                        h(
                          'span',
                          {
                            className: 'ms-af-mark' + (shared && groupActive && !active ? ' ms-af-mark-share' : ''),
                            title: shared ? '共享组：' + item.share_group : undefined
                          },
                          active ? '✓' : isReset ? '⨯' : shared && groupActive ? '+' : ''
                        ),
                        h('span', { style: { flex: 1 } }, item.name)
                      )
                    })
                    })()
            )
          : null

      return h(
        'div',
        { className: 'ms-pins' },
        h(
          'div',
          Object.assign(
            { ref: bodyRef, className: 'ms-pins-body', 'data-drag': dragging ? '1' : '0' },
            panHandlers
          ),
          h(
            'div',
            { ref: wrapRef, style: { position: 'relative', width: '100%' } },
            h(
              'div',
              { ref: outerRef, style: { width: '100%' } },
            h(
              'div',
              {
                style: {
                  width: QFW * eff,
                  height: QFH * eff,
                  margin: '0 auto',
                  position: 'relative'
                }
              },
              h(
                'div',
                {
                  style: {
                    width: QFW,
                    height: QFH,
                    transform: 'translate(' + pan.x + 'px,' + pan.y + 'px) scale(' + eff + ')',
                    transformOrigin: 'top left',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }
                },
                h(
                  'div',
                  { className: 'ms-qfp' },
                  edge('top', { width: SIDE_LEN + 'px' }),
                  h(
                    'div',
                    { className: 'ms-qrow' },
                    edge('left', { height: VERT_LEN + 'px' }),
                    h(
                      'div',
                      {
                        className: 'ms-body',
                        style: { width: SIDE_LEN + 'px', height: VERT_LEN + 'px', flex: '0 0 ' + SIDE_LEN + 'px' }
                      },
                      h('span', { className: 'ms-pin1', title: 'Pin 1' }),
                      h('div', { className: 'ms-brand' }, 'McuStudio'),
                      h('div', { className: 'ms-cname' }, matrix.project ? matrix.project.chip : ''),
                      h('div', { className: 'ms-cpkg' }, matrix.project ? matrix.project.packageName : '')
                    ),
                    edge('right')
                  ),
                  edge('bottom', { width: SIDE_LEN + 'px' })
                )
              )
            )
          ),
          menuEl
        )
        ),
        h(
          'div',
          { className: 'ms-pins-foot ms-pins-foot-merged' },
          // 状态 + 搜索 + 视图切换都并到底部一条工具栏，画布占满上方
          head,
          h(
          'div',
          { className: 'ms-zoombar' },
          h(
            'button',
            {
              type: 'button',
              onClick: function () {
                setZoom(1)
              }
            },
            '适应'
          ),
          h(
            'button',
            {
              type: 'button',
              onClick: function () {
                setZoom(function (z) {
                  return Math.min(2, z * 1.15)
                })
              }
            },
            '＋'
          ),
          h('span', { className: 'ms-pct' }, Math.round(eff * 100) + '%'),
          h(
            'button',
            {
              type: 'button',
              onClick: function () {
                setZoom(function (z) {
                  return Math.max(0.4, z / 1.15)
                })
              }
            },
            '－'
          )
        )
        )
      )
    }

    // ---- 时钟图（P1：只读拓扑 + 缩放/平移/适应；数据来自 /clock_graph） ----
    // ---- 时钟图（P2：频率药丸 + mux 候选 + 点击改值） ----
// @part 06-clock.js — 由 build-client.mjs 拼接；改这里，不要手改 client.js
    function ClockGraph(props) {
      const boxState = React.useState({ w: 0, h: 0 })
      const box = boxState[0]
      const setBox = boxState[1]
      const graphState = React.useState({ status: 'loading', error: '', data: null })
      const graph = graphState[0]
      const setGraph = graphState[1]
      const zoomState = React.useState(1)
      const zoom = zoomState[0]
      const setZoom = zoomState[1]
      const panState = React.useState({ x: 0, y: 0 })
      const pan = panState[0]
      const setPan = panState[1]
      const dragState = React.useState(false)
      const dragging = dragState[0]
      const setDragging = dragState[1]
      const selState = React.useState('')
      const sel = selState[0]
      const setSel = selState[1]
      const qState = React.useState('')
      const query = qState[0]
      const setQuery = qState[1]
      const hitIdxState = React.useState(0)
      const hitIdx = hitIdxState[0]
      const setHitIdx = hitIdxState[1]
      const hoverState = React.useState('')
      const hover = hoverState[0]
      const setHover = hoverState[1]
      const errState = React.useState('')
      const err = errState[0]
      const setErr = errState[1]
      const menuState = React.useState(null)
      const menu = menuState[0]
      const setMenu = menuState[1]
      const dragRef = React.useRef({ active: false, sx: 0, sy: 0, bx: 0, by: 0 })
      const boxRef = React.useRef(null)

      const loadGraph = React.useCallback(function () {
        return fetchJson(API + '/clock_graph')
          .then(function (d) {
            setGraph({ status: 'ok', error: '', data: d })
          })
          .catch(function (e) {
            setGraph({ status: 'error', error: String((e && e.message) || e), data: null })
          })
      }, [])

      React.useEffect(function () {
        loadGraph()
      }, [loadGraph])

      React.useEffect(function () {
        const el = boxRef.current
        if (!el) return
        const ro = new ResizeObserver(function (entries) {
          const r = entries[0].contentRect
          setBox({ w: r.width, h: r.height })
        })
        ro.observe(el)
        return function () {
          ro.disconnect()
        }
      }, [])

      const geom = React.useMemo(
        function () {
          const d = graph.data
          if (!d || !d.nodes || !d.nodes.length) return null
          let minx = Infinity
          let miny = Infinity
          let maxx = -Infinity
          let maxy = -Infinity
          const byId = {}
          d.nodes.forEach(function (n) {
            byId[n.id] = n
            minx = Math.min(minx, n.position.x)
            miny = Math.min(miny, n.position.y)
            maxx = Math.max(maxx, n.position.x + n.size.width)
            maxy = Math.max(maxy, n.position.y + n.size.height)
          })
          const padLeft = 150
          const padTop = 26
          const padRight = 170
          const padBottom = 30
          minx -= padLeft
          miny -= padTop
          const w = maxx - minx + padRight
          const h = maxy - miny + padBottom
          const anchors = {}
          d.nodes.forEach(function (n) {
            const map = {}
            const groups = {}
            const items = (n.ports && n.ports.items) || []
            items.forEach(function (it) {
              const g = it.group || 'right'
              ;(groups[g] = groups[g] || []).push(it.id)
            })
            Object.keys(groups).forEach(function (g) {
              const ids = groups[g]
              ids.forEach(function (pid, i) {
                const k = (i + 0.5) / ids.length
                if (g === 'left') map[pid] = [n.position.x, n.position.y + n.size.height * k]
                else if (g === 'right') map[pid] = [n.position.x + n.size.width, n.position.y + n.size.height * k]
                else if (g === 'top') map[pid] = [n.position.x + n.size.width * k, n.position.y]
                else map[pid] = [n.position.x + n.size.width * k, n.position.y + n.size.height]
              })
            })
            anchors[n.id] = map
          })
          return { minx: minx, miny: miny, w: w, h: h, byId: byId, anchors: anchors }
        },
        [graph.data]
      )

      // 频率解析：优先 outclk → 文本数值 → 沿 inid 向上取上游，再按分频/倍频折算
      const freqOf = React.useMemo(
        function () {
          const byId = {}
          const byCell = {}
          const d = graph.data
          if (!d) return function () { return null }
          ;(d.nodes || []).forEach(function (n) {
            byId[n.id] = n
            const cid = (n._data || {}).id
            if (cid) byCell[cid] = n
          })
          const ratio = function (v) {
            let m = /^div(\d+)$/.exec(v)
            if (m) return ['/', Number(m[1])]
            m = /^mul(\d+)$/.exec(v)
            if (m) return ['*', Number(m[1])]
            m = /^\/(\d+)$/.exec(v)
            if (m) return ['/', Number(m[1])]
            m = /^×(\d+)$/.exec(v)
            if (m) return ['*', Number(m[1])]
            return null
          }
          const cache = {}
          const visiting = {}
          const walk = function (id, depth) {
            if (!id || depth > 16) return null
            if (Object.prototype.hasOwnProperty.call(cache, id)) return cache[id]
            if (visiting[id]) return null
            visiting[id] = 1
            const n = byId[id]
            let hz = null
            if (n) {
              const dd = n._data || {}
              if (typeof dd.outclk === 'number' && dd.outclk > 0) hz = dd.outclk
              else if (dd.type === 'text') {
                const raw = String(dd.value === undefined || dd.value === null ? '' : dd.value)
                if (/^\d{3,}$/.test(raw)) hz = Number(raw)
                else if (dd.inid && byCell[dd.inid]) hz = walk(byCell[dd.inid].id, depth + 1)
              } else if (dd.type === 'mux') {
                const opts = dd.options || []
                let sel = null
                for (let i = 0; i < opts.length; i++) {
                  if (String(opts[i].value) === String(dd.value)) {
                    sel = opts[i]
                    break
                  }
                }
                if (!sel) {
                  for (let i = 0; i < opts.length; i++) {
                    if (String(opts[i].label) === String(dd.value)) {
                      sel = opts[i]
                      break
                    }
                  }
                }
                if (sel) {
                  if (typeof sel.inclk === 'number' && sel.inclk > 0) hz = sel.inclk
                  else if (sel.inid && byCell[sel.inid]) hz = walk(byCell[sel.inid].id, depth + 1)
                }
              } else if (dd.type === 'select') {
                let up = null
                if (dd.inid && byCell[dd.inid]) up = walk(byCell[dd.inid].id, depth + 1)
                const opts = dd.options || []
                let sel = null
                for (let i = 0; i < opts.length; i++) {
                  if (String(opts[i].value) === String(dd.value)) {
                    sel = opts[i]
                    break
                  }
                }
                const r = sel ? ratio(String(sel.value)) : null
                if (up) hz = r ? (r[0] === '/' ? Math.round(up / r[1]) : Math.round(up * r[1])) : up
              }
            }
            delete visiting[id]
            cache[id] = hz
            return hz
          }
          return function (id) {
            return walk(id, 0)
          }
        },
        [graph.data]
      )

      // disabled / readonly：自身 disabled=true，或上游（inid）disabled 则连带 disabled
      const stateOf = React.useMemo(
        function () {
          const byId = {}
          const byCell = {}
          const d = graph.data
          if (!d) return function () { return { disabled: false, readonly: false } }
          ;(d.nodes || []).forEach(function (n) {
            byId[n.id] = n
            const cid = (n._data || {}).id
            if (cid) byCell[cid] = n
          })
          const cache = {}
          const visiting = {}
          const dis = function (id) {
            if (!id) return false
            if (Object.prototype.hasOwnProperty.call(cache, id)) return cache[id]
            if (visiting[id]) return false
            visiting[id] = 1
            const n = byId[id]
            let r = false
            if (n) {
              const dd = n._data || {}
              if (dd.disabled === true) r = true
              else if (dd.inid && byCell[dd.inid]) r = dis(byCell[dd.inid].id)
            }
            delete visiting[id]
            cache[id] = r
            return r
          }
          return function (id) {
            const n = byId[id]
            const dd = (n && n._data) || {}
            return { disabled: dis(id), readonly: dd.readonly === true }
          }
        },
        [graph.data]
      )

      const nameOf = function (n) {
        const d = n._data || {}
        return String(d.label || d.id || n.id)
      }
      const hits = React.useMemo(
        function () {
          const q = query.trim().toLowerCase()
          if (!q) return []
          return (graph.data ? graph.data.nodes : [])
            .filter(function (n) {
              const d = n._data || {}
              return (
                String(d.label || '').toLowerCase().indexOf(q) >= 0 ||
                String(d.id || '').toLowerCase().indexOf(q) >= 0 ||
                String(d.nodeId || '').toLowerCase().indexOf(q) >= 0
              )
            })
            .map(function (n) {
              return n.id
            })
        },
        [query, graph.data]
      )
      const hitSet = React.useMemo(function () {
        const s = {}
        hits.forEach(function (id) {
          s[id] = 1
        })
        return s
      }, [hits])

      // hover：沿 inid + 边表求上下游，得到相关节点与相关边
      const hoverInfo = React.useMemo(
        function () {
          if (!hover || !graph.data) return null
          const d = graph.data
          const byUuid = {}
          const byCell = {}
          ;(d.nodes || []).forEach(function (n) {
            byUuid[n.id] = n
            const cid = (n._data || {}).id
            if (cid) byCell[cid] = n
          })
          const cellOf = function (uuid) {
            const n = byUuid[uuid]
            return (n && n._data && n._data.id) || null
          }
          const parentCell = function (cell) {
            const n = byCell[cell]
            return (n && n._data && n._data.inid) || null
          }
          const children = {}
          ;(d.nodes || []).forEach(function (n) {
            const dd = n._data || {}
            if (dd.id && dd.inid && byCell[dd.inid]) (children[dd.inid] = children[dd.inid] || []).push(dd.id)
          })
          const cells = {}
          const start = cellOf(hover)
          if (start) {
            let cur = start
            let guard = 0
            while (cur && guard++ < 32) {
              cells[cur] = 1
              cur = parentCell(cur)
            }
            const stack = [start]
            let guard2 = 0
            while (stack.length && guard2++ < 512) {
              const c = stack.pop()
              ;(children[c] || []).forEach(function (ch) {
                if (!cells[ch]) {
                  cells[ch] = 1
                  stack.push(ch)
                }
              })
            }
          }
          const uuids = {}
          uuids[hover] = 1
          ;(d.nodes || []).forEach(function (n) {
            const dd = n._data || {}
            if (dd.id && cells[dd.id]) uuids[n.id] = 1
          })
          const edgeIdx = {}
          ;(d.edges || []).forEach(function (e, i) {
            const sc = cellOf((e.source || {}).cell)
            const tc = cellOf((e.target || {}).cell)
            if ((sc && cells[sc]) || (tc && cells[tc])) edgeIdx[i] = 1
          })
          return { uuids: uuids, edgeIdx: edgeIdx }
        },
        [hover, graph.data]
      )

      const centerOn = function (uuid) {
        if (!geom || !box.w) return
        const n = geom.byId[uuid]
        if (!n) return
        const cx = (n.position.x + n.size.width / 2 - geom.minx) * eff
        const cy = (n.position.y + n.size.height / 2 - geom.miny) * eff
        setPan({ x: box.w / 2 - cx, y: box.h / 2 - cy })
      }
      const stepHit = function (dir) {
        if (!hits.length) return
        const next = (hitIdx + dir + hits.length) % hits.length
        setHitIdx(next)
        centerOn(hits[next])
      }
      React.useEffect(
        function () {
          if (query && hits.length) {
            setHitIdx(0)
            centerOn(hits[0])
          }
        },
        [query, hits.length]
      )

      const fitScale = geom && box.w && box.h ? Math.min(box.w / geom.w, box.h / geom.h) : 0.45
      const eff = Math.max(0.05, fitScale * zoom)

      React.useEffect(function () {
        const el = boxRef.current
        if (!el) return
        const onWheel = function (e) {
          // 捏合/Ctrl+滚轮也接管，避免浏览器页面缩放
          e.preventDefault()
          e.stopPropagation()
          const now = Date.now()
          if (now - __msWheelZoomAt < 200) return
          __msWheelZoomAt = now
          const factor = e.deltaY > 0 ? 1 / 1.1 : 1.1
          setZoom(function (prev) {
            return Math.max(0.2, Math.min(6, Math.round(prev * factor * 1000) / 1000))
          })
        }
        el.addEventListener('wheel', onWheel, { passive: false })
        return function () {
          el.removeEventListener('wheel', onWheel)
        }
      }, [])

      const panHandlers = {
        onPointerDown: function (e) {
          const target = e.target
          if (target && target.closest && target.closest('.ms-clock-node, .ms-clock-menu')) return
          dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, bx: pan.x, by: pan.y }
          setDragging(true)
          try {
            e.currentTarget.setPointerCapture(e.pointerId)
          } catch (_) {
            /* noop */
          }
        },
        onPointerMove: function (e) {
          const d = dragRef.current
          if (!d.active) return
          setPan({ x: d.bx + (e.clientX - d.sx), y: d.by + (e.clientY - d.sy) })
        },
        onPointerUp: function (e) {
          if (!dragRef.current.active) return
          dragRef.current.active = false
          setDragging(false)
          try {
            e.currentTarget.releasePointerCapture(e.pointerId)
          } catch (_) {
            /* noop */
          }
        },
        onDoubleClick: function () {
          setZoom(1)
          setPan({ x: 0, y: 0 })
        }
      }

      const fmtHz = function (hz) {
        if (typeof hz !== 'number' || !hz) return ''
        if (hz >= 1e6) return Number((hz / 1e6).toFixed(3)) + 'M'
        if (hz >= 1e3) return Number((hz / 1e3).toFixed(3)) + 'K'
        return String(hz)
      }
      const labelOf = function (n) {
        const d = n._data || {}
        const lab = d.label
        if (lab && !/^CLOCK_ID_/.test(String(lab)) && !/^[0-9a-f-]{30,}$/i.test(String(lab))) return String(lab)
        if (d.id && !/^[0-9a-f-]{30,}$/i.test(String(d.id))) return String(d.id)
        return String(n.id).slice(0, 8)
      }
      const pillOf = function (n) {
        const d = n._data || {}
        const v = String(d.value === undefined || d.value === null ? '' : d.value)
        const opts = d.options || []
        // 有枚举：显示选项自己的 label（/1、×2、HSI…）
        for (let i = 0; i < opts.length; i++) {
          const o = opts[i]
          if (o && String(o.value) === v) {
            const lab = o.label === undefined || o.label === null ? '' : String(o.label)
            if (lab) return lab
            break
          }
        }
        // 纯数字（文本单元格的频率）：8M / 32.768K
        if (/^\d+$/.test(v) && v.length >= 4) return fmtHz(Number(v))
        // 叶子节点 value 为空：取祖先的 option.clk
        if (!v) {
          const hz = freqOf(n.id)
          if (hz) return fmtHz(hz)
          return ''
        }
        const m = /^div(\d+)$/.exec(v)
        if (m) return '/' + m[1]
        const m2 = /^mul(\d+)$/.exec(v)
        if (m2) return '×' + m2[1]
        return v.length > 6 ? v.slice(0, 6) : v
      }

      const openNode = function (n) {
        setSel(n.id)
        const d = n._data || {}
        const opts = d.options || []
        if (!opts.length || !d.id) {
          setMenu(null)
          return
        }
        const sx = (n.position.x - geom.minx) * eff + pan.x
        const sy = (n.position.y + n.size.height - geom.miny) * eff + pan.y
        const mw = 230
        const mh = Math.min(320, opts.length * 24 + 34)
        setMenu({
          node: n,
          cell: d.id,
          options: opts,
          current: String(d.value),
          left: Math.max(6, Math.min(sx, (box.w || 600) - mw - 6)),
          top: Math.max(6, Math.min(sy + 6, (box.h || 400) - mh - 6)),
          width: mw
        })
      }

      const writeCell = function (cell, value) {
        return postJson(API + '/clock', { cell: cell, value: value })
          .then(function (r) {
            if (r && r.ok === false) throw new Error(r.error || '写入失败')
            setErr('')
            setMenu(null)
            return loadGraph()
          })
          .catch(function (e) {
            setErr('写入失败：' + String((e && e.message) || e))
          })
      }
      const pickOption = function (value) {
        if (!menu) return
        writeCell(menu.cell, value)
      }

      const toolbar = h(
        'div',
        { className: 'ms-clockbar' },
        h('span', { className: 'ms-note' }, graph.data ? graph.data.nodes.length + ' 节点 · ' + graph.data.edges.length + ' 连线' : ''),
        h('input', {
          type: 'search',
          value: query,
          placeholder: '搜索时钟节点…',
          className: 'ms-input',
          style: { width: 170, height: 22, fontSize: 11 },
          onChange: function (e) {
            setQuery(e.target.value)
            setHitIdx(0)
          },
          onKeyDown: function (e) {
            if (e.key === 'Enter') stepHit(e.shiftKey ? -1 : 1)
          }
        }),
        hits.length
          ? h('span', { className: 'ms-note' }, hitIdx + 1 + '/' + hits.length)
          : query
            ? h('span', { className: 'ms-note' }, '无匹配')
            : null,
        h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0, padding: '2px 6px' }, onClick: function () { stepHit(-1) }, title: '上一个' }, '↑'),
        h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0, padding: '2px 6px' }, onClick: function () { stepHit(1) }, title: '下一个' }, '↓'),
        h('span', { style: { flex: 1 } }),
        h('button', {
          type: 'button',
          className: 'ms-btn',
          style: { marginTop: 0, padding: '2px 8px' },
          onClick: function () {
            setZoom(1)
            setPan({ x: 0, y: 0 })
            setSel('')
            setMenu(null)
          }
        }, '适应'),
        h('span', { className: 'ms-note' }, err || '点击单元格改值 · 滚轮缩放 · 拖动平移 · 双击复位')
      )

      let body
      if (graph.status === 'loading') body = h('div', { className: 'ms-state' }, '正在读取时钟图…')
      else if (graph.status === 'error') body = h('div', { className: 'ms-state' }, '时钟图读取失败：' + graph.error)
      else if (!geom) body = h('div', { className: 'ms-state' }, '该工程没有时钟图数据')
      else {
        // mux 渲染比 X6 原始框宽（76px），边端点要外移到实际画出的旗形边缘，否则箭头落在里面
        const shiftForMux = function (uuid, px, py) {
          const n = geom.byId[uuid]
          if (!n) return [px, py]
          const dd = n._data || {}
          if (dd.type !== 'mux') return [px, py]
          const extra = (Math.max(n.size.width, 76) - n.size.width) / 2
          if (!extra) return [px, py]
          if (Math.abs(px - n.position.x) < 0.6) return [px - extra, py]
          if (Math.abs(px - (n.position.x + n.size.width)) < 0.6) return [px + extra, py]
          return [px, py]
        }
        const edgeEls = []
        const dotCount = {}
        graph.data.edges.forEach(function (e, i) {
          const a = geom.anchors[(e.source || {}).cell]
          const b = geom.anchors[(e.target || {}).cell]
          const p1 = a && a[(e.source || {}).port]
          const p2 = b && b[(e.target || {}).port]
          if (!p1 || !p2) return
          const s1 = shiftForMux((e.source || {}).cell, p1[0], p1[1])
          const s2 = shiftForMux((e.target || {}).cell, p2[0], p2[1])
          const x1 = s1[0]
          const y1 = s1[1]
          const x2 = s2[0]
          const y2 = s2[1]
          let dpath
          if (Math.abs(y1 - y2) < 0.5) dpath = 'M' + x1 + ',' + y1 + ' H' + x2
          else {
            const mx = x1 + Math.max(16, Math.abs(x2 - x1) * 0.5)
            dpath = 'M' + x1 + ',' + y1 + ' H' + mx + ' V' + y2 + ' H' + x2
          }
          const key = Math.round(x1) + ':' + Math.round(y1)
          dotCount[key] = (dotCount[key] || 0) + 1
          const edgeCls = 'ms-clock-edge' + (hoverInfo ? (hoverInfo.edgeIdx[i] ? ' ms-on' : ' ms-dim') : '')
          edgeEls.push(h('path', { key: 'e' + i, d: dpath, className: edgeCls, 'marker-end': 'url(#ms-arrow)' }))
        })
        const dots = Object.keys(dotCount).map(function (k) {
          const xy = k.split(':')
          return h('circle', { key: 'd' + k, cx: Number(xy[0]), cy: Number(xy[1]), r: 2.6, className: 'ms-clock-dot' })
        })
        const nodeEls = []
        graph.data.nodes.forEach(function (n, i) {
          const d = n._data || {}
          const typ = d.type || ''
          if (typ === 'label') {
            const raw = String(d.label || '')
            if (/^CLOCK_ID_/.test(raw) || !raw) return
            const lw = raw.length * 6.2
            const lx = n.position.x
            const ly = n.position.y
            const hit = graph.data.nodes.some(function (m) {
              if (m === n) return false
              const w2 = m.size.width
              const h2 = m.size.height
              return lx < m.position.x + w2 && lx + lw > m.position.x && ly > m.position.y - 2 && ly < m.position.y + h2 + 2
            })
            if (hit) return
            nodeEls.push(h('text', { key: 'n' + i, x: lx, y: ly + 9, className: 'ms-clock-label' }, raw))
            return
          }
          const x = n.position.x
          const y = n.position.y
          const w = n.size.width
          const hh = n.size.height
          const lab = labelOf(n)
          const pill = pillOf(n)
          const isMux = typ === 'mux'
          if (isMux) {
            const opts = (d.options || []).filter(function (o) { return !o || o.visible !== false })
            // mux 竖条比 X6 的 40px 宽一些（原宽放不下 5 个字），以原盒为中心左右各扩
            const muxW = Math.max(w, 76)
            const mx = x - (muxW - w) / 2
            const tip = Math.min(18, Math.max(8, muxW * 0.35))
            // 选项行按左侧端口锚点对齐，保证连线箭头正好落在对应行上
            const portYs = ((n.ports || {}).items || [])
              .filter(function (it) {
                return it.group === 'left'
              })
              .map(function (it) {
                const a = (geom.anchors[n.id] || {})[it.id]
                return a ? a[1] : null
              })
              .filter(function (v) {
                return typeof v === 'number'
              })
              .sort(function (a, b) {
                return a - b
              })
            const usePorts = portYs.length >= opts.length
            const maxRows = Math.max(1, Math.floor((hh - 2 * (tip + 6)) / 16))
            const rows = Math.max(1, Math.min(opts.length, usePorts ? portYs.length : maxRows))
            const inner = Math.max(18, hh - 2 * (tip + 6))
            const rowH = usePorts && rows > 1 ? Math.max(16, Math.min(40, portYs[1] - portYs[0])) : Math.max(16, inner / rows)
            const rowCenter = function (r) {
              if (usePorts) return portYs[r]
              return y + tip + 6 + (r + 0.5) * (inner / rows)
            }
            const rows2 = []
            const nodeState = stateOf(n.id)
            const nodeOff = nodeState.disabled
            for (let r = 0; r < rows; r++) {
              const o = opts[r] || {}
              const selected = String(o.value) === String(d.value)
              const optOff = o && o.disabled === true
              const clickable = !nodeOff && !optOff && !selected && String(o.value) !== ''
              const cy = rowCenter(r)
              rows2.push(
                h(
                  'g',
                  {
                    key: 'row' + r,
                    className: 'ms-clock-optionrow',
                    style: { cursor: clickable ? 'pointer' : 'default' },
                    onClick: function (ev) {
                      ev.stopPropagation()
                      setSel(n.id)
                      if (clickable) writeCell(String(d.id), String(o.value))
                    }
                  },
                  h('rect', {
                    x: mx + 1,
                    y: cy - rowH / 2 + 1,
                    width: muxW - 2,
                    height: Math.max(16, rowH - 2),
                    style: { fill: 'transparent' }
                  }),
                  h('circle', {
                    cx: mx + 11,
                    cy: cy,
                    r: 5,
                    className: 'ms-clock-optdot' + (selected ? ' ms-on' : ''),
                    style: selected
                      ? { fill: '#4a7ed8', stroke: '#4a7ed8', strokeWidth: 1.5 }
                      : { fill: 'transparent', stroke: '#8a94a6', strokeWidth: 1.5 }
                  }),
                  h(
                    'text',
                    { x: mx + 21, y: cy + 4, className: 'ms-clock-opt' + (selected ? ' ms-on' : '') + (nodeOff || optOff ? ' ms-off' : ''), style: { fontSize: 11 } },
                    String(o.label || '').slice(0, 8)
                  )
                )
              )
            }
            nodeEls.push(
              h(
                'g',
                {
                  key: 'n' + i,
                  className: 'ms-clock-node',
                  'data-selected': sel === n.id ? '1' : '0',
                  'data-disabled': nodeOff ? '1' : '0',
                  'data-dim': hoverInfo && !hoverInfo.uuids[n.id] ? '1' : '0',
                  'data-hit': hitSet[n.id] ? '1' : '0',
                  onMouseEnter: function () {
                    setHover(n.id)
                  },
                  onMouseLeave: function () {
                    setHover('')
                  },
                  onClick: function (ev) {
                    ev.stopPropagation()
                    setSel(n.id)
                    setMenu(null)
                  }
                },
                h('title', null, lab + (pill ? ' · ' + pill : '')),
                (d.labelPos === 'left'
                  ? h('text', { x: mx - 6, y: y + hh / 2 + 3.5, className: 'ms-clock-muxname', textAnchor: 'end' }, lab.slice(0, 14))
                  : h('text', { x: mx, y: y - tip - 4, className: 'ms-clock-muxname' }, lab.slice(0, 12))),
                h('polygon', {
                  points:
                    !(d.style && d.style.direction === 'left')
                      ? mx + ',' + y + ' ' + (mx + muxW) + ',' + (y - tip) + ' ' + (mx + muxW) + ',' + (y + hh + tip) + ' ' + mx + ',' + (y + hh)
                      : mx + muxW + ',' + y + ' ' + mx + ',' + (y - tip) + ' ' + mx + ',' + (y + hh + tip) + ' ' + (mx + muxW) + ',' + (y + hh),
                  className: 'ms-clock-rect ms-clock-rect-mux',
                  style: { fill: '#12161c', stroke: hitSet[n.id] ? '#f5a623' : '#4a7ed8', strokeWidth: 1.5 }
                }),
                rows2
              )
            )
            return
          }
          const cardState = stateOf(n.id)
          const cardOff = cardState.disabled
          const cardReadonly = cardState.readonly
          const pillW = Math.max(28, Math.min(46, pill.length * 7 + 12))
          nodeEls.push(
            h(
              'g',
              {
                key: 'n' + i,
                className: 'ms-clock-node',
                'data-selected': sel === n.id ? '1' : '0',
                'data-disabled': cardOff ? '1' : '0',
                'data-dim': hoverInfo && !hoverInfo.uuids[n.id] ? '1' : '0',
                'data-hit': hitSet[n.id] ? '1' : '0',
                onMouseEnter: function () {
                  setHover(n.id)
                },
                onMouseLeave: function () {
                  setHover('')
                },
                onClick: function (ev) {
                  ev.stopPropagation()
                  setSel(n.id)
                  if (!cardOff && !cardReadonly) openNode(n)
                  else setMenu(null)
                }
              },
              h('title', null, lab + (pill ? ' · ' + pill : '')),
              (d.labelPos === 'left'
                ? h('text', { x: x - 6, y: y + hh / 2 + 3.5, className: 'ms-clock-caption', textAnchor: 'end' }, lab.slice(0, 18))
                : d.labelPos === 'right'
                  ? h('text', { x: x + w + 6, y: y + hh / 2 + 3.5, className: 'ms-clock-caption' }, lab.slice(0, 18))
                  : h('text', { x: x, y: y - 5, className: 'ms-clock-caption' }, lab.slice(0, 18))),
              h('rect', { x: x, y: y, width: w, height: hh, rx: 5, className: 'ms-clock-rect', style: { fill: '#16191d', stroke: hitSet[n.id] ? '#f5a623' : cardOff ? '#262b32' : sel === n.id ? '#4a7ed8' : '#343a44' } }),
              h('rect', { x: x + 6, y: y + (hh - 16) / 2, width: Math.max(26, pillW), height: 16, rx: 4, className: 'ms-clock-pill', style: { fill: '#1f4ea3' } }),
              h('text', { x: x + 6 + Math.max(26, pillW) / 2, y: y + (hh - 16) / 2 + 11, className: 'ms-clock-pilltext', textAnchor: 'middle' }, pill),
              (function () {
                const hz = freqOf(n.id)
                if (!hz) return null
                return h(
                  'text',
                  { x: x + 12 + Math.max(26, pillW), y: y + hh / 2 + 3.5, className: 'ms-clock-freq' },
                  fmtHz(hz)
                )
              })()
            )
          )
        })
        body = h(
          'div',
          { className: 'ms-clockbody' },
          h(
            'div',
            { className: 'ms-clockcanvas', style: { transform: 'translate(' + pan.x + 'px,' + pan.y + 'px) scale(' + eff + ')', transformOrigin: 'top left' } },
            h(
              'svg',
              {
                width: geom.w,
                height: geom.h,
                viewBox: geom.minx + ' ' + geom.miny + ' ' + geom.w + ' ' + geom.h,
                style: { display: 'block' }
              },
              h(
                'defs',
                null,
                h(
                  'marker',
                  { id: 'ms-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' },
                  h('path', { d: 'M0,0 L10,5 L0,10 z', className: 'ms-clock-arrowhead' })
                )
              ),
              h('g', null, edgeEls),
              h('g', null, dots),
              h('g', null, nodeEls)
            )
          )
        )
      }

      const menuEl = menu
        ? h(
            'div',
            {
              className: 'ms-clock-menu',
              style: { left: menu.left + 'px', top: menu.top + 'px', width: menu.width + 'px' },
              onPointerDown: function (e) {
                e.stopPropagation()
              },
              onClick: function (e) {
                e.stopPropagation()
              }
            },
            h('div', { className: 'ms-clock-menuhead' }, labelOf(menu.node), h('span', { className: 'ms-note' }, menu.cell)),
            menu.options.map(function (o, i) {
              const picked = String(o.value) === menu.current
              return h(
                'button',
                {
                  key: 'opt' + i,
                  type: 'button',
                  className: 'ms-clock-menurow' + (picked ? ' ms-on' : ''),
                  onClick: function () {
                    if (!picked) pickOption(String(o.value))
                    else setMenu(null)
                  }
                },
                h('span', { className: 'ms-clock-menuradio' }),
                h('span', null, String(o.label || o.value))
              )
            })
          )
        : null

      return h(
        'div',
        { className: 'ms-clock' },
        toolbar,
        h(
          'div',
          Object.assign({ className: 'ms-clockwrap' + (dragging ? ' ms-dragging' : ''), ref: boxRef, onClick: function () { setMenu(null) } }, panHandlers),
          body,
          menuEl
        )
      )
    }


    function ClockTable(props) {
      const c = props.data.clock
      const all = (c.cells || []).filter(function (x) {
        return x && x.type !== 'label'
      })
      // 有效禁用态：/clock 的 disabled 只在配置节点上，派生输出（FCLK/MCO_CLK/RTC_CLK…）沿 inid 继承
      const effectiveDisabled = (function () {
        const byId = {}
        all.forEach(function (x) {
          if (x && x.id) byId[x.id] = x
        })
        const memo = {}
        const visiting = {}
        function walk(id) {
          if (!id || !byId[id]) return false
          if (Object.prototype.hasOwnProperty.call(memo, id)) return memo[id]
          if (visiting[id]) return false
          visiting[id] = 1
          const cell = byId[id]
          let r = cell.disabled === true
          if (!r && cell.inid) r = walk(cell.inid)
          delete visiting[id]
          memo[id] = r
          return r
        }
        return function (id) {
          return walk(id)
        }
      })()

      const showAllState = React.useState(false)
      const showAll = showAllState[0]
      const setShowAll = showAllState[1]
      const rows = showAll
        ? all
        : all.filter(function (x) {
            return !effectiveDisabled(x.id)
          })
      const summary = c.summary && Object.keys(c.summary).length ? c.summary : null
      const fmtHz = function (raw) {
        const s = String(raw == null ? '' : raw).trim()
        if (!/^\d+$/.test(s)) return ''
        const n = Number(s)
        if (!Number.isFinite(n) || n < 1000) return ''
        if (n >= 1e6) return (n / 1e6).toFixed(n % 1e6 === 0 ? 0 : 2).replace(/\.0+$/, '') + ' MHz'
        return (n / 1e3).toFixed(n % 1e3 === 0 ? 0 : 1).replace(/\.0+$/, '') + ' kHz'
      }
      const enabledSources = (c.sources || []).filter(function (s) {
        return s.value === true || String(s.value) === 'true'
      })
      // 只读派生单元格的 value 是空的：频率由 inid 链（mux/select 分频倍频）算出来，不落盘
      const resolveHz = (function () {
        const byId = {}
        all.forEach(function (x) {
          if (x && x.id) byId[x.id] = x
        })
        const memo = {}
        const ratio = function (v) {
          let m = /^div(\d+)$/i.exec(v)
          if (m) return { op: '/', n: Number(m[1]) }
          m = /^PLLMUL(\d+)$/i.exec(v)
          if (m) return { op: '*', n: Number(m[1]) }
          m = /^mul(\d+)$/i.exec(v)
          if (m) return { op: '*', n: Number(m[1]) }
          return null
        }
        const source = function (name, depth) {
          const s = String(name || '').toUpperCase()
          if (s === 'HSI' || s === 'HSISYS') return walk('HSI_CLK', depth + 1)
          if (s === 'HSE') return walk('HSE_CLK', depth + 1)
          if (s === 'LSI') return walk('LSI_CLK', depth + 1)
          if (s === 'LSE') return walk('LSE_CLK', depth + 1)
          if (s === 'HSI10M') return walk('HSI10M_CLK', depth + 1)
          if (s === 'PCLK1') return walk('APB1_DIV', depth + 1)
          if (s === 'PCLK2' || s === 'PCLK') return walk('APB2_DIV', depth + 1)
          if (s === 'ASYNC') return walk('ADC_CLK_SEL', depth + 1)
          if (s === 'SYNC') return walk('APB2_DIV', depth + 1)
          if (s === 'HCLK') return walk('AHB_DIV', depth + 1)
          if (s === 'SYSCLK') return walk('SYS_CLK_SEL', depth + 1)
          if (s === 'PLL') {
            const src = byId['PLLXTPRE']
            const base = src ? source(src.value, depth + 1) : null
            const mulCell = byId['PLL_MUL']
            const r = mulCell ? ratio(String(mulCell.value || '')) : null
            if (base == null) return null
            return r && r.op === '*' ? base * r.n : base
          }
          return null
        }
        function walk(id, depth) {
          if (!id || depth > 16) return null
          const cell = byId[id]
          if (!cell) return null
          if (Object.prototype.hasOwnProperty.call(memo, id)) return memo[id]
          let hz = null
          if (cell.type === 'text') {
            const raw = String(cell.value === undefined || cell.value === null ? '' : cell.value)
            if (/^\d{3,}$/.test(raw)) hz = Number(raw)
            else if (cell.inid) hz = walk(cell.inid, depth + 1)
          } else if (cell.type === 'select') {
            const up = cell.inid ? walk(cell.inid, depth + 1) : null
            const sel = (cell.options || []).filter(function (o) {
              return String(o.value) === String(cell.value)
            })[0]
            const r = sel ? ratio(String(sel.value)) : null
            if (up != null) hz = r ? (r.op === '/' ? Math.round(up / r.n) : Math.round(up * r.n)) : up
            else if (sel && typeof sel.clk === 'number') hz = sel.clk
          } else if (cell.type === 'mux') {
            hz = source(cell.value, depth + 1)
            if (hz == null) {
              const sel = (cell.options || []).filter(function (o) {
                return String(o.value) === String(cell.value) || String(o.label) === String(cell.value)
              })[0]
              if (sel && typeof sel.clk === 'number') hz = sel.clk
            }
          }
          memo[id] = hz
          return hz
        }
        const optionHz = function (cell, opt) {
          const val = String(opt && opt.value)
          if (cell.type === 'select' && cell.inid) {
            const up = walk(cell.inid, 0)
            const r = ratio(val)
            if (up != null) return r ? (r.op === '/' ? Math.round(up / r.n) : Math.round(up * r.n)) : up
          }
          if (cell.type === 'mux') {
            const hz = source(val, 0)
            if (hz != null) return hz
          }
          return typeof (opt && opt.clk) === 'number' ? opt.clk : null
        }
        const fn = function (id) {
          return walk(id, 0)
        }
        fn.optionHz = optionHz
        return fn
      })()
      const fmtNum = function (n) {
        if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return ''
        if (n >= 1e6) return (n / 1e6).toFixed(n % 1e6 === 0 ? 0 : 2).replace(/\.0+$/, '') + ' MHz'
        if (n >= 1e3) return (n / 1e3).toFixed(n % 1e3 === 0 ? 0 : 1).replace(/\.0+$/, '') + ' kHz'
        return n + ' Hz'
      }
      return h(
        'div',
        null,
        h(
          'p',
          { className: 'ms-note' },
          '时钟源：' +
            (enabledSources.length
              ? enabledSources
                  .map(function (s) {
                    return s.key.replace(/_enabled$/, '')
                  })
                  .join(' · ')
              : '无') +
            '（共 ' + (c.sources || []).length + ' 个）' +
            (summary ? ' · ' + JSON.stringify(summary) : '')
        ),
        h(
          'div',
          { className: 'ms-ctablebar' },
          h(
            'label',
            { className: 'ms-ctableswitch' },
            h('input', {
              type: 'checkbox',
              checked: showAll,
              onChange: function (e) {
                setShowAll(e.target.checked)
              }
            }),
            '显示全部（含禁用/只读项）'
          ),
          h(
            'span',
            { className: 'ms-legend' },
            h('span', { className: 'ms-kdot ms-kdot-select' }),
            h('span', null, '可配置'),
            h('span', { className: 'ms-kdot ms-kdot-text' }),
            h('span', null, '可写'),
            h('span', { className: 'ms-kdot ms-kdot-readonly' }),
            h('span', null, '只读派生（计算值）'),
            h('span', { className: 'ms-kdot ms-kdot-disabled' }),
            h('span', null, '未启用')
          ),
          h('span', { className: 'ms-note' }, rows.length + ' / ' + all.length + ' 项')
        ),
        h(
          'table',
          { className: 'ms-ctable' },
          h('thead', null, h('tr', null, h('th', null, '名称'), h('th', null, '当前值'))),
          h(
            'tbody',
            null,
            rows.map(function (cell, i) {
              const hasOpts = Array.isArray(cell.options) && cell.options.length > 0
              const current = typeof cell.value === 'string' ? cell.value : String(cell.value)
              const editable = hasOpts && typeof cell.value === 'string'
              const hz = fmtHz(current)
              const rowDisabled = effectiveDisabled(cell.id)
              const kind =
                rowDisabled === true
                  ? 'disabled'
                  : cell.readonly === true
                    ? 'readonly'
                    : editable
                      ? cell.type === 'mux'
                        ? 'mux'
                        : 'select'
                      : cell.type === 'text'
                        ? 'text'
                        : 'other'
              const kindLabel =
                kind === 'select' || kind === 'mux'
                  ? '可配置'
                  : kind === 'text'
                    ? '可写'
                    : kind === 'readonly'
                      ? '只读派生'
                      : kind === 'disabled'
                        ? '未启用'
                        : '其它'
              return h(
                'tr',
                { key: cell.id + '-' + i, 'data-disabled': rowDisabled ? '1' : '0', 'data-kind': kind },
                h(
                  'td',
                  { className: 'ms-cnamecell' },
                  h(
                    'span',
                    { className: 'ms-cnameline' },
                    h('span', { className: 'ms-kdot', title: kindLabel }),
                    h('span', { className: 'ms-clabel' }, cell.label || cell.id)
                  ),
                  cell.label && cell.label !== cell.id ? h('span', { className: 'ms-cid' }, cell.id) : null
                ),
                h(
                  'td',
                  null,
                  editable
                    ? h('span', { className: 'ms-cvalwrap' }, h(Select, {
                        value: current,
                        disabled: props.busy,
                        options: cell.options
                          .map(function (o) {
                            const ohz = resolveHz.optionHz ? resolveHz.optionHz(cell, o) : null
                            return { label: o.label + (ohz ? ' · ' + fmtNum(ohz) : ''), value: String(o.value) }
                          })
                          .concat([{ label: current + '（当前）', value: current }]),
                        onPick: function (v) {
                          if (v !== current) props.onWrite(API + '/clock', { cell: cell.id, value: v }, cell.id + ' → ' + v)
                        }
                      }),
                        (function () {
                          const own = resolveHz(cell.id)
                          if (!own) return null
                          const sel = (cell.options || []).filter(function (o) {
                            return String(o.value) === String(cell.value)
                          })[0]
                          const selHz = sel && resolveHz.optionHz ? resolveHz.optionHz(cell, sel) : null
                          if (selHz != null && selHz === own) return null
                          return h('span', { className: 'ms-cid' }, ' · ' + fmtNum(own))
                        })()
                      )
                    : (function () {
                        const raw = typeof cell.value === 'object' ? JSON.stringify(cell.value) : current
                        const derived = !raw ? resolveHz(cell.id) : null
                        const shown = raw || (derived ? fmtNum(derived) : '')
                        const muted = hz ? ' · ' + hz : ''
                        return h(
                          'span',
                          null,
                          shown || '—',
                          muted ? h('span', { className: 'ms-cid' }, muted) : null
                        )
                      })()
                )
              )
            })
          )
        )
      )
    }

    function ClockTab(props) {
      const modeState = React.useState('graph')
      const mode = modeState[0]
      const setMode = modeState[1]
      return h(
        'div',
        { className: 'ms-clocktab' },
        h(
          'div',
          { className: 'ms-clocktabs' },
          ['graph', 'table'].map(function (m) {
            return h(
              'button',
              {
                key: m,
                type: 'button',
                className: 'ms-ctab',
                'data-active': mode === m ? '1' : '0',
                onClick: function () {
                  setMode(m)
                }
              },
              m === 'graph' ? '图形' : '表格'
            )
          })
        ),
        mode === 'graph' ? h(ClockGraph, { data: props.data, onWrite: props.onWrite, busy: props.busy }) : h(ClockTable, props)
      )
    }


    // ---- 工作台主体：左外设树 / 中配置 / 右伴随栏（对齐扩展 App.vue 的三栏）----
// @part 07-tree-config.js — 由 build-client.mjs 拼接；改这里，不要手改 client.js
    // 全部展开 / 全部折叠的双箭头图标（viewBox 12×12，跟着文字颜色走）
    function treeChevrons(direction) {
      const up = direction === 'up'
      return h(
        'svg',
        {
          width: 13,
          height: 13,
          viewBox: '0 0 12 12',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true'
        },
        h('path', { d: up ? 'M2.6 7.4 L6 4 L9.4 7.4' : 'M2.6 4.6 L6 8 L9.4 4.6' }),
        h('path', { d: up ? 'M2.6 10.6 L6 7.2 L9.4 10.6' : 'M2.6 1.6 L6 5 L9.4 1.6' })
      )
    }

    function TreePane(props) {
      const groups = props.groups || []
      const openState = React.useState({})
      const open = openState[0]
      const setOpen = openState[1]
      const q = props.query.trim().toLowerCase()
      return h(
        'div',
        { className: 'ms-tree' },
        h(
          'div',
          { className: 'ms-tree-tools' },
          h('input', {
            className: 'ms-search',
            placeholder: '搜索外设…',
            value: props.query,
            onChange: function (e) {
              props.onQuery(e.target.value)
            }
          }),
          h(
            'button',
            {
              type: 'button',
              className: 'ms-tree-tool',
              title: '全部展开',
              onClick: function () {
                setOpen({})
              }
            },
            treeChevrons('down')
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'ms-tree-tool',
              title: '全部折叠',
              onClick: function () {
                const next = {}
                groups.forEach(function (g) {
                  next[g.label] = false
                })
                setOpen(next)
              }
            },
            treeChevrons('up')
          )
        ),
        groups.map(function (g) {
          const items = g.peripherals.filter(function (p) {
            return !q || p.name.toLowerCase().indexOf(q) >= 0
          })
          if (!items.length) return null
          const isOpen = open[g.label] === undefined ? true : open[g.label]
          return h(
            'section',
            { key: g.label, className: 'ms-tgroup' },
            h(
              'button',
              {
                type: 'button',
                className: 'ms-thead',
                onClick: function () {
                  setOpen(function (o) {
                    const next = Object.assign({}, o)
                    next[g.label] = !isOpen
                    return next
                  })
                }
              },
              h('span', null, isOpen ? '▾' : '▸'),
              h('span', { style: { flex: 1 } }, g.label),
              h('span', { className: 'ms-count' }, items.length)
            ),
            isOpen
              ? h(
                  'div',
                  { className: 'ms-titems' },
                  items.map(function (p) {
                    return h(
                      'button',
                      {
                        key: p.name,
                        type: 'button',
                        className: 'ms-titem',
                        'data-on': props.selected === p.name ? '1' : '0',
                        onClick: function () {
                          props.onSelect(p.name)
                        }
                      },
                      h('i', { 'data-on': props.enabledMap && props.enabledMap[p.name] ? '1' : '0' }),
                      h('span', null, p.name)
                    )
                  })
                )
              : null
          )
        })
      )
    }

    // ---- 配置区：递归渲染 + 搜索 + 说明面板（对齐扩展 Config/index.vue）----
    // 与渲染一致：visible:false 的节点不渲染，也不计入"共 N 项"
    const countLeaves = (node) => {
      if (!node) return 0
      if (node.visible === false) return 0
      if (node.list && node.list.length) {
        return node.list.reduce(function (a, c) {
          return a + countLeaves(c)
        }, 0)
      }
      return 1
    }

    /** 高亮 query 的文本片段 */
    function Highlight(props) {
      const text = String(props.text === undefined || props.text === null ? '' : props.text)
      const q = props.query || ''
      if (!q) return h('span', null, text)
      const lower = text.toLowerCase()
      const needle = q.toLowerCase()
      const parts = []
      let i = 0
      let at = lower.indexOf(needle)
      let k = 0
      while (at >= 0) {
        if (at > i) parts.push(h('span', { key: 'p' + k++ }, text.slice(i, at)))
        parts.push(h('mark', { key: 'm' + k++, className: 'ms-hit' }, text.slice(at, at + needle.length)))
        i = at + needle.length
        at = lower.indexOf(needle, i)
      }
      if (i < text.length) parts.push(h('span', { key: 'p' + k++ }, text.slice(i)))
      return h('span', null, parts)
    }

    const TREE_CACHE = new Map()
    const GPIOCACHE = new Map()

    function ConfigPane(props) {
      const tabState = React.useState('parameter')
      const tab = tabState[0]
      const setTab = tabState[1]
      const tableAddingState = React.useState('')
      const tableAdding = tableAddingState[0]
      const setTableAdding = tableAddingState[1]
      // 正在删除的行键（行删除按钮的禁用态）
      const tableDeletingState = React.useState('')
      const tableDeleting = tableDeletingState[0]
      const setTableDeleting = tableDeletingState[1]
      const tableErrState = React.useState('')
      const tableErr = tableErrState[0]
      const setTableErr = tableErrState[1]
      const treeState = React.useState({ status: 'idle', error: '', data: null })
      const tree = treeState[0]
      const setTree = treeState[1]
      const gpioState = React.useState({ status: 'idle', error: '', data: null })
      const gpio = gpioState[0]
      const setGpio = gpioState[1]
      // GPIO 页专用：GPIO 外设的树（含 body 引脚行与 head 列定义）
      const gpioTreeState = React.useState({ status: 'idle', error: '', data: null })
      const gpioTree = gpioTreeState[0]
      const setGpioTree = gpioTreeState[1]
      const gpioIpState = React.useState('GPIO')
      const gpioIp = gpioIpState[0]
      const setGpioIp = gpioIpState[1]
      const openState = React.useState({})
      const open = openState[0]
      const setOpen = openState[1]
      const queryState = React.useState('')
      const query = queryState[0]
      const setQuery = queryState[1]
      const hitState = React.useState(0)
      const hitIndex = hitState[0]
      const setHitIndex = hitState[1]
      const activeState = React.useState('')
      const activePath = activeState[0]
      const setActivePath = activeState[1]
      const searchRef = React.useRef(null)
      const scrollRef = React.useRef(null)

      const cacheKey = function () { return String(props.projectKey || '') + '|' + String(props.periph || '') }
      const loadTree = React.useCallback(
        function (quiet) {
          if (!props.periph) return
          const key = cacheKey()
          const cached = TREE_CACHE.get(key)
          if (cached) setTree(cached)
          else if (!quiet) setTree({ status: 'loading', error: '', data: null })
          fetchJson(API + '/peripheral_tree?name=' + encodeURIComponent(props.periph))
            .then(function (d) {
              const next = { status: 'ready', error: '', data: d }
              setTree(next)
              TREE_CACHE.set(key, next)
            })
            .catch(function (e) {
              if (!cached && !quiet) setTree({ status: 'error', error: String((e && e.message) || e), data: null })
            })
        },
        [props.periph, props.projectKey]
      )

      // 首次/换外设：显示 loading；写入后的 reloadToken 只做静默替换（不闪屏）
      const lastToken = React.useRef(-1)
      React.useEffect(
        function () {
          lastToken.current = -1
          loadTree(false)
        },
        [props.periph]
      )
      React.useEffect(
        function () {
          if (lastToken.current === props.reloadToken) return
          lastToken.current = props.reloadToken
          if (props.reloadToken > 0) loadTree(true)
        },
        [props.reloadToken]
      )

      React.useEffect(
        function () {
          setOpen({})
          setQuery('')
          setActivePath('')
          if (!props.periph) return
          let alive = true
          const gkey = String(props.projectKey || '') + '|' + String(props.periph || '')
          const gcached = GPIOCACHE.get(gkey)
          if (gcached) setGpio(gcached)
          else setGpio({ status: 'loading', error: '', data: null })
          fetchJson(API + '/pin_options?peripheral=' + encodeURIComponent(props.periph))
            .then(function (d) {
              if (alive) {
                const next = { status: 'ready', error: '', data: d }
                setGpio(next)
                GPIOCACHE.set(gkey, next)
              }
            })
            .catch(function (e) {
              if (alive) setGpio({ status: 'error', error: String((e && e.message) || e), data: null })
            })
          return function () {
            alive = false
          }
        },
        [props.periph, props.reloadToken, props.projectKey]
      )

      // GPIO 数据：常驻拉取；写入后的 reloadToken 只静默替换（不把页签/表格清空闪一下）
      React.useEffect(
        function () {
          let alive = true
          setGpioTree(function (prev) {
            return prev && prev.data ? prev : { status: 'loading', error: '', data: null }
          })
          fetchJson(API + '/peripheral_tree?name=GPIO')
            .then(function (d) {
              if (alive) setGpioTree({ status: 'ready', error: '', data: d })
            })
            .catch(function (e) {
              if (alive) setGpioTree({ status: 'error', error: String((e && e.message) || e), data: null })
            })
          return function () {
            alive = false
          }
        },
        [props.reloadToken, props.periph]
      )

      // Ctrl+F 聚焦搜索、Esc 清空（对齐扩展 SearchBar）
      React.useEffect(function () {
        const onKey = function (e) {
          if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'f') {
            if (searchRef.current) {
              e.preventDefault()
              searchRef.current.focus()
            }
          } else if (e.key === 'Escape') {
            setQuery('')
            if (searchRef.current) searchRef.current.blur()
          }
        }
        document.addEventListener('keydown', onKey)
        return function () {
          document.removeEventListener('keydown', onKey)
        }
      }, [])

      if (!props.periph) return h('div', { className: 'ms-state' }, '从左侧选择一个外设')
      if (tree.status === 'loading') return h('div', { className: 'ms-state' }, '读取 ' + props.periph + ' 配置树…')
      if (tree.status === 'error') {
        return h(
          'div',
          { className: 'ms-state', 'data-bad': '1' },
          h('div', null, '读取失败：' + tree.error),
          h('button', { type: 'button', className: 'ms-btn', onClick: loadTree }, '重试')
        )
      }
      if (tree.status !== 'ready' || !tree.data) return null

      const children = (tree.data.node && tree.data.node.list) || []
      const byName = function (name) {
        return children.filter(function (c) {
          return c.path.split('.').pop() === name
        })[0]
      }
      const enableNode = byName('enable')
      const modeBranch = byName('MODE')
      const paramBranch = byName('Parameter')
      const nvicBranch = byName('NVIC')
      const dmaBranch = byName('DMA')
      // 中间件类外设（如 FreeRTOS）：模板把配置拆成多个顶层分支
      // （ConfigParameters / IncludeParameters / TasksAndQueues / TimersAndSemaphores …），
      // 没有统一的 Parameter 分支。这类外设按「一个分支一个页签」渲染，不能退回 GPIO 引脚表。
      const RESERVED_TAILS = ['MODE', 'enable', 'Parameter', 'GPIO', 'NVIC', 'DMA']
      // 注意：/peripheral_tree 的根 list 是「扁平」的（各层节点都挂在根上），
      // 所以这里必须限定「路径正好两段」= 真正的顶层分支，否则子分组会全被当成页签。
      const configBranches = children.filter(function (c) {
        const tail = c.path.split('.').pop()
        return (
          c.path.split('.').length === 2 &&
          RESERVED_TAILS.indexOf(tail) < 0 &&
          c.visible !== false &&
          !!(c.list && c.list.length)
        )
      })
      /** 分支页签标题：模板没给空格时把 PascalCase 断开（ConfigParameters → Config Parameters） */
      const spacedLabel = function (branch) {
        const raw = String(branch.label || branch.path.split('.').pop() || '')
        if (/\s/.test(raw)) return raw
        let head = ''
        let rest = raw
        if (rest.indexOf('FreeRTOS') === 0) {
          head = 'FreeRTOS '
          rest = rest.slice('FreeRTOS'.length)
        }
        return (
          head +
          rest
            .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
            .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
            .replace(/^./, function (c) {
              return c.toUpperCase()
            })
        ).trim()
      }

      // 使能状态以模板为准：/peripheral_tree 返回的 enabled（= functions.enabled()）
      // 兼容：老响应没有 enabled 时按 is_ip_enable 口径自查（MODE 下任一 select 非 disable）
      const modeLeaves = []
      const collectModeLeaves = function (node) {
        ;(node.list || []).forEach(function (child) {
          if (child.visible === false) return
          if (child.list && child.list.length) collectModeLeaves(child)
          else modeLeaves.push(child)
        })
      }
      if (modeBranch) collectModeLeaves(modeBranch)
      const isOn = function (leaf) {
        const t = String(leaf.type || '').toLowerCase()
        if (t === 'select') return leaf.value !== undefined && leaf.value !== null && String(leaf.value).toLowerCase() !== 'disable'
        if (t === 'checkbox' || t === 'switch') return leaf.value === true || leaf.value === 'true'
        return false
      }
      const enabled =
        typeof tree.data.enabled === 'boolean'
          ? tree.data.enabled
          : modeLeaves.some(function (leaf) {
              return leaf.disabled !== true && isOn(leaf)
            })

      const nodeLabel = function (node) {
        const raw = node.label || node.name || node.path.split('.').pop() || ''
        return String(raw).charAt(0).toUpperCase() + String(raw).slice(1)
      }
      const commit = function (node) {
        return function (value, shown) {
          props.onWrite(
            API + '/peripheral',
            { path: node.writePath || node.path + '.value', value: value },
            nodeLabel(node) + ' → ' + (shown === undefined ? String(value) : shown)
          )
        }
      }
      /** 模板 visible:false 的分支/节点不渲染 */
      const branchVisible = function (branch) {
        return !!branch && branch.visible !== false
      }

      const q = query.trim().toLowerCase()
      const matchNode = function (node) {
        if (!q) return false
        const label = nodeLabel(node).toLowerCase()
        const val = node.value === undefined ? '' : String(node.value).toLowerCase()
        const opts = (node.options || []).some(function (o) {
          const l = o && typeof o === 'object' ? (o.label !== undefined ? o.label : o.value) : o
          return String(l === undefined ? '' : l).toLowerCase().indexOf(q) >= 0
        })
        const tips = String(node.tips || '').toLowerCase()
        return label.indexOf(q) >= 0 || val.indexOf(q) >= 0 || opts || tips.indexOf(q) >= 0
      }
      const subtreeHit = function (node) {
        if (!q) return true
        if (matchNode(node)) return true
        return (node.list || []).some(subtreeHit)
      }
      const hits = []
      const walkHits = function (nodes) {
        ;(nodes || []).forEach(function (n) {
          if (n.visible === false) return
          if (matchNode(n)) hits.push(n)
          walkHits(n.list)
        })
      }
      const activeBranch = tab === 'parameter' ? paramBranch : tab === 'nvic' ? nvicBranch : tab === 'dma' ? dmaBranch : null
      walkHits(activeBranch ? activeBranch.list : [])
      const hitTotal = hits.length
      const currentNode = hits.length ? hits[Math.min(hitIndex, hits.length - 1)] : null

      // 上一/下一命中：切换活动节点并滚动过去（不用 useEffect——这里已在条件 return 之后，
      // 挂 hook 会让加载态/就绪态的 hook 数量不一致 → React 抛错整块白屏）
      const scrollToPath = function (path) {
        setTimeout(function () {
          const host = scrollRef.current
          if (!host || !path) return
          const rows = host.querySelectorAll('[data-nodepath]')
          for (let i = 0; i < rows.length; i++) {
            if (rows[i].getAttribute('data-nodepath') === path) {
              rows[i].scrollIntoView({ block: 'center' })
              break
            }
          }
        }, 0)
      }
      const jump = function (delta) {
        if (!hits.length) return
        const next = (hitIndex + delta + hits.length) % hits.length
        setHitIndex(next)
        setActivePath(hits[next].path)
        scrollToPath(hits[next].path)
      }

      const widgetOf = function (node) {
        const t = String(node.type || '').toLowerCase()
        const disabled = node.disabled === true || node.fixed === true || props.busy
        const value = node.value
        if (t === 'checkbox') {
          return h(BoolInput, { value: value === true || value === 'true', disabled: disabled, onCommit: commit(node) })
        }
        if (t === 'switch') {
          const on = node.activeValue === undefined ? true : node.activeValue
          const off = node.inactiveValue === undefined ? false : node.inactiveValue
          return h(BoolInput, {
            value: value === on,
            disabled: disabled,
            onCommit: function (checked) {
              commit(node)(checked ? on : off, checked ? '开' : '关')
            }
          })
        }
        if (t === 'select' || t === 'cascader') {
          const opts = (node.options || []).filter(function (o) {
            return !o || typeof o !== 'object' || o.visible !== false
          })
          if (!opts.length) return h('code', null, String(value))
          const curIndex = Math.max(
            0,
            opts.findIndex(function (o) {
              return (o && typeof o === 'object' ? o.value : o) === value
            })
          )
          return h(
            'select',
            {
              value: String(curIndex),
              disabled: disabled,
              onChange: function (e) {
                const pick = opts[Number(e.target.value)]
                const v = pick && typeof pick === 'object' ? pick.value : pick
                if (v !== value) commit(node)(v, pick && typeof pick === 'object' ? pick.label : String(v))
              }
            },
            opts.map(function (o, i) {
              const label = o && typeof o === 'object' ? (o.label !== undefined ? o.label : o.value) : o
              return h('option', { key: i, value: String(i) }, String(label))
            })
          )
        }
        if (t === 'number') {
          return h('input', {
            className: 'ms-input',
            type: 'number',
            value: value === undefined || value === null ? '' : String(value),
            min: node.min,
            max: node.max,
            disabled: disabled,
            onBlur: function (e) {
              const n = Number(e.target.value)
              if (Number.isFinite(n) && n !== value) commit(node)(n)
            },
            onKeyDown: function (e) {
              if (e.key === 'Enter') e.currentTarget.blur()
            }
          })
        }
        if (t === 'input') {
          const inputEl = h(TextInput, {
            value: value === undefined || value === null ? '' : String(value),
            numeric: typeof value === 'number',
            disabled: disabled,
            onCommit: commit(node)
          })
          // isformat：右侧追加 DEC/HEX/RAW（写节点 format 属性，扩展 Input.vue 同款入口）
          if (node.isformat !== true) return inputEl
          const fmt = node.format || 'Decimal'
          return h(
            'span',
            { className: 'ms-fmtwrap' },
            inputEl,
            h(
              'select',
              {
                className: 'ms-fmt',
                value: fmt,
                disabled: disabled,
                title: '数值格式（Decimal / Hexadecimal / No check）',
                onChange: function (e) {
                  props.onWrite(API + '/node_prop', { path: node.path + '.format', value: e.target.value }, '格式 → ' + e.target.value)
                }
              },
              [
                ['Decimal', 'DEC'],
                ['Hexadecimal', 'HEX'],
                ['No check', 'RAW']
              ].map(function (pair) {
                return h('option', { key: pair[0], value: pair[0] }, pair[1])
              })
            )
          )
        }
        if (t === 'text' || t === 'span') {
          return h('span', { className: 'ms-readonly' }, value === undefined ? '' : String(value))
        }
        if (value === undefined) return h('span', { className: 'ms-readonly' }, '')
        return h(TextInput, {
          value: String(value),
          numeric: typeof value === 'number',
          disabled: disabled,
          onCommit: commit(node)
        })
      }

      const nodeMeta = function (node) {
        const bad = node.error && typeof node.error === 'string'
        return h(
          'div',
          {
            className: 'ms-node',
            'data-nodepath': node.path,
            'data-active': activePath === node.path ? '1' : '0',
            'data-bad': bad ? '1' : '0',
            'data-disabled': node.disabled ? '1' : '0'
          },
          h(
            'span',
            { className: 'ms-nlabel', title: node.tips || '', onClick: function () { setActivePath(node.path) } },
            h(Highlight, { text: nodeLabel(node), query: q })
          ),
          h('span', { className: 'ms-nval' }, widgetOf(node)),
          node.warning ? h('span', { className: 'ms-nwarn' }, h('span', null, node.warning)) : null,
          bad ? h('span', { className: 'ms-nerr' }, h('span', null, node.error)) : null
        )
      }

      const searching = !!q
      /** table / table-expanded：list[0] 是表头（head.*），list[1] 若是行容器则再展开一层 */
      const addTableRow = function (node) {
        if (tableAdding) return
        setTableAdding(node.path)
        setTableErr('')
        postJson(API + '/table/row_add', { tablePath: node.path })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '添加失败')
            loadTree(true)
          })
          .catch(function (e) { setTableErr(String((e && e.message) || e)) })
          .then(function () { setTableAdding('') })
      }

      const deleteTableRow = function (node, rowKey) {
        if (tableDeleting) return
        setTableDeleting(rowKey)
        setTableErr('')
        postJson(API + '/table/row_del', { tablePath: node.path, rowKey: rowKey })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '删除失败')
            loadTree(true)
          })
          .catch(function (e) { setTableErr(String((e && e.message) || e)) })
          .then(function () { setTableDeleting('') })
      }

      const renderTable = function (node) {        const rows = node.list || []
        if (!rows.length) return null
        /** 具名子节点：模板里的 table 也可能是 `...Table.head` / `...Table.body` 两个子节点 */
        const namedChild = function (suffix) {
          return rows.filter(function (child) {
            return typeof child.path === 'string' && child.path.slice(-(suffix.length + 1)) === '.' + suffix
          })[0]
        }
        const headNode = namedChild('head')
        const bodyNode = namedChild('body')
        let cols = []
        let bodyRows = []
        if (headNode && Array.isArray(headNode.list) && headNode.list.length) {
          // 具名表头 + 具名表体（FreeRTOS Tasks/Queues、TaskHeapTable 等）
          cols = headNode.list
          bodyRows = (bodyNode && Array.isArray(bodyNode.list)) ? bodyNode.list : []
        } else {
          cols = (rows[0] && rows[0].list) || []
          bodyRows = rows.slice(1)
          // 行容器：{ list: [ {list:[cell...]}, ... ] }（NVIC/GPIO 实测量级 63 行）
          if (
            bodyRows.length === 1 &&
            !bodyRows[0].type &&
            Array.isArray(bodyRows[0].list) &&
            bodyRows[0].list.length &&
            Array.isArray(bodyRows[0].list[0].list)
          ) {
            bodyRows = bodyRows[0].list
          }
        }
        /** 表头列的 bind（如 IRQn 列取 cell.label 显示） */
        const colBind = function (col) {
          if (typeof col.bind === 'string') return col.bind
          const hit = (col.list || []).filter(function (c) {
            return c.path.split('.').pop() === 'bind'
          })[0]
          return hit && typeof hit.value === 'string' ? hit.value : ''
        }
        const colName = function (cell, i) {
          return cell.label || cell.path.split('.').pop() || '列' + (i + 1)
        }
        /** 表头提供控件元数据（type/options/min/max/disabled），单元格提供值（对齐 tableBind 的 Proxy 语义） */
        const cellNode = function (col, cell) {
          const bind = colBind(col)
          const value = bind && cell[bind] !== undefined ? cell[bind] : cell.value
          return Object.assign({}, col, {
            value: value,
            path: cell.path,
            writePath: cell.writePath || cell.path + '.value',
            disabled: cell.disabled !== undefined ? cell.disabled : col.disabled,
            error: cell.error !== undefined ? cell.error : col.error,
            label: ''
          })
        }
        const canAdd = (node.list || []).some(function (c) {
          return String(c.path || '').endsWith('.onAdd') && c.value === true
        })
        return h(
          'section',
          { key: node.path, className: 'ms-cnode ms-tablecard' },
          h(
            'header',
            null,
            h('span', { className: 'ms-ctitle' }, nodeLabel(node)),
            h('span', { className: 'ms-count' }, bodyRows.length + ' 行 × ' + cols.length + ' 列'),
            canAdd
              ? h('button', {
                  type: 'button',
                  className: 'ms-btn',
                  style: { marginTop: 0, marginLeft: 'auto' },
                  disabled: tableAdding === node.path,
                  onClick: function () { addTableRow(node) }
                }, tableAdding === node.path ? '添加中…' : '＋ 添加行')
              : null
          ),
          tableErr ? h('p', { className: 'ms-note', style: { color: '#e07474', padding: '2px 10px' } }, tableErr) : null,
          bodyRows.length
            ? h(
                'div',
                { className: 'ms-tblwrap' },
                h(
                  'table',
                  { className: 'ms-tbl' },
                  h('thead', null, h('tr', null,
                    cols.map(function (cell, i) {
                      return h('th', { key: i }, colName(cell, i))
                    }),
                    // 行删除按钮的占位列
                    h('th', { key: '__del', style: { width: '34px' } }, ''),
                  )),
                  h(
                    'tbody',
                    null,
                    bodyRows.map(function (row, ri) {
                      const rowKey = String(row.path || '').split('.').pop() || ''
                      return h(
                        'tr',
                        { key: row.path || ri },
                        (row.list || []).map(function (cell, ci) {
                          return h('td', { key: cell.path || ci, 'data-nodepath': cell.path }, widgetOf(cellNode(cols[ci] || {}, cell)))
                        }),
                        h(
                          'td',
                          { className: 'ms-rowdel-cell' },
                          h(
                            'button',
                            {
                              type: 'button',
                              className: 'ms-rowdel',
                              title: '删除这一行',
                              disabled: !rowKey || tableDeleting === rowKey,
                              onClick: function () { deleteTableRow(node, rowKey) },
                            },
                            tableDeleting === rowKey ? '…' : '×',
                          ),
                        ),
                      )
                    })
                  )
                )
              )
            : h('p', { className: 'ms-note', style: { padding: '4px 10px 8px' } }, '暂无数据行')
        )
      }

      const renderNodes = function (nodes, depth) {
        return (nodes || []).map(function (node, i) {
          if (node.visible === false) return null
          const rawLabel = String(node.label || node.name || node.path.split('.').pop() || '')
          // 内部元数据字段（is/has/err 前缀，如 isErr）不展示；value 等真实值字段保留
          if (rawLabel && /^(is|has|err)/i.test(rawLabel)) return null
          if (searching && !subtreeHit(node)) return null
          if (node.type === 'table' || node.type === 'table-expanded') return renderTable(node)
          const selfWidget = Boolean(node.type && node.type !== 'table' && node.type !== 'table-expanded' && node.value !== undefined)
          const hasKids = node.list && node.list.length && !selfWidget
          if (!hasKids) return nodeMeta(node)
          const key = node.path || i
          const isSet = searching ? true : open[key] === undefined ? depth < 1 : open[key]
          const childEls = renderNodes(node.list, depth + 1).filter(function (x) { return x })
          if (!childEls.length) return null
          return h(
            'section',
            { key: key, className: 'ms-cnode', 'data-depth': Math.min(depth + 1, 4) },
            h(
              'button',
              {
                type: 'button',
                className: 'ms-sec',
                onClick: function () {
                  setOpen(function (o) {
                    const next = Object.assign({}, o)
                    next[key] = !isSet
                    return next
                  })
                }
              },
              h('span', { className: 'ms-caret' }, isSet ? '▾' : '▸'),
              h('span', { className: 'ms-ctitle' }, h(Highlight, { text: nodeLabel(node), query: q })),
              h('span', { className: 'ms-count' }, countLeaves(node) + ' 项')
            ),
            isSet ? h('div', { className: 'ms-cbody-inner' }, childEls) : null
          )
        })
      }

      // 使能状态只读展示（由模板 enabled() 决定；界面上不提供切换，避免写出没人读的 enable 字段）
      const enableSwitch = h(
        'span',
        {
          className: 'ms-chip ms-chip-state' + (enabled ? ' ms-chip-on' : ''),
          title: '使能状态由模板决定（is_ip_enable），在 Mode 里切换'
        },
        enabled ? '已启用' : '已关闭'
      )

      // ---- GPIO 数据：从 GPIO 外设树解析表头/行/IP ----
      const gpioFind = function (node, tail) {
        if (!node) return null
        if (node.path.endsWith('.' + tail)) return node
        const kids = node.list || []
        for (let i = 0; i < kids.length; i++) {
          const r = gpioFind(kids[i], tail)
          if (r) return r
        }
        return null
      }
      const gpioRows = (function () {
        const d = gpioTree.data
        if (!d) return []
        const body = gpioFind(d.node, 'Parameter.body')
        return (body && body.list ? body.list : []).filter(function (r) {
          return r.visible !== false
        })
      })()
      const gpioHead = (function () {
        const d = gpioTree.data
        if (!d) return []
        const head = gpioFind(d.node, 'Parameter.head')
        return (head && head.list) || []
      })()
      const gpioCellOf = function (row, name) {
        return (row.list || []).filter(function (c) {
          return c.path.split('.').pop() === name
        })[0]
      }
      const gpioIpOf = function (row) {
        const cell = gpioCellOf(row, 'ip')
        return cell ? String(cell.value) : 'GPIO'
      }
      const gpioIps = (function () {
        const seen = []
        gpioRows.forEach(function (r) {
          const ip = gpioIpOf(r)
          if (seen.indexOf(ip) < 0) seen.push(ip)
        })
        return seen
      })()

      /** GPIO 引脚表（单层：不再内嵌 IP 页签；filterIp 为空则显示全部） */
      const gpioTable = function (filterIp) {
        if (gpioTree.status === 'loading') return h('p', { className: 'ms-note' }, '读取 GPIO 配置…')
        if (gpioTree.status === 'error') {
          return h('p', { className: 'ms-note', style: { color: 'var(--dsw-alias-state-error-primary)' } }, '读取失败：' + gpioTree.error)
        }
        if (!gpioTree.data) return null
        const COLS = [
          ['pin_num', '引脚编号'],
          ['pin_name', '引脚名称'],
          ['alternate', '信号'],
          ['mode', 'GPIO 模式'],
          ['pull', 'GPIO 上拉/下拉'],
          ['speed', '最大速度'],
          ['level', '输出电平'],
          ['user_label', '用户标签']
        ]
        const colBy = function (name) {
          return gpioHead.filter(function (c) {
            return c.path.split('.').pop() === name
          })[0]
        }
        const rows = filterIp
          ? gpioRows.filter(function (r) {
              return gpioIpOf(r) === filterIp
            })
          : gpioRows
        if (!rows.length) {
          return h('p', { className: 'ms-note' }, filterIp ? '该 IP 没有已分配的引脚（' + filterIp + '）' : 'GPIO 没有已分配的引脚')
        }
        const cellWidget = function (row, name) {
          const cell = gpioCellOf(row, name)
          if (!cell) return ''
          const value = cell.value
          const write = function (v) {
            props.onWrite(API + '/peripheral', { path: cell.writePath || cell.path + '.value', value: v }, row.path.split('.').pop() + ' ' + name + ' → ' + v)
          }
          if (name === 'mode') {
            const modeCell = gpioCellOf(row, '_mode')
            const cur = modeCell ? String(modeCell.value) : ''
            const headCol = colBy('mode')
            const opts = headCol && Array.isArray(headCol.options) ? headCol.options.filter(function (o) {
              return !o || typeof o !== 'object' || o.visible !== false
            }) : []
            if (!opts.length) return h('span', { className: 'ms-readonly' }, cur || '—')
            const idx = Math.max(
              0,
              opts.findIndex(function (o) {
                return (o && typeof o === 'object' ? o.value : o) === cur
              })
            )
            const pinName = row.path.split('.').pop()
            return h(
              'select',
              {
                value: String(idx),
                disabled: props.busy,
                onChange: function (e) {
                  const pick = opts[Number(e.target.value)]
                  const v = pick && typeof pick === 'object' ? pick.value : pick
                  if (v !== cur) props.onWrite(API + '/gpio_mode', { pin: pinName, mode: v }, 'GPIO ' + pinName + ' 模式 → ' + v)
                }
              },
              opts.map(function (o, i) {
                const label = o && typeof o === 'object' ? (o.label !== undefined ? o.label : o.value) : o
                return h('option', { key: i, value: String(i) }, String(label))
              })
            )
          }
          const headCol = colBy(name)
          if (headCol && Array.isArray(headCol.options) && headCol.options.length) {
            const opts = headCol.options.filter(function (o) {
              return !o || typeof o !== 'object' || o.visible !== false
            })
            const idx = Math.max(
              0,
              opts.findIndex(function (o) {
                return (o && typeof o === 'object' ? o.value : o) === value
              })
            )
            return h(
              'select',
              {
                value: String(idx),
                disabled: props.busy,
                onChange: function (e) {
                  const pick = opts[Number(e.target.value)]
                  const v = pick && typeof pick === 'object' ? pick.value : pick
                  if (v !== value) write(v)
                }
              },
              opts.map(function (o, i) {
                const label = o && typeof o === 'object' ? (o.label !== undefined ? o.label : o.value) : o
                return h('option', { key: i, value: String(i) }, String(label))
              })
            )
          }
          return h(TextInput, {
            value: value === undefined || value === null ? '' : String(value),
            disabled: props.busy,
            onCommit: write
          })
        }
        return h(
          'div',
          { className: 'ms-tblwrap' },
          h(
            'table',
            { className: 'ms-tbl' },
            h('thead', null, h('tr', null, COLS.map(function (c) {
              return h('th', { key: c[0] }, c[1])
            }))),
            h(
              'tbody',
              null,
              rows.map(function (row, ri) {
                return h('tr', { key: row.path || ri }, COLS.map(function (c) {
                  return h('td', { key: c[0] }, cellWidget(row, c[0]))
                }))
              })
            )
          )
        )
      }

      // 页签只列「模板里可见」的分支（visible:false 的直接不出现，而不是置灰）；GPIO 是懒加载页签
      const gpioRowCount = (function () {
        const d = gpioTree.data
        if (!d) return -1
        const find = function (n, tail) {
          if (!n) return null
          if (n.path.endsWith('.' + tail)) return n
          const kids = n.list || []
          for (let i = 0; i < kids.length; i++) {
            const r = find(kids[i], tail)
            if (r) return r
          }
          return null
        }
        const body = find(d.node, 'Parameter.body')
        return body && body.list ? body.list.length : 0
      })()

      // 单层页签：GPIO 外设 = IP 页签 + NVIC；中间件外设 = 每个配置分支一个页签；其它 = Parameter / GPIO / NVIC / DMA
      const gpioMode = !branchVisible(paramBranch) && configBranches.length === 0
      const TABS = []
      let activeTab = tab
      if (gpioMode) {
        const selIp = gpioIps.indexOf(gpioIp) >= 0 ? gpioIp : gpioIps[0]
        const sawNvic = branchVisible(nvicBranch)
        if (sawNvic && gpioIp === 'NVIC') activeTab = 'NVIC'
        else activeTab = selIp || (sawNvic ? 'NVIC' : '')
        gpioIps.forEach(function (ip) {
          TABS.push({ key: ip, label: ip, gpioIp: ip })
        })
        if (sawNvic) TABS.push({ key: 'NVIC', label: 'NVIC', gpioIp: 'NVIC' })
      } else {
        if (branchVisible(paramBranch)) TABS.push({ key: 'parameter', label: 'Parameter' })
        configBranches.forEach(function (b) {
          TABS.push({ key: b.path, label: spacedLabel(b), branch: b })
        })
        // 只有真的分配了引脚才给 GPIO 页签，避免中间件外设出现空表
        if (gpioRowCount > 0) TABS.push({ key: 'gpio', label: 'GPIO' })
        if (branchVisible(nvicBranch)) TABS.push({ key: 'nvic', label: 'NVIC' })
        if (branchVisible(dmaBranch)) TABS.push({ key: 'dma', label: 'DMA' })
        const ok = TABS.filter(function (t) {
          return t.key === tab
        })[0]
        activeTab = ok ? tab : TABS.length ? TABS[0].key : tab
      }

      /** 分支节点本身是 table 时整体成表；否则递归渲染子节点（visible:false 的分支不渲染） */
      const renderBranch = function (branch) {
        if (!branch || branch.visible === false) return null
        if (branch.type === 'table' || branch.type === 'table-expanded') return renderTable(branch)
        return renderNodes(branch.list, 0)
      }

      // 当前页签若是「配置分支」（中间件外设），直接渲染该分支
      const branchTab = TABS.filter(function (t) {
        return !!t.branch && t.key === activeTab
      })[0]
      const body = gpioMode
        ? activeTab === 'NVIC'
          ? renderBranch(nvicBranch)
          : gpioTable(activeTab)
        : branchTab
          ? renderBranch(branchTab.branch)
          : activeTab === 'parameter'
            ? paramBranch && branchVisible(paramBranch)
              ? renderBranch(paramBranch)
              : h('p', { className: 'ms-note' }, '该外设没有 Parameter 配置（模板 visible:false）')
            : activeTab === 'gpio'
              ? gpioTable(props.periph)
              : activeTab === 'nvic'
                ? nvicBranch
                  ? renderBranch(nvicBranch)
                  : h('p', { className: 'ms-note' }, '该外设没有 NVIC 配置')
                : dmaBranch
                  ? renderBranch(dmaBranch)
                  : h('p', { className: 'ms-note' }, '该外设没有 DMA 配置')

      // 未使能：保留 Mode 面板（用户要从这里选模式来启用），隐藏其余配置
      if (!enabled) {
        return h(
          'div',
          { className: 'ms-config' },
          h(
            'div',
            { className: 'ms-chead' },
            h('span', { className: 'ms-ctitle' }, tree.data.peripheral),
            tree.data.counts && tree.data.counts.truncated
              ? h('span', { className: 'ms-chip ms-chip-warn', title: '节点过多，树已截断显示' }, '已截断')
              : null,
            enableSwitch
          ),
          modeBranch && modeBranch.list && branchVisible(modeBranch)
            ? h(
                'section',
                { className: 'ms-cgroup ms-modecard' },
                h('header', null, h('span', null, nodeLabel(modeBranch)), h('span', { className: 'ms-count' }, countLeaves(modeBranch) + ' 项')),
                h('div', { className: 'ms-modebody' }, renderBranch(modeBranch))
              )
            : null,
          h(
            'div',
            { className: 'ms-note', style: { padding: '10px 12px 0' } },
            '外设未启用：在上方 Mode 里选择模式即可启用，启用后显示其余配置项'
          )
        )
      }

      return h(
        'div',
        { className: 'ms-config' },
        h(
          'div',
          { className: 'ms-chead' },
          h('span', { className: 'ms-ctitle' }, tree.data.peripheral),
          tree.data.counts && tree.data.counts.truncated
            ? h('span', { className: 'ms-chip ms-chip-warn', title: '节点过多，树已截断显示' }, '已截断')
            : null,
          enableSwitch
        ),
        h(
          'div',
          { className: 'ms-csearch' },
          h('input', {
            ref: searchRef,
            className: 'ms-search',
            placeholder: '搜索配置（Ctrl+F）',
            value: query,
            onChange: function (e) {
              setQuery(e.target.value)
              setHitIndex(0)
              setActivePath('')
            }
          }),
          searching
            ? h(
                'span',
                { className: 'ms-note', style: { margin: 0 } },
                hitTotal ? hitIndex + 1 + '/' + hitTotal : '无匹配'
              )
            : null,
          h(
            'button',
            { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, disabled: !hitTotal, onClick: function () { jump(-1) } },
            '↑'
          ),
          h(
            'button',
            { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, disabled: !hitTotal, onClick: function () { jump(1) } },
            '↓'
          ),
          query
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'ms-btn',
                  style: { marginTop: 0 },
                  onClick: function () {
                    setQuery('')
                    setActivePath('')
                  }
                },
                '清除'
              )
            : null
        ),
        modeBranch && modeBranch.list && branchVisible(modeBranch)
          ? h(
              'section',
              { className: 'ms-cgroup ms-modecard' },
              h('header', null, h('span', null, nodeLabel(modeBranch)), h('span', { className: 'ms-count' }, countLeaves(modeBranch) + ' 项')),
              h('div', { className: 'ms-modebody' }, renderBranch(modeBranch))
            )
          : null,
        h(
          'div',
          { className: 'ms-ctabs' },
          TABS.map(function (t) {
            const empty = !gpioMode && !t.lazy && !t.gpioIp && t.count === 0
            return h(
              'button',
              {
                key: t.key,
                type: 'button',
                className: 'ms-ctab',
                'data-active': activeTab === t.key ? '1' : '0',
                disabled: empty,
                onClick: function () {
                  if (t.gpioIp) setGpioIp(t.gpioIp)
                  else setTab(t.key)
                  setHitIndex(0)
                  setActivePath('')
                }
              },
              t.label
            )
          })
        ),
        h('div', { className: 'ms-cscroll', ref: scrollRef }, body),
        // 说明区只在有选中字段时占位；没选中时不显示任何提示条
        currentNode
          ? h(
              'div',
              { className: 'ms-desc' },
              h(
                'div',
                null,
                h('div', { className: 'ms-desc-label' }, nodeLabel(currentNode)),
                h('div', { className: 'ms-desc-path' }, currentNode.path),
                currentNode.tips ? h('div', { className: 'ms-desc-tips' }, currentNode.tips) : null,
                currentNode.warning ? h('div', { className: 'ms-desc-warn' }, currentNode.warning) : null
              )
            )
          : null
      )
    }


    // ---------------- 串口（对齐扩展串口工具的最小实现） ----------------
// @part 08-serial.js — 由 build-client.mjs 拼接；改这里，不要手改 client.js
    function SerialTab() {
      const portsState = React.useState([])
      const ports = portsState[0]
      const setPorts = portsState[1]
      const portState = React.useState('')
      const port = portState[0]
      const setPort = portState[1]
      const sourceState = React.useState('serial')
      const source = sourceState[0]
      const setSource = sourceState[1]
      const channelState = React.useState('0')
      const channel = channelState[0]
      const setChannel = channelState[1]
      const rttPortState = React.useState('19021')
      const rttPort = rttPortState[0]
      const setRttPort = rttPortState[1]
      const openState = React.useState(false)
      const opening = openState[0]
      const setOpening = openState[1]
      const rttBufRef = React.useRef('')
      const jobRef = React.useRef(null)
      const reState = React.useState('')
      const waveRe = reState[0]
      const setWaveRe = reState[1]
      const waveWinState = React.useState('15')
      const waveWin = waveWinState[0]
      const setWaveWin = waveWinState[1]
      const waveMinState = React.useState('')
      const waveMin = waveMinState[0]
      const setWaveMin = waveMinState[1]
      const waveMaxState = React.useState('')
      const waveMax = waveMaxState[0]
      const setWaveMax = waveMaxState[1]
      const waveNamesState = React.useState('')
      const waveNames = waveNamesState[0]
      const setWaveNames = waveNamesState[1]
      const waveColorsState = React.useState([])
      const waveColors = waveColorsState[0]
      const setWaveColors = waveColorsState[1]
      const wave3dState = React.useState('off')
      const wave3d = wave3dState[0]
      const setWave3d = wave3dState[1]
      const waveFreezeState = React.useState(false)
      const waveFreeze = waveFreezeState[0]
      const setWaveFreeze = waveFreezeState[1]
      const frozenRef = React.useRef(null)
      const cursorState = React.useState(null)
      const cursor = cursorState[0]
      const setCursor = cursorState[1]
      const waveRawHState = React.useState(150)
      const waveRawH = waveRawHState[0]
      const setWaveRawH = waveRawHState[1]
      const wavePlotVerRef = React.useRef(-1)
      const waveTitleState = React.useState('')
      const waveTitle = waveTitleState[0]
      const setWaveTitle = waveTitleState[1]
      const waveGeomRef = React.useRef(null)
      const wavePtsRef = React.useRef(null)
      const baudState = React.useState('115200')
      const baud = baudState[0]
      const setBaud = baudState[1]
      const connState = React.useState(false)
      const connected = connState[0]
      const setConnected = connState[1]
      const linesState = React.useState([])
      const lines = linesState[0]
      const setLines = linesState[1]
      const pendState = React.useState({ text: '', hex: '' })
      const pending = pendState[0]
      const setPending = pendState[1]
      const seqRef = React.useRef(0)
      const viewState = React.useState('text')
      const view = viewState[0]
      const setView = viewState[1]
      const hexState = React.useState(false)
      const hexSend = hexState[0]
      const setHexSend = hexState[1]
      const crlfState = React.useState(true)
      const crlf = crlfState[0]
      const setCrlf = crlfState[1]
      const logQueryState = React.useState('')
      const logQuery = logQueryState[0]
      const setLogQuery = logQueryState[1]
      const histState = React.useState(function () {
        try {
          const a = JSON.parse(localStorage.getItem('mcustudio.serial.history') || '[]')
          return Array.isArray(a) ? a.slice(0, 50) : []
        } catch {
          return []
        }
      })
      const history = histState[0]
      const setHistory = histState[1]
      const histIdxRef = React.useRef(-1)
      const fileRef = React.useRef(null)
      const inputRef = React.useRef('')
      const repeatState = React.useState(false)
      const repeat = repeatState[0]
      const setRepeat = repeatState[1]
      const repeatRef = React.useRef(false)
      const repMsState = React.useState('1000')
      const repMs = repMsState[0]
      const setRepMs = repMsState[1]
      const sendRef = React.useRef(null)
      const inputState = React.useState('')
      const input = inputState[0]
      const setInput = inputState[1]
      const errState = React.useState('')
      const err = errState[0]
      const setErr = errState[1]
      const dtrState = React.useState(true)
      const dtr = dtrState[0]
      const setDtr = dtrState[1]
      const rtsState = React.useState(true)
      const rts = rtsState[0]
      const setRts = rtsState[1]
      const tsState = React.useState(false)
      const showTs = tsState[0]
      const setShowTs = tsState[1]
      const autoState = React.useState(true)
      const autoScroll = autoState[0]
      const setAutoScroll = autoState[1]
      const pausedState = React.useState(false)
      const paused = pausedState[0]
      const setPaused = pausedState[1]
      const pausedRef = React.useRef(false)
      const pausedBufRef = React.useRef([])
      const logRef = React.useRef(null)
      const rawRef = React.useRef(null)

      const loadPorts = function () {
        postJson(API + '/serial/list', {})
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '枚举串口失败')
            setPorts(r.ports || [])
            setPort(function (prev) {
              if (prev) return prev
              return r.ports && r.ports.length ? r.ports[0].path : ''
            })
          })
          .catch(function (e) {
            setErr(String((e && e.message) || e))
          })
      }
      React.useEffect(function () {
        loadPorts()
      }, [])

      // 切走再切回时组件会重挂载：向宿主恢复会话状态（会话本身在宿主里，不随 UI 断开）
      React.useEffect(function () {
        postJson(API + '/serial/status', {})
          .then(function (r) {
            if (!r || r.connected !== true) return
            if (r.source === 'rtt') {
              setSource('rtt')
              setChannel(String(r.channel || 0))
            } else {
              setSource('serial')
              if (r.port) setPort(String(r.port))
              if (r.baud) setBaud(String(r.baud))
            }
            setConnected(true)
          })
          .catch(function () {})
      }, [])

      // Agent 波形配置同步：serial_plot 写到宿主，面板定时拉取并重放
      React.useEffect(function () {
        const timer = setInterval(function () {
          fetchJson(API + '/serial/plot')
            .then(function (r) {
              if (!r || r.version === undefined || r.version === wavePlotVerRef.current) return
              wavePlotVerRef.current = r.version
              const c = r.config
              if (!c) return
              if (c.windowSec) setWaveWin(String(c.windowSec))
              if (c.yMin !== undefined && c.yMin !== null) setWaveMin(String(c.yMin))
              if (c.yMax !== undefined && c.yMax !== null) setWaveMax(String(c.yMax))
              if (c.title !== undefined) setWaveTitle(String(c.title || ''))
              if (c.attitude && (c.attitude.order === 'rpy' || c.attitude.order === 'quat')) setWave3d(c.attitude.order)
              else if (c.attitude === null) setWave3d('off')
              if (Array.isArray(c.channels) && c.channels.length) {
                const max = Math.max.apply(null, c.channels.map(function (x) { return Number(x.col) || 0 }))
                const names = new Array(max + 1).fill('')
                const colors = new Array(max + 1).fill('')
                c.channels.forEach(function (x) {
                  const i = Number(x.col) || 0
                  names[i] = String(x.label || '')
                  if (x.color) colors[i] = String(x.color)
                })
                setWaveNames(names.join(','))
                setWaveColors(colors)
              }
            })
            .catch(function () {})
        }, 2000)
        return function () { clearInterval(timer) }
      }, [])

      // 外部会话检测：Agent 通过 MCP 打开串口后，面板自动同步连接状态
      React.useEffect(function () {
        if (connected) return undefined
        const timer = setInterval(function () {
          postJson(API + '/serial/status', {})
            .then(function (r) {
              if (!r || r.connected !== true) return
              if (r.source === 'rtt') {
                setSource('rtt')
                setChannel(String(r.channel || 0))
              } else {
                setSource('serial')
                if (r.port) setPort(String(r.port))
                if (r.baud) setBaud(String(r.baud))
              }
              setConnected(true)
            })
            .catch(function () {})
        }, 1500)
        return function () { clearInterval(timer) }
      }, [connected])

      // 串口 / RTT / 波形偏好持久化（刷新后保留）
      const PREF_KEY = 'mcustudio.serial.prefs.v1'
      React.useEffect(function () {
        try {
          const p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}')
          if (p.source === 'rtt' || p.source === 'serial') setSource(p.source)
          if (p.port) setPort(String(p.port))
          if (p.baud) setBaud(String(p.baud))
          if (p.channel !== undefined) setChannel(String(p.channel))
          if (p.rttPort) setRttPort(String(p.rttPort))
          if (typeof p.hexSend === 'boolean') setHexSend(p.hexSend)
          if (typeof p.crlf === 'boolean') setCrlf(p.crlf)
          if (typeof p.showTs === 'boolean') setShowTs(p.showTs)
          if (typeof p.autoScroll === 'boolean') setAutoScroll(p.autoScroll)
          if (p.view === 'text' || p.view === 'hex' || p.view === 'wave') setView(p.view)
          if (typeof p.waveRe === 'string') setWaveRe(p.waveRe)
          if (p.waveWin !== undefined) setWaveWin(String(p.waveWin))
          if (typeof p.waveMin === 'string') setWaveMin(p.waveMin)
          if (typeof p.waveMax === 'string') setWaveMax(p.waveMax)
          if (typeof p.waveNames === 'string') setWaveNames(p.waveNames)
          if (Array.isArray(p.waveColors)) setWaveColors(p.waveColors.filter(function (c) { return typeof c === 'string' }))
          if (p.wave3d === 'rpy' || p.wave3d === 'quat') setWave3d(p.wave3d)
        } catch {
          /* ignore */
        }
      }, [])
      React.useEffect(function () {
        try {
          localStorage.setItem(
            PREF_KEY,
            JSON.stringify({
              source: source,
              port: port,
              baud: baud,
              channel: channel,
              rttPort: rttPort,
              hexSend: hexSend,
              crlf: crlf,
              showTs: showTs,
              autoScroll: autoScroll,
              view: view,
              waveRe: waveRe,
              waveWin: waveWin,
              waveMin: waveMin,
              waveMax: waveMax,
              waveNames: waveNames,
              wave3d: wave3d,
              waveColors: waveColors
            })
          )
        } catch {
          /* ignore */
        }
      }, [source, port, baud, channel, rttPort, hexSend, crlf, showTs, autoScroll, view, waveRe, waveWin, waveMin, waveMax, waveNames, wave3d, waveColors])

      React.useEffect(
        function () {
          if (!connected) return undefined
          const apply = function (r) {
            if (!r || r.ok === false) {
              if (r && r.error) setErr(String(r.error))
              if (r && r.connected === false) setConnected(false)
              return
            }
            if (r.err) setErr(r.err)
            setPending({ text: r.pending || '', hex: r.pendingHex || '' })
            if (r.lines && r.lines.length) {
              seqRef.current = r.lines[r.lines.length - 1].seq
              if (pausedRef.current) {
                // 暂停：先缓冲，恢复时一次性补显示（最多 2000 行）
                pausedBufRef.current = pausedBufRef.current.concat(r.lines).slice(-2000)
              } else {
                setLines(function (prev) {
                  return prev.concat(r.lines).slice(-2000)
                })
              }
            }
            if (r.connected === false) setConnected(false)
          }

          // 首选 SSE（宿主 120ms 推一次）；不可用/断线时退回 150ms 轮询
          let es = null
          let timer = null
          const startPolling = function () {
            if (timer) return
            timer = setInterval(function () {
              postJson(API + '/serial/read', { after: seqRef.current })
                .then(apply)
                .catch(function () {})
            }, 150)
          }
          const stopPolling = function () {
            if (timer) clearInterval(timer)
            timer = null
          }
          if (typeof EventSource !== 'undefined') {
            try {
              es = new EventSource(API + '/serial/stream')
              es.onmessage = function (ev) {
                try {
                  apply(JSON.parse(ev.data))
                } catch {
                  /* ignore */
                }
              }
              es.onerror = function () {
                if (es) es.close()
                es = null
                startPolling()
              }
            } catch {
              startPolling()
            }
          } else {
            startPolling()
          }
          return function () {
            if (es) es.close()
            stopPolling()
          }
        },
        [connected]
      )

      React.useEffect(
        function () {
          if (view === 'wave' && autoScroll && rawRef.current) {
            rawRef.current.scrollTop = rawRef.current.scrollHeight
          }
          if (!autoScroll || !logRef.current) return
          logRef.current.scrollTop = logRef.current.scrollHeight
        },
        [lines, autoScroll, view]
      )

      const open = function () {
        setErr('')
        if (source === 'rtt') {
          setOpening(true)
          postJson(API + '/rtt/open', {
            channel: Number(channel) || 0,
            port: Number(rttPort) || 19021,
            async: true
          })
            .then(function (r) {
              if (!r || r.ok === false || !r.jobId) throw new Error((r && r.error) || 'RTT 打开失败')
              const id = r.jobId
              jobRef.current = id
              const timer = setInterval(function () {
                postJson(API + '/job/status', { id: id })
                  .then(function (s) {
                    if (!s || s.ok === false) {
                      clearInterval(timer)
                      jobRef.current = null
                      setOpening(false)
                      setErr((s && s.error) || 'job 状态不可用')
                      return
                    }
                    if (s.status === 'running' || s.status === 'cancelling') return
                    clearInterval(timer)
                    jobRef.current = null
                    setOpening(false)
                    if (s.status === 'done') {
                      setLines([])
                      setPending({ text: '', hex: '' })
                      rttBufRef.current = ''
                      seqRef.current = 0
                      setConnected(true)
                    } else if (s.status === 'cancelled') {
                      setErr('已取消：后台打开完成后会立即关闭 RTT 会话')
                    } else {
                      const rr = s.result || {}
                      setErr((rr.error || s.error || 'RTT 打开失败') + (rr.hint ? '（' + rr.hint + '）' : ''))
                    }
                  })
                  .catch(function () {
                    clearInterval(timer)
                    jobRef.current = null
                    setOpening(false)
                  })
              }, 400)
            })
            .catch(function (e) {
              setOpening(false)
              setErr(String((e && e.message) || e))
            })
          return
        }
        if (!port) {
          setErr('请先选择串口')
          return
        }
        if (!Number(baud) || Number(baud) <= 0) {
          setErr('波特率需为正整数')
          return
        }
        postJson(API + '/serial/open', { port: port, baudRate: Number(baud), dtr: dtr, rts: rts })
          .then(function (r) {
            if (!r || r.ok === false) {
              throw new Error(((r && r.error) || '打开失败') + (r && r.hint ? '（' + r.hint + '）' : ''))
            }
            setLines([])
            setPending({ text: '', hex: '' })
            seqRef.current = 0
            setConnected(true)
          })
          .catch(function (e) {
            setErr(String((e && e.message) || e))
          })
      }
      const close = function () {
        postJson(API + '/serial/close', {})
          .then(function () {
            setConnected(false)
          })
          .catch(function (e) {
            setErr(String((e && e.message) || e))
          })
      }
      const send = function (keepInput) {
        const text = input
        if (!text) return
        postJson(API + '/serial/write', { text: text, hex: hexSend, crlf: crlf })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '发送失败')
            if (!keepInput) setInput('')
            setHistory(function (prev) {
              if (prev[0] === text) return prev
              const next = [text].concat(prev).slice(0, 50)
              try {
                localStorage.setItem('mcustudio.serial.history', JSON.stringify(next))
              } catch {
                /* ignore */
              }
              return next
            })
            histIdxRef.current = -1
          })
          .catch(function (e) {
            setErr(String((e && e.message) || e))
          })
      }
      sendRef.current = send
      inputRef.current = input
      repeatRef.current = repeat

      // 周期发送：有连接且输入非空时按间隔发送，不自动清空输入
      React.useEffect(
        function () {
          if (!repeat) return undefined
          const period = Math.max(100, Number(repMs) || 1000)
          const timer = setInterval(function () {
            if (connected && inputRef.current) sendRef.current(true)
          }, period)
          return function () {
            clearInterval(timer)
          }
        },
        [repeat, connected, repMs]
      )

      const sendFile = function (file) {
        if (!file) return
        const reader = new FileReader()
        reader.onload = function () {
          try {
            const bytes = new Uint8Array(reader.result)
            const CHUNK = 512
            let offset = 0
            const sendChunk = function () {
              if (offset >= bytes.length) return
              const end = Math.min(offset + CHUNK, bytes.length)
              let hex = ''
              for (let i = offset; i < end; i++) hex += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16) + ' '
              offset = end
              postJson(API + '/serial/write', { text: hex.trim(), hex: true, crlf: false })
                .then(function (r) {
                  if (!r || r.ok === false) throw new Error((r && r.error) || '发送文件失败')
                  sendChunk()
                })
                .catch(function (e) {
                  setErr(String((e && e.message) || e))
                })
            }
            sendChunk()
          } catch (e) {
            setErr(String((e && e.message) || e))
          }
        }
        reader.readAsArrayBuffer(file)
      }

      const signal = function (which, value) {
        if (which === 'dtr') setDtr(value)
        else setRts(value)
        postJson(API + '/serial/signals', { dtr: which === 'dtr' ? value : dtr, rts: which === 'rts' ? value : rts }).catch(
          function () {}
        )
      }

      const WAVE_COLORS = ['#4a7ed8', '#3fb950', '#d29922', '#f85149', '#a371f7', '#39c5cf', '#ec8e2c', '#db6d28']
      /** 解析一行数字：支持 "1.2 3.4" / "temp:25.3" / "TEMP=45.25 TH=60" */
      const parseWave = function (text) {
        const s = String(text || '').trim()
        if (!s) return null
        if (waveRe) {
          let rx = null
          try {
            rx = new RegExp(waveRe, 'g')
          } catch (e) {
            return null
          }
          const out = []
          let m = rx.exec(s)
          let guard = 0
          while (m && guard < 64) {
            guard += 1
            const names = m.groups ? Object.keys(m.groups) : []
            for (let i = 1; i < m.length; i++) {
              const raw = m[i]
              if (raw === undefined || raw === '') continue
              if (!/^-?\d+(?:\.\d+)?$/.test(String(raw).trim())) continue
              let label = ''
              for (let k = 0; k < names.length; k++) {
                if (m.groups[names[k]] === raw) {
                  label = names[k]
                  break
                }
              }
              out.push({ label: label, value: Number(raw) })
            }
            m = rx.exec(s)
          }
          return out.length ? out : null
        }
        const tokens = s.split(/[\s,]+/).filter(Boolean)
        if (!tokens.length) return null
        const kv = []
        let allKV = true
        tokens.forEach(function (tok) {
          const m = /^([A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5.\-]*)[=:]([-+]?\d+(?:\.\d+)?)$/.exec(tok)
          if (m) kv.push({ label: m[1], value: Number(m[2]) })
          else allKV = false
        })
        if (allKV && kv.length) return kv
        if (/^[-+]?(\d+(?:\.\d+)?)([\s,]+[-+]?(\d+(?:\.\d+)?))*$/.test(s)) {
          return tokens.map(function (x) {
            return { label: '', value: Number(x) }
          })
        }
        return null
      }
      const waveLive = React.useMemo(
        function () {
          const pts = []
          const labels = []
          lines.forEach(function (l) {
            if (l.dir !== 'rx') return
            const kv = parseWave(l.text)
            if (!kv || !kv.length) return
            kv.forEach(function (item, i) {
              if (item.label && !labels[i]) labels[i] = item.label
            })
            pts.push({ t: l.ts, v: kv.map(function (x) { return x.value }) })
          })
          return { pts: pts.slice(-1500), labels: labels }
        },
        [lines]
      )
      const wave = waveFreeze && frozenRef.current ? frozenRef.current : waveLive
      /** 姿态：每行 3 数（roll/pitch/yaw 度）或 4 数（四元数 w/x/y/z） */
      const latestAttitude = function () {
        const pts = wave.pts
        for (let i = pts.length - 1; i >= 0; i--) {
          const v = pts[i].v
          if (v.length === 3 || v.length === 4) {
            return { v: v, t: pts[i].t }
          }
        }
        return null
      }

      const attitudeMatrix = function (v) {
        if (v.length === 4) {
          let w = v[0], x = v[1], y = v[2], z = v[3]
          const n = Math.sqrt(w * w + x * x + y * y + z * z) || 1
          w /= n; x /= n; y /= n; z /= n
          return [
            [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
            [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
            [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]
          ]
        }
        const rad = Math.PI / 180
        const r = (v[0] || 0) * rad
        const p = (v[1] || 0) * rad
        const yw = (v[2] || 0) * rad
        const cr = Math.cos(r), sr = Math.sin(r)
        const cp = Math.cos(p), sp = Math.sin(p)
        const cy = Math.cos(yw), sy = Math.sin(yw)
        return [
          [cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr],
          [sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr],
          [-sp, cp * sr, cp * cr]
        ]
      }

      const renderAttitude = function () {
        const W = 640
        const H = 280
        const a = latestAttitude()
        if (!a) {
          return h(
            'div',
            { className: 'ms-note', style: { margin: '18px 6px' } },
            '等待姿态行…每行需要 3 个数字（roll pitch yaw，度）或 4 个数字（四元数 w x y z）'
          )
        }
        const axes = wave3d === 'quat' ? 4 : 3
        const useV = a.v.length >= axes ? a.v.slice(0, axes) : a.v
        const R = attitudeMatrix(useV)
        const rot = function (p) {
          return [
            R[0][0] * p[0] + R[0][1] * p[1] + R[0][2] * p[2],
            R[1][0] * p[0] + R[1][1] * p[1] + R[1][2] * p[2],
            R[2][0] * p[0] + R[2][1] * p[1] + R[2][2] * p[2]
          ]
        }
        const view = function (p) {
          // 固定相机：先绕 Y 0.62，再绕 X -0.36
          const cy = Math.cos(0.62), sy = Math.sin(0.62)
          const cx = Math.cos(-0.36), sx = Math.sin(-0.36)
          const x1 = p[0] * cy + p[2] * sy
          const z1 = -p[0] * sy + p[2] * cy
          const y1 = p[1] * cx - z1 * sx
          const z2 = p[1] * sx + z1 * cx
          const s = 118 / (1 + z2 * 0.28)
          return { x: W / 2 + x1 * s, y: H / 2 + 10 - y1 * s, z: z2 }
        }
        const verts = [
          [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
          [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]
        ].map(function (p) {
          const r = rot([p[0] * 0.72, p[1] * 0.45, p[2] * 0.9])
          return view(r)
        })
        const faces = [
          { idx: [0, 1, 2, 3], color: '#4a7ed8' },
          { idx: [4, 5, 6, 7], color: '#3fb950' },
          { idx: [0, 1, 5, 4], color: '#d29922' },
          { idx: [2, 3, 7, 6], color: '#f85149' },
          { idx: [1, 2, 6, 5], color: '#a371f7' },
          { idx: [0, 3, 7, 4], color: '#39c5cf' }
        ]
        const drawn = []
        faces.forEach(function (face, fi) {
          const ps = face.idx.map(function (i) { return verts[i] })
          const depth = ps.reduce(function (s, p) { return s + p.z }, 0) / 4
          const points = ps.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1) }).join(' ')
          drawn.push({ depth: depth, key: 'f' + fi, points: points, color: face.color })
        })
        drawn.sort(function (a2, b2) { return a2.depth - b2.depth })
        const children = drawn.map(function (d) {
          return h('polygon', {
            key: d.key,
            points: d.points,
            fill: d.color,
            'fill-opacity': 0.18,
            stroke: d.color,
            'stroke-width': 1.2
          })
        })
        // 坐标轴
        const O = view(rot([0, 0, 0]))
        const ax = [
          { p: [1.5, 0, 0], c: '#f85149', label: 'X' },
          { p: [0, 1.5, 0], c: '#3fb950', label: 'Y' },
          { p: [0, 0, 1.5], c: '#4a7ed8', label: 'Z' }
        ]
        ax.forEach(function (axis) {
          const P = view(rot(axis.p))
          children.push(h('line', { key: 'ax' + axis.label, x1: O.x, y1: O.y, x2: P.x, y2: P.y, stroke: axis.c, 'stroke-width': 1.4 }))
          children.push(h('text', { key: 'tx' + axis.label, x: P.x, y: P.y, fill: axis.c, 'font-size': 10 }, axis.label))
        })
        const nums = useV.map(function (n) { return Number(n).toFixed(2) }).join('  ')
        const kind = useV.length === 4 ? '四元数 w x y z' : 'roll pitch yaw（度）'
        return h(
          'div',
          { className: 'ms-wave' },
          h(
            'div',
            { className: 'ms-wave-legend' },
            h('span', { key: 'kind', className: 'ms-note' }, '姿态 · ' + kind + ' · '),
            h('b', { key: 'vals' }, nums)
          ),
          h(
            'svg',
            { viewBox: '0 0 ' + W + ' ' + H, className: 'ms-wave-svg', preserveAspectRatio: 'xMidYMid meet' },
            children
          )
        )
      }

      const renderWaveView = function () {
        return wave3d === 'off' ? renderWave() : renderAttitude()
      }

      const renderWave = function () {
        const W = 640
        const H = 260
        const padL = 40
        const padR = 10
        const padT = 18
        const padB = 22
        const pts = wave.pts
        if (!pts.length) {
          return h('div', { className: 'ms-note', style: { margin: '18px 6px' } }, '等待数字行…（如 1.65 25.3 / temp:25.3 / TEMP=45 TH=60）')
        }
        const channels = pts.reduce(function (m, p) { return Math.max(m, p.v.length) }, 0)
        const customNames = String(waveNames || '')
          .split(',')
          .map(function (x) { return x.trim() })
        const labels = []
        const chanColors = []
        for (let i = 0; i < channels; i++) {
          labels[i] = customNames[i] || wave.labels[i] || 'CH' + (i + 1)
          chanColors[i] = /^#[0-9a-fA-F]{6}$/.test(waveColors[i] || '') ? waveColors[i] : WAVE_COLORS[i % WAVE_COLORS.length]
        }
        const winMs = Math.max(2, Math.min(120, Number(waveWin) || 15)) * 1000
        const t1 = pts[pts.length - 1].t
        const t0 = t1 - winMs
        wavePtsRef.current = pts
        let lo = Infinity
        let hi = -Infinity
        pts.forEach(function (p) {
          if (p.t < t0) return
          p.v.forEach(function (v) {
            if (!Number.isFinite(v)) return
            if (v < lo) lo = v
            if (v > hi) hi = v
          })
        })
        if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
          lo = 0
          hi = 1
        }
        if (hi - lo < 1e-9) {
          lo -= 1
          hi += 1
        }
        const yMinUser = Number(waveMin)
        const yMaxUser = Number(waveMax)
        const yFixed = waveMin !== '' && waveMax !== '' && Number.isFinite(yMinUser) && Number.isFinite(yMaxUser) && yMaxUser > yMinUser
        if (yFixed) {
          lo = yMinUser
          hi = yMaxUser
        } else {
          const span = hi - lo
          lo -= span * 0.08
          hi += span * 0.08
        }
        const plotW = W - padL - padR
        const plotH = H - padT - padB
        const xOf = function (ts) {
          return padL + ((ts - t0) / winMs) * plotW
        }
        const yOf = function (v) {
          return padT + (1 - (v - lo) / (hi - lo)) * plotH
        }
        waveGeomRef.current = { t0: t0, winMs: winMs, padL: padL, plotW: plotW, W: W }
        const children = []
        // 网格 + 纵轴刻度
        for (let i = 0; i <= 4; i++) {
          const y = padT + (plotH * i) / 4
          const val = hi - ((hi - lo) * i) / 4
          children.push(h('line', { key: 'gy' + i, x1: padL, y1: y, x2: W - padR, y2: y, stroke: '#30363d', 'stroke-width': 1 }))
          children.push(
            h('text', { key: 'ty' + i, x: 4, y: y + 3, fill: '#8b949e', 'font-size': 9 }, val >= 100 ? val.toFixed(0) : val.toFixed(2))
          )
        }
        for (let i = 0; i <= 4; i++) {
          const x = padL + (plotW * i) / 4
          children.push(h('line', { key: 'gx' + i, x1: x, y1: padT, x2: x, y2: H - padB, stroke: '#21262d', 'stroke-width': 1 }))
        }
        for (let ch = 0; ch < channels; ch++) {
          const ptsStr = pts
            .filter(function (p) { return p.t >= t0 && Number.isFinite(p.v[ch]) })
            .map(function (p) { return xOf(p.t).toFixed(1) + ',' + yOf(p.v[ch]).toFixed(1) })
            .join(' ')
          if (ptsStr) {
            children.push(
              h('polyline', {
                key: 'ln' + ch,
                points: ptsStr,
                fill: 'none',
                stroke: chanColors[ch],
                'stroke-width': 1.5,
                'stroke-linejoin': 'round'
              })
            )
          }
        }
        // 窗口内统计
        const stats = []
        for (let ch = 0; ch < channels; ch++) {
          let mn = Infinity
          let mx = -Infinity
          let sum = 0
          let n = 0
          pts.forEach(function (p) {
            if (p.t < t0) return
            const v = p.v[ch]
            if (!Number.isFinite(v)) return
            mn = Math.min(mn, v)
            mx = Math.max(mx, v)
            sum += v
            n += 1
          })
          if (n) {
            stats.push(
              h(
                'span',
                { key: 'st' + ch, className: 'ms-wave-stat', title: labels[ch] + ' 窗口内统计' },
                h('i', { style: { background: chanColors[ch] } }),
                labels[ch] + '  min ' + mn.toFixed(2) + '  max ' + mx.toFixed(2) + '  avg ' + (sum / n).toFixed(2)
              )
            )
          }
        }

        // 图例（最近值）
        const legend = []
        for (let ch = 0; ch < channels; ch++) {
          let latest = null
          for (let i = pts.length - 1; i >= 0; i--) {
            if (Number.isFinite(pts[i].v[ch])) {
              latest = pts[i].v[ch]
              break
            }
          }
          legend.push(
            h(
              'span',
              { key: 'lg' + ch, className: 'ms-wave-lg' },
              h('i', { style: { background: chanColors[ch] } }),
              labels[ch],
              latest === null ? '' : h('b', null, ' ' + latest.toFixed(2))
            )
          )
        }
        if (cursor !== null && pts[cursor]) {
          const cp = pts[cursor]
          const cx = xOf(cp.t)
          children.push(h('line', { key: 'cursor', x1: cx, y1: padT, x2: cx, y2: H - padB, stroke: '#d29922', 'stroke-width': 1, 'stroke-dasharray': '3 3' }))
          const vals = []
          for (let ch = 0; ch < channels; ch++) {
            if (Number.isFinite(cp.v[ch])) vals.push(labels[ch] + '=' + cp.v[ch].toFixed(2))
          }
          children.push(
            h(
              'text',
              { key: 'cursorText', x: Math.min(cx + 4, W - 8), y: padT + 10, fill: '#d29922', 'font-size': 9, 'text-anchor': cx > W - 180 ? 'end' : 'start' },
              vals.join('  ')
            )
          )
        }
        return h(
          'div',
          { className: 'ms-wave' },
          h('div', { className: 'ms-wave-legend' }, legend),
          stats.length ? h('div', { className: 'ms-wave-stats' }, stats) : null,
          h(
            'svg',
            {
              viewBox: '0 0 ' + W + ' ' + H,
              className: 'ms-wave-svg',
              preserveAspectRatio: 'none',
              onMouseMove: function (e) {
                const g = waveGeomRef.current
                const all = wavePtsRef.current || []
                if (!g || !all.length) return
                const rect = e.currentTarget.getBoundingClientRect()
                const x = ((e.clientX - rect.left) / rect.width) * g.W
                const targetT = g.t0 + ((x - g.padL) / g.plotW) * g.winMs
                let best = null
                let bd = Infinity
                all.forEach(function (p, i) {
                  if (p.t < g.t0) return
                  const d = Math.abs(p.t - targetT)
                  if (d < bd) {
                    bd = d
                    best = i
                  }
                })
                setCursor(best)
              },
              onMouseLeave: function () { setCursor(null) }
            },
            children
          )
        )
      }

      const startRawDrag = function (e) {
        e.preventDefault()
        const startY = e.clientY
        const startH = waveRawH
        const move = function (ev) {
          const next = Math.max(80, Math.min(600, startH + (startY - ev.clientY)))
          setWaveRawH(next)
        }
        const up = function () {
          document.removeEventListener('pointermove', move)
          document.removeEventListener('pointerup', up)
          try { document.body.style.cursor = '' } catch (err) { /* ignore */ }
        }
        document.addEventListener('pointermove', move)
        document.addEventListener('pointerup', up)
        try { document.body.style.cursor = 'row-resize' } catch (err) { /* ignore */ }
      }

      const renderWaveRaw = function () {
        const recent = lines.slice(-200)
        return h(
          'div',
          { className: 'ms-wave-raw', style: { height: waveRawH + 'px' } },
          h(
            'div',
            { className: 'ms-wave-raw-head' },
            h('span', null, '原始数据'),
            h('span', { className: 'ms-wave-raw-count' }, recent.length + ' 条')
          ),
          h(
            'div',
            { className: 'ms-wave-raw-body', ref: rawRef },
            recent.length
              ? recent.map(function (l) {
                  return h(
                    'div',
                    { key: l.seq, className: 'ms-serial-line ' + (l.dir === 'tx' ? 'ms-serial-tx' : 'ms-serial-rx') },
                    h('span', { className: 'ms-serial-dir' }, l.dir === 'tx' ? '↑' : '↓'),
                    h('span', { className: 'ms-serial-text' }, lineText(l))
                  )
                })
              : h('div', { className: 'ms-serial-empty' }, '暂无原始数据')
          )
        )
      }

      const exportWaveCsv = function () {
        const pts = wave.pts
        if (!pts.length) return
        const channels = pts.reduce(function (m, p) { return Math.max(m, p.v.length) }, 0)
        const customNames = String(waveNames || '').split(',').map(function (x) { return x.trim() })
        const labels = []
        for (let i = 0; i < channels; i++) labels[i] = customNames[i] || wave.labels[i] || 'CH' + (i + 1)
        const rows = ['time,' + labels.join(',')]
        pts.forEach(function (p) {
          const vals = []
          for (let i = 0; i < channels; i++) vals.push(Number.isFinite(p.v[i]) ? String(p.v[i]) : '')
          rows.push(new Date(p.t).toISOString() + ',' + vals.join(','))
        })
        const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' })
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'mcustudio-wave-' + Date.now() + '.csv'
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(function () { URL.revokeObjectURL(a.href) }, 1000)
      }

      const toggleWaveFreeze = function () {
        if (!waveFreeze) {
          frozenRef.current = waveLive
          setWaveFreeze(true)
        } else {
          frozenRef.current = null
          setWaveFreeze(false)
        }
      }

      const waveChannelCount = wave.pts.reduce(function (m, p) { return Math.max(m, p.v.length) }, 0)

      const togglePause = function () {
        const next = !pausedRef.current
        pausedRef.current = next
        setPaused(next)
        if (!next && pausedBufRef.current.length) {
          const buffered = pausedBufRef.current
          pausedBufRef.current = []
          setLines(function (prev) {
            return prev.concat(buffered).slice(-2000)
          })
        }
      }

      const exportLog = function () {
        const text = lines
          .map(function (l) {
            const ts = showTs ? new Date(l.ts).toLocaleString('zh-CN', { hour12: false }) + ' ' : ''
            const body = view === 'hex' ? l.hex : String(l.text || '')
            return ts + (l.dir === 'tx' ? 'TX ' : 'RX ') + body
          })
          .join('\n')
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        const d = new Date()
        const pad = function (n) {
          return String(n).padStart(2, '0')
        }
        a.download =
          'mcustudio-serial-' +
          d.getFullYear() +
          pad(d.getMonth() + 1) +
          pad(d.getDate()) +
          '-' +
          pad(d.getHours()) +
          pad(d.getMinutes()) +
          pad(d.getSeconds()) +
          '.txt'
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(function () {
          URL.revokeObjectURL(a.href)
        }, 1000)
      }

      const highlightText = function (text, query) {
        const q = String(query || '').trim()
        if (!q) return text
        const re = new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\      const lineText = function (l) {') + ')', 'gi')
        const parts = String(text).split(re)
        return parts.map(function (part, i) {
          return i % 2 === 1 ? h('mark', { key: 'mk' + i, className: 'ms-serial-mark' }, part) : part
        })
      }
      const lineText = function (l) {
        if (view === 'hex') return l.hex
        const s = String(l.text || '')
        return s.replace(/\r/g, '')
      }

      return h(
        'div',
        { className: 'ms-serial' },
        h(
          'div',
          { className: 'ms-serial-toolbar' },
          h('select', {
            className: 'ms-input',
            style: { width: 92 },
            value: source,
            title: '通道类型',
            onChange: function (e) {
              if (connected) close()
              setSource(e.target.value)
              setConnected(false)
            }
          }, [
            h('option', { key: 'serial', value: 'serial' }, '串口'),
            h('option', { key: 'rtt', value: 'rtt' }, 'RTT')
          ]),
          source === 'rtt'
            ? h('input', { className: 'ms-input', style: { width: 70 }, value: channel, title: 'RTT 通道', onChange: function (e) { setChannel(e.target.value) } })
            : null,
          source === 'rtt'
            ? h('input', { className: 'ms-input', style: { width: 80 }, value: rttPort, title: 'RTT TCP 端口', onChange: function (e) { setRttPort(e.target.value) } })
            : null,
          source === 'serial'
            ? h('select', {
            className: 'ms-input',
            value: port,
            title: '串口',
            onChange: function (e) {
              setPort(e.target.value)
            }
          }, ports.length
            ? ports.map(function (p) {
                return h('option', { key: p.path, value: p.path }, p.path + (p.friendlyName ? ' · ' + p.friendlyName : ''))
              })
            : [h('option', { key: 'none', value: '' }, '无可用串口')])
            : null,
          source === 'serial'
            ? h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: loadPorts, title: '刷新串口列表' }, '↻')
            : null,
          source === 'serial'
            ? h('input', {
                className: 'ms-input',
                style: { width: 104 },
                value: baud,
                list: 'ms-baud-list',
                title: '波特率（可直接输入自定义值）',
                onChange: function (e) { setBaud(e.target.value.replace(/[^0-9]/g, '')) }
              })
            : null,
          source === 'serial'
            ? h('datalist', { id: 'ms-baud-list' }, ['9600', '19200', '38400', '57600', '115200', '230400', '460800', '921600'].map(function (b) {
                return h('option', { key: b, value: b })
              }))
            : null,
          connected
            ? h('button', { type: 'button', className: 'ms-btn ms-btn-danger', style: { marginTop: 0 }, onClick: close }, '断开')
            : h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, disabled: opening, onClick: open }, opening ? '连接中…' : '连接'),
          opening && jobRef.current
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'ms-btn',
                  style: { marginTop: 0 },
                  onClick: function () {
                    const id = jobRef.current
                    if (!id) return
                    postJson(API + '/job/cancel', { id: id }).then(function (r) {
                      if (r && r.ok === false) setErr((r && r.error) || '取消失败')
                    }).catch(function () {})
                  }
                },
                '取消'
              )
            : null,
          h('span', { className: 'ms-serial-state ' + (connected ? 'ms-serial-on' : '') }, connected ? (source === 'rtt' ? 'RTT 已连接' : '已连接') : '未连接')
        ),
        h(
          'div',
          { className: 'ms-serial-opts' },
          h('label', { className: 'ms-pm-radio' }, h('input', { type: 'checkbox', checked: true, disabled: true, title: '扩展会话打开时统一拉高 DTR' }), 'DTR'),
          h('label', { className: 'ms-pm-radio' }, h('input', { type: 'checkbox', checked: true, disabled: true, title: '扩展会话打开时统一拉高 RTS' }), 'RTS'),
          h('label', { className: 'ms-pm-radio' }, h('input', { type: 'checkbox', checked: hexSend, onChange: function (e) { setHexSend(e.target.checked) } }), 'HEX 发送'),
          h('label', { className: 'ms-pm-radio' }, h('input', { type: 'checkbox', checked: crlf, onChange: function (e) { setCrlf(e.target.checked) } }), '追加 CRLF'),
          h('input', {
            className: 'ms-input',
            style: { width: 130 },
            value: logQuery,
            placeholder: '搜索日志…',
            title: '过滤日志（不区分大小写）',
            onChange: function (e) { setLogQuery(e.target.value) }
          }),
          h('label', { className: 'ms-pm-radio' }, h('input', { type: 'checkbox', checked: showTs, onChange: function (e) { setShowTs(e.target.checked) } }), '时间戳'),
          h('label', { className: 'ms-pm-radio' }, h('input', { type: 'checkbox', checked: autoScroll, onChange: function (e) { setAutoScroll(e.target.checked) } }), '自动滚动'),
          h('select', { className: 'ms-input', style: { width: 104 }, value: view, onChange: function (e) { setView(e.target.value) } }, [
            h('option', { key: 'text', value: 'text' }, '文本'),
            h('option', { key: 'hex', value: 'hex' }, 'HEX'),
            h('option', { key: 'wave', value: 'wave' }, '波形')
          ]),
          h(
            'button',
            {
              type: 'button',
              className: 'ms-btn',
              style: view === 'wave' ? { marginTop: 0, borderColor: '#4a7ed8', color: '#7fb0ff' } : { marginTop: 0 },
              title: '切换波形视图',
              onClick: function () {
                setView(view === 'wave' ? 'text' : 'wave')
              }
            },
            '波形'
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'ms-btn',
              style: paused ? { marginTop: 0, borderColor: '#d29922', color: '#d29922' } : { marginTop: 0 },
              disabled: !connected,
              title: paused ? '恢复后会把暂停期间的数据补显示' : '暂停显示（数据仍在后台缓冲）',
              onClick: togglePause
            },
            paused ? '继续' : '暂停'
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'ms-btn',
              style: { marginTop: 0 },
              disabled: lines.length === 0,
              title: '导出当前日志为 txt',
              onClick: exportLog
            },
            '导出'
          ),
          h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: function () { setLines([]); setPending({ text: '', hex: '' }) } }, '清空')
        ),
        view === 'wave'
          ? h(
              'div',
              { className: 'ms-serial-opts' },
              h('span', null, '格式'),
              h('input', {
                className: 'ms-input',
                style: { flex: '1 1 260px' },
                value: waveRe,
                placeholder: '留空 = 自动识别；自定义正则，如 temp=([0-9.]+) hum=([0-9.]+)',
                onChange: function (e) {
                  setWaveRe(e.target.value)
                }
              })
            )
          : null,
        view === 'wave'
          ? h(
              'div',
              { className: 'ms-serial-opts' },
              waveTitle ? h('span', { className: 'ms-wave-title', title: '来自 Agent 的图表标题' }, waveTitle) : null,
              h('span', null, '窗口'),
              h('input', { className: 'ms-input', style: { width: 56 }, value: waveWin, onChange: function (e) { setWaveWin(e.target.value) } }),
              h('span', null, 's'),
              h('span', null, 'Y'),
              h('input', { className: 'ms-input', style: { width: 74 }, value: waveMin, placeholder: 'min', onChange: function (e) { setWaveMin(e.target.value) } }),
              h('input', { className: 'ms-input', style: { width: 74 }, value: waveMax, placeholder: 'max', onChange: function (e) { setWaveMax(e.target.value) } }),
              h(
                'select',
                {
                  className: 'ms-input',
                  style: { width: 108 },
                  value: wave3d,
                  onChange: function (e) { setWave3d(e.target.value) }
                },
                [
                  h('option', { key: 'off', value: 'off' }, '曲线'),
                  h('option', { key: 'rpy', value: 'rpy' }, '姿态 RPY'),
                  h('option', { key: 'quat', value: 'quat' }, '姿态 四元数')
                ]
              ),
              h('span', null, '通道名'),
              h('input', { className: 'ms-input', style: { flex: '1 1 160px' }, value: waveNames, placeholder: '逗号分隔，如 temp,hum', onChange: function (e) { setWaveNames(e.target.value) } }),
              h(
                'button',
                {
                  type: 'button',
                  className: 'ms-btn',
                  style: waveFreeze ? { marginTop: 0, borderColor: '#d29922', color: '#d29922' } : { marginTop: 0 },
                  onClick: toggleWaveFreeze
                },
                waveFreeze ? '解冻' : '冻结'
              ),
              h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: exportWaveCsv }, '导出 CSV')
            )
          : null,
        view === 'wave' && wave3d === 'off' && waveChannelCount > 0
          ? h(
              'div',
              { className: 'ms-serial-opts' },
              h('span', null, '颜色'),
              Array.from({ length: Math.min(waveChannelCount, 8) }).map(function (_, i) {
                const def = /^#[0-9a-fA-F]{6}$/.test(waveColors[i] || '') ? waveColors[i] : WAVE_COLORS[i % WAVE_COLORS.length]
                return h('input', {
                  key: 'c' + i,
                  type: 'color',
                  title: '通道 ' + (i + 1) + ' 颜色',
                  value: def,
                  style: { width: 28, height: 20, padding: 0, border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 4, background: 'transparent', cursor: 'pointer' },
                  onChange: function (e) {
                    const v = e.target.value
                    setWaveColors(function (prev) {
                      const next = (prev || []).slice()
                      next[i] = v
                      return next
                    })
                  }
                })
              })
            )
          : null,
        err ? h('div', { className: 'ms-pm-msg ms-pm-msg-bad' }, err) : null,
        view === 'wave'
          ? h(
              'div',
              { className: 'ms-serial-log ms-wave-wrap' },
              h('div', { className: 'ms-wave-main' }, renderWaveView()),
              h('div', { className: 'ms-wave-split', title: '拖拽调整原始数据高度', onPointerDown: startRawDrag }),
              renderWaveRaw()
            )
          : h(
          'div',
          { className: 'ms-serial-log', ref: logRef },
          lines.length || pending.text || pending.hex
            ? lines
                .filter(function (l) {
                  if (!logQuery.trim()) return true
                  return (String(l.text || '') + ' ' + String(l.hex || '')).toLowerCase().includes(logQuery.trim().toLowerCase())
                })
                .map(function (l) {
                return h(
                  'div',
                  { key: l.seq, className: 'ms-serial-line ' + (l.dir === 'tx' ? 'ms-serial-tx' : 'ms-serial-rx') },
                  showTs ? h('span', { className: 'ms-serial-ts' }, new Date(l.ts).toLocaleTimeString('zh-CN', { hour12: false }) + ' ') : null,
                  h('span', { className: 'ms-serial-dir' }, l.dir === 'tx' ? '↑' : '↓'),
                  h('span', { className: 'ms-serial-text' }, highlightText(lineText(l), logQuery))
                )
              })
            : null
        ),
        view === 'wave' || !(pending.text || pending.hex)
          ? null
          : h(
              'div',
              { className: 'ms-serial-line ms-serial-rx', style: { padding: '0 8px 4px' } },
              h('span', { className: 'ms-serial-dir' }, '↓'),
              h('span', { className: 'ms-serial-text' }, view === 'hex' ? pending.hex : pending.text)
            ),
        h(
          'div',
          { className: 'ms-serial-inputrow' },
          h('input', {
            className: 'ms-input',
            value: input,
            placeholder: hexSend ? 'HEX，如 01 03 00 00' : '输入要发送的内容，回车发送',
            onChange: function (e) {
              setInput(e.target.value)
              histIdxRef.current = -1
            },
            onKeyDown: function (e) {
              if (e.key === 'Enter') {
                send()
                return
              }
              if (e.key === 'ArrowUp') {
                if (!history.length) return
                e.preventDefault()
                const next = Math.min(histIdxRef.current + 1, history.length - 1)
                histIdxRef.current = next
                setInput(history[next])
              } else if (e.key === 'ArrowDown') {
                if (!history.length) return
                e.preventDefault()
                const next = histIdxRef.current - 1
                histIdxRef.current = next
                setInput(next < 0 ? '' : history[next])
              }
            }
          }),
          h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, disabled: !connected, onClick: function () { send() } }, '发送'),
          h(
            'button',
            {
              type: 'button',
              className: 'ms-btn',
              style: repeat ? { marginTop: 0, borderColor: '#d29922', color: '#d29922' } : { marginTop: 0 },
              disabled: !connected,
              title: '按固定间隔重复发送输入框内容',
              onClick: function () { setRepeat(!repeat) }
            },
            repeat ? '停止周期' : '周期发送'
          ),
          h('input', {
            className: 'ms-input',
            style: { width: 70 },
            value: repMs,
            title: '周期（毫秒）',
            onChange: function (e) { setRepMs(e.target.value) }
          }),
          h('span', null, 'ms'),
          h(
            'button',
            {
              type: 'button',
              className: 'ms-btn',
              style: { marginTop: 0 },
              disabled: !connected,
              title: '把文件按 HEX 原样发出',
              onClick: function () { if (fileRef.current) fileRef.current.click() }
            },
            '发送文件'
          ),
          h('input', {
            type: 'file',
            ref: fileRef,
            style: { display: 'none' },
            onChange: function (e) {
              const f2 = e.target.files && e.target.files[0]
              if (f2) sendFile(f2)
              e.target.value = ''
            }
          })
        )
      )
    }

// @part 09-companion.js — 由 build-client.mjs 拼接；改这里，不要手改 client.js
    function CompanionPane(props) {
      const w = props.width ? { flex: '0 0 ' + props.width + 'px' } : { flex: '0 0 42%' }
      return h(
        'div',
        { className: 'ms-companion', style: w },
        h(
          'div',
          { className: 'ms-cbar' },
          // 视图切换只在顶栏一处（[仅配置|引脚|时钟]）；这里是当前视图标签 + 关闭
          h('span', { className: 'ms-ctitle' }, props.mode === 'pins' ? '引脚' : props.mode === 'clock' ? '时钟' : '串口'),
          h('span', { style: { marginLeft: 'auto' } }),
          h(
            'button',
            { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, title: '关闭伴随栏', onClick: props.onClose },
            '×'
          )
        ),
        h(
          'div',
          { className: 'ms-cbody' },
          props.mode === 'pins'
            ? h(PinsTab, { data: props.data, onWrite: props.onWrite, busy: props.busy })
            : props.mode === 'serial'
              ? h(SerialTab, {})
              : h(
                  'div',
                  { style: { height: '100%', overflow: 'auto' } },
                  h(ClockTab, { data: props.data, onWrite: props.onWrite, busy: props.busy })
                )
        )
      )
    }

    // ---- 账号：登录 / 注册 / 找回密码 ----
// @part 10-auth.js — 由 build-client.mjs 拼接；改这里，不要手改 client.js
    function AuthModal(props) {
      const tabState = React.useState('login')
      const tab = tabState[0]
      const setTab = tabState[1]
      const emailState = React.useState('')
      const email = emailState[0]
      const setEmail = emailState[1]
      const pwdState = React.useState('')
      const pwd = pwdState[0]
      const setPwd = pwdState[1]
      const pwd2State = React.useState('')
      const pwd2 = pwd2State[0]
      const setPwd2 = pwd2State[1]
      const codeState = React.useState('')
      const code = codeState[0]
      const setCode = codeState[1]
      const posState = React.useState('')
      const positionCode = posState[0]
      const setPositionCode = posState[1]
      const indState = React.useState('')
      const industryCode = indState[0]
      const setIndustryCode = indState[1]
      const ctryState = React.useState('')
      const countryCode = ctryState[0]
      const setCountryCode = ctryState[1]
      const provState = React.useState('')
      const provinceCode = provState[0]
      const setProvinceCode = provState[1]
      const optsState = React.useState({ positions: [], industries: [], countries: [] })
      const regOpts = optsState[0]
      const setRegOpts = optsState[1]
      const provsState = React.useState([])
      const provinces = provsState[0]
      const setProvinces = provsState[1]
      const companyState = React.useState('')
      const company = companyState[0]
      const setCompany = companyState[1]
      const uuidRef = React.useRef('')
      const countState = React.useState(0)
      const count = countState[0]
      const setCount = countState[1]
      const busyState = React.useState(false)
      const busy = busyState[0]
      const setBusy = busyState[1]
      const errState = React.useState('')
      const err = errState[0]
      const setErr = errState[1]
      const okState = React.useState('')
      const okMsg = okState[0]
      const setOkMsg = okState[1]

      React.useEffect(function () {
        if (tab !== 'register' || regOpts.countries.length) return
        fetchJson(API + '/auth/reg_options')
          .then(function (r) {
            if (r && r.ok) setRegOpts({ positions: r.positions || [], industries: r.industries || [], countries: r.countries || [] })
          })
          .catch(function () {})
      }, [tab])

      const loadProvinces = function (code) {
        setProvinceCode('')
        setProvinces([])
        if (!code) return
        fetchJson(API + '/auth/reg_children?parentCode=' + encodeURIComponent(code))
          .then(function (r) {
            if (r && r.ok) setProvinces(r.rows || [])
          })
          .catch(function () {})
      }

      React.useEffect(function () {
        if (count <= 0) return
        const timer = setTimeout(function () {
          setCount(count - 1)
        }, 1000)
        return function () {
          clearTimeout(timer)
        }
      }, [count])

      const switchTab = function (next) {
        setTab(next)
        setErr('')
        setOkMsg('')
      }

      const sendCode = function (type) {
        if (!email) {
          setErr('请先填写邮箱')
          return
        }
        const uuid = (window.crypto && window.crypto.randomUUID && window.crypto.randomUUID()) || String(Date.now())
        uuidRef.current = uuid
        setBusy(true)
        setErr('')
        postJson(API + '/auth/send_code', { email: email, type: type, uuid: uuid })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '验证码发送失败')
            setOkMsg('验证码已发送到 ' + email)
            setCount(60)
          })
          .catch(function (e) {
            setErr(String((e && e.message) || e))
          })
          .then(function () {
            setBusy(false)
          })
      }

      const doLogin = function () {
        if (!email || !pwd) {
          setErr('请输入账号和密码')
          return
        }
        setBusy(true)
        setErr('')
        postJson(API + '/auth/login', { username: email, password: pwd })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '登录失败')
            props.onAuthed(r.user ? String(r.user.userName || r.user.nickName || email) : email)
          })
          .catch(function (e) {
            setErr(String((e && e.message) || e))
          })
          .then(function () {
            setBusy(false)
          })
      }

      const doRegister = function () {
        if (!positionCode || !company.trim() || !industryCode || !countryCode || !provinceCode) {
          setErr('请填写职位、公司、行业、国家、省/州')
          return
        }
        if (!email || !pwd || !code) {
          setErr('请填写邮箱、验证码和密码')
          return
        }
        if (pwd !== pwd2) {
          setErr('两次输入的密码不一致')
          return
        }
        if (pwd.length < 8 || !/[0-9]/.test(pwd) || !/[a-z]/.test(pwd) || !/[A-Z]/.test(pwd) || !/[^A-Za-z0-9]/.test(pwd)) {
          setErr('密码需至少 8 位，且包含数字、大小写字母和特殊字符')
          return
        }
        setBusy(true)
        setErr('')
        const findName = function (list, value) {
          const hit = (list || []).find(function (x) {
            return String(x.value) === String(value)
          })
          return hit ? hit.label : ''
        }
        const findRegion = function (list, value) {
          const hit = (list || []).find(function (x) {
            return String(x.code) === String(value)
          })
          return hit ? hit.name : ''
        }
        postJson(API + '/auth/register', {
          email: email,
          password: pwd,
          confirmPassword: pwd2,
          code: code,
          uuid: uuidRef.current,
          company: company,
          positionCode: positionCode,
          positionName: findName(regOpts.positions, positionCode),
          industryCode: industryCode,
          industryName: findName(regOpts.industries, industryCode),
          countryCode: countryCode,
          countryName: findRegion(regOpts.countries, countryCode),
          provinceCode: provinceCode,
          provinceName: findRegion(provinces, provinceCode)
        })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '注册失败')
            return postJson(API + '/auth/login', { username: email, password: pwd })
          })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '注册成功，但自动登录失败，请手动登录')
            props.onAuthed(r.user ? String(r.user.userName || r.user.nickName || email) : email)
          })
          .catch(function (e) {
            setErr(String((e && e.message) || e))
          })
          .then(function () {
            setBusy(false)
          })
      }

      const doReset = function () {
        if (!email || !pwd || !code) {
          setErr('请填写邮箱、验证码和新密码')
          return
        }
        if (pwd !== pwd2) {
          setErr('两次输入的密码不一致')
          return
        }
        setBusy(true)
        setErr('')
        postJson(API + '/auth/reset_password', { email: email, password: pwd, code: code, uuid: uuidRef.current })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '重置失败')
            setOkMsg('密码已重置，请用新密码登录')
            switchTab('login')
          })
          .catch(function (e) {
            setErr(String((e && e.message) || e))
          })
          .then(function () {
            setBusy(false)
          })
      }

      const field = function (label, node) {
        return h('div', { className: 'ms-acct-field' }, h('span', { className: 'ms-acct-label' }, label), node)
      }
      const codeRow = function (type) {
        return h(
          'div',
          { className: 'ms-auth-coderow' },
          h('input', { className: 'ms-input', placeholder: '邮箱验证码', value: code, onChange: function (e) { setCode(e.target.value) } }),
          h(
            'button',
            { type: 'button', className: 'ms-acct-btn', disabled: busy || count > 0, onClick: function () { sendCode(type) } },
            count > 0 ? count + 's' : '发送验证码'
          )
        )
      }

      let body
      if (tab === 'login') {
        body = h('div', null, field('账号（邮箱/用户名）', h('input', { className: 'ms-input', value: email, autoFocus: true, onChange: function (e) { setEmail(e.target.value) } })), field('密码', h('input', { className: 'ms-input', type: 'password', value: pwd, onChange: function (e) { setPwd(e.target.value) }, onKeyDown: function (e) { if (e.key === 'Enter') doLogin() } })))
      } else if (tab === 'register') {
        const sel = function (label, list, value, onChange, opts) {
          const used = list || []
          return field(
            label,
            h(
              'select',
              {
                className: 'ms-input',
                value: value,
                disabled: !!(opts && opts.disabled),
                onChange: function (e) {
                  onChange(e.target.value)
                }
              },
              h('option', { value: '' }, (opts && opts.placeholder) || '请选择'),
              used.map(function (it) {
                return h('option', { key: String(it.value || it.code), value: it.value || it.code }, it.label || it.name)
              })
            )
          )
        }
        body = h(
          'div',
          null,
          h('div', { className: 'ms-acct-grid' },
            sel('职位 *', regOpts.positions, positionCode, setPositionCode),
            field('公司 *', h('input', { className: 'ms-input', value: company, onChange: function (e) { setCompany(e.target.value) } })),
            sel('行业 *', regOpts.industries, industryCode, setIndustryCode),
            sel('国家 *', regOpts.countries, countryCode, function (v) {
              setCountryCode(v)
              loadProvinces(v)
            }),
            sel('省/州 *', provinces.map(function (x) { return { value: x.code, label: x.name } }), provinceCode, setProvinceCode, {
              disabled: !countryCode || !provinces.length,
              placeholder: countryCode ? '请选择' : '先选国家'
            }),
            field('邮箱 *', h('input', { className: 'ms-input', value: email, onChange: function (e) { setEmail(e.target.value) } })),
            field('密码 *', h('input', { className: 'ms-input', type: 'password', value: pwd, onChange: function (e) { setPwd(e.target.value) } })),
            field('确认密码 *', h('input', { className: 'ms-input', type: 'password', value: pwd2, onChange: function (e) { setPwd2(e.target.value) } })),
            field('验证码 *', codeRow('register'))
          ),
          h('div', { className: 'ms-acct-hint' }, '密码需至少 8 位，且包含数字、大小写字母和特殊字符；带 * 的项都是必填。')
        )
      } else {
        body = h('div', null, field('邮箱 *', h('input', { className: 'ms-input', value: email, onChange: function (e) { setEmail(e.target.value) } })), field('验证码 *', codeRow('change_password')), field('新密码 *', h('input', { className: 'ms-input', type: 'password', value: pwd, onChange: function (e) { setPwd(e.target.value) } })), field('确认新密码 *', h('input', { className: 'ms-input', type: 'password', value: pwd2, onChange: function (e) { setPwd2(e.target.value) } })))
      }

      const inner = [
        h(
          'div',
          { className: 'ms-acct-tabs' },
          [['login', '登录'], ['register', '注册'], ['reset', '忘记密码']].map(function (pair) {
            return h('button', { key: pair[0], type: 'button', className: 'ms-acct-tab', 'data-active': tab === pair[0] ? '1' : '0', onClick: function () { switchTab(pair[0]) } }, pair[1])
          })
        ),
        err ? h('div', { className: 'ms-acct-err' }, err) : null,
        okMsg ? h('div', { className: 'ms-acct-ok' }, okMsg) : null,
        body,
        h(
          'div',
          { className: 'ms-modalfoot' },
          props.embedded
            ? null
            : h('button', { type: 'button', className: 'ms-acct-btn', onClick: props.onClose }, '取消'),
          tab === 'login'
            ? h('button', { type: 'button', className: 'ms-acct-btn ms-acct-primary', disabled: busy, onClick: doLogin }, '登录')
            : tab === 'register'
              ? h('button', { type: 'button', className: 'ms-acct-btn ms-acct-primary', disabled: busy, onClick: doRegister }, '注册并登录')
              : h('button', { type: 'button', className: 'ms-acct-btn ms-acct-primary', disabled: busy, onClick: doReset }, '重置密码')
        )
      ]
      if (props.embedded) {
        return h('div', { className: 'ms-acct' }, inner)
      }
      return h(
        'div',
        { className: 'ms-modal' },
        h('div', { className: 'ms-modalcard', style: { width: tab === 'register' ? 640 : 400 } }, h('div', { className: 'ms-modaltitle' }, 'McuStudio 账号'), inner)
      )
    }


    // ---- 设置页：McuStudio 账号 ----
    function AccountSection(props) {
      const state = React.useState({ ready: false, user: '' })
      const auth = state[0]
      const setAuth = state[1]
      const load = function () {
        fetchJson(API + '/auth/status')
          .then(function (r) {
            setAuth({ ready: true, user: r && r.loggedIn ? String(r.user || '') : '' })
          })
          .catch(function () {
            setAuth({ ready: true, user: '' })
          })
      }
      React.useEffect(load, [])

      let content
      if (!auth.ready) {
        content = h('div', { className: 'ms-acct-muted' }, '读取账号状态…')
      } else if (auth.user) {
        content = h(
          'div',
          { className: 'ms-acct-card' },
          h('div', { className: 'ms-acct-user' },
            h('span', { className: 'ms-acct-avatar' }, auth.user.slice(0, 1).toUpperCase()),
            h('div', null,
              h('div', { className: 'ms-acct-username' }, auth.user),
              h('div', { className: 'ms-acct-muted' }, '已登录 McuStudio 账号')
            )
          ),
          h('div', { className: 'ms-acct-muted', style: { margin: '12px 0 4px' } }, '用于芯片资源查询与新建工程。'),
          h('div', { className: 'ms-acct-actions' },
            h('button', {
              type: 'button',
              className: 'ms-acct-btn',
              onClick: function () {
                postJson(API + '/auth/logout', {})
                  .then(function () {
                    setAuth({ ready: true, user: '' })
                  })
                  .catch(function () {})
              }
            }, '退出登录')
          )
        )
      } else {
        content = h(
          'div',
          { className: 'ms-acct-card' },
          h(AuthModal, {
            embedded: true,
            onAuthed: function (user) {
              setAuth({ ready: true, user: user })
            }
          })
        )
      }

      return h(
        'div',
        { className: 'ms-acct-page' },
        h('h2', { className: 'ms-acct-title' }, 'McuStudio 账号'),
        h('p', { className: 'ms-acct-sub' }, '芯片目录与新建工程需要 McuStudio 账号；登录、注册、找回密码都在这里。'),
        content
      )
    }

    function SafeAccount() {
      return h(Boundary, null, h(AccountSection))
    }

    // ---- 新建工程：芯片资源浏览（参考扩展：左筛选 + 右表格 + 分页） ----
    function NewProjectModal(props) {
      const phaseState = React.useState('login')
      const phase = phaseState[0]
      const setPhase = phaseState[1]
      const userState = React.useState('')
      const user = userState[0]
      const setUser = userState[1]
      const usernameState = React.useState('')
      const username = usernameState[0]
      const setUsername = usernameState[1]
      const passwordState = React.useState('')
      const password = passwordState[0]
      const setPassword = passwordState[1]
      const errState = React.useState('')
      const err = errState[0]
      const setErr = errState[1]
      const busyState = React.useState(false)
      const busy = busyState[0]
      const setBusy = busyState[1]
      const doneState = React.useState('')
      const done = doneState[0]
      const setDone = doneState[1]

      // 筛选
      const qNameState = React.useState('')
      const qName = qNameState[0]
      const setQName = qNameState[1]
      const qPkgState = React.useState('')
      const qPkg = qPkgState[0]
      const setQPkg = qPkgState[1]
      const manState = React.useState([])
      const manufacturers = manState[0]
      const setManufacturers = manState[1]
      const serState = React.useState([])
      const series = serState[0]
      const setSeries = serState[1]
      const modState = React.useState([])
      const models = modState[0]
      const setModels = modState[1]
      const manIdState = React.useState('')
      const manId = manIdState[0]
      const setManId = manIdState[1]
      const serIdState = React.useState('')
      const serId = serIdState[0]
      const setSerId = serIdState[1]
      const modIdState = React.useState('')
      const modId = modIdState[0]
      const setModId = modIdState[1]
      const rangesState = React.useState({})
      const ranges = rangesState[0]
      const setRanges = rangesState[1]
      const paramsState = React.useState({ ranges: [], ips: [] })
      const params = paramsState[0]
      const setParams = paramsState[1]
      const ipFiltersState = React.useState({})
      const ipFilters = ipFiltersState[0]
      const setIpFilters = ipFiltersState[1]

      // 结果
      const rowsState = React.useState([])
      const rows = rowsState[0]
      const setRows = rowsState[1]
      const totalState = React.useState(0)
      const total = totalState[0]
      const setTotal = totalState[1]
      const pageState = React.useState(1)
      const page = pageState[0]
      const setPage = pageState[1]
      const pageSizeState = React.useState(10)
      const pageSize = pageSizeState[0]
      const setPageSize = pageSizeState[1]

      // 表单
      const rowState = React.useState(null)
      const row = rowState[0]
      const setRow = rowState[1]
      const projNameState = React.useState('')
      const projName = projNameState[0]
      const setProjName = projNameState[1]
      const dirState = React.useState('')
      const dir = dirState[0]
      const setDir = dirState[1]
      const sdkState = React.useState('')
      const sdk = sdkState[0]
      const setSdk = sdkState[1]
      const platformState = React.useState('MDK-ARM')
      const platform = platformState[0]
      const setPlatform = platformState[1]
      const platformsState = React.useState(['MDK-ARM'])
      const platforms = platformsState[0]
      const setPlatforms = platformsState[1]

      const login = function () {
        setBusy(true)
        setErr('')
        postJson(API + '/auth/login', { username: username, password: password })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '登录失败')
            setUser(r.user ? String(r.user.userName || r.user.nickName || username) : username)
            setPhase('browse')
            boot()
          })
          .catch(function (e) {
            setErr(String((e && e.message) || e))
          })
          .then(function () {
            setBusy(false)
          })
      }

      const loadVendors = function () {
        fetchJson(API + '/chips/tree?level=manufacturers')
          .then(function (r) {
            if (r && r.ok) setManufacturers(r.rows || [])
          })
          .catch(function () {})
      }
      const loadSeries = function (mid) {
        if (!mid) {
          setSeries([])
          return
        }
        fetchJson(API + '/chips/tree?level=series&id=' + encodeURIComponent(mid))
          .then(function (r) {
            if (r && r.ok) setSeries(r.rows || [])
          })
          .catch(function () {
            setSeries([])
          })
      }
      const loadModels = function (sid) {
        if (!sid) {
          setModels([])
          return
        }
        fetchJson(API + '/chips/tree?level=models&id=' + encodeURIComponent(sid))
          .then(function (r) {
            if (r && r.ok) setModels(r.rows || [])
          })
          .catch(function () {
            setModels([])
          })
      }

      const buildFilter = function (pageNum) {
        const minMax = []
        const add = function (name, min, max) {
          const mn = min === '' ? null : Number(min)
          const mx = max === '' ? null : Number(max)
          if ((mn !== null && Number.isFinite(mn)) || (mx !== null && Number.isFinite(mx))) {
            minMax.push({ name: name, min: mn, max: mx })
          }
        }
        add('ram_size', (ranges.ram || ['', ''])[0], (ranges.ram || ['', ''])[1])
        add('flash_size', (ranges.flash || ['', ''])[0], (ranges.flash || ['', ''])[1])
        add('max_freq', (ranges.freq || ['', ''])[0], (ranges.freq || ['', ''])[1])
        add('io', (ranges.io || ['', ''])[0], (ranges.io || ['', ''])[1])
        const ips = []
        Object.keys(ipFilters).forEach(function (name) {
          const v = ipFilters[name]
          const mn = v && v[0] !== '' ? Number(v[0]) : null
          const mx = v && v[1] !== '' ? Number(v[1]) : null
          if ((mn !== null && Number.isFinite(mn)) || (mx !== null && Number.isFinite(mx))) {
            ips.push({ name: name, min: mn, max: mx })
          }
        })
        return {
          name: qName || undefined,
          packageName: qPkg || undefined,
          manufacturerId: manId ? Number(manId) : undefined,
          seriesId: serId ? Number(serId) : undefined,
          chipId: modId ? Number(modId) : undefined,
          minMaxSearches: minMax,
          ips: ips,
          pageNum: pageNum || 1,
          pageSize: pageSize
        }
      }

      const search = function (pageNum) {
        setBusy(true)
        setErr('')
        postJson(API + '/chips/search', { filter: buildFilter(pageNum) })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '查询失败')
            setRows(r.rows || [])
            setTotal(r.total || 0)
            setPage(pageNum || 1)
          })
          .catch(function (e) {
            const msg = String((e && e.message) || e)
            setErr(msg)
            setRows([])
            if (/401|认证|登录|authentication/i.test(msg)) setPhase('login')
          })
          .then(function () {
            setBusy(false)
          })
      }

      const boot = function () {
        fetchJson(API + '/project_defaults')
          .then(function (r) {
            if (r && r.defaultDir) setDir(r.defaultDir)
          })
          .catch(function () {})
        fetchJson(API + '/chips/params')
          .then(function (r) {
            if (r && r.ok) {
              setParams({ ranges: r.minMaxSearches || [], ips: r.ips || [] })
            }
          })
          .catch(function () {})
        loadVendors()
        search(1)
      }

      React.useEffect(function () {
        if (props.authUser) {
          setUser(props.authUser)
          setPhase('browse')
          boot()
        } else {
          setPhase('login')
        }
      }, [props.authUser])

      const pickRow = function (r) {
        setRow(r)
        setErr('')
        setProjName(String(r.name || '').toUpperCase())
        fetchJson(API + '/chips/detail?id=' + encodeURIComponent(String(r.id)))
          .then(function (d) {
            const list = d && d.ok && Array.isArray(d.platforms) && d.platforms.length ? d.platforms : ['CMake', 'MDK-ARM']
            setPlatforms(list)
            setPlatform(list[0])
            setSdk(d && d.chip && d.chip.version ? String(d.chip.version) : '')
            setPhase('form')
          })
          .catch(function () {
            setPlatforms(['MDK-ARM'])
            setPlatform('MDK-ARM')
            setPhase('form')
          })
      }

      const pickDir = function () {
        postJson(API + '/fs/pick_dir', {})
          .then(function (r) {
            if (r && r.dir) { setDir(r.dir); setErr('') }
            else if (r && r.error) setErr(r.error)
          })
          .catch(function (e) { setErr(String((e && e.message) || e)) })
      }

      const create = function () {
        if (!row) return
        if (!projName.trim()) {
          setErr('请输入工程名称')
          return
        }
        if (!dir.trim()) {
          setErr('请填写工程路径')
          return
        }
        setBusy(true)
        setErr('')
        postJson(API + '/project/create', {
          dir: dir,
          name: projName.trim(),
          chipId: row.id,
          platform: platform
        })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '创建失败')
            setDone(r.file)
            setPhase('done')
          })
          .catch(function (e) {
            setErr(String((e && e.message) || e))
          })
          .then(function () {
            setBusy(false)
          })
      }

      const ensureWorkspace = function () {
        const projectDir = done.replace(/[\\/][^\\/]+$/, '')
        return postJson(API + '/workspace/create', { path: projectDir }).catch(function () { return null })
      }

      const openCreated = function () {
        if (!done) return
        setBusy(true)
        ensureWorkspace()
          .then(function () { return postJson(API + '/project/switch', { file: done }) })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '切换失败')
            props.onSwitch(done)
          })
          .catch(function (e) {
            setErr(String((e && e.message) || e))
            setBusy(false)
          })
      }

      const RANGE_ROWS = [
        ['ram', 'RAM'],
        ['flash', 'FLASH'],
        ['freq', '频率'],
        ['io', 'IO']
      ]

      let body
      if (phase === 'login') {
        body = h(
          'div',
          null,
          h('div', { className: 'ms-note', style: { marginBottom: 10 } }, '芯片目录需要 McuStudio 账号。请到「设置 → McuStudio 账号」登录或注册，然后重新打开本窗口。'),
          h('button', {
            type: 'button',
            className: 'ms-btn',
            style: { marginTop: 0 },
            onClick: function () {
              setPhase(props.authUser ? 'browse' : 'login')
              if (props.authUser) boot()
            }
          }, '已登录，刷新')
        )
      } else if (phase === 'browse') {
        const totalPages = Math.max(1, Math.ceil(total / pageSize))
        const pages = []
        for (let i = Math.max(1, page - 2); i <= Math.min(totalPages, Math.max(1, page - 2) + 4); i++) pages.push(i)
        body = h(
          'div',
          { className: 'ms-np-wrap' },
          h(
            'div',
            { className: 'ms-np-filters' },
            h('div', { className: 'ms-np-fhead' }, '筛选'),
            h('label', { className: 'ms-np-field ms-np-col' }, h('span', null, '芯片名称'), h('input', { className: 'ms-input', value: qName, onChange: function (e) { setQName(e.target.value) }, onKeyDown: function (e) { if (e.key === 'Enter') search(1) } })),
            h('label', { className: 'ms-np-field ms-np-col' }, h('span', null, '封装'), h('input', { className: 'ms-input', value: qPkg, onChange: function (e) { setQPkg(e.target.value) }, onKeyDown: function (e) { if (e.key === 'Enter') search(1) } })),
            h('div', { className: 'ms-np-field ms-np-col' }, h('span', null, '芯片选择'),
              h('select', { className: 'ms-input', value: manId, onChange: function (e) { const v = e.target.value; setManId(v); setSerId(''); setModId(''); setSeries([]); setModels([]); loadSeries(v) } },
                h('option', { value: '' }, '全部厂商'), manufacturers.map(function (m) { return h('option', { key: m.id, value: m.id }, m.name) })),
              h('select', { className: 'ms-input', style: { marginTop: 4 }, value: serId, onChange: function (e) { const v = e.target.value; setSerId(v); setModId(''); setModels([]); loadModels(v) } },
                h('option', { value: '' }, '全部系列'), series.map(function (m) { return h('option', { key: m.id, value: m.id }, m.name) })),
              h('select', { className: 'ms-input', style: { marginTop: 4 }, value: modId, onChange: function (e) { setModId(e.target.value) } },
                h('option', { value: '' }, '全部型号'), models.map(function (m) { return h('option', { key: m.id, value: m.id }, m.name) }))
            ),
            RANGE_ROWS.map(function (pair) {
              const cur = ranges[pair[0]] || ['', '']
              return h('div', { className: 'ms-np-field ms-np-col', key: pair[0] }, h('span', null, pair[1]),
                h('div', { className: 'ms-np-mm' },
                  h('input', { className: 'ms-input', placeholder: '最小', value: cur[0], onChange: function (e) { const v = e.target.value; setRanges(Object.assign({}, ranges, { [pair[0]]: [v, cur[1]] })) } }),
                  h('span', { className: 'ms-note' }, '—'),
                  h('input', { className: 'ms-input', placeholder: '最大', value: cur[1], onChange: function (e) { const v = e.target.value; setRanges(Object.assign({}, ranges, { [pair[0]]: [cur[0], v] })) } })
                )
              )
            }),
            h('div', { className: 'ms-np-fhead', style: { marginTop: 8 } }, '外设'),
            h('div', { className: 'ms-np-ips' }, (params.ips || []).map(function (ip) {
              const cur = ipFilters[ip.name] || ['', '']
              return h('div', { className: 'ms-np-iprow', key: ip.name },
                h('span', null, ip.name),
                h('input', { className: 'ms-input', placeholder: '最小', value: cur[0], onChange: function (e) { const v = e.target.value; setIpFilters(Object.assign({}, ipFilters, { [ip.name]: [v, cur[1]] })) } }),
                h('input', { className: 'ms-input', placeholder: '最大', value: cur[1], onChange: function (e) { const v = e.target.value; setIpFilters(Object.assign({}, ipFilters, { [ip.name]: [cur[0], v] })) } })
              )
            })),
            h('div', { className: 'ms-np-fbtns' },
              h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, disabled: busy, onClick: function () { search(1) } }, '查询'),
              h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: function () { setQName(''); setQPkg(''); setManId(''); setSerId(''); setModId(''); setSeries([]); setModels([]); setRanges({}); setIpFilters({}); search(1) } }, '重置')
            )
          ),
          h(
            'div',
            { className: 'ms-np-results' },
            h('div', { className: 'ms-np-authline' },
              h('span', { className: 'ms-note' }, user ? '已登录：' + user : '未登录'),
              h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0, padding: '1px 8px', fontSize: 11 }, onClick: function () { postJson(API + '/auth/logout', {}).then(function () { setUser(''); setPhase('login') }).catch(function () {}) } }, '退出登录')
            ),
            h('div', { className: 'ms-np-tablewrap' },
              h('table', { className: 'ms-np-table' },
                h('thead', null, h('tr', null, ['厂商', '系列', '名称', '版本', 'RAM', 'FLASH', '频率', 'IO', '封装', '操作'].map(function (c) { return h('th', { key: c }, c) }))),
                h('tbody', null, rows.map(function (r) {
                  return h('tr', { key: r.id, className: row && row.id === r.id ? 'ms-on' : '' },
                    h('td', null, r.manufacturerShortName || ''),
                    h('td', null, r.seriesName || ''),
                    h('td', { className: 'ms-np-strong' }, r.name),
                    h('td', null, r.version || ''),
                    h('td', null, r.ramSize),
                    h('td', null, r.flashSize),
                    h('td', null, r.maxFreq || ''),
                    h('td', null, r.io || ''),
                    h('td', null, r.packageName || ''),
                    h('td', null, h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0, padding: '1px 8px', fontSize: 11 }, onClick: function () { pickRow(r) } }, '创建工程'))
                  )
                }))
              )
            ),
            h('div', { className: 'ms-np-pager' },
              h('span', { className: 'ms-note' }, '共 ' + total + ' 条'),
              h('select', { className: 'ms-input', style: { width: 88, height: 24 }, value: pageSize, onChange: function (e) { const v = Number(e.target.value); setPageSize(v); postJson(API + '/chips/search', { filter: Object.assign(buildFilter(1), { pageSize: v }) }).then(function (r) { if (r && r.ok) { setRows(r.rows || []); setTotal(r.total || 0); setPage(1) } }).catch(function () {}) } },
                [10, 20, 50].map(function (n) { return h('option', { key: n, value: n }, n + ' 条/页') })),
              h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0, padding: '1px 8px' }, disabled: page <= 1, onClick: function () { search(page - 1) } }, '‹'),
              pages.map(function (p) {
                return h('button', { key: p, type: 'button', className: 'ms-btn' + (p === page ? ' ms-on' : ''), style: { marginTop: 0, padding: '1px 8px' }, onClick: function () { search(p) } }, String(p))
              }),
              h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0, padding: '1px 8px' }, disabled: page >= totalPages, onClick: function () { search(page + 1) } }, '›')
            )
          )
        )
      } else if (phase === 'form') {
        body = h(
          'div',
          null,
          h('div', { className: 'ms-np-picked' }, h('b', null, row ? row.name : ''), h('span', { className: 'ms-note' }, ' ' + (row ? (row.packageName || '') + ' · Flash ' + row.flashSize + 'KB · RAM ' + row.ramSize + 'KB' : ''))),
          h('label', { className: 'ms-np-field' }, h('span', null, '工程名称 *'), h('input', { className: 'ms-input', value: projName, autoFocus: true, onChange: function (e) { setProjName(e.target.value) } })),
          h('label', { className: 'ms-np-field' }, h('span', null, '工程路径 *'), h('div', { style: { display: 'flex', gap: 6 } }, h('input', { className: 'ms-input', style: { flex: '1 1 auto', minWidth: 0 }, value: dir, onChange: function (e) { setDir(e.target.value) } }), h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: pickDir }, '浏览'))),
          h('label', { className: 'ms-np-field' }, h('span', null, 'SDK 版本'), h('input', { className: 'ms-input', value: sdk, readOnly: true })),
          h('label', { className: 'ms-np-field' }, h('span', null, '开发平台'), h('select', { className: 'ms-input', value: platform, onChange: function (e) { setPlatform(e.target.value) } }, platforms.map(function (p) { return h('option', { key: p, value: p }, p) }))),
          h('div', { className: 'ms-note', style: { marginTop: 6 } }, '将写入 ' + (dir && projName ? dir.replace(/[\\/]+$/, '') + '\\' + projName + '\\' + projName + '.mcustudio' : '…'))
        )
      } else {
        body = h(
          'div',
          null,
          h('div', { className: 'ms-note', style: { marginBottom: 8 } }, '工程已创建：'),
          h('code', { className: 'ms-np-path' }, done),
          h('div', { className: 'ms-note', style: { marginTop: 8 } }, '点击「打开此工程」把面板切换到新工程。')
        )
      }

      const foot = h(
        'div',
        { className: 'ms-modalfoot' },
        h('button', {
          type: 'button',
          className: 'ms-btn',
          style: { marginTop: 0 },
          onClick: function () {
            if (phase === 'form') setPhase('browse')
            else props.onClose()
          }
        }, phase === 'form' ? '返回' : '取消'),
        phase === 'form' ? h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, disabled: busy, onClick: create }, '创建') : null,
        phase === 'done' ? h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, disabled: busy, onClick: openCreated }, '打开此工程') : null
      )

      return h(
        'div',
        { className: 'ms-modal' },
        h(
          'div',
          { className: 'ms-modalcard ms-modalcard-xl' },
          h('div', { className: 'ms-modaltitle' },
            phase === 'login' ? '新建工程 · 登录' : phase === 'browse' ? '新建工程 · 选择芯片' : phase === 'form' ? '新建工程' : '新建工程 · 完成'),
          h('div', { className: 'ms-np-body' }, err ? h('div', { className: 'ms-np-err' }, err) : null, body),
          foot
        )
      )
    }



    // ---------------- 工程管理（Project Manager） ----------------
// 交付日志持久化：组件卸载/刷新/切页后仍保留（sessionStorage，最多 100 条）
const MS_LOG_KEY = 'mcustudio.log.entries.v1'
const MS_LOG_OPEN_KEY = 'mcustudio.log.open.v1'
function readLogEntries() {
  try {
    const arr = JSON.parse(sessionStorage.getItem(MS_LOG_KEY) || '[]')
    if (!Array.isArray(arr)) return []
    return arr.slice(-100).map(function (e) {
      if (!e || typeof e !== 'object') return null
      if (e.running) {
        return Object.assign({}, e, { running: false, ok: false, error: '（界面已切换/刷新，任务状态未知）', summary: '中断' })
      }
      return e
    }).filter(Boolean)
  } catch {
    return []
  }
}
function writeLogEntries(entries) {
  try {
    sessionStorage.setItem(MS_LOG_KEY, JSON.stringify((entries || []).slice(-100)))
  } catch {
    /* 超配额时放弃持久化，不影响内存日志 */
  }
}
function readLogOpen() {
  try {
    return sessionStorage.getItem(MS_LOG_OPEN_KEY) === '1'
  } catch {
    return false
  }
}
function writeLogOpen(open) {
  try {
    sessionStorage.setItem(MS_LOG_OPEN_KEY, open ? '1' : '0')
  } catch {
    /* ignore */
  }
}

// @part 11-build-log.js — 交付日志抽屉（输出/问题；跨动作追加，参考 VS Code 底部面板）；由 build-client.mjs 拼接；改这里，不要手改 client.js

function BuildLog(props) {
  const entries = Array.isArray(props.entries) ? props.entries : []
  const runningEntry = entries.filter(function (e) {
    return e.running
  })[entries.filter(function (e) { return e.running }).length - 1]
  const last = entries.length ? entries[entries.length - 1] : null
  const filterState = React.useState('all')
  const filter = filterState[0]
  const setFilter = filterState[1]
  const tabState = React.useState('output')
  const tab = tabState[0]
  const setTab = tabState[1]
  const HEIGHT_KEY = 'mcustudio.buildlog.height'
  const heightState = React.useState(function () {
    try {
      const v = Number(localStorage.getItem(HEIGHT_KEY))
      return Number.isFinite(v) && v >= 120 ? v : 220
    } catch {
      return 220
    }
  })
  const height = heightState[0]
  const setHeight = heightState[1]
  const bodyRef = React.useRef(null)
  const autoRef = React.useRef('')

  React.useEffect(function () {
    try {
      localStorage.setItem(HEIGHT_KEY, String(Math.round(height)))
    } catch {
      /* ignore */
    }
  }, [height])

  // 有新输出就滚到底
  React.useEffect(function () {
    const el = bodyRef.current
    if (!el) return
    const sig = entries.length + '|' + (last ? last.lines.length + '|' + String(last.summary || '') : '')
    if (sig === autoRef.current) return
    autoRef.current = sig
    el.scrollTop = el.scrollHeight
  })

  const clampH = function (v) {
    const max = typeof window === 'undefined' ? 600 : Math.floor(window.innerHeight * 0.7)
    return Math.max(120, Math.min(max, Math.round(v)))
  }
  const startResize = function (e) {
    e.preventDefault()
    const startY = e.clientY
    const startH = height
    const move = function (ev) {
      setHeight(clampH(startH + (startY - ev.clientY)))
    }
    const up = function () {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      try {
        document.body.style.cursor = ''
      } catch {
        /* ignore */
      }
    }
    try {
      document.body.style.cursor = 'ns-resize'
    } catch {
      /* ignore */
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const labelOf = function (op) {
    return (
      {
        generate: '生成工程',
        build: '编译',
        flash: '烧录',
        debugStart: '启动调试',
        debugStop: '停止调试',
        rtt_open: 'RTT',
        cmake: '构建'
      }[op] || op || '动作'
    )
  }
  const timeOf = function (ts) {
    try {
      return new Date(ts).toLocaleTimeString('zh-CN', { hour12: false })
    } catch {
      return ''
    }
  }

  // 输出 tab：按时间顺序追加
  const outputLines = []
  entries.forEach(function (e) {
    const mark = e.running ? '…' : e.ok === false ? '✕' : '✓'
    outputLines.push('── ' + labelOf(e.op) + ' · ' + timeOf(e.at) + ' ' + mark + ' ──')
    if (e.running) {
      const lines = (e.lines || []).slice(-200)
      if (lines.length) lines.forEach(function (l) { outputLines.push(l) })
      else outputLines.push(e.summary || '进行中…')
    } else {
      if (e.summary) outputLines.push(e.summary)
      if (e.error && e.error !== (e.summary || '')) outputLines.push('错误：' + e.error)
      if (e.hint) outputLines.push('提示：' + e.hint)
      if (e.lines && e.lines.length) {
        outputLines.push('')
        e.lines.slice(-200).forEach(function (l) { outputLines.push(l) })
      }
    }
    outputLines.push('')
  })
  if (outputLines.length === 0) {
    outputLines.push('暂无日志：点「编译」/「生成」/「烧录」/「调试」后，这里会按时间追加结果与输出。')
  }

  // 问题 tab：汇总所有动作的 error/warning
  const problemLines = []
  entries.forEach(function (e) {
    const errs = e.errors || []
    const warns = e.warnings || []
    if (!errs.length && !warns.length && !(e.ok === false && e.error)) return
    problemLines.push('── ' + labelOf(e.op) + ' · ' + timeOf(e.at) + ' ──')
    if (e.ok === false && e.error) problemLines.push('  ✕ ' + e.error)
    errs.forEach(function (x) { problemLines.push('  ✕ ' + x) })
    warns.forEach(function (x) { problemLines.push('  ⚠ ' + x) })
    problemLines.push('')
  })
  if (problemLines.length === 0) problemLines.push('没有错误或警告')

  const problemCount = entries.reduce(function (n, e) {
    return n + (e.errors ? e.errors.length : 0) + (e.warnings ? e.warnings.length : 0)
  }, 0)

  let shownLines = outputLines
  if (filter !== 'all') {
    const re = filter === 'error' ? /(?:[\w./\\-]+\.(?:c|h|s|cpp|S):\d+.*(?:error|错误)|error|错误|fatal)/i : /(?:[\w./\\-]+\.(?:c|h|s|cpp|S):\d+.*warning|warning|警告)/i
    shownLines = []
    let keep = false
    outputLines.forEach(function (line) {
      if (/^── .* ──$/.test(line)) {
        shownLines.push(line)
        keep = false
        return
      }
      if (re.test(line)) {
        if (!keep) {
          keep = true
        }
        shownLines.push(line)
      }
    })
  }
  const text = (tab === 'problems' ? problemLines : shownLines).join('\n')
  const copy = function () {
    const write = function (t) {
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t)
      const ta = document.createElement('textarea')
      ta.value = t
      document.body.appendChild(ta)
      ta.select()
      try {
        document.execCommand('copy')
      } catch {
        /* noop */
      }
      ta.remove()
      return Promise.resolve()
    }
    write(text).then(function () {
      if (props.onCopied) props.onCopied()
    })
  }

  // 行着色：错误红、警告黄、成功绿、编译步骤灰、小节标题加粗
  const lineKind = function (line) {
    if (/^── .* ──$/.test(line)) return 'section'
    if (/✕/.test(line) || /(?:\b|^)(?:error|fatal)\b|错误/i.test(line)) return 'error'
    if (/⚠/.test(line) || /(?:\b|^)warning\b|警告/i.test(line)) return 'warn'
    if (/✓|编译通过|生成成功|烧录成功|完成/.test(line)) return 'ok'
    if (/^\[\d+\/\d+\]/.test(line)) return 'step'
    return ''
  }
  const renderLogLine = function (line, i) {
    // 行首的 [编译] / [烧录] 标记单独着色，正文保持常规亮度
    const m = /^(\[[^\]]+\])([\s\S]*)$/.exec(line)
    if (!m) return line
    return [h('span', { key: 'tag', className: 'ms-log-tag' }, m[1]), m[2]]
  }

  const bodyLines = (tab === 'problems' ? problemLines : shownLines).map(function (line, i) {
    return h('div', { key: i, className: 'ms-logline', 'data-kind': lineKind(line) }, renderLogLine(line, i))
  })

  const statusText = runningEntry
    ? runningEntry.summary || '进行中…'
    : last
      ? last.ok === false
        ? '✕ ' + (last.error || '失败')
        : '✓ ' + (last.summary || '完成')
      : '暂无日志'

  return h(
    'div',
    { className: 'ms-buildlog', style: { height: height } },
    h('div', {
      className: 'ms-buildlog-resizer',
      title: '拖动调整高度（双击复位）',
      onPointerDown: startResize,
      onDoubleClick: function () {
        setHeight(220)
      }
    }),
    h(
      'div',
      { className: 'ms-buildlog-head' },
      h(
        'div',
        { className: 'ms-buildlog-tabs' },
        h(
          'button',
          {
            type: 'button',
            className: 'ms-buildlog-tab',
            'data-active': tab === 'output' ? '1' : '0',
            onClick: function () { setTab('output') }
          },
          '输出'
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'ms-buildlog-tab',
            'data-active': tab === 'problems' ? '1' : '0',
            onClick: function () { setTab('problems') }
          },
          '问题' + (problemCount ? ' (' + problemCount + ')' : '')
        )
      ),
      h(
        'div',
        { className: 'ms-buildlog-filters' },
        [
          ['all', '全部'],
          ['error', '错误'],
          ['warn', '警告']
        ].map(function (pair) {
          return h(
            'button',
            {
              key: pair[0],
              type: 'button',
              className: 'ms-buildlog-tab',
              'data-active': filter === pair[0] && tab === 'output' ? '1' : '0',
              onClick: function () {
                setFilter(pair[0])
                setTab('output')
              }
            },
            pair[1]
          )
        })
      ),
      h('span', { className: 'ms-buildlog-status', title: statusText }, statusText),
      runningEntry && props.onCancel
        ? h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: props.onCancel }, '取消')
        : null,
      h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: copy }, '复制'),
      entries.length && props.onClear
        ? h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: props.onClear }, '清空')
        : null,
      h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: props.onClose }, '×')
    ),
    h('pre', { className: 'ms-buildlog-body', ref: bodyRef }, bodyLines)
  )
}
// @part 11-debug-pane.js — 调试台（源码编辑器 + 调用栈/变量/断点）；由 build-client.mjs 拼接；改这里，不要手改 client.js

function DebugPane(props) {
  const runSt = React.useState(false)
  const running = runSt[0]
  const setRunning = runSt[1]
  const outState = React.useState([])
  const out = outState[0]
  const setOut = outState[1]
  const busyState = React.useState('')
  const busy = busyState[0]
  const setBusy = busyState[1]
  const symState = React.useState('main')
  const sym = symState[0]
  const setSym = symState[1]
  const numSt = React.useState('dec')
  const numMode = numSt[0]
  const setNumMode = numSt[1]
  const globalSt = React.useState({ status: 'idle', rows: [] })
  const globals = globalSt[0]
  const setGlobals = globalSt[1]
  const goExprSt = React.useState('')
  const goExpr = goExprSt[0]
  const setGoExpr = goExprSt[1]
  const gotoSt = React.useState({ path: '', line: 0 })
  const goto = gotoSt[0]
  const setGoto = gotoSt[1]
  const globalExprSt = React.useState('')
  const globalExpr = globalExprSt[0]
  const setGlobalExpr = globalExprSt[1]
  const globalModeSt = React.useState(false)
  const globalMode = globalModeSt[0]
  const setGlobalMode = globalModeSt[1]
  const expandedSt = React.useState({})
  const expanded = expandedSt[0]
  const setExpanded = expandedSt[1]
  const watchSt = React.useState([])
  const watchRows = watchSt[0]
  const setWatchRows = watchSt[1]
  const exprState = React.useState('')
  const expr = exprState[0]
  const setExpr = exprState[1]
  const treeState = React.useState({ root: '', files: [] })
  const tree = treeState[0]
  const setTree = treeState[1]
  const dirsState = React.useState({})
  const openDirs = dirsState[0]
  const setOpenDirs = dirsState[1]
  const fileState = React.useState({ path: '', abs: '', lines: [] })
  const activeFile = fileState[0]
  const setActiveFile = fileState[1]
  const stopState = React.useState({ path: '', line: 0 })
  const stop = stopState[0]
  const setStop = stopState[1]
  const bpState = React.useState({})
  const bpMap = bpState[0]
  const setBpMap = bpState[1]
  const stackState = React.useState([])
  const stack = stackState[0]
  const setStack = stackState[1]
  const varsState = React.useState([])
  const locals = varsState[0]
  const setLocals = varsState[1]
  const bpsState = React.useState([])
  const bps = bpsState[0]
  const setBps = bpsState[1]
  const tabState = React.useState('stack')
  const tab = tabState[0]
  const setTab = tabState[1]
  const boxRef = React.useRef(null)
  const editSt = React.useState(false)
  const editing = editSt[0]
  const setEditing = editSt[1]
  const draftSt = React.useState('')
  const draft = draftSt[0]
  const setDraft = draftSt[1]
  const searchOpenSt = React.useState(false)
  const searchOpen = searchOpenSt[0]
  const setSearchOpen = searchOpenSt[1]
  const searchTextSt = React.useState('')
  const searchText = searchTextSt[0]
  const setSearchText = searchTextSt[1]
  const searchHitsSt = React.useState([])
  const searchHits = searchHitsSt[0]
  const setSearchHits = searchHitsSt[1]
  const searchAtSt = React.useState(0)
  const searchAt = searchAtSt[0]
  const setSearchAt = searchAtSt[1]
  const ctrlSt = React.useState(false)
  const ctrlHeld = ctrlSt[0]
  const setCtrlHeld = ctrlSt[1]
  const autoLoadedRef = React.useRef(false)
  const codeRef = React.useRef(null)

  React.useEffect(function () {
    const el = boxRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [out])

  const append = function (text) {
    setOut(function (prev) {
      return prev.concat(String(text)).slice(-300)
    })
  }

  const relOf = function (abs) {
    const a = String(abs || '').replace(/\\/g, '/')
    const root = String(tree.root || '').replace(/\\/g, '/')
    if (root && a.toLowerCase().startsWith(root.toLowerCase() + '/')) return a.slice(root.length + 1)
    return a
  }

  const loadTree = function () {
    postJson(API + '/source/tree', {})
      .then(function (r) {
        if (!r || r.ok === false) return
        const files = r.files || []
        setTree({ root: r.root || '', files: files, dirs: r.dirs || [] })
        if (!autoLoadedRef.current && !activeFile.path && files.length) {
          autoLoadedRef.current = true
          const pick = files.find(function (x) { return /Core\/SRC\/main\.c$/i.test(x) }) ||
            files.find(function (x) { return /\.c$/i.test(x) }) || files[0]
          if (pick) loadFile(pick, true)
        }
      })
      .catch(function () {})
  }

  const loadFile = function (path, keepStop) {
    if (!path) return
    postJson(API + '/source/file', { path: path })
      .then(function (r) {
        if (!r || r.ok === false) throw new Error((r && r.error) || '读取源码失败')
        setActiveFile({ path: relOf(r.abs || path), abs: r.abs || '', lines: r.lines || [] })
        if (!keepStop) setStop(function (prev) { return prev.path === relOf(r.abs || path) ? prev : { path: relOf(r.abs || path), line: 0 } })
      })
      .catch(function (e) { append('✕ ' + String((e && e.message) || e)) })
  }

  const wordAtClick = function (e) {
    try {
      let range = null
      const doc = document
      if (doc.caretRangeFromPoint) range = doc.caretRangeFromPoint(e.clientX, e.clientY)
      else if (doc.caretPositionFromPoint) {
        const pos = doc.caretPositionFromPoint(e.clientX, e.clientY)
        if (pos) range = { startContainer: pos.offsetNode, startOffset: pos.offset }
      }
      const node = range && range.startContainer
      if (!node || node.nodeType !== 3) return ''
      const text = node.textContent || ''
      let i = range.startOffset
      let j = range.startOffset
      while (i > 0 && /[A-Za-z0-9_]/.test(text[i - 1])) i--
      while (j < text.length && /[A-Za-z0-9_]/.test(text[j])) j++
      return text.slice(i, j)
    } catch (err) {
      return ''
    }
  }

  const gotoDef = function (name) {
    const sym = String(name || '').trim()
    if (!sym) return
    const done = function (r) {
      const d = r.data || {}
      const p = relOf(d.file)
      setGoto({ path: p, line: d.line || 0 })
      loadFile(p, true)
      append('✓ ' + (r.summary || ('跳转到 ' + sym)))
    }
    const fail = function (e) {
      append('✕ ' + String((e && e.message) || e))
    }
    postJson(API + '/source/def', { name: sym })
      .then(function (r) {
        if (r && r.ok !== false) { done(r); return null }
        if (!props.debugOn) throw new Error((r && r.error) || '未找到定义')
        return postJson(API + '/debug/def', { name: sym }).then(function (r2) {
          if (!r2 || r2.ok === false) throw new Error((r2 && r2.error) || '未找到定义')
          done(r2)
        })
      })
      .catch(fail)
  }

  const refreshSource = function () {
    if (!props.debugOn) return
    postJson(API + '/debug/where', {})
      .then(function (r) {
        if (!r || r.ok === false) throw new Error((r && r.error) || '未获取到停机位置')
        const d = r.data || {}
        if (!d.file) {
          setStop({ path: '', line: 0 })
          return
        }
        const p = relOf(d.file)
        setStop({ path: p, line: d.line || 0 })
        loadFile(p, true)
      })
      .catch(function (e) {
        if (String((e && e.message) || e).indexOf('调试会话') >= 0) setStop({ path: '', line: 0 })
      })
  }

  const refreshLists = function () {
    if (!props.debugOn) return
    postJson(API + '/debug/backtrace', {}).then(function (r) {
      if (r && r.ok && r.data) setStack(r.data.frames || [])
    }).catch(function () {})
    postJson(API + '/debug/locals', {}).then(function (r) {
      if (r && r.ok && r.data) setLocals(r.data.vars || [])
    }).catch(function () {})
    postJson(API + '/debug/breakpoints', {}).then(function (r) {
      if (r && r.ok && r.data) setBps(r.data.rows || [])
    }).catch(function () {})
    refreshValues()
  }

  const refreshValues = function () {
    if (!props.debugOn) return
    ;(globals.rows || []).forEach(function (g) {
      if (g.value == null) return
      postJson(API + '/debug/var', { name: g.name })
        .then(function (r) {
          if (!r || r.ok === false) return
          const v = r.data && r.data.value
          setGlobals(function (prev) {
            return Object.assign({}, prev, {
              rows: prev.rows.map(function (x) { return x.name === g.name ? Object.assign({}, x, { value: v == null ? '' : String(v) }) : x })
            })
          })
        })
        .catch(function () {})
    })
    watchRows.forEach(function (w) {
      postJson(API + '/debug/var', { name: w.name })
        .then(function (r) {
          if (!r || r.ok === false) return
          const v = r.data && r.data.value
          setWatchRows(function (prev) {
            return prev.map(function (x) { return x.name === w.name ? Object.assign({}, x, { value: v == null ? '' : String(v) }) : x })
          })
        })
        .catch(function () {})
    })
  }

  const refreshAll = function () {
    if (props.debugOn) loadTree()
    refreshSource()
    refreshLists()
  }

  React.useEffect(
    function () {
      const down = function (e) { if (e.key === 'Control' || e.key === 'Meta') setCtrlHeld(true) }
      const up = function (e) { if (e.key === 'Control' || e.key === 'Meta') setCtrlHeld(false) }
      const blur = function () { setCtrlHeld(false) }
      window.addEventListener('keydown', down)
      window.addEventListener('keyup', up)
      window.addEventListener('blur', blur)
      return function () {
        window.removeEventListener('keydown', down)
        window.removeEventListener('keyup', up)
        window.removeEventListener('blur', blur)
      }
    },
    []
  )

  React.useEffect(
    function () {
      const q = searchText.trim().toLowerCase()
      if (!q || !activeFile.lines.length) { setSearchHits([]); setSearchAt(0); return }
      const hits = []
      activeFile.lines.forEach(function (line, idx) { if (String(line).toLowerCase().indexOf(q) >= 0) hits.push(idx + 1) })
      setSearchHits(hits)
      setSearchAt(0)
    },
    [searchText, activeFile.path, activeFile.lines]
  )

  const goSearch = function (delta) {
    if (!searchHits.length) return
    const next = (searchAt + delta + searchHits.length) % searchHits.length
    setSearchAt(next)
    const box = codeRef.current
    if (box) {
      const el = box.querySelector('[data-line="' + searchHits[next] + '"]')
      if (el) box.scrollTop = Math.max(0, el.offsetTop - box.clientHeight / 2)
    }
  }

  React.useEffect(
    function () {
      const onKey = function (e) {
        if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) {
          e.preventDefault()
          setSearchOpen(true)
        } else if (e.key === 'Escape' && searchOpen) {
          setSearchOpen(false)
          setSearchText('')
        } else if (e.key === 'Enter' && searchOpen && searchText.trim()) {
          e.preventDefault()
          if (searchHits.length) goSearch(e.shiftKey ? -1 : 1)
        } else if (e.key === 'F3' && searchOpen) {
          e.preventDefault()
          goSearch(e.shiftKey ? -1 : 1)
        }
      }
      window.addEventListener('keydown', onKey)
      return function () { window.removeEventListener('keydown', onKey) }
    },
    [searchOpen, searchText, searchHits, searchAt]
  )

  React.useEffect(
    function () {
      loadTree()
    },
    []
  )

  React.useEffect(
    function () {
      if (props.debugOn) {
        refreshAll()
      } else {
        setStop({ path: '', line: 0 })
        setStack([])
        setLocals([])
        setBps([])
      }
    },
    [props.debugOn]
  )

  React.useEffect(
    function () {
      const box = codeRef.current
      if (box && goto.line) {
        const g = box.querySelector('[data-goto="1"]')
        if (g) box.scrollTop = Math.max(0, g.offsetTop - box.clientHeight / 2)
      }
    },
    [goto.line, goto.path, activeFile.lines]
  )

  React.useEffect(
    function () {
      if (!running) return undefined
      const timer = setInterval(function () {
        fetchJson(API + '/debug/state')
          .then(function (r) {
            if (r && r.running === false) {
              setRunning(false)
              refreshAll()
            }
          })
          .catch(function () {})
      }, 800)
      return function () { clearInterval(timer) }
    },
    [running]
  )

  React.useEffect(
    function () {
      if (!codeRef.current || !stop.line) return
      const box = codeRef.current
      const el = box.querySelector('[data-current="1"]')
      if (el) box.scrollTop = Math.max(0, el.offsetTop - box.clientHeight / 2)
    },
    [stop.line, activeFile.path, activeFile.lines]
  )

  const call = function (label, path, body) {
    if (!props.debugOn) {
      append('✕ 当前没有调试会话，先点「启动调试」')
      return
    }
    if (busy) return
    setBusy(label)
    append('▶ ' + label + ' …')
    postJson(API + path, body || {})
      .then(function (r) {
        const ok = !(r && r.ok === false)
        append((ok ? '✓ ' : '✕ ') + ((r && (r.summary || r.error)) || label))
        if (r && r.hint) append('提示：' + r.hint)
        if (ok) {
          const isRunning = Boolean(r && r.data && r.data.running)
          setRunning(isRunning)
          if (!isRunning) refreshAll()
        }
      })
      .catch(function (e) { append('✕ ' + String((e && e.message) || e)) })
      .then(function () { setBusy('') })
  }

  const pauseTarget = function () {
    if (!props.debugOn || busy) return
    setBusy('暂停')
    postJson(API + '/debug/pause', {})
      .then(function (r) {
        if (!r || r.ok === false) throw new Error((r && r.error) || '暂停失败')
        append('✓ ' + (r.summary || '已暂停'))
        setRunning(false)
        refreshAll()
      })
      .catch(function (e) { append('✕ ' + String((e && e.message) || e)) })
      .then(function () { setBusy('') })
  }

  const setBreak = function () {
    if (!sym.trim()) {
      append('✕ 填符号（如 main）')
      return
    }
    call('设断点并运行', '/debug/break', { symbol: sym.trim() })
  }

  const selectFrame = function (row) {
    if (!props.debugOn || busy) return
    setBusy('切帧')
    postJson(API + '/debug/frame', { level: row.level })
      .then(function (r) {
        if (!r || r.ok === false) throw new Error((r && r.error) || '切换帧失败')
        append('✓ 当前帧 #' + row.level + ' ' + row.func)
        refreshAll()
      })
      .catch(function (e) { append('✕ ' + String((e && e.message) || e)) })
      .then(function () { setBusy('') })
  }

  const deleteBp = function (row) {
    if (!props.debugOn) return
    postJson(API + '/debug/breakpoint/delete', { num: row.num })
      .then(function (r) {
        if (!r || r.ok === false) throw new Error((r && r.error) || '删除失败')
        append('✓ ' + r.summary)
        setBpMap(function (prev) {
          const next = Object.assign({}, prev)
          for (const k of Object.keys(next)) if (next[k] === row.num) delete next[k]
          return next
        })
        refreshAll()
      })
      .catch(function (e) { append('✕ ' + String((e && e.message) || e)) })
  }

  const toggleBp = function (row) {
    if (!props.debugOn) return
    postJson(API + '/debug/breakpoint/toggle', { num: row.num, on: !row.enabled })
      .then(function (r) {
        if (!r || r.ok === false) throw new Error((r && r.error) || '操作失败')
        append('✓ ' + r.summary)
        refreshAll()
      })
      .catch(function (e) { append('✕ ' + String((e && e.message) || e)) })
  }

  /** 源码行号点击：设/删断点 */
  const toggleLineBp = function (line) {
    if (!props.debugOn || busy || !activeFile.path) return
    const key = activeFile.path + ':' + line
    const num = bpMap[key]
    if (num) {
      postJson(API + '/debug/breakpoint/delete', { num: num })
        .then(function (r) {
          if (!r || r.ok === false) throw new Error((r && r.error) || '删除断点失败')
          setBpMap(function (prev) { const n = Object.assign({}, prev); delete n[key]; return n })
          append('✓ 断点 ' + num + ' 已删除')
          refreshLists()
        })
        .catch(function (e) { append('✕ ' + String((e && e.message) || e)) })
      return
    }
    postJson(API + '/debug/breakpoint/add', { file: activeFile.abs || activeFile.path, line: line })
      .then(function (r) {
        if (!r || r.ok === false) throw new Error((r && r.error) || '设置断点失败')
        const n = (r.data && r.data.num) || 0
        if (n) setBpMap(function (prev) { const next = Object.assign({}, prev); next[key] = n; return next })
        append('✓ ' + (r.summary || '断点已设置'))
        refreshLists()
      })
      .catch(function (e) { append('✕ ' + String((e && e.message) || e)) })
  }

  const btn = function (label, path, body, key) {
    return h(
      'button',
      {
        key: key || label,
        type: 'button',
        className: 'ms-btn',
        style: { marginTop: 0 },
        disabled: !props.debugOn || !!busy,
        onClick: function () { call(label, path, body) }
      },
      label
    )
  }

  const KEYWORDS = {
    if: 1, else: 1, for: 1, while: 1, do: 1, switch: 1, case: 1, default: 1, break: 1, continue: 1, return: 1, goto: 1,
    sizeof: 1, typedef: 1, struct: 1, enum: 1, union: 1
  }
  const TYPES = {
    void: 1, int: 1, char: 1, short: 1, long: 1, float: 1, double: 1, signed: 1, unsigned: 1, const: 1, static: 1,
    volatile: 1, extern: 1, register: 1, inline: 1, bool: 1, size_t: 1, uint8_t: 1, uint16_t: 1, uint32_t: 1, uint64_t: 1,
    int8_t: 1, int16_t: 1, int32_t: 1, int64_t: 1, HAL_StatusTypeDef: 1
  }

  /** 极简 C 语法着色：返回 { tokens:[{text,cls}], inBlock } */
  const tokenizeC = function (text, inBlock) {
    const out = []
    let i = 0
    const push = function (s, cls) { if (s) out.push({ text: s, cls: cls || '' }) }
    if (inBlock) {
      const end = text.indexOf('*/')
      if (end < 0) { return { tokens: [{ text, cls: 'tok-comment' }], inBlock: true } }
      push(text.slice(0, end + 2), 'tok-comment')
      i = end + 2
      inBlock = false
    }
    if (/^\s*#/.test(text.slice(i))) {
      return { tokens: [{ text: text.slice(i), cls: 'tok-pre' }], inBlock: false }
    }
    while (i < text.length) {
      const rest = text.slice(i)
      if (rest.startsWith('//')) { push(rest, 'tok-comment'); break }
      if (rest.startsWith('/*')) {
        const end = rest.indexOf('*/', 2)
        if (end < 0) { push(rest, 'tok-comment'); inBlock = true; break }
        push(rest.slice(0, end + 2), 'tok-comment')
        i += end + 2
        continue
      }
      const ch = text[i]
      if (ch === '"' || ch === "'") {
        let j = i + 1
        while (j < text.length) {
          if (text[j] === '\\') { j += 2; continue }
          if (text[j] === ch) { j += 1; break }
          j += 1
        }
        push(text.slice(i, j), 'tok-string')
        i = j
        continue
      }
      if (/[0-9]/.test(ch)) {
        const m = rest.match(/^(0[xX][0-9a-fA-F]+|[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)[uUlLfF]*/)
        push(m ? m[0] : ch, 'tok-number')
        i += m ? m[0].length : 1
        continue
      }
      if (/[A-Za-z_]/.test(ch)) {
        const m = rest.match(/^[A-Za-z_]\w*/)
        const w = m ? m[0] : ch
        let cls = ''
        if (KEYWORDS[w]) cls = 'tok-keyword'
        else if (TYPES[w]) cls = 'tok-type'
        else if (/^[A-Z][A-Z0-9_]+$/.test(w)) cls = 'tok-macro'
        else {
          let k = i + w.length
          while (k < text.length && /\s/.test(text[k])) k++
          if (text[k] === '(') cls = 'tok-func'
        }
        push(w, cls)
        i += w.length
        continue
      }
      push(ch, ch === '(' || ch === ')' || ch === '{' || ch === '}' || ch === ';' || ch === ',' ? 'tok-punct' : '')
      i += 1
    }
    return { tokens: out, inBlock }
  }

  let blockComment = false
  const codeLines = activeFile.lines.map(function (text, idx) {
    const line = idx + 1
    const current = stop.path === activeFile.path && stop.line === line
    const isGoto = goto.path === activeFile.path && goto.line === line
    const hasBp = Boolean(bpMap[activeFile.path + ':' + line])
    let tk
    try {
      tk = tokenizeC(text || '', blockComment)
      blockComment = tk.inBlock
    } catch (err) {
      tk = { tokens: [{ text: text || '', cls: '' }], inBlock: blockComment }
    }
    return h(
      'div',
      {
        key: line,
        className: 'ms-debug-line' + (current ? ' ms-debug-line-current' : '') + (isGoto ? ' ms-debug-line-goto' : '') + (searchOpen && searchHits.indexOf(line) >= 0 ? ' ms-debug-line-match' : '') + (searchOpen && searchHits[searchAt] === line ? ' ms-debug-line-match-cur' : ''),
        'data-current': current ? '1' : '0',
        'data-goto': isGoto ? '1' : '0',
        'data-line': line
      },
      h('span', {
        className: 'ms-debug-lineno',
        title: '双击设置/取消断点',
        onDoubleClick: function (e) { e.preventDefault(); toggleLineBp(line) }
      }, current ? '▶' : hasBp ? '●' : ''),
      h(
        'span',
        {
          className: 'ms-debug-linenum' + (hasBp ? ' ms-debug-linenum-bp' : ''),
          title: '双击设置/取消断点',
          onDoubleClick: function (e) { e.preventDefault(); toggleLineBp(line) }
        },
        String(line)
      ),
      h('span', {
        className: 'ms-debug-codetext',
        title: 'Ctrl+单击跳转定义',
        onClick: function (e) {
          if (!(e.ctrlKey || e.metaKey)) return
          const w = wordAtClick(e)
          if (w) gotoDef(w)
        }
      }, tk.tokens.map(function (tok, ti) {
        return h('span', { key: ti, className: 'ms-tok ' + (tok.cls || '') }, tok.text)
      }))
    )
  })

  const buildTree = function (files, dirs) {
    const root = { dirs: {}, files: [] }
    const ensure = function (parts) {
      let node = root
      for (let i = 0; i < parts.length; i++) {
        if (!node.dirs[parts[i]]) node.dirs[parts[i]] = { dirs: {}, files: [] }
        node = node.dirs[parts[i]]
      }
      return node
    }
    ;(dirs || []).forEach(function (d) { ensure(d.split('/')) })
    files.forEach(function (f) {
      const parts = f.split('/')
      const dir = ensure(parts.slice(0, -1))
      dir.files.push(f)
    })
    return root
  }

  const toggleDir = function (path) {
    setOpenDirs(function (prev) {
      const next = Object.assign({}, prev)
      const cur = next[path] === undefined ? path.split('/').length <= 2 : next[path]
      next[path] = !cur
      return next
    })
  }

  const chev = function (open) {
    return h('span', { className: 'ms-tree-chev' }, open ? '▾' : '▸')
  }

  const folderIcon = function () {
    return h(
      'svg',
      { className: 'ms-tree-icon', viewBox: '0 0 16 16', width: 15, height: 15, 'aria-hidden': 'true' },
      h('path', { d: 'M1.5 3.5h4.2l1.4 1.5h7.4v7.9a1 1 0 0 1-1 1H2.5a1 1 0 0 1-1-1z', fill: '#dcb67a' })
    )
  }

  const fileBadge = function (path) {
    const ext = (String(path).split('.').pop() || '').toLowerCase()
    const map = { c: 'C', h: 'H', md: 'M', json: '{}', s: 'S', txt: 'T', mcustudio: 'M', ld: 'L', gitignore: 'G' }
    return h('span', { className: 'ms-ftype', 'data-ext': ext }, map[ext] || '·')
  }

  const renderTree = function (node, base, depth) {
    const rows = []
    Object.keys(node.dirs)
      .sort()
      .forEach(function (d) {
        const p = base ? base + '/' + d : d
        const open = openDirs[p] === undefined ? depth < 2 : openDirs[p]
        rows.push(
          h(
            'div',
            { key: 'd:' + p, className: 'ms-tree-row ms-tree-dir', onClick: function () { toggleDir(p) } },
            chev(open),
            folderIcon(),
            h('span', { className: 'ms-tree-label' }, d)
          )
        )
        if (open) {
          rows.push(h('div', { key: 'g:' + p, className: 'ms-tree-group' }, renderTree(node.dirs[d], p, depth + 1)))
        }
      })
    node.files.sort().forEach(function (fpath) {
      rows.push(
        h(
          'div',
          {
            key: 'f:' + fpath,
            className: 'ms-tree-row ms-tree-file' + (activeFile.path === fpath ? ' ms-tree-active' : ''),
            title: fpath,
            onClick: function () { loadFile(fpath) }
          },
          h('span', { className: 'ms-tree-chev' }),
          fileBadge(fpath),
          h('span', { className: 'ms-tree-label' }, fpath.split('/').pop())
        )
      )
    })
    return rows
  }

  const fmtNum = function (v) {
    const s = String(v == null ? '' : v).trim()
    if (numMode === 'hex') {
      if (/^-?\d+$/.test(s)) {
        try {
          const n = BigInt(s)
          return n < 0n ? '-0x' + (-n).toString(16) : '0x' + n.toString(16)
        } catch (err) { return s }
      }
      return s
    }
    if (/^0x[0-9a-f]+$/i.test(s)) {
      try { return BigInt(s).toString(10) } catch (err) { return s }
    }
    if (/^-0x[0-9a-f]+$/i.test(s)) {
      try { return (-BigInt(s.slice(1))).toString(10) } catch (err) { return s }
    }
    return s
  }

  const sideBody = function () {
    if (!props.debugOn) return h('div', { className: 'ms-debug-src-empty' }, '启动调试后显示')
    if (tab === 'stack') {
      return stack.length
        ? stack.map(function (row) {
            return h(
              'div',
              { key: row.level, className: 'ms-debug-listrow', onClick: function () { selectFrame(row) }, title: row.file ? row.file + ':' + row.line : '' },
              h('span', { className: 'ms-debug-frame-no' }, '#' + row.level),
              h('span', { className: 'ms-debug-frame-func' }, row.func),
              row.file ? h('span', { className: 'ms-debug-frame-at' }, row.file + ':' + row.line) : null
            )
          })
        : h('div', { className: 'ms-debug-src-empty' }, '暂无调用栈（目标运行中？）')
    }
    if (tab === 'vars') {
      const parseFields = function (s) {
        const body = String(s).trim().replace(/^\{/, '').replace(/\}$/, '')
        const out = []
        let depth = 0
        let cur = ''
        for (let i = 0; i < body.length; i++) {
          const ch = body[i]
          if (ch === '{') depth += 1
          else if (ch === '}') depth -= 1
          if (ch === ',' && depth === 0) {
            out.push(cur)
            cur = ''
          } else cur += ch
        }
        if (cur.trim()) out.push(cur)
        return out.map(function (part) {
          const eq = part.indexOf('=')
          if (eq < 0) return { name: '', value: part.trim() }
          return { name: part.slice(0, eq).trim(), value: part.slice(eq + 1).trim() }
        }).filter(function (x) { return x.name || x.value })
      }

      const copyVal = function (name, value) {
        try {
          if (navigator.clipboard) navigator.clipboard.writeText(fmtNum(value))
          append('✓ 已复制 ' + name + ' = ' + fmtNum(value))
        } catch (e) { /* ignore */ }
      }

      const varRow = function (name, value, key) {
        const vtxt = String(value == null ? '' : value)
        const fields = /^\{/.test(vtxt.trim()) ? parseFields(vtxt) : null
        const expandable = Boolean(fields && fields.length)
        const open = expandable && Boolean(expanded[key])
        const main = h(
          'div',
          { className: 'ms-debug-var-row', title: vtxt },
          h('span', {
            className: 'ms-debug-var-arrow',
            onClick: expandable ? function () { setExpanded(function (prev) { const next = Object.assign({}, prev); next[key] = !prev[key]; return next }) } : null
          }, expandable ? (open ? '▾' : '▸') : ''),
          h('span', { className: 'ms-debug-var-name', onClick: expandable ? function () { setExpanded(function (prev) { const next = Object.assign({}, prev); next[key] = !prev[key]; return next }) } : null }, name),
          h('span', {
            className: 'ms-debug-var-val',
            title: vtxt,
            onClick: function () { copyVal(name, value) }
          }, open ? '{… ' + fields.length + ' 项}' : fmtNum(value))
        )
        if (!open) return h('div', { key: key, className: 'ms-debug-var-group' }, main)
        const children = fields.map(function (fd, i) {
          return h(
            'div',
            { key: key + ':' + i, className: 'ms-debug-var-row ms-debug-var-child', title: fd.value },
            h('span', { className: 'ms-debug-var-arrow' }, ''),
            h('span', { className: 'ms-debug-var-name' }, fd.name),
            h('span', { className: 'ms-debug-var-val', onClick: function () { copyVal(fd.name, fd.value) } }, fmtNum(fd.value))
          )
        })
        return h('div', { key: key, className: 'ms-debug-var-group' }, main, children)
      }
      const loadGlobals = function () {
        if (!props.debugOn) return
        setGlobals(function (prev) { return Object.assign({}, prev, { status: 'loading' }) })
        postJson(API + '/debug/globals', {})
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '读取全局变量失败')
            setGlobals({ status: 'ready', rows: (r.data && r.data.rows) || [] })
          })
          .catch(function (e) {
            setGlobals({ status: 'error', rows: [], error: String((e && e.message) || e) })
          })
      }
      const readGlobal = function (row) {
        if (!props.debugOn) return
        postJson(API + '/debug/var', { name: row.name })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '读取失败')
            const v = r.data && r.data.value
            setGlobals(function (prev) {
              const val = v == null ? '' : String(v)
              const exists = prev.rows.some(function (x) { return x.name === row.name })
              return Object.assign({}, prev, {
                rows: exists
                  ? prev.rows.map(function (x) { return x.name === row.name ? Object.assign({}, x, { value: val }) : x })
                  : prev.rows.concat([{ name: row.name, value: val, file: '' }])
              })
            })
          })
          .catch(function (e) { append('✕ ' + String((e && e.message) || e)) })
      }
      const readWatch = function () {
        const q = expr.trim()
        if (!q) return
        if (!props.debugOn) { append('✕ 先启动调试'); return }
        postJson(API + '/debug/var', { name: q })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '读取失败')
            const d = r.data || {}
            setWatchRows(function (prev) {
              const rest = prev.filter(function (x) { return x.name !== q })
              return rest.concat([{ name: q, value: d.value == null ? '' : String(d.value) }])
            })
          })
          .catch(function (e) { append('✕ ' + String((e && e.message) || e)) })
      }
      return h(
        'div',
        null,
        running
          ? h('div', { className: 'ms-debug-src-empty' }, '目标运行中：变量值将在停机时刷新（gdb 无法在 CPU 运行时读内存）')
          : null,
        h(
          'div',
          { className: 'ms-debug-var-mode' },
          h('span', null, '数值显示'),
          h(
            'button',
            { type: 'button', className: 'ms-buildlog-tab', 'data-active': numMode === 'dec' ? '1' : '0', onClick: function () { setNumMode('dec') } },
            '十进制'
          ),
          h(
            'button',
            { type: 'button', className: 'ms-buildlog-tab', 'data-active': numMode === 'hex' ? '1' : '0', onClick: function () { setNumMode('hex') } },
            '十六进制'
          )
        ),
        h(
          'div',
          { className: 'ms-debug-watch-row' },
          h('input', {
            className: 'ms-input',
            style: { flex: '1 1 auto', minWidth: 0 },
            value: expr,
            placeholder: 'C 表达式，如 uwTick',
            onChange: function (e) { setExpr(e.target.value) },
            onKeyDown: function (e) { if (e.key === 'Enter') readWatch() }
          }),
          h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, disabled: !props.debugOn || !!busy, onClick: readWatch }, '读取')
        ),
        watchRows.length
          ? h('div', null, h('div', { className: 'ms-debug-listhead' }, '监视'), watchRows.map(function (w) { return varRow(w.name, w.value, 'w:' + w.name) }))
          : null,
        h(
          'div',
          { className: 'ms-debug-var-mode' },
          h(
            'button',
            { type: 'button', className: 'ms-buildlog-tab', 'data-active': globalMode ? '0' : '1', onClick: function () { setGlobalMode(false) } },
            '局部变量 (' + locals.length + ')'
          ),
          h(
            'button',
            { type: 'button', className: 'ms-buildlog-tab', 'data-active': globalMode ? '1' : '0', onClick: function () { setGlobalMode(true) } },
            '全局变量' + ((globals.rows || []).length ? ' (' + globals.rows.length + ')' : '')
          )
        ),
        globalMode
          ? h(
              'div',
              { className: 'ms-debug-watch-row' },
              h('input', {
                className: 'ms-input',
                style: { flex: '1 1 auto', minWidth: 0 },
                value: globalExpr,
                placeholder: '输入全局变量名，如 g_att',
                onChange: function (e) { setGlobalExpr(e.target.value) },
                onKeyDown: function (e) { if (e.key === 'Enter' && globalExpr.trim()) readGlobal({ name: globalExpr.trim() }) }
              }),
              h('button', {
                type: 'button',
                className: 'ms-btn',
                style: { marginTop: 0 },
                disabled: !props.debugOn || !globalExpr.trim(),
                onClick: function () { if (globalExpr.trim()) readGlobal({ name: globalExpr.trim() }) }
              }, '读取')
            )
          : null,
        globalMode
          ? (globals.rows || []).length
            ? globals.rows.map(function (v) {
                return h(
                  'div',
                  { key: 'g:' + v.name, className: 'ms-debug-var-row', title: v.name, onClick: function () { readGlobal(v) } },
                  h('span', { className: 'ms-debug-var-arrow' }, ''),
                  h('span', { className: 'ms-debug-var-name' }, v.name),
                  h('span', { className: 'ms-debug-var-val' }, fmtNum(v.value))
                )
              })
            : h('div', { className: 'ms-debug-src-empty' }, '输入变量名后点「读取」')
          : locals.length
            ? locals.map(function (v) { return varRow(v.name, v.value, 'l:' + v.name) })
            : h('div', { className: 'ms-debug-src-empty' }, '无局部变量')
      )
    }
    return bps.length
      ? bps.map(function (row) {
          return h(
            'div',
            { key: row.num, className: 'ms-debug-listrow ms-debug-bp-row' },
            h('input', { type: 'checkbox', checked: row.enabled, onChange: function () { toggleBp(row) } }),
            h('span', { className: 'ms-debug-bp-no' }, String(row.num)),
            h('span', { className: 'ms-debug-bp-where', title: row.where }, row.where),
            h('span', { className: 'ms-debug-bp-hit' }, String(row.hitCount)),
            h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: function () { deleteBp(row) } }, '×')
          )
        })
      : h('div', { className: 'ms-debug-src-empty' }, '暂无断点')
  }

  const waitJob = function (id) {
    return new Promise(function (resolve, reject) {
      let n = 0
      const tick = function () {
        n += 1
        if (n > 600) { reject(new Error('等待调试任务超时')); return }
        postJson(API + '/job/status', { id: id })
          .then(function (s) {
            if (s && s.status && s.status !== 'running' && s.status !== 'cancelling') resolve(s)
            else setTimeout(tick, 400)
          })
          .catch(function () { setTimeout(tick, 500) })
      }
      tick()
    })
  }

  const restartSession = function () {
    if (!props.debugOn || busy) return
    setBusy('重启')
    append('▶ 重启调试会话 …')
    postJson(API + '/action/async', { op: 'debugStop' })
      .then(function (r) { return waitJob(r.jobId) })
      .then(function () { return postJson(API + '/action/async', { op: 'debugStart' }) })
      .then(function (r) { return waitJob(r.jobId) })
      .then(function (s) {
        if (s && s.result && s.result.ok === false) throw new Error(s.result.error || '启动失败')
        setRunning(false)
        append('✓ 调试会话已重启')
        refreshAll()
      })
      .catch(function (e) { append('✕ ' + String((e && e.message) || e)) })
      .then(function () { setBusy('') })
  }

  const iconBtn = function (label, glyph, onClick) {
    return h('button', {
      type: 'button',
      className: 'ms-debug-iconbtn',
      title: label,
      disabled: !props.debugOn || !!busy,
      onClick: onClick
    }, glyph)
  }

  return h(
    'div',
    { className: 'ms-debug', style: props.width ? { width: props.width } : { width: '100%' } },
    h(
      'div',
      { className: 'ms-debug-head' },
      h('span', { className: 'ms-debug-title' }, '调试台'),
      h('span', { className: 'ms-chip', 'data-ok': props.debugOn ? '1' : '0' }, props.debugOn ? '调试中' : '未启动'),
      props.debugOn ? (running
        ? iconBtn('暂停', '⏸', pauseTarget)
        : [
            iconBtn('复位重新开始', '↺', function () { call('复位重新开始', '/debug/reset') }),
            iconBtn('继续', '▶', function () { call('继续', '/debug/continue') }),
            iconBtn('逐过程', '⤵', function () { call('逐过程', '/debug/next') }),
            iconBtn('单步调试', '↓', function () { call('单步调试', '/debug/step') }),
            iconBtn('单步跳出', '⤴', function () { call('单步跳出', '/debug/stepout') }),
            iconBtn('重启调试', '↻', restartSession)
          ]) : null,
      h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0, marginLeft: 'auto' }, onClick: function () { if (props.onToggle) props.onToggle() } }, props.debugOn ? '停止调试' : '启动调试'),

    ),
    h(
      'div',
      { className: 'ms-debug-body' },
      h(
        'div',
        { className: 'ms-debug-src' },
        h(
          'div',
          { className: 'ms-debug-src-head' },
          h('span', { className: 'ms-debug-src-file', title: activeFile.path || '' }, activeFile.path || '源码'),
          stop.line ? h('span', { className: 'ms-debug-src-func' }, ':' + stop.line) : null        ),
        h(
          'div',
          { className: 'ms-debug-editor' },
          h(
            'div',
            { className: 'ms-debug-tree' },
            tree.files.length
              ? renderTree(buildTree(tree.files, tree.dirs), '', 0)
              : h('div', { className: 'ms-debug-src-empty' }, '未找到源文件')
          ),
          h(
            'div',
            { className: 'ms-debug-code' + (ctrlHeld ? ' ms-debug-ctrl' : ''), ref: codeRef },
            activeFile.lines.length
              ? codeLines
              : h('div', { className: 'ms-debug-src-empty' }, activeFile.path ? '文件为空' : '选择左侧文件')
          )
        )
      ),
      props.debugOn ? h(
        'div',
        { className: 'ms-debug-side' },
        h(
          'div',
          { className: 'ms-debug-side-tabs' },
          [['stack', '调用栈'], ['vars', '变量'], ['bps', '断点']].map(function (p) {
            return h(
              'button',
              { key: p[0], type: 'button', className: 'ms-buildlog-tab', 'data-active': tab === p[0] ? '1' : '0', onClick: function () { setTab(p[0]) } },
              p[1]
            )
          })
        ),
        h('div', { className: 'ms-debug-side-body' }, sideBody())
      ) : null
    ),
    h('pre', { className: 'ms-debug-out', ref: boxRef }, out.length ? out.join('\n') : '暂无调试输出')
  )
}
// @part 11-env-modal.js — 工具链环境检测/一键安装弹窗；由 build-client.mjs 拼接；改这里，不要手改 client.js

function EnvModal(props) {
  const state = React.useState({ status: 'loading', summary: '', items: [], error: '' })
  const st = state[0]
  const setSt = state[1]
  const instState = React.useState({ status: 'idle', target: '', msg: '', jobId: '' })
  const inst = instState[0]
  const setInst = instState[1]
  const timerRef = React.useRef(null)
  const aliveRef = React.useRef(true)

  React.useEffect(function () {
    return function () {
      aliveRef.current = false
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [])

  const load = function () {
    setSt(function (prev) {
      return { ...prev, status: 'loading', error: '' }
    })
    postJson(API + '/env/check', {})
      .then(function (r) {
        if (!r || r.ok === false) throw new Error((r && r.error) || '检测失败')
        const data = r.data || {}
        setSt({ status: 'ready', summary: r.summary || '', items: data.items || [], error: '' })
      })
      .catch(function (e) {
        setSt({ status: 'error', summary: '', items: [], error: String((e && e.message) || e) })
      })
  }
  React.useEffect(function () {
    load()
  }, [])

  const install = function (target) {
    if (!target || inst.status === 'running') return
    setInst({ status: 'running', target: target, msg: '正在安装（' + target + '）…', jobId: '' })
    postJson(API + '/env/install', { target: target })
      .then(function (r) {
        if (!r || r.ok === false || !r.jobId) throw new Error((r && r.error) || '启动安装失败')
        const id = r.jobId
        setInst(function (prev) { return { ...prev, jobId: id } })
        if (timerRef.current) clearInterval(timerRef.current)
        timerRef.current = setInterval(function () {
          if (!aliveRef.current) return
          postJson(API + '/job/status', { id: id })
            .then(function (s) {
              if (!s || s.ok === false) throw new Error((s && s.error) || '读取安装状态失败')
              if (s.status === 'running' || s.status === 'cancelling') {
                setInst(function (prev) { return { ...prev, msg: '安装中… ' + Math.round((s.elapsedMs || 0) / 1000) + 's' } })
                return
              }
              clearInterval(timerRef.current)
              timerRef.current = null
              const res = s.result || {}
              if (s.status === 'done' && res.ok !== false) {
                setInst({ status: 'done', target: target, msg: '安装完成，正在复检…', jobId: '' })
                load()
              } else {
                const steps = Array.isArray(res.manualSteps) ? res.manualSteps : []
                setInst({
                  status: 'error',
                  target: target,
                  msg: (res.error || s.error || '安装失败') + (steps.length ? '｜手动步骤：' + steps.join('；') : ''),
                  jobId: ''
                })
              }
            })
            .catch(function (e) {
              clearInterval(timerRef.current)
              timerRef.current = null
              setInst({ status: 'error', target: target, msg: String((e && e.message) || e), jobId: '' })
            })
        }, 800)
      })
      .catch(function (e) {
        setInst({ status: 'error', target: target, msg: String((e && e.message) || e), jobId: '' })
      })
  }

  const targetOf = function (it) {
    if (it.ok) return ''
    if (it.key === 'cmake' || it.key === 'generator') return 'cmake'
    if (it.key === 'pyocd') return 'pyocd'
    return ''
  }

  const items = st.items || []
  const okCount = items.filter(function (i) {
    return i.ok
  }).length

  return h(
    'div',
    {
      className: 'ms-modal',
      onMouseDown: function (e) {
        if (e.target === e.currentTarget) props.onClose()
      }
    },
    h(
      'div',
      {
        className: 'ms-modalcard',
        style: { width: 'min(780px, 94vw)', maxHeight: '86vh', display: 'flex', flexDirection: 'column' }
      },
      h('div', { className: 'ms-modaltitle' }, '工具链环境检测'),
      h(
        'div',
        { className: 'ms-pm-body', style: { padding: '6px 16px 10px' } },
        st.status === 'loading'
          ? h('div', { className: 'ms-note' }, '检测中…（CMake / ninja / arm-gcc / pyocd / gdb）')
          : st.status === 'error'
            ? h('div', { className: 'ms-pm-msg ms-pm-msg-bad' }, st.error)
            : h(
                'div',
                null,
                h(
                  'div',
                  { className: 'ms-note', style: { marginBottom: 8 } },
                  st.summary || '就绪 ' + okCount + '/' + items.length
                ),
                h(
                  'table',
                  { className: 'ms-pm-table' },
                  h(
                    'thead',
                    null,
                    h('tr', null, ['工具', '状态', '路径 / 版本', ''].map(function (x, i) {
                      return h('th', { key: 'h' + i }, x)
                    }))
                  ),
                  h(
                    'tbody',
                    null,
                    items.map(function (it) {
                      const target = targetOf(it)
                      return h(
                        'tr',
                        { key: it.key, title: it.hint || '' },
                        h('td', null, it.label || it.key),
                        h(
                          'td',
                          { style: { color: it.ok ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-error-primary)' } },
                          it.ok ? '✓ 就绪' : '✕ 缺失'
                        ),
                        h(
                          'td',
                          null,
                          h('code', { style: { fontSize: 11, wordBreak: 'break-all' } }, it.detail || ''),
                          it.ok
                            ? null
                            : h(
                                'div',
                                { className: 'ms-note', style: { margin: '2px 0 0', fontSize: 10 } },
                                it.hint || '见扩展 check_environment 指引'
                              )
                        ),
                        h(
                          'td',
                          { style: { whiteSpace: 'nowrap' } },
                          target
                            ? h(
                                'button',
                                {
                                  type: 'button',
                                  className: 'ms-btn',
                                  style: { marginTop: 0 },
                                  disabled: inst.status === 'running',
                                  onClick: function () {
                                    install(target)
                                  }
                                },
                                target === 'cmake' ? '安装 CMake+Ninja' : '安装 pyocd'
                              )
                            : null
                        )
                      )
                    })
                  )
                )
              ),
        inst.status === 'idle'
          ? null
          : h(
              'div',
              {
                className:
                  'ms-note' +
                  (inst.status === 'error' ? ' ms-pm-msg-bad' : '') +
                  (inst.status === 'done' ? ' ms-pm-msg-ok' : ''),
                style: { marginTop: 8, wordBreak: 'break-word' }
              },
              inst.msg
            )
      ),
      h(
        'div',
        { className: 'ms-modalfoot' },
        h(
          'button',
          { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: load, disabled: st.status === 'loading' },
          '重新检测'
        ),
        h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: props.onClose }, '关闭')
      )
    )
  )
}
// @part 11-project-manager.js — 由 build-client.mjs 拼接；改这里，不要手改 client.js
    function pmWalk(node, out) {
      if (!node) return out
      if (node.path) out.push(node)
      ;(node.list || []).forEach(function (x) {
        pmWalk(x, out)
      })
      return out
    }

    function ProjectManager(props) {
      const tabState = React.useState('project')
      const tab = tabState[0]
      const setTab = tabState[1]
      const rawState = React.useState(null)
      const raw = rawState[0]
      const setRaw = rawState[1]
      const formState = React.useState({})
      const form = formState[0]
      const setForm = formState[1]
      const advState = React.useState({ status: 'idle', rows: [], error: '' })
      const adv = advState[0]
      const setAdv = advState[1]
      const busyState = React.useState(false)
      const busy = busyState[0]
      const setBusy = busyState[1]
      const msgState = React.useState(null)
      const msg = msgState[0]
      const setMsg = msgState[1]

      const formOf = function (fields) {
        return {
          platform: fields.platform || 'MDK-ARM',
          minstack: fields.minstack || '0x200',
          minheap: fields.minheap || '0x100',
          default_firmware_location: fields.default_firmware_location !== false,
          custom_firmware_location: fields.custom_firmware_location || '',
          library_copy: fields.library_copy || 'all',
          codegenBackup: !(fields.codegen && fields.codegen.backup === false),
          codegenDeleteStale: Boolean(fields.codegen && fields.codegen.deleteStale)
        }
      }

      React.useEffect(
        function () {
          fetchJson(API + '/project/raw')
            .then(function (r) {
              if (!r || r.ok === false) throw new Error((r && r.error) || '读取工程失败')
              setRaw(r.fields)
              setForm(formOf(r.fields))
            })
            .catch(function (e) {
              setMsg({ kind: 'bad', text: String((e && e.message) || e) })
            })
        },
        []
      )

      // 每次进入高级设置都重新拉取
      React.useEffect(
        function () {
          if (tab === 'advanced') setAdv({ status: 'idle', rows: [], error: '' })
        },
        [tab]
      )

      React.useEffect(
        function () {
          if (tab !== 'advanced' || adv.status !== 'idle') return
          setAdv({ status: 'loading', rows: [], error: '' })
          fetchJson(API + '/peripherals')
            .then(function (r) {
              const groups = (r && r.groups) || []
              const names = []
              groups.forEach(function (g) {
                ;(g.peripherals || []).forEach(function (p) {
                  if (p.configured) names.push(p.name)
                })
              })
              return Promise.all(
                names.map(function (name) {
                  return fetchJson(API + '/peripheral_tree?name=' + encodeURIComponent(name))
                    .then(function (d) {
                      const nodes = pmWalk(d && d.node, [])
                      const pick = function (suffix) {
                        return nodes.find(function (n) {
                          return n.path === name + '.' + suffix
                        })
                      }
                      const fw = pick('firmware')
                      const gen = pick('generate_code')
                      const rank = pick('rank')
                      const fn = pick('function_name')
                      const noCall = pick('do_not_generate_function_call')
                      if (!fw && !gen) return null
                      return {
                        ip: name,
                        firmware: fw ? { value: fw.value, options: fw.options || [], writePath: fw.writePath } : null,
                        generate: gen ? { value: gen.value, writePath: gen.writePath } : null,
                        rank: rank ? { value: rank.value, writePath: rank.writePath } : null,
                        fn: fn ? { value: fn.value, writePath: fn.writePath } : null,
                        noCall: noCall ? { value: noCall.value, writePath: noCall.writePath } : null
                      }
                    })
                    .catch(function () {
                      return null
                    })
                })
              )
            })
            .then(function (rows) {
              setAdv({ status: 'ready', rows: rows.filter(Boolean), error: '' })
            })
            .catch(function (e) {
              setAdv({ status: 'error', rows: [], error: String((e && e.message) || e) })
            })
        },
        [tab, adv.status]
      )

      const save = function () {
        setBusy(true)
        setMsg(null)
        postJson(API + '/project/update', {
          fields: Object.assign({}, form, {
            codegen: {
              backup: form.codegenBackup !== false,
              deleteStale: form.codegenDeleteStale === true
            }
          })
        })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '保存失败')
            setRaw(r.fields)
            setMsg({ kind: 'ok', text: '已保存工程设置' })
            if (props.onSaved) props.onSaved()
          })
          .catch(function (e) {
            setMsg({ kind: 'bad', text: String((e && e.message) || e) })
          })
          .then(function () {
            setBusy(false)
          })
      }

      const writeAdv = function (row, field, value) {
        const node = row[field]
        if (!node || !node.writePath) return
        setBusy(true)
        postJson(API + '/peripheral', { path: node.writePath, value: value })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '写入失败')
            setAdv(function (prev) {
              return {
                status: prev.status,
                error: '',
                rows: prev.rows.map(function (x) {
                  if (x.ip !== row.ip) return x
                  const next = Object.assign({}, x)
                  next[field] = Object.assign({}, x[field], { value: value })
                  return next
                })
              }
            })
            setMsg({ kind: 'ok', text: row.ip + ' · ' + field + ' 已更新' })
            if (props.onSaved) props.onSaved()
          })
          .catch(function (e) {
            setMsg({ kind: 'bad', text: String((e && e.message) || e) })
          })
          .then(function () {
            setBusy(false)
          })
      }

      const field = function (label, control) {
        return h(
          'div',
          { className: 'ms-pm-field' },
          h('span', { className: 'ms-pm-label' }, label),
          control
        )
      }

      const ro = function (v) {
        return h('span', { className: 'ms-pm-ro' }, v == null || v === '' ? '—' : String(v))
      }

      const item = function (label, control, hint) {
        return h(
          'label',
          { className: 'ms-pm-item' },
          h('span', { className: 'ms-pm-item-label' }, label),
          control,
          hint ? h('span', { className: 'ms-pm-item-hint' }, hint) : null
        )
      }

      const tabBtn = function (key, label) {
        return h(
          'button',
          {
            type: 'button',
            className: 'ms-tab',
            'data-active': tab === key ? '1' : '0',
            onClick: function () {
              setTab(key)
            }
          },
          label
        )
      }

      let body = null
      if (tab === 'project') {
        const projectPath = props.file || (raw && raw.file) || ''
        body = h(
          'div',
          { className: 'ms-pm-proj' },
          h(
            'div',
            { className: 'ms-pm-hero' },
            h('div', { className: 'ms-pm-hero-icon' }, '◈'),
            h(
              'div',
              { className: 'ms-pm-hero-main' },
              h('div', { className: 'ms-pm-hero-name' }, (raw && raw.name) || '未命名工程'),
              h('div', { className: 'ms-pm-hero-path', title: projectPath }, projectPath || '—')
            ),
            h(
              'div',
              { className: 'ms-pm-hero-chips' },
              h('span', { className: 'ms-pm-tag' }, (raw && raw.chip) || '—'),
              h('span', { className: 'ms-pm-tag' }, 'SDK ' + ((raw && raw.firmversion) || '—'))
            )
          ),
          h(
            'div',
            { className: 'ms-pm-card' },
            h('div', { className: 'ms-pm-card-head' }, '工程设置'),
            h(
              'div',
              { className: 'ms-pm-grid' },
              item(
                '开发平台',
                h(
                  'select',
                  {
                    className: 'ms-input',
                    value: form.platform || 'MDK-ARM',
                    onChange: function (e) {
                      setForm(Object.assign({}, form, { platform: e.target.value }))
                    }
                  },
                  ['MDK-ARM', 'CMake', 'IAR', 'EIDE'].map(function (p) {
                    return h('option', { key: p, value: p }, p)
                  })
                ),
                '保存后需重新「生成」工程'
              ),
              item('芯片', ro(raw && raw.chip)),
              item('工程名', ro(raw && raw.name)),
              item('SDK 版本', ro(raw && raw.firmversion))
            )
          ),
          h(
            'div',
            { className: 'ms-pm-card' },
            h('div', { className: 'ms-pm-card-head' }, '链接配置'),
            h(
              'div',
              { className: 'ms-pm-grid' },
              item(
                'Stack Size',
                h('input', {
                  className: 'ms-input',
                  value: form.minstack || '',
                  placeholder: '0x200',
                  onChange: function (e) {
                    setForm(Object.assign({}, form, { minstack: e.target.value }))
                  }
                }),
                '最小栈大小（十六进制）'
              ),
              item(
                'Heap Size',
                h('input', {
                  className: 'ms-input',
                  value: form.minheap || '',
                  placeholder: '0x100',
                  onChange: function (e) {
                    setForm(Object.assign({}, form, { minheap: e.target.value }))
                  }
                }),
                '最小堆大小（十六进制）'
              )
            )
          ),
          h(
            'div',
            { className: 'ms-pm-card' },
            h('div', { className: 'ms-pm-card-head' }, '固件包'),
            h(
              'label',
              { className: 'ms-pm-check' },
              h('input', {
                type: 'checkbox',
                checked: form.default_firmware_location !== false,
                onChange: function (e) {
                  setForm(Object.assign({}, form, { default_firmware_location: e.target.checked }))
                }
              }),
              '使用默认固件路径',
              h('span', { className: 'ms-pm-item-hint' }, '取消后可指定 SDK/固件包目录')
            ),
            h(
              'div',
              { className: 'ms-pm-card-body' },
              item(
                '自定义固件路径',
                h('input', {
                  className: 'ms-input',
                  value: form.custom_firmware_location || '',
                  disabled: form.default_firmware_location !== false,
                  placeholder: '例如 C:/SDK/PY32F420',
                  onChange: function (e) {
                    setForm(Object.assign({}, form, { custom_firmware_location: e.target.value }))
                  }
                })
              )
            )
          )
        )
      } else if (tab === 'generator') {
        const pkgOpts = [
          ['all', '全部'],
          ['required', '仅需要的'],
          ['reference', '引用路径']
        ]
        body = h(
          'div',
          { className: 'ms-pm-genset' },
          h('div', { className: 'ms-pm-gen-title' }, '生成文件'),
          h(
            'div',
            { className: 'ms-pm-gen-card' },
            h(
              'label',
              { className: 'ms-pm-gen-row' },
              h('input', {
                type: 'checkbox',
                checked: form.codegenBackup !== false,
                onChange: function (e) {
                  setForm(Object.assign({}, form, { codegenBackup: e.target.checked }))
                }
              }),
              h(
                'div',
                { className: 'ms-pm-gen-main' },
                h('div', { className: 'ms-pm-gen-label' }, '重新生成时备份已生成文件'),
                h('div', { className: 'ms-pm-gen-desc' }, '重新生成前，把被覆盖的 .h/.c 备份到 .mcustudio/regen-backup/<时间戳>/')
              )
            ),
            h(
              'label',
              { className: 'ms-pm-gen-row' },
              h('input', {
                type: 'checkbox',
                checked: form.codegenDeleteStale === true,
                onChange: function (e) {
                  setForm(Object.assign({}, form, { codegenDeleteStale: e.target.checked }))
                }
              }),
              h(
                'div',
                { className: 'ms-pm-gen-main' },
                h('div', { className: 'ms-pm-gen-label' }, '不再重新生成的旧文件自动删除'),
                h('div', { className: 'ms-pm-gen-desc' }, '删除上次生成、本次未生成且未被手改的文件（由生成器执行）')
              )
            ),
            h(
              'div',
              { className: 'ms-pm-gen-row' },
              h(
                'div',
                { className: 'ms-pm-gen-main' },
                h(
                  'div',
                  { className: 'ms-pm-gen-label' },
                  '保留 USER CODE',
                  h('span', { className: 'ms-pm-gen-badge ms-pm-gen-badge-ok' }, '始终开启')
                ),
                h('div', { className: 'ms-pm-gen-desc' }, 'USER CODE 区域内的手改在重新生成时保留')
              )
            )
          ),
          h('div', { className: 'ms-pm-gen-title' }, 'MCU 包'),
          h(
            'div',
            { className: 'ms-pm-gen-card' },
            h(
              'div',
              { className: 'ms-pm-gen-pkgrow' },
              h('span', { className: 'ms-pm-gen-pkglabel' }, '复制库到工程目录'),
              pkgOpts.map(function (row) {
                return h(
                  'label',
                  { key: row[0], className: 'ms-pm-gen-radio' },
                  h('input', {
                    type: 'radio',
                    name: 'library_copy',
                    checked: (form.library_copy || 'all') === row[0],
                    onChange: function () {
                      setForm(Object.assign({}, form, { library_copy: row[0] }))
                    }
                  }),
                  h('span', null, row[1])
                )
              })
            )
          )
        )
      } else {
        const rows = adv.rows || []
        body = h(
          'div',
          { className: 'ms-pm-proj' },
          h('div', { className: 'ms-pm-card', style: { padding: '12px 14px' } },
          h('div', { className: 'ms-pm-card-head', style: { marginBottom: 4 } }, '驱动选择 / 生成函数调用'),
          h('div', { className: 'ms-pm-item-hint', style: { marginBottom: 8 } }, '修改立即写入工程；下次生成工程时生效'),
          adv.status === 'loading'
            ? h('div', { className: 'ms-pm-note' }, '读取外设配置…')
            : adv.status === 'error'
              ? h('div', { className: 'ms-pm-note' }, '读取失败：' + adv.error)
              : rows.length === 0
                ? h('div', { className: 'ms-pm-note' }, '还没有已启用的外设；先在左侧外设树里启用外设')
                : h(
                    'table',
                    { className: 'ms-pm-table ms-pm-table2' },
                    h(
                      'thead',
                      null,
                      h(
                        'tr',
                        null,
                        ['外设', '驱动', '生成代码', '顺序', '函数名', '不生成调用'].map(function (x) {
                          return h('th', { key: x }, x)
                        })
                      )
                    ),
                    h(
                      'tbody',
                      null,
                      rows.map(function (row) {
                        return h(
                          'tr',
                          { key: row.ip },
                          h('td', null, h('code', null, row.ip)),
                          h(
                            'td',
                            null,
                            row.firmware
                              ? h(
                                  'select',
                                  {
                                    className: 'ms-input',
                                    value: row.firmware.value,
                                    onChange: function (e) {
                                      writeAdv(row, 'firmware', e.target.value)
                                    }
                                  },
                                  (row.firmware.options || []).map(function (o) {
                                    return h('option', { key: o.value, value: o.value }, o.label)
                                  })
                                )
                              : '—'
                          ),
                          h(
                            'td',
                            null,
                            row.generate
                              ? h('input', {
                                  type: 'checkbox',
                                  checked: row.generate.value === true,
                                  onChange: function (e) {
                                    writeAdv(row, 'generate', e.target.checked)
                                  }
                                })
                              : '—'
                          ),
                          h(
                            'td',
                            null,
                            row.rank
                              ? h('input', {
                                  className: 'ms-input',
                                  type: 'number',
                                  value: row.rank.value == null ? 0 : row.rank.value,
                                  style: { width: 70 },
                                  onChange: function (e) {
                                    writeAdv(row, 'rank', Number(e.target.value))
                                  }
                                })
                              : '—'
                          ),
                          h(
                            'td',
                            null,
                            row.fn
                              ? h('input', {
                                  className: 'ms-input',
                                  value: row.fn.value || '',
                                  onChange: function (e) {
                                    writeAdv(row, 'fn', e.target.value)
                                  }
                                })
                              : '—'
                          ),
                          h(
                            'td',
                            null,
                            row.noCall
                              ? h('input', {
                                  type: 'checkbox',
                                  checked: row.noCall.value === true,
                                  onChange: function (e) {
                                    writeAdv(row, 'noCall', e.target.checked)
                                  }
                                })
                              : '—'
                          )
                        )
                      })
                    )
                  )
          )
        )
      }

      return h(
        'div',
        { className: 'ms-modal' },
        h(
          'div',
          { className: 'ms-modalcard ms-modalcard-xl', style: { display: 'flex', flexDirection: 'column' } },
          h(
            'div',
            { className: 'ms-open-head' },
            h('div', { className: 'ms-modaltitle' }, '工程管理'),
            h(
              'button',
              {
                type: 'button',
                className: 'ms-open-x',
                title: '关闭',
                onClick: function () {
                  if (props.onClose) props.onClose()
                }
              },
              '×'
            )
          ),
          h('div', { className: 'ms-pm-tabs' }, tabBtn('project', '工程'), tabBtn('generator', '代码生成'), tabBtn('advanced', '高级设置')),
          h('div', { className: 'ms-pm-body' }, body),
          msg ? h('div', { className: 'ms-pm-msg ' + (msg.kind === 'bad' ? 'ms-pm-msg-bad' : 'ms-pm-msg-ok') }, msg.text) : null,
          h(
            'div',
            { className: 'ms-modalfoot' },
            h(
              'button',
              {
                type: 'button',
                className: 'ms-btn',
                style: { marginTop: 0 },
                disabled: busy || tab === 'advanced',
                onClick: save
              },
              '保存'
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'ms-btn',
                style: { marginTop: 0 },
                onClick: function () {
                  if (props.onClose) props.onClose()
                }
              },
              '关闭'
            )
          )
        )
      )
    }

// @part 12-panel.js — 由 build-client.mjs 拼接；改这里，不要手改 client.js
    let PANEL_VIEW_CACHE = null

    /**
     * 桥未配置时的引导页：填路径即可用（Host 写完 bridge.config.json 会热重载桥，不用重启 DSH）。
     * 出现在"第一次安装插件"或换机器后 bridge.config.json 为空的情况。
     */
    function SetupPage(props) {
      const setup = props.setup || {}
      const [bridgeModule, setBridgeModule] = React.useState(setup.bridgeModule || '')
      const [extensionRoot, setExtensionRoot] = React.useState(setup.extensionRoot || '')
      const [pointerPath, setPointerPath] = React.useState(setup.pointerPath || '')
      const hints = setup.hints || {}
      return h(
        'div',
        { className: 'mcustudio-gui' },
        h(
          'div',
          { className: 'ms-closed' },
          h('h2', { className: 'ms-closed-title' }, 'McuStudio 桥未配置'),
          h('p', { className: 'ms-note' }, '填好下面两项即可启用（保存后会立即热加载，不需要重启 DSH）。'),
          h(
            'div',
            { className: 'ms-form' },
            h('label', null, 'bridgeModule'),
            h('input', {
              className: 'ms-input',
              value: bridgeModule,
              placeholder: hints.bridgeModule || '…/mcustudio-vscode/dist/mcstudio-bridge.cjs',
              onChange: function (e) { setBridgeModule(e.target.value) },
            }),
            h('label', null, 'extensionRoot'),
            h('input', {
              className: 'ms-input',
              value: extensionRoot,
              placeholder: hints.extensionRoot || '扩展根目录（可选，填了可自动推导 bridge）',
              onChange: function (e) { setExtensionRoot(e.target.value) },
            }),
            h('label', null, 'pointerPath'),
            h('input', {
              className: 'ms-input',
              value: pointerPath,
              placeholder: hints.pointerPath || '…/工程.mcustudio（可选）',
              onChange: function (e) { setPointerPath(e.target.value) },
            }),
          ),
          setup.error ? h('p', { className: 'ms-note', style: { color: '#e07474' } }, setup.error) : null,
          h(
            'div',
            { className: 'ms-closed-actions' },
            h(
              'button',
              {
                type: 'button',
                className: 'ms-btn',
                style: { marginTop: 0 },
                disabled: props.saving,
                onClick: function () {
                  props.onSave({ bridgeModule: bridgeModule, extensionRoot: extensionRoot, pointerPath: pointerPath })
                },
              },
              props.saving ? '保存中…' : '保存并启用',
            ),
          ),
          setup.configFile
            ? h('p', { className: 'ms-note', style: { marginTop: 10 } }, '配置文件：' + setup.configFile)
            : null,
        ),
      )
    }

    function McuPanel(props) {
      const viewState = React.useState(PANEL_VIEW_CACHE || { status: 'loading', error: '', data: null })
      const view = viewState[0]
      const setView = viewState[1]
      // 桥配置状态：未配置时整页换成引导页（不给用户看一串"桥未配置"报错）
      const setupState = React.useState(null)
      const setup = setupState[0]
      const setSetup = setupState[1]
      const setupSavingState = React.useState(false)
      const setupSaving = setupSavingState[0]
      const setSetupSaving = setupSavingState[1]
      React.useEffect(function () {
        let alive = true
        fetchJson(API + '/setup')
          .then(function (data) { if (alive) setSetup(data || { configured: false }) })
          .catch(function (e) { if (alive) setSetup({ configured: false, error: String((e && e.message) || e) }) })
        return function () { alive = false }
      }, [])
      const saveSetup = function (values) {
        setSetupSaving(true)
        postJson(API + '/setup', values)
          .then(function (data) {
            setSetup(data || { configured: true })
            if (data && data.configured) load()
          })
          .catch(function (e) {
            setSetup(function (prev) { return Object.assign({}, prev, { error: String((e && e.message) || e) }) })
          })
          .then(function () { setSetupSaving(false) })
      }
      const noticeState = React.useState(null)
      const notice = noticeState[0]
      const setNotice = noticeState[1]
      const healState = React.useState(null)
      const healInfo = healState[0]
      const setHealInfo = healState[1]
      const healTick = React.useState(0)
      const healSecs = healTick[0]
      const setHealTick = healTick[1]
      React.useEffect(function () {
        const onHeal = function (e) {
          const d = (e && e.detail) || null
          if (!d || !d.active) { setHealInfo(null); setHealTick(0); return }
          setHealInfo({ vendor: d.vendor, startedAt: d.startedAt || Date.now() })
          setHealTick(0)
        }
        window.addEventListener('mcustudio-template-heal', onHeal)
        return function () { window.removeEventListener('mcustudio-template-heal', onHeal) }
      }, [])
      React.useEffect(function () {
        if (!healInfo) return undefined
        const timer = setInterval(function () {
          setHealTick(Math.max(0, Math.round((Date.now() - healInfo.startedAt) / 1000)))
        }, 500)
        return function () { clearInterval(timer) }
      }, [healInfo])
      const busyState = React.useState(false)
      // 当前 DSH 工作区（slot 标准 prop）。hook 必须在顶层无条件调用：
      // 之前包在 useMemo 回调里调用 → React #311 "Hooks called conditionally"。
      const wsSnap = typeof props.useWorkspaces === 'function' ? props.useWorkspaces(function (s) { return s }) : null
      const wsDir = React.useMemo(
        function () {
          try {
            if (!wsSnap || typeof wsSnap !== 'object') return ''
            const list = wsSnap.workspaces || wsSnap.list || wsSnap.items || []
            const activeId = wsSnap.activeWorkspaceId || wsSnap.activeId || wsSnap.currentId || wsSnap.current
            const pathOf = function (w) {
              return w && (w.path || w.dir || w.cwd)
            }
            if (activeId && Array.isArray(list)) {
              const hit = list.find(function (w) {
                return w && (w.workspaceId === activeId || w.id === activeId)
              })
              if (pathOf(hit)) return String(pathOf(hit))
            }
            if (wsSnap.path) return String(wsSnap.path)
            if (Array.isArray(list) && list.length === 1 && pathOf(list[0])) return String(pathOf(list[0]))
            return ''
          } catch (e) {
            return ''
          }
        },
        [wsSnap]
      )

      const authState = React.useState({ ready: false, user: '' })
      const auth = authState[0]
      const setAuth = authState[1]
      const authOpenState = React.useState(false)
      const authOpen = authOpenState[0]
      const setAuthOpen = authOpenState[1]
      React.useEffect(function () {
        fetchJson(API + '/auth/status')
          .then(function (r) {
            setAuth({ ready: true, user: r && r.loggedIn ? String(r.user || '') : '' })
          })
          .catch(function () {
            setAuth({ ready: true, user: '' })
          })
      }, [])
      const sdkVerState = React.useState(null)
      const sdkVer = sdkVerState[0]
      const setSdkVer = sdkVerState[1]
      const tplState = React.useState(null)
      const tpl = tplState[0]
      const setTpl = tplState[1]
      const pmOpenState = React.useState(false)
      const pmOpen = pmOpenState[0]
      const setPmOpen = pmOpenState[1]
      const envOpenState = React.useState(false)
      const envOpen = envOpenState[0]
      const setEnvOpen = envOpenState[1]
      // 顶栏「更多」菜单：环境检查 / 工程管理 / 模板更新 / 关闭工程
      const barMoreState = React.useState(false)
      const barMoreOpen = barMoreState[0]
      const setBarMoreOpen = barMoreState[1]
      // 点空白处收起「更多」菜单
      React.useEffect(
        function () {
          if (!barMoreOpen) return undefined
          const onDown = function (ev) {
            const inside = ev.target && ev.target.closest ? ev.target.closest('.ms-more') : null
            if (!inside) setBarMoreOpen(false)
          }
          document.addEventListener('pointerdown', onDown, true)
          return function () {
            document.removeEventListener('pointerdown', onDown, true)
          }
        },
        [barMoreOpen]
      )
      const logState = React.useState(function () {
        return readLogEntries()
      })
      const logEntries = logState[0]
      const setLogEntries = logState[1]
      const buildJobRef = React.useRef(null)
      const flashPickBusyState = React.useState(false)
      const flashPickBusy = flashPickBusyState[0]
      const setFlashPickBusy = flashPickBusyState[1]
      const buildOpenState = React.useState(function () {
        return readLogOpen()
      })
      const buildOpen = buildOpenState[0]
      const setBuildOpen = buildOpenState[1]
      React.useEffect(function () {
        writeLogEntries(logEntries)
      }, [logEntries])
      React.useEffect(function () {
        writeLogOpen(buildOpen)
      }, [buildOpen])

      /** 追加一条日志（跨动作累积，最多保留 100 条） */
      const startLogEntry = function (op) {
        const id = String(op) + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6)
        const entry = {
          id: id,
          op: op,
          at: Date.now(),
          ok: null,
          running: true,
          summary: '进行中…',
          error: '',
          hint: '',
          errors: [],
          warnings: [],
          lines: []
        }
        setLogEntries(function (prev) {
          return prev.concat([entry]).slice(-100)
        })
        return id
      }
      const patchLogEntry = function (id, patch) {
        setLogEntries(function (prev) {
          return prev.map(function (e) {
            if (e.id !== id) return e
            return Object.assign({}, e, typeof patch === 'function' ? patch(e) : patch)
          })
        })
      }
      const finishLogEntry = function (id, r) {
        const data = (r && r.data) || {}
        const ok = !(r && r.ok === false)
        patchLogEntry(id, {
          ok: ok,
          running: false,
          summary: (r && r.summary) || '',
          error: (r && r.error) || '',
          hint: (r && r.hint) || '',
          errors: (data.errorLines || []).slice(0, 60),
          warnings: (data.warningLines || []).slice(0, 60)
        })
        if (!ok) setBuildOpen(true)
      }
      /** 记录一次同步交付动作（生成/烧录/调试等） */
      const recordLog = function (op, r) {
        const id = startLogEntry(op)
        finishLogEntry(id, r)
        return id
      }
      const newOpenState = React.useState(false)
      const newOpen = newOpenState[0]
      const setNewOpen = newOpenState[1]
      const hwState = React.useState(null)
      const hw = hwState[0]
      const setHw = hwState[1]
      const debugOnState = React.useState(false)
      const debugOn = debugOnState[0]
      const setDebugOn = debugOnState[1]
      const busy = busyState[0]
      const setBusy = busyState[1]
      const selState = React.useState('')
      const sel = selState[0]
      const setSel = selState[1]
      const companionState = React.useState(function () {
        try {
          const v = localStorage.getItem('mcustudio.companion.mode')
          return ['', 'pins', 'clock'].includes(v) ? v : 'pins'
        } catch {
          return 'pins'
        }
      })
      const healthState = React.useState(null)
      const health = healthState[0]
      const setHealth = healthState[1]
      React.useEffect(function () {
        postJson(API + '/health', {})
          .then(function (r) {
            if (r && typeof r.ok === 'boolean') setHealth(r)
          })
          .catch(function () {})
      }, [])
      const companion = companionState[0]
      const setCompanion = companionState[1]
      const companionWState = React.useState(function () {
        try {
          const v = Number(localStorage.getItem('mcustudio.companion.width'))
          return Number.isFinite(v) && v >= 240 ? v : 0
        } catch {
          return 0
        }
      })
      const companionW = companionWState[0]
      const setCompanionW = companionWState[1]
      // 外设树宽度：可拖拽，记住到 localStorage
      const treeWState = React.useState(function () {
        try {
          const v = Number(localStorage.getItem('mcustudio.tree.width'))
          return Number.isFinite(v) && v >= 160 ? v : 0
        } catch {
          return 0
        }
      })
      const treeW = treeWState[0]
      const setTreeW = treeWState[1]
      const treeWRef = React.useRef(treeW)
      treeWRef.current = treeW
      React.useEffect(
        function () {
          try {
            localStorage.setItem('mcustudio.companion.mode', companion)
            if (companionW >= 240) localStorage.setItem('mcustudio.companion.width', String(Math.round(companionW)))
          } catch {
            /* ignore */
          }
        },
        [companion, companionW]
      )
      const queryState = React.useState('')
      const query = queryState[0]
      const setQuery = queryState[1]
      const reloadState = React.useState(0)
      const reloadToken = reloadState[0]
      const setReloadToken = reloadState[1]
      const mainRef = React.useRef(null)
      // 对话/外部工具改工程文件后自动同步：轮询 mtime，变了就静默刷新
      const lastMtimeRef = React.useRef(0)

      const loadProjectData = React.useCallback(function (quiet) {
        return Promise.all([
          fetchJson(API + '/project'),
          fetchJson(API + '/peripherals'),
          fetchJson(API + '/enabled_map').catch(function () {
            return null
          }),
          fetchJson(API + '/pins'),
          fetchJson(API + '/clock'),
          fetchJson(API + '/pin_matrix').catch(function () {
            return null
          })
        ])
          .then(function (out) {
            const pins = out[3]
            const used = (pins.pins || []).map(function (p) {
              return p.pin
            })
            return Promise.all(
              used.map(function (pin) {
                return fetchJson(API + '/pin_options?pin=' + encodeURIComponent(pin))
                  .then(function (o) {
                    return [pin, o]
                  })
                  .catch(function () {
                    return [pin, null]
                  })
              })
            ).then(function (pairs) {
              const map = {}
              pairs.forEach(function (pair) {
                if (pair[1]) map[pair[0]] = pair[1]
              })
              const nextView = {
                status: 'ready',
                error: '',
                data: {
                  project: out[0],
                  peripherals: out[1],
                  enabledMap: out[2] && out[2].enabled ? out[2].enabled : {},
                  pins: out[3],
                  clock: out[4],
                  matrix: out[5],
                  pinOptions: map
                }
              }
              setView(nextView)
              PANEL_VIEW_CACHE = nextView
              fetchJson(API + '/project/state')
                .then(function (st) {
                  if (st && typeof st.mtimeMs === 'number') lastMtimeRef.current = st.mtimeMs
                })
                .catch(function () {})
            })
          })
          .catch(function (e) {
            if (quiet) {
              setNotice({ kind: 'bad', text: '刷新失败：' + String((e && e.message) || e) })
            } else {
              setView({ status: 'error', error: String((e && e.message) || e), data: null })
            }
          })
      }, [])

      const load = React.useCallback(
        function (quiet) {
          if (!quiet) setView({ status: 'loading', error: '', data: null })
          fetchJson(API + '/project/state')
            .then(function (st) {
              if (!st || !st.exists) {
                setView({ status: 'closed', error: '', data: null })
                return null
              }
              return loadProjectData(quiet)
            })
            .catch(function (e) {
              if (quiet) {
                setNotice({ kind: 'bad', text: '刷新失败：' + String((e && e.message) || e) })
              } else {
                setView({ status: 'error', error: String((e && e.message) || e), data: null })
              }
            })
        },
        [loadProjectData]
      )

      const openDlgState = React.useState(false)
      const openDlg = openDlgState[0]
      const setOpenDlg = openDlgState[1]
      const openPathState = React.useState('')
      const openPath = openPathState[0]
      const setOpenPath = openPathState[1]
      const recentState = React.useState([])
      const recent = recentState[0]
      const setRecent = recentState[1]
      const browseState = React.useState({ open: false, dir: '', parent: '', dirs: [], files: [], err: '', home: '', found: [] })
      const browseAddrState = React.useState('')
      const browseAddr = browseAddrState[0]
      const setBrowseAddr = browseAddrState[1]
      const browse = browseState[0]
      const setBrowse = browseState[1]
      const dirOf = function (p) {
        const s = String(p || '')
        const i = Math.max(s.lastIndexOf('\\'), s.lastIndexOf('/'))
        return i > 0 ? s.slice(0, i) : s
      }
      const listDir = function (dir) {
        return postJson(API + '/fs/list', { dir: dir })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '无法读取目录')
            setBrowse({ open: true, dir: r.dir, parent: r.parent, dirs: r.dirs || [], files: r.files || [], err: '', home: r.home || '', found: [] })
            setBrowseAddr(r.dir)
          })
          .catch(function (e) {
            setBrowse(function (prev) {
              return Object.assign({}, prev, { open: true, err: String((e && e.message) || e) })
            })
          })
      }
      const pickProjectFile = function () {
        setOpenErr('')
        postJson(API + '/fs/pick_file', {})
          .then(function (r) {
            if (r && r.ok && r.file) {
              setOpenPath(r.file)
              doOpen(r.file)
              return
            }
            if (r && r.reason === 'unavailable') {
              openBrowse()
              return
            }
            if (r && r.reason === 'bad_type') {
              setOpenErr(r.error || '请选择 .mcustudio 文件')
            }
          })
          .catch(function (e) {
            setOpenErr(String((e && e.message) || e))
          })
      }
      const pickSystemDir = function () {
        setOpenErr('')
        postJson(API + '/fs/pick_dir', {})
          .then(function (r) {
            if (r && r.ok && r.dir) {
              listDir(r.dir)
              findInDir(r.dir)
              return
            }
            if (r && r.reason === 'unavailable') {
              setOpenErr('当前环境没有系统目录选择器，请用下方浏览列表')
            }
          })
          .catch(function (e) {
            setOpenErr(String((e && e.message) || e))
          })
      }
      const findInDir = function (dir) {
        postJson(API + '/fs/find', { dir: dir })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '查找失败')
            setBrowse(function (prev) {
              return Object.assign({}, prev, { found: r.rows || [], err: '' })
            })
          })
          .catch(function (e) {
            setBrowse(function (prev) {
              return Object.assign({}, prev, { err: String((e && e.message) || e) })
            })
          })
      }
      const openBrowse = function () {
        const start = openPath ? dirOf(openPath) : wsDir || ''
        listDir(start)
      }
      const openErrState = React.useState('')
      const openErr = openErrState[0]
      const setOpenErr = openErrState[1]

      const doOpen = React.useCallback(function (file) {
        const target = String(file || '').trim()
        if (!target) {
          setOpenErr('请填写 .mcustudio 文件路径')
          return
        }
        postJson(API + '/project/open', { file: target })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '打开失败')
            setOpenDlg(false)
            setOpenErr('')
            setNotice({ kind: 'ok', text: '已打开 ' + target })
            load()
          })
          .catch(function (e) {
            setOpenErr(String((e && e.message) || e))
          })
      }, [load])

      const doClose = function () {
        postJson(API + '/project/close', {})
          .then(function () {
            PANEL_VIEW_CACHE = null
            setView({ status: 'closed', error: '', data: null })
            setNotice({ kind: 'ok', text: '工程已关闭' })
          })
          .catch(function (e) {
            setNotice({ kind: 'bad', text: String((e && e.message) || e) })
          })
      }

      const openVscode = function () {
        postJson(API + '/project/open_vscode', {})
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '打开失败')
            setNotice({ kind: 'ok', text: r.summary || '已在 VS Code 打开工程' })
          })
          .catch(function (e) {
            setNotice({ kind: 'bad', text: '打开 VS Code 失败：' + String((e && e.message) || e) })
          })
      }

      const showOpenDlg = function () {
        setOpenDlg(true)
        setOpenErr('')
        fetchJson(API + '/project/state')
          .then(function (st) {
            if (st && st.file) {
              setOpenPath(st.file)
            } else if (st && Array.isArray(st.recent) && st.recent.length) {
              setOpenPath(st.recent[0])
            }
            setRecent((st && st.recent) || [])
          })
          .catch(function () {
            setRecent([])
          })
      }

      React.useEffect(function () {
        // 切换标签页回来时先用缓存立即渲染，再后台静默刷新
        load(Boolean(PANEL_VIEW_CACHE))
      }, [load])

      const updateTemplate = function () {
        if (view.status !== 'ready' || !view.data.project || !view.data.project.project || !view.data.project.project.vendor) return
        const vendor = view.data.project.project.vendor
        setTpl({ state: 'updating', vendor })
        setNotice({ kind: 'busy', text: '正在下载并更新 ' + vendor + ' 模板…' })
        postJson(API + '/template/update', { vendor: vendor })
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && r.error) || '更新失败')
            setNotice({
              kind: 'ok',
              text: '模板已更新（md5 ' + String(r.md5 || '').slice(0, 8) + '）。关闭并重新打开工程后生效。'
            })
            return postJson(API + '/template/status', { vendor: vendor })
          })
          .then(function (s) {
            if (s && s.ok) {
              setTpl({
                state: s.updateAvailable ? 'update' : 'ok',
                localMd5: s.localMd5,
                remoteMd5: s.remoteMd5,
                vendor: vendor
              })
            } else {
              setTpl({ state: 'ok', vendor: vendor })
            }
          })
          .catch(function (e) {
            setNotice({ kind: 'bad', text: String((e && e.message) || e) })
            setTpl({ state: 'update', vendor: vendor })
          })
      }

      // 对话/外部工具修改工程文件 → 静默刷新（2s 轮询 mtime）
      React.useEffect(
        function () {
          if (view.status !== 'ready') return undefined
          const timer = setInterval(function () {
            if (busy) return
            fetchJson(API + '/project/state')
              .then(function (st) {
                if (!st || !st.exists || typeof st.mtimeMs !== 'number') return
                if (!lastMtimeRef.current) {
                  lastMtimeRef.current = st.mtimeMs
                  return
                }
                if (st.mtimeMs !== lastMtimeRef.current) {
                  lastMtimeRef.current = st.mtimeMs
                  setNotice({ kind: 'ok', text: '已同步对话/外部修改，面板已刷新' })
                  load(true)
                  // 配置面板按 reloadToken 重新拉树，不 bump 会一直显示旧值
                  setReloadToken(function (n) {
                    return n + 1
                  })
                }
              })
              .catch(function () {})
          }, 2000)
          return function () {
            clearInterval(timer)
          }
        },
        [view.status, busy, load]
      )

      // 工程就绪后检查 SDK 版本
      React.useEffect(
        function () {
          if (view.status !== 'ready' || !view.data.project || !view.data.project.project || !view.data.project.project.serial) {
            setSdkVer(null)
            return
          }
          const pj = view.data.project.project
          setSdkVer({ state: 'checking', version: pj.firmversion || '' })
          postJson(API + '/sdk/status', {
            vendor: pj.vendor,
            serial: pj.serial,
            firmversion: pj.firmversion || ''
          })
            .then(function (r) {
              if (!r || r.ok === false) {
                setSdkVer({ state: 'error', error: (r && r.error) || '检查失败', version: pj.firmversion || '' })
                return
              }
              setSdkVer({
                state: r.updateAvailable ? 'update' : 'ok',
                version: r.firmversion || pj.firmversion || '',
                localMd5: r.localMd5,
                remoteMd5: r.remoteMd5,
                note: r.note || ''
              })
            })
            .catch(function (e) {
              setSdkVer({ state: 'error', error: String((e && e.message) || e), version: pj.firmversion || '' })
            })
        },
        [view.status, view.data && view.data.project && view.data.project.project ? view.data.project.project.serial + '|' + view.data.project.project.firmversion : '']
      )

      // 工程就绪后检查芯片模板是否有更新
      React.useEffect(
        function () {
          // 模板更新检测保持「隐形」：只做后台探测，不占用顶栏
          if (view.status !== 'ready' || !view.data.project || !view.data.project.project || !view.data.project.project.vendor) {
            setTpl(null)
            return
          }
          setTpl({ state: 'checking' })
          postJson(API + '/template/status', { vendor: view.data.project.project.vendor })
            .then(function (r) {
              if (!r || r.ok === false) {
                setTpl({ state: 'error', error: (r && r.error) || '检查失败' })
                return
              }
              setTpl({
                state: r.updateAvailable ? 'update' : 'ok',
                localMd5: r.localMd5,
                remoteMd5: r.remoteMd5,
                note: r.note || '',
                vendor: r.vendor
              })
            })
            .catch(function (e) {
              setTpl({ state: 'error', error: String((e && e.message) || e) })
            })
        },
        [view.status, view.data && view.data.project && view.data.project.project ? view.data.project.project.vendor : '']
      )

      // 关闭态：若知道工作区目录，尝试自动关联/发现工程
      React.useEffect(
        function () {
          if (!wsDir || view.status !== 'closed') return
          postJson(API + '/project/auto', { dir: wsDir })
            .then(function (r) {
              if (r && r.file) {
                setNotice({ kind: 'ok', text: '按工作区打开：' + r.file })
                load()
              } else if (r && Array.isArray(r.candidates) && r.candidates.length > 1) {
                setRecent(r.candidates)
                setOpenDlg(true)
              }
            })
            .catch(function () {})
        },
        [wsDir, view.status]
      )

      // 默认选中：第一个已配置的外设，否则 Communication 组第一个
      React.useEffect(
        function () {
          if (view.status !== 'ready' || sel) return
          const groups = (view.data.peripherals && view.data.peripherals.groups) || []
          let pick = ''
          groups.forEach(function (g) {
            g.peripherals.forEach(function (p) {
              if (!pick && p.configured) pick = p.name
            })
          })
          if (!pick) {
            const comm = groups.filter(function (g) {
              return g.label === 'Communication'
            })[0]
            pick = comm && comm.peripherals[0] ? comm.peripherals[0].name : groups[0] && groups[0].peripherals[0] ? groups[0].peripherals[0].name : ''
          }
          if (pick) setSel(pick)
        },
        [view, sel]
      )

      const onWrite = React.useCallback(
        function (path, body, okText) {
          setBusy(true)
          setNotice({ kind: 'busy', text: '写入中：' + okText })
          postJson(path, body)
            .then(function (r) {
              if (r && r.ok === false) {
                setNotice({ kind: 'bad', text: (r.error || '写入失败') + (r.hint ? '：' + r.hint : '') })
              } else {
                setNotice({ kind: 'ok', text: '已写入：' + okText })
                setReloadToken(function (n) {
                  return n + 1
                })
                load(true)
              }
            })
            .catch(function (e) {
              setNotice({ kind: 'bad', text: String((e && e.message) || e) })
            })
            .then(function () {
              setBusy(false)
            })
        },
        [load]
      )

      // 外设使能开关（POST /enable；成功后刷树 + 刷全局数据）
      const onEnable = React.useCallback(
        function (periph, enable) {
          setBusy(true)
          setNotice({ kind: 'busy', text: (enable ? '启用 ' : '关闭 ') + periph + '…' })
          postJson(API + '/enable', { peripheral: periph, enable: enable })
            .then(function (r) {
              if (r && r.ok === false) {
                setNotice({ kind: 'bad', text: r.error || '切换失败' })
              } else {
                setNotice({ kind: 'ok', text: (r.already ? '未变化：' : '已写入：') + periph + (enable ? ' 已启用' : ' 已关闭') })
                setReloadToken(function (n) {
                  return n + 1
                })
                load(true)
              }
            })
            .catch(function (e) {
              setNotice({ kind: 'bad', text: String((e && e.message) || e) })
            })
            .then(function () {
              setBusy(false)
            })
        },
        [load]
      )

      /** 编译走异步 job：实时进度 + 可取消（后端 AbortSignal 杀 UV4/cmake） */
      /** 底部日志把手：点击展开；向上拖 10px 也展开（VS Code 风格） */
      const onLogHandleDown = function (e) {
        e.preventDefault()
        const startY = e.clientY
        const cleanup = function () {
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', cleanup)
        }
        const move = function (ev) {
          if (startY - ev.clientY > 10) {
            setBuildOpen(true)
            cleanup()
          }
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', cleanup)
      }

      const runBuildJob = function () {
        setBusy(true)
        setBuildOpen(true)
        const entryId = startLogEntry('build')
        postJson(API + '/action/async', { op: 'build' })
          .then(function (r) {
            if (!r || r.ok === false || !r.jobId) throw new Error((r && r.error) || '启动编译 job 失败')
            const id = r.jobId
            buildJobRef.current = id
            const timer = setInterval(function () {
              postJson(API + '/job/status', { id: id })
                .then(function (s) {
                  if (!s || s.ok === false) throw new Error((s && s.error) || '读取编译状态失败')
                  const still = s.status === 'running' || s.status === 'cancelling'
                  patchLogEntry(entryId, function (e) {
                    return {
                      running: still,
                      lines: s.progress || e.lines || [],
                      summary: still ? '编译中… ' + Math.round((s.elapsedMs || 0) / 1000) + 's' : e.summary
                    }
                  })
                  if (still) return
                  clearInterval(timer)
                  buildJobRef.current = null
                  setBusy(false)
                  finishLogEntry(entryId, s.result || { ok: false, error: s.error || '编译失败' })
                })
                .catch(function (e) {
                  clearInterval(timer)
                  buildJobRef.current = null
                  setBusy(false)
                  finishLogEntry(entryId, { ok: false, error: String((e && e.message) || e) })
                })
            }, 600)
          })
          .catch(function (e) {
            setBusy(false)
            finishLogEntry(entryId, { ok: false, error: String((e && e.message) || e) })
          })
      }

      const runAction = function (op) {
          if (op === 'build') {
            runBuildJob()
            return
          }
          if (op === 'generate') {
            runJob('generate', { busy: '正在生成工程…', running: '生成中…' })
            return
          }
          setBusy(true)
          setNotice({ kind: 'busy', text: op === 'generate' ? '正在生成工程…' : '正在编译…' })
          return postJson(API + '/action', { op: op })
            .then(function (r) {
              recordLog(op, r)
              if (r && r.ok === false) {
                setNotice({ kind: 'bad', text: (r.error || '失败') + (r.hint ? '：' + r.hint : '') })
              } else {
                setNotice({ kind: 'ok', text: r.summary || '完成' })
                setReloadToken(function (n) {
                  return n + 1
                })
                load(true)
              }
            })
            .catch(function (e) {
              setNotice({ kind: 'bad', text: String((e && e.message) || e) })
            })
            .then(function () {
              setBusy(false)
            })
      }

      /** 生成前检查 SDK 是否有更新：有则先更新再生成 */
      const onAction = React.useCallback(
        function (op) {
          if (op !== 'generate' || view.status !== 'ready' || !view.data.project) {
            runAction(op)
            return
          }
          const pj = view.data.project.project
          const keys = { vendor: pj.vendor, serial: pj.serial, firmversion: pj.firmversion || '' }
          if (!keys.vendor || !keys.serial) {
            runAction('generate')
            return
          }
          const started = Date.now()
          setBusy(true)
          setSdkVer({ state: 'checking', version: keys.firmversion })
          setNotice({ kind: 'busy', text: '正在检查 SDK 版本…' })
          postJson(API + '/sdk/status', keys)
            .then(function (s) {
              if (s && s.ok === false) {
                setSdkVer({ state: 'error', error: s.error || '检查失败', version: keys.firmversion })
                setNotice({ kind: 'bad', text: 'SDK 检查失败：' + (s.error || '') + '（继续生成）' })
                return null
              }
              if (s && s.updateAvailable) {
                setSdkVer({ state: 'updating', version: keys.firmversion })
                setNotice({ kind: 'busy', text: 'SDK 有更新，正在下载并安装…' })
                return postJson(API + '/sdk/update', keys).then(function (u) {
                  if (!u || u.ok === false) throw new Error((u && u.error) || 'SDK 更新失败')
                  setSdkVer({ state: 'ok', version: keys.firmversion, localMd5: u.md5 })
                  setNotice({ kind: 'ok', text: 'SDK 已更新（md5 ' + String(u.md5 || '').slice(0, 8) + '），继续生成…' })
                })
              }
              setSdkVer({
                state: 'ok',
                version: s && s.firmversion ? s.firmversion : keys.firmversion,
                localMd5: s && s.localMd5,
                remoteMd5: s && s.remoteMd5,
                note: (s && s.note) || ''
              })
              return null
            })
            .catch(function (e) {
              setSdkVer({ state: 'error', error: String((e && e.message) || e), version: keys.firmversion })
              setNotice({ kind: 'bad', text: 'SDK 更新失败：' + String((e && e.message) || e) + '（继续生成）' })
            })
            .then(function () {
              // 「正在检查 SDK 版本…」至少可见 450ms
              const wait = Math.max(0, 450 - (Date.now() - started))
              return new Promise(function (resolve) {
                setTimeout(resolve, wait)
              })
            })
            .then(function () {
              setBusy(false)
              runAction('generate')
            })
        },
        [load, view.status, view.data && view.data.project && view.data.project.project ? view.data.project.project.vendor + view.data.project.project.firmversion : '']
      )

      /** 通用异步 job：生成 / 调试启动 / 调试停止（进度 + 取消） */
      const runJob = function (op, opts) {
        opts = opts || {}
        setBusy(true)
        setBuildOpen(true)
        setNotice({ kind: 'busy', text: opts.busy || '处理中…' })
        const entryId = startLogEntry(op)
        postJson(API + '/action/async', { op: op })
          .then(function (r) {
            if (!r || r.ok === false || !r.jobId) throw new Error((r && r.error) || '启动 job 失败')
            const id = r.jobId
            buildJobRef.current = id
            const timer = setInterval(function () {
              postJson(API + '/job/status', { id: id })
                .then(function (s) {
                  if (!s || s.ok === false) throw new Error((s && s.error) || '读取任务状态失败')
                  const still = s.status === 'running' || s.status === 'cancelling'
                  patchLogEntry(entryId, function (e) {
                    return {
                      running: still,
                      lines: s.progress || e.lines || [],
                      summary: still ? (opts.running || '处理中…') + ' ' + Math.round((s.elapsedMs || 0) / 1000) + 's' : e.summary
                    }
                  })
                  if (still) return
                  clearInterval(timer)
                  buildJobRef.current = null
                  setBusy(false)
                  const res = s.result || { ok: false, error: s.error || '任务失败' }
                  finishLogEntry(entryId, res)
                  if (res.ok === false) {
                    setNotice({ kind: 'bad', text: (res.error || '失败') + (res.hint ? '：' + res.hint : '') })
                  } else {
                    if (op === 'debugStart') setDebugOn(true)
                    if (op === 'debugStop') setDebugOn(false)
                    setNotice({ kind: 'ok', text: res.summary || '完成' })
                    load(true)
                  }
                })
                .catch(function (e) {
                  clearInterval(timer)
                  buildJobRef.current = null
                  setBusy(false)
                  finishLogEntry(entryId, { ok: false, error: String((e && e.message) || e) })
                  setNotice({ kind: 'bad', text: String((e && e.message) || e) })
                })
            }, 500)
          })
          .catch(function (e) {
            setBusy(false)
            finishLogEntry(entryId, { ok: false, error: String((e && e.message) || e) })
            setNotice({ kind: 'bad', text: String((e && e.message) || e) })
          })
      }

      /** 整片擦除 / 复位 / 探针信息（小操作，直接请求） */
      const runFlashOp = function (kind) {
        if (kind === 'erase' && !window.confirm('整片擦除会清空目标 Flash，确定继续？')) return
        if (kind === 'reset' && !window.confirm('确定复位目标板？')) return
        const path = kind === 'erase' ? '/flash/erase' : kind === 'reset' ? '/flash/reset' : '/probe/info'
        setBusy(true)
        setNotice({ kind: 'busy', text: kind === 'erase' ? '正在整片擦除…' : kind === 'reset' ? '正在复位…' : '正在读取探针…' })
        const entryId = kind === 'probe' ? startLogEntry('probe') : null
        postJson(API + path, {})
          .then(function (r) {
            if (!r || r.ok === false) throw new Error((r && (r.error || r.summary)) || '操作失败')
            if (entryId) {
              const text = (r.data && r.data.text) || ''
              patchLogEntry(entryId, { lines: String(text).split('\n').filter(Boolean) })
              finishLogEntry(entryId, { ok: true, summary: r.summary || '探针信息已读取' })
            }
            setNotice({ kind: 'ok', text: r.summary || '完成' })
          })
          .catch(function (e) {
            if (entryId) finishLogEntry(entryId, { ok: false, error: String((e && e.message) || e) })
            setNotice({ kind: 'bad', text: String((e && e.message) || e) })
          })
          .then(function () {
            setBusy(false)
          })
      }

      /** 烧录走异步 job：pyocd 输出实时进度、可中止（任务里 abort pyocd 进程树） */
      const runFlashJob = function (elfPath) {
        setBusy(true)
        setBuildOpen(true)
        setNotice({ kind: 'busy', text: '正在烧录（直接使用现有产物，不重新编译）…' })
        const entryId = startLogEntry('flash')
        postJson(API + '/action/async', elfPath ? { op: 'flash', elfPath: elfPath } : { op: 'flash' })
          .then(function (r) {
            if (!r || r.ok === false || !r.jobId) throw new Error((r && r.error) || '启动烧录 job 失败')
            const id = r.jobId
            buildJobRef.current = id
            const timer = setInterval(function () {
              postJson(API + '/job/status', { id: id })
                .then(function (s) {
                  if (!s || s.ok === false) throw new Error((s && s.error) || '读取烧录状态失败')
                  const still = s.status === 'running' || s.status === 'cancelling'
                  patchLogEntry(entryId, function (e) {
                    return {
                      running: still,
                      lines: s.progress || e.lines || [],
                      summary: still ? '烧录中… ' + Math.round((s.elapsedMs || 0) / 1000) + 's' : e.summary
                    }
                  })
                  if (still) return
                  clearInterval(timer)
                  buildJobRef.current = null
                  setBusy(false)
                  const res = s.result || { ok: false, error: s.error || '烧录失败' }
                  finishLogEntry(entryId, res)
                  if (res.ok === false) {
                    setNotice({ kind: 'bad', text: (res.error || '烧录失败') + (res.hint ? '：' + res.hint : '') })
                  } else {
                    setNotice({ kind: 'ok', text: res.summary || '烧录完成' })
                    load(true)
                  }
                })
                .catch(function (e) {
                  clearInterval(timer)
                  buildJobRef.current = null
                  setBusy(false)
                  finishLogEntry(entryId, { ok: false, error: String((e && e.message) || e) })
                  setNotice({ kind: 'bad', text: String((e && e.message) || e) })
                })
            }, 500)
          })
          .catch(function (e) {
            setBusy(false)
            finishLogEntry(entryId, { ok: false, error: String((e && e.message) || e) })
            setNotice({ kind: 'bad', text: String((e && e.message) || e) })
          })
      }

      // 硬件动作：两段式（先取一次性令牌，用户已确认后消费）
      const runHw = function (op) {
        setHw(null)
        if (op === 'flash') {
          runFlashJob()
          return
        }
        if (op === 'debugStart' || op === 'debugStop') {
          runJob(op, {
            busy: op === 'debugStart' ? '正在启动调试…' : '正在停止调试…',
            running: op === 'debugStart' ? '启动中…' : '停止中…'
          })
          return
        }
        setBusy(true)
        setNotice({ kind: 'busy', text: op === 'flash' ? '正在烧录…' : op === 'debugStop' ? '正在停止调试…' : '正在启动调试…' })
        postJson(API + '/action_intent', { op: op })
          .then(function (r) {
            return postJson(API + '/action', { op: op, nonce: r.nonce })
          })
          .then(function (r) {
            recordLog(op, r)
            if (r && r.ok === false) throw new Error(r.error || r.hint || '失败')
            if (op === 'debugStart') setDebugOn(true)
            if (op === 'debugStop') setDebugOn(false)
            setNotice({ kind: 'ok', text: (r && (r.summary || r.status || r.note)) || '完成' })
            load(true)
          })
          .catch(function (e) {
            setNotice({ kind: 'bad', text: String((e && e.message) || e) })
          })
          .then(function () {
            setBusy(false)
          })
      }

      // 外设树拖拽：以工作台左边缘为基准算宽度
      const startTreeDrag = function (e) {
        const main = mainRef.current
        if (!main) return
        const rect = main.getBoundingClientRect()
        const move = function (ev) {
          const w = ev.clientX - rect.left
          const max = Math.max(220, Math.min(main.clientWidth - 320, 640))
          setTreeW(Math.min(Math.max(w, 160), max))
        }
        const up = function () {
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', up)
          try {
            localStorage.setItem('mcustudio.tree.width', String(treeWRef.current))
          } catch {
            /* 私密模式忽略 */
          }
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', up)
        e.preventDefault()
      }

      // 伴随栏拖拽（对齐扩展 App.vue 的 startDrag）
      const startDrag = function (e) {
        const main = mainRef.current
        if (!main) return
        const move = function (ev) {
          const r = main.getBoundingClientRect()
          const w = r.right - ev.clientX
          setCompanionW(Math.min(Math.max(w, 240), Math.max(280, main.clientWidth - 380)))
        }
        const up = function () {
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', up)
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', up)
        e.preventDefault()
      }

      const project = view.status === 'ready' ? view.data.project.project : null
      const dotProps = view.status === 'ready' ? { 'data-ok': '1' } : view.status === 'error' ? { 'data-bad': '1' } : {}
      const openDialogEl = openDlg
        ? h(
            'div',
            { className: 'ms-modal' },
            h(
              'div',
              { className: 'ms-modalcard ms-open-dlg', style: { width: 560 } },
              h(
                'div',
                { className: 'ms-open-head' },
                h('div', { className: 'ms-modaltitle' }, '打开工程'),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'ms-open-x',
                    title: '关闭',
                    'aria-label': '关闭',
                    onClick: function () {
                      setOpenDlg(false)
                    }
                  },
                  '×'
                )
              ),
              openErr ? h('div', { className: 'ms-np-err' }, openErr) : null,
              h(
                'div',
                { className: 'ms-open-field' },
                h('span', { className: 'ms-open-label' }, '工程文件（.mcustudio 绝对路径）'),
                h(
                  'div',
                  { className: 'ms-open-inputrow' },
                  h('input', {
                    className: 'ms-input',
                    value: openPath,
                    placeholder: 'D:\\work\\MyProject\\MyProject.mcustudio',
                    onChange: function (e) { setOpenPath(e.target.value) },
                    onKeyDown: function (e) { if (e.key === 'Enter') doOpen(openPath) }
                  }),
                  h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: pickProjectFile }, '浏览…'),
                  h('button', {
                    type: 'button',
                    className: 'ms-btn',
                    style: { marginTop: 0 },
                    title: '在面板内浏览文件夹',
                    onClick: openBrowse
                  }, '目录…')
                )
              ),
              browse.open
                ? h(
                    'div',
                    { className: 'ms-browse' },
                    h(
                      'div',
                      { className: 'ms-browse-head' },
                      h('button', { type: 'button', className: 'ms-browse-up', title: '上一级', onClick: function () { listDir(browse.parent || '') } }, '↑'),
                      h('input', {
                        className: 'ms-input',
                        value: browseAddr,
                        placeholder: '输入目录后回车，或留空查看盘符',
                        onChange: function (e) { setBrowseAddr(e.target.value) },
                        onKeyDown: function (e) { if (e.key === 'Enter') listDir(browseAddr.trim()) }
                      }),
                      h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: function () { listDir(browseAddr.trim()) } }, '跳转'),
                      h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: function () { if (browse.dir) findInDir(browse.dir) } }, '查找工程'),
                      h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, title: '调用系统的文件夹选择对话框', onClick: pickSystemDir }, '系统选择…')
                    ),
                    h(
                      'div',
                      { className: 'ms-browse-quick' },
                      wsDir ? h('button', { type: 'button', className: 'ms-browse-chip', onClick: function () { listDir(wsDir) } }, '工作区') : null,
                      recent[0] ? h('button', { type: 'button', className: 'ms-browse-chip', onClick: function () { listDir(dirOf(recent[0])) } }, '最近工程') : null,
                      browse.home ? h('button', { type: 'button', className: 'ms-browse-chip', onClick: function () { listDir(browse.home) } }, '用户目录') : null,
                      h('button', { type: 'button', className: 'ms-browse-chip', onClick: function () { listDir('') } }, '盘符')
                    ),
                    browse.err ? h('div', { className: 'ms-np-err', style: { padding: '4px 8px' } }, browse.err) : null,
                    h(
                      'div',
                      { className: 'ms-browse-list' },
                      (browse.dirs || []).map(function (d) {
                        return h('button', {
                          key: d.path,
                          type: 'button',
                          className: 'ms-browse-row',
                          onClick: function () { listDir(d.path) }
                        }, h('span', { className: 'ms-browse-icon' }, '▸'), d.name)
                      }),
                      (browse.files || []).map(function (fl) {
                        return h('button', {
                          key: fl.path,
                          type: 'button',
                          className: 'ms-browse-row ms-browse-file' + (String(openPath) === fl.path ? ' ms-on' : ''),
                          onClick: function () {
                            setOpenPath(fl.path)
                            setOpenErr('')
                            setBrowse(function (prev) { return Object.assign({}, prev, { open: false }) })
                            doOpen(fl.path)
                          }
                        }, h('span', { className: 'ms-browse-icon' }, '●'), fl.name)
                      }),
                      (browse.found || []).map(function (p) {
                        return h('button', {
                          key: 'f' + p,
                          type: 'button',
                          className: 'ms-browse-row ms-browse-file' + (String(openPath) === p ? ' ms-on' : ''),
                          onClick: function () {
                            setOpenPath(p)
                            setOpenErr('')
                            setBrowse(function (prev) { return Object.assign({}, prev, { open: false }) })
                            doOpen(p)
                          }
                        }, h('span', { className: 'ms-browse-icon' }, '◆'), p)
                      }),
                      !(browse.dirs || []).length && !(browse.files || []).length && !(browse.found || []).length
                        ? h('div', { className: 'ms-browse-empty' }, '该目录下没有子目录或 .mcustudio 文件')
                        : null
                    )
                  )
                : null,
              recent.length
                ? h('div', { style: { marginTop: 10 } },
                    h('div', { className: 'ms-note', style: { marginBottom: 4 } }, '最近打开'),
                    h('div', { className: 'ms-np-list' }, recent.map(function (p) {
                      return h('button', {
                        key: p,
                        type: 'button',
                        className: 'ms-np-row',
                        style: { gridTemplateColumns: '1fr' },
                        onClick: function () {
                          setOpenPath(p)
                          setOpenErr('')
                          doOpen(p)
                        }
                      }, h('span', { className: 'ms-np-name', title: p }, p))
                    }))
                  )
                : null,
              wsDir
                ? h('div', { className: 'ms-note', style: { marginTop: 10 } },
                    '当前工作区：' + wsDir + '（在该目录下的工程会自动打开）'
                  )
                : null,
              h('div', { className: 'ms-modalfoot', style: { marginTop: 12 } },
                view.status === 'ready' && wsDir && view.data.project && view.data.project.file
                  ? h('button', {
                      type: 'button',
                      className: 'ms-btn',
                      style: { marginTop: 0 },
                      onClick: function () {
                        postJson(API + '/project/associate', { dir: wsDir, file: view.data.project.file })
                          .then(function () {
                            setNotice({ kind: 'ok', text: '已关联工作区：' + wsDir })
                            setOpenDlg(false)
                          })
                          .catch(function (e) {
                            setOpenErr(String((e && e.message) || e))
                          })
                      }
                    }, '关联到当前工作区')
                  : null,
                h('span', { className: 'ms-note', style: { marginRight: 'auto' } }, '选择文件后自动打开；也可输入路径后回车')
              )
            )
          )
        : null

      // 桥未配置：整页换成引导页（Host 保存后会热加载，随后自动进入正常界面）
      if (setup && setup.configured === false) {
        return h(SetupPage, { setup: setup, saving: setupSaving, onSave: saveSetup })
      }

      if (view.status === 'closed') {
        return h(
          'div',
          { className: 'mcustudio-gui' },
          h(
            'div',
            { className: 'ms-closed' },
            h('h2', { className: 'ms-closed-title' }, '没有打开的工程'),
            h('p', { className: 'ms-note' }, '新建一个工程，或打开已有的 .mcustudio 工程文件。'),
            h(
              'div',
              { className: 'ms-closed-actions' },
              h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: function () { setNewOpen(true) } }, '新建工程'),
              h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: showOpenDlg }, '打开工程')
            )
          ),
          openDialogEl,
          newOpen
            ? h(NewProjectModal, {
                authUser: auth.user,
                onNeedLogin: function () { setNotice({ kind: 'bad', text: '请到 设置 → McuStudio 账号 登录后再新建工程' }) },
                onClose: function () { setNewOpen(false) },
                onSwitch: function (file) {
                  setNewOpen(false)
                  setNotice({ kind: 'ok', text: '已切换到 ' + file })
                  load()
                }
              })
            : null
        )
      }

      const groups = view.status === 'ready' ? view.data.peripherals.groups || [] : []

      const hwModal = hw
        ? h(
            'div',
            { className: 'ms-modal' },
            h(
              'div',
              { className: 'ms-modalcard' },
              h('div', { className: 'ms-modaltitle' },
                hw.op === 'flash' ? '烧录固件' : hw.op === 'debugStart' ? '启动调试会话' : '停止调试'),
              h('div', { className: 'ms-note', style: { margin: '6px 0 12px' } },
                hw.op === 'flash'
                  ? '将直接烧录现有固件产物（不重新编译；如需重编请先点「编译」）到当前工程的目标板（' + (project ? project.chip : '') + '）。烧录期间请勿断开调试探针。'
                  : hw.op === 'debugStart'
                    ? '会先烧录一次固件，再用 gdb 附加并停机；会停止正在运行的 RTT 通道，并占用调试探针。'
                    : '停止调试会话并释放探针，之后才能重新烧录。'),
              h(
                'div',
                { className: 'ms-modalfoot' },
                h('button', { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, onClick: function () { setHw(null) } }, '取消'),
                h(
                  'button',
                  { type: 'button', className: 'ms-btn ms-btn-danger', style: { marginTop: 0 }, onClick: function () { runHw(hw.op) } },
                  hw.op === 'flash' ? '确认烧录' : hw.op === 'debugStart' ? '确认启动' : '确认停止'
                )
              )
            )
          )
        : null

      const envEl = envOpen && view.status === 'ready' ? h(EnvModal, { onClose: function () { setEnvOpen(false) } }) : null

      const pmEl =
        pmOpen && view.status === 'ready'
          ? h(ProjectManager, {
              file: view.data && view.data.project && view.data.project.file ? view.data.project.file : '',
              onClose: function () { setPmOpen(false) },
              onSwitch: function (file) {
                setPmOpen(false)
                setNotice({ kind: 'ok', text: '已切换到 ' + file })
                load(true)
              },
              onSaved: function () {
                load(true)
                setReloadToken(function (n) { return n + 1 })
              }
            })
          : null

      return h(
        'div',
        { className: 'mcustudio-gui' },
        hwModal,
        pmEl,
        envEl,
        openDialogEl,
        newOpen
          ? h(NewProjectModal, {
              authUser: auth.user,
              onNeedLogin: function () { setNotice({ kind: 'bad', text: '请到 设置 → McuStudio 账号 登录后再新建工程' }) },
              onClose: function () { setNewOpen(false) },
              onSwitch: function (file) {
                setNewOpen(false)
                setNotice({ kind: 'ok', text: '已切换到 ' + file })
                load(true)
              }
            })
          : null,
        h(
          'div',
          { className: 'ms-bar' },
          h(
            'button',
            { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, disabled: busy, onClick: function () { onAction('generate') } },
            '生成'
          ),
          h(
            'button',
            { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, disabled: busy, onClick: function () { onAction('build') } },
            '编译'
          ),
          h(
            'button',
            { type: 'button', className: 'ms-btn', style: { marginTop: 0 }, disabled: busy, onClick: function () { runHw('flash') } },
            '烧录'
          ),
          // 工程级动作收进「更多」菜单，顶栏只留主流程，避免拥挤
          h(
            'span',
            { className: 'ms-more' },
            h(
              'button',
              {
                type: 'button',
                className: 'ms-btn ms-btn-more' + (tpl && tpl.state === 'update' ? ' ms-dotflag' : ''),
                style: { marginTop: 0 },
                title: '更多：环境检查 / 工程管理 / 关闭工程',
                onClick: function () { setBarMoreOpen(!barMoreOpen) }
              },
              '⋯'
            ),
            barMoreOpen
              ? h(
                  'div',
                  { className: 'ms-more-panel' },
                  project
                    ? h(
                        'button',
                        { type: 'button', className: 'ms-more-item', onClick: function () { setBarMoreOpen(false); setEnvOpen(true) } },
                        '环境检查'
                      )
                    : null,
                  project
                    ? h(
                        'button',
                        { type: 'button', className: 'ms-more-item', onClick: function () { setBarMoreOpen(false); setPmOpen(true) } },
                        '工程管理'
                      )
                    : null,
                  tpl && tpl.state === 'update'
                    ? h(
                        'button',
                        { type: 'button', className: 'ms-more-item', onClick: function () { setBarMoreOpen(false); updateTemplate() } },
                        '模板可更新'
                      )
                    : null,
                  project
                    ? h(
                        'button',
                        {
                          type: 'button',
                          className: 'ms-more-item ms-more-danger',
                          onClick: function () { setBarMoreOpen(false); doClose() }
                        },
                        '关闭工程'
                      )
                    : null
                )
              : null
          ),

          h(
            'span',
            { style: { marginLeft: 'auto', display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 4 } },
            // 只保留「引脚 / 时钟」：再点一次当前项即可收起伴随栏（原来的「仅配置」入口）
            ['pins', 'clock'].map(function (k) {
              return h(
                'button',
                {
                  key: k,
                  type: 'button',
                  className: 'ms-tab',
                  'data-active': companion === k ? '1' : '0',
                  onClick: function () {
                    setCompanion(companion === k ? '' : k)
                  }
                },
                k === 'pins' ? '引脚' : '时钟'
              )
            })
          ),
          h(
            'span',
            {
              className: 'ms-badge',
              title: TOKEN ? '写入鉴权：页面令牌' : '写入鉴权：同源校验（页面未注入令牌）'
            },
            busy ? '执行中' : '可编辑'
          )
        ),
        notice ? h('div', { className: 'ms-notice', 'data-kind': notice.kind || '' }, h('span', null, notice.text)) : null,
        view.status !== 'ready'
          ? view.status === 'error'
            ? h(
                'div',
                { className: 'ms-state', 'data-bad': '1' },
                h('div', null, '读取失败：' + view.error),
                h('button', { type: 'button', className: 'ms-btn', onClick: load }, '重试')
              )
            : h(
                'div',
                { className: 'ms-loading' },
                h('div', { className: 'ms-loading-spinner' }),
                h('div', { className: 'ms-loading-text' }, '正在读取工程数据…'),
                h('div', { className: 'ms-loading-sub' }, healInfo ? '正在下载 ' + healInfo.vendor + ' 模板（约 6 MB）… 已用 ' + healSecs + 's' : '外设树 / 引脚 / 时钟配置加载中'),
                h(
                  'div',
                  { className: 'ms-loading-skeleton' },
                  h('div', { className: 'ms-skel ms-skel-tree' }),
                  h(
                    'div',
                    { className: 'ms-skel ms-skel-config' },
                    h('div', { className: 'ms-skel-line', style: { width: '35%' } }),
                    h('div', { className: 'ms-skel-line', style: { width: '80%' } }),
                    h('div', { className: 'ms-skel-line', style: { width: '62%' } }),
                    h('div', { className: 'ms-skel-line', style: { width: '74%' } }),
                    h('div', { className: 'ms-skel-line', style: { width: '55%' } })
                  ),
                  h('div', { className: 'ms-skel ms-skel-pins' })
                )
              )
          : h(
              'div',
              { className: 'ms-main', ref: mainRef },
              h(
                'div',
                { className: 'ms-treewrap', style: treeW ? { flex: '0 0 ' + treeW + 'px' } : undefined },
                h(TreePane, {
                  groups: groups,
                  enabledMap: view.data.enabledMap || {},
                  selected: sel,
                  query: query,
                  onQuery: setQuery,
                  onSelect: function (name) {
                    setSel(name)
                  }
                })
              ),
              h('div', { className: 'ms-split ms-split-tree', title: '拖拽调整外设树宽度', onPointerDown: startTreeDrag }),
              h(ConfigPane, {
                periph: sel,
                projectKey: (view.data.project && view.data.project.project && view.data.project.project.name) || '',
                busy: busy,
                pins: view.data.pins.pins || [],
                reloadToken: reloadToken,
                onWrite: onWrite,
                onEnable: onEnable
              }),
              companion
                ? h('div', { className: 'ms-split', onPointerDown: startDrag })
                : null,
              companion
                ? h(CompanionPane, {
                      mode: companion,
                      width: companionW,
                      data: view.data,
                      busy: busy,
                      onWrite: onWrite,
                      onMode: setCompanion,
                      onClose: function () {
                        setCompanion('')
                      }
                    })
                  : null
            ),
        view.status === 'ready' && buildOpen
          ? h(BuildLog, {
              entries: logEntries,
              onClose: function () { setBuildOpen(false) },
              onClear: function () { setLogEntries([]) },
              onCancel: function () {
                const id = buildJobRef.current
                if (!id) return
                postJson(API + '/job/cancel', { id: id }).catch(function () {})
              }
            })
          : view.status === 'ready'
            ? h(
              'div',
              {
                className: 'ms-loghandle',
                title: '点击展开日志；按住向上拖也可以',
                onPointerDown: onLogHandleDown,
                onClick: function () { setBuildOpen(true) }
              },
              h('span', { className: 'ms-loghandle-icon' }, '▲'),
              h('span', null, '日志'),
              h(
                'span',
                { className: 'ms-loghandle-sum' },
                logEntries.length
                  ? (function () {
                      const last = logEntries[logEntries.length - 1]
                      return last.running
                        ? '执行中：' + (last.summary || '')
                        : (last.ok === false ? '✕ ' : '✓ ') + (last.summary || last.error || '完成')
                    })()
                  : '点击展开'
              )
            )
            : null,
              )
    }

    /** 错误边界：渲染异常时显示错误文本，而不是整块白屏 */
    class Boundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { err: null }
      }
      static getDerivedStateFromError(err) {
        return { err: err }
      }
      componentDidCatch(err) {
        try {
          console.error('[mcustudio] panel render error:', err)
        } catch (_) {
          /* noop */
        }
      }
      render() {
        if (this.state.err) {
          return h(
            'div',
            { className: 'ms-state', 'data-bad': '1' },
            h('div', null, '面板渲染出错：' + String((this.state.err && this.state.err.message) || this.state.err)),
            h('button', {
              type: 'button',
              className: 'ms-btn',
              onClick: function () {
                this.setState({ err: null })
              }.bind(this)
            }, '重试')
          )
        }
        return this.props.children
      }
    }

// @part 13-tail.js — 由 build-client.mjs 拼接；改这里，不要手改 client.js
    function SafePanel(props) {
      // 语言变化时重渲染，再在视图根做一次翻译遍历（见 01a-i18n.js）
      useI18nRevision()
      return i18nLocalize(h(Boundary, null, h(McuPanel, props)))
    }

    /** 账号设置页：同样包一层翻译 + 语言订阅 */
    function SafeAccountI18n(props) {
      useI18nRevision()
      return i18nLocalize(h(SafeAccount, props))
    }

    /** 会话顶部 View：调试台（独立于 McuStudio 面板，自带启停与状态轮询） */
    class DebugErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { err: null }
  }
  static getDerivedStateFromError(err) {
    return { err: err }
  }
  render() {
    if (this.state.err) {
      const msg = String((this.state.err && (this.state.err.stack || this.state.err.message)) || this.state.err)
      return h('div', { className: 'mcustudio-gui ms-view-host' },
        h('pre', { style: { whiteSpace: 'pre-wrap', padding: 16, color: '#e07474', font: '11px/1.5 ui-monospace,Consolas,monospace', overflow: 'auto' } },
          '调试台渲染错误：\n' + msg))
    }
    return this.props.children
  }
}

function DebugView() {
      useI18nRevision()
      const st = React.useState(false)
      const active = st[0]
      const setActive = st[1]
      const busySt = React.useState(false)
      const busy = busySt[0]
      const setBusy = busySt[1]
      const msgSt = React.useState('')
      const msg = msgSt[0]
      const setMsg = msgSt[1]
      React.useEffect(function () {
        let alive = true
        const load = function () {
          fetchJson(API + '/debug/state')
            .then(function (r) {
              if (alive) setActive(Boolean(r && r.active))
            })
            .catch(function () {})
        }
        load()
        const timer = setInterval(load, 3000)
        return function () {
          alive = false
          clearInterval(timer)
        }
      }, [])
      const toggle = function () {
        if (busy) return
        setBusy(true)
        setMsg(active ? '正在停止调试…' : '正在启动调试（可能先烧录，请稍候）…')
        postJson(API + '/action/async', { op: active ? 'debugStop' : 'debugStart' })
          .then(function (r) {
            if (!r || r.ok === false || !r.jobId) throw new Error((r && r.error) || '启动调试失败')
            const timer = setInterval(function () {
              postJson(API + '/job/status', { id: r.jobId })
                .then(function (s) {
                  if (!s || s.status === 'running' || s.status === 'cancelling') return
                  clearInterval(timer)
                  setBusy(false)
                  const res = (s && s.result) || {}
                  if (res.ok === false) setMsg('✕ ' + (res.error || res.summary || '启动调试失败'))
                  else if (s.status === 'error') setMsg('✕ ' + (s.error || '启动调试失败'))
                  else setMsg('')
                  fetchJson(API + '/debug/state')
                    .then(function (x) { setActive(Boolean(x && x.active)) })
                    .catch(function () {})
                })
                .catch(function (e) {
                  clearInterval(timer)
                  setBusy(false)
                  setMsg('✕ ' + String((e && e.message) || e))
                })
            }, 500)
          })
          .catch(function (e) { setBusy(false); setMsg('✕ ' + String((e && e.message) || e)) })
      }
      return i18nLocalize(
        h(
          'div',
          { className: 'mcustudio-gui ms-view-host' },
          h(
            'div',
            { className: 'ms-debug-view' },
            msg ? h('div', { className: 'ms-debug-notice' }, msg) : null,
            h(DebugErrorBoundary, null, h(DebugPane, { debugOn: active, onToggle: busy ? null : toggle }))
          )
        )
      )
    }

    /** 会话顶部 View：完整 McuStudio 工作台（与侧边栏面板同一组件） */
    function WorkbenchView() {
      return h('div', { className: 'ms-view-host ms-workbench-host' }, h(SafePanel))
    }

    /** 会话顶部 View：串口工具（复用伴随栏的 SerialTab） */
    function SerialView() {
      useI18nRevision()
      return i18nLocalize(
        h(
          'div',
          { className: 'mcustudio-gui ms-serial-host' },
          h('div', { className: 'ms-serial-view' }, h(SerialTab))
        )
      )
    }

    /** 会话头部的串口入口：点一下展开右栏并打开串口控制台。 */
    function SerialEntryButton() {
      useI18nRevision()
      return i18nLocalize(
        h(
          'button',
          {
            type: 'button',
            className: 'ms-header-entry',
            title: '在右侧栏打开串口控制台',
            onClick: function () {
              if (typeof serialRightbarOpen === 'function') serialRightbarOpen()
            },
          },
          '串口'
        )
      )
    }

    /** 会话头部的 McuStudio 入口。 */
    function WorkbenchEntryButton() {
      useI18nRevision()
      return i18nLocalize(
        h(
          'button',
          {
            type: 'button',
            className: 'ms-header-entry',
            title: '在右侧栏打开 McuStudio 工作台',
            onClick: function () {
              if (typeof workbenchRightbarOpen === 'function') workbenchRightbarOpen()
            },
          },
          'McuStudio'
        )
      )
    }

    // 右栏串口面板的打开入口（右栏服务就绪后由 apply 填入）
    let serialRightbarOpen = null
    // 右栏 McuStudio 工作台的打开入口
    let workbenchRightbarOpen = null

    return {
      inject: ['slots', 'sidebarRightTabs', 'sidebarRight', 'layout', 'locale'],
      apply(ctx) {
      try { window.__MCUSTUDIO_CTX__ = ctx } catch (e) { /* ignore */ }
        // 跟随 DSH 客户端的界面语言：en* → 英文，其余保持中文（词典见 01a-i18n.js）
        ctx.effect(() => {
          const sync = () => i18nSetLocale(i18nProbeLocale(ctx.locale))
          sync()
          // 订阅变化；另外每 2 秒兜底探测一次（订阅 API 差异 / 早期挂载时序都能自愈）
          const disposers = []
          try {
            if (ctx.locale && typeof ctx.locale.subscribe === 'function') disposers.push(ctx.locale.subscribe(sync))
          } catch {
            /* 没有订阅能力就只靠轮询 */
          }
          const timer = setInterval(sync, 2000)
          return () => {
            clearInterval(timer)
            disposers.forEach((dispose) => {
              try {
                if (typeof dispose === 'function') dispose()
              } catch {
                /* ignore */
              }
            })
          }
        })
        // 调试用：控制台 __MCUSTUDIO_I18N__.probe() 看探测结果；.set('en') 切英文并刷新
        try {
          window.__MCUSTUDIO_I18N__ = {
            current: () => I18N_LOCALE,
            probe: () => {
              let raw
              try {
                raw = ctx.locale && typeof ctx.locale.getLocale === 'function' ? ctx.locale.getLocale() : 'no getLocale'
              } catch (error) {
                raw = 'threw: ' + String((error && error.message) || error)
              }
              let docLang
              try {
                docLang = document.documentElement.getAttribute('lang')
              } catch {
                docLang = undefined
              }
              return {
                active: I18N_LOCALE,
                raw,
                docLang,
                nav: typeof navigator !== 'undefined' ? navigator.language : undefined,
                dictEntries: Object.keys(I18N_DICT).length,
                build: MS_CLIENT_BUILD,
              }
            },
            set: (lang) => {
              i18nSetLocale(lang)
              try {
                ctx.locale.setLocale(I18N_LOCALE === 'en' ? 'en-US' : 'zh-CN')
              } catch {
                /* 该版本没有 setLocale 时只影响本次渲染 */
              }
              try {
                window.location.reload()
              } catch {
                /* ignore */
              }
            },
          }
        } catch {
          /* ignore */
        }
        ctx.effect(() => {
          const style = document.createElement('style')
          style.setAttribute('data-plugin', '@local/mcustudio-gui')
          style.textContent =
            CSS +
            '\n.ms-header-entry{display:inline-flex;align-items:center;gap:5px;appearance:none;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-family:inherit;font-weight:500;font-size:11px;line-height:1;padding:4px 8px;cursor:pointer}' +
            '\n.ms-header-entry:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l2)}'
          document.head.appendChild(style)
          return () => {
            style.remove()
          }
        })
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'mcustudio' }, SafePanel))
        // 串口面板搬到右侧栏：类型注册 + 正文注册 + 头部入口（不再占顶部视图页签）
        if (ctx.sidebarRightTabs && ctx.sidebarRight) {
          const SERIAL_TAB_ID = '@local/mcustudio-gui-serial'
          const SERIAL_TAB_KIND = 'mcustudio-serial'
          ctx.effect(
            () =>
              ctx.sidebarRightTabs.register({
                id: SERIAL_TAB_ID,
                kind: SERIAL_TAB_KIND,
                keepMounted: true,
                title: () => i18nText('串口'),
              }),
            'mcustudio-gui: serial tab type'
          )
          ctx.effect(
            () =>
              ctx.slots.inject('sidebar.right.pane.tab', () =>
                ctx.slots.register({ name: 'sidebar.right.pane.tab', key: SERIAL_TAB_ID }, SerialView)
              ),
            'mcustudio-gui: serial tab body'
          )
          ctx.slots.inject('conversation.session.header.utilities', () =>
            ctx.slots.register(
              { name: 'conversation.session.header.utilities', id: 'mcustudio-serial-entry', order: 32, label: () => '串口' },
              SerialEntryButton
            )
          )
          serialRightbarOpen = function () {
            try {
              if (ctx.layout && typeof ctx.layout.openRightbar === 'function') ctx.layout.openRightbar(true, false)
              ctx.sidebarRight.openTab(SERIAL_TAB_KIND)
            } catch (error) {
              console.warn('[mcustudio-gui] 打开右栏串口失败：' + String((error && error.message) || error))
            }
          }
        }
        // McuStudio 工作台同样搬到右侧栏：类型 + 正文 + 头部入口
        if (ctx.sidebarRightTabs && ctx.sidebarRight) {
          const WORKBENCH_TAB_ID = '@local/mcustudio-gui-workbench'
          const WORKBENCH_TAB_KIND = 'mcustudio-workbench-pane'
          ctx.effect(
            () =>
              ctx.sidebarRightTabs.register({
                id: WORKBENCH_TAB_ID,
                kind: WORKBENCH_TAB_KIND,
                keepMounted: true,
                title: () => i18nText('McuStudio'),
              }),
            'mcustudio-gui: workbench tab type'
          )
          ctx.effect(
            () =>
              ctx.slots.inject('sidebar.right.pane.tab', () =>
                ctx.slots.register({ name: 'sidebar.right.pane.tab', key: WORKBENCH_TAB_ID }, WorkbenchView)
              ),
            'mcustudio-gui: workbench tab body'
          )
          ctx.slots.inject('conversation.session.header.utilities', () =>
            ctx.slots.register(
              {
                name: 'conversation.session.header.utilities',
                id: 'mcustudio-workbench-entry',
                order: 34,
                label: () => i18nText('McuStudio'),
              },
              WorkbenchEntryButton
            )
          )
          workbenchRightbarOpen = function () {
            try {
              if (ctx.layout && typeof ctx.layout.openRightbar === 'function') ctx.layout.openRightbar(true, false)
              ctx.sidebarRight.openTab(WORKBENCH_TAB_KIND)
            } catch (error) {
              console.warn('[mcustudio-gui] 打开右栏工作台失败：' + String((error && error.message) || error))
            }
          }
        }
        ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            { name: 'settings.section', id: 'mcustudio-account', order: 30, label: () => i18nText('McuStudio 账号') },
            SafeAccountI18n
          )
        )
      }
    }
  }
})
