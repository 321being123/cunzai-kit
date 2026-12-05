// 浏览器 IIFE 阅读端单文件入口（含 marked + DOMPurify + MdMedia + 安全渲染器，零编辑器体积）
import {
  renderMarkdownSafe,
  sanitizedMarkdown,
  normalizeInlineEmphasis,
  enhanceArticleTables,
  enhanceCodeBlocks,
  buildMarkdownOutline,
  printMarkdownArticle,
  openMarkdownLightbox,
  mountMarkdownVideoIframe,
  configureMarkdownReader,
  DEFAULT_CALLOUT_LABELS,
  CunzaiMarkdownReader,
} from '../reader/index.js';
import { MdMedia } from '../core/media.js';

if (typeof window !== 'undefined') {
  window.CunzaiMarkdownReader = CunzaiMarkdownReader;
  window.MdMedia = MdMedia;
  window.renderMarkdownSafe = renderMarkdownSafe;
  window.sanitizedMarkdown = sanitizedMarkdown;
  window.normalizeInlineEmphasis = normalizeInlineEmphasis;
  window.enhanceArticleTables = enhanceArticleTables;
  window.enhanceCodeBlocks = enhanceCodeBlocks;
  window.buildMarkdownOutline = buildMarkdownOutline;
  window.printMarkdownArticle = printMarkdownArticle;
  window.openMarkdownLightbox = openMarkdownLightbox;
  window.mountMarkdownVideoIframe = mountMarkdownVideoIframe;
  window.configureMarkdownReader = configureMarkdownReader;
  window.DEFAULT_CALLOUT_LABELS = DEFAULT_CALLOUT_LABELS;
}
