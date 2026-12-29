import React, { useState, useEffect } from 'react';
import { toast } from 'react-hot-toast';
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Copy, Download, HardDrive, ListFilter, Loader2, Mic, MoreHorizontal, Pencil, PenLine, Pin, Plus, RefreshCw, RotateCcw, Search, SearchX, Tag, Volume2, X } from 'lucide-react';
import { 
    getInventory, 
    loadPedidosFabrica, 
    upsertPedidoFabrica, 
    archiveAndClearPedidos, 
    syncPendenciasToCloud, 
    getPendenciasInventory, 
    clearPendenciasInventory,
    getItemTags, 
    saveItemTags,
    saveCloudSketch,
    deleteCloudSketch,
    saveCloudAudio,
    deleteCloudAudio,
    getCloudSketch,
    getCloudAudio,
    getAllCloudSketches,
    getAllCloudAudios,
    getGlobalTags,
    getLastUpdate,
    USE_LOCAL_DB
} from '../lib/supabase';
import { StockItem } from '../types';
import { PendencyQuantityModal } from './PendencyQuantityModal';
import { cn } from '../utils';
import photoMap from '../data/photoMap.json';
import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { getWheelPhotoUrl, getModelAndFinish } from '../utils/photoUtils';
import { finishFromCode } from '../utils/finishes';
import { SketchModal } from './SketchModal';
import { AudioRecorderModal } from './AudioRecorderModal';
import { AudioPlayerModal } from './AudioPlayerModal';
import { AppShell, ShellMode } from './ui/AppShell';
import { Avisos, Sheet, Thumb } from './ui/parts';
import { dataCurta } from '../services/homeSummary';
import { saveSketch, getSketch, getAllSketches, deleteSketch, saveAudio, getAudio, getAllAudioKeys, deleteAudio } from '../lib/sketchStore';
import {
    getPendingPedidoCount,
    loadPendingPedidos,
    mergePendingPedidosIntoState,
    queuePendingPedido,
    removePendingPedido,
    clearPendingPedidos,
    loadPedidoSyncLog,
    addPedidoSyncLog,
    clearPedidoSyncLog,
    PedidoSyncLogEntry,
    PendingPedido
} from '../lib/offlinePedidoQueue';

interface PendenciesModuleProps {
    onBackToMenu: () => void;
    onNavigate: (mode: ShellMode) => void;
    isAdmin?: boolean;
}

const TABELA = '(min-width: 1080px)';
/** Tabela no computador e no tablet deitado; cartões no resto */
const useTabela = () => {
    const [on, setOn] = useState(() => window.matchMedia(TABELA).matches);
    useEffect(() => {
        const mq = window.matchMedia(TABELA);
        const f = () => setOn(mq.matches);
        mq.addEventListener('change', f);
        return () => mq.removeEventListener('change', f);
    }, []);
    return on;
};
const num = (n: number) => n.toLocaleString('pt-BR');

