import React, { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { Barcode, Delete, LucideIcon, Minus, Plus, ScanBarcode, X } from 'lucide-react';
import { Toaster, toast, useToasterStore } from 'react-hot-toast';
import { MKR_LOGO_PATH } from '../MkrLogo';
import { cn } from '../../utils';
import { getWheelPhotoUrl } from '../../utils/photoUtils';
import './ui.css';

const LARGA = '(min-width: 1024px)';
/** Tabela no computador e no tablet deitado; cartões no resto */
export const useTabela = () => {
    const [on, setOn] = useState(() => window.matchMedia(LARGA).matches);
    useEffect(() => {
        const mq = window.matchMedia(LARGA);
        const f = () => setOn(mq.matches);
        mq.addEventListener('change', f);
        return () => mq.removeEventListener('change', f);
    }, []);
    return on;
};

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

/** Janela que sobe de baixo no celular e fica no centro no computador.
 *  Sem onClose ela não fecha sozinha: a pessoa precisa escolher uma opção. */
export const Sheet: React.FC<{ title: string; onClose?: () => void; className?: string; children: React.ReactNode }> = ({ title, onClose, className, children }) => {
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
            // Com uma janela sobre a outra, o teclado vale só para a de cima
            const abertas = document.querySelectorAll('.mk-sheet');
            if (abertas[abertas.length - 1] !== ref.current) return;
            if (e.key === 'Escape') return close.current?.();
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
        <div className="mk mk-free"><div className="mk-ov" onClick={e => { if (e.target === e.currentTarget) onClose?.(); }}>
            <div ref={ref} className={cn('mk-sheet', className)} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}>
                <header>
                    <h2 id={id}>{title}</h2>
                    {onClose && <button type="button" onClick={onClose} aria-label="Fechar"><X size={24} /></button>}
                </header>
                {children}
            </div>
        </div></div>
    );
};

/** Foto pequena da roda; sem foto fica só o quadro branco */
export const Thumb: React.FC<{ descricao: string; codigo: string }> = ({ descricao, codigo }) => (
    <span className="mk-th">
        <img src={getWheelPhotoUrl(descricao, codigo)} alt="" loading="lazy" onError={e => { e.currentTarget.style.visibility = 'hidden'; }}
            onLoad={e => { e.currentTarget.style.visibility = ''; }} />
    </span>
);

/** Avisos rápidos do topo */
export const Avisos = () => {
    // No máximo dois na tela: bipando rápido, a pilha cobria os botões do topo
    const { toasts } = useToasterStore();
    useEffect(() => { toasts.filter(t => t.visible).slice(2).forEach(t => toast.dismiss(t.id)); }, [toasts]);
    return <Toaster position="top-center" toastOptions={{ className: 'mk-toast' }} />;
};

/** Campo que recebe o leitor ou a digitação */
export const ScanField = forwardRef<HTMLInputElement, { value: string; onChange: (v: string) => void; onSubmit: (e: React.FormEvent) => void; dica?: string }>(
    ({ value, onChange, onSubmit, dica = 'Bipe ou digite o código' }, ref) => (
        <form onSubmit={onSubmit} className="mk-scan">
            <label className="mk-in">
                <Barcode size={24} /><span className="mk-sr">Código da roda</span>
                <input ref={ref} type="text" value={value} onChange={e => onChange(e.target.value)} placeholder={dica}
                    autoComplete="off" spellCheck={false} enterKeyHint="search" />
            </label>
        </form>
    )
);
ScanField.displayName = 'ScanField';

export type NavItem = { nome: string; icon: LucideIcon; onClick: () => void; disabled?: boolean; badge?: number };

/** Barra de baixo das telas de bipar: dois atalhos, a câmera no meio, dois atalhos */
export const ScanNav: React.FC<{ itens: NavItem[]; onCamera: () => void }> = ({ itens, onCamera }) => {
    const item = ({ nome, icon: Icon, onClick, disabled, badge }: NavItem) => (
        <button key={nome} type="button" onClick={onClick} disabled={disabled}>
            <span><Icon size={23} />{!!badge && <i>{badge > 99 ? '99+' : badge}</i>}</span>{nome}
        </button>
    );
    return (
        <nav className="mk-nav mk-nav5" aria-label="Atalhos">
            {itens.slice(0, 2).map(item)}
            <button type="button" className="mk-fab" onClick={onCamera} aria-label="Ler com a câmera"><ScanBarcode size={30} /></button>
            {itens.slice(2).map(item)}
        </nav>
    );
};

/** Número grande com menos e mais */
export const QtyStepper: React.FC<{ value: number; min: number; onChange: (v: number) => void; texto: string }> = ({ value, min, onChange, texto }) => (
    <div className="mk-qty">
        <button type="button" onClick={() => onChange(Math.max(min, value - 1))} aria-label="Tirar uma"><Minus size={28} /></button>
        <div aria-live="polite"><strong>{value}</strong><small>{texto}</small></div>
        <button type="button" onClick={() => onChange(Math.min(9999, value + 1))} aria-label="Somar uma"><Plus size={28} /></button>
    </div>
);

export const Keypad: React.FC<{ onPress: (d: string) => void; onClear: () => void; onBackspace: () => void }> = ({ onPress, onClear, onBackspace }) => (
    <div className="mk-kp">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => <button key={d} type="button" onClick={() => onPress(d)}>{d}</button>)}
        <button type="button" onClick={onClear} aria-label="Zerar">C</button>
        <button type="button" onClick={() => onPress('0')}>0</button>
        <button type="button" onClick={onBackspace} aria-label="Apagar o último número"><Delete size={24} /></button>
    </div>
);
