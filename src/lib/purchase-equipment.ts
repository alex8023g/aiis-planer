import { prisma } from '@/lib/prisma';
import type { SessionUser } from '@/lib/session';
import { UserRole } from '@/lib/types';

export type PurchaseRow = {
  id: string;
  kind: string;
  model: string | null;
  category: string | null;
  quantity: number | null;
  unit: string;
  note: string | null;
};

export type ProjectPurchase = {
  projectId: string;
  projectName: string;
  rows: PurchaseRow[];
};

export type PurchaseSummaryRow = Omit<PurchaseRow, 'id' | 'note'>;

/// Сводка по всем проектам: одинаковые вид, марка и единица измерения
/// суммируются. Порядок — по первому появлению; количество null, если оно не
/// задано ни в одной из объединённых строк.
export function summarizePurchases(
  purchases: ProjectPurchase[],
): PurchaseSummaryRow[] {
  const summary = new Map<string, PurchaseSummaryRow>();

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
        });
      } else if (row.quantity !== null) {
        existing.quantity = (existing.quantity ?? 0) + row.quantity;
      }
    }
  }

  return [...summary.values()];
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
    });
    purchases.set(item.project.id, purchase);
  }

  return [...purchases.values()];
}
