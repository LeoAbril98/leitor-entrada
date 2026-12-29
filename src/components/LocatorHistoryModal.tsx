import React from 'react';
import { History, MapPin, Trash2 } from 'lucide-react';
import { finishLabelText } from '../utils/photoUtils';
import { Sheet, Thumb } from './ui/parts';

export interface LocatorHistoryItem {
    id: string;
    codigo: string;
    descricao: string;
    local: string;
    quantidade: number;
    timestamp: number;
}

interface LocatorHistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    history: LocatorHistoryItem[];
    onSelectItem: (codigo: string) => void;
    onClearHistory: () => void;
}

const formatRelativeTime = (timestamp: number): string => {
    const diffSeconds = Math.floor((Date.now() - timestamp) / 1000);
    if (diffSeconds < 60) return 'Agora';
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `Há ${diffMinutes} min`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `Há ${diffHours} h`;
    return new Date(timestamp).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
};

export const LocatorHistoryModal: React.FC<LocatorHistoryModalProps> = ({
    isOpen,
    onClose,
    history,
    onSelectItem,
    onClearHistory,
}) => {
    if (!isOpen) return null;
    return (
        <Sheet title="Consultas recentes" onClose={onClose}>
            {history.length === 0 ? (
                <div className="mk-empty">
                    <span><History size={44} /></span>
                    <h2>Nenhuma consulta ainda</h2>
                    <p>As últimas 10 rodas que você consultar ficam aqui.</p>
                </div>
            ) : (
                <>
                    <ul className="mk-li">
                        {history.map(item => {
                            const acabamento = finishLabelText(item.descricao, item.codigo);
                            return (
                                <li key={item.id}>
                                    <button type="button" className="mk-pickrow" onClick={() => { onSelectItem(item.codigo); onClose(); }}>
                                        <Thumb descricao={item.descricao} codigo={item.codigo} />
                                        <span className="mk-rd">
                                            <b>{item.descricao}</b>
                                            <span className="mk-cod">{item.codigo}</span>
                                            <p><span><MapPin size={16} className="mk-pin" /><strong>{item.local || 'Sem local'}</strong></span><span>Estoque <strong>{item.quantidade}</strong></span></p>
                                            <p>{acabamento && <span>{acabamento}</span>}<span>{formatRelativeTime(item.timestamp)}</span></p>
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                    <button type="button" className="mk-line" onClick={onClearHistory}><Trash2 size={20} />Limpar consultas</button>
                </>
            )}
        </Sheet>
    );
};
