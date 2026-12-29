import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { MKR_LOGO_PATH } from '../MkrLogo';
import './ui.css';

/** Faixas diagonais da marca, no canto dos painéis */
export const Stripes = () => (
    <svg className="mk-str" viewBox="0 0 100 120" preserveAspectRatio="none" aria-hidden="true">
        <path d="M62 0H82L20 120H0Z M90 0H100V22L49 120H28Z" />
    </svg>
);

/** Logo oficial: colorida no escuro, toda preta no claro */
export const BrandLogo: React.FC<{ height: number }> = ({ height }) => {
    const id = useId().replace(/[^\w-]/g, '');
    const size = { height, width: Math.round((height * 800) / 244) };
    const gradient = (name: string, [a, b, c, d]: string[]) => (
        <linearGradient id={`${id}${name}`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="8.5" y2="189.3">
            <stop offset="0" stopColor={a} /><stop offset=".5" stopColor={b} />
            <stop offset=".5" stopColor={c} /><stop offset="1" stopColor={d} />
        </linearGradient>
    );
    return (
        <span className="mk-logo" role="img" aria-label="MKR Rodas Exclusivas">
            <svg className="mk-logo-mono" viewBox="20 172 800 244" {...size} aria-hidden="true">
                <path transform="translate(11 168)" fill="currentColor" fillRule="evenodd" d={MKR_LOGO_PATH} />
            </svg>
            <svg className="mk-logo-color" viewBox="20 172 800 244" {...size} aria-hidden="true">
                <defs>
                    {gradient('s', ['#e2e3e5', '#aeb9be', '#789195', '#cacdd0'])}
                    {gradient('r', ['#dc111b', '#cb0e00', '#b62631', '#d9282d'])}
                    {gradient('d', ['#595a61', '#444046', '#1f1717', '#423d43'])}
                    <clipPath id={`${id}c`}><path clipRule="evenodd" d={MKR_LOGO_PATH} /></clipPath>
                </defs>
                <g transform="translate(11 168)" clipPath={`url(#${id}c)`}>
                    <rect x="7.2" width="58.7" height="198" fill={`url(#${id}s)`} />
                    <rect x="65.9" width="58.7" height="198" fill={`url(#${id}r)`} />
                    <rect x="124.6" width="73.8" height="198" fill={`url(#${id}d)`} />
                    <rect x="198.4" width="619.7" height="198" fill={`url(#${id}s)`} />
                    <rect x="198.4" y="198" width="619.7" height="80" fill="#fff" />
                </g>
            </svg>
        </span>
    );
};

/** Janela que sobe de baixo no celular e fica no centro no computador */
export const Sheet: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => {
    const ref = useRef<HTMLDivElement>(null);
    const close = useRef(onClose);
    close.current = onClose;
    const id = useId();

    useEffect(() => {
        const before = document.activeElement as HTMLElement | null;
        const overflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = 'hidden';
        ref.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') return close.current();
            if (e.key !== 'Tab' || !ref.current) return;
            const items = ref.current.querySelectorAll<HTMLElement>('button:not(:disabled), input, select');
            const first = items[0], last = items[items.length - 1];
            if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last?.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
        };
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('keydown', onKey);
            document.documentElement.style.overflow = overflow;
            before?.focus?.();
        };
    }, []);

    return (
        <div className="mk-ov" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div ref={ref} className="mk-sheet" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}>
                <header>
                    <h2 id={id}>{title}</h2>
                    <button type="button" onClick={onClose} aria-label="Fechar"><X size={24} /></button>
                </header>
                {children}
            </div>
        </div>
    );
};
