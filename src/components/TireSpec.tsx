import React, { useState } from 'react';
import { BookOpen, X, ChevronLeft, ChevronRight, Gauge, Fuel, CloudRain, Volume2, Weight, Tag, Timer } from 'lucide-react';
import type { TireSpec } from '../lib/supabase';
import type { StockWheel } from '../utils/stockSearch';

/** Cores da etiqueta europeia de pneus: A verde ... G vermelho. */
const LETTER: Record<string, string> = {
    A: 'bg-green-700', B: 'bg-green-500', C: 'bg-lime-500', D: 'bg-yellow-400 !text-zinc-900',
    E: 'bg-amber-500', F: 'bg-orange-600', G: 'bg-red-600',
};

/** Pneus com foto e página do catálogo em public/pneus (<código>.webp e <código>-catalogo.webp). */
const CATALOGO = new Set([
    'LEAO000002', 'LING000037', 'LING000038', 'NA0000007', 'NA000007',
    'NA000026', 'NA000028', 'NA0001', 'NA0002', 'NA001',
    'NA0010', 'NA0011', 'NA0019', 'NA003', 'NA004',
    'NA006', 'NA008', 'NA009', 'ROADC000157', 'ROADC000158'
]);
const norm = (c: string) => String(c || '').trim().toUpperCase();
/** Fotos da loja (pasta PNEUS/<medida> do iCloud) em public/pneus/<código>/<vista>.webp; a primeira é a principal. */
const FOTOS: Record<string, string[]> = {
    LING000037: ['lado', 'frente', 'desenho', 'medida'],
};
const VISTA: Record<string, string> = { lado: 'Lado', frente: 'Frente', desenho: 'Desenho', medida: 'Medida' };
export const tireOwnPhotos = (codigo: string) =>
    (FOTOS[norm(codigo)] || []).map(v => ({ url: `/pneus/${norm(codigo)}/${v}.webp`, label: VISTA[v] || v }));
export const tireCatalogPhoto = (codigo: string) =>
    tireOwnPhotos(codigo)[0]?.url ?? (CATALOGO.has(norm(codigo)) ? `/pneus/${norm(codigo)}.webp` : null);
export const tireCatalogCard = (codigo: string) => CATALOGO.has(norm(codigo)) ? `/pneus/${norm(codigo)}-catalogo.webp` : null;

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
    const [open, setOpen] = useState<number | null>(null);
    const cardUrl = tireCatalogCard(w.codigo);
    const own = tireOwnPhotos(w.codigo);
    const views = [...own, ...(cardUrl ? [{ url: cardUrl, label: 'Catálogo' }] : [])];
    if (w.kind !== 'pneu' || (!spec && !views.length)) return null;
    const go = (d: number) => setOpen(i => i === null ? i : (i + d + views.length) % views.length);
    return (
        <section className="mt-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800 p-2 space-y-1.5">
            {spec && <>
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
            </>}
            {own.length > 0 && (
                <div data-share-hide className="grid grid-cols-4 gap-1.5">
                    {own.map((v, i) => (
                        <button key={v.url} type="button" onClick={() => setOpen(i)}
                            className="rounded-xl overflow-hidden bg-white border border-zinc-200/80 dark:border-zinc-700/70 active:scale-95 transition">
                            <img src={v.url} alt={v.label} loading="lazy" className="w-full aspect-square object-cover" />
                            <span className="block text-[9px] font-black uppercase tracking-wide text-zinc-500 py-0.5">{v.label}</span>
                        </button>
                    ))}
                </div>
            )}
            {cardUrl && (
                <button type="button" data-share-hide onClick={() => setOpen(views.length - 1)}
                    className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-700/70 py-2 text-[12px] font-black text-mkr-600 dark:text-red-400 active:scale-[0.98] transition">
                    <BookOpen className="w-4 h-4" /> Ver no catálogo
                </button>
            )}
            {open !== null && views[open] && (
                <div className="fixed inset-0 z-[120] bg-black/85 flex flex-col items-center justify-center p-4 gap-3" onClick={e => { e.stopPropagation(); setOpen(null); }}>
                    <button type="button" aria-label="Fechar" className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"><X className="w-5 h-5" /></button>
                    <img src={views[open].url} alt={`${views[open].label} ${w.descricao}`} className="max-w-full max-h-[80vh] rounded-2xl shadow-2xl bg-white" onClick={e => e.stopPropagation()} />
                    {views.length > 1 && (
                        <div className="flex items-center gap-3 text-white" onClick={e => e.stopPropagation()}>
                            <button type="button" aria-label="Anterior" onClick={() => go(-1)} className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center"><ChevronLeft className="w-5 h-5" /></button>
                            <span className="text-sm font-black min-w-24 text-center">{views[open].label} · {open + 1}/{views.length}</span>
                            <button type="button" aria-label="Próxima" onClick={() => go(1)} className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center"><ChevronRight className="w-5 h-5" /></button>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
};
