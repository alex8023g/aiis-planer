import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { EditContractForm } from '@/components/forContractsPage/EditContractForm';
import { Header } from '@/components/Header';
import { buttonVariants } from '@/components/ui/button';
import { getContract } from '@/lib/contracts';
import { canEdit, requireUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function EditContractPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();

  /// Право проверяет и updateContract — здесь только не показываем форму,
  /// которую всё равно не сохранить.
  if (!canEdit(user)) redirect(`/contracts/${id}`);

  const contract = await getContract(id);

  if (!contract) notFound();

  return (
    <div className='min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100'>
      <Header
        user={user}
        current='contracts'
        title={`Редактирование: ${contract.number}`}
        action={
          <Link
            href={`/contracts/${contract.id}`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            <ArrowLeft />
            Договор
          </Link>
        }
      />
      <main className='mx-auto max-w-5xl p-6 sm:p-10'>
        <section className='rounded-xl border border-neutral-200 bg-white p-4 shadow-sm sm:p-6 dark:border-neutral-800 dark:bg-neutral-900'>
          <EditContractForm contract={contract} />
        </section>
      </main>
    </div>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const contract = await getContract(id);

  return {
    title: contract ? `Редактирование: ${contract.number}` : 'Договор',
  };
}
