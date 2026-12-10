/**
 * cunzai-table-layout · Ant Design 5 / rc-table 适配器与全局观测引擎
 *
 * 复用 ./core 算法与 ./dom 测量工具，完整兼容：
 * - 单表结构（.ant-table-content > table）与 scroll.y 拆分表头/表体双表结构
 * - rc-table FixedHolder 异步重绘 colgroup 协调自愈（杜绝双 colgroup 与残留中间 col）
 * - rowSelection / expandable 系统列锁宽、ellipsis 单行省略列、fixed: 'left'|'right' 粘滞偏移同步
 * - 分组表头与底行合并表头（colSpan/rowSpan）、tbody 跨行（rowSpan）、嵌套子表严格隔离
 * - MutationObserver + per-table style Observer + ResizeObserver（takeRecords 排空自触发，零死循环）
 */

import {
  clearTextWidthCache,
  computeOptimalTableColumnWidths,
  type AutoColumnWidthOptions,
  type AutoColumnWidthResult,
  type CellMeasurement,
  type ColumnMeasurementInput,
} from './core';
import {
  buildFontString,
  extractLeafHeadersFromRows,
  inferColumnKind,
  measureCellElement,
  measureHeaderContentWidth,
  normalizeMeasureOptions,
  parseStylePx,
  readHorizontalPadding,
  type CellWalkStats,
  type ParsedLeafHeader,
  type TableDomMeasureOptions,
} from './dom';

export interface AntdTableAutoWidthOptions
  extends Partial<AutoColumnWidthOptions>,
    TableDomMeasureOptions {
  /** 写入 DOM 标记的属性前缀，默认 'cz'（如拆书帮可传 'csb' 生成 data-csb-auto-width） */
  attrPrefix?: string;
  /** 强制重算，忽略指纹缓存 */
  force?: boolean;
}

const MAX_SAMPLED_ROWS = 60;
const WIDTH_CHANGE_HYSTERESIS_PX = 2;

interface TableLayoutState {
  fingerprint: string;
  lastContainerWidth: number;
  lastWidths: number[];
  lastHeaderTableWidth: number;
  lastBodyTableWidth: number;
}

const tableStateMap = new WeakMap<HTMLElement, TableLayoutState>();

function parseDataNumber(el: Element, primaryAttr: string, fallbackAttr?: string): number | undefined {
  const raw = el.getAttribute(primaryAttr) || (fallbackAttr ? el.getAttribute(fallbackAttr) : null);
  if (!raw) return undefined;
  const val = Number.parseFloat(raw);
  return Number.isFinite(val) && val > 0 ? val : undefined;
}

function extractSampledBodyRows(tbody: HTMLTableSectionElement | null): HTMLTableRowElement[] {
  if (!tbody) return [];
  const allDataRows = Array.from(tbody.children).filter((el): el is HTMLTableRowElement => {
    if (el.tagName !== 'TR') return false;
    const cls = el.classList;
    if (
      cls.contains('ant-table-measure-row') ||
      cls.contains('ant-table-placeholder') ||
      cls.contains('ant-table-expanded-row') ||
      el.getAttribute('aria-hidden') === 'true'
    ) {
      return false;
    }
    return true;
  });

  if (allDataRows.length <= MAX_SAMPLED_ROWS) return allDataRows;

  const sampled: HTMLTableRowElement[] = allDataRows.slice(0, 40);
  const tailCount = allDataRows.length - 40;
  const remainingSlots = MAX_SAMPLED_ROWS - 40;
  for (let i = 0; i < remainingSlots; i += 1) {
    const idx = 40 + Math.floor((i * tailCount) / remainingSlots);
    sampled.push(allDataRows[idx]);
  }
  return sampled;
}

