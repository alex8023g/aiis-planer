'use server';

import { revalidatePath } from 'next/cache';

import { createLoginLink } from '@/lib/auth';
import { parseEmailList } from '@/lib/emails';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/session';
import { UserRole } from '@/lib/types';

export type UserActionResult = { ok: true } | { ok: false; error: string };

/// Общая проверка обоих экшенов. Запрет трогать себя нужен не из вежливости:
/// он гарантирует, что admin в приложении не кончится — тот, кто вызвал экшен,
/// admin'ом и останется. Иначе последний админ мог бы разжаловать или удалить
/// сам себя, и выдать роли стало бы некому.
async function denyIfNotAllowed(
  userId: string,
): Promise<{ ok: false; error: string } | null> {
  /// Экшены вызываются из браузера напрямую — проверяем роль здесь, а не
  /// полагаемся на то, что страница /users открывается только админу.
  const user = await requireUser();

  if (user.role !== UserRole.Admin) {
    return { ok: false, error: 'Менять пользователей может только админ' };
  }

  if (user.id === userId) {
    return { ok: false, error: 'Свою роль изменить нельзя' };
  }

  return null;
}

export async function changeUserRole(
  userId: string,
  role: UserRole,
): Promise<UserActionResult> {
  const denied = await denyIfNotAllowed(userId);

  if (denied) return denied;

  /// Роль приходит из браузера, поэтому проверяем, что она вообще существует:
  /// в базе колонка enum, и произвольная строка уронила бы запрос.
  if (!Object.values(UserRole).includes(role)) {
    return { ok: false, error: 'Неизвестная роль' };
  }

  const updated = await prisma.user.updateMany({
    where: { id: userId },
    data: { role },
  });

  if (updated.count === 0) {
    return { ok: false, error: 'Пользователь не найден' };
  }

  revalidatePath('/users');

  return { ok: true };
}

/// Сессии и аккаунты Google удаляются каскадом (см. onDelete: Cascade в
/// schema.prisma), так что удалённый сразу перестаёт быть залогиненным. Строки
/// ProjectMember остаются: доступ к проектам привязан к почте, а не к user, и
/// его снимают в самом проекте.
export async function deleteUser(userId: string): Promise<UserActionResult> {
  const denied = await denyIfNotAllowed(userId);

  if (denied) return denied;

  const deleted = await prisma.user.deleteMany({ where: { id: userId } });

  if (deleted.count === 0) {
    return { ok: false, error: 'Пользователь не найден' };
  }

  revalidatePath('/users');

  return { ok: true };
}

export type LoginLinkResult =
  { ok: true; url: string } | { ok: false; error: string };

/// Одноразовая ссылка для входа под чужой учёткой — поэтому только админу.
/// Свою выдавать незачем, и denyIfNotAllowed её всё равно не пропустит.
export async function getLoginLink(userId: string): Promise<LoginLinkResult> {
  const denied = await denyIfNotAllowed(userId);

  if (denied) return denied;

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });

  if (!target) return { ok: false, error: 'Пользователь не найден' };

  return { ok: true, url: await createLoginLink(target.email) };
}

/// Заводит пользователя сразу с ролью и отдаёт ссылку для первого входа —
/// для тех, кто не может или не хочет входить через Google.
export async function inviteUser(
  rawEmail: string,
  rawName: string,
  role: UserRole,
): Promise<LoginLinkResult> {
  const user = await requireUser();

  if (user.role !== UserRole.Admin) {
    return { ok: false, error: 'Приглашать может только админ' };
  }

  const parsed = parseEmailList(rawEmail);

  if (!parsed.ok || parsed.emails.length !== 1) {
    return { ok: false, error: 'Укажите одну почту' };
  }

  const email = parsed.emails[0];

  if (!Object.values(UserRole).includes(role)) {
    return { ok: false, error: 'Неизвестная роль' };
  }

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existing) {
    return {
      ok: false,
      error: 'Такой пользователь уже есть — возьмите ссылку в меню его строки',
    };
  }

  await prisma.user.create({
    data: {
      email,
      name: rawName.trim(),
      role,
      /// Без этого плагин magic-link при входе сочтёт почту непроверенной и
      /// снесёт сессии и аккаунты пользователя (revokeUnprovenAccountAccess).
      /// Если позже человек войдёт через Google, аккаунт привяжется сюда же.
      emailVerified: true,
    },
  });

  revalidatePath('/users');

  return { ok: true, url: await createLoginLink(email) };
}
