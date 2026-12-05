---
name: md-editor-upstream
description: "收到涉及 Markdown 编辑器、所见即所得、分屏预览、斜杠菜单、公式渲染、第三方视频嵌入、排版/往返保真、代码块复制、图片灯箱或阅读渲染的线上反馈、Bug 或功能需求时必须调用：先分诊归属（编辑器内核 vs 业务壳子），内核问题一律回 D:\\Users\\cunzaimarkdown 源码修复、补单测、升版本并同步产物，严禁直接修改业务项目 vendor 生成物。"
---

# Markdown 编辑器上游修复与跨项目同步（唯一权威流程）

适用：任何消费 `cunzaimarkdown` 的业务项目（当前包含**存在小站 `portfolio-server`** 与 **拆书帮 `chaishubang`**）中，凡涉及 Markdown 编辑、预览、渲染、公式、视频嵌入、斜杠菜单或排版样式的 Bug、线上反馈与增强需求。

不适用：与 Markdown 编辑器和渲染完全无关的业务需求。

## 铁律

- **只改源头，不改副本**：严禁直接编辑业务项目 `vendor/cunzaimarkdown/` 下的生成产物（包括 `.js`、`.css`、`.cjs`、`.tgz` 和 `manifest.json`）。任何手工篡改都会被下游 SHA256 门禁拦截。
- **不耦合业务**：`D:\Users\cunzaimarkdown` 严禁引入任何业务项目的接口路径、鉴权逻辑、数据库表名或特定行业硬编码文案；业务差异一律通过 `options`（`labels` / `calloutLabels` / `uiAdapter` / `onUploadImage` 等）或 CSS 变量（`--cme-*`）注入。
- **单向独立演进，不私自扰动未打开项目**：在项目 A 修复并同步后，只在交接汇报中提醒项目 B 的当前版本滞后情况，未经用户要求不私自修改未参与本次任务的项目 B。

## 执行步骤

### 1. 先分诊问题归属（内核 vs 业务壳子）

| 归属 | 典型现象 | 处理位置 |
| :--- | :--- | :--- |
| **编辑器内核（上游）** | 光标跳动/IME 吞字、三态切换丢格式、斜杠菜单、工具栏按钮、表格/公式/脚注/Callout 排版、视频白名单与门面播放、XSS 净化、代码块复制、图片灯箱、原生 PDF 打印、内置弹窗、通用 CSS 与移动端编辑器响应 | **`D:\Users\cunzaimarkdown`** |
| **业务壳子（当前项目）** | 图片上传后端存储（存在小站受控附件 / 拆书帮阿里云 OSS）、防盗链外链转存接口、`b23.tv` 短链服务端解析、文章保存幂等与乐观锁、草稿箱、权限控制、自定义弹窗桥接（`projectModal` / Antd `Modal`）、业务文案词典、历史 HTML 兼容转换 | **当前业务项目** |

若同时涉及两侧，先修上游内核并同步产物，再修业务壳子。

### 2. 在上游仓库 `D:\Users\cunzaimarkdown` 修复并验证

1. 核对 `D:\Users\cunzaimarkdown` 的 `git status`（不覆盖他人未提交改动）。
2. 在 `src/` 对应模块修复根因，遵守严格 CSP 约束（零外部 CDN、零内联 `style=` / `onclick=`、`injectCSS: false`）。
3. **强制补一条针对本次问题的回归单测**到 `test/`，确保先复现/覆盖边界再通过。
4. 递增 `package.json` 版本号：**默认只能递增最低位版本号（补丁位 `x.y.Z`）**；主版本号（`X`）与次版本号（`Y`）严禁自行递增，必须由用户明确确认后方可修改。
5. 运行完整验证：
   ```powershell
   Set-Location "D:\Users\cunzaimarkdown"
   npm.cmd run verify
   ```
   必须同时通过：`build`（多格式构建与 `dist/manifest.json`）+ `check:types`（TypeScript 声明检查）+ `test`（全量回归测试）。
6. 精确 `git add` 提交上游改动（由用户确认或按协作约定推送至 `https://github.com/321being123/cunzaimarkdown`）。

### 3. 同步产物回当前业务项目

- **存在小站（`portfolio-server`）**：
  ```powershell
  Set-Location "D:\Users\cunzaimarkdown"
  npm.cmd run sync:site -- --target "<当前任务持有的 portfolio-server 目录或 worktree>"
  ```
- **拆书帮（`chaishubang`）**：
  ```powershell
  Set-Location "D:\Users\cunzaimarkdown"
  npm.cmd run sync:csb -- --target "<当前任务持有的 chaishubang 目录或 worktree>"
  ```
  同步后在拆书帮 `frontend/` 执行 `npm.cmd install`（从本地 tarball 刷新 `node_modules/cunzaimarkdown`）并运行 `npm.cmd run build`。

### 4. 下游项目关联回归与收尾

1. 在当前业务项目跑受影响的关联回归与知识门禁（含 `vendor/cunzaimarkdown/manifest.json` SHA256 完整性校验）。
2. 收尾汇报中必须明确交代：
   - 问题归属判定（上游内核 / 业务壳子 / 两者兼有）；
   - `cunzaimarkdown` 版本变化（`v旧 → v新`）与上游提交 SHA；
   - 新增回归测试名称与验证结果；
   - **跨项目提醒**：另一消费项目当前 `manifest.json` 版本号，提示可在其下次迭代时执行 `sync:site` 或 `sync:csb` 顺手升级。
