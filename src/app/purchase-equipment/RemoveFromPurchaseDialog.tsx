'use client';

import { useState, useTransition } from 'react';

import { removeFromPurchase } from '@/app/purchase-equipment/actions';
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
import { Trash2 } from 'lucide-react';

/// «Удалить из закупки» для выбранных строк проекта: с подтверждением.
export function RemoveFromPurchaseDialog({
  itemIds,
  onRemoved,
}: {
  itemIds: string[];
  onRemoved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleOpenChange(next: boolean) {
    if (next) setError(null);
    setOpen(next);
  }

  function handleRemove() {
    startTransition(async () => {
      const result = await removeFromPurchase(itemIds);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setOpen(false);
      onRemoved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button type='button' size='sm' variant='destructive'>
            <Trash2 />
            Удалить из закупки
          </Button>
        }
      />
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>Удалить из закупки?</DialogTitle>
        </DialogHeader>
        <p className='text-sm'>
          Позиций: {itemIds.length}. Если они входят в поставки, то будут
          убраны и оттуда.
        </p>
        {error && <p className='text-destructive text-sm'>{error}</p>}
        <DialogFooter>
          <DialogClose render={<Button type='button' variant='outline' />}>
            Отмена
          </DialogClose>
          <Button
            type='button'
            variant='destructive'
            disabled={isPending}
            onClick={handleRemove}
          >
            Удалить
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
