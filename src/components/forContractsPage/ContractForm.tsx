'use client';

import { Paperclip, Trash2, X } from 'lucide-react';
import {
  useId,
  useRef,
  useState,
  useTransition,
  type ReactElement,
  type ReactNode,
  type SubmitEvent,
} from 'react';

import {
  deleteContractFile,
  uploadContractFile,
} from '@/app/contracts/actions';
import { FileBadge } from '@/components/forContractsPage/FileBadge';
import { Button } from '@/components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import type { ContractSource } from '@/generated/prisma/enums';
import {
  acceptedFiles,
  formatSize,
  MAX_FILE_SIZE,
  openHref,
  splitFileName,
  type ContractFileItem,
} from '@/lib/contract-files';
import type { ContractFormFields } from '@/lib/contract-form';
import { contractSourceLabels, contractSources } from '@/lib/contract-sources';

/// Обязателен только номер: реестры приходят дырявыми, и пустая ячейка в них —
/// нормальное состояние, а не ошибка ввода (см. validate в
/// src/app/contracts/actions.ts).
const noErrors = { number: false, amount: false };

/// Раскладка строки — как у Field на странице договора: колонка подписей
/// 12rem и значение справа. Ширину берём у контейнера (FieldGroup), а не у
/// окна: та же форма живёт и в узком диалоге.
const rowClass =
  '@md/field-group:grid @md/field-group:grid-cols-[12rem_minmax(0,1fr)] @md/field-group:gap-4';
const rowLabelClass =
  'font-normal text-neutral-500 group-data-[invalid=true]/field:text-destructive @md/field-group:self-start @md/field-group:pt-2 dark:text-neutral-400';

export type ContractFormProps = {
  submitLabel: string;
  initialValues: ContractFormFields;
  /// Выбор реестра показываем только при создании: у существующей строки смена
  /// реестра может занять чужую координату в исходном файле, и updateContract
  /// это поле не пишет (см. ContractFormFields).
  sourceField?: boolean;
  /// id нужен, чтобы после сохранения загрузить выбранные в форме файлы: у
  /// нового договора его до createContract просто нет.
  onSubmit: (
    fields: ContractFormFields,
  ) => Promise<{ ok: true; id: string } | { ok: false; error: string }>;
  /// Вызывается, когда договор сохранён и все файлы загружены.
  onSaved: (id: string) => void;
  /// Поля, которые форма не правит, но показывает на их местах: страница
  /// правки повторяет раскладку страницы договора, и поля не прыгают. У нового
  /// договора их нет — вместо «Реестра» тогда выбор реестра (sourceField).
  readOnly?: {
    registry: string;
    startsAt: string | null;
    originalState: string | null;
  };
  /// Кнопка «Отмена»: в диалоге это DialogClose, на странице — ссылка назад.
  cancel: ReactElement;
  /// Классы ряда с кнопками — диалог красит его как DialogFooter.
  footerClassName?: string;
  /// Уже приложенные файлы — только у существующего договора. После удаления
  /// список обновится сам: экшен дёргает revalidatePath, и страница передаст
  /// новый files.
  files?: ContractFileItem[];
};

