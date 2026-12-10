import {
  computeOptimalTableColumnWidths,
  type AutoColumnWidthResult,
  type ColumnMeasurementInput,
} from '../types/core';
import { layoutNativeHtmlTable } from '../types/dom';
import { installGlobalAntdTableAutoWidth, layoutAntdTableWrapper } from '../types/antd';
import { AutoWidthTableObserver } from '../types/react';

const sample: ColumnMeasurementInput[] = [
  { index: 0, kind: 'compact', headerContentWidth: 28, horizontalPadding: 24, cells: [{ lineWidths: [24], atomicMinWidth: 24 }] },
  { index: 1, kind: 'text', headerContentWidth: 56, horizontalPadding: 24, cells: [{ lineWidths: [280], atomicMinWidth: 28 }] },
];

const res: AutoColumnWidthResult = computeOptimalTableColumnWidths(sample, { containerWidth: 600 });
void res;
void layoutNativeHtmlTable;
void layoutAntdTableWrapper;
void installGlobalAntdTableAutoWidth;
void AutoWidthTableObserver;
