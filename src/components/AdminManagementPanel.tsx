import React, { useState, useEffect } from 'react';
import { Download, History as HistoryIcon, Pencil, RotateCcw, SearchX, Table2, Tag } from 'lucide-react';
import { toast } from 'react-hot-toast';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

import { 
    getPendenciasInventory, 
    loadPedidosFabrica, 
    archiveAndClearPedidos, 
    getItemTags,
    getAllCloudSketches,
    getAllCloudAudios,
    getGlobalTags,
    addGlobalTag,
    deleteGlobalTag,
    getPhotoOverrides
} from '../lib/supabase';
import { setPhotoOverrides } from '../utils/photoUtils';
import { getAllSketches, getAllAudioKeys, getAudio, deleteSketch, deleteAudio } from '../lib/sketchStore';
import { StockItem } from '../types';
import { ConfirmDialog, ConfirmDialogConfig } from './ConfirmDialog';
import { ShellMode } from './ui/AppShell';
import { BotaoTopo, Busca, Campo, Opcao, Topo, Vazio } from './ui/campos';
import { Carregando, TelaAdmin } from './ui/EntrarEquipe';
import { Etiquetas, TotaisSemana } from './ui/pendadmin';
import { Sheet, Thumb } from './ui/parts';

interface AdminManagementPanelProps {
    onBack: () => void;
    onViewTable: () => void;
    onViewHistory: () => void;
    onNavigate: (mode: ShellMode) => void;
}

