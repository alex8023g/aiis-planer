import { Header } from '@/components/Header';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Склад' };

export default async function WarehousePage() {
  const user = await requireUser();
  const items = await prisma.warehouseItem.findMany({
    orderBy: { sourceNo: 'asc' },
    select: {
      id: true,
      sourceNo: true,
      name: true,
      category: true,
      quantityRaw: true,
      inRepair: true,
    },
  });

  return (
    <div className='min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100'>
      <Header user={user} current='warehouse' />
      <main className='mx-auto flex flex-col items-center gap-4 p-2 sm:gap-6 sm:p-4'>
        <section className='w-full overflow-x-auto rounded border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900'>
          <div className='mb-2 flex flex-wrap items-baseline gap-2'>
            <h2 className='text-sm font-semibold'>Склад ЭПР</h2>
            <span className='text-xs text-neutral-500 dark:text-neutral-400'>
              позиций: {items.length}
            </span>
          </div>
          {items.length === 0 ? (
            <p className='text-sm text-neutral-500'>Позиций пока нет</p>
          ) : (
            <table className='w-full border-collapse text-sm'>
              <thead className='bg-neutral-100 dark:bg-neutral-800'>
                <tr>
                  <th className='w-px px-2 py-1 text-center font-medium whitespace-nowrap'>
                    №
                  </th>
                  <th className='px-2 py-1 text-left font-medium'>
                    Наименование
                  </th>
                  <th className='px-2 py-1 text-left font-medium'>Категория</th>
                  <th className='w-48 px-2 py-1 text-center font-medium'>
                    Кол-во
                  </th>
                  <th className='w-28 px-2 py-1 text-center font-medium'>
                    В ремонте
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className='border-t border-neutral-200 dark:border-neutral-800'
                  >
                    <td className='px-2 py-1 text-center'>{item.sourceNo}</td>
                    <td className='px-2 py-1'>{item.name}</td>
                    <td className='px-2 py-1'>{item.category}</td>
                    <td className='px-2 py-1 text-center'>
                      {item.quantityRaw}
                    </td>
                    <td className='px-2 py-1 text-center'>
                      {item.inRepair > 0 ? item.inRepair : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </main>
    </div>
  );
}
