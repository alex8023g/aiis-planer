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

import { ProjectPurchaseTable } from './ProjectPurchaseTable';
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
          <ProjectPurchaseTable
            key={projectId}
            projectId={projectId}
            projectName={projectName}
            canEdit={canEdit(user)}
            rows={rows.map((row) => ({
              id: row.id,
              kind: row.kind,
              model: row.model,
              quantity: row.quantity,
              unit: row.unit,
              category: row.category,
              note: row.note,
            }))}
          />
        ))}
      </main>
    </div>
  );
}
