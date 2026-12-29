import React, { useState, useMemo, useEffect, useRef } from 'react';
import { ArrowLeft, ChevronRight, MapPin, Plus, Search, SearchX, X } from 'lucide-react';
import { StockItem } from '../types';
import { matchesSearchTerms } from '../utils/wheelVariations';
import { QtyStepper, Sheet, Thumb } from './ui/parts';

interface ManualAddModalProps {
    isOpen: boolean;
    onClose: () => void;
    stock: StockItem[];
    onAdd: (codigo: string, quantity: number) => void;
    mode?: 'add' | 'search';
    /** Título e subtítulo próprios (ex.: vincular um código não cadastrado). */
    title?: string;
    subtitle?: string;
}

export function ManualAddModal({ isOpen, onClose, stock, onAdd, mode = 'add', title, subtitle }: ManualAddModalProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedItem, setSelectedItem] = useState<StockItem | null>(null);
    const [quantity, setQuantity] = useState(1);
    const [recents, setRecents] = useState<StockItem[]>([]);

    const searchInputRef = useRef<HTMLInputElement>(null);

    // Carregar itens recentes
    useEffect(() => {
        const saved = localStorage.getItem(`@MK_MANUAL_ADDS_RECENTS_${mode}`);
        if (saved) {
            try {
                setRecents(JSON.parse(saved));
            } catch (e) {
                console.error('Falha ao carregar recentes');
            }
        }
    }, [isOpen, mode]);

    // Reset state when opened
    useEffect(() => {
        if (isOpen) {
            setSearchTerm('');
            setSelectedItem(null);
            setQuantity(1);
            setTimeout(() => {
                searchInputRef.current?.focus();
            }, 100);
        }
    }, [isOpen]);

    const filteredStock = useMemo(() => {
        if (!searchTerm.trim()) return [];

        const terms = searchTerm
            .toLowerCase()
            .replace(/[,.]/g, '')
            .split(/\s+/)
            .filter(Boolean);

        return stock.filter(item => {
            const codeClean = (item.codigo || '').toLowerCase().replace(/[,.]/g, '');
            const descClean = (item.descricao || '').toLowerCase().replace(/[,.]/g, '');
            const searchSource = `${codeClean} ${descClean}`;
            return matchesSearchTerms(terms, item.descricao || '', t => searchSource.includes(t));
        }).slice(0, 50);
    }, [searchTerm, stock]);

    const handleConfirm = (item: StockItem, qty: number) => {
        onAdd(item.codigo, qty);
        
        // Salvar nos recentes
        setRecents(prev => {
            const filtered = prev.filter(r => r.codigo !== item.codigo);
            const updated = [item, ...filtered].slice(0, 6);
            localStorage.setItem(`@MK_MANUAL_ADDS_RECENTS_${mode}`, JSON.stringify(updated));
            return updated;
        });

        onClose();
    };

    const handleItemClick = (item: StockItem) => {
        if (mode === 'search') {
            handleConfirm(item, 1);
        } else {
            setSelectedItem(item);
        }
    };

    if (!isOpen) return null;

    if (selectedItem && mode === 'add') return (
        <Sheet key="quantidade" title="Informar quantidade" onClose={onClose}>
            <div className="mk-who">
                <Thumb descricao={selectedItem.descricao} codigo={selectedItem.codigo} />
                <div><b>{selectedItem.descricao}</b><span className="mk-cod">{selectedItem.codigo}</span></div>
            </div>
            <QtyStepper value={quantity} min={1} onChange={setQuantity} texto={quantity === 1 ? 'roda' : 'rodas'} />
            <div className="mk-kp">
                {[4, 10, 40].map(v => <button key={v} type="button" className="mk-ds" onClick={() => setQuantity(prev => prev + v)}>+{v}</button>)}
            </div>
            <div className="mk-stack">
                <button type="button" className="mk-go" onClick={() => handleConfirm(selectedItem, quantity)}>Adicionar {quantity} {quantity === 1 ? 'roda' : 'rodas'}</button>
                <button type="button" className="mk-line" onClick={() => setSelectedItem(null)}><ArrowLeft size={20} />Escolher outra roda</button>
            </div>
        </Sheet>
    );

    const linha = (item: StockItem, key: string) => (
        <li key={key}>
            <button type="button" className="mk-pickrow" onClick={() => handleItemClick(item)}>
                <Thumb descricao={item.descricao} codigo={item.codigo} />
                <span className="mk-rd">
                    <b>{item.descricao}</b>
                    <span className="mk-cod">{item.codigo}</span>
                    <p><span><MapPin size={16} className="mk-pin" /><strong>{item.local || 'Sem local'}</strong></span><span>Estoque <strong>{item.quantidade}</strong></span></p>
                </span>
                {mode === 'add' ? <Plus size={22} /> : <ChevronRight size={22} />}
            </button>
        </li>
    );

    return (
        <Sheet key="busca" title={title ?? 'Buscar roda'} onClose={onClose} className="mk-tall">
            {subtitle && <p className="mk-hint">{subtitle}</p>}
            <div className="mk-stick">
                <label className="mk-in">
                    <Search size={21} /><span className="mk-sr">Modelo, medida ou código</span>
                    <input ref={searchInputRef} type="text" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Ex: M16 14 ou 15x6"
                        autoComplete="off" spellCheck={false} />
                    {searchTerm && <button type="button" onClick={() => { setSearchTerm(''); searchInputRef.current?.focus(); }} aria-label="Limpar busca"><X size={20} /></button>}
                </label>
            </div>
            {searchTerm.trim() ? (
                filteredStock.length ? (
                    <>
                        <h3>{filteredStock.length === 50 ? 'Primeiras 50 rodas' : `${filteredStock.length} ${filteredStock.length === 1 ? 'roda' : 'rodas'}`}</h3>
                        <ul className="mk-li">{filteredStock.map((item, i) => linha(item, `${item.codigo}-${i}`))}</ul>
                    </>
                ) : (
                    <div className="mk-empty"><span><SearchX size={44} /></span><h2>Nenhuma roda encontrada</h2><p>Confira o modelo ou tente só parte do código.</p></div>
                )
            ) : recents.length > 0 ? (
                <><h3>Usadas há pouco</h3><ul className="mk-li">{recents.map(item => linha(item, item.codigo))}</ul></>
            ) : (
                <div className="mk-empty"><span><Search size={44} /></span><h2>Qual roda você procura?</h2><p>Digite parte do modelo, da medida ou do código.</p></div>
            )}
        </Sheet>
    );
}
