# 第三方声明 / Third-Party Notices

本仓库的插件（`@local/gdb-debug`、`@local/mcustudio-gui`）在运行时包含下列第三方代码。
自有代码以仓库根目录的 `LICENSE`（MIT）授权。

## 随产物分发的第三方代码

### monaco-editor

- 版本：`0.52.x`
- 许可：MIT
- 版权：Copyright (c) 2016 - present Microsoft Corporation
- 位置：打包进 `bundles/gdb-debug/client.js`（源码编辑器；`mcustudio-gui` 不含）
- 源码：https://github.com/microsoft/monaco-editor

```
The MIT License (MIT)

Copyright (c) 2016 - present Microsoft Corporation

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 仅在构建期使用（不随产物分发）

| 依赖 | 许可 | 用途 |
|---|---|---|
| `esbuild` | MIT | 打包 Monaco 进 `client.js` |
| `monaco-editor`（devDependency） | MIT | 同上 |

## 由宿主提供（不打包、不随产物分发）

| 组件 | 说明 |
|---|---|
| React / ReactDOM | 由 DSH 客户端模块表提供，插件以 `require('react')` 取用 |
| DSH 客户端运行时的 Cordis 服务（slots / sidebarRightTabs / locale 等） | 由宿主提供 |

## 硬件工具链（外部程序，仅调用不打包）

`gdb-debug` 通过子进程调用用户自行安装的 `pyocd` / `openocd` / `JLinkGDBServerCL` /
`arm-none-eabi-gdb`；这些程序各自遵循其自身许可（GPL / Apache-2.0 / SEGGER 条款等），
本仓库不包含也不重新分发它们。
