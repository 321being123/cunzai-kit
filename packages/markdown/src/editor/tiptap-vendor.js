// Tiptap Headless 核心依赖装配（严守 CSP：初始化固定 injectCSS: false，零外部 CDN）
import { Editor, Node, Mark, Extension, mergeAttributes } from '@tiptap/core';
import { Plugin, PluginKey, NodeSelection } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import { Table, TableRow, TableCell, TableHeader } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import Highlight from '@tiptap/extension-highlight';
import { TaskList, TaskItem } from '@tiptap/extension-list';

export function resolveGlobalRenderMathML(customFn) {
  if (typeof customFn === 'function') return customFn;
  if (typeof globalThis !== 'undefined') {
    if (globalThis.CunzaiKatex && typeof globalThis.CunzaiKatex.renderMathML === 'function') {
      return globalThis.CunzaiKatex.renderMathML;
    }
    if (globalThis.SiteKatex && typeof globalThis.SiteKatex.renderMathML === 'function') {
      return globalThis.SiteKatex.renderMathML;
    }
  }
  return null;
}

export const TiptapVendor = {
  version: '3.35.1',
  Editor,
  Node,
  Mark,
  Extension,
  Plugin,
  PluginKey,
  NodeSelection,
  mergeAttributes,
  StarterKit,
  Table,
  TableRow,
  TableCell,
  TableHeader,
  Image,
  Highlight,
  TaskList,
  TaskItem,
  renderKatexMathML(tex, displayMode) {
    const fn = resolveGlobalRenderMathML();
    return fn ? fn(tex, displayMode) : '';
  },
};

export default TiptapVendor;
