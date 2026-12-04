import type { Closing, GlobalFilters, Product } from '@/types/database';
import { calcPricePerKg } from './format';

/**
 * Filtra fechamentos de acordo com os filtros globais do painel administrativo.
 * Se productId estiver selecionado, inclui apenas fechamentos onde aquele produto foi trabalhado.
 */
export function filterClosings(closings: Closing[], filters: GlobalFilters): Closing[] {
  return closings.filter((c) => {
    if (filters.startDate && c.action_date < filters.startDate) return false;
    if (filters.endDate && c.action_date > filters.endDate) return false;
    if (filters.chainId && filters.chainId !== 'all') {
      if (c.store?.chain_id !== filters.chainId) return false;
    }
    if (filters.storeId && filters.storeId !== 'all') {
      if (c.store_id !== filters.storeId) return false;
    }
    if (filters.promoterId && filters.promoterId !== 'all') {
      if (c.promoter_id !== filters.promoterId) return false;
    }
    if (filters.productId && filters.productId !== 'all') {
      const hasWorkedProduct = c.product_sales.some(
        (ps) => ps.product_id === filters.productId && ps.worked
      );
      if (!hasWorkedProduct) return false;
    }
    return true;
  });
}

/**
 * Retorna unidades vendidas de um fechamento respeitando o filtro de produto (se houver).
 * Regra 16: não somar produtos não trabalhados nem tratar campos vazios como zero.
 */
export function getClosingUnits(closing: Closing, productId?: string): number {
  const relevantSales = closing.product_sales.filter((ps) => {
    if (!ps.worked || ps.quantity_sold === null || ps.quantity_sold === undefined) return false;
    if (productId && productId !== 'all' && ps.product_id !== productId) return false;
    return true;
  });
  return relevantSales.reduce((acc, ps) => acc + Number(ps.quantity_sold || 0), 0);
}

export interface OverviewMetrics {
  totalActions: number;
  participatingPromoters: number;
  attendedStores: number;
  totalUnitsSold: number | null;
  unitsSampleCount: number;
  avgPerAction: number | null;
  avgPerHour: number | null;
  hoursSampleCount: number;
  totalHours: number;
  totalClientsTasted: number | null;
  tastedSampleCount: number;
  totalClientsBought: number | null;
  conversionRate: number | null;
  conversionSampleCount: number;
  ruptureCount: number;
  criticalAlertCount: number;
  productTotals: Array<{
    productId: string;
    productName: string;
    totalSold: number;
    workedActionsCount: number;
    sharePercent: number | null;
    avgPerAction: number | null;
    avgPerHour: number | null;
    avgPrice: number | null;
  }>;
}

