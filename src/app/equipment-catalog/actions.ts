'use server';

import { refresh } from 'next/cache';

import { cleanEquipmentName, equipmentKey } from '@/lib/equipment';
import { prisma } from '@/lib/prisma';
import { canEdit, requireUser } from '@/lib/session';
import type { ActionResult } from '@/lib/types';

export type KitDraftItem = {
  kindId: string;
  modelId: string;
  quantity: string;
};

type KitRows = {
  kindId: string;
  modelId: string | null;
  quantity: number | null;
  position: number;
}[];

async function parseKit(
  name: string,
  items: KitDraftItem[],
): Promise<
  { ok: true; name: string; rows: KitRows } | { ok: false; error: string }
> {
  if (typeof name !== 'string' || !cleanEquipmentName(name)) {
    return { ok: false, error: 'Укажите название комплекта' };
  }
  if (!Array.isArray(items) || items.length === 0 || items.length > 500) {
    return { ok: false, error: 'Укажите от 1 до 500 позиций комплекта' };
  }

  const catalog = await prisma.equipmentKind.findMany({
    select: { id: true, models: { select: { id: true } } },
  });
  const kinds = new Map(
    catalog.map((kind) => [kind.id, new Set(kind.models.map((m) => m.id))]),
  );
  const rows: KitRows = [];

  for (const [position, item] of items.entries()) {
    if (
      !item ||
      typeof item.kindId !== 'string' ||
      typeof item.modelId !== 'string' ||
      typeof item.quantity !== 'string'
    ) {
      return { ok: false, error: `Строка ${position + 1}: неверные данные` };
    }
    const models = kinds.get(item.kindId);
    if (!models || (item.modelId && !models.has(item.modelId))) {
      return {
        ok: false,
        error: `Строка ${position + 1}: выберите вид и марку из справочника`,
      };
    }
    const text = item.quantity.trim();
    const quantity = text === '' ? null : Number(text);
    if (
      quantity !== null &&
      (!Number.isInteger(quantity) || quantity <= 0 || quantity > 2147483647)
    ) {
      return {
        ok: false,
        error: `Строка ${position + 1}: кол-во — целое число больше нуля или пусто`,
      };
    }
    rows.push({
      kindId: item.kindId,
      modelId: item.modelId || null,
      quantity,
      position,
    });
  }

  return { ok: true, name: cleanEquipmentName(name), rows };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2002'
  );
}

export async function createEquipmentKit(
  name: string,
  items: KitDraftItem[],
): Promise<ActionResult> {
  const user = await requireUser();
  if (!canEdit(user)) {
    return { ok: false, error: 'Только просмотр: добавлять комплекты нельзя' };
  }

  const kit = await parseKit(name, items);
  if (!kit.ok) return kit;

  try {
    await prisma.equipmentKit.create({
      data: { name: kit.name, items: { createMany: { data: kit.rows } } },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: 'Комплект с таким названием уже существует' };
    }
    throw error;
  }

  refresh();
  return { ok: true };
}

export async function updateEquipmentKit(
  id: string,
  name: string,
  items: KitDraftItem[],
): Promise<ActionResult> {
  const user = await requireUser();
  if (!canEdit(user)) {
    return { ok: false, error: 'Только просмотр: менять комплекты нельзя' };
  }
  if (typeof id !== 'string') return { ok: false, error: 'Комплект не найден' };

  const kit = await parseKit(name, items);
  if (!kit.ok) return kit;

  try {
    await prisma.$transaction([
      prisma.equipmentKitItem.deleteMany({ where: { kitId: id } }),
      prisma.equipmentKit.update({
        where: { id },
        data: { name: kit.name, items: { createMany: { data: kit.rows } } },
      }),
    ]);
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: 'Комплект с таким названием уже существует' };
    }
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2025'
    ) {
      return { ok: false, error: 'Комплект не найден' };
    }
    throw error;
  }

  refresh();
  return { ok: true };
}

export async function deleteEquipmentKit(id: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!canEdit(user)) {
    return { ok: false, error: 'Только просмотр: удалять комплекты нельзя' };
  }
  if (typeof id !== 'string') return { ok: false, error: 'Комплект не найден' };

  await prisma.equipmentKit.deleteMany({ where: { id } });

  refresh();
  return { ok: true };
}

export async function addCatalogItem(
  kind: string,
  model: string,
  unit: string,
): Promise<ActionResult> {
  const user = await requireUser();
  if (!canEdit(user)) {
    return { ok: false, error: 'Только просмотр: менять справочник нельзя' };
  }
  if (
    typeof kind !== 'string' ||
    typeof model !== 'string' ||
    typeof unit !== 'string'
  ) {
    return { ok: false, error: 'Неверные данные' };
  }

  const kindName = cleanEquipmentName(kind);
  const modelName = cleanEquipmentName(model);
  if (!kindName) return { ok: false, error: 'Укажите вид' };

  const catalog = await prisma.equipmentKind.findMany({
    select: {
      id: true,
      name: true,
      models: { select: { name: true } },
    },
  });
  const existing = catalog.find(
    (item) => equipmentKey(item.name) === equipmentKey(kindName),
  );

  if (existing && !modelName) {
    return { ok: false, error: 'Такой вид уже есть: укажите марку' };
  }
  if (
    existing?.models.some(
      (item) => equipmentKey(item.name) === equipmentKey(modelName),
    )
  ) {
    return { ok: false, error: 'Такая марка у этого вида уже есть' };
  }
  const unitName = cleanEquipmentName(unit);
  if (!existing && !unitName) {
    return { ok: false, error: 'Новый вид: укажите ед. изм.' };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const kindId =
        existing?.id ??
        (
          await tx.equipmentKind.create({
            data: { name: kindName, unit: unitName },
            select: { id: true },
          })
        ).id;
      if (modelName) {
        await tx.equipmentModel.create({
          data: { kindId, name: modelName },
        });
      }
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: 'Такое название уже есть в справочнике' };
    }
    throw error;
  }

  refresh();
  return { ok: true };
}

