/**
 * cunzai-table-layout · 通用表格自适应最小行高列宽核心算法（纯计算内核，零框架与业务耦合）
 *
 * 算法综合借鉴以下开源与学术标杆：
 * 1. Hurst / Marriott / Moulder《Automatic Minimal-Height Table Layout》：
 *    以最小化表格总行高 sum_r max_c h(r, c; w_c) 为核心目标，采用光滑凸松弛（Lp 临界路径能量）
 *    解决双列同为瓶颈时的贪心死锁，并辅以离散跨行松弛精调（Slack Reclaiming）。
 * 2. Textualize/rich（_calculate_column_widths / ratio_distribute）与 Nukesor/comfy-table：
 *    双边界（可读下界 minFloor / 单行自然上界 naturalMax）+ 语义列分类 + 两级盈余美观分配，
 *    解决“内容都少 / 列数少”时的视觉均衡与留白比例问题。
 * 3. MUI X Data Grid（outliersFactor）与 AG Grid / Glide Data Grid（Canvas 文本度量）：
 *    结合 Canvas 2D 字体精确测量（无浏览器时回退东亚字符宽度表）与逐行频次加权/离群抑制，
 *    避免单条超长异常数据挤爆兄弟列，同时彻底根治中文（CJK）在原生 HTML table-layout: auto 下
 *    因单字可折行而被压扁为 1~2 字竖排的通病。
 */

export type ColumnSemanticKind =
  | 'chrome' // 选择框、展开图标等系统辅助列：严格锁宽，绝不拉伸或压缩
  | 'compact' // 编号、纯数字、短状态徽章、短类型签：紧凑贴合内容，少占盈余空间
  | 'nowrap' // 日期时间、订单号、手机号、显式不折行列：优先保持单行不折断
  | 'action' // 操作按钮/链接列：紧凑排列，空间充裕时单行，极端窄屏允许按钮组换行
  | 'ellipsis' // 显式省略号单行列（AntD ellipsis）：高度恒定 1 行，优先保障基本可读宽度并按截断量获益
  | 'text'; // 通用正文/主标题/描述列：弹性吸收宽度以压低整行高度，并在宽裕时美观分摊空间

export interface CellMeasurement {
  /** 单元格内各独立逻辑行（如上下堆叠的标题 + 副标题 div）未折行时的内容宽度（px，不含单元格 padding） */
  lineWidths: number[];
  /** 单元格内不可拆分的原子最小宽度（px，如最宽按钮、输入框、单个徽章、头像+间距、最长英文单词） */
  atomicMinWidth: number;
  /** 可选：该单元格的基础最小行数（默认为 max(1, lineWidths.length)） */
  baseLines?: number;
}

export interface ColumnMeasurementInput {
  /** 列索引（0..N-1） */
  index: number;
  /** 列语义类型 */
  kind: ColumnSemanticKind;
  /** 表头文本 + 排序/筛选图标的未折行内容宽度（px，不含表头 padding） */
  headerContentWidth: number;
  /** 单元格左右内边距与边框总和（px，默认 24） */
  horizontalPadding: number;
  /** 采样到的每一行单元格测量结果（空表为空数组） */
  cells: CellMeasurement[];
  /** 可选：强制锁定宽度（px，用于系统列或业务显式锁定列） */
  fixedWidth?: number;
  /** 可选：外部显式最小宽度约束（px） */
  minWidth?: number;
  /** 可选：外部显式最大宽度约束（px） */
  maxWidth?: number;
}

export interface AutoColumnWidthOptions {
  /** 表格可见容器宽度（px） */
  containerWidth: number;
  /** 溢出滚动模式下单列最大自适应宽度软上限（px，避免单条千字长文撑出超宽滚动条） */
  maxAutoColumnWidth?: number;
  /** 防亚像素舍入误折行的安全缓冲（px，默认 8） */
  safetyBuffer?: number;
  /** 光滑临界路径 Lp 范数指数（默认 4，越大越聚焦于每行最高瓶颈列） */
  lpExponent?: number;
  /** 离群值判定倍数（相对 P85，默认 2.2） */
  outlierFactor?: number;
  /** 正文列防 CJK 竖排压缩的基础可读最小宽度（px，默认按容器自动取 104~124） */
  minReadableTextWidth?: number;
  /** 表头允许保持单行的最大软下界（px，超过该值的超长表头在紧张时可折成 2 行，默认 180） */
  maxSingleLineHeaderMin?: number;
}

export interface AutoColumnWidthResult {
  /** 每列计算得到的最终整数像素宽度 */
  widths: number[];
  /** 表格总宽度（所有列宽之和） */
  totalWidth: number;
  /** 是否需要容器横向滚动（totalWidth > containerWidth） */
  needsHorizontalScroll: boolean;
  /** 实际命中的布局模式 */
  regime: 'empty' | 'spacious' | 'optimal-fit' | 'overflow-scroll';
  /** 当前列宽下估算的表格离散总行高（以文本行数为单位） */
  estimatedTotalRowLines: number;
  /** 哪些列在紧张空间下需要允许表头换行（索引集合） */
  wrapHeaderColumnIndices: number[];
}

interface ColumnProfile {
  index: number;
  kind: ColumnSemanticKind;
  padding: number;
  headerFullWidth: number;
  headerFloor: number;
  minFloor: number;
  naturalMax: number;
  typicalMax: number;
  hardMax: number;
  locked: boolean;
  cells: CellMeasurement[];
}

const DEFAULT_SAFETY_BUFFER = 8;
const DEFAULT_LP_EXPONENT = 4;
const DEFAULT_OUTLIER_FACTOR = 2.2;
const DEFAULT_MAX_SINGLE_LINE_HEADER_MIN = 180;
const MIN_CONTENT_WIDTH_GUARD = 16;

