'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Check, Pencil } from 'lucide-react';

import { AssignSupplierDialog } from './AssignSupplierDialog';

/// Строка сводки для показа: без поставки, поэтому поставщика и статуса нет.
export type SummaryDisplayRow = {
  key: string;
  kind: string;
  model: string | null;
  quantity: number | null;
  unit: string;
  category: string | null;
  itemIds: string[];
};

/// Сводка по всем проектам: позиции, которым ещё не назначен поставщик.
/// «Редактировать» включает режим, где слева у каждой строки появляется
/// чекбокс: можно выбрать одну или несколько строк и добавить им поставщика —
/// они уйдут в таблицу поставок.
export function PurchaseSummaryTable({
  rows,
  suppliers,
  canEdit,
}: {
  rows: SummaryDisplayRow[];
  suppliers: string[];
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const selectedRows = rows.filter((row) => selected.has(row.key));
  const selectedCount = selectedRows.length;
  const canAssignSupplier = canEdit && selectedCount > 0;

  function toggleEditing() {
    setEditing((value) => !value);
    setSelected(new Set());
  }

  function select(keys: string[], checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);

      for (const key of keys) {
        if (checked) next.add(key);
        else next.delete(key);
      }

      return next;
    });
  }

  return (
    <section className='overflow-x-auto rounded border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900'>
      <div className='mb-2 flex items-center justify-between gap-2'>
        <h2 className='text-sm font-semibold'>Сводка по всем проектам</h2>
        <div className='flex items-center gap-2'>
          {editing && (
            <span className='text-sm text-neutral-500'>
              Выбрано: {selectedCount}
            </span>
          )}
          {editing && canAssignSupplier && (
            <AssignSupplierDialog
              itemIds={selectedRows.flatMap((row) => row.itemIds)}
              suppliers={suppliers}
              onAssigned={() => setSelected(new Set())}
            />
          )}
          <Button
            type='button'
            variant={editing ? 'default' : 'outline'}
            size='sm'
            aria-pressed={editing}
            onClick={toggleEditing}
          >
            {editing ? <Check /> : <Pencil />}
            {editing ? 'Готово' : 'Редактировать'}
          </Button>
        </div>
      </div>
      <table className='w-full border-collapse text-sm'>
        <thead className='bg-neutral-100 dark:bg-neutral-800'>
          <tr>
            {editing && (
              <th className='w-px px-2 py-1'>
                <Checkbox
                  aria-label='Выбрать все'
                  checked={selectedCount === rows.length}
                  indeterminate={
                    selectedCount > 0 && selectedCount < rows.length
                  }
                  onCheckedChange={(checked) =>
                    select(
                      rows.map((row) => row.key),
                      checked,
                    )
                  }
                />
              </th>
            )}
            <th className='w-px px-2 py-1 text-center font-medium whitespace-nowrap'>
              №
            </th>
            <th className='px-2 py-1 text-left font-medium'>Наименование</th>
            <th className='px-2 py-1 text-left font-medium'>
              Марка / характеристика
            </th>
            <th className='w-28 px-2 py-1 text-center font-medium'>Кол-во</th>
            <th className='w-24 px-2 py-1 text-center font-medium'>Ед. изм.</th>
            <th className='px-2 py-1 text-left font-medium'>Категория</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={row.key}
              className={`border-t border-neutral-200 dark:border-neutral-800 ${
                editing ? 'cursor-pointer select-none' : ''
              } ${selected.has(row.key) ? 'bg-blue-50 dark:bg-blue-950/30' : ''}`}
              onClick={
                editing
                  ? () => select([row.key], !selected.has(row.key))
                  : undefined
              }
            >
              {editing && (
                /* Клик по самому чекбоксу не должен ещё раз переключить строку. */
                <td className='px-2 py-1' onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    aria-label={`Выбрать строку ${index + 1}`}
                    checked={selected.has(row.key)}
                    onCheckedChange={(checked) => select([row.key], checked)}
                  />
                </td>
              )}
              <td className='px-2 py-1 text-center'>{index + 1}</td>
              <td className='px-2 py-1'>{row.kind}</td>
              <td className='px-2 py-1'>{row.model ?? '—'}</td>
              <td className='px-2 py-1 text-center'>{row.quantity ?? '—'}</td>
              <td className='px-2 py-1 text-center'>{row.unit}</td>
              <td className='px-2 py-1'>{row.category ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
