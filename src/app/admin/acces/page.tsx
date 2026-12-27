import type { Metadata } from 'next';

import { AdminCredentialsForm } from '@/components/admin/AdminCredentialsForm';
import { requireAdminPage } from '@/server/admin';
import { db } from '@/server/db';

export const metadata: Metadata = { title: 'Mon accès' };

export default async function AdminAccess() {
  const admin = await requireAdminPage('/admin/acces');
  const [u] = await db()`select admin_email, admin_password_at from users where id = ${admin.id}`;
  return (
    <div className="view">
      <div className="page-head">
        <div>
          <h1 className="h-app">Mon accès</h1>
          <div className="sub">
            Ton email et ton mot de passe pour entrer dans l'administration sur{' '}
            <span className="num">/connexion/admin</span>, sans code de secours.
          </div>
        </div>
      </div>
      <AdminCredentialsForm initialEmail={u.admin_email} hasPassword={!!u.admin_password_at} />
    </div>
  );
}
