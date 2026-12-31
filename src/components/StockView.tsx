import React, { useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, Check, ChevronDown, ChevronUp, CircleSlash, Images, Link2, Loader2, RefreshCw, Search, SearchX, Settings, Share2, SlidersHorizontal, X } from 'lucide-react';
import type { PriceTable } from '../lib/supabase';
import { lineLabel, modelName, StockKind, StockState, StockWheel } from '../utils/stockSearch';
import { cn } from '../utils';
import { GerandoArquivo, LogoCarregando } from './ui/LogoCarregando';
import { dataCurta } from '../services/homeSummary';
import { CarSheet } from './CarSheet';
import { PriceSheet } from './PriceSheet';
import { acabName, fmt, isDesktop, MAX_SHARE, MorePhotosBadge, STATES, StockModule, toggle, wheelLine, WheelPhoto } from './StockModule';
import type { ThemeMode } from './StockProfile';
import { AppShell, ShellMode } from './ui/AppShell';
import { Avisos, Sheet } from './ui/parts';

type Lista = React.Dispatch<React.SetStateAction<string[]>>;
type Opcoes = (readonly [string, number])[];

/** Tudo o que o StockModule entrega para o desenho do app interno */
export interface StockVisualProps {
    wheels: StockWheel[] | null; visible: StockWheel[]; results: StockWheel[]; error: boolean; updatedAt: string | null;
    hasMore: boolean; sentinel: React.RefObject<HTMLDivElement | null>; retry: () => void;
    kind: StockKind; switchKind: (k: StockKind) => void; view: 'stock' | 'precos' | 'carros'; openView: (v: 'precos' | 'carros') => void;
    prices: boolean; showPrices: boolean; hideQty: boolean; noun: Record<'one' | 'many' | 'none' | 'hint' | 'sel' | 'sels', string>;
    priceTable: PriceTable | null; deferredQuery: string;
    query: string; setQuery: (q: string) => void; hasFilters: boolean; clearAll: () => void; peek: boolean; setPeek: (v: boolean) => void;
    aroChips: string[]; activeAros: Set<string>; onAro: (a: string) => void; furaChips: string[]; activeFuras: Set<string>; onFura: (f: string) => void;
    state: StockState | 'ALL'; setState: (s: StockState | 'ALL') => void;
    filtersOpen: boolean; setFiltersOpen: (v: boolean) => void; panelCount: number; clearPanel: () => void;
    lineOptions: Opcoes; lines: string[]; setLines: Lista; acabOptions: Opcoes; acabs: string[]; setAcabs: Lista; etOptions: Opcoes; ets: string[]; setEts: Lista;
    situacao: '' | 'em' | 'fora'; setSituacao: (s: '' | 'em' | 'fora') => void; emLinha: number; foraDeLinha: number;
    onlyStock: boolean; setOnlyStock: (v: boolean) => void;
    picked: string[]; showAll: () => void; showTop: boolean; setZoom: (w: StockWheel) => void; openAjustes: () => void;
    theme: ThemeMode; setTheme: (t: ThemeMode) => void;
    selecting: boolean; setSelecting: (v: boolean) => void; exitSelecting: () => void; selected: string[]; selectedPhotos: number; preparing: boolean;
    toggleSelect: (w: StockWheel) => void; sendLink: (codes?: string[]) => void; sendSelected: () => void;
    selectedWheels: StockWheel[]; semFoto: (codigo: string) => boolean;
    ajustes: React.ReactNode; fotoAmpliada: React.ReactNode;
    /** PDF sendo gerado: fotos já buscadas */
    gerando: { feito: number; total: number } | null; esconderGerando: () => void;
}
export type StockVisual = React.ComponentType<StockVisualProps>;

/** Sem ",00" quando o preço é redondo */
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });

