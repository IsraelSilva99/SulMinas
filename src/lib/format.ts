export const LOSS_REASONS = [
  'Amassados',
  'Estufados',
  'Quebrados',
  'Vencidos',
  'Descartados sem utilização',
  'Outros',
] as const;

export const SUPPLY_STATUSES = [
  'Suficiente para o próximo dia',
  'Estoque baixo',
  'Urgente: precisa de reposição',
] as const;

export const PDV_SUPPLIES_STATUSES = [
  'Suficiente para o próximo dia',
  'Estoque baixo',
  'Reposição urgente',
] as const;

export const GONDOLA_STATUSES = [
  'Gôndola abastecida e com boa visibilidade',
  'Estoque baixo na gôndola',
  'Ruptura na gôndola, mas existe estoque na loja',
  'Ruptura total na loja',
] as const;

export const EXPOSURE_OPTIONS = [
  'Maior espaço de exposição',
  'Mesmo espaço',
  'Menor espaço',
  'Sem exposição adequada',
] as const;

export const PROMOTION_OPTIONS = [
  'Sim',
  'Não',
  'Não identificado',
] as const;

export const CONSUMER_COMMENT_OPTIONS = [
  'Elogiaram a cremosidade',
  'Elogiaram o sabor',
  'Consideraram o preço bom',
  'Consideraram o preço caro',
  'Não conheciam a marca',
  'Experimentaram e compraram',
  'Experimentaram, mas não compraram',
  'Preferiram o concorrente',
  'Outros comentários',
] as const;

export const PHOTO_TYPE_LABELS: Record<string, string> = {
  gondola: 'Gôndola / Ilha com preço (Obrigatória)',
  promoter: 'Demonstradora uniformizada e balcão (Obrigatória)',
  competitor: 'Concorrentes e preços (Opcional)',
  damaged_expired: 'Avariados, vencidos ou estufados (Validade/Lote)',
  extra: 'Foto adicional',
};

export function formatNumber(val: number | null | undefined, decimals = 0): string {
  if (val === null || val === undefined || Number.isNaN(val)) return 'Sem dados';
  return Number(val).toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPercent(val: number | null | undefined, decimals = 1): string {
  if (val === null || val === undefined || Number.isNaN(val)) return 'Sem dados';
  return `${Number(val).toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

export function formatCurrency(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return 'Sem dados';
  return Number(val).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function formatDateBR(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  const clean = dateStr.split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return dateStr;
}

export function formatDateTimeBR(isoStr: string | null | undefined): string {
  if (!isoStr) return '-';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return isoStr;
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function calculateDurationHours(entryTime: string, exitTime: string): number {
  if (!entryTime || !exitTime) return 0;
  const [eH, eM] = entryTime.split(':').map(Number);
  const [xH, xM] = exitTime.split(':').map(Number);
  if ([eH, eM, xH, xM].some((n) => Number.isNaN(n))) return 0;
  const mins = xH * 60 + xM - (eH * 60 + eM);
  return mins > 0 ? Math.round((mins / 60) * 100) / 100 : 0;
}

export function isCriticalClosing(gondolaStatus: string, pdvSuppliesStatus: string, supplyStatuses: string[]): boolean {
  const isTotalRupture = gondolaStatus === 'Ruptura total na loja';
  const isUrgentPdv = pdvSuppliesStatus === 'Reposição urgente';
  const isUrgentSupply = supplyStatuses.some((s) => s.toLowerCase().includes('urgente'));
  return isTotalRupture || isUrgentPdv || isUrgentSupply;
}

export function isLowStockClosing(gondolaStatus: string, pdvSuppliesStatus: string, supplyStatuses: string[]): boolean {
  const lowGondola =
    gondolaStatus === 'Estoque baixo na gôndola' ||
    gondolaStatus === 'Ruptura na gôndola, mas existe estoque na loja';
  const lowPdv = pdvSuppliesStatus === 'Estoque baixo';
  const lowSupply = supplyStatuses.some((s) => s === 'Estoque baixo');
  return lowGondola || lowPdv || lowSupply;
}

export function calcPricePerKg(price: number | null | undefined, weightGrams: number | null | undefined): number | null {
  if (price === null || price === undefined || weightGrams === null || weightGrams === undefined) return null;
  if (Number(weightGrams) <= 0) return null;
  return Number(price) / (Number(weightGrams) / 1000);
}

/**
 * Sugere unidades por caixa de acordo com a tabela operacional da SulMinas:
 * - 1.200g (1,2 kg) -> 12 un/caixa
 * - 1.500g (1,5 kg) -> 10 un/caixa
 * - 1.800g (1,8 kg) -> 8 un/caixa
 * - 400g (bisnaga)  -> 24 un/caixa
 */
export function suggestUnitsPerBox(weightGrams: number | null | undefined): number | null {
  if (weightGrams === null || weightGrams === undefined) return null;
  const g = Math.round(Number(weightGrams));
  if (g === 1200) return 12;
  if (g === 1500) return 10;
  if (g === 1800) return 8;
  if (g === 400) return 24;
  return null;
}

export function getEffectiveUnitsPerBox(
  unitsPerBox: number | null | undefined,
  weightGrams: number | null | undefined
): number | null {
  if (unitsPerBox !== null && unitsPerBox !== undefined && Number(unitsPerBox) > 0) {
    return Number(unitsPerBox);
  }
  return suggestUnitsPerBox(weightGrams);
}

export function calcBoxes(
  units: number | null | undefined,
  unitsPerBox: number | null | undefined
): number | null {
  if (units === null || units === undefined || !unitsPerBox || Number(unitsPerBox) <= 0) {
    return null;
  }
  return Number(units) / Number(unitsPerBox);
}