function findOwnedTableElements(wrapper: HTMLElement): {
  containerEl: HTMLElement;
  headerTable: HTMLTableElement;
  bodyTable: HTMLTableElement;
  isSplitTable: boolean;
  scrollbarWidth: number;
} | null {
  const containers = Array.from(wrapper.querySelectorAll<HTMLElement>('.ant-table-container'));
  const containerEl = containers.find((c) => c.closest('.ant-table-wrapper') === wrapper);
  if (!containerEl) return null;

  const contentEl = Array.from(containerEl.children).find((el) =>
    el.classList.contains('ant-table-content')
  ) as HTMLElement | undefined;

  if (contentEl) {
    const table = Array.from(contentEl.children).find(
      (el): el is HTMLTableElement => el.tagName === 'TABLE'
    );
    if (!table) return null;
    return {
      containerEl,
      headerTable: table,
      bodyTable: table,
      isSplitTable: false,
      scrollbarWidth: 0,
    };
  }

  const headerEl = Array.from(containerEl.children).find((el) =>
    el.classList.contains('ant-table-header')
  ) as HTMLElement | undefined;
  const bodyEl = Array.from(containerEl.children).find((el) =>
    el.classList.contains('ant-table-body')
  ) as HTMLElement | undefined;
  if (!headerEl || !bodyEl) return null;

  const headerTable = Array.from(headerEl.children).find(
    (el): el is HTMLTableElement => el.tagName === 'TABLE'
  );
  const bodyTable = Array.from(bodyEl.children).find(
    (el): el is HTMLTableElement => el.tagName === 'TABLE'
  );
  if (!headerTable || !bodyTable) return null;

  const scrollbarTh = headerTable.querySelector<HTMLElement>('th.ant-table-cell-scrollbar');
  const scrollbarCol = headerTable.querySelector<HTMLElement>('colgroup col.ant-table-cell-scrollbar');
  const scrollbarWidth =
    parseStylePx(scrollbarCol?.style?.width) ||
    scrollbarTh?.offsetWidth ||
    Math.max(0, bodyEl.offsetWidth - bodyEl.clientWidth);

  return {
    containerEl,
    headerTable,
    bodyTable,
    isSplitTable: true,
    scrollbarWidth,
  };
}

function isAutoColgroup(el: Element, attrPrefix: string): boolean {
  return (
    el.getAttribute(`data-${attrPrefix}-auto-colgroup`) === 'true' ||
    (attrPrefix !== 'cz' && el.getAttribute('data-cz-auto-colgroup') === 'true')
  );
}

function isAutoCol(el: Element, attrPrefix: string): boolean {
  return (
    el.getAttribute(`data-${attrPrefix}-auto-col`) === 'true' ||
    (attrPrefix !== 'cz' && el.getAttribute('data-cz-auto-col') === 'true')
  );
}

function syncColgroup(
  table: HTMLTableElement,
  widths: number[],
  preserveTrailingScrollbarCol: boolean,
  scrollbarWidth: number,
  attrPrefix: string
): void {
  const directColgroups = Array.from(table.children).filter(
    (el): el is HTMLTableColElement => el.tagName === 'COLGROUP'
  );

  const reactColgroup = directColgroups.find((cg) => !isAutoColgroup(cg, attrPrefix));
  let colgroup: HTMLTableColElement;
  if (reactColgroup) {
    for (const cg of directColgroups) {
      if (cg !== reactColgroup && isAutoColgroup(cg, attrPrefix)) {
        cg.remove();
      }
    }
    colgroup = reactColgroup;
  } else if (directColgroups.length > 0) {
    colgroup = directColgroups[0];
  } else {
    colgroup = document.createElement('colgroup') as unknown as HTMLTableColElement;
    colgroup.setAttribute(`data-${attrPrefix}-auto-colgroup`, 'true');
    table.prepend(colgroup);
  }

  const allCols = Array.from(colgroup.children).filter(
    (el): el is HTMLTableColElement => el.tagName === 'COL'
  );

  const lastCol = allCols[allCols.length - 1];
  const trailingScrollbarCol =
    preserveTrailingScrollbarCol &&
    lastCol &&
    !isAutoCol(lastCol, attrPrefix) &&
    (lastCol.classList.contains('ant-table-cell-scrollbar') ||
      (scrollbarWidth > 0 && allCols.length > widths.length))
      ? lastCol
      : null;

  const nonScrollbarCols = trailingScrollbarCol ? allCols.slice(0, -1) : allCols;
  const reactCols = nonScrollbarCols.filter((c) => !isAutoCol(c, attrPrefix));
  const autoCols = nonScrollbarCols.filter((c) => isAutoCol(c, attrPrefix));

  const neededAutoCols = Math.max(0, widths.length - reactCols.length);
  if (autoCols.length > neededAutoCols) {
    for (let i = autoCols.length - 1; i >= neededAutoCols; i -= 1) {
      autoCols[i].remove();
      autoCols.pop();
    }
  }
  while (autoCols.length < neededAutoCols) {
    const col = document.createElement('col');
    col.setAttribute(`data-${attrPrefix}-auto-col`, 'true');
    if (trailingScrollbarCol) {
      colgroup.insertBefore(col, trailingScrollbarCol);
    } else {
      colgroup.appendChild(col);
    }
    autoCols.push(col);
  }
  for (const ac of autoCols) {
    if (trailingScrollbarCol) {
      if (ac.nextSibling !== trailingScrollbarCol) {
        colgroup.insertBefore(ac, trailingScrollbarCol);
      }
    } else if (ac.nextSibling !== null) {
      colgroup.appendChild(ac);
    }
  }

  const orderedDataCols = [...reactCols, ...autoCols];
  const applyCount = Math.min(widths.length, orderedDataCols.length);
  for (let i = 0; i < applyCount; i += 1) {
    const px = `${widths[i]}px`;
    if (orderedDataCols[i].style.width !== px) orderedDataCols[i].style.width = px;
    if (orderedDataCols[i].style.minWidth !== px) orderedDataCols[i].style.minWidth = px;
  }
  if (trailingScrollbarCol && scrollbarWidth > 0) {
    const sbPx = `${scrollbarWidth}px`;
    if (trailingScrollbarCol.style.width !== sbPx) trailingScrollbarCol.style.width = sbPx;
  }
}

