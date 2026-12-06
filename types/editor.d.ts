import type { CalloutLabelMap, RenderMathMLFn, ResolveVideoPosterFn } from './reader.js';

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

export interface EditorThemeOptions {
  /** 主色（未单设其余派生色时，浅底/边框/聚焦光环与选中态自动基于主色派生） */
  primary?: string;
  /** 主色悬停态 */
  primaryHover?: string;
  /** 主色浅底（提示块/表格操作条/行内公式等） */
  primarySoft?: string;
  /** 主色浅边框 */
  primaryBorder?: string;
  /** 聚焦光环色 */
  primaryRing?: string;
  /** 图标与菜单项选定颜色 */
  activeColor?: string;
  /** 图标与菜单项选定背景色 */
  activeBg?: string;
  /** 图标与菜单项选定边框色 */
  activeBorder?: string;
  /** 工具栏图标悬停颜色 */
  hoverColor?: string;
  /** 工具栏图标悬停背景色 */
  hoverBg?: string;
  /** 引用块左侧竖线色 */
  quoteBorder?: string;
  /** 引用块背景色 */
  quoteBg?: string;
  /** 引用块文字色 */
  quoteText?: string;
  /** 编辑器主表面背景色 */
  surface?: string;
  /** 次级表面背景色（工具栏等） */
  surfaceSubtle?: string;
  /** 边框色 */
  border?: string;
  /** 正文文字色 */
  text?: string;
  /** 标题文字色 */
  heading?: string;
  /** 次级弱化文字色 */
  muted?: string;
}

export interface EditorToolbarOptions {
  /** 是否显示模式切换项（所见即所得 / 分屏预览 / 纯源码），默认 true */
  showModeSwitch?: boolean;
  /** 是否显示「导出 .md」项，默认 true */
  showExport?: boolean;
  /** 是否显示「打印 / PDF」项，默认 true */
  showPrint?: boolean;
  /** 细粒度隐藏指定工具栏动作（如 'more' | 'modeSwitch' | 'wysiwyg' | 'split' | 'source' | 'exportMd' | 'printPdf' | 'textColor' | 'highlight' | 'fontSize' | 'align' | 'lineHeight' | 'hr'） */
  hideActions?: string[];
}

export interface MarkdownEditorOptions {
  preset?: EditorPreset;
  initialMode?: EditorMode;
  value?: string;
  placeholder?: string;
  contentClassName?: string;
  labels?: EditorLabels;
  calloutLabels?: CalloutLabelMap;
  toolbar?: EditorToolbarOptions;
  theme?: EditorThemeOptions;
  exportFileName?: string;
  printTitle?: string;
  slashCommands?: SlashCommandItem[];
  uiAdapter?: EditorUiAdapter;
  renderMathML?: RenderMathMLFn | null;
  onChange?: (meta: EditorChangeMeta) => void;
  onOutlineChange?: (headings: EditorHeading[]) => void;
  onModeChange?: (mode: EditorMode) => void;
  onUploadImage?: (file: File | Blob) => Promise<{ url: string } | null | undefined>;
  onUploadRemoteImage?: (remoteUrl: string) => Promise<{ url: string } | null | undefined>;
  onResolveShortVideoUrl?: (shortUrl: string) => Promise<{ canonicalUrl: string } | null | undefined>;
  onResolveVideoPoster?: ResolveVideoPosterFn | null;
  onExportMarkdown?: (markdown: string) => void;
  onPrint?: (markdown: string) => void;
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

export interface HeadingOptionItem {
  level: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  cmd: 'paragraph' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
  label: string;
  shortcut: string;
}

export interface AlignOptionItem {
  value: 'left' | 'center' | 'right' | 'justify';
  icon: string;
  label: string;
}

export interface FontSizeOptionItem {
  value: 'default' | '12' | '13' | '14' | '15' | '16' | '18' | '20' | '22' | '24' | '28' | '32' | '36';
  label: string;
}

export interface LineHeightOptionItem {
  value: 'default' | '1' | '1.15' | '1.5' | '1.75' | '2' | '2.5' | '3';
  label: string;
}

export interface ImageStyleOptionItem {
  value: 'none' | 'border' | 'shadow' | 'card' | 'rounded';
  label: string;
}

export declare const HEADING_OPTIONS: readonly HeadingOptionItem[];
export declare const FONT_SIZE_OPTIONS: readonly FontSizeOptionItem[];
export declare const ALIGN_OPTIONS: readonly AlignOptionItem[];
export declare const LINE_HEIGHT_OPTIONS: readonly LineHeightOptionItem[];
export declare const IMAGE_SIZE_PRESETS: readonly string[];
export declare const IMAGE_STYLE_OPTIONS: readonly ImageStyleOptionItem[];
export declare const SLASH_COMMANDS: readonly SlashCommandItem[];
export declare const DEFAULT_EDITOR_LABELS: Required<EditorLabels>;
export declare const SE_ICONS: Record<string, string>;
export declare function compressImageForUpload(file: File): Promise<File | Blob>;
export declare function createMarkdownEditor(hostEl: HTMLElement, options?: MarkdownEditorOptions): MarkdownEditorInstance;
export declare function defaultOpenModal(options?: EditorModalOptions): Promise<unknown>;
export declare function defaultPrompt(message: string, options?: { title?: string; value?: string; confirmText?: string; cancelText?: string }): Promise<string | null>;
export declare function defaultNotify(message: string): void;
