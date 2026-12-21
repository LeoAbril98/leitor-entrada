import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Check, CircleDollarSign, FileUp, Loader2, RotateCcw, Search, X } from 'lucide-react';
import toast, { Toaster } from 'react-hot-toast';
import { getItemPrices, getPdfPrices, getStockSnapshot, ItemPrice, saveItemPrice, saveItemPricesBulk } from '../lib/supabase';
import { useSession } from '../lib/auth';
import { LoginForm } from './StockProfile';
import { matchesStockQuery, parseStockQuery, StockKind, StockWheel } from '../utils/stockSearch';
import { WheelPhoto, wheelsFromSnapshot } from './StockModule';
import { cn } from '../utils';

const PAGE = 60;
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// "1.019,75", "1019.75" ou "1019" viram número; vazio ou inválido vira null.
function parseMoney(text: string): number | null {
    const clean = text.replace(/[^\d.,]/g, '');
    if (!clean) return null;
    // Com vírgula, ou com ponto de milhar ("1.900", "12.350"), o ponto é milhar
    const normalized = clean.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(clean) ? clean.replace(/\./g, '').replace(',', '.') : clean;
    const value = Number(normalized);
    return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;
}

type View = 'sem' | 'todas';

/** Lê o relatório RGM568 exportado em CSV (separador ";", texto Latin-1): Produto, Preco, PrecoJogo. */
function parsePriceCsv(text: string) {
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    const header = (lines[0] || '').split(';').map(h => h.trim().toLowerCase());
    const [iCode, iUnit, iJogo] = ['produto', 'preco', 'precojogo'].map(n => header.indexOf(n));
    // O relatório de pneus (RGM568) traz só o PrecoJogo: aí a unidade é o jogo / 4
    if (iCode < 0 || (iUnit < 0 && iJogo < 0)) return null;
    return lines.slice(1).flatMap(line => {
        const cells = line.split(';');
        const codigo = cells[iCode]?.trim().toUpperCase();
        const jogo = iJogo >= 0 ? parseMoney(cells[iJogo] || '') : null;
        const unit = iUnit >= 0 ? parseMoney(cells[iUnit] || '') : jogo === null ? null : Math.round(jogo * 25) / 100;
        if (!codigo || unit === null) return [];
        return [{ codigo, unit, jogo: jogo ?? Math.round(unit * 400) / 100 }];
    });
}

/**
 * Admin: colocar preço nas rodas e pneus que ficaram sem preço do PDF,
 * ou corrigir um preço. O preço manual vale por cima do PDF no Estoque.
 */
export const AdminPricesPanel: React.FC<{ onBack: () => void }> = ({ onBack }) => {
    // Preços só com login (supabase/precos_protegidos.sql)
    const session = useSession();
    if (session === undefined) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>;
    if (!session) return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6">
            <Toaster position="top-center" />
            <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-xl">
                <button onClick={onBack} className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-500"><ArrowLeft className="w-4 h-4" /> Voltar</button>
                <h1 className="text-lg font-black mb-1">Preços</h1>
                <p className="text-sm text-slate-500 mb-4">Entre com o e-mail e a senha da equipe para ver e editar os preços.</p>
                <LoginForm />
            </div>
        </div>
    );
    return <PricesEditor onBack={onBack} />;
};

