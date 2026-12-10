import React, { useEffect } from 'react';
import {
  installGlobalAntdTableAutoWidth,
  type AntdTableAutoWidthOptions,
} from './antd';

export interface AutoWidthTableObserverProps {
  options?: AntdTableAutoWidthOptions;
}

/**
 * 零 antd 运行时依赖的 React 全局表格自适应列宽观测组件
 * 挂载在根组件一次即可覆盖全站所有 Ant Design <Table>。
 */
export const AutoWidthTableObserver: React.FC<AutoWidthTableObserverProps> = ({ options }) => {
  useEffect(() => {
    return installGlobalAntdTableAutoWidth(document, options);
  }, [options]);
  return null;
};
