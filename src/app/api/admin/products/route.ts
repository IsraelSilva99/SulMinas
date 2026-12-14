import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAdminUser } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

import { suggestUnitsPerBox } from '@/lib/format';

const optionalWeight = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === '' || val === null || val === undefined) return null;
    const n = Number(String(val).replace(',', '.'));
    return Number.isNaN(n) || n <= 0 ? null : n;
  });

const optionalUnitsPerBox = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === '' || val === null || val === undefined) return null;
    const n = Math.round(Number(val));
    return Number.isNaN(n) || n <= 0 ? null : n;
  });

const createSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do produto.').max(140),
  category: z.string().trim().max(100).optional().default(''),
  weight_grams: optionalWeight,
  units_per_box: optionalUnitsPerBox,
});

const updateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(140).optional(),
  category: z.string().trim().max(100).optional(),
  weight_grams: optionalWeight.optional(),
  units_per_box: optionalUnitsPerBox.optional(),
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

  const unitsPerBox =
    parsed.data.units_per_box ?? suggestUnitsPerBox(parsed.data.weight_grams);

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from('products')
    .insert({
      name: parsed.data.name,
      category: parsed.data.category,
      weight_grams: parsed.data.weight_grams,
      units_per_box: unitsPerBox,
      active: true,
      sort_order: 99,
    })
    .select('*')
    .single();

  if (error) {
    console.error('Erro em /api/admin/products:', error);
    return NextResponse.json({ error: 'Não foi possível salvar o produto.' }, { status: 500 });
  }

  await supabase.from('audit_logs').insert({
    admin_email: user.email || 'admin',
    action: 'CREATE_PRODUCT',
    entity_type: 'product',
    entity_id: data.id,
    details: { name: data.name, category: data.category, weight_grams: data.weight_grams },
  });

  return NextResponse.json({ product: data });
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
  if (parsed.data.category !== undefined) updates.category = parsed.data.category;
  if ('weight_grams' in body) {
    updates.weight_grams = parsed.data.weight_grams ?? null;
    if (!('units_per_box' in body)) {
      const suggested = suggestUnitsPerBox(parsed.data.weight_grams);
      if (suggested !== null) updates.units_per_box = suggested;
    }
  }
  if ('units_per_box' in body) updates.units_per_box = parsed.data.units_per_box ?? null;
  if (parsed.data.active !== undefined) updates.active = parsed.data.active;

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from('products')
    .update(updates)
    .eq('id', parsed.data.id)
    .select('*')
    .single();

  if (error) {
    console.error('Erro em /api/admin/products:', error);
    return NextResponse.json({ error: 'Não foi possível salvar o produto.' }, { status: 500 });
  }

  await supabase.from('audit_logs').insert({
    admin_email: user.email || 'admin',
    action: 'UPDATE_PRODUCT',
    entity_type: 'product',
    entity_id: data.id,
    details: updates,
  });

  return NextResponse.json({ product: data });
}
