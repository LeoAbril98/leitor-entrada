import React, { useState, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { StockItem } from '../types';
import { cn } from '../utils';
import { Keypad, QtyStepper, Sheet, Thumb } from './ui/parts';

const FABRICAS: Record<string, [string, string]> = {
    MK: ['MK', 'Paraná'], MOLERI: ['Moleri', 'Santa Catarina'], CM: ['CM', 'São Paulo'], OLIMPO: ['Olimpo', 'Rio Grande do Sul'],
};

interface PendencyQuantityModalProps {
    isOpen: boolean;
    onClose: () => void;
    item: StockItem | null;
    factory: string;
    stockQty: number;
    pendencyQty: number;
    currentQty: number;
    onConfirm: (newQty: number) => boolean | Promise<boolean>;
}

export function PendencyQuantityModal({ isOpen, onClose, item, factory, stockQty, pendencyQty, currentQty, onConfirm }: PendencyQuantityModalProps) {
    const [quantity, setQuantity] = useState(0);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setQuantity(currentQty);
            setIsSaving(false);
        }
    }, [isOpen, currentQty]);

    if (!isOpen || !item) return null;

    const mudar = (v: number) => { if (!isSaving) setQuantity(Math.min(9999, v)); };

    const handleKeyPress = (digit: string) => {
        if (isSaving) return;
        setQuantity(prev => {
            const currentStr = String(prev);
            if (currentStr.length >= 4) return prev;
            const newStr = prev === 0 ? digit : currentStr + digit;
            return parseInt(newStr, 10) || 0;
        });
    };

    const handleBackspace = () => {
        if (isSaving) return;
        setQuantity(prev => {
            const currentStr = String(prev);
            if (currentStr.length <= 1) return 0;
            return parseInt(currentStr.slice(0, -1), 10) || 0;
        });
    };

    const handleClear = () => {
        if (!isSaving) setQuantity(0);
    };

    const handleConfirm = async () => {
        if (isSaving) return;
        setIsSaving(true);
        const saved = await onConfirm(quantity);
        setIsSaving(false);
        if (saved) {
            onClose();
        }
    };

    const [nome, estado] = FABRICAS[factory] ?? [factory, ''];
    return (
        <Sheet title="Quantidade do pedido" onClose={isSaving ? undefined : onClose}>
            <div className="mk-who">
                <Thumb descricao={item.descricao} codigo={item.codigo} />
                <div>
                    <b>{item.descricao}</b>
                    <span className="mk-cod">{item.codigo}</span>
                </div>
            </div>
            <div className="mk-fq">
                <b className={`mk-f mk-f-${factory}`}>{nome}</b><span>{estado}</span>
                <span>Estoque <strong>{stockQty}</strong></span>
                <span className={cn(pendencyQty > 0 && 'mk-warn')}>Pendência <strong>{pendencyQty}</strong></span>
            </div>
            <QtyStepper value={quantity} min={0} onChange={mudar} texto={quantity !== currentQty && currentQty > 0 ? `antes: ${currentQty}` : quantity === 1 ? 'roda' : 'rodas'} />
            <div className="mk-kp">
                {[4, 12, 100].map(v => <button key={v} type="button" className="mk-ds" onClick={() => mudar(quantity + v)}>+{v}</button>)}
            </div>
            <Keypad onPress={handleKeyPress} onClear={handleClear} onBackspace={handleBackspace} />
            <button type="button" className="mk-go" onClick={handleConfirm} disabled={isSaving}>
                {isSaving && <Loader2 size={21} className="mk-spin" />}{isSaving ? 'Salvando' : 'Salvar pedido'}
            </button>
        </Sheet>
    );
}
