'use client';

import { useRef, useState, useTransition, type KeyboardEvent } from 'react';

import { cleanEquipmentName } from '@/lib/equipment';
import type { ActionResult } from '@/lib/types';

/// Текст ячейки, который правится прямо в таблице, без поля ввода:
/// сохраняется по потере фокуса или Enter, Esc отменяет правку.
export function EditableText({
  value,
  label,
  onSave,
}: {
  value: string;
  label: string;
  onSave: (value: string) => Promise<ActionResult>;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function reset() {
    if (ref.current) ref.current.textContent = value;
  }

  function save() {
    const text = ref.current?.textContent ?? '';
    if (text === value) {
      setError(null);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await onSave(text);
      if (!result.ok) {
        setError(result.error);
        reset();
        return;
      }
      if (ref.current) ref.current.textContent = cleanEquipmentName(text);
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLSpanElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      reset();
      event.currentTarget.blur();
    }
  }

  return (
    <>
      <span
        ref={ref}
        role='textbox'
        aria-label={label}
        contentEditable={!pending}
        suppressContentEditableWarning
        spellCheck={false}
        onBlur={save}
        onKeyDown={onKeyDown}
        className={`inline-block min-h-5 min-w-8 cursor-text rounded-sm outline-none hover:bg-neutral-100 focus:bg-neutral-100 focus:ring-1 focus:ring-neutral-400 dark:hover:bg-neutral-800 dark:focus:bg-neutral-800 ${pending ? 'opacity-50' : ''}`}
      >
        {value}
      </span>
      {error && (
        <p role='alert' className='text-xs text-red-600 dark:text-red-400'>
          {error}
        </p>
      )}
    </>
  );
}
