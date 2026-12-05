import type { ForwardRefExoticComponent, ReactElement, RefAttributes } from 'react';
import type { CalloutLabelMap, RenderMathMLFn, ResolveVideoPosterFn } from './reader.js';
import type {
  EditorChangeMeta,
  EditorHeading,
  EditorLabels,
  EditorMode,
  EditorPreset,
  EditorThemeOptions,
  EditorToolbarOptions,
  EditorUiAdapter,
  MarkdownEditorInstance,
} from './editor.js';

export interface MarkdownEditorHandle {
  getValue(): string;
  setValue(md: string, opts?: { markDirty?: boolean }): void;
  setMode(nextMode: EditorMode): EditorMode;
  getMode(): EditorMode;
  insertMarkdownAtCursor(md: string): void;
  extractHeadings(): EditorHeading[];
  isDirty(): boolean;
  markSavedAt(seq?: number): void;
  focus(): void;
  getInstance(): MarkdownEditorInstance | null;
}

export interface MarkdownEditorProps {
  value?: string;
  defaultValue?: string;
  mode?: EditorMode;
  initialMode?: EditorMode;
  preset?: EditorPreset;
  placeholder?: string;
  className?: string;
  contentClassName?: string;
  labels?: EditorLabels;
  calloutLabels?: CalloutLabelMap;
  toolbar?: EditorToolbarOptions;
  theme?: EditorThemeOptions;
  exportFileName?: string;
  printTitle?: string;
  uiAdapter?: EditorUiAdapter;
  renderMathML?: RenderMathMLFn | null;
  onChange?: (value: string, meta: EditorChangeMeta) => void;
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

export interface MarkdownReaderProps {
  markdown: string;
  className?: string;
  calloutLabels?: CalloutLabelMap;
  renderMathML?: RenderMathMLFn | null;
  onResolveVideoPoster?: ResolveVideoPosterFn | null;
  onUpdate?: (el: HTMLElement) => void;
}

export declare const MarkdownEditor: ForwardRefExoticComponent<MarkdownEditorProps & RefAttributes<MarkdownEditorHandle>>;
export declare function MarkdownReader(props: MarkdownReaderProps): ReactElement;
export default MarkdownEditor;
