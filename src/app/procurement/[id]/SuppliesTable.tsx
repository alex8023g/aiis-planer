'use client';

import { useRef, useState, useTransition } from 'react';

import {
  deleteDeliveryReceipt,
  deleteSupplyInvoice,
  updatePurchaseQuantity,
  updateSupplyStatus,
  uploadDeliveryReceipt,
  uploadSupplyInvoice,
} from '@/app/procurement/actions';
import { Button } from '@/components/ui/button';
import type { SupplyStatus } from '@/generated/prisma/enums';
import {
  acceptedFiles,
  formatSize,
  isPreviewable,
  MAX_FILE_SIZE,
} from '@/lib/contract-files';
import { cancellableSupplyStatuses } from '@/lib/supply-cancel';
import type { ActionResult } from '@/lib/types';
import { Check, Pencil, Trash2 } from 'lucide-react';

import { CancelSupplyDialog } from './CancelSupplyDialog';

/// Данные для показа: подписи статусов уже подставлены на сервере, чтобы
/// клиентский код не тянул за собой prisma из lib/purchase-equipment.
export type SupplyDisplayGroup = {
  supplyId: string;
  supplier: string;
  status: SupplyStatus;
  statusLabel: string;
  /// Счёт поставки; отдаётся через /api/supplies/invoices/<id>. null —
  /// счёт ещё не загружен.
  invoice: { id: string; fileName: string; contentType: string } | null;
  /// ТН/УПД поставки; скачиваются через /api/supplies/delivery-receipts/<id>.
  /// Их может быть несколько.
  deliveryReceipts: { id: string; fileName: string }[];
  rows: {
    key: string;
    /// Позиция закупки, если строка состоит ровно из одной: её кол-во можно
    /// править.
    itemId: string | null;
    kind: string;
    model: string | null;
    quantity: number | null;
    unit: string;
    category: string | null;
  }[];
};

export type StatusOption = { value: SupplyStatus; label: string };

/// Список статусов поставки. Значение приходит с сервера как есть; пока идёт
/// запрос, показываем выбранное, а при ошибке возвращаем прежнее.
function StatusSelect({
  supplyId,
  status,
  options,
}: {
  supplyId: string;
  status: SupplyStatus;
  options: StatusOption[];
}) {
  const [value, setValue] = useState(status);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function change(next: SupplyStatus) {
    setValue(next);
    startTransition(async () => {
      const result = await updateSupplyStatus(supplyId, next);

      if (result.ok) {
        setError(null);
      } else {
        setError(result.error);
        setValue(status);
      }
    });
  }

  return (
    <div>
      <select
        aria-label='Статус поставки'
        value={value}
        disabled={isPending}
        onChange={(event) => change(event.target.value as SupplyStatus)}
        className='w-full rounded border border-neutral-300 bg-transparent px-1 py-0.5 dark:border-neutral-700 dark:bg-neutral-900'
      >
        {options.map(({ value: optionValue, label }) => (
          <option key={optionValue} value={optionValue}>
            {label}
          </option>
        ))}
      </select>
      {error && <p className='text-xs text-red-600'>{error}</p>}
    </div>
  );
}

/// Кол-во позиции закупки: целое больше нуля или пусто. Сохраняется, когда
/// поле теряет фокус или нажат Enter; при ошибке возвращается прежнее значение.
function QuantityInput({
  itemId,
  quantity,
}: {
  itemId: string;
  quantity: number | null;
}) {
  const initial = quantity === null ? '' : String(quantity);
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function save() {
    const text = value.trim();

    if (text === initial) return;

    const next = text === '' ? null : Number(text);

    startTransition(async () => {
      const result = await updatePurchaseQuantity(itemId, next);

      if (result.ok) {
        setError(null);
      } else {
        setError(result.error);
        setValue(initial);
      }
    });
  }

  return (
    <div>
      <input
        aria-label='Кол-во'
        inputMode='numeric'
        value={value}
        disabled={isPending}
        onChange={(event) => setValue(event.target.value)}
        onBlur={save}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
        className='w-full rounded border border-neutral-300 bg-transparent px-1 py-0.5 text-center dark:border-neutral-700'
      />
      {error && <p className='text-xs text-red-600'>{error}</p>}
    </div>
  );
}