// 离屏 Canvas 文本宽度缓存（有界 LRU 风格清理，防长期驻留内存增长）
const TEXT_WIDTH_CACHE = new Map<string, number>();
const MAX_TEXT_CACHE_SIZE = 4096;
let sharedCanvasCtx: CanvasRenderingContext2D | null | undefined;

/** 清空文本宽度缓存（例如 Web 字体加载完成后重新精确度量） */
export function clearTextWidthCache(): void {
  TEXT_WIDTH_CACHE.clear();
}

function getCanvas2dContext(): CanvasRenderingContext2D | null {
  if (sharedCanvasCtx !== undefined) {
    return sharedCanvasCtx;
  }
  if (
    typeof document === 'undefined' ||
    (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || ''))
  ) {
    sharedCanvasCtx = null;
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    sharedCanvasCtx = ctx || null;
  } catch {
    sharedCanvasCtx = null;
  }
  return sharedCanvasCtx;
}

function parseFontSizePx(font: string): number {
  const match = font.match(/(\d+(?:\.\d+)?)px/);
  if (!match) return 14;
  const parsed = Number.parseFloat(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 14;
}

function isFullWidthCodePoint(cp: number): boolean {
  return (
    (cp >= 0x1100 && cp <= 0x115f) || // Hangul Jamo
    (cp >= 0x2e80 && cp <= 0x303e) || // CJK Radicals / Punctuation
    (cp >= 0x3040 && cp <= 0x33ff) || // Hiragana / Katakana / CJK Compat
    (cp >= 0x3400 && cp <= 0x4dbf) || // CJK Extension A
    (cp >= 0x4e00 && cp <= 0x9fff) || // CJK Unified Ideographs
    (cp >= 0xa000 && cp <= 0xa4cf) || // Yi
    (cp >= 0xac00 && cp <= 0xd7af) || // Hangul Syllables
    (cp >= 0xf900 && cp <= 0xfaff) || // CJK Compatibility Ideographs
    (cp >= 0xfe10 && cp <= 0xfe6f) || // CJK Forms
    (cp >= 0xff01 && cp <= 0xff60) || // Fullwidth ASCII variants
    (cp >= 0xffe0 && cp <= 0xffe6) || // Fullwidth symbols
    (cp >= 0x1f300 && cp <= 0x1faff) // Emoji
  );
}

/**
 * 纯函数估算单行文本像素宽度：
 * - 浏览器环境优先使用离屏 Canvas 2D `measureText`（无 DOM 回流）
 * - 无 Canvas 环境（Vitest/JSDOM/SSR）回退为精确的东亚全角/半角字宽模型
 */
export function estimateTextWidth(
  text: string,
  font = '14px Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif'
): number {
  if (!text) return 0;
  const normalized = text.replace(/\s+/g, ' ');
  if (!normalized.trim()) return 0;

  const cacheKey = `${font}|${normalized}`;
  const cached = TEXT_WIDTH_CACHE.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }

  let width = 0;
  const ctx = getCanvas2dContext();
  if (ctx) {
    ctx.font = font;
    const measured = ctx.measureText(normalized).width;
    if (Number.isFinite(measured) && measured > 0) {
      width = measured;
    }
  }

  if (width <= 0) {
    const fontSize = parseFontSizePx(font);
    const isBold = /\b(600|700|800|bold)\b/i.test(font);
    const isMono = /monospace|mono|consolas|menlo/i.test(font);
    const boldFactor = isBold ? 1.04 : 1.0;

    let units = 0;
    for (const ch of normalized) {
      const cp = ch.codePointAt(0) ?? 0;
      if (isFullWidthCodePoint(cp)) {
        units += 1.0;
      } else if (isMono) {
        units += 0.6;
      } else if (ch === ' ' || ch === 'i' || ch === 'l' || ch === 'I' || ch === '.' || ch === ',' || ch === ':' || ch === ';' || ch === '|') {
        units += 0.34;
      } else if (ch === 'm' || ch === 'w' || ch === 'M' || ch === 'W' || ch === '@' || ch === '%') {
        units += 0.82;
      } else if (cp >= 65 && cp <= 90) {
        units += 0.68;
      } else if (cp >= 48 && cp <= 57) {
        units += 0.58;
      } else {
        units += 0.54;
      }
    }
    width = units * fontSize * boldFactor;
  }

  if (TEXT_WIDTH_CACHE.size >= MAX_TEXT_CACHE_SIZE) {
    TEXT_WIDTH_CACHE.clear();
  }
  TEXT_WIDTH_CACHE.set(cacheKey, width);
  return width;
}

