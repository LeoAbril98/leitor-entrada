import React from 'react';
import { ArrowLeft, Camera, Download, RefreshCw, RotateCcw, Search, Trash2 } from 'lucide-react';
import { Origin } from '../types';
import { originPersonLabel } from '../constants';
import { cn } from '../utils';

interface HeaderProps {
    origin: Origin | null;
    client?: string;
    onReset: () => void;
    onUndo: () => void;
    onClear: () => void;
    onExport: () => void;
    onSearch: () => void;
    onCamera: () => void;
    readingsCount: number;
    onSync?: () => void;
    isSyncing?: boolean;
}

const NOMES: Partial<Record<Origin, string>> = {
    'DEVOLUÇÃO': 'Devolução', 'SC': 'Santa Catarina', 'RS': 'Rio Grande do Sul', 'CM': 'Campinas', 'POLIMENTO': 'Polimento', 'AVULSA': 'Entrada avulsa',
};
export const nomeOrigem = (o: string | null | undefined) => (o && NOMES[o as Origin]) || o || '';

/** Topo da contagem. No celular, buscar, câmera, desfazer e exportar ficam na barra de baixo. */
export function Header({ origin, client, onReset, onUndo, onClear, onExport, onSearch, onCamera, readingsCount, onSync, isSyncing }: HeaderProps) {
    const vazio = readingsCount === 0;
    return (
        <div className="mk-top mk-many">
            <button type="button" className="mk-back mk-keep" onClick={onReset} aria-label="Voltar ou trocar a entrada"><ArrowLeft size={26} /></button>
            <div className="mk-ttl">
                <h1>Contagem</h1>
                <p>{nomeOrigem(origin)}{originPersonLabel(origin) && client ? `, ${client}` : ''}</p>
            </div>
            <button type="button" className="mk-ic mk-desk" onClick={onSearch} aria-label="Buscar roda"><Search size={21} /><span>Buscar</span></button>
            <button type="button" className="mk-ic mk-desk" onClick={onCamera} aria-label="Ler com a câmera"><Camera size={21} /><span>Câmera</span></button>
            <button type="button" className="mk-ic mk-desk" onClick={onUndo} disabled={vazio} aria-label="Desfazer a última leitura"><RotateCcw size={21} /><span>Desfazer</span></button>
            <button type="button" className="mk-ic mk-desk" onClick={onExport} disabled={vazio} aria-label="Exportar a contagem"><Download size={21} /><span>Exportar</span></button>
            {onSync && (
                <button type="button" className="mk-ic" onClick={onSync} disabled={isSyncing} aria-label="Buscar bipes de outros aparelhos">
                    <RefreshCw size={21} className={cn(isSyncing && 'mk-spin')} />
                </button>
            )}
            <button type="button" className="mk-ic" onClick={onClear} disabled={vazio} aria-label="Apagar toda a contagem"><Trash2 size={21} /></button>
        </div>
    );
}
