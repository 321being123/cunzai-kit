# cunzai-kit

零业务耦合、严格 CSP 合规的前端公共组件库 Monorepo（单一 GitHub 仓库），服务于拆书帮（`chaishubang`）、存在小站（`portfolio-server`）及后续任意前端项目。

## 子包一览

| 子包目录 | npm 包名 | 当前版本 | 职责说明 |
| --- | --- | --- | --- |
| `packages/markdown` | `cunzaimarkdown` | `1.0.15` | 零框架双模 Markdown 编辑器 + 安全阅读渲染（Tiptap Headless + 无损往返 + MathML KaTeX + 沙箱视频门面 + 阅读/编辑态内嵌自适应表格） |
| `packages/table-layout` | `cunzai-table-layout` | `1.0.0` | 零依赖表格内容自适应最小行高列宽算法内核（`./core`）、原生 HTML 表格引擎（`./dom`）、Ant Design 5 全局适配与观测器（`./antd`）、React 观测组件（`./react`） |

## 常用命令

```powershell
# 全量构建 + TypeScript 类型检查 + 全量回归单测
npm.cmd run verify

# 同步到拆书帮（默认同步 cunzai-table-layout 与 cunzaimarkdown，可用 --pkg 指定单包）
npm.cmd run sync:csb -- --target "D:\Users\chaishubang-worktrees\<任务slug>"

# 同步到存在小站
npm.cmd run sync:site -- --target "D:\Users\存在小站\portfolio-server"
```
