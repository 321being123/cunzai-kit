// 独立共享双模 Markdown 编辑器（Tiptap Headless + 分屏/源码）
// 零框架依赖、零外链、严格 CSP 合规（injectCSS: false，零内联 onclick / style 属性）
// 所有网络请求（图片上传/外链转存/b23短链解析）通过 options 回调注入，内部零 fetch。
import { TiptapVendor, resolveGlobalRenderMathML } from './tiptap-vendor.js';
import { MdMedia } from '../core/media.js';
import { MdRoundtrip } from '../core/roundtrip.js';
import { renderMarkdownSafe } from '../reader/index.js';
import { defaultOpenModal, defaultPrompt, defaultNotify } from './default-modal.js';

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function svgIcon(inner) {
  return '<svg class="se-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
}

export const SE_ICONS = {
  undo: svgIcon('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>'),
  redo: svgIcon('<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"/>'),
  h1: svgIcon('<path d="M4 12h8"/><path d="M4 18V6"/><path d="M12 18V6"/><path d="m17 12 3-2v8"/>'),
  h2: svgIcon('<path d="M4 12h8"/><path d="M4 18V6"/><path d="M12 18V6"/><path d="M21 18h-4c0-4 4-3 4-6 0-1.5-2-2.5-4-1"/>'),
  h3: svgIcon('<path d="M4 12h8"/><path d="M4 18V6"/><path d="M12 18V6"/><path d="M17.5 10.5c1.7-1 3.5 0 3.5 1.5a2 2 0 0 1-2 2"/><path d="M17 17.5c2 1.5 4 .3 4-1.5a2 2 0 0 0-2-2"/>'),
  bold: svgIcon('<path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8"/>'),
  italic: svgIcon('<line x1="19" x2="10" y1="4" y2="4"/><line x1="14" x2="5" y1="20" y2="20"/><line x1="15" x2="9" y1="4" y2="20"/>'),
  strike: svgIcon('<path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><line x1="4" x2="20" y1="12" y2="12"/>'),
  highlight: svgIcon('<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>'),
  inlineCode: svgIcon('<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>'),
  bullet: svgIcon('<line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><line x1="3" x2="3.01" y1="6" y2="6"/><line x1="3" x2="3.01" y1="12" y2="12"/><line x1="3" x2="3.01" y1="18" y2="18"/>'),
  ordered: svgIcon('<line x1="10" x2="21" y1="6" y2="6"/><line x1="10" x2="21" y1="12" y2="12"/><line x1="10" x2="21" y1="18" y2="18"/><path d="M4 6h1v4"/><path d="M4 10h2"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>'),
  task: svgIcon('<rect x="3" y="5" width="6" height="6" rx="1"/><path d="m3 17 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>'),
  quote: svgIcon('<path d="M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"/><path d="M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"/>'),
  callout: svgIcon('<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>'),
  warning: svgIcon('<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>'),
  link: svgIcon('<path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><line x1="8" x2="16" y1="12" y2="12"/>'),
  image: svgIcon('<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>'),
  table: svgIcon('<path d="M12 3v18"/><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/>'),
  video: svgIcon('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="m10 8 6 4-6 4V8z"/>'),
  math: svgIcon('<path d="M18 7V5H6l6 7-6 7h12v-2"/>'),
  code: svgIcon('<path d="M10 9.5 8 12l2 2.5"/><path d="m14 9.5 2 2.5-2 2.5"/><rect width="18" height="18" x="3" y="3" rx="2"/>'),
  hr: svgIcon('<line x1="5" x2="19" y1="12" y2="12"/>'),
  help: svgIcon('<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>'),
};

export const DEFAULT_EDITOR_LABELS = {
  placeholder: '开始写作… 输入 / 唤出指令菜单，支持直接粘贴图片与 B站视频链接',
  sourcePlaceholder: '输入 Markdown 原文…',
  calloutToolbarTitle: '提示块',
  calloutTipLabel: '提示块',
  calloutTipDefaultText: '提示内容：',
  calloutWarningLabel: '注意事项块',
  calloutWarningDefaultText: '注意事项：',
  calloutHelpLabel: '提示块',
  videoPlaceholderTitle: '例如：分享录像',
  defaultMathLatex: 'a^2 + b^2 = c^2',
  noImageUploadHandler: '当前未配置图片上传服务',
};

function iconBtn(cmd, iconKey, label) {
  return '<button type="button" class="se-tb-btn" data-se-cmd="' + cmd + '" title="' + escapeHtml(label) + '" aria-label="' + escapeHtml(label) + '">' + (SE_ICONS[iconKey] || '') + '</button>';
}

function buildSlashCommands(labels) {
  return [
    { id: 'h1', label: '一级标题', keys: 'h1 bt biaoti title', icon: SE_ICONS.h1 },
    { id: 'h2', label: '二级标题', keys: 'h2 bt biaoti', icon: SE_ICONS.h2 },
    { id: 'h3', label: '三级标题', keys: 'h3 bt biaoti', icon: SE_ICONS.h3 },
    { id: 'bullet', label: '无序列表', keys: 'ul lb liebiao list', icon: SE_ICONS.bullet },
    { id: 'ordered', label: '有序列表', keys: 'ol lb liebiao', icon: SE_ICONS.ordered },
    { id: 'task', label: '待办清单', keys: 'todo task db daiban', icon: SE_ICONS.task },
    { id: 'callout-tip', label: labels.calloutTipLabel, keys: 'tip callout tishi luoji', icon: SE_ICONS.callout },
    { id: 'callout-warning', label: labels.calloutWarningLabel, keys: 'warn warning fengxian fx zhuyi', icon: SE_ICONS.warning },
    { id: 'table', label: '插入表格', keys: 'table bg biaoge', icon: SE_ICONS.table },
    { id: 'image', label: '上传图片', keys: 'img image tp tupian', icon: SE_ICONS.image },
    { id: 'video', label: '插入第三方视频流（B站等）', keys: 'video sp shipin bilibili bzhan', icon: SE_ICONS.video },
    { id: 'math', label: '数学公式块', keys: 'math gs gongshi latex', icon: SE_ICONS.math },
    { id: 'code', label: '代码块', keys: 'code dm daima', icon: SE_ICONS.code },
    { id: 'quote', label: '引用块', keys: 'quote yy yinyong', icon: SE_ICONS.quote },
    { id: 'hr', label: '分割线', keys: 'hr fgx fengexian', icon: SE_ICONS.hr },
  ];
}

export const SLASH_COMMANDS = buildSlashCommands(DEFAULT_EDITOR_LABELS);

