'use client';

import { useMemo, useState } from 'react';

import { ColumnFilter } from '@/components/ColumnFilter';

export type WarehouseRow = {
  id: string;
  sourceNo: number;
  name: string;
  model: string | null;
  fullName: string;
  category: string;
  quantityRaw: string;
  inRepair: number;
};

export function WarehouseTable({ items }: { items: WarehouseRow[] }) {
  /// Пусто — фильтра нет, показаны все значения столбца. Фильтры разных
  /// столбцов складываются: строка должна подойти под все.
  const [names, setNames] = useState<ReadonlySet<string>>(new Set());
  const [categories, setCategories] = useState<ReadonlySet<string>>(new Set());

  const allNames = useMemo(() => items.map((item) => item.name), [items]);
  const allCategories = useMemo(
    () => items.map((item) => item.category),
    [items],
  );

  const visible = items.filter(
    (item) =>
      (names.size === 0 || names.has(item.name)) &&
      (categories.size === 0 || categories.has(item.category)),
  );

  return (
    <section className='flex max-h-full min-h-0 w-full flex-col rounded border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900'>
      <div className='mb-2 flex shrink-0 flex-wrap items-baseline gap-2'>
        <h2 className='text-sm font-semibold'>Склад ЭПР</h2>
        <span className='text-xs text-neutral-500 dark:text-neutral-400'>
          позиций: {visible.length}
          {visible.length !== items.length && ` из ${items.length}`}
        </span>
      </div>
      {items.length === 0 ? (
        <p className='text-sm text-neutral-500'>Позиций пока нет</p>
      ) : (
        <div className='min-h-0 overflow-auto'>
          <table className='w-full border-collapse text-sm'>
            <thead className='sticky top-0 z-10 bg-neutral-100 dark:bg-neutral-800'>
              <tr>
                <th className='w-px px-2 py-1 text-center font-medium whitespace-nowrap'>
                  №
                </th>
                <th className='px-2 py-1 text-left font-medium'>
                  <ColumnFilter
                    label='Наименование'
                    values={allNames}
                    selected={names}
                    onChange={setNames}
                  />
                </th>
                <th className='px-2 py-1 text-left font-medium'>Модель</th>
                <th className='px-2 py-1 text-left font-medium'>
                  Полное наименование
                </th>
                <th className='px-2 py-1 text-left font-medium'>
                  <ColumnFilter
                    label='Категория'
                    values={allCategories}
                    selected={categories}
                    onChange={setCategories}
                  />
                </th>
                <th className='w-48 px-2 py-1 text-center font-medium'>
                  Кол-во
                </th>
                <th className='w-28 px-2 py-1 text-center font-medium'>
                  В ремонте
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr
                  key={item.id}
                  className='border-t border-neutral-200 dark:border-neutral-800'
                >
                  <td className='px-2 py-1 text-center'>{item.sourceNo}</td>
                  <td className='px-2 py-1'>{item.name}</td>
                  <td className='px-2 py-1'>{item.model ?? '—'}</td>
                  <td className='px-2 py-1'>{item.fullName}</td>
                  <td className='px-2 py-1'>{item.category}</td>
                  <td className='px-2 py-1 text-center'>{item.quantityRaw}</td>
                  <td className='px-2 py-1 text-center'>
                    {item.inRepair > 0 ? item.inRepair : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
