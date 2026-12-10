// 浏览器 IIFE 编辑端单文件入口（含 Tiptap Headless + MdRoundtrip + MdMedia + 内置弹窗，按需懒加载）
import {
  createMarkdownEditor,
  compressImageForUpload,
  SLASH_COMMANDS,
  DEFAULT_EDITOR_LABELS,
  SE_ICONS,
  defaultOpenModal,
  defaultPrompt,
  defaultNotify,
  CunzaiMarkdownEditor,
} from '../editor/index.js';
import { TiptapVendor } from '../editor/tiptap-vendor.js';
import { MdMedia } from '../core/media.js';
import { MdRoundtrip } from '../core/roundtrip.js';

if (typeof window !== 'undefined') {
  window.CunzaiMarkdownEditor = CunzaiMarkdownEditor;
  window.SiteMarkdownEditor = CunzaiMarkdownEditor;
  window.SiteEditorVendor = TiptapVendor;
  window.MdRoundtrip = MdRoundtrip;
  if (!window.MdMedia) window.MdMedia = MdMedia;
}

export {
  createMarkdownEditor,
  compressImageForUpload,
  SLASH_COMMANDS,
  DEFAULT_EDITOR_LABELS,
  SE_ICONS,
  defaultOpenModal,
  defaultPrompt,
  defaultNotify,
};
