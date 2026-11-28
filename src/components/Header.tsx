import { House, LayoutList, Users } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { UserMenu } from '@/components/UserMenu';
import { buttonVariants } from '@/components/ui/button';
import { type SessionUser } from '@/lib/session';
import { UserRole } from '@/lib/types';

const navLink = buttonVariants({ variant: 'ghost', size: 'sm' });

/// Заголовок в шапке — название текущей страницы.
const pageTitles = {
  projects: 'Графики проектов',
  project: 'Проект',
  aiis: 'АИИС',
  aiis2: 'АИИС 2',
  aiis3: 'АИИС 3',
  aiis4: 'АИИС 4',
  aiis5: 'АИИС 5',
  users: 'Пользователи',
  contracts: 'Договоры',
  tenders: 'Конкурсы',
  letters: 'Регистрация писем',
  warehouse: 'Склад',
  meterreader: 'MeterReader',
  specification: 'Спецификация',
  purchaseequipment: 'Закупка оборудования',
  pnr: 'ПНР',
  modemsimcard: 'Модемы и SIM',
  sidictionaryats: 'Справочник СИ АТС',
  equipmentcatalog: 'Справочник оборудования',
} as const;

/// Шапка приложения. Липкая: список проектов длинный, а меню пользователя
/// должно оставаться под рукой на любой прокрутке.
/// current — страница, на которой мы сейчас: её название шапка показывает
/// заголовком, а ссылку на неё саму — нет. Определить её на сервере иначе
/// нельзя: pathname доступен только клиентским компонентам, а делать ради
/// этого шапку клиентской незачем.
export function Header({
  user,
  current,
  title,
  meta,
  action,
}: {
  user: SessionUser;
  current: keyof typeof pageTitles;
  /// Заголовок вместо названия страницы: у страницы проекта он свой —
  /// название самого проекта, общего слова «Проект» тут мало.
  title?: ReactNode;
  /// Приписка к заголовку — например, сколько всего проектов. Считает её
  /// страница: шапка сама за данными не ходит.
  meta?: string;
  /// Кнопка страницы — «Добавить проект», «Добавить договор». Живёт в шапке,
  /// чтобы не уезжать вверх вместе со списком, но что именно показывать и кому,
  /// решает сама страница: иначе шапке пришлось бы знать и про роли, и про
  /// активную вкладку договоров.
  action?: ReactNode;
}) {
  const projectsNearHome =
    current === 'project' ||
    current === 'aiis3' ||
    current === 'aiis4' ||
    current === 'aiis5' ||
    current === 'meterreader' ||
    current === 'specification' ||
    current === 'purchaseequipment' ||
    current === 'pnr' ||
    current === 'modemsimcard';

  return (
    <header className='sticky top-0 z-10 border-b border-neutral-200 bg-neutral-50/80 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/80'>
      <div className='mx-auto flex items-center justify-between gap-4 px-6 py-3 sm:px-10'>
        <div className='flex items-center gap-2'>
          {/* Главная и вход шапку не используют, так что ссылка на главную
              нужна на каждой странице, где шапка есть. */}
          <Link
            href='/'
            aria-label='Главная'
            title='Главная'
            className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
          >
            <House />
          </Link>
          {/* Со страницы проекта и её разделов чаще всего возвращаются к списку
              проектов — ссылка на него рядом с главной, а не среди кнопок
              справа. */}
          {projectsNearHome && (
            <Link
              href='/projects'
              aria-label='Графики проектов'
              title='Графики проектов'
              className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
            >
              <LayoutList />
            </Link>
          )}
          <div className='flex items-baseline gap-3'>
            <h1 className='text-xl font-semibold tracking-tight'>
              {title ?? pageTitles[current]}
            </h1>
            {meta && (
              <span className='text-md whitespace-nowrap text-neutral-500 dark:text-neutral-400'>
                {meta}
              </span>
            )}
          </div>
        </div>
        <div className='flex items-center gap-2'>
          {action}
          {/* Где ссылка на список уже стоит слева, справа она не нужна. */}
          {current !== 'projects' && !projectsNearHome && (
            <Link href='/projects' className={navLink}>
              <LayoutList />
              Проекты
            </Link>
          )}
          {/* Страница пользователей admin-only, поэтому и ссылка на неё тоже.
              Сама страница проверяет роль ещё раз: по прямому адресу ссылка
              не нужна. */}
          {current !== 'users' && user.role === UserRole.Admin && (
            <Link href='/users' className={navLink}>
              <Users />
              Пользователи
            </Link>
          )}
          <UserMenu user={user} />
        </div>
      </div>
    </header>
  );
}
