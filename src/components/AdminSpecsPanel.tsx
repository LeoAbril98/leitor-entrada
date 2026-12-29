import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Boxes, Check, Disc3, Loader2, Plus, SearchX, Trash2, TriangleAlert } from 'lucide-react';
import { getRings, getStockSnapshot, getWheelSpecs, Ring, WheelSpec } from '../lib/supabase';
import { useSession } from '../lib/auth';
import { lineLabel, LINE_ORDER, StockWheel } from '../utils/stockSearch';
import { WheelPhoto, wheelsFromSnapshot } from './StockModule';
import { ASSENTAMENTO, CORES_ANEL, findSpec, medidaAnel, mm, OPCOES_ASSENTAMENTO, SeatIcons, useFicha } from './WheelSpec';
import { cn } from '../utils';
import { ConfirmDialog } from './ConfirmDialog';
import { ShellMode } from './ui/AppShell';
import { Abas, Busca, Campo, Filtros, Interruptor, Marcas, Topo, Vazio } from './ui/campos';
import { Carregando, EntrarEquipe, TelaAdmin } from './ui/EntrarEquipe';
import { Sheet, Stripes } from './ui/parts';

type Props = { onBack: () => void; onNavigate: (mode: ShellMode) => void };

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
export const AdminSpecsPanel: React.FC<Props> = ({ onBack, onNavigate }) => {
    // Gravar a ficha exige login (supabase/rodas_ficha.sql)
    const session = useSession();
    if (session === undefined) return <TelaAdmin onNavigate={onNavigate}><Topo dentro titulo="Fichas técnicas" onBack={onBack} voltar="Voltar à Administração" /><Carregando texto="Carregando" /></TelaAdmin>;
    if (!session) return <EntrarEquipe titulo="Fichas técnicas" texto="Entrar para preencher as fichas" icon={Disc3} onBack={onBack} onNavigate={onNavigate} />;
    return <SpecsEditor onBack={onBack} onNavigate={onNavigate} />;
};

