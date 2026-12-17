import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { TABELA_PRECOS, TABELA_PRECOS_TITULO } from '../data/tabelaPrecos';
import { cn } from '../utils';

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

/**
 * Cola rápida: a tabela de preços (valor do jogo) uma linha por item, separada por linha de produto.
 * A busca do topo filtra: "M30", "aro 18", "17 tala 7", "polida"…
 */
export const PriceSheet: React.FC<{ query: string }> = ({ query }) => {
    const [linha, setLinha] = useState<string | null>(null);

    const words = useMemo(() => normalize(query).replace(/["”]/g, '').split(/\s+/).filter(Boolean), [query]);

    const sections = useMemo(() => TABELA_PRECOS
        .filter(s => !linha || s.linha === linha)
        .map(s => ({
            ...s,
            itens: s.itens.filter(i => {
                const text = ` ${normalize(`${s.linha} ${i.desc} ${i.obs || ''}`)} `;
                // Número sozinho bate como palavra inteira ("17" não acha "M17"... só se digitar M17)
                return words.every(w => /^\d+$/.test(w) ? new RegExp(`[\\sX/]${w}(?=[\\s,X/])`).test(text) : text.includes(w));
            }),
        }))
        .filter(s => s.itens.length), [words, linha]);

    const total = sections.reduce((n, s) => n + s.itens.length, 0);

    return (
        <div>
            <div className="flex items-baseline justify-between gap-3 mb-2 px-0.5">
                <h2 className="text-sm font-black text-slate-800 dark:text-slate-100">{TABELA_PRECOS_TITULO}</h2>
                <span className="text-[11px] font-bold text-slate-400 shrink-0">Valor do jogo</span>
            </div>

            {/* Atalho para cada linha */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-3 px-3 sm:-mx-4 sm:px-4 pb-3">
                {[null, ...TABELA_PRECOS.map(s => s.linha)].map(l => (
                    <button
                        key={l ?? 'todas'}
                        onClick={() => { setLinha(l); window.scrollTo({ top: 0 }); }}
                        className={cn(
                            'h-8 px-3 rounded-full text-xs font-bold border shrink-0 transition-colors',
                            linha === l
                                ? 'bg-[#C62828] border-[#C62828] text-white shadow-sm shadow-red-900/20'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        )}
                    >
                        {l ?? 'Todas'}
                    </button>
                ))}
            </div>

            {total === 0 && (
                <div className="mt-12 flex flex-col items-center text-center gap-2 text-slate-500 px-6">
                    <Search className="w-10 h-10 text-slate-300 dark:text-slate-700" />
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Nenhum preço encontrado</p>
                    <p className="text-xs">Tente outra busca{linha && ' ou toque em Todas'}.</p>
                </div>
            )}

            <div className="space-y-3">
                {sections.map(s => (
                    <section key={s.linha} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                        <h3 className="px-3.5 py-2 text-[11px] font-black uppercase tracking-[0.12em] text-white bg-gradient-to-r from-[#2B2B2B] to-[#4A4A4A] flex items-center gap-2">
                            <span className="w-1 h-3.5 rounded-sm bg-[#C62828]" />
                            {s.linha}
                        </h3>
                        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                            {s.itens.map(i => (
                                <li key={i.desc} className="flex items-center gap-3 px-3.5 py-2">
                                    <p className="flex-1 min-w-0 text-[13px] font-bold text-slate-800 dark:text-slate-100 leading-snug">
                                        {i.desc}
                                        {i.obs && <span className="ml-1.5 text-[11px] font-black italic text-slate-400">{i.obs.toUpperCase()}</span>}
                                    </p>
                                    <div className="text-right shrink-0">
                                        <p className="text-[14px] font-black text-slate-900 dark:text-white tabular-nums leading-tight">{brl(i.valor)}</p>
                                        {i.unitario && <p className="text-[10px] font-black text-[#C62828] dark:text-red-400 uppercase">unitário</p>}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </section>
                ))}
            </div>
        </div>
    );
};
