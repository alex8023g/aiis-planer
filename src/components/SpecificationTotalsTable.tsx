import type { ReactNode } from 'react';

import { Checkbox } from '@/components/ui/checkbox';
import type { SpecificationTotal } from '@/lib/specification';
import { Check } from 'lucide-react';

export function totalKey(total: Pick<SpecificationTotal, 'kind' | 'model'>) {
  return `total:${total.kind}:${total.model ?? ''}`;
}

/// Выбор строк кликом: включён при `selecting`, выбранные строки — в
/// `selected` по `totalKey`. Чекбоксы слева можно скрыть: выбор тогда виден
/// только по подсветке строки.
export type RowSelection = {
  selecting: boolean;
  hideCheckboxes?: boolean;
  selected: Set<string>;
  setSelected: (keys: string[], checked: boolean) => void;
  /// Строки, которые выбрать нельзя: клик и Shift их пропускают.
  disabled?: Set<string>;
  /// Строка, с которой Shift+клик отмечает диапазон: последняя, выбранная без
  /// Shift. Без пары `anchor` / `setAnchor` Shift ничего не меняет.
  anchor?: string | null;
  setAnchor?: (key: string) => void;
};

/// Итоговая спецификация проекта: позиции всех групп и общие, сложенные по
/// виду и марке.
export function SpecificationTotalsTable({
  totals,
  rowSelection,
  title = 'Итоговая спецификация',
  actions,
  showInPurchase = true,
  purchaseQuantities,
}: {
  totals: SpecificationTotal[];
  /// Выбор строк кликом: им управляет вызывающий код.
  rowSelection?: RowSelection;
  title?: ReactNode;
  /// Кнопки в шапке таблицы рядом с заголовком.
  actions?: ReactNode;
  /// Столбец «В закупке»: есть ли строка в закупке проекта.
  showInPurchase?: boolean;
  /// Кол-во в закупке по `totalKey`: если задано, столбец «В закупке» показывает
  /// его вместо отметки. null — позиция в закупке без кол-ва.
  purchaseQuantities?: Record<string, number | null>;
}) {
  const selecting = rowSelection?.selecting ?? false;
  const checkboxes = selecting && !rowSelection?.hideCheckboxes;
  const selected = rowSelection?.selected ?? new Set<string>();
  const setSelected = rowSelection?.setSelected ?? (() => {});
  const totalKeys = totals.map(totalKey);
  const disabled = rowSelection?.disabled ?? new Set<string>();
  const selectableKeys = totalKeys.filter((key) => !disabled.has(key));
  const anchor = rowSelection?.anchor ?? null;
  const setAnchor = rowSelection?.setAnchor;
  const selectedTotals = totalKeys.filter((key) => selected.has(key)).length;

  return (
    <section className='overflow-x-auto rounded border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900'>
      <div className='mb-2 flex flex-wrap items-center gap-2'>
        <h2 className='text-sm font-semibold'>{title}</h2>
        {actions && <div className='ml-auto'>{actions}</div>}
      </div>
      {totals.length === 0 ? (
        <p className='text-sm text-neutral-500'>Позиций пока нет</p>
      ) : (
        <table className='w-full border-collapse text-sm'>
          <thead className='bg-neutral-100 dark:bg-neutral-800'>
            <tr>
              {checkboxes && (
                <th className='w-px px-2 py-1'>
                  <Checkbox
                    aria-label='Выбрать все'
                    checked={selectedTotals === selectableKeys.length}
                    indeterminate={
                      selectedTotals > 0 &&
                      selectedTotals < selectableKeys.length
                    }
                    onCheckedChange={(checked) =>
                      setSelected(selectableKeys, checked)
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
              <th className='w-28 px-2 py-1 text-center font-medium whitespace-nowrap'>
                Кол-во по спец-ии
              </th>
              <th className='w-24 px-2 py-1 text-center font-medium'>
                Ед. изм.
              </th>
              <th className='px-2 py-1 text-left font-medium'>Категория</th>
              {showInPurchase && (
                <th className='w-28 px-2 py-1 text-center font-medium'>
                  В закупке
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {totals.map((total, index) => {
              const key = totalKeys[index];

              const isSelected = selecting && selected.has(key);
              const isDisabled = selecting && disabled.has(key);

              return (
                <tr
                  key={key}
                  className={`border-t border-neutral-200 dark:border-neutral-800 ${
                    selecting
                      ? isDisabled
                        ? 'cursor-not-allowed text-neutral-400 select-none dark:text-neutral-500'
                        : 'cursor-pointer select-none'
                      : ''
                  } ${
                    isSelected
                      ? 'bg-blue-100 dark:bg-blue-900/40'
                      : selecting && !isDisabled
                        ? 'hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
                        : ''
                  }`}
                  onClick={
                    selecting && !isDisabled
                      ? (event) => {
                          const from =
                            anchor === null ? -1 : totalKeys.indexOf(anchor);

                          /// Shift на выбранной строке: снять её и все выбранные
                          /// подряд ниже, до первой невыбранной.
                          if (event.shiftKey && isSelected) {
                            let end = index;

                            while (selected.has(totalKeys[end + 1])) end++;
                            setSelected(totalKeys.slice(index, end + 1), false);
                            return;
                          }

                          /// Shift: все строки от опорной до этой. Если ничего
                          /// не выбрано, это обычный клик.
                          if (
                            event.shiftKey &&
                            from !== -1 &&
                            selected.size > 0
                          ) {
                            const [start, end] = [from, index].sort(
                              (a, b) => a - b,
                            );

                            setSelected(
                              totalKeys
                                .slice(start, end + 1)
                                .filter((item) => !disabled.has(item)),
                              true,
                            );
                            return;
                          }

                          setSelected([key], !isSelected);
                          setAnchor?.(key);
                        }
                      : undefined
                  }
                >
                  {checkboxes && (
                    <td className='px-2 py-1'>
                      <Checkbox
                        aria-label={`Выбрать строку ${index + 1}`}
                        checked={selected.has(key)}
                        disabled={isDisabled}
                        /// Клик по строке уже переключает выбор, второй раз не надо.
                        onClick={(event) => event.stopPropagation()}
                        onCheckedChange={(checked) => {
                          setSelected([key], checked);
                          setAnchor?.(key);
                        }}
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
                  {showInPurchase && (
                    <td className='px-2 py-1 text-center'>
                      {(() => {
                        const quantity = purchaseQuantities
                          ? purchaseQuantities[totalKey(total)]
                          : total.inPurchase
                            ? null
                            : undefined;

                        if (quantity === undefined) return '—';
                        if (quantity !== null) return quantity;

                        return (
                          <Check
                            className='mx-auto size-4 text-green-600'
                            aria-label='В закупке'
                          />
                        );
                      })()}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