/// Поле загрузки файлов: файл можно перетащить или выбрать кликом. Каждый файл
/// уходит на сервер отдельным запросом и сразу — потолок тела запроса общий на
/// все файлы. После успеха файл появляется в ячейке через refresh.
function FileDrop({
  ariaLabel,
  hint,
  accept,
  multiple = false,
  onUpload,
}: {
  ariaLabel: string;
  /// Подпись в покое.
  hint: string;
  /// Фильтр окна выбора файла; без него — любые файлы.
  accept?: string;
  multiple?: boolean;
  onUpload: (formData: FormData) => Promise<ActionResult>;
}) {
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  function upload(list: FileList | null) {
    const files = Array.from(list ?? []).slice(0, multiple ? undefined : 1);

    if (files.length === 0 || isPending) return;

    /// Больше bodySizeLimit сервер оборвал бы без внятного текста, поэтому
    /// размер проверяется до отправки — как в диалоге договора.
    if (files.some((file) => file.size > MAX_FILE_SIZE)) {
      setError(`Больше ${formatSize(MAX_FILE_SIZE)}`);
      return;
    }

    startTransition(async () => {
      for (const file of files) {
        const formData = new FormData();

        formData.append('file', file);

        const result = await onUpload(formData);

        if (!result.ok) {
          setError(`${file.name}: ${result.error}`);
          return;
        }
      }

      setError(null);
    });
  }

  return (
    <div>
      <div
        role='button'
        tabIndex={0}
        aria-label={ariaLabel}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          upload(event.dataTransfer.files);
        }}
        className={`cursor-pointer rounded border border-dashed px-2 py-1.5 text-center text-xs ${
          over
            ? 'border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300'
            : 'border-neutral-300 text-neutral-500 hover:border-neutral-400 dark:border-neutral-700'
        } ${isPending ? 'pointer-events-none opacity-60' : ''}`}
      >
        {isPending ? 'Загрузка…' : hint}
      </div>
      <input
        ref={inputRef}
        type='file'
        accept={accept}
        multiple={multiple}
        className='hidden'
        onChange={(event) => {
          upload(event.target.files);
          /// Сброс, чтобы повторный выбор того же файла снова вызвал onChange.
          event.target.value = '';
        }}
      />
      {error && <p className='mt-1 text-xs text-red-600'>{error}</p>}
    </div>
  );
}

