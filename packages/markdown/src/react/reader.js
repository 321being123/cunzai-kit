// 轻量 React 18/19 安全阅读组件（零 Tiptap / ProseMirror 编辑器依赖，供公开阅读页独立引用）
import React, { useEffect, useRef } from 'react';
import { renderMarkdownSafe } from '../reader/index.js';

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

export default MarkdownReader;