function isAppliedTableIntact(
  table: HTMLTableElement,
  expectedWidths: number[],
  expectedTableWidth: number,
  hasTrailingScrollbarCol: boolean,
  attrPrefix: string
): boolean {
  if (table.getAttribute(`data-${attrPrefix}-auto-width`) !== 'applied') return false;
  if (table.style.tableLayout !== 'fixed') return false;
  if (table.style.width !== `${expectedTableWidth}px`) return false;

  const colgroups = Array.from(table.children).filter((el) => el.tagName === 'COLGROUP');
  if (colgroups.length !== 1) return false;

  const cols = Array.from(colgroups[0].children).filter(
    (el): el is HTMLTableColElement => el.tagName === 'COL'
  );
  const dataCols =
    hasTrailingScrollbarCol &&
    cols.length === expectedWidths.length + 1 &&
    !isAutoCol(cols[cols.length - 1], attrPrefix)
      ? cols.slice(0, -1)
      : cols;

  if (dataCols.length !== expectedWidths.length) return false;
  for (let i = 0; i < expectedWidths.length; i += 1) {
    if (dataCols[i].style.width !== `${expectedWidths[i]}px`) return false;
  }
  return true;
}

function syncStickyOffsets(
  bodyTable: HTMLTableElement,
  leafHeaders: ParsedLeafHeader[],
  widths: number[],
  scrollbarWidth: number
): void {
  const hasSticky = leafHeaders.some(
    ({ th }) =>
      th.classList.contains('ant-table-cell-fix-left') ||
      th.classList.contains('ant-table-cell-fix-right')
  );
  if (!hasSticky) return;

  const leftOffsets = new Map<number, number>();
  let leftAcc = 0;
  for (let i = 0; i < leafHeaders.length; i += 1) {
    const { colIndex, th } = leafHeaders[i];
    if (th.classList.contains('ant-table-cell-fix-left')) {
      leftOffsets.set(colIndex, leftAcc);
      leftAcc += widths[i];
    }
  }

  const rightOffsets = new Map<number, number>();
  let rightAcc = 0;
  for (let i = leafHeaders.length - 1; i >= 0; i -= 1) {
    const { colIndex, th } = leafHeaders[i];
    if (th.classList.contains('ant-table-cell-fix-right')) {
      rightOffsets.set(colIndex, rightAcc);
      rightAcc += widths[i];
    }
  }

  for (let i = 0; i < leafHeaders.length; i += 1) {
    const { colIndex, th } = leafHeaders[i];
    if (leftOffsets.has(colIndex)) {
      th.style.left = `${leftOffsets.get(colIndex)}px`;
    }
    if (rightOffsets.has(colIndex)) {
      th.style.right = `${(rightOffsets.get(colIndex) ?? 0) + scrollbarWidth}px`;
    }
  }

  const tbody = bodyTable.tBodies[0];
  if (!tbody) return;
  const rows = Array.from(tbody.children).filter(
    (el): el is HTMLTableRowElement =>
      el.tagName === 'TR' &&
      !el.classList.contains('ant-table-measure-row') &&
      !el.classList.contains('ant-table-placeholder') &&
      !el.classList.contains('ant-table-expanded-row')
  );
  const rowSpanLeft: number[] = [];
  for (const row of rows) {
    const tds = Array.from(row.children).filter(
      (el): el is HTMLTableCellElement => el.tagName === 'TD' || el.tagName === 'TH'
    );
    let colCursor = 0;
    for (const td of tds) {
      while ((rowSpanLeft[colCursor] ?? 0) > 0) {
        rowSpanLeft[colCursor] -= 1;
        colCursor += 1;
      }
      const colSpan = Math.max(1, td.colSpan || 1);
      const rowSpan = Math.max(1, td.rowSpan || 1);
      if (rowSpan > 1) {
        for (let dc = 0; dc < colSpan; dc += 1) {
          rowSpanLeft[colCursor + dc] = Math.max(rowSpanLeft[colCursor + dc] ?? 0, rowSpan - 1);
        }
      }
      if (colSpan === 1) {
        if (leftOffsets.has(colCursor) && td.classList.contains('ant-table-cell-fix-left')) {
          td.style.left = `${leftOffsets.get(colCursor)}px`;
        }
        if (rightOffsets.has(colCursor) && td.classList.contains('ant-table-cell-fix-right')) {
          td.style.right = `${rightOffsets.get(colCursor)}px`;
        }
      }
      colCursor += colSpan;
    }
    while (colCursor < rowSpanLeft.length) {
      if ((rowSpanLeft[colCursor] ?? 0) > 0) rowSpanLeft[colCursor] -= 1;
      colCursor += 1;
    }
  }
}

