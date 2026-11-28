import { Header } from '@/components/Header';
import { requireUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Закупка оборудования' };

/// Закупка оборудования.
export default async function PurchaseEquipmentPage() {
  const user = await requireUser();

  return (
    <div className='min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100'>
      <Header user={user} current='purchaseequipment' />
      <main className='w-fit max-w-full p-2 sm:p-4' />
    </div>
  );
}
