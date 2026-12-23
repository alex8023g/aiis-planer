'use client';

import { useState } from 'react';

import { createContract } from '@/app/contracts/actions';
import { ContractForm } from '@/components/forContractsPage/ContractForm';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import type { ContractSource } from '@/generated/prisma/enums';
import { newContractFormFields } from '@/lib/contract-form';

/// Ряд кнопок формы в оформлении DialogFooter.
const dialogFooter =
  '-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/50 p-4 sm:flex-row sm:justify-end';

export function AddContractDialog({
  /// Реестр активной вкладки: с вкладки «СРО» договор логично заводить сразу в
  /// СРО, а не переставлять переключатель каждый раз.
  defaultSource,
}: {
  defaultSource: ContractSource;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant='outline' size='sm'>
            Добавить договор
          </Button>
        }
      />
      <DialogContent className='max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)] sm:max-w-2xl'>
        <DialogHeader>
          <DialogTitle>Добавить договор</DialogTitle>
        </DialogHeader>
        <ContractForm
          submitLabel='Создать'
          sourceField
          initialValues={newContractFormFields(defaultSource)}
          onSubmit={createContract}
          onSaved={() => setOpen(false)}
          cancel={
            <DialogClose render={<Button variant='outline'>Отмена</Button>} />
          }
          footerClassName={dialogFooter}
        />
      </DialogContent>
    </Dialog>
  );
}
