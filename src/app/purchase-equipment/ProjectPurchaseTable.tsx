'use client';

import { useState } from 'react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Check, Pencil } from 'lucide-react';

import { RemoveFromPurchaseDialog } from './RemoveFromPurchaseDialog';

export type ProjectPurchaseRow = {
  id: string;
  kind: string;
  model: string | null;
  quantity: number | null;
  unit: string;
  category: string | null;
  note: string | null;
};

/// Таблица закупки одного проекта. «Редактировать» включает режим, где слева
/// у каждой строки появляется чекбокс и строки можно выбирать кликом.
export function ProjectPurchaseTable({
  projectId,
  projectName,
  rows,
  canEdit,
}: {
  projectId: string;
  projectName: string;
  rows: ProjectPurchaseRow[];
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const selectedCount = rows.filter((row) => selected.has(row.id)).length;

  function toggleEditing() {
    setEditing((value) => !value);
    setSelected(new Set());
  }

  function select(ids: string[], checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);

      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }

      return next;
    });
  }

  return (
    <section className='overflow-x-auto rounded border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900'>
      <div className='mb-2 flex items-center justify-between gap-2'>
        <h2 className='text-sm font-semibold'>
          <Link
            href={`/projects/${projectId}/specification`}
            className='hover:underline'
          >
            {projectName}
          </Link>
        </h2>
        <div className='flex items-center gap-2'>
          {editing && (
            <span className='text-sm text-neutral-500'>
              Выбрано: {selectedCount}
            </span>
          )}
          {editing && canEdit && selectedCount > 0 && (
            <RemoveFromPurchaseDialog
              itemIds={rows
                .filter((row) => selected.has(row.id))
                .map((row) => row.id)}
              onRemoved={() => setSelected(new Set())}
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
                      rows.map((row) => row.id),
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
            <th className='px-2 py-1 text-left font-medium'>Примечание</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={row.id}
              className={`border-t border-neutral-200 dark:border-neutral-800 ${
                editing ? 'cursor-pointer select-none' : ''
              } ${selected.has(row.id) ? 'bg-blue-50 dark:bg-blue-950/30' : ''}`}
              onClick={
                editing
                  ? () => select([row.id], !selected.has(row.id))
                  : undefined
              }
            >
              {editing && (
                /* Клик по самому чекбоксу не должен ещё раз переключить строку. */
                <td className='px-2 py-1' onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    aria-label={`Выбрать строку ${index + 1}`}
                    checked={selected.has(row.id)}
                    onCheckedChange={(checked) => select([row.id], checked)}
                  />
                </td>
              )}
              <td className='px-2 py-1 text-center'>{index + 1}</td>
              <td className='px-2 py-1'>{row.kind}</td>
              <td className='px-2 py-1'>{row.model ?? '—'}</td>
              <td className='px-2 py-1 text-center'>{row.quantity ?? '—'}</td>
              <td className='px-2 py-1 text-center'>{row.unit}</td>
              <td className='px-2 py-1'>{row.category ?? '—'}</td>
              <td className='px-2 py-1'>{row.note ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
