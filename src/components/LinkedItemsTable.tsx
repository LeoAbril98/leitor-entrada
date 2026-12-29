import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, SearchX, Trash2, TriangleAlert } from 'lucide-react';
import { cn } from '../utils';
import { ConfirmDialog, ConfirmDialogConfig } from './ConfirmDialog';
import { Busca, Filtros, Vazio } from './ui/campos';

export interface LinkedItemLink { link: string; desc: string }
export interface LinkedItem { code: string; links: LinkedItemLink[]; fixedCode?: string }

type Filtro = 'all' | 'same' | 'ok' | 'dup' | 'miss';
const PAGINA = 30;

const igual = (item: LinkedItem) => {
    const code = item.code.trim().toUpperCase();
    return (item.fixedCode || '').split(',').some(s => s.trim().toUpperCase() === code) || item.links.some(l => l.link.trim().toUpperCase() === code);
};
const situacao = (item: LinkedItem): 'ok' | 'dup' | 'miss' => (item.links.length === 0 ? 'miss' : item.links.length > 1 ? 'dup' : 'ok');

/** Códigos das planilhas que o app já sabe ligar a uma roda da tabela */
export default function LinkedItemsTable({ data, onDelete }: { data: LinkedItem[]; onDelete: (items: LinkedItem[]) => void }) {
    const [query, setQuery] = useState('');
    const [filtro, setFiltro] = useState<Filtro>('all');
    const [limite, setLimite] = useState(PAGINA);
    const [marcados, setMarcados] = useState<Set<string>>(new Set());
    const [confirmar, setConfirmar] = useState<ConfirmDialogConfig | null>(null);

    const n = useMemo(() => {
        const c = { all: data.length, same: 0, ok: 0, dup: 0, miss: 0 };
        data.forEach(item => { c[situacao(item)] += 1; if (igual(item)) c.same += 1; });
        return c;
    }, [data]);

    const lista = useMemo(() => {
        const q = query.trim().toLowerCase();
        return data.filter(item => (filtro === 'all' || (filtro === 'same' ? igual(item) : filtro === situacao(item)))
            && (!q || [item.code, item.fixedCode || '', ...item.links.flatMap(l => [l.link, l.desc])].some(t => t.toLowerCase().includes(q))));
    }, [data, query, filtro]);
    React.useEffect(() => { setLimite(PAGINA); }, [query, filtro]);

    const escolhidos = data.filter(item => marcados.has(item.code));
    const todos = lista.length > 0 && lista.every(item => marcados.has(item.code));
    const marcar = (codigos: string[], on: boolean) => setMarcados(atual => {
        const next = new Set(atual);
        codigos.forEach(c => (on ? next.add(c) : next.delete(c)));
        return next;
    });
    const pedirExclusao = (itens: LinkedItem[]) => setConfirmar({
        title: itens.length === 1 ? 'Excluir este vínculo?' : `Excluir ${itens.length} vínculos?`,
        message: 'O código volta a aparecer sem roda na próxima planilha, e aí dá para vincular de novo.',
        actions: [{ label: 'Excluir', variant: 'danger', onClick: () => { onDelete(itens); marcar(itens.map(i => i.code), false); } }, { label: 'Voltar', onClick: () => {} }],
    });

    return (
        <>
            <Busca value={query} onChange={setQuery} dica="Código ou descrição" />
            <Filtros nome="Situação do vínculo" value={filtro} onChange={setFiltro} itens={[
                { id: 'all', nome: 'Todos', n: n.all }, { id: 'same', nome: 'Iguais', n: n.same }, { id: 'ok', nome: 'Certos', n: n.ok },
                { id: 'dup', nome: 'Mais de 1', n: n.dup }, { id: 'miss', nome: 'Sem roda', n: n.miss, atencao: n.miss > 0 },
            ]} />
            {lista.length === 0 ? <Vazio icon={SearchX} titulo="Nenhum vínculo aqui" texto="Mude a busca ou o filtro." /> : <>
                <div className="mk-two">
                    <button type="button" className="mk-line" onClick={() => marcar(lista.map(i => i.code), !todos)}>{todos ? 'Desmarcar' : `Marcar ${lista.length}`}</button>
                    <button type="button" className="mk-line mk-del" disabled={!escolhidos.length} onClick={() => pedirExclusao(escolhidos)}><Trash2 size={19} />Excluir{escolhidos.length > 0 && ` ${escolhidos.length}`}</button>
                </div>
                <ul className="mk-li mk-mrc">
                    {lista.slice(0, limite).map(item => {
                        const on = marcados.has(item.code);
                        const s = situacao(item);
                        return (
                            <li key={item.code}>
                                <button type="button" className="mk-pickrow" role="checkbox" aria-checked={on} onClick={() => marcar([item.code], !on)}>
                                    <i className={cn(on && 'mk-sel')}>{on && <Check size={18} strokeWidth={3} />}</i>
                                    <span className="mk-rd">
                                        <span className="mk-de"><span className="mk-cod">{item.code}</span><ArrowRight size={16} /><span className="mk-cod">{item.fixedCode}</span></span>
                                        {item.links.map(l => <b key={l.link}>{l.desc}</b>)}
                                        {s === 'miss' && <p className="mk-warn"><TriangleAlert size={16} />Esta roda não está na tabela</p>}
                                    </span>
                                </button>
                                <button type="button" className="mk-more" aria-label={`Excluir o vínculo de ${item.code}`} onClick={() => pedirExclusao([item])}><Trash2 size={20} /></button>
                            </li>
                        );
                    })}
                </ul>
                {lista.length > limite && <button type="button" className="mk-line mk-mais" onClick={() => setLimite(l => l + PAGINA)}>Mostrar mais ({lista.length - limite})</button>}
            </>}
            <ConfirmDialog config={confirmar} onClose={() => setConfirmar(null)} />
        </>
    );
}
