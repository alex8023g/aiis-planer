'use client';

import { Pencil, X } from 'lucide-react';
import { useState } from 'react';

import { SpecificationTotalsTable } from '@/components/SpecificationTotalsTable';
import { Button } from '@/components/ui/button';
import type { SpecificationTotal } from '@/lib/specification';

/// Сводная таблица закупки. Кнопка «Редактировать» включает выбор строк,
/// можно отметить одну или несколько кликом по строке, без чекбоксов.
/// Shift+клик отмечает все строки между предыдущей выбранной и текущей.
export function SummaryTable({ totals }: { totals: SpecificationTotal[] }) {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelectedKeys] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);

  function toggleSelecting() {
    setSelecting((value) => !value);
    setSelectedKeys(new Set());
    setAnchor(null);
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
    <SpecificationTotalsTable
      title='Сводная таблица'
      totals={totals}
      rowSelection={{
        selecting,
        hideCheckboxes: true,
        selected,
        setSelected,
        anchor,
        setAnchor,
      }}
      actions={
        <div className='flex items-center gap-2'>
          {selecting && (
            <span className='text-sm text-neutral-500'>
              Выбрано: {selected.size}
            </span>
          )}
          <Button
            variant={selecting ? 'secondary' : 'outline'}
            size='sm'
            onClick={toggleSelecting}
          >
            {selecting ? <X /> : <Pencil />}
            {selecting ? 'Отмена' : 'Редактировать'}
          </Button>
        </div>
      }
    />
  );
}
