# cunzai-kit 公共组件库 Monorepo 开发与维护规则

本仓库（本地路径 `D:\Users\cunzai-kit`，单一 GitHub 仓库）是独立、零业务耦合的前端公共组件库 Monorepo，服务于存在小站（`portfolio-server`）、拆书帮（`chaishubang`）及后续任意前端项目。

## 子包清单（`packages/*`）

- `packages/markdown`（包名 `cunzaimarkdown`）：零框架依赖、严格 CSP 合规的双模 Markdown 编辑器与安全阅读渲染组件（已内嵌消费 `cunzai-table-layout` 实现阅读态与编辑态表格自适应最小行高列宽）。
- `packages/table-layout`（包名 `cunzai-table-layout`）：零运行时依赖的表格内容自适应最小行高列宽算法内核（`./core`）、原生 HTML 表格适配（`./dom`）、Ant Design 5 适配与全局观测器（`./antd`）及可选 React 薄封装（`./react`）。

## 强制约束

1. **零业务耦合**：禁止在本仓库写入任何具体业务项目的接口地址、权限逻辑、数据库字段或特定行业写死文案。业务定制必须通过 `options`（类名、文案词典、`uiAdapter`、异步回调）或 CSS 变量注入。
2. **严格 CSP 合规**：
   - Tiptap 固定 `injectCSS: false`；
   - 禁止输出内联 `onclick=` / `onerror=` 等事件属性与内联 `style="..."` 字符串属性（动态尺寸/定位仅通过 CSSOM 操作）；
   - 禁止任何第三方 CDN 外链依赖；
   - 阅读端坚持 `marked + DOMPurify` 单一安全防线，始终剥离用户手写裸 `<iframe>`/`<script>`/`<svg>`/`<style>`，第三方视频一律走白名单 Click-to-Play 门面与强沙箱。
3. **三态往返逐字保真**：`cunzaimarkdown` 原始 Markdown 为唯一权威格式；表格列宽算法仅作用于 `NodeView` 视觉层，严禁向 Markdown 源码写入 `<colgroup>` 或脏 HTML；无编辑时必须 100% 字节级恒等。
4. **交付前必跑门禁**：
   ```powershell
   npm.cmd run verify
   ```
   必须全部通过（全部子包构建 + TypeScript 类型检查 + 全量自动化测试），且使用精确 `git add <文件>` 提交。
5. **跨项目协同**：任何上游变更同步回下游业务项目必须遵守 `.agents/skills/md-editor-upstream/SKILL.md`，通过 `npm.cmd run sync:site` / `npm.cmd run sync:csb` 生成带 SHA256 的 `manifest.json`。
6. **版本号管理**：各子包独立维护版本；默认只能递增最低位版本号（补丁位 `x.y.Z`）；主版本号（`X`）与次版本号（`Y`）严禁自行递增，必须由用户明确决定后方可修改。
