import React from 'react';
import { Gauge, Fuel, CloudRain, Volume2, Weight, Tag, Timer } from 'lucide-react';
import type { TireSpec } from '../lib/supabase';
import type { StockWheel } from '../utils/stockSearch';

/** Cores da etiqueta europeia de pneus: A verde ... G vermelho. */
const LETTER: Record<string, string> = {
    A: 'bg-green-700', B: 'bg-green-500', C: 'bg-lime-500', D: 'bg-yellow-400 !text-zinc-900',
    E: 'bg-amber-500', F: 'bg-orange-600', G: 'bg-red-600',
};

export function findTireSpec(specs: TireSpec[], w: StockWheel): TireSpec | null {
    const code = String(w.codigo || '').trim().toUpperCase();
    return specs.find(s => String(s.codigo).trim().toUpperCase() === code) || null;
}

const card = 'rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-700/70 px-1.5 pt-2.5 pb-2 flex flex-col items-center text-center min-w-0';
const label = 'mt-auto pt-1 text-[9px] font-black uppercase tracking-[0.02em] text-zinc-400 leading-tight';
const ico = 'w-8 h-8 shrink-0 text-mkr-600 dark:text-red-400';
const value = 'mt-1.5 text-[15px] font-black text-zinc-900 dark:text-white leading-none whitespace-nowrap';
const unit = 'text-[11px] font-bold text-zinc-500 ml-0.5';

const Letter: React.FC<{ v: string | null }> = ({ v }) => v
    ? <span className={`mt-1.5 inline-flex w-7 h-6 items-center justify-center rounded-md text-[15px] font-black text-white ${LETTER[v] || 'bg-zinc-500'}`}>{v}</span>
    : <p className={value}>—</p>;

/** Ficha do pneu, no mesmo desenho da ficha das rodas. */
export const TirePanel: React.FC<{ wheel: StockWheel; spec: TireSpec | null }> = ({ wheel: w, spec }) => {
    if (w.kind !== 'pneu' || !spec) return null;
    return (
        <section className="mt-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800 p-2 space-y-1.5">
            {(spec.modelo || spec.obs) && (
                <p className="px-1 flex items-center gap-1.5 text-[12px] font-bold text-zinc-600 dark:text-zinc-300 leading-snug">
                    <Tag className="w-3.5 h-3.5 shrink-0 text-mkr-600 dark:text-red-400" />
                    {[spec.modelo, spec.obs].filter(Boolean).join(' · ')}
                </p>
            )}
            <div className="grid grid-cols-3 gap-1.5">
                <div className={card}>
                    <Gauge className={ico} strokeWidth={1.75} />
                    <p className={value}>{spec.indice || '—'}</p>
                    <p className={label}>Índice carga / vel.</p>
                </div>
                <div className={card}>
                    <Weight className={ico} strokeWidth={1.75} />
                    <p className={value}>{spec.carga ? <>{spec.carga}<span className={unit}>kg</span></> : '—'}</p>
                    <p className={label}>Carga máx.</p>
                </div>
                <div className={card}>
                    <Timer className={ico} strokeWidth={1.75} />
                    <p className={value}>{spec.velocidade_kmh ? <>{spec.velocidade_kmh}<span className={unit}>km/h</span></> : '—'}</p>
                    <p className={label}>Velocidade máx.</p>
                </div>
                {(spec.eficiencia || spec.aderencia || spec.ruido_db) && <>
                    <div className={card}>
                        <Fuel className={ico} strokeWidth={1.75} />
                        <Letter v={spec.eficiencia} />
                        <p className={label}>Eficiência</p>
                    </div>
                    <div className={card}>
                        <CloudRain className={ico} strokeWidth={1.75} />
                        <Letter v={spec.aderencia} />
                        <p className={label}>Aderência no molhado</p>
                    </div>
                    <div className={card}>
                        <Volume2 className={ico} strokeWidth={1.75} />
                        <p className={value}>{spec.ruido_db ? <>{spec.ruido_db}<span className={unit}>dB</span></> : '—'}</p>
                        <p className={label}>Ruído externo</p>
                    </div>
                </>}
            </div>
        </section>
    );
};