// 浏览器端 WebP 轻量压缩（≤1600px，质量 0.80；非静态图或不支持 canvas 时回退原文件）
export function compressImageForUpload(file) {
  return new Promise((resolve) => {
    if (!file || !file.type || file.type === 'image/gif' || typeof document === 'undefined' || typeof Image === 'undefined') {
      resolve(file);
      return;
    }
    if (file.size <= 120 * 1024 && file.type === 'image/webp') {
      resolve(file);
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const w = img.naturalWidth || img.width || 0;
      const h = img.naturalHeight || img.height || 0;
      if (!w || !h) { resolve(file); return; }
      const maxEdge = 1600;
      const scale = Math.min(1, maxEdge / Math.max(w, h));
      const tw = Math.max(1, Math.round(w * scale));
      const th = Math.max(1, Math.round(h * scale));
      try {
        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, tw, th);
        canvas.toBlob((blob) => {
          if (!blob || blob.size >= file.size) { resolve(file); return; }
          const name = (file.name || 'image').replace(/\.[^.]+$/, '') + '.webp';
          try { resolve(new File([blob], name, { type: 'image/webp' })); }
          catch { blob.name = name; resolve(blob); }
        }, 'image/webp', 0.80);
      } catch {
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

function buildCustomExtensions(vendor, ctxOpts) {
  const { Node, Extension, mergeAttributes } = vendor;
  const { openPrompt, renderMathML, contentClassName, calloutLabels } = ctxOpts;

  const RawAnchorExtension = Extension.create({
    name: 'rawAnchor',
    addGlobalAttributes() {
      return [{
        types: [
          'paragraph', 'heading', 'blockquote', 'codeBlock',
          'bulletList', 'orderedList', 'taskList', 'table', 'horizontalRule',
          'callout', 'mathBlock', 'videoEmbed', 'footnoteDef', 'rawMarkdownBlock',
        ],
        attributes: {
          rawSlice: { default: null, rendered: false },
          rawLead: { default: null, rendered: false },
          rawTrail: { default: null, rendered: false },
          cleanHash: { default: null, rendered: false },
        },
      }];
    },
  });

  const MathInlineNode = Node.create({
    name: 'mathInline',
    group: 'inline',
    inline: true,
    atom: true,
    selectable: true,
    addAttributes() { return { latex: { default: '' } }; },
    parseHTML() { return [{ tag: 'span[data-math-inline]' }]; },
    renderHTML(args) {
      return ['span', mergeAttributes(args.HTMLAttributes, { 'data-math-inline': args.node.attrs.latex, class: 'se-math-inline' }), '$' + args.node.attrs.latex + '$'];
    },
    addNodeView() {
      return (ctx) => {
        const dom = document.createElement('span');
        dom.className = 'se-math-inline';
        dom.setAttribute('title', '点击编辑行内公式');
        function render(latex) {
          const fn = resolveGlobalRenderMathML(renderMathML);
          if (fn) {
            const m = fn(latex, false);
            if (m) { dom.innerHTML = m; return; }
          }
          dom.textContent = '$' + (latex || '') + '$';
        }
        render(ctx.node.attrs.latex);
        dom.addEventListener('click', () => {
          const cur = ctx.node.attrs.latex || '';
          openPrompt('请输入行内 LaTeX 公式（无需外层 $）', { title: '编辑行内公式', value: cur }).then((next) => {
            if (next !== null && next !== undefined && String(next).trim() !== cur && typeof ctx.getPos === 'function') {
              const pos = ctx.getPos();
              if (typeof pos === 'number') {
                ctx.editor.chain().focus().command((c) => {
                  c.tr.setNodeMarkup(pos, undefined, Object.assign({}, ctx.node.attrs, { latex: String(next).trim() }));
                  return true;
                }).run();
              }
            }
          });
        });
        return {
          dom,
          update(updated) {
            if (updated.type !== ctx.node.type) return false;
            ctx.node = updated;
            render(updated.attrs.latex);
            return true;
          },
        };
      };
    },
  });

  const MathBlockNode = Node.create({
    name: 'mathBlock',
    group: 'block',
    atom: true,
    selectable: true,
    addAttributes() { return { latex: { default: '' } }; },
    parseHTML() { return [{ tag: 'div[data-math-block]' }]; },
    renderHTML(args) {
      return ['div', mergeAttributes(args.HTMLAttributes, { 'data-math-block': args.node.attrs.latex, class: 'se-math-block' }), '$$\n' + args.node.attrs.latex + '\n$$'];
    },
    addNodeView() {
      return (ctx) => {
        const dom = document.createElement('div');
        dom.className = 'se-math-block';
        const head = document.createElement('div');
        head.className = 'se-atom-bar';
        head.innerHTML = '<span>∑ 公式块</span>';
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'se-atom-btn';
        editBtn.textContent = '编辑公式';
        head.appendChild(editBtn);
        const preview = document.createElement('div');
        preview.className = 'se-math-preview';
        const srcArea = document.createElement('textarea');
        srcArea.className = 'se-raw-textarea hidden';
        srcArea.rows = 3;
        dom.appendChild(head);
        dom.appendChild(preview);
        dom.appendChild(srcArea);

        function paint(latex) {
          srcArea.value = latex || '';
          const fn = resolveGlobalRenderMathML(renderMathML);
          if (fn) {
            const m = fn(latex, true);
            if (m) { preview.innerHTML = m; return; }
          }
          preview.textContent = '$$ ' + (latex || '') + ' $$';
        }
        paint(ctx.node.attrs.latex);

        editBtn.addEventListener('click', () => {
          const opening = srcArea.classList.contains('hidden');
          srcArea.classList.toggle('hidden', !opening);
          editBtn.textContent = opening ? '完成' : '编辑公式';
          if (opening) {
            srcArea.focus();
          } else if (typeof ctx.getPos === 'function') {
            const pos = ctx.getPos();
            if (typeof pos === 'number') {
              ctx.editor.chain().command((c) => {
                c.tr.setNodeMarkup(pos, undefined, Object.assign({}, ctx.node.attrs, { latex: srcArea.value.trim(), cleanHash: null }));
                return true;
              }).run();
            }
          }
        });
        srcArea.addEventListener('input', () => {
          if (typeof ctx.getPos === 'function') {
            const pos = ctx.getPos();
            if (typeof pos === 'number') {
              ctx.editor.chain().command((c) => {
                c.tr.setNodeMarkup(pos, undefined, Object.assign({}, ctx.node.attrs, { latex: srcArea.value, cleanHash: null }));
                return true;
              }).run();
            }
          }
        });

        return {
          dom,
          stopEvent(ev) { return ev.target === srcArea || ev.target === editBtn; },
          update(updated) {
            if (updated.type !== ctx.node.type) return false;
            ctx.node = updated;
            if (document.activeElement !== srcArea) paint(updated.attrs.latex);
            else {
              const fn = resolveGlobalRenderMathML(renderMathML);
              const m = fn ? fn(updated.attrs.latex, true) : '';
              if (m) preview.innerHTML = m;
            }
            return true;
          },
        };
      };
    },
  });

  const FootnoteRefNode = Node.create({
    name: 'footnoteRef',
    group: 'inline',
    inline: true,
    atom: true,
    addAttributes() { return { id: { default: '1' } }; },
    parseHTML() { return [{ tag: 'sup[data-fn-ref]' }]; },
    renderHTML(args) {
      return ['sup', mergeAttributes(args.HTMLAttributes, { 'data-fn-ref': args.node.attrs.id, class: 'se-fn-ref' }), '[' + args.node.attrs.id + ']'];
    },
  });

  const FootnoteDefNode = Node.create({
    name: 'footnoteDef',
    group: 'block',
    atom: true,
    addAttributes() { return { id: { default: '1' }, text: { default: '' } }; },
    parseHTML() { return [{ tag: 'div[data-fn-def]' }]; },
    renderHTML(args) {
      return ['div', mergeAttributes(args.HTMLAttributes, { 'data-fn-def': args.node.attrs.id, class: 'se-fn-def' }), '[^' + args.node.attrs.id + ']: ' + args.node.attrs.text];
    },
    addNodeView() {
      return (ctx) => {
        const dom = document.createElement('div');
        dom.className = 'se-fn-def';
        const badge = document.createElement('span');
        badge.className = 'se-fn-badge';
        badge.textContent = '脚注 [^' + (ctx.node.attrs.id || '1') + ']';
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'se-fn-input';
        input.value = ctx.node.attrs.text || '';
        input.placeholder = '输入脚注说明…';
        dom.appendChild(badge);
        dom.appendChild(input);
        input.addEventListener('input', () => {
          if (typeof ctx.getPos === 'function') {
            const pos = ctx.getPos();
            if (typeof pos === 'number') {
              ctx.editor.chain().command((c) => {
                c.tr.setNodeMarkup(pos, undefined, Object.assign({}, ctx.node.attrs, { text: input.value, cleanHash: null }));
                return true;
              }).run();
            }
          }
        });
        return {
          dom,
          stopEvent(ev) { return ev.target === input; },
          update(updated) {
            if (updated.type !== ctx.node.type) return false;
            ctx.node = updated;
            badge.textContent = '脚注 [^' + (updated.attrs.id || '1') + ']';
            if (document.activeElement !== input) input.value = updated.attrs.text || '';
            return true;
          },
        };
      };
    },
  });

  const CalloutNode = Node.create({
    name: 'callout',
    group: 'block',
    content: 'block+',
    addAttributes() { return { calloutType: { default: 'tip' } }; },
    parseHTML() { return [{ tag: 'div[data-callout]' }]; },
    renderHTML(args) {
      const t = args.node.attrs.calloutType || 'tip';
      return ['div', mergeAttributes(args.HTMLAttributes, { 'data-callout': t, class: 'md-callout is-' + t }), 0];
    },
  });

  const VideoEmbedNode = Node.create({
    name: 'videoEmbed',
    group: 'block',
    atom: true,
    selectable: true,
    addAttributes() {
      return {
        url: { default: '' },
        title: { default: '' },
        provider: { default: 'bilibili' },
        providerLabel: { default: '哔哩哔哩' },
      };
    },
    parseHTML() { return [{ tag: 'div[data-video-node]' }]; },
    renderHTML(args) {
      return ['div', mergeAttributes(args.HTMLAttributes, { 'data-video-node': args.node.attrs.url, class: 'se-video-node' }), args.node.attrs.title || args.node.attrs.url];
    },
    addNodeView() {
      return (ctx) => {
        const dom = document.createElement('div');
        dom.className = 'se-video-node';
        const info = document.createElement('div');
        info.className = 'se-video-node-info';
        const ops = document.createElement('div');
        ops.className = 'se-video-node-ops';
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'se-atom-btn';
        rmBtn.textContent = '移除';
        ops.appendChild(rmBtn);
        dom.appendChild(info);
        dom.appendChild(ops);

        function paint(attrs) {
          const lbl = attrs.providerLabel || '外部视频';
          const title = attrs.title || attrs.url || '';
          info.innerHTML = '<span class="se-video-pill">' + SE_ICONS.video + ' ' + escapeHtml(lbl) + '</span>' +
            '<strong>' + escapeHtml(title) + '</strong>' +
            '<small>' + escapeHtml(attrs.url || '') + '</small>';
        }
        paint(ctx.node.attrs);

        rmBtn.addEventListener('click', () => {
          if (typeof ctx.getPos === 'function') {
            const pos = ctx.getPos();
            if (typeof pos === 'number') {
              ctx.editor.chain().focus().deleteRange({ from: pos, to: pos + ctx.node.nodeSize }).run();
            }
          }
        });
        return {
          dom,
          stopEvent(ev) { return ev.target === rmBtn; },
          update(updated) {
            if (updated.type !== ctx.node.type) return false;
            ctx.node = updated;
            paint(updated.attrs);
            return true;
          },
        };
      };
    },
  });

  const RawMarkdownBlockNode = Node.create({
    name: 'rawMarkdownBlock',
    group: 'block',
    atom: true,
    selectable: true,
    addAttributes() { return { rawText: { default: '' } }; },
    parseHTML() { return [{ tag: 'div[data-raw-md-block]' }]; },
    renderHTML(args) {
      return ['div', mergeAttributes(args.HTMLAttributes, { 'data-raw-md-block': '1', class: 'se-raw-block' }), args.node.attrs.rawText];
    },
    addNodeView() {
      return (ctx) => {
        const dom = document.createElement('div');
        dom.className = 'se-raw-block';
        const bar = document.createElement('div');
        bar.className = 'se-atom-bar';
        bar.innerHTML = '<span class="se-atom-label">' + SE_ICONS.code + ' 复杂源码块（原样保留）</span>';
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'se-atom-btn';
        editBtn.textContent = '编辑源码';
        bar.appendChild(editBtn);
        const preview = document.createElement('div');
        preview.className = 'se-raw-preview ' + contentClassName;
        const ta = document.createElement('textarea');
        ta.className = 'se-raw-textarea hidden';
        ta.rows = 5;
        dom.appendChild(bar);
        dom.appendChild(preview);
        dom.appendChild(ta);

        function paint(rawText) {
          ta.value = rawText || '';
          renderMarkdownSafe(preview, rawText || '', { renderMathML, calloutLabels });
        }
        paint(ctx.node.attrs.rawText);

        editBtn.addEventListener('click', () => {
          const opening = ta.classList.contains('hidden');
          ta.classList.toggle('hidden', !opening);
          editBtn.textContent = opening ? '收起源码' : '编辑源码';
          if (opening) ta.focus();
        });
        ta.addEventListener('input', () => {
          if (typeof ctx.getPos === 'function') {
            const pos = ctx.getPos();
            if (typeof pos === 'number') {
              ctx.editor.chain().command((c) => {
                c.tr.setNodeMarkup(pos, undefined, Object.assign({}, ctx.node.attrs, { rawText: ta.value, cleanHash: null }));
                return true;
              }).run();
            }
          }
        });

        return {
          dom,
          stopEvent(ev) { return ev.target === ta || ev.target === editBtn; },
          update(updated) {
            if (updated.type !== ctx.node.type) return false;
            ctx.node = updated;
            if (document.activeElement !== ta) paint(updated.attrs.rawText);
            else renderMarkdownSafe(preview, updated.attrs.rawText || '', { renderMathML, calloutLabels });
            return true;
          },
        };
      };
    },
  });

  return [
    RawAnchorExtension,
    MathInlineNode,
    MathBlockNode,
    FootnoteRefNode,
    FootnoteDefNode,
    CalloutNode,
    VideoEmbedNode,
    RawMarkdownBlockNode,
  ];
}

export function createMarkdownEditor(hostEl, options = {}) {
  if (!hostEl) throw new Error('缺少编辑器挂载容器');

  const opts = options || {};
  const preset = opts.preset === 'compact' ? 'compact' : 'full';
  const labels = Object.assign({}, DEFAULT_EDITOR_LABELS, opts.labels || {});
  const contentClassName = String(opts.contentClassName || 'cme-content');
  const slashCommands = Array.isArray(opts.slashCommands) ? opts.slashCommands : buildSlashCommands(labels);
  const uiAdapter = opts.uiAdapter || {};

  const openModal = (modalOpts) => {
    if (typeof uiAdapter.openModal === 'function') return Promise.resolve(uiAdapter.openModal(modalOpts));
    return defaultOpenModal(modalOpts);
  };
  const openPrompt = (msg, promptOpts) => {
    if (typeof uiAdapter.prompt === 'function') return Promise.resolve(uiAdapter.prompt(msg, promptOpts));
    if (typeof uiAdapter.openModal === 'function') {
      const val = String((promptOpts && promptOpts.value) || '');
      return Promise.resolve(uiAdapter.openModal({
        title: (promptOpts && promptOpts.title) || '输入',
        contentHtml: '<div class="project-modal-field cme-modal-field"><label for="se-inline-prompt-input">' + escapeHtml(msg) + '</label><input type="text" id="se-inline-prompt-input" value="' + escapeHtml(val) + '"></div>',
        onConfirm(body) { return ((body.querySelector('#se-inline-prompt-input') || {}).value || '').trim(); },
      }));
    }
    return defaultPrompt(msg, promptOpts);
  };
  const notify = (msg) => {
    if (!msg) return;
    if (typeof opts.onNotify === 'function') { opts.onNotify(msg); return; }
    if (typeof uiAdapter.notify === 'function') { uiAdapter.notify(msg); return; }
    defaultNotify(msg);
  };

  let mode = opts.initialMode || 'wysiwyg';
  if (mode !== 'wysiwyg' && mode !== 'split' && mode !== 'source') mode = 'wysiwyg';
  let rawMarkdown = '';
  let loadedSeq = 0;
  let docChangeSeq = 0;
  let isComposing = false;
  let pendingSyncAfterCompose = false;
  let suppressChange = false;
  let destroyed = false;
  let splitPreviewTimer = null;

  hostEl.innerHTML = '';
  hostEl.classList.add('se-host', 'se-preset-' + preset);

  const toolbar = document.createElement('div');
  toolbar.className = 'se-toolbar';
  toolbar.setAttribute('role', 'toolbar');
  toolbar.setAttribute('aria-label', 'Markdown 编辑工具栏');
  toolbar.innerHTML =
    '<div class="se-tb-group">' +
      iconBtn('undo', 'undo', '撤销 (Ctrl+Z)') +
      iconBtn('redo', 'redo', '重做 (Ctrl+Y)') +
    '</div>' +
    '<div class="se-tb-group">' +
      iconBtn('h1', 'h1', '一级标题') +
      iconBtn('h2', 'h2', '二级标题') +
      iconBtn('h3', 'h3', '三级标题') +
    '</div>' +
    '<div class="se-tb-group">' +
      iconBtn('bold', 'bold', '加粗 (Ctrl+B)') +
      iconBtn('italic', 'italic', '斜体 (Ctrl+I)') +
      iconBtn('strike', 'strike', '删除线') +
      iconBtn('highlight', 'highlight', '高亮 (==文字==)') +
      iconBtn('inlineCode', 'inlineCode', '行内代码') +
    '</div>' +
    '<div class="se-tb-group">' +
      iconBtn('bullet', 'bullet', '无序列表') +
      iconBtn('ordered', 'ordered', '有序列表') +
      iconBtn('task', 'task', '待办清单') +
      iconBtn('quote', 'quote', '引用') +
      iconBtn('callout', 'callout', labels.calloutToolbarTitle) +
    '</div>' +
    '<div class="se-tb-group">' +
      iconBtn('link', 'link', '插入链接') +
      iconBtn('image', 'image', '上传图片（自动 WebP 压缩）') +
      iconBtn('table', 'table', '插入表格') +
      iconBtn('video', 'video', '插入第三方视频流（B站/腾讯/优酷/YouTube）') +
      iconBtn('math', 'math', '插入数学公式') +
      iconBtn('code', 'code', '代码块') +
      iconBtn('help', 'help', '快捷键与语法速查') +
    '</div>';

  const tableBar = document.createElement('div');
  tableBar.className = 'se-table-bar hidden';
  tableBar.innerHTML =
    '<span>表格操作：</span>' +
    '<button type="button" class="se-tb-btn" data-se-tbl="addRowBefore">+上方插行</button>' +
    '<button type="button" class="se-tb-btn" data-se-tbl="addRowAfter">+下方插行</button>' +
    '<button type="button" class="se-tb-btn" data-se-tbl="deleteRow">删行</button>' +
    '<button type="button" class="se-tb-btn" data-se-tbl="addColBefore">+左侧插列</button>' +
    '<button type="button" class="se-tb-btn" data-se-tbl="addColAfter">+右侧插列</button>' +
    '<button type="button" class="se-tb-btn" data-se-tbl="deleteCol">删列</button>' +
    '<button type="button" class="se-tb-btn is-danger" data-se-tbl="deleteTable">删表</button>';

  const stage = document.createElement('div');
  stage.className = 'se-stage se-mode-' + mode;

  const wysiwygWrap = document.createElement('div');
  wysiwygWrap.className = 'se-wysiwyg-wrap' + (mode !== 'wysiwyg' ? ' hidden' : '');
  const wysiwygMount = document.createElement('div');
  wysiwygMount.className = 'se-wysiwyg-mount ' + contentClassName;
  wysiwygWrap.appendChild(wysiwygMount);

  const sourceWrap = document.createElement('div');
  sourceWrap.className = 'se-source-wrap' + (mode === 'wysiwyg' ? ' hidden' : '');
  const sourceTextarea = document.createElement('textarea');
  sourceTextarea.className = 'se-source-textarea';
  sourceTextarea.spellcheck = false;
  sourceTextarea.placeholder = labels.sourcePlaceholder;
  sourceWrap.appendChild(sourceTextarea);

  const splitPreviewWrap = document.createElement('div');
  splitPreviewWrap.className = 'se-split-preview ' + contentClassName + (mode !== 'split' ? ' hidden' : '');

  stage.appendChild(wysiwygWrap);
  stage.appendChild(sourceWrap);
  stage.appendChild(splitPreviewWrap);

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/png,image/jpeg,image/webp,image/gif';
  fileInput.className = 'hidden';

  const bubbleMenu = document.createElement('div');
  bubbleMenu.className = 'se-bubble hidden';
  bubbleMenu.innerHTML =
    iconBtn('bold', 'bold', '加粗') +
    iconBtn('italic', 'italic', '斜体') +
    iconBtn('strike', 'strike', '删除线') +
    iconBtn('highlight', 'highlight', '高亮') +
    iconBtn('inlineCode', 'inlineCode', '行内代码') +
    iconBtn('link', 'link', '插入链接');

  const slashMenu = document.createElement('div');
  slashMenu.className = 'se-slash-menu hidden';
  slashMenu.setAttribute('role', 'listbox');

  const mobileBar = document.createElement('div');
  mobileBar.className = 'se-mobile-bar hidden';
  mobileBar.innerHTML =
    iconBtn('h2', 'h2', '二级标题') +
    iconBtn('bold', 'bold', '加粗') +
    iconBtn('bullet', 'bullet', '无序列表') +
    iconBtn('image', 'image', '上传图片') +
    iconBtn('video', 'video', '插入视频') +
    iconBtn('table', 'table', '插入表格') +
    iconBtn('undo', 'undo', '撤销');

  hostEl.appendChild(toolbar);
  hostEl.appendChild(tableBar);
  hostEl.appendChild(stage);
  hostEl.appendChild(bubbleMenu);
  hostEl.appendChild(slashMenu);
  hostEl.appendChild(mobileBar);
  hostEl.appendChild(fileInput);

  const customExts = buildCustomExtensions(TiptapVendor, {
    openPrompt,
    renderMathML: opts.renderMathML,
    contentClassName,
    calloutLabels: opts.calloutLabels,
  });

  const tiptap = new TiptapVendor.Editor({
    element: wysiwygMount,
    injectCSS: false,
    extensions: [
      TiptapVendor.StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] },
        link: { openOnClick: false, autolink: true },
      }),
      TiptapVendor.TaskList,
      TiptapVendor.TaskItem.configure({ nested: true }),
      TiptapVendor.Table.configure({ resizable: false }),
      TiptapVendor.TableRow,
      TiptapVendor.TableHeader,
      TiptapVendor.TableCell,
      TiptapVendor.Image.configure({ allowBase64: true }),
      TiptapVendor.Highlight,
    ].concat(customExts),
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
    editorProps: {
      attributes: {
        class: 'se-prosemirror',
        'data-placeholder': opts.placeholder || labels.placeholder,
      },
      handlePaste(_view, event) { return handleEditorPaste(event); },
      handleDrop(_view, event) { return handleEditorDrop(event); },
    },
    onUpdate() {
      if (suppressChange || destroyed) return;
      if (isComposing) {
        pendingSyncAfterCompose = true;
        return;
      }
      markDirtyAndNotify();
      updateSlashMenu();
    },
    onSelectionUpdate() {
      if (destroyed) return;
      updateContextualBars();
      updateSlashMenu();
    },
  });

  function markDirtyAndNotify() {
    docChangeSeq += 1;
    if (mode === 'wysiwyg') {
      rawMarkdown = MdRoundtrip.tiptapDocToMarkdown(tiptap.getJSON(), rawMarkdown, true);
    } else {
      rawMarkdown = sourceTextarea.value;
    }
    if (typeof opts.onChange === 'function') {
      opts.onChange({ seq: docChangeSeq, isDirty: docChangeSeq > loadedSeq, mode, value: rawMarkdown });
    }
    if (typeof opts.onOutlineChange === 'function') {
      opts.onOutlineChange(extractHeadings());
    }
  }

  function extractHeadings() {
    const headings = [];
    if (mode === 'wysiwyg') {
      const nodes = wysiwygMount.querySelectorAll('h1, h2, h3, h4');
      Array.prototype.forEach.call(nodes, (h, idx) => {
        const text = (h.textContent || '').trim();
        if (!text) return;
        if (!h.id) h.id = 'se-h-' + (idx + 1);
        headings.push({ id: h.id, level: parseInt(h.tagName.slice(1), 10) || 2, text, el: h });
      });
    } else {
      const lines = String(rawMarkdown || '').split('\n');
      let inCode = false;
      lines.forEach((l, idx) => {
        if (/^\s{0,3}(`{3,}|~{3,})/.test(l)) { inCode = !inCode; return; }
        if (inCode) return;
        const m = l.match(/^\s{0,3}(#{1,4})\s+(.+)$/);
        if (m) headings.push({ id: 'se-line-' + idx, level: m[1].length, text: m[2].trim(), line: idx });
      });
    }
    return headings;
  }

  function bindIme(targetEl) {
    if (!targetEl) return;
    targetEl.addEventListener('compositionstart', () => { isComposing = true; });
    targetEl.addEventListener('compositionend', () => {
      isComposing = false;
      if (pendingSyncAfterCompose) {
        pendingSyncAfterCompose = false;
        markDirtyAndNotify();
      }
    });
  }
  bindIme(tiptap.view && tiptap.view.dom);
  bindIme(sourceTextarea);

  function scheduleSplitPreview() {
    if (mode !== 'split') return;
    clearTimeout(splitPreviewTimer);
    splitPreviewTimer = setTimeout(() => {
      if (destroyed || mode !== 'split') return;
      renderMarkdownSafe(splitPreviewWrap, sourceTextarea.value || '', {
        renderMathML: opts.renderMathML,
        calloutLabels: opts.calloutLabels,
      });
    }, 120);
  }

  sourceTextarea.addEventListener('input', () => {
    if (suppressChange || destroyed) return;
    if (isComposing) {
      pendingSyncAfterCompose = true;
      return;
    }
    markDirtyAndNotify();
    scheduleSplitPreview();
  });

  async function uploadAndInsertImage(file) {
    if (!file) return;
    if (typeof opts.onUploadImage !== 'function') {
      notify(labels.noImageUploadHandler);
      return;
    }
    try {
      const compressed = await compressImageForUpload(file);
      const res = await opts.onUploadImage(compressed);
      if (res && res.url) {
        const alt = (file.name || '图片').replace(/\.[^.]+$/, '');
        if (mode === 'wysiwyg') {
          tiptap.chain().focus().setImage({ src: res.url, alt }).run();
        } else {
          insertTextInTextarea('\n![' + alt + '](' + res.url + ')\n');
        }
      }
    } catch (e) {
      notify((e && e.message) || '图片上传失败');
    }
  }

  function insertVideoNodeOrSyntax(url, title) {
    const parsed = MdMedia.parseVideoUrl(url);
    if (!parsed) {
      notify('不支持该视频链接，请使用 B站/腾讯/优酷/YouTube 或公开 https 链接');
      return false;
    }
    if (mode === 'wysiwyg') {
      tiptap.chain().focus().insertContent([
        {
          type: 'videoEmbed',
          attrs: {
            url: parsed.canonicalUrl,
            title: title || '',
            provider: parsed.provider,
            providerLabel: parsed.providerLabel,
          },
        },
        { type: 'paragraph' },
      ]).run();
    } else {
      const line = MdMedia.formatVideoDirective(parsed.canonicalUrl, title || '');
      insertTextInTextarea('\n\n' + line + '\n\n');
    }
    return true;
  }

  function handleEditorPaste(event) {
    const cd = event && event.clipboardData;
    if (!cd) return false;

    if (cd.files && cd.files.length) {
      const imgs = Array.prototype.filter.call(cd.files, (f) => f.type && f.type.indexOf('image/') === 0);
      if (imgs.length) {
        event.preventDefault();
        imgs.forEach(uploadAndInsertImage);
        return true;
      }
    }

    const plain = (cd.getData('text/plain') || '').trim();
    const html = (cd.getData('text/html') || '').trim();

    if (plain) {
      const fromIframe = MdMedia.extractFromIframeHtml(plain);
      if (fromIframe) {
        event.preventDefault();
        insertVideoNodeOrSyntax(fromIframe.canonicalUrl, '');
        return true;
      }

      const shortUrl = MdMedia.extractShortVideoUrl(plain);
      if (shortUrl && typeof opts.onResolveShortVideoUrl === 'function') {
        event.preventDefault();
        opts.onResolveShortVideoUrl(shortUrl).then((resolved) => {
          if (resolved && resolved.canonicalUrl) {
            const guessTitle = plain.replace(shortUrl, '').replace(/【|】/g, ' ').trim().slice(0, 60);
            insertVideoNodeOrSyntax(resolved.canonicalUrl, guessTitle);
          } else {
            notify('短链解析失败，请直接粘贴网页版视频链接');
          }
        }).catch(() => {
          notify('短链解析失败，请直接粘贴网页版视频链接');
        });
        return true;
      }

      if (!/\s/.test(plain)) {
        const parsedVid = MdMedia.parseVideoUrl(plain, { embedOnly: true });
        if (parsedVid) {
          event.preventDefault();
          insertVideoNodeOrSyntax(parsedVid.canonicalUrl, '');
          return true;
        }
      }
    }

    if (html && typeof opts.onUploadRemoteImage === 'function' && /<img\b[^>]+src=["']https?:\/\//i.test(html)) {
      setTimeout(() => { rehostExternalImagesInEditor(); }, 150);
    }

    return false;
  }

  function rehostExternalImagesInEditor() {
    if (destroyed || mode !== 'wysiwyg' || typeof opts.onUploadRemoteImage !== 'function') return;
    const targets = [];
    tiptap.state.doc.descendants((node) => {
      if (node.type.name === 'image' && node.attrs && typeof node.attrs.src === 'string' && /^https?:\/\//i.test(node.attrs.src)) {
        targets.push({ src: node.attrs.src });
      }
    });
    const seen = Object.create(null);
    targets.forEach((t) => {
      if (seen[t.src]) return;
      seen[t.src] = true;
      opts.onUploadRemoteImage(t.src).then((uploaded) => {
        if (!uploaded || !uploaded.url || destroyed) return;
        const tr = tiptap.state.tr;
        let changed = false;
        tiptap.state.doc.descendants((node, pos) => {
          if (node.type.name === 'image' && node.attrs && node.attrs.src === t.src) {
            tr.setNodeMarkup(pos, undefined, Object.assign({}, node.attrs, { src: uploaded.url }));
            changed = true;
          }
        });
        if (changed) tiptap.view.dispatch(tr);
      }).catch(() => {});
    });
  }

  function handleEditorDrop(event) {
    const dt = event && event.dataTransfer;
    if (!dt || !dt.files || !dt.files.length) return false;
    const imgs = Array.prototype.filter.call(dt.files, (f) => f.type && f.type.indexOf('image/') === 0);
    if (!imgs.length) return false;
    event.preventDefault();
    imgs.forEach(uploadAndInsertImage);
    return true;
  }

  function updateContextualBars() {
    if (mode !== 'wysiwyg') {
      bubbleMenu.classList.add('hidden');
      tableBar.classList.add('hidden');
      return;
    }
    const inTable = tiptap.isActive('table');
    tableBar.classList.toggle('hidden', !inTable);

    const sel = tiptap.state.selection;
    if (sel.empty || !tiptap.isFocused) {
      bubbleMenu.classList.add('hidden');
      return;
    }
    try {
      const coords = tiptap.view.coordsAtPos(sel.from);
      const hostRect = hostEl.getBoundingClientRect();
      const x = Math.max(8, Math.min(hostRect.width - 240, coords.left - hostRect.left));
      const y = Math.max(4, coords.top - hostRect.top - 42);
      bubbleMenu.classList.remove('hidden');
      bubbleMenu.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    } catch {
      bubbleMenu.classList.add('hidden');
    }
  }

  const slashState = { open: false, query: '', from: 0, activeIndex: 0, items: [] };

  function closeSlashMenu() {
    slashState.open = false;
    slashMenu.classList.add('hidden');
  }

  function updateSlashMenu() {
    if (mode !== 'wysiwyg' || isComposing) { closeSlashMenu(); return; }
    const sel = tiptap.state.selection;
    if (!sel.empty) { closeSlashMenu(); return; }
    const $from = sel.$from;
    const parentText = $from.parent.textBetween(0, $from.parentOffset, '\uFFFC', '\uFFFC');
    const m = parentText.match(/(?:^|\s)\/([A-Za-z0-9\u4e00-\u9fff-]{0,16})$/);
    if (!m) { closeSlashMenu(); return; }
    const q = (m[1] || '').toLowerCase();
    const matched = slashCommands.filter((c) => !q || c.label.toLowerCase().indexOf(q) >= 0 || c.keys.indexOf(q) >= 0);
    if (!matched.length) { closeSlashMenu(); return; }
    slashState.open = true;
    slashState.query = q;
    slashState.from = sel.from - m[1].length - 1;
    slashState.items = matched;
    slashState.activeIndex = Math.min(slashState.activeIndex, matched.length - 1);
    renderSlashMenu();
  }

  function renderSlashMenu() {
    slashMenu.innerHTML = slashState.items.map((it, idx) => (
      '<button type="button" class="se-slash-item' + (idx === slashState.activeIndex ? ' is-active' : '') + '" data-slash-idx="' + idx + '">' +
        '<span class="se-slash-icon">' + it.icon + '</span><span>' + escapeHtml(it.label) + '</span></button>'
    )).join('');
    slashMenu.classList.remove('hidden');
    try {
      const coords = tiptap.view.coordsAtPos(tiptap.state.selection.from);
      const hostRect = hostEl.getBoundingClientRect();
      const x = Math.max(8, Math.min(hostRect.width - 240, coords.left - hostRect.left));
      const y = Math.max(40, coords.bottom - hostRect.top + 6);
      slashMenu.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    } catch {}
  }

  function runSlashItem(idx) {
    const item = slashState.items[idx];
    if (!item) return;
    const from = slashState.from;
    const to = tiptap.state.selection.from;
    closeSlashMenu();
    tiptap.chain().focus().deleteRange({ from, to }).run();
    execCommand(item.id);
  }

  slashMenu.addEventListener('mousedown', (e) => {
    const btn = e.target.closest('[data-slash-idx]');
    if (!btn) return;
    e.preventDefault();
    runSlashItem(parseInt(btn.getAttribute('data-slash-idx'), 10));
  });

  if (tiptap.view && tiptap.view.dom) {
    tiptap.view.dom.addEventListener('keydown', (e) => {
      if (!slashState.open) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        slashState.activeIndex = (slashState.activeIndex + 1) % slashState.items.length;
        renderSlashMenu();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        slashState.activeIndex = (slashState.activeIndex - 1 + slashState.items.length) % slashState.items.length;
        renderSlashMenu();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        runSlashItem(slashState.activeIndex);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeSlashMenu();
      }
    });
  }

  function openTableModal() {
    openModal({
      title: '插入表格',
      confirmText: '插入',
      contentHtml:
        '<div class="project-modal-field cme-modal-field"><label>快捷尺寸</label>' +
          '<div class="project-modal-chips cme-modal-chips">' +
            '<button type="button" class="project-modal-chip cme-modal-chip" data-tbl-preset="3x3">3×3</button>' +
            '<button type="button" class="project-modal-chip cme-modal-chip" data-tbl-preset="4x4">4×4</button>' +
            '<button type="button" class="project-modal-chip cme-modal-chip" data-tbl-preset="5x4">5×4</button>' +
          '</div>' +
        '</div>' +
        '<div class="project-modal-row cme-modal-row">' +
          '<div class="project-modal-field cme-modal-field"><label for="se-tbl-rows">行数（2–20）</label><input type="number" id="se-tbl-rows" min="2" max="20" value="3"></div>' +
          '<div class="project-modal-field cme-modal-field"><label for="se-tbl-cols">列数（2–12）</label><input type="number" id="se-tbl-cols" min="2" max="12" value="3"></div>' +
        '</div>',
      buildContent(body, ctx) {
        body.addEventListener('click', (e) => {
          const presetBtn = e.target.closest('[data-tbl-preset]');
          if (!presetBtn) return;
          const parts = presetBtn.getAttribute('data-tbl-preset').split('x');
          insertTableBySize(parseInt(parts[0], 10), parseInt(parts[1], 10));
          ctx.close(true);
        });
      },
      onConfirm(body) {
        const r = parseInt((body.querySelector('#se-tbl-rows') || {}).value, 10) || 3;
        const c = parseInt((body.querySelector('#se-tbl-cols') || {}).value, 10) || 3;
        insertTableBySize(Math.min(Math.max(r, 2), 20), Math.min(Math.max(c, 2), 12));
        return true;
      },
    });
  }

  function openVideoModal() {
    openModal({
      title: '插入第三方视频流',
      wide: true,
      confirmText: '插入视频',
      contentHtml:
        '<div class="project-modal-field cme-modal-field">' +
          '<label for="se-vid-url">视频链接（支持 B站 / 腾讯 / 优酷 / YouTube、b23.tv 短链或官方 iframe 嵌入代码）</label>' +
          '<input type="url" id="se-vid-url" placeholder="https://www.bilibili.com/video/BV...">' +
        '</div>' +
        '<div class="project-modal-field cme-modal-field">' +
          '<label for="se-vid-title">标题（选填）</label>' +
          '<input type="text" id="se-vid-title" placeholder="' + escapeHtml(labels.videoPlaceholderTitle) + '">' +
        '</div>' +
        '<div class="project-modal-status cme-modal-status" id="se-vid-status"></div>',
      async onConfirm(body) {
        const raw = ((body.querySelector('#se-vid-url') || {}).value || '').trim();
        const title = ((body.querySelector('#se-vid-title') || {}).value || '').trim();
        const statusEl = body.querySelector('#se-vid-status');
        if (!raw) {
          if (statusEl) { statusEl.textContent = '请粘贴视频链接或官方 iframe 嵌入代码'; statusEl.className = 'project-modal-status cme-modal-status is-error'; }
          return false;
        }
        const fromIf = MdMedia.extractFromIframeHtml(raw);
        if (fromIf) return insertVideoNodeOrSyntax(fromIf.canonicalUrl, title);

        const shortU = MdMedia.extractShortVideoUrl(raw);
        if (shortU) {
          if (typeof opts.onResolveShortVideoUrl === 'function') {
            if (statusEl) { statusEl.textContent = '正在解析短链…'; statusEl.className = 'project-modal-status cme-modal-status'; }
            try {
              const resolved = await opts.onResolveShortVideoUrl(shortU);
              if (resolved && resolved.canonicalUrl) return insertVideoNodeOrSyntax(resolved.canonicalUrl, title);
              if (statusEl) { statusEl.textContent = '短链解析失败，请改贴网页版视频链接'; statusEl.className = 'project-modal-status cme-modal-status is-error'; }
              return false;
            } catch {
              if (statusEl) { statusEl.textContent = '短链解析失败，请改贴网页版视频链接'; statusEl.className = 'project-modal-status cme-modal-status is-error'; }
              return false;
            }
          }
          if (statusEl) { statusEl.textContent = '当前未启用短链解析，请直接粘贴网页版视频链接'; statusEl.className = 'project-modal-status cme-modal-status is-error'; }
          return false;
        }

        if (!insertVideoNodeOrSyntax(raw, title)) {
          if (statusEl) { statusEl.textContent = '不支持该视频链接，请使用 B站 / 腾讯 / 优酷 / YouTube 或公开 https 链接'; statusEl.className = 'project-modal-status cme-modal-status is-error'; }
          return false;
        }
        return true;
      },
    });
  }

  function openLinkModal() {
    const applyHref = (href) => {
      const clean = String(href || '').trim();
      if (!clean || !/^https?:\/\//i.test(clean)) return false;
      if (mode === 'wysiwyg') {
        tiptap.chain().focus().extendMarkRange('link').setLink({ href: clean, target: '_blank', rel: 'noopener noreferrer' }).run();
      } else {
        insertTextInTextarea('[链接文字](' + clean + ')');
      }
      return true;
    };
    openModal({
      title: '插入超链接',
      confirmText: '插入链接',
      contentHtml:
        '<div class="project-modal-field cme-modal-field">' +
          '<label for="se-link-url">链接地址（仅支持 http:// 或 https://）</label>' +
          '<input type="url" id="se-link-url" placeholder="https://example.com" value="https://">' +
        '</div>' +
        '<div class="project-modal-status cme-modal-status" id="se-link-status"></div>',
      onConfirm(body) {
        const val = ((body.querySelector('#se-link-url') || {}).value || '').trim();
        const st = body.querySelector('#se-link-status');
        if (!/^https?:\/\/\S+/i.test(val)) {
          if (st) { st.textContent = '请输入以 http:// 或 https:// 开头的完整网址'; st.className = 'project-modal-status cme-modal-status is-error'; }
          return false;
        }
        return applyHref(val);
      },
    });
  }

  function openHelpModal() {
    openModal({
      title: '快捷键与语法速查',
      wide: true,
      hideCancel: true,
      confirmText: '知道了',
      contentHtml:
        '<div class="project-modal-help-list cme-modal-help-list">' +
          '<div class="project-modal-help-item cme-modal-help-item"><span>原地保存草稿</span><code>Ctrl+S</code></div>' +
          '<div class="project-modal-help-item cme-modal-help-item"><span>唤出斜杠指令菜单</span><code>/</code></div>' +
          '<div class="project-modal-help-item cme-modal-help-item"><span>加粗 / 斜体</span><code>**文字**</code> / <code>*文字*</code></div>' +
          '<div class="project-modal-help-item cme-modal-help-item"><span>荧光高亮</span><code>==重点==</code></div>' +
          '<div class="project-modal-help-item cme-modal-help-item"><span>行内 / 块级公式</span><code>$x$</code> / <code>$$...$$</code></div>' +
          '<div class="project-modal-help-item cme-modal-help-item"><span>脚注引用</span><code>[^1]</code></div>' +
          '<div class="project-modal-help-item cme-modal-help-item"><span>第三方视频流</span><code>@[video](链接)</code></div>' +
          '<div class="project-modal-help-item cme-modal-help-item"><span>' + escapeHtml(labels.calloutHelpLabel) + '</span><code>&gt; [!TIP]</code></div>' +
        '</div>',
    });
  }

  function insertTableBySize(rows, cols) {
    if (mode === 'wysiwyg') {
      tiptap.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run();
    } else {
      const header = '| ' + Array.from({ length: cols }, (_, i) => '列' + (i + 1)).join(' | ') + ' |';
      const sep = '| ' + Array.from({ length: cols }, () => '---').join(' | ') + ' |';
      const body = Array.from({ length: Math.max(1, rows - 1) }, () => (
        '| ' + Array.from({ length: cols }, () => ' ').join(' | ') + ' |'
      )).join('\n');
      insertTextInTextarea('\n\n' + header + '\n' + sep + '\n' + body + '\n\n');
    }
  }

  function insertTextInTextarea(text) {
    const start = sourceTextarea.selectionStart || 0;
    const end = sourceTextarea.selectionEnd || 0;
    const val = sourceTextarea.value || '';
    sourceTextarea.value = val.slice(0, start) + text + val.slice(end);
    sourceTextarea.selectionStart = sourceTextarea.selectionEnd = start + text.length;
    sourceTextarea.focus();
    markDirtyAndNotify();
    scheduleSplitPreview();
  }

  function execCommand(cmd) {
    if (cmd === 'image') {
      if (typeof opts.onUploadImage !== 'function') {
        notify(labels.noImageUploadHandler);
        return;
      }
      fileInput.value = '';
      fileInput.click();
      return;
    }
    if (cmd === 'table') { openTableModal(); return; }
    if (cmd === 'video') { openVideoModal(); return; }
    if (cmd === 'help') { openHelpModal(); return; }
    if (cmd === 'link') { openLinkModal(); return; }

    if (mode !== 'wysiwyg') {
      const snippets = {
        h1: '\n# ', h2: '\n## ', h3: '\n### ',
        bold: '**加粗文字**', italic: '*斜体文字*', strike: '~~删除线~~',
        highlight: '==高亮重点==', inlineCode: '`代码`',
        bullet: '\n- 列表项', ordered: '\n1. 列表项', task: '\n- [ ] 待办事项',
        quote: '\n> 引用内容',
        callout: '\n> [!TIP]\n> ' + labels.calloutTipDefaultText.replace(/[：:]\s*$/, '') + '\n',
        'callout-tip': '\n> [!TIP]\n> ' + labels.calloutTipDefaultText.replace(/[：:]\s*$/, '') + '\n',
        'callout-warning': '\n> [!WARNING]\n> ' + labels.calloutWarningDefaultText.replace(/[：:]\s*$/, '') + '\n',
        math: '\n$$\n' + labels.defaultMathLatex + '\n$$\n',
        code: '\n```\n代码内容\n```\n',
        hr: '\n---\n',
        link: '[链接文字](https://)',
      };
      if (snippets[cmd]) insertTextInTextarea(snippets[cmd]);
      return;
    }

    const ch = tiptap.chain().focus();
    switch (cmd) {
      case 'undo': ch.undo().run(); break;
      case 'redo': ch.redo().run(); break;
      case 'h1': ch.toggleHeading({ level: 1 }).run(); break;
      case 'h2': ch.toggleHeading({ level: 2 }).run(); break;
      case 'h3': ch.toggleHeading({ level: 3 }).run(); break;
      case 'bold': ch.toggleBold().run(); break;
      case 'italic': ch.toggleItalic().run(); break;
      case 'strike': ch.toggleStrike().run(); break;
      case 'highlight': ch.toggleHighlight().run(); break;
      case 'inlineCode': ch.toggleCode().run(); break;
      case 'bullet': ch.toggleBulletList().run(); break;
      case 'ordered': ch.toggleOrderedList().run(); break;
      case 'task': ch.toggleTaskList().run(); break;
      case 'quote': ch.toggleBlockquote().run(); break;
      case 'code': ch.toggleCodeBlock().run(); break;
      case 'hr': ch.setHorizontalRule().run(); break;
      case 'callout':
      case 'callout-tip':
        ch.insertContent({ type: 'callout', attrs: { calloutType: 'tip' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: labels.calloutTipDefaultText }] }] }).run();
        break;
      case 'callout-warning':
        ch.insertContent({ type: 'callout', attrs: { calloutType: 'warning' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: labels.calloutWarningDefaultText }] }] }).run();
        break;
      case 'math':
        ch.insertContent([{ type: 'mathBlock', attrs: { latex: labels.defaultMathLatex } }, { type: 'paragraph' }]).run();
        break;
    }
  }

  function bindToolbarClicks(container) {
    container.addEventListener('mousedown', (e) => {
      const btn = e.target.closest('[data-se-cmd]');
      if (!btn) return;
      e.preventDefault();
      execCommand(btn.getAttribute('data-se-cmd'));
    });
  }
  bindToolbarClicks(toolbar);
  bindToolbarClicks(bubbleMenu);
  bindToolbarClicks(mobileBar);

  tableBar.addEventListener('mousedown', (e) => {
    const btn = e.target.closest('[data-se-tbl]');
    if (!btn) return;
    e.preventDefault();
    const act = btn.getAttribute('data-se-tbl');
    const ch = tiptap.chain().focus();
    if (act === 'addRowBefore') ch.addRowBefore().run();
    else if (act === 'addRowAfter') ch.addRowAfter().run();
    else if (act === 'deleteRow') ch.deleteRow().run();
    else if (act === 'addColBefore') ch.addColumnBefore().run();
    else if (act === 'addColAfter') ch.addColumnAfter().run();
    else if (act === 'deleteCol') ch.deleteColumn().run();
    else if (act === 'deleteTable') ch.deleteTable().run();
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files[0]) {
      uploadAndInsertImage(fileInput.files[0]);
    }
  });

  function syncMobileViewportBar() {
    if (destroyed || typeof window === 'undefined' || !window.visualViewport) return;
    const isNarrow = window.innerWidth <= 760;
    const keyboardHeight = window.innerHeight - window.visualViewport.height;
    const show = isNarrow && keyboardHeight > 120;
    mobileBar.classList.toggle('hidden', !show);
    if (show) {
      const bottomOffset = Math.max(0, window.innerHeight - (window.visualViewport.offsetTop + window.visualViewport.height));
      mobileBar.style.transform = 'translate3d(0,' + (-Math.round(bottomOffset)) + 'px,0)';
    } else {
      mobileBar.style.transform = '';
    }
  }
  if (typeof window !== 'undefined' && window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
    window.visualViewport.addEventListener('resize', syncMobileViewportBar);
    window.visualViewport.addEventListener('scroll', syncMobileViewportBar);
  }

  function getValue() {
    if (docChangeSeq === loadedSeq) return rawMarkdown;
    if (mode === 'wysiwyg') return MdRoundtrip.tiptapDocToMarkdown(tiptap.getJSON(), rawMarkdown, true);
    return sourceTextarea.value;
  }

  function setValue(md, setOpts) {
    const text = String(md == null ? '' : md);
    const keepDirty = !!(setOpts && setOpts.markDirty);
    suppressChange = true;
    try {
      rawMarkdown = text;
      sourceTextarea.value = text;
      const doc = MdRoundtrip.markdownToTiptapDoc(text);
      tiptap.commands.setContent(doc, { emitUpdate: false });
      if (keepDirty) docChangeSeq += 1;
      else loadedSeq = docChangeSeq;
      if (mode === 'split') scheduleSplitPreview();
    } finally {
      suppressChange = false;
    }
    if (typeof opts.onOutlineChange === 'function') {
      opts.onOutlineChange(extractHeadings());
    }
  }

  function setMode(nextMode) {
    if (isComposing) return mode;
    if (nextMode !== 'wysiwyg' && nextMode !== 'split' && nextMode !== 'source') return mode;
    if (nextMode === mode) return mode;

    const currentMd = getValue();
    rawMarkdown = currentMd;

    mode = nextMode;
    stage.className = 'se-stage se-mode-' + mode;
    wysiwygWrap.classList.toggle('hidden', mode !== 'wysiwyg');
    sourceWrap.classList.toggle('hidden', mode === 'wysiwyg');
    splitPreviewWrap.classList.toggle('hidden', mode !== 'split');
    bubbleMenu.classList.add('hidden');
    closeSlashMenu();
    tableBar.classList.add('hidden');

    suppressChange = true;
    try {
      if (mode === 'wysiwyg') {
        const doc = MdRoundtrip.markdownToTiptapDoc(currentMd);
        tiptap.commands.setContent(doc, { emitUpdate: false });
      } else {
        sourceTextarea.value = currentMd;
        if (mode === 'split') {
          renderMarkdownSafe(splitPreviewWrap, currentMd, {
            renderMathML: opts.renderMathML,
            calloutLabels: opts.calloutLabels,
          });
        }
      }
    } finally {
      suppressChange = false;
    }
    if (typeof opts.onModeChange === 'function') opts.onModeChange(mode);
    if (typeof opts.onOutlineChange === 'function') opts.onOutlineChange(extractHeadings());
    return mode;
  }

  function insertMarkdownAtCursor(mdSnippet) {
    const snippet = String(mdSnippet || '');
    if (!snippet) return;
    if (mode === 'wysiwyg') {
      const parsed = MdRoundtrip.markdownToTiptapDoc(snippet);
      const nodes = (parsed && Array.isArray(parsed.content)) ? parsed.content : [];
      if (nodes.length) {
        tiptap.chain().focus().insertContent(nodes).run();
      }
    } else {
      insertTextInTextarea('\n' + snippet + '\n');
    }
  }

  function markSavedAt(seq) {
    if (typeof seq === 'number' && seq >= loadedSeq) loadedSeq = seq;
    else loadedSeq = docChangeSeq;
  }

  function destroy() {
    destroyed = true;
    clearTimeout(splitPreviewTimer);
    if (typeof window !== 'undefined' && window.visualViewport && typeof window.visualViewport.removeEventListener === 'function') {
      window.visualViewport.removeEventListener('resize', syncMobileViewportBar);
      window.visualViewport.removeEventListener('scroll', syncMobileViewportBar);
    }
    try { tiptap.destroy(); } catch {}
    hostEl.innerHTML = '';
  }

  if (typeof opts.value === 'string' && opts.value.length > 0) {
    setValue(opts.value);
  }

  return {
    getValue,
    setValue,
    setMode,
    getMode: () => mode,
    insertMarkdownAtCursor,
    getChangeSeq: () => docChangeSeq,
    isDirty: () => docChangeSeq > loadedSeq,
    isComposing: () => isComposing,
    markSavedAt,
    extractHeadings,
    focus() {
      if (mode === 'wysiwyg') tiptap.commands.focus();
      else sourceTextarea.focus();
    },
    destroy,
    _tiptap: tiptap,
  };
}

export { defaultOpenModal, defaultPrompt, defaultNotify };

export const CunzaiMarkdownEditor = {
  create: createMarkdownEditor,
  compressImageForUpload,
  SLASH_COMMANDS,
  DEFAULT_EDITOR_LABELS,
  SE_ICONS,
  defaultOpenModal,
  defaultPrompt,
  defaultNotify,
};

export default CunzaiMarkdownEditor;
