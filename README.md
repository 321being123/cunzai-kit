# cunzaimarkdown

独立、零框架依赖、严守 CSP 的双模 Markdown 编辑器与安全阅读渲染引擎。

## 核心特性

- **双模编辑 + 往返逐字保真**：Tiptap Headless（ProseMirror）所见即所得 + 分屏预览 + 纯源码三态切换；无编辑时 100% 字节级保留原文，局部编辑时未触碰块与复杂 HTML 块（如合并单元格表格）原样保护。
- **单次安全渲染（阅读端零编辑器体积）**：`marked` + `DOMPurify` 单一防线，支持 KaTeX MathML（零字体、零内联 `style`）、高亮 `==...==`、脚注 `[^1]`、Callout 提示块、宽表拖拽横滑、代码块一键复制、图片灯箱、原生目录大纲与 `@media print` 打印导出 PDF。
- **第三方视频流安全嵌入**：白名单支持 B站、腾讯视频、优酷、YouTube，首屏 Click-to-Play 门面零外网请求，点击按需挂载受控沙箱 `<iframe>`，常驻原站跳转兜底链接。
- **全技术栈通用**：同时产出 ESM（React / Vue / Vite / Next.js）、CJS（Node 后端）、浏览器 IIFE 单文件包（传统 HTML / 存在小站）、独立 CSS 与 React 18/19 薄封装组件，且内置零依赖默认弹窗（可由宿主通过 `uiAdapter` 接管）。

## 快速使用

### 1. React / Vite / TypeScript 项目（如拆书帮）

```tsx
import { useRef } from 'react';
import { MarkdownEditor, MarkdownReader, type MarkdownEditorHandle } from 'cunzaimarkdown/react';
import { renderMathML } from 'cunzaimarkdown/katex';
import 'cunzaimarkdown/reader.css';
import 'cunzaimarkdown/editor.css';

export function MyDocEditor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<MarkdownEditorHandle>(null);
  return (
    <MarkdownEditor
      ref={ref}
      value={value}
      onChange={onChange}
      renderMathML={renderMathML}
      onUploadImage={async (file) => {
        // 接入宿主项目上传接口（如 OSS / 本地附件）
        return { url: '/uploads/example.webp' };
      }}
    />
  );
}
```

### 2. 无打包 HTML / 传统项目（如存在小站）

```html
<link rel="stylesheet" href="/vendor/cunzaimarkdown/reader.css">
<link rel="stylesheet" href="/vendor/cunzaimarkdown/editor.css">
<script src="/vendor/cunzaimarkdown/katex-mathml.iife.min.js"></script>
<script src="/vendor/cunzaimarkdown/reader.iife.min.js"></script>
<script src="/vendor/cunzaimarkdown/editor.iife.min.js"></script>
<script>
  const editor = window.CunzaiMarkdownEditor.create(document.getElementById('editor'), {
    preset: 'full',
    value: '# Hello',
    uiAdapter: { openModal: window.projectModal, prompt: window.projectPrompt },
  });
</script>
```

## 本地构建、测试与跨项目同步

```powershell
npm.cmd run verify      # 构建 + 类型检查 + 全部回归测试
npm.cmd run sync:site   # 同步产物与 SHA256 清单到存在小站
npm.cmd run sync:csb    # 打包本地 tarball 与 SHA256 清单同步到拆书帮
```

打开 `demo/index.html` 即可在浏览器离线体验完整编辑、预览与导出能力。
