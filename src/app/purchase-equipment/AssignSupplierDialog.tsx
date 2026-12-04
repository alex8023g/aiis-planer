'use client';

import { useId, useState, useTransition, type SubmitEvent } from 'react';

import { assignSupplier } from '@/app/purchase-equipment/actions';
import { Button } from '@/components/ui/button';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/// «Добавить поставщика» для выбранных строк сводки: имя из подсказки или
/// новое — поставщик заводится, если такого ещё нет.
export function AssignSupplierDialog({
  itemIds,
  suppliers,
  onAssigned,
}: {
  itemIds: string[];
  suppliers: string[];
  onAssigned: () => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleOpenChange(next: boolean) {
    if (next) {
      setName('');
      setError(null);
    }
    setOpen(next);
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    startTransition(async () => {
      const result = await assignSupplier(itemIds, name);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setOpen(false);
      onAssigned();
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button type='button' size='sm'>
            Организовать поставку
          </Button>
        }
      />
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>Добавить поставщика</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className='grid gap-4'>
          <Field data-invalid={error !== null}>
            <Label htmlFor={`supplier-${id}`}>
              Поставщик (позиций: {itemIds.length})
            </Label>
            <Input
              id={`supplier-${id}`}
              list={`suppliers-${id}`}
              autoComplete='off'
              aria-invalid={error !== null}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
            />
            <datalist id={`suppliers-${id}`}>
              {suppliers.map((supplier) => (
                <option key={supplier} value={supplier} />
              ))}
            </datalist>
            <FieldError>{error}</FieldError>
          </Field>
          <DialogFooter>
            <DialogClose render={<Button type='button' variant='outline' />}>
              Отмена
            </DialogClose>
            <Button type='submit' disabled={name.trim() === '' || isPending}>
              Добавить
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