/** Saldo por filial. Com roda com defeito (fora do número) fica amarela e abre o total ao tocar */
const Filiais: React.FC<{ wheel: StockWheel; focus: StockState | 'ALL' }> = ({ wheel: w, focus }) => {
    const [aberta, setAberta] = useState<StockState | null>(null);
    const defeito = (id: StockState) => w.extra?.[id]?.d || 0;
    const boas = aberta ? w.qty[aberta] || 0 : 0;
    return (
        <>
            <div className="mk-q3">
                {STATES.map(({ id, Flag }) => {
                    const n = w.qty[id], d = defeito(id);
                    const cls = cn(focus === id && 'mk-foco', d > 0 && 'mk-def', n === 0 && d === 0 && 'mk-z');
                    const conteudo = <><Flag className="mk-flag" /><strong className={cn(n > 999 ? 'mk-mil' : n > 99 && 'mk-cem')}>{fmt(n)}</strong>{d > 0 && (aberta === id ? <ChevronUp size={12} strokeWidth={3} /> : <ChevronDown size={12} strokeWidth={3} />)}</>;
                    return d > 0
                        ? <button key={id} type="button" className={cls} aria-expanded={aberta === id} aria-label={`${id}: ${fmt(n)} boas, ${fmt(d)} com defeito`} onClick={e => { e.stopPropagation(); setAberta(aberta === id ? null : id); }}>{conteudo}</button>
                        : <span key={id} className={cls}><span className="mk-sr">{id}</span>{conteudo}</span>;
                })}
            </div>
            {aberta && defeito(aberta) > 0 && (
                <p className="mk-defp">{aberta}: total {fmt(boas + defeito(aberta))}, {fmt(boas)} {boas === 1 ? 'boa' : 'boas'} e {fmt(defeito(aberta))} com defeito</p>
            )}
        </>
    );
};

const Cartao: React.FC<{ wheel: StockWheel; focus: StockState | 'ALL'; hideQty: boolean; selecting: boolean; selected: boolean; onPhoto: (w: StockWheel) => void; onToggle: (w: StockWheel) => void }> = React.memo(
    ({ wheel: w, focus, hideQty, selecting, selected, onPhoto, onToggle }) => (
        <li className={cn('mk-ec', selecting && 'mk-esc', selected && 'mk-marc')} onClick={selecting ? () => onToggle(w) : undefined}>
            {/* div e não button: dentro de botão o iPad/iPhone não deixa segurar e arrastar a foto */}
            <div role="button" tabIndex={0} className="mk-ef" aria-pressed={selecting ? selected : undefined}
                aria-label={selecting ? `Selecionar ${w.descricao}` : `Ampliar foto de ${w.descricao}`}
                onClick={selecting ? undefined : () => onPhoto(w)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (selecting) onToggle(w); else onPhoto(w); } }}>
                <WheelPhoto wheel={w} className="w-full h-full" />
                {selecting ? <span className="mk-ck">{selected && <Check size={18} strokeWidth={3} />}</span> : <MorePhotosBadge codigo={w.codigo} />}
            </div>
            <div className="mk-rd">
                <b>{w.kind === 'pneu' ? `${modelName(w.model)} ${w.acabamento || 'Pneu'}`.trim() : wheelLine(w)}</b>
                {w.foraDeLinha && <span className="mk-fl">Fora de linha</span>}
                {w.preco && !hideQty && <p><strong>{brl(w.preco.jogo)}</strong><span>jogo</span><span>{brl(w.preco.unit)} un</span></p>}
                {!hideQty && <Filiais wheel={w} focus={focus} />}
            </div>
        </li>
    )
);

