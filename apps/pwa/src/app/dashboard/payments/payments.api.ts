import { fetcher, patchFetcher } from "@/libs/api/api.util.fetcher";
import { useSwrHelper, useSwrMutationHelper } from "@/libs/api/api.hook.use-swr-helper";
import useSWR from "swr";
import useSWRMutation from "swr/mutation";
import {
  GetPaymentReceiptsResponse,
  PaymentReceipt,
  PaymentReceiptFilterDto,
  VerifyPaymentReceiptDto
} from "./payments.types";

// Hook for fetching payment receipts (for admin)
export function usePaymentReceipts(filters?: PaymentReceiptFilterDto) {
  const query = new URLSearchParams(
    Object.entries(filters || {})
      .filter(([, value]) => value !== undefined && value !== null)
      .reduce((acc, [key, value]) => ({
        ...acc,
        [key]: value?.toString() || ''
      }), {})
  ).toString();

  const swr = useSWR<GetPaymentReceiptsResponse>(
    `/payment/admin/receipts?${query}`,
    fetcher
  );
  return useSwrHelper(swr);
}

// Hook for verifying payment receipt (for admin)
export function useVerifyPaymentReceipt() {
  const swrMutation = useSWRMutation(
    `/payment/receipt/verify`,
    patchFetcher<VerifyPaymentReceiptDto, PaymentReceipt>
  );
  return useSwrMutationHelper(swrMutation);
}
