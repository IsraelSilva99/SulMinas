import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAdminUser } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const createSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome da demonstradora.').max(120),
});

const updateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(120).optional(),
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
  const { data, error } = await supabase
    .from('promoters')
    .insert({ name: parsed.data.name, active: true })
    .select('*')
    .single();

  if (error) {
    console.error('Erro em POST /api/admin/promoters:', error);
    return NextResponse.json({ error: 'Não foi possível cadastrar a demonstradora.' }, { status: 500 });
  }

  await supabase.from('audit_logs').insert({
    admin_email: user.email || 'admin',
    action: 'CREATE_PROMOTER',
    entity_type: 'promoter',
    entity_id: data.id,
    details: { name: data.name },
  });

  return NextResponse.json({ promoter: data });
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
  if (parsed.data.active !== undefined) updates.active = parsed.data.active;

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from('promoters')
    .update(updates)
    .eq('id', parsed.data.id)
    .select('*')
    .single();

  if (error) {
    console.error('Erro em POST /api/admin/promoters:', error);
    return NextResponse.json({ error: 'Não foi possível cadastrar a demonstradora.' }, { status: 500 });
  }

  await supabase.from('audit_logs').insert({
    admin_email: user.email || 'admin',
    action: 'UPDATE_PROMOTER',
    entity_type: 'promoter',
    entity_id: data.id,
    details: updates,
  });

  return NextResponse.json({ promoter: data });
}
