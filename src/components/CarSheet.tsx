import React, { useMemo } from 'react';
import { AlertTriangle, CarFront, Search } from 'lucide-react';
import { VEICULOS } from '../data/veiculos';

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

const Spec: React.FC<{ label: string; value?: string; big?: boolean }> = ({ label, value, big }) => (
    <div className="rounded-xl bg-zinc-100 dark:bg-zinc-800/80 px-1.5 py-2 text-center min-w-0">
        <p className="text-[11px] font-black uppercase tracking-wide text-zinc-500 dark:text-zinc-400">{label}</p>
        <p className={big
            ? 'mt-0.5 text-[18px] font-black text-zinc-900 dark:text-white tabular-nums leading-tight'
            : 'mt-0.5 text-[16px] font-black text-zinc-900 dark:text-white tabular-nums leading-tight'}>
            {value || <span className="text-zinc-400 dark:text-zinc-600">—</span>}
        </p>
    </div>
);

/** Consulta de furação, cubo, ET e aro original pelo carro. */
export const CarSheet: React.FC<{ query: string }> = ({ query }) => {
    const words = useMemo(() => normalize(query).split(/\s+/).filter(Boolean), [query]);

    const list = useMemo(() => VEICULOS.filter(c => {
        const text = normalize(`${c.marca} ${c.modelo} ${c.anos || ''} ${c.furacao}`);
        return words.every(w => text.includes(w));
    }), [words]);

    return (
        <div>
            <div className="flex items-baseline justify-between gap-3 mb-3 px-0.5">
                <h2 className="text-sm font-black text-zinc-800 dark:text-zinc-100 flex items-center gap-1.5">
                    <CarFront className="w-4 h-4 text-mkr-600" /> Medidas por carro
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
                {list.map(c => (
                    <article key={`${c.marca}${c.modelo}${c.anos}`} className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 p-3.5">
                        <div className="flex items-baseline justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-[11px] font-black uppercase tracking-wide text-zinc-400">{c.marca}</p>
                                <h3 className="text-[16px] font-black text-zinc-900 dark:text-white leading-tight">{c.modelo}</h3>
                            </div>
                            {c.anos && <p className="text-[13px] font-bold text-zinc-500 dark:text-zinc-400 shrink-0 tabular-nums">{c.anos}</p>}
                        </div>
                        <div className="mt-2.5 grid grid-cols-[1.5fr_1fr_1fr_1.1fr] gap-1.5">
                            <Spec label="Furação" value={c.furacao.toLowerCase()} big />
                            <Spec label="Cubo" value={c.cubo ? c.cubo.toLocaleString('pt-BR') : undefined} />
                            <Spec label="ET" value={c.et} />
                            <Spec label="Aro" value={c.aro} />
                        </div>
                        {(c.obs || c.conferir) && (
                            <p className="mt-2 text-[12px] font-semibold text-amber-700 dark:text-amber-400 flex items-start gap-1.5">
                                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                                {[c.obs, c.conferir && 'Confira antes de fechar a venda'].filter(Boolean).join(' · ')}
                            </p>
                        )}
                    </article>
                ))}
            </div>

            <p className="mt-5 text-center text-[11px] font-semibold text-zinc-400 px-4 leading-relaxed">
                Cubo em mm. ET e aro são os originais de fábrica e mudam conforme a versão do carro.
                Os marcados com aviso ainda precisam ser conferidos.
            </p>
        </div>
    );
};
