import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAdminUser } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { calculateDurationHours, isCriticalClosing } from '@/lib/format';

const patchSchema = z.object({
  action_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  entry_time: z.string().optional(),
  exit_time: z.string().optional(),
  gondola_status: z.string().optional(),
  pdv_supplies_status: z.string().optional(),
  general_notes: z.string().nullable().optional(),
  restock_request: z.string().nullable().optional(),
  daily_rate: z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === '' || val === null || val === undefined) return null;
      const n = Number(String(val).replace(',', '.'));
      return Number.isNaN(n) || n < 0 ? null : Math.round(n * 100) / 100;
    })
    .optional(),
  possible_duplicate: z.boolean().optional(),
  product_sales: z
    .array(
      z.object({
        id: z.string().uuid(),
        worked: z.boolean(),
        quantity_sold: z.number().int().min(0).nullable(),
        store_price: z.number().min(0).nullable(),
        notes: z.string().nullable().optional(),
      })
    )
    .optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await requireAdminUser();
  if (!user) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });

  const { id } = await context.params;
  const body = await request.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dados inválidos para edição.' }, { status: 400 });
  }

  const supabase = createSupabaseAdminClient();
  const { data: current, error: fetchErr } = await supabase
    .from('closings')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchErr || !current) {
    return NextResponse.json({ error: 'Fechamento não encontrado.' }, { status: 404 });
  }

  const d = parsed.data;
  const entry = d.entry_time || current.entry_time;
  const exit = d.exit_time || current.exit_time;
  const durationHours = calculateDurationHours(entry, exit) || Number(current.duration_hours);

  const gondolaStatus = d.gondola_status || current.gondola_status;
  const pdvStatus = d.pdv_supplies_status || current.pdv_supplies_status;
  const hasCritical = isCriticalClosing(gondolaStatus, pdvStatus, [
    current.supply_toasts_status,
    current.supply_spoons_status,
    current.supply_napkins_status,
  ]);

  let totalUnitsSold = current.total_units_sold;

  if (d.product_sales && d.product_sales.length > 0) {
    for (const sale of d.product_sales) {
      await supabase
        .from('closing_product_sales')
        .update({
          worked: sale.worked,
          quantity_sold: sale.worked ? sale.quantity_sold : null,
          store_price: sale.worked ? sale.store_price : null,
          notes: sale.notes ?? null,
        })
        .eq('id', sale.id)
        .eq('closing_id', id);
    }

    const { data: allSales } = await supabase
      .from('closing_product_sales')
      .select('worked, quantity_sold')
      .eq('closing_id', id);

    totalUnitsSold = (allSales || []).reduce((acc, s) => {
      if (!s.worked || s.quantity_sold === null) return acc;
      return acc + Number(s.quantity_sold);
    }, 0);
  }

  const updates = {
    action_date: d.action_date ?? current.action_date,
    entry_time: entry,
    exit_time: exit,
    duration_hours: durationHours,
    gondola_status: gondolaStatus,
    pdv_supplies_status: pdvStatus,
    general_notes: d.general_notes !== undefined ? d.general_notes : current.general_notes,
    restock_request: d.restock_request !== undefined ? d.restock_request : current.restock_request,
    daily_rate: 'daily_rate' in body ? (d.daily_rate ?? null) : current.daily_rate,
    possible_duplicate:
      d.possible_duplicate !== undefined ? d.possible_duplicate : current.possible_duplicate,
    has_critical_alert: hasCritical,
    total_units_sold: totalUnitsSold,
    updated_at: new Date().toISOString(),
  };

  const { error: updErr } = await supabase.from('closings').update(updates).eq('id', id);
  if (updErr) {
    console.error('Erro ao atualizar fechamento:', updErr);
    return NextResponse.json({ error: 'Não foi possível atualizar o fechamento.' }, { status: 500 });
  }

  await supabase.from('audit_logs').insert({
    admin_email: user.email || 'admin',
    action: 'UPDATE_CLOSING',
    entity_type: 'closing',
    entity_id: id,
    details: { updatedFields: Object.keys(d) },
  });

  return NextResponse.json({ success: true });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await requireAdminUser();
  if (!user) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });

  const { id } = await context.params;
  const supabase = createSupabaseAdminClient();

  const { data: photos } = await supabase
    .from('closing_photos')
    .select('storage_path')
    .eq('closing_id', id);

  if (photos && photos.length > 0) {
    const paths = photos.map((p) => p.storage_path);
    await supabase.storage.from('closing-photos').remove(paths);
  }

  const { error } = await supabase.from('closings').delete().eq('id', id);
  if (error) {
    console.error('Erro ao excluir fechamento:', error);
    return NextResponse.json({ error: 'Não foi possível excluir o fechamento.' }, { status: 500 });
  }

  await supabase.from('audit_logs').insert({
    admin_email: user.email || 'admin',
    action: 'DELETE_CLOSING',
    entity_type: 'closing',
    entity_id: id,
    details: { photosRemoved: photos?.length || 0 },
  });

  return NextResponse.json({ success: true });
}
