import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MdMedia,
  MdRoundtrip,
  extractAttachmentIdsFromMarkdown,
  parseVideoUrl,
  extractFromIframeHtml,
  markdownToTiptapDoc,
  tiptapDocToMarkdown,
} from '../src/core/index.js';

test('三态往返逐字保真与局部块切片锚定（含公式/脚注/合并表/高亮/Base64/视频）', () => {
  const legacyDoc = [
    '# 脱敏长文往返测试',
    '',
    '第一段：**PE | PB 联合指标**，当前 ==重点内容==[^fn1]，行内公式 $E = mc^2$。',
    '',
    '> [!WARNING]',
    '> 注意边界条件与极端输入。',
    '',
    '$$',
    'a^2 + b^2 = c^2',
    '$$',
    '',
    '<table><tr><th rowspan="2">科目</th><th colspan="2">对比期</th></tr><tr><td>2025</td><td>2026E</td></tr></table>',
    '',
    '@[video](https://www.bilibili.com/video/BV1bvMHz7EVJ/?p=2&t=45 "示例录像")',
    '',
    '![存量图](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==)',
    '',
    '* 星号列表甲',
    '* 星号列表乙',
    '',
    '| 指标 | 数值 |',
    '| :--- | ---: |',
    '| 涨幅 | **+10.03%** |',
    '',
    '[^fn1]: 脚注说明。',
    '',
  ].join('\n');

  const doc = markdownToTiptapDoc(legacyDoc);
  assert.equal(tiptapDocToMarkdown(doc, legacyDoc, false), legacyDoc);
  assert.equal(tiptapDocToMarkdown(doc, legacyDoc, true), legacyDoc);

  const editedDoc = JSON.parse(JSON.stringify(doc));
  editedDoc.content[1].content[0].text = '修订后第一段：';
  const out = tiptapDocToMarkdown(editedDoc, legacyDoc, true);
  assert.ok(out.includes('修订后第一段：**PE | PB 联合指标**'));
  assert.ok(out.includes('==重点内容==[^fn1]'));
  assert.ok(out.includes('$E = mc^2$'));
  assert.ok(out.includes('<table><tr><th rowspan="2">科目</th><th colspan="2">对比期</th></tr><tr><td>2025</td><td>2026E</td></tr></table>'));
  assert.ok(out.includes('* 星号列表甲\n* 星号列表乙'));
  assert.ok(out.includes('| :--- | ---: |'));
  assert.ok(out.includes('@[video](https://www.bilibili.com/video/BV1bvMHz7EVJ/?p=2&t=45 "示例录像")'));
  assert.ok(out.includes('[^fn1]: 脚注说明。'));
});

