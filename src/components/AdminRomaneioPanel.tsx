import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Check, ChevronDown, Download, FilePlus2, Link, Loader2, PackageOpen, RefreshCw, SearchX, Table2, Trash2, TriangleAlert, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { cn } from '../utils';
import {
    Romaneio,
    RomaneioItem,
    RomaneioTipo,
    getRomaneios,
    saveRomaneio,
    updateRomaneio,
    deleteRomaneio,
    exportRomaneioToExcel,
    parseMultipleExcelRomaneios,
    appendFilesToExistingRomaneio,
    linkRomaneioItemToStock,
    fetchAndSyncRomaneios
} from '../services/romaneioService';
import { getInventory, saveCloudCargaCodeMapping } from '../lib/supabase';
import { matchesSearchTerms } from '../utils/wheelVariations';
import { StockItem } from '../types';
import { FlagPR, FlagSC, FlagSP } from './StateFlags';
import { SCLoadOrdersAdmin } from './SCLoadOrdersAdmin';
import { romaneioOrigin } from '../utils/romaneioOrigin';
import { ConfirmDialog, ConfirmDialogConfig } from './ConfirmDialog';
import { ShellMode } from './ui/AppShell';
import { Abas, BotaoTopo, Busca, Campo, Filtros, Topo, Vazio } from './ui/campos';
import { TelaAdmin } from './ui/EntrarEquipe';
import { Sheet, Thumb } from './ui/parts';

const ORIGENS = [['PR', 'Paraná', FlagPR], ['SC', 'Santa Catarina', FlagSC], ['CM', 'Campinas', FlagSP]] as const;
const PLANILHAS = '.xlsx, .xls, .csv';

interface AdminRomaneioPanelProps {
    onBack: () => void;
    onNavigate: (mode: ShellMode) => void;
}

