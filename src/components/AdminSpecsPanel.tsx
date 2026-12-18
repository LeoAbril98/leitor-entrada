import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, CircleDot, Loader2, Search, Weight, X } from 'lucide-react';
import { Toaster } from 'react-hot-toast';
import { getRings, getStockSnapshot, getWheelSpecs, Ring, WheelSpec } from '../lib/supabase';
import { useSession } from '../lib/auth';
import { LoginForm } from './StockProfile';
import { lineLabel, LINE_ORDER, StockWheel } from '../utils/stockSearch';
import { WheelPhoto, wheelsFromSnapshot } from './StockModule';
import { findSpec, HubBadge, SpecEditor } from './WheelSpec';
import { cn } from '../utils';

const PAGE = 40;

/** Um modelo numa furação: é assim que a ficha técnica é guardada. */
interface Group {
    key: string;
    model: string;
    furacao: string;
    line: string;
    aros: string[];
    wheels: StockWheel[];
    units: number;
    /** roda com mais estoque, usada na foto e no editor */
    main: StockWheel;
    cubo: number; carga: number; assento: number; // quantos aros têm cada item
}

type Falta = 'cubo' | 'carga' | 'assento';
type Filtro = 'sem' | Falta | 'completas' | 'todas';
type Ordem = 'modelo' | 'estoque';
const FALTA_LABEL: Record<Falta, string> = { cubo: 'Cubo/anel', carga: 'Carga', assento: 'Assentamento' };
const LINE_LIST = [...LINE_ORDER, 'OUTRAS'];
const byText = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true });
const compareGroup = (a: Group, b: Group) =>
    LINE_LIST.indexOf(a.line) - LINE_LIST.indexOf(b.line)
    || byText(a.model, b.model)
    || byText(a.furacao, b.furacao);

// Linha pela letra do modelo (polidas ficam na linha delas)
const lineOfModel = (model: string) => { const l = model.match(/^([A-Z])\d/)?.[1]; return l && LINE_ORDER.includes(l) ? l : 'OUTRAS'; };
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

/**
 * Admin: preencher a ficha técnica (cubo, anel, carga e assentamento) e ver o que ainda falta.
 * Os vendedores só veem a ficha no Estoque; editar é por aqui.
 */
export const AdminSpecsPanel: React.FC<{ onBack: () => void }> = ({ onBack }) => {
    // Gravar a ficha exige login (supabase/rodas_ficha.sql)
    const session = useSession();
    if (session === undefined) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>;
    if (!session) return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6">
            <Toaster position="top-center" />
            <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-xl">
                <button onClick={onBack} className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-500"><ArrowLeft className="w-4 h-4" /> Voltar</button>
                <h1 className="text-lg font-black mb-1">Fichas técnicas</h1>
                <p className="text-sm text-slate-500 mb-4">Entre com o e-mail e a senha da equipe para preencher as fichas.</p>
                <LoginForm />
            </div>
        </div>
    );
    return <SpecsEditor onBack={onBack} />;
};

