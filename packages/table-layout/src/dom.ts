/**
 * cunzai-table-layout · 通用原生 HTML <table> 测量与自适应列宽引擎
 *
 * 适用场景：
 * - Markdown 阅读态与分屏预览态（如 cunzaimarkdown 的 .md-table-scroll > table）
 * - ProseMirror / Tiptap 编辑态（通过外部 targetColgroup 参数将 <colgroup> 保持在 contentDOM 之外）
 * - 任意 Vue / React / 原生 HTML <table>
 *
 * 约束：零业务耦合、零第三方运行时依赖、严格 CSP 合规（仅操作 CSSOM，不拼接内联 style HTML 属性）。
 */

import {
  clearTextWidthCache,
  computeOptimalTableColumnWidths,
  estimateTextWidth,
  type AutoColumnWidthOptions,
  type AutoColumnWidthResult,
  type CellMeasurement,
  type ColumnMeasurementInput,
  type ColumnSemanticKind,
} from './core';

export interface TableDomMeasureOptions {
  /** 业务自定义的“不折行”类名列表（默认含 cz-table-nowrap） */
  nowrapClasses?: string[];
  /** 业务自定义的“可折行链接按钮”类名（不应被视为不可拆分的原子按钮） */
  wrappableButtonClasses?: string[];
  /** 业务自定义的“徽章/标签/胶囊”类名列表 */
  badgeClasses?: string[];
  /** 业务自定义的“等宽字体”类名列表（默认含 cz-mono） */
  monoClasses?: string[];
  /** 退出自动计算的 CSS 选择器 */
  optOutSelector?: string;
}

export interface NativeTableLayoutOptions
  extends Partial<AutoColumnWidthOptions>,
    TableDomMeasureOptions {
  /** 外部托管的 <colgroup>（用于 ProseMirror TableView 将 colgroup 放在 contentDOM=tbody 之外） */
  targetColgroup?: HTMLTableColElement | null;
  /** 可用容器宽度的显式覆盖（若未传则读取 table.parentElement.clientWidth） */
  containerWidth?: number;
  /** 编辑态全空表格的每列最小点击宽度（默认 0，编辑器推荐传 96） */
  emptyCellMinWidth?: number;
  /** 强制重算，忽略指纹缓存 */
  force?: boolean;
}

const DEFAULT_NOWRAP_CLASSES = ['cz-table-nowrap'];
const DEFAULT_WRAPPABLE_BTN_CLASSES = ['cz-table-title-link'];
const DEFAULT_BADGE_CLASSES = ['cz-badge', 'ant-tag'];
const DEFAULT_MONO_CLASSES = ['cz-mono'];
export const DEFAULT_OPT_OUT_SELECTOR =
  '[data-cz-auto-width="off"], .cz-table-no-autowidth';

const MAX_SAMPLED_ROWS = 60;
const WIDTH_CHANGE_HYSTERESIS_PX = 2;

