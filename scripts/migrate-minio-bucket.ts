import { Client } from 'minio';

/// Переносит объекты из одного бакета MinIO в другой, по умолчанию из
/// `contracts` в `epr` (бакет переименовали, а MinIO переименовывать бакеты не
/// умеет). Ключи объектов не меняются, поэтому `ContractFile.objectKey` в базе
/// остаётся верным.
///
/// Копирование идёт на стороне сервера, файлы через машину со скриптом не
/// ходят. Уже перенесённые объекты (тот же ключ и размер) пропускаются, так что
/// запускать можно повторно. Исходный бакет не трогается, пока не передан
/// `--remove`: сначала проверьте новый, потом чистите старый.
///
/// Запуск из корня репозитория (ключи — из .env):
///     npm run minio:migrate-bucket
///     npm run minio:migrate-bucket -- --from contracts --to epr --remove
///     npm run minio:migrate-bucket -- --dry-run

const args = process.argv.slice(2);

function option(name: string, fallback: string): string {
  const index = args.indexOf(`--${name}`);

  return index === -1 ? fallback : (args[index + 1] ?? fallback);
}

const from = option('from', 'contracts');
const to = option('to', process.env.MINIO_BUCKET || 'epr');
const dryRun = args.includes('--dry-run');
const remove = args.includes('--remove');

const endPoint = process.env.MINIO_ENDPOINT;
const accessKey = process.env.MINIO_ACCESS_KEY;
const secretKey = process.env.MINIO_SECRET_KEY;

if (!endPoint || !accessKey || !secretKey) {
  throw new Error(
    'MINIO_ENDPOINT, MINIO_ACCESS_KEY или MINIO_SECRET_KEY не заданы',
  );
}

if (from === to) {
  throw new Error(`Бакеты совпадают: ${from}`);
}

const minio = new Client({
  endPoint,
  port: Number(process.env.MINIO_PORT ?? 9000),
  useSSL: process.env.MINIO_USE_SSL === 'true',
  accessKey,
  secretKey,
});

async function listKeys(bucket: string): Promise<Map<string, number>> {
  const keys = new Map<string, number>();

  for await (const item of minio.listObjectsV2(bucket, '', true)) {
    if (item.name) keys.set(item.name, item.size);
  }

  return keys;
}

async function main() {
  if (!(await minio.bucketExists(from))) {
    throw new Error(`Исходного бакета нет: ${from}`);
  }

  if (!dryRun && !(await minio.bucketExists(to))) {
    await minio.makeBucket(to);
    console.log(`Создан бакет ${to}`);
  }

  const source = await listKeys(from);
  const target = (await minio.bucketExists(to))
    ? await listKeys(to)
    : new Map<string, number>();
  let copied = 0;
  let skipped = 0;

  for (const [key, size] of source) {
    if (target.get(key) === size) {
      skipped++;
      continue;
    }

    console.log(`${dryRun ? '[dry-run] ' : ''}${from}/${key} → ${to}/${key}`);

    if (!dryRun) await minio.copyObject(to, key, `/${from}/${key}`);

    copied++;
  }

  console.log(
    `Объектов в ${from}: ${source.size}; перенесено: ${copied}; уже было в ${to}: ${skipped}`,
  );

  if (!remove || dryRun) return;

  /// Удаляем только то, что точно лежит в новом бакете: сверяем заново, а не
  /// верим счётчикам выше.
  const done = await listKeys(to);
  const missing = [...source].filter(([key, size]) => done.get(key) !== size);

  if (missing.length > 0) {
    throw new Error(
      `В ${to} не хватает ${missing.length} объектов, ${from} не очищен`,
    );
  }

  await minio.removeObjects(from, [...source.keys()]);
  await minio.removeBucket(from);
  console.log(`Бакет ${from} удалён`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
