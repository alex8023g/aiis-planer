'use client';

import { useMemo } from 'react';

import { ListFilter } from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/// Фильтр столбца в его шапке: меню отмеченных значений с числом строк у
/// каждого. Пустой выбор — фильтра нет. Меню не закрывается по клику, чтобы
/// можно было отметить несколько значений подряд.
export function ColumnFilter({
  label,
  values,
  selected,
  onChange,
}: {
  label: string;
  /// Значения столбца по всем строкам, с повторами: из них же считается число
  /// строк у каждого значения.
  values: string[];
  selected: ReadonlySet<string>;
  onChange: (selected: ReadonlySet<string>) => void;
}) {
  const options = useMemo(() => {
    const counts = new Map<string, number>();

    for (const value of values) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }

    return [...counts].sort(([a], [b]) => a.localeCompare(b, 'ru'));
  }, [values]);

  function toggle(value: string, checked: boolean) {
    const next = new Set(selected);

    if (checked) next.add(value);
    else next.delete(value);
    onChange(next);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={`inline-flex items-center gap-1 rounded px-1 py-0.5 font-medium hover:bg-neutral-200 dark:hover:bg-neutral-700 ${
          selected.size > 0 ? 'text-blue-600 dark:text-blue-400' : ''
        }`}
      >
        {label}
        <ListFilter className='size-3.5' />
        {selected.size > 0 && <span className='text-xs'>{selected.size}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align='start'
        className='max-h-[70vh] w-72 overflow-y-auto'
      >
        {options.map(([value, count]) => (
          <DropdownMenuCheckboxItem
            key={value}
            checked={selected.has(value)}
            closeOnClick={false}
            onCheckedChange={(checked) => toggle(value, checked)}
          >
            {value}
            <span className='ml-auto pl-2 text-xs font-normal text-neutral-500 dark:text-neutral-400'>
              {count}
            </span>
          </DropdownMenuCheckboxItem>
        ))}
        {selected.size > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              closeOnClick={false}
              onClick={() => onChange(new Set())}
            >
              Сбросить фильтр
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