test('视频链接白名单、恶意域拒绝与官方 iframe 归一化', () => {
  assert.equal(parseVideoUrl('javascript:alert(1)'), null);
  assert.equal(parseVideoUrl('https://bilibili.com.evil.com/video/BV1bvMHz7EVJ/', { embedOnly: true }), null);

  const bili = parseVideoUrl('https://www.bilibili.com/video/BV1bvMHz7EVJ/?p=2&t=45');
  assert.equal(bili.kind, 'embed');
  assert.equal(bili.provider, 'bilibili');
  assert.equal(bili.page, 2);
  assert.equal(bili.startSec, 45);
  assert.ok(bili.embedUrl.startsWith('https://player.bilibili.com/player.html?'));

  const yt = parseVideoUrl('https://youtu.be/dQw4w9WgXcQ?t=1m30s');
  assert.equal(yt.provider, 'youtube');
  assert.equal(yt.startSec, 90);
  assert.ok(yt.embedUrl.startsWith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'));

  const ext = parseVideoUrl('https://www.xiaoyuzhoufm.com/episode/abc123');
  assert.equal(ext.kind, 'link_card');
  assert.equal(ext.embedUrl, null);

  const fromIf = extractFromIframeHtml('<iframe src="//player.bilibili.com/player.html?isOutside=true&bvid=BV1bvMHz7EVJ&p=3"></iframe>');
  assert.equal(fromIf.provider, 'bilibili');
  assert.equal(fromIf.page, 3);
  assert.equal(extractFromIframeHtml('<iframe src="https://evil.com/x"></iframe>'), null);
});

test('extractAttachmentIdsFromMarkdown 支持默认前缀与自定义前缀', () => {
  const uuid1 = '11111111-2222-4333-8444-555555555555';
  const uuid2 = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const md = `![a](/api/knowledge/attachments/${uuid1}) ![b](/api/v1/files/${uuid2}) ![dup](/api/knowledge/attachments/${uuid1})`;
  assert.deepEqual(extractAttachmentIdsFromMarkdown(md), [uuid1]);
  assert.deepEqual(extractAttachmentIdsFromMarkdown(md, '/api/v1/files/'), [uuid2]);
  assert.ok(MdMedia && MdRoundtrip);
});

test('字体颜色、高亮底色与渐变色往返解析序列化保持无损且兼容默认高亮', () => {
  const md = '正文 <span class="cme-fg-df2a3f">红字</span> 与 <mark class="cme-bg-e6f4d4">绿底</mark> 与 <span class="cme-fg-grad-ocean">渐变</span> 与 ==默认黄==';
  const doc = markdownToTiptapDoc(md);
  assert.equal(tiptapDocToMarkdown(doc, md, false), md);
  // 强制重序列化（移除 cleanHash 触发完整序列化）
  const cloned = JSON.parse(JSON.stringify(doc));
  cloned.content[0].attrs.cleanHash = null;
  const reserialized = tiptapDocToMarkdown(cloned, md, true).trim();
  assert.ok(reserialized.includes('<span class="cme-fg-df2a3f">红字</span>'));
  assert.ok(reserialized.includes('<mark class="cme-bg-e6f4d4">绿底</mark>'));
  assert.ok(reserialized.includes('<span class="cme-fg-grad-ocean">渐变</span>'));
  assert.ok(reserialized.includes('==默认黄=='));
});

test('视频封面 poster 解析/校验/YouTube 默认封面与往返保真', () => {
  const yt = parseVideoUrl('https://youtu.be/dQw4w9WgXcQ?t=15');
  assert.equal(yt.defaultPosterUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');

  assert.equal(MdMedia.sanitizePosterUrl('javascript:alert(1)'), '');
  assert.equal(MdMedia.sanitizePosterUrl('https://cdn.example.com/cover.webp'), 'https://cdn.example.com/cover.webp');
  assert.equal(MdMedia.sanitizePosterUrl('/uploads/cover.jpg'), '/uploads/cover.jpg');

  const md = '@[video](https://www.bilibili.com/video/BV1bvMHz7EVJ/?t=30 "B站示例视频" poster="https://cdn.example.com/bili-cover.jpg")';
  const doc = markdownToTiptapDoc(md);
  assert.equal(doc.content[0].attrs.poster, 'https://cdn.example.com/bili-cover.jpg');
  assert.equal(tiptapDocToMarkdown(doc, md, false), md);
  const cloned = JSON.parse(JSON.stringify(doc));
  cloned.content[0].attrs.cleanHash = null;
  assert.equal(tiptapDocToMarkdown(cloned, md, true).trim(), md);
});

test('段落与标题对齐方式（居中/右对齐/两端对齐）往返保真与左对齐纯 Markdown 归一', () => {
  const md = [
    '<h2 class="cme-align-center">居中标题</h2>',
    '',
    '<p class="cme-align-right">右对齐 **加粗** 与 ==重点==</p>',
    '',
    '<p class="cme-align-justify">两端对齐段落</p>',
  ].join('\n');
  const doc = markdownToTiptapDoc(md);
  assert.equal(doc.content[0].type, 'heading');
  assert.equal(doc.content[0].attrs.textAlign, 'center');
  assert.equal(doc.content[1].type, 'paragraph');
  assert.equal(doc.content[1].attrs.textAlign, 'right');
  assert.equal(doc.content[2].attrs.textAlign, 'justify');
  assert.equal(tiptapDocToMarkdown(doc, md, false), md);

  const cloned = JSON.parse(JSON.stringify(doc));
  cloned.content.forEach((n) => { n.attrs.cleanHash = null; });
  const out = tiptapDocToMarkdown(cloned, md, true).trim();
  assert.ok(out.includes('<h2 class="cme-align-center">居中标题</h2>'));
  assert.ok(out.includes('<p class="cme-align-right">右对齐 **加粗** 与 ==重点==</p>'));
  assert.ok(out.includes('<p class="cme-align-justify">两端对齐段落</p>'));
});

test('GFM 表格列对齐（左/中/右）往返保真', () => {
  const md = [
    '| 指标 | 状态 | 数值 |',
    '| --- | :---: | ---: |',
    '| 营收 | 增长 | 100 |',
  ].join('\n');
  const doc = markdownToTiptapDoc(md);
  assert.equal(doc.content[0].content[0].content[1].attrs.textAlign, 'center');
  assert.equal(doc.content[0].content[0].content[2].attrs.textAlign, 'right');
  const cloned = JSON.parse(JSON.stringify(doc));
  cloned.content[0].attrs.cleanHash = null;
  assert.equal(tiptapDocToMarkdown(cloned, md, true).trim(), md);
});

test('段落与标题行高（cme-lh-*）及与对齐方式组合往返保真，默认行高归一纯 Markdown', () => {
  const md = [
    '<h2 class="cme-align-center cme-lh-2">居中两倍行高标题</h2>',
    '',
    '<p class="cme-lh-1-5">1.5倍行高 **加粗** 段落</p>',
    '',
    '<p class="cme-align-right cme-lh-1-75">右对齐1.75行高</p>',
  ].join('\n');
  const doc = markdownToTiptapDoc(md);
  assert.equal(doc.content[0].type, 'heading');
  assert.equal(doc.content[0].attrs.textAlign, 'center');
  assert.equal(doc.content[0].attrs.lineHeight, '2');
  assert.equal(doc.content[1].type, 'paragraph');
  assert.equal(doc.content[1].attrs.lineHeight, '1.5');
  assert.equal(doc.content[2].attrs.textAlign, 'right');
  assert.equal(doc.content[2].attrs.lineHeight, '1.75');
  assert.equal(tiptapDocToMarkdown(doc, md, false), md);

  const cloned = JSON.parse(JSON.stringify(doc));
  cloned.content.forEach((n) => { n.attrs.cleanHash = null; });
  const out = tiptapDocToMarkdown(cloned, md, true).trim();
  assert.equal(out, md);

  // 清除行高与对齐后归一为纯 Markdown
  cloned.content[0].attrs.textAlign = null;
  cloned.content[0].attrs.lineHeight = null;
  cloned.content[1].attrs.lineHeight = null;
  const normalized = tiptapDocToMarkdown(cloned, md, true).trim();
  assert.ok(normalized.startsWith('## 居中两倍行高标题'));
  assert.ok(normalized.includes('\n\n1.5倍行高 **加粗** 段落\n\n'));
});

test('图片增强属性（尺寸/旋转/对齐/样式/超链接）三态往返保真与还原纯 Markdown', () => {
  const md = [
    '[![链接图](https://cdn.example.com/a.webp)](https://example.com/docs)',
    '',
    '<img src="https://cdn.example.com/b.webp" alt="卡片图" width="420" class="cme-img-align-left cme-img-rot-90 cme-img-style-card">',
    '',
    '<a href="https://example.com/full" target="_blank" rel="noopener noreferrer"><img src="https://cdn.example.com/c.webp" alt="阴影图" class="cme-img-align-right cme-img-style-shadow cme-img-w-65"></a>',
  ].join('\n');

  const doc = markdownToTiptapDoc(md);
  const img1 = doc.content[0].content[0];
  const img2 = doc.content[1].content[0];
  const img3 = doc.content[2].content[0];

  assert.equal(img1.type, 'image');
  assert.equal(img1.attrs.href, 'https://example.com/docs');
  assert.equal(img2.attrs.width, '420');
  assert.equal(img2.attrs.align, 'left');
  assert.equal(img2.attrs.rotate, 90);
  assert.equal(img2.attrs.imgStyle, 'card');
  assert.equal(img3.attrs.href, 'https://example.com/full');
  assert.equal(img3.attrs.width, '65%');
  assert.equal(img3.attrs.align, 'right');
  assert.equal(img3.attrs.imgStyle, 'shadow');

  assert.equal(tiptapDocToMarkdown(doc, md, false), md);

  const cloned = JSON.parse(JSON.stringify(doc));
  cloned.content.forEach((n) => { n.attrs.cleanHash = null; });
  assert.equal(tiptapDocToMarkdown(cloned, md, true).trim(), md);

  // 清除全部增强属性后应还原为纯 Markdown 图片语法
  Object.assign(cloned.content[1].content[0].attrs, { width: null, align: null, rotate: 0, imgStyle: null, href: null });
  const resetOut = tiptapDocToMarkdown(cloned, md, true);
  assert.ok(resetOut.includes('![卡片图](https://cdn.example.com/b.webp)'));
});

test('正文字号（cme-fs-*）与颜色/加粗叠加三态往返保真，清除后回归纯文本', () => {
  const md = '默认字号 <span class="cme-fs-20">二十号字</span> 与 <span class="cme-fg-df2a3f"><span class="cme-fs-18">**红大粗**</span></span>';
  const doc = markdownToTiptapDoc(md);
  assert.equal(tiptapDocToMarkdown(doc, md, false), md);

  const paraContent = doc.content[0].content;
  const fs20 = paraContent.find((n) => n.text === '二十号字');
  assert.ok(fs20 && fs20.marks.some((m) => m.type === 'fontSize' && m.attrs.size === '20'));
  const combo = paraContent.find((n) => n.text === '红大粗');
  assert.ok(combo && combo.marks.some((m) => m.type === 'fontSize' && m.attrs.size === '18'));
  assert.ok(combo && combo.marks.some((m) => m.type === 'textColor' && m.attrs.color === 'df2a3f'));
  assert.ok(combo && combo.marks.some((m) => m.type === 'bold'));

  const cloned = JSON.parse(JSON.stringify(doc));
  cloned.content[0].attrs.cleanHash = null;
  const out = tiptapDocToMarkdown(cloned, md, true).trim();
  assert.ok(out.includes('<span class="cme-fs-20">二十号字</span>'));
  assert.ok(out.includes('cme-fs-18') && out.includes('cme-fg-df2a3f') && out.includes('**') && out.includes('红大粗'));
  const reparsed = markdownToTiptapDoc(out).content[0].content.find((n) => n.text === '红大粗');
  assert.ok(reparsed && reparsed.marks.some((m) => m.type === 'fontSize' && m.attrs.size === '18'));
  assert.ok(reparsed && reparsed.marks.some((m) => m.type === 'textColor' && m.attrs.color === 'df2a3f'));
  assert.ok(reparsed && reparsed.marks.some((m) => m.type === 'bold'));
});

test('富文本粘贴纯空白/NBSP 强调节点不输出裸 ** **，且将边界空白移出标记外（#238 回归）', () => {
  const dirtyDoc = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text: '\u00A0', marks: [{ type: 'bold' }] }],
      },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: '前缀' },
          { type: 'text', text: ' \u00A0 ', marks: [{ type: 'bold' }] },
          { type: 'text', text: '\u00A0核心结论\u00A0', marks: [{ type: 'bold' }] },
          { type: 'text', text: '  ', marks: [{ type: 'italic' }] },
          { type: 'text', text: '\u00A0删除\u00A0', marks: [{ type: 'strike' }] },
          { type: 'text', text: '\u00A0高亮\u00A0', marks: [{ type: 'highlight' }] },
        ],
      },
    ],
  };
  const out = tiptapDocToMarkdown(dirtyDoc, '', true);
  assert.ok(!out.includes('**\u00A0**'), '纯 NBSP 加粗不得序列化为 **\\u00A0**: ' + JSON.stringify(out));
  assert.ok(!out.includes('** **'), '纯空白加粗不得序列化为 ** **: ' + JSON.stringify(out));
  assert.ok(!out.includes('*  *'), '纯空白斜体不得序列化为 *  *: ' + JSON.stringify(out));
  assert.ok(out.includes('\u00A0**核心结论**\u00A0'), '边界 NBSP 应移出 ** 外侧: ' + JSON.stringify(out));
  assert.ok(out.includes('\u00A0~~删除~~\u00A0'), '边界 NBSP 应移出 ~~ 外侧: ' + JSON.stringify(out));
  assert.ok(out.includes('\u00A0==高亮==\u00A0'), '边界 NBSP 应移出 == 外侧: ' + JSON.stringify(out));

  // 存量 **\u00A0** 段落不应被误判为分割线，重序列化后应自愈清空
  const legacy = '上一段\n\n**\u00A0**\n\n**原文片段**';
  const parsed = markdownToTiptapDoc(legacy);
  assert.equal(parsed.content[1].type, 'paragraph', '**\\u00A0** 不应被误判为 horizontalRule');
  const cloned = JSON.parse(JSON.stringify(parsed));
  cloned.content[1].attrs.cleanHash = null;
  const healed = tiptapDocToMarkdown(cloned, legacy, true);
  assert.ok(!healed.includes('**\u00A0**'), '重序列化存量 **\\u00A0** 应自愈清空');
  assert.ok(healed.includes('**原文片段**'));
});

