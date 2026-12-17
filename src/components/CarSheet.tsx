import React, { useMemo } from 'react';
import { AlertTriangle, CarFront, ChevronRight, Search } from 'lucide-react';
import { VEICULOS } from '../data/veiculos';
import { splitFuracao, StockWheel } from '../utils/stockSearch';

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const furacaoKey = (furacao: string) => splitFuracao(furacao.toUpperCase())[0] || furacao.toUpperCase();

/**
 * Consulta de furação e cubo pelo carro. O botão leva às rodas do estoque com aquela furação.
 */
export const CarSheet: React.FC<{
    query: string;
    wheels: StockWheel[] | null;
    onFuracao: (key: string) => void;
}> = ({ query, wheels, onFuracao }) => {
    const words = useMemo(() => normalize(query).split(/\s+/).filter(Boolean), [query]);

    const list = useMemo(() => VEICULOS.filter(c => {
        const text = normalize(`${c.marca} ${c.modelo} ${c.anos || ''} ${c.furacao}`);
        return words.every(w => text.includes(w));
    }), [words]);

    // Rodas com saldo por furação, para mostrar no botão
    const inStock = useMemo(() => {
        const counts = new Map<string, number>();
        for (const w of wheels || []) {
            if (w.kind !== 'roda' || w.total <= 0) continue;
            for (const k of w.furacaoKeys) counts.set(k, (counts.get(k) || 0) + 1);
        }
        return counts;
    }, [wheels]);

    return (
        <div>
            <div className="flex items-baseline justify-between gap-3 mb-3 px-0.5">
                <h2 className="text-sm font-black text-zinc-800 dark:text-zinc-100 flex items-center gap-1.5">
                    <CarFront className="w-4 h-4 text-mkr-600" /> Furação e cubo por carro
                </h2>
                <span className="text-[11px] font-bold text-zinc-400 shrink-0">{list.length} {list.length === 1 ? 'carro' : 'carros'}</span>
            </div>

            {list.length === 0 && (
                <div className="mt-12 flex flex-col items-center text-center gap-2 text-zinc-500 px-6">
                    <Search className="w-10 h-10 text-zinc-300 dark:text-zinc-700" />
                    <p className="text-sm font-bold text-zinc-700 dark:text-zinc-200">Carro não encontrado na lista</p>
                    <p className="text-xs">Tente só o modelo (ex.: "Onix") ou consulte no Wheel-Size.</p>
                </div>
            )}

            <div className="grid gap-2.5 md:grid-cols-2">
                {list.map(c => {
                    const key = furacaoKey(c.furacao);
                    const n = inStock.get(key) || 0;
                    return (
                        <article key={`${c.marca}${c.modelo}${c.anos}`} className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 p-3.5">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-[11px] font-black uppercase tracking-wide text-zinc-400">{c.marca}</p>
                                    <h3 className="text-[16px] font-black text-zinc-900 dark:text-white leading-tight">{c.modelo}</h3>
                                    {c.anos && <p className="text-[13px] font-semibold text-zinc-500 dark:text-zinc-400">{c.anos}</p>}
                                </div>
                                <div className="text-right shrink-0">
                                    <p className="text-[20px] font-black text-zinc-900 dark:text-white leading-none tabular-nums">{c.furacao.toLowerCase()}</p>
                                    <p className="mt-1 text-[13px] font-bold text-zinc-500 dark:text-zinc-400 tabular-nums">
                                        Cubo {c.cubo ? `${c.cubo.toLocaleString('pt-BR')} mm` : '—'}
                                    </p>
                                </div>
                            </div>
                            {(c.obs || c.conferir) && (
                                <p className="mt-2 text-[12px] font-semibold text-amber-700 dark:text-amber-400 flex items-start gap-1.5">
                                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                                    {[c.obs, c.conferir && 'Confira antes de fechar a venda'].filter(Boolean).join(' · ')}
                                </p>
                            )}
                            <button
                                onClick={() => onFuracao(key)}
                                disabled={!wheels}
                                className="mt-3 w-full h-11 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-[14px] font-black text-zinc-800 dark:text-zinc-100 flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform disabled:opacity-50"
                            >
                                {n > 0 ? `Ver ${n} ${n === 1 ? 'roda' : 'rodas'} ${key.toLowerCase()} no estoque` : `Ver rodas ${key.toLowerCase()}`}
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </article>
                    );
                })}
            </div>

            <p className="mt-5 text-center text-[11px] font-semibold text-zinc-400 px-4">
                Lista dos carros mais comuns. Os marcados com aviso ainda precisam ser conferidos.
            </p>
        </div>
    );
};
