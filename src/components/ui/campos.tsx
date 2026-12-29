import React from 'react';
import { ArrowLeft, Check, ChevronRight, LucideIcon, Minus, Plus, Search } from 'lucide-react';
import { cn } from '../../utils';
import './telas.css';

const nf = (n: number) => n.toLocaleString('pt-BR');

/** Topo da tela: voltar, título, uma linha de situação e as ações */
export const Topo: React.FC<{
    titulo: string; texto?: React.ReactNode; onBack: () => void; voltar?: string; travado?: boolean;
    /** Tela de dentro da Administração: o voltar também aparece no computador */
    dentro?: boolean; children?: React.ReactNode;
}> = ({ titulo, texto, onBack, voltar = 'Voltar ao Início', travado, dentro, children }) => (
    <div className="mk-top">
        <button type="button" className={cn('mk-back', dentro && 'mk-keep')} onClick={onBack} disabled={travado} aria-label={voltar}><ArrowLeft size={26} /></button>
        <div className="mk-ttl"><h1>{titulo}</h1>{texto && <p role="status">{texto}</p>}</div>
        {children}
    </div>
);

export const BotaoTopo: React.FC<{ icon: LucideIcon; nome: string; onClick: () => void; disabled?: boolean; girando?: boolean; soDesk?: boolean; ligado?: boolean }> =
    ({ icon: Icon, nome, onClick, disabled, girando, soDesk, ligado }) => (
        <button type="button" className={cn('mk-ic', soDesk && 'mk-desk', ligado && 'mk-sel')} onClick={onClick} disabled={disabled} aria-label={nome}>
            <Icon size={21} className={cn(girando && 'animate-spin')} /><span>{nome}</span>
        </button>
    );

type CampoProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> & {
    nome: string; icon?: LucideIcon; onChange: (v: string) => void;
    /** Botão dentro do campo, à direita */
    acao?: React.ReactNode;
};
/** Campo com o nome em cima */
export const Campo: React.FC<CampoProps> = ({ nome, icon: Icon, onChange, acao, className, ...resto }) => (
    <label className={cn('mk-field', className)}>
        <span>{nome}</span>
        <span className="mk-in">{Icon && <Icon size={20} />}<input type="text" autoComplete="off" {...resto} onChange={e => onChange(e.target.value)} />{acao}</span>
    </label>
);

export const Busca: React.FC<{ value: string; onChange: (v: string) => void; dica: string; autoFocus?: boolean }> = ({ value, onChange, dica, autoFocus }) => (
    <label className="mk-in mk-filter"><Search size={21} /><span className="mk-sr">{dica}</span>
        <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={dica} autoFocus={autoFocus} autoComplete="off" />
    </label>
);

export type Filtro<T extends string | number> = { id: T; nome: string; n?: number | string; atencao?: boolean };
/** Filtros com o número em cima do nome */
export function Filtros<T extends string | number>({ itens, value, onChange, nome }: { itens: Filtro<T>[]; value: T; onChange: (v: T) => void; nome: string }) {
    return (
        <div className="mk-fil" role="group" aria-label={nome} style={{ gridTemplateColumns: `repeat(${itens.length}, minmax(0, 1fr))` }}>
            {itens.map(f => (
                <button key={f.id} type="button" aria-pressed={value === f.id} onClick={() => onChange(f.id)}
                    className={cn(value === f.id ? 'mk-sel' : f.atencao && 'mk-amb')}>
                    <b>{typeof f.n === 'number' ? nf(f.n) : f.n ?? f.id}</b><small>{f.nome}</small>
                </button>
            ))}
        </div>
    );
}

/** Abas de largura igual */
export function Abas<T extends string>({ itens, value, onChange, nome }: { itens: { id: T; nome: React.ReactNode; icon?: LucideIcon }[]; value: T; onChange: (v: T) => void; nome: string }) {
    return (
        <div className="mk-tabs mk-abas" role="group" aria-label={nome} style={{ gridTemplateColumns: `repeat(${itens.length}, minmax(0, 1fr))` }}>
            {itens.map(({ id, nome: n, icon: Icon }) => (
                <button key={id} type="button" aria-pressed={value === id} className={cn(value === id && 'mk-sel')} onClick={() => onChange(id)}>{Icon && <Icon size={18} />}{n}</button>
            ))}
        </div>
    );
}

