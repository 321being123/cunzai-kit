// 统一字体颜色与高亮底色调色板定义（单一事实源，零 DOM 依赖，严格 CSP 零内联 style）

export const DEFAULT_TEXT_COLOR_ID = 'df2a3f';
export const DEFAULT_HIGHLIGHT_COLOR_ID = 'fadb14';

// 第 1 行：10 级灰阶（黑 -> 白）
export const GRAY_COLOR_SWATCHES = [
  { id: '000000', hex: '#000000', label: '纯黑', light: false },
  { id: '262626', hex: '#262626', label: '深炭黑', light: false },
  { id: '595959', hex: '#595959', label: '深灰', light: false },
  { id: '8c8c8c', hex: '#8c8c8c', label: '中灰', light: false },
  { id: 'bfbfbf', hex: '#bfbfbf', label: '浅灰', light: true },
  { id: 'd9d9d9', hex: '#d9d9d9', label: '银灰', light: true },
  { id: 'e9e9e9', hex: '#e9e9e9', label: '雾灰', light: true },
  { id: 'f5f5f5', hex: '#f5f5f5', label: '极浅灰', light: true, border: true },
  { id: 'fafafa', hex: '#fafafa', label: '雪灰', light: true, border: true },
  { id: 'ffffff', hex: '#ffffff', label: '纯白', light: true, border: true },
];