export const AdminRomaneioPanel: React.FC<AdminRomaneioPanelProps> = ({ onBack, onNavigate }) => {
    const [romaneios, setRomaneios] = useState<Romaneio[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
    const [selectedRomaneioForView, setSelectedRomaneioForView] = useState<Romaneio | null>(null);

    // Catálogo geral do estoque para a conferência e vínculos rápidos
    const [stockList, setStockList] = useState<StockItem[]>([]);

    // Estados do Formulário de Upload Multi-Planilhas
    const [isLoadingFiles, setIsLoadingFiles] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [parsedData, setParsedData] = useState<{
        nomeSugerido: string;
        arquivosProcessados: string[];
        itensConsolidados: {
            id?: string;
            codigo: string;
            codigoOriginal?: string;
            descricao: string;
            quantidade: number;
            local: string;
            estoqueDb: number;
            isIdentified?: boolean;
            arquivosOrigem?: string[];
        }[];
        totalPecas: number;
        totalCodigos: number;
        totalIdentificados: number;
        totalNaoIdentificados: number;
    } | null>(null);

    // Filtro da Prévia ('all' | 'identified' | 'unidentified')
    const [previewFilterTab, setPreviewFilterTab] = useState<'all' | 'identified' | 'unidentified'>('all');

    // Estados do Modal de Conferência / Vínculo de Código
    const [linkingItemIndex, setLinkingItemIndex] = useState<number | null>(null);
    const [linkingSearchQuery, setLinkingSearchQuery] = useState('');
    const [linkingSavedViewItem, setLinkingSavedViewItem] = useState<{ itemId: string; rawCode: string; currentDesc: string } | null>(null);

    const [formTitulo, setFormTitulo] = useState('');
    const [formNumero, setFormNumero] = useState('');
    const [formDestino, setFormDestino] = useState('');
    const [pendingUploadTipo, setPendingUploadTipo] = useState<RomaneioTipo>('PR');
    const [formTipo, setFormTipo] = useState<RomaneioTipo>('PR');
    const [selectedTab, setSelectedTab] = useState<'TODOS' | 'PR' | 'SC' | 'CM'>('TODOS');

    // Anexar planilha a um romaneio existente
    const [targetRomaneioIdForAppend, setTargetRomaneioIdForAppend] = useState<string | null>(null);

    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const appendFileInputRef = useRef<HTMLInputElement | null>(null);
    const [isSyncingCloud, setIsSyncingCloud] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const handleTriggerUpload = (tipo: RomaneioTipo) => {
        setPendingUploadTipo(tipo);
        setFormTipo(tipo);
        fileInputRef.current?.click();
    };

    // Carregar romaneios e catálogo ao montar
    const loadList = () => {
        const list = getRomaneios();
        setRomaneios(list);
    };

    // Sincronizar com a nuvem (Supabase)
    const handleSyncCloud = async () => {
        setIsSyncingCloud(true);
        try {
            const list = await fetchAndSyncRomaneios();
            setRomaneios(list);
            toast.success('Tudo igual à nuvem', { id: 'cloud-sync-toast', duration: 2500 });
        } catch (e) {
            console.warn('Erro ao sincronizar com Supabase:', e);
            toast.error('Não deu para buscar na nuvem', { id: 'cloud-sync-toast' });
        } finally {
            setIsSyncingCloud(false);
        }
    };

    useEffect(() => {
        loadList();
        // Sincronizar dados mais recentes da nuvem na abertura
        handleSyncCloud();

        getInventory().then((data) => {
            if (data && Array.isArray(data)) {
                setStockList(data as StockItem[]);
            }
        }).catch(err => console.warn('Erro ao carregar catálogo para conferência:', err));

        const handleUpdate = () => loadList();
        window.addEventListener('mkr_romaneios_updated', handleUpdate);
        return () => window.removeEventListener('mkr_romaneios_updated', handleUpdate);
    }, []);

    // Processar múltiplos arquivos Excel para criar novo romaneio
    const handleFilesSelected = async (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) return;

        const files = Array.from(fileList);
        const validExts = ['.xlsx', '.xls', '.csv'];
        const validFiles = files.filter(f => validExts.some(ext => f.name.toLowerCase().endsWith(ext)));

        if (validFiles.length === 0) {
            toast.error('Selecione arquivos Excel (.xlsx, .xls) ou .csv válidos.');
            return;
        }

        setIsLoadingFiles(true);
        const toastId = toast.loading(`Lendo e cruzando ${validFiles.length} planilha(s) com o banco de dados...`);

        try {
            const result = await parseMultipleExcelRomaneios(validFiles);

            if (result.itensConsolidados.length === 0) {
                toast.error('Nenhum código e quantidade válidos foram identificados nas planilhas.', { id: toastId });
                return;
            }

            setSelectedFiles(validFiles);
            setParsedData(result);
            setFormTitulo(result.nomeSugerido);
            setFormNumero(`ROM-${pendingUploadTipo}-${new Date().getFullYear()}-${String(romaneios.length + 1).padStart(3, '0')}`);
            setFormDestino('');
            setFormTipo(pendingUploadTipo);
            setPreviewFilterTab(result.totalNaoIdentificados > 0 ? 'unidentified' : 'all');

            if (result.totalNaoIdentificados > 0) {
                toast.dismiss(toastId);
            } else {
                toast.success(
                    `${result.totalCodigos} códigos consolidados (${result.totalPecas} peças)! 100% identificados no banco.`,
                    { id: toastId, duration: 4000 }
                );
            }
            setIsUploadModalOpen(true);
        } catch (error: any) {
            console.error('Erro ao ler planilhas:', error);
            toast.error(error.message || 'Erro ao processar planilhas Excel.', { id: toastId });
        } finally {
            setIsLoadingFiles(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    // Abrir modal de vínculo para um item na prévia de upload
    const handleOpenLinkModal = (index: number) => {
        if (!parsedData) return;
        const item = parsedData.itensConsolidados[index];
        setLinkingItemIndex(index);
        const initialSearch = (item.codigoOriginal || item.codigo).replace(/[-_]/g, ' ').trim();
        setLinkingSearchQuery(initialSearch);
    };

    // Confirmar vínculo de um item da prévia com uma roda do banco
    const handleConfirmLinkItem = async (selectedStock: StockItem) => {
        if (!parsedData || linkingItemIndex === null) return;

        const updatedItens = [...parsedData.itensConsolidados];
        const currentItem = updatedItens[linkingItemIndex];
        const rawCode = currentItem.codigoOriginal || currentItem.codigo;

        // Atualizar este item e quaisquer outros itens na mesma importação que compartilhem o mesmo código bruto
        updatedItens.forEach((it, idx) => {
            if ((it.codigoOriginal || it.codigo) === rawCode || idx === linkingItemIndex) {
                updatedItens[idx] = {
                    ...it,
                    codigo: selectedStock.codigo,
                    codigoOriginal: rawCode,
                    descricao: selectedStock.descricao,
                    local: selectedStock.local || 'SEM LOCAL',
                    estoqueDb: Number(selectedStock.quantidade) || 0,
                    isIdentified: true
                };
            }
        });

        // Salvar vínculo permanente no LocalStorage e Supabase
        const cleanRawCode = rawCode.trim().toUpperCase();
        if (cleanRawCode && cleanRawCode !== selectedStock.codigo.trim().toUpperCase()) {
            try {
                const saved = localStorage.getItem('@MK_WHEEL_CODE_MAPPINGS');
                const map = saved ? JSON.parse(saved) : {};
                map[cleanRawCode] = selectedStock.codigo;
                localStorage.setItem('@MK_WHEEL_CODE_MAPPINGS', JSON.stringify(map));
                await saveCloudCargaCodeMapping(cleanRawCode, selectedStock.codigo, selectedStock.descricao);
            } catch (err) {
                console.warn('Erro ao salvar mapeamento:', err);
            }
        }

        const totalIdentificados = updatedItens.filter(i => i.isIdentified).length;
        const totalNaoIdentificados = updatedItens.filter(i => !i.isIdentified).length;

        setParsedData({
            ...parsedData,
            itensConsolidados: updatedItens,
            totalIdentificados,
            totalNaoIdentificados
        });

        setLinkingItemIndex(null);
        setLinkingSearchQuery('');
        toast.success(`Código "${rawCode}" vinculado. Vale em todos os aparelhos.`);
    };

    // Abrir modal de vínculo para um item em romaneio já salvo
    const handleOpenLinkSavedViewModal = (itemId: string, rawCode: string, currentDesc: string) => {
        setLinkingSavedViewItem({ itemId, rawCode, currentDesc });
        setLinkingSearchQuery(rawCode.replace(/[-_]/g, ' ').trim());
    };

    // Confirmar vínculo para romaneio já salvo
    const handleConfirmLinkSavedItem = async (selectedStock: StockItem) => {
        if (!selectedRomaneioForView || !linkingSavedViewItem) return;

        const updated = await linkRomaneioItemToStock(
            selectedRomaneioForView.id,
            linkingSavedViewItem.itemId,
            selectedStock,
            linkingSavedViewItem.rawCode
        );

        if (updated) {
            setSelectedRomaneioForView(updated);
            loadList();
            toast.success(`Item vinculado a "${selectedStock.codigo}" e salvo em todos os aparelhos`);
        }
        setLinkingSavedViewItem(null);
        setLinkingSearchQuery('');
    };

    // Filtragem de produtos no catálogo para o modal de vínculo
    const filteredStockForLinking = useMemo(() => {
        if (!linkingSearchQuery.trim()) return stockList.slice(0, 40);
        const q = linkingSearchQuery.toLowerCase().trim();
        const tokens = q.split(/\s+/).filter(Boolean);

        return stockList.filter(s => {
            const code = (s.codigo || '').toLowerCase();
            const desc = (s.descricao || '').toLowerCase();
            const loc = (s.local || '').toLowerCase();
            return matchesSearchTerms(tokens, s.descricao || '', tok => code.includes(tok) || desc.includes(tok) || loc.includes(tok));
        }).slice(0, 50);
    }, [stockList, linkingSearchQuery]);

    // Filtragem da tabela de prévia por tab ('all' | 'identified' | 'unidentified')
    const previewItemsFiltered = useMemo(() => {
        if (!parsedData) return [];
        if (previewFilterTab === 'identified') {
            return parsedData.itensConsolidados.filter(i => i.isIdentified);
        }
        if (previewFilterTab === 'unidentified') {
            return parsedData.itensConsolidados.filter(i => !i.isIdentified);
        }
        return parsedData.itensConsolidados;
    }, [parsedData, previewFilterTab]);

    const linkingCurrentItemRawCode = linkingItemIndex !== null && parsedData
        ? (parsedData.itensConsolidados[linkingItemIndex].codigoOriginal || parsedData.itensConsolidados[linkingItemIndex].codigo)
        : linkingSavedViewItem ? linkingSavedViewItem.rawCode : '';

    const linkingCurrentItemRawDesc = linkingItemIndex !== null && parsedData
        ? parsedData.itensConsolidados[linkingItemIndex].descricao
        : linkingSavedViewItem ? linkingSavedViewItem.currentDesc : '';

    // Adicionar mais arquivos à pré-visualização atual
    const handleAddMoreFilesToPreview = async (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) return;
        const newFiles = Array.from(fileList);
        const allFiles = [...selectedFiles, ...newFiles];

        setIsLoadingFiles(true);
        const toastId = toast.loading(`Re-consolidando ${allFiles.length} planilhas...`);

        try {
            const result = await parseMultipleExcelRomaneios(allFiles);
            setSelectedFiles(allFiles);
            setParsedData(result);
            toast.success(`${allFiles.length} planilhas mescladas com sucesso!`, { id: toastId });
        } catch (err: any) {
            toast.error('Erro ao mesclar planilhas adicionais.', { id: toastId });
        } finally {
            setIsLoadingFiles(false);
        }
    };

    // Anexar arquivo a um romaneio existente já publicado
    const handleAppendFilesToExisting = async (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0 || !targetRomaneioIdForAppend) return;

        const files = Array.from(fileList);
        const toastId = toast.loading(`Anexando ${files.length} planilha(s) ao romaneio...`);

        try {
            const updated = await appendFilesToExistingRomaneio(targetRomaneioIdForAppend, files);
            if (updated) {
                toast.success(`Planilha anexada! Romaneio atualizado para ${updated.totalPecas} peças.`, { id: toastId });
                loadList();
                if (selectedRomaneioForView?.id === updated.id) {
                    setSelectedRomaneioForView(updated);
                }
            } else {
                toast.error('Romaneio não encontrado para atualização.', { id: toastId });
            }
        } catch (err: any) {
            toast.error(err.message || 'Erro ao anexar arquivo ao romaneio.', { id: toastId });
        } finally {
            setTargetRomaneioIdForAppend(null);
            if (appendFileInputRef.current) appendFileInputRef.current.value = '';
        }
    };

    // Confirmar e Salvar o Romaneio
    const handleConfirmImport = async () => {
        if (!parsedData) return;

        if (!formTitulo.trim()) {
            toast.error('Digite um título ou identificação para o romaneio');
            return;
        }

        setIsSaving(true);
        try {
            const saved = saveRomaneio({
                titulo: formTitulo,
                numero: formNumero,
                tipo: formTipo,
                clienteOuDestino: formDestino,
                itens: parsedData.itensConsolidados,
                arquivos: parsedData.arquivosProcessados
            });

            toast.success(`Carga "${saved.titulo}" publicada. Já aparece em todos os aparelhos.`, { duration: 4500 });
            setIsUploadModalOpen(false);
            setParsedData(null);
            setSelectedFiles([]);
            loadList();
        } catch (error) {
            console.error('Erro ao salvar romaneio:', error);
            toast.error('Erro ao salvar romaneio');
        } finally {
            setIsSaving(false);
        }
    };

    // Excluir Romaneio com feedback visual e sincronização assíncrona
    const handleDelete = async (id: string) => {
        setDeletingId(id);
        const toastId = toast.loading(`Excluindo romaneio...`);
        try {
            const success = await deleteRomaneio(id);
            if (success) {
                toast.success('Romaneio excluído com sucesso.', { id: toastId });
            } else {
                toast.error('Excluído localmente (confira a internet).', { id: toastId });
            }
            loadList();
            if (selectedRomaneioForView?.id === id) {
                setSelectedRomaneioForView(null);
            }
        } catch (error) {
            console.error('Erro ao excluir romaneio:', error);
            toast.error('Erro ao excluir romaneio.', { id: toastId });
        } finally {
            setDeletingId(null);
        }
    };

    const [mudarOrigem, setMudarOrigem] = useState<Romaneio | null>(null);
    const [confirmar, setConfirmar] = useState<ConfirmDialogConfig | null>(null);
    const [viewTab, setViewTab] = useState<'todas' | 'ok' | 'parte' | 'falta'>('todas');

    const pedirExclusao = (r: Romaneio) => setConfirmar({
        title: 'Excluir esta carga?', message: `${r.titulo}, com ${r.totalPecas} rodas, sai de todos os aparelhos.`,
        actions: [{ label: 'Excluir carga', variant: 'danger', onClick: () => void handleDelete(r.id) }, { label: 'Voltar', onClick: () => {} }],
    });
    const trocarOrigem = (tipo: RomaneioTipo) => {
        if (!mudarOrigem) return;
        updateRomaneio(mudarOrigem.id, { tipo });
        toast.success(`Carga de ${ORIGENS.find(o => o[0] === tipo)![1]}`, { duration: 2500 });
        setMudarOrigem(null);
        loadList();
    };

    const countPR = useMemo(() => {
        return romaneios.filter(r => (romaneioOrigin(r)) === 'PR').length;
    }, [romaneios]);

    const countSC = useMemo(() => {
        return romaneios.filter(r => (romaneioOrigin(r)) === 'SC').length;
    }, [romaneios]);

    const countCM = useMemo(() => romaneios.filter(r => romaneioOrigin(r) === 'CM').length, [romaneios]);

    // Filtragem na busca e por Aba (TODOS / PR / SC / CM)
    const filteredRomaneios = useMemo(() => {
        return romaneios.filter(r => {
            const rTipo = romaneioOrigin(r);
            if (selectedTab !== 'TODOS' && rTipo !== selectedTab) {
                return false;
            }

            const q = searchTerm.toLowerCase();
            return (
                r.titulo.toLowerCase().includes(q) ||
                r.numero.toLowerCase().includes(q) ||
                (r.clienteOuDestino && r.clienteOuDestino.toLowerCase().includes(q))
            );
        });
    }, [romaneios, selectedTab, searchTerm]);

    const pecas = romaneios.reduce((acc, r) => acc + r.totalPecas, 0);
    const contagem = { PR: countPR, SC: countSC, CM: countCM };
    const rodas = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'roda' : 'rodas'}`;
    const cod = (codigo: string, original?: string) => <span className="mk-cod">{codigo}{original && original !== codigo && ` (na planilha: ${original})`}</span>;
    const semLocal = (local?: string) => !local || /^(n\/a|sem local)$/i.test(local.trim());
    const daCarga = (quantidade: number, local: string, estoqueDb: number) => (
        <p>
            <span className={cn(semLocal(local) && 'mk-warn')}>{semLocal(local) ? 'Sem local' : <>Local <strong>{local}</strong></>}</span>
            <span className={cn(quantidade > estoqueDb && 'mk-warn')}>Estoque <strong>{estoqueDb}</strong></span>
        </p>
    );
    const fecharVinculo = () => { setLinkingItemIndex(null); setLinkingSavedViewItem(null); setLinkingSearchQuery(''); };
    const situacao = (it: RomaneioItem) => (it.conferido >= it.quantidade ? 'ok' : it.conferido > 0 ? 'parte' : 'falta');
    const ver = selectedRomaneioForView;
    const daTabela = ver ? ver.itens.filter(it => viewTab === 'todas' || situacao(it) === viewTab) : [];

    return (
        <TelaAdmin onNavigate={onNavigate}>
            <input ref={appendFileInputRef} type="file" multiple accept={PLANILHAS} hidden onChange={e => handleAppendFilesToExisting(e.target.files)} />
            <input ref={fileInputRef} type="file" multiple accept={PLANILHAS} hidden onChange={e => handleFilesSelected(e.target.files)} />
            <Topo dentro titulo="Cargas" texto={isSyncingCloud ? 'Buscando na nuvem' : `${romaneios.length} ${romaneios.length === 1 ? 'carga' : 'cargas'}, ${rodas(pecas)}`} onBack={onBack} voltar="Voltar à Administração">
                <BotaoTopo icon={RefreshCw} nome="Atualizar" onClick={handleSyncCloud} disabled={isSyncingCloud} girando={isSyncingCloud} />
            </Topo>

            <h2 className="mk-sub">Importar planilha da carga</h2>
            <div className="mk-sobe">
                {ORIGENS.map(([tipo, nome, Flag]) => (
                    <button key={tipo} type="button" className="mk-red" disabled={isLoadingFiles} onClick={() => handleTriggerUpload(tipo)}>
                        <Flag className="mk-flag" /><b>{nome}</b><small>{contagem[tipo]} {contagem[tipo] === 1 ? 'ativa' : 'ativas'}</small>
                        {isLoadingFiles && pendingUploadTipo === tipo ? <Loader2 size={20} className="animate-spin" /> : <Upload size={20} />}
                    </button>
                ))}
            </div>
            <ul className="mk-li mk-menu mk-2c" style={{ marginBottom: 10 }}><SCLoadOrdersAdmin /><SCLoadOrdersAdmin origem="CM" /></ul>

            <Filtros nome="De onde vem" value={selectedTab} onChange={setSelectedTab} itens={[
                { id: 'TODOS', nome: 'Todas', n: romaneios.length }, { id: 'PR', nome: 'Paraná', n: countPR }, { id: 'SC', nome: 'SC', n: countSC }, { id: 'CM', nome: 'Campinas', n: countCM },
            ]} />
            <Busca value={searchTerm} onChange={setSearchTerm} dica="Título, número ou destino" />

            {filteredRomaneios.length === 0 ? (
                searchTerm || selectedTab !== 'TODOS'
                    ? <Vazio icon={SearchX} titulo="Nenhuma carga encontrada" texto="Confira a busca e os filtros." />
                    : <Vazio icon={PackageOpen} titulo="Nenhuma carga ainda" texto="Toque no estado lá em cima e escolha uma ou mais planilhas da mesma carga." />
            ) : (
                <ul className="mk-cgs">
                    {filteredRomaneios.map(r => {
                        const percent = r.totalPecas > 0 ? Math.round((r.totalConferido / r.totalPecas) * 100) : 0;
                        const pronta = r.status === 'concluido' || percent === 100;
                        const [, nome, Flag] = ORIGENS.find(o => o[0] === romaneioOrigin(r)) || ORIGENS[0];
                        const planilhas = (r.arquivos || []).length;
                        return (
                            <li key={r.id} className="mk-pc">
                                <div className="mk-rowhd">
                                    <button type="button" className="mk-bandeira" onClick={() => setMudarOrigem(r)} aria-label={`Carga de ${nome}. Trocar`}><Flag className="mk-flag" /><ChevronDown size={16} /></button>
                                    <div><b>{r.titulo}</b><span className="mk-cod">{r.numero}</span></div>
                                    <em className={cn(pronta ? 'mk-cer' : r.totalConferido > 0 ? '' : 'mk-warn')}>{pronta && <Check size={16} strokeWidth={3} />}{pronta ? 'Concluída' : r.totalConferido > 0 ? 'Em andamento' : 'Pendente'}</em>
                                </div>
                                <p>{r.totalItens} códigos, <strong>{rodas(r.totalPecas)}</strong>{planilhas > 1 && `, ${planilhas} planilhas`}</p>
                                <p>{[new Date(r.dataCriacao).toLocaleDateString('pt-BR'), r.clienteOuDestino, `${percent}% conferido`].filter(Boolean).join(', ')}</p>
                                <div className="mk-ac">
                                    <button type="button" className="mk-sel" onClick={() => { setViewTab('todas'); setSelectedRomaneioForView(r); }}><Table2 size={18} />Ver tabela</button>
                                    <button type="button" onClick={() => { setTargetRomaneioIdForAppend(r.id); appendFileInputRef.current?.click(); }} title="Juntar mais uma planilha nesta carga"><FilePlus2 size={18} />Planilha</button>
                                    <button type="button" onClick={() => exportRomaneioToExcel(r)} aria-label="Baixar Excel" title="Baixar Excel"><Download size={19} /></button>
                                    <button type="button" className="mk-optd" onClick={() => pedirExclusao(r)} disabled={deletingId === r.id} aria-label="Excluir carga" title="Excluir carga">{deletingId === r.id ? <Loader2 size={19} className="animate-spin" /> : <Trash2 size={19} />}</button>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}

            {mudarOrigem && (
                <Sheet title="De onde vem esta carga?" onClose={() => setMudarOrigem(null)}>
                    <p className="mk-hint">{mudarOrigem.titulo}</p>
                    <div className="mk-stack">
                        {ORIGENS.map(([tipo, nome, Flag]) => {
                            const on = romaneioOrigin(mudarOrigem) === tipo;
                            return <button key={tipo} type="button" aria-pressed={on} className={cn('mk-line', on && 'mk-sel')} onClick={() => trocarOrigem(tipo)}><Flag className="mk-flag" />{nome}</button>;
                        })}
                    </div>
                </Sheet>
            )}

            {/* Conferir a planilha antes de publicar. Não fecha tocando fora: a leitura seria perdida */}
            {isUploadModalOpen && parsedData && (
                <Sheet title="Conferir a planilha" className="mk-tall mk-largo">
                    <Abas nome="De onde vem" value={formTipo} onChange={tipo => { setFormTipo(tipo); setFormNumero(formNumero.replace(/-(PR|SC|CM)-/, `-${tipo}-`)); }}
                        itens={[{ id: 'PR', nome: 'Paraná' }, { id: 'SC', nome: 'SC' }, { id: 'CM', nome: 'Campinas' }]} />
                    <Campo nome="Nome da carga" value={formTitulo} onChange={setFormTitulo} placeholder="Ex: Carga SC, lote 1" />
                    <div className="mk-par">
                        <Campo nome="Número" value={formNumero} onChange={setFormNumero} placeholder="Ex: ROM-2026-001" />
                        <Campo nome="Destino" value={formDestino} onChange={setFormDestino} placeholder="Filial, transportadora" />
                    </div>
                    <p className="mk-hint">{parsedData.arquivosProcessados.join(', ')}</p>
                    <label className={cn('mk-line mk-arq', isLoadingFiles && 'mk-off')}>{isLoadingFiles ? <Loader2 size={19} className="animate-spin" /> : <FilePlus2 size={19} />}Juntar outra planilha
                        <input type="file" multiple accept={PLANILHAS} disabled={isLoadingFiles} onChange={e => handleAddMoreFilesToPreview(e.target.files)} />
                    </label>
                    {parsedData.totalNaoIdentificados > 0 && (
                        <div className="mk-note mk-yel"><TriangleAlert size={22} /><div>{parsedData.totalNaoIdentificados} {parsedData.totalNaoIdentificados === 1 ? 'código não foi achado' : 'códigos não foram achados'}<small>Vincule uma vez e o app lembra na próxima</small></div></div>
                    )}
                    <Filtros nome="Situação do código" value={previewFilterTab} onChange={setPreviewFilterTab} itens={[
                        { id: 'all', nome: 'Todas', n: parsedData.totalCodigos }, { id: 'identified', nome: 'Achadas', n: parsedData.totalIdentificados },
                        { id: 'unidentified', nome: 'Sem roda', n: parsedData.totalNaoIdentificados, atencao: parsedData.totalNaoIdentificados > 0 },
                    ]} />
                    {previewItemsFiltered.length === 0 && <p className="mk-hint">Nenhuma roda aqui.</p>}
                    {previewItemsFiltered.length > 0 && <ul className="mk-li mk-imp">
                        {previewItemsFiltered.map(it => {
                            const abrir = () => handleOpenLinkModal(parsedData.itensConsolidados.indexOf(it));
                            return (
                                <li key={it.id || `${it.codigo}_${it.descricao}`}>
                                    {it.isIdentified ? <Thumb descricao={it.descricao} codigo={it.codigo} /> : <span className="mk-th mk-noimg"><TriangleAlert size={24} /></span>}
                                    <div className="mk-rd"><b>{it.descricao || 'Sem descrição'}</b>{cod(it.codigo, it.codigoOriginal)}
                                        {it.isIdentified ? daCarga(it.quantidade, it.local, it.estoqueDb) : <button type="button" className="mk-tag mk-amb" onClick={abrir}><Link size={17} />Vincular roda</button>}
                                    </div>
                                    <strong className="mk-qtd">{it.quantidade}</strong>
                                    {it.isIdentified && <button type="button" className="mk-more" aria-label={`Trocar a roda de ${it.codigo}`} title="Trocar a roda" onClick={abrir}><Link size={20} /></button>}
                                </li>
                            );
                        })}
                    </ul>}
                    <div className="mk-end mk-envb2">
                        <button type="button" className="mk-line" onClick={() => setIsUploadModalOpen(false)}>Cancelar</button>
                        <button type="button" className="mk-go" onClick={handleConfirmImport} disabled={isSaving || isLoadingFiles}>{isSaving && <Loader2 size={20} className="animate-spin" />}Publicar {rodas(parsedData.totalPecas)}</button>
                    </div>
                </Sheet>
            )}

            {ver && (
                <Sheet title={ver.titulo} className="mk-tall mk-largo" onClose={() => setSelectedRomaneioForView(null)}>
                    <p className="mk-hint">{ver.numero}, {ORIGENS.find(o => o[0] === romaneioOrigin(ver))?.[1]}. {ver.totalItens} códigos, {rodas(ver.totalPecas)}, {ver.totalConferido} conferidas{ver.arquivos?.length > 1 && `, ${ver.arquivos.length} planilhas`}</p>
                    <Filtros nome="Conferência" value={viewTab} onChange={setViewTab} itens={[
                        { id: 'todas', nome: 'Todas', n: ver.itens.length },
                        { id: 'ok', nome: 'Conferidas', n: ver.itens.filter(i => situacao(i) === 'ok').length },
                        { id: 'parte', nome: 'Em parte', n: ver.itens.filter(i => situacao(i) === 'parte').length },
                        { id: 'falta', nome: 'Faltam', n: ver.itens.filter(i => situacao(i) === 'falta').length },
                    ]} />
                    {daTabela.length === 0 && <p className="mk-hint">Nenhuma roda aqui.</p>}
                    {daTabela.length > 0 && <ul className="mk-li mk-imp">
                        {daTabela.map(it => {
                            const vinculada = it.isIdentified || !semLocal(it.local);
                            const abrir = () => handleOpenLinkSavedViewModal(it.id, it.codigoOriginal || it.codigo, it.descricao);
                            const s = situacao(it);
                            return (
                                <li key={it.id}>
                                    <Thumb descricao={it.descricao} codigo={it.codigo} />
                                    <div className="mk-rd"><b>{it.descricao || 'Sem descrição'}</b>{cod(it.codigo, it.codigoOriginal)}
                                        {daCarga(it.quantidade, it.local, it.estoqueDb)}
                                        <p><span className={s === 'ok' ? 'mk-cer' : s === 'parte' ? 'mk-warn' : ''}>{s === 'ok' ? <><Check size={16} strokeWidth={3} />Conferida</> : s === 'parte' ? `${it.conferido} de ${it.quantidade} conferidas` : 'Ainda não conferida'}</span></p>
                                        {!vinculada && <button type="button" className="mk-tag mk-amb" onClick={abrir}><Link size={17} />Vincular roda</button>}
                                    </div>
                                    <strong className="mk-qtd">{it.quantidade}</strong>
                                    {vinculada && <button type="button" className="mk-more" aria-label={`Trocar a roda de ${it.codigo}`} title="Trocar a roda" onClick={abrir}><Link size={20} /></button>}
                                </li>
                            );
                        })}
                    </ul>}
                    <div className="mk-end mk-envb2">
                        <button type="button" className="mk-line mk-del" onClick={() => pedirExclusao(ver)} disabled={deletingId === ver.id}>{deletingId === ver.id ? <Loader2 size={19} className="animate-spin" /> : <Trash2 size={19} />}Excluir</button>
                        <button type="button" className="mk-go" onClick={() => exportRomaneioToExcel(ver)}><Download size={20} />Baixar Excel</button>
                    </div>
                </Sheet>
            )}

            {(linkingItemIndex !== null || linkingSavedViewItem !== null) && (
                <Sheet title="Qual é esta roda?" className="mk-tall" onClose={fecharVinculo}>
                    <p className="mk-hint">Na planilha: {linkingCurrentItemRawDesc}<span className="mk-cod">{linkingCurrentItemRawCode}</span></p>
                    <Busca value={linkingSearchQuery} onChange={setLinkingSearchQuery} dica="Código, aro, modelo ou descrição" autoFocus />
                    {filteredStockForLinking.length === 0 && <Vazio icon={SearchX} titulo="Nenhuma roda encontrada" texto="Procure só pelo aro (15) ou pelo modelo (K72)." />}
                    {filteredStockForLinking.length > 0 && <ul className="mk-li">
                        {filteredStockForLinking.map(item => (
                            <li key={item.codigo}>
                                <button type="button" className="mk-pickrow" onClick={() => { if (linkingItemIndex !== null) void handleConfirmLinkItem(item); else if (linkingSavedViewItem) void handleConfirmLinkSavedItem(item); }}>
                                    <Thumb descricao={item.descricao} codigo={item.codigo} />
                                    <span className="mk-rd"><b>{item.descricao}</b><span className="mk-cod">{item.codigo}</span>{daCarga(0, item.local || '', Number(item.quantidade) || 0)}</span>
                                    <span className="mk-tag" style={{ margin: 0 }}>Usar</span>
                                </button>
                            </li>
                        ))}
                    </ul>}
                </Sheet>
            )}
            <ConfirmDialog config={confirmar} onClose={() => setConfirmar(null)} />
        </TelaAdmin>
    );
};
