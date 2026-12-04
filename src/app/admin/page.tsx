import { redirect } from 'next/navigation';
import { requireAdminUser } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/admin';
import { AdminApp } from '@/components/admin/AdminApp';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-amber-300 p-6 max-w-lg text-sm space-y-2 shadow">
          <h1 className="text-lg font-extrabold text-blue-950">
            Configuração do Supabase Pendente
          </h1>
          <p className="text-slate-600">
            Configure as variáveis <code>NEXT_PUBLIC_SUPABASE_URL</code>,{' '}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> e{' '}
            <code>SUPABASE_SERVICE_ROLE_KEY</code> no arquivo <code>.env.local</code> (ou nas
            Environment Variables da Vercel) e execute o script <code>supabase/schema.sql</code>.
          </p>
        </div>
      </div>
    );
  }

  const user = await requireAdminUser();
  if (!user) {
    redirect('/admin/login');
  }

  return <AdminApp />;
}