export function computeOverviewMetrics(
  closings: Closing[],
  products: Product[],
  selectedProductId = 'all'
): OverviewMetrics {
  const totalActions = closings.length;
  const promoterSet = new Set(closings.map((c) => c.promoter_id));
  const storeSet = new Set(closings.map((c) => c.store_id));

  let totalUnits = 0;
  let unitsSampleCount = 0;
  let totalHours = 0;
  let hoursSampleCount = 0;
  let unitsInValidHours = 0;

  let totalTasted = 0;
  let tastedSampleCount = 0;
  let totalBought = 0;
  let conversionTastedBase = 0;
  let conversionBoughtBase = 0;
  let conversionSampleCount = 0;

  let ruptureCount = 0;
  let criticalAlertCount = 0;

  for (const c of closings) {
    const validSales = c.product_sales.filter((ps) => {
      if (!ps.worked || ps.quantity_sold === null || ps.quantity_sold === undefined) return false;
      if (selectedProductId !== 'all' && ps.product_id !== selectedProductId) return false;
      return true;
    });

    if (validSales.length > 0) {
      const closingUnits = validSales.reduce((sum, ps) => sum + Number(ps.quantity_sold), 0);
      totalUnits += closingUnits;
      unitsSampleCount += 1;

      if (Number(c.duration_hours) > 0) {
        totalHours += Number(c.duration_hours);
        hoursSampleCount += 1;
        unitsInValidHours += closingUnits;
      }
    }

    if (c.clients_tasted !== null && c.clients_tasted !== undefined) {
      totalTasted += Number(c.clients_tasted);
      tastedSampleCount += 1;
    }

    if (
      c.clients_tasted !== null &&
      c.clients_tasted !== undefined &&
      Number(c.clients_tasted) > 0 &&
      c.clients_bought_after_tasting !== null &&
      c.clients_bought_after_tasting !== undefined
    ) {
      conversionTastedBase += Number(c.clients_tasted);
      conversionBoughtBase += Number(c.clients_bought_after_tasting);
      totalBought += Number(c.clients_bought_after_tasting);
      conversionSampleCount += 1;
    }

    if (
      c.gondola_status === 'Ruptura total na loja' ||
      c.gondola_status === 'Ruptura na gôndola, mas existe estoque na loja'
    ) {
      ruptureCount += 1;
    }

    if (c.has_critical_alert) {
      criticalAlertCount += 1;
    }
  }

  // Totais por produto (sempre considerando os fechamentos filtrados)
  const grandProductUnits = closings.reduce((acc, c) => {
    return (
      acc +
      c.product_sales.reduce((s, ps) => {
        if (!ps.worked || ps.quantity_sold === null || ps.quantity_sold === undefined) return s;
        return s + Number(ps.quantity_sold);
      }, 0)
    );
  }, 0);

  const productTotals = products.map((prod) => {
    let sold = 0;
    let workedCount = 0;
    let prodHours = 0;
    let priceSum = 0;
    let priceCount = 0;

    for (const c of closings) {
      const ps = c.product_sales.find((item) => item.product_id === prod.id);
      if (ps && ps.worked) {
        if (ps.quantity_sold !== null && ps.quantity_sold !== undefined) {
          sold += Number(ps.quantity_sold);
          workedCount += 1;
          if (Number(c.duration_hours) > 0) {
            prodHours += Number(c.duration_hours);
          }
        }
        if (ps.store_price !== null && ps.store_price !== undefined) {
          priceSum += Number(ps.store_price);
          priceCount += 1;
        }
      }
    }

    return {
      productId: prod.id,
      productName: prod.name,
      totalSold: sold,
      workedActionsCount: workedCount,
      sharePercent: grandProductUnits > 0 ? (sold / grandProductUnits) * 100 : null,
      avgPerAction: workedCount > 0 ? sold / workedCount : null,
      avgPerHour: prodHours > 0 ? sold / prodHours : null,
      avgPrice: priceCount > 0 ? priceSum / priceCount : null,
    };
  });

  return {
    totalActions,
    participatingPromoters: promoterSet.size,
    attendedStores: storeSet.size,
    totalUnitsSold: unitsSampleCount > 0 ? totalUnits : null,
    unitsSampleCount,
    avgPerAction: unitsSampleCount > 0 ? totalUnits / unitsSampleCount : null,
    avgPerHour: totalHours > 0 ? unitsInValidHours / totalHours : null,
    hoursSampleCount,
    totalHours,
    totalClientsTasted: tastedSampleCount > 0 ? totalTasted : null,
    tastedSampleCount,
    totalClientsBought: conversionSampleCount > 0 ? totalBought : null,
    conversionRate:
      conversionTastedBase > 0 ? (conversionBoughtBase / conversionTastedBase) * 100 : null,
    conversionSampleCount,
    ruptureCount,
    criticalAlertCount,
    productTotals,
  };
}

export interface DailySeriesItem {
  date: string;
  label: string;
  totalUnits: number;
  actionsCount: number;
  [productKey: string]: string | number;
}

