// 独立共享双模 Markdown 编辑器（Tiptap Headless + 分屏/源码）
// 零框架依赖、零外链、严格 CSP 合规（injectCSS: false，零内联 onclick / style 属性）
// 所有网络请求（图片上传/外链转存/b23短链解析）通过 options 回调注入，内部零 fetch。
import { TiptapVendor, resolveGlobalRenderMathML } from './tiptap-vendor.js';
import { MdMedia } from '../core/media.js';
import { MdRoundtrip } from '../core/roundtrip.js';
import {
  DEFAULT_TEXT_COLOR_ID,
  DEFAULT_HIGHLIGHT_COLOR_ID,
  GRAY_COLOR_SWATCHES,
  STANDARD_COLOR_ROWS,
  GRADIENT_COLOR_SWATCHES,
  getColorSwatch,
  normalizeColorId,
} from '../core/colors.js';
import { renderMarkdownSafe, printMarkdownArticle } from '../reader/index.js';
import { defaultOpenModal, defaultPrompt, defaultNotify } from './default-modal.js';
import { layoutNativeHtmlTable } from '../../../table-layout/dist/esm/dom.js';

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
  underline: svgIcon('<path d="M6 4v6a6 6 0 0 0 12 0V4"/><line x1="4" x2="20" y1="20" y2="20"/>'),
  strike: svgIcon('<path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><line x1="4" x2="20" y1="12" y2="12"/>'),
  textColor: svgIcon('<path d="M6 17 12 4l6 13"/><path d="M8.5 12h7"/>'),
  highlight: svgIcon('<path d="m9 11-5 5v2.5h7.5l3-3"/><path d="m20.5 10.5-4.2-4.2a1.8 1.8 0 0 0-2.5 0L8.8 11.3a1.8 1.8 0 0 0 0 2.5l4.2 4.2a1.8 1.8 0 0 0 2.5 0l5-5a1.8 1.8 0 0 0 0-2.5Z"/>'),
  inlineCode: svgIcon('<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>'),
  bullet: svgIcon('<line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><line x1="3" x2="3.01" y1="6" y2="6"/><line x1="3" x2="3.01" y1="12" y2="12"/><line x1="3" x2="3.01" y1="18" y2="18"/>'),
  alignLeft: svgIcon('<line x1="3" x2="21" y1="6" y2="6"/><line x1="3" x2="15" y1="12" y2="12"/><line x1="3" x2="18" y1="18" y2="18"/>'),
  alignCenter: svgIcon('<line x1="3" x2="21" y1="6" y2="6"/><line x1="6" x2="18" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/>'),
  alignRight: svgIcon('<line x1="3" x2="21" y1="6" y2="6"/><line x1="9" x2="21" y1="12" y2="12"/><line x1="6" x2="21" y1="18" y2="18"/>'),
  alignJustify: svgIcon('<line x1="3" x2="21" y1="6" y2="6"/><line x1="3" x2="21" y1="12" y2="12"/><line x1="3" x2="21" y1="18" y2="18"/>'),
  lineHeight: svgIcon('<path d="M6 5v14"/><path d="m3.5 7.5 2.5-2.5 2.5 2.5"/><path d="m3.5 16.5 2.5 2.5 2.5-2.5"/><line x1="12" x2="21" y1="6" y2="6"/><line x1="12" x2="21" y1="12" y2="12"/><line x1="12" x2="21" y1="18" y2="18"/>'),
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
  hr: svgIcon('<line x1="3" x2="21" y1="12" y2="12"/><line x1="7" x2="17" y1="6" y2="6" opacity="0.45"/><line x1="7" x2="17" y1="18" y2="18" opacity="0.45"/>'),
  help: svgIcon('<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>'),
  chevronDown: svgIcon('<path d="m6 9 6 6 6-6"/>'),
  check: svgIcon('<polyline points="20 6 9 17 4 12"/>'),
  modeWysiwyg: svgIcon('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>'),
  modeSplit: svgIcon('<rect width="18" height="18" x="3" y="3" rx="2"/><line x1="12" x2="12" y1="3" y2="21"/>'),
  modeSource: svgIcon('<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><path d="m10 13-2 2 2 2"/><path d="m14 17 2-2-2-2"/>'),
  exportMd: svgIcon('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>'),
  printPdf: svgIcon('<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/>'),
  moreHorizontal: svgIcon('<circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/>'),
  plus: svgIcon('<line x1="12" x2="12" y1="5" y2="19"/><line x1="5" x2="19" y1="12" y2="12"/>'),
  tblRowAbove: svgIcon('<rect x="3" y="12" width="18" height="8" rx="1.5"/><path d="M12 3v6"/><path d="M9 6h6"/>'),
  tblRowBelow: svgIcon('<rect x="3" y="4" width="18" height="8" rx="1.5"/><path d="M12 15v6"/><path d="M9 18h6"/>'),
  tblDelRow: svgIcon('<rect x="3" y="4" width="18" height="6" rx="1"/><path d="m9 14 6 6"/><path d="m15 14-6 6"/>'),
  tblColLeft: svgIcon('<rect x="12" y="3" width="8" height="18" rx="1.5"/><path d="M6 9v6"/><path d="M3 12h6"/>'),
  tblColRight: svgIcon('<rect x="4" y="3" width="8" height="18" rx="1.5"/><path d="M18 9v6"/><path d="M15 12h6"/>'),
  tblDelCol: svgIcon('<rect x="4" y="3" width="6" height="18" rx="1"/><path d="m14 9 6 6"/><path d="m20 9-6 6"/>'),
  tblHeaderRow: svgIcon('<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" x2="21" y1="10" y2="10"/><line x1="8" x2="16" y1="7" y2="7"/>'),
  tblMergeSplit: svgIcon('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d="M15 4v16"/><path d="M9 12h6"/>'),
  tblAutoWidth: svgIcon('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 12h10"/><polyline points="10 9 7 12 10 15"/><polyline points="14 9 17 12 14 15"/>'),
  trash: svgIcon('<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
  rotateCw: svgIcon('<rect x="3" y="11" width="10" height="10" rx="1.8"/><path d="M13 5a7 7 0 0 1 7 7"/><polyline points="17.5 10 20 12.5 22 9.5"/>'),
  crop: svgIcon('<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>'),
  imgResize: svgIcon('<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" x2="14" y1="3" y2="10"/><line x1="3" x2="10" y1="21" y2="14"/>'),
  imgStyle: svgIcon('<rect x="3" y="3" width="18" height="18" rx="3"/><rect x="7" y="7" width="10" height="10" rx="1.5"/>'),
  reset: svgIcon('<line x1="4" x2="4" y1="5" y2="19"/><path d="M9 12h7.5a3.5 3.5 0 0 1 0 7H11"/><polyline points="12 9 9 12 12 15"/>'),
};

export const HEADING_OPTIONS = [
  { level: 0, cmd: 'paragraph', label: '正文', shortcut: 'Alt Ctrl 0' },
  { level: 1, cmd: 'h1', label: '标题1', shortcut: 'Alt Ctrl 1' },
  { level: 2, cmd: 'h2', label: '标题2', shortcut: 'Alt Ctrl 2' },
  { level: 3, cmd: 'h3', label: '标题3', shortcut: 'Alt Ctrl 3' },
  { level: 4, cmd: 'h4', label: '标题4', shortcut: 'Alt Ctrl 4' },
  { level: 5, cmd: 'h5', label: '标题5', shortcut: 'Alt Ctrl 5' },
  { level: 6, cmd: 'h6', label: '标题6', shortcut: 'Alt Ctrl 6' },
];

export const FONT_SIZE_OPTIONS = [
  { value: 'default', label: '默认' },
  { value: '12', label: '12px' },
  { value: '13', label: '13px' },
  { value: '14', label: '14px' },
  { value: '15', label: '15px' },
  { value: '16', label: '16px' },
  { value: '18', label: '18px' },
  { value: '20', label: '20px' },
  { value: '22', label: '22px' },
  { value: '24', label: '24px' },
  { value: '28', label: '28px' },
  { value: '32', label: '32px' },
  { value: '36', label: '36px' },
];

const FONT_SIZE_VALUE_SET = {
  '12': '12', '13': '13', '14': '14', '15': '15', '16': '16', '18': '18',
  '20': '20', '22': '22', '24': '24', '28': '28', '32': '32', '36': '36',
};

function normalizeFontSizeVal(val) {
  if (val == null) return null;
  const s = String(val).trim();
  if (!s || s === 'default') return null;
  const m = s.match(/^(\d{2})(?:px)?$/i);
  return (m && FONT_SIZE_VALUE_SET[m[1]]) ? FONT_SIZE_VALUE_SET[m[1]] : null;
}

export const ALIGN_OPTIONS = [
  { value: 'left', icon: 'alignLeft', label: '左对齐' },
  { value: 'center', icon: 'alignCenter', label: '居中对齐' },
  { value: 'right', icon: 'alignRight', label: '右对齐' },
  { value: 'justify', icon: 'alignJustify', label: '两端对齐' },
];

export const LINE_HEIGHT_OPTIONS = [
  { value: 'default', label: '默认' },
  { value: '1', label: '1' },
  { value: '1.15', label: '1.15' },
  { value: '1.5', label: '1.5' },
  { value: '1.75', label: '1.75' },
  { value: '2', label: '2' },
  { value: '2.5', label: '2.5' },
  { value: '3', label: '3' },
];

const LINE_HEIGHT_VALUE_MAP = {
  '1': '1',
  '1-15': '1.15', '1.15': '1.15',
  '1-5': '1.5', '1.5': '1.5',
  '1-75': '1.75', '1.75': '1.75',
  '2': '2',
  '2-5': '2.5', '2.5': '2.5',
  '3': '3',
};

function normalizeLineHeightValue(val) {
  if (val == null) return null;
  const key = String(val).trim();
  return LINE_HEIGHT_VALUE_MAP[key] || null;
}

function lineHeightValueToClass(val) {
  const norm = normalizeLineHeightValue(val);
  return norm ? ('cme-lh-' + norm.replace('.', '-')) : '';
}

export const IMAGE_SIZE_PRESETS = ['25%', '50%', '75%', '100%'];

export const IMAGE_STYLE_OPTIONS = [
  { value: 'none', label: '无样式' },
  { value: 'border', label: '细边框' },
  { value: 'shadow', label: '柔和阴影' },
  { value: 'card', label: '边框卡片' },
  { value: 'rounded', label: '大圆角' },
];

const IMG_STYLE_TOKENS = { border: 'border', shadow: 'shadow', card: 'card', rounded: 'rounded' };
const IMG_ALIGN_TOKENS = { left: 'left', center: 'center', right: 'right' };

