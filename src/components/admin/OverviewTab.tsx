'use client';

import React, { useMemo } from 'react';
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
import { AlertTriangle, TrendingUp } from 'lucide-react';
import type { Closing, Product } from '@/types/database';
import {
  buildDailyEvolution,
  computeOverviewMetrics,
  getClosingUnits,
} from '@/lib/analytics';
import { formatNumber, formatPercent } from '@/lib/format';

interface OverviewTabProps {
  closings: Closing[];
  products: Product[];
  selectedProductId: string;
}

export function OverviewTab({ closings, products, selectedProductId }: OverviewTabProps) {
  const metrics = useMemo(
    () => computeOverviewMetrics(closings, products, selectedProductId),
    [closings, products, selectedProductId]
  );

  const dailyData = useMemo(
    () => buildDailyEvolution(closings, products, selectedProductId),
    [closings, products, selectedProductId]
  );

  const byStoreData = useMemo(() => {
    const map = new Map<string, { name: string; units: number; actions: number }>();
    closings.forEach((c) => {
      const name = c.store?.name || 'Sem loja';
      const entry = map.get(name) || { name, units: 0, actions: 0 };
      entry.units += getClosingUnits(c, selectedProductId);
      entry.actions += 1;
      map.set(name, entry);
    });
    return Array.from(map.values()).sort((a, b) => b.units - a.units);
  }, [closings, selectedProductId]);

  const byChainData = useMemo(() => {
    const map = new Map<string, { name: string; units: number; actions: number }>();
    closings.forEach((c) => {
      const name = c.store?.chains?.name || 'Sem rede';
      const entry = map.get(name) || { name, units: 0, actions: 0 };
      entry.units += getClosingUnits(c, selectedProductId);
      entry.actions += 1;
      map.set(name, entry);
    });
    return Array.from(map.values()).sort((a, b) => b.units - a.units);
  }, [closings, selectedProductId]);

  // Identificar os 3 produtos principais Roseli para os cards fixos do prompt
  const findProductTotal = (keyword: string) => {
    const found = metrics.productTotals.find((p) =>
      p.productName.toLowerCase().includes(keyword.toLowerCase())
    );
    return found
      ? { value: `${formatNumber(found.totalSold)} un.`, sample: `${found.workedActionsCount} ações trabalhadas` }
      : { value: 'Sem dados', sample: '0 ações' };
  };

  const reqCard = findProductTotal('requeijão');
  const chedCard = findProductTotal('cheddar');
  const copoCard = findProductTotal('copo');

  const kpiCards = [
    {
      label: 'Total de ações realizadas',
      value: formatNumber(metrics.totalActions),
      sub: 'Fechamentos no filtro',
      tone: 'blue',
    },
    {
      label: 'Demonstradoras participantes',
      value: formatNumber(metrics.participatingPromoters),
      sub: `Base: ${metrics.totalActions} fechamentos`,
      tone: 'blue',
    },
    {
      label: 'Lojas atendidas',
      value: formatNumber(metrics.attendedStores),
      sub: `Base: ${metrics.totalActions} fechamentos`,
      tone: 'blue',
    },
    {
      label: 'Total de unidades vendidas',
      value: metrics.totalUnitsSold !== null ? `${formatNumber(metrics.totalUnitsSold)} un.` : 'Sem dados',
      sub: `Vendas informadas (${metrics.unitsSampleCount} fech.)`,
      tone: 'navy',
    },
    {
      label: 'Requeijão Profissional Roseli',
      value: reqCard.value,
      sub: reqCard.sample,
      tone: 'blue',
    },
    {
      label: 'Cheddar Profissional Roseli',
      value: chedCard.value,
      sub: chedCard.sample,
      tone: 'blue',
    },
    {
      label: 'Roseli Copo',
      value: copoCard.value,
      sub: copoCard.sample,
      tone: 'blue',
    },
    {
      label: 'Média de vendas por ação',
      value: metrics.avgPerAction !== null ? `${formatNumber(metrics.avgPerAction, 1)} un.` : 'Sem dados',
      sub: `Base: ${metrics.unitsSampleCount} fechamentos`,
      tone: 'blue',
    },
    {
      label: 'Média de vendas por hora',
      value: metrics.avgPerHour !== null ? `${formatNumber(metrics.avgPerHour, 2)} un/h` : 'Sem dados',
      sub: `Base: ${formatNumber(metrics.totalHours, 1)}h (${metrics.hoursSampleCount} fech.)`,
      tone: 'blue',
    },
    {
      label: 'Clientes que experimentaram',
      value: metrics.totalClientsTasted !== null ? formatNumber(metrics.totalClientsTasted) : 'Sem dados',
      sub: `Base: ${metrics.tastedSampleCount} fechamentos`,
      tone: 'blue',
    },
    {
      label: 'Taxa de conversão',
      value: formatPercent(metrics.conversionRate),
      sub: `Base: ${metrics.conversionSampleCount} fechamentos`,
      tone: 'blue',
    },
    {
      label: 'Ocorrências de ruptura',
      value: formatNumber(metrics.ruptureCount),
      sub: `${metrics.criticalAlertCount} alerta(s) crítico(s)`,
      tone: metrics.ruptureCount > 0 ? 'red' : 'blue',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Banner de Alertas Críticos */}
      {metrics.criticalAlertCount > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center gap-3 text-red-900">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
          <div className="text-xs sm:text-sm">
            <strong>Atenção Operacional:</strong> existem{' '}
            <strong>{metrics.criticalAlertCount}</strong> registro(s) com alerta vermelho
            (ruptura total na loja ou reposição urgente de insumos) no período selecionado.
          </div>
        </div>
      )}

      {/* 12 Indicadores Principais */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-blue-950">
            Indicadores Principais — Vendas Informadas pelas Demonstradoras
          </h2>
          <span className="text-xs text-slate-500">
            {closings.length} fechamento(s) analisado(s)
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {kpiCards.map((card) => (
            <div
              key={card.label}
              className={`rounded-2xl border p-4 shadow-sm ${
                card.tone === 'navy'
                  ? 'bg-blue-950 text-white border-blue-950'
                  : card.tone === 'red'
                    ? 'bg-red-50 border-red-200 text-red-950'
                    : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <span
                className={`text-[11px] font-bold uppercase block leading-snug ${
                  card.tone === 'navy'
                    ? 'text-blue-200'
                    : card.tone === 'red'
                      ? 'text-red-700'
                      : 'text-slate-500'
                }`}
              >
                {card.label}
              </span>
              <div
                className={`text-xl sm:text-2xl font-extrabold mt-1.5 ${
                  card.tone === 'navy'
                    ? 'text-white'
                    : card.tone === 'red'
                      ? 'text-red-700'
                      : 'text-blue-950'
                }`}
              >
                {card.value}
              </div>
              <span
                className={`text-[11px] mt-1 block ${
                  card.tone === 'navy' ? 'text-blue-300' : 'text-slate-400'
                }`}
              >
                {card.sub}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Área: PERFORMANCE CONJUNTA */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
          <TrendingUp className="w-5 h-5 text-blue-700" />
          <h2 className="text-base font-extrabold uppercase tracking-wide text-blue-950">
            Performance Conjunta da Operação
          </h2>
        </div>

        {closings.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
            <p className="text-sm font-bold text-slate-700">
              Sem dados de fechamentos para os filtros selecionados.
            </p>
            <p className="text-xs text-slate-500">
              Os gráficos e indicadores serão preenchidos automaticamente conforme as demonstradoras
              enviarem fechamentos reais pelo link público.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Evolução Diária */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-blue-950 mb-1">
                Evolução Diária — Vendas Informadas (Unidades)
              </h3>
              <p className="text-[11px] text-slate-500 mb-4">
                Soma diária de unidades informadas pelas demonstradoras
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dailyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="totalUnits"
                      name="Unidades Vendidas (SulMinas)"
                      stroke="#1d4ed8"
                      strokeWidth={3}
                      dot={{ r: 4, fill: '#1d4ed8' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Vendas por Produto */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-blue-950 mb-1">
                Vendas por Produto (Unidades)
              </h3>
              <p className="text-[11px] text-slate-500 mb-4">
                Participação e volume real informado por produto Roseli
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.productTotals}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="productName" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar
                      dataKey="totalSold"
                      name="Unidades Vendidas"
                      fill="#1d4ed8"
                      radius={[8, 8, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Desempenho por Loja */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-blue-950 mb-1">
                Desempenho por Loja (Unidades)
              </h3>
              <p className="text-[11px] text-slate-500 mb-4">
                Ranking agregado por unidade de ponto de venda
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byStoreData} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="name" type="category" width={150} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar
                      dataKey="units"
                      name="Unidades Vendidas"
                      fill="#1e3a8a"
                      radius={[0, 8, 8, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Desempenho por Rede */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-blue-950 mb-1">
                Desempenho por Rede (Unidades)
              </h3>
              <p className="text-[11px] text-slate-500 mb-4">
                Comparativo consolidado entre redes atendidas
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byChainData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar
                      dataKey="units"
                      name="Unidades Vendidas"
                      fill="#2563eb"
                      radius={[8, 8, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
