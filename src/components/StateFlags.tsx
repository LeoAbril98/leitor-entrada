import React from 'react';
import { cn } from '../utils';

// Bandeira oficial vetorial do Estado do Paraná (PR)
export const FlagPR: React.FC<{ className?: string }> = ({ className = "w-5 h-3.5" }) => (
    <svg className={cn("rounded-[3px] shadow-xs overflow-hidden shrink-0 select-none", className)} viewBox="0 0 20 14" fill="none">
        {/* Fundo verde */}
        <rect width="20" height="14" fill="#008037" />
        {/* Faixa diagonal branca */}
        <polygon points="0,0 4.5,0 20,9.8 20,14 15.5,14 0,4.2" fill="#FFFFFF" />
        {/* Esfera central azul */}
        <circle cx="10" cy="7" r="3.1" fill="#002776" />
        {/* Estrelas do Cruzeiro do Sul */}
        <circle cx="10" cy="5.3" r="0.4" fill="#FFFFFF" />
        <circle cx="10" cy="8.7" r="0.4" fill="#FFFFFF" />
        <circle cx="8.6" cy="7" r="0.4" fill="#FFFFFF" />
        <circle cx="11.4" cy="7" r="0.4" fill="#FFFFFF" />
        <circle cx="10.7" cy="7.8" r="0.25" fill="#FFFFFF" />
    </svg>
);

// Bandeira oficial vetorial do Estado de Santa Catarina (SC)
export const FlagSC: React.FC<{ className?: string }> = ({ className = "w-5 h-3.5" }) => (
    <svg className={cn("rounded-[3px] shadow-xs overflow-hidden shrink-0 select-none", className)} viewBox="0 0 20 14" fill="none">
        {/* Faixas horizontais vermelhas */}
        <rect width="20" height="14" fill="#E52222" />
        {/* Faixa central branca */}
        <rect y="4.66" width="20" height="4.68" fill="#FFFFFF" />
        {/* Losango verde central */}
        <polygon points="10,2 16.2,7 10,12 3.8,7" fill="#009B3A" />
        {/* Estrela / Armas interna simples */}
        <circle cx="10" cy="7" r="1.5" fill="#E52222" />
        <circle cx="10" cy="7" r="0.9" fill="#FFFFFF" />
    </svg>
);

// Bandeira oficial vetorial do Estado de São Paulo (SP / Campinas)
export const FlagSP: React.FC<{ className?: string }> = ({ className = "w-5 h-3.5" }) => (
    <svg className={cn("rounded-[3px] shadow-xs overflow-hidden shrink-0 select-none", className)} viewBox="0 0 20 14" fill="none">
        {/* 13 listras alternadas preto e branco */}
        <rect width="20" height="14" fill="#000000" />
        <rect y="1.08" width="20" height="1.08" fill="#FFFFFF" />
        <rect y="3.24" width="20" height="1.08" fill="#FFFFFF" />
        <rect y="5.40" width="20" height="1.08" fill="#FFFFFF" />
        <rect y="7.56" width="20" height="1.08" fill="#FFFFFF" />
        <rect y="9.72" width="20" height="1.08" fill="#FFFFFF" />
        <rect y="11.88" width="20" height="1.08" fill="#FFFFFF" />
        {/* Cantão vermelho superior esquerdo */}
        <rect width="7.5" height="5.5" fill="#DE2010" />
        {/* Círculo branco */}
        <circle cx="3.75" cy="2.75" r="1.7" fill="#FFFFFF" />
        {/* Globo azul interno */}
        <circle cx="3.75" cy="2.75" r="1.1" fill="#002776" />
        {/* 4 estrelinhas amarelas */}
        <circle cx="1.2" cy="1.2" r="0.4" fill="#FEDF00" />
        <circle cx="6.3" cy="1.2" r="0.4" fill="#FEDF00" />
        <circle cx="1.2" cy="4.3" r="0.4" fill="#FEDF00" />
        <circle cx="6.3" cy="4.3" r="0.4" fill="#FEDF00" />
    </svg>
);

// Bandeira do Estado do Rio Grande do Sul (RS), simplificada como as demais:
// faixa diagonal vermelha entre verde (alto à esquerda) e amarelo (baixo à direita).
export const FlagRS: React.FC<{ className?: string }> = ({ className = "w-5 h-3.5" }) => (
    <svg className={cn("rounded-[3px] shadow-xs overflow-hidden shrink-0 select-none", className)} viewBox="0 0 20 14" fill="none">
        <rect width="20" height="14" fill="#E52222" />
        {/* Triângulo verde superior esquerdo */}
        <polygon points="0,0 14,0 0,9.8" fill="#009B3A" />
        {/* Triângulo amarelo inferior direito */}
        <polygon points="20,4.2 20,14 6,14" fill="#FEDF00" />
        {/* Brasão simplificado */}
        <circle cx="10" cy="7" r="1.5" fill="#FFFFFF" />
        <circle cx="10" cy="7" r="0.9" fill="#E52222" />
    </svg>
);

// Bandeira do Brasil (para opção Todos)
export const FlagBR: React.FC<{ className?: string }> = ({ className = "w-5 h-3.5" }) => (
    <svg className={cn("rounded-[3px] shadow-xs overflow-hidden shrink-0 select-none", className)} viewBox="0 0 20 14" fill="none">
        <rect width="20" height="14" fill="#009B3A" />
        <polygon points="10,1.8 18.2,7 10,12.2 1.8,7" fill="#FEDF00" />
        <circle cx="10" cy="7" r="3" fill="#002776" />
        <path d="M7.2 6.8 Q10 8.3 12.8 6.8" stroke="#FFFFFF" strokeWidth="0.65" fill="none" />
    </svg>
);