function parseImgWidthPctVal(val) {
  if (val == null) return null;
  const m = String(val).trim().match(/^(\d{1,3})%$/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return (n >= 1 && n <= 100) ? String(n) : null;
}

function normalizeImgWidthVal(val) {
  if (val == null) return null;
  const s = String(val).trim();
  if (!s || s === 'auto') return null;
  const pct = parseImgWidthPctVal(s);
  if (pct) return pct + '%';
  const m = s.match(/^(\d{2,4})(?:px)?$/i);
  if (m) {
    const n = parseInt(m[1], 10);
    if (n >= 24 && n <= 2400) return String(n);
  }
  return null;
}

function normalizeImgRotateVal(val) {
  const n = parseInt(val, 10) || 0;
  const norm = ((n % 360) + 360) % 360;
  return (norm === 90 || norm === 180 || norm === 270) ? norm : 0;
}

function normalizeImgAlignVal(val) {
  if (!val) return null;
  return IMG_ALIGN_TOKENS[String(val).trim().toLowerCase()] || null;
}

function normalizeImgStyleVal(val) {
  if (!val || val === 'none') return null;
  return IMG_STYLE_TOKENS[String(val).trim().toLowerCase()] || null;
}

function normalizeImgHrefVal(val) {
  if (!val) return null;
  const s = String(val).trim();
  return /^https?:\/\/\S+$/i.test(s) ? s : null;
}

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
  const { Node, Mark, Extension, Highlight, Image: TiptapImage, Plugin, PluginKey, NodeSelection, mergeAttributes } = vendor;
  const { openPrompt, renderMathML, contentClassName, calloutLabels, onResolveVideoPoster, pendingTypingColors, pendingInlineFormats, pendingColorMetaKey, isSuppressingChange, isComposingNow } = ctxOpts;

  const TextColorMark = Mark.create({
    name: 'textColor',
    inclusive: true,
    excludes: 'textColor',
    addAttributes() {
      return {
        color: {
          default: null,
          parseHTML(element) {
            const attr = element.getAttribute('data-cme-fg');
            if (attr) return normalizeColorId(attr);
            const cls = (element.getAttribute('class') || '').match(/\bcme-fg-([a-z0-9-]+)\b/i);
            return cls ? normalizeColorId(cls[1]) : null;
          },
          renderHTML(attrs) {
            const id = normalizeColorId(attrs.color);
            if (!id) return {};
            return { class: 'cme-fg-' + id, 'data-cme-fg': id };
          },
        },
      };
    },
    parseHTML() {
      return [
        { tag: 'span[data-cme-fg]' },
        {
          tag: 'span[class]',
          getAttrs(element) {
            const cls = (element.getAttribute('class') || '').match(/\bcme-fg-([a-z0-9-]+)\b/i);
            const id = cls ? normalizeColorId(cls[1]) : null;
            return id ? { color: id } : false;
          },
        },
      ];
    },
    renderHTML({ HTMLAttributes }) {
      return ['span', mergeAttributes(HTMLAttributes), 0];
    },
    addCommands() {
      return {
        setTextColor: (colorId) => ({ commands }) => {
          const id = normalizeColorId(colorId);
          if (!id) return commands.unsetMark(this.name);
          return commands.setMark(this.name, { color: id });
        },
        unsetTextColor: () => ({ commands }) => commands.unsetMark(this.name),
      };
    },
  });

  const FontSizeMark = Mark.create({
    name: 'fontSize',
    inclusive: true,
    excludes: 'fontSize',
    addAttributes() {
      return {
        size: {
          default: null,
          parseHTML(element) {
            const attr = element.getAttribute('data-cme-fs');
            if (attr) return normalizeFontSizeVal(attr);
            const cls = (element.getAttribute('class') || '').match(/\bcme-fs-(\d{2})\b/i);
            return cls ? normalizeFontSizeVal(cls[1]) : null;
          },
          renderHTML(attrs) {
            const sz = normalizeFontSizeVal(attrs && attrs.size);
            if (!sz) return {};
            return { class: 'cme-fs-' + sz, 'data-cme-fs': sz };
          },
        },
      };
    },
    parseHTML() {
      return [
        { tag: 'span[data-cme-fs]' },
        {
          tag: 'span[class]',
          getAttrs(element) {
            const cls = (element.getAttribute('class') || '').match(/\bcme-fs-(\d{2})\b/i);
            const sz = cls ? normalizeFontSizeVal(cls[1]) : null;
            return sz ? { size: sz } : false;
          },
        },
      ];
    },
    renderHTML({ HTMLAttributes }) {
      return ['span', mergeAttributes(HTMLAttributes), 0];
    },
    addCommands() {
      return {
        setFontSize: (sizeVal) => ({ commands }) => {
          const sz = normalizeFontSizeVal(sizeVal);
          if (!sz) return commands.unsetMark(this.name);
          return commands.setMark(this.name, { size: sz });
        },
        unsetFontSize: () => ({ commands }) => commands.unsetMark(this.name),
      };
    },
  });

  const CmeHighlightMark = Highlight.extend({
    inclusive: true,
    excludes: 'highlight',
    addAttributes() {
      return {
        color: {
          default: null,
          parseHTML(element) {
            const attr = element.getAttribute('data-cme-bg');
            if (attr) return normalizeColorId(attr);
            const cls = (element.getAttribute('class') || '').match(/\bcme-bg-([a-z0-9-]+)\b/i);
            return cls ? normalizeColorId(cls[1]) : null;
          },
          renderHTML(attrs) {
            const id = normalizeColorId(attrs.color);
            if (!id) return { class: 'md-mark' };
            return { class: 'md-mark cme-bg-' + id, 'data-cme-bg': id };
          },
        },
      };
    },
    renderHTML({ HTMLAttributes }) {
      return ['mark', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
    },
  }).configure({ multicolor: true });

  const TextAlignExtension = Extension.create({
    name: 'cmeTextAlign',
    addGlobalAttributes() {
      return [{
        types: ['paragraph', 'heading', 'tableCell', 'tableHeader'],
        attributes: {
          textAlign: {
            default: null,
            parseHTML(element) {
              const attr = (element.getAttribute('data-cme-align') || '').toLowerCase();
              if (attr === 'center' || attr === 'right' || attr === 'justify') return attr;
              const cls = (element.getAttribute('class') || '').match(/\bcme-align-(center|right|justify)\b/i);
              return cls ? cls[1].toLowerCase() : null;
            },
            renderHTML(attrs) {
              const al = attrs && attrs.textAlign;
              if (al !== 'center' && al !== 'right' && al !== 'justify') return {};
              return { class: 'cme-align-' + al, 'data-cme-align': al };
            },
          },
        },
      }];
    },
    addCommands() {
      return {
        setTextAlign: (alignment) => ({ tr, state, dispatch }) => {
          const val = (alignment === 'center' || alignment === 'right' || alignment === 'justify') ? alignment : null;
          const { from, to } = state.selection;
          let changed = false;
          state.doc.nodesBetween(from, to, (node, pos) => {
            if (node.type.name === 'paragraph' || node.type.name === 'heading') {
              const cur = node.attrs.textAlign || null;
              if (cur !== val) {
                if (dispatch) {
                  tr.setNodeMarkup(pos, undefined, Object.assign({}, node.attrs, { textAlign: val, cleanHash: null }));
                }
                changed = true;
              }
            }
          });
          return changed || true;
        },
        setTableColumnAlign: (alignment) => ({ tr, state, dispatch }) => {
          const val = (alignment === 'center' || alignment === 'right') ? alignment : null;
          const $from = state.selection.$from;
          let tableDepth = -1;
          let rowDepth = -1;
          let cellDepth = -1;
          for (let d = $from.depth; d >= 0; d -= 1) {
            const name = $from.node(d).type.name;
            if (cellDepth < 0 && (name === 'tableCell' || name === 'tableHeader')) cellDepth = d;
            if (rowDepth < 0 && name === 'tableRow') rowDepth = d;
            if (name === 'table') { tableDepth = d; break; }
          }
          if (tableDepth < 0 || rowDepth < 0 || cellDepth < 0) return false;
          const curRow = $from.node(rowDepth);
          const cellIndexInRow = $from.index(rowDepth);
          let targetCol = 0;
          for (let i = 0; i < cellIndexInRow; i += 1) {
            targetCol += (curRow.child(i).attrs && curRow.child(i).attrs.colspan) || 1;
          }
          const tableNode = $from.node(tableDepth);
          const tablePos = $from.before(tableDepth);
          if (dispatch) {
            let rowPos = tablePos + 1;
            for (let r = 0; r < tableNode.childCount; r += 1) {
              const row = tableNode.child(r);
              let colCursor = 0;
              let cPos = rowPos + 1;
              for (let c = 0; c < row.childCount; c += 1) {
                const cell = row.child(c);
                const span = (cell.attrs && cell.attrs.colspan) || 1;
                if (colCursor <= targetCol && targetCol < colCursor + span) {
                  tr.setNodeMarkup(cPos, undefined, Object.assign({}, cell.attrs, { textAlign: val }));
                  break;
                }
                colCursor += span;
                cPos += cell.nodeSize;
              }
              rowPos += row.nodeSize;
            }
            tr.setNodeMarkup(tablePos, undefined, Object.assign({}, tableNode.attrs, { cleanHash: null }));
          }
          return true;
        },
      };
    },
  });

  const LineHeightExtension = Extension.create({
    name: 'cmeLineHeight',
    addGlobalAttributes() {
      return [{
        types: ['paragraph', 'heading'],
        attributes: {
          lineHeight: {
            default: null,
            parseHTML(element) {
              const attr = element.getAttribute('data-cme-lh');
              if (attr) return normalizeLineHeightValue(attr);
              const cls = (element.getAttribute('class') || '').match(/\bcme-lh-(1-15|1-5|1-75|2-5|1|2|3)\b/i);
              return cls ? normalizeLineHeightValue(cls[1]) : null;
            },
            renderHTML(attrs) {
              const norm = normalizeLineHeightValue(attrs && attrs.lineHeight);
              if (!norm) return {};
              return { class: lineHeightValueToClass(norm), 'data-cme-lh': norm };
            },
          },
        },
      }];
    },
    addCommands() {
      return {
        setLineHeight: (value) => ({ tr, state, dispatch }) => {
          const val = (value === 'default' || !value) ? null : normalizeLineHeightValue(value);
          const { from, to } = state.selection;
          let changed = false;
          state.doc.nodesBetween(from, to, (node, pos) => {
            if (node.type.name === 'paragraph' || node.type.name === 'heading') {
              const cur = normalizeLineHeightValue(node.attrs && node.attrs.lineHeight);
              if (cur !== val) {
                if (dispatch) {
                  tr.setNodeMarkup(pos, undefined, Object.assign({}, node.attrs, { lineHeight: val, cleanHash: null }));
                }
                changed = true;
              }
            }
          });
          return changed || true;
        },
      };
    },
  });

  const INLINE_FORMAT_KEYS = ['bold', 'italic', 'underline', 'strike', 'code'];

  // 兜底空选区选色与行内格式（加粗/斜体/删除线/行内代码）开关后的英文直输与中文 IME 上屏
  const PendingColorTypingExtension = Extension.create({
    name: 'cmePendingColorTyping',
    priority: 1000,
    addKeyboardShortcuts() {
      const isHeadingOnlySelection = (stateObj) => {
        const { selection, doc } = stateObj;
        if (selection.empty) {
          return !!(selection.$from && selection.$from.parent && selection.$from.parent.type && selection.$from.parent.type.name === 'heading');
        }
        let hasHeading = false;
        let hasOther = false;
        doc.nodesBetween(selection.from, selection.to, (node) => {
          if (node.isTextblock) {
            if (node.type.name === 'heading') hasHeading = true;
            else hasOther = true;
          }
        });
        return hasHeading && !hasOther;
      };
      return {
        'Mod-b': () => isHeadingOnlySelection(this.editor.state),
        'Mod-B': () => isHeadingOnlySelection(this.editor.state),
      };
    },
    addProseMirrorPlugins() {
      const pluginKey = new PluginKey('cmePendingColorTyping');
      return [
        new Plugin({
          key: pluginKey,
          appendTransaction(transactions, oldState, newState) {
            if (!pendingTypingColors && !pendingInlineFormats) return null;
            const hasPendingText = pendingTypingColors && pendingTypingColors.text !== undefined;
            const hasPendingHl = pendingTypingColors && pendingTypingColors.highlight !== undefined;
            const hasPendingFs = pendingTypingColors && pendingTypingColors.fontSize !== undefined;
            const activeFormatKeys = pendingInlineFormats
              ? INLINE_FORMAT_KEYS.filter((k) => pendingInlineFormats[k] !== undefined)
              : [];
            if (!hasPendingText && !hasPendingHl && !hasPendingFs && !activeFormatKeys.length) return null;
            if (typeof isSuppressingChange === 'function' && isSuppressingChange()) {
              if (pendingTypingColors) {
                pendingTypingColors.text = undefined;
                pendingTypingColors.highlight = undefined;
                pendingTypingColors.fontSize = undefined;
                pendingTypingColors.used = false;
              }
              if (pendingInlineFormats) {
                INLINE_FORMAT_KEYS.forEach((k) => { pendingInlineFormats[k] = undefined; });
              }
              return null;
            }
            if (typeof isComposingNow === 'function' && isComposingNow()) {
              return null;
            }
            if (transactions.every((t) => t.getMeta(pendingColorMetaKey))) return null;

            const docChanged = transactions.some((t) => t.docChanged);
            const textColorType = newState.schema.marks.textColor;
            const highlightType = newState.schema.marks.highlight;
            const fontSizeType = newState.schema.marks.fontSize;

            function parentAllowsMark(parentNode, mType) {
              if (!mType || !parentNode || !parentNode.type) return false;
              if (parentNode.type.name === 'heading' && (mType.name === 'bold' || mType.name === 'fontSize')) return false;
              return typeof parentNode.type.allowsMarkType === 'function'
                ? parentNode.type.allowsMarkType(mType)
                : true;
            }

            function marksEqual(a, b) {
              if (a.length !== b.length) return false;
              return a.every((ma) => b.some((mb) => ma.eq(mb)));
            }

            function buildDesiredStoredMarks(baseMarks, stateObj) {
              const parentNode = stateObj && stateObj.selection && stateObj.selection.$from
                ? stateObj.selection.$from.parent
                : null;
              let marks = Array.isArray(baseMarks) ? baseMarks.slice() : [];
              if (hasPendingText && textColorType) {
                marks = marks.filter((m) => m.type !== textColorType);
                if (pendingTypingColors.text !== 'clear' && parentAllowsMark(parentNode, textColorType)) {
                  marks = textColorType.create({ color: pendingTypingColors.text }).addToSet(marks);
                }
              }
              if (hasPendingHl && highlightType) {
                marks = marks.filter((m) => m.type !== highlightType);
                if (pendingTypingColors.highlight !== 'clear' && parentAllowsMark(parentNode, highlightType)) {
                  marks = highlightType.create({ color: pendingTypingColors.highlight }).addToSet(marks);
                }
              }
              if (hasPendingFs && fontSizeType) {
                marks = marks.filter((m) => m.type !== fontSizeType);
                if (pendingTypingColors.fontSize !== 'clear' && parentAllowsMark(parentNode, fontSizeType)) {
                  marks = fontSizeType.create({ size: pendingTypingColors.fontSize }).addToSet(marks);
                }
              }
              for (const fk of activeFormatKeys) {
                const mType = newState.schema.marks[fk];
                if (!mType) continue;
                marks = marks.filter((m) => m.type !== mType);
                if (pendingInlineFormats[fk] === 'on' && parentAllowsMark(parentNode, mType)) {
                  marks = mType.create().addToSet(marks);
                }
              }
              return marks;
            }

            function needsStoredMarksSync(stateObj) {
              if (!stateObj.selection.empty) return false;
              const refMarks = stateObj.storedMarks || stateObj.selection.$from.marks();
              const desired = buildDesiredStoredMarks(refMarks, stateObj);
              return !marksEqual(refMarks, desired);
            }

            if (!docChanged) {
              // 若外部命令（如 Ctrl+B / Ctrl+I / Ctrl+Shift+S / Ctrl+E 快捷键）显式修改 storedMarks，同步待命行内格式
              const externalStoredMarksSet = transactions.some((t) => t.storedMarksSet && !t.getMeta(pendingColorMetaKey));
              if (externalStoredMarksSet && pendingInlineFormats && activeFormatKeys.length) {
                const oldRef = oldState.storedMarks || oldState.selection.$from.marks();
                const newRef = newState.storedMarks || newState.selection.$from.marks();
                for (let i = activeFormatKeys.length - 1; i >= 0; i -= 1) {
                  const fk = activeFormatKeys[i];
                  const mType = newState.schema.marks[fk];
                  if (!mType) continue;
                  const had = oldRef.some((m) => m.type === mType);
                  const has = newRef.some((m) => m.type === mType);
                  if (had !== has) {
                    pendingInlineFormats[fk] = has ? 'on' : 'off';
                  }
                }
              }
              // 光标跳到别处（如点击标题行或其他段落）时，保持用户显式开启的 'on' 行内格式（加粗/斜体/删除线/行内代码），
              // 仅清除 'off' 态以免点进其他已有格式文字时误遮蔽其激活态
              if (!newState.selection.eq(oldState.selection) && pendingInlineFormats && activeFormatKeys.length) {
                for (let i = activeFormatKeys.length - 1; i >= 0; i -= 1) {
                  const fk = activeFormatKeys[i];
                  if (pendingInlineFormats[fk] === 'off') {
                    pendingInlineFormats[fk] = undefined;
                    activeFormatKeys.splice(i, 1);
                  }
                }
              }
              if (needsStoredMarksSync(newState)) {
                const base = newState.storedMarks || newState.selection.$from.marks();
                return newState.tr.setStoredMarks(buildDesiredStoredMarks(base, newState)).setMeta(pendingColorMetaKey, true);
              }
              return null;
            }

            // 文档变更：给新插入的文本区间补齐待命颜色与行内格式（兼容英文直输与中文 IME 组合上屏）
            const ranges = [];
            for (let ti = 0; ti < transactions.length; ti += 1) {
              const t = transactions[ti];
              if (!t.docChanged) continue;
              for (let si = 0; si < t.steps.length; si += 1) {
                const map = t.mapping.maps[si];
                if (!map) continue;
                map.forEach((_oldStart, _oldEnd, newStart, newEnd) => {
                  if (newEnd <= newStart) return;
                  let mappedFrom = newStart;
                  let mappedTo = newEnd;
                  for (let restSi = si + 1; restSi < t.mapping.maps.length; restSi += 1) {
                    mappedFrom = t.mapping.maps[restSi].map(mappedFrom, -1);
                    mappedTo = t.mapping.maps[restSi].map(mappedTo, 1);
                  }
                  for (let restTi = ti + 1; restTi < transactions.length; restTi += 1) {
                    mappedFrom = transactions[restTi].mapping.map(mappedFrom, -1);
                    mappedTo = transactions[restTi].mapping.map(mappedTo, 1);
                  }
                  if (mappedTo > mappedFrom) {
                    ranges.push([mappedFrom, mappedTo]);
                  }
                });
              }
            }

            const tr = newState.tr;
            let modified = false;
            let touchedText = false;
            const maxPos = newState.doc.content.size;

            for (const [rawFrom, rawTo] of ranges) {
              const from = Math.max(0, Math.min(rawFrom, maxPos));
              const to = Math.max(from, Math.min(rawTo, maxPos));
              if (to <= from) continue;

              newState.doc.nodesBetween(from, to, (node, pos, parent) => {
                if (!node.isText) return;
                touchedText = true;
                const segFrom = Math.max(from, pos);
                const segTo = Math.min(to, pos + node.nodeSize);
                if (segTo <= segFrom) return;
                if (hasPendingText && textColorType) {
                  if (pendingTypingColors.text === 'clear') {
                    if (node.marks.some((m) => m.type === textColorType)) {
                      tr.removeMark(segFrom, segTo, textColorType);
                      modified = true;
                    }
                  } else if (parentAllowsMark(parent, textColorType) && !node.marks.some((m) => m.type === textColorType && m.attrs.color === pendingTypingColors.text)) {
                    tr.addMark(segFrom, segTo, textColorType.create({ color: pendingTypingColors.text }));
                    modified = true;
                  }
                }
                if (hasPendingHl && highlightType) {
                  if (pendingTypingColors.highlight === 'clear') {
                    if (node.marks.some((m) => m.type === highlightType)) {
                      tr.removeMark(segFrom, segTo, highlightType);
                      modified = true;
                    }
                  } else if (parentAllowsMark(parent, highlightType) && !node.marks.some((m) => m.type === highlightType && m.attrs.color === pendingTypingColors.highlight)) {
                    tr.addMark(segFrom, segTo, highlightType.create({ color: pendingTypingColors.highlight }));
                    modified = true;
                  }
                }
                if (hasPendingFs && fontSizeType) {
                  if (pendingTypingColors.fontSize === 'clear') {
                    if (node.marks.some((m) => m.type === fontSizeType)) {
                      tr.removeMark(segFrom, segTo, fontSizeType);
                      modified = true;
                    }
                  } else if (parentAllowsMark(parent, fontSizeType) && !node.marks.some((m) => m.type === fontSizeType && m.attrs.size === pendingTypingColors.fontSize)) {
                    tr.addMark(segFrom, segTo, fontSizeType.create({ size: pendingTypingColors.fontSize }));
                    modified = true;
                  }
                }
                for (const fk of activeFormatKeys) {
                  const mType = newState.schema.marks[fk];
                  if (!mType) continue;
                  const hasMark = node.marks.some((m) => m.type === mType);
                  if (pendingInlineFormats[fk] === 'on' && !hasMark && parentAllowsMark(parent, mType)) {
                    tr.addMark(segFrom, segTo, mType.create());
                    modified = true;
                  } else if (pendingInlineFormats[fk] === 'off' && hasMark) {
                    tr.removeMark(segFrom, segTo, mType);
                    modified = true;
                  }
                }
              });
            }

            if (touchedText && pendingTypingColors) {
              pendingTypingColors.used = true;
            }

            // 即使本次变更未直接生成新文本（如按 Enter 换行创建空段落），仍保持 storedMarks
            if (needsStoredMarksSync(newState) || (modified && newState.selection.empty)) {
              const base = newState.storedMarks || newState.selection.$from.marks();
              tr.setStoredMarks(buildDesiredStoredMarks(base, newState));
              modified = true;
            }

            if (!modified) return null;
            tr.setMeta(pendingColorMetaKey, true);
            return tr;
          },
        }),
      ];
    },
  });

  const RawAnchorExtension = Extension.create({
    name: 'rawAnchor',
    addGlobalAttributes() {
      return [{
        types: [
          'paragraph', 'heading', 'blockquote', 'codeBlock',
          'bulletList', 'orderedList', 'taskList', 'table', 'horizontalRule', 'image',
          'callout', 'mathBlock', 'videoEmbed', 'footnoteDef', 'rawMarkdownBlock',
        ],
        attributes: {
          rawSlice: { default: null, rendered: false, keepOnSplit: false },
          rawLead: { default: null, rendered: false, keepOnSplit: false },
          rawTrail: { default: null, rendered: false, keepOnSplit: false },
          cleanHash: { default: null, rendered: false, keepOnSplit: false },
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
        const preview = document.createElement('div');
        preview.className = 'se-math-preview';
        preview.setAttribute('title', '点击编辑公式');
        const srcArea = document.createElement('textarea');
        srcArea.className = 'se-raw-textarea hidden';
        srcArea.rows = 3;
        srcArea.placeholder = '输入 LaTeX 公式…（失焦或按 Esc / Ctrl+Enter 完成）';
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

        function closeEditor() {
          if (srcArea.classList.contains('hidden')) return;
          srcArea.classList.add('hidden');
          dom.classList.remove('is-editing');
          if (typeof ctx.getPos === 'function') {
            const pos = ctx.getPos();
            const trimmed = srcArea.value.trim();
            if (typeof pos === 'number' && trimmed !== (ctx.node.attrs.latex || '')) {
              ctx.editor.chain().command((c) => {
                c.tr.setNodeMarkup(pos, undefined, Object.assign({}, ctx.node.attrs, { latex: trimmed, cleanHash: null }));
                return true;
              }).run();
            }
          }
        }

        preview.addEventListener('click', () => {
          const opening = srcArea.classList.contains('hidden');
          if (opening) {
            srcArea.classList.remove('hidden');
            dom.classList.add('is-editing');
            srcArea.focus();
          } else {
            closeEditor();
          }
        });

        srcArea.addEventListener('blur', closeEditor);
        srcArea.addEventListener('keydown', (e) => {
          if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
            e.preventDefault();
            closeEditor();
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
          stopEvent(ev) {
            const t = ev && ev.target;
            return t === srcArea || (t && preview.contains(t));
          },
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
        poster: { default: '' },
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

        const stage = document.createElement('div');
        stage.className = 'se-video-stage';
        dom.appendChild(stage);

        let isPlaying = false;
        let resolvedPosterCache = '';
        let resolvedUrlKey = '';
        let resolvingPoster = false;

        function mountPlayerIframe(parsed, title) {
          dom.classList.add('is-playing');
          dom.classList.remove('is-has-poster');
          stage.innerHTML = '';
          const iframe = document.createElement('iframe');
          iframe.className = 'md-video-iframe';
          iframe.src = parsed.embedUrl;
          iframe.title = title;
          iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation allow-popups');
          iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
          iframe.setAttribute('allow', 'fullscreen; picture-in-picture; encrypted-media');
          iframe.setAttribute('allowfullscreen', 'true');
          iframe.setAttribute('loading', 'lazy');
          stage.appendChild(iframe);
        }

        function renderStage(attrs) {
          const parsed = MdMedia.parseVideoUrl(attrs.url || '');
          const provider = (parsed && parsed.provider) || attrs.provider || 'external';
          const lbl = (parsed && parsed.providerLabel) || attrs.providerLabel || '外部视频';
          const title = attrs.title || (lbl + '视频');
          const canEmbed = !!(parsed && parsed.kind === 'embed' && parsed.embedUrl);
          dom.setAttribute('data-video-provider', provider);

          if (isPlaying && canEmbed) {
            mountPlayerIframe(parsed, title);
            return;
          }

          const explicitPoster = MdMedia.sanitizePosterUrl(attrs.poster || '');
          const effectivePoster = explicitPoster
            || MdMedia.sanitizePosterUrl(parsed && parsed.defaultPosterUrl ? parsed.defaultPosterUrl : '')
            || (resolvedUrlKey === (attrs.url || '') ? resolvedPosterCache : '');

          if (effectivePoster) {
            dom.classList.remove('is-playing');
            dom.classList.add('is-has-poster');
            stage.innerHTML = '';
            const img = document.createElement('img');
            img.className = 'se-video-poster';
            img.src = effectivePoster;
            img.alt = title;
            img.setAttribute('loading', 'lazy');
            img.setAttribute('referrerpolicy', 'no-referrer');
            img.addEventListener('error', () => {
              if (canEmbed) {
                isPlaying = true;
                mountPlayerIframe(parsed, title);
              } else {
                dom.classList.remove('is-has-poster');
                if (img.parentNode) img.parentNode.removeChild(img);
              }
            }, { once: true });
            stage.appendChild(img);

            if (canEmbed) {
              const playBtn = document.createElement('button');
              playBtn.type = 'button';
              playBtn.className = 'se-video-stage-play';
              playBtn.setAttribute('data-se-video-play', '1');
              playBtn.setAttribute('title', '播放视频');
              playBtn.setAttribute('aria-label', '播放视频');
              playBtn.textContent = '▶';
              playBtn.addEventListener('click', () => {
                isPlaying = true;
                mountPlayerIframe(parsed, title);
              });
              stage.appendChild(playBtn);
            }
            return;
          }

          // 若无内置封面且宿主配置了异步封面解析器，先尝试获取封面，获取失败则直接显示播放界面
          if (parsed && typeof onResolveVideoPoster === 'function' && resolvedUrlKey !== (attrs.url || '') && !resolvingPoster) {
            const targetUrl = attrs.url || '';
            resolvedUrlKey = targetUrl;
            resolvingPoster = true;
            Promise.resolve(onResolveVideoPoster(parsed)).then((res) => {
              resolvingPoster = false;
              if (!dom.isConnected || isPlaying || (ctx.node.attrs.url || '') !== targetUrl) return;
              const rawP = res ? (typeof res === 'string' ? res : (res.poster || res.posterUrl || res.cover || '')) : '';
              const cleanP = MdMedia.sanitizePosterUrl(rawP);
              if (cleanP) {
                resolvedPosterCache = cleanP;
                renderStage(ctx.node.attrs);
              } else if (canEmbed) {
                mountPlayerIframe(parsed, title);
              }
            }).catch(() => {
              resolvingPoster = false;
              if (dom.isConnected && !isPlaying && (ctx.node.attrs.url || '') === targetUrl && canEmbed) {
                mountPlayerIframe(parsed, title);
              }
            });
            return;
          }

          // 没有封面时，直接显示视频播放界面
          if (canEmbed) {
            mountPlayerIframe(parsed, title);
            return;
          }

          // 非嵌入型外链媒体（如播客链接）：精简外链跳转入口
          dom.classList.remove('is-playing', 'is-has-poster');
          const watchUrl = (parsed && parsed.watchUrl) || attrs.url || '';
          stage.innerHTML =
            '<a class="se-video-fallback-link" href="' + escapeHtml(watchUrl) + '" target="_blank" rel="noopener noreferrer">' +
              escapeHtml(title || watchUrl) +
            '</a>';
        }

        renderStage(ctx.node.attrs);

        return {
          dom,
          stopEvent(ev) {
            const t = ev && ev.target;
            if (!t) return false;
            return !!(t.closest && (t.closest('[data-se-video-play]') || t.closest('.se-video-fallback-link') || t.closest('iframe')));
          },
          update(updated) {
            if (updated.type !== ctx.node.type) return false;
            const urlChanged = updated.attrs.url !== ctx.node.attrs.url;
            const posterChanged = updated.attrs.poster !== ctx.node.attrs.poster;
            ctx.node = updated;
            if (urlChanged) {
              isPlaying = false;
              resolvedPosterCache = '';
              resolvedUrlKey = '';
              resolvingPoster = false;
            }
            if (urlChanged || posterChanged) {
              renderStage(updated.attrs);
            }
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
        const actions = document.createElement('div');
        actions.className = 'se-atom-actions';
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'se-atom-btn';
        editBtn.setAttribute('data-se-raw-edit', '1');
        editBtn.textContent = '编辑源码';
        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'se-atom-btn se-atom-btn-danger';
        deleteBtn.setAttribute('data-se-raw-delete', '1');
        deleteBtn.setAttribute('aria-label', '删除复杂源码块');
        deleteBtn.textContent = '删除';
        actions.appendChild(editBtn);
        actions.appendChild(deleteBtn);
        bar.appendChild(actions);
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
        deleteBtn.addEventListener('click', () => {
          if (typeof ctx.getPos === 'function') {
            const pos = ctx.getPos();
            if (typeof pos === 'number') {
              ctx.editor.chain().command((c) => {
                c.tr.delete(pos, pos + ctx.node.nodeSize);
                return true;
              }).run();
            }
          }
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
          stopEvent(ev) {
            const target = ev && ev.target;
            return target === ta || (target && actions.contains(target));
          },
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

  const CmeImageNode = TiptapImage.extend({
    addAttributes() {
      const parentAttrs = this.parent ? this.parent() : {};
      return Object.assign({}, parentAttrs, {
        width: {
          default: null,
          parseHTML(element) {
            const cls = element.getAttribute('class') || '';
            const pctM = cls.match(/\bcme-img-w-(100|[1-9]\d?)\b/i);
            if (pctM) return pctM[1] + '%';
            return normalizeImgWidthVal(element.getAttribute('width'));
          },
          renderHTML(attrs) {
            const w = normalizeImgWidthVal(attrs && attrs.width);
            if (!w) return {};
            const pct = parseImgWidthPctVal(w);
            if (pct) return { class: 'cme-img-w-' + pct };
            return { width: w };
          },
        },
        rotate: {
          default: 0,
          parseHTML(element) {
            const cls = element.getAttribute('class') || '';
            const m = cls.match(/\bcme-img-rot-(90|180|270)\b/i);
            if (m) return normalizeImgRotateVal(m[1]);
            return normalizeImgRotateVal(element.getAttribute('data-cme-img-rot'));
          },
          renderHTML(attrs) {
            const rot = normalizeImgRotateVal(attrs && attrs.rotate);
            return rot ? { class: 'cme-img-rot-' + rot, 'data-cme-img-rot': String(rot) } : {};
          },
        },
        align: {
          default: null,
          parseHTML(element) {
            const cls = element.getAttribute('class') || '';
            const m = cls.match(/\bcme-img-align-(left|center|right)\b/i);
            if (m) return normalizeImgAlignVal(m[1]);
            return normalizeImgAlignVal(element.getAttribute('data-cme-img-align'));
          },
          renderHTML(attrs) {
            const al = normalizeImgAlignVal(attrs && attrs.align);
            return al ? { class: 'cme-img-align-' + al, 'data-cme-img-align': al } : {};
          },
        },
        imgStyle: {
          default: null,
          parseHTML(element) {
            const cls = element.getAttribute('class') || '';
            const m = cls.match(/\bcme-img-style-(border|shadow|card|rounded)\b/i);
            if (m) return normalizeImgStyleVal(m[1]);
            return normalizeImgStyleVal(element.getAttribute('data-cme-img-style'));
          },
          renderHTML(attrs) {
            const st = normalizeImgStyleVal(attrs && attrs.imgStyle);
            return st ? { class: 'cme-img-style-' + st, 'data-cme-img-style': st } : {};
          },
        },
        href: {
          default: null,
          parseHTML(element) {
            const parentLink = element.parentElement && element.parentElement.tagName === 'A' ? element.parentElement.getAttribute('href') : null;
            return normalizeImgHrefVal(parentLink || element.getAttribute('data-cme-img-href'));
          },
          renderHTML(attrs) {
            const h = normalizeImgHrefVal(attrs && attrs.href);
            return h ? { 'data-cme-img-href': h } : {};
          },
        },
        originalSrc: { default: null, rendered: false },
      });
    },
    addNodeView() {
      return (ctx) => {
        const dom = document.createElement('span');
        dom.className = 'se-img-node';
        dom.setAttribute('data-se-img-node', '1');

        const frame = document.createElement('span');
        frame.className = 'se-img-frame';

        const img = document.createElement('img');
        img.className = 'se-img-el';
        img.setAttribute('draggable', 'false');

        const linkBadge = document.createElement('span');
        linkBadge.className = 'se-img-link-badge hidden';
        linkBadge.innerHTML = SE_ICONS.link + '<span>链接</span>';

        const sizeBadge = document.createElement('span');
        sizeBadge.className = 'se-img-size-badge hidden';

        const leftHandle = document.createElement('span');
        leftHandle.className = 'se-img-handle is-left';
        leftHandle.setAttribute('data-se-img-handle', 'left');
        leftHandle.setAttribute('title', '拖拽调整图片宽度');

        const rightHandle = document.createElement('span');
        rightHandle.className = 'se-img-handle is-right';
        rightHandle.setAttribute('data-se-img-handle', 'right');
        rightHandle.setAttribute('title', '拖拽调整图片宽度');

        frame.appendChild(img);
        frame.appendChild(linkBadge);
        frame.appendChild(sizeBadge);
        frame.appendChild(leftHandle);
        frame.appendChild(rightHandle);
        dom.appendChild(frame);

        function syncRotateFit(rotVal) {
          const rot = normalizeImgRotateVal(rotVal);
          const isQuarter = rot === 90 || rot === 270;
          frame.classList.toggle('is-rotated-quarter', isQuarter);
          if (!isQuarter) {
            img.style.transform = '';
            return;
          }
          const nw = img.naturalWidth || 0;
          const nh = img.naturalHeight || 0;
          if (nw > 0 && nh > 0) {
            const scale = Math.min(nw / nh, nh / nw);
            img.style.transform = 'rotate(' + rot + 'deg) scale(' + Number(scale.toFixed(4)) + ')';
          } else {
            img.style.transform = '';
          }
        }

        function paint(attrs) {
          const a = attrs || {};
          img.src = a.src || '';
          img.alt = a.alt || '';
          if (a.title) img.title = a.title;
          else img.removeAttribute('title');

          const align = normalizeImgAlignVal(a.align) || 'center';
          dom.classList.remove('is-align-left', 'is-align-center', 'is-align-right');
          dom.classList.add('is-align-' + align);

          const rot = normalizeImgRotateVal(a.rotate);
          const style = normalizeImgStyleVal(a.imgStyle);
          const imgClasses = ['se-img-el'];
          if (rot) imgClasses.push('cme-img-rot-' + rot);
          if (style) imgClasses.push('cme-img-style-' + style);
          img.className = imgClasses.join(' ');
          syncRotateFit(rot);

          const w = normalizeImgWidthVal(a.width);
          const pct = parseImgWidthPctVal(w);
          const frameClasses = Array.prototype.filter.call(frame.classList, (c) => !/^cme-img-w-\d+$/.test(c));
          if (pct) frameClasses.push('cme-img-w-' + pct);
          frame.className = frameClasses.join(' ');
          if (pct) {
            frame.style.width = '';
            img.removeAttribute('width');
          } else if (w) {
            frame.style.width = w + 'px';
            img.setAttribute('width', w);
          } else {
            frame.style.width = '';
            img.removeAttribute('width');
          }

          const href = normalizeImgHrefVal(a.href);
          linkBadge.classList.toggle('hidden', !href);
          if (href) linkBadge.setAttribute('title', '图片超链接：' + href);
          else linkBadge.removeAttribute('title');
        }

        img.addEventListener('load', () => {
          syncRotateFit(ctx.node.attrs && ctx.node.attrs.rotate);
        });

        paint(ctx.node.attrs);

        dom.addEventListener('mousedown', (e) => {
          if (e.target && e.target.closest && e.target.closest('[data-se-img-handle]')) return;
          e.preventDefault();
          e.stopPropagation();
          if (typeof ctx.getPos === 'function') {
            const pos = ctx.getPos();
            if (typeof pos === 'number') {
              ctx.editor.commands.setNodeSelection(pos);
            }
          }
        });

        function startResize(side, startEv) {
          startEv.preventDefault();
          startEv.stopPropagation();
          const startX = startEv.clientX || 0;
          const frameRect = frame.getBoundingClientRect();
          const hostRect = ctx.view && ctx.view.dom ? ctx.view.dom.getBoundingClientRect() : null;
          const maxW = Math.max(200, Math.min(2400, hostRect && hostRect.width ? Math.round(hostRect.width - 24) : 1200));
          const startW = Math.round(frameRect.width || img.naturalWidth || parseInt(ctx.node.attrs.width, 10) || 320);
          let lastW = startW;

          const frameClasses = Array.prototype.filter.call(frame.classList, (c) => !/^cme-img-w-\d+$/.test(c));
          frame.className = frameClasses.join(' ');
          sizeBadge.textContent = lastW + 'px';
          sizeBadge.classList.remove('hidden');

          function onMove(ev) {
            const dx = (ev.clientX || 0) - startX;
            const delta = side === 'left' ? -dx : dx;
            lastW = Math.max(60, Math.min(maxW, Math.round(startW + delta)));
            frame.style.width = lastW + 'px';
            sizeBadge.textContent = lastW + 'px';
          }

          function onUp() {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            sizeBadge.classList.add('hidden');
            if (typeof ctx.getPos === 'function') {
              const pos = ctx.getPos();
              if (typeof pos === 'number') {
                ctx.editor.chain().command((c) => {
                  c.tr.setNodeMarkup(pos, undefined, Object.assign({}, ctx.node.attrs, { width: String(lastW) }));
                  if (NodeSelection) {
                    try { c.tr.setSelection(NodeSelection.create(c.tr.doc, pos)); } catch {}
                  }
                  return true;
                }).run();
              }
            }
          }

          document.addEventListener('mousemove', onMove);
          document.addEventListener('mouseup', onUp);
        }

        leftHandle.addEventListener('mousedown', (e) => startResize('left', e));
        rightHandle.addEventListener('mousedown', (e) => startResize('right', e));

        return {
          dom,
          selectNode() {
            dom.classList.add('is-selected');
          },
          deselectNode() {
            dom.classList.remove('is-selected');
          },
          stopEvent(ev) {
            const t = ev && ev.target;
            return !!(t && t.closest && t.closest('[data-se-img-handle]'));
          },
          update(updated) {
            if (updated.type !== ctx.node.type) return false;
            ctx.node = updated;
            paint(updated.attrs);
            return true;
          },
        };
      };
    },
  }).configure({ allowBase64: true, inline: true });

  return [
    TextColorMark,
    FontSizeMark,
    CmeHighlightMark,
    TextAlignExtension,
    LineHeightExtension,
    PendingColorTypingExtension,
    RawAnchorExtension,
    CmeImageNode,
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

  // 支持宿主项目按实例注入主题/选定色（CSSOM setProperty，严守 CSP 零内联 HTML style 属性）
  const themeOpts = (opts.theme && typeof opts.theme === 'object') ? opts.theme : null;
  if (themeOpts && hostEl.style && typeof hostEl.style.setProperty === 'function') {
    const themeVarMap = {
      primary: '--cme-primary',
      primaryHover: '--cme-primary-hover',
      primarySoft: '--cme-primary-soft',
      primaryBorder: '--cme-primary-border',
      primaryRing: '--cme-primary-ring',
      activeColor: '--cme-active-color',
      activeBg: '--cme-active-bg',
      activeBorder: '--cme-active-border',
      hoverColor: '--cme-hover-color',
      hoverBg: '--cme-hover-bg',
      quoteBorder: '--cme-quote-border',
      quoteBg: '--cme-quote-bg',
      quoteText: '--cme-quote-text',
      surface: '--cme-surface',
      surfaceSubtle: '--cme-surface-subtle',
      border: '--cme-border',
      text: '--cme-text',
      heading: '--cme-heading',
      muted: '--cme-muted',
    };
    Object.keys(themeVarMap).forEach((k) => {
      const val = themeOpts[k];
      if (typeof val === 'string' && val.trim() && !/[;{}]/.test(val)) {
        hostEl.style.setProperty(themeVarMap[k], val.trim());
      }
    });
  }

  const toolbarOpts = (opts.toolbar && typeof opts.toolbar === 'object') ? opts.toolbar : {};
  const hiddenActions = new Set(Array.isArray(toolbarOpts.hideActions) ? toolbarOpts.hideActions.map(String) : []);
  const showMoreMenu = !hiddenActions.has('more');
  const showModeSwitch = showMoreMenu && toolbarOpts.showModeSwitch !== false && !hiddenActions.has('modeSwitch');
  const showExport = showMoreMenu && toolbarOpts.showExport !== false && !hiddenActions.has('export') && !hiddenActions.has('exportMd');
  const showPrint = showMoreMenu && toolbarOpts.showPrint !== false && !hiddenActions.has('print') && !hiddenActions.has('printPdf');

  const moreModeItems = showModeSwitch ? [
    !hiddenActions.has('wysiwyg') ? { kind: 'mode', value: 'wysiwyg', icon: 'modeWysiwyg', label: '所见即所得' } : null,
    !hiddenActions.has('split') ? { kind: 'mode', value: 'split', icon: 'modeSplit', label: '分屏预览' } : null,
    !hiddenActions.has('source') ? { kind: 'mode', value: 'source', icon: 'modeSource', label: '纯源码' } : null,
  ].filter(Boolean) : [];

  const moreUtilityItems = [
    showExport ? { kind: 'cmd', value: 'exportMd', icon: 'exportMd', label: '导出 .md' } : null,
    showPrint ? { kind: 'cmd', value: 'printPdf', icon: 'printPdf', label: '打印 / PDF' } : null,
  ].filter(Boolean);

  const hasMoreItems = moreModeItems.length > 0 || moreUtilityItems.length > 0;
  const rightToolbarHtml = hasMoreItems
    ? '<div class="se-tb-right">' +
        '<button type="button" class="se-tb-btn se-more-trigger" data-se-more-trigger="1" title="更多操作（模式切换 / 导出 / 打印）" aria-label="更多操作" aria-haspopup="menu" aria-expanded="false">' +
          SE_ICONS.moreHorizontal +
        '</button>' +
      '</div>'
    : '';

  const showTextColor = !hiddenActions.has('textColor');
  const showHighlight = !hiddenActions.has('highlight');
  const showFontSize = !hiddenActions.has('fontSize');
  const showAlign = !hiddenActions.has('align');
  const showLineHeight = !hiddenActions.has('lineHeight');
  const showHr = !hiddenActions.has('hr');

  const fontSizeBtnHtml = showFontSize
    ? '<button type="button" class="se-tb-btn se-fs-trigger" data-se-fs-trigger="1" title="正文字号" aria-label="正文字号" aria-haspopup="menu" aria-expanded="false">' +
        '<span class="se-fs-trigger-label">字号</span>' +
        '<span class="se-fs-trigger-caret" aria-hidden="true">' + SE_ICONS.chevronDown + '</span>' +
      '</button>'
    : '';

  const alignBtnHtml = showAlign
    ? '<button type="button" class="se-tb-btn se-align-trigger" data-se-align-trigger="1" title="对齐方式" aria-label="对齐方式" aria-haspopup="menu" aria-expanded="false">' +
        '<span class="se-align-trigger-icon" aria-hidden="true">' + SE_ICONS.alignLeft + '</span>' +
        '<span class="se-align-trigger-caret" aria-hidden="true">' + SE_ICONS.chevronDown + '</span>' +
      '</button>'
    : '';

  const lineHeightBtnHtml = showLineHeight
    ? '<button type="button" class="se-tb-btn se-lh-trigger" data-se-lh-trigger="1" title="行高" aria-label="行高" aria-haspopup="menu" aria-expanded="false">' +
        '<span class="se-lh-trigger-icon" aria-hidden="true">' + SE_ICONS.lineHeight + '</span>' +
        '<span class="se-lh-trigger-caret" aria-hidden="true">' + SE_ICONS.chevronDown + '</span>' +
      '</button>'
    : '';

  const textColorBtnHtml = showTextColor
    ? '<div class="se-color-split" data-se-color-split="text">' +
        '<button type="button" class="se-tb-btn se-color-main" data-se-cmd="textColor" title="字体颜色" aria-label="字体颜色">' +
          '<span class="se-color-glyph">' + SE_ICONS.textColor + '<span class="se-color-bar is-default-text" data-se-color-bar="text"></span></span>' +
        '</button>' +
        '<button type="button" class="se-tb-btn se-color-caret" data-se-color-trigger="text" title="选择字体颜色" aria-label="选择字体颜色" aria-haspopup="dialog" aria-expanded="false">' +
          SE_ICONS.chevronDown +
        '</button>' +
      '</div>'
    : '';

  const highlightBtnHtml = showHighlight
    ? '<div class="se-color-split" data-se-color-split="highlight">' +
        '<button type="button" class="se-tb-btn se-color-main" data-se-cmd="highlight" title="高亮底色 (==文字==)" aria-label="高亮底色">' +
          '<span class="se-color-glyph">' + SE_ICONS.highlight + '<span class="se-color-bar is-default-bg" data-se-color-bar="highlight"></span></span>' +
        '</button>' +
        '<button type="button" class="se-tb-btn se-color-caret" data-se-color-trigger="highlight" title="选择高亮底色" aria-label="选择高亮底色" aria-haspopup="dialog" aria-expanded="false">' +
          SE_ICONS.chevronDown +
        '</button>' +
      '</div>'
    : '';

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
      '<button type="button" class="se-tb-btn se-heading-trigger" data-se-heading-trigger="1" title="段落与标题类型 (Ctrl+Alt+0~6)" aria-label="段落与标题类型" aria-haspopup="listbox" aria-expanded="false">' +
        '<span class="se-heading-trigger-label">正文</span>' +
        '<span class="se-heading-trigger-caret" aria-hidden="true">' + SE_ICONS.chevronDown + '</span>' +
      '</button>' +
      fontSizeBtnHtml +
    '</div>' +
    '<div class="se-tb-group">' +
      iconBtn('bold', 'bold', '加粗 (Ctrl+B)') +
      iconBtn('italic', 'italic', '斜体 (Ctrl+I)') +
      iconBtn('underline', 'underline', '下划线 (Ctrl+U)') +
      iconBtn('strike', 'strike', '删除线') +
      textColorBtnHtml +
      highlightBtnHtml +
      iconBtn('inlineCode', 'inlineCode', '行内代码') +
    '</div>' +
    '<div class="se-tb-group">' +
      alignBtnHtml +
      lineHeightBtnHtml +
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
      (showHr ? iconBtn('hr', 'hr', '分割线 (---)') : '') +
      iconBtn('help', 'help', '快捷键与语法速查') +
    '</div>' +
    rightToolbarHtml;

  function tblIconBtn(act, iconKey, label, extraCls) {
    return '<button type="button" class="se-tb-btn' + (extraCls ? ' ' + extraCls : '') + '" data-se-tbl="' + act + '" title="' + escapeHtml(label) + '" aria-label="' + escapeHtml(label) + '">' + (SE_ICONS[iconKey] || '') + '</button>';
  }

  const tableBar = document.createElement('div');
  tableBar.className = 'se-table-bar hidden';
  tableBar.setAttribute('role', 'toolbar');
  tableBar.setAttribute('aria-label', '表格编辑工具栏');
  tableBar.innerHTML =
    '<div class="se-tbl-group">' +
      tblIconBtn('addRowBefore', 'tblRowAbove', '上方插入行') +
      tblIconBtn('addRowAfter', 'tblRowBelow', '下方插入行') +
      tblIconBtn('deleteRow', 'tblDelRow', '删除当前行') +
    '</div>' +
    '<div class="se-tbl-group">' +
      tblIconBtn('addColBefore', 'tblColLeft', '左侧插入列') +
      tblIconBtn('addColAfter', 'tblColRight', '右侧插入列') +
      tblIconBtn('deleteCol', 'tblDelCol', '删除当前列') +
    '</div>' +
    '<div class="se-tbl-group">' +
      tblIconBtn('colAlignLeft', 'alignLeft', '列左对齐') +
      tblIconBtn('colAlignCenter', 'alignCenter', '列居中对齐') +
      tblIconBtn('colAlignRight', 'alignRight', '列右对齐') +
    '</div>' +
    '<div class="se-tbl-group">' +
      tblIconBtn('toggleHeaderRow', 'tblHeaderRow', '切换表头行') +
      tblIconBtn('mergeOrSplit', 'tblMergeSplit', '合并 / 拆分单元格') +
      tblIconBtn('autoWidthTable', 'tblAutoWidth', '智能适配列宽') +
      tblIconBtn('deleteTable', 'trash', '删除表格', 'is-danger') +
    '</div>';

  const tableAddColBtn = document.createElement('button');
  tableAddColBtn.type = 'button';
  tableAddColBtn.className = 'se-table-edge-btn se-table-add-col hidden';
  tableAddColBtn.setAttribute('data-se-tbl', 'appendColEnd');
  tableAddColBtn.setAttribute('title', '在右侧添加一列');
  tableAddColBtn.setAttribute('aria-label', '在右侧添加一列');
  tableAddColBtn.innerHTML = SE_ICONS.plus;

  const tableAddRowBtn = document.createElement('button');
  tableAddRowBtn.type = 'button';
  tableAddRowBtn.className = 'se-table-edge-btn se-table-add-row hidden';
  tableAddRowBtn.setAttribute('data-se-tbl', 'appendRowEnd');
  tableAddRowBtn.setAttribute('title', '在底部添加一行');
  tableAddRowBtn.setAttribute('aria-label', '在底部添加一行');
  tableAddRowBtn.innerHTML = SE_ICONS.plus;

  function imgBarIconBtn(act, iconKey, label) {
    return '<button type="button" class="se-tb-btn" data-se-img-act="' + act + '" title="' + escapeHtml(label) + '" aria-label="' + escapeHtml(label) + '">' + (SE_ICONS[iconKey] || '') + '</button>';
  }

  const imageBar = document.createElement('div');
  imageBar.className = 'se-image-bar hidden';
  imageBar.setAttribute('role', 'toolbar');
  imageBar.setAttribute('aria-label', '图片独立工具栏');
  imageBar.innerHTML =
    '<div class="se-img-group">' +
      imgBarIconBtn('rotate', 'rotateCw', '旋转 90°') +
      imgBarIconBtn('crop', 'crop', '裁剪图片') +
      '<button type="button" class="se-tb-btn se-img-bar-trigger" data-se-img-trigger="size" title="调整图片尺寸" aria-label="调整图片尺寸" aria-haspopup="dialog" aria-expanded="false">' +
        SE_ICONS.imgResize +
        '<span class="se-img-size-label">尺寸</span>' +
        '<span class="se-img-caret" aria-hidden="true">' + SE_ICONS.chevronDown + '</span>' +
      '</button>' +
    '</div>' +
    '<div class="se-img-group">' +
      imgBarIconBtn('link', 'link', '图片超链接') +
      '<button type="button" class="se-tb-btn se-img-bar-trigger" data-se-img-trigger="align" title="图片对齐方式" aria-label="图片对齐方式" aria-haspopup="menu" aria-expanded="false">' +
        '<span class="se-img-align-icon" aria-hidden="true">' + SE_ICONS.alignCenter + '</span>' +
        '<span class="se-img-caret" aria-hidden="true">' + SE_ICONS.chevronDown + '</span>' +
      '</button>' +
      '<button type="button" class="se-tb-btn se-img-bar-trigger" data-se-img-trigger="style" title="图片样式" aria-label="图片样式" aria-haspopup="menu" aria-expanded="false">' +
        SE_ICONS.imgStyle +
        '<span class="se-img-style-label">样式</span>' +
        '<span class="se-img-caret" aria-hidden="true">' + SE_ICONS.chevronDown + '</span>' +
      '</button>' +
    '</div>' +
    '<div class="se-img-group">' +
      imgBarIconBtn('reset', 'reset', '还原图片默认状态') +
    '</div>';

  const imgApplyAllRowHtml =
    '<label class="se-img-all-toggle" title="勾选后，当前修改将同步应用到本文全部图片">' +
      '<input type="checkbox" class="se-img-all-checkbox" data-se-img-apply-all="1">' +
      '<span>一键调整文章所有图片</span>' +
    '</label>';

  const imgSizeMenu = document.createElement('div');
  imgSizeMenu.className = 'se-img-popover se-img-size-menu hidden';
  imgSizeMenu.setAttribute('role', 'dialog');
  imgSizeMenu.setAttribute('aria-label', '调整图片尺寸');
  imgSizeMenu.innerHTML =
    '<div class="se-img-size-presets">' +
      IMAGE_SIZE_PRESETS.map((pct) => (
        '<button type="button" class="se-img-size-chip" data-se-img-size="' + pct + '">' + pct + '</button>'
      )).join('') +
    '</div>' +
    '<div class="se-img-size-slider-row">' +
      '<span class="se-img-size-bound">0%</span>' +
      '<input type="range" class="se-img-size-slider" data-se-img-slider="1" min="0" max="100" step="1" value="100" aria-label="拖拽调整图片宽度百分比">' +
      '<span class="se-img-size-val" data-se-img-size-val="1">100%</span>' +
    '</div>' +
    imgApplyAllRowHtml;

  const imgAlignMenu = document.createElement('div');
  imgAlignMenu.className = 'se-img-popover se-img-align-menu hidden';
  imgAlignMenu.setAttribute('role', 'menu');
  imgAlignMenu.setAttribute('aria-label', '图片对齐方式');
  imgAlignMenu.innerHTML =
    '<div class="se-img-align-row">' +
      [
        { val: 'left', icon: 'alignLeft', label: '左对齐' },
        { val: 'center', icon: 'alignCenter', label: '居中对齐' },
        { val: 'right', icon: 'alignRight', label: '右对齐' },
      ].map((opt) => (
        '<button type="button" class="se-align-option" role="menuitemradio" aria-checked="false" data-se-img-align="' + opt.val + '" title="' + opt.label + '" aria-label="' + opt.label + '">' +
          SE_ICONS[opt.icon] +
        '</button>'
      )).join('') +
    '</div>' +
    imgApplyAllRowHtml;

  const imgStyleMenu = document.createElement('div');
  imgStyleMenu.className = 'se-img-popover se-img-style-menu hidden';
  imgStyleMenu.setAttribute('role', 'menu');
  imgStyleMenu.setAttribute('aria-label', '图片样式');
  imgStyleMenu.innerHTML =
    IMAGE_STYLE_OPTIONS.map((opt) => (
      '<button type="button" class="se-img-style-option" role="menuitemradio" aria-checked="false" data-se-img-style="' + opt.value + '">' +
        '<span class="se-img-style-check" aria-hidden="true">' + SE_ICONS.check + '</span>' +
        '<span>' + escapeHtml(opt.label) + '</span>' +
      '</button>'
    )).join('') +
    imgApplyAllRowHtml;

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

  const bubbleAlignHtml = showAlign
    ? '<span class="se-bubble-sep" aria-hidden="true"></span>' +
      iconBtn('alignLeft', 'alignLeft', '左对齐') +
      iconBtn('alignCenter', 'alignCenter', '居中对齐') +
      iconBtn('alignRight', 'alignRight', '右对齐')
    : '';

  const bubbleMenu = document.createElement('div');
  bubbleMenu.className = 'se-bubble hidden';
  bubbleMenu.innerHTML =
    iconBtn('bold', 'bold', '加粗') +
    iconBtn('italic', 'italic', '斜体') +
    iconBtn('underline', 'underline', '下划线') +
    iconBtn('strike', 'strike', '删除线') +
    textColorBtnHtml +
    iconBtn('inlineCode', 'inlineCode', '行内代码') +
    iconBtn('link', 'link', '插入链接') +
    bubbleAlignHtml;

  const headingTrigger = toolbar.querySelector('[data-se-heading-trigger]');
  const headingTriggerLabel = headingTrigger ? headingTrigger.querySelector('.se-heading-trigger-label') : null;
  const fsTrigger = toolbar.querySelector('[data-se-fs-trigger]');
  const fsTriggerLabel = fsTrigger ? fsTrigger.querySelector('.se-fs-trigger-label') : null;

  const fsMenu = document.createElement('div');
  fsMenu.className = 'se-fs-menu hidden';
  fsMenu.setAttribute('role', 'menu');
  fsMenu.setAttribute('aria-label', '选择正文字号');
  fsMenu.innerHTML = FONT_SIZE_OPTIONS.map((opt) => (
    '<button type="button" class="se-fs-option' + (opt.value === 'default' ? ' is-active' : '') + '" role="menuitemradio" aria-checked="' + (opt.value === 'default' ? 'true' : 'false') + '" data-se-fs-val="' + opt.value + '">' +
      '<span class="se-fs-check" aria-hidden="true">' + SE_ICONS.check + '</span>' +
      '<span>' + escapeHtml(opt.label) + '</span>' +
    '</button>'
  )).join('');

  const headingMenu = document.createElement('div');
  headingMenu.className = 'se-heading-menu hidden';
  headingMenu.setAttribute('role', 'listbox');
  headingMenu.setAttribute('aria-label', '选择正文或标题级别');
  headingMenu.innerHTML = HEADING_OPTIONS.map((opt) => (
    '<button type="button" class="se-heading-option' + (opt.level === 0 ? ' is-active' : '') + '" role="option" aria-selected="' + (opt.level === 0 ? 'true' : 'false') + '" data-se-heading-level="' + opt.level + '">' +
      '<span class="se-heading-check" aria-hidden="true">' + SE_ICONS.check + '</span>' +
      '<span class="se-heading-label se-heading-lv' + opt.level + '">' + escapeHtml(opt.label) + '</span>' +
      '<span class="se-heading-shortcut">' + escapeHtml(opt.shortcut) + '</span>' +
    '</button>'
  )).join('');

  const colorMenu = document.createElement('div');
  colorMenu.className = 'se-color-menu hidden';
  colorMenu.setAttribute('role', 'dialog');
  colorMenu.setAttribute('aria-label', '颜色选择器');

  const alignTrigger = toolbar.querySelector('[data-se-align-trigger]');
  const alignTriggerIcon = alignTrigger ? alignTrigger.querySelector('.se-align-trigger-icon') : null;
  const alignMenu = document.createElement('div');
  alignMenu.className = 'se-align-menu hidden';
  alignMenu.setAttribute('role', 'menu');
  alignMenu.setAttribute('aria-label', '选择对齐方式');
  alignMenu.innerHTML = ALIGN_OPTIONS.map((opt) => (
    '<button type="button" class="se-align-option' + (opt.value === 'left' ? ' is-active' : '') + '" role="menuitemradio" aria-checked="' + (opt.value === 'left' ? 'true' : 'false') + '" data-se-align-val="' + opt.value + '" title="' + escapeHtml(opt.label) + '" aria-label="' + escapeHtml(opt.label) + '">' +
      SE_ICONS[opt.icon] +
    '</button>'
  )).join('');

  const lhTrigger = toolbar.querySelector('[data-se-lh-trigger]');
  const lhMenu = document.createElement('div');
  lhMenu.className = 'se-lh-menu hidden';
  lhMenu.setAttribute('role', 'menu');
  lhMenu.setAttribute('aria-label', '选择行高');
  lhMenu.innerHTML = LINE_HEIGHT_OPTIONS.map((opt) => (
    '<button type="button" class="se-lh-option' + (opt.value === 'default' ? ' is-active' : '') + '" role="menuitemradio" aria-checked="' + (opt.value === 'default' ? 'true' : 'false') + '" data-se-lh-val="' + opt.value + '">' +
      '<span class="se-lh-check" aria-hidden="true">' + SE_ICONS.check + '</span>' +
      '<span class="se-lh-label">' + escapeHtml(opt.label) + '</span>' +
    '</button>'
  )).join('');

  const moreTrigger = toolbar.querySelector('[data-se-more-trigger]');
  const moreMenu = document.createElement('div');
  moreMenu.className = 'se-more-menu hidden';
  moreMenu.setAttribute('role', 'menu');
  moreMenu.setAttribute('aria-label', '更多操作');
  if (hasMoreItems) {
    const parts = [];
    if (moreModeItems.length) {
      parts.push(moreModeItems.map((it) => (
        '<button type="button" class="se-more-item' + (it.value === mode ? ' is-active' : '') + '" role="menuitemradio" aria-checked="' + (it.value === mode ? 'true' : 'false') + '" data-se-mode="' + it.value + '">' +
          '<span class="se-more-icon" aria-hidden="true">' + SE_ICONS[it.icon] + '</span>' +
          '<span class="se-more-label">' + escapeHtml(it.label) + '</span>' +
          '<span class="se-more-check" aria-hidden="true">' + SE_ICONS.check + '</span>' +
        '</button>'
      )).join(''));
    }
    if (moreModeItems.length && moreUtilityItems.length) {
      parts.push('<div class="se-more-sep" role="separator"></div>');
    }
    if (moreUtilityItems.length) {
      parts.push(moreUtilityItems.map((it) => (
        '<button type="button" class="se-more-item" role="menuitem" data-se-cmd="' + it.value + '">' +
          '<span class="se-more-icon" aria-hidden="true">' + SE_ICONS[it.icon] + '</span>' +
          '<span class="se-more-label">' + escapeHtml(it.label) + '</span>' +
        '</button>'
      )).join(''));
    }
    moreMenu.innerHTML = parts.join('');
  }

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
  hostEl.appendChild(stage);
  hostEl.appendChild(tableBar);
  hostEl.appendChild(tableAddColBtn);
  hostEl.appendChild(tableAddRowBtn);
  hostEl.appendChild(imageBar);
  hostEl.appendChild(imgSizeMenu);
  hostEl.appendChild(imgAlignMenu);
  hostEl.appendChild(imgStyleMenu);
  hostEl.appendChild(headingMenu);
  hostEl.appendChild(fsMenu);
  hostEl.appendChild(colorMenu);
  hostEl.appendChild(alignMenu);
  hostEl.appendChild(lhMenu);
  if (hasMoreItems) hostEl.appendChild(moreMenu);
  hostEl.appendChild(bubbleMenu);
  hostEl.appendChild(slashMenu);
  hostEl.appendChild(mobileBar);
  hostEl.appendChild(fileInput);

  const pendingTypingColors = { text: undefined, highlight: undefined, fontSize: undefined, used: false, armedAt: 0 };
  const pendingInlineFormats = { bold: undefined, italic: undefined, underline: undefined, strike: undefined, code: undefined };
  const PENDING_COLOR_META = 'cmePendingColorApplied';

  const customExts = buildCustomExtensions(TiptapVendor, {
    openPrompt,
    renderMathML: opts.renderMathML,
    contentClassName,
    calloutLabels: opts.calloutLabels,
    onResolveVideoPoster: opts.onResolveVideoPoster,
    pendingTypingColors,
    pendingInlineFormats,
    pendingColorMetaKey: PENDING_COLOR_META,
    isSuppressingChange: () => suppressChange,
    isComposingNow: () => isComposing,
  });

  // 托管编辑态表格 NodeView：colgroup 置于 contentDOM(tbody) 外，完全不干扰 ProseMirror 选区/IME/Markdown 往返
  const editorTableReflowSet = new Set();
  function computeTableStructureSig(tblNode) {
    if (!tblNode) return '';
    const rows = [];
    for (let r = 0; r < tblNode.childCount; r += 1) {
      const row = tblNode.child(r);
      const cells = [];
      for (let c = 0; c < row.childCount; c += 1) {
        const cell = row.child(c);
        const cs = (cell.attrs && cell.attrs.colspan) || 1;
        const rs = (cell.attrs && cell.attrs.rowspan) || 1;
        cells.push(cell.type.name + ':' + cs + 'x' + rs);
      }
      rows.push(cells.join(','));
    }
    return rows.join('|');
  }

  const AutoWidthTable = TiptapVendor.Table.extend({
    addNodeView() {
      return ({ node: initNode, editor }) => {
        let currentNode = initNode;
        let lastStructureSig = computeTableStructureSig(initNode);
        let dirtyLayout = false;
        let rafToken = null;
        let rafIsTimer = false;
        let pendingForce = false;

        const wrap = document.createElement('div');
        wrap.className = 'se-table-wrap';
        const table = document.createElement('table');
        const colgroup = document.createElement('colgroup');
        colgroup.setAttribute('data-cz-auto-colgroup', 'true');
        const tbody = document.createElement('tbody');
        table.appendChild(colgroup);
        table.appendChild(tbody);
        wrap.appendChild(table);

        const isCursorInsideThisTable = () => {
          try {
            if (!editor || !editor.view || !editor.view.hasFocus()) return false;
            const sel = editor.state.selection;
            const domAt = editor.view.domAtPos(sel.from);
            let n = domAt && domAt.node;
            if (n && n.nodeType === 3) n = n.parentElement;
            if (n && table.contains(n)) return true;
            // 兼容整表处于 NodeSelection 时 domAtPos 指向父容器 + offset
            if (n && n.childNodes && domAt.offset != null) {
              const child = n.childNodes[domAt.offset];
              if (child && (child === wrap || child === table || (child.contains && child.contains(table)))) {
                return true;
              }
            }
            return false;
          } catch {
            return false;
          }
        };

        const runReflow = (force) => {
          rafToken = null;
          rafIsTimer = false;
          const effectiveForce = !!(force || pendingForce);
          pendingForce = false;
          if (destroyed || !wrap.isConnected || !table.isConnected) return;
          if (!effectiveForce && isComposing) {
            dirtyLayout = true;
            return;
          }
          const cw = wrap.clientWidth || (wysiwygMount && wysiwygMount.clientWidth) || 0;
          if (cw <= 0) return;
          try {
            const res = layoutNativeHtmlTable(table, {
              containerWidth: cw,
              targetColgroup: colgroup,
              emptyCellMinWidth: 96,
              force: effectiveForce,
            });
            dirtyLayout = false;
            // 若当前表格处于激活态，列宽重排后同步刷新悬浮工具栏与边缘 + 手柄坐标
            if (res && mode === 'wysiwyg' && tiptap.isActive('table') && findActiveTableElement() === table) {
              positionTableControls();
            }
          } catch {}
        };

        const scheduleReflow = (force) => {
          if (force) pendingForce = true;
          if (rafToken != null) return;
          if (typeof requestAnimationFrame === 'function') {
            rafIsTimer = false;
            rafToken = requestAnimationFrame(() => runReflow(pendingForce));
          } else {
            rafIsTimer = true;
            rafToken = setTimeout(() => runReflow(pendingForce), 16);
          }
        };

        const flushIfDirty = () => {
          if (dirtyLayout && !isComposing && !isCursorInsideThisTable()) {
            scheduleReflow(true);
          }
        };

        const onWrapScroll = () => {
          if (!destroyed && mode === 'wysiwyg' && tiptap.isActive('table') && findActiveTableElement() === table) {
            positionTableControls();
          }
        };
        wrap.addEventListener('scroll', onWrapScroll, { passive: true });

        const entry = { table, runReflow, flushIfDirty };
        editorTableReflowSet.add(entry);
        table.__seAutoWidthReflow = (force) => runReflow(force !== false);

        let ro = null;
        if (typeof ResizeObserver !== 'undefined') {
          try {
            ro = new ResizeObserver(() => {
              if (isComposing) {
                dirtyLayout = true;
              } else {
                scheduleReflow(false);
              }
            });
            ro.observe(wrap);
          } catch {}
        }

        // 挂载首帧立即计算一次最优列宽
        scheduleReflow(true);

        return {
          dom: wrap,
          contentDOM: tbody,
          update(updatedNode) {
            if (updatedNode.type !== currentNode.type) return false;
            currentNode = updatedNode;
            const nextStructureSig = computeTableStructureSig(updatedNode);
            const structureChanged = nextStructureSig !== lastStructureSig;
            lastStructureSig = nextStructureSig;

            if (structureChanged) {
              // 增删行/列、合并/拆分单元格、切换表头行或粘贴新结构：立即重算
              scheduleReflow(true);
            } else if (isComposing || isCursorInsideThisTable()) {
              // 连续打字或 IME 组合期间冻结列宽防光标抖动，仅记脏待失焦/离表时整理
              dirtyLayout = true;
            } else {
              scheduleReflow(false);
            }
            return true;
          },
          ignoreMutation(mutation) {
            if (!mutation || !mutation.target) return false;
            const target = mutation.target;
            // colgroup / col / table / wrap 的样式与属性变更由本 NodeView 托管，ProseMirror 完全忽略
            if (target === wrap || target === table || target === colgroup || (target.parentNode === colgroup)) {
              return true;
            }
            if (mutation.type === 'attributes' && (mutation.attributeName === 'data-cz-wrap-th' || mutation.attributeName === 'data-cz-auto-width' || mutation.attributeName === 'data-cz-auto-regime')) {
              return true;
            }
            return false;
          },
          destroy() {
            editorTableReflowSet.delete(entry);
            wrap.removeEventListener('scroll', onWrapScroll);
            try { delete table.__seAutoWidthReflow; } catch {}
            if (rafToken != null) {
              if (rafIsTimer) {
                clearTimeout(rafToken);
              } else if (typeof cancelAnimationFrame === 'function') {
                cancelAnimationFrame(rafToken);
              }
              rafToken = null;
            }
            if (ro) {
              try { ro.disconnect(); } catch {}
            }
          },
        };
      };
    },
  });

  const tiptap = new TiptapVendor.Editor({
    element: wysiwygMount,
    injectCSS: false,
    extensions: [
      TiptapVendor.StarterKit.configure({
        heading: { levels: [1, 2, 3, 4, 5, 6] },
        link: { openOnClick: false, autolink: true },
      }),
      TiptapVendor.TaskList,
      TiptapVendor.TaskItem.configure({ nested: true }),
      AutoWidthTable.configure({ resizable: false }),
      TiptapVendor.TableRow,
      TiptapVendor.TableHeader,
      TiptapVendor.TableCell,
    ].concat(customExts),
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
    editorProps: {
      attributes: {
        class: 'se-prosemirror',
        'data-placeholder': opts.placeholder || labels.placeholder,
      },
      transformPastedHTML(html) { return cleanPastedHtml(html); },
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
      syncHeadingTriggerUI();
      syncFontSizeTriggerUI();
      syncAlignTriggerUI();
      syncLineHeightTriggerUI();
      syncColorIndicatorsUI();
      syncActiveMarksUI();
      updateContextualBars();
      updateSlashMenu();
    },
    onSelectionUpdate() {
      if (destroyed) return;
      editorTableReflowSet.forEach((entry) => entry.flushIfDirty());
      syncHeadingTriggerUI();
      syncFontSizeTriggerUI();
      syncAlignTriggerUI();
      syncLineHeightTriggerUI();
      syncColorIndicatorsUI();
      syncActiveMarksUI();
      updateContextualBars();
      updateSlashMenu();
    },
    onBlur() {
      if (destroyed) return;
      editorTableReflowSet.forEach((entry) => entry.flushIfDirty());
    },
    onTransaction() {
      if (destroyed) return;
      // 空选区切换 bold/italic/strike/code 只改 storedMarks，不触发 onUpdate/onSelectionUpdate，必须在此同步工具栏激活态
      syncActiveMarksUI();
      syncColorIndicatorsUI();
      syncFontSizeTriggerUI();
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
      const nodes = wysiwygMount.querySelectorAll('h1, h2, h3, h4, h5, h6');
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
        const m = l.match(/^\s{0,3}(#{1,6})\s+(.+)$/);
        if (m) headings.push({ id: 'se-line-' + idx, level: m[1].length, text: m[2].trim(), line: idx });
      });
    }
    return headings;
  }

  let imeStartPos = null;

  function applyPendingColorsToImeRange(fromPos, toPos) {
    if (mode !== 'wysiwyg' || destroyed) return;
    const hasPendingText = pendingTypingColors.text !== undefined;
    const hasPendingHl = pendingTypingColors.highlight !== undefined;
    const hasPendingFs = pendingTypingColors.fontSize !== undefined;
    const activeFmtKeys = ['bold', 'italic', 'underline', 'strike', 'code'].filter((k) => pendingInlineFormats[k] !== undefined);
    if (!hasPendingText && !hasPendingHl && !hasPendingFs && !activeFmtKeys.length) return;
    const { state, view } = tiptap;
    const maxPos = state.doc.content.size;
    const from = Math.max(0, Math.min(fromPos, maxPos));
    const to = Math.max(from, Math.min(toPos, maxPos));
    if (to <= from) return;

    const textColorType = state.schema.marks.textColor;
    const highlightType = state.schema.marks.highlight;
    const fontSizeType = state.schema.marks.fontSize;
    const tr = state.tr;
    let modified = false;

    state.doc.nodesBetween(from, to, (node, pos, parent) => {
      if (!node.isText) return;
      const segFrom = Math.max(from, pos);
      const segTo = Math.min(to, pos + node.nodeSize);
      if (segTo <= segFrom) return;
      const allows = (mType) => !!(
        mType
        && parent
        && parent.type
        && !(parent.type.name === 'heading' && (mType.name === 'bold' || mType.name === 'fontSize'))
        && (typeof parent.type.allowsMarkType !== 'function' || parent.type.allowsMarkType(mType))
      );
      if (hasPendingText && textColorType) {
        if (pendingTypingColors.text === 'clear') {
          tr.removeMark(segFrom, segTo, textColorType);
          modified = true;
        } else if (allows(textColorType)) {
          tr.addMark(segFrom, segTo, textColorType.create({ color: pendingTypingColors.text }));
          modified = true;
        }
      }
      if (hasPendingHl && highlightType) {
        if (pendingTypingColors.highlight === 'clear') {
          tr.removeMark(segFrom, segTo, highlightType);
          modified = true;
        } else if (allows(highlightType)) {
          tr.addMark(segFrom, segTo, highlightType.create({ color: pendingTypingColors.highlight }));
          modified = true;
        }
      }
      if (hasPendingFs && fontSizeType) {
        if (pendingTypingColors.fontSize === 'clear') {
          tr.removeMark(segFrom, segTo, fontSizeType);
          modified = true;
        } else if (allows(fontSizeType)) {
          tr.addMark(segFrom, segTo, fontSizeType.create({ size: pendingTypingColors.fontSize }));
          modified = true;
        }
      }
      for (const fk of activeFmtKeys) {
        const mType = state.schema.marks[fk];
        if (!mType) continue;
        if (pendingInlineFormats[fk] === 'on' && allows(mType)) {
          tr.addMark(segFrom, segTo, mType.create());
          modified = true;
        } else if (pendingInlineFormats[fk] === 'off') {
          tr.removeMark(segFrom, segTo, mType);
          modified = true;
        }
      }
    });

    if (modified) {
      pendingTypingColors.used = true;
      const curParent = state.selection.$from && state.selection.$from.parent;
      const allowsCur = (mType) => !!(
        mType
        && curParent
        && curParent.type
        && !(curParent.type.name === 'heading' && (mType.name === 'bold' || mType.name === 'fontSize'))
        && (typeof curParent.type.allowsMarkType !== 'function' || curParent.type.allowsMarkType(mType))
      );
      let stored = (state.storedMarks || state.selection.$from.marks()).slice();
      if (hasPendingText && textColorType) {
        stored = stored.filter((m) => m.type !== textColorType);
        if (pendingTypingColors.text !== 'clear' && allowsCur(textColorType)) {
          stored = textColorType.create({ color: pendingTypingColors.text }).addToSet(stored);
        }
      }
      if (hasPendingHl && highlightType) {
        stored = stored.filter((m) => m.type !== highlightType);
        if (pendingTypingColors.highlight !== 'clear' && allowsCur(highlightType)) {
          stored = highlightType.create({ color: pendingTypingColors.highlight }).addToSet(stored);
        }
      }
      if (hasPendingFs && fontSizeType) {
        stored = stored.filter((m) => m.type !== fontSizeType);
        if (pendingTypingColors.fontSize !== 'clear' && allowsCur(fontSizeType)) {
          stored = fontSizeType.create({ size: pendingTypingColors.fontSize }).addToSet(stored);
        }
      }
      for (const fk of activeFmtKeys) {
        const mType = state.schema.marks[fk];
        if (!mType) continue;
        stored = stored.filter((m) => m.type !== mType);
        if (pendingInlineFormats[fk] === 'on' && allowsCur(mType)) {
          stored = mType.create().addToSet(stored);
        }
      }
      tr.setStoredMarks(stored);
      tr.setMeta(PENDING_COLOR_META, true);
      view.dispatch(tr);
    }
  }

  function bindIme(targetEl, isWysiwygTarget) {
    if (!targetEl) return;
    targetEl.addEventListener('compositionstart', () => {
      isComposing = true;
      if (isWysiwygTarget) {
        imeStartPos = tiptap.state.selection.from;
      }
    });
    targetEl.addEventListener('compositionend', () => {
      isComposing = false;
      if (isWysiwygTarget && imeStartPos !== null) {
        const startPos = imeStartPos;
        imeStartPos = null;
        // 等待 ProseMirror domObserver flushSoon（~20ms）把 IME 上屏内容提交到 doc 后做幂等兜底补色
        setTimeout(() => {
          if (destroyed) return;
          const endPos = tiptap.state.selection.from;
          if (endPos > startPos) {
            applyPendingColorsToImeRange(startPos, endPos);
          }
          if (pendingSyncAfterCompose) {
            pendingSyncAfterCompose = false;
            markDirtyAndNotify();
          }
        }, 30);
        return;
      }
      if (pendingSyncAfterCompose) {
        pendingSyncAfterCompose = false;
        markDirtyAndNotify();
      }
    });
  }
  bindIme(tiptap.view && tiptap.view.dom, true);
  bindIme(sourceTextarea, false);

  function scheduleSplitPreview() {
    if (mode !== 'split') return;
    clearTimeout(splitPreviewTimer);
    splitPreviewTimer = setTimeout(() => {
      if (destroyed || mode !== 'split') return;
      renderMarkdownSafe(splitPreviewWrap, sourceTextarea.value || '', {
        renderMathML: opts.renderMathML,
        calloutLabels: opts.calloutLabels,
        onResolveVideoPoster: opts.onResolveVideoPoster,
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
    syncHeadingTriggerUI();
    syncFontSizeTriggerUI();
    syncAlignTriggerUI();
    syncLineHeightTriggerUI();
    syncActiveMarksUI();
    scheduleSplitPreview();
  });

  ['keyup', 'mouseup', 'select', 'focus'].forEach((evtName) => {
    sourceTextarea.addEventListener(evtName, () => {
      if (destroyed || mode === 'wysiwyg') return;
      syncHeadingTriggerUI();
      syncFontSizeTriggerUI();
      syncAlignTriggerUI();
      syncLineHeightTriggerUI();
      syncActiveMarksUI();
    });
  });

  sourceTextarea.addEventListener('keydown', (e) => {
    if (destroyed || mode === 'wysiwyg' || isComposing) return;
    if (!(e.ctrlKey || e.metaKey) || !e.altKey) return;
    let level = -1;
    if (/^[0-6]$/.test(e.key)) {
      level = parseInt(e.key, 10);
    } else if (/^Digit[0-6]$/.test(e.code || '')) {
      level = parseInt(e.code.slice(5), 10);
    }
    if (level >= 0 && level <= 6) {
      e.preventDefault();
      applyHeadingLevel(level);
    }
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

  function insertVideoNodeOrSyntax(url, title, poster) {
    const parsed = MdMedia.parseVideoUrl(url);
    if (!parsed) {
      notify('不支持该视频链接，请使用 B站/腾讯/优酷/YouTube 或公开 https 链接');
      return false;
    }
    const cleanPoster = MdMedia.sanitizePosterUrl(poster || '');
    if (mode === 'wysiwyg') {
      tiptap.chain().focus().insertContent([
        {
          type: 'videoEmbed',
          attrs: {
            url: parsed.canonicalUrl,
            title: title || '',
            poster: cleanPoster,
            provider: parsed.provider,
            providerLabel: parsed.providerLabel,
          },
        },
        { type: 'paragraph' },
      ]).run();
    } else {
      const line = MdMedia.formatVideoDirective(parsed.canonicalUrl, title || '', cleanPoster);
      insertTextInTextarea('\n\n' + line + '\n\n');
    }
    return true;
  }

  // 清洗公众号/秀米/WPS 粘贴带来的隐形占位圆点（如白色/透明/零字号 "." 或 "·"），转为纯净空段落防止正文莫名冒出小黑点
  function cleanPastedHtml(html) {
    if (!html || typeof html !== 'string') return html;
    return html.replace(
      /<(p|section|div)\b[^>]*>\s*(?:<(?:span|font|strong|em)\b[^>]*style\s*=\s*["'][^"']*(?:color\s*:\s*(?:#fff(?:fff)?\b|white\b|transparent\b|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\)|rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0(?:\.0+)?\s*\))|opacity\s*:\s*0(?:\.0+)?\b|font-size\s*:\s*0(?:px|pt|em|rem)?\b|visibility\s*:\s*hidden\b)[^"']*["'][^>]*>\s*[.·。•\u00A0\u200B\s]+\s*<\/(?:span|font|strong|em)>)\s*<\/\1>/gi,
      '<p><br></p>'
    ).replace(
      /<(p|section|div)\b[^>]*style\s*=\s*["'][^"']*(?:color\s*:\s*(?:#fff(?:fff)?\b|white\b|transparent\b|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\)|rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0(?:\.0+)?\s*\))|opacity\s*:\s*0(?:\.0+)?\b|font-size\s*:\s*0(?:px|pt|em|rem)?\b|visibility\s*:\s*hidden\b)[^"']*["'][^>]*>\s*[.·。•\u00A0\u200B\s]+\s*<\/\1>/gi,
      '<p><br></p>'
    );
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

  let headingMenuOpen = false;

  function getCurrentHeadingLevel() {
    if (mode === 'wysiwyg') {
      for (let lv = 1; lv <= 6; lv += 1) {
        if (tiptap.isActive('heading', { level: lv })) return lv;
      }
      return 0;
    }
    const val = sourceTextarea.value || '';
    const pos = Math.max(0, Math.min(sourceTextarea.selectionStart || 0, val.length));
    const lineStart = val.lastIndexOf('\n', pos - 1) + 1;
    const lineEndIdx = val.indexOf('\n', pos);
    const line = val.slice(lineStart, lineEndIdx === -1 ? val.length : lineEndIdx);
    const m = line.match(/^\s{0,3}(#{1,6})(?:\s|$)/);
    if (m) return m[1].length;
    const htmlHeadingM = line.match(/^\s{0,3}<h([1-6])\s+[^>]*\bcme-(?:align|lh)-/i);
    return htmlHeadingM ? parseInt(htmlHeadingM[1], 10) : 0;
  }

  function syncHeadingTriggerUI() {
    const lv = getCurrentHeadingLevel();
    const matched = HEADING_OPTIONS.find((opt) => opt.level === lv) || HEADING_OPTIONS[0];
    if (headingTriggerLabel) headingTriggerLabel.textContent = matched.label;
    const items = headingMenu.querySelectorAll('[data-se-heading-level]');
    Array.prototype.forEach.call(items, (btn) => {
      const active = parseInt(btn.getAttribute('data-se-heading-level'), 10) === matched.level;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function positionHeadingMenu() {
    if (!headingTrigger) return;
    try {
      const hostRect = hostEl.getBoundingClientRect();
      const btnRect = headingTrigger.getBoundingClientRect();
      const menuWidth = 232;
      const maxX = hostRect.width > menuWidth + 16 ? hostRect.width - menuWidth - 8 : 8;
      const rawX = btnRect.width ? (btnRect.left - hostRect.left) : 8;
      const rawY = btnRect.height ? (btnRect.bottom - hostRect.top + 6) : 42;
      const x = Math.max(8, Math.min(maxX, rawX));
      const y = Math.max(36, rawY);
      headingMenu.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    } catch {
      headingMenu.style.transform = 'translate3d(8px,42px,0)';
    }
  }

  function closeHeadingMenu() {
    if (!headingMenuOpen) return;
    headingMenuOpen = false;
    headingMenu.classList.add('hidden');
    if (headingTrigger) {
      headingTrigger.classList.remove('is-open');
      headingTrigger.setAttribute('aria-expanded', 'false');
    }
  }

  function openHeadingMenu() {
    closeFontSizeMenu();
    closeColorMenu();
    closeAlignMenu();
    closeLineHeightMenu();
    closeMoreMenu();
    syncHeadingTriggerUI();
    headingMenuOpen = true;
    headingMenu.classList.remove('hidden');
    if (headingTrigger) {
      headingTrigger.classList.add('is-open');
      headingTrigger.setAttribute('aria-expanded', 'true');
    }
    positionHeadingMenu();
  }

  function toggleHeadingMenu() {
    if (headingMenuOpen) closeHeadingMenu();
    else openHeadingMenu();
  }

  function applyHeadingLevel(level) {
    const lv = Math.min(Math.max(parseInt(level, 10) || 0, 0), 6);
    if (mode === 'wysiwyg') {
      const ch = tiptap.chain().focus();
      if (lv === 0) ch.setParagraph().run();
      else ch.setHeading({ level: lv }).run();
      syncHeadingTriggerUI();
      syncActiveMarksUI();
      return;
    }

    const val = sourceTextarea.value || '';
    const selStart = Math.max(0, Math.min(sourceTextarea.selectionStart || 0, val.length));
    const selEnd = Math.max(selStart, Math.min(sourceTextarea.selectionEnd || selStart, val.length));
    const lineStart = val.lastIndexOf('\n', selStart - 1) + 1;
    const lineEndIdx = val.indexOf('\n', selEnd);
    const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
    const currentLine = val.slice(lineStart, lineEnd);
    const strippedMatch = currentLine.match(/^(\s{0,3}#{1,6}(?:\s+|$))/);
    const oldPrefixLen = strippedMatch ? strippedMatch[1].length : 0;
    const bodyText = currentLine.slice(oldPrefixLen);
    const newPrefix = lv > 0 ? '#'.repeat(lv) + ' ' : '';
    const nextLine = newPrefix + bodyText;

    sourceTextarea.value = val.slice(0, lineStart) + nextLine + val.slice(lineEnd);
    const delta = newPrefix.length - oldPrefixLen;
    const nextCursor = Math.max(lineStart + newPrefix.length, selStart + delta);
    sourceTextarea.selectionStart = sourceTextarea.selectionEnd = Math.min(lineStart + nextLine.length, nextCursor);
    sourceTextarea.focus();
    markDirtyAndNotify();
    syncHeadingTriggerUI();
    syncActiveMarksUI();
    scheduleSplitPreview();
  }

  if (headingTrigger) {
    headingTrigger.addEventListener('mousedown', (e) => {
      e.preventDefault();
      toggleHeadingMenu();
    });
  }

    headingMenu.addEventListener('mousedown', (e) => {
    const optBtn = e.target.closest('[data-se-heading-level]');
    if (!optBtn) return;
    e.preventDefault();
    const lv = parseInt(optBtn.getAttribute('data-se-heading-level'), 10);
    closeHeadingMenu();
    applyHeadingLevel(lv);
  });

  // ---------- 正文字号下拉选择器 ----------
  let fsMenuOpen = false;
  let activeFontSize = null;

  function getActiveFontSize() {
    if (mode !== 'wysiwyg') return activeFontSize;
    if (isSelectionInHeading()) return null;
    if (tiptap.state.selection.empty && pendingTypingColors.fontSize !== undefined) {
      return pendingTypingColors.fontSize === 'clear' ? null : normalizeFontSizeVal(pendingTypingColors.fontSize);
    }
    const attrs = tiptap.getAttributes('fontSize');
    return attrs && attrs.size ? normalizeFontSizeVal(attrs.size) : null;
  }

  function syncFontSizeTriggerUI() {
    const disabled = isSelectionInHeading();
    const cur = disabled ? null : getActiveFontSize();
    activeFontSize = cur;
    if (disabled && fsMenuOpen) closeFontSizeMenu();
    if (fsTrigger) {
      fsTrigger.disabled = disabled;
      fsTrigger.classList.toggle('is-disabled', disabled);
      fsTrigger.classList.toggle('is-active', !disabled && !!cur);
      if (disabled) fsTrigger.setAttribute('aria-disabled', 'true');
      else fsTrigger.removeAttribute('aria-disabled');
      fsTrigger.setAttribute('title', disabled ? '标题行使用固定标题字号' : (cur ? ('正文字号（' + cur + 'px）') : '正文字号（默认）'));
    }
    if (fsTriggerLabel) {
      fsTriggerLabel.textContent = cur ? (cur + 'px') : '字号';
    }
    const valKey = cur || 'default';
    Array.prototype.forEach.call(fsMenu.querySelectorAll('[data-se-fs-val]'), (btn) => {
      const active = btn.getAttribute('data-se-fs-val') === valKey;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
  }

  function positionFontSizeMenu() {
    if (!fsTrigger) return;
    try {
      const hostRect = hostEl.getBoundingClientRect();
      const btnRect = fsTrigger.getBoundingClientRect();
      const menuWidth = 112;
      const maxX = hostRect.width > menuWidth + 16 ? hostRect.width - menuWidth - 8 : 8;
      const rawX = btnRect.width ? (btnRect.left - hostRect.left) : 8;
      const rawY = btnRect.height ? (btnRect.bottom - hostRect.top + 6) : 42;
      const x = Math.max(8, Math.min(maxX, rawX));
      const y = Math.max(36, rawY);
      fsMenu.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    } catch {
      fsMenu.style.transform = 'translate3d(8px,42px,0)';
    }
  }

  function closeFontSizeMenu() {
    if (!fsMenuOpen) return;
    fsMenuOpen = false;
    fsMenu.classList.add('hidden');
    if (fsTrigger) {
      fsTrigger.classList.remove('is-open');
      fsTrigger.setAttribute('aria-expanded', 'false');
    }
  }

  function openFontSizeMenu() {
    if (isSelectionInHeading()) return;
    closeHeadingMenu();
    closeColorMenu();
    closeAlignMenu();
    closeLineHeightMenu();
    closeMoreMenu();
    closeImageSubMenus();
    syncFontSizeTriggerUI();
    fsMenuOpen = true;
    fsMenu.classList.remove('hidden');
    if (fsTrigger) {
      fsTrigger.classList.add('is-open');
      fsTrigger.setAttribute('aria-expanded', 'true');
    }
    positionFontSizeMenu();
  }

  function toggleFontSizeMenu() {
    if (isSelectionInHeading()) return;
    if (fsMenuOpen) closeFontSizeMenu();
    else openFontSizeMenu();
  }

  function applyFontSizeToSource(sizeVal) {
    const val = sourceTextarea.value || '';
    const start = Math.max(0, Math.min(sourceTextarea.selectionStart || 0, val.length));
    const end = Math.max(start, Math.min(sourceTextarea.selectionEnd || start, val.length));
    const selected = val.slice(start, end);
    const sz = normalizeFontSizeVal(sizeVal);
    let replacement = '';
    if (!sz) {
      replacement = selected.replace(/^<span\s+class="cme-fs-\d{2}">([\s\S]*)<\/span>$/i, '$1');
    } else {
      const inner = selected.replace(/^<span\s+class="cme-fs-\d{2}">([\s\S]*)<\/span>$/i, '$1') || '正文文字';
      replacement = '<span class="cme-fs-' + sz + '">' + inner + '</span>';
    }
    sourceTextarea.value = val.slice(0, start) + replacement + val.slice(end);
    sourceTextarea.selectionStart = start;
    sourceTextarea.selectionEnd = start + replacement.length;
    sourceTextarea.focus();
    markDirtyAndNotify();
    syncFontSizeTriggerUI();
    scheduleSplitPreview();
  }

  function applyFontSize(rawVal) {
    if (isSelectionInHeading()) return;
    const sz = rawVal === 'default' || !rawVal ? null : normalizeFontSizeVal(rawVal);
    activeFontSize = sz;

    if (mode !== 'wysiwyg') {
      applyFontSizeToSource(sz);
      return;
    }

    if (tiptap.view && !tiptap.view.hasFocus()) {
      try { tiptap.view.focus(); } catch {}
    }

    const { state } = tiptap;
    const markType = state.schema.marks.fontSize;
    if (!markType) return;

    pendingTypingColors.fontSize = sz || 'clear';
    pendingTypingColors.used = false;
    pendingTypingColors.armedAt = Date.now();

    if (state.selection.empty) {
      const baseMarks = state.storedMarks || state.selection.$from.marks();
      const nextMarks = sz
        ? markType.create({ size: sz }).addToSet(baseMarks)
        : baseMarks.filter((m) => m.type !== markType);
      tiptap.view.dispatch(state.tr.setStoredMarks(nextMarks).setMeta(PENDING_COLOR_META, true));
      syncFontSizeTriggerUI();
      return;
    }

    const ch = tiptap.chain();
    if (sz) ch.setFontSize(sz).run();
    else ch.unsetFontSize().run();
    syncFontSizeTriggerUI();
  }

  if (fsTrigger) {
    fsTrigger.addEventListener('mousedown', (e) => {
      e.preventDefault();
      if (fsTrigger.disabled) return;
      toggleFontSizeMenu();
    });
  }

  fsMenu.addEventListener('mousedown', (e) => {
    const optBtn = e.target.closest('[data-se-fs-val]');
    if (!optBtn) return;
    e.preventDefault();
    const nextFs = optBtn.getAttribute('data-se-fs-val');
    closeFontSizeMenu();
    applyFontSize(nextFs);
  });

  function handleDocMouseDown(e) {
    const target = e.target;
    if (headingMenuOpen && !headingMenu.contains(target) && !(headingTrigger && headingTrigger.contains(target))) {
      closeHeadingMenu();
    }
    if (fsMenuOpen && !fsMenu.contains(target) && !(fsTrigger && fsTrigger.contains(target))) {
      closeFontSizeMenu();
    }
    if (colorMenuKind && !colorMenu.contains(target) && !(target && target.closest && target.closest('[data-se-color-trigger]'))) {
      closeColorMenu();
    }
    if (alignMenuOpen && !alignMenu.contains(target) && !(alignTrigger && alignTrigger.contains(target))) {
      closeAlignMenu();
    }
    if (lhMenuOpen && !lhMenu.contains(target) && !(lhTrigger && lhTrigger.contains(target))) {
      closeLineHeightMenu();
    }
    if (moreMenuOpen && !moreMenu.contains(target) && !(moreTrigger && moreTrigger.contains(target))) {
      closeMoreMenu();
    }
    if (imgSubMenuOpen
      && !imgSizeMenu.contains(target)
      && !imgAlignMenu.contains(target)
      && !imgStyleMenu.contains(target)
      && !(target && target.closest && target.closest('[data-se-img-trigger]'))) {
      closeImageSubMenus();
    }
  }

  function handleDocKeyDown(e) {
    if (e.key === 'Escape') {
      if (headingMenuOpen) {
        e.preventDefault();
        closeHeadingMenu();
      }
      if (fsMenuOpen) {
        e.preventDefault();
        closeFontSizeMenu();
      }
      if (colorMenuKind) {
        e.preventDefault();
        closeColorMenu();
      }
      if (alignMenuOpen) {
        e.preventDefault();
        closeAlignMenu();
      }
      if (lhMenuOpen) {
        e.preventDefault();
        closeLineHeightMenu();
      }
      if (moreMenuOpen) {
        e.preventDefault();
        closeMoreMenu();
      }
      if (imgSubMenuOpen) {
        e.preventDefault();
        closeImageSubMenus();
      }
    }
  }

  // ---------- 工具栏格式图标激活态同步 ----------
  const ACTIVE_MARK_CMD_MAP = [
    ['bold', 'bold'],
    ['italic', 'italic'],
    ['underline', 'underline'],
    ['strike', 'strike'],
    ['inlineCode', 'code'],
    ['bullet', 'bulletList'],
    ['ordered', 'orderedList'],
    ['task', 'taskList'],
    ['quote', 'blockquote'],
    ['code', 'codeBlock'],
    ['link', 'link'],
  ];

  function isSelectionInHeading() {
    if (mode !== 'wysiwyg') {
      return getCurrentHeadingLevel() > 0;
    }
    const { selection, doc } = tiptap.state;
    if (selection.empty) {
      return !!(selection.$from && selection.$from.parent && selection.$from.parent.type && selection.$from.parent.type.name === 'heading');
    }
    let hasHeading = false;
    let hasOtherTextblock = false;
    doc.nodesBetween(selection.from, selection.to, (node) => {
      if (node.isTextblock) {
        if (node.type.name === 'heading') hasHeading = true;
        else hasOtherTextblock = true;
      }
    });
    return hasHeading && !hasOtherTextblock;
  }

  function syncActiveMarksUI() {
    const inWysiwyg = mode === 'wysiwyg';
    const boldDisabled = isSelectionInHeading();
    ACTIVE_MARK_CMD_MAP.forEach(([cmd, tiptapName]) => {
      const disabled = cmd === 'bold' && boldDisabled;
      const active = !disabled && inWysiwyg && tiptap.isActive(tiptapName);
      const btns = hostEl.querySelectorAll('.se-toolbar [data-se-cmd="' + cmd + '"], .se-bubble [data-se-cmd="' + cmd + '"], .se-mobile-bar [data-se-cmd="' + cmd + '"]');
      Array.prototype.forEach.call(btns, (btn) => {
        btn.disabled = disabled;
        btn.classList.toggle('is-disabled', disabled);
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        if (disabled) btn.setAttribute('aria-disabled', 'true');
        else btn.removeAttribute('aria-disabled');
      });
    });
  }

  // ---------- 右侧三点（更多操作）下拉菜单 ----------
  let moreMenuOpen = false;

  function positionMoreMenu() {
    if (!moreTrigger) return;
    try {
      const hostRect = hostEl.getBoundingClientRect();
      const btnRect = moreTrigger.getBoundingClientRect();
      const menuWidth = 172;
      const rawX = btnRect.width ? (btnRect.right - hostRect.left - menuWidth) : Math.max(8, hostRect.width - menuWidth - 8);
      const maxX = hostRect.width > menuWidth + 16 ? hostRect.width - menuWidth - 8 : 8;
      const rawY = btnRect.height ? (btnRect.bottom - hostRect.top + 6) : 42;
      const x = Math.max(8, Math.min(maxX, rawX));
      const y = Math.max(36, rawY);
      moreMenu.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    } catch {
      moreMenu.style.transform = 'translate3d(8px,42px,0)';
    }
  }

  function closeMoreMenu() {
    if (!moreMenuOpen) return;
    moreMenuOpen = false;
    moreMenu.classList.add('hidden');
    if (moreTrigger) {
      moreTrigger.classList.remove('is-open', 'is-active');
      moreTrigger.setAttribute('aria-expanded', 'false');
    }
  }

  function openMoreMenu() {
    if (!hasMoreItems) return;
    closeHeadingMenu();
    closeFontSizeMenu();
    closeColorMenu();
    closeAlignMenu();
    closeLineHeightMenu();
    syncModeButtonsUI();
    moreMenuOpen = true;
    moreMenu.classList.remove('hidden');
    if (moreTrigger) {
      moreTrigger.classList.add('is-open', 'is-active');
      moreTrigger.setAttribute('aria-expanded', 'true');
    }
    positionMoreMenu();
  }

  function toggleMoreMenu() {
    if (moreMenuOpen) closeMoreMenu();
    else openMoreMenu();
  }

  if (moreTrigger) {
    moreTrigger.addEventListener('mousedown', (e) => {
      e.preventDefault();
      toggleMoreMenu();
    });
  }

  moreMenu.addEventListener('mousedown', (e) => {
    const modeItem = e.target.closest('[data-se-mode]');
    if (modeItem) {
      e.preventDefault();
      const nextMode = modeItem.getAttribute('data-se-mode');
      closeMoreMenu();
      setMode(nextMode);
      return;
    }
    const cmdItem = e.target.closest('[data-se-cmd]');
    if (cmdItem) {
      e.preventDefault();
      const cmd = cmdItem.getAttribute('data-se-cmd');
      closeMoreMenu();
      execCommand(cmd);
    }
  });

  // ---------- 对齐方式下拉浮层（横向 4 图标） ----------
  let alignMenuOpen = false;

  function getCurrentAlignment() {
    if (mode === 'wysiwyg') {
      const pAttrs = tiptap.getAttributes('paragraph');
      const hAttrs = tiptap.getAttributes('heading');
      const al = (hAttrs && hAttrs.textAlign) || (pAttrs && pAttrs.textAlign) || 'left';
      return (al === 'center' || al === 'right' || al === 'justify') ? al : 'left';
    }
    const val = sourceTextarea.value || '';
    const pos = Math.max(0, Math.min(sourceTextarea.selectionStart || 0, val.length));
    const lineStart = val.lastIndexOf('\n', pos - 1) + 1;
    const lineEndIdx = val.indexOf('\n', pos);
    const line = val.slice(lineStart, lineEndIdx === -1 ? val.length : lineEndIdx);
    const m = line.match(/^\s{0,3}<(?:p|h[1-6])\s+[^>]*\bcme-align-(left|center|right|justify)\b/i);
    return m ? m[1].toLowerCase() : 'left';
  }

  function syncAlignTriggerUI() {
    const cur = getCurrentAlignment();
    const matched = ALIGN_OPTIONS.find((opt) => opt.value === cur) || ALIGN_OPTIONS[0];
    if (alignTriggerIcon) alignTriggerIcon.innerHTML = SE_ICONS[matched.icon] || SE_ICONS.alignLeft;
    const items = alignMenu.querySelectorAll('[data-se-align-val]');
    Array.prototype.forEach.call(items, (btn) => {
      const active = btn.getAttribute('data-se-align-val') === matched.value;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
    const bubbleAlignMap = [
      ['alignLeft', matched.value === 'left'],
      ['alignCenter', matched.value === 'center'],
      ['alignRight', matched.value === 'right'],
    ];
    bubbleAlignMap.forEach(([cmd, active]) => {
      const b = bubbleMenu.querySelector('[data-se-cmd="' + cmd + '"]');
      if (b) {
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    });
  }

  function positionAlignMenu() {
    if (!alignTrigger) return;
    try {
      const hostRect = hostEl.getBoundingClientRect();
      const btnRect = alignTrigger.getBoundingClientRect();
      const menuWidth = 160;
      const maxX = hostRect.width > menuWidth + 16 ? hostRect.width - menuWidth - 8 : 8;
      const rawX = btnRect.width ? (btnRect.left - hostRect.left) : 8;
      const rawY = btnRect.height ? (btnRect.bottom - hostRect.top + 6) : 42;
      const x = Math.max(8, Math.min(maxX, rawX));
      const y = Math.max(36, rawY);
      alignMenu.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    } catch {
      alignMenu.style.transform = 'translate3d(8px,42px,0)';
    }
  }

  function closeAlignMenu() {
    if (!alignMenuOpen) return;
    alignMenuOpen = false;
    alignMenu.classList.add('hidden');
    if (alignTrigger) {
      alignTrigger.classList.remove('is-open');
      alignTrigger.setAttribute('aria-expanded', 'false');
    }
  }

  function openAlignMenu() {
    closeHeadingMenu();
    closeFontSizeMenu();
    closeColorMenu();
    closeLineHeightMenu();
    closeMoreMenu();
    syncAlignTriggerUI();
    alignMenuOpen = true;
    alignMenu.classList.remove('hidden');
    if (alignTrigger) {
      alignTrigger.classList.add('is-open');
      alignTrigger.setAttribute('aria-expanded', 'true');
    }
    positionAlignMenu();
  }

  function toggleAlignMenu() {
    if (alignMenuOpen) closeAlignMenu();
    else openAlignMenu();
  }

  function parseSourceStyledLine(currentLine) {
    let tag = 'p';
    let inner = currentLine;
    let align = null;
    let lineHeight = null;
    const styledM = currentLine.match(/^\s{0,3}<(p|h[1-6])\s+([^>]+)>([\s\S]*?)<\/\1>\s*$/i);
    if (styledM) {
      const attrStr = styledM[2];
      const alM = attrStr.match(/\bcme-align-(left|center|right|justify)\b/i);
      const lhM = attrStr.match(/\bcme-lh-(1-15|1-5|1-75|2-5|1|2|3)\b/i);
      if (alM || lhM) {
        tag = styledM[1].toLowerCase();
        inner = styledM[3];
        if (alM && alM[1].toLowerCase() !== 'left') align = alM[1].toLowerCase();
        if (lhM) lineHeight = normalizeLineHeightValue(lhM[1]);
        return { tag, inner, align, lineHeight };
      }
    }
    const headingM = currentLine.match(/^\s{0,3}(#{1,6})\s+(.*)$/);
    if (headingM) {
      tag = 'h' + headingM[1].length;
      inner = headingM[2];
    }
    return { tag, inner, align, lineHeight };
  }

  function formatSourceStyledLine(tag, inner, align, lineHeight) {
    const classes = [];
    if (align === 'center' || align === 'right' || align === 'justify') classes.push('cme-align-' + align);
    const lhCls = lineHeightValueToClass(lineHeight);
    if (lhCls) classes.push(lhCls);
    if (!classes.length) {
      return tag[0] === 'h' ? '#'.repeat(parseInt(tag.slice(1), 10) || 1) + ' ' + inner : inner;
    }
    return '<' + tag + ' class="' + classes.join(' ') + '">' + inner + '</' + tag + '>';
  }

  function applyTextAlign(alignment) {
    const val = (alignment === 'center' || alignment === 'right' || alignment === 'justify') ? alignment : 'left';
    if (mode === 'wysiwyg') {
      if (tiptap.view && !tiptap.view.hasFocus()) tiptap.view.focus();
      tiptap.chain().setTextAlign(val).run();
      syncAlignTriggerUI();
      return;
    }

    const src = sourceTextarea.value || '';
    const selStart = Math.max(0, Math.min(sourceTextarea.selectionStart || 0, src.length));
    const selEnd = Math.max(selStart, Math.min(sourceTextarea.selectionEnd || selStart, src.length));
    const lineStart = src.lastIndexOf('\n', selStart - 1) + 1;
    const lineEndIdx = src.indexOf('\n', selEnd);
    const lineEnd = lineEndIdx === -1 ? src.length : lineEndIdx;
    const currentLine = src.slice(lineStart, lineEnd);

    const parsed = parseSourceStyledLine(currentLine);
    const nextLine = formatSourceStyledLine(parsed.tag, parsed.inner, val === 'left' ? null : val, parsed.lineHeight);

    sourceTextarea.value = src.slice(0, lineStart) + nextLine + src.slice(lineEnd);
    sourceTextarea.selectionStart = lineStart;
    sourceTextarea.selectionEnd = lineStart + nextLine.length;
    sourceTextarea.focus();
    markDirtyAndNotify();
    syncAlignTriggerUI();
    syncLineHeightTriggerUI();
    scheduleSplitPreview();
  }

  if (alignTrigger) {
    alignTrigger.addEventListener('mousedown', (e) => {
      e.preventDefault();
      toggleAlignMenu();
    });
  }

  alignMenu.addEventListener('mousedown', (e) => {
    const optBtn = e.target.closest('[data-se-align-val]');
    if (!optBtn) return;
    e.preventDefault();
    const nextAlign = optBtn.getAttribute('data-se-align-val');
    closeAlignMenu();
    applyTextAlign(nextAlign);
  });

  // ---------- 行高下拉浮层 ----------
  let lhMenuOpen = false;

  function getCurrentLineHeight() {
    if (mode === 'wysiwyg') {
      const hAttrs = tiptap.getAttributes('heading');
      const pAttrs = tiptap.getAttributes('paragraph');
      const raw = (hAttrs && hAttrs.lineHeight) || (pAttrs && pAttrs.lineHeight) || null;
      return normalizeLineHeightValue(raw) || 'default';
    }
    const val = sourceTextarea.value || '';
    const pos = Math.max(0, Math.min(sourceTextarea.selectionStart || 0, val.length));
    const lineStart = val.lastIndexOf('\n', pos - 1) + 1;
    const lineEndIdx = val.indexOf('\n', pos);
    const line = val.slice(lineStart, lineEndIdx === -1 ? val.length : lineEndIdx);
    const parsed = parseSourceStyledLine(line);
    return parsed.lineHeight || 'default';
  }

  function syncLineHeightTriggerUI() {
    const cur = getCurrentLineHeight();
    if (lhTrigger) {
      lhTrigger.classList.toggle('is-active', cur !== 'default');
      lhTrigger.setAttribute('title', cur === 'default' ? '行高（默认）' : ('行高（' + cur + '）'));
    }
    const items = lhMenu.querySelectorAll('[data-se-lh-val]');
    Array.prototype.forEach.call(items, (btn) => {
      const active = btn.getAttribute('data-se-lh-val') === cur;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
  }

  function positionLineHeightMenu() {
    if (!lhTrigger) return;
    try {
      const hostRect = hostEl.getBoundingClientRect();
      const btnRect = lhTrigger.getBoundingClientRect();
      const menuWidth = 112;
      const maxX = hostRect.width > menuWidth + 16 ? hostRect.width - menuWidth - 8 : 8;
      const rawX = btnRect.width ? (btnRect.left - hostRect.left) : 8;
      const rawY = btnRect.height ? (btnRect.bottom - hostRect.top + 6) : 42;
      const x = Math.max(8, Math.min(maxX, rawX));
      const y = Math.max(36, rawY);
      lhMenu.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    } catch {
      lhMenu.style.transform = 'translate3d(8px,42px,0)';
    }
  }

  function closeLineHeightMenu() {
    if (!lhMenuOpen) return;
    lhMenuOpen = false;
    lhMenu.classList.add('hidden');
    if (lhTrigger) {
      lhTrigger.classList.remove('is-open');
      lhTrigger.setAttribute('aria-expanded', 'false');
    }
  }

  function openLineHeightMenu() {
    closeHeadingMenu();
    closeFontSizeMenu();
    closeColorMenu();
    closeAlignMenu();
    closeMoreMenu();
    syncLineHeightTriggerUI();
    lhMenuOpen = true;
    lhMenu.classList.remove('hidden');
    if (lhTrigger) {
      lhTrigger.classList.add('is-open');
      lhTrigger.setAttribute('aria-expanded', 'true');
    }
    positionLineHeightMenu();
  }

  function toggleLineHeightMenu() {
    if (lhMenuOpen) closeLineHeightMenu();
    else openLineHeightMenu();
  }

  function applyLineHeight(lhVal) {
    const norm = (lhVal === 'default' || !lhVal) ? null : normalizeLineHeightValue(lhVal);
    if (mode === 'wysiwyg') {
      if (tiptap.view && !tiptap.view.hasFocus()) tiptap.view.focus();
      tiptap.chain().setLineHeight(norm).run();
      syncLineHeightTriggerUI();
      return;
    }

    const src = sourceTextarea.value || '';
    const selStart = Math.max(0, Math.min(sourceTextarea.selectionStart || 0, src.length));
    const selEnd = Math.max(selStart, Math.min(sourceTextarea.selectionEnd || selStart, src.length));
    const lineStart = src.lastIndexOf('\n', selStart - 1) + 1;
    const lineEndIdx = src.indexOf('\n', selEnd);
    const lineEnd = lineEndIdx === -1 ? src.length : lineEndIdx;
    const currentLine = src.slice(lineStart, lineEnd);

    const parsed = parseSourceStyledLine(currentLine);
    const nextLine = formatSourceStyledLine(parsed.tag, parsed.inner, parsed.align, norm);

    sourceTextarea.value = src.slice(0, lineStart) + nextLine + src.slice(lineEnd);
    sourceTextarea.selectionStart = lineStart;
    sourceTextarea.selectionEnd = lineStart + nextLine.length;
    sourceTextarea.focus();
    markDirtyAndNotify();
    syncLineHeightTriggerUI();
    syncAlignTriggerUI();
    scheduleSplitPreview();
  }

  if (lhTrigger) {
    lhTrigger.addEventListener('mousedown', (e) => {
      e.preventDefault();
      toggleLineHeightMenu();
    });
  }

  lhMenu.addEventListener('mousedown', (e) => {
    const optBtn = e.target.closest('[data-se-lh-val]');
    if (!optBtn) return;
    e.preventDefault();
    const nextLh = optBtn.getAttribute('data-se-lh-val');
    closeLineHeightMenu();
    applyLineHeight(nextLh);
  });

  // ---------- 字体颜色与高亮底色选择器 ----------
  let colorMenuKind = null; // 'text' | 'highlight' | null
  let colorMenuAnchor = null;
  let lastPickedTextColor = DEFAULT_TEXT_COLOR_ID;
  let lastPickedHighlightColor = DEFAULT_HIGHLIGHT_COLOR_ID;
  let activeTextColor = null; // null 表示默认黑色
  let activeHighlightColor = null; // null 表示无底色

  function loadRecentColors(kind) {
    const key = kind === 'text' ? 'cme_recent_text_colors' : 'cme_recent_highlight_colors';
    try {
      if (typeof window === 'undefined' || !window.localStorage) return [];
      const raw = window.localStorage.getItem(key);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.map((id) => normalizeColorId(id)).filter(Boolean).slice(0, 10);
    } catch {
      return [];
    }
  }

  const recentColors = {
    text: loadRecentColors('text'),
    highlight: loadRecentColors('highlight'),
  };

  function recordRecentColor(kind, colorId) {
    const id = normalizeColorId(colorId);
    if (!id) return;
    const next = [id].concat(recentColors[kind].filter((x) => x !== id)).slice(0, 10);
    recentColors[kind] = next;
    const key = kind === 'text' ? 'cme_recent_text_colors' : 'cme_recent_highlight_colors';
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, JSON.stringify(next));
      }
    } catch {}
  }

  function getActiveColorFromSelection(kind) {
    if (mode !== 'wysiwyg') {
      return kind === 'text' ? activeTextColor : activeHighlightColor;
    }
    const pending = pendingTypingColors[kind];
    if (tiptap.state.selection.empty && pending !== undefined) {
      return pending === 'clear' ? null : normalizeColorId(pending);
    }
    if (kind === 'text') {
      const attrs = tiptap.getAttributes('textColor');
      return attrs && attrs.color ? normalizeColorId(attrs.color) : null;
    }
    if (!tiptap.isActive('highlight')) return null;
    const attrs = tiptap.getAttributes('highlight');
    return attrs && attrs.color ? normalizeColorId(attrs.color) : DEFAULT_HIGHLIGHT_COLOR_ID;
  }

  function setColorIndicatorClass(kind, colorId) {
    const bars = hostEl.querySelectorAll('[data-se-color-bar="' + kind + '"]');
    if (!bars || !bars.length) return;
    const id = normalizeColorId(colorId);
    const cls = id
      ? ('se-color-bar cme-sw-' + id)
      : ('se-color-bar ' + (kind === 'text' ? 'is-default-text' : 'is-default-bg'));
    Array.prototype.forEach.call(bars, (bar) => {
      bar.className = cls;
    });
  }

  function syncColorIndicatorsUI() {
    const curFg = getActiveColorFromSelection('text');
    const curBg = getActiveColorFromSelection('highlight');
    activeTextColor = curFg;
    activeHighlightColor = curBg;
    setColorIndicatorClass('text', curFg);
    setColorIndicatorClass('highlight', curBg);
    if (colorMenuKind) renderColorMenu(colorMenuKind);
  }

  function renderSwatchButton(item, activeId) {
    const isSelected = activeId === item.id;
    const classes = [
      'se-color-swatch',
      'cme-sw-' + item.id,
      item.light ? 'is-light' : 'is-dark',
      item.border ? 'has-border' : '',
      isSelected ? 'is-selected' : '',
    ].filter(Boolean).join(' ');
    return (
      '<button type="button" class="' + classes + '" data-se-color-val="' + item.id + '" title="' + escapeHtml(item.label) + '" aria-label="' + escapeHtml(item.label) + '" aria-pressed="' + (isSelected ? 'true' : 'false') + '">' +
        (isSelected ? '<span class="se-color-swatch-check" aria-hidden="true">' + SE_ICONS.check + '</span>' : '') +
      '</button>'
    );
  }

  function renderColorMenu(kind) {
    const isText = kind === 'text';
    const activeId = getActiveColorFromSelection(kind);
    const defaultLabel = isText ? '默认' : '无底色';
    const defaultActive = !activeId;
    const recentList = recentColors[kind] || [];

    const grayRowHtml = '<div class="se-color-row">' + GRAY_COLOR_SWATCHES.map((it) => renderSwatchButton(it, activeId)).join('') + '</div>';
    const stdRowsHtml = '<div class="se-color-grid">' + STANDARD_COLOR_ROWS.map((row) => (
      '<div class="se-color-row">' + row.map((it) => renderSwatchButton(it, activeId)).join('') + '</div>'
    )).join('') + '</div>';
    const gradRowHtml = '<div class="se-color-row se-color-grad-row">' + GRADIENT_COLOR_SWATCHES.map((it) => renderSwatchButton(it, activeId)).join('') + '</div>';
    const recentHtml = recentList.length
      ? '<div class="se-color-row">' + recentList.map((id) => {
          const sw = getColorSwatch(id);
          return sw ? renderSwatchButton(sw, activeId) : '';
        }).join('') + '</div>'
      : '<div class="se-color-empty">暂无</div>';

    colorMenu.setAttribute('aria-label', isText ? '选择字体颜色' : '选择高亮底色');
    colorMenu.innerHTML =
      '<button type="button" class="se-color-default-btn' + (defaultActive ? ' is-active' : '') + '" data-se-color-val="default">' +
        '<span class="se-color-default-chip' + (isText ? ' is-text' : ' is-none') + '" aria-hidden="true"></span>' +
        '<span>' + defaultLabel + '</span>' +
      '</button>' +
      grayRowHtml +
      stdRowsHtml +
      '<div class="se-color-section-title">渐变色</div>' +
      gradRowHtml +
      '<div class="se-color-section-title">最近使用自定义颜色</div>' +
      recentHtml;
  }

  function positionColorMenu(kind, anchorEl) {
    const splitEl = anchorEl || toolbar.querySelector('[data-se-color-split="' + kind + '"]');
    if (!splitEl) return;
    try {
      const hostRect = hostEl.getBoundingClientRect();
      const btnRect = splitEl.getBoundingClientRect();
      const menuWidth = 280;
      const maxX = hostRect.width > menuWidth + 16 ? hostRect.width - menuWidth - 8 : 8;
      const rawX = btnRect.width ? (btnRect.left - hostRect.left) : 8;
      const rawY = btnRect.height ? (btnRect.bottom - hostRect.top + 6) : 42;
      const x = Math.max(8, Math.min(maxX, rawX));
      const y = Math.max(36, rawY);
      colorMenu.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    } catch {
      colorMenu.style.transform = 'translate3d(8px,42px,0)';
    }
  }

  function closeColorMenu() {
    if (!colorMenuKind) return;
    const prevKind = colorMenuKind;
    const prevSplit = colorMenuAnchor || toolbar.querySelector('[data-se-color-split="' + prevKind + '"]');
    colorMenuKind = null;
    colorMenuAnchor = null;
    colorMenu.classList.add('hidden');
    if (prevSplit) {
      prevSplit.classList.remove('is-open');
      const prevTrigger = prevSplit.querySelector('[data-se-color-trigger]');
      if (prevTrigger) prevTrigger.setAttribute('aria-expanded', 'false');
    }
  }

  function openColorMenu(kind, anchorEl) {
    closeHeadingMenu();
    closeFontSizeMenu();
    closeAlignMenu();
    closeLineHeightMenu();
    closeMoreMenu();
    const targetSplit = anchorEl || toolbar.querySelector('[data-se-color-split="' + kind + '"]');
    if (colorMenuKind && (colorMenuKind !== kind || colorMenuAnchor !== targetSplit)) closeColorMenu();
    colorMenuKind = kind;
    colorMenuAnchor = targetSplit;
    renderColorMenu(kind);
    colorMenu.classList.remove('hidden');
    if (targetSplit) {
      targetSplit.classList.add('is-open');
      const triggerEl = targetSplit.querySelector('[data-se-color-trigger]');
      if (triggerEl) triggerEl.setAttribute('aria-expanded', 'true');
    }
    positionColorMenu(kind, targetSplit);
  }

  function toggleColorMenu(kind, anchorEl) {
    const targetSplit = anchorEl || toolbar.querySelector('[data-se-color-split="' + kind + '"]');
    if (colorMenuKind === kind && colorMenuAnchor === targetSplit) closeColorMenu();
    else openColorMenu(kind, targetSplit);
  }

  function applyColorToSource(kind, colorId) {
    const val = sourceTextarea.value || '';
    const start = Math.max(0, Math.min(sourceTextarea.selectionStart || 0, val.length));
    const end = Math.max(start, Math.min(sourceTextarea.selectionEnd || start, val.length));
    const selected = val.slice(start, end);
    const id = normalizeColorId(colorId);

    let replacement = '';
    if (!id) {
      if (kind === 'text') {
        replacement = selected.replace(/^<span\s+class="cme-fg-[a-z0-9-]+">([\s\S]*)<\/span>$/i, '$1');
      } else {
        replacement = selected
          .replace(/^==([\s\S]*)==$/, '$1')
          .replace(/^<mark\s+class="cme-bg-[a-z0-9-]+">([\s\S]*)<\/mark>$/i, '$1');
      }
    } else if (kind === 'text') {
      const inner = selected || '彩色文字';
      replacement = '<span class="cme-fg-' + id + '">' + inner + '</span>';
    } else {
      const inner = selected || '高亮重点';
      replacement = '<mark class="cme-bg-' + id + '">' + inner + '</mark>';
    }

    sourceTextarea.value = val.slice(0, start) + replacement + val.slice(end);
    sourceTextarea.selectionStart = start;
    sourceTextarea.selectionEnd = start + replacement.length;
    sourceTextarea.focus();
    markDirtyAndNotify();
    scheduleSplitPreview();
  }

  function applyColor(kind, colorId, toggleIfSame) {
    const id = colorId === 'default' || !colorId ? null : normalizeColorId(colorId);
    const curActive = getActiveColorFromSelection(kind);
    const shouldUnset = !id || (toggleIfSame && curActive === id);
    const targetId = shouldUnset ? null : id;

    if (targetId) {
      if (kind === 'text') {
        lastPickedTextColor = targetId;
        activeTextColor = targetId;
      } else {
        lastPickedHighlightColor = targetId;
        activeHighlightColor = targetId;
      }
      recordRecentColor(kind, targetId);
    } else if (kind === 'text') {
      activeTextColor = null;
    } else {
      activeHighlightColor = null;
    }
    setColorIndicatorClass(kind, targetId);

    if (mode !== 'wysiwyg') {
      applyColorToSource(kind, targetId);
      return;
    }

    // 同步恢复编辑器焦点，避免异步 rAF 聚焦在选色后冲掉 storedMarks
    if (tiptap.view && !tiptap.view.hasFocus()) {
      try { tiptap.view.focus(); } catch {}
    }

    const { state } = tiptap;

    if (state.selection.empty) {
      const markName = kind === 'text' ? 'textColor' : 'highlight';
      const markType = state.schema.marks[markName];
      if (markType) {
        pendingTypingColors[kind] = shouldUnset ? 'clear' : targetId;
        pendingTypingColors.used = false;
        pendingTypingColors.armedAt = Date.now();
        const baseMarks = state.storedMarks || state.selection.$from.marks();
        const nextMarks = baseMarks.filter((m) => m.type !== markType);
        if (!shouldUnset && targetId) {
          nextMarks.push(markType.create({ color: targetId }));
        }
        tiptap.view.dispatch(state.tr.setStoredMarks(nextMarks).setMeta(PENDING_COLOR_META, true));
      }
      syncColorIndicatorsUI();
      return;
    }

    pendingTypingColors[kind] = shouldUnset ? 'clear' : targetId;
    pendingTypingColors.used = false;
    pendingTypingColors.armedAt = Date.now();
    const ch = tiptap.chain();
    if (kind === 'text') {
      if (shouldUnset) ch.unsetTextColor().run();
      else ch.setTextColor(targetId).run();
    } else {
      if (shouldUnset) ch.unsetHighlight().run();
      else ch.setHighlight({ color: targetId }).run();
    }
    syncColorIndicatorsUI();
  }

  colorMenu.addEventListener('mousedown', (e) => {
    const swatchBtn = e.target.closest('[data-se-color-val]');
    if (!swatchBtn || !colorMenuKind) return;
    // mousedown 阶段仅阻止编辑器失焦并保持面板挂载，避免 mouseup 穿透点到下方正文移动光标
    e.preventDefault();
    e.stopPropagation();
  });

  colorMenu.addEventListener('click', (e) => {
    const swatchBtn = e.target.closest('[data-se-color-val]');
    if (!swatchBtn || !colorMenuKind) return;
    e.preventDefault();
    e.stopPropagation();
    const kind = colorMenuKind;
    const rawVal = swatchBtn.getAttribute('data-se-color-val');
    closeColorMenu();
    applyColor(kind, rawVal === 'default' ? null : rawVal, false);
  });

  document.addEventListener('mousedown', handleDocMouseDown);
  document.addEventListener('keydown', handleDocKeyDown);
  toolbar.addEventListener('scroll', () => {
    closeHeadingMenu();
    closeFontSizeMenu();
    closeColorMenu();
    closeAlignMenu();
    closeLineHeightMenu();
    closeMoreMenu();
  });

  function hideTableControls() {
    tableBar.classList.add('hidden');
    tableAddColBtn.classList.add('hidden');
    tableAddRowBtn.classList.add('hidden');
  }

  function findActiveTableElement() {
    try {
      const sel = tiptap.state.selection;
      const domAt = tiptap.view.domAtPos(sel.from);
      let node = domAt && domAt.node;
      if (node && node.nodeType === 3) node = node.parentElement;
      if (node && typeof node.closest === 'function') {
        const direct = node.closest('table');
        if (direct) return direct;
      }
      // 兼容整表 NodeSelection（domAt.node 指向父容器，子节点位于 domAt.offset）
      if (node && node.childNodes && domAt.offset != null) {
        const child = node.childNodes[domAt.offset];
        if (child) {
          if (child.tagName === 'TABLE') return child;
          if (typeof child.querySelector === 'function') {
            const nested = child.querySelector('table');
            if (nested) return nested;
          }
        }
      }
    } catch {}
    return null;
  }

  function syncTableBarStates() {
    const cellAttrs = tiptap.getAttributes('tableCell');
    const headAttrs = tiptap.getAttributes('tableHeader');
    const curAlign = (headAttrs && headAttrs.textAlign) || (cellAttrs && cellAttrs.textAlign) || 'left';
    const alignMap = [
      ['colAlignLeft', curAlign === 'left' || (curAlign !== 'center' && curAlign !== 'right')],
      ['colAlignCenter', curAlign === 'center'],
      ['colAlignRight', curAlign === 'right'],
    ];
    alignMap.forEach(([act, active]) => {
      const b = tableBar.querySelector('[data-se-tbl="' + act + '"]');
      if (b) {
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    });

    // 判断当前表格首行是否为表头行
    let hasHeaderRow = false;
    try {
      const $from = tiptap.state.selection.$from;
      for (let d = $from.depth; d >= 0; d -= 1) {
        if ($from.node(d).type.name === 'table') {
          const firstRow = $from.node(d).firstChild;
          hasHeaderRow = !!(firstRow && firstRow.firstChild && firstRow.firstChild.type.name === 'tableHeader');
          break;
        }
      }
    } catch {}
    const headBtn = tableBar.querySelector('[data-se-tbl="toggleHeaderRow"]');
    if (headBtn) {
      headBtn.classList.toggle('is-active', hasHeaderRow);
      headBtn.setAttribute('aria-pressed', hasHeaderRow ? 'true' : 'false');
    }

    const mergeBtn = tableBar.querySelector('[data-se-tbl="mergeOrSplit"]');
    if (mergeBtn) {
      let canMergeOrSplit = false;
      try {
        canMergeOrSplit = !!(tiptap.can().mergeCells() || tiptap.can().splitCell());
      } catch {}
      mergeBtn.disabled = !canMergeOrSplit;
      mergeBtn.classList.toggle('is-disabled', !canMergeOrSplit);
    }
  }

  function positionTableControls() {
    const tblEl = findActiveTableElement();
    if (!tblEl) {
      hideTableControls();
      return;
    }
    tableBar.classList.remove('hidden');
    tableAddColBtn.classList.remove('hidden');
    tableAddRowBtn.classList.remove('hidden');
    syncTableBarStates();

    try {
      const hostRect = hostEl.getBoundingClientRect();
      const tblRect = tblEl.getBoundingClientRect();
      const wrapEl = tblEl.parentElement && tblEl.parentElement.classList && tblEl.parentElement.classList.contains('se-table-wrap')
        ? tblEl.parentElement
        : null;
      const wrapRect = wrapEl ? wrapEl.getBoundingClientRect() : null;
      // 对横向溢出的宽表取 .se-table-wrap 与内层 <table> 的可见交集，防止悬浮栏与边缘 + 手柄飘出视口
      const visLeft = wrapRect && wrapRect.width ? Math.max(tblRect.left, wrapRect.left) : tblRect.left;
      const visRight = wrapRect && wrapRect.width ? Math.min(tblRect.right, wrapRect.right) : tblRect.right;
      const visTop = tblRect.top;
      const visBottom = tblRect.bottom;
      const visWidth = Math.max(0, visRight - visLeft);

      if (!hostRect.width || !visWidth) {
        tableBar.style.transform = 'translate3d(12px,42px,0)';
        tableAddColBtn.style.transform = 'translate3d(260px,80px,0)';
        tableAddRowBtn.style.transform = 'translate3d(120px,140px,0)';
        return;
      }
      const barWidth = tableBar.offsetWidth || 380;
      const barHeight = tableBar.offsetHeight || 36;
      const barX = Math.max(8, Math.min(hostRect.width - barWidth - 8, visLeft - hostRect.left));
      const barY = Math.max(40, visTop - hostRect.top - barHeight - 6);
      tableBar.style.transform = 'translate3d(' + Math.round(barX) + 'px,' + Math.round(barY) + 'px,0)';

      const colX = Math.min(hostRect.width - 24, Math.max(8, visRight - hostRect.left + 4));
      const colY = Math.max(40, visTop - hostRect.top + (visBottom - visTop) / 2 - 12);
      tableAddColBtn.style.transform = 'translate3d(' + Math.round(colX) + 'px,' + Math.round(colY) + 'px,0)';

      const rowX = Math.max(8, Math.min(hostRect.width - 32, visLeft - hostRect.left + visWidth / 2 - 12));
      const rowY = visBottom - hostRect.top + 4;
      tableAddRowBtn.style.transform = 'translate3d(' + Math.round(rowX) + 'px,' + Math.round(rowY) + 'px,0)';
    } catch {
      tableBar.style.transform = 'translate3d(12px,42px,0)';
    }
  }

  function updateContextualBars() {
    if (mode !== 'wysiwyg') {
      bubbleMenu.classList.add('hidden');
      hideTableControls();
      hideImageControls();
      return;
    }
    const inTable = tiptap.isActive('table');
    if (inTable) {
      positionTableControls();
    } else {
      hideTableControls();
    }

    const imgCtx = findSelectedImageContext();
    if (imgCtx) {
      bubbleMenu.classList.add('hidden');
      positionImageControls(imgCtx);
      return;
    }
    hideImageControls();

    const sel = tiptap.state.selection;
    if (sel.empty || sel.node || !tiptap.isFocused) {
      bubbleMenu.classList.add('hidden');
      return;
    }
    const selectedText = tiptap.state.doc.textBetween(sel.from, sel.to, '', '');
    if (!selectedText) {
      bubbleMenu.classList.add('hidden');
      return;
    }
    try {
      const coords = tiptap.view.coordsAtPos(sel.from);
      const hostRect = hostEl.getBoundingClientRect();
      bubbleMenu.classList.remove('hidden');
      const bubbleWidth = bubbleMenu.offsetWidth || (showAlign ? 348 : 240);
      const maxX = Math.max(8, hostRect.width - bubbleWidth - 8);
      const x = Math.max(8, Math.min(maxX, coords.left - hostRect.left));
      const y = Math.max(4, coords.top - hostRect.top - 42);
      bubbleMenu.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    } catch {
      bubbleMenu.classList.add('hidden');
    }
  }

  // ---------- 独立图片浮动工具栏（旋转 / 裁剪 / 尺寸 / 超链接 / 对齐 / 样式 / 还原） ----------
  let imgSubMenuOpen = null; // 'size' | 'align' | 'style' | null
  let applyImageToAll = false;

  function syncApplyImageToAllUI() {
    [imgSizeMenu, imgAlignMenu, imgStyleMenu].forEach((menuEl) => {
      const cb = menuEl.querySelector('[data-se-img-apply-all]');
      if (cb) cb.checked = applyImageToAll;
    });
  }

  function findSelectedImageContext() {
    if (mode !== 'wysiwyg' || destroyed) return null;
    const { selection, doc } = tiptap.state;
    if (!selection) return null;
    let imgPos = -1;
    let imgNode = null;
    if (selection.node && selection.node.type && selection.node.type.name === 'image') {
      imgPos = selection.from;
      imgNode = selection.node;
    } else if (!selection.empty && selection.to - selection.from === 1) {
      const candidate = doc.nodeAt(selection.from);
      if (candidate && candidate.type && candidate.type.name === 'image') {
        imgPos = selection.from;
        imgNode = candidate;
      }
    }
    if (imgPos < 0 || !imgNode) return null;
    let domEl = null;
    try {
      const nodeDom = tiptap.view.nodeDOM(imgPos);
      if (nodeDom && nodeDom.nodeType === 1) domEl = nodeDom;
    } catch {}
    return { pos: imgPos, node: imgNode, domEl };
  }

  function syncSelectedImageHighlight(activeDomEl) {
    const all = wysiwygMount.querySelectorAll('[data-se-img-node].is-selected');
    Array.prototype.forEach.call(all, (el) => {
      if (el !== activeDomEl) el.classList.remove('is-selected');
    });
    if (activeDomEl) activeDomEl.classList.add('is-selected');
  }

  function closeImageSubMenus() {
    imgSubMenuOpen = null;
    imgSizeMenu.classList.add('hidden');
    imgAlignMenu.classList.add('hidden');
    imgStyleMenu.classList.add('hidden');
    Array.prototype.forEach.call(imageBar.querySelectorAll('[data-se-img-trigger]'), (btn) => {
      btn.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
    });
  }

  function hideImageControls() {
    closeImageSubMenus();
    imageBar.classList.add('hidden');
    syncSelectedImageHighlight(null);
    if (applyImageToAll) {
      applyImageToAll = false;
      syncApplyImageToAllUI();
    }
  }

  function updateSelectedImageAttrs(patch, targetPos, optsUpdate) {
    const allowBatch = !optsUpdate || optsUpdate.allowBatch !== false;
    const ctx = typeof targetPos === 'number'
      ? { pos: targetPos, node: tiptap.state.doc.nodeAt(targetPos) }
      : findSelectedImageContext();
    if (!ctx || !ctx.node || ctx.node.type.name !== 'image') return false;
    const batchMode = allowBatch && applyImageToAll;
    let updatedCount = 0;
    tiptap.chain().command((c) => {
      if (batchMode) {
        c.tr.doc.descendants((node, pos) => {
          if (node.type && node.type.name === 'image') {
            const perNodePatch = Object.assign({}, patch);
            if (pos !== ctx.pos) {
              delete perNodePatch.src;
              delete perNodePatch.originalSrc;
              delete perNodePatch.href;
            }
            c.tr.setNodeMarkup(pos, undefined, Object.assign({}, node.attrs, perNodePatch));
            updatedCount += 1;
          }
        });
      } else {
        const nextAttrs = Object.assign({}, ctx.node.attrs, patch);
        c.tr.setNodeMarkup(ctx.pos, undefined, nextAttrs);
        updatedCount = 1;
      }
      if (TiptapVendor.NodeSelection) {
        try {
          c.tr.setSelection(TiptapVendor.NodeSelection.create(c.tr.doc, ctx.pos));
        } catch {}
      }
      return true;
    }).run();
    if (batchMode && updatedCount > 1 && (!optsUpdate || !optsUpdate.silentBatchNotice)) {
      notify('已同步调整本文全部 ' + updatedCount + ' 张图片');
    }
    updateContextualBars();
    return true;
  }

  function syncImageBarStates(imgCtx) {
    if (!imgCtx || !imgCtx.node) return;
    const attrs = imgCtx.node.attrs || {};
    const rot = normalizeImgRotateVal(attrs.rotate);
    const width = normalizeImgWidthVal(attrs.width);
    const align = normalizeImgAlignVal(attrs.align) || 'center';
    const imgStyle = normalizeImgStyleVal(attrs.imgStyle) || 'none';
    const href = normalizeImgHrefVal(attrs.href);

    const rotBtn = imageBar.querySelector('[data-se-img-act="rotate"]');
    if (rotBtn) {
      rotBtn.classList.toggle('is-active', rot !== 0);
      rotBtn.setAttribute('aria-pressed', rot !== 0 ? 'true' : 'false');
      rotBtn.setAttribute('title', rot ? ('旋转 90°（当前 ' + rot + '°）') : '旋转 90°');
    }

    const linkBtn = imageBar.querySelector('[data-se-img-act="link"]');
    if (linkBtn) {
      linkBtn.classList.toggle('is-active', !!href);
      linkBtn.setAttribute('aria-pressed', href ? 'true' : 'false');
      linkBtn.setAttribute('title', href ? ('编辑图片超链接：' + href) : '添加图片超链接');
    }

    const sizeLabel = imageBar.querySelector('.se-img-size-label');
    const sizeTrigger = imageBar.querySelector('[data-se-img-trigger="size"]');
    const widthPct = parseImgWidthPctVal(width);
    if (sizeLabel) {
      sizeLabel.textContent = width ? (widthPct ? (widthPct + '%') : (width + 'px')) : '尺寸';
    }
    if (sizeTrigger) sizeTrigger.classList.toggle('is-active', !!width);

    Array.prototype.forEach.call(imgSizeMenu.querySelectorAll('[data-se-img-size]'), (chip) => {
      const active = chip.getAttribute('data-se-img-size') === width;
      chip.classList.toggle('is-active', active);
    });
    const sizeSlider = imgSizeMenu.querySelector('[data-se-img-slider]');
    const sizeValEl = imgSizeMenu.querySelector('[data-se-img-size-val]');
    let sliderPct = 100;
    if (widthPct) {
      sliderPct = parseInt(widthPct, 10);
    } else if (width) {
      const containerW = (wysiwygMount && wysiwygMount.getBoundingClientRect().width) || 680;
      sliderPct = Math.max(1, Math.min(100, Math.round((parseInt(width, 10) / Math.max(100, containerW)) * 100)));
    }
    if (sizeSlider && document.activeElement !== sizeSlider) {
      sizeSlider.value = String(sliderPct);
    }
    if (sizeValEl) {
      sizeValEl.textContent = (sizeSlider && document.activeElement === sizeSlider ? sizeSlider.value : sliderPct) + '%';
    }

    const alignIconEl = imageBar.querySelector('.se-img-align-icon');
    if (alignIconEl) {
      const iconKey = align === 'left' ? 'alignLeft' : (align === 'right' ? 'alignRight' : 'alignCenter');
      alignIconEl.innerHTML = SE_ICONS[iconKey];
    }
    Array.prototype.forEach.call(imgAlignMenu.querySelectorAll('[data-se-img-align]'), (btn) => {
      const active = btn.getAttribute('data-se-img-align') === align;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });

    const styleTrigger = imageBar.querySelector('[data-se-img-trigger="style"]');
    const styleLabel = imageBar.querySelector('.se-img-style-label');
    const matchedStyle = IMAGE_STYLE_OPTIONS.find((s) => s.value === imgStyle) || IMAGE_STYLE_OPTIONS[0];
    if (styleTrigger) styleTrigger.classList.toggle('is-active', imgStyle !== 'none');
    if (styleLabel) styleLabel.textContent = imgStyle === 'none' ? '样式' : matchedStyle.label;
    Array.prototype.forEach.call(imgStyleMenu.querySelectorAll('[data-se-img-style]'), (btn) => {
      const active = btn.getAttribute('data-se-img-style') === imgStyle;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
  }

  function positionImageControls(imgCtx) {
    if (!imgCtx) {
      hideImageControls();
      return;
    }
    syncSelectedImageHighlight(imgCtx.domEl || null);
    imageBar.classList.remove('hidden');
    syncImageBarStates(imgCtx);

    try {
      const hostRect = hostEl.getBoundingClientRect();
      const targetEl = (imgCtx.domEl && imgCtx.domEl.querySelector('.se-img-frame')) || imgCtx.domEl;
      const imgRect = targetEl ? targetEl.getBoundingClientRect() : null;
      if (!hostRect.width || !imgRect || !imgRect.width) {
        imageBar.style.transform = 'translate3d(12px,42px,0)';
        return;
      }
      const barWidth = imageBar.offsetWidth || 340;
      const barHeight = imageBar.offsetHeight || 36;
      const centerX = imgRect.left - hostRect.left + imgRect.width / 2 - barWidth / 2;
      const x = Math.max(8, Math.min(hostRect.width - barWidth - 8, centerX));
      const y = Math.max(40, imgRect.top - hostRect.top - barHeight - 8);
      imageBar.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    } catch {
      imageBar.style.transform = 'translate3d(12px,42px,0)';
    }
  }

  function openImageSubMenu(kind) {
    const imgCtx = findSelectedImageContext();
    if (!imgCtx) return;
    if (imgSubMenuOpen === kind) {
      closeImageSubMenus();
      return;
    }
    closeHeadingMenu();
    closeFontSizeMenu();
    closeColorMenu();
    closeAlignMenu();
    closeLineHeightMenu();
    closeMoreMenu();
    closeImageSubMenus();
    syncImageBarStates(imgCtx);

    const menuEl = kind === 'size' ? imgSizeMenu : (kind === 'align' ? imgAlignMenu : imgStyleMenu);
    const triggerEl = imageBar.querySelector('[data-se-img-trigger="' + kind + '"]');
    imgSubMenuOpen = kind;
    menuEl.classList.remove('hidden');
    if (triggerEl) {
      triggerEl.classList.add('is-open');
      triggerEl.setAttribute('aria-expanded', 'true');
    }

    try {
      const hostRect = hostEl.getBoundingClientRect();
      const btnRect = triggerEl ? triggerEl.getBoundingClientRect() : imageBar.getBoundingClientRect();
      const menuW = kind === 'size' ? 244 : (kind === 'align' ? 196 : 196);
      const maxX = hostRect.width > menuW + 16 ? hostRect.width - menuW - 8 : 8;
      const rawX = btnRect.width ? (btnRect.left - hostRect.left) : 12;
      const rawY = btnRect.height ? (btnRect.bottom - hostRect.top + 6) : 82;
      const x = Math.max(8, Math.min(maxX, rawX));
      const y = Math.max(40, rawY);
      menuEl.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    } catch {
      menuEl.style.transform = 'translate3d(12px,82px,0)';
    }
  }

  function openImageLinkModal(imgCtx) {
    const pos = imgCtx.pos;
    const existingHref = normalizeImgHrefVal(imgCtx.node.attrs && imgCtx.node.attrs.href) || '';
    openModal({
      title: existingHref ? '编辑或移除图片超链接' : '添加图片超链接',
      confirmText: existingHref ? '确定' : '添加链接',
      contentHtml:
        '<div class="project-modal-field cme-modal-field">' +
          '<label for="se-img-link-url">' + (existingHref ? '链接地址（留空确认可移除图片链接）' : '链接地址（仅支持 http:// 或 https://）') + '</label>' +
          '<input type="url" id="se-img-link-url" placeholder="https://example.com" value="' + escapeHtml(existingHref || 'https://') + '">' +
        '</div>' +
        '<div class="project-modal-status cme-modal-status" id="se-img-link-status"></div>',
      onConfirm(body) {
        const val = ((body.querySelector('#se-img-link-url') || {}).value || '').trim();
        const st = body.querySelector('#se-img-link-status');
        if (!val && existingHref) {
          updateSelectedImageAttrs({ href: null }, pos, { allowBatch: false });
          return true;
        }
        const safe = normalizeImgHrefVal(val);
        if (!safe) {
          if (st) { st.textContent = '请输入以 http:// 或 https:// 开头的完整网址'; st.className = 'project-modal-status cme-modal-status is-error'; }
          return false;
        }
        updateSelectedImageAttrs({ href: safe }, pos, { allowBatch: false });
        return true;
      },
    });
  }

  function openImageCropModal(imgCtx) {
    const pos = imgCtx.pos;
    const attrs = imgCtx.node.attrs || {};
    const imgSrc = String(attrs.src || '');
    if (!imgSrc) return;

    const cropRect = { x: 10, y: 10, w: 80, h: 80, ratio: 0 };

    openModal({
      title: '裁剪图片',
      wide: true,
      confirmText: '确认裁剪',
      contentHtml:
        '<div class="project-modal-field cme-modal-field"><label>裁剪比例</label>' +
          '<div class="project-modal-chips cme-modal-chips">' +
            '<button type="button" class="project-modal-chip cme-modal-chip" data-crop-ratio="free">自由</button>' +
            '<button type="button" class="project-modal-chip cme-modal-chip" data-crop-ratio="1:1">1:1</button>' +
            '<button type="button" class="project-modal-chip cme-modal-chip" data-crop-ratio="16:9">16:9</button>' +
            '<button type="button" class="project-modal-chip cme-modal-chip" data-crop-ratio="4:3">4:3</button>' +
            '<button type="button" class="project-modal-chip cme-modal-chip" data-crop-ratio="3:2">3:2</button>' +
          '</div>' +
        '</div>' +
        '<div class="cme-crop-stage">' +
          '<div class="cme-crop-wrap">' +
            '<img class="cme-crop-preview" alt="裁剪预览">' +
            '<div class="cme-crop-box" data-crop-drag="move">' +
              '<span class="cme-crop-corner is-nw" data-crop-drag="nw"></span>' +
              '<span class="cme-crop-corner is-ne" data-crop-drag="ne"></span>' +
              '<span class="cme-crop-corner is-sw" data-crop-drag="sw"></span>' +
              '<span class="cme-crop-corner is-se" data-crop-drag="se"></span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="cme-crop-grid">' +
          '<div class="project-modal-field cme-modal-field"><label for="se-crop-x">左偏移 (%)</label><input type="number" id="se-crop-x" min="0" max="95" value="10"></div>' +
          '<div class="project-modal-field cme-modal-field"><label for="se-crop-y">上偏移 (%)</label><input type="number" id="se-crop-y" min="0" max="95" value="10"></div>' +
          '<div class="project-modal-field cme-modal-field"><label for="se-crop-w">宽度 (%)</label><input type="number" id="se-crop-w" min="5" max="100" value="80"></div>' +
          '<div class="project-modal-field cme-modal-field"><label for="se-crop-h">高度 (%)</label><input type="number" id="se-crop-h" min="5" max="100" value="80"></div>' +
        '</div>' +
        '<div class="project-modal-status cme-modal-status" id="se-crop-status"></div>',
      buildContent(body) {
        const previewImg = body.querySelector('.cme-crop-preview');
        const wrap = body.querySelector('.cme-crop-wrap');
        const box = body.querySelector('.cme-crop-box');
        const xIn = body.querySelector('#se-crop-x');
        const yIn = body.querySelector('#se-crop-y');
        const wIn = body.querySelector('#se-crop-w');
        const hIn = body.querySelector('#se-crop-h');

        if (previewImg) {
          if (/^https?:\/\//i.test(imgSrc)) previewImg.crossOrigin = 'anonymous';
          previewImg.src = imgSrc;
        }

        function clampRect() {
          cropRect.w = Math.max(5, Math.min(100, Math.round(cropRect.w)));
          cropRect.h = Math.max(5, Math.min(100, Math.round(cropRect.h)));
          cropRect.x = Math.max(0, Math.min(100 - cropRect.w, Math.round(cropRect.x)));
          cropRect.y = Math.max(0, Math.min(100 - cropRect.h, Math.round(cropRect.y)));
        }

        function syncBoxUI() {
          clampRect();
          if (box) {
            box.style.left = cropRect.x + '%';
            box.style.top = cropRect.y + '%';
            box.style.width = cropRect.w + '%';
            box.style.height = cropRect.h + '%';
          }
          if (xIn) xIn.value = String(cropRect.x);
          if (yIn) yIn.value = String(cropRect.y);
          if (wIn) wIn.value = String(cropRect.w);
          if (hIn) hIn.value = String(cropRect.h);
        }

        syncBoxUI();

        body.addEventListener('click', (e) => {
          const chip = e.target.closest('[data-crop-ratio]');
          if (!chip) return;
          const rStr = chip.getAttribute('data-crop-ratio');
          if (rStr === 'free') {
            cropRect.ratio = 0;
            cropRect.x = 10; cropRect.y = 10; cropRect.w = 80; cropRect.h = 80;
            syncBoxUI();
            return;
          }
          const parts = rStr.split(':');
          const targetRatio = (parseFloat(parts[0]) || 1) / (parseFloat(parts[1]) || 1);
          cropRect.ratio = targetRatio;
          const nw = (previewImg && previewImg.naturalWidth) || 16;
          const nh = (previewImg && previewImg.naturalHeight) || 9;
          const imgRatio = nw / nh;
          // 在图片百分比坐标系中按目标宽高比居中适配
          if (imgRatio >= targetRatio) {
            cropRect.h = 80;
            cropRect.w = Math.min(100, Math.round(80 * (targetRatio / imgRatio)));
          } else {
            cropRect.w = 80;
            cropRect.h = Math.min(100, Math.round(80 * (imgRatio / targetRatio)));
          }
          cropRect.x = Math.round((100 - cropRect.w) / 2);
          cropRect.y = Math.round((100 - cropRect.h) / 2);
          syncBoxUI();
        });

        [xIn, yIn, wIn, hIn].forEach((inp) => {
          if (!inp) return;
          inp.addEventListener('input', () => {
            cropRect.x = parseFloat(xIn.value) || 0;
            cropRect.y = parseFloat(yIn.value) || 0;
            cropRect.w = parseFloat(wIn.value) || 5;
            cropRect.h = parseFloat(hIn.value) || 5;
            syncBoxUI();
          });
        });

        if (box && wrap) {
          box.addEventListener('mousedown', (ev) => {
            const handleEl = ev.target.closest('[data-crop-drag]');
            if (!handleEl) return;
            ev.preventDefault();
            const modeDrag = handleEl.getAttribute('data-crop-drag');
            const rect = wrap.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            const startX = ev.clientX;
            const startY = ev.clientY;
            const snap = Object.assign({}, cropRect);

            function onMove(mv) {
              const dxPct = ((mv.clientX - startX) / rect.width) * 100;
              const dyPct = ((mv.clientY - startY) / rect.height) * 100;
              if (modeDrag === 'move') {
                cropRect.x = snap.x + dxPct;
                cropRect.y = snap.y + dyPct;
              } else {
                if (modeDrag.indexOf('e') >= 0) cropRect.w = snap.w + dxPct;
                if (modeDrag.indexOf('s') >= 0) cropRect.h = snap.h + dyPct;
                if (modeDrag.indexOf('w') >= 0) {
                  const nx = Math.max(0, Math.min(snap.x + snap.w - 5, snap.x + dxPct));
                  cropRect.w = snap.w + (snap.x - nx);
                  cropRect.x = nx;
                }
                if (modeDrag.indexOf('n') >= 0) {
                  const ny = Math.max(0, Math.min(snap.y + snap.h - 5, snap.y + dyPct));
                  cropRect.h = snap.h + (snap.y - ny);
                  cropRect.y = ny;
                }
              }
              syncBoxUI();
            }

            function onUp() {
              document.removeEventListener('mousemove', onMove);
              document.removeEventListener('mouseup', onUp);
            }

            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
          });
        }
      },
      async onConfirm(body) {
        const statusEl = body.querySelector('#se-crop-status');
        const previewImg = body.querySelector('.cme-crop-preview');
        const xVal = Math.max(0, Math.min(95, parseFloat((body.querySelector('#se-crop-x') || {}).value) || 0));
        const yVal = Math.max(0, Math.min(95, parseFloat((body.querySelector('#se-crop-y') || {}).value) || 0));
        const wVal = Math.max(5, Math.min(100 - xVal, parseFloat((body.querySelector('#se-crop-w') || {}).value) || 100));
        const hVal = Math.max(5, Math.min(100 - yVal, parseFloat((body.querySelector('#se-crop-h') || {}).value) || 100));

        const nw = (previewImg && (previewImg.naturalWidth || previewImg.width)) || 0;
        const nh = (previewImg && (previewImg.naturalHeight || previewImg.height)) || 0;
        if (!nw || !nh) {
          if (statusEl) { statusEl.textContent = '图片尚未加载完成，无法执行像素裁剪'; statusEl.className = 'project-modal-status cme-modal-status is-error'; }
          return false;
        }

        const sx = Math.round((xVal / 100) * nw);
        const sy = Math.round((yVal / 100) * nh);
        const sw = Math.max(1, Math.round((wVal / 100) * nw));
        const sh = Math.max(1, Math.round((hVal / 100) * nh));

        try {
          const canvas = document.createElement('canvas');
          canvas.width = sw;
          canvas.height = sh;
          const ctx2d = canvas.getContext('2d');
          if (!ctx2d) throw new Error('Canvas 不可用');
          ctx2d.drawImage(previewImg, sx, sy, sw, sh, 0, 0, sw, sh);

          let nextSrc = '';
          if (typeof opts.onUploadImage === 'function' && typeof canvas.toBlob === 'function') {
            const blob = await new Promise((resolve) => {
              try {
                canvas.toBlob((b) => resolve(b), 'image/webp', 0.88);
              } catch {
                resolve(null);
              }
            });
            if (blob) {
              const name = ((attrs.alt || 'cropped').replace(/[^\w\u4e00-\u9fff-]+/g, '') || 'cropped') + '.webp';
              let fileObj = blob;
              try { fileObj = new File([blob], name, { type: blob.type || 'image/webp' }); } catch { blob.name = name; }
              if (statusEl) { statusEl.textContent = '正在上传裁剪后的图片…'; statusEl.className = 'project-modal-status cme-modal-status'; }
              const uploaded = await opts.onUploadImage(fileObj);
              if (uploaded && uploaded.url) nextSrc = uploaded.url;
            }
          }
          if (!nextSrc) {
            nextSrc = canvas.toDataURL('image/webp', 0.88);
            if (!nextSrc || !nextSrc.startsWith('data:image/')) {
              nextSrc = canvas.toDataURL('image/png');
            }
          }
          if (!nextSrc) throw new Error('裁剪结果生成失败');

          updateSelectedImageAttrs({
            src: nextSrc,
            originalSrc: attrs.originalSrc || imgSrc,
            width: null,
          }, pos, { allowBatch: false });
          return true;
        } catch {
          if (statusEl) {
            statusEl.textContent = '跨域图片受浏览器安全限制无法像素裁剪，请先转存为站内图片后再裁剪';
            statusEl.className = 'project-modal-status cme-modal-status is-error';
          }
          return false;
        }
      },
    });
  }

  function runImageAction(act) {
    const imgCtx = findSelectedImageContext();
    if (!imgCtx) return;
    const attrs = imgCtx.node.attrs || {};
    if (act === 'rotate') {
      closeImageSubMenus();
      const nextRot = (normalizeImgRotateVal(attrs.rotate) + 90) % 360;
      updateSelectedImageAttrs({ rotate: nextRot }, imgCtx.pos);
    } else if (act === 'crop') {
      closeImageSubMenus();
      openImageCropModal(imgCtx);
    } else if (act === 'link') {
      closeImageSubMenus();
      openImageLinkModal(imgCtx);
    } else if (act === 'reset') {
      closeImageSubMenus();
      const patch = {
        width: null,
        rotate: 0,
        align: null,
        imgStyle: null,
        href: null,
      };
      if (attrs.originalSrc) {
        patch.src = attrs.originalSrc;
        patch.originalSrc = null;
      }
      updateSelectedImageAttrs(patch, imgCtx.pos);
    }
  }

  imageBar.addEventListener('mousedown', (e) => {
    const triggerBtn = e.target.closest('[data-se-img-trigger]');
    if (triggerBtn) {
      e.preventDefault();
      e.stopPropagation();
      openImageSubMenu(triggerBtn.getAttribute('data-se-img-trigger'));
      return;
    }
    const actBtn = e.target.closest('[data-se-img-act]');
    if (!actBtn) return;
    e.preventDefault();
    e.stopPropagation();
    runImageAction(actBtn.getAttribute('data-se-img-act'));
  });

  imageBar.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  [imgSizeMenu, imgAlignMenu, imgStyleMenu].forEach((menuEl) => {
    const cb = menuEl.querySelector('[data-se-img-apply-all]');
    if (!cb) return;
    const toggleLabel = cb.closest('.se-img-all-toggle');
    if (toggleLabel) {
      toggleLabel.addEventListener('mousedown', (ev) => {
        ev.stopPropagation();
      });
    }
    cb.addEventListener('change', () => {
      applyImageToAll = !!cb.checked;
      syncApplyImageToAllUI();
    });
  });

  imgSizeMenu.addEventListener('mousedown', (e) => {
    if (e.target.closest('.se-img-all-toggle')) {
      e.stopPropagation();
      return;
    }
    const chip = e.target.closest('[data-se-img-size]');
    if (chip) {
      e.preventDefault();
      e.stopPropagation();
      const val = chip.getAttribute('data-se-img-size');
      closeImageSubMenus();
      updateSelectedImageAttrs({ width: val === 'auto' ? null : normalizeImgWidthVal(val) });
      return;
    }
    // 滑块区域仅阻止冒泡避免关闭浮层，保留原生 range 拖拽能力
    if (e.target.closest('[data-se-img-slider]')) {
      e.stopPropagation();
    }
  });

  const imgSizeSliderEl = imgSizeMenu.querySelector('[data-se-img-slider]');
  if (imgSizeSliderEl) {
    const applySliderValue = (isCommit) => {
      const raw = parseInt(imgSizeSliderEl.value, 10);
      const displayPct = Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 100;
      const effectivePct = Math.max(1, displayPct);
      const valEl = imgSizeMenu.querySelector('[data-se-img-size-val]');
      if (valEl) valEl.textContent = displayPct + '%';
      updateSelectedImageAttrs({ width: effectivePct + '%' }, undefined, { silentBatchNotice: !isCommit });
    };
    imgSizeSliderEl.addEventListener('input', () => applySliderValue(false));
    imgSizeSliderEl.addEventListener('change', () => applySliderValue(true));
  }

  imgAlignMenu.addEventListener('mousedown', (e) => {
    if (e.target.closest('.se-img-all-toggle')) {
      e.stopPropagation();
      return;
    }
    const btn = e.target.closest('[data-se-img-align]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const nextAlign = normalizeImgAlignVal(btn.getAttribute('data-se-img-align'));
    closeImageSubMenus();
    updateSelectedImageAttrs({ align: nextAlign });
  });

  imgStyleMenu.addEventListener('mousedown', (e) => {
    if (e.target.closest('.se-img-all-toggle')) {
      e.stopPropagation();
      return;
    }
    const btn = e.target.closest('[data-se-img-style]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const raw = btn.getAttribute('data-se-img-style');
    closeImageSubMenus();
    updateSelectedImageAttrs({ imgStyle: raw === 'none' ? null : normalizeImgStyleVal(raw) });
  });

  function handleWindowResize() {
    if (destroyed) return;
    if (mode === 'wysiwyg' && tiptap.isActive('table')) {
      positionTableControls();
    }
    const imgCtx = findSelectedImageContext();
    if (mode === 'wysiwyg' && imgCtx) {
      positionImageControls(imgCtx);
    }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', handleWindowResize);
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
    const existingHref = mode === 'wysiwyg' && tiptap.isActive('link')
      ? String((tiptap.getAttributes('link') || {}).href || '')
      : '';
    const applyHref = (href) => {
      const clean = String(href || '').trim();
      if (!clean) {
        if (mode === 'wysiwyg' && existingHref) {
          tiptap.chain().focus().extendMarkRange('link').unsetLink().run();
          return true;
        }
        return false;
      }
      if (!/^https?:\/\//i.test(clean)) return false;
      if (mode === 'wysiwyg') {
        tiptap.chain().focus().extendMarkRange('link').setLink({ href: clean, target: '_blank', rel: 'noopener noreferrer' }).run();
      } else {
        insertTextInTextarea('[链接文字](' + clean + ')');
      }
      return true;
    };
    openModal({
      title: existingHref ? '编辑或移除超链接' : '插入超链接',
      confirmText: existingHref ? '确定' : '插入链接',
      contentHtml:
        '<div class="project-modal-field cme-modal-field">' +
          '<label for="se-link-url">' + (existingHref ? '链接地址（留空确认可移除当前链接）' : '链接地址（仅支持 http:// 或 https://）') + '</label>' +
          '<input type="url" id="se-link-url" placeholder="https://example.com" value="' + escapeHtml(existingHref || 'https://') + '">' +
        '</div>' +
        '<div class="project-modal-status cme-modal-status" id="se-link-status"></div>',
      onConfirm(body) {
        const val = ((body.querySelector('#se-link-url') || {}).value || '').trim();
        const st = body.querySelector('#se-link-status');
        if (!val && existingHref) return applyHref('');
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
          '<div class="project-modal-help-item cme-modal-help-item"><span>切换正文 / 标题 1–6</span><code>Alt+Ctrl+0~6</code></div>' +
          '<div class="project-modal-help-item cme-modal-help-item"><span>唤出斜杠指令菜单</span><code>/</code></div>' +
          '<div class="project-modal-help-item cme-modal-help-item"><span>加粗 / 斜体</span><code>**文字**</code> / <code>*文字*</code></div>' +
          '<div class="project-modal-help-item cme-modal-help-item"><span>荧光高亮</span><code>==重点==</code></div>' +
          '<div class="project-modal-help-item cme-modal-help-item"><span>行内 / 块级公式</span><code>$x$</code> / <code>$$...$$</code></div>' +
          '<div class="project-modal-help-item cme-modal-help-item"><span>脚注引用</span><code>[^1]</code></div>' +
          '<div class="project-modal-help-item cme-modal-help-item"><span>第三方视频流</span><code>@[video](链接)</code></div>' +
          '<div class="project-modal-help-item cme-modal-help-item"><span>分割线</span><code>---</code></div>' +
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

  function syncModeButtonsUI() {
    const modeBtns = hostEl.querySelectorAll('[data-se-mode]');
    Array.prototype.forEach.call(modeBtns, (btn) => {
      const active = btn.getAttribute('data-se-mode') === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
  }

  function exportMarkdownFile() {
    const md = getValue();
    if (typeof opts.onExportMarkdown === 'function') {
      opts.onExportMarkdown(md);
      return;
    }
    if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = String(opts.exportFileName || 'document.md');
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); }, 1000);
  }

  function printCurrentMarkdown() {
    const md = getValue();
    if (typeof opts.onPrint === 'function') {
      opts.onPrint(md);
      return;
    }
    printMarkdownArticle({
      title: String(opts.printTitle || '文档'),
      markdown: md,
      renderMathML: opts.renderMathML,
      calloutLabels: opts.calloutLabels,
      contentClassName,
    });
  }

  function toggleInlineFormat(markName) {
    if (markName === 'bold' && isSelectionInHeading()) return;
    if (tiptap.view && !tiptap.view.hasFocus()) {
      try { tiptap.view.focus(); } catch {}
    }
    const { state } = tiptap;
    const markType = state.schema.marks[markName];
    if (!markType) return;

    if (state.selection.empty) {
      const baseMarks = state.storedMarks || state.selection.$from.marks();
      const currentlyActive = baseMarks.some((m) => m.type === markType);
      const nextOn = !currentlyActive;
      pendingInlineFormats[markName] = nextOn ? 'on' : 'off';
      if (nextOn) {
        ['bold', 'italic', 'underline', 'strike', 'code'].forEach((other) => {
          if (other === markName) return;
          const otherType = state.schema.marks[other];
          if (otherType && (markType.excludes(otherType) || otherType.excludes(markType))) {
            pendingInlineFormats[other] = undefined;
          }
        });
      }
      const parentType = state.selection.$from.parent && state.selection.$from.parent.type;
      const canApplyHere = !parentType || typeof parentType.allowsMarkType !== 'function' || parentType.allowsMarkType(markType);
      const nextMarks = (nextOn && canApplyHere)
        ? markType.create().addToSet(baseMarks)
        : baseMarks.filter((m) => m.type !== markType);
      tiptap.view.dispatch(state.tr.setStoredMarks(nextMarks).setMeta(PENDING_COLOR_META, true));
      syncActiveMarksUI();
      return;
    }

    pendingInlineFormats[markName] = undefined;
    const ch = tiptap.chain();
    if (markName === 'bold') ch.toggleBold().run();
    else if (markName === 'italic') ch.toggleItalic().run();
    else if (markName === 'underline') ch.toggleUnderline().run();
    else if (markName === 'strike') ch.toggleStrike().run();
    else if (markName === 'code') ch.toggleCode().run();
    syncActiveMarksUI();
  }

  function execCommand(cmd) {
    if (cmd === 'paragraph') { applyHeadingLevel(0); return; }
    if (/^h[1-6]$/.test(cmd)) { applyHeadingLevel(parseInt(cmd.slice(1), 10)); return; }
    if (cmd === 'textColor') { applyColor('text', activeTextColor ? null : lastPickedTextColor, false); return; }
    if (cmd === 'highlight') { applyColor('highlight', activeHighlightColor ? null : lastPickedHighlightColor, false); return; }
    if (cmd === 'exportMd') { exportMarkdownFile(); return; }
    if (cmd === 'printPdf') { printCurrentMarkdown(); return; }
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

    if (cmd === 'bold' && isSelectionInHeading()) return;

    if (mode !== 'wysiwyg') {
      const snippets = {
        bold: '**加粗文字**', italic: '*斜体文字*', underline: '<u>下划线文字</u>', strike: '~~删除线~~',
        highlight: '==高亮重点==', inlineCode: '`代码`',
        bullet: '\n- 列表项', ordered: '\n1. 列表项', task: '\n- [ ] 待办事项',
        quote: '\n> 引用内容',
        callout: '\n> [!TIP]\n> ' + labels.calloutTipDefaultText.replace(/[：:]\s*$/, '') + '\n',
        'callout-tip': '\n> [!TIP]\n> ' + labels.calloutTipDefaultText.replace(/[：:]\s*$/, '') + '\n',
        'callout-warning': '\n> [!WARNING]\n> ' + labels.calloutWarningDefaultText.replace(/[：:]\s*$/, '') + '\n',
        math: '\n$$\n' + labels.defaultMathLatex + '\n$$\n',
        code: '\n```\n代码内容\n```\n',
        hr: '\n\n---\n\n',
        link: '[链接文字](https://)',
      };
      if (snippets[cmd]) insertTextInTextarea(snippets[cmd]);
      return;
    }

    if (cmd === 'bold') { toggleInlineFormat('bold'); return; }
    if (cmd === 'italic') { toggleInlineFormat('italic'); return; }
    if (cmd === 'underline') { toggleInlineFormat('underline'); return; }
    if (cmd === 'strike') { toggleInlineFormat('strike'); return; }
    if (cmd === 'inlineCode') { toggleInlineFormat('code'); return; }
    if (cmd === 'alignLeft') { applyTextAlign('left'); return; }
    if (cmd === 'alignCenter') { applyTextAlign('center'); return; }
    if (cmd === 'alignRight') { applyTextAlign('right'); return; }

    const ch = tiptap.chain().focus();
    switch (cmd) {
      case 'undo': ch.undo().run(); break;
      case 'redo': ch.redo().run(); break;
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
      const colorTrigger = e.target.closest('[data-se-color-trigger]');
      if (colorTrigger) {
        e.preventDefault();
        toggleColorMenu(colorTrigger.getAttribute('data-se-color-trigger'), colorTrigger.closest('[data-se-color-split]'));
        return;
      }
      const modeBtn = e.target.closest('[data-se-mode]');
      if (modeBtn) {
        e.preventDefault();
        setMode(modeBtn.getAttribute('data-se-mode'));
        return;
      }
      const btn = e.target.closest('[data-se-cmd]');
      if (!btn || btn.disabled) return;
      e.preventDefault();
      execCommand(btn.getAttribute('data-se-cmd'));
    });
  }
  bindToolbarClicks(toolbar);
  bindToolbarClicks(bubbleMenu);
  bindToolbarClicks(mobileBar);

  function selectTableBoundaryCell(edge) {
    const $from = tiptap.state.selection.$from;
    for (let d = $from.depth; d >= 0; d -= 1) {
      if ($from.node(d).type.name === 'table') {
        const tbl = $from.node(d);
        const tblPos = $from.before(d);
        if (edge === 'lastRow') {
          let rowPos = tblPos + 1;
          for (let r = 0; r < tbl.childCount - 1; r += 1) {
            rowPos += tbl.child(r).nodeSize;
          }
          // tableRow (+1) -> tableCell/tableHeader (+1) -> paragraph (+1)
          tiptap.commands.setTextSelection(rowPos + 3);
          return true;
        }
        if (edge === 'lastCol') {
          const firstRow = tbl.firstChild;
          if (!firstRow) return false;
          let cPos = tblPos + 2;
          for (let c = 0; c < firstRow.childCount - 1; c += 1) {
            cPos += firstRow.child(c).nodeSize;
          }
          // tableHeader/tableCell (+1) -> paragraph (+1)
          tiptap.commands.setTextSelection(cPos + 2);
          return true;
        }
      }
    }
    return false;
  }

  function runTableAction(act) {
    if (!act || mode !== 'wysiwyg') return;
    if (tiptap.view && !tiptap.view.hasFocus()) {
      try { tiptap.view.focus(); } catch {}
    }
    const ch = tiptap.chain();
    if (act === 'addRowBefore') ch.addRowBefore().run();
    else if (act === 'addRowAfter') ch.addRowAfter().run();
    else if (act === 'deleteRow') ch.deleteRow().run();
    else if (act === 'addColBefore') ch.addColumnBefore().run();
    else if (act === 'addColAfter') ch.addColumnAfter().run();
    else if (act === 'deleteCol') ch.deleteColumn().run();
    else if (act === 'colAlignLeft') ch.setTableColumnAlign('left').run();
    else if (act === 'colAlignCenter') ch.setTableColumnAlign('center').run();
    else if (act === 'colAlignRight') ch.setTableColumnAlign('right').run();
    else if (act === 'toggleHeaderRow') ch.toggleHeaderRow().run();
    else if (act === 'mergeOrSplit') ch.mergeOrSplit().run();
    else if (act === 'autoWidthTable') {
      const activeTbl = findActiveTableElement();
      if (activeTbl && typeof activeTbl.__seAutoWidthReflow === 'function') {
        activeTbl.__seAutoWidthReflow(true);
      }
    }
    else if (act === 'deleteTable') ch.deleteTable().run();
    else if (act === 'appendRowEnd') {
      selectTableBoundaryCell('lastRow');
      tiptap.chain().addRowAfter().run();
    } else if (act === 'appendColEnd') {
      selectTableBoundaryCell('lastCol');
      tiptap.chain().addColumnAfter().run();
    }
    updateContextualBars();
  }

  function bindTableActionClicks(el) {
    el.addEventListener('mousedown', (e) => {
      const btn = e.target.closest('[data-se-tbl]');
      if (!btn || btn.disabled) return;
      e.preventDefault();
      e.stopPropagation();
      runTableAction(btn.getAttribute('data-se-tbl'));
    });
  }
  bindTableActionClicks(tableBar);
  bindTableActionClicks(tableAddColBtn);
  bindTableActionClicks(tableAddRowBtn);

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
    syncHeadingTriggerUI();
    syncFontSizeTriggerUI();
    syncAlignTriggerUI();
    syncLineHeightTriggerUI();
    syncActiveMarksUI();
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
    closeHeadingMenu();
    closeFontSizeMenu();
    closeColorMenu();
    closeAlignMenu();
    closeLineHeightMenu();
    closeMoreMenu();
    closeSlashMenu();
    hideTableControls();
    hideImageControls();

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
            onResolveVideoPoster: opts.onResolveVideoPoster,
          });
        }
      }
    } finally {
      suppressChange = false;
    }
    syncModeButtonsUI();
    syncHeadingTriggerUI();
    syncFontSizeTriggerUI();
    syncAlignTriggerUI();
    syncLineHeightTriggerUI();
    syncActiveMarksUI();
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
    closeHeadingMenu();
    closeFontSizeMenu();
    closeColorMenu();
    closeAlignMenu();
    closeLineHeightMenu();
    closeMoreMenu();
    hideTableControls();
    hideImageControls();
    document.removeEventListener('mousedown', handleDocMouseDown);
    document.removeEventListener('keydown', handleDocKeyDown);
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', handleWindowResize);
    }
    if (typeof window !== 'undefined' && window.visualViewport && typeof window.visualViewport.removeEventListener === 'function') {
      window.visualViewport.removeEventListener('resize', syncMobileViewportBar);
      window.visualViewport.removeEventListener('scroll', syncMobileViewportBar);
    }
    try { tiptap.destroy(); } catch {}
    hostEl.innerHTML = '';
  }

  if (typeof opts.value === 'string' && opts.value.length > 0) {
    setValue(opts.value);
  } else {
    syncHeadingTriggerUI();
    syncFontSizeTriggerUI();
    syncAlignTriggerUI();
    syncLineHeightTriggerUI();
    syncActiveMarksUI();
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
  HEADING_OPTIONS,
  FONT_SIZE_OPTIONS,
  ALIGN_OPTIONS,
  LINE_HEIGHT_OPTIONS,
  IMAGE_SIZE_PRESETS,
  IMAGE_STYLE_OPTIONS,
  SLASH_COMMANDS,
  DEFAULT_EDITOR_LABELS,
  SE_ICONS,
  defaultOpenModal,
  defaultPrompt,
  defaultNotify,
};

export default CunzaiMarkdownEditor;