export async function updateCatalogUnit(
  kindId: string,
  unit: string,
): Promise<ActionResult> {
  const user = await requireUser();
  if (!canEdit(user)) {
    return { ok: false, error: 'Только просмотр: менять справочник нельзя' };
  }
  if (typeof kindId !== 'string' || typeof unit !== 'string') {
    return { ok: false, error: 'Неверные данные' };
  }

  const unitName = cleanEquipmentName(unit);
  if (!unitName) return { ok: false, error: 'Укажите ед. изм.' };

  const result = await prisma.equipmentKind.updateMany({
    where: { id: kindId },
    data: { unit: unitName },
  });
  if (result.count === 0) return { ok: false, error: 'Вид не найден' };

  refresh();
  return { ok: true };
}

/// Категория вида по названию: уже заведённую (с точностью до equipmentKey)
/// берём, новую создаём на лету, пустое название — вид без категории.
/// Категории без видов после этого удаляем, чтобы список не зарастал.
export async function updateKindCategory(
  kindId: string,
  category: string,
): Promise<ActionResult> {
  const user = await requireUser();
  if (!canEdit(user)) {
    return { ok: false, error: 'Только просмотр: менять справочник нельзя' };
  }
  if (typeof kindId !== 'string' || typeof category !== 'string') {
    return { ok: false, error: 'Неверные данные' };
  }

  const name = cleanEquipmentName(category);

  try {
    const found = await prisma.$transaction(async (tx) => {
      let categoryId: string | null = null;
      if (name) {
        const categories = await tx.equipmentCategory.findMany({
          select: { id: true, name: true },
        });
        categoryId =
          categories.find(
            (item) => equipmentKey(item.name) === equipmentKey(name),
          )?.id ??
          (
            await tx.equipmentCategory.create({
              data: { name },
              select: { id: true },
            })
          ).id;
      }
      const result = await tx.equipmentKind.updateMany({
        where: { id: kindId },
        data: { categoryId },
      });
      await tx.equipmentCategory.deleteMany({ where: { kinds: { none: {} } } });
      return result.count > 0;
    });
    if (!found) return { ok: false, error: 'Вид не найден' };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: 'Такая категория уже есть' };
    }
    throw error;
  }

  refresh();
  return { ok: true };
}

export async function updateCatalogName(
  kindId: string,
  modelId: string,
  name: string,
): Promise<ActionResult> {
  const user = await requireUser();
  if (!canEdit(user)) {
    return { ok: false, error: 'Только просмотр: менять справочник нельзя' };
  }
  if (
    typeof kindId !== 'string' ||
    typeof modelId !== 'string' ||
    typeof name !== 'string'
  ) {
    return { ok: false, error: 'Неверные данные' };
  }

  const cleaned = cleanEquipmentName(name);
  if (!cleaned) {
    return { ok: false, error: modelId ? 'Укажите марку' : 'Укажите вид' };
  }

  const entries = modelId
    ? await prisma.equipmentModel.findMany({
        where: { kindId },
        select: { id: true, name: true },
      })
    : await prisma.equipmentKind.findMany({
        select: { id: true, name: true },
      });
  const targetId = modelId || kindId;
  if (!entries.some((entry) => entry.id === targetId)) {
    return { ok: false, error: modelId ? 'Марка не найдена' : 'Вид не найден' };
  }
  if (
    entries.some(
      (entry) =>
        entry.id !== targetId &&
        equipmentKey(entry.name) === equipmentKey(cleaned),
    )
  ) {
    return {
      ok: false,
      error: modelId
        ? 'Такая марка у этого вида уже есть'
        : 'Такой вид уже есть',
    };
  }

  try {
    const result = modelId
      ? await prisma.equipmentModel.updateMany({
          where: { id: modelId, kindId },
          data: { name: cleaned },
        })
      : await prisma.equipmentKind.updateMany({
          where: { id: kindId },
          data: { name: cleaned },
        });
    if (result.count === 0) {
      return {
        ok: false,
        error: modelId ? 'Марка не найдена' : 'Вид не найден',
      };
    }
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: 'Такое название уже есть в справочнике' };
    }
    throw error;
  }

  refresh();
  return { ok: true };
}

export async function deleteCatalogItem(
  kindId: string,
  modelId: string,
): Promise<ActionResult> {
  const user = await requireUser();
  if (!canEdit(user)) {
    return { ok: false, error: 'Только просмотр: менять справочник нельзя' };
  }
  if (typeof kindId !== 'string' || typeof modelId !== 'string') {
    return { ok: false, error: 'Неверные данные' };
  }

  try {
    if (modelId) {
      await prisma.equipmentModel.deleteMany({
        where: { id: modelId, kindId },
      });
    } else {
      await prisma.equipmentKind.deleteMany({ where: { id: kindId } });
    }
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2003'
    ) {
      return {
        ok: false,
        error:
          'Нельзя удалить: есть в спецификациях, комплектах или у вида есть марки',
      };
    }
    throw error;
  }

  refresh();
  return { ok: true };
}
