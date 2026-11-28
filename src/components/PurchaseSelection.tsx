'use client';

import { createContext, useContext } from 'react';

/// Выбор строк для закупки на странице спецификации. Ключ строки — любая
/// строка, уникальная среди всех таблиц страницы. Вне страницы спецификации
/// контекста нет: таблица тогда выбор не показывает.
export type PurchaseSelection = {
  selecting: boolean;
  isSelected: (key: string) => boolean;
  /// Отметить или снять сразу все перечисленные строки.
  setSelected: (keys: string[], checked: boolean) => void;
};

export const PurchaseSelectionContext = createContext<PurchaseSelection | null>(
  null,
);

export function usePurchaseSelection() {
  return useContext(PurchaseSelectionContext);
}
