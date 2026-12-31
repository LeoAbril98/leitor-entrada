import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, Cloud, CloudUpload, Loader2, Package, Pencil, Plus, RefreshCw, Search, Send, ShoppingCart, Trash2, TriangleAlert, Truck } from 'lucide-react';
import toast from 'react-hot-toast';
import { getInventoryWithStateStock } from '../lib/supabase';
import { fetchAndSyncRomaneios, getRomaneios, type Romaneio } from '../services/romaneioService';
import { getSCLoadItems, sendSCLoadOrder, type LoadOrderOrigin, type SCOrderItem } from '../services/scLoadOrderService';
import { SCOrderQuantityModal } from './SCOrderQuantityModal';
import { FlagSC, FlagSP } from './StateFlags';
import { AppShell, ShellMode } from './ui/AppShell';
import { Avisos, Sheet, Stripes, Thumb, useTabela } from './ui/parts';
import { BotaoTopo, Busca, Filtros, Interruptor, Topo, Vazio } from './ui/campos';
import { cn } from '../utils';
import { LogoCarregando } from './ui/LogoCarregando';
import { OrderSentConfirmation } from './OrderSentConfirmation';
import { matchesSearchTerms } from '../utils/wheelVariations';
import { matchesStockFilter, type StockFilter } from '../utils/stockFilters';

import { useLoadOrderDraft } from '../hooks/useLoadOrderDraft';

