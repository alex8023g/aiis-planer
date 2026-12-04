'use server';

import { refresh } from 'next/cache';

import { prisma } from '@/lib/prisma';
import { hasProjectAccess } from '@/lib/projects';
import { canEdit, requireUser } from '@/lib/session';
import type { ActionResult } from '@/lib/types';

const MAX_PROJECTS = 100;

/// Создать закупку для выбранных проектов. Экшен вызывается из браузера
/// напрямую, поэтому право менять и доступ к каждому проекту проверяются здесь.
/// «Проект не найден» одинаков для отсутствующего и чужого проекта.
export async function createProcurement(
  projectIds: string[],
): Promise<ActionResult> {
  const user = await requireUser();

  if (!canEdit(user)) {
    return { ok: false, error: 'Только просмотр: создавать закупки нельзя' };
  }

  const ids = [...new Set(projectIds)];

  if (ids.length === 0) return { ok: false, error: 'Выберите проекты' };
  if (ids.length > MAX_PROJECTS) {
    return { ok: false, error: `Не больше ${MAX_PROJECTS} проектов` };
  }

  const found = await prisma.project.findMany({
    where: { id: { in: ids } },
    select: { id: true },
  });

  if (found.length !== ids.length) {
    return { ok: false, error: 'Проект не найден' };
  }

  for (const id of ids) {
    if (!(await hasProjectAccess(id, user))) {
      return { ok: false, error: 'Проект не найден' };
    }
  }

  const date = new Date().toLocaleDateString('ru-RU');

  await prisma.procurement.create({
    data: {
      name: `Закупка от ${date}`,
      projects: { connect: ids.map((id) => ({ id })) },
    },
  });

  refresh();

  return { ok: true };
}
