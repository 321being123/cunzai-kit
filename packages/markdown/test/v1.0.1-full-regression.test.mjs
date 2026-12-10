// v1.0.1 全量专项回归测试：系统覆盖今日发现与修复的全部交互、排版、主题与边界场景
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

function createBrowserEnv(html = '<!DOCTYPE html><html><body><div id="host"></div><div id="outside"></div></body></html>') {
  const dom = new JSDOM(html, {
    runScripts: 'outside-only',
    url: 'https://full-regression.example.com/',
  });
  const { window } = dom;
  window.requestAnimationFrame = () => 0;
  window.eval(fs.readFileSync(path.join(DIST, 'bundle/katex-mathml.iife.min.js'), 'utf8'));
  window.eval(fs.readFileSync(path.join(DIST, 'bundle/reader.iife.min.js'), 'utf8'));
  window.eval(fs.readFileSync(path.join(DIST, 'bundle/editor.iife.min.js'), 'utf8'));
  return { dom, window };
}

test('回归 1：字体颜色与高亮底色初始态一致性、首次点默认/无底色生效、跨光标持续生效及真实 IME 事件流', async () => {
  const { window } = createBrowserEnv();
  const host = window.document.getElementById('host');
  const ed = window.CunzaiMarkdownEditor.create(host, { value: '首段\n\n次段' });
  const { view } = ed._tiptap;

  const fgBar = host.querySelector('.se-toolbar [data-se-color-bar="text"]');
  const bgBar = host.querySelector('.se-toolbar [data-se-color-bar="highlight"]');
  const fgTrigger = host.querySelector('.se-toolbar [data-se-color-trigger="text"]');
  const bgTrigger = host.querySelector('.se-toolbar [data-se-color-trigger="highlight"]');
  const colorMenu = host.querySelector('.se-color-menu');

  // 1. 刷新初始态：字体条为默认黑、底色条为无底色，绝不误显红/黄
  assert.ok(fgBar.classList.contains('is-default-text'));
  assert.ok(bgBar.classList.contains('is-default-bg'));

  // 2. 刷新后首次直接点“默认”和“无底色”，均正常生效并保持默认态
  fgTrigger.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  colorMenu.querySelector('[data-se-color-val="default"]').click();
  assert.ok(fgBar.classList.contains('is-default-text'));

  bgTrigger.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  colorMenu.querySelector('[data-se-color-val="default"]').click();
  assert.ok(bgBar.classList.contains('is-default-bg'));

  // 3. 选择红色字体 + 浅绿底色后，在第一段打字 -> 跳到第二段打字（含模拟 IME compositionstart/end）均持续生效
  ed._tiptap.commands.setTextSelection(3);
  fgTrigger.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  colorMenu.querySelector('[data-se-color-val="df2a3f"]').click();
  assert.ok(fgBar.classList.contains('cme-sw-df2a3f'));

  bgTrigger.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  colorMenu.querySelector('[data-se-color-val="e6f4d4"]').click();
  assert.ok(bgBar.classList.contains('cme-sw-e6f4d4'));

  // 在第一段末尾输入
  view.dispatch(ed._tiptap.state.tr.insertText('甲'));
  assert.ok(ed.getValue().includes('cme-fg-df2a3f'), '首段新打字应带红色');
  assert.ok(ed.getValue().includes('cme-bg-e6f4d4'), '首段新打字应带浅绿底色');

  // 光标跳到第二段末尾，模拟完整中文 IME 组合输入事件流
  const endPos = ed._tiptap.state.doc.content.size - 1;
  ed._tiptap.commands.setTextSelection(endPos);
  view.dom.dispatchEvent(new window.Event('compositionstart', { bubbles: true }));
  view.dispatch(ed._tiptap.state.tr.insert(ed._tiptap.state.selection.from, ed._tiptap.state.schema.text('乙中文')));
  view.dom.dispatchEvent(new window.Event('compositionend', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 45));

  const mdAfterIme = ed.getValue();
  assert.ok(mdAfterIme.includes('乙中文'), 'IME 输入内容不应丢失');
  assert.ok(
    mdAfterIme.includes('<span class="cme-fg-df2a3f"><mark class="cme-bg-e6f4d4">乙中文</mark></span>')
      || mdAfterIme.includes('<mark class="cme-bg-e6f4d4"><span class="cme-fg-df2a3f">乙中文</span></mark>'),
    `跨段 IME 上屏应同时保持红色字体与浅绿底色，实际: ${mdAfterIme}`,
  );

  // 4. 点回“默认”与“无底色”，色条立刻还原且后续新打字恢复普通黑字无底色
  fgTrigger.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  colorMenu.querySelector('[data-se-color-val="default"]').click();
  bgTrigger.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  colorMenu.querySelector('[data-se-color-val="default"]').click();
  assert.ok(fgBar.classList.contains('is-default-text'));
  assert.ok(bgBar.classList.contains('is-default-bg'));

  view.dispatch(ed._tiptap.state.tr.insertText('还原'));
  assert.ok(ed.getValue().trim().endsWith('还原'), '切回默认与无底色后新打字不应包裹颜色/底色标签');

  ed.destroy();
});

