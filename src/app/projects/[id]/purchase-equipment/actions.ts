'use server';

import { refresh } from 'next/cache';

import { prisma } from '@/lib/prisma';
import { requireProjectEditor } from '@/lib/projects';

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
