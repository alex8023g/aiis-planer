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

export type PurchaseSummaryRow = Pick<
  PurchaseRow,
  'kind' | 'model' | 'category' | 'quantity' | 'unit'
> & {
  /// Позиции закупки, слитые в эту строку: по ним выбранной строке назначают
  /// поставщика.
  itemIds: string[];
};

/// Одна поставка: поставщик, статус и её позиции, сложенные так же, как в
/// сводке.
export type SupplyGroup = {
  supplyId: string;
  supplier: string;
  status: SupplyStatus;
  rows: PurchaseSummaryRow[];
};

const collator = new Intl.Collator('ru');

/// Складывает позиции: одинаковые вид, марка и единица измерения суммируются.
/// Порядок — по категории (строки без категории в конце), затем по
/// наименованию, затем по марке; количество null, если оно не задано ни в
/// одной из объединённых позиций.
function mergeRows(rows: PurchaseRow[]): PurchaseSummaryRow[] {
  const merged = new Map<string, PurchaseSummaryRow>();

  for (const row of rows) {
    const key = JSON.stringify([row.kind, row.model, row.unit]);
    const existing = merged.get(key);

    if (!existing) {
      merged.set(key, {
        kind: row.kind,
        model: row.model,
        category: row.category,
        quantity: row.quantity,
        unit: row.unit,
        itemIds: [row.id],
      });
      continue;
    }

    existing.itemIds.push(row.id);

    if (row.quantity !== null) {
      existing.quantity = (existing.quantity ?? 0) + row.quantity;
    }
  }

  return [...merged.values()].sort((a, b) => {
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

/// Сводка по всем проектам — только позиции без поставки: те, что уже в
/// поставке, показывает summarizeSupplies.
export function summarizePurchases(
  purchases: ProjectPurchase[],
): PurchaseSummaryRow[] {
  return mergeRows(
    purchases.flatMap(({ rows }) => rows.filter((row) => !row.supplyId)),
  );
}

/// Позиции с поставкой, по поставкам: сначала по имени поставщика, затем по
/// этапу поставки (как в supplyStatusLabels), затем по id для стабильности.
export function summarizeSupplies(purchases: ProjectPurchase[]): SupplyGroup[] {
  const bySupply = new Map<string, PurchaseRow[]>();

  for (const { rows } of purchases) {
    for (const row of rows) {
      if (!row.supplyId) continue;

      bySupply.set(row.supplyId, [...(bySupply.get(row.supplyId) ?? []), row]);
    }
  }

  return [...bySupply.entries()]
    .flatMap(([supplyId, rows]) => {
      const { supplier, supplyStatus } = rows[0];

      return supplier && supplyStatus
        ? [{ supplyId, supplier, status: supplyStatus, rows: mergeRows(rows) }]
        : [];
    })
    .sort(
      (a, b) =>
        collator.compare(a.supplier, b.supplier) ||
        supplyStatusOrder.indexOf(a.status) -
          supplyStatusOrder.indexOf(b.status) ||
        collator.compare(a.supplyId, b.supplyId),
    );
}

/// Поставки, заказанные в рамках закупки: позиции по поставкам, сложенные так
/// же, как в summarizeSupplies. Поставки без закупки сюда не попадают.
export async function getProcurementSupplies(
  procurementId: string,
): Promise<SupplyGroup[]> {
  const items = await prisma.purchaseEquipmentItem.findMany({
    where: { supply: { procurementId } },
    orderBy: [{ project: { createdAt: 'asc' } }, { position: 'asc' }],
    select: {
      id: true,
      quantity: true,
      note: true,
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

  return summarizeSupplies([
    {
      projectId: procurementId,
      projectName: '',
      rows: items.map((item) => ({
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
      })),
    },
  ]);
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

/// Строка итога проекта, как её хранит закупка: вид, марка и кол-во по
/// спецификации.
export type PurchaseLine = {
  kindId: string;
  modelId: string | null;
  /// null — кол-во не указано ни в одной позиции.
  quantity: number | null;
};

function pickKey(kind: string, model: string | null) {
  return `${kind}\u0000${model ?? ''}`;
}

/// Выбранные строки итога проекта (по виду и марке), посчитанные заново по
/// спецификации: кол-во с браузера не берём. Строки, которых в спецификации
/// проекта уже нет, пропускаются.
export async function getPurchaseLines(
  projectId: string,
  picks: { kind: string; model: string | null }[],
): Promise<PurchaseLine[]> {
  const wanted = new Set(picks.map(({ kind, model }) => pickKey(kind, model)));
  const items = await prisma.specificationItem.findMany({
    where: { projectId },
    select: {
      quantity: true,
      kindId: true,
      modelId: true,
      kind: { select: { name: true } },
      model: { select: { name: true } },
    },
  });
  const lines = new Map<string, PurchaseLine>();

  for (const item of items) {
    const key = pickKey(item.kind.name, item.model?.name ?? null);

    if (!wanted.has(key)) continue;

    const line = lines.get(key) ?? {
      kindId: item.kindId,
      modelId: item.modelId,
      quantity: null,
    };

    if (item.quantity !== null)
      line.quantity = (line.quantity ?? 0) + item.quantity;

    lines.set(key, line);
  }

  return [...lines.values()];
}
