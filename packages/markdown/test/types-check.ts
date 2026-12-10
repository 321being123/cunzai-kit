import type {
  MarkdownEditorOptions,
  MarkdownEditorInstance,
  ParsedVideoMedia,
} from '../types/index.js';
import type {
  MarkdownEditor as ReactEditorType,
  MarkdownReader as ReactReaderType,
  MarkdownEditorProps,
  MarkdownEditorHandle,
  MarkdownReaderProps,
} from '../types/react.js';
import type {
  MarkdownReader as StandaloneReactReaderType,
  MarkdownReaderProps as StandaloneReaderProps,
} from '../types/react-reader.js';

const opts: MarkdownEditorOptions = {
  preset: 'full',
  initialMode: 'wysiwyg',
  value: '# Hello',
  labels: { calloutToolbarTitle: '提示块' },
  calloutLabels: { TIP: '💡 要点' },
  toolbar: {
    showModeSwitch: false,
    showExport: false,
    showPrint: false,
    hideActions: ['source', 'printPdf'],
  },
  theme: {
    primary: '#16a34a',
    activeColor: '#16a34a',
    activeBg: '#f0fdf4',
    activeBorder: '#bbf7d0',
    hoverColor: '#15803d',
    quoteBorder: '#86efac',
    quoteBg: '#f0fdf4',
  },
  exportFileName: 'note.md',
  printTitle: '打印标题',
  uiAdapter: {
    openModal: async () => true,
    prompt: async () => 'x',
    notify: () => {},
  },
  onUploadImage: async () => ({ url: 'https://cdn.example.com/a.webp' }),
  onResolveVideoPoster: async (media) => ({ poster: media.defaultPosterUrl || 'https://cdn.example.com/p.jpg' }),
  onExportMarkdown: () => {},
  onPrint: () => {},
};

const reactProps: MarkdownEditorProps = {
  value: '# Doc',
  toolbar: { showModeSwitch: false, showExport: false, showPrint: false },
  onChange: (_val, meta) => {
    const _seq: number = meta.seq;
    void _seq;
  },
  preset: 'compact',
};

const readerProps: MarkdownReaderProps = {
  markdown: '# Read',
  calloutLabels: { WARNING: { label: '注意' } },
};

type AssertHandle = MarkdownEditorHandle;
type AssertComposing = ReturnType<MarkdownEditorHandle['isComposing']>;
type AssertInstance = MarkdownEditorInstance;
type AssertMedia = ParsedVideoMedia;
type AssertReact = [typeof ReactEditorType, typeof ReactReaderType, typeof StandaloneReactReaderType, StandaloneReaderProps, AssertComposing];

export type { AssertHandle, AssertInstance, AssertMedia, AssertReact };
export { opts, reactProps, readerProps };
