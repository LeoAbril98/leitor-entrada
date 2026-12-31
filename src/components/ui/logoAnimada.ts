import { MKR_LOGO_PATH } from '../MkrLogo';
import './logoCarregando.css';

/** Logo nas cores oficiais (mesmo degradê da BrandLogo) acendendo faixa por faixa. Texto puro: serve ao React e ao aviso de versão. */
export function logoAnimada(id: string) {
    const cor = (k: string, [a, b, c, d]: string[]) => `<linearGradient id="${id}${k}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="8.5" y2="189.3"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset=".5" stop-color="${c}"/><stop offset="1" stop-color="${d}"/></linearGradient>`;
    const u = (k: string) => `url(#${id}${k})`;
    return `<svg viewBox="20 172 800 244" width="190" height="58" aria-hidden="true"><defs>
        ${cor('s', ['#e2e3e5', '#aeb9be', '#789195', '#cacdd0'])}${cor('r', ['#dc111b', '#cb0e00', '#b62631', '#d9282d'])}${cor('d', ['#595a61', '#444046', '#1f1717', '#423d43'])}
        <linearGradient id="${id}l"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <clipPath id="${id}c"><path clip-rule="evenodd" d="${MKR_LOGO_PATH}"/></clipPath></defs>
        <g transform="translate(11 168)" clip-path="${u('c')}">
        <rect class="mkr-f" x="7.2" width="58.7" height="198" fill="${u('s')}"/>
        <rect class="mkr-f mkr-f2" x="65.9" width="58.7" height="198" fill="${u('r')}"/>
        <rect class="mkr-f mkr-f3" x="124.6" width="73.8" height="198" fill="${u('d')}"/>
        <g class="mkr-f mkr-f4"><rect x="198.4" width="619.7" height="198" fill="${u('s')}"/><rect x="198.4" y="198" width="619.7" height="80" fill="#fff"/></g>
        <rect class="mkr-luz" x="-170" y="-10" width="150" height="300" fill="${u('l')}"/></g></svg>`;
}