test('嵌套无序/有序/任务列表多级缩进往返解析与序列化不丢失层级（v1.0.17 回归）', () => {
  const nestedMd = [
    '- 通过过级，锻炼自己的学习力',
    '  - 学习力是学习其他能力的元能力',
    '  - 是一种思维、看待世界的方式',
    '- 进入名人堂，开启三级后四条路径',
    '- 打开更多可能性',
    '  - 全国共拆 - 从技能点到拆书课',
    '  - 运营 - 从零培养领导力',
    '  - 思维 - 深入学习思维模型的契机',
  ].join('\n');

  const doc = markdownToTiptapDoc(nestedMd);
  assert.equal(doc.content.length, 1);
  const topList = doc.content[0];
  assert.equal(topList.type, 'bulletList');
  assert.equal(topList.content.length, 3, '顶层应有 3 个列表项');
  assert.equal(topList.content[0].content.length, 2, '第 1 项应包含段落 + 子列表');
  assert.equal(topList.content[0].content[1].type, 'bulletList');
  assert.equal(topList.content[0].content[1].content.length, 2, '第 1 项子列表应有 2 项');
  assert.equal(topList.content[2].content[1].content.length, 3, '第 3 项子列表应有 3 项');

  // 移除 rawSlice 锚点强制走 serializeBlockNode 全量重序列化
  const cloned = JSON.parse(JSON.stringify(doc));
  cloned.content[0].attrs = {};
  const reserialized = tiptapDocToMarkdown(cloned, nestedMd, true).trim();
  assert.equal(reserialized, nestedMd, '重序列化后的嵌套列表缩进必须 100% 保持层级');
});

