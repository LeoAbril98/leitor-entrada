import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Check, Loader2, Percent, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import toast, { Toaster } from 'react-hot-toast';
import { getPriceTable, PriceLine, PriceSection, PriceTable, savePriceTable } from '../lib/supabase';
import { useSession } from '../lib/auth';
import { LoginForm } from './StockProfile';
import { cn } from '../utils';

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// "3.750,00", "3750" ou "3750.5" viram número; vazio ou inválido vira null.
function parseMoney(text: string): number | null {
    const clean = text.replace(/[^\d.,]/g, '');
    if (!clean) return null;
    // Com vírgula, ou com ponto de milhar ("1.900", "12.350"), o ponto é milhar
    const normalized = clean.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(clean) ? clean.replace(/\./g, '').replace(',', '.') : clean;
    const value = Number(normalized);
    return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null;
}
const moneyText = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Campo de valor: digita livre, grava o número ao sair do campo. */
const MoneyInput: React.FC<{ value: number; onChange: (n: number) => void }> = ({ value, onChange }) => {
    const [text, setText] = useState(moneyText(value));
    useEffect(() => setText(moneyText(value)), [value]);
    return (
        <div className="relative">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">R$</span>
            <input
                inputMode="decimal"
                value={text}
                onChange={e => setText(e.target.value)}
                onFocus={e => e.target.select()}
                onBlur={() => { const n = parseMoney(text); if (n === null) setText(moneyText(value)); else onChange(n); }}
                className="w-full h-10 pl-8 pr-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-right text-sm font-black tabular-nums outline-none focus:border-teal-500"
            />
        </div>
    );
};

/**
 * Admin: a tabela da aba Preços (título do mês, linhas e valores do jogo).
 * Edita aqui e salva: a aba Preços do Estoque já mostra a nova na próxima abertura.
 */
export const AdminPriceTablePanel: React.FC<{ onBack: () => void }> = ({ onBack }) => {
    const session = useSession();
    if (session === undefined) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>;
    if (!session) return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6">
            <Toaster position="top-center" />
            <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-xl">
                <button onClick={onBack} className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-500"><ArrowLeft className="w-4 h-4" /> Voltar</button>
                <h1 className="text-lg font-black mb-1">Tabela de preços</h1>
                <p className="text-sm text-slate-500 mb-4">Entre com o e-mail e a senha da equipe para editar a tabela.</p>
                <LoginForm />
            </div>
        </div>
    );
    return <TableEditor onBack={onBack} />;
};

