import React, { useState, useEffect } from 'react';
import { Calendar, History as HistoryIcon, RotateCcw, Search, StickyNote, Volume2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { getHistoryBatches, getHistoryItems, restoreHistoryBatch } from '../lib/supabase';
import { saveSketch, saveAudio } from '../lib/sketchStore';
import { cn } from '../utils';
import { AudioPlayerModal } from './AudioPlayerModal';
import { SketchModal } from './SketchModal';
import { ConfirmDialog, ConfirmDialogConfig } from './ConfirmDialog';
import { ShellMode } from './ui/AppShell';
import { BotaoTopo, Busca, Opcao, Topo, Vazio } from './ui/campos';
import { Carregando, TelaAdmin } from './ui/EntrarEquipe';
import { Thumb } from './ui/parts';

interface HistoryModuleProps {
    onBack: () => void;
    onNavigate: (mode: ShellMode) => void;
}

const historyFactories = ['MK', 'MOLERI', 'CM', 'OLIMPO'] as const;

const NOMES = { MK: 'MK', MOLERI: 'Moleri', CM: 'CM', OLIMPO: 'Olimpo' };
// Cartões por vez: a semana tem mais de mil rodas
const PAGINA = 60;

const parseHistoryFactory = (factory: string) => {
    if (factory.endsWith('_ESTOQUE')) {
        return { factory: factory.replace('_ESTOQUE', ''), metric: 'estoque' as const };
    }
    if (factory.endsWith('_PENDENCIA')) {
        return { factory: factory.replace('_PENDENCIA', ''), metric: 'pendencia' as const };
    }
    return { factory, metric: 'pedido' as const };
};

export const HistoryModule: React.FC<HistoryModuleProps> = ({ onBack, onNavigate }) => {
    const [batches, setBatches] = useState<any[]>([]);
    const [selectedBatch, setSelectedBatch] = useState<string | null>(null);
    const [batchItems, setBatchItems] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");

    const [limite, setLimite] = useState(PAGINA);
    const [confirmar, setConfirmar] = useState<ConfirmDialogConfig | null>(null);
    useEffect(() => { setLimite(PAGINA); }, [searchTerm, selectedBatch]);
    useEffect(() => { window.scrollTo(0, 0); }, [selectedBatch]);

    // Modais de Mídia
    const [sketchModalOpen, setSketchModalOpen] = useState(false);
    const [activeSketchItem, setActiveSketchItem] = useState<{ codigo: string, title: string, data?: string } | null>(null);
    const [audioPlayerOpen, setAudioPlayerOpen] = useState(false);
    const [activeAudioItem, setActiveAudioItem] = useState<{ codigo: string, title: string, data?: string } | null>(null);

    useEffect(() => {
        loadBatches();
    }, []);

    const loadBatches = async () => {
        setIsLoading(true);
        const data = await getHistoryBatches();
        setBatches(data);
        setIsLoading(false);
    };

    const handleSelectBatch = async (batchName: string) => {
        setSelectedBatch(batchName);
        setIsLoading(true);
        const items = await getHistoryItems(batchName);
        setBatchItems(items);
        setIsLoading(false);
    };

    const handleRestore = async () => {
        if (!selectedBatch) return;

        const loadingToast = toast.loading("Restaurando a semana...");
        
        try {
            const result = await restoreHistoryBatch(selectedBatch);
            
            if (result.success) {
                // Reidratar o IndexedDB com os rascunhos e áudios do histórico
                for (const item of result.items) {
                    if (item.sketch_data) {
                        await saveSketch(item.codigo, item.sketch_data);
                    }
                    if (item.audio_data) {
                        // Converter Base64 de volta para Blob
                        const blob = base64ToBlob(item.audio_data);
                        await saveAudio(item.codigo, blob);
                    }
                }

                toast.success("Semana restaurada", { id: loadingToast });
                onBack();
            } else {
                toast.error("Não deu para restaurar a semana.", { id: loadingToast });
            }
        } catch (error) {
            console.error(error);
            toast.error("A restauração parou com erro.", { id: loadingToast });
        }
    };

    const base64ToBlob = (base64: string) => {
        const parts = base64.split(';base64,');
        const contentType = parts[0].split(':')[1];
        const raw = window.atob(parts[1]);
        const rawLength = raw.length;
        const uInt8Array = new Uint8Array(rawLength);
        for (let i = 0; i < rawLength; ++i) {
            uInt8Array[i] = raw.charCodeAt(i);
        }
        return new Blob([uInt8Array], { type: contentType });
    };

    // Agrupar itens por código (consolidar as fábricas em uma única linha para visualização)
    const consolidatedItems = React.useMemo(() => {
        const map = new Map();
        batchItems.forEach(item => {
            if (!map.has(item.codigo)) {
                map.set(item.codigo, {
                    codigo: item.codigo,
                    descricao: item.descricao,
                    preco: item.preco,
                    tags: item.tags,
                    hasSketch: !!item.sketch_data,
                    sketch_data: item.sketch_data,
                    hasAudio: !!item.audio_data,
                    audio_data: item.audio_data,
                    MK: { estoque: 0, pendencia: 0, pedido: 0 },
                    MOLERI: { estoque: 0, pendencia: 0, pedido: 0 },
                    CM: { estoque: 0, pendencia: 0, pedido: 0 },
                    OLIMPO: { estoque: 0, pendencia: 0, pedido: 0 }
                });
            }
            const current = map.get(item.codigo);
            const parsed = parseHistoryFactory(String(item.factory || ''));
            if (historyFactories.includes(parsed.factory as typeof historyFactories[number])) {
                current[parsed.factory][parsed.metric] = Number(item.quantidade) || 0;
            }
            // Atualizar metadados caso estejam vindo em linhas separadas (embora o normal seja vir em todas por código)
            if (item.tags) current.tags = item.tags;
            if (item.sketch_data) {
                current.hasSketch = true;
                current.sketch_data = item.sketch_data;
            }
            if (item.audio_data) {
                current.hasAudio = true;
                current.audio_data = item.audio_data;
            }
        });

        return Array.from(map.values()).filter(it => 
            it.codigo.toLowerCase().includes(searchTerm.toLowerCase()) ||
            String(it.descricao || '').toLowerCase().includes(searchTerm.toLowerCase())
        );
    }, [batchItems, searchTerm]);

    const voltarAosLotes = () => { setSelectedBatch(null); setSearchTerm(''); };
    const num = (v: unknown) => Number(v) || 0;
    const notas = (item: any) => (
        <>
            {item.hasSketch && <button type="button" className="mk-ic" aria-label="Ver bilhete" onClick={() => {
                setActiveSketchItem({ codigo: item.codigo, title: item.descricao, data: item.sketch_data });
                setSketchModalOpen(true);
            }}><StickyNote size={20} /></button>}
            {item.hasAudio && <button type="button" className="mk-ic" aria-label="Ouvir áudio" onClick={() => {
                setActiveAudioItem({ codigo: item.codigo, title: item.descricao, data: item.audio_data });
                setAudioPlayerOpen(true);
            }}><Volume2 size={20} /></button>}
        </>
    );

    return (
        <TelaAdmin onNavigate={onNavigate}>
            {!selectedBatch ? (
                <>
                    <Topo dentro titulo="Histórico" texto="Semanas guardadas ao zerar" onBack={onBack} voltar="Voltar" />
                    {isLoading ? <Carregando texto="Carregando as semanas" />
                        : batches.length === 0 ? <Vazio icon={HistoryIcon} titulo="Nenhuma semana guardada" texto="As tabelas aparecem aqui depois que você zera a semana." />
                        : <ul className="mk-li mk-menu mk-2c">
                            {batches.map(b => (
                                <Opcao key={b.lote_nome} icon={Calendar} nome={b.lote_nome} texto={`Guardada em ${new Date(b.arquivado_em).toLocaleDateString('pt-BR')}`} onClick={() => handleSelectBatch(b.lote_nome)} />
                            ))}
                        </ul>}
                </>
            ) : (
                <>
                    <Topo dentro titulo={selectedBatch} texto="Só para olhar. Para editar, restaure." onBack={voltarAosLotes} voltar="Voltar às semanas">
                        <BotaoTopo icon={RotateCcw} nome="Restaurar semana" onClick={() => setConfirmar({
                            title: 'Restaurar esta semana?',
                            message: `Os pedidos, etiquetas, bilhetes e áudios de agora são trocados pelos de "${selectedBatch}".`,
                            actions: [{ label: 'Restaurar semana', variant: 'danger', onClick: () => void handleRestore() }, { label: 'Voltar', onClick: () => {} }],
                        })} />
                    </Topo>
                    <Busca value={searchTerm} onChange={setSearchTerm} dica="Código ou descrição" />
                    {isLoading ? <Carregando texto="Carregando as rodas" />
                        : consolidatedItems.length === 0 ? <Vazio icon={Search} titulo="Nenhuma roda encontrada" texto="Confira o código ou limpe a busca." />
                        : <>
                            <ul className="mk-pcs">
                                {consolidatedItems.slice(0, limite).map(item => (
                                    <li key={item.codigo} className="mk-pc">
                                        <div className="mk-pc-top">
                                            <Thumb descricao={item.descricao} codigo={item.codigo} />
                                            <div className="mk-rd"><b>{item.descricao}</b><span className="mk-cod">{item.codigo}</span></div>
                                            {notas(item)}
                                        </div>
                                        {item.tags?.length > 0 && <div className="mk-marks">{item.tags.map((t: string) => <span key={t}>{t}</span>)}</div>}
                                        <div className="mk-mx">
                                            <span />{historyFactories.map(f => <b key={f} className={`mk-f mk-f-${f}`}>{NOMES[f]}</b>)}
                                            {([['Est.', 'estoque'], ['Pend.', 'pendencia'], ['Ped.', 'pedido']] as const).map(([nome, k]) => (
                                                <React.Fragment key={k}>
                                                    <small>{nome}</small>
                                                    {historyFactories.map(f => {
                                                        const v = num(item[f]?.[k]);
                                                        return <strong key={f} className={cn(v <= 0 ? 'mk-zero' : k === 'pendencia' && 'mk-warn')}>{v > 0 ? v.toLocaleString('pt-BR') : 0}</strong>;
                                                    })}
                                                </React.Fragment>
                                            ))}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                            {consolidatedItems.length > limite && <button type="button" className="mk-line mk-mais" style={{ marginTop: 12 }} onClick={() => setLimite(l => l + PAGINA)}>Mostrar mais ({consolidatedItems.length - limite})</button>}
                        </>}
                </>
            )}

            <ConfirmDialog config={confirmar} onClose={() => setConfirmar(null)} />
            <SketchModal isOpen={sketchModalOpen} onClose={() => setSketchModalOpen(false)} initialData={activeSketchItem?.data ?? null}
                title={activeSketchItem?.title || ''} onSave={() => {}} readOnly={true} />
            <AudioPlayerModal isOpen={audioPlayerOpen} onClose={() => setAudioPlayerOpen(false)} audioUrl={activeAudioItem?.data ?? null}
                title={activeAudioItem?.title || ''} readOnly={true} />
        </TelaAdmin>
    );
};