export const PendenciesModule: React.FC<PendenciesModuleProps> = ({ onBackToMenu, onNavigate, isAdmin = false }) => {
    const [stock, setStock] = useState<StockItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [lastUploadDate, setLastUploadDate] = useState<string | null>(null);

    type FactoryName = 'MK' | 'MOLERI' | 'CM' | 'OLIMPO';
    const emptyFactoryPendencies: Record<FactoryName, number> = { MK: 0, MOLERI: 0, CM: 0, OLIMPO: 0 };
    const [pendencies, setPendencies] = useState<Record<string, Record<FactoryName, number>>>({});
    const [pendingSyncCount, setPendingSyncCount] = useState(0);
    const [isOnline, setIsOnline] = useState(() => typeof navigator === 'undefined' ? true : navigator.onLine);
    const [isSyncingPedidos, setIsSyncingPedidos] = useState(false);
    const [syncLog, setSyncLog] = useState<PedidoSyncLogEntry[]>([]);
    const [isLocalPendenciesModalOpen, setIsLocalPendenciesModalOpen] = useState(false);
    const [localPendingRows, setLocalPendingRows] = useState<PendingPedido[]>([]);

    // Modal state
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalConfig, setModalConfig] = useState<{
        item: StockItem | null;
        factory: FactoryName;
        currentQty: number;
        stockQty: number;
        pendencyQty: number;
        photoUrl?: string;
    }>({ item: null, factory: 'MK', currentQty: 0, stockQty: 0, pendencyQty: 0, photoUrl: '' });

    // Export Modal State
    const [isExportModalOpen, setIsExportModalOpen] = useState(false);
    const [isExportLoading, setIsExportLoading] = useState(false);
    const [isClearWeekModalOpen, setIsClearWeekModalOpen] = useState(false);
    const [isClearingWeek, setIsClearingWeek] = useState(false);
    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
    const [isSyncingCloud, setIsSyncingCloud] = useState(false);
    const [tempProcessedData, setTempProcessedData] = useState<StockItem[]>([]);
    const [importedFileName, setImportedFileName] = useState('');
    // Roda com os detalhes abertos: dentro do cartão no celular, em janela no computador
    const [detalhe, setDetalhe] = useState<string | null>(null);
    const tabela = useTabela();

    // Tags State
    const [itemTags, setItemTags] = useState<Record<string, string[]>>({});

    const handleToggleTag = async (codigo: string, tag: string) => {
        const currentTags = itemTags[codigo] || [];
        const newTags = currentTags.includes(tag)
            ? currentTags.filter(t => t !== tag)
            : [...currentTags, tag];

        const newTagsMap = { ...itemTags, [codigo]: newTags };
        setItemTags(newTagsMap);
        await saveItemTags(newTagsMap);

        if (!currentTags.includes(tag)) {
            toast.success(`Etiqueta "${tag}" adicionada`, { icon: '🏷️', duration: 1500 });
        }
    };

    const loadTags = async () => {
        const tags = await getItemTags();
        setItemTags(tags);
    };

    // Sketch State
    const [sketches, setSketches] = useState<Record<string, string>>({});
    const [sketchModalOpen, setSketchModalOpen] = useState(false);
    const [activeSketchItem, setActiveSketchItem] = useState<{ codigo: string, title: string } | null>(null);

    const loadSketches = async () => {
        // 1. Carregar Local
        const localData = await getAllSketches();
        
        // 2. Carregar Nuvem e mesclar (Nuvem manda se não houver local ou for mais novo)
        const cloudData = await getAllCloudSketches();
        const merged = { ...cloudData, ...localData };
        
        setSketches(merged);
        
        // Opcional: Salvar o que veio da nuvem no local para cache futuro
        for (const [codigo, dataUrl] of Object.entries(cloudData)) {
            if (!localData[codigo]) await saveSketch(codigo, dataUrl as string);
        }
    };

    const handleSaveSketch = async (dataUrl: string) => {
        if (activeSketchItem) {
            // 1. Salvar no IndexedDB (Cache Instantâneo)
            await saveSketch(activeSketchItem.codigo, dataUrl);
            setSketches(prev => ({ ...prev, [activeSketchItem.codigo]: dataUrl }));
            
            // 2. Sincronizar com a Nuvem (Background)
            saveCloudSketch(activeSketchItem.codigo, dataUrl).then(success => {
                if (!success) console.warn("Falha ao sincronizar rascunho com a nuvem.");
            });

            toast.success("Desenho salvo (Sincronizado na nuvem!)", { icon: '🖋️' });
        }
    };

    const handleDeleteSketch = async () => {
        if (activeSketchItem) {
            await deleteSketch(activeSketchItem.codigo);
            await deleteCloudSketch(activeSketchItem.codigo);
            setSketches(prev => {
                const next = { ...prev };
                delete next[activeSketchItem.codigo];
                return next;
            });
            toast.success("Rascunho removido local e nuvem.");
        }
    };

    // Audio State
    const [audios, setAudios] = useState<Record<string, string>>({}); // codigo -> blobUrl
    const [audioModalOpen, setAudioModalOpen] = useState(false);
    const [audioPlayerOpen, setAudioPlayerOpen] = useState(false);
    const [activeAudioItem, setActiveAudioItem] = useState<{ codigo: string, title: string } | null>(null);

    const loadAudios = async () => {
        // 1. Chaves locais
        const localKeys = await getAllAudioKeys();
        const urls: Record<string, string> = {};
        
        for (const key of localKeys) {
            const blob = await getAudio(key);
            if (blob) urls[key] = URL.createObjectURL(blob);
        }

        // 2. Buscar da Nuvem o que não tem no local
        const cloudAudios = await getAllCloudAudios(); // Record<codigo, base64>
        for (const [codigo, base64] of Object.entries(cloudAudios)) {
            if (!urls[codigo]) {
                const blob = base64ToBlob(base64 as string);
                await saveAudio(codigo, blob); // Salva no cache local
                urls[codigo] = URL.createObjectURL(blob);
            }
        }

        setAudios(urls);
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

    const blobToBase64 = (blob: Blob): Promise<string> => {
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
        });
    };

    const handleSaveAudio = async (blob: Blob) => {
        if (activeAudioItem) {
            // 1. Salvar localmente
            await saveAudio(activeAudioItem.codigo, blob);
            const url = URL.createObjectURL(blob);
            setAudios(prev => ({ ...prev, [activeAudioItem.codigo]: url }));
            
            // 2. Sincronizar com Nuvem (Base64)
            const base64 = await blobToBase64(blob);
            saveCloudAudio(activeAudioItem.codigo, base64).then(success => {
                 if (!success) console.warn("Falha ao sincronizar áudio com a nuvem.");
            });

            toast.success("Áudio salvo e sincronizado!", { icon: '🎙️' });
        }
    };

    const handleDeleteAudio = async (codigo: string) => {
        await deleteAudio(codigo);
        await deleteCloudAudio(codigo);
        setAudios(prev => {
            const next = { ...prev };
            delete next[codigo];
            return next;
        });
        toast.success("Áudio removido local e nuvem.");
    };

    const openModal = (item: StockItem, factory: FactoryName) => {
        const currentQty = pendencies[item.codigo]?.[factory] || 0;

        let stockQty = 0;
        let pendencyQty = 0;

        switch (factory) {
            case 'MK':
                stockQty = item.est_mk || 0;
                pendencyQty = item.pend_mk || 0;
                break;
            case 'MOLERI':
                stockQty = item.est_moleri || 0;
                pendencyQty = item.pend_moleri || 0;
                break;
            case 'CM':
                stockQty = item.est_cm || 0;
                pendencyQty = item.pend_cm || 0;
                break;
            case 'OLIMPO':
                stockQty = item.est_olimpo || 0;
                pendencyQty = item.pend_olimpo || 0;
                break;
        }

        const photoUrl = getWheelPhotoUrl(item.descricao, item.codigo);

        setModalConfig({ item, factory, currentQty, stockQty, pendencyQty, photoUrl });
        setIsModalOpen(true);
    };

    const recordSyncLog = async (entry: Omit<PedidoSyncLogEntry, 'id' | 'created_at'>) => {
        setSyncLog(await addPedidoSyncLog(entry));
    };

    const handleConfirmQty = async (newQty: number): Promise<boolean> => {
        if (!modalConfig.item) return false;
        const { codigo } = modalConfig.item;
        const { factory } = modalConfig;

        await queuePendingPedido(codigo, factory, newQty);
        setPendingSyncCount(await getPendingPedidoCount());
        await recordSyncLog({
            codigo,
            factory,
            quantidade: newQty,
            status: 'pending',
            message: 'Salvo neste aparelho'
        });

        setPendencies(prev => {
            const itemPendencies = prev[codigo] || emptyFactoryPendencies;
            return {
                ...prev,
                [codigo]: {
                    ...itemPendencies,
                    [factory]: newQty
                }
            };
        });

        if (!USE_LOCAL_DB && typeof navigator !== 'undefined' && !navigator.onLine) {
            toast.error('Sem internet. Alteração salva neste aparelho e pendente de sincronização.', { duration: 6000 });
            return true;
        }

        const success = await upsertPedidoFabrica(codigo, factory, newQty);
        if (success) {
            await removePendingPedido(codigo, factory);
            setPendingSyncCount(await getPendingPedidoCount());
            await recordSyncLog({
                codigo,
                factory,
                quantidade: newQty,
                status: 'synced',
                message: 'Enviado para a nuvem'
            });
            return true;
        }

        await recordSyncLog({
            codigo,
            factory,
            quantidade: newQty,
            status: 'failed',
            message: 'Falha no envio, ficou pendente'
        });
        toast.error(`Falha ao enviar para a nuvem. Alteração salva neste aparelho e pendente de sincronização.`, { duration: 6000 });
        return true;
    };

    const handleClearAll = async () => {
        setIsClearWeekModalOpen(true);
    };

    const syncPendingPedidos = async (showSuccessToast = false) => {
        if (isSyncingPedidos) return 0;
        const pendingRows = await loadPendingPedidos();
        if (pendingRows.length === 0) {
            setPendingSyncCount(0);
            return 0;
        }

        if (!USE_LOCAL_DB && typeof navigator !== 'undefined' && !navigator.onLine) {
            setPendingSyncCount(pendingRows.length);
            return 0;
        }

        setIsSyncingPedidos(true);
        let syncedCount = 0;
        try {
            for (const row of pendingRows) {
                const success = await upsertPedidoFabrica(row.codigo, row.factory, row.quantidade);
                if (success) {
                    await removePendingPedido(row.codigo, row.factory);
                    syncedCount += 1;
                    await recordSyncLog({
                        codigo: row.codigo,
                        factory: row.factory,
                        quantidade: row.quantidade,
                        status: 'synced',
                        message: 'Enviado para a nuvem'
                    });
                } else {
                    await recordSyncLog({
                        codigo: row.codigo,
                        factory: row.factory,
                        quantidade: row.quantidade,
                        status: 'failed',
                        message: 'Tentativa de sincronizacao falhou'
                    });
                }
            }

            const remainingCount = await getPendingPedidoCount();
            setPendingSyncCount(remainingCount);

            if (syncedCount > 0 && remainingCount === 0 && showSuccessToast) {
                toast.success('Alterações enviadas para a nuvem com sucesso.', { duration: 4000 });
            } else if (remainingCount > 0 && showSuccessToast) {
                toast.error(`${remainingCount} alteração${remainingCount > 1 ? 'es' : ''} ainda pendente${remainingCount > 1 ? 's' : ''}.`, { duration: 5000 });
            }

            return syncedCount;
        } finally {
            setIsSyncingPedidos(false);
        }
    };

    const handleManualSync = async () => {
        if (!USE_LOCAL_DB && !isOnline) {
            toast.error('Sem internet. As alterações continuam salvas neste aparelho.', { duration: 5000 });
            return;
        }

        toast.loading('Sincronizando com a nuvem...', { id: 'pedidos-sync' });
        
        try {
            // 1. Enviar alterações locais
            const syncedCount = await syncPendingPedidos(false);
            const remainingCount = await getPendingPedidoCount();
            
            // 2. Buscar dados mais recentes da nuvem (Pull completo)
            await fetchData();

            if (remainingCount === 0) {
                if (syncedCount > 0) {
                    toast.success(`${syncedCount} alteração${syncedCount !== 1 ? 'es' : ''} enviada${syncedCount !== 1 ? 's' : ''} e dados atualizados!`, { id: 'pedidos-sync', duration: 4000 });
                } else {
                    toast.success('Dados atualizados com a nuvem!', { id: 'pedidos-sync', duration: 3000 });
                }
            } else {
                toast.error(`${remainingCount} alteração${remainingCount > 1 ? 'es' : ''} ainda pendente${remainingCount > 1 ? 's' : ''}.`, { id: 'pedidos-sync', duration: 5000 });
            }
        } catch (error) {
            console.error('Erro na sincronização manual:', error);
            toast.error('Erro ao sincronizar com a nuvem.', { id: 'pedidos-sync', duration: 4000 });
        }

        if (isLocalPendenciesModalOpen) {
            setLocalPendingRows(await loadPendingPedidos());
        }
    };

    const refreshLocalPendenciesReport = async () => {
        const rows = await loadPendingPedidos();
        setLocalPendingRows(rows);
        setPendingSyncCount(rows.length);
        return rows;
    };

    const openLocalPendenciesReport = async () => {
        await refreshLocalPendenciesReport();
        setIsLocalPendenciesModalOpen(true);
    };

    const formatPendingReport = (rows: PendingPedido[]) => {
        if (rows.length === 0) {
            return 'Tudo sincronizado. Nenhuma alteração salva apenas neste aparelho.';
        }

        const generatedAt = new Date().toLocaleString('pt-BR');
        const lines = rows.map((row) => {
            const savedAt = new Date(row.updated_at).toLocaleString('pt-BR');
            return `- ${row.codigo} | ${row.factory} | quantidade ${row.quantidade} | salvo em ${savedAt}`;
        });

        return [
            `Pendências locais - ${generatedAt}`,
            `Total: ${rows.length}`,
            '',
            ...lines
        ].join('\n');
    };

    const copyLocalPendenciesReport = async () => {
        const rows = await refreshLocalPendenciesReport();
        const report = formatPendingReport(rows);

        try {
            await navigator.clipboard.writeText(report);
            toast.success('Relatório copiado.');
        } catch (error) {
            console.error('Erro ao copiar relatório:', error);
            toast.error('Não foi possível copiar o relatório.');
        }
    };

    const downloadLocalPendenciesBackup = async () => {
        const rows = await refreshLocalPendenciesReport();
        const backup = {
            generated_at: new Date().toISOString(),
            device_status: isOnline ? 'online' : 'offline',
            pending_count: rows.length,
            pending_rows: rows
        };
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
        saveAs(blob, `pendencias-locais-${stamp}.json`);
        toast.success('Backup JSON gerado.');
    };

    const executeClearWeek = async () => {
        setIsClearingWeek(true);
        const loadingToast = toast.loading("Arquivando e limpando lista...");

        try {
            const success = await archiveAndClearPedidos();
            const inventoryCleared = await clearPendenciasInventory();
            if (success && inventoryCleared) {
                setPendencies({});
                setStock([]);
                setLastUploadDate(null);
                await clearPendingPedidos();
                await clearPedidoSyncLog();
                setPendingSyncCount(0);
                setSyncLog([]);
                localStorage.removeItem('inventory_cache');
                setIsClearWeekModalOpen(false);
                toast.success("Lista, estoque e pendência arquivados/zerados com sucesso! Pronto para nova semana.", { id: loadingToast });
            } else {
                toast.error("Erro ao zerar semana. Tente novamente.", { id: loadingToast });
            }
        } catch (error) {
            console.error(error);
            toast.error("Erro ao zerar semana. Tente novamente.", { id: loadingToast });
        } finally {
            setIsClearingWeek(false);
        }
    };

    const handleExport = () => {
        if (stock.length === 0) {
            toast.error("Não há dados para exportar.");
            return;
        }
        setIsExportModalOpen(true);
    };

    const executeExport = async () => {
        setIsExportLoading(true);
        const loadingToast = toast.loading("Gerando planilha estilizada...");

        try {
            const workbook = new ExcelJS.Workbook();
            const worksheet = workbook.addWorksheet('Pendências');

            // 1. Configurar Página para Impressão
            worksheet.pageSetup = {
                orientation: 'landscape',
                paperSize: 9, // A4
                fitToPage: true,
                fitToWidth: 1,
                fitToHeight: 0,
                margins: {
                    left: 0.3,
                    right: 0.3,
                    top: 0.3,
                    bottom: 0.3,
                    header: 0.1,
                    footer: 0.1
                },
                printTitlesRow: '1:2', // Repetir Título + Cabeçalho em todas as páginas
                printArea: `B1:P${stock.length + 3}` // Excluir coluna A e incluir Título e Totais
            };

            // 2. Definir Colunas
            worksheet.columns = [
                { header: 'CATÁLOGO', key: 'codigo', width: 22 },
                { header: 'DESCRIÇÃO', key: 'descricao', width: 40 },
                { header: 'QTDE MIN', key: 'qtd_min', width: 10 },
                { header: 'PREÇO FÁBRICA', key: 'preco', width: 15 },
                
                { header: 'EST. MK', key: 'est_mk', width: 9 },
                { header: 'PEND MK', key: 'pend_mk', width: 9 },
                { header: 'MK', key: 'order_mk', width: 9 },
                
                { header: 'EST. MOLERI', key: 'est_moleri', width: 9 },
                { header: 'PEND MOLERI', key: 'pend_moleri', width: 9 },
                { header: 'MOLERI', key: 'order_moleri', width: 9 },
                
                { header: 'EST. CM', key: 'est_cm', width: 9 },
                { header: 'PEND CM', key: 'pend_cm', width: 9 },
                { header: 'CM', key: 'order_cm', width: 9 },
                
                { header: 'EST. OLIMPO', key: 'est_olimpo', width: 9 },
                { header: 'PEND OLIMPO', key: 'pend_olimpo', width: 9 },
                { header: 'OLIMPO', key: 'order_olimpo', width: 9 },
                { header: 'ETIQUETAS', key: 'tags', width: 25 },
                { header: 'TEM ÁUDIO?', key: 'has_audio', width: 15 },
                { header: 'TEM POST-IT?', key: 'has_sketch', width: 15 }
            ];

            // 3. Adicionar Título no Topo
            worksheet.spliceRows(1, 0, []); // Insere linha em branco no topo
            const titleRow = worksheet.getRow(1);
            titleRow.height = 40;
            worksheet.mergeCells('B1:P1');
            const titleCell = worksheet.getCell('B1');
            const today = new Date().toLocaleDateString('pt-BR').split('/').join(' ');
            titleCell.value = `PEDIDO MK /SC/SP/RS ${today}`;
            titleCell.font = { bold: true, italic: true, size: 14 };
            titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

            // 4. Estilizar Cabeçalho (Agora na Linha 2)
            const headerRow = worksheet.getRow(2);
            headerRow.height = 35;
            headerRow.eachCell((cell, colNumber) => {
                let bgColor = 'FFE0E0E0'; // Cinza Padrão solicitado

                cell.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: bgColor }
                };
                cell.font = { bold: true, size: 11, color: { argb: 'FF000000' } };
                cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
                cell.border = {
                    top: { style: 'thin', color: { argb: 'FF000000' } },
                    left: { style: 'thin', color: { argb: 'FF000000' } },
                    bottom: { style: 'thin', color: { argb: 'FF000000' } },
                    right: { style: 'thin', color: { argb: 'FF000000' } }
                };
            });

            // 4. Adicionar Dados
            stock.forEach((item) => {
                const itemPends = pendencies[item.codigo] || { MK: 0, MOLERI: 0, CM: 0, OLIMPO: 0 };
                const row = worksheet.addRow({
                    codigo: item.codigo,
                    descricao: item.descricao,
                    qtd_min: 0,
                    preco: item.preco || 0,
                    est_mk: item.est_mk || 0,
                    pend_mk: item.pend_mk || 0,
                    order_mk: itemPends.MK || 0,
                    est_moleri: item.est_moleri || 0,
                    pend_moleri: item.pend_moleri || 0,
                    order_moleri: itemPends.MOLERI || 0,
                    est_cm: item.est_cm || 0,
                    pend_cm: item.pend_cm || 0,
                    order_cm: itemPends.CM || 0,
                    est_olimpo: item.est_olimpo || 0,
                    pend_olimpo: item.pend_olimpo || 0,
                    order_olimpo: itemPends.OLIMPO || 0,
                    tags: (itemTags[item.codigo] || []).join(', '),
                    has_audio: audios[item.codigo] ? 'SIM' : 'NÃO',
                    has_sketch: sketches[item.codigo] ? 'SIM' : 'NÃO'
                });

                row.height = 25;
                row.eachCell((cell, colNumber) => {
                    cell.border = {
                        top: { style: 'thin', color: { argb: 'FF000000' } },
                        left: { style: 'thin', color: { argb: 'FF000000' } },
                        bottom: { style: 'thin', color: { argb: 'FF000000' } },
                        right: { style: 'thin', color: { argb: 'FF000000' } }
                    };
                    cell.font = { size: 11 };
                    cell.alignment = { vertical: 'middle' };

                    // Alinhamento central para códigos e números
                    if (colNumber === 1 || colNumber >= 3) {
                        cell.alignment = { vertical: 'middle', horizontal: 'center' };
                    }

                    // Formatar Preço
                    if (colNumber === 4) {
                        cell.numFmt = '"R$ " #,##0.00';
                        cell.alignment = { vertical: 'middle', horizontal: 'right' };
                    }

                    // Ocultar valores ZERO APENAS nas colunas de Pedidos (7, 10, 13, 16) - as que são editadas no sistema
                    if ([7, 10, 13, 16].includes(colNumber) && cell.value === 0) {
                        cell.value = null;
                    }
                });
            });

            // 5. Linha de Totais
            const lastDataRowIndex = stock.length + 2; // Título + Header + Dados
            const totalRowIndex = lastDataRowIndex + 1;
            
            const totalRow = worksheet.addRow({});
            totalRow.height = 30;
            totalRow.getCell(1).value = 'TOTAL GERAL';
            totalRow.getCell(1).font = { bold: true, size: 10 };
            totalRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
            worksheet.mergeCells(`A${totalRowIndex}:B${totalRowIndex}`);

            // Adicionar fórmulas de soma apenas para as métricas das filiais (colunas 5 a 16)
            for (let i = 5; i <= 16; i++) {
                const cell = totalRow.getCell(i);
                const colLetter = worksheet.getColumn(i).letter;
                cell.value = { formula: `SUM(${colLetter}3:${colLetter}${lastDataRowIndex})` };
                cell.font = { bold: true };
                cell.alignment = { horizontal: 'center', vertical: 'middle' };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
                cell.border = {
                    top: { style: 'medium', color: { argb: 'FF000000' } },
                    left: { style: 'thin', color: { argb: 'FF000000' } },
                    bottom: { style: 'medium', color: { argb: 'FF000000' } },
                    right: { style: 'thin', color: { argb: 'FF000000' } }
                };
                if (i === 4) cell.numFmt = '"R$ " #,##0.00';
            }

            // 4. Aba Secundária: Rabiscos Visual (Galeria)
            const sketchedItems = stock.filter(item => sketches[item.codigo]);
            if (sketchedItems.length > 0) {
                const wsVisual = workbook.addWorksheet('Rabiscados (Visual)');
                wsVisual.columns = [
                    { header: 'MODELO', key: 'modelo', width: 45 },
                    { header: 'RABISCO / POST-IT', key: 'rabisco', width: 40 }
                ];

                // Cabeçalho da Galeria
                const visualHeader = wsVisual.getRow(1);
                visualHeader.font = { bold: true, size: 12 };
                visualHeader.height = 30;
                visualHeader.eachCell(cell => {
                    cell.alignment = { vertical: 'middle', horizontal: 'center' };
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE68A' } }; // Amarelo Post-it
                });

                sketchedItems.forEach((item, index) => {
                    const rowNumber = index + 2;
                    const currentRow = wsVisual.addRow({
                        modelo: `${item.codigo} - ${item.descricao}`
                    });

                    currentRow.height = 140;
                    currentRow.getCell(1).alignment = { vertical: 'middle', wrapText: true };

                    // Inserir Imagem
                    try {
                        const base64Data = sketches[item.codigo];
                        const imageId = workbook.addImage({
                            base64: base64Data,
                            extension: 'png',
                        });

                        wsVisual.addImage(imageId, {
                            tl: { col: 1.1, row: rowNumber - 1 + 0.1 } as any,
                            br: { col: 1.9, row: rowNumber - 0.1 } as any,
                            editAs: 'oneCell'
                        });
                    } catch (e) {
                        console.error("Erro ao inserir imagem no Excel:", e);
                        currentRow.getCell(2).value = "[Erro ao carregar desenho]";
                    }
                });
            }

            // 5. Gerar e Baixar
            const buffer = await workbook.xlsx.writeBuffer();
            const dateStr = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-');
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            saveAs(blob, `Pendencias_Export_${dateStr}.xlsx`);

            toast.success("Planilha exportada com sucesso!", { id: loadingToast });
            setIsExportModalOpen(false);
        } catch (err) {
            console.error("Erro ao exportar:", err);
            toast.error("Erro ao gerar a planilha.", { id: loadingToast });
        } finally {
            setIsExportLoading(false);
        }
    };

    const processExcelFile = (file: File) => {
        setImportedFileName(file.name);
        const reader = new FileReader();
        const toastId = toast.loading("Lendo planilha...");
        reader.onload = (evt) => {
            try {
                const bstr = evt.target?.result;
                const wb = XLSX.read(bstr, { type: 'binary' });
                const wsname = wb.SheetNames.find(n => n.toUpperCase() === 'PRINCIPAL') || wb.SheetNames[0];
                const ws = wb.Sheets[wsname];
                const data = XLSX.utils.sheet_to_json(ws);

                const mappedData: StockItem[] = data.map((row: any) => {
                    const normalize = (s: string) =>
                        String(s || '').normalize("NFD")
                            .replace(/[\u0300-\u036f]/g, "")
                            .replace(/[^A-Z0-9]/gi, "")
                            .toUpperCase();

                    const parseBrNumber = (val: any) => {
                        if (typeof val === 'number') return val;
                        if (!val) return 0;
                        const str = String(val).replace(/\s/g, '').replace(/\./g, '').replace(',', '.').trim();
                        const num = parseFloat(str);
                        return isNaN(num) ? 0 : num;
                    };

                    const find = (keywords: string[]) => {
                        const normalizedKeywords = keywords.map(normalize);
                        const foundKey = Object.keys(row).find(k =>
                            normalizedKeywords.includes(normalize(k))
                        );
                        return foundKey ? row[foundKey] : undefined;
                    };

                    return {
                        codigo: String(find(['CÓDIGO', 'CODIGO', 'CÓD']) || '').trim(),
                        descricao: String(find(['CATÁLOGO', 'CATALOGO', 'DESCRIÇÃO', 'DESCRICAO']) || '').trim(),
                        local: 'Planilha',
                        quantidade: parseBrNumber(find(['EST. MK', 'EST MK', 'ESTMK'])),
                        est_mk: parseBrNumber(find(['EST. MK', 'EST MK', 'ESTMK'])),
                        pend_mk: parseBrNumber(find(['PEND MK', 'PEND. MK', 'PENDMK'])),
                        est_moleri: parseBrNumber(find(['EST. MOLERI', 'EST MOLERI', 'ESTMOLERI'])),
                        pend_moleri: parseBrNumber(find(['PEND MOLERI', 'PEND. MOLERI', 'PENDMOLERI'])),
                        est_cm: parseBrNumber(find(['EST. CM', 'EST CM', 'ESTCM'])),
                        pend_cm: parseBrNumber(find(['PEND CM', 'PEND. CM', 'PENDCM'])),
                        est_olimpo: parseBrNumber(find(['EST. OLIMPO', 'EST OLIMPO', 'ESTOLIMPO'])),
                        pend_olimpo: parseBrNumber(find(['PEND OLIMPO', 'PEND. OLIMPO', 'PENDOLIMPO'])),
                        preco: parseBrNumber(find(['PREÇO FÁBRICA', 'PRECO FABRICA', 'PREÇO', 'PRECO']))
                    };
                }).filter(item => item.codigo);

                if (mappedData.length > 0) {
                    setTempProcessedData(mappedData);
                    toast.success(`${mappedData.length} itens extraídos com sucesso!`, { id: toastId });
                } else {
                    toast.error("Nenhum dado válido encontrado na planilha.", { id: toastId });
                }
            } catch (err) {
                console.error("Erro ao ler Excel:", err);
                toast.error("Erro ao processar o arquivo Excel.", { id: toastId });
            }
        };
        reader.readAsBinaryString(file);
    };

    const handleSyncToCloud = async () => {
        if (tempProcessedData.length === 0) return;

        setIsSyncingCloud(true);
        const syncToast = toast.loading("Sincronizando com a nuvem...");
        try {
            await syncPendenciasToCloud(tempProcessedData, importedFileName || 'Planilha Importada');

            // Sucesso! Atualizar estado local
            setStock(tempProcessedData);
            const now = new Date().toISOString();
            setLastUploadDate(now);
            localStorage.setItem('inventory_cache', JSON.stringify({
                data: tempProcessedData,
                updatedAt: now,
                fileName: importedFileName
            }));

            toast.success("Estoque sincronizado com a nuvem v!", { id: syncToast });
            setIsUploadModalOpen(false); // Fecha o modal automaticamente
            setTempProcessedData([]); // Limpa dados temporários
        } catch (err) {
            console.error(err);
            toast.error("Erro ao sincronizar. Tente novamente.", { id: syncToast });
        } finally {
            setIsSyncingCloud(false);
        }
    };

    // Filtros
    const [showOnlyPending, setShowOnlyPending] = useState(false);
    const [showFilters, setShowFilters] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    
    const [showOnlyWithAudio, setShowOnlyWithAudio] = useState(false);
    const [globalTags, setGlobalTags] = useState<string[]>(['VÍDEO', 'PEDIR', 'FOTO', 'WILLIAM', 'SP']);
    const [showOnlyWithTags, setShowOnlyWithTags] = useState(false);
    const [showOnlyWithSketches, setShowOnlyWithSketches] = useState(false);

    const [filterLinha, setFilterLinha] = useState("");
    const [filterAro, setFilterAro] = useState("");
    const [filterFuracao, setFilterFuracao] = useState("");
    const [filterModelo, setFilterModelo] = useState("");
    const [filterAcabamento, setFilterAcabamento] = useState("");

    const getFields = (item: StockItem) => {
        const descUpper = item.descricao.toUpperCase();

        const { modelCode: model, finishAbbr: descFinish } = getModelAndFinish(descUpper);
        // Sigla do fim do código (BD, BDS…); a da descrição só se o código não tiver
        const acabamento = finishFromCode(item.codigo, model) || descFinish;

        // Linha: Prefixo alfabético do modelo (ex: C, G, E)
        const linha = model.match(/^[A-Z]+/i)?.[0] || "";

        const aroMatch = descUpper.match(/(\d{2}[XxX\*][\d\.]+)|(\b\d{2}\b)/i);
        const aro = aroMatch ? aroMatch[0] : "";

        const furMatch = descUpper.match(/\d[XxX\*]\d{2,3}(\.\d+)?|\d[Ff]/i);
        const furacao = furMatch ? furMatch[0] : "";

        return { linha, aro, furacao, model, acabamento, descUpper };
    };

    // Filtros Hierárquicos (Cascata)
    // Para cada filtro, calculamos as opções baseadas nos itens que passam pelos OUTROS filtros aplicados.

    // Opções de Linha: Sempre baseadas no estoque total (topo da hierarquia)
    const uniqueLinhas = Array.from(new Set(stock.map(item => getFields(item).linha))).filter(Boolean).sort();

    // Opções de Modelo: Dependem da Linha selecionada
    const itemsForModelo = stock.filter(item => !filterLinha || getFields(item).linha === filterLinha);
    const uniqueModelos = Array.from(new Set(itemsForModelo.map(item => getFields(item).model))).filter(Boolean).sort();

    // Opções de Aro: Dependem da Linha e Modelo selecionados
    const itemsForAro = itemsForModelo.filter(item => !filterModelo || getFields(item).model === filterModelo);
    const uniqueAros = Array.from(new Set(itemsForAro.map(item => getFields(item).aro))).filter(Boolean).sort();

    // Opções de Furação: Dependem da Linha, Modelo e Aro selecionados
    const itemsForFuracao = itemsForAro.filter(item => !filterAro || getFields(item).aro === filterAro);
    const uniqueFuracoes = Array.from(new Set(itemsForFuracao.map(item => getFields(item).furacao))).filter(Boolean).sort();

    // Opções de Acabamento: Dependem de tudo acima
    const itemsForAcabamento = itemsForFuracao.filter(item => !filterFuracao || getFields(item).furacao === filterFuracao);
    const uniqueAcabamentos = Array.from(new Set(itemsForAcabamento.map(item => getFields(item).acabamento))).filter(Boolean).sort();

    const filteredStock = stock.filter(item => {
        if (showOnlyPending) {
            const p = pendencies[item.codigo];
            if (!p || (p.MK === 0 && p.MOLERI === 0 && p.CM === 0 && p.OLIMPO === 0)) {
                return false;
            }
        }
        if (searchQuery) {
            // Se o usuário digitou espaços (ex: "R 50"), nós buscamos os termos separados
            const terms = searchQuery.toUpperCase().trim().split(/\s+/).filter(Boolean);
            const desc = item.descricao.toUpperCase();
            const cod = item.codigo.toUpperCase();

            const matchesAll = terms.every(term => {
                const escapedTerm = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

                // Boundaries inteligentes:
                // 1. O termo tem que começar com espaço, X, -, início da string, ou O termo exato para código.
                // 2. Se o termo tem 2 caracteres ou mais e termina com letra, aceita partial (ex: "BLA" acha "BLACK").
                // 3. Se termina com número, não aceitamos outro número depois (ex: "R50" não acha "R500").
                const endsWithDigit = /\d$/.test(term);
                const rightBoundary = endsWithDigit ? '(?![0-9])' : '';

                const regex = new RegExp(`(^|\\s|X|/|-)${escapedTerm}${rightBoundary}`, 'i');

                // Verifica a descrição OU se o código COMEÇA EXATAMENTE com o termo
                return regex.test(desc) || cod.startsWith(term);
            });

            if (!matchesAll) return false;
        }

        const { linha, aro, furacao, model, acabamento } = getFields(item);
        if (filterLinha && linha !== filterLinha) return false;
        if (filterAro && aro !== filterAro) return false;
        if (filterFuracao && furacao !== filterFuracao) return false;
        if (filterModelo && model !== filterModelo) return false;
        if (filterAcabamento && acabamento !== filterAcabamento) return false;
        // Annotation Filters
        if (showOnlyWithAudio && !audios[item.codigo]) return false;
        if (showOnlyWithTags && (!itemTags[item.codigo] || itemTags[item.codigo].length === 0)) return false;
        if (showOnlyWithSketches && !sketches[item.codigo]) return false;

        return true;
    });

    // Reset page to 1 when filters change
    useEffect(() => {
        setCurrentPage(1);
    }, [showOnlyPending, searchQuery, filterLinha, filterAro, filterFuracao, filterModelo, filterAcabamento, showOnlyWithAudio, showOnlyWithTags, showOnlyWithSketches]);

    // Reset scroll when page changes
    useEffect(() => {
        window.scrollTo(0, 0);
    }, [currentPage]);

    const itemsPerPage = 100;
    const totalPages = Math.ceil(filteredStock.length / itemsPerPage) || 1;
    const paginatedStock = filteredStock.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const factories: Array<{ key: FactoryName; nome: string; estKey: keyof StockItem; pendKey: keyof StockItem }> = [
        { key: 'MK', nome: 'MK', estKey: 'est_mk', pendKey: 'pend_mk' },
        { key: 'MOLERI', nome: 'Moleri', estKey: 'est_moleri', pendKey: 'pend_moleri' },
        { key: 'CM', nome: 'CM', estKey: 'est_cm', pendKey: 'pend_cm' },
        { key: 'OLIMPO', nome: 'Olimpo', estKey: 'est_olimpo', pendKey: 'pend_olimpo' }
    ];
    const getFactoryValue = (item: StockItem, key: keyof StockItem) => Number(item[key] || 0);
    const getFactoryOrder = (item: StockItem, factory: FactoryName) => Number(pendencies[item.codigo]?.[factory] || 0);
    const factoryTotals = factories.map((factory) => ({
        ...factory,
        estoque: filteredStock.reduce((acc, item) => acc + getFactoryValue(item, factory.estKey), 0),
        pendencia: filteredStock.reduce((acc, item) => acc + getFactoryValue(item, factory.pendKey), 0),
        pedido: filteredStock.reduce((acc, item) => acc + getFactoryOrder(item, factory.key), 0)
    }));
    const soAqui = pendingSyncCount === 1 ? '1 alteração só neste aparelho' : `${pendingSyncCount} alterações só neste aparelho`;
    const situacao = isSyncingPedidos ? 'Sincronizando'
        : !isOnline ? (pendingSyncCount > 0 ? `Sem internet, ${soAqui}` : 'Sem internet')
        : pendingSyncCount > 0 ? soAqui : 'Tudo sincronizado';
    const atencao = !isSyncingPedidos && (!isOnline || pendingSyncCount > 0);

    const fetchData = async () => {
        setIsLoading(true);
        try {
            const pendingAtStartup = await getPendingPedidoCount();
            setPendingSyncCount(pendingAtStartup);
            if (pendingAtStartup > 0) {
                toast('Existem alterações salvas neste aparelho aguardando sincronização.', { duration: 4000 });
                await syncPendingPedidos(true);
            }

            // Carregar tudo em paralelo para otimização máxima de carregamento no iPad
            const [
                gTags,
                pedidosData,
                inventoryData,
                updateData,
                tags,
                cloudSketches,
                cloudAudios,
                localSketches,
                localAudioKeys
            ] = await Promise.all([
                getGlobalTags(),
                loadPedidosFabrica(),
                getPendenciasInventory(),
                getLastUpdate(),
                getItemTags(),
                getAllCloudSketches(),
                getAllCloudAudios(),
                getAllSketches(),
                getAllAudioKeys()
            ]);

            if (gTags && gTags.length > 0) {
                setGlobalTags(gTags);
            }

            // 1. Carregar Pedidos da Nuvem
            let loadedPendencies: Record<string, Record<FactoryName, number>> = {};
            if (pedidosData && pedidosData.length > 0) {
                pedidosData.forEach((row: any) => {
                    if (!loadedPendencies[row.codigo]) {
                        loadedPendencies[row.codigo] = { ...emptyFactoryPendencies };
                    }
                    loadedPendencies[row.codigo][row.factory as FactoryName] = row.quantidade;
                });
            }
            loadedPendencies = await mergePendingPedidosIntoState(loadedPendencies, emptyFactoryPendencies);
            setPendencies(loadedPendencies);
            setPendingSyncCount(await getPendingPedidoCount());

            // 2. Carregar Inventário (Supabase) ou Cache Local
            if (inventoryData !== null) {
                setStock(inventoryData as StockItem[]);
                if (updateData) {
                    setLastUploadDate(updateData.date);
                }
                localStorage.setItem('inventory_cache', JSON.stringify({
                    data: inventoryData,
                    updatedAt: updateData?.date || new Date().toISOString(),
                    fileName: updateData?.fileName || 'Base Fixa Sincronizada'
                }));
            } else {
                // Se falhou ao buscar na nuvem (null), tentar carregar do Cache Local
                const savedCache = localStorage.getItem('inventory_cache');
                if (savedCache) {
                    const { data, updatedAt, fileName } = JSON.parse(savedCache);
                    setStock(data as StockItem[]);
                    setLastUploadDate(updatedAt || null);
                    toast.success('Usando inventário carregado localmente (Offline).', { duration: 2500 });
                }
            }

            // 3. Carregar Tags
            if (tags) {
                setItemTags(tags);
            }

            // 4. Carregar Sketches/Desenhos e mesclar local + nuvem
            const mergedSketches = { ...cloudSketches, ...localSketches };
            setSketches(mergedSketches);
            for (const [codigo, dataUrl] of Object.entries(cloudSketches)) {
                if (!localSketches[codigo]) {
                    await saveSketch(codigo, dataUrl as string);
                }
            }

            // 5. Carregar Audios e mesclar local + nuvem
            const urls: Record<string, string> = {};
            for (const key of localAudioKeys) {
                const blob = await getAudio(key);
                if (blob) {
                    urls[key] = URL.createObjectURL(blob);
                }
            }
            for (const [codigo, base64] of Object.entries(cloudAudios)) {
                if (!urls[codigo]) {
                    const blob = base64ToBlob(base64 as string);
                    await saveAudio(codigo, blob);
                    urls[codigo] = URL.createObjectURL(blob);
                }
            }
            setAudios(urls);

        } catch (err) {
            console.error('Erro ao inicializar dados', err);
            toast.error('Erro ao carregar dados. Verifique a conexão.');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadPedidoSyncLog().then(setSyncLog);

        fetchData();

        const handleOnline = () => {
            setIsOnline(true);
            void syncPendingPedidos(true).then(() => fetchData());
        };
        const handleOffline = () => {
            setIsOnline(false);
            getPendingPedidoCount().then(setPendingSyncCount);
            toast.error('Sem internet. As novas alterações serão salvas neste aparelho.', { duration: 5000 });
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                void fetchData();
            }
        };

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, []);

    const preco = (item: StockItem) => item.preco ? item.preco.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'Sem preço';
    const anotacoes = [
        ['Com áudio', Volume2, showOnlyWithAudio, setShowOnlyWithAudio],
        ['Com etiqueta', Tag, showOnlyWithTags, setShowOnlyWithTags],
        ['Com rascunho', PenLine, showOnlyWithSketches, setShowOnlyWithSketches],
    ] as const;
    const listas = [
        ['Linha', filterLinha, setFilterLinha, uniqueLinhas],
        ['Modelo', filterModelo, setFilterModelo, uniqueModelos],
        ['Aro e tala', filterAro, setFilterAro, uniqueAros],
        ['Furação', filterFuracao, setFilterFuracao, uniqueFuracoes],
        ['Acabamento', filterAcabamento, setFilterAcabamento, uniqueAcabamentos],
    ] as const;
    const filtrosAtivos = listas.filter(l => l[1]).length + anotacoes.filter(a => a[2]).length;
    const limparFiltros = () => {
        listas.forEach(l => l[2](''));
        anotacoes.forEach(a => a[3](false));
        setSearchQuery('');
        setShowOnlyPending(false);
    };

    const abrirRascunho = (item: StockItem) => { setActiveSketchItem({ codigo: item.codigo, title: item.descricao }); setSketchModalOpen(true); };
    const abrirAudio = (item: StockItem, ouvir: boolean) => {
        setActiveAudioItem({ codigo: item.codigo, title: item.descricao });
        if (ouvir) setAudioPlayerOpen(true); else setAudioModalOpen(true);
    };

    /** Único lugar de tocar para pedir: contorno com + sem pedido, cheio com lápis quando já tem */
    const botaoPedido = (item: StockItem, factory: typeof factories[number], comNome = false) => {
        const qtd = getFactoryOrder(item, factory.key);
        return (
            <button type="button" className={cn('mk-pb', qtd > 0 && 'mk-sel')} onClick={() => openModal(item, factory.key)}
                aria-label={qtd > 0 ? `Pedido ${factory.nome}: ${qtd}. Alterar` : `Pedir na ${factory.nome}`}>
                {qtd > 0 ? <>{qtd}{qtd < 1000 && <Pencil size={14} />}</> : <><Plus size={20} />{comNome && 'Pedir'}</>}
            </button>
        );
    };
    const valor = (n: number, pend = false) => cn(n === 0 ? 'mk-zero' : pend && 'mk-warn');

    /** Etiquetas da roda e o que já foi anotado, à vista na lista */
    const marcas = (item: StockItem) => {
        const tags = itemTags[item.codigo] || [];
        if (!tags.length && !sketches[item.codigo] && !audios[item.codigo]) return null;
        return (
            <div className="mk-marks">
                {tags.map(tag => <span key={tag}>{tag}</span>)}
                {sketches[item.codigo] && <button type="button" onClick={() => abrirRascunho(item)} aria-label="Abrir rascunho"><img src={sketches[item.codigo]} alt="" /></button>}
                {audios[item.codigo] && <button type="button" onClick={() => abrirAudio(item, true)} aria-label="Ouvir áudio"><Volume2 size={18} /></button>}
            </div>
        );
    };

    const detalhes = (item: StockItem) => {
        const tags = itemTags[item.codigo] || [];
        return (
            <>
                <h3>Etiquetas</h3>
                <div className="mk-chips">
                    {[...new Set([...globalTags, ...tags])].map(tag => (
                        <button key={tag} type="button" className={cn('mk-chip mk-tg', tags.includes(tag) && 'mk-sel')} aria-pressed={tags.includes(tag)} onClick={() => handleToggleTag(item.codigo, tag)}>{tag}</button>
                    ))}
                </div>
                <form className="mk-add" onSubmit={e => {
                    e.preventDefault();
                    const input = e.currentTarget.elements.namedItem('etiqueta') as HTMLInputElement;
                    const val = input.value.trim().toUpperCase();
                    if (!val) return;
                    if (!tags.includes(val)) handleToggleTag(item.codigo, val);
                    input.value = '';
                }}>
                    <label className="mk-in"><span className="mk-sr">Nova etiqueta</span><input name="etiqueta" placeholder="Nova etiqueta" autoComplete="off" /></label>
                    <button type="submit" className="mk-line"><Plus size={19} />Pôr</button>
                </form>
                <div className="mk-two">
                    <button type="button" className="mk-line" onClick={() => abrirRascunho(item)}><PenLine size={20} />{sketches[item.codigo] ? 'Ver rascunho' : 'Rascunho'}</button>
                    {audios[item.codigo]
                        ? <button type="button" className="mk-line" onClick={() => abrirAudio(item, true)}><Volume2 size={20} />Ouvir áudio</button>
                        : <button type="button" className="mk-line" onClick={() => abrirAudio(item, false)}><Mic size={20} />Gravar áudio</button>}
                </div>
                {audios[item.codigo] && <button type="button" className="mk-line" onClick={() => abrirAudio(item, false)}><Mic size={20} />Gravar outro no lugar</button>}
            </>
        );
    };

    const cartao = (item: StockItem) => {
        const aberto = detalhe === item.codigo;
        return (
            <li key={item.codigo} className="mk-pc">
                <div className="mk-pc-top">
                    <Thumb descricao={item.descricao} codigo={item.codigo} />
                    <div className="mk-rd">
                        <b>{item.descricao}</b>
                        {aberto && <span className="mk-cod">{item.codigo}</span>}
                        <p><strong>{preco(item)}</strong></p>
                    </div>
                </div>
                {marcas(item)}
                {aberto ? (
                    <div className="mk-fx">
                        <span /><small>Est.</small><small>Pend.</small><small>Pedido</small>
                        {factories.map(f => {
                            const est = getFactoryValue(item, f.estKey), pend = getFactoryValue(item, f.pendKey);
                            return (
                                <React.Fragment key={f.key}>
                                    <b className={`mk-f mk-f-${f.key}`}>{f.nome}</b>
                                    <strong className={valor(est)}>{num(est)}</strong>
                                    <strong className={valor(pend, true)}>{num(pend)}</strong>
                                    {botaoPedido(item, f, true)}
                                </React.Fragment>
                            );
                        })}
                    </div>
                ) : (
                    <div className="mk-mx">
                        <span />{factories.map(f => <b key={f.key} className={`mk-f mk-f-${f.key}`}>{f.nome}</b>)}
                        <small>Est.</small>{factories.map(f => { const v = getFactoryValue(item, f.estKey); return <strong key={f.key} className={valor(v)}>{num(v)}</strong>; })}
                        <small>Pend.</small>{factories.map(f => { const v = getFactoryValue(item, f.pendKey); return <strong key={f.key} className={valor(v, true)}>{num(v)}</strong>; })}
                        <small className="mk-forte">Pedir</small>{factories.map(f => <React.Fragment key={f.key}>{botaoPedido(item, f)}</React.Fragment>)}
                    </div>
                )}
                {aberto && detalhes(item)}
                <button type="button" className="mk-vd" aria-expanded={aberto} onClick={() => setDetalhe(aberto ? null : item.codigo)}>
                    {aberto ? <>Fechar detalhes<ChevronUp size={18} /></> : <>Ver detalhes, rascunho e áudio<ChevronDown size={18} /></>}
                </button>
            </li>
        );
    };

    const paginas = (
        <div className="mk-pg">
            <button type="button" className="mk-ic" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} aria-label="Página anterior"><ChevronLeft size={21} /></button>
            <span>{num((currentPage - 1) * itemsPerPage + 1)} a {num(Math.min(currentPage * itemsPerPage, filteredStock.length))} de {num(filteredStock.length)} rodas</span>
            <button type="button" className="mk-ic" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} aria-label="Próxima página"><ChevronRight size={21} /></button>
        </div>
    );

    const itemDetalhe = tabela && detalhe ? stock.find(i => i.codigo === detalhe) : undefined;
    const carregando = isLoading && stock.length === 0;

    return (
        <AppShell active={isAdmin ? 'admin-login' : 'pendencies'} onNavigate={onNavigate}>
            <Avisos />

            <div className="mk-bar">
                <div className="mk-top">
                    <button type="button" className={cn('mk-back', isAdmin && 'mk-keep')} onClick={onBackToMenu} aria-label={isAdmin ? 'Voltar para a Administração' : 'Voltar ao Início'}><ArrowLeft size={26} /></button>
                    <div className="mk-ttl">
                        <h1>Pendências</h1>
                        <p className={cn(atencao && 'mk-warn')} role="status">{USE_LOCAL_DB ? 'Modo local (CSV)' : situacao}</p>
                    </div>
                    {isAdmin && <button type="button" className="mk-ic" onClick={handleExport} aria-label="Exportar para Excel"><Download size={21} /><span>Exportar</span></button>}
                    <button type="button" className={cn('mk-ic', pendingSyncCount > 0 && 'mk-sel')} onClick={handleManualSync} disabled={isSyncingPedidos} aria-label="Sincronizar com a nuvem"><RefreshCw size={21} className={cn(isSyncingPedidos && 'mk-spin')} /></button>
                    <button type="button" className="mk-ic" onClick={openLocalPendenciesReport} aria-label="Alterações salvas só neste aparelho"><HardDrive size={21} /></button>
                </div>
                <div className="mk-ff">
                    <label className="mk-in">
                        <Search size={21} /><span className="mk-sr">Buscar roda</span>
                        <input type="text" placeholder="Buscar roda" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} autoComplete="off" />
                        {searchQuery && <button type="button" onClick={() => setSearchQuery('')} aria-label="Limpar busca"><X size={20} /></button>}
                    </label>
                    <button type="button" className={cn('mk-pick', filtrosAtivos > 0 && 'mk-sel')} onClick={() => setShowFilters(true)}><ListFilter size={18} />Filtros{filtrosAtivos > 0 && ` ${filtrosAtivos}`}</button>
                    <button type="button" className={cn('mk-pick', showOnlyPending && 'mk-sel')} aria-pressed={showOnlyPending} onClick={() => setShowOnlyPending(!showOnlyPending)}><Pin size={18} />Pedidos</button>
                </div>
            </div>

            {carregando ? (
                <div role="status" aria-label="Carregando as rodas">{[0, 1, 2, 3].map(i => <div key={i} className="mk-skel" style={{ height: 150 }} />)}</div>
            ) : filteredStock.length === 0 ? (
                <div className="mk-empty">
                    <span><SearchX size={44} /></span>
                    {stock.length === 0
                        ? <><h2>Nenhuma roda aqui ainda</h2><p>A lista aparece quando a planilha da semana for enviada na Administração.</p></>
                        : <><h2>Nenhuma roda com esse filtro</h2><p>Mude a busca ou limpe os filtros para ver todas.</p><button type="button" className="mk-line" onClick={limparFiltros}>Limpar filtros</button></>}
                </div>
            ) : tabela ? (
                <>
                    <table className="mk-pt">
                        <thead>
                            <tr><th rowSpan={2}>Roda</th>{factories.map(f => <th key={f.key} colSpan={3}><b className={`mk-f mk-f-${f.key}`}>{f.nome}</b></th>)}</tr>
                            <tr>{factories.map(f => <React.Fragment key={f.key}><th>Est.</th><th>Pend.</th><th>Pedido</th></React.Fragment>)}</tr>
                        </thead>
                        <tbody>
                            {paginatedStock.map(item => (
                                <tr key={item.codigo}>
                                    <td>
                                        <div className="mk-pt-r">
                                            <Thumb descricao={item.descricao} codigo={item.codigo} />
                                            <div className="mk-rd"><b>{item.descricao}</b><p>{preco(item)}</p>{marcas(item)}</div>
                                            <button type="button" className="mk-more" onClick={() => setDetalhe(item.codigo)} aria-label={`Etiquetas, rascunho e áudio de ${item.descricao}`}><MoreHorizontal size={22} /></button>
                                        </div>
                                    </td>
                                    {factories.map(f => {
                                        const est = getFactoryValue(item, f.estKey), pend = getFactoryValue(item, f.pendKey);
                                        return <React.Fragment key={f.key}><td className={valor(est)}>{num(est)}</td><td className={valor(pend, true)}>{num(pend)}</td><td>{botaoPedido(item, f)}</td></React.Fragment>;
                                    })}
                                </tr>
                            ))}
                        </tbody>
                        <tfoot>
                            <tr><td>Total</td>{factoryTotals.map(f => <React.Fragment key={f.key}><td>{num(f.estoque)}</td><td className="mk-warn">{num(f.pendencia)}</td><td>{num(f.pedido)}</td></React.Fragment>)}</tr>
                        </tfoot>
                    </table>
                </>
            ) : (
                <ul className="mk-pcs">{paginatedStock.map(cartao)}</ul>
            )}

            {!carregando && stock.length > 0 && (
                <p className="mk-ver mk-pv">
                    {lastUploadDate && dataCurta(lastUploadDate) && `Planilha de ${dataCurta(lastUploadDate)}`}
                    {USE_LOCAL_DB && importedFileName && ` (${importedFileName})`}
                </p>
            )}
            {isAdmin && !carregando && <button type="button" className="mk-line mk-del mk-pz" onClick={handleClearAll}><RotateCcw size={20} />Zerar semana</button>}

            {!carregando && filteredStock.length > 0 && (
                <div className="mk-tot">
                    {!tabela && (
                        <div className="mk-mx">
                            <span />{factoryTotals.map(f => <b key={f.key} className={`mk-f mk-f-${f.key}`}>{f.nome}</b>)}
                            <small>Est.</small>{factoryTotals.map(f => <strong key={f.key}>{num(f.estoque)}</strong>)}
                            <small>Pend.</small>{factoryTotals.map(f => <strong key={f.key} className={valor(f.pendencia, true)}>{num(f.pendencia)}</strong>)}
                        </div>
                    )}
                    {paginas}
                </div>
            )}

            {showFilters && (
                <Sheet title="Filtros" onClose={() => setShowFilters(false)}>
                    <div className="mk-two">
                        {listas.map(([nome, atual, mudar, opcoes]) => (
                            <label key={nome} className={cn('mk-pick', atual && 'mk-sel')}>
                                <span aria-hidden="true">{atual || nome}</span><ChevronDown size={18} aria-hidden="true" />
                                <select aria-label={nome} value={atual} onChange={e => mudar(e.target.value)}>
                                    <option value="">{nome}: todos</option>
                                    {opcoes.map(o => <option key={o} value={o}>{o}</option>)}
                                </select>
                            </label>
                        ))}
                    </div>
                    <h3>Mostrar só</h3>
                    <div className="mk-chips">
                        {anotacoes.map(([nome, Icon, on, mudar]) => (
                            <button key={nome} type="button" className={cn('mk-chip mk-tg', on && 'mk-sel')} aria-pressed={on} onClick={() => mudar(!on)}><Icon size={18} />{nome}</button>
                        ))}
                    </div>
                    <div className="mk-stack">
                        <button type="button" className="mk-go" onClick={() => setShowFilters(false)}>Ver {num(filteredStock.length)} {filteredStock.length === 1 ? 'roda' : 'rodas'}</button>
                        {(filtrosAtivos > 0 || searchQuery || showOnlyPending) && <button type="button" className="mk-line" onClick={limparFiltros}>Limpar filtros</button>}
                    </div>
                </Sheet>
            )}

            {itemDetalhe && !sketchModalOpen && !audioModalOpen && !audioPlayerOpen && (
                <Sheet title="Detalhes da roda" onClose={() => setDetalhe(null)}>
                    <div className="mk-who">
                        <Thumb descricao={itemDetalhe.descricao} codigo={itemDetalhe.codigo} />
                        <div><b>{itemDetalhe.descricao}</b><span className="mk-cod">{itemDetalhe.codigo}</span></div>
                    </div>
                    {detalhes(itemDetalhe)}
                </Sheet>
            )}

            <PendencyQuantityModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                item={modalConfig.item}
                factory={modalConfig.factory}
                stockQty={modalConfig.stockQty}
                pendencyQty={modalConfig.pendencyQty}
                currentQty={modalConfig.currentQty}
                onConfirm={handleConfirmQty}
            />

            <SketchModal
                isOpen={sketchModalOpen}
                onClose={() => setSketchModalOpen(false)}
                onSave={handleSaveSketch}
                onDelete={handleDeleteSketch}
                initialData={activeSketchItem ? sketches[activeSketchItem.codigo] : null}
                title={activeSketchItem?.title || ""}
            />

            <AudioRecorderModal
                isOpen={audioModalOpen}
                onClose={() => setAudioModalOpen(false)}
                onSave={handleSaveAudio}
                title={activeAudioItem?.title || ""}
            />

            <AudioPlayerModal
                isOpen={audioPlayerOpen}
                onClose={() => setAudioPlayerOpen(false)}
                onDelete={() => activeAudioItem && handleDeleteAudio(activeAudioItem.codigo)}
                audioUrl={activeAudioItem ? audios[activeAudioItem.codigo] : null}
                title={activeAudioItem?.title || ""}
            />

            {isClearWeekModalOpen && (
                <Sheet title="Zerar a semana?" onClose={isClearingWeek ? undefined : () => setIsClearWeekModalOpen(false)}>
                    <p className="mk-hint">Os pedidos atuais vão para o <b>histórico</b>. O <b>estoque</b> e a <b>pendência</b> também serão limpos.</p>
                    <div className="mk-stack">
                        <button type="button" className="mk-line mk-del" onClick={executeClearWeek} disabled={isClearingWeek}>
                            {isClearingWeek ? <Loader2 size={20} className="mk-spin" /> : <RotateCcw size={20} />}{isClearingWeek ? 'Zerando a semana' : 'Zerar semana'}
                        </button>
                        <button type="button" className="mk-line" onClick={() => setIsClearWeekModalOpen(false)} disabled={isClearingWeek}>Voltar</button>
                    </div>
                </Sheet>
            )}

            {isLocalPendenciesModalOpen && (
                <Sheet title="Só neste aparelho" onClose={() => setIsLocalPendenciesModalOpen(false)}>
                    <p className="mk-hint">{localPendingRows.length === 0 ? 'Tudo sincronizado. Nenhuma alteração está salva só neste aparelho.' : 'Pedidos salvos aqui que a nuvem ainda não confirmou.'}</p>
                    {localPendingRows.length > 0 && (
                        <ul className="mk-li mk-files">
                            {localPendingRows.map(row => (
                                <li key={`${row.codigo}-${row.factory}`}>
                                    <b className={`mk-f mk-f-${row.factory}`} style={{ minWidth: 64 }}>{factories.find(f => f.key === row.factory)?.nome ?? row.factory}</b>
                                    <div className="mk-rd"><b>{row.codigo}</b><p>Salvo {dataCurta(row.updated_at)}</p></div>
                                    <div className="mk-q"><b style={{ fontSize: 24 }}>{row.quantidade}</b></div>
                                </li>
                            ))}
                        </ul>
                    )}
                    <div className="mk-stack">
                        <button type="button" className="mk-go" onClick={handleManualSync} disabled={isSyncingPedidos || localPendingRows.length === 0}><RefreshCw size={21} className={cn(isSyncingPedidos && 'mk-spin')} />Sincronizar agora</button>
                        <button type="button" className="mk-line" onClick={copyLocalPendenciesReport}><Copy size={20} />Copiar relatório</button>
                        <button type="button" className="mk-line" onClick={downloadLocalPendenciesBackup}><Download size={20} />Baixar cópia (JSON)</button>
                    </div>
                </Sheet>
            )}

            {isExportModalOpen && (
                <Sheet title="Exportar pedidos" onClose={isExportLoading ? undefined : () => setIsExportModalOpen(false)}>
                    <p className="mk-hint">Gera um Excel com todos os pedidos atuais e os saldos de cada fábrica.</p>
                    <div className="mk-stack">
                        <button type="button" className="mk-go" onClick={executeExport} disabled={isExportLoading}>{isExportLoading ? <Loader2 size={21} className="mk-spin" /> : <Download size={21} />}{isExportLoading ? 'Gerando a planilha' : 'Gerar planilha'}</button>
                        <button type="button" className="mk-line" onClick={() => setIsExportModalOpen(false)} disabled={isExportLoading}>Cancelar</button>
                    </div>
                </Sheet>
            )}
        </AppShell>
    );
};
