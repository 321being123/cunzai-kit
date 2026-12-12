// 统一 Markdown 安全渲染与阅读增强引擎（单次渲染、单一 DOMPurify 防线、零内联 style/onclick）
import { marked } from 'marked';
import createDOMPurify from 'dompurify';
import { MdMedia } from '../core/media.js';
import { normalizeColorId } from '../core/colors.js';
import { layoutNativeHtmlTable } from '../../../table-layout/dist/esm/dom.js';

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getPurifier() {
  if (createDOMPurify && typeof createDOMPurify.sanitize === 'function') {
    return createDOMPurify;
  }
  if (typeof createDOMPurify === 'function' && typeof window !== 'undefined') {
    return createDOMPurify(window);
  }
  if (typeof globalThis !== 'undefined' && globalThis.DOMPurify && typeof globalThis.DOMPurify.sanitize === 'function') {
    return globalThis.DOMPurify;
  }
  return null;
}

export const DEFAULT_CALLOUT_LABELS = {
  TIP: { cls: 'is-tip', label: '💡 提示' },
  NOTE: { cls: 'is-note', label: '📌 说明' },
  IMPORTANT: { cls: 'is-tip', label: '📌 重要' },
  WARNING: { cls: 'is-warning', label: '⚠️ 注意' },
  CAUTION: { cls: 'is-caution', label: '🚨 警示' },
};

const readerConfig = {
  calloutLabels: { ...DEFAULT_CALLOUT_LABELS },
  renderMathML: null,
  resolveVideoPoster: null,
};

function mergeCalloutLabels(override) {
  if (!override || typeof override !== 'object') return readerConfig.calloutLabels;
  const merged = { ...readerConfig.calloutLabels };
  for (const key of Object.keys(override)) {
    const up = key.toUpperCase();
    const val = override[key];
    if (typeof val === 'string') {
      merged[up] = { cls: (merged[up] && merged[up].cls) || 'is-tip', label: val };
    } else if (val && typeof val === 'object') {
      merged[up] = {
        cls: val.cls || (merged[up] && merged[up].cls) || 'is-tip',
        label: val.label || (merged[up] && merged[up].label) || up,
      };
    }
  }
  return merged;
}

export function configureMarkdownReader(opts = {}) {
  if (opts.calloutLabels) {
    readerConfig.calloutLabels = mergeCalloutLabels(opts.calloutLabels);
  }
  if (typeof opts.renderMathML === 'function' || opts.renderMathML === null) {
    readerConfig.renderMathML = opts.renderMathML;
  }
  if (typeof opts.onResolveVideoPoster === 'function' || opts.onResolveVideoPoster === null) {
    readerConfig.resolveVideoPoster = opts.onResolveVideoPoster;
  } else if (typeof opts.resolveVideoPoster === 'function' || opts.resolveVideoPoster === null) {
    readerConfig.resolveVideoPoster = opts.resolveVideoPoster;
  }
}

function resolveRenderMathML(customFn) {
  if (typeof customFn === 'function') return customFn;
  if (typeof readerConfig.renderMathML === 'function') return readerConfig.renderMathML;
  if (typeof globalThis !== 'undefined') {
    if (globalThis.CunzaiKatex && typeof globalThis.CunzaiKatex.renderMathML === 'function') {
      return globalThis.CunzaiKatex.renderMathML;
    }
    if (globalThis.SiteKatex && typeof globalThis.SiteKatex.renderMathML === 'function') {
      return globalThis.SiteKatex.renderMathML;
    }
  }
  return null;
}

const WORD_OR_CJK_RE = /[A-Za-z0-9_\u3400-\u9fff\uF900-\uFAFF]/;
const CODE_TOKEN_RE = /\uE000(\d+)\uE001/g;

function isWordOrCjk(ch) {
  return !!ch && WORD_OR_CJK_RE.test(ch);
}

function isPunctOrSymbol(ch) {
  return !!ch && !/\s/.test(ch) && !WORD_OR_CJK_RE.test(ch);
}

function isTableDelimiterLine(line) {
  const t = String(line || '').trim();
  if (!t || t.indexOf('|') < 0) return false;
  const stripped = t.replace(/^\|/, '').replace(/\|$/, '');
  const parts = stripped.split('|');
  if (!parts.length) return false;
  return parts.every((cell) => /^\s*:?-{3,}:?\s*$/.test(cell));
}

