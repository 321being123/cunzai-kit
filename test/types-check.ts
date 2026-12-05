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

const opts: MarkdownEditorOptions = {
  preset: 'full',
  initialMode: 'wysiwyg',
  value: '# Hello',
  labels: { calloutToolbarTitle: '提示块' },
  calloutLabels: { TIP: '💡 要点' },
  uiAdapter: {
    openModal: async () => true,
    prompt: async () => 'x',
    notify: () => {},
  },
  onUploadImage: async () => ({ url: 'https://cdn.example.com/a.webp' }),
};

const reactProps: MarkdownEditorProps = {
  value: '# Doc',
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
type AssertInstance = MarkdownEditorInstance;
type AssertMedia = ParsedVideoMedia;
type AssertReact = [typeof ReactEditorType, typeof ReactReaderType];

export type { AssertHandle, AssertInstance, AssertMedia, AssertReact };
export { opts, reactProps, readerProps };
