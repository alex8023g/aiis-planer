'use client';

import { Check, Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState, useTransition } from 'react';

import { EditableText } from '@/app/equipment-catalog/EditableText';
import {
  deleteCatalogItem,
  updateCatalogName,
  updateCatalogUnit,
  updateKindCategory,
} from '@/app/equipment-catalog/actions';
import { Button } from '@/components/ui/button';

export type EquipmentKindRow = {
  id: string;
  name: string;
  unit: string;
  category: { name: string } | null;
  /// kitItems — только там, где нужно знать, можно ли удалить
  _count: { items: number; kitItems?: number };
  models: {
    id: string;
    name: string;
    _count: { items: number; kitItems?: number };
  }[];
};

export function EquipmentKindsSection({
  kinds,
  editable,
  editing,
  linkHeading = true,
}: {
  kinds: EquipmentKindRow[];
  editable: boolean;
  editing: boolean;
  linkHeading?: boolean;
}) {
  const [editMode, setEditMode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove(
    kind: EquipmentKindRow,
    model: EquipmentKindRow['models'][number] | null,
  ) {
    const target = model
      ? `марку «${model.name}» вида «${kind.name}»`
      : `вид «${kind.name}»`;
    if (!window.confirm(`Удалить ${target}? Это нельзя отменить.`)) return;

    setError(null);
    startTransition(async () => {
      const result = await deleteCatalogItem(kind.id, model?.id ?? '');
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <section className='w-fit max-w-full overflow-x-auto rounded border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900'>
      <div className='mb-2 flex min-h-7 flex-wrap items-center gap-3'>
        <h2 className='text-sm font-semibold'>
          {linkHeading ? (
            <Link
              href='/equipment-catalog/equipments'
              className='hover:underline'
            >
              Оборудование и материалы
            </Link>
          ) : (
            'Виды и марки'
          )}
        </h2>
        {editable && editing && (
          <Button
            variant='outline'
            size='sm'
            onClick={() => {
              setEditMode((value) => !value);
              setError(null);
            }}
          >
            {editMode ? <Check /> : <Pencil />}
            {editMode ? 'Готово' : 'Редактировать'}
          </Button>
        )}
      </div>
      {kinds.length === 0 ? (
        <p className='text-sm text-neutral-500'>Справочник пуст</p>
      ) : (
        <table className='border-collapse text-sm'>
          <thead className='bg-neutral-100 dark:bg-neutral-800'>
            <tr>
              <th className='px-2 py-1 text-left font-medium'>Наименование</th>
              <th className='px-2 py-1 text-left font-medium'>Категория</th>
              <th className='px-2 py-1 text-left font-medium'>
                Марка / характеристика
              </th>
              <th className='px-2 py-1 text-left font-medium'>Ед. изм.</th>
              {editMode && <th />}
            </tr>
          </thead>
          <tbody>
            {kinds.map((kind) => {
              /// Строка на марку, вид объединён по высоте.
              /// Позиции вида без марки — своей строкой (null): у вида
              /// без марок она единственная, у вида с марками — только
              /// если такие позиции есть, иначе их бы нигде не было видно.
              const withoutModel =
                kind._count.items -
                kind.models.reduce((sum, m) => sum + m._count.items, 0);
              const rows = [
                ...kind.models,
                ...(kind.models.length === 0 || withoutModel > 0 ? [null] : []),
              ];
              return rows.map((model, index) => {
                /// Вид с марками удаляется только после всех марок,
                /// позиции без марки от удаления самого вида не защищают.
                const used = model
                  ? model._count.items + (model._count.kitItems ?? 0)
                  : kind._count.items + (kind._count.kitItems ?? 0);
                const blocked = used > 0 || (!model && kind.models.length > 0);
                return (
                  <tr
                    key={model?.id ?? kind.id}
                    className={
                      index === 0
                        ? 'border-t border-neutral-200 dark:border-neutral-800'
                        : undefined
                    }
                  >
                    {index === 0 && (
                      <td className='px-2 py-1 align-top' rowSpan={rows.length}>
                        {editMode ? (
                          <EditableText
                            key={`${kind.id}:${kind.name}`}
                            value={kind.name}
                            label={`Наименование: ${kind.name}`}
                            onSave={(value) =>
                              updateCatalogName(kind.id, '', value)
                            }
                          />
                        ) : (
                          kind.name
                        )}
                      </td>
                    )}
                    {index === 0 && (
                      <td className='px-2 py-1 align-top' rowSpan={rows.length}>
                        {editMode ? (
                          <EditableText
                            key={`${kind.id}:category:${kind.category?.name ?? ''}`}
                            value={kind.category?.name ?? ''}
                            label={`Категория: ${kind.name}`}
                            onSave={(value) =>
                              updateKindCategory(kind.id, value)
                            }
                          />
                        ) : (
                          (kind.category?.name ?? '—')
                        )}
                      </td>
                    )}
                    <td className='px-2 py-1'>
                      {model ? (
                        editMode ? (
                          <EditableText
                            key={`${model.id}:${model.name}`}
                            value={model.name}
                            label={`Марка: ${kind.name} — ${model.name}`}
                            onSave={(value) =>
                              updateCatalogName(kind.id, model.id, value)
                            }
                          />
                        ) : (
                          model.name
                        )
                      ) : kind.models.length > 0 ? (
                        <span className='text-neutral-500 italic'>
                          без марки
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    {index === 0 && (
                      <td className='px-2 py-1 align-top' rowSpan={rows.length}>
                        {editMode ? (
                          <EditableText
                            key={`${kind.id}:${kind.unit}`}
                            value={kind.unit}
                            label={`Ед. изм.: ${kind.name}`}
                            onSave={(value) =>
                              updateCatalogUnit(kind.id, value)
                            }
                          />
                        ) : (
                          kind.unit
                        )}
                      </td>
                    )}
                    {editMode && (
                      <td className='px-1 py-0.5 text-right'>
                        <Button
                          type='button'
                          variant='outline'
                          size='sm'
                          className='text-red-600 dark:text-red-400'
                          aria-label={`Удалить: ${kind.name} ${model?.name ?? ''}`}
                          title={
                            blocked
                              ? 'Есть в спецификациях или комплектах, либо у вида есть марки'
                              : undefined
                          }
                          disabled={pending || blocked}
                          onClick={() => remove(kind, model)}
                        >
                          <Trash2 />
                          Удалить
                        </Button>
                      </td>
                    )}
                  </tr>
                );
              });
            })}
          </tbody>
        </table>
      )}
      {error && (
        <p role='alert' className='mt-2 text-sm text-red-600 dark:text-red-400'>
          {error}
        </p>
      )}
    </section>
  );
}
