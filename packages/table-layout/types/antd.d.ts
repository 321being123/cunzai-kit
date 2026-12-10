import type { AutoColumnWidthOptions, AutoColumnWidthResult } from './core';
import type { TableDomMeasureOptions } from './dom';

export interface AntdTableAutoWidthOptions
  extends Partial<AutoColumnWidthOptions>,
    TableDomMeasureOptions {
  attrPrefix?: string;
  force?: boolean;
}

export function layoutAntdTableWrapper(
  wrapper: HTMLElement,
  overrideOptions?: AntdTableAutoWidthOptions
): AutoColumnWidthResult | null;

export function installGlobalAntdTableAutoWidth(
  root?: HTMLElement | Document,
  options?: AntdTableAutoWidthOptions
): () => void;
