'use client';

import { useId, useState, useTransition } from 'react';

import { createSupplier } from '@/app/procurement/actions';
import { Button } from '@/components/ui/button';
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldError } from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import type { ActionResult } from '@/lib/types';

export type Supplier = { id: string; name: string };

/// Пункт списка: поставщик или «Добавить «…»» — тогда в `create` лежит
/// набранное имя нового поставщика.
type Option = Supplier & { create?: string };

const CREATE_ID = 'create';

/// «Выбрать поставщика» для выбранных строк сводки: поставщик из списка или
/// новый — он заводится тут же, из последнего пункта списка, и сразу
/// выбирается. «Выбрать» отдаёт поставщика в `onSubmit`; окно закрывается,
/// если тот ответил успехом, иначе показывает его ошибку.
export function SelectSupplierDialog({
  suppliers,
  rowCount,
  onSubmit,
}: {
  suppliers: Supplier[];
  rowCount: number;
  onSubmit: (supplierId: string) => Promise<ActionResult>;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Option | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  /// Заведённые в этом окне: список страницы обновится чуть позже, а выбрать
  /// нового поставщика нужно сразу.
  const [added, setAdded] = useState<Supplier[]>([]);
  const [isPending, startTransition] = useTransition();

  const known = new Set(suppliers.map((supplier) => supplier.id));
  const list: Option[] = [
    ...suppliers,
    ...added.filter((supplier) => !known.has(supplier.id)),
  ];
  const typed = inputValue.trim();
  const canCreate =
    typed !== '' &&
    !list.some(
      (supplier) => supplier.name.toLowerCase() === typed.toLowerCase(),
    );
  const options: Option[] = canCreate
    ? [...list, { id: CREATE_ID, name: `Добавить «${typed}»`, create: typed }]
    : list;

  function handleOpenChange(next: boolean) {
    if (next) {
      setSelected(null);
      setInputValue('');
      setError(null);
      setAdded([]);
    }
    setOpen(next);
  }

  function handleValueChange(option: Option | null) {
    if (!option?.create) {
      setSelected(option);
      setError(null);
      return;
    }

    startTransition(async () => {
      const result = await createSupplier(option.create ?? '');

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setAdded((current) => [...current, result.supplier]);
      setSelected(result.supplier);
      setInputValue(result.supplier.name);
    });
  }

  function handleSubmit() {
    if (!selected) return;

    startTransition(async () => {
      const result = await onSubmit(selected.id);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button type='button' size='sm'>
            Выбрать поставщика
          </Button>
        }
      />
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>Выбрать поставщика</DialogTitle>
        </DialogHeader>
        <div className='grid gap-4'>
          <p className='text-sm text-neutral-500'>Строк: {rowCount}</p>
          <Field data-invalid={error !== null}>
            <Label htmlFor={`supplier-${id}`}>Поставщик</Label>
            <Combobox
              items={options}
              value={selected}
              onValueChange={handleValueChange}
              inputValue={inputValue}
              onInputValueChange={(value) => {
                setInputValue(value);
                setError(null);
                /// Текст ушёл от выбранного поставщика: выбор больше не
                /// соответствует тому, что видно в поле.
                if (selected && value !== selected.name) setSelected(null);
              }}
              itemToStringLabel={(option) => option.name}
              isItemEqualToValue={(a, b) => a.id === b.id}
              autoHighlight
            >
              <ComboboxInput
                id={`supplier-${id}`}
                placeholder='Выберите или введите нового'
                autoComplete='off'
                aria-invalid={error !== null}
                disabled={isPending}
              />
              <ComboboxContent>
                <ComboboxEmpty>Введите название поставщика</ComboboxEmpty>
                <ComboboxList>
                  {(option: Option) => (
                    <ComboboxItem key={option.id} value={option}>
                      {option.name}
                    </ComboboxItem>
                  )}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
            <FieldError>{error}</FieldError>
          </Field>
        </div>
        <DialogFooter>
          <DialogClose render={<Button type='button' variant='outline' />}>
            Отмена
          </DialogClose>
          <Button
            type='button'
            disabled={selected === null || isPending}
            onClick={handleSubmit}
          >
            Выбрать
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
