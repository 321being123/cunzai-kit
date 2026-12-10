export type VideoProvider = 'bilibili' | 'tencent' | 'youku' | 'youtube' | 'external';

export interface ParsedVideoMedia {
  kind: 'embed' | 'link_card';
  provider: VideoProvider;
  providerLabel: string;
  videoId?: string;
  page?: number;
  startSec?: number;
  canonicalUrl: string;
  embedUrl: string | null;
  watchUrl: string;
  defaultPosterUrl?: string;
}

export interface ParsedVideoDirective {
  raw: string;
  url: string;
  title: string;
  poster?: string;
  media: ParsedVideoMedia;
}

export interface TiptapNodeJSON {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNodeJSON[];
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  text?: string;
}

export interface TiptapDocJSON {
  type: 'doc';
  content: TiptapNodeJSON[];
}

export declare const VIDEO_PROVIDERS: Record<string, { label: string; shortLabel: string; hostHint: string }>;
export declare const ALLOWED_EMBED_HOSTS: readonly string[];

export declare function parseVideoUrl(url: string, opts?: { embedOnly?: boolean }): ParsedVideoMedia | null;
export declare function extractFromIframeHtml(html: string): ParsedVideoMedia | null;
export declare function extractShortVideoUrl(text: string): string | null;
export declare function formatVideoDirective(url: string, title?: string, poster?: string): string;
export declare function parseVideoDirectiveLine(line: string): ParsedVideoDirective | null;
export declare function extractAttachmentIdsFromMarkdown(md: string, pathPrefix?: string): string[];
export declare function sanitizeVideoTitle(title: string): string;
export declare function sanitizePosterUrl(rawUrl: string): string;

export declare function tokenizeTopLevelBlocks(md: string): Array<Record<string, unknown>>;
export declare function markdownToTiptapDoc(md: string): TiptapDocJSON;
export declare function tiptapDocToMarkdown(docJson: TiptapDocJSON, originalRawMarkdown?: string, isDirty?: boolean): string;
export declare function computeNodeContentHash(node: TiptapNodeJSON): string;
export declare function parseInlineToTiptap(text: string): TiptapNodeJSON[];

export declare const MdMedia: {
  VIDEO_PROVIDERS: typeof VIDEO_PROVIDERS;
  ALLOWED_EMBED_HOSTS: typeof ALLOWED_EMBED_HOSTS;
  parseVideoUrl: typeof parseVideoUrl;
  extractFromIframeHtml: typeof extractFromIframeHtml;
  extractShortVideoUrl: typeof extractShortVideoUrl;
  formatVideoDirective: typeof formatVideoDirective;
  parseVideoDirectiveLine: typeof parseVideoDirectiveLine;
  extractAttachmentIdsFromMarkdown: typeof extractAttachmentIdsFromMarkdown;
  sanitizeVideoTitle: typeof sanitizeVideoTitle;
  sanitizePosterUrl: typeof sanitizePosterUrl;
};

export interface ColorSwatchItem {
  id: string;
  label: string;
  hex?: string;
  gradient?: string;
  bgGradient?: string;
  light?: boolean;
  border?: boolean;
}

export declare const DEFAULT_TEXT_COLOR_ID: string;
export declare const DEFAULT_HIGHLIGHT_COLOR_ID: string;
export declare const GRAY_COLOR_SWATCHES: readonly ColorSwatchItem[];
export declare const STANDARD_COLOR_ROWS: readonly (readonly ColorSwatchItem[])[];
export declare const GRADIENT_COLOR_SWATCHES: readonly ColorSwatchItem[];
export declare const ALL_COLOR_SWATCHES: readonly ColorSwatchItem[];
export declare function getColorSwatch(colorId: string | null | undefined): ColorSwatchItem | null;
export declare function normalizeColorId(colorId: string | null | undefined): string | null;
export declare function isValidColorId(colorId: string | null | undefined): boolean;
export declare function buildColorUtilityCss(target?: 'reader' | 'editor'): string;

export declare const MdColors: {
  DEFAULT_TEXT_COLOR_ID: typeof DEFAULT_TEXT_COLOR_ID;
  DEFAULT_HIGHLIGHT_COLOR_ID: typeof DEFAULT_HIGHLIGHT_COLOR_ID;
  GRAY_COLOR_SWATCHES: typeof GRAY_COLOR_SWATCHES;
  STANDARD_COLOR_ROWS: typeof STANDARD_COLOR_ROWS;
  GRADIENT_COLOR_SWATCHES: typeof GRADIENT_COLOR_SWATCHES;
  ALL_COLOR_SWATCHES: typeof ALL_COLOR_SWATCHES;
  getColorSwatch: typeof getColorSwatch;
  normalizeColorId: typeof normalizeColorId;
  isValidColorId: typeof isValidColorId;
  buildColorUtilityCss: typeof buildColorUtilityCss;
};

export declare const MdRoundtrip: {
  tokenizeTopLevelBlocks: typeof tokenizeTopLevelBlocks;
  markdownToTiptapDoc: typeof markdownToTiptapDoc;
  tiptapDocToMarkdown: typeof tiptapDocToMarkdown;
  computeNodeContentHash: typeof computeNodeContentHash;
  parseInlineToTiptap: typeof parseInlineToTiptap;
};
