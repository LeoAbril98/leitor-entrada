import React, { useId } from 'react';
import { MKR_LOGO_PATH } from '../MkrLogo';
import './logoCarregando.css';

/** Carregando: a logo nas cores oficiais (prata, vermelho e grafite) acende faixa por faixa. */
export const LogoCarregando: React.FC<{ texto?: string; tela?: boolean }> = ({ texto = 'Carregando', tela }) => {
    const id = useId().replace(/[^\w-]/g, '');
    // Mesmo degradê da BrandLogo (corte no meio)
    const cor = (k: string, [a, b, c, d]: string[]) => (
        <linearGradient id={id + k} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="8.5" y2="189.3">
            <stop offset="0" stopColor={a} /><stop offset=".5" stopColor={b} /><stop offset=".5" stopColor={c} /><stop offset="1" stopColor={d} />
        </linearGradient>
    );
    const u = (k: string) => `url(#${id}${k})`;
    return (
        <div role="status" className={tela ? 'mkr-carrega mkr-carrega-tela' : 'mkr-carrega'}>
            <span className="mkr-placa">
                <svg viewBox="20 172 800 244" width="190" height="58" aria-hidden="true">
                    <defs>
                        {cor('s', ['#e2e3e5', '#aeb9be', '#789195', '#cacdd0'])}
                        {cor('r', ['#dc111b', '#cb0e00', '#b62631', '#d9282d'])}
                        {cor('d', ['#595a61', '#444046', '#1f1717', '#423d43'])}
                        <linearGradient id={id + 'l'}><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".95" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
                        <clipPath id={id + 'c'}><path clipRule="evenodd" d={MKR_LOGO_PATH} /></clipPath>
                    </defs>
                    <g transform="translate(11 168)" clipPath={u('c')}>
                        <rect className="mkr-f" x="7.2" width="58.7" height="198" fill={u('s')} />
                        <rect className="mkr-f mkr-f2" x="65.9" width="58.7" height="198" fill={u('r')} />
                        <rect className="mkr-f mkr-f3" x="124.6" width="73.8" height="198" fill={u('d')} />
                        <g className="mkr-f mkr-f4"><rect x="198.4" width="619.7" height="198" fill={u('s')} /><rect x="198.4" y="198" width="619.7" height="80" fill="#fff" /></g>
                        <rect className="mkr-luz" x="-170" y="-10" width="150" height="300" fill={u('l')} />
                    </g>
                </svg>
            </span>
            <p>{texto}</p>
        </div>
    );
};