/** Botõezinhos que ligam e desligam */
export const Marcas: React.FC<{ itens: { id: string; nome: React.ReactNode; on: boolean }[]; onToggle: (id: string) => void; nome: string; rolar?: boolean; semVisto?: boolean }> =
    ({ itens, onToggle, nome, rolar, semVisto }) => (
        <div className={cn('mk-mcs', rolar && 'mk-rolar')} role="group" aria-label={nome}>
            {itens.map(m => (
                <button key={m.id} type="button" aria-pressed={m.on} className={cn(m.on && 'mk-sel')} onClick={() => onToggle(m.id)}>
                    {m.on && !semVisto && <Check size={16} strokeWidth={3} />}{m.nome}
                </button>
            ))}
        </div>
    );

/** Linha com liga e desliga */
export const Interruptor: React.FC<{ on: boolean; onChange: (v: boolean) => void; nome: string; texto?: string; icon?: LucideIcon; disabled?: boolean; className?: string }> =
    ({ on, onChange, nome, texto, icon: Icon, disabled, className }) => (
        <button type="button" role="switch" aria-checked={on} disabled={disabled} className={cn('mk-lig2', className)} onClick={() => onChange(!on)}>
            {Icon && <Icon size={21} />}<span><b>{nome}</b>{texto && <small>{texto}</small>}</span><i />
        </button>
    );

/** Linha de menu: ícone, nome, explicação e seta */
export const Opcao: React.FC<{ icon: LucideIcon; nome: string; texto?: React.ReactNode; n?: React.ReactNode; apagar?: boolean; disabled?: boolean; onClick: () => void }> =
    ({ icon: Icon, nome, texto, n, apagar, disabled, onClick }) => (
        <li><button type="button" className={cn('mk-opt', apagar && 'mk-optd')} disabled={disabled} onClick={onClick}>
            <span><Icon size={22} /></span><div><b>{nome}</b>{texto && <small>{texto}</small>}</div>
            {n != null && <strong className="mk-optn">{n}</strong>}{!apagar && <ChevronRight size={21} />}
        </button></li>
    );

export const Vazio: React.FC<{ icon: LucideIcon; titulo: string; texto?: string; children?: React.ReactNode }> = ({ icon: Icon, titulo, texto, children }) => (
    <div className="mk-empty mk-vz"><span><Icon size={42} /></span><h2>{titulo}</h2>{texto && <p>{texto}</p>}{children}</div>
);

/** Número com menos e mais, que também aceita digitar */
export const Contador: React.FC<{ nome: string; value: number; min?: number; max: number; onChange: (v: number) => void; texto?: string }> = ({ nome, value, min = 1, max, onChange, texto }) => {
    const [digitado, setDigitado] = React.useState<string | null>(null);
    const muda = (v: number) => { setDigitado(null); onChange(Math.max(min, Math.min(max, v))); };
    return (
        <div className="mk-qty mk-cont" role="group" aria-label={nome}>
            <button type="button" onClick={() => muda(value - 1)} disabled={value <= min} aria-label="Tirar uma"><Minus size={26} /></button>
            <div>
                <input type="number" inputMode="numeric" min={min} max={max} aria-label={nome} value={digitado ?? value}
                    onFocus={e => e.target.select()} onBlur={() => setDigitado(null)}
                    onChange={e => { setDigitado(e.target.value); const v = Math.trunc(Number(e.target.value)); if (v >= min) onChange(Math.min(max, v)); }} />
                {texto && <small>{texto}</small>}
            </div>
            <button type="button" onClick={() => muda(value + 1)} disabled={value >= max} aria-label="Somar uma"><Plus size={26} /></button>
        </div>
    );
};