const TableEditor: React.FC<{ onBack: () => void }> = ({ onBack }) => {
    const [saved, setSaved] = useState<PriceTable | null>(null);
    const [table, setTable] = useState<PriceTable | null>(null);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [open, setOpen] = useState<string | null>(null);
    const [pctOpen, setPctOpen] = useState(false);
    const [pct, setPct] = useState('');

    useEffect(() => {
        getPriceTable()
            .then(t => { const v = t ?? { titulo: 'Tabela de preços', secoes: [] }; setSaved(v); setTable(v); setOpen(v.secoes[0]?.linha ?? null); })
            .catch(e => setError(e?.message || 'Não deu para carregar a tabela.'));
    }, []);

    const dirty = useMemo(() => JSON.stringify(saved) !== JSON.stringify(table), [saved, table]);
    const total = table?.secoes.reduce((n, s) => n + s.itens.length, 0) ?? 0;

    // Avisa antes de fechar a aba com alteração sem salvar
    useEffect(() => {
        if (!dirty) return;
        const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    if (error) return <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-center"><p className="font-bold text-red-600">{error}</p><button onClick={onBack} className="text-sm font-bold text-slate-500">Voltar</button></div>;
    if (!table) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>;

    const setSections = (fn: (s: PriceSection[]) => PriceSection[]) => setTable(t => t && { ...t, secoes: fn(t.secoes) });
    const setSection = (idx: number, fn: (s: PriceSection) => PriceSection) => setSections(ss => ss.map((s, i) => (i === idx ? fn(s) : s)));
    const setItem = (si: number, ii: number, patch: Partial<PriceLine>) =>
        setSection(si, s => ({ ...s, itens: s.itens.map((it, j) => (j === ii ? { ...it, ...patch } : it)) }));
    const move = <T,>(arr: T[], from: number, to: number) => { const a = [...arr]; const [x] = a.splice(from, 1); a.splice(to, 0, x); return a; };

    const addSection = () => {
        let name = 'NOVA LINHA', n = 2;
        while (table.secoes.some(s => s.linha === name)) name = `NOVA LINHA ${n++}`;
        setSections(ss => [...ss, { linha: name, itens: [{ desc: '', valor: 0 }] }]);
        setOpen(name);
    };

    const applyPct = () => {
        const p = Number(pct.replace(',', '.'));
        if (!Number.isFinite(p) || p === 0) return;
        // Arredonda para o real inteiro, como na tabela impressa
        setSections(ss => ss.map(s => ({ ...s, itens: s.itens.map(i => ({ ...i, valor: Math.round(i.valor * (1 + p / 100)) })) })));
        toast.success(`${p > 0 ? '+' : ''}${p}% em todos os ${total} preços. Confira e salve.`);
        setPctOpen(false); setPct('');
    };

    const save = async () => {
        const names = table.secoes.map(s => s.linha.trim());
        if (!table.titulo.trim()) return toast.error('Coloque o título da tabela.');
        if (names.some(n => !n)) return toast.error('Tem linha sem nome.');
        if (new Set(names).size !== names.length) return toast.error('Duas linhas com o mesmo nome.');
        const clean: PriceTable = {
            titulo: table.titulo.trim(),
            secoes: table.secoes.map(s => ({
                linha: s.linha.trim(),
                itens: s.itens.filter(i => i.desc.trim()).map(i => ({
                    desc: i.desc.trim(), valor: i.valor,
                    ...(i.unitario ? { unitario: true } : {}),
                    ...(i.obs?.trim() ? { obs: i.obs.trim() } : {}),
                })),
            })).filter(s => s.itens.length),
        };
        if (clean.secoes.some(s => s.itens.some(i => !i.valor))) return toast.error('Tem item com valor zerado.');
        setSaving(true);
        try {
            await savePriceTable(clean);
            setSaved(clean); setTable(clean);
            toast.success('Tabela salva. A aba Preços já mostra a nova.');
        } catch (e: any) {
            toast.error(e?.message || 'Não deu para salvar.');
        } finally { setSaving(false); }
    };

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-32">
            <Toaster position="top-center" />
            <header className="sticky top-0 z-20 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800">
                <div className="max-w-3xl mx-auto px-4 h-14 flex items-center gap-3">
                    <button onClick={() => { if (!dirty || confirm('Sair sem salvar as alterações?')) onBack(); }} className="p-2 -ml-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"><ArrowLeft className="w-5 h-5" /></button>
                    <div className="flex-1 min-w-0">
                        <h1 className="font-black leading-tight">Tabela de preços</h1>
                        <p className="text-[11px] text-slate-500">A tabela da aba Preços · {table.secoes.length} linhas · {total} itens</p>
                    </div>
                    <button onClick={() => setPctOpen(true)} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5"><Percent className="w-3.5 h-3.5" /> Reajuste</button>
                </div>
            </header>

            <main className="max-w-3xl mx-auto px-4 pt-4 space-y-3">
                <label className="block bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Título (aparece no topo da aba)</span>
                    <input value={table.titulo} onChange={e => setTable({ ...table, titulo: e.target.value })}
                        className="mt-1 w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold outline-none focus:border-teal-500" />
                    <span className="mt-1 block text-[11px] text-slate-400">Ex: Tabela de preços PR · Agosto 2026</span>
                </label>

                {table.secoes.map((s, si) => {
                    const isOpen = open === s.linha;
                    return (
                        <section key={si} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                            <div className="flex items-center gap-2 px-3 py-2 bg-gradient-to-r from-[#2B2B2B] to-[#4A4A4A]">
                                <span className="w-1 h-4 rounded-sm bg-mkr-600 shrink-0" />
                                <input value={s.linha}
                                    onChange={e => { const v = e.target.value.toUpperCase(); if (isOpen) setOpen(v); setSection(si, x => ({ ...x, linha: v })); }}
                                    className="flex-1 min-w-0 bg-transparent text-white text-xs font-black uppercase tracking-[0.12em] outline-none" />
                                <span className="text-[11px] font-bold text-white/50 shrink-0">{s.itens.length}</span>
                                <button disabled={si === 0} onClick={() => setSections(ss => move(ss, si, si - 1))} className="p-1.5 text-white/70 disabled:opacity-25"><ArrowUp className="w-4 h-4" /></button>
                                <button disabled={si === table.secoes.length - 1} onClick={() => setSections(ss => move(ss, si, si + 1))} className="p-1.5 text-white/70 disabled:opacity-25"><ArrowDown className="w-4 h-4" /></button>
                                <button onClick={() => setOpen(isOpen ? null : s.linha)} className="ml-1 h-7 px-2.5 rounded-lg bg-white/15 text-white text-[11px] font-bold">{isOpen ? 'Fechar' : 'Editar'}</button>
                            </div>

                            {isOpen && (
                                <div className="p-3 space-y-2">
                                    {s.itens.map((it, ii) => (
                                        <div key={ii} className="grid grid-cols-[1fr_7.5rem] sm:grid-cols-[1fr_8rem_auto] gap-2 p-2 rounded-xl border border-slate-100 dark:border-slate-800">
                                            <input value={it.desc} placeholder="Descrição (ex: ARO 17 TALA 7)" onChange={e => setItem(si, ii, { desc: e.target.value.toUpperCase() })}
                                                className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold outline-none focus:border-teal-500 min-w-0" />
                                            <MoneyInput value={it.valor} onChange={n => setItem(si, ii, { valor: n })} />
                                            <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5">
                                                <input value={it.obs || ''} placeholder="Obs." onChange={e => setItem(si, ii, { obs: e.target.value })}
                                                    className="h-10 w-full sm:w-24 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none focus:border-teal-500" />
                                                <button onClick={() => setItem(si, ii, { unitario: !it.unitario })} title="Preço unitário (não é jogo)"
                                                    className={cn('h-10 px-2.5 rounded-xl border text-[11px] font-black shrink-0', it.unitario ? 'bg-mkr-600 border-mkr-600 text-white' : 'border-slate-200 dark:border-slate-700 text-slate-500')}>UNIT.</button>
                                                <button disabled={ii === 0} onClick={() => setSection(si, x => ({ ...x, itens: move(x.itens, ii, ii - 1) }))} className="h-10 w-8 flex items-center justify-center text-slate-400 disabled:opacity-25"><ArrowUp className="w-4 h-4" /></button>
                                                <button onClick={() => setSection(si, x => ({ ...x, itens: x.itens.filter((_, j) => j !== ii) }))} className="h-10 w-8 flex items-center justify-center text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                                            </div>
                                        </div>
                                    ))}
                                    <div className="flex items-center justify-between gap-2 pt-1">
                                        <button onClick={() => setSection(si, x => ({ ...x, itens: [...x.itens, { desc: '', valor: 0 }] }))}
                                            className="h-10 px-3 rounded-xl bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 text-sm font-bold flex items-center gap-1.5"><Plus className="w-4 h-4" /> Item</button>
                                        <button onClick={() => { if (confirm(`Apagar a linha ${s.linha} inteira?`)) setSections(ss => ss.filter((_, i) => i !== si)); }}
                                            className="h-10 px-3 rounded-xl text-xs font-bold text-slate-400 hover:text-red-600 flex items-center gap-1.5"><Trash2 className="w-3.5 h-3.5" /> Apagar linha</button>
                                    </div>
                                </div>
                            )}
                            {!isOpen && (
                                <button onClick={() => setOpen(s.linha)} className="w-full text-left px-4 py-2.5 text-xs text-slate-500 truncate">
                                    {s.itens.slice(0, 3).map(i => `${i.desc} ${brl(i.valor)}`).join(' · ')}{s.itens.length > 3 ? ' …' : ''}
                                </button>
                            )}
                        </section>
                    );
                })}

                <button onClick={addSection} className="w-full h-12 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-500 flex items-center justify-center gap-2"><Plus className="w-4 h-4" /> Nova linha</button>
            </main>

            {/* Barra de salvar */}
            <div className={cn('fixed inset-x-0 bottom-0 z-30 transition-transform', dirty ? 'translate-y-0' : 'translate-y-full')}>
                <div className="max-w-3xl mx-auto m-3 p-3 rounded-2xl bg-slate-900 text-white shadow-2xl flex items-center gap-2">
                    <p className="flex-1 text-sm font-bold pl-1">Alterações não salvas</p>
                    <button onClick={() => setTable(saved)} className="h-10 px-3 rounded-xl text-sm font-bold text-white/70 flex items-center gap-1.5"><RotateCcw className="w-4 h-4" /> Desfazer</button>
                    <button onClick={save} disabled={saving} className="h-10 px-4 rounded-xl bg-teal-500 text-sm font-black flex items-center gap-1.5 disabled:opacity-60">
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Salvar
                    </button>
                </div>
            </div>

            {/* Reajuste em todos os preços */}
            {pctOpen && (
                <div className="fixed inset-0 z-40 bg-black/50 flex items-end sm:items-center justify-center p-3" onClick={() => setPctOpen(false)}>
                    <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-5" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between mb-1">
                            <h2 className="font-black">Reajuste em todos</h2>
                            <button onClick={() => setPctOpen(false)} className="p-1 text-slate-400"><X className="w-5 h-5" /></button>
                        </div>
                        <p className="text-sm text-slate-500 mb-4">Aplica a porcentagem nos {total} preços e arredonda para o real. Use negativo para baixar (ex: -3). Só grava quando você tocar em Salvar.</p>
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <input autoFocus inputMode="decimal" value={pct} onChange={e => setPct(e.target.value)} onKeyDown={e => e.key === 'Enter' && applyPct()} placeholder="5"
                                    className="w-full h-12 pl-4 pr-8 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-lg font-black outline-none focus:border-teal-500" />
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 font-black text-slate-400">%</span>
                            </div>
                            <button onClick={applyPct} className="h-12 px-5 rounded-xl bg-teal-600 text-white font-black">Aplicar</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
