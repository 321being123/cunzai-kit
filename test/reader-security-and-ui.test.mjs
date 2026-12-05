import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { renderMathML } from '../src/katex/index.js';
import {
  renderMarkdownSafe,
  normalizeInlineEmphasis,
  buildMarkdownOutline,
  DEFAULT_CALLOUT_LABELS,
} from '../src/reader/index.js';

function createDom() {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="content"></div><div id="outline"></div></body></html>', {
    url: 'https://example.com/',
  });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  return dom;
}

test('XSS 与裸 iframe 剥离 + 四家视频点击播放门面 + 常驻原站兜底', async () => {
  const dom = createDom();
  const el = dom.window.document.getElementById('content');
  const md = [
    '<script>alert(1)</script>',
    '<img src="x" onerror="alert(2)">',
    '<iframe src="https://evil.com/phish"></iframe>',
    '<iframe srcdoc="<script>alert(3)</script>"></iframe>',
    '@[video](javascript:alert(4))',
    '@[video](https://bilibili.com.evil.com/video/BV1bvMHz7EVJ/)',
    '@[video](https://www.bilibili.com/video/BV1bvMHz7EVJ/?p=1&t=30 "B站视频")',
    '@[video](https://v.qq.com/x/page/a1234567890.html "腾讯视频")',
    '@[video](https://v.youku.com/v_show/id_XMTIzNDU2Nzg=.html "优酷视频")',
    '@[video](https://youtu.be/dQw4w9WgXcQ?t=15 "YouTube 视频")',
    '@[video](https://www.xiaoyuzhoufm.com/episode/abc123 "小宇宙播客")',
  ].join('\n\n');

  await renderMarkdownSafe(el, md, { renderMathML });
  const html = el.innerHTML;
  assert.ok(!/<script/i.test(html), '残留 <script>');
  assert.ok(!/onerror\s*=/i.test(html), '残留 onerror');
  assert.ok(!/<iframe/i.test(html), '点击前不应预加载 <iframe>');
  assert.ok(!/javascript:/i.test(html), '残留 javascript:');
  assert.ok(!/\bstyle\s*=/i.test(html), '出现内联 style 属性');

  assert.equal(el.querySelectorAll('.md-video-box').length, 4);
  assert.equal(el.querySelectorAll('.md-media-link-card').length, 1);

  const expectedPrefixes = [
    'https://player.bilibili.com/player.html?isOutside=true&bvid=BV1bvMHz7EVJ',
    'https://v.qq.com/txp/iframe/player.html?vid=a1234567890&autoplay=0',
    'https://player.youku.com/embed/XMTIzNDU2Nzg=',
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&start=15',
  ];
  const boxes = Array.from(el.querySelectorAll('.md-video-box'));
  boxes.forEach((box, idx) => {
    box.querySelector('[data-video-play]').click();
    const iframe = box.querySelector('iframe.md-video-iframe');
    assert.ok(iframe, `第 ${idx + 1} 家点击后未挂载 iframe`);
    assert.ok(iframe.src.startsWith(expectedPrefixes[idx]), `embedUrl 异常: ${iframe.src}`);
    assert.equal(iframe.getAttribute('referrerpolicy'), 'strict-origin-when-cross-origin');
    assert.ok(!iframe.getAttribute('sandbox').includes('allow-top-navigation'));
    assert.ok(box.querySelector('.md-video-footer .md-video-origin-link'));
  });
});

test('公式 MathML 零内联样式 + 自定义 Callout 标签 + GFM 表格加粗归一 + 大纲生成', async () => {
  const dom = createDom();
  const el = dom.window.document.getElementById('content');
  const outlineEl = dom.window.document.getElementById('outline');

  const md = [
    '# 主标题',
    '',
    '普通段落含竖线：**PE | PB 估值** 不应被拆坏，行内公式 $x^2 + y^2 = z^2$。',
    '',
    '> [!TIP]',
    '> 自定义提示正文',
    '',
    '## 二级标题',
    '',
    '```js',
    'console.log("ok");',
    '```',
  ].join('\n');

  assert.equal(normalizeInlineEmphasis('普通段落：**PE | PB**'), '普通段落：**PE | PB**');

  await renderMarkdownSafe(el, md, {
    renderMathML,
    calloutLabels: { TIP: '📘 拆书要点' },
  });

  assert.ok(el.innerHTML.includes('<math'), '应输出 MathML 公式');
  assert.ok(!/\bstyle\s*=/i.test(el.innerHTML), 'MathML 不应含内联 style');
  assert.ok(el.innerHTML.includes('<strong>PE | PB 估值</strong>'));
  assert.ok(el.innerHTML.includes('📘 拆书要点'));
  assert.ok(el.querySelector('.md-code-copy'), '代码块应增强复制按钮');

  const count = buildMarkdownOutline(el, outlineEl);
  assert.equal(count, 2);
  assert.equal(DEFAULT_CALLOUT_LABELS.TIP.cls, 'is-tip');
});