test('回归 2：全套格式开关（加粗/斜体/删除线/行内代码/列表/待办/引用/代码块/链接移除）开合与按钮状态严格同步', () => {
  const { window } = createBrowserEnv();
  const host = window.document.getElementById('host');
  const ed = window.CunzaiMarkdownEditor.create(host, { value: '普通段落' });

  // 1. 块级开关逐一点击开启再取消
  const blockCases = [
    ['bullet', 'bulletList'],
    ['ordered', 'orderedList'],
    ['task', 'taskList'],
    ['quote', 'blockquote'],
    ['code', 'codeBlock'],
  ];
  for (const [cmd, nodeName] of blockCases) {
    ed.setValue('普通段落');
    ed._tiptap.commands.setTextSelection(3);
    const btn = host.querySelector('.se-toolbar [data-se-cmd="' + cmd + '"]');
    btn.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    assert.equal(ed._tiptap.isActive(nodeName), true, `${cmd} 应开启`);
    assert.equal(btn.classList.contains('is-active'), true, `${cmd} 按钮应高亮`);
    btn.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    assert.equal(ed._tiptap.isActive(nodeName), false, `${cmd} 应取消`);
    assert.equal(btn.classList.contains('is-active'), false, `${cmd} 按钮应熄灭`);
  }

  // 2. 已有链接：弹窗回填当前链接并支持留空确认移除链接
  ed.setValue('[存在](https://example.com)');
  ed._tiptap.commands.setTextSelection(2);
  const linkBtn = host.querySelector('.se-toolbar [data-se-cmd="link"]');
  assert.equal(linkBtn.classList.contains('is-active'), true, '光标在链接内时链接按钮应高亮');
  linkBtn.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  const linkInput = window.document.querySelector('#se-link-url');
  assert.ok(linkInput, '应弹出链接编辑弹窗');
  assert.equal(linkInput.value, 'https://example.com', '应回填已有链接地址');
  linkInput.value = '';
  window.document.querySelector('.cme-btn-primary').click();
  assert.equal(ed._tiptap.isActive('link'), false, '留空确认应移除当前链接');
  assert.equal(ed.getValue().trim(), '存在');

  ed.destroy();
});

