'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { RootLayout } from '@/components/layout/layout.component.root';
import { ProfileForm } from '@/components/profile/profile.component.form';

/** A signed-in person's profile in the public shell, so a traveler never enters the panel. */
export default function ProfilePage() {
  return (
    <ProtectedRoute>
      <RootLayout>
        <div className="container mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:py-10">
          <ProfileForm />
        </div>
      </RootLayout>
    </ProtectedRoute>
  );
}
