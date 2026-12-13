import 'server-only';

const baseUrl = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com';

/// Ошибка с текстом, который можно показать пользователю как есть.
export class DeepSeekError extends Error {}

/// Ключ читаем при вызове, а не при импорте: без него страница должна
/// открываться, а пользователь — получать понятный текст вместо падения.
function apiKey(): string {
  const key = process.env.DEEPSEEK_API_KEY;

  if (!key) throw new DeepSeekError('DEEPSEEK_API_KEY не задан в .env');

  return key;
}

function httpError(status: number): DeepSeekError {
  switch (status) {
    case 401:
      return new DeepSeekError('DeepSeek не принял ключ API');
    case 402:
      return new DeepSeekError('Недостаточно средств на счёте DeepSeek');
    case 408:
    case 504:
      return new DeepSeekError('DeepSeek не успел обработать файл');
    case 413:
      return new DeepSeekError('Файл слишком большой для DeepSeek');
    case 429:
    case 503:
      return new DeepSeekError('DeepSeek занят, повторите позже');
    default:
      return new DeepSeekError(`DeepSeek вернул ошибку ${status}`);
  }
}

export type OcrResult = {
  text: string;
  /// Страницы, на которых распознавание оборвалось по лимиту (finish_reason
  /// length): текст этих страниц неполный.
  truncatedPages: number[];
};

type OcrResponse = {
  error?: { message?: string };
  pages?: { index: number; text: string; finish_reason: string }[];
};

/// Постраничный текст — «сырой» вывод модели: в нём бывают служебные теги с
/// координатами (<|ref|>…<|/ref|><|det|>[[…]]<|/det|>), в разбор они не нужны.
function cleanPageText(text: string): string {
  return text
    .replace(/<\|ref\|>[\s\S]*?<\|\/ref\|>/g, '')
    .replace(/<\|det\|>[\s\S]*?<\|\/det\|>/g, '')
    .replace(/<\|[^|>]*\|>/g, '')
    .trim();
}

/// Распознаёт PDF (в том числе скан) через /v1/tools/ocr. Весь процесс —
/// загрузка, распознавание, ответ — у DeepSeek ограничен 180 секундами.
export async function ocrFile(file: File): Promise<OcrResult> {
  const formData = new FormData();

  formData.append('file', file, file.name);
  formData.append('purpose', 'text_recognition');

  const response = await fetch(`${baseUrl}/v1/tools/ocr`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey()}` },
    body: formData,
    signal: AbortSignal.timeout(180_000),
  }).catch(() => {
    throw new DeepSeekError('Не удалось связаться с DeepSeek');
  });

  if (!response.ok) throw httpError(response.status);

  const body = (await response.json()) as OcrResponse;

  /// Если распознавание уже началось, статус всегда 200, а сбой приходит
  /// телом с полем error.
  if (body.error || !body.pages) {
    throw new DeepSeekError(
      `DeepSeek не распознал файл${body.error?.message ? `: ${body.error.message}` : ''}`,
    );
  }

  const pages = [...body.pages].sort((a, b) => a.index - b.index);

  return {
    text: pages.map((page) => cleanPageText(page.text)).join('\n\n'),
    truncatedPages: pages
      .filter((page) => page.finish_reason === 'length')
      .map((page) => page.index + 1),
  };
}

/// Потолок текста, уходящего в модель: длиннее контекст не влезет, а платить
/// за хвост бессмысленно.
const MAX_TEXT_LENGTH = 100_000;

/// Просит модель вернуть JSON с тем, что описано в instruction, по тексту
/// документа. Для json_object в запросе обязательно должно быть слово «JSON».
export async function extractJson(
  instruction: string,
  text: string,
): Promise<unknown> {
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'Ты извлекаешь данные из текста документа, распознанного OCR. ' +
            'Отвечай только валидным JSON. Если значения нет в документе, ' +
            'ставь null, ничего не выдумывай.',
        },
        {
          role: 'user',
          content: `Что извлечь: ${instruction}\n\nТекст документа:\n${text.slice(0, MAX_TEXT_LENGTH)}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(120_000),
  }).catch(() => {
    throw new DeepSeekError('Не удалось связаться с DeepSeek');
  });

  if (!response.ok) throw httpError(response.status);

  const body = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = body.choices?.[0]?.message?.content;

  try {
    return JSON.parse(content ?? '');
  } catch {
    throw new DeepSeekError('DeepSeek вернул ответ не в формате JSON');
  }
}
