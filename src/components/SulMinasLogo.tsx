'use client';

import React from 'react';

interface SulMinasLogoProps {
  compact?: boolean;
  darkBg?: boolean;
}

export function SulMinasLogo({ compact = false, darkBg = true }: SulMinasLogoProps) {
  return (
    <div className="inline-flex flex-col items-start justify-center select-none leading-none">
      <span
        className={`font-black tracking-tight ${
          compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
        } ${darkBg ? 'text-white' : 'text-blue-950'}`}
      >
        SulMinas
      </span>
      <span
        className={`font-semibold italic mt-0.5 ${
          compact ? 'text-[10px]' : 'text-xs'
        } ${darkBg ? 'text-blue-200' : 'text-blue-700'}`}
      >
        Desde 1961, com você!
      </span>
    </div>
  );
}