const SpecsEditor: React.FC<Props> = ({ onBack, onNavigate }) => {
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
        .filter(g => !q || q.split(' ').every(t => /^(1[2-9]|2[0-8])$/.test(t) ? g.aros.map(String).includes(t) : `${g.model} ${g.furacao} ${g.aros.join(' ')} ${g.wheels.map(w => w.codigo).join(' ')}`.toUpperCase().includes(t)))
        .sort((a, b) => ordem === 'modelo'
            ? compareGroup(a, b)
            : b.units - a.units || compareGroup(a, b)),
        [inLine, filtro, q, ordem]);

    useEffect(() => { setLimit(PAGE); }, [filtro, line, q, onlyStock, ordem]);

    const filtros: { id: Filtro; nome: string; n: number; atencao?: boolean }[] = [
        { id: 'sem', nome: 'Sem ficha', n: totals.sem, atencao: totals.sem > 0 },
        { id: 'cubo', nome: 'Falta cubo', n: totals.total - totals.cubo },
        { id: 'carga', nome: 'Falta carga', n: totals.total - totals.carga },
        { id: 'assento', nome: 'Falta assento', n: totals.total - totals.assento },
        { id: 'completas', nome: 'Completas', n: totals.completas },
        { id: 'todas', nome: 'Todas', n: totals.total },
    ];
    const medidores: [Falta, string, number][] = [['cubo', 'Cubo ou anel', totals.cubo], ['carga', 'Carga', totals.carga], ['assento', 'Assento', totals.assento]];

    return (
        <TelaAdmin onNavigate={onNavigate}>
            <Topo dentro titulo="Fichas técnicas" texto={line ? lineLabel(line) : 'Modelo e furação de cada roda'} onBack={onBack} voltar="Voltar à Administração" />
            {error && (
                <div className="mk-note mk-yel" role="alert"><TriangleAlert size={22} /><div>Não deu para carregar o estoque ou as fichas
                    <small>Confira a internet e se o rodas_ficha.sql foi rodado no Supabase.</small></div></div>
            )}
            {!wheels && !error && <Carregando texto="Carregando rodas e fichas" />}

            {wheels && (
                <>
                    <div className="mk-duo mk-pt2">
                        <div className="mk-red"><Stripes /><h3><Disc3 size={18} />Completas</h3>
                            <strong>{pct(totals.completas, totals.total)}%</strong>
                            <p>{totals.completas} de {totals.total} fichas</p>
                        </div>
                        <div className="mk-m">
                            {medidores.map(([id, nome, feito]) => (
                                <button key={id} type="button" onClick={() => setFiltro(id)}>
                                    <span>{nome}<b>{totals.total - feito ? `faltam ${totals.total - feito}` : 'completo'}</b></span>
                                    <i><u style={{ width: `${pct(feito, totals.total)}%` }} /></i>
                                </button>
                            ))}
                        </div>
                    </div>
                    <p className="mk-dica">{pct(totals.unidadesCubo, totals.unidades)}% das rodas em estoque já mostram o cubo.</p>

                    <h2 className="mk-sub">Cubo ou anel por linha</h2>
                    <div className="mk-lns" role="group" aria-label="Linha">
                        <button type="button" aria-pressed={!line} className={cn(!line && 'mk-sel')} onClick={() => setLine(null)}>
                            <small>{groups.length}</small>Todas
                        </button>
                        {lines.map(l => (
                            <button key={l.line} type="button" aria-pressed={line === l.line} className={cn(line === l.line && 'mk-sel')} onClick={() => setLine(line === l.line ? null : l.line)}>
                                <small>{l.cubo}/{l.total}</small>{lineLabel(l.line)}
                                <i><u style={{ width: `${pct(l.cubo, l.total)}%` }} /></i>
                            </button>
                        ))}
                    </div>

                    <div className="mk-seis"><Filtros nome="Situação da ficha" value={filtro} onChange={setFiltro} itens={filtros} /></div>
                    <Busca value={query} onChange={setQuery} dica="Modelo, furação, aro ou código" />
                    <Interruptor on={onlyStock} onChange={setOnlyStock} nome="Só com estoque" icon={Boxes} />
                    <Abas nome="Ordem" value={ordem} onChange={setOrdem} itens={[{ id: 'modelo', nome: 'Por modelo' }, { id: 'estoque', nome: 'Por estoque' }]} />

                    {list.length === 0 && (filtro === 'todas' || filtro === 'completas' || q
                        ? <Vazio icon={SearchX} titulo="Nada encontrado" texto="Confira a busca e os filtros." />
                        : <Vazio icon={Check} titulo="Nada faltando" texto="Tudo preenchido por aqui." />)}
                    {list.length > 0 && <ul className="mk-li mk-prs">
                        {list.slice(0, limit).map(g => (
                            <GroupRow key={g.key} group={g} specs={specs} falta={falta(g)} status={status(g)} onOpen={w => setOpen({ group: g, wheel: w })} />
                        ))}
                    </ul>}
                    {list.length > limit && <button type="button" className="mk-line mk-mais" onClick={() => setLimit(l => l + PAGE)}>Mostrar mais ({list.length - limit})</button>}
                </>
            )}

            {open && (
                <Sheet title={`Ficha da ${open.group.model} ${open.group.furacao}`} className="mk-tall" onClose={() => setOpen(null)}>
                    <div className="mk-who">
                        <WheelPhoto wheel={open.wheel} className="mk-foto" />
                        <div><b>{open.wheel.descricao}</b><span className="mk-cod">{open.wheel.codigo}</span></div>
                    </div>
                    {open.group.aros.length > 1 && (
                        <Marcas nome="Aro" semVisto itens={open.group.aros.map(a => ({ id: a, nome: `Aro ${a}`, on: open.wheel.aro === a }))}
                            onToggle={a => setOpen({ ...open, wheel: open.group.wheels.find(w => w.aro === a)! })} />
                    )}
                    <FichaForm key={open.wheel.codigo} wheel={open.wheel} spec={findSpec(specs, open.wheel)} rings={rings}
                        onDone={changed => { setOpen(null); if (changed) void loadSpecs(); }} />
                </Sheet>
            )}
        </TelaAdmin>
    );
};

const Anel: React.FC<{ cor?: string }> = ({ cor }) => <i className="mk-anel" style={{ borderColor: cor }} />;

