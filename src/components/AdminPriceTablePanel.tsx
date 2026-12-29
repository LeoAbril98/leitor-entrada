import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Home, Loader2, Percent, Plus, Table2, Trash2, TriangleAlert, Undo2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { getPriceTable, PriceLine, PriceSection, PriceTable, savePriceTable } from '../lib/supabase';
import { useSession } from '../lib/auth';
import { cn } from '../utils';
import { ConfirmDialog, ConfirmDialogConfig } from './ConfirmDialog';
import { ShellMode } from './ui/AppShell';
import { BotaoTopo, Campo, Topo, Vazio } from './ui/campos';
import { Carregando, EntrarEquipe, TelaAdmin } from './ui/EntrarEquipe';
import { Sheet } from './ui/parts';

type Props = { onBack: () => void; onNavigate: (mode: ShellMode) => void };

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
        <label className="mk-in mk-vl">
            <span className="mk-sr">Valor</span>
            <input
                inputMode="decimal"
                value={text}
                onChange={e => setText(e.target.value)}
                onFocus={e => e.target.select()}
                onBlur={() => { const n = parseMoney(text); if (n === null) setText(moneyText(value)); else onChange(n); }}
            />
        </label>
    );
};

/**
 * Admin: a tabela da aba Preços (título do mês, linhas e valores do jogo).
 * Edita aqui e salva: a aba Preços do Estoque já mostra a nova na próxima abertura.
 */
export const AdminPriceTablePanel: React.FC<Props> = ({ onBack, onNavigate }) => {
    const session = useSession();
    if (session === undefined) return <TelaAdmin onNavigate={onNavigate}><Topo dentro titulo="Tabela de preços" onBack={onBack} voltar="Voltar à Administração" /><Carregando texto="Carregando" /></TelaAdmin>;
    if (!session) return <EntrarEquipe titulo="Tabela de preços" texto="Entrar para editar a tabela" icon={Table2} onBack={onBack} onNavigate={onNavigate} />;
    return <TableEditor onBack={onBack} onNavigate={onNavigate} />;
};

