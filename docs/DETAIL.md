# McuStudio 工作台

把 McuStudio 的芯片工程工作台接进 DeepSeek Harness：右侧栏一个页签，三栏界面（外设树 / 配置 / 引脚或时钟），
配置的控件类型、禁用态、枚举值与写入语义和 McuStudio VS Code 扩展**同一套实现**（直接吃扩展产出的节点树）。

不需要在 VS Code 里操作：面板里点、或直接跟 Agent 说「USART1 改成 9600」，两边改的是同一份工程文件。

## 组成

| 半 | 文件 | 作用 |
|---|---|---|
| Client | `client.js`（由 `client-src/` 分片拼接） | 右栏「McuStudio」页签、会话头部入口、三栏工作台、账号/新建工程弹窗、串口控制台；运行时中英文翻译 |
| Host | `index.js` | 前缀路由 `/mcustudio/api/v3`，带 token 校验 + 串行队列，转发到 bridge |
| 桥 | `bridge.config.json` → `bridgeModule` | 指向扩展产出的 `dist/mcstudio-bridge.cjs` |
| 构建 | `build-client.mjs` | 拼接 `client-src/*.js` → `client.js`；支持 `--check` 校验产物是否落后于分片 |

链路：

```
面板 fetch → /mcustudio/api/v3/*
           → Host index.js（token 门 + 串行队列）
           → dist/mcstudio-bridge.cjs
           → 扩展 src/mcp/tools/*（与 MCP 工具同一实现，没有第二份逻辑）
```

## 界面与入口

- **右栏页签**：会话头部 `McuStudio` 按钮 → 右侧栏打开工作台（`sidebarRightTabs` 的 `mcustudio-workbench-pane`）
- **三栏**：外设树（可拖拽宽度）/ 配置面板 / 右侧伴随栏（引脚或时钟，可折叠）
- **窄宽度**：右栏被拖窄时保持三栏但按容器查询压缩；伴随栏可用 `引脚` / `时钟` 按钮切换，再点一次收起

## 功能

**工程**

- 新建（走公开芯片库选型）、打开（手填 `.mcustudio` 路径或从最近列表选）、关闭、切换
- **工作区自动关联**：面板关闭态时按当前 DSH 工作区目录自动找工程（先查映射，再浅层扫描 `*.mcustudio`）；
  找到多个时弹候选列表；「关联到当前工作区」把目录→工程写进映射
- 存储：工程指针 `bridge.config.json` 的 `pointerPath`；工作区映射 `~/.mcustudio-workspaces.json`；最近工程 10 条

**外设树与配置**

- 树：搜索、分组折叠、全部展开/折叠、宽度可拖
- 配置：顶部 `Mode` 卡片（选模式即启用外设），下面 `Parameter` / `GPIO` / `NVIC` / `DMA` 页签
- **中间件类外设**（FreeRTOS 等）没有 `Parameter` 分支，按模板的多个顶层分支成页签
  （Config Parameters / Include Parameters / Tasks and Queues / Timers and Semaphores …）
- 表格型节点（任务表、队列表、堆用量等）渲染成可编辑表格
- 改动即时写入工程文件，下次「生成」生效；字段带 `options` 时校验枚举值

**引脚**

- 矩阵按封装自适应（`/pin_matrix` 返回每个引脚的 `dir`，左/右/上/下四边按脚号顺时针排布）
- `矩阵 / 表格` 切换、搜索、缩放（`适应 / + / -`）、拖动平移
- 点引脚弹出功能菜单：分配 AF / 解绑 / 共享组；底部显示已分配数量

**时钟**

- 时钟图（PLL/分频拓扑），有 options 的单元格可下拉改值，改完写回工程

**生成 / 编译 / 烧录**

- 生成前先查 SDK 版本（本地 `.../<serial>_SDK/md5` vs 远端 `chipConfig/download`），有更新先下载替换再生成；
  检查/更新失败**不阻断生成**，只在提示条说明
- 模板更新检测（本地 `chip-template/md5` vs `chipTemplate/{vendor}`），顶栏 `模板可更新` 可一键更新
  （下载 → 7z/zip 解压 → 校验 `core/build/index.cjs` → 原子替换 → 重置 bridge）
- 烧录直接使用现有产物（不重新编译）；整片擦除需确认

**构建日志**

- `输出` / `问题` 两个 tab；`全部 / 错误 / 警告` 过滤；分级配色；复制、清空
- 底部把手可点击展开或向上拖拽调高

**串口 / RTT**

- 串口：端口列表与自定义、波特率、HEX 发送、周期发送、追加 CRLF、DTR/RTS 拉高策略、日志导出为 txt
- 波形：按行解析数字（裸数字 / `temp:25.3` / `TEMP=45 TH=60`），通道命名、单位、量程、窗口统计；
  姿态模式支持 roll/pitch/yaw 或四元数
