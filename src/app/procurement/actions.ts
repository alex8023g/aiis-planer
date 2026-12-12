'use server';

import { refresh } from 'next/cache';

import { SupplyStatus } from '@/generated/prisma/enums';
import { allowedFileTypes, MAX_FILE_SIZE } from '@/lib/contract-files';
import {
  BUCKET,
  deliveryReceiptObjectKey,
  ensureBucket,
  invoiceObjectKey,
  minio,
} from '@/lib/minio';
import { prisma } from '@/lib/prisma';
import { hasProjectAccess, requireProcurementEditor } from '@/lib/projects';
import { getPurchaseLines } from '@/lib/purchase-equipment';
import { canEdit, requireUser } from '@/lib/session';
import { cancellableSupplyStatuses } from '@/lib/supply-cancel';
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
/// (статус «Не начато»), а в ней — по позиции закупки на каждую выбранную
/// строку, с кол-вом — итогом по спецификациям всех проектов закупки.
/// Позиция, что уже есть в закупке без поставки, входит в поставку как есть:
/// закупка хранит своё кол-во. Если у позиции поставка уже есть, ничего не
/// пишется — перезаписать чужую поставку нельзя.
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

  const allowed = await requireProcurementEditor([procurementId]);

  if (!allowed.ok) return allowed;

  const lines = await getPurchaseLines(
    procurement.projects.map(({ id }) => id),
    picks,
  );

  if (lines.length === 0) {
    return { ok: false, error: 'Строки не найдены — обновите страницу' };
  }

  const result = await prisma.$transaction(
    async (tx): Promise<ActionResult> => {
      const existing = await tx.purchaseEquipmentItem.findMany({
        where: { procurementId },
        select: {
          id: true,
          kindId: true,
          modelId: true,
          position: true,
          supplyId: true,
        },
      });
      const byKey = new Map(
        existing.map((item) => [`${item.kindId}:${item.modelId ?? ''}`, item]),
      );
      let position =
        existing.reduce((max, item) => Math.max(max, item.position), -1) + 1;
      const toCreate: {
        procurementId: string;
        kindId: string;
        modelId: string | null;
        quantity: number | null;
        position: number;
      }[] = [];
      const toLink: string[] = [];

      /// Сначала читаем и проверяем всё, и только потом пишем: поставка не
      /// должна остаться пустой, если часть позиций занята.
      for (const line of lines) {
        const found = byKey.get(`${line.kindId}:${line.modelId ?? ''}`);

        if (!found) {
          toCreate.push({ procurementId, ...line, position: position++ });
        } else if (found.supplyId === null) {
          toLink.push(found.id);
        } else {
          return {
            ok: false,
            error: 'У части позиций поставка уже есть — обновите страницу',
          };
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

/// Отменить закупку по поставке: поставка удаляется вместе с её позициями
/// закупки — связь с поставкой каскадная, база удалит их сама. Отменить можно
/// только до оплаты счёта.
export async function cancelSupply(supplyId: string): Promise<ActionResult> {
  const supply = await prisma.supply.findUnique({
    where: { id: supplyId },
    select: {
      status: true,
      purchaseItems: { select: { procurementId: true } },
    },
  });

  if (!supply) return { ok: false, error: 'Поставка не найдена' };
  if (!cancellableSupplyStatuses.includes(supply.status)) {
    return { ok: false, error: 'На этом этапе закупку отменить нельзя' };
  }

  const allowed = await requireProcurementEditor(
    supply.purchaseItems.map((item) => item.procurementId),
  );

  if (!allowed.ok) return allowed;

  await prisma.supply.delete({ where: { id: supplyId } });

  refresh();

  return { ok: true };
}

/// Сменить статус поставки. Поставка общая для позиций закупок с разными
/// проектами, поэтому доступ проверяется к каждому из них: менять статус вправе
/// только тот, кто может менять все эти проекты.
export async function updateSupplyStatus(
  supplyId: string,
  status: SupplyStatus,
): Promise<ActionResult> {
  if (!Object.values(SupplyStatus).includes(status)) {
    return { ok: false, error: 'Неизвестный статус' };
  }

  const items = await prisma.purchaseEquipmentItem.findMany({
    where: { supplyId },
    select: { procurementId: true },
  });

  if (items.length === 0) return { ok: false, error: 'Поставка не найдена' };

  const allowed = await requireProcurementEditor(
    items.map((item) => item.procurementId),
  );

  if (!allowed.ok) return allowed;

  await prisma.supply.update({ where: { id: supplyId }, data: { status } });

  refresh();

  return { ok: true };
}

/// Сменить кол-во позиции закупки. Кол-во — целое больше нуля или null
/// («ещё не посчитали»), как и в спецификации. Закупка хранит своё кол-во, так
/// что спецификации проектов от правки не меняются.
export async function updatePurchaseQuantity(
  itemId: string,
  quantity: number | null,
): Promise<ActionResult> {
  if (quantity !== null && (!Number.isInteger(quantity) || quantity <= 0)) {
    return { ok: false, error: 'Кол-во — целое число больше нуля или пусто' };
  }
  if (!UUID.test(itemId)) return { ok: false, error: 'Позиция не найдена' };

  const item = await prisma.purchaseEquipmentItem.findUnique({
    where: { id: itemId },
    select: { procurementId: true },
  });

  if (!item) return { ok: false, error: 'Позиция не найдена' };

  const allowed = await requireProcurementEditor([item.procurementId]);

  if (!allowed.ok) return allowed;

  await prisma.purchaseEquipmentItem.update({
    where: { id: itemId },
    data: { quantity },
  });

  refresh();

  return { ok: true };
}

/// Загрузить счёт поставки в MinIO. Счёт один: новый файл заменяет прежний,
/// старый объект убирается из бакета. Проверки файла — те же, что у сканов
/// договоров; право — как у смены статуса поставки: закупки ищутся по её
/// позициям, менять может тот, кто может менять каждую.
export async function uploadSupplyInvoice(
  supplyId: string,
  formData: FormData,
): Promise<ActionResult> {
  const file = formData.get('file');

  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: 'Выберите файл' };
  }

  if (file.size > MAX_FILE_SIZE) {
    return { ok: false, error: 'Файл больше 25 МБ' };
  }

  if (!allowedFileTypes.has(file.type)) {
    return { ok: false, error: `Недопустимый тип файла: ${file.type || '—'}` };
  }

  const items = await prisma.purchaseEquipmentItem.findMany({
    where: { supplyId },
    select: { procurementId: true },
  });

  if (items.length === 0) return { ok: false, error: 'Поставка не найдена' };

  const allowed = await requireProcurementEditor(
    items.map((item) => item.procurementId),
  );

  if (!allowed.ok) return allowed;

  const user = await requireUser();

  await ensureBucket();

  const key = invoiceObjectKey(supplyId, file.name);
  const buffer = Buffer.from(await file.arrayBuffer());

  await minio.putObject(BUCKET, key, buffer, buffer.length, {
    'Content-Type': file.type,
  });

  let previousKey: string | null = null;

  try {
    const previous = await prisma.supplyInvoice.findUnique({
      where: { supplyId },
      select: { objectKey: true },
    });

    previousKey = previous?.objectKey ?? null;

    await prisma.supplyInvoice.upsert({
      where: { supplyId },
      create: {
        supplyId,
        objectKey: key,
        fileName: file.name,
        contentType: file.type,
        size: buffer.length,
        uploadedBy: user.email,
      },
      update: {
        objectKey: key,
        fileName: file.name,
        contentType: file.type,
        size: buffer.length,
        uploadedBy: user.email,
        createdAt: new Date(),
      },
    });
  } catch (error) {
    /// База не приняла строку — объект в бакете больше никому не нужен, и
    /// найти его потом будет нечем: ссылки на него нет нигде.
    await minio.removeObject(BUCKET, key).catch(() => {});
    throw error;
  }

  /// Старый счёт уже заменён в базе — объект никому не нужен. Ошибку глотаем:
  /// загрузка удалась, а осиротевший объект — меньшее зло, чем ложный отказ.
  if (previousKey) {
    await minio.removeObject(BUCKET, previousKey).catch(() => {});
  }

  refresh();

  return { ok: true };
}

/// Загрузить ТН/УПД поставки в MinIO. В отличие от счёта их у поставки
/// несколько: каждый файл — отдельная строка, прежние не трогаем. Файл один на
/// вызов — потолок тела запроса (bodySizeLimit) общий на все файлы. Тип не
/// ограничен: к ТН/УПД прикладывают что придётся; право — как у загрузки счёта.
export async function uploadDeliveryReceipt(
  supplyId: string,
  formData: FormData,
): Promise<ActionResult> {
  const file = formData.get('file');

  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: 'Выберите файл' };
  }

  if (file.size > MAX_FILE_SIZE) {
    return { ok: false, error: 'Файл больше 25 МБ' };
  }

  const items = await prisma.purchaseEquipmentItem.findMany({
    where: { supplyId },
    select: { procurementId: true },
  });

  if (items.length === 0) return { ok: false, error: 'Поставка не найдена' };

  const allowed = await requireProcurementEditor(
    items.map((item) => item.procurementId),
  );

  if (!allowed.ok) return allowed;

  const user = await requireUser();

  await ensureBucket();

  /// Браузер не всегда знает тип файла: без него Content-Type пустой.
  const contentType = file.type || 'application/octet-stream';
  const key = deliveryReceiptObjectKey(supplyId, file.name);
  const buffer = Buffer.from(await file.arrayBuffer());

  await minio.putObject(BUCKET, key, buffer, buffer.length, {
    'Content-Type': contentType,
  });

  try {
    await prisma.deliveryReceipt.create({
      data: {
        supplyId,
        objectKey: key,
        fileName: file.name,
        contentType,
        size: buffer.length,
        uploadedBy: user.email,
      },
    });
  } catch (error) {
    /// База не приняла строку — объект в бакете больше никому не нужен, и
    /// найти его потом будет нечем: ссылки на него нет нигде.
    await minio.removeObject(BUCKET, key).catch(() => {});
    throw error;
  }

  refresh();

  return { ok: true };
}