/**
 * 对单个 Ant Design `.ant-table-wrapper` 执行内容自适应最小行高列宽计算并写回 DOM
 */
export function layoutAntdTableWrapper(
  wrapper: HTMLElement,
  overrideOptions?: AntdTableAutoWidthOptions
): AutoColumnWidthResult | null {
  if (!wrapper.isConnected) return null;
  const measureCfg = normalizeMeasureOptions(overrideOptions);
  const attrPrefix = overrideOptions?.attrPrefix || 'cz';

  if (wrapper.closest(measureCfg.optOutSelector)) {
    return null;
  }

  const owned = findOwnedTableElements(wrapper);
  if (!owned) return null;

  const { containerEl, headerTable, bodyTable, isSplitTable, scrollbarWidth } = owned;
  const containerWidth = Math.floor(
    overrideOptions?.containerWidth ?? (containerEl.clientWidth || wrapper.clientWidth || 0)
  );
  if (containerWidth <= 0) return null;

  const thead = headerTable.tHead;
  if (!thead) return null;
  const theadRows = Array.from(thead.children).filter(
    (el): el is HTMLTableRowElement => el.tagName === 'TR'
  );
  const leafHeaders = extractLeafHeadersFromRows(theadRows);
  if (leafHeaders.length === 0) return null;

  const tbody = bodyTable.tBodies[0] ?? null;
  const bodyRows = extractSampledBodyRows(tbody);

  const headerSig = leafHeaders
    .map(
      ({ th }) =>
        `${(th.textContent ?? '').trim()}|${th.getAttribute(`data-${attrPrefix}-col-kind`) ?? th.getAttribute('data-cz-col-kind') ?? ''}`
    )
    .join('§');
  const bodySig = bodyRows
    .map((tr) => {
      const t = (tr.textContent ?? '').replace(/\s+/g, ' ').trim();
      return t.length <= 140 ? t : `${t.length}:${t.slice(0, 80)}~${t.slice(-60)}`;
    })
    .join('¶');

  const prevState = tableStateMap.get(wrapper);
  const widthBucket =
    prevState && Math.abs(containerWidth - prevState.lastContainerWidth) < WIDTH_CHANGE_HYSTERESIS_PX
      ? prevState.lastContainerWidth
      : containerWidth;
  const fingerprint = `${widthBucket}#${leafHeaders.length}#${bodyRows.length}#${headerSig}#${bodySig}`;

  if (
    !overrideOptions?.force &&
    prevState &&
    prevState.fingerprint === fingerprint &&
    isAppliedTableIntact(headerTable, prevState.lastWidths, prevState.lastHeaderTableWidth, isSplitTable, attrPrefix) &&
    (!isSplitTable ||
      bodyTable === headerTable ||
      isAppliedTableIntact(bodyTable, prevState.lastWidths, prevState.lastBodyTableWidth, false, attrPrefix))
  ) {
    return null;
  }

  const firstTh = leafHeaders[0].th;
  const firstBodyTd = bodyRows[0]?.querySelector<HTMLTableCellElement>('td') ?? null;
  const thStyle = typeof window !== 'undefined' && window.getComputedStyle ? window.getComputedStyle(firstTh) : null;
  const tdStyle =
    firstBodyTd && typeof window !== 'undefined' && window.getComputedStyle
      ? window.getComputedStyle(firstBodyTd)
      : null;

  const headerFont = buildFontString(thStyle, 14, '600');
  const bodyFont = buildFontString(tdStyle, 14, '400');
  const monoFont = `400 ${tdStyle?.fontSize || '14px'} ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace`;
  const defaultPadding = readHorizontalPadding(firstBodyTd || firstTh, 24);

  const colCellStats: CellWalkStats[][] = leafHeaders.map(() => []);
  const colHasEllipsis: boolean[] = leafHeaders.map(() => false);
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
        if (td.classList.contains('ant-table-cell-ellipsis')) {
          colHasEllipsis[colCursor] = true;
        }
        colCellStats[colCursor].push(measureCellElement(td, bodyFont, monoFont, measureCfg));
      }
      colCursor += span;
    }
    while (colCursor < bodyRowSpanLeft.length) {
      if ((bodyRowSpanLeft[colCursor] ?? 0) > 0) bodyRowSpanLeft[colCursor] -= 1;
      colCursor += 1;
    }
  }

  const existingCols = Array.from(headerTable.querySelectorAll<HTMLTableColElement>('colgroup > col'));

  const inputs: ColumnMeasurementInput[] = leafHeaders.map(({ th, headerColSpan }, idx) => {
    const headerText = (th.textContent ?? '').replace(/\s+/g, ' ').trim();
    const rawHeaderW = measureHeaderContentWidth(th, headerFont, monoFont, measureCfg);
    const headerContentWidth =
      headerColSpan > 1 ? Math.ceil(rawHeaderW / headerColSpan) : rawHeaderW;
    const kind = inferColumnKind(
      th,
      headerColSpan > 1 ? '' : headerText,
      colCellStats[idx],
      colHasEllipsis[idx],
      measureCfg,
      attrPrefix
    );

    const explicitFixed = parseDataNumber(
      th,
      `data-${attrPrefix}-col-fixed`,
      attrPrefix !== 'cz' ? 'data-cz-col-fixed' : undefined
    );
    const explicitMin = parseDataNumber(
      th,
      `data-${attrPrefix}-col-min`,
      attrPrefix !== 'cz' ? 'data-cz-col-min' : undefined
    );
    const explicitMax = parseDataNumber(
      th,
      `data-${attrPrefix}-col-max`,
      attrPrefix !== 'cz' ? 'data-cz-col-max' : undefined
    );
    const isLockedAttr =
      th.getAttribute(`data-${attrPrefix}-col-lock`) === 'true' ||
      (attrPrefix !== 'cz' && th.getAttribute('data-cz-col-lock') === 'true');

    let fixedWidth = explicitFixed;
    if (fixedWidth == null && kind === 'chrome') {
      const colW = parseStylePx(existingCols[idx]?.style?.width);
      fixedWidth = Math.max(36, Math.min(56, Math.round(colW ?? th.offsetWidth ?? 44)));
    } else if (fixedWidth == null && isLockedAttr) {
      const colW = parseStylePx(existingCols[idx]?.style?.width);
      if (colW) fixedWidth = Math.round(colW);
    }

    const cells: CellMeasurement[] = colCellStats[idx].map((s) => ({
      lineWidths: s.lineWidths,
      atomicMinWidth: s.atomicMinWidth,
      baseLines: Math.max(1, s.lineWidths.length),
    }));

    return {
      index: idx,
      kind,
      headerContentWidth,
      horizontalPadding: kind === 'chrome' ? 8 : defaultPadding,
      cells,
      fixedWidth,
      minWidth: explicitMin,
      maxWidth: explicitMax,
    };
  });

  const effectiveContainerWidth = isSplitTable
    ? Math.max(0, containerWidth - scrollbarWidth)
    : containerWidth;

  const result = computeOptimalTableColumnWidths(inputs, {
    ...overrideOptions,
    containerWidth: effectiveContainerWidth,
  });

  const headerTableWidth = result.totalWidth + (isSplitTable ? scrollbarWidth : 0);
  const bodyTableWidth = result.totalWidth;

  syncColgroup(headerTable, result.widths, isSplitTable, scrollbarWidth, attrPrefix);
  headerTable.style.tableLayout = 'fixed';
  headerTable.style.width = `${headerTableWidth}px`;
  headerTable.style.minWidth = '100%';
  headerTable.setAttribute(`data-${attrPrefix}-auto-width`, 'applied');
  headerTable.setAttribute(`data-${attrPrefix}-auto-regime`, result.regime);

  if (isSplitTable && bodyTable !== headerTable) {
    syncColgroup(bodyTable, result.widths, false, 0, attrPrefix);
    bodyTable.style.tableLayout = 'fixed';
    bodyTable.style.width = `${bodyTableWidth}px`;
    bodyTable.style.minWidth = '100%';
    bodyTable.setAttribute(`data-${attrPrefix}-auto-width`, 'applied');
    bodyTable.setAttribute(`data-${attrPrefix}-auto-regime`, result.regime);
  }

  const wrapSet = new Set(result.wrapHeaderColumnIndices);
  for (let i = 0; i < leafHeaders.length; i += 1) {
    const { th } = leafHeaders[i];
    if (wrapSet.has(i)) {
      th.setAttribute(`data-${attrPrefix}-wrap-th`, 'true');
    } else if (th.hasAttribute(`data-${attrPrefix}-wrap-th`)) {
      th.removeAttribute(`data-${attrPrefix}-wrap-th`);
    }
  }

  syncStickyOffsets(bodyTable, leafHeaders, result.widths, isSplitTable ? scrollbarWidth : 0);

  tableStateMap.set(wrapper, {
    fingerprint,
    lastContainerWidth: containerWidth,
    lastWidths: result.widths,
    lastHeaderTableWidth: headerTableWidth,
    lastBodyTableWidth: bodyTableWidth,
  });

  return result;
}

