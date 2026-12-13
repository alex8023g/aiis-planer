'use client';

import { X } from 'lucide-react';
import { useRef, useState, useTransition } from 'react';

import { Button } from '@/components/ui/button';
import { formatSize, MAX_FILE_SIZE } from '@/lib/contract-files';

import { extractFromPdf, type ExtractResult } from './actions';

/// Что извлекать по умолчанию — под счета и ТН/УПД поставок.
const defaultInstruction =
  'номер, дата, поставщик, позиции (наименование, количество, цена), суммы';

type Item = {
  file: File;
  /// undefined — ещё не обрабатывали.
  result?: ExtractResult;
  loading?: boolean;
};

/// Поле для PDF: файл можно перетащить или выбрать кликом, затем DeepSeek
/// распознаёт его (в том числе скан) и возвращает JSON с запрошенными полями.
/// Каждый файл уходит отдельным запросом — потолок тела экшена общий на все.
export function FileDropZone({ canExtract }: { canExtract: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [instruction, setInstruction] = useState(defaultInstruction);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  function add(list: FileList | null) {
    const added = Array.from(list ?? []).filter(
      (file) => file.type === 'application/pdf',
    );

    if (added.length < (list?.length ?? 0)) setError('Нужны файлы PDF');
    else if (added.some((file) => file.size > MAX_FILE_SIZE)) {
      setError(`Больше ${formatSize(MAX_FILE_SIZE)}`);
      return;
    } else setError(null);

    if (added.length > 0) {
      setItems((current) => [...current, ...added.map((file) => ({ file }))]);
    }
  }

  function update(file: File, patch: Partial<Item>) {
    setItems((current) =>
      current.map((item) =>
        item.file === file ? { ...item, ...patch } : item,
      ),
    );
  }

  function extract() {
    startTransition(async () => {
      for (const { file } of items) {
        update(file, { loading: true, result: undefined });

        const formData = new FormData();

        formData.append('file', file);
        formData.append('instruction', instruction);

        let result: ExtractResult;

        try {
          result = await extractFromPdf(formData);
        } catch {
          result = { ok: false, error: 'Не удалось обработать файл' };
        }

        update(file, { loading: false, result });
      }
    });
  }

  return (
    <div className='flex max-w-3xl flex-col gap-3'>
      <div
        role='button'
        tabIndex={0}
        aria-label='Загрузить PDF'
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
          add(event.dataTransfer.files);
        }}
        className={`cursor-pointer rounded border border-dashed px-4 py-10 text-center text-sm ${
          over
            ? 'border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300'
            : 'border-neutral-300 text-neutral-500 hover:border-neutral-400 dark:border-neutral-700'
        }`}
      >
        Перетащите PDF сюда или нажмите, чтобы выбрать
      </div>
      <input
        ref={inputRef}
        type='file'
        accept='.pdf,application/pdf'
        multiple
        className='hidden'
        onChange={(event) => {
          add(event.target.files);
          /// Сброс, чтобы повторный выбор того же файла снова вызвал onChange.
          event.target.value = '';
        }}
      />
      {error && <p className='text-xs text-red-600'>{error}</p>}
      {items.length > 0 && (
        <>
          <label className='flex flex-col gap-1 text-sm'>
            Что извлечь
            <textarea
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              rows={2}
              className='rounded border border-neutral-300 bg-transparent px-2 py-1 dark:border-neutral-700'
            />
          </label>
          <ul className='flex flex-col gap-3 text-sm'>
            {items.map(({ file, result, loading }, index) => (
              <li key={`${file.name}-${index}`} className='flex flex-col gap-1'>
                <div className='flex items-center gap-2'>
                  <span className='min-w-0 flex-1 break-all'>{file.name}</span>
                  <span className='text-neutral-500 dark:text-neutral-400'>
                    {formatSize(file.size)}
                  </span>
                  <button
                    type='button'
                    aria-label={`Убрать ${file.name}`}
                    disabled={isPending}
                    onClick={() =>
                      setItems((current) =>
                        current.filter((_, i) => i !== index),
                      )
                    }
                    className='text-neutral-500 hover:text-red-600 disabled:opacity-40'
                  >
                    <X className='size-4' />
                  </button>
                </div>
                {loading && (
                  <p className='text-xs text-neutral-500'>
                    Распознаём… это может занять до трёх минут
                  </p>
                )}
                {result && !result.ok && (
                  <p className='text-xs text-red-600'>{result.error}</p>
                )}
                {result?.ok && (
                  <>
                    {result.truncatedPages.length > 0 && (
                      <p className='text-xs text-amber-600'>
                        Текст страниц {result.truncatedPages.join(', ')}{' '}
                        распознан не полностью
                      </p>
                    )}
                    <pre className='overflow-x-auto rounded bg-neutral-100 p-2 text-xs dark:bg-neutral-900'>
                      {JSON.stringify(result.data, null, 2)}
                    </pre>
                  </>
                )}
              </li>
            ))}
          </ul>
          {canExtract && (
            <div>
              <Button
                onClick={extract}
                disabled={isPending || !instruction.trim()}
              >
                {isPending ? 'Обработка…' : 'Извлечь'}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
