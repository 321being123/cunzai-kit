// Markdown 三态往返逐字保真引擎（零 DOM、零网络、Node/浏览器同源）
import { MdMedia as mdMedia } from './media.js';
import { normalizeColorId } from './colors.js';

var CALLOUT_TYPES = { TIP: 'tip', NOTE: 'note', WARNING: 'warning', CAUTION: 'caution', IMPORTANT: 'important' };
var RAW_HTML_BLOCK_START_RE = /^\s{0,3}<(table|details|summary|div|section|article|aside|figure|figcaption|iframe|style|script|pre|dl|form|fieldset|svg|math)\b/i;
var STYLED_BLOCK_TAG_RE = /^\s{0,3}<(p|h[1-6])\s+([^>]+)>([\s\S]*?)<\/\1>\s*$/i;
var LINE_HEIGHT_TOKEN_MAP = {
  '1': '1',
  '1-15': '1.15', '1.15': '1.15',
  '1-5': '1.5', '1.5': '1.5',
  '1-75': '1.75', '1.75': '1.75',
  '2': '2',
  '2-5': '2.5', '2.5': '2.5',
  '3': '3',
};
var FONT_SIZE_TOKEN_SET = {
  '12': '12', '13': '13', '14': '14', '15': '15', '16': '16', '18': '18',
  '20': '20', '22': '22', '24': '24', '28': '28', '32': '32', '36': '36',
};

function normalizeFontSize(val) {
  if (val == null) return null;
  var m = String(val).trim().match(/^(\d{2})(?:px)?$/i);
  return (m && FONT_SIZE_TOKEN_SET[m[1]]) ? FONT_SIZE_TOKEN_SET[m[1]] : null;
}

