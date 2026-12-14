'use client';

import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Closing, Product } from '@/types/database';
import { buildDailyEvolution, computeOverviewMetrics } from '@/lib/analytics';
import {
  calcBoxes,
  formatCurrency,
  formatNumber,
  formatPercent,
  getEffectiveUnitsPerBox,
} from '@/lib/format';

interface ProductsTabProps {
  closings: Closing[];
  products: Product[];
}

const PRODUCT_COLORS = ['#1d4ed8', '#0f2759', '#3b82f6', '#0284c7', '#2563eb'];

export function ProductsTab({ closings, products }: ProductsTabProps) {
  const [focusProductId, setFocusProductId] = useState<string>('ALL');

  const metrics = useMemo(() => computeOverviewMetrics(closings, products, 'all'), [closings, products]);
  const dailyData = useMemo(() => buildDailyEvolution(closings, products, 'all'), [closings, products]);

  const sortedByVolume = useMemo(
    () => [...metrics.productTotals].sort((a, b) => b.totalSold - a.totalSold),
    [metrics.productTotals]
  );

  const bestProduct = sortedByVolume.find((p) => p.workedActionsCount > 0) || null;
  const lowestProduct =
    [...sortedByVolume].reverse().find((p) => p.workedActionsCount > 0) || null;

  const visibleProducts = useMemo(() => {
    if (focusProductId === 'ALL') return products;
    return products.filter((p) => p.id === focusProductId);
  }, [products, focusProductId]);

  const byStore = useMemo(() => {
    const map = new Map<string, Record<string, string | number>>();
    closings.forEach((c) => {
      const storeName = c.store?.name || 'Loja';
      if (!map.has(storeName)) {
        const base: Record<string, string | number> = { storeName };
        products.forEach((p) => (base[p.id] = 0));
        map.set(storeName, base);
      }
      const row = map.get(storeName)!;
      c.product_sales.forEach((ps) => {
        if (ps.worked && ps.quantity_sold !== null) {
          row[ps.product_id] = Number(row[ps.product_id] || 0) + Number(ps.quantity_sold);
        }
      });
    });
    return Array.from(map.values());
  }, [closings, products]);

  return (
    <div className="space-y-6">
      {/* Seletor de 1 produto ou todos */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center gap-2">
        <span className="text-xs font-extrabold uppercase text-blue-950 mr-2">Visualizar:</span>
        <button
          type="button"
          onClick={() => setFocusProductId('ALL')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
            focusProductId === 'ALL'
              ? 'bg-blue-800 text-white border-blue-800'
              : 'bg-white text-slate-700 border-slate-300'
          }`}
        >
          Comparar todos simultaneamente
        </button>
        {products.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setFocusProductId(p.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
              focusProductId === p.id
                ? 'bg-blue-800 text-white border-blue-800'
                : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>

      {/* Destaques */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-blue-950 text-white rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] uppercase font-bold text-blue-300">Produto mais vendido</span>
          <div className="text-lg font-extrabold mt-1">
            {bestProduct ? bestProduct.productName : 'Sem dados'}
          </div>
          {bestProduct && (
            <span className="text-xs text-blue-200">
              {formatNumber(bestProduct.totalSold)} un. ({formatPercent(bestProduct.sharePercent)})
            </span>
          )}
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] uppercase font-bold text-slate-500">Produto com menor saída</span>
          <div className="text-lg font-extrabold text-blue-950 mt-1">
            {lowestProduct ? lowestProduct.productName : 'Sem dados'}
          </div>
          {lowestProduct && (
            <span className="text-xs text-slate-500">
              {formatNumber(lowestProduct.totalSold)} un. ({formatPercent(lowestProduct.sharePercent)})
            </span>
          )}
        </div>
      </div>

      {/* Tabela por produto */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Produto</th>
                <th className="px-4 py-3 text-right">Ações Trabalhadas</th>
                <th className="px-4 py-3 text-right">Total Vendido (un.)</th>
                <th className="px-4 py-3 text-right">Total em Caixas</th>
                <th className="px-4 py-3 text-right">Participação</th>
                <th className="px-4 py-3 text-right">Média / Ação</th>
                <th className="px-4 py-3 text-right">Média / Hora</th>
                <th className="px-4 py-3 text-right">Preço Médio Loja</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {metrics.productTotals
                .filter((pt) => focusProductId === 'ALL' || pt.productId === focusProductId)
                .map((pt) => {
                  const prodObj = products.find((p) => p.id === pt.productId);
                  const upb = getEffectiveUnitsPerBox(prodObj?.units_per_box, prodObj?.weight_grams);
                  const boxes = pt.workedActionsCount > 0 ? calcBoxes(pt.totalSold, upb) : null;
                  return (
                    <tr key={pt.productId} className="hover:bg-blue-50/40">
                      <td className="px-4 py-3 font-bold text-blue-950">{pt.productName}</td>
                      <td className="px-4 py-3 text-right">{pt.workedActionsCount}</td>
                      <td className="px-4 py-3 text-right font-extrabold text-blue-800">
                        {pt.workedActionsCount > 0 ? `${formatNumber(pt.totalSold)} un.` : 'Sem dados'}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-blue-900">
                        {boxes !== null ? `${formatNumber(boxes, 2)} cx` : 'Sem dados'}
                      </td>
                      <td className="px-4 py-3 text-right">{formatPercent(pt.sharePercent)}</td>
                      <td className="px-4 py-3 text-right">
                        {pt.avgPerAction !== null ? `${formatNumber(pt.avgPerAction, 1)} un.` : 'Sem dados'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {pt.avgPerHour !== null ? `${formatNumber(pt.avgPerHour, 2)} un/h` : 'Sem dados'}
                      </td>
                      <td className="px-4 py-3 text-right">{formatCurrency(pt.avgPrice)}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Gráficos */}
      {closings.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h3 className="text-sm font-extrabold text-blue-950 mb-4">
              Evolução Diária por Produto
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dailyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  {visibleProducts.map((p, idx) => (
                    <Line
                      key={p.id}
                      type="monotone"
                      dataKey={p.id}
                      name={p.name}
                      stroke={PRODUCT_COLORS[idx % PRODUCT_COLORS.length]}
                      strokeWidth={2.5}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h3 className="text-sm font-extrabold text-blue-950 mb-4">
              Desempenho dos Produtos por Loja
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byStore}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="storeName" tick={{ fontSize: 9 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  {visibleProducts.map((p, idx) => (
                    <Bar
                      key={p.id}
                      dataKey={p.id}
                      name={p.name}
                      fill={PRODUCT_COLORS[idx % PRODUCT_COLORS.length]}
                      radius={[6, 6, 0, 0]}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