test('普通段落中单独输入的 - / * / + / 1. 转义防误判为列表，且往返还原原文（v1.0.17 回归）', () => {
  const doc = {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: '-' }] },
      { type: 'paragraph', content: [{ type: 'text', text: '- 普通文本' }] },
      { type: 'paragraph', content: [{ type: 'text', text: '1. 非列表文本' }] },
      { type: 'paragraph', content: [{ type: 'text', text: '正常加粗', marks: [{ type: 'bold' }] }] },
    ],
  };
  const md = tiptapDocToMarkdown(doc, '', true);
  assert.ok(md.includes('\\-'), '独立 - 应转义为 \\-: ' + JSON.stringify(md));
  assert.ok(md.includes('\\- 普通文本'));
  assert.ok(md.includes('1\\. 非列表文本'));
  assert.ok(md.includes('**正常加粗**'), '正常加粗不应被误转义');

  const reparsed = markdownToTiptapDoc(md);
  assert.equal(reparsed.content[0].type, 'paragraph');
  assert.equal(reparsed.content[0].content[0].text, '-');
  assert.equal(reparsed.content[1].type, 'paragraph');
  assert.equal(reparsed.content[1].content[0].text, '- 普通文本');
  assert.equal(reparsed.content[2].type, 'paragraph');
  assert.equal(reparsed.content[2].content[0].text, '1. 非列表文本');
});

