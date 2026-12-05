'use client';

import { useState, useTransition } from 'react';

import { cancelSupply } from '@/app/purchase-equipment/actions';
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

/// «Отменить закупку» для выбранной поставки: с подтверждением. Поставка и её
/// позиции закупки удаляются.
export function CancelSupplyDialog({
  supplyId,
  supplier,
  onCancelled,
}: {
  supplyId: string;
  supplier: string;
  onCancelled: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleOpenChange(next: boolean) {
    if (next) setError(null);
    setOpen(next);
  }

  function handleCancel() {
    startTransition(async () => {
      const result = await cancelSupply(supplyId);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setOpen(false);
      onCancelled();
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button type='button' size='sm' variant='destructive'>
            Отменить закупку
          </Button>
        }
      />
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>Отменить закупку?</DialogTitle>
        </DialogHeader>
        <p className='text-sm'>
          Поставка «{supplier}» будет удалена вместе со всеми её позициями
          закупки.
        </p>
        {error && <p className='text-sm text-destructive'>{error}</p>}
        <DialogFooter>
          <DialogClose render={<Button type='button' variant='outline' />}>
            Нет
          </DialogClose>
          <Button
            type='button'
            variant='destructive'
            disabled={isPending}
            onClick={handleCancel}
          >
            Отменить закупку
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