const TableEditor: React.FC<Props> = ({ onBack, onNavigate }) => {
    const [confirmar, setConfirmar] = useState<ConfirmDialogConfig | null>(null);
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

    // Sair com alteração sem salvar: pergunta antes
    const sair = (ir: () => void) => {
        if (!dirty) return ir();
        setConfirmar({
            title: 'Sair sem salvar?', message: 'As alterações da tabela serão perdidas.',
            actions: [{ label: 'Continuar editando', variant: 'primary', onClick: () => {} }, { label: 'Sair sem salvar', variant: 'danger', onClick: ir }],
        });
    };
    const topo = (texto: string, acoes?: React.ReactNode) => <Topo dentro titulo="Tabela de preços" texto={texto} onBack={() => sair(onBack)} voltar="Voltar à Administração">{acoes}</Topo>;

    if (error) return <TelaAdmin onNavigate={onNavigate}>{topo('Não carregou')}<Vazio icon={TriangleAlert} titulo="Não deu para abrir a tabela" texto={error}><button type="button" className="mk-line" onClick={onBack}>Voltar</button></Vazio></TelaAdmin>;
    if (!table) return <TelaAdmin onNavigate={onNavigate}>{topo('Carregando')}<Carregando texto="Carregando a tabela" /></TelaAdmin>;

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
        <TelaAdmin onNavigate={m => sair(() => onNavigate(m))} nav={dirty ? (
            <nav className="mk-nav mk-nav-ped" aria-label="Atalhos">
                <button type="button" onClick={() => sair(() => onNavigate('menu'))}><Home size={23} />Início</button>
                <button type="button" onClick={() => setTable(saved)}><Undo2 size={23} />Desfazer</button>
                <button type="button" className="mk-go" onClick={save} disabled={saving}>{saving ? <Loader2 size={20} className="animate-spin" /> : <Check size={20} />}Salvar tabela</button>
            </nav>
        ) : undefined}>
            {topo(dirty ? 'Alterações não salvas' : `A aba Preços do Estoque, ${table.secoes.length} ${table.secoes.length === 1 ? 'linha' : 'linhas'}, ${total} preços`, <>
                <BotaoTopo icon={Percent} nome="Reajuste" onClick={() => setPctOpen(true)} />
                {dirty && <>
                    <BotaoTopo soDesk icon={Undo2} nome="Desfazer" onClick={() => setTable(saved)} />
                    <button type="button" className="mk-go mk-desk mk-fin" onClick={save} disabled={saving}>{saving ? <Loader2 size={20} className="animate-spin" /> : <Check size={20} />}Salvar tabela</button>
                </>}
            </>)}

            <Campo nome="Título (aparece no topo da aba)" value={table.titulo} onChange={titulo => setTable({ ...table, titulo })} placeholder="Ex: Tabela de preços PR, agosto 2026" />

            <div className="mk-linhas">
                {table.secoes.map((s, si) => {
                    const isOpen = open === s.linha;
                    return (
                        <section key={si} className="mk-pc">
                            <div className="mk-lh">
                                <label className="mk-in"><span className="mk-sr">Nome da linha</span>
                                    <input value={s.linha} onChange={e => { const v = e.target.value.toUpperCase(); if (isOpen) setOpen(v); setSection(si, x => ({ ...x, linha: v })); }} />
                                </label>
                                <small>{s.itens.length}</small>
                                <button type="button" className="mk-more" aria-label="Subir a linha" disabled={si === 0} onClick={() => setSections(ss => move(ss, si, si - 1))}><ArrowUp size={19} /></button>
                                <button type="button" className="mk-more" aria-label="Descer a linha" disabled={si === table.secoes.length - 1} onClick={() => setSections(ss => move(ss, si, si + 1))}><ArrowDown size={19} /></button>
                                <button type="button" className={cn('mk-tag', !isOpen && 'mk-of2')} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.linha)}>{isOpen ? 'Fechar' : 'Editar'}</button>
                            </div>
                            {isOpen ? <>
                                {s.itens.map((it, ii) => (
                                    <div key={ii} className="mk-it">
                                        <label className="mk-in"><span className="mk-sr">Descrição</span>
                                            <input value={it.desc} placeholder="Ex: ARO 17 TALA 7" onChange={e => setItem(si, ii, { desc: e.target.value.toUpperCase() })} />
                                        </label>
                                        <MoneyInput value={it.valor} onChange={n => setItem(si, ii, { valor: n })} />
                                        <div>
                                            <label className="mk-in"><span className="mk-sr">Observação</span>
                                                <input value={it.obs || ''} placeholder="Observação" onChange={e => setItem(si, ii, { obs: e.target.value })} />
                                            </label>
                                            <button type="button" className={cn('mk-pe', it.unitario && 'mk-sel')} aria-pressed={!!it.unitario} title="Preço de uma roda, não do jogo" onClick={() => setItem(si, ii, { unitario: !it.unitario })}>Unit.</button>
                                            <button type="button" className="mk-more" aria-label="Subir o preço na lista" disabled={ii === 0} onClick={() => setSection(si, x => ({ ...x, itens: move(x.itens, ii, ii - 1) }))}><ArrowUp size={19} /></button>
                                            <button type="button" className="mk-more" aria-label="Apagar o preço" onClick={() => setSection(si, x => ({ ...x, itens: x.itens.filter((_, j) => j !== ii) }))}><Trash2 size={19} /></button>
                                        </div>
                                    </div>
                                ))}
                                <div className="mk-two" style={{ margin: '4px 0 0' }}>
                                    <button type="button" className="mk-line" onClick={() => setSection(si, x => ({ ...x, itens: [...x.itens, { desc: '', valor: 0 }] }))}><Plus size={19} />Preço</button>
                                    <button type="button" className="mk-line mk-del" onClick={() => setConfirmar({
                                        title: `Apagar ${s.linha || 'a linha'}?`, message: `Sai a linha inteira, com ${s.itens.length} preços. Só vale depois de salvar.`,
                                        actions: [{ label: 'Apagar linha', variant: 'danger', onClick: () => setSections(ss => ss.filter((_, i) => i !== si)) }, { label: 'Voltar', onClick: () => {} }],
                                    })}><Trash2 size={19} />Apagar linha</button>
                                </div>
                            </> : (
                                <button type="button" className="mk-lp2" onClick={() => setOpen(s.linha)}>
                                    {s.itens.slice(0, 3).map(i => `${i.desc} ${brl(i.valor)}`).join(', ')}{s.itens.length > 3 ? '...' : ''}
                                </button>
                            )}
                        </section>
                    );
                })}
            </div>
            <button type="button" className="mk-line" onClick={addSection}><Plus size={19} />Nova linha</button>

            {pctOpen && (
                <Sheet title="Reajuste em todos" onClose={() => setPctOpen(false)}>
                    <p className="mk-hint">Aplica a porcentagem nos {total} preços e arredonda para o real. Use negativo para baixar (ex: -3). Só grava quando você salvar a tabela.</p>
                    <form onSubmit={e => { e.preventDefault(); applyPct(); }}>
                        <Campo nome="Porcentagem" icon={Percent} autoFocus inputMode="text" value={pct} onChange={setPct} placeholder="5" />
                        <button type="submit" className="mk-go" disabled={!pct.trim()}>Aplicar nos preços</button>
                    </form>
                </Sheet>
            )}
            <ConfirmDialog config={confirmar} onClose={() => setConfirmar(null)} />
        </TelaAdmin>
    );
};
