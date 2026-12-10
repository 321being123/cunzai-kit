import type { AutoColumnWidthOptions, AutoColumnWidthResult } from './core';

export interface TableDomMeasureOptions {
  nowrapClasses?: string[];
  wrappableButtonClasses?: string[];
  badgeClasses?: string[];
  monoClasses?: string[];
  optOutSelector?: string;
}

export interface NativeTableLayoutOptions
  extends Partial<AutoColumnWidthOptions>,
    TableDomMeasureOptions {
  targetColgroup?: HTMLTableColElement | null;
  containerWidth?: number;
  emptyCellMinWidth?: number;
  force?: boolean;
}

export const DEFAULT_OPT_OUT_SELECTOR: string;
export function layoutNativeHtmlTable(
  table: HTMLTableElement,
  options?: NativeTableLayoutOptions
): AutoColumnWidthResult | null;
export function clearTextWidthCache(): void;
