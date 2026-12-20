'use client';

import { useRouter } from 'next/navigation';
import {
  createContext,
  useContext,
  type MouseEvent,
  type ReactNode,
} from 'react';

import { useContractSelection } from '@/components/forContractsPage/useContractSelection';

const SelectionContext = createContext<string | null>(null);

/// Подсвеченная строка — договор из адреса (?contract=<id>, см.
/// useContractSelection). Кликом её не выбрать: клик открывает договор, а
/// ?contract= ставит его страница, когда по «← Договоры» возвращаются к
/// списку, — так видно, откуда пришли, и «Редактировать» над таблицей
/// относится к этой строке.
export function SelectableTableBody({ children }: { children: ReactNode }) {
  const { selectedId } = useContractSelection();

  return (
    <SelectionContext.Provider value={selectedId}>
      <tbody>{children}</tbody>
    </SelectionContext.Provider>
  );
}

/// Клик по ссылке, кнопке или «Этапам» — это действие, а не переход к договору.
const interactive = 'a, button, summary, input, textarea, [role=menuitem]';

/// Строка таблицы, клик по которой открывает страницу договора; работает
/// внутри SelectableTableBody. Ячейки рендерит сервер и передаёт сюда
/// children: клиентским нужен только <tr>. Несколько строк с одним rowId
/// подсвечиваются вместе — так договор и его строка этапов выглядят одним
/// блоком.
export function SelectableRow({
  rowId,
  className = '',
  children,
}: {
  rowId: string;
  className?: string;
  children: ReactNode;
}) {
  const selected = useContext(SelectionContext) === rowId;
  const router = useRouter();

  function handleClick(event: MouseEvent<HTMLTableRowElement>) {
    const target = event.target as Element;

    /// События React всплывают и из порталов: клик внутри всплывающего окна
    /// дошёл бы сюда, хотя в DOM оно вовсе не внутри строки.
    if (!event.currentTarget.contains(target)) return;
    if (target.closest(interactive)) return;
    /// Выделяли текст мышью, чтобы скопировать, — это не клик по строке.
    if (window.getSelection()?.toString()) return;

    const href = `/contracts/${rowId}`;

    /// <tr> не ссылка, поэтому Cmd/Ctrl+клик в новой вкладке повторяем сами.
    if (event.metaKey || event.ctrlKey) {
      window.open(href, '_blank', 'noopener');
      return;
    }

    router.push(href);
  }

  return (
    <tr
      aria-selected={selected}
      onClick={handleClick}
      className={`${className} cursor-pointer ${
        selected
          ? 'bg-primary/10'
          : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
      } `}
    >
      {children}
    </tr>
  );
}
