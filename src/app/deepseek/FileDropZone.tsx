'use client';

import { X } from 'lucide-react';
import { useRef, useState } from 'react';

import { formatSize } from '@/lib/contract-files';

/// Поле для файлов: их можно перетащить или выбрать кликом. Пока файлы только
/// копятся в списке на странице — никуда не отправляются.
export function FileDropZone() {
  const [files, setFiles] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function add(list: FileList | null) {
    const added = Array.from(list ?? []);

    if (added.length > 0) setFiles((current) => [...current, ...added]);
  }

  return (
    <div className='flex max-w-xl flex-col gap-2'>
      <div
        role='button'
        tabIndex={0}
        aria-label='Загрузить файлы'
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
        Перетащите файлы сюда или нажмите, чтобы выбрать
      </div>
      <input
        ref={inputRef}
        type='file'
        multiple
        className='hidden'
        onChange={(event) => {
          add(event.target.files);
          /// Сброс, чтобы повторный выбор того же файла снова вызвал onChange.
          event.target.value = '';
        }}
      />
      {files.length > 0 && (
        <ul className='flex flex-col gap-1 text-sm'>
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className='flex items-center gap-2'
            >
              <span className='min-w-0 flex-1 break-all'>{file.name}</span>
              <span className='text-neutral-500 dark:text-neutral-400'>
                {formatSize(file.size)}
              </span>
              <button
                type='button'
                aria-label={`Убрать ${file.name}`}
                onClick={() =>
                  setFiles((current) => current.filter((_, i) => i !== index))
                }
                className='text-neutral-500 hover:text-red-600'
              >
                <X className='size-4' />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
