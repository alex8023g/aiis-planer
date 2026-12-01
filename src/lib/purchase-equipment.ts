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
  supplyId: string | null;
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
  'id' | 'note' | 'supplyStatus' | 'supplyId'
> & {
  supplier: string | null;
  supplyStatuses: SupplyStatus[];
  /// Позиции закупки, слитые в эту строку: по ним выбранной строке назначают
  /// поставщика.
  itemIds: string[];
  /// Хотя бы у одной из слитых позиций уже есть поставка.
  hasSupply: boolean;
  /// Одинаковый ключ — одинаковый набор поставок (с пометкой, если часть
  /// позиций строки без поставки): такие соседние строки таблица сливает в
  /// общие ячейки поставщика и статуса. null — поставки нет вовсе.
  supplyKey: string | null;
};

/// Сводка по всем проектам: одинаковые вид, марка и единица измерения
/// суммируются. Порядок — сначала строки с поставками, сгруппированные по
/// набору поставок (по поставщику), чтобы строки одной поставки шли подряд и
/// сливались; строки без поставки — в конце. Внутри группы — по категории, затем
/// по наименованию (строки без категории в конце), затем по марке; количество
/// null, если оно не задано ни в одной из объединённых строк.
export function summarizePurchases(
  purchases: ProjectPurchase[],
): PurchaseSummaryRow[] {
  type SummaryValue = Omit<
    PurchaseSummaryRow,
    'supplier' | 'supplyStatuses' | 'hasSupply' | 'supplyKey'
  > & {
    suppliers: Set<string>;
    statuses: Set<SupplyStatus>;
    supplyIds: Set<string>;
    hasUnsupplied: boolean;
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
          itemIds: [],
          suppliers: new Set(),
          statuses: new Set(),
          supplyIds: new Set(),
          hasUnsupplied: false,
        });
      } else if (row.quantity !== null) {
        existing.quantity = (existing.quantity ?? 0) + row.quantity;
      }

      const value = summary.get(key);

      value?.itemIds.push(row.id);

      if (row.supplier) {
        value?.suppliers.add(row.supplier);
      }

      if (row.supplyStatus) {
        value?.statuses.add(row.supplyStatus);
      }

      if (row.supplyId) {
        value?.supplyIds.add(row.supplyId);
      } else if (value) {
        value.hasUnsupplied = true;
      }
    }
  }

  const collator = new Intl.Collator('ru');

  return [...summary.values()]
    .map(({ suppliers, statuses, supplyIds, hasUnsupplied, ...row }) => ({
      ...row,
      supplier:
        [...suppliers].sort((a, b) => collator.compare(a, b)).join(', ') ||
        null,
      supplyStatuses: supplyStatusOrder.filter((status) =>
        statuses.has(status),
      ),
      hasSupply: supplyIds.size > 0,
      supplyKey:
        supplyIds.size > 0
          ? [...supplyIds].sort().join(',') + (hasUnsupplied ? '+' : '')
          : null,
    }))
    .sort((a, b) => {
      if (a.supplyKey !== b.supplyKey) {
        if (a.supplyKey === null) return 1;
        if (b.supplyKey === null) return -1;

        return (
          collator.compare(a.supplier ?? '', b.supplier ?? '') ||
          (a.supplyKey < b.supplyKey ? -1 : 1)
        );
      }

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

/// Имена поставщиков для подсказки в окне «Добавить поставщика».
export async function getSupplierNames(): Promise<string[]> {
  const suppliers = await prisma.supplier.findMany({
    select: { name: true },
    orderBy: { name: 'asc' },
  });

  return suppliers.map(({ name }) => name);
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
        select: {
          id: true,
          status: true,
          supplier: { select: { name: true } },
        },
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
      supplyId: item.supply?.id ?? null,
    });
    purchases.set(item.project.id, purchase);
  }

  return [...purchases.values()];
}
