import { NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/supabase/server';
import { createSupabaseAdminClient, isSupabaseConfigured } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase não configurado.' }, { status: 503 });
  }

  const user = await requireAdminUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  try {
    const supabase = createSupabaseAdminClient();

    const [
      promotersRes,
      chainsRes,
      storesRes,
      productsRes,
      closingsRes,
      salesRes,
      competitorsRes,
      photosRes,
      auditRes,
    ] = await Promise.all([
      supabase.from('promoters').select('*').order('name', { ascending: true }),
      supabase.from('chains').select('*').order('name', { ascending: true }),
      supabase.from('stores').select('*, chains(id, name)').order('name', { ascending: true }),
      supabase
        .from('products')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),
      supabase
        .from('closings')
        .select('*, promoter:promoters(id, name), store:stores(id, name, chain_id, chains(id, name))')
        .order('action_date', { ascending: false })
        .order('submitted_at', { ascending: false }),
      supabase.from('closing_product_sales').select('*'),
      supabase.from('closing_competitors').select('*').order('sort_order', { ascending: true }),
      supabase.from('closing_photos').select('*').order('created_at', { ascending: true }),
      supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200),
    ]);

    const firstError =
      promotersRes.error ||
      chainsRes.error ||
      storesRes.error ||
      productsRes.error ||
      closingsRes.error ||
      salesRes.error ||
      competitorsRes.error ||
      photosRes.error ||
      auditRes.error;

    if (firstError) {
      console.error('Erro ao consultar dados no bootstrap admin:', firstError);
      return NextResponse.json({ error: 'Não foi possível carregar os dados administrativos.' }, { status: 500 });
    }

    // Gerar signed URLs temporárias (1 hora) em lote para todas as fotos
    const rawPhotos = photosRes.data || [];
    const signedUrlMap = new Map<string, string>();

    if (rawPhotos.length > 0) {
      const paths = rawPhotos.map((p) => p.storage_path);
      const { data: signedList } = await supabase.storage
        .from('closing-photos')
        .createSignedUrls(paths, 3600);

      if (signedList) {
        signedList.forEach((entry) => {
          if (entry.path && entry.signedUrl) {
            signedUrlMap.set(entry.path, entry.signedUrl);
          }
        });
      }
    }

    // Agrupar relações por closing_id
    const salesByClosing = new Map<string, unknown[]>();
    (salesRes.data || []).forEach((s) => {
      const list = salesByClosing.get(s.closing_id) || [];
      list.push(s);
      salesByClosing.set(s.closing_id, list);
    });

    const compsByClosing = new Map<string, unknown[]>();
    (competitorsRes.data || []).forEach((c) => {
      const list = compsByClosing.get(c.closing_id) || [];
      list.push(c);
      compsByClosing.set(c.closing_id, list);
    });

    const photosByClosing = new Map<string, unknown[]>();
    rawPhotos.forEach((p) => {
      const list = photosByClosing.get(p.closing_id) || [];
      list.push({
        ...p,
        signed_url: signedUrlMap.get(p.storage_path) || null,
      });
      photosByClosing.set(p.closing_id, list);
    });

    const closings = (closingsRes.data || []).map((c) => ({
      ...c,
      product_sales: salesByClosing.get(c.id) || [],
      competitors: compsByClosing.get(c.id) || [],
      photos: photosByClosing.get(c.id) || [],
    }));

    return NextResponse.json({
      adminEmail: user.email,
      promoters: promotersRes.data || [],
      chains: chainsRes.data || [],
      stores: storesRes.data || [],
      products: productsRes.data || [],
      closings,
      auditLogs: auditRes.data || [],
    });
  } catch (err) {
    console.error('Erro em GET /api/admin/bootstrap:', err);
    return NextResponse.json({ error: 'Erro ao carregar dados administrativos.' }, { status: 500 });
  }
}