function sanitizeNonNegativeFinite(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function sanitizePositiveFinite(value: number | undefined, fallback: number, minVal: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Math.max(minVal, value);
}

/** 计算已排序非空数组的百分位数（p 取 0~100） */
function percentileSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/** 估算单个单元格在给定可用内容宽度 u 下的连续行数（用于凸优化梯度） */
export function estimateCellContinuousLines(
  cell: CellMeasurement,
  contentWidth: number,
  kind: ColumnSemanticKind
): number {
  if (kind === 'ellipsis' || kind === 'chrome') {
    return 1;
  }
  const u = Math.max(MIN_CONTENT_WIDTH_GUARD, contentWidth);
  if (cell.lineWidths.length === 0) {
    return Math.max(1, cell.baseLines ?? 1);
  }
  let lines = 0;
  for (let i = 0; i < cell.lineWidths.length; i += 1) {
    const lw = cell.lineWidths[i];
    lines += lw > u ? lw / u : 1;
  }
  return Math.max(cell.baseLines ?? 1, lines);
}

/** 估算单个单元格在给定可用内容宽度 u 下的离散整数行数（用于真实行高评估与精调） */
export function estimateCellDiscreteLines(
  cell: CellMeasurement,
  contentWidth: number,
  kind: ColumnSemanticKind
): number {
  if (kind === 'ellipsis' || kind === 'chrome') {
    return 1;
  }
  const u = Math.max(MIN_CONTENT_WIDTH_GUARD, contentWidth);
  if (cell.lineWidths.length === 0) {
    return Math.max(1, cell.baseLines ?? 1);
  }
  let lines = 0;
  for (let i = 0; i < cell.lineWidths.length; i += 1) {
    const lw = cell.lineWidths[i];
    // 允许 1px 浮点容差，避免 100.01 / 100 被误判为 2 行
    lines += lw > u + 1 ? Math.ceil(lw / u) : 1;
  }
  return Math.max(cell.baseLines ?? 1, lines);
}

function getRowCount(profiles: ColumnProfile[]): number {
  let maxRows = 0;
  for (let c = 0; c < profiles.length; c += 1) {
    if (profiles[c].cells.length > maxRows) {
      maxRows = profiles[c].cells.length;
    }
  }
  return maxRows;
}

function computeTotalDiscreteRowLines(
  profiles: ColumnProfile[],
  widths: number[],
  safetyBuffer: number
): number {
  const rowCount = getRowCount(profiles);
  if (rowCount === 0) return 0;

  let total = 0;
  for (let r = 0; r < rowCount; r += 1) {
    let rowMax = 1;
    for (let c = 0; c < profiles.length; c += 1) {
      const p = profiles[c];
      const cell = p.cells[r];
      if (!cell) continue;
      const contentWidth = widths[c] - p.padding - safetyBuffer;
      const lines = estimateCellDiscreteLines(cell, contentWidth, p.kind);
      if (lines > rowMax) rowMax = lines;
    }
    total += rowMax;
  }
  return total;
}

/**
 * 构建每列的固有画像（安全可读下界、单行自然宽、离群抑制典型宽、硬上限）
 */
function buildColumnProfiles(
  columns: ColumnMeasurementInput[],
  options: Required<
    Pick<
      AutoColumnWidthOptions,
      'containerWidth' | 'maxAutoColumnWidth' | 'safetyBuffer' | 'outlierFactor' | 'minReadableTextWidth' | 'maxSingleLineHeaderMin'
    >
  >
): ColumnProfile[] {
  const { safetyBuffer, outlierFactor, minReadableTextWidth, maxSingleLineHeaderMin } = options;

  return columns.map((col) => {
    const padding = sanitizeNonNegativeFinite(col.horizontalPadding, 24);
    const safeHeaderContent = sanitizeNonNegativeFinite(col.headerContentWidth, 0);
    const headerFullWidth = Math.ceil(safeHeaderContent + padding + safetyBuffer);

    const sanitizedCells: CellMeasurement[] = (col.cells || []).map((cell) => {
      const cleanLines = (cell?.lineWidths || []).map((lw) =>
        typeof lw === 'number' && Number.isFinite(lw) && lw > 0 ? lw : 0
      );
      const cleanAtomic = sanitizeNonNegativeFinite(cell?.atomicMinWidth, 0);
      const cleanBaseLines =
        typeof cell?.baseLines === 'number' && Number.isFinite(cell.baseLines) && cell.baseLines >= 1
          ? Math.round(cell.baseLines)
          : Math.max(1, cleanLines.length);
      return {
        lineWidths: cleanLines,
        atomicMinWidth: cleanAtomic,
        baseLines: cleanBaseLines,
      };
    });

    const validFixedWidth =
      typeof col.fixedWidth === 'number' && Number.isFinite(col.fixedWidth) && col.fixedWidth > 0
        ? col.fixedWidth
        : undefined;

    if (col.kind === 'chrome' || validFixedWidth != null) {
      const lockedW = Math.ceil(validFixedWidth ?? Math.max(36, headerFullWidth));
      return {
        index: col.index,
        kind: col.kind,
        padding,
        headerFullWidth,
        headerFloor: lockedW,
        minFloor: lockedW,
        naturalMax: lockedW,
        typicalMax: lockedW,
        hardMax: lockedW,
        locked: true,
        cells: sanitizedCells,
      };
    }

    const headerFloor =
      headerFullWidth <= maxSingleLineHeaderMin
        ? headerFullWidth
        : Math.max(96, Math.min(headerFullWidth, Math.round(maxSingleLineHeaderMin * 0.72)));

    const cellMaxList: number[] = [];
    let maxCellContent = 0;
    let maxAtomicContent = 0;

    for (let r = 0; r < sanitizedCells.length; r += 1) {
      const cell = sanitizedCells[r];
      let cellSingleLine = cell.atomicMinWidth;
      for (let j = 0; j < cell.lineWidths.length; j += 1) {
        if (cell.lineWidths[j] > cellSingleLine) {
          cellSingleLine = cell.lineWidths[j];
        }
      }
      if (cellSingleLine > 0) {
        cellMaxList.push(cellSingleLine);
      }
      if (cellSingleLine > maxCellContent) {
        maxCellContent = cellSingleLine;
      }
      if (cell.atomicMinWidth > maxAtomicContent) {
        maxAtomicContent = cell.atomicMinWidth;
      }
    }

    const naturalMax = Math.ceil(Math.max(headerFullWidth, maxCellContent + padding + safetyBuffer, 48));

    // MUI X 风格离群抑制：防止单个超长异常单元格把溢出滚动模式下的上限无限拉爆
    let typicalMax = naturalMax;
    if (cellMaxList.length >= 5) {
      cellMaxList.sort((a, b) => a - b);
      const p85 = percentileSorted(cellMaxList, 85);
      if (p85 > 0 && maxCellContent > p85 * outlierFactor && maxCellContent > 260) {
        typicalMax = Math.ceil(Math.max(headerFullWidth, p85 * 1.2 + padding + safetyBuffer));
      }
    }

    const atomicOuter = maxAtomicContent > 0 ? Math.ceil(maxAtomicContent + padding + safetyBuffer) : 0;
    // 对原子宽做按语义护栏：
    // - action 保留不折行按钮组真实不可拆总宽（最高 440px，避免固定右操作列裁切 3~4 颗按钮）
    // - nowrap 最高 320px，正文最高 220px（兼容卡片/minWidth:220 但防 800px URL 锁死）
    const clampedAtomicFloor =
      col.kind === 'action'
        ? Math.min(atomicOuter, 440)
        : col.kind === 'nowrap'
          ? Math.min(atomicOuter, 320)
          : Math.min(atomicOuter, 220);

    let minFloor: number;
    switch (col.kind) {
      case 'compact':
        // 短数字/编号/状态签：尽量不折行
        minFloor = Math.min(naturalMax, Math.max(headerFloor, clampedAtomicFloor, 56));
        break;
      case 'nowrap':
        // 日期时间/编码：保持完整单行不折断
        minFloor = Math.min(naturalMax, Math.max(headerFloor, clampedAtomicFloor, 72));
        break;
      case 'action':
        // 操作列：若为不折行按钮组（clampedAtomicFloor 覆盖全部按钮），保证完整不裁切；
        // 若为可折行按钮组且整列紧凑（<=168px）也直接保持单行
        minFloor =
          naturalMax <= 168
            ? naturalMax
            : Math.min(naturalMax, Math.max(headerFloor, clampedAtomicFloor, 84));
        break;
      case 'ellipsis':
        // 省略号单行列：至少保留可读视野，不压扁到无法辨认
        minFloor = Math.min(naturalMax, Math.max(headerFloor, 96));
        break;
      case 'text':
      default: {
        // 核心防 CJK 单字竖排挤扁防线：
        // 短正文（<=140px，如姓名/城市）尽量单行；长正文保留足够可读下界（~116-148px）
        if (naturalMax <= 140) {
          minFloor = Math.max(headerFloor, Math.min(naturalMax, Math.max(clampedAtomicFloor, naturalMax)));
        } else {
          const longTextFloor = naturalMax > 260 ? Math.round(minReadableTextWidth * 1.22) : minReadableTextWidth;
          minFloor = Math.min(naturalMax, Math.max(headerFloor, clampedAtomicFloor, longTextFloor));
        }
        break;
      }
    }

    const validMinWidth =
      typeof col.minWidth === 'number' && Number.isFinite(col.minWidth) && col.minWidth > 0
        ? col.minWidth
        : undefined;
    if (validMinWidth != null) {
      minFloor = Math.max(minFloor, Math.ceil(validMinWidth));
    }

    const validMaxWidth =
      typeof col.maxWidth === 'number' && Number.isFinite(col.maxWidth) && col.maxWidth > 0
        ? col.maxWidth
        : undefined;
    const hardMax = validMaxWidth != null ? Math.max(minFloor, Math.ceil(validMaxWidth)) : Number.POSITIVE_INFINITY;

    const effectiveNatural = Math.min(hardMax, Math.max(minFloor, naturalMax));
    const effectiveTypical = Math.min(effectiveNatural, Math.max(minFloor, typicalMax));

    return {
      index: col.index,
      kind: col.kind,
      padding,
      headerFullWidth,
      headerFloor,
      minFloor: Math.min(hardMax, minFloor),
      naturalMax: effectiveNatural,
      typicalMax: effectiveTypical,
      hardMax,
      locked: false,
      cells: sanitizedCells,
    };
  });
}

/**
 * 阶段 3：基于 Lp 光滑临界路径行高能量的凸注水分配
 * 每次将预算投向使 sum_r (sum_c h(r,c)^p)^(1/p) 下降最快的列：
 * - 单行已放下的列梯度严格为 0，绝不浪费像素
 * - 同一行若两列并列瓶颈，两者同步交替展宽，彻底避免纯 max 贪心死锁
 * - 按全部采样行求和，天然具备高频优先、抗单行极端离群值的统计稳健性
 */
function allocateHeightMinimizingBudget(
  profiles: ColumnProfile[],
  widths: number[],
  upperBounds: number[],
  budget: number,
  safetyBuffer: number,
  lpExponent: number
): number {
  let remaining = budget;
  if (remaining <= 0.5) return remaining;

  const rowCount = getRowCount(profiles);
  if (rowCount === 0) return remaining;

  const colCount = profiles.length;
  const maxSteps = 220;
  let stepCount = 0;

  // 缓存每步的连续行高矩阵避免重复分配
  const rowHeights = new Float64Array(colCount);

  while (remaining > 0.5 && stepCount < maxSteps) {
    stepCount += 1;
    const gradients = new Float64Array(colCount);
    let bestCol = -1;
    let bestGrad = 0;

    for (let r = 0; r < rowCount; r += 1) {
      let sumPow = 0;
      for (let c = 0; c < colCount; c += 1) {
        const p = profiles[c];
        const cell = p.cells[r];
        if (!cell) {
          rowHeights[c] = 1;
        } else {
          const u = Math.max(MIN_CONTENT_WIDTH_GUARD, widths[c] - p.padding - safetyBuffer);
          rowHeights[c] = estimateCellContinuousLines(cell, u, p.kind);
        }
        sumPow += Math.pow(rowHeights[c], lpExponent);
      }

      if (sumPow <= colCount + 1e-6) {
        // 本行所有列都已经是 1 行，无需分配任何像素
        continue;
      }

      const lpNorm = Math.pow(sumPow, 1 / lpExponent);
      const normPow = Math.pow(lpNorm, lpExponent - 1);

      for (let c = 0; c < colCount; c += 1) {
        const p = profiles[c];
        if (p.locked || p.kind === 'ellipsis' || widths[c] >= upperBounds[c] - 0.1) continue;
        const cell = p.cells[r];
        if (!cell || cell.lineWidths.length === 0) continue;

        const u = Math.max(MIN_CONTENT_WIDTH_GUARD, widths[c] - p.padding - safetyBuffer);
        let dhdu = 0;
        for (let j = 0; j < cell.lineWidths.length; j += 1) {
          const lw = cell.lineWidths[j];
          if (lw > u) {
            dhdu += lw / (u * u);
          }
        }
        if (dhdu <= 0) continue;

        const criticalWeight = Math.pow(rowHeights[c], lpExponent - 1) / normPow;
        gradients[c] += criticalWeight * dhdu;
      }
    }

    for (let c = 0; c < colCount; c += 1) {
      if (gradients[c] > bestGrad && widths[c] < upperBounds[c] - 0.1) {
        bestGrad = gradients[c];
        bestCol = c;
      }
    }

    if (bestCol === -1 || bestGrad <= 1e-9) {
      break;
    }

    const headroom = upperBounds[bestCol] - widths[bestCol];
    const chunk = Math.max(2, Math.min(10, Math.ceil(remaining / 48)));
    const delta = Math.min(remaining, headroom, chunk);
    widths[bestCol] += delta;
    remaining -= delta;
  }

  // 若所有折行正文已压至单行仍有预算，先分给被截断的 ellipsis 列以提升信息可读性
  if (remaining > 0.5) {
    const ellipsisNeeds: Array<{ col: number; need: number }> = [];
    let totalNeed = 0;
    for (let c = 0; c < colCount; c += 1) {
      const p = profiles[c];
      if (!p.locked && p.kind === 'ellipsis' && widths[c] < upperBounds[c]) {
        const need = upperBounds[c] - widths[c];
        ellipsisNeeds.push({ col: c, need });
        totalNeed += need;
      }
    }
    if (totalNeed > 0) {
      const grant = Math.min(remaining, totalNeed);
      for (const item of ellipsisNeeds) {
        const add = grant * (item.need / totalNeed);
        widths[item.col] += add;
        remaining -= add;
      }
    }
  }

  // 若仍有剩余预算（例如表头超长但正文已单行），补齐被折断的表头
  if (remaining > 0.5) {
    for (let c = 0; c < colCount; c += 1) {
      const p = profiles[c];
      if (p.locked) continue;
      const targetHeader = Math.min(upperBounds[c], p.headerFullWidth);
      if (widths[c] < targetHeader && remaining > 0) {
        const add = Math.min(remaining, targetHeader - widths[c]);
        widths[c] += add;
        remaining -= add;
      }
    }
  }

  return Math.max(0, remaining);
}

/**
 * 阶段 4：离散跨行松弛精调（Slack Reclaiming）
 * 在不增加任何列离散行数且不低于 minFloor 的前提下，
 * 将处于“行内富余区”（如 1.35 行，缩减 10px 仍是 2 行）的安全余量转移给仅差几像素即可减少 1 行的瓶颈列。
 */
function polishDiscreteRowHeights(
  profiles: ColumnProfile[],
  widths: number[],
  upperBounds: number[],
  safetyBuffer: number
): void {
  const rowCount = getRowCount(profiles);
  if (rowCount === 0 || profiles.length < 2) return;

  const SLACK_MARGIN = 10; // 保守安全余量，避免亚像素抖动引起反效果
  const MAX_TRANSFERS = 10;

  for (let iter = 0; iter < MAX_TRANSFERS; iter += 1) {
    // 1. 计算当前每行最大离散行数
    const rowMaxLines = new Int32Array(rowCount);
    for (let r = 0; r < rowCount; r += 1) {
      let m = 1;
      for (let c = 0; c < profiles.length; c += 1) {
        const p = profiles[c];
        const cell = p.cells[r];
        if (!cell) continue;
        const lines = estimateCellDiscreteLines(cell, widths[c] - p.padding - safetyBuffer, p.kind);
        if (lines > m) m = lines;
      }
      rowMaxLines[r] = m;
    }

    // 2. 找出最容易通过少量加宽即可真正降低表格总离散行高的候选列
    let bestTargetCol = -1;
    let bestNeedPx = Number.POSITIVE_INFINITY;
    let bestLineGain = 0;

    for (let c = 0; c < profiles.length; c += 1) {
      const p = profiles[c];
      if (p.locked || p.kind === 'ellipsis' || widths[c] >= upperBounds[c] - 1) continue;

      // 寻找让至少 1 个“独占瓶颈行”下降 1 行所需的最小增量
      const u = Math.max(MIN_CONTENT_WIDTH_GUARD, widths[c] - p.padding - safetyBuffer);
      let candidateNeed = Number.POSITIVE_INFINITY;

      for (let r = 0; r < rowCount; r += 1) {
        const cell = p.cells[r];
        if (!cell || rowMaxLines[r] <= 1) continue;
        const myLines = estimateCellDiscreteLines(cell, u, p.kind);
        if (myLines < rowMaxLines[r]) continue;

        // 计算让该单元格最宽折行子块减少 1 行所需的目标内容宽
        for (let j = 0; j < cell.lineWidths.length; j += 1) {
          const lw = cell.lineWidths[j];
          const segLines = lw > u + 1 ? Math.ceil(lw / u) : 1;
          if (segLines <= 1) continue;
          const targetU = Math.ceil(lw / (segLines - 1)) + 1;
          const need = targetU - u;
          if (need > 0 && need < candidateNeed && widths[c] + need <= upperBounds[c]) {
            candidateNeed = need;
          }
        }
      }

      if (!Number.isFinite(candidateNeed) || candidateNeed > 96) continue;

      // 模拟加宽 candidateNeed 后的真实总离散行高收益
      const beforeTotal = computeTotalDiscreteRowLines(profiles, widths, safetyBuffer);
      widths[c] += candidateNeed;
      const afterTotal = computeTotalDiscreteRowLines(profiles, widths, safetyBuffer);
      widths[c] -= candidateNeed;

      const gain = beforeTotal - afterTotal;
      if (gain > 0 && gain / candidateNeed > bestLineGain / bestNeedPx) {
        bestTargetCol = c;
        bestNeedPx = candidateNeed;
        bestLineGain = gain;
      }
    }

    if (bestTargetCol === -1) break;

    // 3. 计算其他列中可零行高代价让渡的安全松弛量
    const donors: Array<{ col: number; slack: number }> = [];
    let totalSlack = 0;

    for (let c = 0; c < profiles.length; c += 1) {
      if (c === bestTargetCol) continue;
      const p = profiles[c];
      if (p.locked || p.kind === 'ellipsis') continue;

      const maxDropByFloor = widths[c] - p.minFloor;
      if (maxDropByFloor <= 1) continue;

      const u = Math.max(MIN_CONTENT_WIDTH_GUARD, widths[c] - p.padding - safetyBuffer);
      let requiredU = 0;
      for (let r = 0; r < rowCount; r += 1) {
        const cell = p.cells[r];
        if (!cell) continue;
        for (let j = 0; j < cell.lineWidths.length; j += 1) {
          const lw = cell.lineWidths[j];
          const segLines = lw > u + 1 ? Math.ceil(lw / u) : 1;
          // 保持当前离散行数 segLines 不增加所需的最低内容宽
          const minUForSameLines = lw / segLines;
          if (minUForSameLines > requiredU) {
            requiredU = minUForSameLines;
          }
        }
      }
      // 不能破坏单行表头
      const minWForHeader = p.headerFullWidth <= widths[c] ? p.headerFullWidth : p.minFloor;
      const safeMinW = Math.max(p.minFloor, minWForHeader, Math.ceil(requiredU + p.padding + safetyBuffer + SLACK_MARGIN));
      const slack = widths[c] - safeMinW;
      if (slack > 1) {
        donors.push({ col: c, slack });
        totalSlack += slack;
      }
    }

    if (totalSlack < bestNeedPx) {
      break;
    }

    // 4. 按松弛比例安全转移宽度，严格验证总离散行高确实下降
    const snapshot = widths.slice();
    const before = computeTotalDiscreteRowLines(profiles, widths, safetyBuffer);
    let leftToTake = bestNeedPx;
    for (let i = 0; i < donors.length && leftToTake > 0; i += 1) {
      const d = donors[i];
      const take = i === donors.length - 1 ? Math.min(d.slack, leftToTake) : Math.min(d.slack, (bestNeedPx * d.slack) / totalSlack);
      widths[d.col] -= take;
      leftToTake -= take;
    }
    widths[bestTargetCol] += bestNeedPx - leftToTake;
    const after = computeTotalDiscreteRowLines(profiles, widths, safetyBuffer);

    if (after >= before) {
      // 若离散验证未获净收益，立即回滚
      for (let c = 0; c < widths.length; c += 1) {
        widths[c] = snapshot[c];
      }
      break;
    }
  }
}

/**
 * 阶段 5：盈余空间两级美观分配（覆盖“内容都少”与“列数少”场景）
 * - Tier 1：系统列不拉伸；ID/数字/徽章/操作列设置柔和上界防止空洞膨胀；
 *   正文列按“均匀基底 + 阻尼内容比例”优雅分摊剩余宽度。
 * - Tier 2：若所有列均达到柔和上界（例如全为紧凑列的 3 列表格），
 *   按阻尼权重平滑摊开至铺满容器 100%，避免末列被拉出巨大空白。
 */
function distributeSurplusAesthetically(
  profiles: ColumnProfile[],
  widths: number[],
  surplus: number
): void {
  let remaining = surplus;
  if (remaining <= 0.5) return;

  const colCount = profiles.length;
  const nonChromeCount = profiles.filter((p) => !p.locked && p.kind !== 'chrome').length;
  if (nonChromeCount === 0) return;

  // Tier 1：带语义柔和上限的注水分配
  const softCaps = profiles.map((p, i) => {
    if (p.locked || p.kind === 'chrome') return widths[i];
    const base = widths[i];
    let cap: number;
    switch (p.kind) {
      case 'compact':
        // 列很少时给略宽呼吸感，但仍不让 ID 列膨胀成 300px
        cap = Math.min(base + (nonChromeCount <= 4 ? 72 : 48), Math.max(base * 1.45, 108));
        break;
      case 'action':
        cap = Math.min(base + (nonChromeCount <= 4 ? 64 : 44), Math.max(base * 1.35, 136));
        break;
      case 'nowrap':
        cap = Math.min(base + (nonChromeCount <= 4 ? 88 : 64), Math.max(base * 1.45, 210));
        break;
      case 'ellipsis':
      case 'text':
      default:
        cap = Number.POSITIVE_INFINITY;
        break;
    }
    return Math.min(p.hardMax, Math.max(base, cap));
  });

  const tier1Weights = profiles.map((p, i) => {
    if (p.locked || p.kind === 'chrome') return 0;
    const base = Math.max(widths[i], 64);
    switch (p.kind) {
      case 'compact':
        return 0.22;
      case 'action':
        return 0.18;
      case 'nowrap':
        return 0.36;
      case 'ellipsis':
        return 0.9 * (0.45 + 0.55 * Math.pow(base / 150, 0.6));
      case 'text':
      default:
        // 45% 均匀基底 + 55% 阻尼内容比例：列少时视觉对称协调，长短列混排时比例自然
        return 1.0 * (0.45 + 0.55 * Math.pow(base / 150, 0.6));
    }
  });

  remaining = waterFillByWeights(widths, softCaps, tier1Weights, remaining);

  // Tier 2：若全部列都命中软上限（例如 3 列全为短标签/数字/操作），放宽软上限并按温和权重铺满
  if (remaining > 0.5) {
    const hardCaps = profiles.map((p, i) => (p.locked || p.kind === 'chrome' ? widths[i] : p.hardMax));
    const tier2Weights = profiles.map((p, i) => {
      if (p.locked || p.kind === 'chrome') return 0;
      const baseFactor = Math.pow(Math.max(widths[i], 64) / 100, 0.5);
      if (p.kind === 'action') return 0.55 * baseFactor;
      if (p.kind === 'compact') return 0.7 * baseFactor;
      return 1.0 * baseFactor;
    });
    remaining = waterFillByWeights(widths, hardCaps, tier2Weights, remaining);
  }

  // 极端兜底：所有非系统列均受 hardMax 限制仍未铺满时，忽略非锁列的 hardMax 均匀补齐最后余数
  if (remaining > 0.5) {
    const fallbackIndices: number[] = [];
    for (let c = 0; c < colCount; c += 1) {
      if (!profiles[c].locked && profiles[c].kind !== 'chrome') {
        fallbackIndices.push(c);
      }
    }
    if (fallbackIndices.length > 0) {
      const share = remaining / fallbackIndices.length;
      for (const idx of fallbackIndices) {
        widths[idx] += share;
      }
    }
  }
}

/** 精确迭代注水分配（处理上限截断后自动把余量再分给未触顶列） */
function waterFillByWeights(
  widths: number[],
  caps: number[],
  weights: number[],
  budget: number
): number {
  let remaining = budget;
  for (let pass = 0; pass < widths.length + 2 && remaining > 0.5; pass += 1) {
    let activeWeightSum = 0;
    for (let i = 0; i < widths.length; i += 1) {
      if (weights[i] > 0 && widths[i] < caps[i] - 0.1) {
        activeWeightSum += weights[i];
      }
    }
    if (activeWeightSum <= 0) break;

    let distributedThisPass = 0;
    for (let i = 0; i < widths.length; i += 1) {
      if (weights[i] <= 0 || widths[i] >= caps[i] - 0.1) continue;
      const idealAdd = (remaining * weights[i]) / activeWeightSum;
      const allowedAdd = Math.min(idealAdd, caps[i] - widths[i]);
      widths[i] += allowedAdd;
      distributedThisPass += allowedAdd;
    }
    remaining -= distributedThisPass;
    if (distributedThisPass < 0.05) break;
  }
  return Math.max(0, remaining);
}

/** 将浮点列宽圆整为整数像素，并确保总和精确对齐 targetTotal */
function roundWidthsExact(
  profiles: ColumnProfile[],
  floatWidths: number[],
  targetTotal: number
): number[] {
  const rounded = floatWidths.map((w) => Math.max(1, Math.round(w)));
  const desiredTotal = Math.round(targetTotal);
  let diff = desiredTotal - rounded.reduce((s, w) => s + w, 0);

  if (diff === 0) return rounded;

  // 优先把 ±1px 舍入残差调整到最宽的弹性文本列（避开锁宽列）
  const order = profiles
    .map((p, idx) => ({ idx, priority: p.locked ? -1 : p.kind === 'text' ? 2 : 1, width: rounded[idx] }))
    .filter((item) => item.priority >= 0)
    .sort((a, b) => b.priority - a.priority || b.width - a.width);

  if (order.length === 0) return rounded;

  const step = diff > 0 ? 1 : -1;
  let cursor = 0;
  let guard = 0;
  while (diff !== 0 && guard < Math.abs(desiredTotal) + profiles.length * 4) {
    guard += 1;
    const targetIdx = order[cursor % order.length].idx;
    cursor += 1;
    if (step < 0 && rounded[targetIdx] <= Math.max(32, profiles[targetIdx].minFloor)) {
      continue;
    }
    rounded[targetIdx] += step;
    diff -= step;
  }

  return rounded;
}

/**
 * 全局表格自适应列宽核心入口
 */
export function computeOptimalTableColumnWidths(
  columns: ColumnMeasurementInput[],
  options: AutoColumnWidthOptions
): AutoColumnWidthResult {
  if (columns.length === 0) {
    return {
      widths: [],
      totalWidth: 0,
      needsHorizontalScroll: false,
      regime: 'empty',
      estimatedTotalRowLines: 0,
      wrapHeaderColumnIndices: [],
    };
  }

  const containerWidth = Math.round(sanitizeNonNegativeFinite(options.containerWidth, 0));
  const safetyBuffer = sanitizeNonNegativeFinite(options.safetyBuffer, DEFAULT_SAFETY_BUFFER);
  const lpExponent = sanitizePositiveFinite(options.lpExponent, DEFAULT_LP_EXPONENT, 1);
  const outlierFactor = sanitizePositiveFinite(options.outlierFactor, DEFAULT_OUTLIER_FACTOR, 1.05);
  const maxSingleLineHeaderMin = sanitizePositiveFinite(
    options.maxSingleLineHeaderMin,
    DEFAULT_MAX_SINGLE_LINE_HEADER_MIN,
    64
  );
  const isNarrowViewport = containerWidth > 0 && containerWidth < 640;
  const maxAutoColumnWidth = sanitizePositiveFinite(
    options.maxAutoColumnWidth,
    isNarrowViewport ? 260 : 380,
    120
  );
  const minReadableTextWidth = sanitizePositiveFinite(
    options.minReadableTextWidth,
    isNarrowViewport ? 104 : 118,
    64
  );

  const profiles = buildColumnProfiles(columns, {
    containerWidth,
    maxAutoColumnWidth,
    safetyBuffer,
    outlierFactor,
    minReadableTextWidth,
    maxSingleLineHeaderMin,
  });

  const rowCount = getRowCount(profiles);

  // 单列表格直接铺满容器或按内容自然宽显示
  if (profiles.length === 1) {
    const p = profiles[0];
    const singleW = p.locked
      ? p.minFloor
      : containerWidth > 0
        ? Math.max(containerWidth, Math.min(p.hardMax, p.minFloor))
        : Math.min(p.hardMax, p.naturalMax);
    const widths = [Math.max(1, Math.round(singleW))];
    const needsScroll = containerWidth > 0 && widths[0] > containerWidth + 1;
    const singleRegime: AutoColumnWidthResult['regime'] =
      rowCount === 0
        ? 'empty'
        : needsScroll
          ? 'overflow-scroll'
          : containerWidth === 0 || p.naturalMax <= widths[0]
            ? 'spacious'
            : 'optimal-fit';
    return {
      widths,
      totalWidth: widths[0],
      needsHorizontalScroll: needsScroll,
      regime: singleRegime,
      estimatedTotalRowLines: computeTotalDiscreteRowLines(profiles, widths, safetyBuffer),
      wrapHeaderColumnIndices: !p.locked && widths[0] < p.headerFullWidth - 1 ? [0] : [],
    };
  }

  // 模式 1：空数据表（仅按表头宽度优雅均衡铺满容器）
  if (rowCount === 0) {
    const widths = profiles.map((p) => (p.locked ? p.minFloor : Math.min(p.hardMax, p.headerFullWidth)));
    const sumHeaders = widths.reduce((s, w) => s + w, 0);
    const targetTotal = containerWidth > sumHeaders ? containerWidth : sumHeaders;
    if (targetTotal > sumHeaders) {
      distributeSurplusAesthetically(profiles, widths, targetTotal - sumHeaders);
    }
    const finalWidths = roundWidthsExact(profiles, widths, targetTotal);
    const totalWidth = finalWidths.reduce((s, w) => s + w, 0);
    return {
      widths: finalWidths,
      totalWidth,
      needsHorizontalScroll: containerWidth > 0 && totalWidth > containerWidth + 1,
      regime: 'empty',
      estimatedTotalRowLines: 0,
      wrapHeaderColumnIndices: profiles
        .filter((p, i) => !p.locked && finalWidths[i] < p.headerFullWidth)
        .map((p) => p.index),
    };
  }

  const sumMin = profiles.reduce((s, p) => s + p.minFloor, 0);
  const sumNatural = profiles.reduce((s, p) => s + p.naturalMax, 0);

  let regime: AutoColumnWidthResult['regime'];
  let widths: number[];
  let targetTotal: number;

  if (containerWidth > 0 && sumNatural <= containerWidth) {
    // 模式 2：宽裕态（所有内容单行即可放下）—— 先全员单行（理论最小行高），再美观分摊盈余留白
    regime = 'spacious';
    widths = profiles.map((p) => p.naturalMax);
    targetTotal = containerWidth;
    distributeSurplusAesthetically(profiles, widths, targetTotal - sumNatural);
  } else if (containerWidth > 0 && sumMin <= containerWidth) {
    // 模式 3：紧密最优拟合态（核心场景：总自然宽 > 容器宽 >= 安全下界和）
    // 零横向滚动条，且通过 Lp 凸优化 + 离散跨行精调使整表总行高最小化！
    regime = 'optimal-fit';
    widths = profiles.map((p) => p.minFloor);
    targetTotal = containerWidth;
    const upperBounds = profiles.map((p) => p.naturalMax);
    const leftover = allocateHeightMinimizingBudget(
      profiles,
      widths,
      upperBounds,
      targetTotal - sumMin,
      safetyBuffer,
      lpExponent
    );
    if (leftover > 0.5) {
      distributeSurplusAesthetically(profiles, widths, leftover);
    }
    polishDiscreteRowHeights(profiles, widths, upperBounds, safetyBuffer);
  } else {
    // 模式 4：多列或窄屏溢出滚动态（sumMin > containerWidth 或未指定容器宽）
    // 拒绝把每列压扁成 1~2 字竖排，改为有上限约束的舒适横向滚动 + 行高最小化分配
    regime = 'overflow-scroll';
    widths = profiles.map((p) => p.minFloor);

    const overflowCaps = profiles.map((p) => {
      if (p.locked) return p.minFloor;
      if (p.kind === 'action') {
        return Math.min(p.naturalMax, Math.max(p.minFloor, 440));
      }
      if (p.kind === 'compact' || p.kind === 'nowrap') {
        return Math.min(p.naturalMax, Math.max(p.minFloor, 320));
      }
      // 文本列采用离群抑制 + 单列软上限，防止单条超长文案拖出 2000px 滚动条
      const comfortCap = Math.max(p.minFloor, Math.min(p.typicalMax, maxAutoColumnWidth));
      return Math.min(p.naturalMax, comfortCap);
    });

    const sumCaps = overflowCaps.reduce((s, w) => s + w, 0);
    // 给溢出表格留出适度展宽预算，兼顾“行高尽量小”与“横向滚动距离克制”
    const extraAllowance =
      containerWidth > 0
        ? Math.min(sumCaps - sumMin, Math.max(220, Math.round(containerWidth * 0.45)))
        : sumCaps - sumMin;
    targetTotal = Math.max(containerWidth, sumMin + Math.max(0, extraAllowance));

    if (targetTotal > sumMin) {
      const leftover = allocateHeightMinimizingBudget(
        profiles,
        widths,
        overflowCaps,
        targetTotal - sumMin,
        safetyBuffer,
        lpExponent
      );
      if (leftover > 0.5) {
        // 如果连 overflowCaps 都已填满但仍小于目标宽，继续用 naturalMax 消化剩余空间
        const secondLeftover = allocateHeightMinimizingBudget(
          profiles,
          widths,
          profiles.map((p) => p.naturalMax),
          leftover,
          safetyBuffer,
          lpExponent
        );
        if (secondLeftover > 0.5) {
          distributeSurplusAesthetically(profiles, widths, secondLeftover);
        }
      }
      polishDiscreteRowHeights(profiles, widths, overflowCaps, safetyBuffer);
    }
  }

  const finalWidths = roundWidthsExact(profiles, widths, targetTotal);
  const totalWidth = finalWidths.reduce((s, w) => s + w, 0);
  const wrapHeaderColumnIndices = profiles
    .filter((p, i) => !p.locked && finalWidths[i] < p.headerFullWidth - 1)
    .map((p) => p.index);

  return {
    widths: finalWidths,
    totalWidth,
    needsHorizontalScroll: containerWidth > 0 && totalWidth > containerWidth + 1,
    regime,
    estimatedTotalRowLines: computeTotalDiscreteRowLines(profiles, finalWidths, safetyBuffer),
    wrapHeaderColumnIndices,
  };
}
