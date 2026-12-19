import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { PrismaClient } from '../../src/generated/prisma/client';
import warehouse from './data/warehouse-epr.json';

const DEFAULT_CATEGORY = 'Прочее';

type Row = {
  sourceNo: number;
  name: string;
  model: string | null;
  fullName: string;
  category: string;
  quantityRaw: string;
};

type Parsed = {
  quantity: number | null;
  unit: string | null;
  inRepair: number;
};

/// Разбирает только однозначные записи кол-ва из книги: «5», «5шт», «3 упак»,
/// «21шт+5 в ремонт», «1 в ремонт». Составные («4 упак+50ШТ», «3+3») не
/// угадываются — у них quantity null, а запись остаётся в quantityRaw.
export function parseQuantity(raw: string): Parsed {
  const text = raw.trim().toLowerCase().replace(/\.$/, '');
  const none: Parsed = { quantity: null, unit: null, inRepair: 0 };

  const plain = /^(\d+)\s*(шт|упак|м)?$/.exec(text);

  if (plain) {
    return { quantity: Number(plain[1]), unit: plain[2] ?? null, inRepair: 0 };
  }

  const withRepair = /^(\d+)\s*(шт)?\s*\+\s*(\d+)\s*в ремонт$/.exec(text);

  if (withRepair) {
    return {
      quantity: Number(withRepair[1]),
      unit: withRepair[2] ?? null,
      inRepair: Number(withRepair[3]),
    };
  }

  const allInRepair = /^(\d+)\s*-?\s*в ремонт$/.exec(text);

  if (allInRepair) {
    return { quantity: 0, unit: null, inRepair: Number(allInRepair[1]) };
  }

  return none;
}

/// Остатки склада ЭПР из инвентаризации
/// (docs/excel_examples/Инвентаризация склада ЭПР 2026.12.11.xlsx). Строки,
/// что уже есть (по № в книге), не трогает — правки в базе не затираются.
/// Исключения: категория — строкам, оставшимся с «Прочее» от миграции, сид
/// проставляет её из книги; наименование — строкам, у которых оно всё ещё
/// равно полному (так было до краткого), сид ставит краткое; модель —
/// строкам, у которых её ещё нет. Возвращает, сколько строк добавлено.
export async function seedWarehouse(prisma: PrismaClient): Promise<number> {
  const rows = warehouse as Row[];

  const { count } = await prisma.warehouseItem.createMany({
    data: rows.map((row) => ({
      sourceNo: row.sourceNo,
      name: row.name,
      model: row.model,
      fullName: row.fullName,
      category: row.category,
      quantityRaw: row.quantityRaw,
      ...parseQuantity(row.quantityRaw),
    })),
    skipDuplicates: true,
  });

  for (const row of rows) {
    if (row.model === null) continue;

    await prisma.warehouseItem.updateMany({
      where: { sourceNo: row.sourceNo, model: null },
      data: { model: row.model },
    });
  }

  for (const row of rows) {
    if (row.name === row.fullName) continue;

    await prisma.warehouseItem.updateMany({
      where: { sourceNo: row.sourceNo, name: row.fullName },
      data: { name: row.name },
    });
  }

  const byCategory = Map.groupBy(rows, (row) => row.category);

  for (const [category, items] of byCategory) {
    if (category === DEFAULT_CATEGORY) continue;

    await prisma.warehouseItem.updateMany({
      where: {
        sourceNo: { in: items.map((item) => item.sourceNo) },
        category: DEFAULT_CATEGORY,
      },
      data: { category },
    });
  }

  return count;
}

async function main() {
  await import('dotenv/config');

  const { PrismaPg } = await import('@prisma/adapter-pg');
  const { PrismaClient: Client } =
    await import('../../src/generated/prisma/client');

  const prisma = new Client({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });

  try {
    console.log(`seeded ${await seedWarehouse(prisma)} warehouse items`);
  } finally {
    await prisma.$disconnect();
  }
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