/// Форма договора без обёртки: её показывают и диалог «Добавить договор»,
/// и страница правки /contracts/[id]/edit. Состояние живёт, пока форма
/// смонтирована, — диалог при закрытии её размонтирует, так что сбрасывать
/// его на каждое открытие не нужно.
export function ContractForm({
  submitLabel,
  initialValues,
  sourceField = false,
  onSubmit,
  files = [],
  readOnly,
  onSaved,
  cancel,
  footerClassName = 'flex flex-col-reverse gap-2 sm:flex-row sm:justify-end',
}: ContractFormProps) {
  /// id полей уникализируем, чтобы label/htmlFor не указывали на чужие
  /// инпуты, если форм на странице окажется больше одной.
  const fieldId = useId();
  const [formState, setFormState] = useState(initialValues);
  const [errors, setErrors] = useState(noErrors);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  /// Договор уже сохранён, но часть файлов не загрузилась. Повторная отправка
  /// тогда только догружает файлы: второй createContract завёл бы дубль.
  const [savedId, setSavedId] = useState<string | null>(null);

  function updateField(key: keyof ContractFormFields, value: string) {
    setFormState((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: false }));
  }

  function addFiles(list: FileList | null) {
    const picked = Array.from(list ?? []);
    const tooBig = picked.filter((file) => file.size > MAX_FILE_SIZE);

    setFileError(
      tooBig.length > 0
        ? `Больше ${formatSize(MAX_FILE_SIZE)}: ${tooBig.map((file) => file.name).join(', ')}`
        : null,
    );
    setPendingFiles((prev) => [
      ...prev,
      ...picked.filter((file) => file.size <= MAX_FILE_SIZE),
    ]);
  }

  /// Удаление сразу, без «Сохранить»: файл лежит отдельно от полей формы, и
  /// «Отмена» его всё равно не вернула бы.
  function handleDeleteFile(file: ContractFileItem) {
    if (!window.confirm(`Удалить файл «${file.fileName}»?`)) return;

    setFileError(null);
    startTransition(async () => {
      const result = await deleteContractFile(file.id);

      if (!result.ok) setFileError(result.error);
    });
  }

  function removeFile(index: number) {
    setPendingFiles((prev) => prev.filter((_, i) => i !== index));
  }

  /// Загружаем по одному: экшен принимает один файл, а общий размер пачки
  /// упёрся бы в bodySizeLimit. Возвращаем то, что не загрузилось.
  async function uploadPending(contractId: string) {
    const failed: File[] = [];
    const messages: string[] = [];

    for (const file of pendingFiles) {
      const formData = new FormData();
      formData.append('file', file);

      const result = await uploadContractFile(contractId, formData);

      if (!result.ok) {
        failed.push(file);
        messages.push(`«${file.name}»: ${result.error}`);
      }
    }

    return { failed, messages };
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const amount = formState.amount.trim().replace(',', '.');
    const nextErrors = {
      number: formState.number.trim() === '',
      /// Сумма необязательна, но если её ввели — это должно быть число:
      /// текст вместо суммы живёт в отдельном поле «Примечание к сумме».
      amount: amount !== '' && !(Number(amount) >= 0),
    };

    setErrors(nextErrors);

    if (Object.values(nextErrors).some(Boolean)) return;

    setSubmitError(null);
    startTransition(async () => {
      let contractId = savedId;

      if (!contractId) {
        const result = await onSubmit(formState);

        if (!result.ok) {
          setSubmitError(result.error);
          return;
        }

        contractId = result.id;
      }

      const { failed, messages } = await uploadPending(contractId);

      if (failed.length > 0) {
        setSavedId(contractId);
        setPendingFiles(failed);
        setSubmitError(
          `Договор сохранён, но файлы не загружены — ${messages.join('; ')}`,
        );
        return;
      }

      onSaved(contractId);
    });
  }

  function numberField() {
    const id = `contract-number-${fieldId}`;

    return row(
      'Номер',
      <>
        <Input
          id={id}
          name='number'
          aria-invalid={errors.number}
          value={formState.number}
          onChange={(event) => updateField('number', event.target.value)}
        />
        <FieldError>{errors.number && 'Укажите номер'}</FieldError>
      </>,
      { htmlFor: id, invalid: errors.number },
    );
  }

  /// Строка «подпись — поле» в раскладке страницы договора (Field в
  /// src/app/contracts/[id]/page.tsx): подпись слева, значение справа.
  function row(
    label: string,
    control: ReactNode,
    options: { htmlFor?: string; invalid?: boolean } = {},
  ) {
    return (
      <Field data-invalid={options.invalid} className={rowClass}>
        <Label htmlFor={options.htmlFor} className={rowLabelClass}>
          {label}
        </Label>
        <div className='flex min-w-0 flex-col gap-2'>{control}</div>
      </Field>
    );
  }

  /// Значение, которое здесь не правится, — как на странице договора.
  function readOnlyRow(label: string, value: string | null) {
    return row(
      label,
      <p className='text-sm @md/field-group:pt-1.5'>{value ?? '—'}</p>,
    );
  }

  /// Текстовое поле в одну строку — их здесь семь, и каждое отличается только
  /// подписью и ключом.
  function textField(
    key: keyof ContractFormFields,
    label: string,
    options: { type?: string; placeholder?: string } = {},
  ) {
    const id = `contract-${key}-${fieldId}`;

    return row(
      label,
      <Input
        id={id}
        name={key}
        type={options.type}
        placeholder={options.placeholder}
        value={formState[key]}
        onChange={(event) => updateField(key, event.target.value)}
      />,
      { htmlFor: id },
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className='grid min-h-0 grid-rows-[minmax(0,1fr)_auto] gap-4'
    >
      <FieldGroup className='min-h-0 gap-4 overflow-y-auto pr-1'>
        {numberField()}

        {readOnly
          ? readOnlyRow('Реестр', readOnly.registry)
          : sourceField &&
            row(
              'Реестр',
              <RadioGroup
                aria-label='Реестр'
                value={formState.source}
                onValueChange={(value) =>
                  updateField('source', value as ContractSource)
                }
              >
                {contractSources.map((source) => (
                  <Label
                    key={source}
                    className='gap-2 font-normal'
                    htmlFor={`contract-source-${source}-${fieldId}`}
                  >
                    <RadioGroupItem
                      id={`contract-source-${source}-${fieldId}`}
                      value={source}
                    />
                    {contractSourceLabels[source]}
                  </Label>
                ))}
              </RadioGroup>,
            )}

        {textField('signedAt', 'Дата подписания', { type: 'date' })}
        {textField('counterparty', 'Контрагент')}
        {textField('objectName', 'Объект')}

        {row(
          'Предмет',
          <Textarea
            id={`contract-subject-${fieldId}`}
            name='subject'
            rows={3}
            value={formState.subject}
            onChange={(event) => updateField('subject', event.target.value)}
          />,
          { htmlFor: `contract-subject-${fieldId}` },
        )}

        {/* На странице договора сумма, примечание и НДС — одна строка. */}
        {row(
          'Сумма',
          <>
            <div className='grid gap-2 @xl/field-group:grid-cols-3'>
              <Input
                id={`contract-amount-${fieldId}`}
                name='amount'
                inputMode='decimal'
                placeholder='Сумма, ₽'
                aria-invalid={errors.amount}
                value={formState.amount}
                onChange={(event) => updateField('amount', event.target.value)}
              />
              <Input
                name='amountNote'
                aria-label='Примечание к сумме'
                placeholder='Примечание'
                value={formState.amountNote}
                onChange={(event) =>
                  updateField('amountNote', event.target.value)
                }
              />
              <Input
                name='vatNote'
                aria-label='НДС'
                placeholder='НДС 20%'
                value={formState.vatNote}
                onChange={(event) => updateField('vatNote', event.target.value)}
              />
            </div>
            <FieldError>
              {errors.amount && 'Сумма должна быть числом'}
            </FieldError>
            <FieldDescription>
              Примечание показывается вместо суммы, если сумма не заполнена.
            </FieldDescription>
          </>,
          { htmlFor: `contract-amount-${fieldId}`, invalid: errors.amount },
        )}

        {readOnly && readOnlyRow('Начало', readOnly.startsAt)}
        {textField('endsAt', 'Срок до', { type: 'date' })}
        {textField('termText', 'Срок текстом', { placeholder: '180 к.д.' })}
        {textField('statusText', 'Статус')}
        {readOnly && readOnlyRow('Состояние оригинала', readOnly.originalState)}
        {textField('dsNote', 'Допсоглашение')}

        <Field className={rowClass}>
          <Label className={rowLabelClass}>Файлы</Label>
          <div className='flex min-w-0 flex-col gap-2'>
            {files.length > 0 && (
              <ul className='divide-y divide-border rounded-md border'>
                {files.map((file) => {
                  const href = `/api/contracts/files/${file.id}`;
                  const open = openHref(file);

                  return (
                    <li
                      key={file.id}
                      className='flex items-center gap-2 py-1 pr-1 pl-3 text-sm'
                    >
                      <FileBadge fileName={file.fileName} />
                      <a
                        href={open ?? href}
                        {...(open && {
                          target: '_blank',
                          rel: 'noopener noreferrer',
                        })}
                        title={file.fileName}
                        className='min-w-0 flex-1 truncate underline-offset-2 hover:underline'
                      >
                        {splitFileName(file.fileName).base}
                      </a>
                      <span className='text-xs text-muted-foreground'>
                        {formatSize(file.size)}
                      </span>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon-sm'
                        aria-label={`Удалить ${file.fileName}`}
                        disabled={isPending}
                        onClick={() => handleDeleteFile(file)}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            {pendingFiles.length > 0 && (
              <ul className='divide-y divide-border rounded-md border'>
                {pendingFiles.map((file, index) => (
                  <li
                    key={`${file.name}-${file.lastModified}-${index}`}
                    className='flex items-center gap-2 py-1 pr-1 pl-3 text-sm'
                  >
                    <FileBadge fileName={file.name} />
                    <span className='min-w-0 flex-1 truncate' title={file.name}>
                      {splitFileName(file.name).base}
                    </span>
                    <span className='text-xs text-muted-foreground'>
                      {formatSize(file.size)}
                    </span>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon-sm'
                      aria-label={`Убрать ${file.name}`}
                      disabled={isPending}
                      onClick={() => removeFile(index)}
                    >
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <input
              ref={fileInputRef}
              type='file'
              multiple
              hidden
              accept={acceptedFiles}
              onChange={(event) => {
                addFiles(event.target.files);
                /// Иначе повторный выбор того же файла не вызовет onChange.
                event.target.value = '';
              }}
            />
            <Button
              type='button'
              variant='outline'
              size='sm'
              className='w-fit!'
              disabled={isPending}
              onClick={() => fileInputRef.current?.click()}
            >
              <Paperclip />
              Прикрепить файл
            </Button>
            <FieldError>{fileError}</FieldError>
            <FieldDescription>
              PDF, изображения, Word и Excel. До {formatSize(MAX_FILE_SIZE)}.
            </FieldDescription>
          </div>
        </Field>
      </FieldGroup>
      <div className={footerClassName}>
        {submitError && (
          <p className='mr-auto self-center text-sm text-destructive'>
            {submitError}
          </p>
        )}
        {cancel}
        <Button type='submit' disabled={isPending}>
          {isPending
            ? pendingFiles.length > 0
              ? 'Сохранение и загрузка…'
              : 'Сохранение…'
            : savedId
              ? 'Загрузить файлы'
              : submitLabel}
        </Button>
      </div>
    </form>
  );
}
