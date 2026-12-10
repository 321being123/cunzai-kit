// 浏览器 IIFE 轻量 KaTeX MathML 单文件入口（零字体、零内联 style）
import { renderMathML, CunzaiKatex } from '../katex/index.js';

if (typeof window !== 'undefined') {
  window.CunzaiKatex = CunzaiKatex;
  window.SiteKatex = CunzaiKatex;
}

export { renderMathML, CunzaiKatex };
