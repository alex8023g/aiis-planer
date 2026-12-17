'use server';

import { DeepSeekError, extractJson, ocrFile } from '@/lib/deepseek';
import { MAX_FILE_SIZE } from '@/lib/contract-files';
import { canEdit, requireUser } from '@/lib/session';

export type ExtractResult =
  | { ok: true; data: unknown; truncatedPages: number[] }
  | { ok: false; error: string };

/// PDF (в том числе скан) → текст через DeepSeek OCR → JSON с запрошенными
/// полями. Тратит деньги на счёте DeepSeek, поэтому — только редакторам.
/// Файл — один на вызов: потолок тела экшена общий на все файлы.
export async function extractFromPdf(
  formData: FormData,
): Promise<ExtractResult> {
  const user = await requireUser();

  if (!canEdit(user)) return { ok: false, error: 'Недостаточно прав' };

  const file = formData.get('file');
  const instruction = String(formData.get('instruction') ?? '').trim();

  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: 'Файл не выбран' };
  }

  if (file.type !== 'application/pdf') {
    return { ok: false, error: 'Нужен файл PDF' };
  }

  if (file.size > MAX_FILE_SIZE) {
    return { ok: false, error: 'Файл слишком большой' };
  }

  if (!instruction) return { ok: false, error: 'Укажите, что извлечь' };

  try {
    const { text, truncatedPages } = await ocrFile(file);

    if (!text) return { ok: false, error: 'В файле не нашли текст' };

    return {
      ok: true,
      data: await extractJson(instruction, text),
      truncatedPages,
    };
  } catch (error) {
    if (error instanceof DeepSeekError) {
      return { ok: false, error: error.message };
    }

    console.error('extractFromPdf', error);

    return { ok: false, error: 'Не удалось обработать файл' };
  }
}
