// 同源轻量公式渲染模块（仅输出语义化 MathML，零内联 style 属性、零字体文件依赖、100% 符合 style-src-attr 'none'）
import katex from 'katex';

export function renderMathML(tex, displayMode = false) {
  try {
    return katex.renderToString(String(tex || ''), {
      output: 'mathml',
      displayMode: !!displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return '';
  }
}

export const CunzaiKatex = { renderMathML };
export default CunzaiKatex;
