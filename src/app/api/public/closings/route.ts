import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient, isSupabaseConfigured } from '@/lib/supabase/admin';
import { calculateDurationHours, isCriticalClosing } from '@/lib/format';

const ipHits = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 15;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now > entry.resetAt) {
    ipHits.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) return false;
  entry.count += 1;
  return true;
}

const optionalNonNegInt = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === '' || val === null || val === undefined) return null;
    const n = Number(val);
    return Number.isNaN(n) ? null : Math.max(0, Math.round(n));
  });

const optionalNonNegNum = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === '' || val === null || val === undefined) return null;
    const normalized = typeof val === 'string' ? val.replace(',', '.') : val;
    const n = Number(normalized);
    return Number.isNaN(n) ? null : Math.max(0, n);
  });

const closingPayloadSchema = z.object({
  // Honeypot anti-spam (deve vir vazio)
  website: z.string().max(0).optional().default(''),
  confirmDuplicate: z.boolean().optional().default(false),
  uploadSessionId: z.string().min(8).max(80),

  // Etapa 1
  promoter_id: z.string().uuid('Selecione uma demonstradora válida.'),
  store_id: z.string().uuid('Selecione uma loja válida.'),
  action_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida.'),
  entry_time: z.string().regex(/^\d{2}:\d{2}/, 'Informe o horário de entrada.'),
  exit_time: z.string().regex(/^\d{2}:\d{2}/, 'Informe o horário de saída.'),
  store_release_delay: z.boolean(),
  store_release_delay_reason: z.string().max(500).nullable().optional(),

  // Etapa 2
  product_sales: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        worked: z.boolean(),
        quantity_sold: optionalNonNegInt,
        store_price: optionalNonNegNum,
        initial_stock: optionalNonNegInt,
        final_stock: optionalNonNegInt,
        notes: z.string().max(500).nullable().optional(),
      })
    )
    .min(1, 'Informe os produtos da ação.'),

  // Etapa 3
  cups_initial: optionalNonNegInt,
  boxes_initial: optionalNonNegInt,
  cups_tasting: optionalNonNegInt,
  tubes_requeijao_used: optionalNonNegInt,
  tubes_cheddar_used: optionalNonNegInt,
  toast_packs_started: optionalNonNegInt,
  had_losses: z.boolean(),
  cups_lost: optionalNonNegInt,
  loss_reasons: z.array(z.string().max(80)).optional().default([]),
  cups_remaining: optionalNonNegInt,
  boxes_remaining: optionalNonNegInt,
  toasts_leftover: z.boolean().nullable().optional(),
  toast_packs_leftover: optionalNonNegInt,
  supply_toasts_status: z.string().min(1),
  supply_spoons_status: z.string().min(1),
  supply_napkins_status: z.string().min(1),

  // Etapa 4
  sulminas_exposure: z.string().max(200).nullable().optional(),
  competitor_notes: z.string().max(1000).nullable().optional(),
  competitors: z
    .array(
      z.object({
        brand_name: z.string().trim().min(1).max(120),
        product_name: z.string().trim().min(1).max(160),
        related_product_id: z.string().uuid().nullable().optional(),
        weight_grams: optionalNonNegNum,
        shelf_price: optionalNonNegNum,
        on_promotion: z.string().max(60).nullable().optional(),
        declared_quantity_sold: optionalNonNegInt,
      })
    )
    .optional()
    .default([]),

  // Etapa 5
  clients_tasted: optionalNonNegInt,
  clients_bought_after_tasting: optionalNonNegInt,
  promoter_perception: z.string().max(1000).nullable().optional(),
  consumer_comments: z.array(z.string()).optional().default([]),
  consumer_notes: z.string().max(1000).nullable().optional(),

  // Etapa 6
  gondola_status: z.string().min(1, 'Selecione o status da gôndola.'),
  pdv_supplies_status: z.string().min(1, 'Selecione o status dos insumos.'),
  general_notes: z.string().max(1500).nullable().optional(),
  restock_request: z.string().max(1000).nullable().optional(),

  // Etapa 7: caminhos já subidos via Signed Upload URL
  photos: z
    .array(
      z.object({
        photo_type: z.enum(['gondola', 'promoter', 'competitor', 'damaged_expired', 'extra']),
        storage_path: z.string().min(10).max(300),
        caption: z.string().max(200).nullable().optional(),
      })
    )
    .min(2, 'Anexe as duas fotos obrigatórias.'),
});

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Servidor sem configuração do Supabase.' },
      { status: 503 }
    );
  }

  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown';

  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: 'Muitos envios em sequência. Aguarde alguns minutos e tente novamente.' },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = closingPayloadSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        { error: firstIssue?.message || 'Verifique os campos obrigatórios do formulário.' },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // Regras de negócio
    const durationHours = calculateDurationHours(data.entry_time, data.exit_time);
    if (durationHours <= 0) {
      return NextResponse.json(
        { error: 'O horário de saída deve ser posterior ao horário de entrada.' },
        { status: 400 }
      );
    }

    if (data.store_release_delay && !data.store_release_delay_reason?.trim()) {
      return NextResponse.json(
        { error: 'Informe o motivo do atraso na liberação da loja.' },
        { status: 400 }
      );
    }

    if (
      data.clients_tasted !== null &&
      data.clients_bought_after_tasting !== null &&
      data.clients_bought_after_tasting > data.clients_tasted
    ) {
      return NextResponse.json(
        { error: 'Clientes que compraram após experimentar não pode ser maior que os que experimentaram.' },
        { status: 400 }
      );
    }

    for (const sale of data.product_sales) {
      if (sale.worked && (sale.quantity_sold === null || sale.store_price === null)) {
        return NextResponse.json(
          { error: 'Para todo produto trabalhado, informe a quantidade vendida (pode ser 0) e o preço na loja.' },
          { status: 400 }
        );
      }
    }

    // Validar que todas as fotos pertencem à sessão atual e não contêm path traversal
    const safeSession = data.uploadSessionId.replace(/[^a-zA-Z0-9_-]/g, '');
    const expectedPrefix = `uploads/${safeSession}/`;
    const strictPathRegex = /^uploads\/[a-zA-Z0-9_-]+\/[a-z_]+-[0-9a-f-]+\.(jpg|jpeg|png|webp|heic)$/;
    for (const ph of data.photos) {
      if (
        ph.storage_path.includes('..') ||
        !ph.storage_path.startsWith(expectedPrefix) ||
        !strictPathRegex.test(ph.storage_path)
      ) {
        return NextResponse.json(
          { error: 'Caminho de foto inválido para esta sessão.' },
          { status: 400 }
        );
      }
    }

    const hasGondola = data.photos.some((p) => p.photo_type === 'gondola');
    const hasPromoter = data.photos.some((p) => p.photo_type === 'promoter');
    if (!hasGondola || !hasPromoter) {
      return NextResponse.json(
        { error: 'As fotos obrigatórias da gôndola e da demonstradora precisam ser anexadas.' },
        { status: 400 }
      );
    }

    const requiresDamagedPhoto =
      data.had_losses &&
      data.loss_reasons.some((r) => r === 'Vencidos' || r === 'Estufados');

    if (requiresDamagedPhoto && !data.photos.some((p) => p.photo_type === 'damaged_expired')) {
      return NextResponse.json(
        { error: 'Quando há produtos vencidos ou estufados, anexe a foto da validade e do lote.' },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();

    // Checagem de possível duplicidade (sem expor dados anteriores)
    const { count: existingCount } = await supabase
      .from('closings')
      .select('id', { count: 'exact', head: true })
      .eq('promoter_id', data.promoter_id)
      .eq('store_id', data.store_id)
      .eq('action_date', data.action_date);

    const hasDuplicate = (existingCount || 0) > 0;

    if (hasDuplicate && !data.confirmDuplicate) {
      return NextResponse.json(
        {
          duplicateWarning: true,
          message:
            'Já existe um fechamento registrado para esta demonstradora, nesta loja e nesta data. Se este for um segundo turno legítimo, clique em "Confirmar e Enviar Mesmo Assim".',
        },
        { status: 409 }
      );
    }

    const totalUnitsSold = data.product_sales.reduce((acc, ps) => {
      if (!ps.worked || ps.quantity_sold === null) return acc;
      return acc + ps.quantity_sold;
    }, 0);

    const hasCriticalAlert = isCriticalClosing(data.gondola_status, data.pdv_supplies_status, [
      data.supply_toasts_status,
      data.supply_spoons_status,
      data.supply_napkins_status,
    ]);

    const { data: closingRow, error: closingErr } = await supabase
      .from('closings')
      .insert({
        promoter_id: data.promoter_id,
        store_id: data.store_id,
        action_date: data.action_date,
        entry_time: data.entry_time,
        exit_time: data.exit_time,
        duration_hours: durationHours,
        store_release_delay: data.store_release_delay,
        store_release_delay_reason: data.store_release_delay
          ? data.store_release_delay_reason?.trim() || null
          : null,
        submitted_at: new Date().toISOString(),
        possible_duplicate: hasDuplicate,
        total_units_sold: totalUnitsSold,

        cups_initial: data.cups_initial,
        boxes_initial: data.boxes_initial,
        cups_tasting: data.cups_tasting,
        tubes_requeijao_used: data.tubes_requeijao_used,
        tubes_cheddar_used: data.tubes_cheddar_used,
        toast_packs_started: data.toast_packs_started,
        had_losses: data.had_losses,
        cups_lost: data.had_losses ? data.cups_lost : null,
        loss_reasons: data.had_losses ? data.loss_reasons : [],
        cups_remaining: data.cups_remaining,
        boxes_remaining: data.boxes_remaining,
        toasts_leftover: data.toasts_leftover ?? null,
        toast_packs_leftover: data.toasts_leftover ? data.toast_packs_leftover : null,
        supply_toasts_status: data.supply_toasts_status,
        supply_spoons_status: data.supply_spoons_status,
        supply_napkins_status: data.supply_napkins_status,

        sulminas_exposure: data.sulminas_exposure || null,
        competitor_notes: data.competitor_notes?.trim() || null,

        clients_tasted: data.clients_tasted,
        clients_bought_after_tasting: data.clients_bought_after_tasting,
        promoter_perception: data.promoter_perception?.trim() || null,
        consumer_comments: data.consumer_comments || [],
        consumer_notes: data.consumer_notes?.trim() || null,

        gondola_status: data.gondola_status,
        pdv_supplies_status: data.pdv_supplies_status,
        general_notes: data.general_notes?.trim() || null,
        restock_request: data.restock_request?.trim() || null,
        has_critical_alert: hasCriticalAlert,
      })
      .select('id')
      .single();

    if (closingErr || !closingRow) {
      console.error('Erro ao inserir fechamento:', closingErr);
      return NextResponse.json(
        { error: 'Não foi possível salvar o fechamento. Verifique os dados e tente novamente.' },
        { status: 500 }
      );
    }

    const closingId = closingRow.id;

    const salesToInsert = data.product_sales.map((ps) => ({
      closing_id: closingId,
      product_id: ps.product_id,
      worked: ps.worked,
      quantity_sold: ps.worked ? ps.quantity_sold : null,
      store_price: ps.worked ? ps.store_price : null,
      initial_stock: ps.worked ? ps.initial_stock : null,
      final_stock: ps.worked ? ps.final_stock : null,
      notes: ps.notes?.trim() || null,
    }));

    const { error: salesErr } = await supabase
      .from('closing_product_sales')
      .insert(salesToInsert);
    if (salesErr) console.error('Erro ao salvar vendas por produto:', salesErr);

    if (data.competitors.length > 0) {
      const compsToInsert = data.competitors.map((comp, idx) => ({
        closing_id: closingId,
        brand_name: comp.brand_name,
        product_name: comp.product_name,
        related_product_id: comp.related_product_id || null,
        weight_grams: comp.weight_grams,
        shelf_price: comp.shelf_price,
        on_promotion: comp.on_promotion || null,
        declared_quantity_sold: comp.declared_quantity_sold,
        sort_order: idx,
      }));
      const { error: compErr } = await supabase
        .from('closing_competitors')
        .insert(compsToInsert);
      if (compErr) console.error('Erro ao salvar concorrentes:', compErr);
    }

    const photoRecords = data.photos.map((ph) => ({
      closing_id: closingId,
      photo_type: ph.photo_type,
      storage_path: ph.storage_path,
      caption: ph.caption || null,
    }));

    const { error: photoErr } = await supabase.from('closing_photos').insert(photoRecords);
    if (photoErr) console.error('Erro ao salvar registro de fotos:', photoErr);

    return NextResponse.json({
      success: true,
      id: closingId,
      possibleDuplicate: hasDuplicate,
      message: 'Fechamento enviado com sucesso! Obrigado por contribuir com os resultados da SulMinas.',
    });
  } catch (err) {
    console.error('Erro em POST /api/public/closings:', err);
    return NextResponse.json(
      { error: 'Erro inesperado ao processar o envio. Tente novamente.' },
      { status: 500 }
    );
  }
}
