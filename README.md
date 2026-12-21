# dsh-mcustudio-gui

The **McuStudio workbench** inside [DeepSeek Harness](https://github.com/deepseek-ai/dsh): a sidebar panel and main
column driven by the McuStudio VS Code extension's bridge.

- **Peripheral tree** — grouped peripherals, searchable, resizable, expand/collapse all, parameter forms with enum
  dropdowns and live write-back to the `.mcustudio` project
- **Pins** — pin allocation matrix and available alternate functions
- **Clock** — clock tree cells and derived frequencies
- **FreeRTOS middleware** — multi-branch configuration tables (hooks, trace, queue registry, memory, tasks)
- **Build / flash / debug entry points** — generate, build and flash jobs with coloured logs; project open/close/switch
- **Serial** — a serial monitor and RTT channel inside the right sidebar
- English / Chinese UI, following the DSH locale

## Install

```sh
dsh plugin add github:mudlife/dsh-mcustudio-gui
```

This plugin is a UI in front of the McuStudio VS Code extension, so it needs the extension's bridge file
(`dist/mcstudio-bridge.cjs`, built with `node esbuild.mjs` in the extension checkout). The first time you open the
panel it shows a setup page: fill in `bridgeModule` (or `extensionRoot`) and save — the value is written to
`bridge.config.json` and the bridge reloads immediately, no restart needed. Without a bridge the panel stays on the
setup page.

The project pointer (`.mcustudio` path) can stay empty: open a project from the panel when you need one. The same
values are also read from the environment: `MCUSTUDIO_BRIDGE` (= `_MODULE`), `MCUSTUDIO_POINTER` (= `_PATH`),
`MCUSTUDIO_MCP` (= `_SERVER`), `MCUSTUDIO_ROOT`.

Note: chip catalog and project creation need a McuStudio account; without one, an already opened project is still
readable.

## License

MIT (see `LICENSE`); third-party notices in `THIRD-PARTY-NOTICES.md`.