// 第 2~7 行：10 列 × 6 行标准色系（红 / 橙 / 琥珀 / 黄 / 绿 / 青 / 蓝 / 靛 / 紫 / 品红）
export const STANDARD_COLOR_ROWS = [
  // 行 1：鲜艳主色
  [
    { id: 'df2a3f', hex: '#df2a3f', label: '朱红', light: false },
    { id: 'ed740c', hex: '#ed740c', label: '亮橙', light: false },
    { id: 'ecaa04', hex: '#ecaa04', label: '琥珀金', light: false },
    { id: 'fadb14', hex: '#fadb14', label: '柠檬黄', light: true },
    { id: '74b602', hex: '#74b602', label: '鲜绿', light: false },
    { id: '13c2c2', hex: '#13c2c2', label: '青碧', light: false },
    { id: '117cee', hex: '#117cee', label: '晴空蓝', light: false },
    { id: '2f54eb', hex: '#2f54eb', label: '宝蓝', light: false },
    { id: '722ed1', hex: '#722ed1', label: '亮紫', light: false },
    { id: 'd82b78', hex: '#d82b78', label: '玫红', light: false },
  ],
  // 行 2：极浅柔和（高亮底色推荐）
  [
    { id: 'fbe4e7', hex: '#fbe4e7', label: '浅樱粉', light: true },
    { id: 'fde6d3', hex: '#fde6d3', label: '浅杏橙', light: true },
    { id: 'fbf0d2', hex: '#fbf0d2', label: '浅米黄', light: true },
    { id: 'fef9d6', hex: '#fef9d6', label: '浅柠黄', light: true },
    { id: 'e6f4d4', hex: '#e6f4d4', label: '浅嫩绿', light: true },
    { id: 'd6f5f5', hex: '#d6f5f5', label: '浅薄荷', light: true },
    { id: 'd9ecff', hex: '#d9ecff', label: '浅天蓝', light: true },
    { id: 'dce4fc', hex: '#dce4fc', label: '浅靛蓝', light: true },
    { id: 'eae0fb', hex: '#eae0fb', label: '浅丁香', light: true },
    { id: 'fbdce9', hex: '#fbdce9', label: '浅蔷薇', light: true },
  ],
  // 行 3：柔和浅色
  [
    { id: 'f1a2ab', hex: '#f1a2ab', label: '柔珊瑚', light: true },
    { id: 'f7bc87', hex: '#f7bc87', label: '柔橘橙', light: true },
    { id: 'f5d47a', hex: '#f5d47a', label: '柔鹅黄', light: true },
    { id: 'fceb6d', hex: '#fceb6d', label: '柔明黄', light: true },
    { id: 'bce37d', hex: '#bce37d', label: '柔草绿', light: true },
    { id: '87e0e0', hex: '#87e0e0', label: '柔水青', light: true },
    { id: '89c2fa', hex: '#89c2fa', label: '柔蔚蓝', light: true },
    { id: '94aaf7', hex: '#94aaf7', label: '柔矢车菊', light: true },
    { id: 'be96f0', hex: '#be96f0', label: '柔紫罗兰', light: true },
    { id: 'f093be', hex: '#f093be', label: '柔桃粉', light: true },
  ],
  // 行 4：中明度色
  [
    { id: 'e65c6c', hex: '#e65c6c', label: '榴红', light: false },
    { id: 'f1923d', hex: '#f1923d', label: '暖橙', light: false },
    { id: 'f0bc2e', hex: '#f0bc2e', label: '向日葵', light: true },
    { id: 'e8c800', hex: '#e8c800', label: '明姜黄', light: true },
    { id: '88cc16', hex: '#88cc16', label: '青柠绿', light: false },
    { id: '0fb0b0', hex: '#0fb0b0', label: '翡翠青', light: false },
    { id: '3b93f2', hex: '#3b93f2', label: '湖蓝', light: false },
    { id: '5472ee', hex: '#5472ee', label: '钴蓝', light: false },
    { id: '8b4fe0', hex: '#8b4fe0', label: '薰衣紫', light: false },
    { id: 'e34b90', hex: '#e34b90', label: '洋红', light: false },
  ],
  // 行 5：深沉色
  [
    { id: 'a81b2c', hex: '#a81b2c', label: '绛红', light: false },
    { id: 'b85606', hex: '#b85606', label: '焦糖橙', light: false },
    { id: 'b88300', hex: '#b88300', label: '古铜金', light: false },
    { id: '9e8800', hex: '#9e8800', label: '橄榄黄', light: false },
    { id: '508200', hex: '#508200', label: '森绿', light: false },
    { id: '0a7a7a', hex: '#0a7a7a', label: '深黛青', light: false },
    { id: '0b5bb5', hex: '#0b5bb5', label: '深海蓝', light: false },
    { id: '1f3bb3', hex: '#1f3bb3', label: '群青', light: false },
    { id: '4f1b99', hex: '#4f1b99', label: '深绛紫', light: false },
    { id: 'a31c58', hex: '#a31c58', label: '酒红', light: false },
  ],
  // 行 6：极深暗色
  [
    { id: '6e0f1a', hex: '#6e0f1a', label: '暗栗红', light: false },
    { id: '753502', hex: '#753502', label: '深棕', light: false },
    { id: '704f00', hex: '#704f00', label: '暗褐', light: false },
    { id: '615300', hex: '#615300', label: '深苔黄', light: false },
    { id: '2e4d00', hex: '#2e4d00', label: '墨绿', light: false },
    { id: '064d4d', hex: '#064d4d', label: '玄青', light: false },
    { id: '073873', hex: '#073873', label: '藏蓝', light: false },
    { id: '132470', hex: '#132470', label: '夜蓝', light: false },
    { id: '300e63', hex: '#300e63', label: '暗紫', light: false },
    { id: '660d36', hex: '#660d36', label: '暗梅红', light: false },
  ],
];

// 4 种渐变色（与截图一致：青蓝 / 蓝紫 / 橙粉 / 黄橙）
export const GRADIENT_COLOR_SWATCHES = [
  {
    id: 'grad-ocean',
    label: '青蓝渐变',
    gradient: 'linear-gradient(135deg, #06b6d4 0%, #2563eb 100%)',
    bgGradient: 'linear-gradient(135deg, rgba(6, 182, 212, 0.24) 0%, rgba(37, 99, 235, 0.24) 100%)',
    light: false,
  },
  {
    id: 'grad-violet',
    label: '蓝紫渐变',
    gradient: 'linear-gradient(135deg, #3b82f6 0%, #9333ea 100%)',
    bgGradient: 'linear-gradient(135deg, rgba(59, 130, 246, 0.24) 0%, rgba(147, 51, 234, 0.24) 100%)',
    light: false,
  },
  {
    id: 'grad-sunset',
    label: '橙粉渐变',
    gradient: 'linear-gradient(135deg, #f97316 0%, #ec4899 100%)',
    bgGradient: 'linear-gradient(135deg, rgba(249, 115, 22, 0.24) 0%, rgba(236, 72, 153, 0.24) 100%)',
    light: false,
  },
  {
    id: 'grad-amber',
    label: '黄橙渐变',
    gradient: 'linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)',
    bgGradient: 'linear-gradient(135deg, rgba(245, 158, 11, 0.26) 0%, rgba(234, 88, 12, 0.24) 100%)',
    light: false,
  },
];