const ACTION_HEADER_RE = /^(操作|管理|快捷操作|操作项|处理|动作|actions?)$/i;
const COMPACT_HEADER_RE =
  /^(id|编号|序号|排名|名次|状态|类型|级别|等级|性别|启用|是否|权重|排序权重|人数|次数|篇数|数量|场次|分数|星级|评分|公开|可见性|no\.?|#|status|type)$/i;
const DATE_TIME_RE = /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}(\s+\d{1,2}:\d{2}(:\d{2})?)?$/;
const NUMERIC_VALUE_RE = /^[#¥$€£+\-]?\s*\d[\d,]*(?:\.\d+)?(?:\s*[%人场篇本个次天元分])?$/;

export interface CellWalkStats {
  lineWidths: number[];
  atomicMinWidth: number;
  hasNowrap: boolean;
  hasButton: boolean;
  hasBadgeOrTag: boolean;
  badgeCount: number;
  hasPlainText: boolean;
  hasFormControl: boolean;
  trimmedText: string;
}

export interface ParsedLeafHeader {
  colIndex: number;
  th: HTMLTableCellElement;
  headerColSpan: number;
}

interface NativeTableState {
  fingerprint: string;
  lastContainerWidth: number;
  lastWidths: number[];
  lastTableWidth: number;
}

const nativeTableStateMap = new WeakMap<HTMLTableElement, NativeTableState>();

export function normalizeMeasureOptions(opts?: TableDomMeasureOptions) {
  return {
    nowrapClasses: opts?.nowrapClasses?.length ? opts.nowrapClasses : DEFAULT_NOWRAP_CLASSES,
    wrappableButtonClasses: opts?.wrappableButtonClasses?.length
      ? opts.wrappableButtonClasses
      : DEFAULT_WRAPPABLE_BTN_CLASSES,
    badgeClasses: opts?.badgeClasses?.length ? opts.badgeClasses : DEFAULT_BADGE_CLASSES,
    monoClasses: opts?.monoClasses?.length ? opts.monoClasses : DEFAULT_MONO_CLASSES,
    optOutSelector: opts?.optOutSelector || DEFAULT_OPT_OUT_SELECTOR,
  };
}

export function parseStylePx(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const match = String(raw).trim().match(/^(\d+(?:\.\d+)?)px$/i);
  if (!match) return null;
  const val = Number.parseFloat(match[1]);
  return Number.isFinite(val) && val > 0 ? val : null;
}

export function hasAnyClass(el: Element, classNames: string[]): boolean {
  for (let i = 0; i < classNames.length; i += 1) {
    if (el.classList.contains(classNames[i])) return true;
  }
  return false;
}

export function buildFontString(
  style: CSSStyleDeclaration | null,
  fallbackSize = 14,
  fallbackWeight = '400'
): string {
  const weight = style?.fontWeight || fallbackWeight;
  const size = style?.fontSize || `${fallbackSize}px`;
  const family =
    style?.fontFamily ||
    'Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
  return `${weight} ${size} ${family}`;
}

export function readHorizontalPadding(el: HTMLElement | null, fallback: number): number {
  if (!el || typeof window === 'undefined' || !window.getComputedStyle) return fallback;
  try {
    const cs = window.getComputedStyle(el);
    const pl = Number.parseFloat(cs.paddingLeft);
    const pr = Number.parseFloat(cs.paddingRight);
    const bl = Number.parseFloat(cs.borderLeftWidth);
    const br = Number.parseFloat(cs.borderRightWidth);
    const sum =
      (Number.isFinite(pl) ? pl : 0) +
      (Number.isFinite(pr) ? pr : 0) +
      (Number.isFinite(bl) ? bl : 0) +
      (Number.isFinite(br) ? br : 0);
    return sum > 0 ? Math.round(sum) : fallback;
  } catch {
    return fallback;
  }
}

export function estimateLongestUnbreakableToken(text: string, font: string): number {
  if (!text) return 0;
  const tokens = text.match(/[A-Za-z0-9._:@/#+-]{2,}/g);
  if (!tokens || tokens.length === 0) return 0;
  let maxW = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token.length > 24) continue;
    const w = estimateTextWidth(token, font);
    if (w > maxW) maxW = w;
  }
  return maxW;
}

function resolveElementFont(
  el: HTMLElement,
  inheritedFont: string,
  monoFont: string,
  monoClasses: string[]
): string {
  let font = inheritedFont;
  const tag = el.tagName;
  if (tag === 'CODE' || hasAnyClass(el, monoClasses)) {
    font = monoFont;
  }
  const inlineSize = parseStylePx(el.style?.fontSize);
  if (inlineSize != null) {
    font = font.replace(/\d+(?:\.\d+)?px/, `${inlineSize}px`);
  }
  if (tag === 'STRONG' || tag === 'B' || el.style?.fontWeight === '600' || el.style?.fontWeight === '700') {
    if (!/\b(600|700|bold)\b/i.test(font)) {
      font = `600 ${font.replace(/^\d+\s+/, '')}`;
    }
  }
  return font;
}

export function isBlockElement(el: HTMLElement): boolean {
  const tag = el.tagName;
  if (
    tag === 'DIV' ||
    tag === 'P' ||
    tag === 'UL' ||
    tag === 'OL' ||
    tag === 'LI' ||
    tag === 'SECTION' ||
    tag === 'ARTICLE' ||
    tag === 'PRE' ||
    tag === 'TABLE' ||
    tag === 'THEAD' ||
    tag === 'TBODY' ||
    tag === 'TR' ||
    tag === 'H1' ||
    tag === 'H2' ||
    tag === 'H3' ||
    tag === 'H4' ||
    tag === 'H5' ||
    tag === 'H6' ||
    tag === 'BLOCKQUOTE' ||
    tag === 'HR'
  ) {
    const display = el.style?.display;
    if (display === 'inline' || display === 'inline-block' || display === 'inline-flex') {
      return false;
    }
    return true;
  }
  return false;
}

export function isHorizontalContainer(el: HTMLElement): { horizontal: boolean; wrappable: boolean; gap: number } {
  const cls = el.classList;
  if (cls.contains('ant-space')) {
    if (cls.contains('ant-space-vertical')) {
      return { horizontal: false, wrappable: false, gap: 0 };
    }
    const wrappable =
      cls.contains('ant-space-wrap') ||
      el.style?.flexWrap === 'wrap' ||
      el.style?.flexWrap === 'wrap-reverse';
    const gap =
      parseStylePx(el.style?.columnGap) ??
      parseStylePx(el.style?.gap) ??
      (cls.contains('ant-space-gap-col-small')
        ? 8
        : cls.contains('ant-space-gap-col-middle')
          ? 16
          : cls.contains('ant-space-gap-col-large')
            ? 24
            : 8);
    return { horizontal: true, wrappable, gap };
  }
  const display = el.style?.display;
  if (display === 'flex' || display === 'inline-flex') {
    const isColumn = el.style?.flexDirection === 'column';
    if (!isColumn) {
      const wrappable = el.style?.flexWrap === 'wrap' || el.style?.flexWrap === 'wrap-reverse';
      const gap = parseStylePx(el.style?.columnGap) ?? parseStylePx(el.style?.gap) ?? 8;
      return { horizontal: true, wrappable, gap };
    }
  }
  return { horizontal: false, wrappable: false, gap: 0 };
}

export function measureInlineNode(
  node: Node,
  font: string,
  monoFont: string,
  stats: CellWalkStats,
  measureCfg: ReturnType<typeof normalizeMeasureOptions>
): { singleWidth: number; atomicWidth: number } {
  if (node.nodeType === Node.TEXT_NODE) {
    const raw = node.textContent ?? '';
    const cleaned = raw.replace(/\s+/g, ' ');
    if (!cleaned.trim()) return { singleWidth: 0, atomicWidth: 0 };
    stats.hasPlainText = true;
    const w = estimateTextWidth(cleaned, font);
    const atomic = estimateLongestUnbreakableToken(cleaned, font);
    return { singleWidth: w, atomicWidth: atomic };
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return { singleWidth: 0, atomicWidth: 0 };
  }

  const el = node as HTMLElement;
  if (el.style?.display === 'none') {
    return { singleWidth: 0, atomicWidth: 0 };
  }

  const cls = el.classList;
  const tag = el.tagName;

  if (cls.contains('ant-table-wrapper') || cls.contains('md-table-scroll')) {
    return { singleWidth: 220, atomicWidth: 160 };
  }

  if (cls.contains('ant-table-column-sorter') || cls.contains('ant-table-filter-trigger')) {
    return { singleWidth: 0, atomicWidth: 0 };
  }

  if (cls.contains('ant-divider')) {
    return { singleWidth: 12, atomicWidth: 12 };
  }
  if (el.getAttribute('aria-hidden') === 'true' && !cls.contains('anticon')) {
    const explicitW = parseStylePx(el.style?.width);
    const explicitH = parseStylePx(el.style?.height);
    if (explicitW != null && explicitW <= 8 && explicitH != null && explicitH >= 8) {
      const ml = parseStylePx(el.style?.marginLeft) ?? 0;
      const mr = parseStylePx(el.style?.marginRight) ?? 0;
      const w = Math.max(4, Math.ceil(explicitW + ml + mr));
      return { singleWidth: w, atomicWidth: w };
    }
    return { singleWidth: 0, atomicWidth: 0 };
  }

  const nextFont = resolveElementFont(el, font, monoFont, measureCfg.monoClasses);

  if (cls.contains('anticon') || tag === 'SVG') {
    return { singleWidth: 16, atomicWidth: 16 };
  }

  if (cls.contains('ant-avatar') || tag === 'IMG') {
    const explicitW =
      parseStylePx(el.style?.width) ??
      (tag === 'IMG' && el.getAttribute('width') ? Number.parseFloat(el.getAttribute('width') || '') : null);
    const safeOffset = el.offsetWidth > 0 && el.offsetWidth <= 120 ? el.offsetWidth : 0;
    const w =
      explicitW && Number.isFinite(explicitW) && explicitW > 0
        ? Math.ceil(explicitW)
        : safeOffset || (cls.contains('ant-avatar-sm') ? 24 : cls.contains('ant-avatar-lg') ? 40 : 32);
    return { singleWidth: w, atomicWidth: w };
  }

  if (cls.contains('ant-switch')) {
    stats.hasFormControl = true;
    const w = cls.contains('ant-switch-small') ? 32 : 46;
    return { singleWidth: w, atomicWidth: w };
  }

  if (cls.contains('ant-rate')) {
    return { singleWidth: 112, atomicWidth: 112 };
  }

  if (
    tag === 'INPUT' ||
    tag === 'SELECT' ||
    tag === 'TEXTAREA' ||
    cls.contains('ant-select') ||
    cls.contains('ant-input') ||
    cls.contains('ant-input-affix-wrapper') ||
    cls.contains('ant-input-number') ||
    cls.contains('ant-picker')
  ) {
    stats.hasFormControl = true;
    const explicitPx = parseStylePx(el.style?.width) ?? parseStylePx(el.style?.minWidth);
    const fallbackW = cls.contains('ant-picker')
      ? 136
      : cls.contains('ant-select')
        ? 116
        : cls.contains('ant-input-number')
          ? 88
          : tag === 'TEXTAREA'
            ? 140
            : 110;
    const w = Math.ceil(explicitPx ?? fallbackW);
    return { singleWidth: w, atomicWidth: w };
  }

  if (hasAnyClass(el, measureCfg.badgeClasses)) {
    stats.hasBadgeOrTag = true;
    stats.badgeCount += 1;
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    const badgeFont = nextFont.replace(/\d+(?:\.\d+)?px/, '12px');
    const iconCount = el.querySelectorAll('.anticon, svg').length;
    const w = Math.ceil(estimateTextWidth(text, badgeFont) + iconCount * 16 + 20);
    return { singleWidth: w, atomicWidth: w };
  }

  if (
    (tag === 'BUTTON' || cls.contains('ant-btn')) &&
    !hasAnyClass(el, measureCfg.wrappableButtonClasses)
  ) {
    stats.hasButton = true;
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    const iconCount = el.querySelectorAll('.anticon, svg').length;
    const isLinkOrText = cls.contains('ant-btn-link') || cls.contains('ant-btn-text');
    const isSmall = cls.contains('ant-btn-sm');
    const zeroPad = el.style?.padding === '0' || el.style?.padding === '0px';
    const chromePad = isLinkOrText ? (zeroPad ? 4 : 12) : isSmall ? 18 : 30;
    const w = Math.ceil(estimateTextWidth(text, nextFont) + iconCount * 16 + chromePad);
    return { singleWidth: w, atomicWidth: w };
  }

  const isNowrap = hasAnyClass(el, measureCfg.nowrapClasses) || el.style?.whiteSpace === 'nowrap';
  if (isNowrap) {
    stats.hasNowrap = true;
  }

  const hInfo = isHorizontalContainer(el);
  if (hInfo.horizontal) {
    let totalSingle = 0;
    let totalAtomic = 0;
    let maxChildAtomic = 0;
    let visibleItems = 0;

    for (let i = 0; i < el.childNodes.length; i += 1) {
      const res = measureInlineNode(el.childNodes[i], nextFont, monoFont, stats, measureCfg);
      if (res.singleWidth > 0) {
        visibleItems += 1;
        totalSingle += res.singleWidth;
        totalAtomic += res.atomicWidth;
        if (res.atomicWidth > maxChildAtomic) {
          maxChildAtomic = res.atomicWidth;
        }
      }
    }

    if (visibleItems > 1) {
      totalSingle += hInfo.gap * (visibleItems - 1);
      totalAtomic += hInfo.gap * (visibleItems - 1);
    }

    const atomic = isNowrap
      ? totalSingle
      : hInfo.wrappable
        ? maxChildAtomic
        : Math.max(maxChildAtomic, totalAtomic, totalSingle);
    return { singleWidth: totalSingle, atomicWidth: atomic };
  }

  let single = 0;
  let maxAtomic = 0;
  for (let i = 0; i < el.childNodes.length; i += 1) {
    const res = measureInlineNode(el.childNodes[i], nextFont, monoFont, stats, measureCfg);
    single += res.singleWidth;
    if (res.atomicWidth > maxAtomic) {
      maxAtomic = res.atomicWidth;
    }
  }
  return {
    singleWidth: single,
    atomicWidth: isNowrap ? single : maxAtomic,
  };
}

export function measureCellElement(
  td: HTMLElement,
  bodyFont: string,
  monoFont: string,
  measureCfg: ReturnType<typeof normalizeMeasureOptions>
): CellWalkStats {
  const cellIsNowrap = hasAnyClass(td, measureCfg.nowrapClasses) || td.style?.whiteSpace === 'nowrap';
  const stats: CellWalkStats = {
    lineWidths: [],
    atomicMinWidth: 0,
    hasNowrap: cellIsNowrap,
    hasButton: false,
    hasBadgeOrTag: false,
    badgeCount: 0,
    hasPlainText: false,
    hasFormControl: false,
    trimmedText: (td.textContent ?? '').replace(/\s+/g, ' ').trim(),
  };

  let currentLineWidth = 0;

  const flushLine = () => {
    if (currentLineWidth > 0.5) {
      stats.lineWidths.push(Math.ceil(currentLineWidth));
      currentLineWidth = 0;
    }
  };

  const walkBlockAware = (container: HTMLElement, font: string) => {
    if (
      container !== td &&
      (container.classList.contains('ant-table-wrapper') || container.classList.contains('md-table-scroll'))
    ) {
      flushLine();
      stats.lineWidths.push(220);
      stats.atomicMinWidth = Math.max(stats.atomicMinWidth, 160);
      return;
    }

    const nextFont = resolveElementFont(container, font, monoFont, measureCfg.monoClasses);

    if (container !== td) {
      const explicitMinW = parseStylePx(container.style?.minWidth);
      if (explicitMinW != null && explicitMinW > 0) {
        stats.atomicMinWidth = Math.max(stats.atomicMinWidth, Math.min(Math.ceil(explicitMinW), 220));
      }
    }

    const hInfo = isHorizontalContainer(container);
    if (hInfo.horizontal) {
      const childEls = Array.from(container.children) as HTMLElement[];
      const hasMultiBlockChild = childEls.some((child) => {
        const inner =
          child.classList.contains('ant-space-item') && child.children.length === 1
            ? (child.children[0] as HTMLElement)
            : child;
        return (
          inner.tagName === 'DIV' &&
          Array.from(inner.children).filter((c) => isBlockElement(c as HTMLElement)).length >= 2
        );
      });

      if (hasMultiBlockChild) {
        let fixedSideWidth = 0;
        const stackedLines: number[] = [];
        let maxAtomic = 0;
        let visibleCount = 0;

        for (const child of childEls) {
          const inner =
            child.classList.contains('ant-space-item') && child.children.length === 1
              ? (child.children[0] as HTMLElement)
              : child;
          const blockKids = Array.from(inner.children).filter((c) =>
            isBlockElement(c as HTMLElement)
          ) as HTMLElement[];
          if (inner.tagName === 'DIV' && blockKids.length >= 2) {
            visibleCount += 1;
            for (const bk of blockKids) {
              const r = measureInlineNode(bk, nextFont, monoFont, stats, measureCfg);
              if (r.singleWidth > 0) stackedLines.push(r.singleWidth);
              if (r.atomicWidth > maxAtomic) maxAtomic = r.atomicWidth;
            }
          } else {
            const r = measureInlineNode(child, nextFont, monoFont, stats, measureCfg);
            if (r.singleWidth > 0) {
              visibleCount += 1;
              fixedSideWidth += r.singleWidth;
              if (r.atomicWidth > maxAtomic) maxAtomic = r.atomicWidth;
            }
          }
        }
        const sideWithGap = fixedSideWidth + (visibleCount > 1 ? hInfo.gap * (visibleCount - 1) : 0);
        if (stackedLines.length > 0) {
          flushLine();
          for (const lw of stackedLines) {
            stats.lineWidths.push(Math.ceil(lw + sideWithGap));
          }
          stats.atomicMinWidth = Math.max(stats.atomicMinWidth, Math.ceil(sideWithGap + maxAtomic));
          return;
        }
      }

      const res = measureInlineNode(container, nextFont, monoFont, stats, measureCfg);
      currentLineWidth += res.singleWidth;
      if (res.atomicWidth > stats.atomicMinWidth) {
        stats.atomicMinWidth = Math.ceil(res.atomicWidth);
      }
      return;
    }

    for (let i = 0; i < container.childNodes.length; i += 1) {
      const child = container.childNodes[i];
      if (child.nodeType === Node.TEXT_NODE) {
        const res = measureInlineNode(child, nextFont, monoFont, stats, measureCfg);
        currentLineWidth += res.singleWidth;
        if (res.atomicWidth > stats.atomicMinWidth) {
          stats.atomicMinWidth = Math.ceil(res.atomicWidth);
        }
        continue;
      }

      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as HTMLElement;
      if (el.style?.display === 'none') continue;
      if (el.tagName === 'BR') {
        flushLine();
        continue;
      }

      if (el.classList.contains('ant-space-vertical')) {
        flushLine();
        for (let k = 0; k < el.children.length; k += 1) {
          walkBlockAware(el.children[k] as HTMLElement, nextFont);
          flushLine();
        }
        continue;
      }

      if (
        isBlockElement(el) &&
        !el.classList.contains('ant-select') &&
        !el.classList.contains('ant-picker') &&
        !el.classList.contains('ant-input-number')
      ) {
        flushLine();
        walkBlockAware(el, nextFont);
        flushLine();
      } else {
        const res = measureInlineNode(el, nextFont, monoFont, stats, measureCfg);
        currentLineWidth += res.singleWidth;
        if (res.atomicWidth > stats.atomicMinWidth) {
          stats.atomicMinWidth = Math.ceil(res.atomicWidth);
        }
      }
    }
  };

  walkBlockAware(td, bodyFont);
  flushLine();

  if (cellIsNowrap && stats.lineWidths.length > 0) {
    stats.atomicMinWidth = Math.max(stats.atomicMinWidth, ...stats.lineWidths);
  }

  return stats;
}

export function measureHeaderContentWidth(
  th: HTMLTableCellElement,
  headerFont: string,
  monoFont: string,
  measureCfg: ReturnType<typeof normalizeMeasureOptions>
): number {
  const dummyStats: CellWalkStats = {
    lineWidths: [],
    atomicMinWidth: 0,
    hasNowrap: false,
    hasButton: false,
    hasBadgeOrTag: false,
    badgeCount: 0,
    hasPlainText: false,
    hasFormControl: false,
    trimmedText: '',
  };
  const res = measureInlineNode(th, headerFont, monoFont, dummyStats, measureCfg);
  let width = res.singleWidth;

  if (th.querySelector('.ant-table-column-sorter')) {
    width += 22;
  }
  if (th.querySelector('.ant-table-filter-trigger')) {
    width += 24;
  }
  return Math.ceil(width);
}

function readAttrKind(el: Element, attrPrefix = 'cz'): ColumnSemanticKind | undefined {
  const raw =
    el.getAttribute(`data-${attrPrefix}-col-kind`) ||
    (attrPrefix !== 'cz' ? el.getAttribute('data-cz-col-kind') : null);
  if (
    raw === 'chrome' ||
    raw === 'compact' ||
    raw === 'nowrap' ||
    raw === 'action' ||
    raw === 'ellipsis' ||
    raw === 'text'
  ) {
    return raw;
  }
  return undefined;
}

export function inferColumnKind(
  th: HTMLTableCellElement | null,
  headerText: string,
  cellStatsList: CellWalkStats[],
  hasEllipsisCell: boolean,
  measureCfg: ReturnType<typeof normalizeMeasureOptions>,
  attrPrefix = 'cz'
): ColumnSemanticKind {
  if (th) {
    const explicit = readAttrKind(th, attrPrefix);
    if (explicit) return explicit;
    if (
      th.classList.contains('ant-table-selection-column') ||
      th.classList.contains('ant-table-row-expand-icon-cell')
    ) {
      return 'chrome';
    }
  }

  if (hasEllipsisCell || (th && th.classList.contains('ant-table-cell-ellipsis'))) {
    return 'ellipsis';
  }

  const trimmedHeader = headerText.replace(/\s+/g, ' ').trim();
  const nonEmpty = cellStatsList.filter(
    (s) => s.trimmedText.length > 0 || s.hasButton || s.hasBadgeOrTag || s.hasFormControl
  );

  if (ACTION_HEADER_RE.test(trimmedHeader)) {
    return 'action';
  }
  if (nonEmpty.length > 0) {
    const buttonRatio = nonEmpty.filter((s) => s.hasButton).length / nonEmpty.length;
    if (buttonRatio >= 0.7) {
      return 'action';
    }
  }

  if (nonEmpty.length > 0) {
    const maxLineW = nonEmpty.reduce((mx, s) => Math.max(mx, ...s.lineWidths, s.atomicMinWidth), 0);
    const maxBadges = nonEmpty.reduce((mx, s) => Math.max(mx, s.badgeCount), 0);
    const badgeOnlyRatio =
      nonEmpty.filter(
        (s) => s.hasBadgeOrTag && !s.hasPlainText && !s.hasButton && s.lineWidths.length <= 1
      ).length / nonEmpty.length;
    if (badgeOnlyRatio >= 0.7 && maxBadges <= 2 && maxLineW <= 148) {
      return 'compact';
    }
  }

  const headerIsNowrap = Boolean(th && hasAnyClass(th, measureCfg.nowrapClasses));
  if (nonEmpty.length > 0) {
    const nowrapRatio = nonEmpty.filter((s) => s.hasNowrap).length / nonEmpty.length;
    const dateRatio = nonEmpty.filter((s) => DATE_TIME_RE.test(s.trimmedText)).length / nonEmpty.length;
    const numRatio = nonEmpty.filter((s) => NUMERIC_VALUE_RE.test(s.trimmedText)).length / nonEmpty.length;
    const maxLineW = nonEmpty.reduce((mx, s) => Math.max(mx, ...s.lineWidths, s.atomicMinWidth), 0);

    if (numRatio >= 0.75 && maxLineW <= 120) {
      return 'compact';
    }
    if (headerIsNowrap || dateRatio >= 0.7 || nowrapRatio >= 0.65) {
      return maxLineW <= 96 ? 'compact' : 'nowrap';
    }
  } else if (headerIsNowrap) {
    return 'nowrap';
  }

  if (COMPACT_HEADER_RE.test(trimmedHeader)) {
    const maxLineW = nonEmpty.reduce((mx, s) => Math.max(mx, ...s.lineWidths, s.atomicMinWidth), 0);
    if (nonEmpty.length === 0 || maxLineW <= 124) {
      return 'compact';
    }
  }

  return 'text';
}

export function extractLeafHeadersFromRows(rows: HTMLTableRowElement[]): ParsedLeafHeader[] {
  if (rows.length === 0) return [];

  const occupied: boolean[][] = rows.map(() => []);
  const leafByCol = new Map<number, { th: HTMLTableCellElement; headerColSpan: number }>();
  let maxCols = 0;

  for (let r = 0; r < rows.length; r += 1) {
    let colCursor = 0;
    const cells = Array.from(rows[r].children).filter(
      (el): el is HTMLTableCellElement => el.tagName === 'TH' || el.tagName === 'TD'
    );
    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i];
      if (cell.classList.contains('ant-table-cell-scrollbar')) continue;

      while (occupied[r][colCursor]) {
        colCursor += 1;
      }
      const rowSpan = Math.max(1, cell.rowSpan || 1);
      const colSpan = Math.max(1, cell.colSpan || 1);

      for (let dr = 0; dr < rowSpan; dr += 1) {
        if (!occupied[r + dr]) occupied[r + dr] = [];
        for (let dc = 0; dc < colSpan; dc += 1) {
          occupied[r + dr][colCursor + dc] = true;
        }
      }

      for (let dc = 0; dc < colSpan; dc += 1) {
        leafByCol.set(colCursor + dc, { th: cell, headerColSpan: colSpan });
      }

      colCursor += colSpan;
      if (colCursor > maxCols) maxCols = colCursor;
    }
  }

  const result: ParsedLeafHeader[] = [];
  for (let c = 0; c < maxCols; c += 1) {
    const entry = leafByCol.get(c);
    if (entry) {
      result.push({ colIndex: c, th: entry.th, headerColSpan: entry.headerColSpan });
    }
  }
  return result;
}

