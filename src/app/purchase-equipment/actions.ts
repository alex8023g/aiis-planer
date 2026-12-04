'use server';

import { refresh } from 'next/cache';

import { SupplyStatus } from '@/generated/prisma/enums';
import { prisma } from '@/lib/prisma';
import { requireProjectEditor } from '@/lib/projects';
import { cancellableSupplyStatuses } from '@/lib/supply-cancel';
import type { ActionResult } from '@/lib/types';

/// Строка итоговой спецификации, выбранная для закупки: вид и марка как в
/// итоге. Кол-во с браузера не берём — считаем заново по спецификации.
export type PurchasePick = {
  kind: string;
  model: string | null;
};

export type AddToPurchaseResult =
  { ok: true; added: number; skipped: number } | { ok: false; error: string };

/// Больше строк разом не пишем — как и в спецификации.
const MAX_ITEMS = 500;

function pairKey(kind: string, model: string | null) {
  return `${kind}\u0000${model ?? ''}`;
}

/// Добавить выбранные строки итога в закупку проекта. Кол-во — итог по
/// спецификации на этот момент; строка, без кол-ва во всех позициях, остаётся
/// без кол-ва. Строка, что уже есть в закупке (тот же вид и марка), не
/// трогается: закупка хранит своё кол-во и от правок спецификации не
/// меняется, поэтому повторное добавление её не перезаписывает.
export async function addToPurchase(
  projectId: string,
  picks: PurchasePick[],
): Promise<AddToPurchaseResult> {
  const allowed = await requireProjectEditor(projectId);
  if (!allowed.ok) return allowed;

  if (picks.length === 0) return { ok: false, error: 'Ничего не выбрано' };
  if (picks.length > MAX_ITEMS) {
    return { ok: false, error: `Не больше ${MAX_ITEMS} позиций` };
  }

  const wanted = new Set(picks.map(({ kind, model }) => pairKey(kind, model)));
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
  const lines = new Map<
    string,
    { kindId: string; modelId: string | null; quantity: number | null }
  >();

  for (const item of items) {
    const key = pairKey(item.kind.name, item.model?.name ?? null);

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

  /// Выбранные строки могли пропасть из спецификации, пока страница была
  /// открыта: добавлять нечего.
  if (lines.size === 0) {
    return { ok: false, error: 'Строки не найдены — обновите страницу' };
  }

  const added = await prisma.$transaction(async (tx) => {
    const existing = await tx.purchaseEquipmentItem.findMany({
      where: { projectId },
      select: { kindId: true, modelId: true, position: true },
    });
    const present = new Set(
      existing.map(({ kindId, modelId }) => `${kindId}:${modelId ?? ''}`),
    );
    let position =
      existing.reduce((max, item) => Math.max(max, item.position), -1) + 1;
    const data = [];

    for (const line of lines.values()) {
      if (present.has(`${line.kindId}:${line.modelId ?? ''}`)) continue;

      data.push({
        projectId,
        kindId: line.kindId,
        modelId: line.modelId,
        quantity: line.quantity,
        position: position++,
      });
    }

    await tx.purchaseEquipmentItem.createMany({ data });

    return data.length;
  });

  refresh();

  return { ok: true, added, skipped: lines.size - added };
}

/// Убрать выбранные позиции из закупки. Позиции могут входить в поставки:
/// поставка, что осталась без позиций, удаляется вместе с ними.
export async function removeFromPurchase(
  itemIds: string[],
): Promise<ActionResult> {
  if (itemIds.length === 0) return { ok: false, error: 'Ничего не выбрано' };
  if (itemIds.length > MAX_ITEMS) {
    return { ok: false, error: `Не больше ${MAX_ITEMS} позиций` };
  }

  const items = await prisma.purchaseEquipmentItem.findMany({
    where: { id: { in: itemIds } },
    select: { id: true, projectId: true, supplyId: true },
  });

  if (items.length !== new Set(itemIds).size) {
    return { ok: false, error: 'Позиции не найдены — обновите страницу' };
  }

  for (const projectId of new Set(items.map((item) => item.projectId))) {
    const allowed = await requireProjectEditor(projectId);

    if (!allowed.ok) return allowed;
  }

  const supplyIds = [
    ...new Set(items.flatMap((item) => (item.supplyId ? [item.supplyId] : []))),
  ];

  await prisma.$transaction(async (tx) => {
    await tx.purchaseEquipmentItem.deleteMany({
      where: { id: { in: items.map((item) => item.id) } },
    });
    await tx.supply.deleteMany({
      where: { id: { in: supplyIds }, purchaseItems: { none: {} } },
    });
  });

  refresh();

  return { ok: true };
}

const MAX_SUPPLIER_NAME = 200;

/// Отменить закупку по поставке: позиции возвращаются в сводку (без поставщика
/// и статуса), сама поставка удаляется. Отменить можно только до оплаты счёта.
/// Позиции удалять нельзя — связь с поставкой каскадная, поэтому сначала
/// отвязываем их.
export async function cancelSupply(supplyId: string): Promise<ActionResult> {
  const supply = await prisma.supply.findUnique({
    where: { id: supplyId },
    select: { status: true, purchaseItems: { select: { projectId: true } } },
  });

  if (!supply) return { ok: false, error: 'Поставка не найдена' };
  if (!cancellableSupplyStatuses.includes(supply.status)) {
    return { ok: false, error: 'На этом этапе закупку отменить нельзя' };
  }

  for (const projectId of new Set(
    supply.purchaseItems.map((item) => item.projectId),
  )) {
    const allowed = await requireProjectEditor(projectId);

    if (!allowed.ok) return allowed;
  }

  await prisma.$transaction(async (tx) => {
    await tx.purchaseEquipmentItem.updateMany({
      where: { supplyId },
      data: { supplyId: null },
    });
    await tx.supply.delete({ where: { id: supplyId } });
  });

  refresh();

  return { ok: true };
}

/// Сменить статус поставки. Поставка общая для позиций из разных проектов,
/// поэтому доступ проверяется к каждому из них: менять статус вправе только тот,
/// кто может менять все эти проекты.
export async function updateSupplyStatus(
  supplyId: string,
  status: SupplyStatus,
): Promise<ActionResult> {
  if (!Object.values(SupplyStatus).includes(status)) {
    return { ok: false, error: 'Неизвестный статус' };
  }

  const items = await prisma.purchaseEquipmentItem.findMany({
    where: { supplyId },
    select: { projectId: true },
  });

  if (items.length === 0) return { ok: false, error: 'Поставка не найдена' };

  for (const projectId of new Set(items.map((item) => item.projectId))) {
    const allowed = await requireProjectEditor(projectId);

    if (!allowed.ok) return allowed;
  }

  await prisma.supply.update({ where: { id: supplyId }, data: { status } });

  refresh();

  return { ok: true };
}

/// Назначить поставщика выбранным позициям закупки: заводится одна поставка
/// (статус «Не начато»), в неё входят все выбранные позиции. Позиции могут быть
/// из разных проектов, поэтому доступ проверяется к каждому. У позиции, где
/// поставка уже есть, её не перезаписываем — это ошибка, а не тихий пропуск.
export async function assignSupplier(
  itemIds: string[],
  supplierName: string,
): Promise<ActionResult> {
  const name = supplierName.trim();

  if (name === '') return { ok: false, error: 'Укажите поставщика' };
  if (name.length > MAX_SUPPLIER_NAME) {
    return { ok: false, error: `Не больше ${MAX_SUPPLIER_NAME} символов` };
  }
  if (itemIds.length === 0) return { ok: false, error: 'Ничего не выбрано' };
  if (itemIds.length > MAX_ITEMS) {
    return { ok: false, error: `Не больше ${MAX_ITEMS} позиций` };
  }

  const items = await prisma.purchaseEquipmentItem.findMany({
    where: { id: { in: itemIds } },
    select: { id: true, projectId: true, supplyId: true },
  });

  if (items.length !== new Set(itemIds).size) {
    return { ok: false, error: 'Позиции не найдены — обновите страницу' };
  }

  for (const projectId of new Set(items.map((item) => item.projectId))) {
    const allowed = await requireProjectEditor(projectId);

    if (!allowed.ok) return allowed;
  }

  if (items.some((item) => item.supplyId !== null)) {
    return {
      ok: false,
      error: 'У части позиций поставка уже есть — обновите страницу',
    };
  }

  await prisma.$transaction(async (tx) => {
    const supplier =
      (await tx.supplier.findFirst({
        where: { name: { equals: name, mode: 'insensitive' } },
      })) ?? (await tx.supplier.create({ data: { name } }));
    const supply = await tx.supply.create({
      data: { supplierId: supplier.id, status: 'NOT_STARTED' },
    });

    await tx.purchaseEquipmentItem.updateMany({
      where: { id: { in: items.map((item) => item.id) }, supplyId: null },
      data: { supplyId: supply.id },
    });
  });

  refresh();

  return { ok: true };
}
