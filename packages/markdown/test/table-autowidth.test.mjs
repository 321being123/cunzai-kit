import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import {
  renderMarkdownSafe,
  enhanceArticleTables,
  cleanupArticleTables,
  printMarkdownArticle,
} from '../dist/esm/reader.js';
import { createMarkdownEditor } from '../dist/esm/editor.js';

async function withDom(fn) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost/',
  });
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevNode = globalThis.Node;
  const prevNav = globalThis.navigator;
  const prevHTMLElement = globalThis.HTMLElement;
  const prevSVGElement = globalThis.SVGElement;
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.Node = dom.window.Node;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.SVGElement = dom.window.SVGElement;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: dom.window.navigator,
  });
  try {
    return await fn(dom.window, dom.window.document);
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.Node = prevNode;
    globalThis.HTMLElement = prevHTMLElement;
    globalThis.SVGElement = prevSVGElement;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: prevNav,
    });
    dom.window.close();
  }
}

test('Markdown 阅读态 enhanceArticleTables 自动应用最小行高列宽且严格 CSP 合规', async () => {
  await withDom((win, doc) => {
    const md = [
      '| 编号 | 详细拆书笔记与复盘内容说明 | 日期 |',
      '| --- | --- | --- |',
      '| 1 | 当文章中的 Markdown 表格出现长短列混排时，短列应保持紧凑，长列应自动获宽压低行高 | 2026-12-10 |',
      '| 2 | 短内容与少列场景同样保持铺满且美观均衡，不依赖任何内联 HTML style 属性 | 2026-12-10 |',
    ].join('\n');

    const host = doc.getElementById('root');
    Object.defineProperty(host, 'clientWidth', { configurable: true, value: 800 });
    renderMarkdownSafe(host, md);
    // 严格 CSP 校验：渲染 HTML 中绝不出现内联 onclick= 或未受控 style 属性（注：CSSOM 写入 col/table 宽允许）
    const rawHtmlBeforeEnhance = host.innerHTML;
    assert.equal(/\sonclick=/i.test(rawHtmlBeforeEnhance), false);

    const wrap = host.querySelector('.md-table-scroll');
    assert.ok(wrap);
    Object.defineProperty(wrap, 'clientWidth', { configurable: true, value: 800 });
    enhanceArticleTables(host);

    const table = wrap.querySelector('table');
    assert.equal(table.getAttribute('data-cz-auto-width'), 'applied');
    assert.equal(table.style.tableLayout, 'fixed');
    const cols = Array.from(table.querySelectorAll('colgroup > col')).map((c) => Number.parseInt(c.style.width, 10));
    assert.equal(cols.length, 3);
    assert.equal(cols.reduce((a, b) => a + b, 0), 800);
    // 长文列宽显著大于编号列与日期列
    assert.ok(cols[1] > cols[0] * 3);
    assert.ok(cols[1] > cols[2] * 2);
  });
});

test('Markdown 编辑态 AutoWidthTable NodeView 自动管宽、提供悬浮一键调宽按钮且保持 Markdown 100% 往返保真', async () => {
  await withDom((win, doc) => {
    const host = doc.getElementById('root');
    Object.defineProperty(host, 'clientWidth', { configurable: true, value: 780 });

    const md = [
      '| 编号 | 核心内容 | 日期 |',
      '| --- | --- | --- |',
      '| 1 | 这是一段用于验证编辑态 NodeView 自动算宽且不污染源码的较长中文描述内容 | 2026-12-10 |',
      '',
    ].join('\n');

    const editor = createMarkdownEditor(host, { value: md });
    try {
      const wrap = host.querySelector('.se-table-wrap');
      assert.ok(wrap, '应由 AutoWidthTable NodeView 渲染 .se-table-wrap');
      const table = wrap.querySelector('table');
      assert.ok(table);
      Object.defineProperty(wrap, 'clientWidth', { configurable: true, value: 780 });
      assert.equal(typeof table.__seAutoWidthReflow, 'function');
      table.__seAutoWidthReflow(true);

      assert.equal(table.getAttribute('data-cz-auto-width'), 'applied');
      const cols = Array.from(table.querySelectorAll('colgroup > col')).map((c) => Number.parseInt(c.style.width, 10));
      assert.equal(cols.length, 3);
      assert.equal(cols.reduce((a, b) => a + b, 0), 780);
      assert.ok(cols[1] > cols[0] * 3);

      // 悬浮表格工具栏包含「智能适配列宽」按钮
      const autoBtn = host.querySelector('.se-table-bar [data-se-tbl="autoWidthTable"]');
      assert.ok(autoBtn, '悬浮表格工具栏应包含智能适配列宽按钮');

      // 往返保真校验：不向 Markdown 源码写入任何 colgroup 或脏 HTML
      assert.equal(editor.getValue(), md);
    } finally {
      editor.destroy();
    }
  });
});

test('Markdown 阅读态 ResizeObserver 生命周期完整释放且 printMarkdownArticle(contentEl) 零内联 style', async () => {
  let createdCount = 0;
  let disconnectedCount = 0;
  const origRO = globalThis.ResizeObserver;
  class TrackingRO {
    constructor() { createdCount += 1; }
    observe() {}
    unobserve() {}
    disconnect() { disconnectedCount += 1; }
  }
  globalThis.ResizeObserver = TrackingRO;

  try {
    await withDom(async (win, doc) => {
      win.print = () => {};
      const host = doc.getElementById('root');
      Object.defineProperty(host, 'clientWidth', { configurable: true, value: 760 });
      const md = '| 编号 | 说明 |\n| --- | --- |\n| 1 | 用于测试阅读态 ResizeObserver 清理与打印零内联样式 |\n';

      await renderMarkdownSafe(host, md);
      const firstWrap = host.querySelector('.md-table-scroll');
      Object.defineProperty(firstWrap, 'clientWidth', { configurable: true, value: 760 });
      enhanceArticleTables(host);
      assert.equal(createdCount, 1);
      assert.equal(disconnectedCount, 0);

      // 二次重渲染（模拟分屏预览刷新）必须先 disconnect 旧观察器，杜绝泄漏
      await renderMarkdownSafe(host, md + '| 2 | 第二行数据 |\n');
      assert.equal(disconnectedCount, 1);
      assert.equal(createdCount, 2);

      // 打印增强态 contentEl 时不得把 CSSOM 样式序列化为内联 style= 属性
      const printPromise = printMarkdownArticle({ title: '打印测试', contentEl: host });
      const stage = doc.querySelector('.md-print-stage');
      assert.ok(stage);
      assert.equal(stage.querySelectorAll('[style]').length, 0);
      assert.equal(stage.querySelectorAll('colgroup[data-cz-auto-colgroup="true"]').length, 0);
      win.dispatchEvent(new win.Event('afterprint'));
      await printPromise;

      // 显式卸载清理（供 React useEffect cleanup 调用）
      cleanupArticleTables(host);
      assert.equal(disconnectedCount, 2);
    });
  } finally {
    globalThis.ResizeObserver = origRO;
  }
});
