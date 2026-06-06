import { fetcher } from "@/libs/api/api.util.fetcher";
import { useSwrHelper } from "@/libs/api/api.hook.use-swr-helper";
import useSWR from "swr";
import { GetTransactionsResponse, TransactionFilterDto } from "./transaction.types";

export function useTransactions(filters?: TransactionFilterDto) {
  const query = new URLSearchParams(
    Object.entries(filters || {})
      .filter(([, value]) => value !== undefined && value !== null)
      .reduce((acc, [key, value]) => ({
        ...acc,
        [key]: value?.toString() || ''
      }), {})
  ).toString();

  const swr = useSWR<GetTransactionsResponse>(`/transactions?${query}`, fetcher);
  return useSwrHelper(swr);
}

export function useTransactionDetails(id?: string | number) {
  const swr = useSWR<GetTransactionsResponse['items'][0]>(
    id ? `/transactions/${id}` : null,
    fetcher
  );
  return useSwrHelper(swr);
}

