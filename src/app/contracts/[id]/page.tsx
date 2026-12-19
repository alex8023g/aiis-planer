import dayjs from 'dayjs';
import { ArrowLeft, Download, Pencil } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { FileBadge } from '@/components/forContractsPage/FileBadge';
import { Header } from '@/components/Header';
import { buttonVariants } from '@/components/ui/button';
import { formatSize, openHref } from '@/lib/contract-files';
import {
  contractSourceLabels,
  MANUAL_SHEET,
  REGISTRY_YEAR,
} from '@/lib/contract-sources';
import { getContract, type ContractDetail } from '@/lib/contracts';
import { canEdit, requireUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

const money = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 2,
});

const date = (value: Date | null) =>
  value ? dayjs(value).format('DD.MM.YYYY') : null;

const muted = 'text-neutral-500 dark:text-neutral-400';

const section =
  'rounded-xl border border-neutral-200 bg-white p-4 shadow-sm sm:p-6 dark:border-neutral-800 dark:bg-neutral-900';

/// Строка «подпись — значение». Пустые значения показываем прочерком, а не
/// прячем: по странице договора видно, чего в реестре не хватает.
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className='grid gap-1 sm:grid-cols-[12rem_1fr] sm:gap-4'>
      <dt className={muted}>{label}</dt>
      <dd className='min-w-0 break-words'>{children ?? '—'}</dd>
    </div>
  );
}

/// Функция, а не компонент: Field ставит прочерк только вместо null, а
/// элемент <Amount /> не null, даже когда рисовать нечего.
function amount(contract: ContractDetail): ReactNode {
  const notes = [contract.amountNote, contract.vatNote].filter(Boolean);

  if (contract.amount === null) return notes.length ? notes.join(', ') : null;

  return (
    <>
      <span className='font-medium'>{money.format(contract.amount)}</span>
      {notes.length > 0 && <span className={muted}> · {notes.join(', ')}</span>}
    </>
  );
}

/// Исходная строка реестра — ячейки без заголовков, как их отдал разбор книги
/// (см. Contract.raw в схеме). Нужна, чтобы сверить поля с реестром.
function RawRow({ raw }: { raw: ContractDetail['raw'] }) {
  const cells =
    raw &&
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    Array.isArray(raw.cells)
      ? raw.cells
      : null;

  if (!cells) {
    return (
      <pre className='overflow-x-auto text-xs'>
        {JSON.stringify(raw, null, 2)}
      </pre>
    );
  }

  return (
    <ol className='space-y-1'>
      {cells.map((cell, index) => (
        <li key={index} className='flex gap-3'>
          <span className={`w-6 shrink-0 text-right ${muted}`}>
            {index + 1}
          </span>
          <span className='min-w-0 break-words'>
            {cell === '' || cell === null ? '—' : String(cell)}
          </span>
        </li>
      ))}
    </ol>
  );
}

