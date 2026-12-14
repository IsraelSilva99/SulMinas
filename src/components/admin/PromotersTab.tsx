'use client';

import React, { useMemo, useState } from 'react';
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
import { Eye, X } from 'lucide-react';
import type { Closing, Product, Promoter } from '@/types/database';
import { getClosingUnits } from '@/lib/analytics';
import { formatCurrency, formatDateBR, formatNumber, formatPercent } from '@/lib/format';

interface PromotersTabProps {
  closings: Closing[];
  promoters: Promoter[];
  products: Product[];
  selectedProductId: string;
}

export function PromotersTab({
  closings,
  promoters,
  products,
  selectedProductId,
}: PromotersTabProps) {
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [selectedPromoterId, setSelectedPromoterId] = useState<string | null>(null);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p.name])), [products]);

  const rows = useMemo(() => {
    return promoters
      .map((p) => {
        const list = closings.filter((c) => c.promoter_id === p.id);
        const actions = list.length;
        const totalUnits = list.reduce((acc, c) => acc + getClosingUnits(c, selectedProductId), 0);
        const totalHours = list.reduce((acc, c) => acc + (Number(c.duration_hours) || 0), 0);
        const ratedList = list.filter((c) => c.daily_rate !== null && c.daily_rate !== undefined);
        const totalDailyValue =
          ratedList.length > 0
            ? ratedList.reduce((acc, c) => acc + Number(c.daily_rate || 0), 0)
            : null;

        let tasted = 0;
        let bought = 0;
        const prodCount = new Map<string, number>();

        list.forEach((c) => {
          if (
            c.clients_tasted !== null &&
            Number(c.clients_tasted) > 0 &&
            c.clients_bought_after_tasting !== null
          ) {
            tasted += Number(c.clients_tasted);
            bought += Number(c.clients_bought_after_tasting);
          }
          c.product_sales.forEach((ps) => {
            if (ps.worked && ps.quantity_sold !== null) {
              prodCount.set(ps.product_id, (prodCount.get(ps.product_id) || 0) + Number(ps.quantity_sold));
            }
          });
        });

        let topProduct = 'Sem dados';
        let topQty = -1;
        prodCount.forEach((qty, pid) => {
          if (qty > topQty) {
            topQty = qty;
            topProduct = productMap.get(pid) || 'Produto';
          }
        });

        return {
          id: p.id,
          name: p.name,
          active: p.active,
          actions,
          totalUnits,
          totalHours,
          totalDailyValue,
          avgPerAction: actions > 0 ? totalUnits / actions : null,
          avgPerHour: totalHours > 0 ? totalUnits / totalHours : null,
          conversionRate: tasted > 0 ? (bought / tasted) * 100 : null,
          topProduct,
          closings: list,
        };
      })
      .sort((a, b) => b.totalUnits - a.totalUnits);
  }, [closings, promoters, productMap, selectedProductId]);

  const chartData = useMemo(() => {
    const filtered = compareIds.length > 0 ? rows.filter((r) => compareIds.includes(r.id)) : rows;
    return filtered.map((r) => ({
      name: r.name.split(' ').slice(0, 2).join(' '),
      totalUnits: r.totalUnits,
      avgPerHour: r.avgPerHour ? Number(r.avgPerHour.toFixed(2)) : 0,
    }));
  }, [rows, compareIds]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const detail = rows.find((r) => r.id === selectedPromoterId) || null;

  return (
    <div className="space-y-6">
      {/* Seletor de comparação múltipla */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase text-blue-950">
            Comparar Demonstradoras Simultaneamente
          </span>
          {compareIds.length > 0 && (
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs font-bold text-blue-700 hover:underline"
            >
              Mostrar todas
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {rows.map((r) => {
            const active = compareIds.includes(r.id);
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => toggleCompare(r.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                  active
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {r.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Gráficos: Volume Total vs Produtividade por Hora */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-extrabold text-blue-950 mb-1">
            Volume Total de Vendas Informadas (Unidades)
          </h3>
          <p className="text-[11px] text-slate-500 mb-4">Total acumulado no período selecionado</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="totalUnits" name="Total Vendido (un.)" fill="#1d4ed8" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-extrabold text-blue-950 mb-1">
            Produtividade Média por Hora (un/h)
          </h3>
          <p className="text-[11px] text-slate-500 mb-4">
            Considera a duração efetivamente trabalhada em cada ação
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="avgPerHour" name="Média por Hora (un/h)" fill="#0f2759" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Ranking Tabela */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-blue-950">Ranking de Demonstradoras</h3>
          <span className="text-xs text-slate-500">Clique em &ldquo;Ver ficha&rdquo; para detalhes e fotos</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Demonstradora</th>
                <th className="px-4 py-3 text-right">Diárias</th>
                <th className="px-4 py-3 text-right">Horas Trab.</th>
                <th className="px-4 py-3 text-right">Valor Diárias</th>
                <th className="px-4 py-3 text-right">Total Vendido</th>
                <th className="px-4 py-3 text-right">Média / Ação</th>
                <th className="px-4 py-3 text-right">Média / Hora</th>
                <th className="px-4 py-3 text-right">Conversão</th>
                <th className="px-4 py-3">Maior Saída</th>
                <th className="px-4 py-3 text-center">Ficha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, idx) => (
                <tr key={r.id} className="hover:bg-blue-50/40">
                  <td className="px-4 py-3 font-bold text-slate-500">{idx + 1}º</td>
                  <td className="px-4 py-3 font-bold text-blue-950">
                    {r.name}
                    {!r.active && (
                      <span className="ml-2 text-[10px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
                        Inativa
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">{r.actions}</td>
                  <td className="px-4 py-3 text-right">
                    {r.totalHours > 0 ? `${formatNumber(r.totalHours, 1)}h` : 'Sem dados'}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-700">
                    {formatCurrency(r.totalDailyValue)}
                  </td>
                  <td className="px-4 py-3 text-right font-extrabold text-blue-800">
                    {r.actions > 0 ? `${formatNumber(r.totalUnits)} un.` : 'Sem dados'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {r.avgPerAction !== null ? `${formatNumber(r.avgPerAction, 1)} un.` : 'Sem dados'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {r.avgPerHour !== null ? `${formatNumber(r.avgPerHour, 2)} un/h` : 'Sem dados'}
                  </td>
                  <td className="px-4 py-3 text-right">{formatPercent(r.conversionRate)}</td>
                  <td className="px-4 py-3 text-slate-700">{r.topProduct}</td>
                  <td className="px-4 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => setSelectedPromoterId(r.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-100 hover:bg-blue-200 text-blue-900 font-bold text-[11px]"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver ficha</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Ficha Individual da Demonstradora */}
      {detail && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="sticky top-0 bg-blue-950 text-white px-6 py-4 flex items-center justify-between">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-blue-300 font-bold">
                  Ficha Individual da Demonstradora
                </span>
                <h3 className="text-lg font-extrabold">{detail.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPromoterId(null)}
                className="p-2 rounded-xl bg-blue-900 hover:bg-blue-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-slate-50 border p-3">
                  <span className="text-[10px] uppercase font-bold text-slate-500">Ações</span>
                  <div className="text-lg font-extrabold text-blue-950">{detail.actions}</div>
                </div>
                <div className="rounded-xl bg-slate-50 border p-3">
                  <span className="text-[10px] uppercase font-bold text-slate-500">Total Vendido</span>
                  <div className="text-lg font-extrabold text-blue-800">
                    {detail.actions > 0 ? `${formatNumber(detail.totalUnits)} un.` : 'Sem dados'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border p-3">
                  <span className="text-[10px] uppercase font-bold text-slate-500">Média / Hora</span>
                  <div className="text-lg font-extrabold text-blue-950">
                    {detail.avgPerHour !== null ? `${formatNumber(detail.avgPerHour, 2)} un/h` : 'Sem dados'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border p-3">
                  <span className="text-[10px] uppercase font-bold text-slate-500">Conversão</span>
                  <div className="text-lg font-extrabold text-blue-950">
                    {formatPercent(detail.conversionRate)}
                  </div>
                </div>
              </div>

              <h4 className="text-xs font-extrabold uppercase text-blue-950">
                Histórico de Ações ({detail.closings.length})
              </h4>

              {detail.closings.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-4">
                  Nenhum fechamento registrado para esta demonstradora no período selecionado.
                </p>
              ) : (
                <div className="space-y-4">
                  {detail.closings.map((c) => (
                    <div key={c.id} className="rounded-2xl border border-slate-200 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                        <div>
                          <span className="text-xs font-extrabold text-blue-950">
                            {formatDateBR(c.action_date)} • {c.store?.name}
                          </span>
                          <span className="text-[11px] text-slate-500 block">
                            {c.entry_time.slice(0, 5)} às {c.exit_time.slice(0, 5)} ({c.duration_hours}h)
                          </span>
                        </div>
                        <span className="text-sm font-extrabold text-blue-800">
                          {getClosingUnits(c, selectedProductId)} un. vendidas
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700">
                        <div>
                          <strong>Gôndola:</strong> {c.gondola_status}
                        </div>
                        <div>
                          <strong>Insumos:</strong> {c.pdv_supplies_status}
                        </div>
                        {c.general_notes && (
                          <div className="sm:col-span-2">
                            <strong>Observações:</strong> {c.general_notes}
                          </div>
                        )}
                      </div>

                      {c.photos.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                          {c.photos.map((ph) =>
                            ph.signed_url ? (
                              <a
                                key={ph.id}
                                href={ph.signed_url}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-xl overflow-hidden border border-slate-200 block hover:opacity-90"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={ph.signed_url}
                                  alt={ph.caption || 'Foto'}
                                  className="w-full h-24 object-cover"
                                />
                                <span className="text-[10px] block px-2 py-1 bg-slate-50 truncate text-slate-600">
                                  {ph.caption || ph.photo_type}
                                </span>
                              </a>
                            ) : null
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
