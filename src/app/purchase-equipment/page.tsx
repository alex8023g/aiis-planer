import Link from 'next/link';

import { Header } from '@/components/Header';
import type { SupplyStatus } from '@/generated/prisma/enums';
import {
  getPurchases,
  getSupplierNames,
  summarizePurchases,
  summarizeSupplies,
  supplyStatusLabels,
} from '@/lib/purchase-equipment';
import { canEdit, requireUser } from '@/lib/session';

import { PurchaseSummaryTable } from './PurchaseSummaryTable';
import { SuppliesTable } from './SuppliesTable';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Закупка оборудования' };

/// Закупка оборудования: сводка по всем проектам (позиции без поставщика),
/// таблица поставок, затем по таблице на проект, где закупка уже есть.
export default async function PurchaseEquipmentPage() {
  const user = await requireUser();
  const purchases = await getPurchases(user);
  const summary = summarizePurchases(purchases);
  const supplies = summarizeSupplies(purchases);
  const suppliers = await getSupplierNames();

  return (
    <div className='min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100'>
      <Header user={user} current='purchaseequipment' />
      <main className='flex w-fit max-w-full flex-col gap-2 p-2 sm:p-4'>
        {purchases.length === 0 && (
          <p className='text-sm text-neutral-500'>
            В закупке пока ничего нет. Добавить позиции можно в итоговой
            спецификации проекта.
          </p>
        )}
        {supplies.length > 0 && (
          <SuppliesTable
            groups={supplies.map(({ rows, status, ...group }) => ({
              ...group,
              status,
              statusLabel: supplyStatusLabels[status],
              rows: rows.map((row) => ({
                key: `${row.kind}|${row.model}|${row.unit}`,
                kind: row.kind,
                model: row.model,
                quantity: row.quantity,
                unit: row.unit,
                category: row.category,
              })),
            }))}
            statusOptions={Object.entries(supplyStatusLabels).map(
              ([value, label]) => ({ value: value as SupplyStatus, label }),
            )}
            canEdit={canEdit(user)}
          />
        )}
        {summary.length > 0 && (
          <PurchaseSummaryTable
            rows={summary.map((row) => ({
              key: `${row.kind}|${row.model}|${row.unit}`,
              kind: row.kind,
              model: row.model,
              quantity: row.quantity,
              unit: row.unit,
              category: row.category,
              itemIds: row.itemIds,
            }))}
            suppliers={suppliers}
            canEdit={canEdit(user)}
          />
        )}
        {purchases.map(({ projectId, projectName, rows }) => (
          <section
            key={projectId}
            className='overflow-x-auto rounded border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900'
          >
            <h2 className='mb-2 text-sm font-semibold'>
              <Link
                href={`/projects/${projectId}/specification`}
                className='hover:underline'
              >
                {projectName}
              </Link>
            </h2>
            <table className='w-full border-collapse text-sm'>
              <thead className='bg-neutral-100 dark:bg-neutral-800'>
                <tr>
                  <th className='w-px px-2 py-1 text-center font-medium whitespace-nowrap'>
                    №
                  </th>
                  <th className='px-2 py-1 text-left font-medium'>
                    Наименование
                  </th>
                  <th className='px-2 py-1 text-left font-medium'>
                    Марка / характеристика
                  </th>
                  <th className='w-28 px-2 py-1 text-center font-medium'>
                    Кол-во
                  </th>
                  <th className='w-24 px-2 py-1 text-center font-medium'>
                    Ед. изм.
                  </th>
                  <th className='px-2 py-1 text-left font-medium'>Категория</th>
                  <th className='px-2 py-1 text-left font-medium'>
                    Примечание
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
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
                    <td className='px-2 py-1'>{row.category ?? '—'}</td>
                    <td className='px-2 py-1'>{row.note ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </main>
    </div>
  );
}