function sampleRows(rows: HTMLTableRowElement[]): HTMLTableRowElement[] {
  if (rows.length <= MAX_SAMPLED_ROWS) return rows;
  const sampled = rows.slice(0, 40);
  const tailCount = rows.length - 40;
  const slots = MAX_SAMPLED_ROWS - 40;
  for (let i = 0; i < slots; i += 1) {
    sampled.push(rows[40 + Math.floor((i * tailCount) / slots)]);
  }
  return sampled;
}

function syncNativeColgroup(
  table: HTMLTableElement,
  widths: number[],
  externalColgroup?: HTMLTableColElement | null
): void {
  let colgroup: HTMLTableColElement | null = externalColgroup ?? null;
  if (!colgroup) {
    const directColgroups = Array.from(table.children).filter(
      (el): el is HTMLTableColElement => el.tagName === 'COLGROUP'
    );
    const nativeCg = directColgroups.find((cg) => cg.getAttribute('data-cz-auto-colgroup') !== 'true');
    if (nativeCg) {
      for (const cg of directColgroups) {
        if (cg !== nativeCg && cg.getAttribute('data-cz-auto-colgroup') === 'true') {
          cg.remove();
        }
      }
      colgroup = nativeCg;
    } else if (directColgroups.length > 0) {
      colgroup = directColgroups[0];
    } else {
      colgroup = document.createElement('colgroup') as unknown as HTMLTableColElement;
      colgroup.setAttribute('data-cz-auto-colgroup', 'true');
      table.prepend(colgroup);
    }
  }

  const cols = Array.from(colgroup.children).filter(
    (el): el is HTMLTableColElement => el.tagName === 'COL'
  );
  while (cols.length > widths.length) {
    const last = cols.pop();
    if (last) last.remove();
  }
  while (cols.length < widths.length) {
    const col = document.createElement('col');
    col.setAttribute('data-cz-auto-col', 'true');
    colgroup.appendChild(col);
    cols.push(col);
  }
  for (let i = 0; i < widths.length; i += 1) {
    const px = `${widths[i]}px`;
    if (cols[i].style.width !== px) cols[i].style.width = px;
    if (cols[i].style.minWidth !== px) cols[i].style.minWidth = px;
  }
}