/**
 * 安装全局 Ant Design 表格自适应列宽观测器
 */
export function installGlobalAntdTableAutoWidth(
  root: HTMLElement | Document = document,
  options?: AntdTableAutoWidthOptions
): () => void {
  const rootEl: HTMLElement =
    root instanceof Document ? root.body || root.documentElement : root;
  if (!rootEl) return () => {};

  const measureCfg = normalizeMeasureOptions(options);
  const pendingWrappers = new Set<HTMLElement>();
  const observedContainers = new WeakSet<HTMLElement>();
  const observedTables = new WeakSet<HTMLTableElement>();
  let rafId: number | null = null;
  let isApplying = false;
  let disposed = false;

  const scheduleWrapper = (wrapper: HTMLElement) => {
    if (disposed || !wrapper.isConnected) return;
    if (wrapper.closest(measureCfg.optOutSelector)) return;
    pendingWrappers.add(wrapper);
    if (rafId == null) {
      const raf =
        typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function'
          ? window.requestAnimationFrame.bind(window)
          : (cb: FrameRequestCallback) => window.setTimeout(() => cb(Date.now()), 16);
      rafId = raf(flush);
    }
  };

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver((entries) => {
      if (isApplying || disposed) return;
      for (const entry of entries) {
        const wrapper = (entry.target as HTMLElement).closest<HTMLElement>('.ant-table-wrapper');
        if (wrapper) scheduleWrapper(wrapper);
      }
    });
  }

  const tableStyleObserver =
    typeof MutationObserver !== 'undefined'
      ? new MutationObserver((mutations) => {
          if (isApplying || disposed) return;
          for (const m of mutations) {
            const target = m.target as HTMLElement | null;
            if (!target || (target.tagName !== 'TABLE' && target.tagName !== 'COL')) continue;
            const wrapper = target.closest<HTMLElement>('.ant-table-wrapper');
            if (wrapper) scheduleWrapper(wrapper);
          }
        })
      : null;

  const observeOwnedTables = (wrapper: HTMLElement) => {
    if (!tableStyleObserver) return;
    const owned = findOwnedTableElements(wrapper);
    if (!owned) return;
    const targets =
      owned.isSplitTable && owned.bodyTable !== owned.headerTable
        ? [owned.headerTable, owned.bodyTable]
        : [owned.headerTable];
    for (const tbl of targets) {
      if (!observedTables.has(tbl)) {
        observedTables.add(tbl);
        tableStyleObserver.observe(tbl, {
          attributes: true,
          attributeFilter: ['style'],
          subtree: true,
        });
      }
    }
  };

  const registerWrapper = (wrapper: HTMLElement) => {
    if (wrapper.closest(measureCfg.optOutSelector)) return;
    const container = wrapper.querySelector<HTMLElement>('.ant-table-container') || wrapper;
    if (resizeObserver && !observedContainers.has(container)) {
      observedContainers.add(container);
      resizeObserver.observe(container);
    }
    observeOwnedTables(wrapper);
    scheduleWrapper(wrapper);
  };

  const scanUnder = (node: Node) => {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    if (el.classList.contains('ant-table-wrapper')) registerWrapper(el);
    const wrappers = el.querySelectorAll<HTMLElement>('.ant-table-wrapper');
    for (let i = 0; i < wrappers.length; i += 1) registerWrapper(wrappers[i]);
    const ancestorWrapper = el.closest<HTMLElement>('.ant-table-wrapper');
    if (ancestorWrapper) registerWrapper(ancestorWrapper);
  };

  const flush = () => {
    rafId = null;
    if (disposed || pendingWrappers.size === 0) return;

    const batch = Array.from(pendingWrappers);
    pendingWrappers.clear();

    isApplying = true;
    try {
      for (const wrapper of batch) {
        if (!wrapper.isConnected) continue;
        const container = wrapper.querySelector<HTMLElement>('.ant-table-container') || wrapper;
        if (resizeObserver && !observedContainers.has(container)) {
          observedContainers.add(container);
          resizeObserver.observe(container);
        }
        observeOwnedTables(wrapper);
        layoutAntdTableWrapper(wrapper, options);
      }
    } finally {
      mutationObserver?.takeRecords();
      tableStyleObserver?.takeRecords();
      isApplying = false;
    }
  };

  const mutationObserver =
    typeof MutationObserver !== 'undefined'
      ? new MutationObserver((mutations) => {
          if (isApplying || disposed) return;
          for (const m of mutations) {
            const target = m.target;
            if (m.type === 'childList') {
              for (let i = 0; i < m.addedNodes.length; i += 1) scanUnder(m.addedNodes[i]);
              const owner =
                target.nodeType === Node.ELEMENT_NODE
                  ? (target as HTMLElement).closest<HTMLElement>('.ant-table-wrapper')
                  : target.parentElement?.closest<HTMLElement>('.ant-table-wrapper');
              if (owner) registerWrapper(owner);
            } else if (m.type === 'characterData') {
              const owner = target.parentElement?.closest<HTMLElement>('.ant-table-wrapper');
              if (owner) registerWrapper(owner);
            }
          }
        })
      : null;

  mutationObserver?.observe(rootEl, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  scanUnder(rootEl);

  const fontsReady =
    typeof document !== 'undefined' && 'fonts' in document && document.fonts?.ready
      ? document.fonts.ready
      : null;
  fontsReady?.then(() => {
    if (disposed) return;
    clearTextWidthCache();
    isApplying = true;
    try {
      const wrappers = rootEl.querySelectorAll<HTMLElement>('.ant-table-wrapper');
      for (let i = 0; i < wrappers.length; i += 1) {
        layoutAntdTableWrapper(wrappers[i], { ...options, force: true });
      }
    } finally {
      mutationObserver?.takeRecords();
      tableStyleObserver?.takeRecords();
      isApplying = false;
    }
  });

  const onWindowResize = () => {
    if (!disposed) scanUnder(rootEl);
  };
  if (typeof window !== 'undefined' && !resizeObserver) {
    window.addEventListener('resize', onWindowResize, { passive: true });
  }

  return () => {
    disposed = true;
    if (rafId != null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafId);
    }
    mutationObserver?.disconnect();
    tableStyleObserver?.disconnect();
    resizeObserver?.disconnect();
    if (typeof window !== 'undefined' && !resizeObserver) {
      window.removeEventListener('resize', onWindowResize);
    }
    pendingWrappers.clear();
  };
}