const SpecsEditor: React.FC<{ onBack: () => void }> = ({ onBack }) => {
    const [wheels, setWheels] = useState<StockWheel[] | null>(null);
    const [specs, setSpecs] = useState<WheelSpec[]>([]);
    const [rings, setRings] = useState<Ring[]>([]);
    const [error, setError] = useState(false);
    const [onlyStock, setOnlyStock] = useState(true);
    const [filtro, setFiltro] = useState<Filtro>('sem');
    const [ordem, setOrdem] = useState<Ordem>('modelo');
    const [line, setLine] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const deferred = useDeferredValue(query);
    const [limit, setLimit] = useState(PAGE);
    const [open, setOpen] = useState<{ group: Group; wheel: StockWheel } | null>(null);

    const loadSpecs = () => Promise.all([getWheelSpecs(), getRings().catch(() => [] as Ring[])])
        .then(([s, r]) => { setSpecs(s); setRings(r); })
        .catch(() => setError(true));
    useEffect(() => {
        getStockSnapshot().then(snap => setWheels(wheelsFromSnapshot(snap.rows, {}))).catch(() => setError(true));
        void loadSpecs();
    }, []);

    const groups = useMemo(() => {
        const map = new Map<string, StockWheel[]>();
        for (const w of wheels || []) {
            if (w.kind !== 'roda' || !w.furacao || (onlyStock && w.total <= 0)) continue;
            const key = `${w.model}|${w.furacao}`;
            map.set(key, [...(map.get(key) || []), w]);
        }
        return [...map.entries()].map(([key, ws]): Group => {
            const aros = [...new Set(ws.map(w => w.aro))].sort((a, b) => Number(a) - Number(b));
            const byAro = aros.map(a => findSpec(specs, ws.find(w => w.aro === a)!));
            const main = [...ws].sort((a, b) => b.total - a.total)[0];
            return {
                key, model: main.model, furacao: main.furacao, line: lineOfModel(main.model), aros, wheels: ws, main,
                units: ws.reduce((n, w) => n + Math.max(0, w.total), 0),
                cubo: byAro.filter(s => s?.cubo != null || s?.cubo_tipo).length,
                carga: byAro.filter(s => s?.carga_kg != null).length,
                assento: byAro.filter(s => s?.assentamento).length,
            };
        });
    }, [wheels, specs, onlyStock]);

    const falta = (g: Group): Falta[] => (['cubo', 'carga', 'assento'] as const).filter(k => g[k] < g.aros.length);
    const status = (g: Group) => g.cubo === 0 && g.carga === 0 && g.assento === 0 ? 'sem' : falta(g).length ? 'parcial' : 'completa';

    // Números do topo (por linha, quando uma está escolhida)
    const inLine = useMemo(() => groups.filter(g => !line || g.line === line), [groups, line]);
    const totals = useMemo(() => ({
        total: inLine.length,
        completas: inLine.filter(g => status(g) === 'completa').length,
        sem: inLine.filter(g => status(g) === 'sem').length,
        cubo: inLine.filter(g => !falta(g).includes('cubo')).length,
        carga: inLine.filter(g => !falta(g).includes('carga')).length,
        assento: inLine.filter(g => !falta(g).includes('assento')).length,
        unidades: inLine.reduce((n, g) => n + g.units, 0),
        unidadesCubo: inLine.filter(g => !falta(g).includes('cubo')).reduce((n, g) => n + g.units, 0),
    }), [inLine]);

    const lines = useMemo(() => LINE_LIST.map(l => {
        const gs = groups.filter(g => g.line === l);
        return { line: l, total: gs.length, cubo: gs.filter(g => !falta(g).includes('cubo')).length, completas: gs.filter(g => status(g) === 'completa').length };
    }).filter(x => x.total), [groups]);

    const q = deferred.trim().toUpperCase().replace(/\s+/g, ' ');
    const list = useMemo(() => inLine
        .filter(g => {
            if (filtro === 'sem') return status(g) === 'sem';
            if (filtro === 'completas') return status(g) === 'completa';
            if (filtro === 'todas') return true;
            return falta(g).includes(filtro);
        })
        .filter(g => !q || q.split(' ').every(t => `${g.model} ${g.furacao} ${g.aros.join(' ')} ${g.wheels.map(w => w.codigo).join(' ')}`.toUpperCase().includes(t)))
        .sort((a, b) => ordem === 'modelo'
            ? compareGroup(a, b)
            : b.units - a.units || compareGroup(a, b)),
        [inLine, filtro, q, ordem]);

    useEffect(() => { setLimit(PAGE); }, [filtro, line, q, onlyStock, ordem]);

    const filtros: [Filtro, string, number][] = [
        ['sem', 'Sem ficha', totals.sem],
        ['cubo', 'Falta cubo/anel', totals.total - totals.cubo],
        ['carga', 'Falta carga', totals.total - totals.carga],
        ['assento', 'Falta assentamento', totals.total - totals.assento],
        ['completas', 'Completas', totals.completas],
        ['todas', 'Todas', totals.total],
    ];

    return (
        <div className="min-h-screen bg-[#F4F7FE] dark:bg-slate-950 text-slate-800 dark:text-slate-100 pb-12">
            <Toaster position="top-center" />
            <header className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 sticky top-0 z-20 shadow-sm">
                <div className="max-w-4xl mx-auto px-4 pt-3 pb-3 space-y-3">
                    <div className="flex items-center gap-3">
                        <button onClick={onBack} className="p-2 shrink-0 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors" aria-label="Voltar ao painel">
                            <ArrowLeft className="w-5 h-5" />
                        </button>
                        <h1 className="text-lg font-black flex items-center gap-2 min-w-0">
                            <span className="p-1 bg-orange-50 dark:bg-orange-950/60 rounded-lg border border-orange-200/60 dark:border-orange-800/60">
                                <HubBadge furos={5} className="w-6 h-6" />
                            </span>
                            Fichas técnicas
                        </h1>
                        <label className="ml-auto flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                            <input type="checkbox" checked={onlyStock} onChange={e => setOnlyStock(e.target.checked)} className="w-4 h-4 accent-orange-600" />
                            Só com estoque
                        </label>
                    </div>
                    <div className="relative">
                        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        <input
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            placeholder="Buscar: modelo, furação, aro, código…"
                            autoCapitalize="characters" autoCorrect="off" spellCheck={false}
                            className="w-full h-11 pl-10 pr-10 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-transparent focus:border-orange-500 focus:bg-white dark:focus:bg-slate-900 outline-none text-base font-semibold placeholder:font-medium placeholder:text-slate-400"
                        />
                        {query && (
                            <button onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-xl flex items-center justify-center text-slate-400" aria-label="Limpar busca">
                                <X className="w-4 h-4" />
                            </button>
                        )}
                    </div>
                </div>
            </header>

            <main className="max-w-4xl mx-auto px-3 sm:px-4 pt-4 space-y-4">
                {error && (
                    <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300 text-sm">
                        Não foi possível carregar o estoque ou as fichas. Confira a conexão e se o <code className="font-mono">rodas_ficha.sql</code> foi rodado no Supabase.
                    </div>
                )}

                {!wheels && !error && (
                    <div className="py-16 flex flex-col items-center gap-3 text-slate-400">
                        <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
                        <span className="text-sm font-bold">Carregando rodas e fichas…</span>
                    </div>
                )}

                {wheels && (
                    <>
                        {/* Progresso geral */}
                        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-sm">
                            <div className="flex items-center gap-4">
                                <Donut value={pct(totals.completas, totals.total)} />
                                <div className="min-w-0">
                                    <p className="text-[11px] font-black uppercase tracking-[0.12em] text-slate-400">{line ? lineLabel(line) : 'Todas as linhas'}</p>
                                    <p className="text-2xl font-black leading-tight">{totals.completas} <span className="text-slate-400 text-lg">de {totals.total}</span></p>
                                    <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">fichas completas (modelo + furação)</p>
                                    <p className="mt-1 text-xs font-bold text-slate-500 dark:text-slate-400">
                                        {pct(totals.unidadesCubo, totals.unidades)}% das rodas em estoque já mostram o cubo
                                    </p>
                                </div>
                            </div>
                            <div className="mt-4 grid grid-cols-3 gap-2">
                                <Meter icon={<HubBadge furos={4} className="w-5 h-5" />} label="Cubo" done={totals.cubo} total={totals.total} onClick={() => setFiltro('cubo')} />
                                <Meter icon={<Weight className="w-5 h-5 text-orange-600" />} label="Carga" done={totals.carga} total={totals.total} onClick={() => setFiltro('carga')} />
                                <Meter icon={<CircleDot className="w-5 h-5 text-orange-600" />} label="Assento" done={totals.assento} total={totals.total} onClick={() => setFiltro('assento')} />
                            </div>
                        </section>

                        {/* Por linha */}
                        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3 shadow-sm">
                            <div className="flex items-center justify-between px-1 pb-2">
                                <p className="text-[11px] font-black uppercase tracking-[0.12em] text-slate-400">Cubo/anel por linha</p>
                                {line && <button onClick={() => setLine(null)} className="text-xs font-bold text-orange-600">Ver todas</button>}
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                {lines.map(l => (
                                    <button key={l.line} onClick={() => setLine(line === l.line ? null : l.line)}
                                        className={cn('rounded-2xl px-3 py-2 text-left border transition-colors',
                                            line === l.line ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40' : 'border-slate-200/80 dark:border-slate-800 hover:border-slate-300')}>
                                        <div className="flex items-baseline justify-between gap-2">
                                            <span className="text-sm font-black truncate">{lineLabel(l.line)}</span>
                                            <span className={cn('text-xs font-black tabular-nums', l.cubo === l.total ? 'text-emerald-600' : 'text-slate-500')}>{l.cubo}/{l.total}</span>
                                        </div>
                                        <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                            <div className={cn('h-full rounded-full', l.cubo === l.total ? 'bg-emerald-500' : 'bg-orange-500')} style={{ width: `${pct(l.cubo, l.total)}%` }} />
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </section>

                        {/* Filtros */}
                        <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 sm:flex-wrap">
                            {filtros.map(([id, label, n]) => (
                                <button key={id} onClick={() => setFiltro(id)}
                                    className={cn('h-9 px-3 shrink-0 rounded-xl text-xs font-bold border flex items-center gap-1.5',
                                        filtro === id ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300')}>
                                    {label}
                                    <span className={cn('min-w-5 h-5 px-1 rounded-md text-[11px] flex items-center justify-center tabular-nums', filtro === id ? 'bg-white/20 dark:bg-slate-900/10' : 'bg-slate-100 dark:bg-slate-800')}>{n}</span>
                                </button>
                            ))}
                        </div>

                        <div className="flex items-center justify-between gap-2 px-1 -mt-1">
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {ordem === 'modelo'
                                    ? 'Em ordem de linha, modelo e furação.'
                                    : 'Em ordem de quantidade em estoque: o que tem mais roda aparece primeiro.'}
                            </p>
                            <div className="inline-flex shrink-0 p-0.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-bold">
                                <button
                                    onClick={() => setOrdem('modelo')}
                                    className={cn('px-2.5 py-1 rounded-lg transition-colors',
                                        ordem === 'modelo' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900' : 'text-slate-500 dark:text-slate-400')}
                                >
                                    Modelo
                                </button>
                                <button
                                    onClick={() => setOrdem('estoque')}
                                    className={cn('px-2.5 py-1 rounded-lg transition-colors',
                                        ordem === 'estoque' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900' : 'text-slate-500 dark:text-slate-400')}
                                >
                                    Estoque
                                </button>
                            </div>
                        </div>

                        {list.length === 0 && (
                            <div className="py-12 text-center text-sm font-bold text-slate-500">
                                {filtro === 'todas' || filtro === 'completas' ? 'Nada encontrado' : 'Nada faltando por aqui 🎉'}
                            </div>
                        )}

                        <div className="space-y-2">
                            {list.slice(0, limit).map(g => (
                                <GroupRow key={g.key} group={g} specs={specs} falta={falta(g)} status={status(g)} onOpen={w => setOpen({ group: g, wheel: w })} />
                            ))}
                        </div>
                        {list.length > limit && (
                            <button onClick={() => setLimit(l => l + PAGE)} className="w-full h-11 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-600 dark:text-slate-300">
                                Mostrar mais ({list.length - limit})
                            </button>
                        )}
                    </>
                )}
            </main>

            {open && (
                <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center" onClick={() => setOpen(null)}>
                    <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl p-4" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-3">
                            <WheelPhoto wheel={open.wheel} className="w-20 h-20 shrink-0 rounded-2xl" />
                            <div className="min-w-0">
                                <p className="text-lg font-black leading-tight">{open.group.model} · {open.group.furacao}</p>
                                <p className="text-xs font-semibold text-zinc-500 leading-snug line-clamp-2">{open.wheel.descricao}</p>
                                {open.group.aros.length > 1 && (
                                    <div className="mt-1.5 flex gap-1 flex-wrap">
                                        {open.group.aros.map(a => (
                                            <button key={a} onClick={() => setOpen({ ...open, wheel: open.group.wheels.find(w => w.aro === a)! })}
                                                className={cn('h-7 px-2.5 rounded-lg text-xs font-black border', open.wheel.aro === a ? 'bg-zinc-800 text-white border-transparent dark:bg-zinc-200 dark:text-zinc-900' : 'border-zinc-200 dark:border-zinc-700 text-zinc-500')}>
                                                Aro {a}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <button onClick={() => setOpen(null)} className="ml-auto self-start p-2 rounded-xl text-zinc-400" aria-label="Fechar"><X className="w-5 h-5" /></button>
                        </div>
                        <SpecEditor
                            key={open.wheel.codigo}
                            wheel={open.wheel}
                            spec={findSpec(specs, open.wheel)}
                            rings={rings}
                            defaultAll
                            onDone={changed => { setOpen(null); if (changed) void loadSpecs(); }}
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

const Donut: React.FC<{ value: number }> = ({ value }) => {
    const r = 30, c = 2 * Math.PI * r;
    return (
        <div className="relative w-20 h-20 shrink-0">
            <svg viewBox="0 0 72 72" className="w-full h-full -rotate-90">
                <circle cx="36" cy="36" r={r} fill="none" strokeWidth="8" className="stroke-slate-100 dark:stroke-slate-800" />
                <circle cx="36" cy="36" r={r} fill="none" strokeWidth="8" strokeLinecap="round" className="stroke-orange-500 transition-all duration-700"
                    strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-lg font-black tabular-nums">{value}%</span>
        </div>
    );
};

const Meter: React.FC<{ icon: React.ReactNode; label: string; done: number; total: number; onClick: () => void }> = ({ icon, label, done, total, onClick }) => (
    <button onClick={onClick} className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-2.5 text-left hover:ring-2 hover:ring-orange-500/30 transition">
        <div className="flex items-center gap-1.5">{icon}<span className="text-[11px] font-black uppercase tracking-wide text-slate-500 truncate">{label}</span></div>
        <p className="mt-1 text-lg font-black tabular-nums leading-none">{done}<span className="text-xs text-slate-400">/{total}</span></p>
        <div className="mt-1.5 h-1.5 rounded-full bg-slate-200/70 dark:bg-slate-700 overflow-hidden">
            <div className={cn('h-full rounded-full', done === total ? 'bg-emerald-500' : 'bg-orange-500')} style={{ width: `${pct(done, total)}%` }} />
        </div>
        <p className="mt-1 text-[11px] font-bold text-slate-400">{total - done ? `faltam ${total - done}` : 'completo'}</p>
    </button>
);

const GroupRow: React.FC<{ group: Group; specs: WheelSpec[]; falta: Falta[]; status: string; onOpen: (w: StockWheel) => void }> = ({ group: g, specs, falta, status, onOpen }) => {
    const spec = findSpec(specs, g.main);
    const resumo = spec && (spec.cubo_tipo === 'anel'
        ? `Anel ${spec.aneis ?? '?'}`
        : spec.cubo != null ? `Cubo ${spec.cubo.toLocaleString('pt-BR')}` : null);
    return (
        <button onClick={() => onOpen(g.main)} className="w-full text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 flex items-center gap-3 hover:border-orange-400 transition-colors">
            <WheelPhoto wheel={g.main} className="w-14 h-14 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                    <p className="text-[15px] font-black truncate">{g.model} <span className="text-slate-500">{g.furacao}</span></p>
                    {status === 'completa' && <Check className="w-4 h-4 text-emerald-500 shrink-0" />}
                </div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                    Aro {g.aros.join(', ')} · {g.units} {g.units === 1 ? 'roda' : 'rodas'}{resumo ? ` · ${resumo}` : ''}
                </p>
                <div className="mt-1 flex gap-1 flex-wrap">
                    {status === 'sem'
                        ? <span className="h-5 px-1.5 rounded-md bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 text-[10.5px] font-black flex items-center">Sem ficha</span>
                        : falta.map(f => (
                            <span key={f} className="h-5 px-1.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 text-[10.5px] font-black flex items-center">
                                Falta {FALTA_LABEL[f].toLowerCase()}
                            </span>
                        ))}
                </div>
            </div>
            <span className="shrink-0 h-8 px-3 rounded-xl bg-orange-500 text-white text-xs font-black flex items-center">{status === 'sem' ? 'Preencher' : 'Editar'}</span>
        </button>
    );
};