const StockView = ({ onBackToMenu, onNavigate, ...v }: StockVisualProps & { onBackToMenu: () => void; onNavigate: (m: ShellMode) => void }) => {
    const comMouse = () => window.matchMedia('(hover: hover)').matches;
    // O mouse em cima já abre: o clique logo em seguida não pode fechar
    const abriuEm = useRef(0);
    const digitando = () => document.activeElement?.tagName === 'INPUT';
    const velho = !!v.updatedAt && Date.now() - new Date(v.updatedAt).getTime() > 2 * 24 * 3600 * 1000;
    const quando = dataCurta(v.updatedAt);
    const escuro = v.theme === 'dark' || (v.theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const abas = [
        ['Rodas', !v.prices && v.kind === 'roda', () => v.switchKind('roda')],
        ['Pneus', !v.prices && v.kind === 'pneu', () => v.switchKind('pneu')],
        ...(v.showPrices ? [['Preços', v.view === 'precos', () => v.openView('precos')] as const] : []),
        ['Carros', v.view === 'carros', () => v.openView('carros')],
    ] as const;
    const enviar = v.wheels && !v.selecting && !v.prices && (
        <button type="button" className="mk-go" onClick={() => v.setSelecting(true)} aria-label={`Escolher ${v.noun.many} para enviar`}><Share2 size={21} />Enviar</button>
    );
    const etiquetas: [string, string, () => void][] = [
        ...v.lines.map(l => [`l${l}`, lineLabel(l), () => v.setLines(x => toggle(x, l))] as [string, string, () => void]),
        ...v.acabs.map(a => [`a${a}`, acabName(a) ? `${a}, ${acabName(a)}` : a, () => v.setAcabs(x => toggle(x, a))] as [string, string, () => void]),
        ...v.ets.map(e => [`e${e}`, e ? `ET ${e}` : 'Sem ET', () => v.setEts(x => toggle(x, e))] as [string, string, () => void]),
        ...(v.situacao ? [['s', v.situacao === 'fora' ? 'Fora de linha' : 'Em linha', () => v.setSituacao('')] as [string, string, () => void]] : []),
        ...(v.onlyStock ? [['o', 'Só com estoque', () => v.setOnlyStock(false)] as [string, string, () => void]] : []),
    ];
    const opcao = (chave: string, on: boolean, tocar: () => void, nome: React.ReactNode, n: number) => (
        <button key={chave} type="button" className={cn(on && 'mk-sel')} aria-pressed={on} onClick={tocar}>{nome}<small>{fmt(n)}</small></button>
    );

    return (<>
        <AppShell active="stock" onNavigate={onNavigate} tema={{ dark: escuro, setDark: d => v.setTheme(d ? 'dark' : 'light') }} acao={enviar}>
            <Avisos />
            <div className="mk-ebar"
                onMouseEnter={() => { if (comMouse()) { if (!v.peek) abriuEm.current = Date.now(); v.setPeek(true); } }}
                onMouseLeave={() => { if (comMouse() && !digitando()) v.setPeek(false); }}>
                <div className="mk-top">
                    <button type="button" className="mk-back" onClick={onBackToMenu} aria-label="Voltar ao Início"><ArrowLeft size={26} /></button>
                    <div className="mk-ttl">
                        <h1>Estoque</h1>
                        {quando && <p className={cn(velho && 'mk-warn')}>Atualizado {quando}{velho && ', pode estar velho'}</p>}
                    </div>
                    {!v.prices && (
                        <button type="button" className={cn('mk-ic', v.panelCount > 0 && 'mk-sel')} onClick={() => v.setFiltersOpen(true)} aria-label={v.panelCount ? `Filtros, ${v.panelCount} ligados` : 'Filtros'}>
                            <SlidersHorizontal size={21} />{v.panelCount > 0 && <b>{v.panelCount}</b>}<span>Filtros</span>
                        </button>
                    )}
                    <button type="button" className="mk-ic" onClick={v.openAjustes} aria-label="Ajustes do Estoque"><Settings size={21} /></button>
                </div>
                <div className="mk-tabs" role="tablist" style={{ gridTemplateColumns: `repeat(${abas.length}, 1fr)` }}>
                    {abas.map(([nome, on, abrir]) => <button key={nome} type="button" role="tab" aria-selected={on} className={cn(on && 'mk-sel')} onClick={abrir}>{nome}</button>)}
                </div>
                {v.view !== 'carros' && (
                    <label className="mk-in">
                        <Search size={21} /><span className="mk-sr">Buscar</span>
                        <input value={v.query} onChange={e => v.setQuery(e.target.value)}
                            placeholder={v.prices ? 'Ex: M30, aro 18, polida' : v.kind === 'pneu' ? 'Ex: 15 205/60 ou linha' : 'Ex: 14 15 4x100 ou modelo'}
                            inputMode="search" enterKeyHint="search" autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false}
                            onFocus={() => v.setPeek(true)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
                        {v.hasFilters && <button type="button" onClick={v.clearAll} aria-label="Limpar busca e filtros"><X size={20} /></button>}
                    </label>
                )}
                {etiquetas.length > 0 && !v.prices && (
                    <div className="mk-etq">{etiquetas.map(([k, nome, tirar]) => <button key={k} type="button" onClick={tirar} aria-label={`Tirar filtro ${nome}`}>{nome}<X size={16} /></button>)}</div>
                )}

                {/* Aro, furação e filial: abre por cima da lista e fecha ao rolar */}
                {!v.prices && (
                    <div className={cn('mk-puxa', v.peek && 'on')}>
                        <div className="mk-faixa" inert={!v.peek}>
                            <div>
                                {([['Aro', v.aroChips, v.activeAros, v.onAro], [v.kind === 'pneu' ? 'Medida' : 'Furação', v.furaChips, v.activeFuras, v.onFura]] as const).map(([nome, itens, ativos, tocar]) => itens.length > 0 && (
                                    <div key={nome} className="mk-lr"><small>{nome}</small><div>
                                        {itens.map(i => <button key={i} type="button" className={cn(ativos.has(i) && 'mk-sel')} aria-pressed={ativos.has(i)} onClick={() => tocar(i)}>{nome === 'Aro' ? i : i.toLowerCase()}</button>)}
                                    </div></div>
                                ))}
                                <div className="mk-lr mk-lf">
                                    {!v.hideQty && <div>{(['ALL', ...STATES.map(s => s.id)] as const).map(id => {
                                        const s = STATES.find(x => x.id === id);
                                        return <button key={id} type="button" className={cn(v.state === id && 'mk-sel')} aria-pressed={v.state === id} onClick={() => v.setState(id)}>{s && <s.Flag className="mk-flag" />}{s ? s.label : 'Todos'}</button>;
                                    })}</div>}
                                    {v.hasFilters && <button type="button" className="mk-lp" onClick={v.clearAll}>Limpar</button>}
                                </div>
                            </div>
                        </div>
                        <button type="button" className="mk-aba" aria-expanded={v.peek} onClick={() => v.setPeek(!v.peek || Date.now() - abriuEm.current < 400)}>
                            {v.peek ? <><ChevronUp size={17} />Esconder</> : <><ChevronDown size={17} />{v.kind === 'pneu' ? 'Aro e medida' : 'Aro e furação'}</>}
                        </button>
                    </div>
                )}
            </div>

            {v.prices ? (
                <div className="mk-old mk-larg">{v.view === 'precos' ? <PriceSheet query={v.deferredQuery} table={v.priceTable} /> : <CarSheet />}</div>
            ) : (
                <div className={cn('mk-elist', v.selecting && 'mk-comp')}>
                    {!v.wheels && !v.error && <LogoCarregando texto="Carregando o estoque" />}
                    {v.picked.length > 0 && v.wheels && (
                        <div className="mk-note"><div style={{ flex: 1 }}>Só o que veio no link<small>{v.results.length} {v.results.length === 1 ? v.noun.one : v.noun.many}</small></div><button type="button" className="mk-line" style={{ width: 'auto' }} onClick={v.showAll}>Ver tudo</button></div>
                    )}
                    {v.error && (
                        <div className="mk-empty"><span><CircleSlash size={44} /></span><h2>Não deu para carregar o estoque</h2><p>Veja a internet e tente de novo.</p>
                            <button type="button" className="mk-line" onClick={v.retry}><RefreshCw size={20} />Tentar de novo</button></div>
                    )}
                    {v.wheels && v.results.length === 0 && (
                        <div className="mk-empty"><span><SearchX size={44} /></span><h2>{v.noun.none}</h2><p>{v.noun.hint}{v.onlyStock && !v.hideQty && ', ou tire o "Só com estoque"'}.</p>
                            {v.hasFilters && <button type="button" className="mk-line" onClick={v.clearAll}>Limpar filtros</button>}</div>
                    )}
                    {v.visible.length > 0 && (
                        <ul className="mk-ecs">{v.visible.map(w => (
                            <Cartao key={w.codigo} wheel={w} focus={v.state} hideQty={v.hideQty} selecting={v.selecting} selected={v.selecting && v.selected.includes(w.codigo)} onPhoto={v.setZoom} onToggle={v.toggleSelect} />
                        ))}</ul>
                    )}
                    {v.hasMore && <div ref={v.sentinel} style={{ height: 64 }} />}
                </div>
            )}

            {enviar && <div className="mk-envb"><span>{fmt(v.results.length)} {v.results.length === 1 ? v.noun.one : v.noun.many}</span>{enviar}</div>}
            {v.showTop && !v.selecting && <button type="button" className="mk-up" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Voltar ao topo"><ArrowUp size={23} /></button>}

            {v.selecting && (
                <div className="mk-envio" role="region" aria-label="Enviar">
                    <div>
                        <p>{v.selected.length === 0
                            ? <><b>Toque nas {v.kind === 'pneu' ? 'fotos dos pneus' : 'rodas'} para escolher</b><small>ou mande o link</small></>
                            : <><b>{v.selected.length} {v.selected.length === 1 ? v.noun.sel : v.noun.sels}</b><small>{v.selectedPhotos} com foto, máximo {MAX_SHARE}</small></>}</p>
                        {v.selectedWheels.length > 0 && (
                            <div className="mk-prev">{v.selectedWheels.map(w => (
                                <button key={w.codigo} type="button" onClick={() => v.toggleSelect(w)} aria-label={`Tirar ${w.descricao}`}>
                                    <WheelPhoto wheel={w} className="w-full h-full" />
                                    {v.semFoto(w.codigo) && <em>Sem foto</em>}
                                    <i><X size={13} strokeWidth={3} /></i>
                                </button>
                            ))}</div>
                        )}
                        <div className="mk-envb2">
                            <button type="button" className="mk-line" onClick={v.exitSelecting}>Cancelar</button>
                            {v.selected.length === 0
                                ? <button type="button" className="mk-go" onClick={() => v.sendLink()}><Link2 size={20} />{isDesktop() ? 'Copiar link' : 'Link'}{v.hasFilters ? ` desta busca (${fmt(v.results.length)})` : ' do catálogo'}</button>
                                : <>
                                    <button type="button" className="mk-line" onClick={() => v.sendLink(v.selected)}><Link2 size={20} />{isDesktop() ? 'Copiar link' : 'Link'}</button>
                                    <button type="button" className="mk-go" onClick={v.sendSelected} disabled={v.preparing}>{v.preparing ? <><Loader2 size={20} className="mk-spin" />Preparando</> : <><Images size={20} />Fotos</>}</button>
                                </>}
                        </div>
                    </div>
                </div>
            )}

            {v.filtersOpen && (
                <Sheet title="Filtros" onClose={() => v.setFiltersOpen(false)}>
                    <div className="mk-groups">
                        {v.kind === 'roda' && <>
                            <div><h3>Linha</h3><div>{v.lineOptions.map(([l, n]) => opcao(l, v.lines.includes(l), () => v.setLines(x => toggle(x, l)), lineLabel(l), n))}</div></div>
                            <div><h3>Acabamento</h3><div>{v.acabOptions.map(([a, n]) => opcao(a, v.acabs.includes(a), () => v.setAcabs(x => toggle(x, a)), <>{a}{acabName(a) && <small>{acabName(a).toLowerCase()}</small>}</>, n))}</div></div>
                            <div><h3>ET</h3><div>{v.etOptions.map(([e, n]) => opcao(e, v.ets.includes(e), () => v.setEts(x => toggle(x, e)), e ? `ET ${e}` : 'Sem ET', n))}</div></div>
                            {(v.foraDeLinha > 0 || v.situacao) && <div><h3>Situação</h3><div>
                                {opcao('em', v.situacao === 'em', () => v.setSituacao(v.situacao === 'em' ? '' : 'em'), 'Em linha', v.emLinha)}
                                {opcao('fora', v.situacao === 'fora', () => v.setSituacao(v.situacao === 'fora' ? '' : 'fora'), 'Fora de linha', v.foraDeLinha)}
                            </div></div>}
                        </>}
                        {!v.hideQty && <div><h3>Estoque</h3><div><button type="button" className={cn(v.onlyStock && 'mk-sel')} aria-pressed={v.onlyStock} onClick={() => v.setOnlyStock(!v.onlyStock)}>Só com estoque</button></div></div>}
                    </div>
                    <div className="mk-end mk-envb2">
                        <button type="button" className="mk-line" onClick={v.clearPanel}>Limpar</button>
                        <button type="button" className="mk-go" onClick={() => { v.setFiltersOpen(false); window.scrollTo({ top: 0 }); }}>Ver {fmt(v.results.length)} {v.results.length === 1 ? v.noun.one : v.noun.many}</button>
                    </div>
                </Sheet>
            )}

            <div className="mk-old">{v.ajustes}</div>
        </AppShell>
        {/* Fora da moldura: parte dela vira a imagem mandada ao cliente, então não pega a letra nem as cores daqui */}
        {v.fotoAmpliada}
        {v.gerando && <GerandoArquivo {...v.gerando} onEsconder={v.esconderGerando} />}
    </>);
};

/** Estoque do app interno: a lógica é a mesma dos sites (StockModule), só o desenho é outro */
export const StockInterno: React.FC<{ onBackToMenu: () => void; onNavigate: (m: ShellMode) => void }> = ({ onBackToMenu, onNavigate }) => {
    // Fixo: um componente novo a cada desenho perderia o foco da busca
    const ir = useRef({ onBackToMenu, onNavigate });
    ir.current = { onBackToMenu, onNavigate };
    const [Visual] = useState<StockVisual>(() => (p: StockVisualProps) => <StockView {...p} onBackToMenu={() => ir.current.onBackToMenu()} onNavigate={m => ir.current.onNavigate(m)} />);
    return <StockModule onBackToMenu={onBackToMenu} Visual={Visual} />;
};
