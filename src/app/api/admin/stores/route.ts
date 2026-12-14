import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAdminUser } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const createSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome da loja.').max(160),
  chain_id: z.string().uuid().optional(),
  new_chain_name: z.string().trim().min(2).max(80).optional(),
});

const updateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(160).optional(),
  chain_id: z.string().uuid().optional(),
  active: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  const user = await requireAdminUser();
  if (!user) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });

  const body = await request.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Dados inválidos.' }, { status: 400 });
  }

  const supabase = createSupabaseAdminClient();
  let chainId = parsed.data.chain_id;

  if (!chainId && parsed.data.new_chain_name) {
    const chainName = parsed.data.new_chain_name.toUpperCase();
    const { data: existingChain } = await supabase
      .from('chains')
      .select('id')
      .eq('name', chainName)
      .maybeSingle();

    if (existingChain) {
      chainId = existingChain.id;
    } else {
      const { data: createdChain, error: chainErr } = await supabase
        .from('chains')
        .insert({ name: chainName, active: true })
        .select('id')
        .single();
      if (chainErr || !createdChain) {
        console.error('Erro ao criar rede:', chainErr);
        return NextResponse.json({ error: 'Não foi possível criar a rede.' }, { status: 500 });
      }
      chainId = createdChain.id;
    }
  }

  if (!chainId) {
    return NextResponse.json({ error: 'Selecione ou informe a rede da loja.' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('stores')
    .insert({ name: parsed.data.name, chain_id: chainId, active: true })
    .select('*, chains(id, name)')
    .single();

  if (error) {
    console.error('Erro em /api/admin/stores:', error);
    return NextResponse.json({ error: 'Não foi possível salvar a loja.' }, { status: 500 });
  }

  await supabase.from('audit_logs').insert({
    admin_email: user.email || 'admin',
    action: 'CREATE_STORE',
    entity_type: 'store',
    entity_id: data.id,
    details: { name: data.name, chain_id: chainId },
  });

  return NextResponse.json({ store: data });
}

export async function PATCH(request: NextRequest) {
  const user = await requireAdminUser();
  if (!user) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });

  const body = await request.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 });
  }

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.chain_id !== undefined) updates.chain_id = parsed.data.chain_id;
  if (parsed.data.active !== undefined) updates.active = parsed.data.active;

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from('stores')
    .update(updates)
    .eq('id', parsed.data.id)
    .select('*, chains(id, name)')
    .single();

  if (error) {
    console.error('Erro em /api/admin/stores:', error);
    return NextResponse.json({ error: 'Não foi possível salvar a loja.' }, { status: 500 });
  }

  await supabase.from('audit_logs').insert({
    admin_email: user.email || 'admin',
    action: 'UPDATE_STORE',
    entity_type: 'store',
    entity_id: data.id,
    details: updates,
  });

  return NextResponse.json({ store: data });
}
