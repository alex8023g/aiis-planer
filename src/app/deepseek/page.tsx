import { Header } from '@/components/Header';
import { canEdit, requireUser } from '@/lib/session';

import { FileDropZone } from './FileDropZone';

/// Распознавание скана у DeepSeek может занимать до трёх минут, а таймаут
/// экшена задаёт страница, из которой он вызван.
export const maxDuration = 200;

export const metadata = { title: 'DeepSeek' };

export default async function DeepSeekPage() {
  const user = await requireUser();

  return (
    <div className='min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100'>
      <Header user={user} current='deepseek' />
      <main className='flex flex-col gap-2 p-2 sm:p-4'>
        <FileDropZone canExtract={canEdit(user)} />
      </main>
    </div>
  );
}
