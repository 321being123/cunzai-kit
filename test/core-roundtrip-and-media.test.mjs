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
