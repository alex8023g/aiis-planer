'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { updateContract } from '@/app/contracts/actions';
import { ContractForm } from '@/components/forContractsPage/ContractForm';
import { buttonVariants } from '@/components/ui/button';
import { contractToFormFields } from '@/lib/contract-form';
import { cn } from '@/lib/utils';
import type { ContractFormFields } from '@/lib/contract-form';
import type { ContractDetail } from '@/lib/contracts';

/// Форма правки на странице /contracts/[id]/edit. Удаления нет намеренно:
/// договоры заливает импорт реестра (scripts/extract_contracts.py), и
/// удалённая строка вернулась бы при следующем прогоне.
export function EditContractForm({ contract }: { contract: ContractDetail }) {
  const router = useRouter();
  const back = `/contracts/${contract.id}`;

  async function handleUpdate(fields: ContractFormFields) {
    const result = await updateContract(contract.id, fields);

    return result.ok ? { ok: true as const, id: contract.id } : result;
  }

  return (
    <ContractForm
      submitLabel='Сохранить'
      initialValues={contractToFormFields(contract)}
      onSubmit={handleUpdate}
      onSaved={() => router.push(back)}
      cancel={
        /// Через cn: buttonVariants отдаёт и border-transparent, и border-border,
        /// и без слияния классов побеждает прозрачная рамка.
        <Link
          href={back}
          className={cn(buttonVariants({ variant: 'outline' }))}
        >
          Отмена
        </Link>
      }
      files={contract.files}
    />
  );
}
