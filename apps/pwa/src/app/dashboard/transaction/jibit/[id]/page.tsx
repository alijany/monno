'use client';

import { use } from 'react';
import { PaymentCallbackComponent } from '../../transaction.component.payment-callback';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function PaymentCallbackPage({ params }: PageProps) {
  const { id } = use(params);
  return <PaymentCallbackComponent transactionId={id} />;
}