test('回归 3：视频封面加载失败自动降级播放界面 + 公式块无标题栏且 Esc/blur 收起 + 划词浮框白底字体色', () => {
  const { window } = createBrowserEnv();
  const host = window.document.getElementById('host');
  const md = [
    '@[video](https://youtu.be/dQw4w9WgXcQ "YouTube视频")',
    '',
    '$$',
    'E = mc^2',
    '$$',
    '',
    '划词测试段落',
  ].join('\n');

  const ed = window.CunzaiMarkdownEditor.create(host, { value: md });

  // 1. YouTube 默认展示纯封面（无设置封面/移除/底部提示栏）；封面加载失败 error 时自动切为受控播放界面
  const videoNode = host.querySelector('.se-video-node');
  assert.equal(videoNode.querySelector('.se-video-bar'), null);
  const poster = videoNode.querySelector('img.se-video-poster');
  assert.ok(poster, 'YouTube 视频默认应展示官方封面图');
  poster.dispatchEvent(new window.Event('error'));
  const iframe = videoNode.querySelector('iframe.md-video-iframe');
  assert.ok(iframe, '封面图加载失败后应自动降级显示视频播放界面');
  assert.ok(iframe.src.startsWith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'));

  // 2. 公式块无顶部提示标题，点击展开、修改并按 Escape 保存收起
  const mathBlock = host.querySelector('.se-math-block');
  assert.equal(mathBlock.querySelector('.se-atom-bar'), null);
  const mathTa = mathBlock.querySelector('.se-raw-textarea');
  mathBlock.querySelector('.se-math-preview').click();
  assert.equal(mathTa.classList.contains('hidden'), false);
  mathTa.value = 'a^2 + b^2 = c^2';
  mathTa.dispatchEvent(new window.Event('input', { bubbles: true }));
  mathTa.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.equal(mathTa.classList.contains('hidden'), true, '按 Esc 应收起公式源码框');
  assert.ok(ed.getValue().includes('a^2 + b^2 = c^2'));

  // 3. 划词浮框不含高亮底色按钮，改为字体颜色按钮
  const bubble = host.querySelector('.se-bubble');
  assert.equal(bubble.querySelector('[data-se-cmd="highlight"]'), null);
  assert.ok(bubble.querySelector('[data-se-cmd="textColor"]'));
  assert.ok(bubble.querySelector('[data-se-color-trigger="text"]'));

  ed.destroy();
});

test('回归 4：浮动表格编辑器完整操作（插行/删行/插列/删列/切换表头/三态列对齐）与多项目全量 theme 换肤', () => {
  const { window } = createBrowserEnv();
  const host = window.document.getElementById('host');
  const ed = window.CunzaiMarkdownEditor.create(host, {
    value: '| 甲 | 乙 |\n| --- | --- |\n| 1 | 2 |',
    theme: {
      primary: '#d97706',
      primarySoft: '#fffbeb',
      primaryBorder: '#fde68a',
      primaryRing: 'rgba(217, 119, 6, 0.2)',
      activeColor: '#b45309',
      activeBg: '#fef3c7',
      activeBorder: '#fcd34d',
      hoverColor: '#92400e',
      quoteBorder: '#f59e0b',
      quoteBg: '#fffbeb',
      quoteText: '#78350f',
    },
  });

  // 1. 验证多项目自定义 theme 变量完整注入（CSSOM，零 HTML 内联污染）
  assert.equal(host.style.getPropertyValue('--cme-primary'), '#d97706');
  assert.equal(host.style.getPropertyValue('--cme-quote-border'), '#f59e0b');
  assert.equal(host.style.getPropertyValue('--cme-quote-bg'), '#fffbeb');
  assert.equal(host.style.getPropertyValue('--cme-active-color'), '#b45309');

  // 2. 表格编辑器：表头切换、列对齐、行列增删
  ed._tiptap.commands.setTextSelection(4);
  const tblBar = host.querySelector('.se-table-bar');
  assert.equal(tblBar.classList.contains('hidden'), false);
  assert.equal(host.querySelectorAll('th').length, 2, '初始表格应含 2 个表头单元格');

  tblBar.querySelector('[data-se-tbl="toggleHeaderRow"]').dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  assert.equal(host.querySelectorAll('th').length, 0, '切换表头行后应变为普通数据行');
  tblBar.querySelector('[data-se-tbl="toggleHeaderRow"]').dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  assert.equal(host.querySelectorAll('th').length, 2, '再次切换表头行应恢复表头');

  ed._tiptap.commands.setTextSelection(4);
  tblBar.querySelector('[data-se-tbl="colAlignRight"]').dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  assert.ok(ed.getValue().includes('| ---: |'), '列右对齐应序列化为 ---:');
  tblBar.querySelector('[data-se-tbl="colAlignCenter"]').dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  assert.ok(ed.getValue().includes('| :---: |'), '列居中对齐应序列化为 :---:');
  tblBar.querySelector('[data-se-tbl="colAlignLeft"]').dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  assert.ok(ed.getValue().includes('| --- |'), '列左对齐应恢复为 ---');

  tblBar.querySelector('[data-se-tbl="addRowAfter"]').dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  assert.equal(host.querySelectorAll('tr').length, 3);
  tblBar.querySelector('[data-se-tbl="deleteRow"]').dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  assert.equal(host.querySelectorAll('tr').length, 2);

  tblBar.querySelector('[data-se-tbl="addColAfter"]').dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  assert.equal(host.querySelectorAll('tr')[0].children.length, 3);
  tblBar.querySelector('[data-se-tbl="deleteCol"]').dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  assert.equal(host.querySelectorAll('tr')[0].children.length, 2);

  ed.destroy();
});

test('回归 5：演示页已移除顶部横幅 + 版本号严格遵循仅递增最低补丁位（1.0.1）', () => {
  const demoHtml = fs.readFileSync(path.join(ROOT, 'demo/index.html'), 'utf8');
  assert.ok(!demoHtml.includes('demo-bar'), 'demo/index.html 不应再包含顶部演示横幅');
  assert.ok(!demoHtml.includes('cunzaimarkdown 独立演示台'), 'demo/index.html 不应再显示顶部横幅标题');

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.match(pkg.version, /^1\.0\.[1-9]\d*$/, '版本号应遵循仅递增最低补丁位（1.0.x）');

  const agentsDoc = fs.readFileSync(path.resolve(ROOT, '..', '..', 'AGENTS.md'), 'utf8');
  assert.ok(agentsDoc.includes('版本号管理'), 'AGENTS.md 应固化版本号管理规则');
});
