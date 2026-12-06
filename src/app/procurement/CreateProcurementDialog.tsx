'use client';

import { useState, useTransition } from 'react';

import { createProcurement } from '@/app/procurement/actions';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

/// «Создать закупку»: выбор одного или нескольких проектов, закупка
/// создаётся для всех выбранных.
export function CreateProcurementDialog({
  projects,
}: {
  projects: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleOpenChange(next: boolean) {
    if (next) {
      setSelected(new Set());
      setError(null);
    }
    setOpen(next);
  }

  function handleCreate() {
    startTransition(async () => {
      const result = await createProcurement([...selected]);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setOpen(false);
    });
  }

  function toggle(id: string, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button type='button' size='sm'>
            Создать закупку
          </Button>
        }
      />
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>Выберите проекты</DialogTitle>
        </DialogHeader>
        {projects.length === 0 ? (
          <p className='text-sm text-neutral-500'>Проектов пока нет.</p>
        ) : (
          <ul className='grid max-h-80 gap-1 overflow-y-auto'>
            {projects.map((project) => (
              <li key={project.id}>
                <Label className='flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800'>
                  <Checkbox
                    checked={selected.has(project.id)}
                    onCheckedChange={(checked) => toggle(project.id, checked)}
                  />
                  {project.name}
                </Label>
              </li>
            ))}
          </ul>
        )}
        {error && <p className='text-sm text-red-600'>{error}</p>}
        <DialogFooter>
          <DialogClose render={<Button type='button' variant='outline' />}>
            Отмена
          </DialogClose>
          <Button
            type='button'
            disabled={selected.size === 0 || isPending}
            onClick={handleCreate}
          >
            Создать
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