- RTT：通道与 TCP 端口、读写（需固件集成 SEGGER RTT）

**环境检测**：CMake / ninja / arm-gcc / pyocd / gdb 五项；缺失项可一键安装（cmake+pyocd），arm-gcc 需手动装

**账号与芯片目录**：登录 / 注册（职位、公司、行业、国家、省州级联）/ 找回密码；芯片目录与新建工程需要账号

**调试台**：独立于 gdb-debug 的轻量调试入口（起停、单步、断点、变量），复用同一套会话方法

## 对话里改工程（Agent 工具）

面板与 Agent 共用桥接层，所以「说出来」也能改：

| 你说 | Agent 调用 |
|---|---|
| 「USART1 改成 9600」 | `get_peripheral_config(USART1)` → `set_peripheral_config(USART1.BaudRate.value=9600)` |
| 「PA2 配成 USART1_TX」 | `get_pin_options(PA2)` → `set_pin_config(PA2, USART1_TX)` |
| 「SYSCLK 用 PLL x8」 | `get_clock_tree()` → `set_clock_config(...)` |
| 「打开 DEMO 工程」 | `open_project(file)` |

- 面板每 **2 秒**轮询 `/project/state` 的 `mtimeMs`，发现变化就静默刷新并提示「已同步对话/外部修改」
- 工具清单见 MCP server（工程管理 / 模板 SDK / 芯片选型 / 外设开关 / 批量写入 / 交付链 / 串口 RTT / 环境）
- **新增的 MCP 工具要在 DSH 会话重启后才会被 Agent 枚举到**

## 配置

`bridge.config.json`：

| 字段 | 说明 |
|---|---|
| `pointerPath` | 一行 `.mcustudio` 工程路径（GUID / 绝对路径） |
| `bridgeModule` | 扩展 bridge 产物路径（`.cjs`） |
| `extensionRoot` | 扩展仓库根目录（可选，用于找 7za/bin） |
| `mcpServer` | MCP server 产物路径（可选） |
| `authMode` | 鉴权模式（`compat` 等） |

宿主环境变量覆盖：`MCUSTUDIO_BASE_API`（后端地址）、`MCUSTUDIO_7ZA`（7za 路径）；
路径类还支持 `MCUSTUDIO_BRIDGE`（= `_MODULE`）、`MCUSTUDIO_MCP`（= `_MCP_SERVER`）、
`MCUSTUDIO_POINTER`（= `_PATH`）、`MCUSTUDIO_ROOT`（填了可自动推导 bridge/mcp）。

**首次使用（引导页）**：`bridgeModule` 为空时插件照常加载，面板整页换成配置引导页
（两个输入框 + 「保存并启用」），保存后 Host 会写回 `bridge.config.json` 并**热重载桥**——
不需要重启 DSH。引导页只改三个路径，`mcpServer` / `authMode` 等其它键保持原值。
接口：`GET /mcustudio/api/v3/setup`（当前生效值与提示）、`POST /setup`（校验路径存在后写入并重载）。

> ⚠️ 默认值里带有开发机的**绝对路径**。发布/换机器时请改成相对路径或环境变量，否则面板会指向不存在的目录。
> `npm run build:release` 产出的 `dist-release/bridge.config.json` 已经把这些路径清空，只留字段与说明。

## 面板 API（外部工具可直接调）

前缀 `/mcustudio/api/v3`，请求需带面板注入的 token（浏览器同源可免）。分组：

| 分组 | 端点 |
|---|---|
| 工程 | `project`、`project/state`、`project/open`、`project/close`、`project/create`、`project/switch`、`project/recent`、`project/auto`、`project/associate`、`project/export`、`project/import`、`project/raw`、`project/update` |
| 外设 | `peripherals`、`peripheral_tree`、`peripheral`、`enable`、`enabled_map`、`node_prop`、`gpio_mode` |
| 引脚 | `pins`、`pin_matrix`、`pin`、`pin_options` |
| 时钟 | `clock`、`clock_graph` |
| 芯片库 | `chips`、`chips/search`、`chips/detail`、`chips/tree`、`chips/params` |
| 账号 | `auth/status`、`auth/login`、`auth/logout`、`auth/register`、`auth/reg_options`、`auth/reg_children`、`auth/reset_password`、`auth/send_code` |
| 串口 / RTT | `serial/list`、`serial/open`、`serial/read`、`serial/write`、`serial/status`、`serial/plot`、`serial/signals`、`serial/stream`、`serial/close`、`rtt/open`、`rtt/read`、`rtt/write`、`rtt/close` |
| 交付链 | `action`、`action/async`、`action_intent`、`job/status`、`job/cancel`、`flash/erase`、`flash/reset`、`probe/info` |
| 环境 | `env/check`、`env/install`、`health`、`sdk/status`、`sdk/update`、`template/status`、`template/update` |
| 文件 | `fs/list`、`fs/find`、`fs/pick_dir`、`fs/pick_file`、`source/tree`、`source/file`、`source/save`、`source/def` |