export function buildDailyEvolution(
  closings: Closing[],
  products: Product[],
  selectedProductId = 'all'
): DailySeriesItem[] {
  const byDate = new Map<string, DailySeriesItem>();

  for (const c of closings) {
    const key = c.action_date;
    if (!byDate.has(key)) {
      const parts = key.split('-');
      const label = parts.length === 3 ? `${parts[2]}/${parts[1]}` : key;
      const base: DailySeriesItem = { date: key, label, totalUnits: 0, actionsCount: 0 };
      for (const p of products) {
        base[p.id] = 0;
      }
      byDate.set(key, base);
    }

    const row = byDate.get(key)!;
    row.actionsCount += 1;
    row.totalUnits += getClosingUnits(c, selectedProductId);

    for (const ps of c.product_sales) {
      if (ps.worked && ps.quantity_sold !== null && ps.quantity_sold !== undefined) {
        row[ps.product_id] = Number(row[ps.product_id] || 0) + Number(ps.quantity_sold);
      }
    }
  }

  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export interface CompetitorComparisonRow {
  closingId: string;
  actionDate: string;
  storeName: string;
  chainName: string;
  competitorBrand: string;
  competitorProduct: string;
  competitorWeightGrams: number | null;
  competitorPrice: number | null;
  competitorPricePerKg: number | null;
  onPromotion: string | null;
  declaredQuantitySold: number | null;
  relatedProductId: string | null;
  relatedProductName: string | null;
  roseliPrice: number | null;
  roseliWeightGrams: number | null;
  roseliPricePerKg: number | null;
  priceDiffReais: number | null;
  priceDiffPercent: number | null;
  equivalentComparison: boolean;
  exposure: string | null;
}

/**
 * Compara preços Roseli x Concorrente respeitando a regra:
 * "Não comparar produtos com categorias ou gramaturas diferentes como se fossem equivalentes."
 */
export function buildCompetitorComparisons(
  closings: Closing[],
  products: Product[]
): CompetitorComparisonRow[] {
  const productMap = new Map(products.map((p) => [p.id, p]));
  const rows: CompetitorComparisonRow[] = [];

  for (const c of closings) {
    for (const comp of c.competitors || []) {
      const relProduct = comp.related_product_id ? productMap.get(comp.related_product_id) : undefined;
      const relSale = comp.related_product_id
        ? c.product_sales.find((ps) => ps.product_id === comp.related_product_id && ps.worked)
        : undefined;

      const roseliPrice =
        relSale && relSale.store_price !== null && relSale.store_price !== undefined
          ? Number(relSale.store_price)
          : null;
      const roseliWeight =
        relProduct && relProduct.weight_grams !== null && relProduct.weight_grams !== undefined
          ? Number(relProduct.weight_grams)
          : null;
      const compPrice =
        comp.shelf_price !== null && comp.shelf_price !== undefined ? Number(comp.shelf_price) : null;
      const compWeight =
        comp.weight_grams !== null && comp.weight_grams !== undefined
          ? Number(comp.weight_grams)
          : null;

      // Só compara diretamente em reais/percentual se houver produto Roseli vinculado e
      // (ambas gramaturas iguais OU nenhuma gramatura divergente)
      const weightsMatchOrBothUnset =
        (roseliWeight !== null && compWeight !== null && Math.abs(roseliWeight - compWeight) <= 5) ||
        (roseliWeight === null && compWeight === null);

      const equivalentComparison = Boolean(relProduct && roseliPrice !== null && compPrice !== null && weightsMatchOrBothUnset);

      const priceDiffReais = equivalentComparison && compPrice !== null && roseliPrice !== null
        ? compPrice - roseliPrice
        : null;

      const priceDiffPercent =
        equivalentComparison && priceDiffReais !== null && roseliPrice !== null && roseliPrice > 0
          ? (priceDiffReais / roseliPrice) * 100
          : null;

      rows.push({
        closingId: c.id,
        actionDate: c.action_date,
        storeName: c.store?.name || 'Loja não identificada',
        chainName: c.store?.chains?.name || '-',
        competitorBrand: comp.brand_name,
        competitorProduct: comp.product_name,
        competitorWeightGrams: compWeight,
        competitorPrice: compPrice,
        competitorPricePerKg: calcPricePerKg(compPrice, compWeight),
        onPromotion: comp.on_promotion,
        declaredQuantitySold: comp.declared_quantity_sold,
        relatedProductId: comp.related_product_id,
        relatedProductName: relProduct?.name || null,
        roseliPrice,
        roseliWeightGrams: roseliWeight,
        roseliPricePerKg: calcPricePerKg(roseliPrice, roseliWeight),
        priceDiffReais,
        priceDiffPercent,
        equivalentComparison,
        exposure: c.sulminas_exposure,
      });
    }
  }

  return rows;
}
