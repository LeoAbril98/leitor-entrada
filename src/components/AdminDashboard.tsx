import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ChevronRight, CircleDollarSign, Clock, Disc3, LayoutGrid, LogOut, RefreshCw, Settings2, Table2, TriangleAlert, Truck,
    type LucideIcon,
} from 'lucide-react';
import {
    getLoads, getPendencySummary, getRecentOrders, getStockSummary,
    type LoadSummary, type PendencySummary, type RecentOrder, type StockSummary,
} from '../lib/adminSummary';
import { FlagPR, FlagSC, FlagSP } from './StateFlags';
import { cn } from '../utils';

type AdminModule = 'pendencies' | 'complete' | 'settings' | 'romaneio' | 'prices' | 'specs' | 'price-table';

interface AdminDashboardProps {
    onSelectModule: (module: AdminModule) => void;
    onLogout: () => void;
}

const MODULES: { id: AdminModule; title: string; text: string; icon: LucideIcon }[] = [
    { id: 'romaneio', title: 'Romaneios de carga', text: 'Importar Excel e criar as conferências', icon: Truck },
    { id: 'complete', title: 'Pendência completo', text: 'Saldos das fábricas, vínculos e pedidos', icon: LayoutGrid },
    { id: 'prices', title: 'Preços', text: 'Preço das rodas e pneus do Estoque', icon: CircleDollarSign },
    { id: 'price-table', title: 'Tabela de preços', text: 'Linhas, valores e reajuste da aba Preços', icon: Table2 },
    { id: 'specs', title: 'Fichas técnicas', text: 'Cubo, anel, carga e assentamento', icon: Disc3 },
    { id: 'settings', title: 'Configurações', text: 'Fotos, etiquetas e mídias do catálogo', icon: Settings2 },
];

const FLAGS = { PR: FlagPR, SC: FlagSC, SP: FlagSP };
const BRANCH_NAMES = { PR: 'Paraná', SC: 'Santa Catarina', SP: 'São Paulo' };
const DAY = 24 * 60 * 60 * 1000;
const EMPTY_PREVIEW = 6, EMPTY_STEP = 30;

const num = (n: number) => n.toLocaleString('pt-BR');
const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;
const shortDate = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** undefined = carregando, null = falhou */
type Loadable<T> = T | null | undefined;

const Card = ({ title, aside, className, children }: { title: string; aside?: React.ReactNode; className?: string; children: React.ReactNode }) => (
    <section className={cn('min-w-0 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900', className)}>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{title}</h2>
            {aside && <div className="text-xs text-slate-500 dark:text-slate-400">{aside}</div>}
        </div>
        {children}
    </section>
);

const Skeleton = ({ rows = 3 }: { rows?: number }) => (
    <div className="space-y-3" role="status" aria-label="Carregando">
        {Array.from({ length: rows }, (_, i) => <div key={i} className="shimmer h-10 rounded-lg" />)}
    </div>
);

const Failed = () => (
    <p className="flex items-center gap-2 py-3 text-sm text-slate-600 dark:text-slate-300">
        <TriangleAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" /> Não foi possível carregar. Toque em Atualizar.
    </p>
);

