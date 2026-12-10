import type { ParsedVideoMedia } from './core.js';

export interface CalloutMeta {
  cls: string;
  label: string;
}

export type CalloutLabelMap = Partial<Record<'TIP' | 'NOTE' | 'IMPORTANT' | 'WARNING' | 'CAUTION', string | Partial<CalloutMeta>>>;

export type RenderMathMLFn = (tex: string, displayMode?: boolean) => string;
export type ResolveVideoPosterResult = { poster?: string; posterUrl?: string; cover?: string } | string | null | undefined;
export type ResolveVideoPosterFn = (media: ParsedVideoMedia) => Promise<ResolveVideoPosterResult> | ResolveVideoPosterResult;

export interface ReaderRenderOptions {
  onUpdate?: (el: HTMLElement) => void;
  calloutLabels?: CalloutLabelMap;
  renderMathML?: RenderMathMLFn | null;
  onResolveVideoPoster?: ResolveVideoPosterFn | null;
  addContentClass?: boolean;
}

export interface PrintArticleOptions {
  title?: string;
  metaText?: string;
  markdown?: string;
  contentEl?: HTMLElement;
  contentClassName?: string;
  calloutLabels?: CalloutLabelMap;
  renderMathML?: RenderMathMLFn | null;
}

export declare const DEFAULT_CALLOUT_LABELS: Record<'TIP' | 'NOTE' | 'IMPORTANT' | 'WARNING' | 'CAUTION', CalloutMeta>;
export declare function configureMarkdownReader(opts: {
  calloutLabels?: CalloutLabelMap;
  renderMathML?: RenderMathMLFn | null;
  onResolveVideoPoster?: ResolveVideoPosterFn | null;
  resolveVideoPoster?: ResolveVideoPosterFn | null;
}): void;
export declare function normalizeInlineEmphasis(md: string): string;
export declare function sanitizedMarkdown(md: string, opts?: ReaderRenderOptions): string;
export declare function renderMarkdownSafe(el: HTMLElement, md: string, opts?: ReaderRenderOptions): Promise<HTMLElement | void>;
export declare function enhanceArticleTables(el: HTMLElement): void;
export declare function cleanupArticleTables(el: HTMLElement): void;
export declare function enhanceCodeBlocks(el: HTMLElement): void;
export declare function buildMarkdownOutline(contentEl: HTMLElement, outlineEl: HTMLElement): number;
export declare function printMarkdownArticle(opts?: PrintArticleOptions): Promise<boolean>;
export declare function openMarkdownLightbox(imgEl: HTMLImageElement): void;
export declare function mountMarkdownVideoIframe(videoBox: HTMLElement): boolean;
