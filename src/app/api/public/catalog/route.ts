import { NextResponse } from 'next/server';
import { createSupabaseAdminClient, isSupabaseConfigured } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error: 'Supabase não configurado no servidor. Defina as variáveis de ambiente no .env.local ou na Vercel.',
        configured: false,
      },
      { status: 503 }
    );
  }

  try {
    const supabase = createSupabaseAdminClient();

    const [promotersRes, storesRes, productsRes] = await Promise.all([
      supabase
        .from('promoters')
        .select('id, name, active')
        .eq('active', true)
        .order('name', { ascending: true }),
      supabase
        .from('stores')
        .select('id, name, chain_id, active, chains(id, name)')
        .eq('active', true)
        .order('name', { ascending: true }),
      supabase
        .from('products')
        .select('id, name, category, weight_grams, units_per_box, active, sort_order')
        .eq('active', true)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),
    ]);

    if (promotersRes.error || storesRes.error || productsRes.error) {
      return NextResponse.json(
        {
          error:
            promotersRes.error?.message ||
            storesRes.error?.message ||
            productsRes.error?.message ||
            'Erro ao carregar cadastros iniciais.',
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      configured: true,
      promoters: promotersRes.data || [],
      stores: storesRes.data || [],
      products: productsRes.data || [],
    });
  } catch (err) {
    console.error('Erro em GET /api/public/catalog:', err);
    return NextResponse.json({ error: 'Erro interno ao carregar catálogo.' }, { status: 500 });
  }
}
