# 变更记录（mcustudio-gui）

## 0.110.0

### 新增

- 引脚视图支持芯片**内部引脚**（模板 `pins[].dir === "internal"`，如电源/晶振/内部信号）：单独一组显示在封装体下方，按引脚号排序

### 修复

- QFP 视图上下排引脚压到封装体 / 底部工具栏（预留高度从 +90 提到 +220；封装体尺寸按引脚数自适应）
- 内部引脚网格的样式（小号标签、换行、最大高度 96px 可滚动）

## 0.109.0

### 新增

- **首次使用引导页**：`bridgeModule` 为空时插件照常加载，面板整页换成配置引导页（`bridgeModule` / `extensionRoot` / `pointerPath` + 保存），
  保存后 Host 写回 `bridge.config.json` 并**热重载桥**，不用重启 DSH。接口：`GET/POST /mcustudio/api/v3/setup`
- FreeRTOS 中间件配置的**多分支页签**（按 `*.head` / `*.body` 具名子表渲染，之前误判为 3 行 × 0 列）
- 表格行删除（`×`，写 `global-tableDel` 节点）
- 外设树可拖拽调整宽度、全部展开 / 全部折叠
- 编译日志按级别着色；日志面板级别过滤与独立滚动
- `npm run verify:i18n`：按运行时真实规则（精确匹配 + 结构化片段）评估覆盖率，`--strict` 时未覆盖即失败

### 改进

- **i18n 收尾**：词典 585 条 + 26 个结构性片段（只用于动态拼接串，不再把整本词典做子串替换，避免误翻数据）；翻译结果缓存；超长串（日志/描述块）不翻译
- **Host 错误消息英文化**：45 条精确映射 + 13 条前缀规则（`工程文件不存在：X` → `Project file not found: X`）+ 4 条正则（`未知动作 flash2（仅支持 …）` → `Unknown action flash2`）
- 客户端拼接前缀（`读取失败：` + Host 文案）纳入结构性片段，整句一起换
- 发布链：`build-release.mjs` 自动把 `bridge.config.json` 里的本机绝对路径清空并加说明，附 `RELEASE-MANIFEST.json`

### 修复

- `bridge.config.json` 带 BOM 时 `JSON.parse` 失败
- 桥模块改动后 Host 仍用旧缓存（按 mtime 重新 require）
- 保存引导页配置时把 `mcpServer` / `authMode` 清空（改为以磁盘现有配置为基底）
- 面板文案切换语言不刷新（改读 `ctx.locale.active` + 重渲染 + 轮询）

### 工程

- 发布物：9 个文件（`client.js` 约 490 KB）、`mcustudio-gui-0.109.0.zip`
- LICENSE（MIT）+ THIRD-PARTY-NOTICES
