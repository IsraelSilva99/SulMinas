'use client';

import React, { useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Closing, Product } from '@/types/database';
import { buildCompetitorComparisons } from '@/lib/analytics';
import { formatCurrency, formatDateBR, formatNumber, formatPercent } from '@/lib/format';

interface CompetitorsTabProps {
  closings: Closing[];
  products: Product[];
}

export function CompetitorsTab({ closings, products }: CompetitorsTabProps) {
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [activeInfoKey, setActiveInfoKey] = useState<string | null>(null);

  const INFO_TIPS: Record<string, { title: string; text: string }> = {
    compPrice: {
      title: 'Preço Conc. (Preço do Concorrente)',
      text: 'Preço unitário da embalagem concorrente informado na etiqueta da gôndola da loja.',
    },
    compPriceKg: {
      title: 'R$/kg Conc. (Preço por Quilo)',
      text: 'Quanto custa 1 kg do produto concorrente (preço ÷ peso em kg). Ajuda a comparar embalagens de gramaturas diferentes de forma justa.',
    },
    roseliPrice: {
      title: 'Preço Roseli',
      text: 'Preço praticado na loja para o produto Roseli equivalente vinculado naquela ação.',
    },
    diff: {
      title: 'Dif. (R$ / %)',
      text: 'Diferença entre o preço do concorrente e o preço Roseli. Só é calculada quando os produtos são equivalentes (mesma categoria e gramatura compatível).',
    },
  };

  const allComparisons = useMemo(
    () => buildCompetitorComparisons(closings, products),
    [closings, products]
  );

  const brands = useMemo(() => {
    const set = new Set<string>();
    allComparisons.forEach((r) => set.add(r.competitorBrand));
    return Array.from(set).sort();
  }, [allComparisons]);

  const rows = useMemo(() => {
    if (brandFilter === 'ALL') return allComparisons;
    return allComparisons.filter((r) => r.competitorBrand === brandFilter);
  }, [allComparisons, brandFilter]);

  const brandFrequency = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((r) => {
      map.set(r.competitorBrand, (map.get(r.competitorBrand) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([brand, count]) => ({ brand, count }))
      .sort((a, b) => b.count - a.count);
  }, [rows]);

  // Comparativo de preço médio (somente comparações equivalentes)
  const priceComparisonChart = useMemo(() => {
    const map = new Map<
      string,
      { label: string; roseliSum: number; compSum: number; count: number }
    >();

    rows.forEach((r) => {
      if (!r.equivalentComparison || r.roseliPrice === null || r.competitorPrice === null) return;
      const key = `${r.relatedProductName} vs ${r.competitorBrand}`;
      const entry = map.get(key) || { label: key, roseliSum: 0, compSum: 0, count: 0 };
      entry.roseliSum += r.roseliPrice;
      entry.compSum += r.competitorPrice;
      entry.count += 1;
      map.set(key, entry);
    });

    return Array.from(map.values()).map((e) => ({
      label: e.label,
      roseliAvg: Number((e.roseliSum / e.count).toFixed(2)),
      competitorAvg: Number((e.compSum / e.count).toFixed(2)),
    }));
  }, [rows]);

  const exposureSummary = useMemo(() => {
    const map = new Map<string, number>();
    closings.forEach((c) => {
      if (c.sulminas_exposure) {
        map.set(c.sulminas_exposure, (map.get(c.sulminas_exposure) || 0) + 1);
      }
    });
    return Array.from(map.entries()).map(([label, count]) => ({ label, count }));
  }, [closings]);

  return (
    <div className="space-y-6">
      {/* Filtro por marca */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center gap-3">
        <span className="text-xs font-extrabold uppercase text-blue-950">Marca Concorrente:</span>
        <select
          value={brandFilter}
          onChange={(e) => setBrandFilter(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold bg-white"
        >
          <option value="ALL">Todas as marcas ({brands.length})</option>
          {brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
        <span className="text-[11px] text-slate-500 ml-auto">
          Padrão visual: <strong className="text-blue-700">Azul = SulMinas/Roseli</strong> •{' '}
          <strong className="text-amber-600">Amarelo = Concorrentes</strong>
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Sem dados de concorrência registrados para os filtros selecionados.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Gráfico Preço Médio Roseli (Azul) x Concorrente (Amarelo) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-blue-950 mb-1">
                Comparativo de Preço Médio (Produtos Equivalentes)
              </h3>
              <p className="text-[11px] text-slate-500 mb-4">
                Compara apenas produtos com mesma categoria e gramatura compatível
              </p>
              {priceComparisonChart.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                  Sem pares equivalentes vinculados no período.
                </div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={priceComparisonChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 9 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="roseliAvg" name="Roseli / SulMinas (R$)" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="competitorAvg" name="Concorrente (R$)" fill="#eab308" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Marcas Mais Encontradas */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-blue-950 mb-1">
                Marcas Concorrentes Mais Encontradas
              </h3>
              <p className="text-[11px] text-slate-500 mb-4">
                Quantidade de registros por marca nas lojas auditadas
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={brandFrequency}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="brand" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Presenças registradas" fill="#eab308" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Exposição SulMinas */}
          {exposureSummary.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-blue-950 mb-3">
                Exposição SulMinas nas Lojas
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {exposureSummary.map((ex) => (
                  <div key={ex.label} className="rounded-xl bg-slate-50 border p-3">
                    <span className="text-[11px] font-bold text-slate-600 block">{ex.label}</span>
                    <span className="text-xl font-extrabold text-blue-950">{ex.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tabela Detalhada */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {activeInfoKey && INFO_TIPS[activeInfoKey] && (
              <div className="px-4 py-3 bg-blue-50 border-b border-blue-100 flex items-start justify-between gap-3 text-xs text-blue-950">
                <div className="flex items-start gap-2">
                  <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                  <div>
                    <strong>{INFO_TIPS[activeInfoKey].title}:</strong>{' '}
                    {INFO_TIPS[activeInfoKey].text}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveInfoKey(null)}
                  className="text-blue-700 font-bold hover:underline shrink-0"
                >
                  Fechar
                </button>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-3">Data</th>
                    <th className="px-3 py-3">Loja</th>
                    <th className="px-3 py-3">Marca / Produto Concorrente</th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveInfoKey((k) => (k === 'compPrice' ? null : 'compPrice'))
                        }
                        title={INFO_TIPS.compPrice.text}
                        className="inline-flex items-center gap-1 uppercase hover:text-blue-800"
                      >
                        <span>Preço Conc.</span>
                        <Info className="w-3.5 h-3.5 text-blue-600" />
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveInfoKey((k) => (k === 'compPriceKg' ? null : 'compPriceKg'))
                        }
                        title={INFO_TIPS.compPriceKg.text}
                        className="inline-flex items-center gap-1 uppercase hover:text-blue-800"
                      >
                        <span>R$/kg Conc.</span>
                        <Info className="w-3.5 h-3.5 text-blue-600" />
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveInfoKey((k) => (k === 'roseliPrice' ? null : 'roseliPrice'))
                        }
                        title={INFO_TIPS.roseliPrice.text}
                        className="inline-flex items-center gap-1 uppercase hover:text-blue-800"
                      >
                        <span>Preço Roseli</span>
                        <Info className="w-3.5 h-3.5 text-blue-600" />
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setActiveInfoKey((k) => (k === 'diff' ? null : 'diff'))}
                        title={INFO_TIPS.diff.text}
                        className="inline-flex items-center gap-1 uppercase hover:text-blue-800"
                      >
                        <span>Dif. (R$ / %)</span>
                        <Info className="w-3.5 h-3.5 text-blue-600" />
                      </button>
                    </th>
                    <th className="px-3 py-3">Promoção</th>
                    <th className="px-3 py-3 text-right">Vendas Decl.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r, idx) => (
                    <tr key={`${r.closingId}-${idx}`} className="hover:bg-amber-50/30">
                      <td className="px-3 py-2.5 whitespace-nowrap">{formatDateBR(r.actionDate)}</td>
                      <td className="px-3 py-2.5 font-semibold text-blue-950">{r.storeName}</td>
                      <td className="px-3 py-2.5">
                        <span className="font-bold text-amber-800">{r.competitorBrand}</span>
                        <span className="block text-[11px] text-slate-600">
                          {r.competitorProduct}
                          {r.competitorWeightGrams ? ` (${r.competitorWeightGrams}g)` : ''}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-amber-700">
                        {formatCurrency(r.competitorPrice)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-600">
                        {formatCurrency(r.competitorPricePerKg)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-blue-800">
                        {r.roseliPrice !== null ? formatCurrency(r.roseliPrice) : 'Sem dados'}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {r.equivalentComparison && r.priceDiffReais !== null ? (
                          <span className="font-bold text-slate-800">
                            {formatCurrency(r.priceDiffReais)} ({formatPercent(r.priceDiffPercent)})
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Não equival.</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">{r.onPromotion || 'Sem dados'}</td>
                      <td className="px-3 py-2.5 text-right">
                        {r.declaredQuantitySold !== null
                          ? `${formatNumber(r.declaredQuantitySold)} un.`
                          : 'Sem dados'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