/**
 * 对任意原生 HTML `<table>`（含 Markdown 阅读表、ProseMirror 编辑表、普通业务表）
 * 执行一次内容自适应最小行高列宽计算并应用至 DOM。
 */
export function layoutNativeHtmlTable(
  table: HTMLTableElement,
  options?: NativeTableLayoutOptions
): AutoColumnWidthResult | null {
  if (!table || !table.isConnected) return null;
  const measureCfg = normalizeMeasureOptions(options);
  if (table.closest(measureCfg.optOutSelector)) return null;

  const containerEl = table.parentElement;
  const containerWidth = Math.floor(
    options?.containerWidth ?? (containerEl?.clientWidth || table.clientWidth || 0)
  );
  if (containerWidth <= 0) return null;

  // 兼容标准 <thead>+<tbody> 与无 <thead>（如 ProseMirror 全部行在 <tbody> 内、首行为 <th>）
  const theadRows = table.tHead
    ? Array.from(table.tHead.children).filter((el): el is HTMLTableRowElement => el.tagName === 'TR')
    : [];
  const tbodyEl = table.tBodies[0] ?? null;
  const allTbodyRows = tbodyEl
    ? Array.from(tbodyEl.children).filter((el): el is HTMLTableRowElement => el.tagName === 'TR')
    : [];

  let headerRows: HTMLTableRowElement[] = theadRows;
  let bodyRowsAll: HTMLTableRowElement[] = allTbodyRows;
  if (headerRows.length === 0 && allTbodyRows.length > 0) {
    const firstRowCells = Array.from(allTbodyRows[0].children);
    const firstRowIsHeader =
      firstRowCells.length > 0 && firstRowCells.every((c) => c.tagName === 'TH');
    if (firstRowIsHeader) {
      headerRows = [allTbodyRows[0]];
      bodyRowsAll = allTbodyRows.slice(1);
    } else {
      // 无表头表格：以首行作为列槽骨架，所有行都纳入正文测量
      headerRows = [allTbodyRows[0]];
      bodyRowsAll = allTbodyRows;
    }
  }

  const leafHeaders = extractLeafHeadersFromRows(headerRows);
  if (leafHeaders.length === 0) return null;

  const bodyRows = sampleRows(bodyRowsAll);
  const hasRealHeaderRow = theadRows.length > 0 || (allTbodyRows[0] && headerRows[0] === allTbodyRows[0] && bodyRowsAll !== allTbodyRows);

  const headerSig = leafHeaders.map(({ th }) => (th.textContent ?? '').trim()).join('§');
  const bodySig = bodyRows
    .map((tr) => {
      const t = (tr.textContent ?? '').replace(/\s+/g, ' ').trim();
      return t.length <= 140 ? t : `${t.length}:${t.slice(0, 80)}~${t.slice(-60)}`;
    })
    .join('¶');
  const prevState = nativeTableStateMap.get(table);
  const widthBucket =
    prevState && Math.abs(containerWidth - prevState.lastContainerWidth) < WIDTH_CHANGE_HYSTERESIS_PX
      ? prevState.lastContainerWidth
      : containerWidth;
  const fingerprint = `${widthBucket}#${leafHeaders.length}#${bodyRows.length}#${headerSig}#${bodySig}`;

  if (
    !options?.force &&
    prevState &&
    prevState.fingerprint === fingerprint &&
    table.getAttribute('data-cz-auto-width') === 'applied' &&
    table.style.width === `${prevState.lastTableWidth}px`
  ) {
    return null;
  }

  const firstTh = leafHeaders[0].th;
  const firstTd = bodyRows[0]?.querySelector<HTMLTableCellElement>('td, th') ?? null;
  const thStyle = typeof window !== 'undefined' && window.getComputedStyle ? window.getComputedStyle(firstTh) : null;
  const tdStyle =
    firstTd && typeof window !== 'undefined' && window.getComputedStyle
      ? window.getComputedStyle(firstTd)
      : null;

  const headerFont = buildFontString(thStyle, 14, '600');
  const bodyFont = buildFontString(tdStyle, 14, '400');
  const monoFont = `400 ${tdStyle?.fontSize || '14px'} ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace`;
  const defaultPadding = readHorizontalPadding(firstTd || firstTh, 22);

  const colCellStats: CellWalkStats[][] = leafHeaders.map(() => []);
  const bodyRowSpanLeft: number[] = [];

  for (let r = 0; r < bodyRows.length; r += 1) {
    const tds = Array.from(bodyRows[r].children).filter(
      (el): el is HTMLTableCellElement => el.tagName === 'TD' || el.tagName === 'TH'
    );
    let colCursor = 0;
    for (let i = 0; i < tds.length; i += 1) {
      const td = tds[i];
      while ((bodyRowSpanLeft[colCursor] ?? 0) > 0) {
        bodyRowSpanLeft[colCursor] -= 1;
        colCursor += 1;
      }
      const span = Math.max(1, td.colSpan || 1);
      const rSpan = Math.max(1, td.rowSpan || 1);
      if (rSpan > 1) {
        for (let dc = 0; dc < span; dc += 1) {
          bodyRowSpanLeft[colCursor + dc] = Math.max(bodyRowSpanLeft[colCursor + dc] ?? 0, rSpan - 1);
        }
      }
      if (span === 1 && colCursor < leafHeaders.length) {
        colCellStats[colCursor].push(measureCellElement(td, bodyFont, monoFont, measureCfg));
      }
      colCursor += span;
    }
    while (colCursor < bodyRowSpanLeft.length) {
      if ((bodyRowSpanLeft[colCursor] ?? 0) > 0) bodyRowSpanLeft[colCursor] -= 1;
      colCursor += 1;
    }
  }

  // 检查是否整表几乎全空（例如刚插入的 3x3 空白 Markdown 表格）
  const emptyMinW = options?.emptyCellMinWidth ?? 0;
  const allCellsEmpty =
    leafHeaders.every(({ th }) => !(th.textContent ?? '').trim()) &&
    colCellStats.every((list) => list.every((s) => !s.trimmedText && !s.hasButton && !s.hasBadgeOrTag));

  const inputs: ColumnMeasurementInput[] = leafHeaders.map(({ th, headerColSpan }, idx) => {
    const headerText = hasRealHeaderRow ? (th.textContent ?? '').replace(/\s+/g, ' ').trim() : '';
    const rawHeaderW = hasRealHeaderRow
      ? measureHeaderContentWidth(th, headerFont, monoFont, measureCfg)
      : 0;
    const headerContentWidth =
      headerColSpan > 1 ? Math.ceil(rawHeaderW / headerColSpan) : rawHeaderW;

    const kind = allCellsEmpty
      ? 'text'
      : inferColumnKind(
          hasRealHeaderRow ? th : null,
          headerColSpan > 1 ? '' : headerText,
          colCellStats[idx],
          false,
          measureCfg
        );

    const cells: CellMeasurement[] = allCellsEmpty
      ? []
      : colCellStats[idx].map((s) => ({
          lineWidths: s.lineWidths,
          atomicMinWidth: s.atomicMinWidth,
          baseLines: Math.max(1, s.lineWidths.length),
        }));

    return {
      index: idx,
      kind,
      headerContentWidth: allCellsEmpty ? Math.max(48, emptyMinW - defaultPadding - 8) : headerContentWidth,
      horizontalPadding: defaultPadding,
      cells,
      minWidth: allCellsEmpty && emptyMinW > 0 ? emptyMinW : undefined,
    };
  });

  const result = computeOptimalTableColumnWidths(inputs, {
    ...options,
    containerWidth,
  });

  syncNativeColgroup(table, result.widths, options?.targetColgroup);
  table.style.tableLayout = 'fixed';
  table.style.width = `${result.totalWidth}px`;
  table.style.minWidth = '100%';
  table.setAttribute('data-cz-auto-width', 'applied');
  table.setAttribute('data-cz-auto-regime', result.regime);

  if (hasRealHeaderRow) {
    const wrapSet = new Set(result.wrapHeaderColumnIndices);
    for (let i = 0; i < leafHeaders.length; i += 1) {
      const { th } = leafHeaders[i];
      if (wrapSet.has(i)) {
        th.setAttribute('data-cz-wrap-th', 'true');
      } else if (th.hasAttribute('data-cz-wrap-th')) {
        th.removeAttribute('data-cz-wrap-th');
      }
    }
  }

  nativeTableStateMap.set(table, {
    fingerprint,
    lastContainerWidth: containerWidth,
    lastWidths: result.widths,
    lastTableWidth: result.totalWidth,
  });

  return result;
}

export { clearTextWidthCache };
