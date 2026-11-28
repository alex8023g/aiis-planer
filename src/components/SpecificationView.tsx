'use client';

import { useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { PurchaseSelectionContext } from '@/components/PurchaseSelection';
import type { SpecificationTotal } from '@/lib/specification';
import { ShoppingCart } from 'lucide-react';

function totalKey(total: SpecificationTotal) {
  return `total:${total.kind}:${total.model ?? ''}`;
}

/// Панель управления и итоговая спецификация: выбор строк для закупки общий
/// у них. Кнопка панели открывает у каждой строки итога чекбокс слева.
/// Блоки отдаются фрагментом, чтобы остаться прямыми детьми <main> страницы.
export function SpecificationView({
  totals,
  children,
}: {
  totals: SpecificationTotal[];
  /// Общие позиции проекта: серверная страница вставляет их между панелью и
  /// итогом.
  children: ReactNode;
}) {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelectedKeys] = useState<Set<string>>(new Set());
  const totalKeys = totals.map(totalKey);
  const selectedTotals = totalKeys.filter((key) => selected.has(key)).length;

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
    <PurchaseSelectionContext
      value={{
        selecting,
        isSelected: (key) => selected.has(key),
        setSelected,
      }}
    >
      <div
        aria-label='Панель управления'
        className='flex min-h-12 flex-wrap items-center gap-2 rounded border border-neutral-200 bg-white p-2 dark:border-neutral-800 dark:bg-neutral-900'
      >
        <Button
          variant={selecting ? 'secondary' : 'outline'}
          size='sm'
          aria-pressed={selecting}
          disabled={totals.length === 0}
          onClick={toggleSelecting}
        >
          <ShoppingCart />
          Добавить в закупку
        </Button>
        {selecting && (
          <span className='text-sm text-neutral-500'>
            Выбрано: {selected.size}
          </span>
        )}
      </div>
      {children}
      <section className='overflow-x-auto rounded border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900'>
        <h2 className='mb-2 text-sm font-semibold'>
          Итоговая спецификация (автоматизация опроса ТИ)
        </h2>
        {totals.length === 0 ? (
          <p className='text-sm text-neutral-500'>Позиций пока нет</p>
        ) : (
          <table className='w-full border-collapse text-sm'>
            <thead className='bg-neutral-100 dark:bg-neutral-800'>
              <tr>
                {selecting && (
                  <th className='w-10 px-2 py-1'>
                    <Checkbox
                      aria-label='Выбрать все'
                      checked={selectedTotals === totals.length}
                      indeterminate={
                        selectedTotals > 0 && selectedTotals < totals.length
                      }
                      onCheckedChange={(checked) =>
                        setSelected(totalKeys, checked)
                      }
                    />
                  </th>
                )}
                <th className='w-16 px-2 py-1 text-center font-medium'>№</th>
                <th className='px-2 py-1 text-left font-medium'>
                  Наименование
                </th>
                <th className='px-2 py-1 text-left font-medium'>
                  Марка / характеристика
                </th>
                <th className='w-28 px-2 py-1 text-center font-medium'>
                  Итого кол-во
                </th>
                <th className='w-24 px-2 py-1 text-center font-medium'>
                  Ед. изм.
                </th>
                <th className='px-2 py-1 text-left font-medium'>Категория</th>
              </tr>
            </thead>
            <tbody>
              {totals.map((total, index) => {
                const key = totalKey(total);

                return (
                  <tr
                    key={key}
                    className='border-t border-neutral-200 dark:border-neutral-800'
                  >
                    {selecting && (
                      <td className='px-2 py-1'>
                        <Checkbox
                          aria-label={`Выбрать строку ${index + 1}`}
                          checked={selected.has(key)}
                          onCheckedChange={(checked) =>
                            setSelected([key], checked)
                          }
                        />
                      </td>
                    )}
                    <td className='px-2 py-1 text-center'>{index + 1}</td>
                    <td className='px-2 py-1'>{total.kind}</td>
                    <td className='px-2 py-1'>{total.model ?? '—'}</td>
                    <td className='px-2 py-1 text-center'>
                      {total.quantity}
                      {/* Без кол-ва позиция в сумму не попала: итог неполный,
                          и это должно быть видно, а не тихо занижено. */}
                      {total.missing > 0 && (
                        <span
                          className='ml-1 text-xs text-amber-600'
                          title={`Без кол-ва: ${total.missing}`}
                        >
                          + ?
                        </span>
                      )}
                    </td>
                    <td className='px-2 py-1 text-center'>{total.unit}</td>
                    <td className='px-2 py-1'>{total.category ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </PurchaseSelectionContext>
  );
}
