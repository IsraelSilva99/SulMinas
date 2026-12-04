'use client';

import React, { useState } from 'react';

interface SulMinasLogoProps {
  compact?: boolean;
  darkBg?: boolean;
}

/**
 * Espaço reservado para a logo oficial da SulMinas (sem inventar outra logo).
 * Para ativar a imagem oficial, basta salvar o arquivo em public/logo-sulminas.png
 * ou configurar NEXT_PUBLIC_LOGO_URL na Vercel.
 */
export function SulMinasLogo({ compact = false, darkBg = true }: SulMinasLogoProps) {
  const logoSrc = process.env.NEXT_PUBLIC_LOGO_URL || '/logo-sulminas.png';
  const [imgError, setImgError] = useState(false);

  if (!imgError) {
    return (
      <div className="inline-flex items-center gap-3 select-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoSrc}
          alt="Logo Oficial SulMinas"
          onError={() => setImgError(true)}
          className={compact ? 'h-9 w-auto object-contain' : 'h-12 w-auto object-contain'}
        />
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-2.5 rounded-xl border border-dashed px-3 py-1.5 select-none ${
        darkBg
          ? 'border-blue-400/50 bg-blue-900/40 text-white'
          : 'border-blue-300 bg-blue-50 text-blue-950'
      }`}
      title="Coloque a logo oficial em public/logo-sulminas.png"
    >
      <div className="flex flex-col leading-tight">
        <span className={`font-extrabold tracking-tight ${compact ? 'text-base' : 'text-lg'}`}>
          SULMINAS
        </span>
        <span
          className={`text-[10px] font-medium uppercase tracking-wider ${
            darkBg ? 'text-blue-200' : 'text-blue-700'
          }`}
        >
          Espaço Logo Oficial
        </span>
      </div>
    </div>
  );
}