function computeGfmTableLineFlags(lines) {
  const flags = new Array(lines.length);
  let fenceChar = '';
  let fenceLen = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fenceMatch) {
      const mark = fenceMatch[1];
      if (!fenceChar) {
        fenceChar = mark[0];
        fenceLen = mark.length;
      } else if (mark[0] === fenceChar && mark.length >= fenceLen && /^\s{0,3}(`{3,}|~{3,})\s*$/.test(line)) {
        fenceChar = '';
        fenceLen = 0;
      }
      continue;
    }
    if (fenceChar) continue;
    if (line.indexOf('|') >= 0 && i + 1 < lines.length && isTableDelimiterLine(lines[i + 1])) {
      flags[i] = true;
      flags[i + 1] = true;
      let j = i + 2;
      while (j < lines.length && lines[j].trim() && lines[j].indexOf('|') >= 0) {
        flags[j] = true;
        j += 1;
      }
      i = j - 1;
    }
  }
  return flags;
}

const ASCII_HR_LINE_RE = /^[ \t]{0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const UNICODE_WS_ONLY_RE = /^[\s\u00A0\u200B\uFEFF]+$/;
const EDGE_WS_RE = /^[\s\u00A0\u200B\uFEFF]+|[\s\u00A0\u200B\uFEFF]+$/g;

function normalizeStarDelim(masked, starLen) {
  const delim = '*'.repeat(starLen);
  const positions = [];
  for (let i = 0; i <= masked.length - starLen; i++) {
    if (masked[i] === '\\') { i += 1; continue; }
    if (masked[i] === '*') {
      let runEnd = i + 1;
      while (runEnd < masked.length && masked[runEnd] === '*') runEnd += 1;
      if (runEnd - i === starLen) positions.push(i);
      i = runEnd - 1;
    }
  }
  if (positions.length < 2) return masked;

  let out = '';
  let cursor = 0;
  for (let p = 0; p + 1 < positions.length; ) {
    const openPos = positions[p];
    const closePos = positions[p + 1];
    const rawInner = masked.slice(openPos + starLen, closePos);
    if (rawInner.indexOf('\n') >= 0) {
      p += 1;
      continue;
    }
    if (starLen === 1) {
      // 单星号斜体严守 CommonMark：开闭星号紧贴空白时（如 a * b * c）不得误改写
      if (!rawInner || /^[\s\u00A0\u200B\uFEFF]/.test(rawInner) || /[\s\u00A0\u200B\uFEFF]$/.test(rawInner)) {
        p += 1;
        continue;
      }
    }
    if (UNICODE_WS_ONLY_RE.test(rawInner)) {
      const before = masked.slice(cursor, openPos);
      const hasLeftText = masked.slice(0, openPos).replace(EDGE_WS_RE, '').length > 0;
      const hasRightText = masked.slice(closePos + starLen).replace(EDGE_WS_RE, '').length > 0;
      out += before + (hasLeftText && hasRightText ? ' ' : '');
      cursor = closePos + starLen;
      p += 2;
      continue;
    }
    const trimmed = rawInner.replace(EDGE_WS_RE, '');
    if (!trimmed) {
      p += 1;
      continue;
    }
    const before = masked.slice(cursor, openPos);
    const prevChar = openPos > 0 ? masked[openPos - 1] : '';
    const nextChar = closePos + starLen < masked.length ? masked[closePos + starLen] : '';
    const firstInner = trimmed[0] || '';
    const lastInner = trimmed[trimmed.length - 1] || '';

    const needLeadingSpace = isWordOrCjk(prevChar) && (firstInner === '\uE000' || isPunctOrSymbol(firstInner));
    const needTrailingSpace = (lastInner === '\uE001' || isPunctOrSymbol(lastInner)) && isWordOrCjk(nextChar);

    out += before + (needLeadingSpace ? ' ' : '') + delim + trimmed + delim + (needTrailingSpace ? ' ' : '');
    cursor = closePos + starLen;
    p += 2;
  }
  out += masked.slice(cursor);
  return out;
}

const LIST_PREFIX_RE = /^([ \t]{0,3}(?:>\s*)*(?:[-*+]\s+|\d{1,9}[.)]\s+))/;

function normalizeEmphasisSegment(seg) {
  if (!seg || seg.indexOf('*') < 0) return seg;
  if (ASCII_HR_LINE_RE.test(seg)) return seg;
  const listM = seg.match(LIST_PREFIX_RE);
  const prefix = listM ? listM[1] : '';
  const body = prefix ? seg.slice(prefix.length) : seg;
  if (!body || body.indexOf('*') < 0) return seg;

  const protectedTokens = [];
  let masked = body.replace(/(`+)([\s\S]*?)\1|\$(?!\s)(?:\\.|[^$\n])+?(?<!\s)\$/g, (m) => {
    const idx = protectedTokens.length;
    protectedTokens.push(m);
    return '\uE000' + idx + '\uE001';
  });

  if (masked.indexOf('***') >= 0) masked = normalizeStarDelim(masked, 3);
  if (masked.indexOf('**') >= 0) masked = normalizeStarDelim(masked, 2);
  if (masked.indexOf('*') >= 0) masked = normalizeStarDelim(masked, 1);

  return prefix + masked.replace(CODE_TOKEN_RE, (_, idx) => protectedTokens[Number(idx)]);
}

