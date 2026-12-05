'use server';

import { refresh } from 'next/cache';

import { prisma } from '@/lib/prisma';
import { hasProjectAccess, requireProjectEditor } from '@/lib/projects';
import { getPurchaseLines } from '@/lib/purchase-equipment';
import { canEdit, requireUser } from '@/lib/session';
import type { ActionResult } from '@/lib/types';

const MAX_PROJECTS = 100;

/// Создать закупку для выбранных проектов. Экшен вызывается из браузера
/// напрямую, поэтому право менять и доступ к каждому проекту проверяются здесь.
/// «Проект не найден» одинаков для отсутствующего и чужого проекта.
export async function createProcurement(
  projectIds: string[],
): Promise<ActionResult> {
  const user = await requireUser();

  if (!canEdit(user)) {
    return { ok: false, error: 'Только просмотр: создавать закупки нельзя' };
  }

  const ids = [...new Set(projectIds)];

  if (ids.length === 0) return { ok: false, error: 'Выберите проекты' };
  if (ids.length > MAX_PROJECTS) {
    return { ok: false, error: `Не больше ${MAX_PROJECTS} проектов` };
  }

  const found = await prisma.project.findMany({
    where: { id: { in: ids } },
    select: { id: true },
  });

  if (found.length !== ids.length) {
    return { ok: false, error: 'Проект не найден' };
  }

  for (const id of ids) {
    if (!(await hasProjectAccess(id, user))) {
      return { ok: false, error: 'Проект не найден' };
    }
  }

  const date = new Date().toLocaleDateString('ru-RU');

  await prisma.procurement.create({
    data: {
      name: `Закупка от ${date}`,
      projects: { connect: ids.map((id) => ({ id })) },
    },
  });

  refresh();

  return { ok: true };
}

const MAX_SUPPLIER_NAME = 200;

export type CreateSupplierResult =
  | { ok: true; supplier: { id: string; name: string } }
  | { ok: false; error: string };

/// Завести поставщика для выбора в закупке. Если такой уже есть (без учёта
/// регистра), возвращается он же, а не дубль.
export async function createSupplier(
  supplierName: string,
): Promise<CreateSupplierResult> {
  const user = await requireUser();

  if (!canEdit(user)) {
    return {
      ok: false,
      error: 'Только просмотр: добавлять поставщиков нельзя',
    };
  }

  const name = supplierName.trim();

  if (name === '') return { ok: false, error: 'Укажите поставщика' };
  if (name.length > MAX_SUPPLIER_NAME) {
    return { ok: false, error: `Не больше ${MAX_SUPPLIER_NAME} символов` };
  }

  const supplier =
    (await prisma.supplier.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
      select: { id: true, name: true },
    })) ??
    (await prisma.supplier.create({
      data: { name },
      select: { id: true, name: true },
    }));

  refresh();

  return { ok: true, supplier };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PICKS = 500;

/// Строка сводной таблицы закупки: вид и марка, как в итоге. Кол-во с браузера
/// не берём — считаем заново по спецификации каждого проекта.
export type SupplyPick = { kind: string; model: string | null };

/// Заказать выбранные строки сводки у поставщика: заводится одна поставка
/// (статус «Не начато»), а в ней — позиции закупки по каждому проекту
/// закупки, где эта строка есть в спецификации, с кол-вом этого проекта.
/// Позиция, что уже есть в закупке проекта без поставки, входит в поставку как
/// есть: закупка хранит своё кол-во. Если у позиции поставка уже есть,
/// ничего не пишется — перезаписать чужую поставку нельзя.
export async function createSupply(
  procurementId: string,
  supplierId: string,
  picks: SupplyPick[],
): Promise<ActionResult> {
  if (!UUID.test(procurementId) || !UUID.test(supplierId)) {
    return { ok: false, error: 'Закупка или поставщик не найдены' };
  }
  if (picks.length === 0) return { ok: false, error: 'Ничего не выбрано' };
  if (picks.length > MAX_PICKS) {
    return { ok: false, error: `Не больше ${MAX_PICKS} позиций` };
  }

  const [procurement, supplier] = await Promise.all([
    prisma.procurement.findUnique({
      where: { id: procurementId },
      select: { projects: { select: { id: true } } },
    }),
    prisma.supplier.findUnique({
      where: { id: supplierId },
      select: { id: true },
    }),
  ]);

  if (!procurement) return { ok: false, error: 'Закупка не найдена' };
  if (!supplier) return { ok: false, error: 'Поставщик не найден' };

  for (const { id } of procurement.projects) {
    const allowed = await requireProjectEditor(id);

    if (!allowed.ok) return allowed;
  }

  const linesByProject = await Promise.all(
    procurement.projects.map(async ({ id }) => ({
      projectId: id,
      lines: await getPurchaseLines(id, picks),
    })),
  );

  if (linesByProject.every(({ lines }) => lines.length === 0)) {
    return { ok: false, error: 'Строки не найдены — обновите страницу' };
  }

  const result = await prisma.$transaction(
    async (tx): Promise<ActionResult> => {
      const toCreate: {
        projectId: string;
        kindId: string;
        modelId: string | null;
        quantity: number | null;
        position: number;
      }[] = [];
      const toLink: string[] = [];

      /// Сначала читаем и проверяем всё, и только потом пишем: поставка не
      /// должна остаться пустой, если часть позиций занята.
      for (const { projectId, lines } of linesByProject) {
        if (lines.length === 0) continue;

        const existing = await tx.purchaseEquipmentItem.findMany({
          where: { projectId },
          select: {
            id: true,
            kindId: true,
            modelId: true,
            position: true,
            supplyId: true,
          },
        });
        const byKey = new Map(
          existing.map((item) => [
            `${item.kindId}:${item.modelId ?? ''}`,
            item,
          ]),
        );
        let position =
          existing.reduce((max, item) => Math.max(max, item.position), -1) + 1;

        for (const line of lines) {
          const found = byKey.get(`${line.kindId}:${line.modelId ?? ''}`);

          if (!found) {
            toCreate.push({ projectId, ...line, position: position++ });
          } else if (found.supplyId === null) {
            toLink.push(found.id);
          } else {
            return {
              ok: false,
              error: 'У части позиций поставка уже есть — обновите страницу',
            };
          }
        }
      }

      const supply = await tx.supply.create({
        data: {
          supplierId: supplier.id,
          procurementId,
          status: 'NOT_STARTED',
        },
      });

      await tx.purchaseEquipmentItem.createMany({
        data: toCreate.map((item) => ({ ...item, supplyId: supply.id })),
      });
      await tx.purchaseEquipmentItem.updateMany({
        where: { id: { in: toLink }, supplyId: null },
        data: { supplyId: supply.id },
      });

      return { ok: true };
    },
  );

  if (!result.ok) return result;

  refresh();

  return { ok: true };
}
