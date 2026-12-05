import type { CalloutLabelMap, RenderMathMLFn } from './reader.js';

export type EditorMode = 'wysiwyg' | 'split' | 'source';
export type EditorPreset = 'full' | 'compact';

export interface EditorHeading {
  id: string;
  level: number;
  text: string;
  el?: HTMLElement;
  line?: number;
}

export interface EditorChangeMeta {
  seq: number;
  isDirty: boolean;
  mode: EditorMode;
  value: string;
}

export interface EditorModalOptions {
  title?: string;
  wide?: boolean;
  hideCancel?: boolean;
  confirmText?: string;
  cancelText?: string;
  contentHtml?: string;
  buildContent?: (body: HTMLElement, ctx: { close: (val?: unknown) => void }) => void;
  onConfirm?: (body: HTMLElement, ctx: { close: (val?: unknown) => void }) => unknown | Promise<unknown>;
}

export interface EditorUiAdapter {
  openModal?: (opts: EditorModalOptions) => Promise<unknown> | unknown;
  prompt?: (message: string, opts?: { title?: string; value?: string; confirmText?: string; cancelText?: string }) => Promise<string | null> | string | null;
  notify?: (message: string) => void;
}

export interface EditorLabels {
  placeholder?: string;
  sourcePlaceholder?: string;
  calloutToolbarTitle?: string;
  calloutTipLabel?: string;
  calloutTipDefaultText?: string;
  calloutWarningLabel?: string;
  calloutWarningDefaultText?: string;
  calloutHelpLabel?: string;
  videoPlaceholderTitle?: string;
  defaultMathLatex?: string;
  noImageUploadHandler?: string;
}

export interface SlashCommandItem {
  id: string;
  label: string;
  keys: string;
  icon: string;
}

export interface MarkdownEditorOptions {
  preset?: EditorPreset;
  initialMode?: EditorMode;
  value?: string;
  placeholder?: string;
  contentClassName?: string;
  labels?: EditorLabels;
  calloutLabels?: CalloutLabelMap;
  slashCommands?: SlashCommandItem[];
  uiAdapter?: EditorUiAdapter;
  renderMathML?: RenderMathMLFn | null;
  onChange?: (meta: EditorChangeMeta) => void;
  onOutlineChange?: (headings: EditorHeading[]) => void;
  onModeChange?: (mode: EditorMode) => void;
  onUploadImage?: (file: File | Blob) => Promise<{ url: string } | null | undefined>;
  onUploadRemoteImage?: (remoteUrl: string) => Promise<{ url: string } | null | undefined>;
  onResolveShortVideoUrl?: (shortUrl: string) => Promise<{ canonicalUrl: string } | null | undefined>;
  onNotify?: (message: string) => void;
}

export interface MarkdownEditorInstance {
  getValue(): string;
  setValue(md: string, opts?: { markDirty?: boolean }): void;
  setMode(mode: EditorMode): EditorMode;
  getMode(): EditorMode;
  insertMarkdownAtCursor(mdSnippet: string): void;
  getChangeSeq(): number;
  isDirty(): boolean;
  isComposing(): boolean;
  markSavedAt(seq?: number): void;
  extractHeadings(): EditorHeading[];
  focus(): void;
  destroy(): void;
  _tiptap: unknown;
}

export declare const SLASH_COMMANDS: readonly SlashCommandItem[];
export declare const DEFAULT_EDITOR_LABELS: Required<EditorLabels>;
export declare const SE_ICONS: Record<string, string>;
export declare function compressImageForUpload(file: File): Promise<File | Blob>;
export declare function createMarkdownEditor(hostEl: HTMLElement, options?: MarkdownEditorOptions): MarkdownEditorInstance;
export declare function defaultOpenModal(options?: EditorModalOptions): Promise<unknown>;
export declare function defaultPrompt(message: string, options?: { title?: string; value?: string; confirmText?: string; cancelText?: string }): Promise<string | null>;
export declare function defaultNotify(message: string): void;