// 严格仅对真实 GFM 表格行按 | 切分，普通段落含 |（如 **PE | PB 估值**）保持完整配对；跳过围栏代码块与 $$...$$ 块级公式
export function normalizeInlineEmphasis(md) {
  const src = String(md == null ? '' : md);
  if (src.indexOf('*') < 0) return src;
  const lines = src.split('\n');
  const tableFlags = computeGfmTableLineFlags(lines);
  let fenceChar = '';
  let fenceLen = 0;
  let inMathBlock = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fenceMatch && !inMathBlock) {
      const mark = fenceMatch[1];
      if (!fenceChar) {
        fenceChar = mark[0];
        fenceLen = mark.length;
      } else if (mark[0] === fenceChar && mark.length >= fenceLen && /^\s{0,3}(`{3,}|~{3,})\s*$/.test(line)) {
        fenceChar = '';
        fenceLen = 0;
      }
      continue;
    }
    if (fenceChar) continue;
    if (/^\s{0,3}\$\$/.test(line)) {
      const t = line.trim();
      if (!(t.length >= 4 && t.endsWith('$$'))) {
        inMathBlock = !inMathBlock;
      }
      continue;
    }
    if (inMathBlock || line.indexOf('*') < 0) continue;
    if (tableFlags[i]) {
      lines[i] = line.split('|').map(normalizeEmphasisSegment).join('|');
    } else {
      lines[i] = normalizeEmphasisSegment(line);
    }
  }
  return lines.join('\n');
}

function renderMathHtml(tex, displayMode, customRenderMathML) {
  const fn = resolveRenderMathML(customRenderMathML);
  if (fn) {
    const rendered = fn(tex, !!displayMode);
    if (rendered) {
      return displayMode
        ? '<div class="md-math-block">' + rendered + '</div>'
        : '<span class="md-math-inline">' + rendered + '</span>';
    }
  }
  return displayMode
    ? '<div class="md-math-block"><code class="md-math-fallback">' + escapeHtml(tex) + '</code></div>'
    : '<code class="md-math-fallback">' + escapeHtml(tex) + '</code>';
}

function buildVideoCardHtml(parsedLine) {
  const media = parsedLine.media;
  const title = parsedLine.title || (media.providerLabel + '视频');
  const posterUrl = MdMedia.sanitizePosterUrl(parsedLine.poster || media.defaultPosterUrl || '');
  if (media.kind === 'embed' && media.embedUrl) {
    const metaParts = [media.providerLabel];
    if (media.page > 1) metaParts.push('P' + media.page);
    if (media.startSec > 0) metaParts.push('从 ' + media.startSec + 's 开始');
    const posterHtml = posterUrl
      ? '<img class="md-video-poster" src="' + escapeHtml(posterUrl) + '" alt="' + escapeHtml(title) + '" loading="lazy" referrerpolicy="no-referrer">' +
        '<div class="md-video-scrim" aria-hidden="true"></div>'
      : '';
    return (
      '<div class="md-video-box' + (posterUrl ? ' is-has-poster' : '') + '" data-video-provider="' + escapeHtml(media.provider) + '" data-video-url="' + escapeHtml(media.canonicalUrl) + '" data-video-title="' + escapeHtml(title) + '">' +
        '<div class="md-video-stage">' +
          posterHtml +
          '<div class="md-video-facade">' +
            '<div class="md-video-badge">' + escapeHtml(metaParts.join(' · ')) + '</div>' +
            '<div class="md-video-title">' + escapeHtml(title) + '</div>' +
            '<button type="button" class="md-video-play-btn" data-video-play="1">▶ 点击站内播放</button>' +
          '</div>' +
        '</div>' +
        '<div class="md-video-footer">' +
          '<span class="md-video-footer-title">' + escapeHtml(media.providerLabel + ' · ' + title) + '</span>' +
          '<a class="md-video-origin-link" href="' + escapeHtml(media.watchUrl) + '" target="_blank" rel="noopener noreferrer">无法播放？↗ 前往原站观看</a>' +
        '</div>' +
      '</div>'
    );
  }
  return (
    '<div class="md-media-link-card">' +
      '<div class="md-media-link-meta">' + escapeHtml(media.providerLabel) + '</div>' +
      '<div class="md-media-link-title">' + escapeHtml(title) + '</div>' +
      '<a class="md-media-link-btn" href="' + escapeHtml(media.watchUrl) + '" target="_blank" rel="noopener noreferrer">↗ 前往原站查看</a>' +
    '</div>'
  );
}

function processInlineExtensions(line, stash, customRenderMathML) {
  if (!line || (line.indexOf('$') < 0 && line.indexOf('==') < 0 && line.indexOf('[^') < 0 && line.indexOf('cme-') < 0)) {
    return line;
  }
  const codeHolders = [];
  let s = line.replace(/(`+)([\s\S]*?)\1/g, (m) => {
    const idx = codeHolders.length;
    codeHolders.push(m);
    return '\uE010' + idx + '\uE011';
  });

  // 行内数学公式 $...$
  s = s.replace(/\$(?!\$)(?!\s)((?:\\.|[^$\n])+?)(?<!\s)\$(?!\$)/g, (_, tex) => {
    return stash(renderMathHtml(tex, false, customRenderMathML));
  });

  // 高亮 ==...==
  s = s.replace(/==([^=\n]+?)==/g, (_, inner) => {
    if (UNICODE_WS_ONLY_RE.test(inner)) return '';
    return '<mark class="md-mark">' + inner + '</mark>';
  });

  // 脚注引用 [^id]
  s = s.replace(/\[\^([A-Za-z0-9_-]+)\]/g, (_, id) => {
    const safeId = encodeURIComponent(id);
    return stash('<sup class="md-fn-ref"><a id="fnref-' + safeId + '" href="#fn-' + safeId + '">[' + escapeHtml(id) + ']</a></sup>');
  });

  // 兼容历史旧色名（如 cme-fg-red-600 -> cme-fg-df2a3f），确保历史存量与升级前草稿阅读态同样保色
  s = s.replace(/\bcme-(fg|bg)-([a-z0-9-]+)\b/gi, (m, kind, rawId) => {
    const norm = normalizeColorId(rawId);
    return norm ? ('cme-' + kind.toLowerCase() + '-' + norm) : m;
  });

  return s.replace(/\uE010(\d+)\uE011/g, (_, idx) => codeHolders[Number(idx)]);
}

