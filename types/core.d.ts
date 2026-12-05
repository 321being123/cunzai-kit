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
}

export interface ParsedVideoDirective {
  raw: string;
  url: string;
  title: string;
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
export declare function formatVideoDirective(url: string, title?: string): string;
export declare function parseVideoDirectiveLine(line: string): ParsedVideoDirective | null;
export declare function extractAttachmentIdsFromMarkdown(md: string, pathPrefix?: string): string[];
export declare function sanitizeVideoTitle(title: string): string;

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
};

export declare const MdRoundtrip: {
  tokenizeTopLevelBlocks: typeof tokenizeTopLevelBlocks;
  markdownToTiptapDoc: typeof markdownToTiptapDoc;
  tiptapDocToMarkdown: typeof tiptapDocToMarkdown;
  computeNodeContentHash: typeof computeNodeContentHash;
  parseInlineToTiptap: typeof parseInlineToTiptap;
};
