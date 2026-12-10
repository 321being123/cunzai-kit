import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import {
  computeOptimalTableColumnWidths,
  estimateTextWidth,
} from '../dist/esm/core.js';
import { layoutNativeHtmlTable } from '../dist/esm/dom.js';
import { layoutAntdTableWrapper } from '../dist/esm/antd.js';

function withDom(html, fn) {
  const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, {
    url: 'http://localhost/',
  });
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevNode = globalThis.Node;
  const prevNav = globalThis.navigator;
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.Node = dom.window.Node;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: dom.window.navigator,
  });
  try {
    return fn(dom.window.document);
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.Node = prevNode;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: prevNav,
    });
    dom.window.close();
  }
}

test('cunzai-table-layout/core: 宽裕态、最优拟合态、溢出态与边界 NaN 防护', () => {
  // 1. 内容都少且列数少：全员单行且紧凑列不空洞膨胀
  const fewRes = computeOptimalTableColumnWidths(
    [
      { index: 0, kind: 'compact', headerContentWidth: 28, horizontalPadding: 24, cells: [{ lineWidths: [24], atomicMinWidth: 24 }] },
      { index: 1, kind: 'text', headerContentWidth: 56, horizontalPadding: 24, cells: [{ lineWidths: [80], atomicMinWidth: 28 }] },
      { index: 2, kind: 'action', headerContentWidth: 28, horizontalPadding: 24, cells: [{ lineWidths: [64], atomicMinWidth: 64 }] },
    ],
    { containerWidth: 960 }
  );
  assert.equal(fewRes.regime, 'spacious');
  assert.equal(fewRes.totalWidth, 960);
  assert.ok(fewRes.widths[0] <= 140);
  assert.ok(fewRes.widths[2] <= 165);
  assert.ok(fewRes.widths[1] >= 650);

  // 2. 边界 NaN / 0 / 负数防护
  const safeRes = computeOptimalTableColumnWidths(
    [
      { index: 0, kind: 'text', headerContentWidth: Number.NaN, horizontalPadding: -5, cells: [{ lineWidths: [Number.NaN, -10, 200], atomicMinWidth: Number.NaN }] },
      { index: 1, kind: 'compact', headerContentWidth: 40, horizontalPadding: 24, cells: [{ lineWidths: [40], atomicMinWidth: 40 }] },
    ],
    { containerWidth: Number.NaN, lpExponent: 0, safetyBuffer: Number.NaN }
  );
  assert.ok(safeRes.widths.every((w) => Number.isFinite(w) && w > 0));
  assert.ok(estimateTextWidth('拆书帮表格测试', '14px sans-serif') > estimateTextWidth('1234567', '14px sans-serif'));
});

test('cunzai-table-layout/dom: 原生 HTML 表格与 ProseMirror 外部 colgroup 托管', () => {
  withDom(
    `<div class="wrap">
      <table id="t1">
        <thead><tr><th>编号</th><th>长文说明</th><th>日期</th></tr></thead>
        <tbody>
          <tr><td>1</td><td>这是一段非常长的中文说明内容用于测试原生表格自动列宽最小化行高效果</td><td>2026-12-10</td></tr>
        </tbody>
      </table>
    </div>`,
    (doc) => {
      const wrap = doc.querySelector('.wrap');
      const table = doc.querySelector('#t1');
      Object.defineProperty(wrap, 'clientWidth', { configurable: true, value: 760 });
      const res = layoutNativeHtmlTable(table);
      assert.ok(res);
      assert.equal(res.totalWidth, 760);
      assert.equal(table.getAttribute('data-cz-auto-width'), 'applied');
      assert.equal(table.style.tableLayout, 'fixed');
      assert.ok(res.widths[1] > res.widths[0] * 3);

      // 模拟 ProseMirror NodeView：外部 targetColgroup + 全空编辑表
      const pmWrap = doc.createElement('div');
      pmWrap.innerHTML = `<table id="pm"><colgroup id="ext-cg"></colgroup><tbody><tr><th><p></p></th><th><p></p></th><th><p></p></th></tr><tr><td><p></p></td><td><p></p></td><td><p></p></td></tr></tbody></table>`;
      doc.body.appendChild(pmWrap);
      Object.defineProperty(pmWrap, 'clientWidth', { configurable: true, value: 600 });
      const pmTable = pmWrap.querySelector('#pm');
      const extCg = pmWrap.querySelector('#ext-cg');
      const pmRes = layoutNativeHtmlTable(pmTable, {
        targetColgroup: extCg,
        emptyCellMinWidth: 96,
      });
      assert.ok(pmRes);
      assert.equal(pmRes.widths.length, 3);
      assert.equal(pmRes.totalWidth, 600);
      assert.equal(extCg.querySelectorAll('col').length, 3);
      assert.ok(pmRes.widths.every((w) => w >= 180));
    }
  );
});

test('cunzai-table-layout/antd: 支持任意自定义 attrPrefix、monoClasses 与列级提示属性', () => {
  withDom(
    `<div class="ant-table-wrapper"><div class="ant-table-container"><div class="ant-table-content">
      <table>
        <thead class="ant-table-thead">
          <tr>
            <th data-mybiz-col-fixed="110">ID</th>
            <th>详细内容</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody class="ant-table-tbody">
          <tr>
            <td><span class="my-mono">1001</span></td>
            <td><button class="custom-title-link">这是一段超长的业务标题文案应当自动分到更宽列宽而不是被挤压</button></td>
            <td><button class="ant-btn ant-btn-sm">处理</button></td>
          </tr>
        </tbody>
      </table>
    </div></div></div>`,
    (doc) => {
      const wrapper = doc.querySelector('.ant-table-wrapper');
      const container = doc.querySelector('.ant-table-container');
      Object.defineProperty(container, 'clientWidth', { configurable: true, value: 840 });
      const res = layoutAntdTableWrapper(wrapper, {
        attrPrefix: 'mybiz',
        wrappableButtonClasses: ['custom-title-link'],
        monoClasses: ['my-mono'],
      });
      assert.ok(res);
      assert.equal(res.totalWidth, 840);
      assert.equal(res.widths[0], 110);
      const tbl = wrapper.querySelector('table');
      assert.equal(tbl.getAttribute('data-mybiz-auto-width'), 'applied');
      const cg = tbl.querySelector('colgroup');
      assert.equal(cg.getAttribute('data-mybiz-auto-colgroup'), 'true');
      assert.ok(res.widths[1] > res.widths[0] * 3);

      // 模拟 React 自建 colgroup 后，自定义 attrPrefix 的手工 colgroup 仍能被正确清理杜绝双 colgroup
      const reactCg = doc.createElement('colgroup');
      for (let i = 0; i < 3; i += 1) {
        reactCg.appendChild(doc.createElement('col'));
      }
      tbl.prepend(reactCg);
      const healed = layoutAntdTableWrapper(wrapper, {
        attrPrefix: 'mybiz',
        wrappableButtonClasses: ['custom-title-link'],
        monoClasses: ['my-mono'],
      });
      assert.ok(healed);
      assert.equal(tbl.querySelectorAll('colgroup').length, 1);
    }
  );
});