const FichaForm: React.FC<{ wheel: StockWheel; spec: WheelSpec | null; rings: Ring[]; onDone: (changed: boolean) => void }> = ({ wheel: w, spec, rings, onDone }) => {
    const f = useFicha({ wheel: w, spec, rings, onDone, defaultAll: true });
    const { novo, setNovo } = f;
    const [apagar, setApagar] = useState(false);
    const escolhido = medidaAnel(f.aneis);
    return (
        <>
            <h3>Vale para</h3>
            <Abas nome="Vale para" value={f.allAros ? 'todos' : 'um'} onChange={v => f.setAllAros(v === 'todos')} itens={[{ id: 'um', nome: `Só aro ${w.aro}` }, { id: 'todos', nome: 'Todos os aros' }]} />
            <Campo nome="Cubo (mm)" inputMode="decimal" placeholder="Ex: 72,6" value={f.cubo} onChange={f.setCubo} />
            <Marcas nome="Tipo de cubo" itens={[{ id: 'especifico', nome: 'Cubo específico', on: f.tipo === 'especifico' }, { id: 'anel', nome: 'Aberto para anel', on: f.tipo === 'anel' }]}
                onToggle={id => f.setTipo(f.tipo === id ? null : id as WheelSpec['cubo_tipo'])} />
            {f.tipo === 'anel' && <>
                <h3>Anel que acompanha</h3>
                <div className="mk-mcs" role="group" aria-label="Anel que acompanha">
                    {f.ringList.map(r => {
                        const on = escolhido != null && Math.abs(escolhido - r.medida) < 0.01;
                        return <button key={r.medida} type="button" aria-pressed={on} className={cn(on && 'mk-sel')} onClick={() => f.setAneis(on ? '' : mm(r.medida))}><Anel cor={CORES_ANEL[r.cor]?.hex} />{mm(r.medida)}</button>;
                    })}
                    {!novo && <button type="button" onClick={() => setNovo({ medida: '', cor: 'laranja' })}><Plus size={17} />Novo anel</button>}
                </div>
                {f.aneis && escolhido == null && <p className="mk-hint">Anterior: {f.aneis}</p>}
                {novo && (
                    <div className="mk-card">
                        <Campo nome="Furo do anel (mm)" inputMode="decimal" autoFocus placeholder="Ex: 57,1" value={novo.medida} onChange={medida => setNovo({ ...novo, medida })} />
                        <div className="mk-cores" role="group" aria-label="Cor do anel">
                            {Object.entries(CORES_ANEL).map(([k, c]) => (
                                <button key={k} type="button" aria-label={c.nome} aria-pressed={novo.cor === k} onClick={() => setNovo({ ...novo, cor: k })}><i style={{ background: c.hex }} /></button>
                            ))}
                        </div>
                        <div className="mk-two" style={{ margin: 0 }}>
                            <button type="button" className="mk-line" onClick={() => setNovo(null)}>Cancelar</button>
                            <button type="button" className="mk-line mk-sel" disabled={f.busy} onClick={f.addRing}>Cadastrar {CORES_ANEL[novo.cor]?.nome.toLowerCase()}</button>
                        </div>
                    </div>
                )}
            </>}
            <Campo nome="Carga máxima por roda (kg)" inputMode="numeric" placeholder="Ex: 650" value={f.carga} onChange={f.setCarga} />
            <h3>Assentamento</h3>
            <Marcas nome="Assentamento" itens={OPCOES_ASSENTAMENTO.map(k => ({ id: k, nome: <>{React.createElement(SeatIcons[k], { className: 'w-6 h-6' })}{ASSENTAMENTO[k]}</>, on: f.assento === k }))}
                onToggle={k => f.setAssento(f.assento === k ? null : k as WheelSpec['assentamento'])} />
            <div className="mk-end mk-envb2">
                {spec
                    ? <button type="button" className="mk-line mk-del" disabled={f.busy} onClick={() => setApagar(true)}><Trash2 size={19} />Apagar</button>
                    : <button type="button" className="mk-line" disabled={f.busy} onClick={() => onDone(false)}>Cancelar</button>}
                <button type="button" className="mk-go" disabled={f.busy} onClick={f.save}>{f.busy && <Loader2 size={20} className="animate-spin" />}Salvar ficha</button>
            </div>
            <ConfirmDialog onClose={() => setApagar(false)} config={apagar ? {
                title: 'Apagar a ficha técnica?', message: `${w.model} ${w.furacao} fica sem cubo, carga e assentamento.`,
                actions: [{ label: 'Apagar ficha', variant: 'danger', onClick: () => void f.remove() }, { label: 'Voltar', onClick: () => {} }],
            } : null} />
        </>
    );
};

const GroupRow: React.FC<{ group: Group; specs: WheelSpec[]; falta: Falta[]; status: string; onOpen: (w: StockWheel) => void }> = ({ group: g, specs, falta, status, onOpen }) => {
    const spec = findSpec(specs, g.main);
    const resumo = spec && (spec.cubo_tipo === 'anel'
        ? `Anel ${spec.aneis ?? '?'}`
        : spec.cubo != null ? `Cubo ${spec.cubo.toLocaleString('pt-BR')}` : null);
    return (
        <li className="mk-fic">
            <button type="button" onClick={() => onOpen(g.main)}>
                <WheelPhoto wheel={g.main} className="mk-foto" />
                <span className="mk-rd">
                    <b>{g.model} {g.furacao}</b>
                    <p><span>Aro {g.aros.join(', ')}</span><span>{g.units} {g.units === 1 ? 'roda' : 'rodas'}</span>{resumo && <span>{resumo}</span>}</p>
                    <p>{status === 'sem' ? <span className="mk-warn">Sem ficha</span>
                        : status === 'completa' ? <span className="mk-cer"><Check size={16} strokeWidth={3} />Completa</span>
                        : falta.map(x => <span key={x} className="mk-warn">Falta {FALTA_LABEL[x].toLowerCase()}</span>)}</p>
                </span>
                <span className={cn('mk-tag', status !== 'sem' && 'mk-of2')} style={{ marginTop: 0 }}>{status === 'sem' ? 'Preencher' : 'Editar'}</span>
            </button>
        </li>
    );
};
