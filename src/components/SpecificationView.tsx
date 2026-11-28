'use client';

import { useState, type ReactNode } from 'react';

import { SpecificationTotalsTable } from '@/components/SpecificationTotalsTable';
import type { SpecificationTotal } from '@/lib/specification';

/// Общие позиции и итоговая спецификация. Выбор строк для закупки — только в
/// итоге: кнопка в его шапке открывает у каждой строки чекбокс слева.
/// Блоки отдаются фрагментом, чтобы остаться прямыми детьми <main> страницы.
export function SpecificationView({
  totals,
  children,
}: {
  totals: SpecificationTotal[];
  /// Общие позиции проекта: серверная страница вставляет их перед итогом.
  children: ReactNode;
}) {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelectedKeys] = useState<Set<string>>(new Set());
  function toggleSelecting() {
    setSelecting((value) => !value);
    setSelectedKeys(new Set());
  }

  function setSelected(keys: string[], checked: boolean) {
    setSelectedKeys((current) => {
      const next = new Set(current);

      for (const key of keys) {
        if (checked) next.add(key);
        else next.delete(key);
      }

      return next;
    });
  }

  return (
    <>
      {children}
      <SpecificationTotalsTable
        totals={totals}
        selection={{ selecting, toggleSelecting, selected, setSelected }}
      />
    </>
  );
}
