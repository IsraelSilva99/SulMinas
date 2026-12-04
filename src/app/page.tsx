import Link from 'next/link';
import { Lock } from 'lucide-react';
import { SulMinasLogo } from '@/components/SulMinasLogo';
import { PromoterForm } from '@/components/public/PromoterForm';
import { createSupabaseAdminClient, isSupabaseConfigured } from '@/lib/supabase/admin';
import type { Product, Promoter, Store } from '@/types/database';

export const dynamic = 'force-dynamic';

async function getInitialCatalog(): Promise<{
  promoters: Promoter[];
  stores: Store[];
  products: Product[];
  error: string | null;
}> {
  if (!isSupabaseConfigured()) {
    return {
      promoters: [],
      stores: [],
      products: [],
      error: 'Supabase não configurado no servidor.',
    };
  }

  try {
    const supabase = createSupabaseAdminClient();
    const [promotersRes, storesRes, productsRes] = await Promise.all([
      supabase
        .from('promoters')
        .select('id, name, active, created_at')
        .eq('active', true)
        .order('name', { ascending: true }),
      supabase
        .from('stores')
        .select('id, name, chain_id, active, created_at, chains(id, name)')
        .eq('active', true)
        .order('name', { ascending: true }),
      supabase
        .from('products')
        .select('id, name, category, weight_grams, active, sort_order, created_at')
        .eq('active', true)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),
    ]);

    if (promotersRes.error || storesRes.error || productsRes.error) {
      return {
        promoters: [],
        stores: [],
        products: [],
        error: 'Não foi possível carregar os cadastros iniciais.',
      };
    }

    return {
      promoters: (promotersRes.data || []) as Promoter[],
      stores: (storesRes.data || []) as unknown as Store[],
      products: (productsRes.data || []) as Product[],
      error: null,
    };
  } catch {
    return {
      promoters: [],
      stores: [],
      products: [],
      error: 'Falha de conexão ao carregar o formulário.',
    };
  }
}

export default async function HomePage() {
  const initialCatalog = await getInitialCatalog();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 overflow-x-hidden">
      <header className="bg-blue-950 text-white border-b border-blue-900 sticky top-0 z-30 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <SulMinasLogo compact darkBg />
            <div className="hidden sm:block h-8 w-px bg-blue-800" />
            <div className="hidden sm:block">
              <span className="text-[10px] uppercase tracking-widest text-blue-300 font-bold block">
                Trade Marketing
              </span>
              <span className="text-sm font-bold text-white">Fechamento de Degustação</span>
            </div>
          </div>

          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-900/80 hover:bg-blue-800 text-blue-100 text-xs font-bold transition shrink-0"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Área Admin</span>
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <PromoterForm initialCatalog={initialCatalog} />
      </main>

      <footer className="bg-white border-t border-slate-200 py-4 px-4 text-center text-xs text-slate-500 space-y-1">
        <div>SulMinas Alimentos • Sistema de Trade Marketing • Vendas informadas pelas demonstradoras</div>
        <div className="text-xs font-medium text-slate-500">Feito com ❤ por Israel</div>
      </footer>
    </div>
  );
}
