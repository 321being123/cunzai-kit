# cunzaimarkdown 开发与维护规则

本仓库是独立、零框架依赖的 Markdown 双模编辑器与安全阅读渲染组件库，服务于存在小站（`portfolio-server`）、拆书帮（`chaishubang`）及后续任意前端项目。

## 强制约束

1. **零业务耦合**：禁止在本仓库写入任何具体业务项目的接口地址、权限逻辑、数据库字段或特定行业写死文案。业务定制必须通过 `options`（`labels` / `calloutLabels` / `uiAdapter` / 异步回调）或 `--cme-*` CSS 变量注入。
2. **严格 CSP 合规**：
   - Tiptap 固定 `injectCSS: false`；
   - 禁止输出内联 `onclick=` / `onerror=` 等事件属性与内联 `style="..."` 字符串属性（动态定位只通过 CSSOM `el.style.transform`）；
   - 禁止任何第三方 CDN 外链依赖；
   - 阅读端坚持 `marked + DOMPurify` 单一安全防线，始终剥离用户手写裸 `<iframe>`/`<script>`/`<svg>`/`<style>`，第三方视频一律走白名单 Click-to-Play 门面与强沙箱。
3. **三态往返逐字保真**：原始 Markdown 为唯一权威格式；无编辑时必须 100% 字节级恒等；局部编辑时未触碰顶层块必须原样回放源码切片。
4. **交付前必跑门禁**：
   ```powershell
   npm.cmd run verify
   ```
   必须全部通过（构建 + TypeScript 类型检查 + 全量自动化测试），且使用精确 `git add <文件>` 提交。
5. **跨项目协同**：任何上游变更同步回下游业务项目必须遵守 `.agents/skills/md-editor-upstream/SKILL.md`，通过 `npm.cmd run sync:site` / `npm.cmd run sync:csb` 生成带 SHA256 的 `manifest.json`。
6. **版本号管理**：默认只能递增最低位版本号（补丁位 `x.y.Z`）；主版本号（`X`）与次版本号（`Y`）严禁自行递增，必须由用户明确决定后方可修改。