/// Удалить ТН/УПД поставки: объект в бакете и строку в базе. Право — как у
/// загрузки: менять может тот, кто может менять закупки поставки.
export async function deleteDeliveryReceipt(
  receiptId: string,
): Promise<ActionResult> {
  const receipt = await prisma.deliveryReceipt.findUnique({
    where: { id: receiptId },
    select: { objectKey: true, supplyId: true },
  });

  if (!receipt) return { ok: false, error: 'Файл не найден' };

  const items = await prisma.purchaseEquipmentItem.findMany({
    where: { supplyId: receipt.supplyId },
    select: { procurementId: true },
  });

  const allowed = await requireProcurementEditor(
    items.map((item) => item.procurementId),
  );

  if (!allowed.ok) return allowed;

  /// Сначала объект, потом строка: если упадёт удаление из бакета, ссылка
  /// останется рабочей. В обратном порядке получился бы файл-призрак.
  await minio.removeObject(BUCKET, receipt.objectKey);
  await prisma.deliveryReceipt.delete({ where: { id: receiptId } });

  refresh();

  return { ok: true };
}

/// Удалить счёт поставки: объект в бакете и строку в базе. Право — как у
/// загрузки счёта.
export async function deleteSupplyInvoice(
  invoiceId: string,
): Promise<ActionResult> {
  const invoice = await prisma.supplyInvoice.findUnique({
    where: { id: invoiceId },
    select: { objectKey: true, supplyId: true },
  });

  if (!invoice) return { ok: false, error: 'Файл не найден' };

  const items = await prisma.purchaseEquipmentItem.findMany({
    where: { supplyId: invoice.supplyId },
    select: { procurementId: true },
  });

  const allowed = await requireProcurementEditor(
    items.map((item) => item.procurementId),
  );

  if (!allowed.ok) return allowed;

  /// Сначала объект, потом строка: если упадёт удаление из бакета, ссылка
  /// останется рабочей. В обратном порядке получился бы файл-призрак.
  await minio.removeObject(BUCKET, invoice.objectKey);
  await prisma.supplyInvoice.delete({ where: { id: invoiceId } });

  refresh();

  return { ok: true };
}
