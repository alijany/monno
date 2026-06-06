"use client";

import { Input, Dropdown } from '@/ui/atoms';
import { Button } from '@/ui/atoms/ui.button';
import { IconSearch, IconX } from '@tabler/icons-react';
import { useState } from 'react';
import { TransactionStatus, TransactionType, transactionStatusMap, transactionTypeMap } from './transaction.types';

interface TransactionFiltersProps {
    onFilterChange: (filters: TransactionFilters) => void;
    activeFilters: TransactionFilters;
}

export interface TransactionFilters {
    search?: string;
    type?: TransactionType;
    status?: TransactionStatus;
    fromDate?: string;
    toDate?: string;
}

export function TransactionFilters({ onFilterChange, activeFilters }: TransactionFiltersProps) {
    const [localFilters, setLocalFilters] = useState<TransactionFilters>(activeFilters);

    const hasActiveFilters = Boolean(
        activeFilters.search ||
        activeFilters.type ||
        activeFilters.status
    );

    const handleSearchChange = (value: string) => {
        const newFilters = { ...localFilters, search: value || undefined } as TransactionFilters;
        setLocalFilters(newFilters);
        onFilterChange(newFilters);
    };

    const handleFilterChange = (key: keyof TransactionFilters, value: string | TransactionType | TransactionStatus | null | undefined) => {
        const newFilters = { ...localFilters, [key]: value ?? undefined } as TransactionFilters;
        setLocalFilters(newFilters);
        onFilterChange(newFilters);
    };

    const clearFilters = () => {
        const clearedFilters = { search: undefined, type: undefined, status: undefined } as TransactionFilters;
        setLocalFilters(clearedFilters);
        onFilterChange(clearedFilters);
    };

    const typeItems: { label: string; value: TransactionType | null }[] = [
        { label: 'همه', value: null },
        ...Object.entries(transactionTypeMap).map(([k, v]) => ({ label: v, value: k as TransactionType })),
    ];

    const statusItems: { label: string; value: TransactionStatus | null }[] = [
        { label: 'همه', value: null },
        ...Object.entries(transactionStatusMap).map(([k, v]) => ({ label: v, value: k as TransactionStatus })),
    ];

    return (
        <div className="w-full">
            <div className="flex flex-col md:flex-row gap-3 w-full items-start md:items-center">
                <div className="w-full md:flex-1">
                    <Input
                        type="text"
                        placeholder="جستجو در تراکنش‌ها..."
                        value={localFilters.search ?? ''}
                        icon={<IconSearch className="w-4 h-4 text-slate-400" />}
                        onChange={(e) => handleSearchChange(e.target.value)}
                        containerClassName="w-full"
                    />
                </div>

                <div className="flex flex-col md:flex-row w-full md:w-auto gap-2 items-center">
                    <div className="w-full md:w-44">
                        <Dropdown<TransactionType>
                            items={typeItems}
                            value={(localFilters.type ?? null) as TransactionType | null}
                            onChange={(val) => handleFilterChange('type', val)}
                            placeholder="نوع"
                            variant="outline"
                            size="sm"
                        />
                    </div>

                    <div className="w-full md:w-44">
                        <Dropdown<TransactionStatus>
                            items={statusItems}
                            value={(localFilters.status ?? null) as TransactionStatus | null}
                            onChange={(val) => handleFilterChange('status', val)}
                            placeholder="وضعیت"
                            variant="outline"
                            size="sm"
                        />
                    </div>

                    {hasActiveFilters && (
                        <Button
                            onClick={clearFilters}
                            variant="outline"
                            className="flex items-center gap-2 px-4 py-2 text-red-600 border-red-200 hover:bg-red-50"
                        >
                            <IconX className="w-4 h-4" />
                            <span>پاک کردن</span>
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}
