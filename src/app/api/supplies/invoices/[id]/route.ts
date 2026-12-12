import { BUCKET, minio } from '@/lib/minio';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/session';

/// Счета поставок отдаёт приложение, а не MinIO напрямую — по тем же причинам,
/// что и сканы договоров (см. src/app/api/contracts/files/[id]/route.ts).
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();

  if (!user) {
    return new Response('Требуется вход', { status: 401 });
  }

  const { id } = await params;
  /// ?inline=1 — открыть во вкладке (PDF, картинки), без него — скачать.
  const inline = new URL(request.url).searchParams.get('inline') === '1';

  const file = await prisma.supplyInvoice.findUnique({
    where: { id },
    select: { objectKey: true, fileName: true, contentType: true, size: true },
  });

  if (!file) {
    return new Response('Файл не найден', { status: 404 });
  }

  const stream = await minio.getObject(BUCKET, file.objectKey);

  return new Response(stream as unknown as ReadableStream, {
    headers: {
      'Content-Type': file.contentType,
      'Content-Length': String(file.size),
      /// filename* с кодировкой UTF-8: имена файлов русские, а голый
      /// filename= по RFC 6266 допускает только latin1.
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(
        file.fileName,
      )}`,
      /// Файл открывается на нашем домене, поэтому браузеру нельзя угадывать
      /// тип по содержимому: иначе загруженный «PDF» мог бы выполниться как HTML.
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
