import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { renderMathML } from '../src/katex/index.js';
import {
  renderMarkdownSafe,
  sanitizedMarkdown,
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

test('阅读端支持字体颜色与高亮底色类渲染且严格保持零内联 style', async () => {
  const dom = createDom();
  const el = dom.window.document.getElementById('content');
  const md = '<span class="cme-fg-df2a3f" style="color:red" onclick="alert(1)">红字</span> <mark class="cme-bg-d9ecff">蓝底</mark> <span class="cme-fg-grad-sunset">渐变</span>';
  await renderMarkdownSafe(el, md, { renderMathML });
  assert.ok(!/\bstyle\s*=/i.test(el.innerHTML), '阅读端必须彻底剥离内联 style 属性');
  assert.ok(!/\bonclick\s*=/i.test(el.innerHTML), '阅读端必须彻底剥离 onclick');
  assert.ok(el.querySelector('span.cme-fg-df2a3f'), '应保留白名单字体颜色类');
  assert.ok(el.querySelector('mark.cme-bg-d9ecff'), '应保留白名单高亮底色类');
  assert.ok(el.querySelector('span.cme-fg-grad-sunset'), '应保留渐变字体类');
});

test('阅读端渲染视频封面图（显式 poster / YouTube 默认封面 / 异步解析钩子）且零内联样式不误触灯箱', async () => {
  const dom = createDom();
  const el = dom.window.document.getElementById('content');
  const md = [
    '@[video](https://www.bilibili.com/video/BV1bvMHz7EVJ/ "显式封面B站" poster="https://cdn.example.com/explicit.jpg")',
    '@[video](https://youtu.be/dQw4w9WgXcQ "YouTube视频")',
    '@[video](https://www.bilibili.com/video/BV1xx411c7mD/ "异步解析封面B站")',
  ].join('\n\n');

  await renderMarkdownSafe(el, md, {
    renderMathML,
    async onResolveVideoPoster(media) {
      if (media.videoId === 'BV1xx411c7mD') {
        return { poster: 'https://cdn.example.com/async-bili.jpg' };
      }
      return null;
    },
  });
  await new Promise((r) => setTimeout(r, 10));

  const imgs = Array.from(el.querySelectorAll('img.md-video-poster'));
  assert.equal(imgs.length, 3, '3个视频卡片均应显示封面图像');
  assert.equal(imgs[0].getAttribute('src'), 'https://cdn.example.com/explicit.jpg');
  assert.equal(imgs[0].getAttribute('referrerpolicy'), 'no-referrer');
  assert.equal(imgs[1].getAttribute('src'), 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  assert.equal(imgs[2].getAttribute('src'), 'https://cdn.example.com/async-bili.jpg');
  assert.ok(!/\bstyle\s*=/i.test(el.innerHTML), '封面图输出不应含内联 style');
  assert.ok(!/\bonerror\s*=/i.test(el.innerHTML), '封面图输出不应含内联 onerror');

  // 点击视频封面不应触发普通图片灯箱
  imgs[0].click();
  assert.equal(dom.window.document.querySelector('.md-lightbox'), null, '点击视频封面不应误弹图片灯箱');
});

test('阅读端渲染对齐段落/标题且内部 Markdown 加粗与公式正常解析、零内联 style', async () => {
  const dom = createDom();
  const el = dom.window.document.getElementById('content');
  const md = '<p class="cme-align-center">**居中加粗** 与 $E=mc^2$</p>\n\n<h2 class="cme-align-right">右对齐章节</h2>';
  await renderMarkdownSafe(el, md, { renderMathML });
  assert.ok(!/\bstyle\s*=/i.test(el.innerHTML), '对齐渲染不应含内联 style');
  const p = el.querySelector('p.cme-align-center');
  assert.ok(p, '应渲染居中段落');
  assert.ok(p.innerHTML.includes('<strong>居中加粗</strong>'), '居中段落内 Markdown 加粗应正常解析');
  assert.ok(p.innerHTML.includes('<math'), '居中段落内行内公式应正常渲染');
  assert.ok(el.querySelector('h2.cme-align-right'), '应渲染右对齐标题');
});

test('阅读端渲染行高类（cme-lh-*）及与对齐方式组合且零内联 style', async () => {
  const dom = createDom();
  const el = dom.window.document.getElementById('content');
  const md = '<p class="cme-lh-1-5">行高 **加粗** 文本</p>\n\n<h2 class="cme-align-center cme-lh-2">居中两倍行高标题</h2>';
  await renderMarkdownSafe(el, md, { renderMathML });
  assert.ok(!/\bstyle\s*=/i.test(el.innerHTML), '行高渲染不应产生内联 style');
  const p = el.querySelector('p.cme-lh-1-5');
  assert.ok(p && p.innerHTML.includes('<strong>加粗</strong>'));
  const h2 = el.querySelector('h2.cme-align-center.cme-lh-2');
  assert.ok(h2 && h2.textContent.includes('居中两倍行高标题'));
});

test('阅读端安全渲染增强图片（尺寸/旋转/对齐/样式/超链接），零内联 style 且带链接图片不误触灯箱', async () => {
  const dom = createDom();
  const el = dom.window.document.getElementById('content');
  const md = [
    '<img src="https://cdn.example.com/pic.webp" alt="样式图" width="360" class="cme-img-align-left cme-img-rot-90 cme-img-style-card">',
    '',
    '<a href="https://example.com/target" target="_blank" rel="noopener noreferrer"><img src="https://cdn.example.com/linked.webp" alt="链接图" class="cme-img-w-50 cme-img-style-shadow"></a>',
  ].join('\n');
  await renderMarkdownSafe(el, md, { renderMathML });
  assert.ok(!/\bstyle\s*=/i.test(el.innerHTML), '增强图片渲染不应包含内联 style');

  const styledImg = el.querySelector('img.cme-img-align-left.cme-img-rot-90.cme-img-style-card');
  assert.ok(styledImg, '应保留增强图片的语义类');
  assert.equal(styledImg.getAttribute('width'), '360');

  const linkedImg = el.querySelector('a[href="https://example.com/target"] > img.cme-img-w-50.cme-img-style-shadow');
  assert.ok(linkedImg, '应保留带超链接的图片与样式类');

  // 带超链接的图片点击不弹灯箱，普通增强图片点击正常弹灯箱
  linkedImg.click();
  assert.equal(dom.window.document.querySelector('.md-lightbox'), null, '带超链接的图片点击不应误弹灯箱');
  styledImg.click();
  assert.ok(dom.window.document.querySelector('.md-lightbox'), '未设超链接的图片点击应正常打开灯箱');
});

test('阅读端渲染正文字号类（cme-fs-*）且严格保持零内联 style', async () => {
  const dom = createDom();
  const el = dom.window.document.getElementById('content');
  await renderMarkdownSafe(el, '普通 <span class="cme-fs-20">**二十号加粗**</span> 结尾', { renderMathML });
  assert.ok(!/\bstyle\s*=/i.test(el.innerHTML), '字号渲染不应含内联 style');
  const sp = el.querySelector('span.cme-fs-20');
  assert.ok(sp && sp.innerHTML.includes('<strong>二十号加粗</strong>'));
});

test('阅读端剥离纯 NBSP/空白空加粗并修复带边界空白的加粗，同时保留合法分割线与行内代码（#238 回归）', async () => {
  const dom = createDom();
  const el = dom.window.document.getElementById('content');
  const md = [
    '其他____________',
    '',
    '**\u00A0**',
    '',
    '**\u00A0原文片段\u00A0**',
    '',
    '行内示例：前半**\u00A0**后半，代码块保留 `**\u00A0**`。',
    '',
    '---',
    '',
    '** **',
  ].join('\n');

  await renderMarkdownSafe(el, md, { renderMathML });
  const textWithoutCode = el.innerHTML.replace(/<code>[\s\S]*?<\/code>/g, '');
  assert.ok(!textWithoutCode.includes('**'), '正文不得残留裸 ** 符号: ' + el.innerHTML);
  assert.ok(el.innerHTML.includes('<strong>原文片段</strong>'), '带 NBSP 边界的加粗应正确渲染为 <strong>: ' + el.innerHTML);
  const codeEl = el.querySelector('code');
  assert.ok(codeEl && codeEl.textContent === '**\u00A0**', '行内代码中的 **\\u00A0** 必须原样保留');
  assert.equal(el.querySelectorAll('hr').length, 2, '合法分割线 --- 与 ASCII ** ** 应保持为 <hr>');
});

test('阅读端保留段落间额外空行、转义独立短横线不误判为无序列表，且站外链接统一新开标签页（v1.0.17 回归）', async () => {
  const dom = createDom();
  const el = dom.window.document.getElementById('content');
  const md = [
    '第一段内容',
    '',
    '',
    '第二段内容',
    '',
    '\\-',
    '',
    '站外链接：[简书](https://www.jianshu.com/p/d1f1fe2d5d4c) 与裸链 https://www.zhihu.com/question/1',
    '',
    '站内链接：[同源](/kb/doc/1) 与 [同域](https://example.com/about) 与 [锚点](#sec1)',
  ].join('\n');

  await renderMarkdownSafe(el, md, { renderMathML });
  assert.equal(el.querySelectorAll('p.cme-empty-line').length, 1, '2 个连续空行应保留 1 个可见空行段落');
  assert.equal(el.querySelectorAll('ul').length, 0, '转义后的 \\- 不得误渲染为 <ul>');
  assert.ok(el.textContent.includes('-'), '应保留字面量短横线 -');

  const extLinks = Array.from(el.querySelectorAll('a[href^="https://www."]'));
  assert.equal(extLinks.length, 2, '应匹配 2 个站外链接');
  extLinks.forEach((a) => {
    assert.equal(a.getAttribute('target'), '_blank', '站外链接必须新标签打开: ' + a.href);
    assert.ok((a.getAttribute('rel') || '').includes('noopener'));
    assert.ok((a.getAttribute('rel') || '').includes('noreferrer'));
  });

  const internalRel = el.querySelector('a[href="/kb/doc/1"]');
  const internalSameOrigin = el.querySelector('a[href="https://example.com/about"]');
  const anchorLink = el.querySelector('a[href="#sec1"]');
  assert.notEqual(internalRel.getAttribute('target'), '_blank');
  assert.notEqual(internalSameOrigin.getAttribute('target'), '_blank');
  assert.notEqual(anchorLink.getAttribute('target'), '_blank');
});

test('阅读端兼容存量旧色名（普通段落/对齐块/表格且保护行内代码）及中文边界斜体与粗斜体（v1.0.20 回归）', async () => {
  // 1. 直接调用 sanitizedMarkdown 对不含 $/==/[^ 的行也必须归一化旧色名，且保护反引号行内代码
  const directHtml = sanitizedMarkdown('重点：<span class="cme-fg-red-600">（澄清）</span>与行内代码 `cme-fg-red-600`');
  assert.ok(directHtml.includes('class="cme-fg-df2a3f"'), '旧色名应归一化为 cme-fg-df2a3f: ' + directHtml);
  assert.ok(directHtml.includes('<code>cme-fg-red-600</code>'), '反引号代码中的色名不得被误改写: ' + directHtml);

  // 2. 对齐块、GFM 表格内旧色名 + 中文语境下斜体/粗斜体包裹色签与中文括号 + 列表项与乘法保护
  const md = [
    '<p class="cme-align-center"><span class="cme-fg-red-700">居中标题</span></p>',
    '',
    '| 列A | 列B |',
    '| --- | --- |',
    '| <span class="cme-fg-blue-600">蓝字</span> | 中文*<span class="cme-fg-df2a3f">斜体红字</span>*中文 |',
    '',
    '测试中文***<span class="cme-fg-df2a3f">粗斜红字</span>***结束，以及中文*（斜体括号）*尾部与 a * b * c 乘法。',
    '',
    '* 列表项含中文*（斜体）*文本',
  ].join('\n');

  const el = document.createElement('div');
  await renderMarkdownSafe(el, md, { renderMathML });
  const html = el.innerHTML;
  assert.ok(html.includes('cme-fg-a81b2c'), '对齐块旧色名应归一化: ' + html);
  assert.ok(html.includes('cme-fg-117cee'), '表格旧色名应归一化: ' + html);
  assert.ok(!html.includes('cme-fg-red-700') && !html.includes('cme-fg-blue-600'), '不应残留旧色名类名: ' + html);
  assert.ok(html.includes('<em><span class="cme-fg-df2a3f">斜体红字</span></em>'), '表格内中文斜体红字应渲染为 em: ' + html);
  assert.ok(html.includes('<strong>') && html.includes('<em>') && html.includes('粗斜红字'), '中文粗斜红字应渲染 strong+em: ' + html);
  assert.ok(!el.textContent.includes('***'), '正文不得裸露 *** 源码: ' + el.textContent);
  assert.ok(html.includes('<em>（斜体括号）</em>'), '中文括号斜体应渲染为 em: ' + html);
  assert.ok(el.textContent.includes('a * b * c'), '带空白的乘法星号不得被误判为斜体: ' + el.textContent);
  assert.equal(el.querySelectorAll('ul > li').length, 1, '行首 * 列表项应保持为 ul > li: ' + html);
  assert.ok(el.querySelector('ul > li')?.innerHTML.includes('<em>（斜体）</em>'), '列表项内中文斜体应正常渲染: ' + html);
});
