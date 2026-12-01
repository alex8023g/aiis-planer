import { SupplyStatus } from '@/generated/prisma/enums';
import { prisma } from '@/lib/prisma';
import type { SessionUser } from '@/lib/session';
import { UserRole } from '@/lib/types';

/// Подписи статусов поставки; порядок ключей — порядок этапов поставки.
export const supplyStatusLabels: Record<SupplyStatus, string> = {
  NOT_STARTED: 'Не начато',
  INVOICE_REQUESTED: 'Счёт запрошен',
  INVOICE_RECEIVED: 'Счёт получен',
  INVOICE_PAYING: 'Счёт оплачивается',
  INVOICE_PAID: 'Счёт оплачен',
  INVOICE_CANCELLED: 'Счёт аннулирован',
  EQUIPMENT_EN_ROUTE_TO_EPR: 'Оборудование в пути на ЭПР',
  EQUIPMENT_RECEIVED_AT_EPR: 'Оборудование получено на ЭПР',
  EQUIPMENT_EN_ROUTE_TO_OBJECT: 'Оборудование в пути на объект',
  EQUIPMENT_RECEIVED_AT_OBJECT: 'Оборудование получено на объекте',
};

const supplyStatusOrder = Object.keys(supplyStatusLabels) as SupplyStatus[];

export type PurchaseRow = {
  id: string;
  kind: string;
  model: string | null;
  category: string | null;
  quantity: number | null;
  unit: string;
  note: string | null;
  supplier: string | null;
  supplyStatus: SupplyStatus | null;
};

export type ProjectPurchase = {
  projectId: string;
  projectName: string;
  rows: PurchaseRow[];
};

/// Статусов несколько, если одинаковая позиция из разных проектов закуплена
/// в разных поставках.
export type PurchaseSummaryRow = Omit<
  PurchaseRow,
  'id' | 'note' | 'supplyStatus'
> & {
  supplier: string | null;
  supplyStatuses: SupplyStatus[];
};

/// Сводка по всем проектам: одинаковые вид, марка и единица измерения
/// суммируются. Порядок — по категории, затем по наименованию (строки без
/// категории в конце), затем по марке; количество null, если оно не задано ни
/// в одной из объединённых строк.
export function summarizePurchases(
  purchases: ProjectPurchase[],
): PurchaseSummaryRow[] {
  type SummaryValue = Omit<
    PurchaseSummaryRow,
    'supplier' | 'supplyStatuses'
  > & {
    suppliers: Set<string>;
    statuses: Set<SupplyStatus>;
  };
  const summary = new Map<string, SummaryValue>();

  for (const { rows } of purchases) {
    for (const row of rows) {
      const key = JSON.stringify([row.kind, row.model, row.unit]);
      const existing = summary.get(key);

      if (!existing) {
        summary.set(key, {
          kind: row.kind,
          model: row.model,
          category: row.category,
          quantity: row.quantity,
          unit: row.unit,
          suppliers: new Set(),
          statuses: new Set(),
        });
      } else if (row.quantity !== null) {
        existing.quantity = (existing.quantity ?? 0) + row.quantity;
      }

      if (row.supplier) {
        summary.get(key)?.suppliers.add(row.supplier);
      }

      if (row.supplyStatus) {
        summary.get(key)?.statuses.add(row.supplyStatus);
      }
    }
  }

  const collator = new Intl.Collator('ru');

  return [...summary.values()]
    .map(({ suppliers, statuses, ...row }) => ({
      ...row,
      supplier:
        [...suppliers].sort((a, b) => collator.compare(a, b)).join(', ') ||
        null,
      supplyStatuses: supplyStatusOrder.filter((status) =>
        statuses.has(status),
      ),
    }))
    .sort((a, b) => {
      if (a.category !== b.category) {
        if (a.category === null) return 1;
        if (b.category === null) return -1;
        return collator.compare(a.category, b.category);
      }

      return (
        collator.compare(a.kind, b.kind) ||
        collator.compare(a.model ?? '', b.model ?? '')
      );
    });
}

/// Закупка по проектам: только проекты, где она уже есть, в порядке создания
/// проектов, строки — в порядке закупки. Видимость та же, что у списка
/// проектов: pending не видит ничего.
export async function getPurchases(
  user: SessionUser,
): Promise<ProjectPurchase[]> {
  if (user.role === UserRole.Pending) return [];

  const items = await prisma.purchaseEquipmentItem.findMany({
    orderBy: [{ project: { createdAt: 'asc' } }, { position: 'asc' }],
    select: {
      id: true,
      quantity: true,
      note: true,
      project: { select: { id: true, name: true } },
      kind: {
        select: {
          name: true,
          unit: true,
          category: { select: { name: true } },
        },
      },
      model: { select: { name: true } },
      supply: {
        select: { status: true, supplier: { select: { name: true } } },
      },
    },
  });
  const purchases = new Map<string, ProjectPurchase>();

  for (const item of items) {
    const purchase = purchases.get(item.project.id) ?? {
      projectId: item.project.id,
      projectName: item.project.name,
      rows: [],
    };

    purchase.rows.push({
      id: item.id,
      kind: item.kind.name,
      model: item.model?.name ?? null,
      category: item.kind.category?.name ?? null,
      quantity: item.quantity,
      unit: item.kind.unit,
      note: item.note,
      supplier: item.supply?.supplier.name ?? null,
      supplyStatus: item.supply?.status ?? null,
    });
    purchases.set(item.project.id, purchase);
  }

  return [...purchases.values()];
}
