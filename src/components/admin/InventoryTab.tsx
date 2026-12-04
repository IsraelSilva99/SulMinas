'use client';

import React, { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Image as ImageIcon } from 'lucide-react';
import type { Closing } from '@/types/database';
import {
  formatDateBR,
  formatNumber,
  isCriticalClosing,
  isLowStockClosing,
} from '@/lib/format';

interface InventoryTabProps {
  closings: Closing[];
}

export function InventoryTab({ closings }: InventoryTabProps) {
  const summary = useMemo(() => {
    let cupsTasting = 0;
    let cupsLost = 0;
    let tubesReq = 0;
    let tubesChed = 0;
    let redAlerts = 0;
    let yellowAlerts = 0;
    let blueRegular = 0;

    closings.forEach((c) => {
      cupsTasting += Number(c.cups_tasting || 0);
      cupsLost += Number(c.cups_lost || 0);
      tubesReq += Number(c.tubes_requeijao_used || 0);
      tubesChed += Number(c.tubes_cheddar_used || 0);

      const supplies = [
        c.supply_toasts_status,
        c.supply_spoons_status,
        c.supply_napkins_status,
      ];
      if (isCriticalClosing(c.gondola_status, c.pdv_supplies_status, supplies)) {
        redAlerts += 1;
      } else if (isLowStockClosing(c.gondola_status, c.pdv_supplies_status, supplies)) {
        yellowAlerts += 1;
      } else {
        blueRegular += 1;
      }
    });

    return { cupsTasting, cupsLost, tubesReq, tubesChed, redAlerts, yellowAlerts, blueRegular };
  }, [closings]);

  const damagedPhotos = useMemo(() => {
    const items: Array<{ closing: Closing; url: string; caption: string }> = [];
    closings.forEach((c) => {
      c.photos
        .filter((p) => p.photo_type === 'damaged_expired' && p.signed_url)
        .forEach((p) => {
          items.push({
            closing: c,
            url: p.signed_url!,
            caption: p.caption || 'Avaria / Validade',
          });
        });
    });
    return items;
  }, [closings]);

  return (
    <div className="space-y-6">
      {/* Semáforo de Alertas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-4">
          <div className="flex items-center gap-2 text-red-700 font-extrabold text-xs uppercase">
            <AlertTriangle className="w-4 h-4" />
            <span>Alerta Vermelho (Crítico)</span>
          </div>
          <div className="text-2xl font-extrabold text-red-700 mt-1">{summary.redAlerts}</div>
          <p className="text-[11px] text-red-800/80 mt-0.5">
            Ruptura total na loja ou reposição urgente de insumos
          </p>
        </div>

        <div className="rounded-2xl border-2 border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center gap-2 text-amber-800 font-extrabold text-xs uppercase">
            <AlertTriangle className="w-4 h-4" />
            <span>Alerta Amarelo (Atenção)</span>
          </div>
          <div className="text-2xl font-extrabold text-amber-800 mt-1">{summary.yellowAlerts}</div>
          <p className="text-[11px] text-amber-900/80 mt-0.5">
            Estoque baixo na gôndola ou insumos em nível baixo
          </p>
        </div>

        <div className="rounded-2xl border-2 border-blue-200 bg-blue-50 p-4">
          <div className="flex items-center gap-2 text-blue-800 font-extrabold text-xs uppercase">
            <CheckCircle2 className="w-4 h-4" />
            <span>Azul (Situação Regular)</span>
          </div>
          <div className="text-2xl font-extrabold text-blue-800 mt-1">{summary.blueRegular}</div>
          <p className="text-[11px] text-blue-900/80 mt-0.5">
            Gôndola abastecida e insumos suficientes
          </p>
        </div>
      </div>

      {/* Resumo de Insumos e Perdas (separado de vendas!) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border p-4">
          <span className="text-[11px] font-bold uppercase text-slate-500">Copos p/ Degustação</span>
          <div className="text-xl font-extrabold text-blue-950 mt-1">
            {formatNumber(summary.cupsTasting)} un.
          </div>
        </div>
        <div className="bg-white rounded-2xl border p-4">
          <span className="text-[11px] font-bold uppercase text-slate-500">Copos Perdidos / Avarias</span>
          <div className="text-xl font-extrabold text-red-700 mt-1">
            {formatNumber(summary.cupsLost)} un.
          </div>
        </div>
        <div className="bg-white rounded-2xl border p-4">
          <span className="text-[11px] font-bold uppercase text-slate-500">Bisnagas Requeijão</span>
          <div className="text-xl font-extrabold text-blue-950 mt-1">
            {formatNumber(summary.tubesReq)} un.
          </div>
        </div>
        <div className="bg-white rounded-2xl border p-4">
          <span className="text-[11px] font-bold uppercase text-slate-500">Bisnagas Cheddar</span>
          <div className="text-xl font-extrabold text-blue-950 mt-1">
            {formatNumber(summary.tubesChed)} un.
          </div>
        </div>
      </div>

      {/* Tabela de Ocorrências, Estoque e Reposição */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100">
          <h3 className="text-sm font-extrabold text-blue-950">
            Monitoramento de Estoque, Rupturas e Solicitações de Reposição
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Data</th>
                <th className="px-3 py-3">Loja / Demonstradora</th>
                <th className="px-3 py-3">Gôndola</th>
                <th className="px-3 py-3">Insumos (Torr / Colh / Guard)</th>
                <th className="px-3 py-3">Perdas / Avarias</th>
                <th className="px-3 py-3">Solicitação / Obs.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {closings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Nenhuma ocorrência registrada no período selecionado.
                  </td>
                </tr>
              ) : (
                closings.map((c) => {
                  const supplies = [
                    c.supply_toasts_status,
                    c.supply_spoons_status,
                    c.supply_napkins_status,
                  ];
                  const critical = isCriticalClosing(
                    c.gondola_status,
                    c.pdv_supplies_status,
                    supplies
                  );
                  const low =
                    !critical &&
                    isLowStockClosing(c.gondola_status, c.pdv_supplies_status, supplies);

                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-3 py-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full font-extrabold text-[10px] uppercase ${
                            critical
                              ? 'bg-red-100 text-red-700'
                              : low
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {critical ? 'Crítico' : low ? 'Atenção' : 'Regular'}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">{formatDateBR(c.action_date)}</td>
                      <td className="px-3 py-3">
                        <span className="font-bold text-blue-950 block">{c.store?.name}</span>
                        <span className="text-[11px] text-slate-500">{c.promoter?.name}</span>
                      </td>
                      <td className="px-3 py-3">{c.gondola_status}</td>
                      <td className="px-3 py-3 text-[11px] text-slate-600 space-y-0.5">
                        <div>Geral: <strong>{c.pdv_supplies_status}</strong></div>
                        <div>T: {c.supply_toasts_status}</div>
                        <div>C: {c.supply_spoons_status}</div>
                        <div>G: {c.supply_napkins_status}</div>
                      </td>
                      <td className="px-3 py-3">
                        {c.had_losses ? (
                          <span className="text-red-700 font-bold">
                            {c.cups_lost ?? 0} copo(s) — {(c.loss_reasons || []).join(', ') || 'Sem motivo'}
                          </span>
                        ) : (
                          <span className="text-slate-400">Sem perdas</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-[11px] text-slate-700 max-w-xs">
                        {c.restock_request && (
                          <div className="font-semibold text-red-700">
                            Reposição: {c.restock_request}
                          </div>
                        )}
                        {c.general_notes && <div>{c.general_notes}</div>}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Galeria de Fotos de Avarias / Validade / Lote */}
      {damagedPhotos.length > 0 && (
        <div className="bg-white rounded-2xl border border-red-200 p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-red-700">
            <ImageIcon className="w-4 h-4" />
            <h3 className="text-sm font-extrabold">
              Evidências Fotográficas de Avarias, Vencidos e Estufados
            </h3>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {damagedPhotos.map((item, idx) => (
              <a
                key={idx}
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-red-100 overflow-hidden block hover:opacity-90"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.url} alt={item.caption} className="w-full h-32 object-cover" />
                <div className="p-2 bg-red-50/50 text-[11px]">
                  <div className="font-bold text-slate-800 truncate">{item.closing.store?.name}</div>
                  <div className="text-slate-500">
                    {formatDateBR(item.closing.action_date)} • {(item.closing.loss_reasons || []).join(', ')}
                  </div>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
