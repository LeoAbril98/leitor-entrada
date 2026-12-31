import React from 'react';
import './roda.css';

const RAIOS = [0, 72, 144, 216, 288];

/** Carregando: roda de liga girando sobre a pista. Só aparece se a espera passar de um instante. */
export const RodaGirando: React.FC<{ texto?: string; tela?: boolean }> = ({ texto = 'Carregando', tela }) => (
    <div role="status" className={tela ? 'mkr-roda mkr-roda-tela' : 'mkr-roda'}>
        <svg viewBox="0 0 120 120" width="112" height="112" aria-hidden="true">
            <defs>
                <linearGradient id="mkr-metal" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#fff" /><stop offset=".5" stopColor="#b9bdc6" /><stop offset="1" stopColor="#71757f" />
                </linearGradient>
            </defs>
            <g className="mkr-gira">
                <circle cx="60" cy="60" r="57" fill="#1b1c20" stroke="#4a4d55" strokeWidth="1.5" />
                <g fill="none" stroke="#e5222a" strokeWidth="4.5" strokeLinecap="round">
                    <path d="M37.5 21 A45 45 0 0 1 82.5 21" transform="translate(0 -3.5)" />
                    <path d="M37.5 99 A45 45 0 0 0 82.5 99" transform="translate(0 3.5)" />
                </g>
                <circle cx="60" cy="60" r="41" fill="#0c0a0e" stroke="url(#mkr-metal)" strokeWidth="4.5" />
                {RAIOS.map(a => (
                    <g key={a} transform={`rotate(${a} 60 60)`} fill="url(#mkr-metal)">
                        <path d="M54 52 L48.5 21.8 L55 20.6 L59 50 Z" /><path d="M66 52 L71.5 21.8 L65 20.6 L61 50 Z" />
                    </g>
                ))}
                <circle cx="60" cy="60" r="13.5" fill="url(#mkr-metal)" />
                {RAIOS.map(a => <circle key={a} cx="60" cy="49.8" r="1.7" fill="#1b1c20" transform={`rotate(${a + 36} 60 60)`} />)}
                <circle cx="60" cy="60" r="6.5" fill="#c9141b" />
            </g>
            {/* O brilho fica parado: quem gira é a roda */}
            <path d="M22 38 A44 44 0 0 1 47 18" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <div className="mkr-pista" aria-hidden="true" />
        <p>{texto}</p>
    </div>
);
