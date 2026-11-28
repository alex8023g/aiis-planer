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
