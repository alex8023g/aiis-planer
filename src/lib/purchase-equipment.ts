import { SupplyStatus } from '@/generated/prisma/enums';
import { prisma } from '@/lib/prisma';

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

/// Позиция поставки: вид, марка и кол-во.
type SupplyRow = {
  /// Позиция закупки, если строка состоит ровно из одной: её кол-во можно
  /// править. У строки, сложенной из нескольких позиций, null.
  itemId: string | null;
  kind: string;
  model: string | null;
  category: string | null;
  quantity: number | null;
  unit: string;
};

/// Одна поставка: поставщик, статус и её позиции, сложенные по виду, марке и
/// единице измерения.
export type SupplyGroup = {
  supplyId: string;
  supplier: string;
  status: SupplyStatus;
  /// Счёт поставки — файл в MinIO, отдаётся через
  /// src/app/api/supplies/invoices/[id]/route.ts. null — счёт ещё не загружен.
  invoice: { id: string; fileName: string; contentType: string } | null;
  /// ТН/УПД поставки — файлы в MinIO, отдаются через
  /// src/app/api/supplies/delivery-receipts/[id]/route.ts. Их может быть
  /// несколько; по порядку загрузки.
  deliveryReceipts: { id: string; fileName: string }[];
  rows: SupplyRow[];
};

const collator = new Intl.Collator('ru');

/// Складывает позиции: одинаковые вид, марка и единица измерения суммируются.
/// Порядок — по категории (строки без категории в конце), затем по
/// наименованию, затем по марке; количество null, если оно не задано ни в
/// одной из объединённых позиций.
function mergeRows(rows: SupplyRow[]): SupplyRow[] {
  const merged = new Map<string, SupplyRow>();

  for (const row of rows) {
    const key = JSON.stringify([row.kind, row.model, row.unit]);
    const existing = merged.get(key);

    if (!existing) {
      merged.set(key, { ...row });
      continue;
    }

    existing.itemId = null;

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

/// Поставки, заказанные в рамках закупки: позиции по поставкам, сложенные по
/// виду, марке и единице измерения. Порядок — по имени поставщика, затем по
/// этапу поставки (как в supplyStatusLabels), затем по id для стабильности.
export async function getProcurementSupplies(
  procurementId: string,
): Promise<SupplyGroup[]> {
  const items = await prisma.purchaseEquipmentItem.findMany({
    where: { procurementId, supplyId: { not: null } },
    orderBy: { position: 'asc' },
    select: {
      id: true,
      quantity: true,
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
          invoice: { select: { id: true, fileName: true, contentType: true } },
          deliveryReceipts: {
            select: { id: true, fileName: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      },
    },
  });
  const bySupply = new Map<
    string,
    {
      supplier: string;
      status: SupplyStatus;
      invoice: { id: string; fileName: string; contentType: string } | null;
      deliveryReceipts: { id: string; fileName: string }[];
      rows: SupplyRow[];
    }
  >();

  for (const item of items) {
    if (!item.supply) continue;

    const group = bySupply.get(item.supply.id) ?? {
      supplier: item.supply.supplier.name,
      status: item.supply.status,
      invoice: item.supply.invoice,
      deliveryReceipts: item.supply.deliveryReceipts,
      rows: [],
    };

    group.rows.push({
      itemId: item.id,
      kind: item.kind.name,
      model: item.model?.name ?? null,
      category: item.kind.category?.name ?? null,
      quantity: item.quantity,
      unit: item.kind.unit,
    });
    bySupply.set(item.supply.id, group);
  }

  return [...bySupply.entries()]
    .map(
      ([supplyId, { supplier, status, invoice, deliveryReceipts, rows }]) => ({
        supplyId,
        supplier,
        status,
        invoice,
        deliveryReceipts,
        rows: mergeRows(rows),
      }),
    )
    .sort(
      (a, b) =>
        collator.compare(a.supplier, b.supplier) ||
        supplyStatusOrder.indexOf(a.status) -
          supplyStatusOrder.indexOf(b.status) ||
        collator.compare(a.supplyId, b.supplyId),
    );
}

/// Строка итога закупки, как её хранит закупка: вид, марка и кол-во — итог по
/// спецификациям всех проектов закупки.
export type PurchaseLine = {
  kindId: string;
  modelId: string | null;
  /// null — кол-во не указано ни в одной позиции.
  quantity: number | null;
};

function pickKey(kind: string, model: string | null) {
  return `${kind}\u0000${model ?? ''}`;
}

/// Выбранные строки итога (по виду и марке), посчитанные заново по
/// спецификациям проектов: кол-во с браузера не берём. Строки, которых в
/// спецификациях уже нет, пропускаются.
export async function getPurchaseLines(
  projectIds: string[],
  picks: { kind: string; model: string | null }[],
): Promise<PurchaseLine[]> {
  const wanted = new Set(picks.map(({ kind, model }) => pickKey(kind, model)));
  const items = await prisma.specificationItem.findMany({
    where: { projectId: { in: projectIds } },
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

/// Кол-во в закупке по видам и маркам: позиции закупки, сложенные по виду и
/// марке. null — кол-во не указано ни в одной позиции.
export async function getProcurementPurchaseQuantities(
  procurementId: string,
): Promise<{ kind: string; model: string | null; quantity: number | null }[]> {
  const items = await prisma.purchaseEquipmentItem.findMany({
    where: { procurementId },
    select: {
      quantity: true,
      kind: { select: { name: true } },
      model: { select: { name: true } },
    },
  });
  const sums = new Map<
    string,
    { kind: string; model: string | null; quantity: number | null }
  >();

  for (const item of items) {
    const kind = item.kind.name;
    const model = item.model?.name ?? null;
    const key = pickKey(kind, model);
    const sum = sums.get(key) ?? { kind, model, quantity: null };

    if (item.quantity !== null) {
      sum.quantity = (sum.quantity ?? 0) + item.quantity;
    }

    sums.set(key, sum);
  }

  return [...sums.values()];
}