function Stat({ label, value, note }: { label: string; value: Loadable<number>; note?: string }) {
    return (
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm text-slate-600 dark:text-slate-300">{label}</p>
            {value === undefined
                ? <div className="shimmer mt-2 h-8 w-24 rounded-md" />
                : <p className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl dark:text-white">{value === null ? '—' : num(value)}</p>}
            <p className="mt-1 min-h-4 text-xs text-slate-500 dark:text-slate-400">{value === null ? 'Indisponível agora' : note}</p>
        </div>
    );
}

/** Barra de comparação: uma cor só, valor sempre escrito ao lado. */
const Bar = ({ value, max }: { value: number; max: number }) => (
    <div className="h-2.5 overflow-hidden rounded-r bg-slate-100 dark:bg-slate-800" aria-hidden="true">
        <div className="h-full rounded-r bg-mkr-600 transition-[width] duration-500 motion-reduce:transition-none dark:bg-mkr-500"
            style={{ width: `${max > 0 ? value / max * 100 : 0}%`, minWidth: value > 0 ? 3 : 0 }} />
    </div>
);

const LinkButton = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
    <button onClick={onClick} className="-my-2 inline-flex items-center gap-0.5 py-2 text-sm font-semibold text-mkr-700 hover:underline dark:text-mkr-300">
        {children}<ChevronRight className="h-4 w-4" />
    </button>
);

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onSelectModule, onLogout }) => {
    const [stock, setStock] = useState<Loadable<StockSummary>>();
    const [pend, setPend] = useState<Loadable<PendencySummary>>();
    const [orders, setOrders] = useState<Loadable<RecentOrder[]>>();
    const [loads, setLoads] = useState<Loadable<LoadSummary[]>>();
    const [busy, setBusy] = useState(false);
    const [emptyLimit, setEmptyLimit] = useState(EMPTY_PREVIEW);
    const alive = useRef(true);

    const refresh = useCallback(async () => {
        setBusy(true);
        // Cada bloco aparece assim que chega; se um falhar, os outros continuam
        const run = <T,>(load: Promise<T>, set: (value: T | null) => void) => load
            .then(value => { if (alive.current) set(value); })
            .catch(error => { console.warn('Painel admin:', error); if (alive.current) set(null); });
        await Promise.all([
            run(getStockSummary(), setStock), run(getPendencySummary(), setPend),
            run(getRecentOrders(), setOrders), run(getLoads(), setLoads),
        ]);
        if (alive.current) setBusy(false);
    }, []);
    useEffect(() => {
        alive.current = true;
        void refresh();
        return () => { alive.current = false; };
    }, [refresh]);

    // Zeradas em linha, as com mais peças em pendência primeiro
    const empty = useMemo(() => {
        if (!stock) return [];
        return stock.zeradas.filter(w => !w.foraDeLinha)
            .map(w => ({ ...w, pend: pend?.byCode.get(w.codigo) || 0 }))
            .sort((a, b) => b.pend - a.pend || a.descricao.localeCompare(b.descricao, 'pt-BR', { numeric: true }));
    }, [stock, pend]);
    const emptyPending = empty.filter(w => w.pend > 0).length;
    const discontinued = stock ? stock.zeradas.length - empty.length : 0;

    // Sem uma das filiais não dá para afirmar que a roda está zerada
    const stockTotal = stock && (stock.complete ? stock.branches.reduce((n, b) => n + b.rodas, 0) : null);
    const emptyTotal = stock && (stock.complete ? empty.length : null);
    const openLoads = loads && loads.filter(l => !l.concluido);
    const maxStock = Math.max(0, ...(stock?.branches || []).map(b => b.rodas));
    const maxPend = Math.max(0, ...(pend?.byFactory || []).map(f => f.pecas));

    return (
        <div className="min-h-screen bg-slate-50 p-4 pb-12 md:p-8 dark:bg-slate-950">
            <div className="mx-auto max-w-6xl">
                <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-2xl font-bold text-slate-900 md:text-3xl dark:text-white">Painel administrativo</h1>
                    <div className="flex gap-2">
                        <button onClick={() => void refresh()} disabled={busy}
                            className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                            <RefreshCw className={cn('h-4 w-4', busy && 'animate-spin')} /> Atualizar
                        </button>
                        <button onClick={onLogout}
                            className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                            <LogOut className="h-4 w-4" /> Sair
                        </button>
                    </div>
                </header>

                <div className="mb-4 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
                    <Stat label="Rodas livres" value={stockTotal} note={stock ? `em ${num(stock.modelos)} códigos do catálogo` : undefined} />
                    <Stat label="Rodas zeradas" value={emptyTotal} note={discontinued ? `+ ${num(discontinued)} fora de linha` : 'nas três filiais'} />
                    <Stat label="Peças em pendência" value={pend && pend.total} note={pend ? `em ${plural(pend.itens, 'código', 'códigos')}` : undefined} />
                    <Stat label="Romaneios em aberto" value={openLoads && openLoads.length}
                        note={openLoads ? `${num(openLoads.reduce((n, l) => n + Math.max(0, l.pecas - l.conferido), 0))} peças a conferir` : undefined} />
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <Card title="Estoque por filial" aside="Rodas livres, sem as reservadas">
                        {stock === undefined ? <Skeleton /> : stock === null ? <Failed /> : (
                            <ul className="space-y-5">
                                {stock.branches.map(b => {
                                    const Flag = FLAGS[b.uf];
                                    const old = !!b.updatedAt && Date.now() - Date.parse(b.updatedAt) > DAY;
                                    return (
                                        <li key={b.uf}>
                                            <div className="mb-1.5 flex items-center gap-2 text-sm">
                                                <Flag />
                                                <span className="font-semibold text-slate-800 dark:text-slate-100">{BRANCH_NAMES[b.uf]}</span>
                                                <span className="ml-auto font-bold tabular-nums text-slate-900 dark:text-white">{b.updatedAt ? num(b.rodas) : 'Indisponível'}</span>
                                            </div>
                                            {b.updatedAt && <>
                                                <Bar value={b.rodas} max={maxStock} />
                                                <div className="mt-1.5 flex flex-wrap justify-between gap-x-4 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                                                    <span>{num(b.reservadas)} reservadas, {num(b.defeito)} com defeito, {plural(b.pneus, 'pneu', 'pneus')}</span>
                                                    <span className={cn('inline-flex items-center gap-1', old && 'font-semibold text-amber-700 dark:text-amber-400')}>
                                                        {old ? <TriangleAlert className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                                                        {shortDate(b.updatedAt)}{old && ', mais de 24h'}
                                                    </span>
                                                </div>
                                            </>}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </Card>

                    <Card title="Pendência por fábrica" aside={pend?.updatedAt ? `Planilha de ${shortDate(pend.updatedAt)}` : undefined}>
                        {pend === undefined ? <Skeleton rows={4} /> : pend === null ? <Failed /> : <>
                            <ul className="space-y-4">
                                {pend.byFactory.map(f => (
                                    <li key={f.key}>
                                        <div className="mb-1.5 flex justify-between text-sm">
                                            <span className="font-semibold text-slate-800 dark:text-slate-100">{f.key}</span>
                                            <span className="font-bold tabular-nums text-slate-900 dark:text-white">{num(f.pecas)}</span>
                                        </div>
                                        <Bar value={f.pecas} max={maxPend} />
                                    </li>
                                ))}
                            </ul>
                            <div className="mt-5"><LinkButton onClick={() => onSelectModule('complete')}>Abrir pendência completo</LinkButton></div>
                        </>}
                    </Card>

                    <Card title="Zeradas para repor" className="lg:col-span-2"
                        aside={stock?.complete && pend ? `${num(emptyPending)} de ${num(empty.length)} têm pendência` : undefined}>
                        {stock === undefined || pend === undefined ? <Skeleton rows={6} /> : !stock?.complete ? <Failed /> : !empty.length
                            ? <p className="py-3 text-sm text-slate-600 dark:text-slate-300">Nenhuma roda em linha está zerada.</p> : <>
                                <table className="w-full table-fixed text-left text-sm">
                                    <thead className="text-xs text-slate-500 dark:text-slate-400">
                                        <tr className="border-b border-slate-200 dark:border-slate-700">
                                            <th className="pb-2 font-medium">Roda</th>
                                            <th className="hidden w-52 pb-2 font-medium sm:table-cell">Código</th>
                                            <th className="w-24 pb-2 text-right font-medium">Pendência</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {empty.slice(0, emptyLimit).map(w => (
                                            <tr key={w.codigo} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                                                <td className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-100">
                                                    <span className="break-words">{w.descricao}</span>
                                                    <span className="block font-mono text-xs font-normal text-slate-500 sm:hidden dark:text-slate-400">{w.codigo}</span>
                                                </td>
                                                <td className="hidden py-2.5 font-mono text-xs text-slate-600 sm:table-cell dark:text-slate-300">{w.codigo}</td>
                                                <td className="py-2.5 text-right font-bold tabular-nums text-slate-900 dark:text-white">{!pend ? '—' : num(w.pend)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                {empty.length > emptyLimit && (
                                    <button onClick={() => setEmptyLimit(n => n + EMPTY_STEP)}
                                        className="mt-3 h-11 w-full rounded-xl bg-slate-100 text-sm font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                                        Mostrar mais ({num(empty.length - emptyLimit)} restantes)
                                    </button>
                                )}
                            </>}
                    </Card>

                    <Card title="Últimos pedidos de rodas">
                        {orders === undefined ? <Skeleton /> : orders === null ? <Failed /> : !orders.length
                            ? <p className="py-3 text-sm text-slate-600 dark:text-slate-300">Nenhum pedido enviado ainda.</p> : (
                                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {orders.map(o => (
                                        <li key={o.id} className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0">
                                            <div className="min-w-0">
                                                <p className="truncate font-semibold text-slate-800 dark:text-slate-100">Pedido {o.origem}, {o.carga}</p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">{shortDate(o.data)}</p>
                                            </div>
                                            <div className="shrink-0 text-right">
                                                <p className="font-bold tabular-nums text-slate-900 dark:text-white">{plural(o.pecas, 'peça', 'peças')}</p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">{plural(o.modelos, 'código', 'códigos')}</p>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                    </Card>

                    <Card title="Romaneios em aberto">
                        {openLoads === undefined ? <Skeleton /> : openLoads === null ? <Failed /> : <>
                            {!openLoads.length && <p className="py-3 text-sm text-slate-600 dark:text-slate-300">Tudo conferido.</p>}
                            <ul className="space-y-4">
                                {openLoads.slice(0, 5).map(l => (
                                    <li key={l.id}>
                                        <div className="mb-1.5 flex justify-between gap-3 text-sm">
                                            <span className="min-w-0 truncate font-semibold text-slate-800 dark:text-slate-100">{l.numero}</span>
                                            <span className="shrink-0 tabular-nums text-slate-600 dark:text-slate-300">{num(l.conferido)} de {num(l.pecas)} peças</span>
                                        </div>
                                        <Bar value={l.percent} max={100} />
                                        <p className="mt-1.5 truncate text-xs text-slate-500 dark:text-slate-400">{l.titulo}</p>
                                    </li>
                                ))}
                            </ul>
                            <div className="mt-5"><LinkButton onClick={() => onSelectModule('romaneio')}>Abrir romaneios</LinkButton></div>
                        </>}
                    </Card>
                </div>

                <h2 className="mb-3 mt-8 text-base font-bold text-slate-900 dark:text-slate-100">Áreas do painel</h2>
                <nav aria-label="Áreas do painel" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {MODULES.map(({ id, title, text, icon: Icon }) => (
                        <button key={id} onClick={() => onSelectModule(id)}
                            className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-mkr-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-mkr-500">
                            <Icon className="h-6 w-6 shrink-0 text-mkr-600 dark:text-mkr-400" />
                            <span className="min-w-0 flex-1">
                                <span className="block font-semibold text-slate-900 dark:text-slate-100">{title}</span>
                                <span className="block text-xs text-slate-500 dark:text-slate-400">{text}</span>
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                        </button>
                    ))}
                </nav>
            </div>
        </div>
    );
};
