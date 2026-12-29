import React, { useState } from 'react';
import { Boxes, Plus, ShoppingCart, Tag, Trash2, TriangleAlert } from 'lucide-react';
import { ConfirmDialog, ConfirmDialogConfig } from '../ConfirmDialog';
import { Vazio } from './campos';
import { Stripes } from './parts';

export const FABRICAS = [['MK', 'MK'], ['MOLERI', 'Moleri'], ['CM', 'CM'], ['OLIMPO', 'Olimpo']] as const;
type PorFabrica = Record<string, number>;
const nf = (v: number) => v.toLocaleString('pt-BR');

/** Estoque, pendência e pedidos da semana: o total e cada fábrica */
export const TotaisSemana: React.FC<{ t: { totalStock: number; totalPnd: number; totalOrders: number; byFactoryEst: PorFabrica; byFactoryPnd: PorFabrica; byFactoryOrders: PorFabrica } }> = ({ t }) => (
    <>
        <div className="mk-duo mk-tr3">
            <div className="mk-red"><Stripes /><h3><TriangleAlert size={18} />Pendentes</h3><strong>{nf(t.totalPnd)}</strong></div>
            <div><h3><Boxes size={18} />Estoque</h3><strong>{nf(t.totalStock)}</strong></div>
            <div><h3><ShoppingCart size={18} />Pedidos da semana</h3><strong>{nf(t.totalOrders)}</strong></div>
        </div>
        <div className="mk-pc mk-fb">
            <div><span /><small>Est.</small><small>Pend.</small><small>Pedidos</small></div>
            {FABRICAS.map(([k, nome]) => (
                <div key={k}><b className={`mk-f mk-f-${k}`}>{nome}</b><strong>{nf(t.byFactoryEst[k])}</strong><strong className={t.byFactoryPnd[k] ? 'mk-warn' : ''}>{nf(t.byFactoryPnd[k])}</strong><strong>{nf(t.byFactoryOrders[k])}</strong></div>
            ))}
        </div>
    </>
);

/** Lista de etiquetas que a equipe pode pôr nas rodas */
export const Etiquetas: React.FC<{ tags: string[]; nova: string; onNova: (v: string) => void; onAdd: () => void; onDelete: (tag: string) => void }> = ({ tags, nova, onNova, onAdd, onDelete }) => {
    const [confirmar, setConfirmar] = useState<ConfirmDialogConfig | null>(null);
    return (
        <>
            <form className="mk-add" onSubmit={e => { e.preventDefault(); onAdd(); }}>
                <label className="mk-in"><span className="mk-sr">Nova etiqueta</span><input value={nova} onChange={e => onNova(e.target.value)} placeholder="Nova etiqueta" autoComplete="off" style={{ textTransform: 'uppercase' }} /></label>
                <button type="submit" className="mk-line" disabled={!nova.trim()}><Plus size={19} />Pôr</button>
            </form>
            {tags.length === 0 ? <Vazio icon={Tag} titulo="Nenhuma etiqueta ainda" /> : (
                <ul className="mk-li">{tags.map(tag => (
                    <li key={tag} style={{ padding: '3px 0' }}><div className="mk-rd"><b>{tag}</b></div>
                        <button type="button" className="mk-more" style={{ margin: 0 }} aria-label={`Excluir etiqueta ${tag}`} onClick={() => setConfirmar({
                            title: `Excluir a etiqueta ${tag}?`, message: 'Ela sai da lista de escolha.',
                            actions: [{ label: 'Excluir', variant: 'danger', onClick: () => onDelete(tag) }, { label: 'Voltar', onClick: () => {} }],
                        })}><Trash2 size={20} /></button></li>
                ))}</ul>
            )}
            <ConfirmDialog config={confirmar} onClose={() => setConfirmar(null)} />
        </>
    );
};
