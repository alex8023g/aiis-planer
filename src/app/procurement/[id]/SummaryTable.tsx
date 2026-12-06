'use client';

import { Pencil, X } from 'lucide-react';
import { useState } from 'react';

import {
  SelectSupplierDialog,
  type Supplier,
} from '@/app/procurement/[id]/SelectSupplierDialog';
import { createSupply } from '@/app/procurement/actions';
import {
  SpecificationTotalsTable,
  totalKey,
} from '@/components/SpecificationTotalsTable';
import { Button } from '@/components/ui/button';
import type { SpecificationTotal } from '@/lib/specification';

/// Сводная спецификация закупки. Кнопка «Редактировать» включает выбор строк,
/// можно отметить одну или несколько кликом по строке, без чекбоксов.
/// Shift+клик отмечает все строки между предыдущей выбранной и текущей.
export function SummaryTable({
  procurementId,
  totals,
  suppliers,
  purchaseQuantities,
}: {
  procurementId: string;
  totals: SpecificationTotal[];
  suppliers: Supplier[];
  /// Кол-во в закупке по `totalKey` строки сводки.
  purchaseQuantities: Record<string, number | null>;
}) {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelectedKeys] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  /// Строки, что уже в закупке, выбрать нельзя: их не заказывают второй раз.
  const inPurchase = new Set(
    totals.map(totalKey).filter((key) => key in purchaseQuantities),
  );

  function toggleSelecting() {
    setSelecting((value) => !value);
    setSelectedKeys(new Set());
    setAnchor(null);
  }

  /// Заказать выбранные строки у поставщика; после успеха выбор снимается.
  async function chooseSupplier(supplierId: string) {
    const picks = totals
      .filter((total) => selected.has(totalKey(total)))
      .map(({ kind, model }) => ({ kind, model }));
    const result = await createSupply(procurementId, supplierId, picks);

    if (result.ok) {
      setSelecting(false);
      setSelectedKeys(new Set());
      setAnchor(null);
    }

    return result;
  }

  function setSelected(keys: string[], checked: boolean) {
    setSelectedKeys((current) => {
      const next = new Set(current);

      for (const key of keys) {
        if (checked) next.add(key);
        else next.delete(key);
      }

      return next;
    });
  }

  return (
    <SpecificationTotalsTable
      title='Сводная спецификация'
      totals={totals}
      purchaseQuantities={purchaseQuantities}
      rowSelection={{
        selecting,
        hideCheckboxes: true,
        selected,
        setSelected,
        disabled: inPurchase,
        anchor,
        setAnchor,
      }}
      actions={
        <div className='flex items-center gap-2'>
          {selecting && (
            <span className='text-sm text-neutral-500'>
              Выбрано: {selected.size}
            </span>
          )}
          {selected.size > 0 && (
            <SelectSupplierDialog
              suppliers={suppliers}
              rowCount={selected.size}
              onSubmit={chooseSupplier}
            />
          )}
          <Button
            variant={selecting ? 'secondary' : 'outline'}
            size='sm'
            onClick={toggleSelecting}
          >
            {selecting ? <X /> : <Pencil />}
            {selecting ? 'Отмена' : 'Редактировать'}
          </Button>
        </div>
      }
    />
  );
}