/// Файл в ячейке (счёт или ТН/УПД): ссылка на файл (newTab — открыть во
/// вкладке, а не скачать), а в режиме правки — корзина рядом. Удаление сразу, с подтверждением: файл лежит отдельно от
/// остальных правок таблицы, и «Готово» его всё равно не вернуло бы.
function FileLink({
  href,
  newTab = false,
  fileName,
  editing,
  onDelete,
}: {
  href: string;
  newTab?: boolean;
  fileName: string;
  editing: boolean;
  onDelete: () => Promise<ActionResult>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function remove() {
    if (!window.confirm(`Удалить файл «${fileName}»?`)) return;

    startTransition(async () => {
      const result = await onDelete();

      setError(result.ok ? null : result.error);
    });
  }

  return (
    <div>
      <div className='flex items-start gap-1'>
        <a
          href={href}
          {...(newTab && { target: '_blank', rel: 'noopener noreferrer' })}
          className='min-w-0 flex-1 break-all text-blue-600 hover:underline dark:text-blue-400'
        >
          {fileName}
        </a>
        {editing && (
          <Button
            type='button'
            variant='ghost'
            size='icon-sm'
            aria-label={`Удалить ${fileName}`}
            disabled={isPending}
            onClick={remove}
          >
            <Trash2 />
          </Button>
        )}
      </div>
      {error && <p className='text-xs text-red-600'>{error}</p>}
    </div>
  );
}

/// Таблица поставок. «Редактировать» включает режим, где статус каждой
/// поставки выбирается из списка, а кол-во позиции вводится в поле; всё
/// сохраняется сразу.
export function SuppliesTable({
  groups,
  statusOptions,
  canEdit,
}: {
  groups: SupplyDisplayGroup[];
  statusOptions: StatusOption[];
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [selectedSupplyId, setSelectedSupplyId] = useState<string | null>(null);
  const selectedGroup = groups.find(
    (group) => group.supplyId === selectedSupplyId,
  );
  const canCancel =
    editing &&
    canEdit &&
    selectedGroup !== undefined &&
    cancellableSupplyStatuses.includes(selectedGroup.status);

  function toggleEditing() {
    setEditing((value) => !value);
    setSelectedSupplyId(null);
  }

  return (
    <section className='overflow-x-auto rounded border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900'>
      <div className='mb-2 flex items-center justify-between gap-2'>
        <h2 className='text-sm font-semibold'>Поставки</h2>
        <div className='flex items-center gap-2'>
          {canCancel && (
            <CancelSupplyDialog
              supplyId={selectedGroup.supplyId}
              supplier={selectedGroup.supplier}
              onCancelled={() => setSelectedSupplyId(null)}
            />
          )}
          {canEdit && (
            <Button
              type='button'
              variant={editing ? 'default' : 'outline'}
              size='sm'
              aria-pressed={editing}
              onClick={toggleEditing}
            >
              {editing ? <Check /> : <Pencil />}
              {editing ? 'Готово' : 'Редактировать'}
            </Button>
          )}
        </div>
      </div>
      <table className='w-full border-collapse text-sm'>
        <thead className='bg-neutral-100 dark:bg-neutral-800'>
          <tr>
            <th className='w-px px-2 py-1 text-center font-medium whitespace-nowrap'>
              №
            </th>
            <th className='px-2 py-1 text-left font-medium'>Наименование</th>
            <th className='px-2 py-1 text-left font-medium'>
              Марка / характеристика
            </th>
            <th className='w-28 px-2 py-1 text-center font-medium'>Кол-во</th>
            <th className='w-24 px-2 py-1 text-center font-medium'>Ед. изм.</th>
            <th className='px-2 py-1 text-left font-medium'>Категория</th>
            <th className='px-2 py-1 text-left font-medium'>Поставщик</th>
            <th className='w-48 px-2 py-1 text-left font-medium'>Счет</th>
            <th className='w-48 px-2 py-1 text-left font-medium'>ТН/УПД</th>
            {/* Ширина под самый длинный статус, чтобы таблица не прыгала, когда
                «Редактировать» заменяет подпись списком. */}
            <th className='w-64 px-2 py-1 text-left font-medium'>
              Статус поставки
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.map(
            (
              {
                supplyId,
                supplier,
                status,
                statusLabel,
                invoice,
                deliveryReceipts,
                rows,
              },
              group,
            ) => {
              /// Нумерация сквозная по всей таблице, а не по поставке.
              const offset = groups
                .slice(0, group)
                .reduce((sum, { rows }) => sum + rows.length, 0);

              return rows.map((row, index) => (
                <tr
                  key={`${supplyId}|${row.key}`}
                  className={`border-neutral-200 dark:border-neutral-800 ${
                    index === 0 ? 'border-t' : ''
                  } ${
                    selectedSupplyId === supplyId
                      ? 'bg-blue-50 dark:bg-blue-950/30'
                      : ''
                  }`}
                >
                  <td className='px-2 py-1 text-center'>
                    {offset + index + 1}
                  </td>
                  <td className='px-2 py-1'>{row.kind}</td>
                  <td className='px-2 py-1'>{row.model ?? '—'}</td>
                  <td className='px-2 py-1 text-center'>
                    {editing && canEdit && row.itemId ? (
                      <QuantityInput
                        key={`${row.itemId}:${row.quantity}`}
                        itemId={row.itemId}
                        quantity={row.quantity}
                      />
                    ) : (
                      (row.quantity ?? '—')
                    )}
                  </td>
                  <td className='px-2 py-1 text-center'>{row.unit}</td>
                  <td className='px-2 py-1'>{row.category ?? '—'}</td>
                  {index === 0 && (
                    <>
                      <td
                        rowSpan={rows.length}
                        className={`border-l border-neutral-200 px-2 py-1 align-middle dark:border-neutral-800 ${
                          editing && canEdit ? 'cursor-pointer select-none' : ''
                        }`}
                        onClick={
                          editing && canEdit
                            ? () =>
                                setSelectedSupplyId((current) =>
                                  current === supplyId ? null : supplyId,
                                )
                            : undefined
                        }
                      >
                        {supplier}
                      </td>
                      <td
                        rowSpan={rows.length}
                        className='w-48 border-l border-neutral-200 px-2 py-1 align-middle dark:border-neutral-800'
                      >
                        {invoice && (
                          <FileLink
                            href={
                              isPreviewable(invoice.contentType)
                                ? `/api/supplies/invoices/${invoice.id}?inline=1`
                                : `/api/supplies/invoices/${invoice.id}`
                            }
                            newTab={isPreviewable(invoice.contentType)}
                            fileName={invoice.fileName}
                            editing={editing && canEdit}
                            onDelete={() => deleteSupplyInvoice(invoice.id)}
                          />
                        )}
                        {editing && canEdit ? (
                          <div className={invoice ? 'mt-1' : ''}>
                            <FileDrop
                              ariaLabel='Загрузить счёт'
                              hint={
                                invoice
                                  ? 'Заменить: перетащите файл или нажмите'
                                  : 'Перетащите файл или нажмите'
                              }
                              accept={acceptedFiles}
                              onUpload={(formData) =>
                                uploadSupplyInvoice(supplyId, formData)
                              }
                            />
                          </div>
                        ) : (
                          !invoice && '—'
                        )}
                      </td>
                      <td
                        rowSpan={rows.length}
                        className='w-48 border-l border-neutral-200 px-2 py-1 align-middle dark:border-neutral-800'
                      >
                        {deliveryReceipts.map((receipt) => (
                          <FileLink
                            key={receipt.id}
                            href={`/api/supplies/delivery-receipts/${receipt.id}`}
                            fileName={receipt.fileName}
                            editing={editing && canEdit}
                            onDelete={() => deleteDeliveryReceipt(receipt.id)}
                          />
                        ))}
                        {editing && canEdit ? (
                          <div
                            className={deliveryReceipts.length ? 'mt-1' : ''}
                          >
                            <FileDrop
                              ariaLabel='Загрузить ТН/УПД'
                              hint='Перетащите файлы или нажмите'
                              multiple
                              onUpload={(formData) =>
                                uploadDeliveryReceipt(supplyId, formData)
                              }
                            />
                          </div>
                        ) : (
                          deliveryReceipts.length === 0 && '—'
                        )}
                      </td>
                      <td
                        rowSpan={rows.length}
                        className='border-l border-neutral-200 px-2 py-1 align-middle dark:border-neutral-800'
                      >
                        {editing && canEdit ? (
                          <StatusSelect
                            key={`${supplyId}:${status}`}
                            supplyId={supplyId}
                            status={status}
                            options={statusOptions}
                          />
                        ) : (
                          statusLabel
                        )}
                      </td>
                    </>
                  )}
                </tr>
              ));
            },
          )}
        </tbody>
      </table>
    </section>
  );
}
