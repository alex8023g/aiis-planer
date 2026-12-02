import type { SupplyStatus } from '@/generated/prisma/enums';

/// Статусы, на которых закупку по поставке ещё можно отменить: до оплаты счёта.
export const cancellableSupplyStatuses: readonly SupplyStatus[] = [
  'NOT_STARTED',
  'INVOICE_REQUESTED',
  'INVOICE_RECEIVED',
];