test('段落间主动保留的额外空行三态往返保真，不影响标准单空行段落（v1.0.17 回归）', () => {
  // 标准单空行保持 2 个节点
  const normalDoc = markdownToTiptapDoc('第一段\n\n第二段');
  assert.equal(normalDoc.content.length, 2);

  // 编辑态插入 1 个空段落 -> 序列化为 \n\n\n -> 重新解析仍为 3 个节点
  const withBlank = {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: '第一段' }] },
      { type: 'paragraph', content: [] },
      { type: 'paragraph', content: [{ type: 'text', text: '第二段' }] },
    ],
  };
  const serialized = tiptapDocToMarkdown(withBlank, '', true);
  assert.equal(serialized, '第一段\n\n\n第二段');
  const reparsed = markdownToTiptapDoc(serialized);
  assert.equal(reparsed.content.length, 3);
  assert.equal(reparsed.content[1].type, 'paragraph');
  assert.deepEqual(reparsed.content[1].content, []);
  assert.equal(tiptapDocToMarkdown(reparsed, serialized, false), serialized);
  assert.equal(tiptapDocToMarkdown(reparsed, serialized, true), serialized);
});

test('兼容历史 Tailwind 色名（cme-fg-red-600 等）、粗斜体 *** 与表格单元格内 <p>/<br> 换行（v1.0.19 回归）', () => {
  const legacyColorMd = '重点：<span class="cme-fg-red-600">（澄清）</span>与***粗斜体强调***';
  const doc = markdownToTiptapDoc(legacyColorMd);
  const para = doc.content[0];
  assert.equal(para.type, 'paragraph');
  const fullText = para.content.map((n) => n.text || '').join('');
  assert.ok(!fullText.includes('<span'), '历史色名不得退化为裸 HTML 代码: ' + fullText);
  assert.ok(!fullText.includes('***'), '粗斜体不得退化为裸星号: ' + fullText);
  const coloredNode = para.content.find((n) => n.text === '（澄清）');
  assert.ok(coloredNode && coloredNode.marks.some((m) => m.type === 'textColor' && m.attrs.color === 'df2a3f'));
  const biNode = para.content.find((n) => n.text === '粗斜体强调');
  assert.ok(biNode && biNode.marks.some((m) => m.type === 'bold') && biNode.marks.some((m) => m.type === 'italic'));

  // 强制重序列化输出规范 6 位 Hex 色板
  const cloned = JSON.parse(JSON.stringify(doc));
  cloned.content[0].attrs = {};
  const reMd = tiptapDocToMarkdown(cloned, legacyColorMd, true);
  assert.ok(reMd.includes('<span class="cme-fg-df2a3f">（澄清）</span>'), '应规范化为 Hex 色板: ' + reMd);

  // 表格单元格含误入的 <p class="cme-align-center"> 与 <br> 时，应无裸标签并往返保持合法单行 GFM 表格
  const dirtyTableMd = '| <p class="cme-align-center">《掌控习惯》</p><br>第一行<br>第二行 |\n| --- |\n| 单元格A<br>换行B |';
  const tblDoc = markdownToTiptapDoc(dirtyTableMd);
  const tbl = tblDoc.content[0];
  assert.equal(tbl.type, 'table');
  const headerPara = tbl.content[0].content[0].content[0].content;
  const headerText = headerPara.map((n) => (n.type === 'hardBreak' ? '\n' : (n.text || ''))).join('');
  assert.ok(!headerText.includes('<p'), '表格单元格不得裸露 <p> 标签: ' + headerText);
  assert.ok(!headerText.includes('<br'), '表格单元格不得裸露 <br> 标签: ' + headerText);
  assert.equal(headerText, '《掌控习惯》\n第一行\n第二行');

  const tblCloned = JSON.parse(JSON.stringify(tblDoc));
  tblCloned.content[0].attrs = {};
  const reTblMd = tiptapDocToMarkdown(tblCloned, dirtyTableMd, true);
  assert.equal(reTblMd.split('\n').length, 3, '重序列化后的 GFM 表格必须保持单行每条记录: ' + reTblMd);
  assert.ok(reTblMd.includes('《掌控习惯》<br>第一行<br>第二行'), '单元格换行应以 <br> 保真: ' + reTblMd);
  assert.ok(reTblMd.includes('单元格A<br>换行B'));

  // 紧邻斜体后接加粗（*斜体***加粗**）与加粗后接斜体（**加粗***斜体*）均无裸星号（v1.0.20 回归）
  const adjDoc = markdownToTiptapDoc('*斜体***加粗**与**后粗***后斜*');
  const adjNodes = adjDoc.content[0].content;
  const adjText = adjNodes.map((n) => n.text || '').join('');
  assert.equal(adjText, '斜体加粗与后粗后斜', '相邻斜体与加粗不得残留裸星号: ' + adjText);
  assert.ok(adjNodes.find((n) => n.text === '斜体')?.marks.some((m) => m.type === 'italic'));
  assert.ok(adjNodes.find((n) => n.text === '加粗')?.marks.some((m) => m.type === 'bold'));
  assert.ok(adjNodes.find((n) => n.text === '后粗')?.marks.some((m) => m.type === 'bold'));
  assert.ok(adjNodes.find((n) => n.text === '后斜')?.marks.some((m) => m.type === 'italic'));
});

