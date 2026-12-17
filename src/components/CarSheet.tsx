import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CarFront, Loader2, Search, WifiOff } from 'lucide-react';
import { VEICULOS } from '../data/veiculos';

/**
 * Aba Carros: widget gratuito do Wheel-Size (busca por carro com furação, cubo, ET e aro).
 * O uso grátis exige o link visível para o wheel-size.com logo acima do widget.
 * Sem internet (ou se o Wheel-Size não carregar), mostra a nossa lista básica em src/data/veiculos.ts.
 */
const WS_SCRIPT = 'https://services.wheel-size.com/code/ws-widget.js';
const WS_UUID = 'efecd08501e84e99a76340a5f6af369e';
const WS_CONTAINER = 'ws-widget-efecd0';

declare global {
    interface Window {
        WheelSizeWidgets?: {
            createWidget?: (options: Record<string, unknown>) => unknown;
            create?: (selector: string, options: Record<string, unknown>) => unknown;
        };
    }
}

let scriptPromise: Promise<void> | null = null;
function loadWidgetScript() {
    if (window.WheelSizeWidgets) return Promise.resolve();
    if (!scriptPromise) {
        scriptPromise = new Promise<void>((resolve, reject) => {
            const script = document.createElement('script');
            script.src = WS_SCRIPT;
            script.async = true;
            script.onload = () => window.WheelSizeWidgets ? resolve() : reject(new Error('widget'));
            script.onerror = () => reject(new Error('widget'));
            document.head.appendChild(script);
        }).catch(err => { scriptPromise = null; throw err; });
    }
    return scriptPromise;
}

export const CarSheet: React.FC = () => {
    const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');

    useEffect(() => {
        let cancelled = false;
        const timeout = window.setTimeout(() => { if (!cancelled) setStatus(s => s === 'loading' ? 'failed' : s); }, 15000);
        loadWidgetScript()
            .then(() => {
                if (cancelled) return;
                const box = document.getElementById(WS_CONTAINER);
                if (box) box.innerHTML = '';
                // O código de incorporação usa createWidget; a versão atual do script expõe create(seletor, opções).
                const ws = window.WheelSizeWidgets!;
                const options = { uuid: WS_UUID, type: 'finder-v2', width: '100%' };
                if (ws.createWidget) ws.createWidget(options);
                else if (ws.create) ws.create(`#${WS_CONTAINER}`, options);
                else throw new Error('widget');
                setStatus('ready');
            })
            .catch(() => { if (!cancelled) setStatus('failed'); });
        return () => { cancelled = true; window.clearTimeout(timeout); };
    }, []);

    return (
        <div>
            <div className="flex items-baseline justify-between gap-3 mb-3 px-0.5">
                <h2 className="text-sm font-black text-zinc-800 dark:text-zinc-100 flex items-center gap-1.5">
                    <CarFront className="w-4 h-4 text-mkr-600" /> Medidas por carro
                </h2>
                {/* Atribuição exigida para o uso gratuito do widget */}
                <a
                    href="https://www.wheel-size.com"
                    title="Wheel fitment and tire size guide and knowledge base"
                    target="_blank"
                    rel="noopener"
                    className="text-[12px] font-bold text-zinc-500 dark:text-zinc-400 underline underline-offset-2 shrink-0"
                >
                    Wheel-Size.com
                </a>
            </div>

            {status !== 'failed' && (
                <div className="bg-white rounded-2xl border border-zinc-200/80 dark:border-zinc-800 overflow-hidden p-2 min-h-40 relative">
                    {status === 'loading' && (
                        <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm font-bold text-zinc-400">
                            <Loader2 className="w-4 h-4 animate-spin" /> Carregando busca…
                        </div>
                    )}
                    <div id={WS_CONTAINER} />
                </div>
            )}

            {status === 'failed' && <OfflineList />}
        </div>
    );
};

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

/** Reserva sem internet: só furação, cubo e aro da nossa lista (busca pelo campo do topo). */
const OfflineList: React.FC = () => {
    const [query, setQuery] = useState('');
    const words = useMemo(() => normalize(query).split(/\s+/).filter(Boolean), [query]);
    const list = useMemo(() => VEICULOS.filter(c =>
        words.every(w => normalize(`${c.marca} ${c.modelo} ${c.anos || ''} ${c.furacao}`).includes(w))
    ), [words]);

    return (
        <div>
            <p className="mb-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 px-3 py-2.5 text-[13px] font-semibold text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <WifiOff className="w-4 h-4 mt-0.5 shrink-0" />
                Sem conexão com o Wheel-Size. Mostrando a lista básica guardada no app.
            </p>
            <div className="relative mb-3">
                <Search className="w-4.5 h-4.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
                <input
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Ex: Onix · HB20 · Toro"
                    inputMode="search"
                    className="w-full h-12 pl-11 pr-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:border-mkr-500 outline-none text-base font-semibold placeholder:font-medium placeholder:text-zinc-400"
                />
            </div>
            {list.length === 0 && (
                <div className="mt-8 flex flex-col items-center text-center gap-2 text-zinc-500">
                    <Search className="w-8 h-8 text-zinc-300 dark:text-zinc-700" />
                    <p className="text-sm font-bold">Carro não encontrado na lista básica</p>
                </div>
            )}
            <ul className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
                {list.map(c => (
                    <li key={`${c.marca}${c.modelo}${c.anos}`} className="px-3.5 py-2.5 flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                            <p className="text-[14px] font-black text-zinc-900 dark:text-white leading-tight">{c.marca} {c.modelo}</p>
                            <p className="text-[12px] font-semibold text-zinc-500 dark:text-zinc-400">
                                {[c.anos, c.cubo && `cubo ${c.cubo.toLocaleString('pt-BR')}`, c.aro && `aro ${c.aro}`].filter(Boolean).join(' · ')}
                                {c.conferir && <AlertTriangle className="inline w-3 h-3 ml-1 -mt-0.5 text-amber-600" aria-label="confira" />}
                            </p>
                        </div>
                        <p className="text-[17px] font-black text-zinc-900 dark:text-white tabular-nums shrink-0">{c.furacao.toLowerCase()}</p>
                    </li>
                ))}
            </ul>
        </div>
    );
};
