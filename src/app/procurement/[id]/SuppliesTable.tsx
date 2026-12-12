'use client';

import { useRef, useState, useTransition } from 'react';

import {
  updatePurchaseQuantity,
  updateSupplyStatus,
  uploadSupplyInvoice,
} from '@/app/procurement/actions';
import { Button } from '@/components/ui/button';
import type { SupplyStatus } from '@/generated/prisma/enums';
import { acceptedFiles, formatSize, MAX_FILE_SIZE } from '@/lib/contract-files';
import { cancellableSupplyStatuses } from '@/lib/supply-cancel';
import { Check, Pencil } from 'lucide-react';

import { CancelSupplyDialog } from './CancelSupplyDialog';

/// Данные для показа: подписи статусов уже подставлены на сервере, чтобы
/// клиентский код не тянул за собой prisma из lib/purchase-equipment.
export type SupplyDisplayGroup = {
  supplyId: string;
  supplier: string;
  status: SupplyStatus;
  statusLabel: string;
  /// Счёт поставки; скачивается через /api/supplies/invoices/<id>. null —
  /// счёт ещё не загружен.
  invoice: { id: string; fileName: string } | null;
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

/// Поле загрузки счёта: файл можно перетащить или выбрать кликом. Уходит на
/// сервер сразу; счёт у поставки один, новый файл заменяет прежний. После
/// успеха счёт появляется в ячейке через refresh.
function InvoiceDrop({
  supplyId,
  replacing,
}: {
  supplyId: string;
  /// Счёт уже есть: подпись предупреждает, что загрузка его заменит.
  replacing: boolean;
}) {
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  function upload(list: FileList | null) {
    const file = list?.[0];

    if (!file || isPending) return;

    /// Больше bodySizeLimit сервер оборвал бы без внятного текста, поэтому
    /// размер проверяется до отправки — как в диалоге договора.
    if (file.size > MAX_FILE_SIZE) {
      setError(`Больше ${formatSize(MAX_FILE_SIZE)}`);
      return;
    }

    startTransition(async () => {
      const formData = new FormData();

      formData.append('file', file);

      const result = await uploadSupplyInvoice(supplyId, formData);

      setError(result.ok ? null : result.error);
    });
  }

  return (
    <div>
      <div
        role='button'
        tabIndex={0}
        aria-label='Загрузить счёт'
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
        {isPending
          ? 'Загрузка…'
          : replacing
            ? 'Заменить: перетащите файл или нажмите'
            : 'Перетащите файл или нажмите'}
      </div>
      <input
        ref={inputRef}
        type='file'
        accept={acceptedFiles}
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
              { supplyId, supplier, status, statusLabel, invoice, rows },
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
                          <a
                            href={`/api/supplies/invoices/${invoice.id}`}
                            className='break-all text-blue-600 hover:underline dark:text-blue-400'
                          >
                            {invoice.fileName}
                          </a>
                        )}
                        {editing && canEdit ? (
                          <div className={invoice ? 'mt-1' : ''}>
                            <InvoiceDrop
                              supplyId={supplyId}
                              replacing={invoice !== null}
                            />
                          </div>
                        ) : (
                          !invoice && '—'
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
