'use client';

import { Role } from '@/components/auth/auth.constants.roles';
import { Button, Input } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { IconShieldCheck, IconUser, IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { useAddUser } from './users.api';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

interface AddUserFormProps {
    onSuccess?: () => void;
}

const normalizeDigits = (value: string) =>
    value
        .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
        .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));

const MOBILE = /^09\d{9}$/;

export function AddUserForm({ onSuccess }: AddUserFormProps) {
    const t = useTranslations('dashboard.users');
    const errorMessage = useApiErrorMessage();
    const [isOpen, setIsOpen] = useState(false);
    const [phone, setPhone] = useState('');
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [role, setRole] = useState<Role.USER | Role.ADMIN>(Role.USER);
    const [formError, setFormError] = useState<string | null>(null);

    const { submit, isLoading, reset } = useAddUser();

    const close = () => {
        setIsOpen(false);
        setPhone('');
        setFirstName('');
        setLastName('');
        setRole(Role.USER);
        setFormError(null);
        reset();
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const normalizedPhone = normalizeDigits(phone).replace(/[\s-]/g, '');
        if (!MOBILE.test(normalizedPhone)) {
            setFormError(t('form.phone.invalid'));
            return;
        }

        try {
            setFormError(null);
            await submit({
                phone: normalizedPhone,
                firstName: firstName.trim() || undefined,
                lastName: lastName.trim() || undefined,
                role,
            });
            close();
            if (onSuccess) onSuccess();
            toast.success(t('result.successMessage'));
        } catch (error) {
            setFormError(errorMessage(error, t('result.errorMessage')));
        }
    };

    const availableRoles = [
        {
            value: Role.USER,
            label: t('roles.user'),
            description: t('form.role.userDescription'),
            icon: IconUser,
        },
        {
            value: Role.ADMIN,
            label: t('roles.admin'),
            description: t('form.role.adminDescription'),
            icon: IconShieldCheck,
        },
    ] as const;

    return (
        <>
            <Button onClick={() => setIsOpen(true)}>{t('grantAccess')}</Button>

            <Modal
                isOpen={isOpen}
                onClose={close}
                className='bg-white !overflow-y-auto lg:min-w-[540px]'
            >
                <div className="p-6 flex flex-col gap-4">
                    <div className='flex justify-between items-center'>
                        <div className='font-bold text-lg lg:text-xl text-slate-700'>
                            {t('form.title')}
                        </div>

                        <Button variant='outline' className='!px-2' onClick={close} aria-label={t('form.close')}>
                            <IconX className='size-5' />
                        </Button>
                    </div>

                    <p className="text-sm leading-6 text-slate-600">
                        {t('form.intro')}
                    </p>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <fieldset>
                            <legend className="mb-2 text-sm font-medium text-slate-700">
                                {t('form.role.label')}
                            </legend>
                            <div className="grid gap-2 sm:grid-cols-2">
                                {availableRoles.map((item) => {
                                    const Icon = item.icon;
                                    const selected = role === item.value;
                                    return (
                                        <label
                                            key={item.value}
                                            className={`cursor-pointer rounded-2xl border p-3 transition-colors ${selected ? 'border-primary bg-primary-50' : 'border-slate-200 hover:bg-slate-50'}`}
                                        >
                                            <input
                                                type="radio"
                                                name="platform-role"
                                                value={item.value}
                                                checked={selected}
                                                onChange={() => setRole(item.value)}
                                                className="sr-only"
                                            />
                                            <span className="flex items-start gap-2.5">
                                                <Icon className="mt-0.5 size-5 shrink-0 text-slate-500" />
                                                <span>
                                                    <span className="block text-sm font-semibold text-slate-900">
                                                        {item.label}
                                                    </span>
                                                    <span className="mt-1 block text-xs leading-5 text-slate-500">
                                                        {item.description}
                                                    </span>
                                                </span>
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>
                        </fieldset>

                        <Input
                            id="phone"
                            label={t('form.phone.label')}
                            type="tel"
                            value={phone}
                            onChange={(e) => {
                                setPhone(e.target.value);
                                setFormError(null);
                            }}
                            placeholder={t('form.phone.placeholder')}
                            dir="ltr"
                            inputMode="tel"
                            autoComplete="tel"
                            error={formError ?? undefined}
                            required
                        />

                        <Input
                            id="firstName"
                            label={t('form.firstName.label')}
                            value={firstName}
                            onChange={(e) => setFirstName(e.target.value)}
                            placeholder={t('form.firstName.placeholder')}
                        />

                        <Input
                            id="lastName"
                            label={t('form.lastName.label')}
                            value={lastName}
                            onChange={(e) => setLastName(e.target.value)}
                            placeholder={t('form.lastName.placeholder')}
                        />

                        <div className="flex gap-4 pt-4">
                            <Button
                                type="submit"
                                className="flex-1"
                                disabled={isLoading || !phone}
                            >
                                {isLoading ? t('form.submitting') : t('form.submit')}
                            </Button>
                            <Button
                                type="button"
                                variant='ghost'
                                className="flex-1"
                                onClick={close}
                            >
                                {t('form.cancel')}
                            </Button>
                        </div>
                    </form>
                </div>
            </Modal>
        </>
    );
}
