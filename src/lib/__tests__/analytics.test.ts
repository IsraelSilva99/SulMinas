import { describe, expect, it } from 'vitest';
import {
  buildCompetitorComparisons,
  computeOverviewMetrics,
} from '@/lib/analytics';
import {
  calcBoxes,
  calcPricePerKg,
  calculateDurationHours,
  formatNumber,
  suggestUnitsPerBox,
} from '@/lib/format';
import type { Closing, Product } from '@/types/database';

const PRODUCTS: Product[] = [
  {
    id: 'p1',
    name: 'Requeijão Profissional Roseli',
    category: 'Requeijão',
    weight_grams: 1500,
    units_per_box: 10,
    active: true,
    sort_order: 1,
    created_at: '2026-01-01',
  },
  {
    id: 'p2',
    name: 'Cheddar Profissional Roseli',
    category: 'Cheddar',
    weight_grams: 1500,
    units_per_box: 10,
    active: true,
    sort_order: 2,
    created_at: '2026-01-01',
  },
  {
    id: 'p3',
    name: 'Roseli Copo',
    category: 'Copo',
    weight_grams: null,
    units_per_box: null,
    active: true,
    sort_order: 3,
    created_at: '2026-01-01',
  },
];

function makeClosing(overrides: Partial<Closing>): Closing {
  return {
    id: 'c1',
    promoter_id: 'prom1',
    store_id: 'st1',
    action_date: '2026-12-01',
    entry_time: '09:00:00',
    exit_time: '13:00:00',
    duration_hours: 4,
    store_release_delay: false,
    store_release_delay_reason: null,
    submitted_at: '2026-12-01T13:10:00Z',
    possible_duplicate: false,
    total_units_sold: 0,
    daily_rate: null,
    cups_initial: null,
    boxes_initial: null,
    cups_tasting: 20,
    tubes_requeijao_used: null,
    tubes_cheddar_used: null,
    toast_packs_started: null,
    had_losses: false,
    cups_lost: null,
    loss_reasons: [],
    cups_remaining: null,
    boxes_remaining: null,
    toasts_leftover: null,
    toast_packs_leftover: null,
    supply_toasts_status: 'Suficiente para o próximo dia',
    supply_spoons_status: 'Suficiente para o próximo dia',
    supply_napkins_status: 'Suficiente para o próximo dia',
    sulminas_exposure: 'Mesmo espaço',
    competitor_notes: null,
    clients_tasted: null,
    clients_bought_after_tasting: null,
    promoter_perception: null,
    consumer_comments: [],
    consumer_notes: null,
    gondola_status: 'Gôndola abastecida e com boa visibilidade',
    pdv_supplies_status: 'Suficiente para o próximo dia',
    general_notes: null,
    restock_request: null,
    has_critical_alert: false,
    created_at: '2026-12-01T13:10:00Z',
    product_sales: [],
    competitors: [],
    photos: [],
    ...overrides,
  };
}

