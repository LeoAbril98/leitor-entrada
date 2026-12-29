import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Boxes, Check, CircleDollarSign, Loader2, RotateCcw, SearchX, TriangleAlert, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { getItemPrices, getPdfPrices, getStockSnapshot, ItemPrice, saveItemPrice, saveItemPricesBulk } from '../lib/supabase';
import { useSession } from '../lib/auth';
import { matchesStockQuery, parseStockQuery, StockKind, StockWheel } from '../utils/stockSearch';
import { WheelPhoto, wheelsFromSnapshot } from './StockModule';
import { cn } from '../utils';
import { ShellMode } from './ui/AppShell';
import { Abas, BotaoTopo, Busca, Filtros, Interruptor, Topo, Vazio } from './ui/campos';
import { Carregando, EntrarEquipe, TelaAdmin } from './ui/EntrarEquipe';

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

type View = 'sem' | 'manual' | 'pdf' | 'todas';
type Props = { onBack: () => void; onNavigate: (mode: ShellMode) => void };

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
export const AdminPricesPanel: React.FC<Props> = ({ onBack, onNavigate }) => {
    // Preços só com login (supabase/precos_protegidos.sql)
    const session = useSession();
    if (session === undefined) return <TelaAdmin onNavigate={onNavigate}><Topo dentro titulo="Preços" onBack={onBack} voltar="Voltar à Administração" /><Carregando texto="Carregando" /></TelaAdmin>;
    if (!session) return <EntrarEquipe titulo="Preços" texto="Entrar para ver os preços" icon={CircleDollarSign} onBack={onBack} onNavigate={onNavigate} />;
    return <PricesEditor onBack={onBack} onNavigate={onNavigate} />;
};

const PricesEditor: React.FC<Props> = ({ onBack, onNavigate }) => {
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
    // Quem recebe preço agora continua na lista "Sem preço", para dar tempo de conferir ou desfazer
    const [agora, setAgora] = useState<Set<string>>(new Set());
    const tipo = (w: StockWheel): View => (manual[w.codigo] ? 'manual' : w.preco ? 'pdf' : 'sem');
    const conta = useMemo(() => {
        const n = { sem: 0, manual: 0, pdf: 0, todas: scoped.length };
        scoped.forEach(w => { n[tipo(w)]++; });
        return n;
    }, [scoped, manual]);
    const list = useMemo(() => scoped.filter(w =>
        (view === 'todas' || tipo(w) === view || (view === 'sem' && agora.has(w.codigo))) &&
        matchesStockQuery(w, parsed, [], [])
    ), [scoped, view, manual, agora, parsed]);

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
            setAgora(a => new Set(a).add(w.codigo));
            toast.success(price ? `${w.model}: ${brl(price.jogo)} o jogo` : w.preco ? `${w.model}: voltou ao preço do PDF` : `${w.model}: ficou sem preço`);
            return true;
        } catch {
            toast.error(available ? 'Não foi possível salvar o preço' : 'Falta criar a tabela de preços no Supabase');
            return false;
        }
    };

    return (
        <TelaAdmin onNavigate={onNavigate}>
            <Topo dentro titulo="Preços" texto="O preço do jogo é o da roda vezes 4" onBack={onBack} voltar="Voltar à Administração">
                <input ref={fileInput} type="file" accept=".csv,text/csv" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void importCsv(f); }} />
                <button type="button" className="mk-ic" title="Relatório RGM568 exportado em CSV" aria-label="Enviar CSV" disabled={!wheels || importing} onClick={() => fileInput.current?.click()}>
                    {importing ? <Loader2 size={21} className="animate-spin" /> : <Upload size={21} />}<span>Enviar CSV</span>
                </button>
            </Topo>
            <Abas nome="Roda ou pneu" value={kind} onChange={setKind} itens={[{ id: 'roda', nome: 'Rodas' }, { id: 'pneu', nome: 'Pneus' }]} />
            <Filtros nome="Situação do preço" value={view} onChange={setView} itens={[
                { id: 'sem', nome: 'Sem preço', n: wheels ? conta.sem : '...', atencao: conta.sem > 0 },
                { id: 'manual', nome: 'Manuais', n: wheels ? conta.manual : '...' },
                { id: 'pdf', nome: 'Do PDF', n: wheels ? conta.pdf : '...' },
                { id: 'todas', nome: 'Todas', n: wheels ? conta.todas : '...' },
            ]} />
            <Busca value={query} onChange={setQuery} dica="Modelo, aro, furação ou código" />
            <Interruptor on={onlyStock} onChange={setOnlyStock} nome="Só com estoque" icon={Boxes} />

            {!available && (
                <div className="mk-note mk-yel" role="alert"><TriangleAlert size={22} /><div>Falta criar a tabela de preços no banco
                    <small>No Supabase, abra o SQL Editor, cole o arquivo supabase/precos_protegidos.sql e clique em Run. Depois recarregue esta tela.</small></div></div>
            )}
            {!wheels && <Carregando texto="Carregando rodas e preços" />}
            {wheels && list.length === 0 && (view === 'sem' && !query.trim()
                ? <Vazio icon={Check} titulo="Tudo com preço" texto="Nenhuma sem preço por aqui." />
                : <Vazio icon={SearchX} titulo="Nada encontrado" texto="Confira a busca e os filtros." />)}
            {list.length > 0 && <ul className="mk-li mk-prs">
                {list.slice(0, limit).map(w => <PriceRow key={w.codigo} wheel={w} manual={manual[w.codigo]} onSave={save} />)}
            </ul>}
            {limit < list.length && <button type="button" className="mk-line mk-mais" onClick={() => setLimit(l => l + PAGE)}>Mostrar mais ({list.length - limit})</button>}
        </TelaAdmin>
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
        <li>
            <WheelPhoto wheel={w} className="mk-foto" />
            <div className="mk-rd">
                <b>{w.descricao}</b><span className="mk-cod">{w.codigo}</span>
                <p>
                    <span>Estoque <strong>{w.total}</strong></span>
                    {current
                        ? <><span>Jogo <strong>{brl(current.jogo)}</strong></span><span>Cada <strong>{brl(current.unit)}</strong></span><span>{manual ? 'Manual' : 'Do PDF'}</span></>
                        : <span className="mk-warn">Sem preço</span>}
                    {manual && w.preco && <span>PDF: {brl(w.preco.jogo)} o jogo</span>}
                </p>
                <form className="mk-pr" onSubmit={e => { e.preventDefault(); if (changed) void submit(value); }}>
                    <label className="mk-in"><small>R$</small>
                        <input value={text} onChange={e => setText(e.target.value)} inputMode="decimal" placeholder="Cada roda" autoComplete="off" aria-label={`Preço unitário de ${w.descricao}`} />
                    </label>
                    {manual && <button type="button" className="mk-ic" onClick={() => void submit(null)} disabled={saving} title={w.preco ? 'Apagar o preço manual (volta ao do PDF)' : 'Apagar o preço manual'} aria-label="Apagar preço manual"><RotateCcw size={19} /></button>}
                    <button type="submit" className={cn('mk-tag', !changed && 'mk-of2')} disabled={!changed || saving}>{saving && <Loader2 size={18} className="animate-spin" />}Salvar</button>
                </form>
                {value !== null && changed && <p><span>Jogo fica <strong>{brl(value * 4)}</strong></span></p>}
            </div>
        </li>
    );
};
