export type ColumnSemanticKind =
  | 'chrome'
  | 'compact'
  | 'nowrap'
  | 'action'
  | 'ellipsis'
  | 'text';

export interface CellMeasurement {
  lineWidths: number[];
  atomicMinWidth: number;
  baseLines?: number;
}

export interface ColumnMeasurementInput {
  index: number;
  kind: ColumnSemanticKind;
  headerContentWidth: number;
  horizontalPadding: number;
  cells: CellMeasurement[];
  fixedWidth?: number;
  minWidth?: number;
  maxWidth?: number;
}

export interface AutoColumnWidthOptions {
  containerWidth: number;
  maxAutoColumnWidth?: number;
  safetyBuffer?: number;
  lpExponent?: number;
  outlierFactor?: number;
  minReadableTextWidth?: number;
  maxSingleLineHeaderMin?: number;
}

export interface AutoColumnWidthResult {
  widths: number[];
  totalWidth: number;
  needsHorizontalScroll: boolean;
  regime: 'empty' | 'spacious' | 'optimal-fit' | 'overflow-scroll';
  estimatedTotalRowLines: number;
  wrapHeaderColumnIndices: number[];
}

export function clearTextWidthCache(): void;
export function estimateTextWidth(text: string, font?: string): number;
export function estimateCellContinuousLines(
  cell: CellMeasurement,
  contentWidth: number,
  kind: ColumnSemanticKind
): number;
export function estimateCellDiscreteLines(
  cell: CellMeasurement,
  contentWidth: number,
  kind: ColumnSemanticKind
): number;
export function computeOptimalTableColumnWidths(
  columns: ColumnMeasurementInput[],
  options: AutoColumnWidthOptions
): AutoColumnWidthResult;
