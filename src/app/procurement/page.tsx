import Link from 'next/link';

import { Header } from '@/components/Header';
import { prisma } from '@/lib/prisma';
import { getProjects } from '@/lib/projects';
import { canEdit, requireUser } from '@/lib/session';
import { UserRole } from '@/lib/types';

import { CreateProcurementDialog } from './CreateProcurementDialog';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Закупки' };

export default async function ProcurementPage() {
  const user = await requireUser();
  const projects = await getProjects(user);
  const procurements =
    user.role === UserRole.Pending
      ? []
      : await prisma.procurement.findMany({
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            name: true,
            projects: { select: { name: true }, orderBy: { name: 'asc' } },
          },
        });

  return (
    <div className='min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100'>
      <Header user={user} current='procurement' />
      <main className='flex flex-col gap-2 p-2 sm:p-4'>
        {canEdit(user) && (
          <div>
            <CreateProcurementDialog
              projects={projects
                .map(({ id, name }) => ({ id, name }))
                .sort((a, b) => a.name.localeCompare(b.name, 'ru'))}
            />
          </div>
        )}
        <ul className='flex flex-col gap-1 text-sm'>
          {procurements.map((procurement) => (
            <li key={procurement.id}>
              <Link
                href={`/procurement/${procurement.id}`}
                className='font-medium hover:underline'
              >
                {procurement.name}
              </Link>
              <span className='text-neutral-500 dark:text-neutral-400'>
                {' — '}
                {procurement.projects.map((project) => project.name).join(', ')}
              </span>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
