import type { ReactElement } from 'react';
import type { CalloutLabelMap, RenderMathMLFn, ResolveVideoPosterFn } from './reader.js';

export interface MarkdownReaderProps {
  markdown: string;
  className?: string;
  calloutLabels?: CalloutLabelMap;
  renderMathML?: RenderMathMLFn | null;
  onResolveVideoPoster?: ResolveVideoPosterFn | null;
  onUpdate?: (el: HTMLElement) => void;
}

export declare function MarkdownReader(props: MarkdownReaderProps): ReactElement;
export default MarkdownReader;
