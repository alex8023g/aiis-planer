'use client';

import { useSearchParams } from 'next/navigation';

/// Выбранный договор живёт в адресе (?contract=<id>): его ставит страница
/// договора, когда по «← Договоры» возвращаются к списку. Так его видят любые
/// компоненты страницы без общего провайдера, а перезагрузка ничего не теряет.
export function useContractSelection() {
  const searchParams = useSearchParams();

  return { selectedId: searchParams.get('contract') };
}
