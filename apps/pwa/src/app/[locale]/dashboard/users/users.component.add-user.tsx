'use client';

import { Role } from '@/components/auth/auth.constants.roles';
import { Button, Input } from '@/ui/atoms';
import { Dropdown } from '@/ui/atoms/ui.dropdown';
import { Modal } from '@/ui/atoms/ui.modal';
import { ResultModal } from '@/ui/molecules/result-modal';
import { IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAddUser } from './users.api';

interface AddUserFormProps {
    onSuccess?: () => void;
}

export function AddUserForm({ onSuccess }: AddUserFormProps) {
    const t = useTranslations('dashboard.users');
    const [isOpen, setIsOpen] = useState(false);
    const [phone, setPhone] = useState('');
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [role, setRole] = useState<Role | ''>('');
    const [isResultModalOpen, setIsResultModalOpen] = useState(false);

    const { submit, isLoading, error, reset } = useAddUser();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await submit({
                phone,
                firstName: firstName || undefined,
                lastName: lastName || undefined,
                role: role || undefined
            });
            setIsResultModalOpen(true);
            setPhone('');
            setFirstName('');
            setLastName('');
            setRole('');
            setIsOpen(false);
            if (onSuccess) onSuccess();
        } catch {
            setIsResultModalOpen(true);
        }
    };

    // Available roles for the dropdown
    const availableRoles = [
        { value: Role.USER, label: t('roles.user') },
        { value: Role.ADMIN, label: t('roles.admin') }
    ];

    const handleCloseResultModal = () => {
        setIsResultModalOpen(false);
        reset();
    };

    return (
        <>
            <Button onClick={() => setIsOpen(true)}>{t('addUser')}</Button>

            <Modal
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
                className='lg:min-w-[500px] bg-white'
            >
                <div className="p-6 flex flex-col gap-4">
                    <div className='flex justify-between items-center'>
                        <div className='font-bold text-lg lg:text-xl text-slate-700'>
                            {t('form.title')}
                        </div>

                        <Button variant='outline' className='!px-2' onClick={() => setIsOpen(false)} aria-label={t('form.close')}>
                            <IconX className='size-5' />
                        </Button>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label htmlFor="role" className="block text-sm font-medium text-gray-700 mb-1">
                                {t('form.role.label')}
                            </label>
                            <Dropdown
                                items={availableRoles}
                                value={role}
                                onChange={(value) => setRole(value as Role)}
                                placeholder={t('form.role.placeholder')}
                                variant="outline"
                            />
                        </div>

                        <Input
                            id="phone"
                            label={t('form.phone.label')}
                            type="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder={t('form.phone.placeholder')}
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
                                onClick={() => setIsOpen(false)}
                            >
                                {t('form.cancel')}
                            </Button>
                        </div>
                    </form>
                </div>
            </Modal>

            <ResultModal
                isOpen={isResultModalOpen}
                onClose={handleCloseResultModal}
                status={error ? 'error' : 'success'}
                title={t('result.title')}
                successTitle={t('result.successTitle')}
                successMessage={t('result.successMessage')}
                errorTitle={t('result.errorTitle')}
                errorMessage={error?.message || t('result.errorMessage')}
                closeButtonText={t('result.close')}
            />
        </>
    );
}