export default async function ContractPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const contract = await getContract(id);

  if (!contract) notFound();

  /// Правка живёт в диалоге на странице списка (?contract=<id>&edit=1), а
  /// список показывает только год REGISTRY_YEAR: договору другого года ссылка
  /// открыла бы список без диалога.
  const editable = canEdit(user) && contract.registryYear === REGISTRY_YEAR;
  /// Возвращаемся к списку с выделенной строкой этого договора.
  const back = `/contracts?contract=${contract.id}`;

  return (
    <div className='min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100'>
      <Header
        user={user}
        current='contracts'
        title={`Договор ${contract.number}`}
        action={
          <>
            <Link
              href={back}
              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            >
              <ArrowLeft />
              Договоры
            </Link>
            {editable && (
              <Link
                href={`${back}&edit=1`}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <Pencil />
                Редактировать
              </Link>
            )}
          </>
        }
      />
      <main className='mx-auto flex max-w-5xl flex-col gap-6 p-6 sm:p-10'>
        <section className={section}>
          <dl className='space-y-3 text-sm'>
            <Field label='Номер'>{contract.number}</Field>
            <Field label='Реестр'>
              {contractSourceLabels[contract.source]}, {contract.registryYear}
            </Field>
            <Field label='Дата подписания'>{date(contract.signedAt)}</Field>
            <Field label='Контрагент'>{contract.counterparty || null}</Field>
            <Field label='Объект'>{contract.objectName}</Field>
            <Field label='Предмет'>
              {contract.subject ? (
                <span className='whitespace-pre-line'>{contract.subject}</span>
              ) : null}
            </Field>
            <Field label='Сумма'>{amount(contract)}</Field>
            <Field label='Начало'>{date(contract.startsAt)}</Field>
            <Field label='Срок до'>{date(contract.endsAt)}</Field>
            <Field label='Срок текстом'>{contract.termText}</Field>
            <Field label='Статус'>{contract.statusText}</Field>
            <Field label='Состояние оригинала'>{contract.originalState}</Field>
            <Field label='Допсоглашение'>{contract.dsNote}</Field>
          </dl>
        </section>

        {contract.stages.length > 0 && (
          <section className={section}>
            <h2 className='mb-3 text-lg font-semibold tracking-tight'>Этапы</h2>
            <div className='overflow-x-auto'>
              <table className='w-full text-left text-sm'>
                <thead className={`text-xs ${muted}`}>
                  <tr className='border-b border-neutral-200 dark:border-neutral-800'>
                    <th className='py-2 pr-4 font-medium'>№</th>
                    <th className='py-2 pr-4 font-medium'>Этап</th>
                    <th className='py-2 pr-4 font-medium'>Сумма</th>
                    <th className='py-2 pr-4 font-medium'>Срок</th>
                    <th className='py-2 pr-4 font-medium'>Закрыт</th>
                    <th className='py-2 font-medium'>Статус</th>
                  </tr>
                </thead>
                <tbody>
                  {contract.stages.map((stage) => (
                    <tr
                      key={stage.id}
                      className='border-b border-neutral-200 align-top last:border-0 dark:border-neutral-800'
                    >
                      <td className={`py-2 pr-4 ${muted}`}>{stage.no}</td>
                      <td className='py-2 pr-4'>{stage.name}</td>
                      <td className='py-2 pr-4 whitespace-nowrap'>
                        {stage.amount === null
                          ? '—'
                          : money.format(stage.amount)}
                      </td>
                      <td className='py-2 pr-4 whitespace-nowrap'>
                        {date(stage.dueAt) ?? '—'}
                      </td>
                      <td className='py-2 pr-4 whitespace-nowrap'>
                        {date(stage.closedAt) ?? '—'}
                      </td>
                      <td className={`min-w-24 py-2 ${muted}`}>
                        {stage.statusText ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className={section}>
          <h2 className='mb-3 text-lg font-semibold tracking-tight'>Файлы</h2>
          {contract.files.length === 0 ? (
            <p className={`text-sm ${muted}`}>Файлов нет.</p>
          ) : (
            <ul className='space-y-2 text-sm'>
              {contract.files.map((file) => {
                const href = `/api/contracts/files/${file.id}`;
                const open = openHref(file);

                return (
                  <li key={file.id} className='flex items-center gap-3'>
                    <FileBadge fileName={file.fileName} />
                    <a
                      href={open ?? href}
                      {...(open && {
                        target: '_blank',
                        rel: 'noopener noreferrer',
                      })}
                      className='min-w-0 flex-1 truncate underline-offset-2 hover:underline'
                    >
                      {file.fileName}
                    </a>
                    <span
                      className={`hidden whitespace-nowrap sm:inline ${muted}`}
                    >
                      {formatSize(file.size)} · {date(file.createdAt)}
                      {file.uploadedBy && ` · ${file.uploadedBy}`}
                    </span>
                    <a
                      href={href}
                      title='Скачать'
                      aria-label={`Скачать ${file.fileName}`}
                      className='shrink-0 rounded p-1 text-neutral-400 hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-500 dark:hover:bg-neutral-800 dark:hover:text-neutral-100'
                    >
                      <Download className='size-3.5' />
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={section}>
          {/* У заведённых руками договоров строки реестра нет — raw пустой. */}
          {contract.sourceSheet === MANUAL_SHEET ? (
            <p className={`text-sm ${muted}`}>
              Договор заведён вручную, не из реестра.
            </p>
          ) : (
            <details className='text-sm'>
              <summary className={`cursor-pointer select-none ${muted}`}>
                Строка реестра: лист «{contract.sourceSheet}», строка{' '}
                {contract.sourceRow}
              </summary>
              <div className='mt-3'>
                <RawRow raw={contract.raw} />
              </div>
            </details>
          )}
        </section>
      </main>
    </div>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const contract = await getContract(id);

  return { title: contract ? `Договор ${contract.number}` : 'Договор' };
}
