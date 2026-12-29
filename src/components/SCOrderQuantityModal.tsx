import { useEffect, useState } from 'react';
import { Check, Minus, Plus } from 'lucide-react';
import type { SCOrderItem } from '../services/scLoadOrderService';
import { Keypad, Sheet, Thumb } from './ui/parts';

interface Props {
    origem?: 'SC' | 'CM';
    item: SCOrderItem;
    currentQty: number;
    estoqueSC: number | null;
    estoquePR: number;
    onClose: () => void;
    onConfirm: (quantity: number) => boolean;
}

export function SCOrderQuantityModal({ item, currentQty, estoqueSC, estoquePR, onClose, onConfirm, origem = 'SC' }: Props) {
    const [quantity, setQuantity] = useState(currentQty);
    const limit = Math.max(0, Math.floor(item.quantidadeCarga || 0));
    useEffect(() => { setQuantity(Math.min(currentQty, limit)); }, [item.codigo, currentQty, limit]);
    const adjust = (value: number) => setQuantity(Math.max(0, Math.min(limit, value)));
    const confirmar = () => { if (quantity <= limit && onConfirm(quantity)) onClose(); };
    return (
        <Sheet title="Quantas quer pedir?" onClose={onClose}>
            <div className="mk-who"><Thumb descricao={item.descricao} codigo={item.codigo} /><div><b>{item.descricao}</b><span className="mk-cod">{item.codigo}</span></div></div>
            <div className="mk-qty">
                <button type="button" onClick={() => adjust(quantity - 1)} disabled={quantity === 0} aria-label="Tirar uma"><Minus size={28} /></button>
                <div>
                    <input aria-label="Quantidade pedida" type="number" inputMode="numeric" min="0" max={limit} step="1" value={quantity}
                        onFocus={event => event.target.select()} onKeyDown={event => { if (event.key === 'Enter') confirmar(); }}
                        onChange={event => adjust(Math.trunc(Number(event.target.value) || 0))} />
                    <small>de {limit} que {limit === 1 ? 'vem' : 'vêm'} na carga</small>
                </div>
                <button type="button" onClick={() => adjust(quantity + 1)} disabled={quantity >= limit} aria-label="Somar uma"><Plus size={28} /></button>
            </div>
            <div className="mk-mais3">{[4, 12, 100].map(value => <button key={value} type="button" disabled={quantity + value > limit} onClick={() => adjust(quantity + value)}>+{value}</button>)}</div>
            <Keypad onPress={digit => adjust(Number(`${quantity === 0 ? '' : quantity}${digit}`))} onClear={() => setQuantity(0)} onBackspace={() => setQuantity(Math.floor(quantity / 10))} />
            <div className="mk-dl"><div>Estoque {origem}<b>{estoqueSC ?? '-'}</b></div><div>Estoque PR<b>{estoquePR}</b></div></div>
            <button type="button" className="mk-go" onClick={confirmar}><Check size={21} />{quantity === 0 && currentQty > 0 ? 'Tirar do pedido' : 'Colocar no pedido'}</button>
        </Sheet>
    );
}