describe('Regras de cálculo SulMinas', () => {
  it('retorna null ("Sem dados") quando não há fechamentos', () => {
    const m = computeOverviewMetrics([], PRODUCTS);
    expect(m.totalUnitsSold).toBeNull();
    expect(m.avgPerAction).toBeNull();
    expect(m.avgPerHour).toBeNull();
    expect(m.conversionRate).toBeNull();
    expect(formatNumber(m.totalUnitsSold)).toBe('Sem dados');
  });

  it('ignora produtos "Não trabalhado" e aceita quantidade 0 como ação válida', () => {
    const c1 = makeClosing({
      id: 'c1',
      duration_hours: 4,
      product_sales: [
        { id: 's1', closing_id: 'c1', product_id: 'p1', worked: true, quantity_sold: 0, store_price: 25, initial_stock: null, final_stock: null, notes: null },
        { id: 's2', closing_id: 'c1', product_id: 'p2', worked: false, quantity_sold: null, store_price: null, initial_stock: null, final_stock: null, notes: null },
      ],
    });
    const m = computeOverviewMetrics([c1], PRODUCTS);
    expect(m.totalUnitsSold).toBe(0);
    expect(m.unitsSampleCount).toBe(1);
    expect(m.avgPerAction).toBe(0);

    const p2Stats = m.productTotals.find((p) => p.productId === 'p2')!;
    expect(p2Stats.workedActionsCount).toBe(0);
    expect(p2Stats.avgPerAction).toBeNull();
  });

  it('calcula média por hora ponderada (total ÷ soma das horas), NÃO média das médias', () => {
    // Ação 1: 2h, 10 un (5 un/h)
    // Ação 2: 6h, 6 un (1 un/h)
    // Média das médias seria 3 un/h; ponderada correta = 16 / 8 = 2 un/h
    const c1 = makeClosing({
      id: 'c1',
      duration_hours: 2,
      product_sales: [
        { id: 's1', closing_id: 'c1', product_id: 'p1', worked: true, quantity_sold: 10, store_price: 20, initial_stock: null, final_stock: null, notes: null },
      ],
    });
    const c2 = makeClosing({
      id: 'c2',
      duration_hours: 6,
      product_sales: [
        { id: 's2', closing_id: 'c2', product_id: 'p1', worked: true, quantity_sold: 6, store_price: 20, initial_stock: null, final_stock: null, notes: null },
      ],
    });
    const m = computeOverviewMetrics([c1, c2], PRODUCTS);
    expect(m.totalUnitsSold).toBe(16);
    expect(m.avgPerHour).toBeCloseTo(2, 5);
  });

  it('calcula conversão corretamente e retorna null se experimentaram = 0', () => {
    const cZero = makeClosing({ id: 'c1', clients_tasted: 0, clients_bought_after_tasting: 0 });
    expect(computeOverviewMetrics([cZero], PRODUCTS).conversionRate).toBeNull();

    const cValid = makeClosing({ id: 'c2', clients_tasted: 40, clients_bought_after_tasting: 10 });
    expect(computeOverviewMetrics([cValid], PRODUCTS).conversionRate).toBeCloseTo(25, 5);
  });

  it('calcula diferença de preço apenas entre produtos equivalentes e preço/kg só com gramatura', () => {
    const closing = makeClosing({
      id: 'c1',
      product_sales: [
        { id: 's1', closing_id: 'c1', product_id: 'p1', worked: true, quantity_sold: 5, store_price: 20, initial_stock: null, final_stock: null, notes: null },
      ],
      competitors: [
        {
          id: 'comp1',
          closing_id: 'c1',
          brand_name: 'Concorrente A',
          product_name: 'Requeijão 1,5kg',
          related_product_id: 'p1',
          weight_grams: 1500,
          shelf_price: 25,
          on_promotion: 'Não',
          declared_quantity_sold: null,
          sort_order: 0,
        },
        {
          id: 'comp2',
          closing_id: 'c1',
          brand_name: 'Concorrente B',
          product_name: 'Requeijão 400g',
          related_product_id: 'p1',
          weight_grams: 400,
          shelf_price: 12,
          on_promotion: 'Sim',
          declared_quantity_sold: null,
          sort_order: 1,
        },
      ],
    });

    const comps = buildCompetitorComparisons([closing], PRODUCTS);
    // Equivalente (1500g vs 1500g): 25 - 20 = +5 R$ (+25%)
    expect(comps[0].equivalentComparison).toBe(true);
    expect(comps[0].priceDiffReais).toBeCloseTo(5, 5);
    expect(comps[0].priceDiffPercent).toBeCloseTo(25, 5);
    expect(comps[0].competitorPricePerKg).toBeCloseTo(25 / 1.5, 5);

    // Não equivalente (400g vs 1500g): bloqueia diferença direta
    expect(comps[1].equivalentComparison).toBe(false);
    expect(comps[1].priceDiffReais).toBeNull();
    expect(comps[1].priceDiffPercent).toBeNull();

    expect(calcPricePerKg(20, null)).toBeNull();
    expect(calculateDurationHours('14:00', '10:00')).toBe(0);
    expect(calculateDurationHours('09:00', '13:30')).toBe(4.5);
  });

  it('converte gramatura para unidades por caixa e calcula caixas corretamente', () => {
    expect(suggestUnitsPerBox(1200)).toBe(12);
    expect(suggestUnitsPerBox(1500)).toBe(10);
    expect(suggestUnitsPerBox(1800)).toBe(8);
    expect(suggestUnitsPerBox(400)).toBe(24);
    expect(suggestUnitsPerBox(999)).toBeNull();

    expect(calcBoxes(24, 12)).toBe(2);
    expect(calcBoxes(15, 10)).toBe(1.5);
    expect(calcBoxes(10, null)).toBeNull();
  });
});
