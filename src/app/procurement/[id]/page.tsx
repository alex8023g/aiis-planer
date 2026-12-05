import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Header } from '@/components/Header';
import type { SupplyStatus } from '@/generated/prisma/enums';
import {
  SpecificationTotalsTable,
  totalKey,
} from '@/components/SpecificationTotalsTable';
import { prisma } from '@/lib/prisma';
import {
  getProcurementPurchaseQuantities,
  getProcurementSupplies,
  supplyStatusLabels,
} from '@/lib/purchase-equipment';
import { canEdit, requireUser } from '@/lib/session';
import {
  getSpecificationTotals,
  type SpecificationTotal,
} from '@/lib/specification';
import { UserRole } from '@/lib/types';

import { SuppliesTable } from './SuppliesTable';
import { SummaryTable } from './SummaryTable';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/// Сводка по всем проектам закупки: итоги складываются по виду, марке и
/// единице измерения.
function sumTotals(totals: SpecificationTotal[]): SpecificationTotal[] {
  const sums = new Map<string, SpecificationTotal>();

  for (const total of totals) {
    const key = `${total.kind}\u0000${total.model ?? ''}\u0000${total.unit}`;
    const sum = sums.get(key);

    if (!sum) {
      sums.set(key, { ...total });
      continue;
    }

    sum.quantity += total.quantity;
    sum.missing += total.missing;
    sum.inPurchase = sum.inPurchase || total.inPurchase;
  }

  return [...sums.values()].sort(
    (a, b) =>
      (a.category ?? '').localeCompare(b.category ?? '', 'ru') ||
      a.kind.localeCompare(b.kind, 'ru') ||
      (a.model ?? '').localeCompare(b.model ?? '', 'ru'),
  );
}

export default async function ProcurementDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();

  /// Не uuid в базу не отдаём: Postgres ответил бы ошибкой, а не «не найдено».
  if (user.role === UserRole.Pending || !UUID.test(id)) notFound();

  const procurement = await prisma.procurement.findUnique({
    where: { id },
    select: {
      name: true,
      note: true,
      projects: { select: { id: true, name: true }, orderBy: { name: 'asc' } },
    },
  });

  if (!procurement) notFound();

  const projectTotals = await Promise.all(
    procurement.projects.map(async (project) => ({
      ...project,
      totals: await getSpecificationTotals(project.id),
    })),
  );
  const suppliers = await prisma.supplier.findMany({
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  });
  const supplies = await getProcurementSupplies(id);
  const purchaseQuantities = Object.fromEntries(
    (await getProcurementPurchaseQuantities(id)).map((item) => [
      totalKey(item),
      item.quantity,
    ]),
  );
  const summary = sumTotals(projectTotals.flatMap((project) => project.totals));

  return (
    <div className='min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100'>
      <Header
        user={user}
        current='procurement'
        title={
          <>
            <Link
              href='/procurement'
              className='text-neutral-500 hover:underline dark:text-neutral-400'
            >
              Закупки
            </Link>
            <span className='mx-2 text-neutral-400'>/</span>
            {procurement.name}
          </>
        }
      />
      <main className='flex w-fit max-w-full flex-col gap-2 p-2 *:w-full sm:p-4'>
        {procurement.note && (
          <p className='text-sm text-neutral-500'>{procurement.note}</p>
        )}
        {projectTotals.length > 0 && (
          <p className='text-sm'>
            <span className='font-semibold'>Проекты: </span>
            {projectTotals.map((project, index) => (
              <span key={project.id}>
                {index > 0 && ', '}
                <Link
                  href={`/projects/${project.id}/specification`}
                  className='hover:underline'
                >
                  {project.name}
                </Link>
              </span>
            ))}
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
                itemId: row.itemId,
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
        {projectTotals.length > 1 && (
          <SummaryTable
            procurementId={id}
            totals={summary}
            suppliers={suppliers}
            purchaseQuantities={purchaseQuantities}
          />
        )}
        {projectTotals.map((project) => (
          <SpecificationTotalsTable
            key={project.id}
            title={
              <Link
                href={`/projects/${project.id}/specification`}
                className='hover:underline'
              >
                {project.name}
              </Link>
            }
            totals={project.totals}
          />
        ))}
      </main>
    </div>
  );
}