export const ALL_COLOR_SWATCHES = [
  ...GRAY_COLOR_SWATCHES,
  ...STANDARD_COLOR_ROWS.flat(),
  ...GRADIENT_COLOR_SWATCHES,
];

const COLOR_MAP = Object.create(null);
for (const item of ALL_COLOR_SWATCHES) {
  COLOR_MAP[item.id] = item;
}

// 兼容历史 Tailwind 色名与基础英文色名别名（避免旧版/转换草稿中 <span class="cme-fg-red-600"> 退化为纯文本代码）
const LEGACY_COLOR_ALIASES = {
  'gray-900': '262626',
  'gray-600': '595959',
  'gray-400': '8c8c8c',
  'red-600': 'df2a3f',
  'red-700': 'a81b2c',
  'orange-600': 'ed740c',
  'amber-600': 'ecaa04',
  'green-600': '74b602',
  'teal-600': '13c2c2',
  'blue-600': '117cee',
  'indigo-600': '2f54eb',
  'purple-600': '722ed1',
  'pink-600': 'd82b78',
  red: 'df2a3f',
  darkred: 'a81b2c',
  orange: 'ed740c',
  green: '74b602',
  blue: '117cee',
  purple: '722ed1',
  gray: '595959',
  grey: '595959',
};

export function getColorSwatch(colorId) {
  if (!colorId) return null;
  const key = String(colorId).trim().toLowerCase().replace(/^#/, '');
  const resolved = COLOR_MAP[key] ? key : LEGACY_COLOR_ALIASES[key];
  return resolved ? (COLOR_MAP[resolved] || null) : null;
}

export function normalizeColorId(colorId) {
  const sw = getColorSwatch(colorId);
  return sw ? sw.id : null;
}

export function isValidColorId(colorId) {
  return !!getColorSwatch(colorId);
}

// 生成静态 CSS 工具类（供 scripts/build.mjs 注入 reader.css / editor.css，彻底零内联 style 属性）
export function buildColorUtilityCss(target = 'reader') {
  const lines = [];
  if (target === 'reader') {
    lines.push('\n/* cunzaimarkdown 预设字体颜色与高亮底色（零内联 style，严格 CSP 合规） */');
    for (const item of ALL_COLOR_SWATCHES) {
      if (item.gradient) {
        lines.push(`.cme-fg-${item.id}{background-image:${item.gradient};-webkit-background-clip:text;background-clip:text;color:transparent;}`);
        lines.push(`.cme-bg-${item.id}{background-image:${item.bgGradient};background-color:transparent;border-radius:3px;padding:1px 4px;}`);
      } else {
        lines.push(`.cme-fg-${item.id}{color:${item.hex};}`);
        lines.push(`.cme-bg-${item.id}{background-color:${item.hex};border-radius:3px;padding:1px 4px;}`);
      }
    }
  } else if (target === 'editor') {
    lines.push('\n/* cunzaimarkdown 调色板色块与指示条背景类（零内联 style） */');
    for (const item of ALL_COLOR_SWATCHES) {
      if (item.gradient) {
        lines.push(`.cme-sw-${item.id}{background-image:${item.gradient};}`);
      } else {
        lines.push(`.cme-sw-${item.id}{background-color:${item.hex};}`);
      }
    }
  }
  return lines.join('\n') + '\n';
}

export const MdColors = {
  DEFAULT_TEXT_COLOR_ID,
  DEFAULT_HIGHLIGHT_COLOR_ID,
  GRAY_COLOR_SWATCHES,
  STANDARD_COLOR_ROWS,
  GRADIENT_COLOR_SWATCHES,
  ALL_COLOR_SWATCHES,
  getColorSwatch,
  normalizeColorId,
  isValidColorId,
  buildColorUtilityCss,
};

export default MdColors;