function extractFontSizeFromTagAttrs(attrStr) {
  var s = String(attrStr || '');
  var dataM = s.match(/\bdata-cme-fs\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'>]+))/i);
  if (dataM) return normalizeFontSize(dataM[1] || dataM[2] || dataM[3]);
  var clsM = s.match(/\bcme-fs-(\d{2})\b/i);
  if (clsM) return normalizeFontSize(clsM[1]);
  return null;
}

function normalizeLineHeight(val) {
  if (val == null) return null;
  var key = String(val).trim();
  return LINE_HEIGHT_TOKEN_MAP[key] || null;
}

function lineHeightToClass(val) {
  var norm = normalizeLineHeight(val);
  return norm ? ('cme-lh-' + norm.replace('.', '-')) : '';
}

function parseStyledBlockLine(text) {
  var m = String(text || '').match(STYLED_BLOCK_TAG_RE);
  if (!m) return null;
  var attrStr = m[2];
  var alignM = attrStr.match(/\bcme-align-(left|center|right|justify)\b/i);
  var lhM = attrStr.match(/\bcme-lh-(1-15|1-5|1-75|2-5|1|2|3)\b/i);
  if (!alignM && !lhM) return null;
  var align = alignM ? alignM[1].toLowerCase() : null;
  if (align === 'left') align = null;
  var lineHeight = lhM ? normalizeLineHeight(lhM[1]) : null;
  return {
    tag: m[1].toLowerCase(),
    textAlign: align,
    lineHeight: lineHeight,
    inner: m[3],
  };
}

var IMG_STYLE_SET = { border: 'border', shadow: 'shadow', card: 'card', rounded: 'rounded' };
var IMG_ALIGN_SET = { left: 'left', center: 'center', right: 'right' };

function parseImgWidthPct(val) {
  if (val == null) return null;
  var m = String(val).trim().match(/^(\d{1,3})%$/);
  if (!m) return null;
  var n = parseInt(m[1], 10);
  return (n >= 1 && n <= 100) ? String(n) : null;
}

function normalizeImgWidth(val) {
  if (val == null) return null;
  var s = String(val).trim();
  if (!s) return null;
  var pct = parseImgWidthPct(s);
  if (pct) return pct + '%';
  var pm = s.match(/^(\d{2,4})(?:px)?$/i);
  if (pm) {
    var n = parseInt(pm[1], 10);
    if (n >= 24 && n <= 2400) return String(n);
  }
  return null;
}

function normalizeImgRotate(val) {
  var n = parseInt(val, 10) || 0;
  var norm = ((n % 360) + 360) % 360;
  return (norm === 90 || norm === 180 || norm === 270) ? norm : 0;
}

function normalizeImgAlign(val) {
  if (!val) return null;
  var k = String(val).trim().toLowerCase();
  return IMG_ALIGN_SET[k] || null;
}

function normalizeImgStyle(val) {
  if (!val) return null;
  var k = String(val).trim().toLowerCase();
  return IMG_STYLE_SET[k] || null;
}

function normalizeImgHref(val) {
  if (!val) return null;
  var s = String(val).trim();
  return /^https?:\/\/\S+$/i.test(s) ? s : null;
}

function escapeHtmlAttr(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function unescapeHtmlAttr(str) {
  return String(str == null ? '' : str)
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseHtmlImgTag(tagStr, outerHref) {
  var m = String(tagStr || '').match(/^<img\s+([^>]*?)\s*\/?>$/i);
  if (!m) return null;
  var attrStr = m[1];
  var getAttr = function (name) {
    var re = new RegExp('\\b' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s"\'>]+))', 'i');
    var am = attrStr.match(re);
    if (!am) return null;
    return unescapeHtmlAttr(am[1] != null ? am[1] : (am[2] != null ? am[2] : am[3]));
  };
  var src = getAttr('src');
  if (!src || /^\s*javascript:/i.test(src)) return null;
  var alt = getAttr('alt');
  var title = getAttr('title');
  var cls = getAttr('class') || '';
  var widthAttr = getAttr('width');
  var wPctM = cls.match(/\bcme-img-w-(100|[1-9]\d?)\b/i);
  var width = wPctM ? (wPctM[1] + '%') : normalizeImgWidth(widthAttr);
  var rotM = cls.match(/\bcme-img-rot-(90|180|270)\b/i);
  var rotate = rotM ? normalizeImgRotate(rotM[1]) : normalizeImgRotate(getAttr('data-cme-img-rot'));
  var alM = cls.match(/\bcme-img-align-(left|center|right)\b/i);
  var align = alM ? normalizeImgAlign(alM[1]) : normalizeImgAlign(getAttr('data-cme-img-align'));
  var stM = cls.match(/\bcme-img-style-(border|shadow|card|rounded)\b/i);
  var imgStyle = stM ? normalizeImgStyle(stM[1]) : normalizeImgStyle(getAttr('data-cme-img-style'));
  var href = normalizeImgHref(outerHref || getAttr('data-cme-img-href'));

  var attrs = { src: src, alt: alt || null, title: title || null };
  if (width) attrs.width = width;
  if (rotate) attrs.rotate = rotate;
  if (align) attrs.align = align;
  if (imgStyle) attrs.imgStyle = imgStyle;
  if (href) attrs.href = href;
  return { type: 'image', attrs: attrs };
}

function serializeImageNode(n) {
  var a = (n && n.attrs) || {};
  var alt = String(a.alt || '');
  var src = String(a.src || '');
  var title = a.title ? String(a.title) : '';
  var width = normalizeImgWidth(a.width);
  var rotate = normalizeImgRotate(a.rotate);
  var align = normalizeImgAlign(a.align);
  var imgStyle = normalizeImgStyle(a.imgStyle);
  var href = normalizeImgHref(a.href);

  if (!width && !rotate && !align && !imgStyle) {
    var titlePart = title ? ' "' + title.replace(/"/g, '\\"') + '"' : '';
    var mdImg = '![' + alt + '](' + src + titlePart + ')';
    return href ? ('[' + mdImg + '](' + href + ')') : mdImg;
  }

  var widthPct = parseImgWidthPct(width);
  var classes = [];
  if (align) classes.push('cme-img-align-' + align);
  if (rotate) classes.push('cme-img-rot-' + rotate);
  if (imgStyle) classes.push('cme-img-style-' + imgStyle);
  if (widthPct) classes.push('cme-img-w-' + widthPct);

  var htmlAttrs = ['src="' + escapeHtmlAttr(src) + '"'];
  htmlAttrs.push('alt="' + escapeHtmlAttr(alt) + '"');
  if (title) htmlAttrs.push('title="' + escapeHtmlAttr(title) + '"');
  if (width && !widthPct) htmlAttrs.push('width="' + escapeHtmlAttr(width) + '"');
  if (classes.length) htmlAttrs.push('class="' + classes.join(' ') + '"');
  var imgTag = '<img ' + htmlAttrs.join(' ') + '>';
  if (href) {
    return '<a href="' + escapeHtmlAttr(href) + '" target="_blank" rel="noopener noreferrer">' + imgTag + '</a>';
  }
  return imgTag;
}

// ---------- 稳定轻量内容指纹（FNV-1a 64-bit 双 32 位拼接，零依赖、跨 Node/浏览器一致） ----------
function fnv1aHash(str) {
  var h1 = 0x811c9dc5;
  var h2 = 0x9e3779b9;
  var s = String(str || '');
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (c + i);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0')) + ((h2 >>> 0).toString(16).padStart(8, '0'));
}

function stripMetaFromNode(node) {
  if (!node || typeof node !== 'object') return node;
  var out = { type: node.type };
  if (node.text !== undefined) out.text = node.text;
  if (node.attrs && typeof node.attrs === 'object') {
    var keys = Object.keys(node.attrs).filter(function (k) {
      return k !== 'rawSlice' && k !== 'rawLead' && k !== 'rawTrail' && k !== 'cleanHash';
    }).sort();
    if (keys.length) {
      out.attrs = {};
      for (var i = 0; i < keys.length; i++) {
        var v = node.attrs[keys[i]];
        if (v !== undefined) out.attrs[keys[i]] = v;
      }
    }
  }
  if (Array.isArray(node.marks) && node.marks.length) {
    out.marks = node.marks.map(function (m) {
      var mk = { type: m.type };
      if (m.attrs && Object.keys(m.attrs).length) mk.attrs = m.attrs;
      return mk;
    }).sort(function (a, b) { return a.type < b.type ? -1 : (a.type > b.type ? 1 : 0); });
  }
  if (Array.isArray(node.content)) {
    out.content = node.content.map(stripMetaFromNode);
  }
  return out;
}

function computeNodeContentHash(node) {
  return fnv1aHash(JSON.stringify(stripMetaFromNode(node)));
}

function attachRawAnchor(node, leadSep, body, trailSep) {
  var attrs = Object.assign({}, node.attrs || {});
  node.attrs = attrs;
  var hash = computeNodeContentHash(node);
  attrs.rawLead = leadSep || '';
  attrs.rawSlice = body || '';
  attrs.rawTrail = trailSep || '';
  attrs.cleanHash = hash;
  return node;
}

// ---------- 1. 无损行切片与顶层块词法分析（拼接所有 raw === 原文 100% 字节相等） ----------
function splitLinesLossless(md) {
  var s = String(md == null ? '' : md);
  if (!s) return [];
  var out = [];
  var re = /([^\r\n]*)(\r\n|\n|\r|$)/g;
  var m;
  while ((m = re.exec(s)) !== null) {
    if (m[0] === '' && m.index >= s.length) break;
    out.push({ text: m[1], eol: m[2], raw: m[0] });
    if (m.index >= s.length) break;
  }
  return out;
}

function isBlankLine(line) {
  return /^\s*$/.test(line.text);
}

function isFenceStart(text) {
  var m = text.match(/^(\s{0,3})(`{3,}|~{3,})(.*)$/);
  if (!m) return null;
  if (m[2][0] === '`' && m[3].indexOf('`') >= 0) return null;
  return { ch: m[2][0], len: m[2].length, info: m[3].trim() };
}

function isFenceEnd(text, ch, len) {
  var re = new RegExp('^\\s{0,3}' + (ch === '`' ? '`' : '~') + '{' + len + ',}\\s*$');
  return re.test(text);
}

function isTableDelimiterLine(text) {
  var t = text.trim();
  if (!t || t.indexOf('|') < 0) return false;
  var stripped = t.replace(/^\|/, '').replace(/\|$/, '');
  var parts = stripped.split('|');
  if (!parts.length) return false;
  return parts.every(function (cell) {
    return /^\s*:?-{3,}:?\s*$/.test(cell);
  });
}

function splitTableRow(text) {
  var s = text.trim();
  if (s[0] === '|') s = s.slice(1);
  if (s.length && s[s.length - 1] === '|' && s[s.length - 2] !== '\\') s = s.slice(0, -1);
  var cells = [];
  var cur = '';
  var inCode = false;
  for (var i = 0; i < s.length; i++) {
    var ch = s[i];
    if (ch === '\\' && i + 1 < s.length && s[i + 1] === '|') {
      cur += '|';
      i += 1;
      continue;
    }
    if (ch === '`') {
      inCode = !inCode;
      cur += ch;
      continue;
    }
    if (ch === '|' && !inCode) {
      cells.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

function isHrLine(text) {
  return /^[ \t]{0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/.test(text);
}

function isHeadingLine(text) {
  return /^\s{0,3}(#{1,6})(?:\s+(.*?))?\s*$/.test(text);
}

function isListLine(text) {
  return /^\s*(?:[-*+]|\d{1,9}[.)])\s+/.test(text);
}

function isTaskListLine(text) {
  return /^\s*[-*+]\s+\[([ xX])\]\s+/.test(text);
}

function isBlockquoteLine(text) {
  return /^\s{0,3}>/.test(text);
}

function isFootnoteDefLine(text) {
  return /^\[\^([A-Za-z0-9_-]+)\]:\s*(.*)$/.test(text);
}

function isMathBlockStart(text) {
  return /^\s{0,3}\$\$/.test(text);
}

function isVideoLine(text) {
  var t = text.trim();
  if (t.indexOf('@[video](') !== 0) return false;
  if (mdMedia && typeof mdMedia.parseVideoDirectiveLine === 'function') {
    return !!mdMedia.parseVideoDirectiveLine(t);
  }
  return /^@\[video\]\(\s*https:\/\/\S+(?:\s+"[^"\r\n]*")?\s*\)$/.test(t);
}

function isHtmlBlockStart(text) {
  return RAW_HTML_BLOCK_START_RE.test(text) || /^\s{0,3}<!--/.test(text);
}

function isAlignedBlockLine(text) {
  return !!parseStyledBlockLine(text);
}

function tokenizeTopLevelBlocks(md) {
  var lines = splitLinesLossless(md);
  var blocks = [];
  var i = 0;
  var pendingLead = '';

  function collectBlankLines() {
    var arr = [];
    while (i < lines.length && isBlankLine(lines[i])) {
      arr.push(lines[i].raw);
      i += 1;
    }
    return arr;
  }

  pendingLead = collectBlankLines().join('');

  while (i < lines.length) {
    var line = lines[i];
    var lead = pendingLead;
    pendingLead = '';
    var start = i;
    var kind = 'paragraph';

    // 1. 围栏代码块
    var fence = isFenceStart(line.text);
    if (fence) {
      kind = 'code_fence';
      i += 1;
      while (i < lines.length && !isFenceEnd(lines[i].text, fence.ch, fence.len)) {
        i += 1;
      }
      if (i < lines.length) i += 1;
    }
    // 2. 块级数学公式 $$...$$
    else if (isMathBlockStart(line.text)) {
      kind = 'math_block';
      var trimmedMath = line.text.trim();
      if (trimmedMath.length >= 4 && trimmedMath.endsWith('$$')) {
        i += 1;
      } else {
        i += 1;
        while (i < lines.length && !/^\s{0,3}\$\$\s*$/.test(lines[i].text)) {
          i += 1;
        }
        if (i < lines.length) i += 1;
      }
    }
    // 3. 自定义视频块 @[video](...)
    else if (isVideoLine(line.text)) {
      kind = 'video_embed';
      i += 1;
    }
    // 4. 脚注定义 [^id]: ...
    else if (isFootnoteDefLine(line.text)) {
      kind = 'footnote_def';
      i += 1;
      while (i < lines.length && !isBlankLine(lines[i]) && /^\s{2,}|\t/.test(lines[i].text)) {
        i += 1;
      }
    }
    // 5. 原始 HTML 复杂块（如含 rowspan/colspan 合并单元格的 <table>）
    else if (isHtmlBlockStart(line.text)) {
      kind = 'raw_block';
      var tagMatch = line.text.match(/^\s{0,3}<([a-zA-Z][a-zA-Z0-9-]*)\b/);
      var closeRe = tagMatch ? new RegExp('</' + tagMatch[1] + '\\s*>', 'i') : /-->/;
      if (closeRe.test(line.text)) {
        i += 1;
      } else {
        i += 1;
        while (i < lines.length) {
          var hitClose = closeRe.test(lines[i].text);
          i += 1;
          if (hitClose) break;
        }
      }
    }
    // 5.5 对齐段落/标题块 <p class="cme-align-..."> / <hN class="cme-align-...">
    else if (isAlignedBlockLine(line.text)) {
      kind = 'aligned_block';
      i += 1;
    }
    // 6. 标题
    else if (isHeadingLine(line.text)) {
      kind = 'heading';
      i += 1;
    }
    // 7. 分割线
    else if (isHrLine(line.text)) {
      kind = 'hr';
      i += 1;
    }
    // 8. GFM 表格（含标准对齐分隔行）
    else if (line.text.indexOf('|') >= 0 && i + 1 < lines.length && isTableDelimiterLine(lines[i + 1].text)) {
      kind = 'gfm_table';
      i += 2;
      while (i < lines.length && !isBlankLine(lines[i]) && lines[i].text.indexOf('|') >= 0) {
        i += 1;
      }
    }
    // 9. 引用块 / GFM Callout (> [!TIP])
    else if (isBlockquoteLine(line.text)) {
      var alertMatch = line.text.match(/^\s{0,3}>\s*\[!(TIP|NOTE|WARNING|CAUTION|IMPORTANT)\]\s*$/i);
      kind = alertMatch ? 'callout' : 'blockquote';
      i += 1;
      while (i < lines.length && !isBlankLine(lines[i]) && isBlockquoteLine(lines[i].text)) {
        i += 1;
      }
    }
    // 10. 列表（无序 / 有序 / 待办）
    else if (isListLine(line.text)) {
      if (isTaskListLine(line.text)) kind = 'task_list';
      else if (/^\s*\d{1,9}[.)]\s+/.test(line.text)) kind = 'ordered_list';
      else kind = 'bullet_list';
      i += 1;
      while (i < lines.length && !isBlankLine(lines[i])) {
        if (isFenceStart(lines[i].text) || isHeadingLine(lines[i].text) || isHrLine(lines[i].text)) break;
        if (isListLine(lines[i].text) || /^\s{2,}|\t/.test(lines[i].text)) {
          i += 1;
          continue;
        }
        break;
      }
    }
    // 11. 普通段落
    else {
      kind = 'paragraph';
      i += 1;
      while (i < lines.length && !isBlankLine(lines[i])) {
        var nextText = lines[i].text;
        if (isFenceStart(nextText) || isMathBlockStart(nextText) || isHeadingLine(nextText)
          || isHrLine(nextText) || isBlockquoteLine(nextText) || isListLine(nextText)
          || isVideoLine(nextText) || isFootnoteDefLine(nextText) || isHtmlBlockStart(nextText)
          || isAlignedBlockLine(nextText)) {
          break;
        }
        if (nextText.indexOf('|') >= 0 && i + 1 < lines.length && isTableDelimiterLine(lines[i + 1].text)) {
          break;
        }
        i += 1;
      }
    }

    var blockLines = lines.slice(start, i);
    var bodyWithLastEol = blockLines.map(function (l) { return l.raw; }).join('');
    var lastLine = blockLines[blockLines.length - 1];
    var lastEol = lastLine ? lastLine.eol : '';
    var body = lastEol ? bodyWithLastEol.slice(0, -lastEol.length) : bodyWithLastEol;
    var blankRaws = collectBlankLines();

    // 块与块之间若存在 >=2 个连续空行，第 1 个空行作为标准段落分隔，其余每个空行还原为显式空段落节点（保留逐字 raw 等价）
    if (blankRaws.length >= 2 && i < lines.length) {
      var firstTrail = lastEol + blankRaws[0];
      blocks.push({
        kind: kind,
        lead: lead,
        body: body,
        trail: firstTrail,
        raw: lead + body + firstTrail,
      });
      for (var bi = 1; bi < blankRaws.length; bi++) {
        blocks.push({
          kind: 'empty_line',
          lead: '',
          body: '',
          trail: blankRaws[bi],
          raw: blankRaws[bi],
        });
      }
    } else {
      var trail = lastEol + blankRaws.join('');
      blocks.push({
        kind: kind,
        lead: lead,
        body: body,
        trail: trail,
        raw: lead + body + trail,
      });
    }
  }

  // 仅含空白字符的纯空文档
  if (!blocks.length && pendingLead) {
    blocks.push({ kind: 'empty', lead: '', body: pendingLead, trail: '', raw: pendingLead });
  }
  return blocks;
}

// ---------- 2. 行内 Markdown -> Tiptap JSON 节点 ----------
function makeTextNode(text, marks) {
  if (!text) return null;
  var n = { type: 'text', text: text };
  if (marks && marks.length) n.marks = marks.slice();
  return n;
}

function pushText(arr, text, marks) {
  if (!text) return;
  var prev = arr.length ? arr[arr.length - 1] : null;
  if (prev && prev.type === 'text' && JSON.stringify(prev.marks || []) === JSON.stringify(marks || [])) {
    prev.text += text;
    return;
  }
  arr.push(makeTextNode(text, marks));
}

function parseInlineToTiptap(src, activeMarks) {
  var s = String(src == null ? '' : src);
  var marks = activeMarks ? activeMarks.slice() : [];
  var out = [];
  var i = 0;

  while (i < s.length) {
    // 转义字符
    if (s[i] === '\\' && i + 1 < s.length && /[\\`*_{}[\]()#+\-.!|=$~<>]/.test(s[i + 1])) {
      pushText(out, s[i + 1], marks);
      i += 2;
      continue;
    }

    // 显式软/硬换行
    if (s[i] === '\n') {
      out.push({ type: 'hardBreak' });
      i += 1;
      continue;
    }

    // 行内代码 `...`
    if (s[i] === '`') {
      var tickEnd = i;
      while (tickEnd < s.length && s[tickEnd] === '`') tickEnd += 1;
      var tickLen = tickEnd - i;
      var closeTick = s.indexOf('`'.repeat(tickLen), tickEnd);
      if (closeTick > tickEnd) {
        var codeText = s.slice(tickEnd, closeTick);
        pushText(out, codeText, marks.concat([{ type: 'code' }]));
        i = closeTick + tickLen;
        continue;
      }
    }

    // 行内数学公式 $...$（紧贴非空白边界，避免误伤价格如 $100）
    if (s[i] === '$' && s[i + 1] !== '$' && s[i + 1] && !/\s/.test(s[i + 1])) {
      var j = i + 1;
      var foundMath = -1;
      while (j < s.length) {
        if (s[j] === '\\') { j += 2; continue; }
        if (s[j] === '$' && s[j - 1] !== ' ' && s[j + 1] !== '$') {
          foundMath = j;
          break;
        }
        j += 1;
      }
      if (foundMath > i + 1) {
        var latex = s.slice(i + 1, foundMath);
        if (latex.indexOf('\n') < 0) {
          out.push({ type: 'mathInline', attrs: { latex: latex } });
          i = foundMath + 1;
          continue;
        }
      }
    }

    // 脚注引用 [^id]
    if (s[i] === '[' && s[i + 1] === '^') {
      var fnMatch = s.slice(i).match(/^\[\^([A-Za-z0-9_-]+)\]/);
      if (fnMatch) {
        out.push({ type: 'footnoteRef', attrs: { id: fnMatch[1] } });
        i += fnMatch[0].length;
        continue;
      }
    }

    // 带链接图片 [![alt](src "title")](href)
    if (s[i] === '[' && s[i + 1] === '!' && s[i + 2] === '[') {
      var closeImgAlt = s.indexOf('](', i + 3);
      if (closeImgAlt > i + 2) {
        var closeImgUrl = findMatchingParen(s, closeImgAlt + 1);
        if (closeImgUrl > closeImgAlt + 1 && s[closeImgUrl + 1] === ']' && s[closeImgUrl + 2] === '(') {
          var closeOuterHref = findMatchingParen(s, closeImgUrl + 2);
          if (closeOuterHref > closeImgUrl + 2) {
            var liAlt = s.slice(i + 3, closeImgAlt);
            var liImgParts = splitLinkTarget(s.slice(closeImgAlt + 2, closeImgUrl).trim());
            var liHrefParts = splitLinkTarget(s.slice(closeImgUrl + 3, closeOuterHref).trim());
            var safeOuterHref = normalizeImgHref(liHrefParts.href);
            if (liImgParts.href && safeOuterHref) {
              out.push({
                type: 'image',
                attrs: { src: liImgParts.href, alt: liAlt || null, title: liImgParts.title || null, href: safeOuterHref },
              });
              i = closeOuterHref + 1;
              continue;
            }
          }
        }
      }
    }

    // 增强图片 HTML：<a href="..."><img ...></a> 或 <img ...>
    if (s[i] === '<') {
      var linkedImgM = s.slice(i).match(/^<a\s+[^>]*href=(?:"([^"]*)"|'([^']*)')[^>]*>\s*(<img\s+[^>]*?\/?>)\s*<\/a>/i);
      if (linkedImgM) {
        var parsedLinkedImg = parseHtmlImgTag(linkedImgM[3], linkedImgM[1] || linkedImgM[2] || '');
        if (parsedLinkedImg) {
          out.push(parsedLinkedImg);
          i += linkedImgM[0].length;
          continue;
        }
      }
      var plainImgM = s.slice(i).match(/^<img\s+[^>]*?\/?>/i);
      if (plainImgM) {
        var parsedPlainImg = parseHtmlImgTag(plainImgM[0], null);
        if (parsedPlainImg) {
          out.push(parsedPlainImg);
          i += plainImgM[0].length;
          continue;
        }
      }
    }

    // 图片 ![alt](src "title")（含完整历史 Base64）
    if (s[i] === '!' && s[i + 1] === '[') {
      var closeAlt = s.indexOf('](', i + 2);
      if (closeAlt > i + 1) {
        var closeUrl = findMatchingParen(s, closeAlt + 1);
        if (closeUrl > closeAlt + 1) {
          var alt = s.slice(i + 2, closeAlt);
          var rawTarget = s.slice(closeAlt + 2, closeUrl).trim();
          var urlParts = splitLinkTarget(rawTarget);
          if (urlParts.href) {
            out.push({
              type: 'image',
              attrs: { src: urlParts.href, alt: alt || null, title: urlParts.title || null },
            });
            i = closeUrl + 1;
            continue;
          }
        }
      }
    }

    // 链接 [text](href "title")
    if (s[i] === '[') {
      var closeText = s.indexOf('](', i + 1);
      if (closeText > i) {
        var closeHref = findMatchingParen(s, closeText + 1);
        if (closeHref > closeText + 1) {
          var linkLabel = s.slice(i + 1, closeText);
          var linkTarget = splitLinkTarget(s.slice(closeText + 2, closeHref).trim());
          if (linkTarget.href && !/^\s*javascript:/i.test(linkTarget.href)) {
            var linkMark = { type: 'link', attrs: { href: linkTarget.href, target: '_blank', rel: 'noopener noreferrer' } };
            var innerNodes = parseInlineToTiptap(linkLabel, marks.concat([linkMark]));
            out = out.concat(innerNodes);
            i = closeHref + 1;
            continue;
          }
        }
      }
    }

    // 高亮 ==text==
    if (s[i] === '=' && s[i + 1] === '=') {
      var closeHl = s.indexOf('==', i + 2);
      if (closeHl > i + 2 && s.slice(i + 2, closeHl).indexOf('\n') < 0) {
        var hlInner = s.slice(i + 2, closeHl);
        if (/^[\s\u00A0\u200B\uFEFF]+$/.test(hlInner)) {
          i = closeHl + 2;
          continue;
        }
        var hlNodes = parseInlineToTiptap(hlInner, marks.concat([{ type: 'highlight' }]));
        out = out.concat(hlNodes);
        i = closeHl + 2;
        continue;
      }
    }

    // 兼容读取历史 <mark>...</mark> 与带底色 <mark class="cme-bg-...">...</mark>
    if (s[i] === '<' && /^<mark(?:\s+[^>]*)?>/i.test(s.slice(i))) {
      var markMatched = matchBalancedInlineTag(s, i, 'mark');
      if (markMatched) {
        var bgColorId = extractColorIdFromTagAttrs(markMatched.attrs, 'bg');
        var hlMark = bgColorId ? { type: 'highlight', attrs: { color: bgColorId } } : { type: 'highlight' };
        var markNodes = parseInlineToTiptap(markMatched.inner, marks.concat([hlMark]));
        out = out.concat(markNodes);
        i = markMatched.end;
        continue;
      }
    }

    // 字体颜色 / 字号 <span class="cme-fg-... cme-fs-...">...</span>
    if (s[i] === '<' && /^<span\s+[^>]*>/i.test(s.slice(i))) {
      var spanMatched = matchBalancedInlineTag(s, i, 'span');
      if (spanMatched) {
        var fgColorId = extractColorIdFromTagAttrs(spanMatched.attrs, 'fg');
        var fsSize = extractFontSizeFromTagAttrs(spanMatched.attrs);
        if (fgColorId || fsSize) {
          var spanAddedMarks = [];
          if (fgColorId) spanAddedMarks.push({ type: 'textColor', attrs: { color: fgColorId } });
          if (fsSize) spanAddedMarks.push({ type: 'fontSize', attrs: { size: fsSize } });
          var spanNodes = parseInlineToTiptap(spanMatched.inner, marks.concat(spanAddedMarks));
          out = out.concat(spanNodes);
          i = spanMatched.end;
          continue;
        }
      }
    }

    // 软换行 <br> / <br />（常见于 GFM 表格单元格内换行及历史富文本转换）
    if (s[i] === '<' && /^<br\s*\/?>/i.test(s.slice(i))) {
      var brM = s.slice(i).match(/^<br\s*\/?>/i);
      out.push({ type: 'hardBreak' });
      i += brM[0].length;
      continue;
    }

    // 下划线 <u>...</u>（兼容历史富文本与 Word 导入下划线，原样往返）
    if (s[i] === '<' && /^<u(?:\s+[^>]*)?>/i.test(s.slice(i))) {
      var uMatched = matchBalancedInlineTag(s, i, 'u');
      if (uMatched) {
        var uNodes = parseInlineToTiptap(uMatched.inner, marks.concat([{ type: 'underline' }]));
        out = out.concat(uNodes);
        i = uMatched.end;
        continue;
      }
    }

    // 删除线 ~~text~~
    if (s[i] === '~' && s[i + 1] === '~') {
      var closeStrike = s.indexOf('~~', i + 2);
      if (closeStrike > i + 2 && s.slice(i + 2, closeStrike).indexOf('\n') < 0) {
        var stInner = s.slice(i + 2, closeStrike);
        if (/^[\s\u00A0\u200B\uFEFF]+$/.test(stInner)) {
          i = closeStrike + 2;
          continue;
        }
        var stNodes = parseInlineToTiptap(stInner, marks.concat([{ type: 'strike' }]));
        out = out.concat(stNodes);
        i = closeStrike + 2;
        continue;
      }
    }

    // 加粗斜体 ***text***
    if (s[i] === '*' && s[i + 1] === '*' && s[i + 2] === '*' && s[i + 3] !== '*') {
      var closeBoldIt = s.indexOf('***', i + 3);
      if (closeBoldIt > i + 3 && s.slice(i + 3, closeBoldIt).indexOf('\n') < 0) {
        var biInner = s.slice(i + 3, closeBoldIt);
        if (/^[\s\u00A0\u200B\uFEFF]+$/.test(biInner)) {
          i = closeBoldIt + 3;
          continue;
        }
        var biNodes = parseInlineToTiptap(biInner, marks.concat([{ type: 'bold' }, { type: 'italic' }]));
        out = out.concat(biNodes);
        i = closeBoldIt + 3;
        continue;
      }
    }

    // 加粗 **text**
    if (s[i] === '*' && s[i + 1] === '*' && s[i + 2] !== '*') {
      var closeBold = s.indexOf('**', i + 2);
      if (closeBold > i + 2 && s.slice(i + 2, closeBold).indexOf('\n') < 0) {
        var boldInner = s.slice(i + 2, closeBold);
        if (/^[\s\u00A0\u200B\uFEFF]+$/.test(boldInner)) {
          i = closeBold + 2;
          continue;
        }
        var bNodes = parseInlineToTiptap(boldInner, marks.concat([{ type: 'bold' }]));
        out = out.concat(bNodes);
        i = closeBold + 2;
        continue;
      }
    }

    // 斜体 *text*
    if (s[i] === '*' && s[i + 1] !== '*' && s[i + 1] && !/\s/.test(s[i + 1])) {
      var closeIt = findSingleDelim(s, '*', i + 1);
      if (closeIt > i + 1 && s.slice(i + 1, closeIt).indexOf('\n') < 0) {
        var itNodes = parseInlineToTiptap(s.slice(i + 1, closeIt), marks.concat([{ type: 'italic' }]));
        out = out.concat(itNodes);
        i = closeIt + 1;
        continue;
      }
    }

    pushText(out, s[i], marks);
    i += 1;
  }

  return out;
}

function matchBalancedInlineTag(s, startIdx, tagName) {
  var openRe = new RegExp('^<' + tagName + '(\\s+[^>]*)?>', 'i');
  var openM = s.slice(startIdx).match(openRe);
  if (!openM) return null;
  var innerStart = startIdx + openM[0].length;
  var tokenRe = new RegExp('<(\\/?)' + tagName + '(?:\\s+[^>]*)?>', 'gi');
  tokenRe.lastIndex = innerStart;
  var depth = 1;
  var m;
  while ((m = tokenRe.exec(s)) !== null) {
    if (m[1] === '/') {
      depth -= 1;
      if (depth === 0) {
        return {
          attrs: openM[1] || '',
          inner: s.slice(innerStart, m.index),
          end: tokenRe.lastIndex,
        };
      }
    } else {
      depth += 1;
    }
  }
  return null;
}

function extractColorIdFromTagAttrs(attrStr, kind) {
  var raw = String(attrStr || '');
  if (!raw) return null;
  var dataRe = kind === 'fg'
    ? /\bdata-cme-fg\s*=\s*["']?([a-z0-9-]+)["']?/i
    : /\bdata-cme-bg\s*=\s*["']?([a-z0-9-]+)["']?/i;
  var dm = raw.match(dataRe);
  if (dm) {
    var fromData = normalizeColorId(dm[1]);
    if (fromData) return fromData;
  }
  var clsRe = kind === 'fg'
    ? /\bcme-fg-([a-z0-9-]+)\b/i
    : /\bcme-bg-([a-z0-9-]+)\b/i;
  var cm = raw.match(clsRe);
  if (cm) {
    var fromCls = normalizeColorId(cm[1]);
    if (fromCls) return fromCls;
  }
  return null;
}

function findMatchingParen(s, openIdx) {
  var depth = 0;
  for (var i = openIdx; i < s.length; i++) {
    if (s[i] === '\\') { i += 1; continue; }
    if (s[i] === '(') depth += 1;
    else if (s[i] === ')') {
      depth -= 1;
      if (depth === 0) return i;
    } else if (s[i] === '\n') {
      return -1;
    }
  }
  return -1;
}

function findSingleDelim(s, ch, startIdx) {
  for (var i = startIdx; i < s.length; i++) {
    if (s[i] === '\\') { i += 1; continue; }
    if (s[i] === ch && s[i - 1] !== ch && !/\s/.test(s[i - 1])) {
      if (s[i + 1] !== ch) {
        return i;
      }
      // 兼容紧邻斜体后接加粗（如 *斜体***加粗**）：若后续存在成对双星号闭合，则首位 * 用于闭合斜体
      if (s[i + 1] === ch && s[i + 2] === ch && s[i + 3] !== ch) {
        var restClose = s.indexOf(ch + ch, i + 3);
        if (restClose > i + 3 && s.slice(i + 3, restClose).indexOf('\n') < 0) {
          return i;
        }
      }
    }
  }
  return -1;
}

function splitLinkTarget(raw) {
  var m = raw.match(/^(\S+?)(?:\s+"([^"]*)")?$/);
  if (!m) return { href: raw, title: '' };
  return { href: m[1].replace(/^<|>$/g, ''), title: m[2] || '' };
}

function normalizeTableCellInlineSrc(rawCell) {
  var str = String(rawCell == null ? '' : rawCell).trim();
  if (!str) return '';
  // 防御性剥离误入表格单元格的块级 <p ...>...</p> / <div>...</div> 包裹（保留内部行内格式与段落换行）
  if (/<\/?(?:p|div)\b/i.test(str)) {
    str = str
      .replace(/<\/(?:p|div)>\s*(?:<br\s*\/?>\s*)*<(?:p|div)(?:\s+[^>]*)?>/gi, '<br>')
      .replace(/<\/(?:p|div)>\s*(?:<br\s*\/?>\s*)+/gi, '<br>')
      .replace(/(?:<br\s*\/?>\s*)+<(?:p|div)(?:\s+[^>]*)?>/gi, '<br>')
      .replace(/<(?:p|div)(?:\s+[^>]*)?>/gi, '')
      .replace(/<\/(?:p|div)>/gi, '<br>')
      .replace(/^(?:<br\s*\/?>)+|(?:<br\s*\/?>)+$/gi, '');
  }
  return str;
}

function decodeHtmlTableEntities(str) {
  return String(str == null ? '' : str)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

function decodeTextNodesEntities(nodes) {
  if (!Array.isArray(nodes)) return [];
  for (var i = 0; i < nodes.length; i++) {
    var n = nodes[i];
    if (n && n.type === 'text' && typeof n.text === 'string' && n.text.indexOf('&') >= 0) {
      n.text = decodeHtmlTableEntities(n.text);
    }
  }
  return nodes;
}

function mergeInlineMarks(baseMarks, extraMarks) {
  if (!baseMarks || !baseMarks.length) return extraMarks ? extraMarks.slice() : [];
  if (!extraMarks || !extraMarks.length) return baseMarks.slice();
  var out = baseMarks.slice();
  for (var i = 0; i < extraMarks.length; i++) {
    var em = extraMarks[i];
    if (!out.some(function (bm) { return bm.type === em.type; })) {
      out.push(em);
    }
  }
  return out;
}

function appendInlineWithMarks(target, nodes, inheritedMarks) {
  if (!Array.isArray(nodes) || !nodes.length) return;
  for (var i = 0; i < nodes.length; i++) {
    var n = nodes[i];
    if (!n) continue;
    if (n.type === 'text' && inheritedMarks && inheritedMarks.length) {
      var merged = mergeInlineMarks(n.marks || [], inheritedMarks);
      target.push(merged.length ? { type: 'text', text: n.text, marks: merged } : { type: 'text', text: n.text });
    } else {
      target.push(n);
    }
  }
}

function parseHtmlTableCellInlineRecursive(str, inheritedMarks) {
  var out = [];
  var i = 0;
  var len = str.length;
  var buf = '';

  function flushBuf() {
    if (!buf) return;
    var parsed = decodeTextNodesEntities(parseInlineToTiptap(buf));
    appendInlineWithMarks(out, parsed, inheritedMarks);
    buf = '';
  }

  while (i < len) {
    if (str[i] === '<') {
      // 1. <br> / <br />
      var brM = str.slice(i).match(/^<br\s*\/?>/i);
      if (brM) {
        flushBuf();
        out.push({ type: 'hardBreak' });
        i += brM[0].length;
        continue;
      }
      // 2. 支持任意嵌套的语义 HTML 行内标签（含跨 <br> 与多 mark 叠加）
      var tagOpenM = str.slice(i).match(/^<(strong|b|em|i|s|del|u|code|mark|span|a)(?=\s|>)/i);
      if (tagOpenM) {
        var tagName = tagOpenM[1].toLowerCase();
        var balanced = matchBalancedInlineTag(str, i, tagName);
        if (balanced) {
          flushBuf();
          var nextMarks = inheritedMarks ? inheritedMarks.slice() : [];
          var isCodeTag = false;
          if (tagName === 'strong' || tagName === 'b') {
            nextMarks = mergeInlineMarks(nextMarks, [{ type: 'bold' }]);
          } else if (tagName === 'em' || tagName === 'i') {
            nextMarks = mergeInlineMarks(nextMarks, [{ type: 'italic' }]);
          } else if (tagName === 's' || tagName === 'del') {
            nextMarks = mergeInlineMarks(nextMarks, [{ type: 'strike' }]);
          } else if (tagName === 'u') {
            nextMarks = mergeInlineMarks(nextMarks, [{ type: 'underline' }]);
          } else if (tagName === 'code') {
            nextMarks = mergeInlineMarks(nextMarks, [{ type: 'code' }]);
            isCodeTag = true;
          } else if (tagName === 'mark') {
            var bgId = extractColorIdFromTagAttrs(balanced.attrs, 'bg');
            nextMarks = mergeInlineMarks(nextMarks, [bgId ? { type: 'highlight', attrs: { color: bgId } } : { type: 'highlight' }]);
          } else if (tagName === 'span') {
            var fgId = extractColorIdFromTagAttrs(balanced.attrs, 'fg');
            var fsId = extractFontSizeFromTagAttrs(balanced.attrs);
            if (fgId) nextMarks = mergeInlineMarks(nextMarks, [{ type: 'textColor', attrs: { color: fgId } }]);
            if (fsId) nextMarks = mergeInlineMarks(nextMarks, [{ type: 'fontSize', attrs: { size: fsId } }]);
          } else if (tagName === 'a') {
            var hrefM = balanced.attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
            var rawHref = hrefM ? decodeHtmlTableEntities(hrefM[1] !== undefined ? hrefM[1] : (hrefM[2] !== undefined ? hrefM[2] : (hrefM[3] || ''))).trim() : '';
            if (/^(?:https?:\/\/|mailto:|\/)/i.test(rawHref)) {
              nextMarks = mergeInlineMarks(nextMarks, [{ type: 'link', attrs: { href: rawHref } }]);
            }
          }
          if (isCodeTag) {
            // <code> 内保持代码字面量，仅拆 <br> 与解码 HTML 实体，避免误解析 Markdown 星号
            var codeParts = balanced.inner.split(/<br\s*\/?>/i);
            for (var cp = 0; cp < codeParts.length; cp++) {
              if (cp > 0) out.push({ type: 'hardBreak' });
              var codeTxt = decodeHtmlTableEntities(codeParts[cp]);
              if (codeTxt) {
                out.push({ type: 'text', text: codeTxt, marks: nextMarks });
              }
            }
          } else {
            var innerNodes = parseHtmlTableCellInlineRecursive(balanced.inner, nextMarks);
            for (var inIdx = 0; inIdx < innerNodes.length; inIdx++) {
              out.push(innerNodes[inIdx]);
            }
          }
          i = balanced.end;
          continue;
        }
      }
    }
    buf += str[i];
    i += 1;
  }
  flushBuf();
  return out;
}

function parseHtmlTableCellInline(rawHtml) {
  var s = normalizeTableCellInlineSrc(rawHtml);
  if (!s || /^(&nbsp;|\s)+$/i.test(s)) return [];
  s = s.replace(/&nbsp;/gi, ' ').trim();
  if (!s) return [];
  return parseHtmlTableCellInlineRecursive(s, []);
}

function parseHtmlTableCellAttrs(rawAttrs) {
  var attrStr = String(rawAttrs || '').trim();
  if (!attrStr) return { ok: true, colspan: 1, rowspan: 1, textAlign: null };
  var colspan = 1;
  var rowspan = 1;
  var textAlign = null;
  var re = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  var consumed = 0;
  var m;
  while ((m = re.exec(attrStr)) !== null) {
    if (attrStr.slice(consumed, m.index).trim()) return { ok: false };
    consumed = re.lastIndex;
    var name = m[1].toLowerCase();
    var val = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : (m[4] || ''));
    if (name === 'colspan') {
      var cs = parseInt(val, 10);
      if (!isFinite(cs) || cs < 1 || cs > 50) return { ok: false };
      colspan = cs;
    } else if (name === 'rowspan') {
      var rs = parseInt(val, 10);
      if (!isFinite(rs) || rs < 1 || rs > 100) return { ok: false };
      rowspan = rs;
    } else if (name === 'class') {
      var clsTokens = val.trim().split(/\s+/).filter(Boolean);
      for (var ci = 0; ci < clsTokens.length; ci++) {
        var cm = clsTokens[ci].match(/^cme-align-(left|center|right|justify)$/i);
        if (!cm) return { ok: false };
        if (cm[1].toLowerCase() !== 'left') textAlign = cm[1].toLowerCase();
      }
    } else if (name === 'data-cme-align' || name === 'align') {
      var al = val.trim().toLowerCase();
      if (al === 'center' || al === 'right' || al === 'justify') textAlign = al;
      else if (al !== 'left' && al !== '') return { ok: false };
    } else {
      return { ok: false };
    }
  }
  if (attrStr.slice(consumed).trim()) return { ok: false };
  return { ok: true, colspan: colspan, rowspan: rowspan, textAlign: textAlign };
}

/**
 * 尝试将干净的原生 HTML <table>（含 colspan / rowspan 合并单元格）解析为原生可编辑的 Tiptap table 节点；
 * 若包含嵌套表格、自定义 style/复杂块标签或非法网格跨度，则返回 null 退回 rawMarkdownBlock 无损保护。
 */
function tryParseEditableHtmlTable(body) {
  var trimmed = String(body == null ? '' : body).trim();
  var outerM = trimmed.match(/^<table(\s+[^>]*)?>([\s\S]*)<\/table>$/i);
  if (!outerM) return null;
  var tableAttr = String(outerM[1] || '').trim();
  if (tableAttr) return null;
  var inner = outerM[2];
  // 含嵌套表格、脚本、复杂块级标签或内联样式时保持 rawMarkdownBlock 原样保护
  if (/<(?:table|script|iframe|style|svg|form|object|embed|ul|ol|blockquote|pre|h[1-6]|img|video|audio|colgroup|caption)\b/i.test(inner)) {
    return null;
  }
  if (/\s(?:style|on[a-z]+)\s*=/i.test(inner)) {
    return null;
  }
  var stripped = inner.replace(/<\/?(?:thead|tbody|tfoot)\s*>/gi, '');
  var rowRe = /<tr(\s+[^>]*)?>([\s\S]*?)<\/tr>/gi;
  var rowsMeta = [];
  var lastRowEnd = 0;
  var rm;
  while ((rm = rowRe.exec(stripped)) !== null) {
    if (stripped.slice(lastRowEnd, rm.index).trim()) return null;
    if (rm[1] && rm[1].trim()) return null;
    lastRowEnd = rowRe.lastIndex;
    var rowHtml = rm[2];
    var cellRe = /<(th|td)(\s+[^>]*)?>([\s\S]*?)<\/\1>/gi;
    var rowCells = [];
    var lastCellEnd = 0;
    var cm;
    while ((cm = cellRe.exec(rowHtml)) !== null) {
      if (rowHtml.slice(lastCellEnd, cm.index).trim()) return null;
      lastCellEnd = cellRe.lastIndex;
      var parsedAttr = parseHtmlTableCellAttrs(cm[2]);
      if (!parsedAttr.ok) return null;
      rowCells.push({
        type: cm[1].toLowerCase() === 'th' ? 'tableHeader' : 'tableCell',
        colspan: parsedAttr.colspan,
        rowspan: parsedAttr.rowspan,
        textAlign: parsedAttr.textAlign,
        rawHtml: cm[3],
      });
    }
    if (rowHtml.slice(lastCellEnd).trim()) return null;
    if (!rowCells.length) return null;
    rowsMeta.push(rowCells);
  }
  if (stripped.slice(lastRowEnd).trim()) return null;
  if (!rowsMeta.length) return null;

  // 校验 ProseMirror 矩形表格网格几何合法性（防 rowspan 越界或列宽参差导致 prosemirror-tables 异常）
  var rowCount = rowsMeta.length;
  var occupied = [];
  for (var ri = 0; ri < rowCount; ri++) occupied.push({});
  var expectedCols = -1;
  for (var r = 0; r < rowCount; r++) {
    var col = 0;
    var cells = rowsMeta[r];
    for (var ci = 0; ci < cells.length; ci++) {
      while (occupied[r][col]) col += 1;
      var cell = cells[ci];
      if (r + cell.rowspan > rowCount) return null;
      for (var dr = 0; dr < cell.rowspan; dr++) {
        for (var dc = 0; dc < cell.colspan; dc++) {
          if (occupied[r + dr][col + dc]) return null;
          occupied[r + dr][col + dc] = true;
        }
      }
      col += cell.colspan;
    }
    while (occupied[r][col]) col += 1;
    if (col < 1 || col > 50) return null;
    if (expectedCols < 0) expectedCols = col;
    else if (col !== expectedCols) return null;
  }

  var tiptapRows = rowsMeta.map(function (cells) {
    return {
      type: 'tableRow',
      content: cells.map(function (c) {
        var cellAttrs = {};
        if (c.colspan > 1) cellAttrs.colspan = c.colspan;
        if (c.rowspan > 1) cellAttrs.rowspan = c.rowspan;
        if (c.textAlign) cellAttrs.textAlign = c.textAlign;
        var inlineNodes = parseHtmlTableCellInline(c.rawHtml);
        var cellNode = {
          type: c.type,
          content: [{ type: 'paragraph', content: inlineNodes }],
        };
        if (Object.keys(cellAttrs).length > 0) cellNode.attrs = cellAttrs;
        return cellNode;
      }),
    };
  });
  return { type: 'table', content: tiptapRows };
}

// ---------- 3. Markdown -> Tiptap Document JSON（含顶层块切片锚定） ----------
function blockToTiptapNode(blk) {
  var body = blk.body;
  var node = null;

  if (blk.kind === 'empty' || blk.kind === 'empty_line') {
    node = { type: 'paragraph', content: [] };
  } else if (blk.kind === 'aligned_block') {
    var sb = parseStyledBlockLine(body);
    var tag = sb ? sb.tag : 'p';
    var innerMd = sb ? sb.inner : body;
    var blockAttrs = {};
    if (sb && sb.textAlign) blockAttrs.textAlign = sb.textAlign;
    if (sb && sb.lineHeight) blockAttrs.lineHeight = sb.lineHeight;
    if (tag[0] === 'h') {
      var alv = Math.min(Math.max(parseInt(tag.slice(1), 10) || 1, 1), 6);
      node = { type: 'heading', attrs: Object.assign({ level: alv }, blockAttrs), content: parseInlineToTiptap(innerMd) };
    } else {
      node = { type: 'paragraph', attrs: blockAttrs, content: parseInlineToTiptap(innerMd) };
    }
  } else if (blk.kind === 'heading') {
    var hm = body.match(/^\s{0,3}(#{1,6})(?:\s+(.*?))?\s*$/);
    var level = hm ? Math.min(Math.max(hm[1].length, 1), 6) : 1;
    var text = hm && hm[2] ? hm[2].replace(/\s+#+\s*$/, '') : '';
    var content = parseInlineToTiptap(text);
    node = { type: 'heading', attrs: { level: level }, content: content };
  } else if (blk.kind === 'hr') {
    node = { type: 'horizontalRule' };
  } else if (blk.kind === 'code_fence') {
    var codeLines = body.split(/\r?\n/);
    var first = codeLines[0] || '';
    var fm = first.match(/^\s{0,3}(?:`{3,}|~{3,})(.*)$/);
    var lang = fm ? fm[1].trim().split(/\s+/)[0] : '';
    var lastIdx = codeLines.length - 1;
    var hasClose = lastIdx > 0 && /^\s{0,3}(?:`{3,}|~{3,})\s*$/.test(codeLines[lastIdx]);
    var inner = codeLines.slice(1, hasClose ? lastIdx : codeLines.length).join('\n');
    node = {
      type: 'codeBlock',
      attrs: { language: lang || null },
      content: inner ? [{ type: 'text', text: inner }] : [],
    };
  } else if (blk.kind === 'math_block') {
    var trimmed = body.trim();
    var latex = trimmed.replace(/^\$\$\s*/, '').replace(/\s*\$\$$/, '');
    node = { type: 'mathBlock', attrs: { latex: latex } };
  } else if (blk.kind === 'video_embed') {
    var parsedVid = mdMedia && mdMedia.parseVideoDirectiveLine ? mdMedia.parseVideoDirectiveLine(body.trim()) : null;
    node = {
      type: 'videoEmbed',
      attrs: {
        url: parsedVid ? parsedVid.url : body.trim(),
        title: parsedVid ? parsedVid.title : '',
        poster: parsedVid ? (parsedVid.poster || '') : '',
        provider: parsedVid && parsedVid.media ? parsedVid.media.provider : 'external',
        providerLabel: parsedVid && parsedVid.media ? parsedVid.media.providerLabel : '外部视频',
      },
    };
  } else if (blk.kind === 'footnote_def') {
    var fnM = body.match(/^\[\^([A-Za-z0-9_-]+)\]:\s*([\s\S]*)$/);
    node = {
      type: 'footnoteDef',
      attrs: {
        id: fnM ? fnM[1] : '1',
        text: fnM ? fnM[2] : body,
      },
    };
  } else if (blk.kind === 'raw_block') {
    node = tryParseEditableHtmlTable(body) || { type: 'rawMarkdownBlock', attrs: { rawText: body } };
  } else if (blk.kind === 'callout') {
    var cLines = body.split(/\r?\n/);
    var headM = cLines[0].match(/^\s{0,3}>\s*\[!(TIP|NOTE|WARNING|CAUTION|IMPORTANT)\]\s*$/i);
    var calloutType = headM ? (CALLOUT_TYPES[headM[1].toUpperCase()] || 'tip') : 'tip';
    var innerText = cLines.slice(1).map(function (l) { return l.replace(/^\s{0,3}>\s?/, ''); }).join('\n');
    var paras = innerText.split(/\n{2,}/).map(function (p) {
      return { type: 'paragraph', content: parseInlineToTiptap(p) };
    });
    if (!paras.length) paras.push({ type: 'paragraph', content: [] });
    node = { type: 'callout', attrs: { calloutType: calloutType }, content: paras };
  } else if (blk.kind === 'blockquote') {
    var bqText = body.split(/\r?\n/).map(function (l) { return l.replace(/^\s{0,3}>\s?/, ''); }).join('\n');
    var bqParas = bqText.split(/\n{2,}/).map(function (p) {
      return { type: 'paragraph', content: parseInlineToTiptap(p) };
    });
    if (!bqParas.length) bqParas.push({ type: 'paragraph', content: [] });
    node = { type: 'blockquote', content: bqParas };
  } else if (blk.kind === 'gfm_table') {
    var tLines = body.split(/\r?\n/);
    var headerCells = splitTableRow(tLines[0]);
    var colCount = headerCells.length;
    var alignCells = splitTableRow(tLines[1] || '');
    var colAligns = [];
    for (var ci = 0; ci < colCount; ci++) {
      var rawDelim = String(alignCells[ci] || '').trim();
      if (/^:-+:$/.test(rawDelim)) colAligns.push('center');
      else if (/^-+:$/.test(rawDelim)) colAligns.push('right');
      else colAligns.push(null);
    }
    var rows = [];
    rows.push({
      type: 'tableRow',
      content: headerCells.map(function (c, idx) {
        var cellAttrs = colAligns[idx] ? { textAlign: colAligns[idx] } : undefined;
        var cellNode = { type: 'tableHeader', content: [{ type: 'paragraph', content: parseInlineToTiptap(normalizeTableCellInlineSrc(c)) }] };
        if (cellAttrs) cellNode.attrs = cellAttrs;
        return cellNode;
      }),
    });
    for (var r = 2; r < tLines.length; r++) {
      var cells = splitTableRow(tLines[r]);
      while (cells.length < colCount) cells.push('');
      rows.push({
        type: 'tableRow',
        content: cells.slice(0, colCount).map(function (c, idx) {
          var cellAttrs = colAligns[idx] ? { textAlign: colAligns[idx] } : undefined;
          var cellNode = { type: 'tableCell', content: [{ type: 'paragraph', content: parseInlineToTiptap(normalizeTableCellInlineSrc(c)) }] };
          if (cellAttrs) cellNode.attrs = cellAttrs;
          return cellNode;
        }),
      });
    }
    node = { type: 'table', content: rows };
  } else if (blk.kind === 'task_list' || blk.kind === 'bullet_list' || blk.kind === 'ordered_list') {
    node = parseListLinesToTiptap(body.split(/\r?\n/), blk.kind);
  } else {
    node = { type: 'paragraph', content: parseInlineToTiptap(body) };
  }

  return attachRawAnchor(node, blk.lead, blk.body, blk.trail);
}

function markdownToTiptapDoc(md) {
  var src = String(md == null ? '' : md);
  if (!src) {
    return { type: 'doc', content: [{ type: 'paragraph', content: [] }] };
  }
  var blocks = tokenizeTopLevelBlocks(src);
  var content = blocks.map(blockToTiptapNode);
  if (!content.length) content.push({ type: 'paragraph', content: [] });
  return { type: 'doc', content: content };
}

// ---------- 4. Tiptap JSON -> Markdown（未触碰块 100% 回放原切片，仅重序列化改动块） ----------
function serializeInlineNodes(nodes) {
  if (!Array.isArray(nodes) || !nodes.length) return '';
  var out = '';
  for (var i = 0; i < nodes.length; i++) {
    var n = nodes[i];
    if (!n) continue;
    if (n.type === 'hardBreak') {
      out += '\n';
    } else if (n.type === 'mathInline') {
      out += '$' + String((n.attrs && n.attrs.latex) || '') + '$';
    } else if (n.type === 'footnoteRef') {
      out += '[^' + String((n.attrs && n.attrs.id) || '1') + ']';
    } else if (n.type === 'image') {
      out += serializeImageNode(n);
    } else if (n.type === 'text') {
      out += applyMarks(n.text || '', n.marks || []);
    }
  }
  return out;
}

function wrapMarkdownDelim(str, delim) {
  var raw = String(str);
  var m = raw.match(/^([\s\u00A0\u200B\uFEFF]*)([\s\S]*?)([\s\u00A0\u200B\uFEFF]*)$/);
  if (!m || !m[2]) return raw;
  return m[1] + delim + m[2] + delim + m[3];
}

function applyMarks(text, marks) {
  if (!marks || !marks.length) return text;
  var s = String(text);
  var hasCode = marks.some(function (m) { return m.type === 'code'; });
  if (hasCode) {
    var fence = s.indexOf('`') >= 0 ? '``' : '`';
    s = fence + s + fence;
  }
  for (var i = 0; i < marks.length; i++) {
    var m = marks[i];
    if (m.type === 'code') continue;
    if (m.type === 'bold') s = wrapMarkdownDelim(s, '**');
    else if (m.type === 'italic') s = wrapMarkdownDelim(s, '*');
    else if (m.type === 'underline') s = '<u>' + s + '</u>';
    else if (m.type === 'strike') s = wrapMarkdownDelim(s, '~~');
    else if (m.type === 'highlight') {
      var bgId = m.attrs && m.attrs.color ? normalizeColorId(m.attrs.color) : null;
      s = bgId ? '<mark class="cme-bg-' + bgId + '">' + s + '</mark>' : wrapMarkdownDelim(s, '==');
    } else if (m.type === 'textColor') {
      var fgId = m.attrs && m.attrs.color ? normalizeColorId(m.attrs.color) : null;
      if (fgId) s = '<span class="cme-fg-' + fgId + '">' + s + '</span>';
    } else if (m.type === 'fontSize') {
      var fsVal = m.attrs && m.attrs.size ? normalizeFontSize(m.attrs.size) : null;
      if (fsVal) s = '<span class="cme-fs-' + fsVal + '">' + s + '</span>';
    } else if (m.type === 'link') {
      var href = (m.attrs && m.attrs.href) || '';
      s = '[' + s + '](' + href + ')';
    }
  }
  return s;
}

function measureIndentWidth(line) {
  var w = 0;
  for (var i = 0; i < line.length; i++) {
    if (line[i] === ' ') w += 1;
    else if (line[i] === '\t') w += 2;
    else break;
  }
  return w;
}

function matchAnyListItem(line) {
  var taskM = line.match(/^([ \t]*)[-*+]\s+\[([ xX])\]\s+(.*)$/);
  if (taskM) {
    return {
      kind: 'task_list',
      indent: measureIndentWidth(taskM[1]),
      checked: taskM[2].toLowerCase() === 'x',
      text: taskM[3],
    };
  }
  var ordM = line.match(/^([ \t]*)\d{1,9}[.)]\s+(.*)$/);
  if (ordM) {
    return {
      kind: 'ordered_list',
      indent: measureIndentWidth(ordM[1]),
      checked: false,
      text: ordM[2],
    };
  }
  var bulM = line.match(/^([ \t]*)[-*+]\s+(.*)$/);
  if (bulM) {
    return {
      kind: 'bullet_list',
      indent: measureIndentWidth(bulM[1]),
      checked: false,
      text: bulM[2],
    };
  }
  return null;
}

function parseListLinesToTiptap(lines, fallbackKind) {
  var nonEmpty = (lines || []).filter(function (l) { return l !== undefined; });
  if (!nonEmpty.length) {
    return { type: fallbackKind === 'ordered_list' ? 'orderedList' : (fallbackKind === 'task_list' ? 'taskList' : 'bulletList'), content: [] };
  }
  var firstMatch = matchAnyListItem(nonEmpty[0]);
  var baseIndent = firstMatch ? firstMatch.indent : 0;
  var listKind = firstMatch ? firstMatch.kind : (fallbackKind || 'bullet_list');

  var entries = [];
  var cur = null;
  for (var i = 0; i < nonEmpty.length; i++) {
    var line = nonEmpty[i];
    var m = matchAnyListItem(line);
    if (m && m.indent <= baseIndent) {
      if (cur) entries.push(cur);
      cur = { checked: m.checked, textLines: [m.text], subLines: [] };
    } else if (m && m.indent > baseIndent && cur) {
      cur.subLines.push(line);
    } else if (cur) {
      if (cur.subLines.length) {
        cur.subLines.push(line);
      } else {
        cur.textLines.push(line.replace(/^[ \t]{1,4}/, ''));
      }
    }
  }
  if (cur) entries.push(cur);

  var itemType = listKind === 'task_list' ? 'taskItem' : 'listItem';
  var listType = listKind === 'task_list' ? 'taskList' : (listKind === 'ordered_list' ? 'orderedList' : 'bulletList');

  return {
    type: listType,
    content: entries.map(function (entry) {
      var children = [{ type: 'paragraph', content: parseInlineToTiptap(entry.textLines.join('\n')) }];
      if (entry.subLines.length) {
        var subGroups = [];
        var firstSub = matchAnyListItem(entry.subLines[0]);
        var subBaseIndent = firstSub ? firstSub.indent : baseIndent + 2;
        var curSubKind = firstSub ? firstSub.kind : 'bullet_list';
        var curGroup = [];
        for (var si = 0; si < entry.subLines.length; si++) {
          var sl = entry.subLines[si];
          var sm = matchAnyListItem(sl);
          if (sm && sm.indent <= subBaseIndent && sm.kind !== curSubKind && curGroup.length) {
            subGroups.push({ kind: curSubKind, lines: curGroup });
            curSubKind = sm.kind;
            curGroup = [sl];
          } else {
            curGroup.push(sl);
          }
        }
        if (curGroup.length) subGroups.push({ kind: curSubKind, lines: curGroup });
        for (var gi = 0; gi < subGroups.length; gi++) {
          children.push(parseListLinesToTiptap(subGroups[gi].lines, subGroups[gi].kind));
        }
      }
      var itemNode = { type: itemType, content: children };
      if (listKind === 'task_list') itemNode.attrs = { checked: !!entry.checked };
      return itemNode;
    }),
  };
}

function escapePlainParagraphLine(line) {
  if (!line) return line;
  if (/^([ \t]{0,3})([-*+])(?=[ \t]|$)/.test(line)) {
    return line.replace(/^([ \t]{0,3})([-*+])(?=[ \t]|$)/, '$1\\$2');
  }
  if (/^([ \t]{0,3}\d{1,9})([.)])(?=[ \t]|$)/.test(line)) {
    return line.replace(/^([ \t]{0,3}\d{1,9})([.)])(?=[ \t]|$)/, '$1\\$2');
  }
  if (/^([ \t]{0,3})(#{1,6})(?=[ \t]|$)/.test(line)) {
    return line.replace(/^([ \t]{0,3})(#{1,6})(?=[ \t]|$)/, '$1\\$2');
  }
  if (/^([ \t]{0,3})>/.test(line)) {
    return line.replace(/^([ \t]{0,3})>/, '$1\\>');
  }
  return line;
}

function serializeListItemBlocks(blocks, indent) {
  var list = blocks || [];
  if (!list.length) return '';
  var outLines = [];
  for (var i = 0; i < list.length; i++) {
    var serialized = serializeBlockNode(list[i]);
    var subLines = serialized.split('\n');
    for (var j = 0; j < subLines.length; j++) {
      if (i === 0 && j === 0) {
        outLines.push(subLines[j]);
      } else {
        outLines.push(subLines[j] ? (indent + subLines[j]) : '');
      }
    }
  }
  return outLines.join('\n');
}

function serializeBlockNode(node) {
  if (!node) return '';
  switch (node.type) {
    case 'paragraph': {
      var pText = serializeInlineNodes(node.content || []);
      var pAlign = node.attrs && node.attrs.textAlign;
      var pLhCls = lineHeightToClass(node.attrs && node.attrs.lineHeight);
      var pClasses = [];
      if (pAlign === 'center' || pAlign === 'right' || pAlign === 'justify') pClasses.push('cme-align-' + pAlign);
      if (pLhCls) pClasses.push(pLhCls);
      if (pClasses.length) {
        return '<p class="' + pClasses.join(' ') + '">' + pText + '</p>';
      }
      if (/^[\u00A0\u200B\uFEFF]+$/.test(pText)) return '';
      if (!pText) return '';
      return pText.split('\n').map(escapePlainParagraphLine).join('\n');
    }
    case 'heading': {
      var lv = Math.min(Math.max(Number((node.attrs && node.attrs.level) || 1), 1), 6);
      var hText = serializeInlineNodes(node.content || []);
      var hAlign = node.attrs && node.attrs.textAlign;
      var hLhCls = lineHeightToClass(node.attrs && node.attrs.lineHeight);
      var hClasses = [];
      if (hAlign === 'center' || hAlign === 'right' || hAlign === 'justify') hClasses.push('cme-align-' + hAlign);
      if (hLhCls) hClasses.push(hLhCls);
      if (hClasses.length) {
        return '<h' + lv + ' class="' + hClasses.join(' ') + '">' + hText + '</h' + lv + '>';
      }
      return '#'.repeat(lv) + ' ' + hText;
    }
    case 'horizontalRule':
      return '---';
    case 'image':
      return serializeImageNode(node);
    case 'codeBlock': {
      var lang = (node.attrs && node.attrs.language) || '';
      var code = (node.content || []).map(function (c) { return c.text || ''; }).join('');
      var tick = code.indexOf('```') >= 0 ? '~~~~' : '```';
      return tick + lang + '\n' + code + '\n' + tick;
    }
    case 'mathBlock': {
      var latex = String((node.attrs && node.attrs.latex) || '').trim();
      return '$$\n' + latex + '\n$$';
    }
    case 'videoEmbed': {
      var url = String((node.attrs && node.attrs.url) || '').trim();
      var title = String((node.attrs && node.attrs.title) || '').trim();
      var poster = String((node.attrs && node.attrs.poster) || '').trim();
      if (mdMedia && typeof mdMedia.formatVideoDirective === 'function') {
        var formatted = mdMedia.formatVideoDirective(url, title, poster);
        if (formatted) return formatted;
      }
      var fallbackDir = '@[video](' + url;
      if (title) fallbackDir += ' "' + title + '"';
      if (poster) fallbackDir += ' poster="' + poster + '"';
      return fallbackDir + ')';
    }
    case 'footnoteDef': {
      var fid = String((node.attrs && node.attrs.id) || '1');
      var ftext = String((node.attrs && node.attrs.text) || '');
      return '[^' + fid + ']: ' + ftext;
    }
    case 'rawMarkdownBlock':
      return String((node.attrs && node.attrs.rawText) || '');
    case 'callout': {
      var ct = String((node.attrs && node.attrs.calloutType) || 'tip').toUpperCase();
      var innerParas = (node.content || []).map(function (p) { return serializeBlockNode(p); });
      var innerLines = innerParas.join('\n\n').split('\n').map(function (l) { return '> ' + l; });
      return '> [!' + ct + ']\n' + innerLines.join('\n');
    }
    case 'blockquote': {
      var bqParas = (node.content || []).map(function (p) { return serializeBlockNode(p); });
      return bqParas.join('\n\n').split('\n').map(function (l) { return '> ' + l; }).join('\n');
    }
    case 'bulletList': {
      return (node.content || []).map(function (item) {
        return '- ' + serializeListItemBlocks(item.content, '  ');
      }).join('\n');
    }
    case 'orderedList': {
      return (node.content || []).map(function (item, idx) {
        var prefix = (idx + 1) + '. ';
        var indent = ' '.repeat(prefix.length);
        return prefix + serializeListItemBlocks(item.content, indent);
      }).join('\n');
    }
    case 'taskList': {
      return (node.content || []).map(function (item) {
        var mark = item.attrs && item.attrs.checked ? '[x]' : '[ ]';
        return '- ' + mark + ' ' + serializeListItemBlocks(item.content, '  ');
      }).join('\n');
    }
    case 'table': {
      var rawRows = node.content || [];
      if (!rawRows.length) return '';
      var hasMergedCells = rawRows.some(function (row) {
        return (row.content || []).some(function (cell) {
          var a = cell && cell.attrs;
          return a && ((a.colspan && a.colspan > 1) || (a.rowspan && a.rowspan > 1));
        });
      });
      if (hasMergedCells) {
        function escapeCellHtml(text) {
          return String(text == null ? '' : text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        }
        function serializeInlineNodesToHtml(nodes) {
          if (!Array.isArray(nodes) || !nodes.length) return '';
          var out = '';
          for (var i = 0; i < nodes.length; i++) {
            var n = nodes[i];
            if (!n) continue;
            if (n.type === 'hardBreak') {
              out += '<br>';
            } else if (n.type === 'text') {
              var seg = escapeCellHtml(n.text || '');
              var marks = n.marks || [];
              var hasCode = marks.some(function (m) { return m.type === 'code'; });
              if (hasCode) seg = '<code>' + seg + '</code>';
              for (var mi = 0; mi < marks.length; mi++) {
                var m = marks[mi];
                if (m.type === 'code') continue;
                if (m.type === 'bold') seg = '<strong>' + seg + '</strong>';
                else if (m.type === 'italic') seg = '<em>' + seg + '</em>';
                else if (m.type === 'underline') seg = '<u>' + seg + '</u>';
                else if (m.type === 'strike') seg = '<s>' + seg + '</s>';
                else if (m.type === 'highlight') {
                  var bgId = m.attrs && m.attrs.color ? normalizeColorId(m.attrs.color) : null;
                  seg = bgId ? '<mark class="cme-bg-' + bgId + '">' + seg + '</mark>' : '<mark>' + seg + '</mark>';
                } else if (m.type === 'textColor') {
                  var fgId = m.attrs && m.attrs.color ? normalizeColorId(m.attrs.color) : null;
                  if (fgId) seg = '<span class="cme-fg-' + fgId + '">' + seg + '</span>';
                } else if (m.type === 'fontSize') {
                  var fsId = m.attrs && m.attrs.size ? normalizeFontSize(m.attrs.size) : null;
                  if (fsId) seg = '<span class="cme-fs-' + fsId + '">' + seg + '</span>';
                } else if (m.type === 'link') {
                  var href = (m.attrs && m.attrs.href) || '';
                  if (/^(?:https?:\/\/|mailto:|\/)/i.test(href)) {
                    seg = '<a href="' + escapeCellHtml(href).replace(/"/g, '&quot;') + '">' + seg + '</a>';
                  }
                }
              }
              out += seg;
            } else {
              out += escapeCellHtml(serializeInlineNodes([n]));
            }
          }
          return out;
        }
        var htmlRows = rawRows.map(function (row) {
          var htmlCells = (row.content || []).map(function (cell) {
            var tag = cell.type === 'tableHeader' ? 'th' : 'td';
            var attrs = [];
            if (cell.attrs && cell.attrs.colspan > 1) attrs.push('colspan="' + cell.attrs.colspan + '"');
            if (cell.attrs && cell.attrs.rowspan > 1) attrs.push('rowspan="' + cell.attrs.rowspan + '"');
            var al = cell.attrs && cell.attrs.textAlign;
            if (al === 'center' || al === 'right' || al === 'justify') attrs.push('class="cme-align-' + al + '"');
            var inner = (cell.content || []).map(function (blkNode) {
              return serializeInlineNodesToHtml(blkNode.content || []);
            }).join('<br>');
            return '<' + tag + (attrs.length ? ' ' + attrs.join(' ') : '') + '>' + inner + '</' + tag + '>';
          }).join('');
          return '<tr>' + htmlCells + '</tr>';
        }).join('');
        return '<table>' + htmlRows + '</table>';
      }
      var rows = rawRows.map(function (row) {
        return (row.content || []).map(function (cell) {
          return (cell.content || []).map(serializeBlockNode).join('<br>').replace(/\r?\n/g, '<br>').replace(/\|/g, '\\|');
        });
      });
      var cols = rows[0].length || 1;
      var sep = [];
      for (var c = 0; c < cols; c++) {
        var colAlign = null;
        for (var ri = 0; ri < rawRows.length; ri++) {
          var targetCell = rawRows[ri].content && rawRows[ri].content[c];
          if (targetCell && targetCell.attrs && targetCell.attrs.textAlign) {
            colAlign = targetCell.attrs.textAlign;
            break;
          }
        }
        if (colAlign === 'center') sep.push(':---:');
        else if (colAlign === 'right') sep.push('---:');
        else sep.push('---');
      }
      var outRows = ['| ' + rows[0].join(' | ') + ' |', '| ' + sep.join(' | ') + ' |'];
      for (var r = 1; r < rows.length; r++) {
        var padded = rows[r].slice();
        while (padded.length < cols) padded.push('');
        outRows.push('| ' + padded.slice(0, cols).join(' | ') + ' |');
      }
      return outRows.join('\n');
    }
    default:
      return serializeInlineNodes(node.content || []);
  }
}

function tiptapDocToMarkdown(docJson, originalRawMarkdown, isDirty) {
  if (!isDirty && typeof originalRawMarkdown === 'string') {
    return originalRawMarkdown;
  }
  var blocks = (docJson && Array.isArray(docJson.content)) ? docJson.content : [];
  if (!blocks.length) return '';

  var parts = [];
  for (var i = 0; i < blocks.length; i++) {
    var node = blocks[i];
    var attrs = node.attrs || {};
    var hasAnchor = typeof attrs.rawSlice === 'string' && typeof attrs.cleanHash === 'string';
    var untouched = hasAnchor && computeNodeContentHash(node) === attrs.cleanHash;

    var body = untouched ? attrs.rawSlice : serializeBlockNode(node);
    var isBlankPara = node.type === 'paragraph' && body === '';
    var lead = untouched ? (attrs.rawLead || '') : '';
    var trail;
    if (untouched) {
      trail = attrs.rawTrail || '';
      if (i < blocks.length - 1 && !trail) {
        trail = isBlankPara ? '\n' : '\n\n';
      }
    } else {
      trail = i < blocks.length - 1 ? (isBlankPara ? '\n' : '\n\n') : '';
    }

    // 若前一块尾部没换行且当前块前导也没换行，则补标准段落间隔
    if (i > 0 && parts.length) {
      var prev = parts[parts.length - 1];
      if (prev && !/\n$/.test(prev) && !/^\n/.test(lead)) {
        lead = '\n\n' + lead;
      }
    }
    parts.push(lead + body + trail);
  }
  return parts.join('');
}


export {
  tokenizeTopLevelBlocks,
  markdownToTiptapDoc,
  tiptapDocToMarkdown,
  computeNodeContentHash,
  parseInlineToTiptap,
};

export const MdRoundtrip = {
  tokenizeTopLevelBlocks,
  markdownToTiptapDoc,
  tiptapDocToMarkdown,
  computeNodeContentHash,
  parseInlineToTiptap,
};
export default MdRoundtrip;
