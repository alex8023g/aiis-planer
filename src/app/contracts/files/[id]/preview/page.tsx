import { Download } from 'lucide-react';
import { notFound, redirect } from 'next/navigation';

import { DocxPreview } from '@/components/forContractsPage/DocxPreview';
import { DOCX_TYPE, isPreviewable } from '@/lib/contract-files';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

/// Просмотр файла во вкладке по одному адресу для всех типов: .docx рисует
/// docx-preview, PDF и картинки показывает сам браузер внутри страницы. Типы,
/// которые показать нечем, отправляем на скачивание.
export default async function ContractFilePreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireUser();

  const { id } = await params;

  const file = await prisma.contractFile.findUnique({
    where: { id },
    select: { fileName: true, contentType: true },
  });

  if (!file) notFound();

  const src = `/api/contracts/files/${id}`;

  const isDocx = file.contentType === DOCX_TYPE;

  if (!isDocx && !isPreviewable(file.contentType)) redirect(src);

  return (
    <div className='flex min-h-screen flex-col bg-neutral-100 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100'>
      <header className='sticky top-0 z-10 flex items-center gap-3 border-b border-neutral-200 bg-white px-6 py-3 dark:border-neutral-800 dark:bg-neutral-900'>
        <h1 className='min-w-0 flex-1 truncate text-sm font-medium'>
          {file.fileName}
        </h1>
        <a
          href={src}
          className='flex items-center gap-1.5 rounded-md border border-neutral-200 px-3 py-1.5 text-sm hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800'
        >
          <Download className='size-3.5' />
          Скачать
        </a>
      </header>
      {isDocx ? (
        <DocxPreview src={src} />
      ) : file.contentType === 'application/pdf' ? (
        <iframe
          src={`${src}?inline=1`}
          title={file.fileName}
          className='min-h-0 w-full flex-1 border-0'
        />
      ) : (
        <div className='flex flex-1 items-center justify-center p-6'>
          {/* Картинка из закрытого роута: next/image её не оптимизирует. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`${src}?inline=1`}
            alt={file.fileName}
            className='max-h-full max-w-full object-contain'
          />
        </div>
      )}
    </div>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const file = await prisma.contractFile.findUnique({
    where: { id },
    select: { fileName: true },
  });

  return { title: file?.fileName ?? 'Файл' };
}
