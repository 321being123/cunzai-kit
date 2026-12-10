---
name: md-editor-upstream
description: "收到涉及共享公共组件库 cunzai-kit（Markdown 编辑器/阅读渲染 cunzaimarkdown、全局表格自适应列宽算法 cunzai-table-layout）的反馈、Bug、样式调整或功能需求时必须调用：先区分上游内核与业务壳子，内核问题一律回 D:\\Users\\cunzai-kit 源码修复、补单测、升版本并同步产物，严禁直接修改业务项目 vendor 生成物。"
---

# cunzai-kit 公共组件库上游修复与跨项目同步（唯一权威流程）

适用：任何消费 `cunzaimarkdown` 或 `cunzai-table-layout` 的业务项目（当前包含**存在小站 `portfolio-server`** 与 **拆书帮 `chaishubang`**）中，凡涉及 Markdown 编辑/阅读渲染（含表格/公式/视频/斜杠菜单/往返保真）或全站表格内容自适应列宽算法的 Bug、线上反馈与增强需求。

## 铁律

- **只改源头，不改副本**：严禁直接编辑业务项目 `vendor/cunzaimarkdown/` 或 `vendor/cunzai-table-layout/` 下的生成产物（包括 `.js`、`.css`、`.cjs`、`.tgz` 和 `manifest.json`）。任何手工篡改都会被下游 SHA256 门禁拦截。
- **单仓多包，零业务耦合**：`D:\Users\cunzai-kit` 严禁引入任何业务项目的接口路径、鉴权逻辑、数据库表名或特定行业硬编码文案；业务差异一律通过 `options` 或 CSS 变量注入。
- **单向独立演进，不私自扰动未打开项目**：在项目 A 修复并同步后，只在交接汇报中提醒项目 B 的当前版本滞后情况，未经用户要求不私自修改未参与本次任务的项目 B。

## 执行步骤

1. **分诊归属**：
   - `packages/markdown`（`cunzaimarkdown`）：编辑器/阅读渲染内核、光标与 IME、往返保真、斜杠菜单、工具栏、视频门面、XSS 净化、Markdown 内嵌表格排版；
   - `packages/table-layout`（`cunzai-table-layout`）：全局表格自适应最小行高算法核心、原生 DOM 测宽引擎、AntD 5 适配器与观测器；
   - **业务项目壳子**：OSS/附件上传、业务权限、Antd Modal/Message 桥接、业务专属类名传入（如 `csb-table-nowrap`）。
2. **在 `D:\Users\cunzai-kit` 修复并验证**：
   - 补回归单测至对应子包的 `test/`；
   - 仅递增对应子包 `packages/<name>/package.json` 的补丁位版本号（`x.y.Z`）；
   - 运行完整门禁：
     ```powershell
     Set-Location "D:\Users\cunzai-kit"
     npm.cmd run verify
     ```
3. **同步产物回当前业务项目**：
   - 拆书帮（同时同步 `cunzai-table-layout` 与 `cunzaimarkdown`，或用 `--pkg` 指定单包）：
     ```powershell
     Set-Location "D:\Users\cunzai-kit"
     npm.cmd run sync:csb -- --target "<拆书帮目录或 worktree>"
     ```
     同步后在拆书帮 `frontend/` 强制重装本地 tarball 以同步刷新 `node_modules` 与 `package-lock.json` 的 `version`/`integrity`：
     ```powershell
     npm.cmd install --force file:vendor/cunzai-table-layout/cunzai-table-layout.tgz file:vendor/cunzaimarkdown/cunzaimarkdown.tgz
     npm.cmd run build
     ```
     并在根目录跑 `node scripts/check-knowledge.mjs`。
   - 存在小站（`portfolio-server`）：
     ```powershell
     Set-Location "D:\Users\cunzai-kit"
     npm.cmd run sync:site -- --target "<存在小站目录或 worktree>"
     ```
4. **收尾汇报**：交代归属、子包版本变更（`v旧 → v新`）、上游提交 SHA、回归测试结果，并提醒另一消费项目的同步版本状态。