export function SCLoadOrderModule({ onBack, onNavigate, origem = 'SC' }: { onBack: () => void; onNavigate: (mode: ShellMode) => void; origem?: LoadOrderOrigin }) {
    const { draft, setDraft, status: draftStatus, restoring, retry: retryDraft } = useLoadOrderDraft(origem);
    const [loads, setLoads] = useState<Romaneio[]>(() => getRomaneios().filter(load => load.tipo === origem));
    const [selectedId, setSelectedId] = useState(() => draft?.cargaId || '');
    const [stockPR, setStockPR] = useState(new Map<string, number>());
    const [stockSC, setStockSC] = useState(new Map<string, number>());
    const [scStockAvailable, setSCStockAvailable] = useState(false);
    const [stockUpdatedPR, setStockUpdatedPR] = useState<string | null>(null);
    const [stockUpdatedSC, setStockUpdatedSC] = useState<string | null>(null);
    const [stockFilter, setStockFilter] = useState<StockFilter>('all');
    const [onlyOrdered, setOnlyOrdered] = useState(false);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [activeItem, setActiveItem] = useState<SCOrderItem | null>(null);
    const [reviewing, setReviewing] = useState(false);
    const [sending, setSending] = useState(false);
    const [sentLoadNumber, setSentLoadNumber] = useState<string | null>(null);
    const [resumeChoiceMade, setResumeChoiceMade] = useState(false);
    const sendingRef = useRef(false);
    const [escolhendo, setEscolhendo] = useState(false);
    const tabela = useTabela();
    const needsResumeChoice = !restoring && !resumeChoiceMade && !!draft?.itens.length;

    const refresh = async () => {
        setLoading(true); setError('');
        try {
            const [romaneios, stock] = await Promise.all([fetchAndSyncRomaneios(), getInventoryWithStateStock()]);
            const scLoads = romaneios.filter(load => load.tipo === origem);
            setLoads(scLoads);
            setSelectedId(current => scLoads.some(item => item.id === current) || draft?.itens.length ? current : scLoads[0]?.id || '');
            setStockPR(stock.prMap); setStockSC(origem === 'CM' ? stock.cmMap : stock.scMap);
            setSCStockAvailable(origem === 'CM' ? stock.cmStockAvailable : stock.scStockAvailable);
            setStockUpdatedPR(stock.stockUpdatedPR); setStockUpdatedSC(origem === 'CM' ? stock.stockUpdatedCM : stock.stockUpdatedSC);
        } catch {
            setError('Não foi possível atualizar as cargas e os estoques.');
        } finally { setLoading(false); }
    };
    useEffect(() => { void refresh(); }, []);
    useEffect(() => { if (draft?.cargaId) setSelectedId(draft.cargaId); }, [draft?.cargaId]);
    useEffect(() => {
        if (!restoring && !draft?.itens.length) setResumeChoiceMade(true);
    }, [restoring, draft?.itens.length]);

    const load = loads.find(item => item.id === selectedId);
    const items = useMemo(() => load ? getSCLoadItems(load) : [], [load]);
    const total = draft?.itens.reduce((sum, item) => sum + item.quantidade, 0) || 0;
    const quantityFor = (codigo: string) => draft?.itens.find(item => item.codigo === codigo)?.quantidade || 0;
    const palavras = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const naBusca = (item: { codigo: string; descricao: string }) =>
        matchesSearchTerms(palavras, item.descricao, t => `${item.codigo} ${item.descricao}`.toLowerCase().includes(t));
    const visibleItems = items.filter(item => naBusca(item) &&
        matchesStockFilter(stockFilter, stockPR.get(item.codigo) ?? 0, scStockAvailable ? stockSC.get(item.codigo) ?? 0 : null) &&
        (!onlyOrdered || quantityFor(item.codigo) > 0));

    const changeQuantity = (item: SCOrderItem, quantity: number) => {
        if (!Number.isSafeInteger(quantity) || quantity < 0 || sendingRef.current || restoring || needsResumeChoice) return false;
        const currentItem = items.find(row => row.codigo === item.codigo) || item;
        if (quantity > currentItem.quantidadeCarga) {
            toast.error(`Esta roda tem apenas ${currentItem.quantidadeCarga} unidades no caminhão.`);
            return false;
        }
        if (!load && !draft) return false;
        setDraft(current => {
            const remaining = current?.itens.filter(row => row.codigo !== item.codigo) || [];
            const next = quantity > 0 ? [...remaining, { ...currentItem, quantidade: quantity }] : remaining;
            if (!next.length) return null;
            return {
                id: crypto.randomUUID(), dataCriacao: new Date().toISOString(), origem,
                cargaId: current?.cargaId || load!.id,
                cargaNumero: current?.cargaNumero || load!.numero,
                itens: next.sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR', { numeric: true }))
            };
        });
        return true;
    };
    const send = async () => {
        if (!draft?.itens.length || sendingRef.current || restoring || needsResumeChoice) return;
        if (load && draft.itens.some(item => item.quantidade > (items.find(row => row.codigo === item.codigo)?.quantidadeCarga ?? 0))) {
            toast.error('A quantidade na carga mudou. Revise as quantidades pedidas antes de enviar.');
            return;
        }
        sendingRef.current = true; setSending(true);
        try {
            const order = await sendSCLoadOrder(draft);
            if (order.email?.estado === 'enviado') toast.success('Pedido salvo e e-mail enviado.');
            else if (order.email && order.email.estado !== 'desativado') {
                toast(order.email.mensagem || 'Pedido salvo. Confira o envio por e-mail na Administração.', { duration: 8000 });
            }
            toast.dismiss('sc-order-send-error');
            setDraft(null); setReviewing(false);
            setSentLoadNumber(draft.cargaNumero);
        } catch (err) {
            toast.error(`${err instanceof Error ? err.message : 'Falha no envio.'} Seu pedido continua salvo neste aparelho.`, { duration: 6000, id: 'sc-order-send-error' });
        } finally { sendingRef.current = false; setSending(false); }
    };
    const nomeOrigem = origem === 'CM' ? 'Campinas' : 'Santa Catarina';
    const Bandeira = origem === 'CM' ? FlagSP : FlagSC;
    const daBusca = items.filter(item => naBusca(item) && (!onlyOrdered || quantityFor(item.codigo) > 0));
    const conta = (filtro: StockFilter) => daBusca.filter(item => matchesStockFilter(filtro, stockPR.get(item.codigo) ?? 0, scStockAvailable ? stockSC.get(item.codigo) ?? 0 : null)).length;
    const estoqueOrigem = (codigo: string) => scStockAvailable ? stockSC.get(codigo) ?? 0 : null;
    const travaCarga = !!draft?.itens.length || sending || loading || restoring;
    const modelos = draft?.itens.length || 0;
    const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

    const botaoPedir = (item: SCOrderItem) => {
        const quantity = quantityFor(item.codigo);
        return (
            <button type="button" className={cn('mk-pe', quantity > 0 && 'mk-sel')} disabled={sending || restoring} onClick={() => setActiveItem(item)}
                aria-label={quantity ? `Mudar ${item.descricao}: ${quantity} pedidas` : `Pedir ${item.descricao}`}>
                {quantity ? <>{quantity}<Pencil size={16} /></> : <><Plus size={19} />Pedir</>}
            </button>
        );
    };
    const abrirRevisao = () => setReviewing(true);
    const semRevisao = sending || restoring || needsResumeChoice || !modelos;

    const nav = (
        <nav className="mk-nav mk-nav-acao mk-nav-ped" aria-label="Atalhos">
            <button type="button" onClick={onBack} disabled={sending} aria-label="Voltar ao Romaneio"><ArrowLeft size={23} />Voltar</button>
            <button type="button" onClick={refresh} disabled={loading || sending}><RefreshCw size={23} className={cn(loading && 'animate-spin')} />Atualizar</button>
            <button type="button" className="mk-go" onClick={abrirRevisao} disabled={semRevisao} aria-label={`Revisar e enviar o pedido, ${plural(total, 'roda', 'rodas')}`}><ShoppingCart size={20} />Revisar {total}</button>
        </nav>
    );

    return (
        <AppShell active="romaneio" onNavigate={mode => { if (!sending) onNavigate(mode); }} nav={nav}>
            <Avisos />
            <Topo titulo={`Pedir rodas de ${origem}`} texto={load ? load.titulo : nomeOrigem} onBack={onBack} voltar="Voltar ao Romaneio" travado={sending} dentro>
                <BotaoTopo icon={RefreshCw} nome="Atualizar" onClick={refresh} disabled={loading || sending} girando={loading} />
                <button type="button" className="mk-go mk-desk mk-fin" onClick={abrirRevisao} disabled={semRevisao}><ShoppingCart size={19} />Revisar pedido, {plural(total, 'roda', 'rodas')}</button>
            </Topo>

            <div className="mk-cab mk-pedcab">
                <button type="button" className="mk-local mk-red mk-carga" disabled={travaCarga} onClick={() => setEscolhendo(true)} aria-label={`Carga ${origem}: ${draft?.cargaNumero || load?.numero || 'nenhuma'}. Trocar`}>
                    <Stripes /><Bandeira className="mk-flag" />
                    <span><small>{nomeOrigem}</small><strong>{load?.numero || draft?.cargaNumero || 'Sem carga'}</strong></span>
                    {!draft?.itens.length && <em>Trocar<ChevronDown size={19} /></em>}
                </button>
                <div className={cn('mk-note', draftStatus === 'offline' && 'mk-yel')} role="status">
                    {draftStatus === 'offline' ? <TriangleAlert size={22} /> : draftStatus === 'saving' ? <CloudUpload size={22} /> : draftStatus === 'loading' ? <Loader2 size={22} className="animate-spin" /> : <Cloud size={22} />}
                    <div>
                        {draftStatus === 'loading' ? 'Procurando pedido salvo' : draftStatus === 'saving' ? 'Salvando na nuvem' : draftStatus === 'offline' ? 'Salvo só neste aparelho' : draft ? 'Pedido salvo na nuvem' : 'Nenhum pedido começado'}
                        <Datas pr={stockUpdatedPR} sc={stockUpdatedSC} scAvailable={scStockAvailable} origem={origem} />
                    </div>
                    {draftStatus === 'offline' && <button type="button" onClick={retryDraft}>Tentar de novo</button>}
                </div>
            </div>
            {!!draft?.itens.length && !loading && loads.length > 1 && <p className="mk-hint mk-dica">Para trocar de carga, envie este pedido ou tire as rodas dele.</p>}

            {error && <div role="alert" className="mk-note mk-yel"><TriangleAlert size={22} /><div>{error}</div><button type="button" onClick={refresh}>Tentar de novo</button></div>}
            {loading && !load && <LogoCarregando texto="Carregando cargas e estoques" />}
            {!loading && !load && (draft
                ? <Vazio icon={Truck} titulo="Esta carga não está mais disponível" texto="O pedido salvo ainda pode ser revisado e enviado." />
                : <Vazio icon={Truck} titulo={`Nenhuma carga de ${nomeOrigem}`} texto="Quando a Administração importar uma carga, ela aparece aqui." />)}

            {load && (
                <>
                    <Filtros nome="Filtrar pelo estoque" value={stockFilter} onChange={setStockFilter} itens={[
                        { id: 'all', nome: 'Todas', n: conta('all') },
                        { id: 'sc', nome: `Tem em ${origem}`, n: conta('sc') },
                        { id: 'pr', nome: 'Tem no PR', n: conta('pr') },
                        { id: 'none', nome: 'Sem estoque', n: conta('none') },
                    ]} />
                    <div className="mk-pedbus">
                        <Busca value={search} onChange={setSearch} dica="Buscar roda ou código" />
                        <Interruptor on={onlyOrdered} onChange={setOnlyOrdered} nome="Só as pedidas" />
                    </div>
                    {!visibleItems.length && <Vazio icon={Search} titulo="Nenhuma roda encontrada" />}
                    {visibleItems.length > 0 && !tabela && (
                        <ul className="mk-li mk-cnt">
                            {visibleItems.map(item => {
                                const sc = estoqueOrigem(item.codigo), pr = stockPR.get(item.codigo) ?? 0;
                                return (
                                    <li key={item.codigo}>
                                        <Thumb descricao={item.descricao} codigo={item.codigo} />
                                        <div className="mk-rd">
                                            <b>{item.descricao}</b><span className="mk-cod">{item.codigo}</span>
                                            <div className="mk-tres">
                                                <div><small>Na carga</small><strong>{item.quantidadeCarga}</strong></div>
                                                <div><small>{origem}</small><strong className={cn(sc === 0 && 'mk-warn')}>{sc ?? '-'}</strong></div>
                                                <div><small>PR</small><strong className={cn(pr <= 0 && 'mk-warn')}>{pr}</strong></div>
                                                {botaoPedir(item)}
                                            </div>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                    {visibleItems.length > 0 && tabela && (
                        <table className="mk-tb mk-tbp">
                            <thead><tr><th>Roda</th><th>Na carga</th><th>Estoque {origem}</th><th>Estoque PR</th><th>Pedido</th></tr></thead>
                            <tbody>{visibleItems.map(item => {
                                const sc = estoqueOrigem(item.codigo), pr = stockPR.get(item.codigo) ?? 0;
                                return (
                                    <tr key={item.codigo}>
                                        <td><div><Thumb descricao={item.descricao} codigo={item.codigo} /><div className="mk-rd"><b>{item.descricao}</b><span className="mk-cod">{item.codigo}</span></div></div></td>
                                        <td className="mk-big">{item.quantidadeCarga}</td>
                                        <td className={cn('mk-big', sc === 0 && 'mk-warn')}>{sc ?? '-'}</td>
                                        <td className={cn('mk-big', pr <= 0 && 'mk-warn')}>{pr}</td>
                                        <td>{botaoPedir(item)}</td>
                                    </tr>
                                );
                            })}</tbody>
                        </table>
                    )}
                </>
            )}

            {escolhendo && (
                <Sheet title={`Escolher a carga de ${origem}`} onClose={() => setEscolhendo(false)}>
                    {!loads.length && <Vazio icon={Truck} titulo={`Nenhuma carga de ${nomeOrigem}`} />}
                    <ul className="mk-li mk-menu">{loads.map(item => (
                        <li key={item.id}><button type="button" className="mk-opt" aria-pressed={item.id === selectedId} onClick={() => { setSelectedId(item.id); setEscolhendo(false); }}>
                            <span><Bandeira className="mk-flag" /></span><div><b>{item.numero}</b><small>{item.titulo}</small></div>{item.id === selectedId && <Check size={22} strokeWidth={3} />}
                        </button></li>
                    ))}</ul>
                </Sheet>
            )}

            {needsResumeChoice && (
                <Sheet title="Tem um pedido começado">
                    <p className="mk-hint">Carga {draft?.cargaNumero}: {plural(modelos, 'modelo', 'modelos')}, {plural(total, 'roda ainda não enviada', 'rodas ainda não enviadas')}.</p>
                    <div className="mk-pilha">
                        <button type="button" className="mk-go" onClick={() => setResumeChoiceMade(true)}><Pencil size={20} />Continuar pedido</button>
                        <button type="button" className="mk-line mk-del" onClick={() => { setDraft(null); setOnlyOrdered(false); setResumeChoiceMade(true); }}><Trash2 size={19} />Começar do zero</button>
                    </div>
                </Sheet>
            )}

            {reviewing && (
                <Sheet title={`Revisar pedido de ${origem}`} onClose={() => { if (!sending) setReviewing(false); }}>
                    <p className="mk-hint">Carga {draft?.cargaNumero || load?.numero}</p>
                    <div className="mk-duo">
                        <div className="mk-red"><Stripes /><h3><ShoppingCart size={18} />Rodas</h3><strong>{total}</strong></div>
                        <div><h3><Package size={18} />Modelos</h3><strong>{modelos}</strong></div>
                    </div>
                    {!modelos && <p className="mk-hint">Seu pedido está vazio.</p>}
                    {modelos > 0 && <ul className="mk-li mk-rvs">{draft!.itens.map(item => (
                        <li key={item.codigo}>
                            <Thumb descricao={item.descricao} codigo={item.codigo} />
                            <div className="mk-rd"><b>{item.descricao}</b><span className="mk-cod">{item.codigo}</span><p>Na carga: {item.quantidadeCarga}</p></div>
                            <button type="button" className="mk-pe mk-sel" disabled={sending || restoring} onClick={() => setActiveItem(item)} aria-label={`Alterar ${item.codigo}`}>{item.quantidade}<Pencil size={16} /></button>
                            <button type="button" className="mk-more" disabled={sending} onClick={() => changeQuantity(item, 0)} aria-label={`Remover ${item.codigo}`}><Trash2 size={20} /></button>
                        </li>
                    ))}</ul>}
                    <div className="mk-pilha">
                        <button type="button" className="mk-go" onClick={send} disabled={sending || restoring || !modelos}>{sending ? <Loader2 size={21} className="animate-spin" /> : <Send size={21} />}{sending ? 'Enviando' : 'Enviar pedido'}</button>
                        <button type="button" className="mk-line" disabled={sending} onClick={() => setReviewing(false)}>Continuar pedindo</button>
                    </div>
                </Sheet>
            )}
            {sentLoadNumber !== null && <OrderSentConfirmation loadNumber={sentLoadNumber} onClose={() => setSentLoadNumber(null)} />}
            {activeItem && <SCOrderQuantityModal origem={origem} item={items.find(row => row.codigo === activeItem.codigo) || activeItem} onClose={() => setActiveItem(null)}
                estoqueSC={estoqueOrigem(activeItem.codigo)} estoquePR={stockPR.get(activeItem.codigo) || 0}
                currentQty={quantityFor(activeItem.codigo)} onConfirm={quantity => changeQuantity(activeItem, quantity)} />}
        </AppShell>
    );
}

/** Quando cada estoque foi atualizado; passa de 24 horas, avisa */
function Datas({ pr, sc, scAvailable, origem }: { pr: string | null; sc: string | null; scAvailable: boolean; origem: LoadOrderOrigin }) {
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 60000);
        return () => window.clearInterval(timer);
    }, []);
    return <>{(['PR', origem] as const).map(uf => {
        const date = new Date((uf === 'PR' ? pr : sc) || NaN);
        const valid = Number.isFinite(date.getTime());
        const stale = valid && now - date.getTime() > 24 * 60 * 60 * 1000;
        const texto = uf !== 'PR' && !scAvailable ? 'sem dados agora' : valid
            ? date.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + (stale ? ', mais de 24h atrás' : '')
            : 'data não informada';
        return <small key={uf} className={cn(stale && 'mk-warn')}>Estoque {uf}: {texto}</small>;
    })}</>;
}
