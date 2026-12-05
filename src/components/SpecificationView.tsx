'use client';

import { useState, useTransition, type ReactNode } from 'react';

import { addToPurchase } from '@/app/purchase-equipment/actions';
import {
  SpecificationTotalsTable,
  totalKey,
} from '@/components/SpecificationTotalsTable';
import type { SpecificationTotal } from '@/lib/specification';

/// Итоговая спецификация, за ней общие позиции и группы. Выбор строк для закупки — только в
/// итоге: кнопка в его шапке открывает у каждой строки чекбокс слева.
/// Блоки отдаются фрагментом, чтобы остаться прямыми детьми <main> страницы.
export function SpecificationView({
  projectId,
  totals,
  children,
}: {
  projectId: string;
  totals: SpecificationTotal[];
  /// Общие позиции проекта и спецификации групп: серверная страница
  /// вставляет их после итога.
  children: ReactNode;
}) {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelectedKeys] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();

  function toggleSelecting() {
    setSelecting((value) => !value);
    setSelectedKeys(new Set());
    setAnchor(null);
    setMessage(null);
  }

  function add() {
    const picks = totals
      .filter((total) => selected.has(totalKey(total)))
      .map(({ kind, model }) => ({ kind, model }));

    startTransition(async () => {
      const result = await addToPurchase(projectId, picks);

      if (!result.ok) {
        setMessage({ ok: false, text: result.error });
        return;
      }

      setSelecting(false);
      setSelectedKeys(new Set());
      setMessage({
        ok: true,
        text:
          result.skipped > 0
            ? `Добавлено в закупку: ${result.added}, уже были: ${result.skipped}`
            : `Добавлено в закупку: ${result.added}`,
      });
    });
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
      <SpecificationTotalsTable
        totals={totals}
        selection={{
          selecting,
          toggleSelecting,
          selected,
          setSelected,
          anchor,
          setAnchor,
          add,
          isPending,
          message,
        }}
      />
      {children}
    </>
  );
}
