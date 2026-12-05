import { notFound } from 'next/navigation';

import { AiisProjectSwitcher } from '@/components/AiisProjectSwitcher';
import { GroupSpecificationsTable } from '@/components/GroupSpecificationsTable';
import { Header } from '@/components/Header';
import { SpecificationTable } from '@/components/SpecificationTable';
import { SpecificationTotalsTable } from '@/components/SpecificationTotalsTable';
import { canEditProject, getProject, getProjects } from '@/lib/projects';
import { requireUser } from '@/lib/session';
import {
  getEquipmentCatalog,
  getEquipmentKits,
  getGroupSpecifications,
  getProjectSpecification,
  getSpecificationTotals,
} from '@/lib/specification';

export const dynamic = 'force-dynamic';

/// Спецификация проекта: итог — все позиции проекта, сложенные по виду и
/// марке, — затем общие позиции (без группы ТИ) и одна таблица со
/// спецификациями всех групп.
/// Позиции групп правят на страницах групп, здесь они только показываются и
/// складываются.
export default async function SpecificationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const project = await getProject(id, user);

  if (!project) notFound();

  const [projects, items, groups, totals, catalog, kits] = await Promise.all([
    getProjects(user),
    getProjectSpecification(id),
    getGroupSpecifications(id),
    getSpecificationTotals(id),
    getEquipmentCatalog(),
    getEquipmentKits(),
  ]);

  return (
    <div className='min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100'>
      <Header
        user={user}
        current='specification'
        title={
          <AiisProjectSwitcher
            currentProjectId={project.id}
            projects={projects.map(({ id, name }) => ({ id, name }))}
            section='specification'
          />
        }
        meta={`Позиций в итоге: ${totals.length}`}
      />
      {/* Обе таблицы тянутся до ширины более широкой из них. */}
      <main className='flex w-fit max-w-full flex-col gap-2 p-2 *:w-full sm:p-4'>
        <SpecificationTotalsTable totals={totals} showInPurchase={false} />
        <SpecificationTable
          projectId={id}
          groupId={null}
          title='Общие позиции проекта'
          items={items}
          catalog={catalog}
          kits={kits}
          canEdit={canEditProject(project, user)}
        />
        {groups.length > 0 && (
          <GroupSpecificationsTable projectId={id} groups={groups} />
        )}
      </main>
    </div>
  );
}
