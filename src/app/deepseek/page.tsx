import { Header } from '@/components/Header';
import { requireUser } from '@/lib/session';

import { FileDropZone } from './FileDropZone';

export const metadata = { title: 'DeepSeek' };

export default async function DeepSeekPage() {
  const user = await requireUser();

  return (
    <div className='min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100'>
      <Header user={user} current='deepseek' />
      <main className='flex flex-col gap-2 p-2 sm:p-4'>
        <FileDropZone />
      </main>
    </div>
  );
}
