'use client';

import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Chain, Closing, Product, Store } from '@/types/database';
import { getClosingUnits } from '@/lib/analytics';
import { formatCurrency, formatDateBR, formatNumber } from '@/lib/format';

interface StoresTabProps {
  closings: Closing[];
  stores: Store[];
  chains: Chain[];
  products: Product[];
  selectedProductId: string;
}

export function StoresTab({
  closings,
  stores,
  chains,
  products,
  selectedProductId,
}: StoresTabProps) {
  const [chainMode, setChainMode] = useState<string>('ALL');
  const [selectedStoreIds, setSelectedStoreIds] = useState<string[]>([]);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p.name])), [products]);

  const storeStats = useMemo(() => {
    return stores
      .map((s) => {
        const list = closings.filter((c) => c.store_id === s.id);
        const actions = list.length;
        const totalUnits = list.reduce((acc, c) => acc + getClosingUnits(c, selectedProductId), 0);

        const prodCount = new Map<string, number>();
        const dayCount = new Map<string, number>();
        const prices: number[] = [];
        let ruptures = 0;

        list.forEach((c) => {
          const u = getClosingUnits(c, selectedProductId);
          dayCount.set(c.action_date, (dayCount.get(c.action_date) || 0) + u);

          if (
            c.gondola_status === 'Ruptura total na loja' ||
            c.gondola_status === 'Ruptura na gôndola, mas existe estoque na loja'
          ) {
            ruptures += 1;
          }

          c.product_sales.forEach((ps) => {
            if (ps.worked && ps.quantity_sold !== null) {
              prodCount.set(ps.product_id, (prodCount.get(ps.product_id) || 0) + Number(ps.quantity_sold));
            }
            if (ps.worked && ps.store_price !== null) {
              prices.push(Number(ps.store_price));
            }
          });
        });

        let topProduct = 'Sem dados';
        let maxProd = -1;
        prodCount.forEach((qty, pid) => {
          if (qty > maxProd) {
            maxProd = qty;
            topProduct = productMap.get(pid) || 'Produto';
          }
        });

        let bestDay = 'Sem dados';
        let maxDay = -1;
        dayCount.forEach((qty, dt) => {
          if (qty > maxDay) {
            maxDay = qty;
            bestDay = `${formatDateBR(dt)} (${qty} un.)`;
          }
        });

        const avgPrice = prices.length > 0 ? prices.reduce((a, b) => a + b, 0) / prices.length : null;

        return {
          id: s.id,
          name: s.name,
          chainId: s.chain_id,
          chainName: s.chains?.name || '-',
          actions,
          totalUnits,
          avgPerAction: actions > 0 ? totalUnits / actions : null,
          topProduct,
          bestDay,
          ruptures,
          avgPrice,
        };
      })
      .sort((a, b) => b.totalUnits - a.totalUnits);
  }, [closings, stores, productMap, selectedProductId]);

  const visibleStores = useMemo(() => {
    if (selectedStoreIds.length > 0) {
      return storeStats.filter((s) => selectedStoreIds.includes(s.id));
    }
    if (chainMode !== 'ALL') {
      return storeStats.filter((s) => s.chainId === chainMode);
    }
    return storeStats;
  }, [storeStats, chainMode, selectedStoreIds]);

  const toggleStore = (id: string) => {
    setSelectedStoreIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-6">
      {/* Controles de Comparação */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold uppercase text-blue-950 mr-2">Comparar:</span>
          <button
            type="button"
            onClick={() => {
              setChainMode('ALL');
              setSelectedStoreIds([]);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
              chainMode === 'ALL' && selectedStoreIds.length === 0
                ? 'bg-blue-800 text-white border-blue-800'
                : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            Todas as Unidades
          </button>
          {chains.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                setChainMode(ch.id);
                setSelectedStoreIds([]);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                chainMode === ch.id && selectedStoreIds.length === 0
                  ? 'bg-blue-800 text-white border-blue-800'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              Apenas {ch.name}
            </button>
          ))}
        </div>

        <div className="pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold text-slate-500 block mb-2">
            Ou selecione duas ou mais lojas específicas para comparar:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {storeStats.map((s) => {
              const active = selectedStoreIds.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => toggleStore(s.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                    active
                      ? 'bg-amber-400 text-slate-950 border-amber-500'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {s.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Gráfico Comparativo */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <h3 className="text-sm font-extrabold text-blue-950 mb-4">
          Ranking de Lojas por Vendas Informadas (Unidades)
        </h3>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={visibleStores} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis dataKey="name" type="category" width={180} tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="totalUnits" name="Unidades Vendidas" fill="#1d4ed8" radius={[0, 8, 8, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Tabela de Lojas */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Rede</th>
                <th className="px-4 py-3">Unidade da Loja</th>
                <th className="px-4 py-3 text-right">Ações</th>
                <th className="px-4 py-3 text-right">Total Vendido</th>
                <th className="px-4 py-3 text-right">Média / Ação</th>
                <th className="px-4 py-3">Produto + Vendido</th>
                <th className="px-4 py-3">Melhor Dia</th>
                <th className="px-4 py-3 text-right">Preço Médio</th>
                <th className="px-4 py-3 text-right">Rupturas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleStores.map((s) => (
                <tr key={s.id} className="hover:bg-blue-50/40">
                  <td className="px-4 py-3 font-bold text-slate-500">{s.chainName}</td>
                  <td className="px-4 py-3 font-bold text-blue-950">{s.name}</td>
                  <td className="px-4 py-3 text-right">{s.actions}</td>
                  <td className="px-4 py-3 text-right font-extrabold text-blue-800">
                    {s.actions > 0 ? `${formatNumber(s.totalUnits)} un.` : 'Sem dados'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {s.avgPerAction !== null ? `${formatNumber(s.avgPerAction, 1)} un.` : 'Sem dados'}
                  </td>
                  <td className="px-4 py-3">{s.topProduct}</td>
                  <td className="px-4 py-3">{s.bestDay}</td>
                  <td className="px-4 py-3 text-right">{formatCurrency(s.avgPrice)}</td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold ${
                        s.ruptures > 0 ? 'bg-red-100 text-red-700' : 'bg-blue-50 text-blue-700'
                      }`}
                    >
                      {s.ruptures}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