function preprocessMarkdownExtensions(md, customRenderMathML) {
  const tokens = [];
  function stash(html) {
    const idx = tokens.length;
    tokens.push(html);
    return '@@MDTOKEN_' + idx + '@@';
  }

  const lines = String(md == null ? '' : md).replace(/\r\n?/g, '\n').split('\n');
  const outLines = [];
  const footnoteDefs = Object.create(null);
  const footnoteOrder = [];
  let fenceChar = '';
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceM = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fenceM) {
      const mk = fenceM[1];
      if (!fenceChar) {
        fenceChar = mk[0];
        fenceLen = mk.length;
      } else if (mk[0] === fenceChar && mk.length >= fenceLen && /^\s{0,3}(`{3,}|~{3,})\s*$/.test(line)) {
        fenceChar = '';
        fenceLen = 0;
      }
      outLines.push(line);
      continue;
    }
    if (fenceChar) {
      outLines.push(line);
      continue;
    }

    // 保留作者在段落之间主动留出的额外空行（1 个空行为标准段落间隔；>=2 个连续空行按每多 1 行渲染 1 个空行占位）
    if (/^\s*$/.test(line)) {
      let blankCount = 1;
      while (i + blankCount < lines.length && /^\s*$/.test(lines[i + blankCount])) {
        blankCount += 1;
      }
      const hasPrevContent = outLines.some((l) => l.trim().length > 0);
      const hasNextContent = i + blankCount < lines.length;
      if (hasPrevContent && hasNextContent && blankCount >= 2) {
        outLines.push('');
        const extra = Math.min(blankCount - 1, 6);
        for (let k = 0; k < extra; k++) {
          outLines.push(stash('<p class="cme-empty-line" aria-hidden="true"><br></p>'));
          outLines.push('');
        }
      } else {
        outLines.push('');
      }
      i += blankCount - 1;
      continue;
    }

    // 块级公式 $$...$$
    if (/^\s{0,3}\$\$/.test(line)) {
      const trimmed = line.trim();
      let latex = '';
      if (trimmed.length >= 4 && trimmed.endsWith('$$')) {
        latex = trimmed.slice(2, -2).trim();
      } else {
        const buf = [];
        const firstRest = trimmed.slice(2).trim();
        if (firstRest) buf.push(firstRest);
        i += 1;
        while (i < lines.length && !/^\s{0,3}\$\$\s*$/.test(lines[i])) {
          buf.push(lines[i]);
          i += 1;
        }
        latex = buf.join('\n').trim();
      }
      outLines.push('\n' + stash(renderMathHtml(latex, true, customRenderMathML)) + '\n');
      continue;
    }

    // 对齐/行高段落或标题块 <p class="cme-align-... cme-lh-...">...</p> / <hN class="...">...</hN>
    const styledBlockM = line.match(/^\s{0,3}<(p|h[1-6])\s+([^>]+)>([\s\S]*?)<\/\1>\s*$/i);
    if (styledBlockM) {
      const attrStr = styledBlockM[2];
      const alignM = attrStr.match(/\bcme-align-(left|center|right|justify)\b/i);
      const lhM = attrStr.match(/\bcme-lh-(1-15|1-5|1-75|2-5|1|2|3)\b/i);
      if (alignM || lhM) {
        const tag = styledBlockM[1].toLowerCase();
        const clsList = [];
        if (alignM) clsList.push('cme-align-' + alignM[1].toLowerCase());
        if (lhM) clsList.push('cme-lh-' + lhM[1].toLowerCase());
        const innerPre = processInlineExtensions(styledBlockM[3], stash, customRenderMathML);
        const innerHtml = String(marked.parseInline(innerPre, { async: false }));
        outLines.push('\n' + stash('<' + tag + ' class="' + clsList.join(' ') + '">' + innerHtml + '</' + tag + '>') + '\n');
        continue;
      }
    }

    // 视频指令 @[video](https://... "可选标题")
    const tLine = line.trim();
    if (tLine.indexOf('@[video](') === 0) {
      const parsedVid = MdMedia.parseVideoDirectiveLine(tLine);
      if (parsedVid) {
        outLines.push('\n' + stash(buildVideoCardHtml(parsedVid)) + '\n');
        continue;
      }
    }

    // 脚注定义 [^id]: 内容
    const fnDef = line.match(/^\[\^([A-Za-z0-9_-]+)\]:\s*(.*)$/);
    if (fnDef) {
      const fnId = fnDef[1];
      const fnBody = [fnDef[2]];
      while (i + 1 < lines.length && /^\s{2,}|\t/.test(lines[i + 1])) {
        i += 1;
        fnBody.push(lines[i].trim());
      }
      if (!footnoteDefs[fnId]) footnoteOrder.push(fnId);
      footnoteDefs[fnId] = fnBody.join(' ');
      continue;
    }

    outLines.push(processInlineExtensions(line, stash, customRenderMathML));
  }

  let transformed = outLines.join('\n');

  if (footnoteOrder.length) {
    const fnItems = footnoteOrder.map((id) => {
      const safeId = encodeURIComponent(id);
      const bodyHtml = String(marked.parseInline(footnoteDefs[id] || '', { async: false }));
      return '<li id="fn-' + safeId + '">' + bodyHtml + ' <a class="md-fn-back" href="#fnref-' + safeId + '" title="返回正文">↩</a></li>';
    }).join('');
    transformed += '\n\n' + stash('<section class="md-footnotes"><ol>' + fnItems + '</ol></section>');
  }

  return { text: transformed, tokens };
}

function restoreTokens(html, tokens) {
  if (!tokens.length) return html;
  let out = html;
  for (let pass = 0; pass < 3 && out.indexOf('@@MDTOKEN_') >= 0; pass += 1) {
    out = out.replace(/<p>\s*@@MDTOKEN_(\d+)@@\s*<\/p>/g, (_, idx) => tokens[Number(idx)] || '');
    out = out.replace(/@@MDTOKEN_(\d+)@@/g, (_, idx) => tokens[Number(idx)] || '');
  }
  return out;
}

function transformCalloutBlockquotes(html, calloutLabels) {
  const map = mergeCalloutLabels(calloutLabels);
  return html.replace(/<blockquote>\s*<p>\s*\[!(TIP|NOTE|WARNING|CAUTION|IMPORTANT)\]\s*(?:<br\s*\/?>|\n)?([\s\S]*?)<\/blockquote>/gi, (_, typeKey, rest) => {
    const meta = map[String(typeKey || 'TIP').toUpperCase()] || map.TIP || DEFAULT_CALLOUT_LABELS.TIP;
    return '<div class="md-callout ' + escapeHtml(meta.cls) + '"><div class="md-callout-title">' + escapeHtml(meta.label) + '</div><div class="md-callout-body"><p>' + rest + '</div></div>';
  });
}

function isExternalHttpHref(href) {
  const s = String(href || '').trim();
  if (!/^https?:\/\//i.test(s)) return false;
  try {
    if (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null') {
      const parsed = new URL(s, window.location.origin);
      return parsed.origin !== window.location.origin;
    }
  } catch {}
  return true;
}

function enforceExternalLinkTargetsHtml(html) {
  return String(html || '').replace(/<a\b([^>]*)>/gi, (full, attrs) => {
    const hrefM = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i);
    const href = hrefM ? (hrefM[1] || hrefM[2] || hrefM[3] || '') : '';
    if (!isExternalHttpHref(href)) return full;
    let nextAttrs = attrs;
    if (/\btarget\s*=/i.test(nextAttrs)) {
      nextAttrs = nextAttrs.replace(/\btarget\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+)/i, 'target="_blank"');
    } else {
      nextAttrs += ' target="_blank"';
    }
    if (/\brel\s*=/i.test(nextAttrs)) {
      nextAttrs = nextAttrs.replace(/\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i, (_, a, b, c) => {
        const raw = String(a || b || c || '');
        const tokens = raw.split(/\s+/).filter(Boolean);
        if (!tokens.includes('noopener')) tokens.push('noopener');
        if (!tokens.includes('noreferrer')) tokens.push('noreferrer');
        return 'rel="' + tokens.join(' ') + '"';
      });
    } else {
      nextAttrs += ' rel="noopener noreferrer"';
    }
    return '<a' + nextAttrs + '>';
  });
}

function enhanceExternalLinks(el) {
  if (!el || !el.querySelectorAll) return;
  const links = el.querySelectorAll('a[href]');
  Array.prototype.forEach.call(links, (a) => {
    const href = a.getAttribute('href') || '';
    if (!isExternalHttpHref(href)) return;
    a.setAttribute('target', '_blank');
    const existingRel = (a.getAttribute('rel') || '').split(/\s+/).filter(Boolean);
    if (!existingRel.includes('noopener')) existingRel.push('noopener');
    if (!existingRel.includes('noreferrer')) existingRel.push('noreferrer');
    a.setAttribute('rel', existingRel.join(' '));
  });
}

// marked + 扩展预处理 + DOMPurify 单一安全防线（始终剥离裸 <iframe>/<script>/<svg>/事件与内联 style）
export function sanitizedMarkdown(md, opts = {}) {
  const text = normalizeInlineEmphasis(String(md == null ? '' : md));
  const purifier = getPurifier();
  if (purifier) {
    const pre = preprocessMarkdownExtensions(text, opts.renderMathML);
    let parsed = String(marked.parse(pre.text, { async: false }));
    parsed = transformCalloutBlockquotes(parsed, opts.calloutLabels);
    parsed = restoreTokens(parsed, pre.tokens);
    const cleaned = purifier.sanitize(parsed, {
      USE_PROFILES: { html: true, mathMl: true },
      FORBID_TAGS: ['iframe', 'script', 'object', 'embed', 'style', 'svg', 'form'],
      FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover', 'srcdoc'],
      ADD_ATTR: ['target', 'rel', 'referrerpolicy', 'loading', 'aria-hidden', 'data-video-url', 'data-video-provider', 'data-video-title', 'data-video-play', 'data-cme-fg', 'data-cme-bg', 'data-cme-fs', 'data-cme-align', 'data-cme-lh', 'data-cme-img-align', 'data-cme-img-rot', 'data-cme-img-style', 'colspan', 'rowspan'],
    });
    return enforceExternalLinkTargetsHtml(cleaned);
  }
  return '<pre>' + escapeHtml(text) + '</pre>';
}

// 阅读态表格 ResizeObserver 生命周期注册表（按渲染容器回收，彻底消除分屏高频重绘与卸载泄漏）
const articleTableObservers = new WeakMap();

export function cleanupArticleTables(el) {
  if (!el) return;
  const set = articleTableObservers.get(el);
  if (!set) return;
  set.forEach((ro) => {
    try { ro.disconnect(); } catch {}
  });
  set.clear();
  articleTableObservers.delete(el);
}

// 宽表内容自适应最小行高列宽 + 横滑拖拽增强（零内联 HTML style，严格 CSP 合规）
export function enhanceArticleTables(el) {
  if (!el || typeof document === 'undefined' || !el.querySelectorAll) return;
  let observerSet = articleTableObservers.get(el);
  if (!observerSet) {
    observerSet = new Set();
    articleTableObservers.set(el, observerSet);
  }
  const tables = el.querySelectorAll('table');
  Array.prototype.forEach.call(tables, (table) => {
    let wrap = table.parentElement;
    if (!wrap || !wrap.classList || !wrap.classList.contains('md-table-scroll')) {
      wrap = document.createElement('div');
      wrap.className = 'md-table-scroll';
      wrap.setAttribute('tabindex', '0');
      if (table.parentNode) {
        table.parentNode.insertBefore(wrap, table);
        wrap.appendChild(table);
      }
    }
    const syncScrollable = () => {
      if (!wrap.classList) return;
      wrap.classList.toggle('is-scrollable', wrap.scrollWidth > wrap.clientWidth + 1);
    };
    const applyAutoWidth = (force) => {
      if (!wrap.isConnected || !table.isConnected) return;
      const cw = wrap.clientWidth || (el && el.clientWidth) || 0;
      if (cw > 0) {
        try {
          layoutNativeHtmlTable(table, {
            containerWidth: cw,
            force: !!force,
          });
        } catch {}
      }
      syncScrollable();
    };
    applyAutoWidth(false);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => applyAutoWidth(false));
    }
    if (typeof ResizeObserver !== 'undefined' && wrap.dataset && wrap.dataset.mdResizeBound !== '1') {
      wrap.dataset.mdResizeBound = '1';
      try {
        const ro = new ResizeObserver(() => {
          if (!wrap.isConnected || !table.isConnected) {
            try { ro.disconnect(); } catch {}
            observerSet.delete(ro);
            return;
          }
          applyAutoWidth(false);
        });
        ro.observe(wrap);
        observerSet.add(ro);
      } catch {}
    }
    if (wrap.dataset && wrap.dataset.mdDragBound === '1') return;
    if (wrap.dataset) wrap.dataset.mdDragBound = '1';
    wrap.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('a,button,input,select,textarea')) return;
      if (wrap.scrollWidth <= wrap.clientWidth + 1) return;
      const startX = e.clientX;
      const startScroll = wrap.scrollLeft;
      let dragging = false;
      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        if (!dragging && Math.abs(dx) <= 5) return;
        dragging = true;
        wrap.classList.add('is-dragging');
        wrap.scrollLeft = startScroll - dx;
        ev.preventDefault();
      };
      const onUp = () => {
        wrap.classList.remove('is-dragging');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  });
}

// 代码块一键复制（CSP 合规，零 onclick 属性）
export function enhanceCodeBlocks(el) {
  if (!el || typeof document === 'undefined' || !el.querySelectorAll) return;
  const pres = el.querySelectorAll('pre');
  Array.prototype.forEach.call(pres, (pre) => {
    if (pre.parentElement && pre.parentElement.classList.contains('md-code-wrap')) return;
    const wrap = document.createElement('div');
    wrap.className = 'md-code-wrap';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'md-code-copy';
    btn.textContent = '复制';
    btn.setAttribute('aria-label', '复制代码');
    if (pre.parentNode) {
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(btn);
      wrap.appendChild(pre);
    }
  });
}

// 图片灯箱（CSP 合规，Esc/遮罩/关闭按钮均正常释放焦点与滚动）
export function openMarkdownLightbox(imgEl) {
  if (!imgEl || typeof document === 'undefined') return;
  const src = imgEl.getAttribute('src') || '';
  if (!src) return;
  const prevFocus = document.activeElement;
  const existing = document.querySelector('.md-lightbox');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.className = 'md-lightbox';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', '图片预览');

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'md-lightbox-close';
  closeBtn.textContent = '× 关闭';

  const fullImg = document.createElement('img');
  fullImg.className = 'md-lightbox-img';
  fullImg.src = src;
  fullImg.alt = imgEl.getAttribute('alt') || '图片预览';

  overlay.appendChild(closeBtn);
  overlay.appendChild(fullImg);
  document.body.appendChild(overlay);
  document.body.classList.add('md-lightbox-open');

  function close() {
    document.removeEventListener('keydown', onKey);
    document.body.classList.remove('md-lightbox-open');
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    if (prevFocus && typeof prevFocus.focus === 'function') {
      try { prevFocus.focus(); } catch {}
    }
  }
  function onKey(e) {
    if (e.key === 'Escape') close();
  }
  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  document.addEventListener('keydown', onKey);
  try { closeBtn.focus(); } catch {}
}

// 第三方视频门面点击按需挂载受控沙箱 iframe（零首屏请求 + 底部原站兜底常驻）
export function mountMarkdownVideoIframe(videoBox) {
  if (!videoBox) return false;
  const rawUrl = videoBox.getAttribute('data-video-url') || '';
  const parsed = MdMedia.parseVideoUrl(rawUrl, { embedOnly: true });
  if (!parsed || !parsed.embedUrl) return false;
  const stage = videoBox.querySelector('.md-video-stage');
  if (!stage) return false;
  const iframe = document.createElement('iframe');
  iframe.className = 'md-video-iframe';
  iframe.src = parsed.embedUrl;
  iframe.title = videoBox.getAttribute('data-video-title') || (parsed.providerLabel + '视频播放器');
  iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation allow-popups');
  iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  iframe.setAttribute('allow', 'fullscreen; picture-in-picture; encrypted-media');
  iframe.setAttribute('allowfullscreen', 'true');
  iframe.setAttribute('loading', 'lazy');
  stage.innerHTML = '';
  stage.appendChild(iframe);
  videoBox.classList.add('is-playing');
  return true;
}

function fallbackCopy(text, onDone) {
  try {
    const ta = document.createElement('textarea');
    ta.className = 'md-copy-helper';
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    if (onDone) onDone();
  } catch {}
}

function bindContainerDelegation(el) {
  if (!el || !el.addEventListener || (el.dataset && el.dataset.mdInteractiveBound === '1')) return;
  if (el.dataset) el.dataset.mdInteractiveBound = '1';
  el.addEventListener('click', (e) => {
    const target = e.target;
    if (!target || !target.closest) return;

    const copyBtn = target.closest('.md-code-copy');
    if (copyBtn && el.contains(copyBtn)) {
      const wrap = copyBtn.closest('.md-code-wrap');
      const codeEl = wrap && wrap.querySelector('pre code, pre');
      const text = codeEl ? (codeEl.textContent || '') : '';
      const markCopied = () => {
        copyBtn.textContent = '✓ 已复制';
        setTimeout(() => { copyBtn.textContent = '复制'; }, 1600);
      };
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(markCopied, () => fallbackCopy(text, markCopied));
      } else {
        fallbackCopy(text, markCopied);
      }
      return;
    }

    const playBtn = target.closest('[data-video-play]');
    if (playBtn && el.contains(playBtn)) {
      const box = playBtn.closest('.md-video-box');
      if (box) mountMarkdownVideoIframe(box);
      return;
    }

    const img = target.closest('img');
    if (img && el.contains(img) && !img.closest('a') && !img.closest('.md-video-box')) {
      openMarkdownLightbox(img);
    }
  });
}

// 原生轻量目录大纲生成
export function buildMarkdownOutline(contentEl, outlineEl) {
  if (!contentEl || !outlineEl || typeof document === 'undefined') return 0;
  const headings = contentEl.querySelectorAll('h1, h2, h3, h4, h5, h6');
  outlineEl.innerHTML = '';
  if (!headings || !headings.length) return 0;

  const list = document.createElement('ul');
  list.className = 'md-outline-list';
  Array.prototype.forEach.call(headings, (h, idx) => {
    const text = (h.textContent || '').trim();
    if (!text) return;
    if (!h.id) h.id = 'md-sec-' + (idx + 1);
    const level = parseInt(h.tagName.slice(1), 10) || 2;
    const li = document.createElement('li');
    li.className = 'md-outline-item md-outline-lv' + Math.min(Math.max(level, 1), 6);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'md-outline-btn';
    btn.textContent = text;
    btn.setAttribute('data-target-id', h.id);
    btn.addEventListener('click', () => {
      const target = document.getElementById(h.id);
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      outlineEl.querySelectorAll('.md-outline-btn.is-active').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
    });
    li.appendChild(btn);
    list.appendChild(li);
  });
  outlineEl.appendChild(list);
  return list.children.length;
}

// 同源原生导出 PDF / 打印
export function printMarkdownArticle(opts = {}) {
  if (typeof document === 'undefined' || typeof window === 'undefined' || typeof window.print !== 'function') {
    return Promise.resolve(false);
  }
  const title = String(opts.title || '无标题');
  const markdown = opts.markdown;
  const existing = document.getElementById('md-print-stage');
  if (existing) existing.remove();

  const stage = document.createElement('div');
  stage.id = 'md-print-stage';
  stage.className = 'md-print-stage ' + (opts.contentClassName || 'cme-content');

  const h1 = document.createElement('h1');
  h1.className = 'md-print-title';
  h1.textContent = title;
  stage.appendChild(h1);

  if (opts.metaText) {
    const meta = document.createElement('div');
    meta.className = 'md-print-meta';
    meta.textContent = String(opts.metaText);
    stage.appendChild(meta);
  }

  const body = document.createElement('div');
  body.className = 'md-print-body';
  if (typeof markdown === 'string') {
    body.innerHTML = sanitizedMarkdown(normalizeInlineEmphasis(markdown), opts);
  } else if (opts.contentEl) {
    // 克隆 DOM 并剥离表格自适应运行期写入的 CSSOM style 与自动 colgroup，避免 innerHTML 序列化内联 style 触发严格 CSP 违规
    const cloned = opts.contentEl.cloneNode(true);
    if (cloned && cloned.querySelectorAll) {
      Array.prototype.forEach.call(cloned.querySelectorAll('colgroup[data-cz-auto-colgroup="true"]'), (cg) => {
        if (cg.parentNode) cg.parentNode.removeChild(cg);
      });
      Array.prototype.forEach.call(cloned.querySelectorAll('[style]'), (styledEl) => {
        styledEl.removeAttribute('style');
      });
      Array.prototype.forEach.call(cloned.querySelectorAll('table[data-cz-auto-width]'), (tbl) => {
        tbl.removeAttribute('data-cz-auto-width');
        tbl.removeAttribute('data-cz-auto-regime');
      });
      Array.prototype.forEach.call(cloned.querySelectorAll('[data-cz-wrap-th]'), (th) => {
        th.removeAttribute('data-cz-wrap-th');
      });
      while (cloned.firstChild) {
        body.appendChild(cloned.firstChild);
      }
    }
  }
  stage.appendChild(body);
  document.body.appendChild(stage);
  document.body.classList.add('is-md-printing');

  const imgs = Array.prototype.slice.call(stage.querySelectorAll('img'));
  const waitImgs = imgs.map((img) => {
    if (img.complete) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => resolve();
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
      setTimeout(done, 2500);
    });
  });

  return Promise.all(waitImgs).then(() => {
    let fallbackTimer = null;
    const cleanup = () => {
      if (fallbackTimer != null) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      if (typeof document !== 'undefined' && document.body && document.body.classList) {
        document.body.classList.remove('is-md-printing');
      }
      if (stage.parentNode) stage.parentNode.removeChild(stage);
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    try {
      window.print();
    } catch {
      cleanup();
      return false;
    }
    fallbackTimer = setTimeout(cleanup, 1500);
    return true;
  });
}

let renderSeq = 0;

function attachPosterErrorFallback(box, imgEl) {
  if (!box || !imgEl) return;
  imgEl.addEventListener('error', () => {
    box.classList.remove('is-has-poster');
    const scrim = box.querySelector('.md-video-scrim');
    if (scrim && scrim.parentNode) scrim.parentNode.removeChild(scrim);
    if (imgEl.parentNode) imgEl.parentNode.removeChild(imgEl);
  }, { once: true });
}

function enhanceVideoPosters(el, opts) {
  if (!el || typeof document === 'undefined' || !el.querySelectorAll) return;
  const resolver = (opts && typeof opts.onResolveVideoPoster === 'function')
    ? opts.onResolveVideoPoster
    : readerConfig.resolveVideoPoster;

  const boxes = el.querySelectorAll('.md-video-box');
  Array.prototype.forEach.call(boxes, (box) => {
    const existingImg = box.querySelector('img.md-video-poster');
    if (existingImg) {
      attachPosterErrorFallback(box, existingImg);
      return;
    }
    if (typeof resolver !== 'function') return;
    const rawUrl = box.getAttribute('data-video-url') || '';
    const media = MdMedia.parseVideoUrl(rawUrl, { embedOnly: true });
    if (!media) return;
    Promise.resolve(resolver(media)).then((res) => {
      if (!res || !box.isConnected || box.classList.contains('is-playing')) return;
      const rawPoster = typeof res === 'string' ? res : (res.poster || res.posterUrl || res.cover || '');
      const cleanPoster = MdMedia.sanitizePosterUrl(rawPoster);
      if (!cleanPoster) return;
      const stage = box.querySelector('.md-video-stage');
      if (!stage || stage.querySelector('img.md-video-poster')) return;
      const img = document.createElement('img');
      img.className = 'md-video-poster';
      img.src = cleanPoster;
      img.alt = box.getAttribute('data-video-title') || (media.providerLabel + '视频封面');
      img.setAttribute('loading', 'lazy');
      img.setAttribute('referrerpolicy', 'no-referrer');
      const scrim = document.createElement('div');
      scrim.className = 'md-video-scrim';
      scrim.setAttribute('aria-hidden', 'true');
      attachPosterErrorFallback(box, img);
      stage.insertBefore(scrim, stage.firstChild);
      stage.insertBefore(img, scrim);
      box.classList.add('is-has-poster');
    }).catch(() => {});
  });
}

// 单次渲染成型
export function renderMarkdownSafe(el, md, opts = {}) {
  if (!el) return Promise.resolve();
  const text = normalizeInlineEmphasis(md || '');
  const onUpdate = opts && typeof opts.onUpdate === 'function' ? opts.onUpdate : null;
  const seq = ++renderSeq;
  if (el.dataset) {
    el.dataset.mdSeq = String(seq);
    el.dataset.mdRenderCount = String(Number(el.dataset.mdRenderCount || '0') + 1);
  }
  if (el.classList && !el.classList.contains('cme-content') && opts.addContentClass !== false) {
    el.classList.add('cme-content');
  }

  // 覆写 innerHTML 前主动释放旧表格 ResizeObserver，避免分屏预览与重复渲染泄漏
  cleanupArticleTables(el);
  try {
    el.innerHTML = sanitizedMarkdown(text, opts);
  } catch {
    el.innerHTML = '<pre>' + escapeHtml(text) + '</pre>';
  }

  try { enhanceExternalLinks(el); } catch {}
  try { enhanceArticleTables(el); } catch {}
  try { enhanceCodeBlocks(el); } catch {}
  try { enhanceVideoPosters(el, opts); } catch {}
  try { bindContainerDelegation(el); } catch {}

  if (onUpdate) {
    try { onUpdate(el); } catch {}
  }
  return Promise.resolve(el);
}

export const CunzaiMarkdownReader = {
  renderMarkdownSafe,
  sanitizedMarkdown,
  normalizeInlineEmphasis,
  enhanceArticleTables,
  cleanupArticleTables,
  enhanceCodeBlocks,
  buildMarkdownOutline,
  printMarkdownArticle,
  openMarkdownLightbox,
  mountMarkdownVideoIframe,
  configureMarkdownReader,
  DEFAULT_CALLOUT_LABELS,
  MdMedia,
};

export default CunzaiMarkdownReader;
