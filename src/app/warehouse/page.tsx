import { Header } from '@/components/Header';
import { WarehouseTable } from '@/components/WarehouseTable';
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
      model: true,
      fullName: true,
      category: true,
      quantityRaw: true,
      inRepair: true,
    },
  });

  return (
    <div className='flex h-screen flex-col bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100'>
      <Header user={user} current='warehouse' />
      {/* Страница ровно во весь экран, а таблица прокручивается внутри:
          так шапка таблицы прилипает прямо под шапкой страницы. */}
      <main className='flex min-h-0 w-full flex-1 flex-col p-2 sm:p-4'>
        <WarehouseTable items={items} />
      </main>
    </div>
  );
}
