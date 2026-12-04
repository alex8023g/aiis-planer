import Link from 'next/link';

import type { GroupSpecification } from '@/lib/specification';

/// Спецификации всех групп ТИ одной таблицей: каждая группа открывается
/// строкой-заголовком с номерами её ТИ, под ней — позиции, нумерация которых у
/// каждой группы своя. Только чтение: позиции правят на странице группы.
export function GroupSpecificationsTable({
  projectId,
  groups,
}: {
  projectId: string;
  groups: GroupSpecification[];
}) {
  return (
    <section className='w-fit max-w-full shrink-0 overflow-x-auto rounded border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900'>
      <h2 className='mb-2 text-sm font-semibold'>Спецификации групп ТИ</h2>
      <table className='w-full border-collapse text-sm'>
        <thead className='bg-neutral-100 dark:bg-neutral-800'>
          <tr>
            <th className='w-px px-2 py-1 text-center font-medium whitespace-nowrap'>
              № п/п
            </th>
            <th className='px-2 py-1 text-left font-medium'>
              Наименование оборудования
            </th>
            <th className='px-2 py-1 text-left font-medium'>Марка</th>
            <th className='w-24 px-2 py-1 text-center font-medium'>Кол-во</th>
            <th className='w-24 px-2 py-1 text-center font-medium'>Ед. изм.</th>
            <th className='px-2 py-1 text-left font-medium'>Примечание</th>
          </tr>
        </thead>
        {groups.map(({ groupId, tiNumbers, rows }) => (
          <tbody key={groupId}>
            <tr className='border-t border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-950'>
              <th colSpan={6} className='px-2 py-1 text-left font-semibold'>
                <Link
                  href={`/projects/${projectId}/ti-groups/${groupId}`}
                  className='text-blue-600 hover:underline dark:text-blue-400'
                >
                  ТИ № {tiNumbers.join(', ')}
                </Link>
              </th>
            </tr>
            {rows.length === 0 ? (
              <tr className='border-t border-neutral-200 dark:border-neutral-800'>
                <td colSpan={6} className='px-2 py-1 text-neutral-500'>
                  Не указана
                </td>
              </tr>
            ) : (
              rows.map((row, index) => (
                <tr
                  key={row.id}
                  className='border-t border-neutral-200 dark:border-neutral-800'
                >
                  <td className='px-2 py-1 text-center'>{index + 1}</td>
                  <td className='px-2 py-1'>{row.kind}</td>
                  <td className='px-2 py-1'>{row.model ?? '—'}</td>
                  <td className='px-2 py-1 text-center'>
                    {row.quantity ?? '—'}
                  </td>
                  <td className='px-2 py-1 text-center'>{row.unit}</td>
                  <td className='px-2 py-1'>{row.note}</td>
                </tr>
              ))
            )}
          </tbody>
        ))}
      </table>
    </section>
  );
}
