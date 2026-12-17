'use client';

import { useId, useState, useTransition, type SubmitEvent } from 'react';

import { inviteUser } from '@/app/users/actions';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { copyText } from '@/lib/clipboard';
import { roleLabels, UserRole } from '@/lib/types';

/// pending не предлагаем: приглашают того, кому уже решили дать доступ.
const inviteRoles = [UserRole.Viewer, UserRole.Editor, UserRole.Admin];

/// Заводит пользователя и показывает одноразовую ссылку для первого входа.
/// Почты в приложении нет — ссылку админ пересылает сам.
export function InviteUserDialog() {
  const fieldId = useId();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState(UserRole.Viewer);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();

  /// Каждое открытие — новое приглашение с чистой формой.
  function handleOpenChange(next: boolean) {
    if (next) {
      setEmail('');
      setName('');
      setRole(UserRole.Viewer);
      setError(null);
      setLink(null);
      setCopied(false);
    }
    setOpen(next);
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    setError(null);
    startTransition(async () => {
      const result = await inviteUser(email, name, role);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setLink(result.url);
      await handleCopy(result.url);
    });
  }

  async function handleCopy(url: string) {
    await copyText(url);
    setCopied(true);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button variant='outline' size='sm'>
            Пригласить
          </Button>
        }
      />
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>Пригласить пользователя</DialogTitle>
          <DialogDescription>
            Ссылка одноразовая и действует сутки. Перешлите её человеку сами —
            письмо приложение не отправляет.
          </DialogDescription>
        </DialogHeader>

        {link ? (
          <>
            <Field>
              <Label htmlFor={`invite-link-${fieldId}`}>Ссылка для входа</Label>
              <Input
                id={`invite-link-${fieldId}`}
                readOnly
                value={link}
                onFocus={(event) => event.target.select()}
              />
              <FieldDescription>
                {copied ? 'Скопирована в буфер обмена.' : ' '}
              </FieldDescription>
            </Field>
            <DialogFooter>
              <Button variant='outline' onClick={() => handleCopy(link)}>
                Скопировать
              </Button>
              <DialogClose render={<Button>Готово</Button>} />
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={handleSubmit} noValidate className='grid gap-4'>
            <FieldGroup className='gap-4'>
              <Field>
                <Label htmlFor={`invite-email-${fieldId}`}>Почта</Label>
                <Input
                  id={`invite-email-${fieldId}`}
                  type='email'
                  autoComplete='off'
                  placeholder='ivan@example.com'
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </Field>
              <Field>
                <Label htmlFor={`invite-name-${fieldId}`}>Имя</Label>
                <Input
                  id={`invite-name-${fieldId}`}
                  autoComplete='off'
                  placeholder='Необязательно'
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </Field>
              <FieldSet className='gap-2'>
                <FieldLegend variant='label' className='mb-0'>
                  Роль
                </FieldLegend>
                <RadioGroup
                  value={role}
                  onValueChange={(value) => setRole(value as UserRole)}
                >
                  {inviteRoles.map((option) => (
                    <Label key={option} className='gap-2 font-normal'>
                      <RadioGroupItem value={option} />
                      {roleLabels[option]}
                    </Label>
                  ))}
                </RadioGroup>
              </FieldSet>
            </FieldGroup>
            <DialogFooter>
              {error && (
                <p className='mr-auto self-center text-sm text-destructive'>
                  {error}
                </p>
              )}
              <DialogClose render={<Button variant='outline'>Отмена</Button>} />
              <Button type='submit' disabled={isPending}>
                {isPending ? 'Создание…' : 'Создать ссылку'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
