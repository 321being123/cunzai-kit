// React 18/19 薄封装组件（不绑定具体 UI 库，可通过 uiAdapter 接入 Ant Design / 自定义弹窗）
import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { createMarkdownEditor } from '../editor/index.js';
import { renderMarkdownSafe } from '../reader/index.js';

export const MarkdownEditor = forwardRef(function MarkdownEditor(props, ref) {
  const {
    value,
    defaultValue = '',
    mode,
    initialMode = 'wysiwyg',
    preset = 'full',
    placeholder,
    className,
    contentClassName,
    labels,
    calloutLabels,
    toolbar,
    theme,
    exportFileName,
    printTitle,
    uiAdapter,
    renderMathML,
    onChange,
    onOutlineChange,
    onModeChange,
    onUploadImage,
    onUploadRemoteImage,
    onResolveShortVideoUrl,
    onResolveVideoPoster,
    onExportMarkdown,
    onPrint,
    onNotify,
  } = props;

  const hostRef = useRef(null);
  const instanceRef = useRef(null);
  const lastEmittedRef = useRef(value !== undefined ? value : defaultValue);

  const callbacksRef = useRef({});
  callbacksRef.current = {
    onChange,
    onOutlineChange,
    onModeChange,
    onUploadImage,
    onUploadRemoteImage,
    onResolveShortVideoUrl,
    onResolveVideoPoster,
    onExportMarkdown,
    onPrint,
    onNotify,
  };

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;

    const initialText = value !== undefined ? value : defaultValue;
    lastEmittedRef.current = initialText;

    const ed = createMarkdownEditor(el, {
      preset,
      initialMode: mode || initialMode,
      placeholder,
      contentClassName,
      labels,
      calloutLabels,
      toolbar,
      theme,
      exportFileName,
      printTitle,
      uiAdapter,
      renderMathML,
      value: initialText,
      onChange(meta) {
        const nextVal = ed.getValue();
        lastEmittedRef.current = nextVal;
        if (typeof callbacksRef.current.onChange === 'function') {
          callbacksRef.current.onChange(nextVal, meta);
        }
      },
      onOutlineChange(headings) {
        if (typeof callbacksRef.current.onOutlineChange === 'function') {
          callbacksRef.current.onOutlineChange(headings);
        }
      },
      onModeChange(nextMode) {
        if (typeof callbacksRef.current.onModeChange === 'function') {
          callbacksRef.current.onModeChange(nextMode);
        }
      },
      onUploadImage: onUploadImage ? (file) => callbacksRef.current.onUploadImage(file) : undefined,
      onUploadRemoteImage: onUploadRemoteImage ? (url) => callbacksRef.current.onUploadRemoteImage(url) : undefined,
      onResolveShortVideoUrl: onResolveShortVideoUrl ? (url) => callbacksRef.current.onResolveShortVideoUrl(url) : undefined,
      onResolveVideoPoster: onResolveVideoPoster ? (media) => callbacksRef.current.onResolveVideoPoster(media) : undefined,
      onExportMarkdown: onExportMarkdown ? (md) => callbacksRef.current.onExportMarkdown(md) : undefined,
      onPrint: onPrint ? (md) => callbacksRef.current.onPrint(md) : undefined,
      onNotify(msg) {
        if (typeof callbacksRef.current.onNotify === 'function') {
          callbacksRef.current.onNotify(msg);
        }
      },
    });
    instanceRef.current = ed;

    return () => {
      instanceRef.current = null;
      ed.destroy();
    };
  }, [preset, contentClassName]);

  useEffect(() => {
    const ed = instanceRef.current;
    if (!ed || value === undefined) return;
    if (ed.isComposing()) return;
    if (value !== lastEmittedRef.current && value !== ed.getValue()) {
      lastEmittedRef.current = value;
      ed.setValue(value);
    }
  }, [value]);

  useEffect(() => {
    const ed = instanceRef.current;
    if (!ed || !mode) return;
    if (ed.getMode() !== mode) {
      ed.setMode(mode);
    }
  }, [mode]);

  useImperativeHandle(ref, () => ({
    getValue: () => (instanceRef.current ? instanceRef.current.getValue() : ''),
    setValue: (md, opts) => {
      if (instanceRef.current) {
        lastEmittedRef.current = String(md == null ? '' : md);
        instanceRef.current.setValue(md, opts);
      }
    },
    setMode: (nextMode) => (instanceRef.current ? instanceRef.current.setMode(nextMode) : initialMode),
    getMode: () => (instanceRef.current ? instanceRef.current.getMode() : initialMode),
    insertMarkdownAtCursor: (md) => instanceRef.current && instanceRef.current.insertMarkdownAtCursor(md),
    extractHeadings: () => (instanceRef.current ? instanceRef.current.extractHeadings() : []),
    isDirty: () => (instanceRef.current ? instanceRef.current.isDirty() : false),
    markSavedAt: (seq) => instanceRef.current && instanceRef.current.markSavedAt(seq),
    focus: () => instanceRef.current && instanceRef.current.focus(),
    getInstance: () => instanceRef.current,
  }), [initialMode]);

  return React.createElement('div', {
    ref: hostRef,
    className: className || undefined,
  });
});

export function MarkdownReader(props) {
  const {
    markdown = '',
    className,
    calloutLabels,
    renderMathML,
    onResolveVideoPoster,
    onUpdate,
  } = props;
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;
    renderMarkdownSafe(containerRef.current, markdown || '', {
      calloutLabels,
      renderMathML,
      onResolveVideoPoster,
      onUpdate,
    });
  }, [markdown, calloutLabels, renderMathML, onResolveVideoPoster, onUpdate]);

  return React.createElement('div', {
    ref: containerRef,
    className: className ? `cme-content ${className}` : 'cme-content',
  });
}

export default MarkdownEditor;