## 本地化（中 / 英）

- 词典在 `client-src/01a-i18n.js`（约 585 条），**在元素创建处翻译**（`h` 包装），所以组件内部生成的文案也覆盖
- 跟随 DSH 界面语言（`ctx.locale` 的 `active`）；`en*` → 英文，其余中文；中文模式不做任何替换（零开销）
- 控制台调试：`__MCUSTUDIO_I18N__.probe()` 看探测结果与构建戳，`.set('en')` 切英文并刷新
- 覆盖情况：源码里 652 处中文字面量已全部有英文映射（`npm run verify:i18n` 严格模式会拦未覆盖项）
- **Host 错误文案**：Host 仍返回中文，英文界面在 `fetchJson`/`postJson` 这一层用 `translateHostMessage()` 换掉——
  45 条精确映射 + 13 条前缀规则（`工程文件不存在：X` → `Project file not found: X`）+
  4 条正则规则（`未知动作 flash2（仅支持 …）` → `Unknown action flash2`）；未匹配的原样返回
- 客户端拼接前缀（`读取失败：` + Host 文案）也进了结构性片段表，所以整句能一起换掉
- 数据里的中文（模板描述、后端业务数据）不翻译

## 界面速查

- 顶栏：`生成` / `编译` / `烧录` / `⋯`（环境检查、工程管理、模板更新、关闭工程）/ `引脚` `时钟` / `可编辑`
- 外设树：搜索框右侧两个按钮 = 全部展开 / 全部折叠；树与配置之间可拖拽
- 引脚视图：状态与搜索、`矩阵/表格`、缩放在**同一行**（底部）；点引脚弹功能菜单
- 配置面板：说明区只在选中字段时出现，不再常驻提示条
- 日志：`输出/问题` 切换，支持复制、清空、拖拽调高
- 构建戳：`client.js` 里的 `MS_CLIENT_BUILD`，用于确认页面跑的是哪一版

## 限制

- 依赖扩展产物（`dist/mcstudio-bridge.cjs`）：扩展未构建或路径不对时，面板会整页换成**配置引导页**（填 `bridgeModule` / `extensionRoot` 保存即热加载）；
  若路径能加载但目录读不到，才会停在「无法读取目录 / 桥接失败」
- 工程指针模式下只能操作一个工程；固定 `--project` 模式时 `open/close/create` 会明确报错
- 芯片目录与新建工程需要 McuStudio 账号；未登录时只有已打开工程可读
- 模板/SDK 下载走网络，几十秒级；下载期间不阻塞其它请求（在 bridge 串行队列之外）
- 烧录依赖外部烧录链（pyOCD/OpenOCD 或扩展自带链），面板只负责触发与显示
- 中英文之外的界面语言不支持（词典只有 zh/en）

## 已验证范围

| 类别 | 结论 |
|---|---|
| 工程 | 打开 / 关闭 / 切换 / 最近列表 / 工作区自动关联（0/1/多个候选）均实测 |
| 账号 | 登录状态、芯片树（未登录空 / 登录后 20 厂商 / Puya 43 系列）、注册路由连通 |
| 外设配置 | `set_peripheral_config`（USART1 波特率 115200↔9600）、`set_peripheral_enable`（SPI1）写后还原 |
| 时钟 | `set_clock_config`（PLL_MUL PLLMUL8/PLLMUL2）写后还原 |
| 模板 / SDK | Puya 模板 6.1 MB 原子更新；SDK V0.5.7 977 KB 更新后生成 940 文件 |
| 引脚 | LQFP48 实测四边各 12 脚，矩阵不错位 |
| 界面 | 右侧栏页签、三栏、拖拽调宽、全展开/折叠、构建日志分级、串口收发均用过 |
| 本地化 | 640/640 中文字面量有英文映射；英文界面在 DSH 切 en 后生效 |

## 故障排查

| 现象 | 原因 / 处理 |
|---|---|
| 面板空白或「无法读取目录」 | `bridge.config.json` 的 `bridgeModule` / `extensionRoot` 路径不对，先构建扩展 |
| 「没有打开的工程」 | 指针为空：用「打开工程」选 `.mcustudio`，或让工作区自动关联生效 |
| 写入无反应 | 工程只读 / 未登录 / token 缺失；看面板右上角 `可编辑` 与提示条 |
| 模板或 SDK 更新失败 | 网络或 7za 缺失（`MCUSTUDIO_7ZA` 可指定）；失败不阻断生成 |
| Agent 调不到新工具 | MCP 工具在会话启动时枚举，重启 DSH 会话 |
| 英文界面没生效 | 控制台 `__MCUSTUDIO_I18N__.probe()` 看 `active`；`build` 不是最新说明浏览器跑的是旧包 |