test('v1.0.21 干净合并单元格 HTML <table> 解析为原生可编辑 table 节点，非法/嵌套表格安全退回 rawMarkdownBlock', () => {
  const htmlTable = [
    '<table>',
    '<tbody>',
    '<tr><th colspan="2">场景标题<br><strong>副标题</strong></th></tr>',
    '<tr><td>角色扮演</td><td>张总 &amp; 小A：a &lt; b</td></tr>',
    '</tbody>',
    '</table>',
  ].join('\n');

  const doc = markdownToTiptapDoc(htmlTable);
  assert.equal(doc.content[0].type, 'table', '干净合并单元格 HTML 表格应解析为原生 Tiptap table');
  const r0c0 = doc.content[0].content[0].content[0];
  assert.equal(r0c0.type, 'tableHeader');
  assert.equal(r0c0.attrs.colspan, 2);
  const r1c1Text = doc.content[0].content[1].content[1].content[0].content.map((n) => n.text || '').join('');
  assert.equal(r1c1Text, '张总 & 小A：a < b', '单元格内 HTML 实体应正确解码');

  // 未触碰时保持逐字节无损往返
  assert.equal(tiptapDocToMarkdown(doc, htmlTable, false), htmlTable);
  assert.equal(tiptapDocToMarkdown(doc, htmlTable, true), htmlTable);

  // 编辑单元格后可正常重序列化并保留 colspan，且内部加粗输出合法 <strong> 而非裸 **
  const edited = JSON.parse(JSON.stringify(doc));
  edited.content[0].content[1].content[1].content[0].content = [
    { type: 'text', text: '已修改对话', marks: [{ type: 'bold' }] },
    { type: 'text', text: ' <1分钟' },
  ];
  const reMd = tiptapDocToMarkdown(edited, htmlTable, true);
  assert.ok(reMd.includes('<th colspan="2">场景标题<br><strong>副标题</strong></th>'), '重序列化应保留 colspan 与 <strong>: ' + reMd);
  assert.ok(reMd.includes('<td><strong>已修改对话</strong> &lt;1分钟</td>'), '编辑后的单元格加粗与转义应输出规范 HTML: ' + reMd);
  assert.ok(!reMd.includes('**'), 'HTML 合并表格内不得残留裸 ** 导致阅读态无法解析: ' + reMd);

  // 嵌套表格、带内联 style、或列数参差不齐的异常表格应安全退回 rawMarkdownBlock
  const nestedTbl = '<table><tr><td><table><tr><td>内嵌</td></tr></table></td></tr></table>';
  assert.equal(markdownToTiptapDoc(nestedTbl).content[0].type, 'rawMarkdownBlock');
  const styledTbl = '<table><tr><td style="color:red">带样式</td></tr></table>';
  assert.equal(markdownToTiptapDoc(styledTbl).content[0].type, 'rawMarkdownBlock');
  const raggedTbl = '<table><tr><td>A</td><td>B</td></tr><tr><td>只有一格</td></tr></table>';
  assert.equal(markdownToTiptapDoc(raggedTbl).content[0].type, 'rawMarkdownBlock');

  // v1.0.22 回归：合并表内含字号、超链接、嵌套强强调/代码/色签/跨<br>加粗，重序列化与二次解析均不崩溃且零裸标签
  const complexInlineDoc = {
    type: 'doc',
    content: [{
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [{
            type: 'tableHeader',
            attrs: { colspan: 2 },
            content: [{
              type: 'paragraph',
              content: [
                { type: 'text', text: '大字号链接', marks: [{ type: 'bold' }, { type: 'fontSize', attrs: { size: '18' } }, { type: 'link', attrs: { href: 'https://example.com/a?x=1&y=2' } }] },
                { type: 'hardBreak' },
                { type: 'text', text: '粗斜色签', marks: [{ type: 'bold' }, { type: 'italic' }, { type: 'textColor', attrs: { color: 'df2a3f' } }] },
              ],
            }],
          }],
        },
        {
          type: 'tableRow',
          content: [
            {
              type: 'tableCell',
              content: [{
                type: 'paragraph',
                content: [{ type: 'text', text: 'code*bold', marks: [{ type: 'code' }, { type: 'bold' }] }],
              }],
            },
            {
              type: 'tableCell',
              content: [{
                type: 'paragraph',
                content: [{ type: 'text', text: '普通' }],
              }],
            },
          ],
        },
      ],
    }],
  };
  const serialized = tiptapDocToMarkdown(complexInlineDoc, '', true);
  assert.ok(serialized.includes('cme-fs-18'), '应正确序列化字号类而不抛异常: ' + serialized);
  assert.ok(serialized.includes('<a href="https://example.com/a?x=1&amp;y=2">'), '应安全转义并保留链接: ' + serialized);
  // 含跨 <br> 的 <strong> 与嵌套标签二次解析验证
  const reparsed = markdownToTiptapDoc(
    serialized.replace('<strong>普通</strong>', '普通').replace('<td>普通</td>', '<td><strong>第一行<br>第二行</strong></td>')
  );
  assert.equal(reparsed.content[0].type, 'table');
  const hNodes = reparsed.content[0].content[0].content[0].content[0].content;
  const linkNode = hNodes.find((n) => n.text === '大字号链接');
  assert.ok(linkNode && linkNode.marks.some((m) => m.type === 'fontSize' && m.attrs.size === '18'));
  assert.ok(linkNode && linkNode.marks.some((m) => m.type === 'link' && m.attrs.href === 'https://example.com/a?x=1&y=2'));
  assert.ok(linkNode && linkNode.marks.some((m) => m.type === 'bold'));
  const biColorNode = hNodes.find((n) => n.text === '粗斜色签');
  assert.ok(biColorNode && biColorNode.marks.some((m) => m.type === 'bold') && biColorNode.marks.some((m) => m.type === 'italic') && biColorNode.marks.some((m) => m.type === 'textColor'));
  const codeCellNode = reparsed.content[0].content[1].content[0].content[0].content[0];
  assert.equal(codeCellNode.text, 'code*bold');
  assert.ok(codeCellNode.marks.some((m) => m.type === 'code') && codeCellNode.marks.some((m) => m.type === 'bold'));
  const multiLineBoldNodes = reparsed.content[0].content[1].content[1].content[0].content;
  assert.equal(multiLineBoldNodes.length, 3);
  assert.equal(multiLineBoldNodes[0].text, '第一行');
  assert.ok(multiLineBoldNodes[0].marks.some((m) => m.type === 'bold'));
  assert.equal(multiLineBoldNodes[1].type, 'hardBreak');
  assert.equal(multiLineBoldNodes[2].text, '第二行');
  assert.ok(multiLineBoldNodes[2].marks.some((m) => m.type === 'bold'));
});