const PricesEditor: React.FC<{ onBack: () => void }> = ({ onBack }) => {
    const [wheels, setWheels] = useState<StockWheel[] | null>(null);
    const [manual, setManual] = useState<Record<string, ItemPrice>>({});
    const [available, setAvailable] = useState(true);
    const [kind, setKind] = useState<StockKind>('roda');
    const [view, setView] = useState<View>('sem');
    const [onlyStock, setOnlyStock] = useState(true);
    const [query, setQuery] = useState('');
    const [limit, setLimit] = useState(PAGE);
    const deferred = useDeferredValue(query);

    const load = async () => {
        const [snap, prices, pdf] = await Promise.all([getStockSnapshot(), getItemPrices(), getPdfPrices().catch(() => ({}))]);
        setManual(prices.prices);
        setAvailable(prices.available);
        // Sem os manuais aqui: assim o cartão sabe qual é o preço do PDF por baixo.
        setWheels(wheelsFromSnapshot(snap.rows, {}, pdf));
    };
    useEffect(() => { void load(); }, []);

    const parsed = useMemo(() => parseStockQuery(deferred), [deferred]);
    const scoped = useMemo(() => (wheels || []).filter(w => w.kind === kind && (!onlyStock || w.total > 0)), [wheels, kind, onlyStock]);
    const missingCount = useMemo(() => scoped.filter(w => !w.preco && !manual[w.codigo]).length, [scoped, manual]);
    const list = useMemo(() => scoped.filter(w =>
        (view === 'todas' || (!w.preco && !manual[w.codigo]) || manual[w.codigo]) &&
        matchesStockQuery(w, parsed, [], [])
    ), [scoped, view, manual, parsed]);

    useEffect(() => { setLimit(PAGE); }, [kind, view, onlyStock, parsed]);

    // Envio do CSV do sistema: grava só o que mudou em relação ao preço que já vale.
    const fileInput = useRef<HTMLInputElement>(null);
    const [importing, setImporting] = useState(false);
    const importCsv = async (file: File) => {
        if (!available) { toast.error('Falta criar a tabela de preços no Supabase'); return; }
        setImporting(true);
        try {
            const rows = parsePriceCsv(new TextDecoder('iso-8859-1').decode(await file.arrayBuffer()));
            if (!rows) { toast.error('Esse arquivo não parece o relatório de preços (faltam as colunas Produto e Preco ou PrecoJogo)'); return; }
            const byCode = new Map<string, StockWheel>((wheels || []).map(w => [w.codigo.toUpperCase(), w]));
            let same = 0, unknown = 0;
            const changes = rows.filter(r => {
                const w = byCode.get(r.codigo);
                if (!w) { unknown++; return false; }
                const current = manual[w.codigo] ?? w.preco;
                if (current && Math.abs(current.unit - r.unit) < 0.01 && Math.abs(current.jogo - r.jogo) < 0.01) { same++; return false; }
                return true;
            }).map(r => ({ ...r, codigo: byCode.get(r.codigo)!.codigo }));
            if (changes.length) await saveItemPricesBulk(changes);
            setManual(m => ({ ...m, ...Object.fromEntries(changes.map(c => [c.codigo, { unit: c.unit, jogo: c.jogo }])) }));
            toast.success(
                `${changes.length} ${changes.length === 1 ? 'preço atualizado' : 'preços atualizados'} · ${same} iguais` +
                (unknown ? ` · ${unknown} códigos fora do estoque` : ''),
                { duration: 6000 });
        } catch {
            toast.error('Não foi possível gravar os preços');
        } finally {
            setImporting(false);
            if (fileInput.current) fileInput.current.value = '';
        }
    };

    const save = async (w: StockWheel, unit: number | null) => {
        const price = unit === null ? null : { unit, jogo: Math.round(unit * 4 * 100) / 100 };
        try {
            await saveItemPrice(w.codigo, price);
            setManual(m => {
                const next = { ...m };
                if (price) next[w.codigo] = price; else delete next[w.codigo];
                return next;
            });
            toast.success(price ? `${w.model}: ${brl(price.jogo)} o jogo` : `${w.model}: voltou ao preço do PDF`);
            return true;
        } catch {
            toast.error(available ? 'Não foi possível salvar o preço' : 'Falta criar a tabela de preços no Supabase');
            return false;
        }
    };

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
                            <span className="p-1.5 bg-emerald-50 dark:bg-emerald-950/60 rounded-lg text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/60">
                                <CircleDollarSign className="w-4 h-4" />
                            </span>
                            Preços
                        </h1>
                        <div className="ml-auto flex p-1 rounded-2xl bg-slate-100 dark:bg-slate-800">
                            {(['roda', 'pneu'] as const).map(k => (
                                <button key={k} onClick={() => setKind(k)} className={cn('h-8 px-3.5 rounded-xl text-sm font-black transition-all', kind === k ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-sm' : 'text-slate-500')}>
                                    {k === 'roda' ? 'Rodas' : 'Pneus'}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="relative">
                        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        <input
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            placeholder="Buscar: modelo, aro, furação, código…"
                            autoCapitalize="characters" autoCorrect="off" spellCheck={false}
                            className="w-full h-11 pl-10 pr-10 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-transparent focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 outline-none text-base font-semibold placeholder:font-medium placeholder:text-slate-400"
                        />
                        {query && (
                            <button onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-xl flex items-center justify-center text-slate-400" aria-label="Limpar busca">
                                <X className="w-4 h-4" />
                            </button>
                        )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800">
                            {([['sem', `Sem preço${wheels ? ` (${missingCount})` : ''}`], ['todas', 'Todas']] as const).map(([id, label]) => (
                                <button key={id} onClick={() => setView(id)} className={cn('h-8 px-3 rounded-[10px] text-xs font-bold', view === id ? 'bg-white dark:bg-slate-900 shadow-sm text-slate-900 dark:text-white' : 'text-slate-500')}>
                                    {label}
                                </button>
                            ))}
                        </div>
                        <label className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                            <input type="checkbox" checked={onlyStock} onChange={e => setOnlyStock(e.target.checked)} className="w-4 h-4 accent-emerald-600" />
                            Só com estoque
                        </label>
                        <input ref={fileInput} type="file" accept=".csv,text/csv" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) void importCsv(f); }} />
                        <button
                            onClick={() => fileInput.current?.click()}
                            disabled={!wheels || importing}
                            className="ml-auto h-8 px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                            title="Relatório RGM568 exportado em CSV"
                        >
                            {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
                            Enviar CSV
                        </button>
                    </div>
                </div>
            </header>

            <main className="max-w-4xl mx-auto px-3 sm:px-4 pt-3 space-y-2.5">
                {!available && (
                    <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300 text-sm flex gap-3">
                        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                        <div>
                            <p className="font-bold">Falta criar a tabela de preços no banco</p>
                            <p className="text-xs mt-1 leading-relaxed">No Supabase, abra o <b>SQL Editor</b>, cole o conteúdo do arquivo <code className="font-mono">supabase/precos_protegidos.sql</code> e clique em <b>Run</b>. Depois recarregue esta tela.</p>
                        </div>
                    </div>
                )}

                {view === 'sem' && wheels && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 px-1">
                        Rodas sem preço no PDF, mais as que já receberam preço aqui. Digite o preço <b>unitário</b>: o do jogo é calculado (×4).
                    </p>
                )}

                {!wheels && (
                    <div className="py-16 flex flex-col items-center gap-3 text-slate-400">
                        <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
                        <span className="text-sm font-bold">Carregando rodas e preços…</span>
                    </div>
                )}

                {wheels && list.length === 0 && (
                    <div className="py-16 text-center text-sm font-bold text-slate-500">
                        {view === 'sem' ? 'Tudo com preço por aqui 🎉' : 'Nada encontrado'}
                    </div>
                )}

                {list.slice(0, limit).map(w => (
                    <PriceRow key={w.codigo} wheel={w} manual={manual[w.codigo]} onSave={save} />
                ))}

                {limit < list.length && (
                    <button onClick={() => setLimit(l => l + PAGE)} className="w-full h-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-600 dark:text-slate-300">
                        Mostrar mais ({list.length - limit})
                    </button>
                )}
            </main>
        </div>
    );
};

const PriceRow: React.FC<{
    wheel: StockWheel;
    manual?: ItemPrice;
    onSave: (w: StockWheel, unit: number | null) => Promise<boolean>;
}> = ({ wheel: w, manual, onSave }) => {
    const current = manual ?? w.preco;
    const [text, setText] = useState(manual ? manual.unit.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '');
    const [saving, setSaving] = useState(false);
    const value = parseMoney(text);
    const changed = value !== null && value !== manual?.unit;

    const submit = async (unit: number | null) => {
        setSaving(true);
        const ok = await onSave(w, unit);
        setSaving(false);
        if (ok && unit === null) setText('');
    };

    return (
        <article className="bg-white dark:bg-slate-900 rounded-[20px] p-3 border border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
                <WheelPhoto wheel={w} className="w-16 h-16 shrink-0" />
                <div className="min-w-0">
                    <p className="text-sm font-black text-slate-900 dark:text-white leading-tight truncate">{w.model}</p>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 leading-snug line-clamp-2">{w.descricao}</p>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">{w.codigo} · {w.total} un</p>
                    <p className="mt-1 text-xs">
                        {current ? (
                            <>
                                <span className="font-black text-emerald-700 dark:text-emerald-400">{brl(current.jogo)} jogo</span>
                                <span className="text-slate-400 font-bold"> · {brl(current.unit)} un</span>
                                <span className={cn('ml-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase', manual ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800')}>
                                    {manual ? 'Manual' : 'PDF'}
                                </span>
                                {manual && w.preco && <span className="block text-[11px] text-slate-400">PDF: {brl(w.preco.jogo)} jogo</span>}
                            </>
                        ) : (
                            <span className="font-bold text-rose-500">Sem preço</span>
                        )}
                    </p>
                </div>
            </div>

            <form
                onSubmit={e => { e.preventDefault(); if (changed) void submit(value); }}
                className="flex items-center gap-2 sm:w-[300px] shrink-0"
            >
                <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">R$</span>
                    <input
                        value={text}
                        onChange={e => setText(e.target.value)}
                        inputMode="decimal"
                        placeholder="unitário"
                        aria-label={`Preço unitário de ${w.descricao}`}
                        className="w-full h-11 pl-9 pr-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-transparent focus:border-emerald-500 outline-none text-base font-bold tabular-nums"
                    />
                    {value !== null && (
                        <span className="absolute -bottom-4 left-1 text-[10px] font-bold text-slate-400 whitespace-nowrap">jogo {brl(value * 4)}</span>
                    )}
                </div>
                <button
                    type="submit"
                    disabled={!changed || saving}
                    className="h-11 px-3.5 rounded-xl bg-emerald-600 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white text-sm font-black flex items-center gap-1.5"
                >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Salvar
                </button>
                {manual && (
                    <button
                        type="button"
                        onClick={() => void submit(null)}
                        disabled={saving}
                        className="h-11 w-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center"
                        title={w.preco ? 'Apagar preço manual (volta ao do PDF)' : 'Apagar preço manual'}
                        aria-label="Apagar preço manual"
                    >
                        <RotateCcw className="w-4 h-4" />
                    </button>
                )}
            </form>
        </article>
    );
};
