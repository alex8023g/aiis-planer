import { randomUUID } from 'node:crypto';

import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { nextCookies } from 'better-auth/next-js';
import { magicLink } from 'better-auth/plugins/magic-link';
import { headers } from 'next/headers';

import { prisma } from '@/lib/prisma';
import { UserRole } from '@/lib/types';

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

if (!googleClientId || !googleClientSecret) {
  throw new Error('GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET is not set');
}

export const auth = betterAuth({
  appName: 'Графики проектов',
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  /// Входят через Google или по одноразовой ссылке от админа (magicLink ниже).
  /// Паролей нет.
  emailAndPassword: { enabled: false },
  user: {
    additionalFields: {
      /// Роль объявлена здесь, чтобы Better Auth отдавал её вместе с сессией и
      /// за ней не приходилось ходить в базу отдельным запросом.
      role: {
        type: Object.values(UserRole),
        /// input: false — роль не приходит ни из формы, ни от Google: её
        /// выдают в базе, иначе любой вошедший назначил бы себя админом.
        input: false,
        /// Войти может любой аккаунт Google, поэтому новый пользователь ждёт,
        /// пока админ выдаст ему роль.
        defaultValue: UserRole.Pending,
      },
    },
  },
  socialProviders: {
    google: {
      clientId: googleClientId,
      clientSecret: googleClientSecret,
    },
  },
  /// false — Better Auth не передаёт id, его создаёт Postgres (gen_random_uuid()).
  advanced: { database: { generateId: false } },
  /// Публичный запрос ссылки закрыт: ссылку выдаёт только админ через
  /// createLoginLink. disabledPaths режет лишь HTTP, auth.api по-прежнему работает.
  disabledPaths: ['/sign-in/magic-link'],
  plugins: [
    nextCookies(),
    magicLink({
      /// Ссылку админ пересылает вручную, пять минут по умолчанию на это не хватит.
      expiresIn: 60 * 60 * 24 * 7,
      /// В verification лежит хеш: по дампу базы войти нельзя.
      storeToken: 'hashed',
      /// Пользователей заводит админ (inviteUser). Заодно ссылка удалённого
      /// пользователя не воскресит его.
      disableSignUp: true,
      /// Почты нет: ссылку не отправляем, а возвращаем в createLoginLink.
      sendMagicLink: ({ url, metadata }) => {
        const requestId = metadata?.requestId;

        if (typeof requestId !== 'string') {
          throw new Error('Ссылку для входа выдаёт только createLoginLink');
        }

        issuedLinks.set(requestId, url);
      },
    }),
  ],
});

/// Ссылки, которые sendMagicLink успел выдать, а createLoginLink ещё не забрал.
const issuedLinks = new Map<string, string>();

/// Одноразовая ссылка для входа под этой почтой. Права вызывающего не
/// проверяет — это дело экшена.
export async function createLoginLink(email: string): Promise<string> {
  const requestId = randomUUID();

  try {
    await auth.api.signInMagicLink({
      body: {
        email,
        callbackURL: '/',
        errorCallbackURL: '/login',
        metadata: { requestId },
      },
      headers: await headers(),
    });

    const url = issuedLinks.get(requestId);

    if (!url) throw new Error('Better Auth не выдал ссылку для входа');

    return url;
  } finally {
    issuedLinks.delete(requestId);
  }
}