export const AdminManagementPanel: React.FC<AdminManagementPanelProps> = ({ onBack, onViewTable, onViewHistory, onNavigate }) => {
    const [stock, setStock] = useState<StockItem[]>([]);
    const [pendencies, setPendencies] = useState<Record<string, any>>({});
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editValues, setEditValues] = useState<{ descricao?: string, preco?: number }>({});
    const [isExporting, setIsExporting] = useState(false);
    const [allTags, setAllTags] = useState<Record<string, string[]>>({});
    
    // Gestão de Tags Globais
    const [globalTags, setGlobalTags] = useState<string[]>([]);
    const [isTagModalOpen, setIsTagModalOpen] = useState(false);
    const [confirmar, setConfirmar] = useState<ConfirmDialogConfig | null>(null);
    const [newTagName, setNewTagName] = useState("");


    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setIsLoading(true);
        try {
            const inventory = await getPendenciasInventory() || [];
            const pendsData = await loadPedidosFabrica();
            const tags = await getItemTags();
            const gTags = await getGlobalTags();
            const overrides = await getPhotoOverrides();

            setPhotoOverrides(overrides);

            // Organizar pedidos no formato Record<codigo, Record<factory, qty>>
            const pends: Record<string, any> = {};
            pendsData.forEach((row: any) => {
                if (!pends[row.codigo]) {
                    pends[row.codigo] = { MK: 0, MOLERI: 0, CM: 0, OLIMPO: 0 };
                }
                pends[row.codigo][row.factory] = row.quantidade;
            });

            setStock(inventory);
            setPendencies(pends);
            setAllTags(tags);
            setGlobalTags(gTags);
        } catch (error) {
            toast.error('Não deu para carregar as pendências');
        } finally {
            setIsLoading(false);
        }
    };

    // Cálculos para o Dashboard
    const totals = React.useMemo(() => {
        const stats = {
            totalStock: 0,
            totalPnd: 0,
            totalOrders: 0,
            byFactoryEst: { MK: 0, MOLERI: 0, CM: 0, OLIMPO: 0 },
            byFactoryPnd: { MK: 0, MOLERI: 0, CM: 0, OLIMPO: 0 },
            byFactoryOrders: { MK: 0, MOLERI: 0, CM: 0, OLIMPO: 0 }
        };

        stock.forEach(item => {
            // Estoque
            stats.byFactoryEst.MK += (item.est_mk || 0);
            stats.byFactoryEst.MOLERI += (item.est_moleri || 0);
            stats.byFactoryEst.CM += (item.est_cm || 0);
            stats.byFactoryEst.OLIMPO += (item.est_olimpo || 0);
            stats.totalStock += (item.est_mk || 0) + (item.est_moleri || 0) + (item.est_cm || 0) + (item.est_olimpo || 0);

            // Pendencias
            stats.byFactoryPnd.MK += (item.pend_mk || 0);
            stats.byFactoryPnd.MOLERI += (item.pend_moleri || 0);
            stats.byFactoryPnd.CM += (item.pend_cm || 0);
            stats.byFactoryPnd.OLIMPO += (item.pend_olimpo || 0);
            stats.totalPnd += (item.pend_mk || 0) + (item.pend_moleri || 0) + (item.pend_cm || 0) + (item.pend_olimpo || 0);
            
            // Pedidos
            const itemPends = pendencies[item.codigo] || {};
            Object.keys(itemPends).forEach(factory => {
                const qty = itemPends[factory] || 0;
                stats.totalOrders += qty;
                if (stats.byFactoryOrders[factory as keyof typeof stats.byFactoryOrders] !== undefined) {
                    stats.byFactoryOrders[factory as keyof typeof stats.byFactoryOrders] += qty;
                }
            });
        });

        return stats;
    }, [stock, pendencies]);



    const handleExportExcel = async () => {
        setIsExporting(true);
        const loadingToast = toast.loading('Gerando a planilha');

        try {
            // Buscar dados de mídia frescos para o export
            const sketches = await getAllCloudSketches();
            const audios = await getAllCloudAudios();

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
                    left: 0.3, right: 0.3, top: 0.3, bottom: 0.3,
                    header: 0.1, footer: 0.1
                },
                printTitlesRow: '1:2',
                printArea: `B1:P${stock.length + 3}`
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
            worksheet.spliceRows(1, 0, []);
            const titleRow = worksheet.getRow(1);
            titleRow.height = 40;
            worksheet.mergeCells('B1:P1');
            const titleCell = worksheet.getCell('B1');
            const today = new Date().toLocaleDateString('pt-BR').split('/').join(' ');
            titleCell.value = `PEDIDO MK /SC/SP/RS ${today}`;
            titleCell.font = { bold: true, italic: true, size: 14 };
            titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

            // 4. Cabeçalho na Linha 2
            const headerRow = worksheet.getRow(2);
            headerRow.height = 35;
            headerRow.eachCell((cell) => {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E0E0' } };
                cell.font = { bold: true, size: 11, color: { argb: 'FF000000' } };
                cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
                cell.border = {
                    top: { style: 'thin', color: { argb: 'FF000000' } },
                    left: { style: 'thin', color: { argb: 'FF000000' } },
                    bottom: { style: 'thin', color: { argb: 'FF000000' } },
                    right: { style: 'thin', color: { argb: 'FF000000' } }
                };
            });

            // 5. Adicionar Dados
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
                    tags: (allTags[item.codigo] || []).join(', '),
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

                    if (colNumber === 1 || colNumber >= 3) {
                        cell.alignment = { vertical: 'middle', horizontal: 'center' };
                    }

                    if (colNumber === 4) {
                        cell.numFmt = '"R$ " #,##0.00';
                        cell.alignment = { vertical: 'middle', horizontal: 'right' };
                    }

                    // Ocultar zeros nas ordens
                    if ([7, 10, 13, 16].includes(colNumber) && cell.value === 0) {
                        cell.value = null;
                    }
                });
            });

            // 6. Totais
            const lastDataRowIndex = stock.length + 2;
            const totalRowIndex = lastDataRowIndex + 1;
            const totalRow = worksheet.addRow({});
            totalRow.height = 30;
            totalRow.getCell(1).value = 'TOTAL GERAL';
            totalRow.getCell(1).font = { bold: true, size: 10 };
            totalRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
            worksheet.mergeCells(`A${totalRowIndex}:B${totalRowIndex}`);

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
            }

            const buffer = await workbook.xlsx.writeBuffer();
            const dateStr = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-');
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            saveAs(blob, `Relatorio_Geral_${dateStr}.xlsx`);

            toast.success('Planilha pronta', { id: loadingToast });
        } catch (err) {
            console.error(err);
            toast.error("Erro ao gerar Excel", { id: loadingToast });
        } finally {
            setIsExporting(false);
        }
    };

    const handleAddTag = async () => {
        if (!newTagName.trim()) return;
        const success = await addGlobalTag(newTagName.trim());
        if (success) {
            setGlobalTags(prev => [...prev, newTagName.trim().toUpperCase()].sort());
            setNewTagName("");
            toast.success('Etiqueta adicionada');
        } else {
            toast.error('Não deu para adicionar a etiqueta');
        }
    };

    const handleDeleteTag = async (tagName: string) => {
        const success = await deleteGlobalTag(tagName);
        if (success) {
            setGlobalTags(prev => prev.filter(t => t !== tagName));
            toast.success('Etiqueta removida');
        } else {
            toast.error('Não deu para remover a etiqueta');
        }
    };

    const handleClearWeek = async () => {
            const loadingToast = toast.loading('Guardando a semana no Histórico');
            try {
                // 1. Coletar Etiquetas
                const tags = await getItemTags();

                // 2. Coletar Rascunhos
                const sketches = await getAllSketches();

                // 3. Coletar Áudios (e converter Blobs para Base64 para arquivamento no JSON)
                const audioKeys = await getAllAudioKeys();
                const audios: Record<string, string> = {};
                
                for (const key of audioKeys) {
                    const blob = await getAudio(key);
                    if (blob) {
                        const base64 = await new Promise<string>((resolve) => {
                            const reader = new FileReader();
                            reader.onloadend = () => resolve(reader.result as string);
                            reader.readAsDataURL(blob);
                        });
                        audios[key] = base64;
                    }
                }

                // 4. Executar Arquivamento com Metadados
                await archiveAndClearPedidos({ tags, sketches, audios });
                
                // 5. Limpar armazenamento LOCAL (IndexedDB) para não sobrar rascunhos e áudios na nova semana
                for (const key of Object.keys(sketches)) await deleteSketch(key);
                for (const key of audioKeys) await deleteAudio(key);

                toast.success('Semana zerada. Os pedidos estão no Histórico.', { id: loadingToast });
                loadData();
            } catch (error) {
                console.error(error);
                toast.error("Erro ao zerar semana", { id: loadingToast });
            }
    };

    const startEditing = (item: StockItem) => {
        setEditingId(item.codigo);
        setEditValues({ descricao: item.descricao, preco: item.preco });
    };

    const saveEdit = () => {
        // Logica para salvar no DB local/Supabase
        // Por enquanto apenas feedback visual ja que o inventário base costuma vir do Excel
        toast.success("Alteração salva (Simulação)");
        setEditingId(null);
    };

    const filteredStock = stock.filter(item => 
        item.codigo.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.descricao.toLowerCase().includes(searchQuery.toLowerCase())
    ).slice(0, 100);


    const editando = editingId ? stock.find(i => i.codigo === editingId) : undefined;
    return (
        <TelaAdmin onNavigate={onNavigate}>
            <Topo dentro titulo="Pendências da semana" texto={isLoading ? 'Carregando' : `${stock.length.toLocaleString('pt-BR')} rodas`} onBack={onBack} voltar="Voltar à Administração">
                <BotaoTopo icon={Download} nome="Exportar" onClick={handleExportExcel} disabled={isExporting || isLoading} />
            </Topo>
            {isLoading ? <Carregando texto="Carregando as pendências" /> : <>
                <TotaisSemana t={totals} />
                <button type="button" className="mk-go" style={{ marginBottom: 10 }} onClick={onViewTable}><Table2 size={21} />Abrir a tabela</button>
                <ul className="mk-li mk-menu mk-2c">
                    <Opcao icon={HistoryIcon} nome="Histórico" texto="Pedidos das semanas passadas" onClick={onViewHistory} />
                    <Opcao icon={Tag} nome="Etiquetas" texto="As que a equipe pode usar" n={globalTags.length} onClick={() => setIsTagModalOpen(true)} />
                    <Opcao apagar icon={RotateCcw} nome="Zerar a semana" texto="Guarda os pedidos no Histórico" onClick={() => setConfirmar({
                        title: 'Zerar a semana?', message: 'Os pedidos, as etiquetas, os bilhetes e os áudios vão para o Histórico e a tabela começa do zero.',
                        actions: [{ label: 'Zerar a semana', variant: 'danger', onClick: () => void handleClearWeek() }, { label: 'Voltar', onClick: () => {} }],
                    })} />
                </ul>
                <h2 className="mk-sub">Descrição e preço das rodas</h2>
                <Busca value={searchQuery} onChange={setSearchQuery} dica="Código ou descrição" />
                {filteredStock.length === 0 ? <Vazio icon={SearchX} titulo="Nenhuma roda encontrada" /> : (
                    <ul className="mk-li">
                        {filteredStock.map(item => (
                            <li key={item.codigo} style={{ padding: '9px 0' }}>
                                <Thumb descricao={item.descricao} codigo={item.codigo} />
                                <div className="mk-rd"><b>{item.descricao}</b><span className="mk-cod">{item.codigo}</span><p>{(item.preco || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</p></div>
                                <button type="button" className="mk-more" style={{ margin: 0 }} aria-label={`Editar ${item.descricao}`} onClick={() => startEditing(item)}><Pencil size={20} /></button>
                            </li>
                        ))}
                    </ul>
                )}
                {filteredStock.length === 100 && <p className="mk-hint">Aparecem as 100 primeiras. Use a busca para achar as outras.</p>}
            </>}

            {editando && (
                <Sheet title="Editar roda" onClose={() => setEditingId(null)}>
                    <div className="mk-who"><Thumb descricao={editando.descricao} codigo={editando.codigo} /><div><b>{editando.descricao}</b><span className="mk-cod">{editando.codigo}</span></div></div>
                    <Campo nome="Descrição" value={editValues.descricao ?? ''} onChange={descricao => setEditValues({ ...editValues, descricao })} autoFocus />
                    <Campo nome="Preço (R$)" type="number" step="0.01" inputMode="decimal" value={editValues.preco ?? ''} onChange={v => setEditValues({ ...editValues, preco: parseFloat(v) })} />
                    <div className="mk-end mk-envb2">
                        <button type="button" className="mk-line" onClick={() => setEditingId(null)}>Cancelar</button>
                        <button type="button" className="mk-go" onClick={saveEdit}>Salvar</button>
                    </div>
                </Sheet>
            )}
            {isTagModalOpen && (
                <Sheet title="Etiquetas" className="mk-tall" onClose={() => setIsTagModalOpen(false)}>
                    <Etiquetas tags={globalTags} nova={newTagName} onNova={setNewTagName} onAdd={() => void handleAddTag()} onDelete={tag => void handleDeleteTag(tag)} />
                </Sheet>
            )}
            <ConfirmDialog config={confirmar} onClose={() => setConfirmar(null)} />
        </TelaAdmin>
    );
};
