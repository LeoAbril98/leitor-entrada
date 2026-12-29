import React, { useState } from 'react';
import { AlertTriangle, ChevronRight, Copy, Link2, MapPin, Minus, MoreHorizontal, Pencil, Plus, ScanBarcode, Search, SearchX, Trash2, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { boxCount } from '../utils/volumeRules';
import { GroupedReading } from '../types';
import { Sheet, Thumb } from './ui/parts';

interface ResultsListProps {
    groupedData: GroupedReading[];
    searchTerm: string;
    setSearchTerm: (term: string) => void;
    onRemoveGroup: (codigo: string) => void;
    onEditQuantity: (codigo: string, currentQty: number, promptUser?: boolean) => void;
    /** Código não cadastrado: abre a busca para dizer qual roda ele é (vínculo salvo para as próximas). */
    onLinkCode: (codigo: string) => void;
    /** Contagem sem nenhum bipe (diferente de filtro sem resultado) */
    empty: boolean;
    onOverlay: (aberta: boolean) => void;
}

export function ResultsList({ groupedData, searchTerm, setSearchTerm, onRemoveGroup, onEditQuantity, onLinkCode, empty, onOverlay }: ResultsListProps) {
    const [opcoes, setOpcoes] = useState<GroupedReading | null>(null);
    const abrir = (item: GroupedReading | null) => { setOpcoes(item); onOverlay(!!item); };

    if (empty) return (
        <div className="mk-empty">
            <span><ScanBarcode size={44} /></span>
            <h2>Bipe a primeira roda</h2>
            <p>Também dá para buscar pelo modelo ou usar a câmera.</p>
        </div>
    );

    return (
        <>
            <label className="mk-in mk-filter">
                <Search size={21} /><span className="mk-sr">Filtrar a lista</span>
                <input type="text" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Filtrar a lista" />
                {searchTerm && <button type="button" onClick={() => setSearchTerm('')} aria-label="Limpar filtro"><X size={20} /></button>}
            </label>

            {groupedData.length ? (
                <ul className="mk-li mk-cnt">
                    {groupedData.map(item => {
                        const caixas = boxCount(`${item.descricao} ${item.codigo}`, item.quantidade);
                        return (
                            <li key={item.codigo}>
                                {item.found ? <Thumb descricao={item.descricao} codigo={item.codigo} /> : <span className="mk-th mk-noimg"><AlertTriangle size={26} /></span>}
                                <div className="mk-rd">
                                    <section className="mk-rowhd">
                                        <div>
                                            <b className={item.found ? undefined : 'mk-warn'}>{item.descricao}</b>
                                            <span className="mk-cod">{item.codigo}</span>
                                        </div>
                                        <button type="button" className="mk-more" onClick={() => abrir(item)} aria-label={`Opções de ${item.found ? item.descricao : item.codigo}`}><MoreHorizontal size={22} /></button>
                                    </section>
                                    {!item.found && (
                                        <button type="button" className="mk-tag" onClick={() => onLinkCode(item.codigo)}><Link2 size={18} />Vincular a uma roda</button>
                                    )}
                                    <div>
                                        <p>
                                            {item.found && <span><MapPin size={16} className="mk-pin" /><strong>{item.local}</strong></span>}
                                            <span>{caixas} {caixas === 1 ? 'caixa' : 'caixas'}</span>
                                        </p>
                                        <div className="mk-stp">
                                            <button type="button" onClick={() => onEditQuantity(item.codigo, item.quantidade - 1, false)} aria-label="Tirar uma"><Minus size={20} /></button>
                                            <button type="button" onClick={() => onEditQuantity(item.codigo, item.quantidade, true)} aria-label={`${item.quantidade}, digitar quantidade`}>{item.quantidade}</button>
                                            <button type="button" onClick={() => onEditQuantity(item.codigo, item.quantidade + 1, false)} aria-label="Somar uma"><Plus size={20} /></button>
                                        </div>
                                    </div>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <div className="mk-empty">
                    <span><SearchX size={44} /></span>
                    <h2>Nenhuma roda com esse filtro</h2>
                    <p>Nada para "{searchTerm}" nesta contagem.</p>
                    <button type="button" className="mk-line" onClick={() => setSearchTerm('')}>Limpar filtro</button>
                </div>
            )}

            {opcoes && (
                <Sheet title={opcoes.found ? opcoes.descricao : opcoes.codigo} onClose={() => abrir(null)}>
                    <p className="mk-hint">{opcoes.quantidade} {opcoes.quantidade === 1 ? 'roda lida' : 'rodas lidas'}. {opcoes.found ? `Local: ${opcoes.local}.` : 'Código fora do cadastro.'}</p>
                    <ul className="mk-li">
                        <li>
                            <button type="button" className="mk-opt" onClick={() => { abrir(null); onEditQuantity(opcoes.codigo, opcoes.quantidade, true); }}>
                                <span><Pencil size={21} /></span><div><b>Digitar quantidade</b><small>Também abre tocando no número</small></div><ChevronRight size={20} />
                            </button>
                        </li>
                        <li>
                            <button type="button" className="mk-opt" onClick={() => {
                                abrir(null);
                                navigator.clipboard?.writeText(opcoes.codigo).then(() => toast.success('Código copiado'), () => toast.error('Não foi possível copiar'));
                            }}>
                                <span><Copy size={21} /></span><div><b>Copiar código</b><small>{opcoes.codigo}</small></div><ChevronRight size={20} />
                            </button>
                        </li>
                    </ul>
                    <button type="button" className="mk-line mk-del" onClick={() => { abrir(null); onRemoveGroup(opcoes.codigo); }}><Trash2 size={20} />Tirar da contagem</button>
                </Sheet>
            )}
        </>
    );
}
