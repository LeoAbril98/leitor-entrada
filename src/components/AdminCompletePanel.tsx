import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { matchesSearchTerms } from '../utils/wheelVariations';
import { toast } from 'react-hot-toast';
import {
    ArrowDown, ArrowLeft, ArrowUp, Camera, Check, ChevronDown, ChevronLeft, ChevronRight, CloudUpload, Download, EllipsisVertical, FileSpreadsheet,
    GitCompareArrows, Hash, History as HistoryIcon, Link, Link2Off, ListFilter, Loader2, MoreHorizontal, PackageOpen, Pencil, Pin, Plus, Printer,
    RefreshCw, RotateCcw, Search, SearchX, Settings, Smartphone, StickyNote, Table2, Tag, Trash2, TriangleAlert, Upload, Volume2, X
} from 'lucide-react';
import * as XLSX from 'xlsx';
import * as ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { cn } from '../utils';
import LinkedItemsTable, { LinkedItem, LinkedItemLink } from './LinkedItemsTable';
import {
    loadPedidosFabrica,
    getGlobalTags,
    addGlobalTag,
    deleteGlobalTag,
    syncPendenciasToCloud,
    getPendenciasInventory,
    getPendenciaCompletaBaseRows,
    savePendenciaCompletaBaseRows,
    getPendenciaImportCodeMappings,
    savePendenciaImportCodeMappings,
    deletePendenciaImportCodeMapping,
    deletePendenciaImportCodeMappingsBatch,
    clearAllPendenciaImportCodeMappings,
    getPendenciaExportCodeMappings,
    savePendenciaExportCodeMappings,
    deletePendenciaExportCodeMapping,
    deletePendenciaExportCodeMappingsBatch,
    clearAllPendenciaExportCodeMappings,
    getItemTags,
    saveItemTags,
    getItemCosts,
    saveItemCosts,
    deleteCloudSketch,
    deleteCloudAudio,
    getAllCloudSketches,
    getAllCloudAudios,
    archiveAndClearPedidos
} from '../lib/supabase';
import { getModelAndFinish } from '../utils/photoUtils';
import { finishFromCode } from '../utils/finishes';
import { SketchModal } from './SketchModal';
import { WheelPhotosModal } from './WheelPhotosModal';
import { AudioPlayerModal } from './AudioPlayerModal';
import { saveSketch, getAllSketches, deleteSketch, saveAudio, getAudio, getAllAudioKeys, deleteAudio } from '../lib/sketchStore';
import { ConfirmDialog, ConfirmDialogConfig } from './ConfirmDialog';
import { ShellMode } from './ui/AppShell';
import { Abas, BotaoTopo, Busca, Campo, Interruptor, Marcas, Opcao, Topo, Vazio } from './ui/campos';
import { Carregando, TelaAdmin } from './ui/EntrarEquipe';
import { Etiquetas, TotaisSemana } from './ui/pendadmin';
import { Sheet, Thumb, useTabela } from './ui/parts';

interface AdminCompletePanelProps {
    onBack: () => void;
    onViewHistory: () => void;
    onNavigate: (mode: ShellMode) => void;
}

type DepotKey = 'pr' | 'sc' | 'cm' | 'rs';
type MetricKey = 'estoque' | 'pendencia';
type FactoryName = 'MK' | 'MOLERI' | 'CM' | 'OLIMPO';

interface CompleteWheelRow {
    codigo: string;
    descricao: string;
    custo: number;
    ordem: number;
    ordemOrigem?: 'importada';
    fixa: boolean;
    pedido_pr: number;
    estoque_pr: number;
    pendencia_pr: number;
    pedido_sc: number;
    estoque_sc: number;
    pendencia_sc: number;
    pedido_cm: number;
    estoque_cm: number;
    pendencia_cm: number;
    pedido_rs: number;
    estoque_rs: number;
    pendencia_rs: number;
}

interface UploadSlot {
    depot: DepotKey;
    metric: MetricKey;
    label: string;
}

interface PhotoTarget {
    codigo: string;
    descricao: string;
}

interface MissingImportItem {
    codigo: string;
    codigoOriginal?: string;
    descricao: string;
    quantidade: number;
}

interface ImportReport {
    label: string;
    uploadKey: string;
    fileName: string;
    field: keyof CompleteWheelRow;
    totalLido: number;
    totalImportado: number;
    quantidadeImportada: number;
    quantidadeNaoImportada: number;
    missingItems: MissingImportItem[];
    pendingRows: CompleteWheelRow[];
    exportCodeMappings: Record<string, ExportMapping>;
}

interface ExportMapping {
    codigo: string;
    descricao?: string;
}

interface UploadSummary {
    fileName: string;
    totalItens: number;
    quantidadeTotal: number;
}

const UPLOAD_SUMMARY_STORAGE_KEY = '@MK_PENDENCIA_COMPLETA_UPLOAD_SUMMARY';
const CODE_MAPPING_STORAGE_KEY = '@MK_PENDENCIA_COMPLETA_CODE_MAPPINGS';
const EXPORT_CODE_MAPPING_STORAGE_KEY = '@MK_PENDENCIA_COMPLETA_EXPORT_CODE_MAPPINGS';
const CLOUD_SYNC_STATUS_STORAGE_KEY = '@MK_PENDENCIA_COMPLETA_LAST_SYNC';

const DEPOTS: { key: DepotKey; label: string }[] = [
    { key: 'pr', label: 'PR' },
    { key: 'sc', label: 'SC' },
    { key: 'cm', label: 'CM' },
    { key: 'rs', label: 'RS' }
];

const DEPOT_FACTORIES: Record<DepotKey, FactoryName> = {
    pr: 'MK',
    sc: 'MOLERI',
    cm: 'CM',
    rs: 'OLIMPO'
};

const DEPOT_NOMES: Record<DepotKey, string> = { pr: 'MK', sc: 'Moleri', cm: 'CM', rs: 'Olimpo' };
const corDe = (key: DepotKey) => `mk-f mk-f-${DEPOT_FACTORIES[key]}`;
const PLANILHAS = '.xlsx,.xls,.xlsm,.csv';
/** '0' depois de mandar para a nuvem; '1' quando uma planilha entrou e os outros ainda não veem */
const FALTA_ENVIAR_KEY = '@MK_PENDENCIA_COMPLETA_FALTA_ENVIAR';

const REPLACEMENT_RULES_STORAGE_KEY = '@MK_COMPLETA_REPLACEMENT_RULES';

type ReplacementRuleType = 'prefix_swap' | 'suffix_replace' | 'remove_char' | 'remove_asterisk';

interface ReplacementRule {
    id: string;
    description: string;
    type: ReplacementRuleType;
    active: boolean;
    targetPrefixes: string[]; // Se vazio, aplica a todos. Ex: ['C55', 'M12']
    oldPrefix?: string;
    newPrefix?: string;
    oldSuffix?: string;
    newSuffix?: string;
    charToRemove?: string;
}

const DEFAULT_REPLACEMENT_RULES: ReplacementRule[] = [
    {
        id: 'remove-asterisk',
        description: 'Remover asterisco (*) de códigos que começam com C ou R',
        type: 'remove_asterisk',
        active: true,
        targetPrefixes: [],
    },
    {
        id: 'c-to-e',
        description: 'Trocar prefixo C por E',
        type: 'prefix_swap',
        active: false,
        targetPrefixes: ['C55', 'C56', 'C58', 'C63', 'C64', 'C87', 'C90'],
        oldPrefix: 'C',
        newPrefix: 'E'
    },
    {
        id: 'c56-lbd-to-bd',
        description: 'Corrigir sufixo LBD para BD',
        type: 'suffix_replace',
        active: false,
        targetPrefixes: ['E56', 'C56'],
        oldSuffix: 'LBD',
        newSuffix: 'BD'
    },
    {
        id: 'c56-bd-to-d',
        description: 'Corrigir sufixo BD para D',
        type: 'suffix_replace',
        active: false,
        targetPrefixes: ['E56', 'C56'],
        oldSuffix: 'BD',
        newSuffix: 'D'
    },
    {
        id: 'remove-u',
        description: 'Remover caractere U',
        type: 'remove_char',
        active: true,
        targetPrefixes: ['M12', 'M22'],
        charToRemove: 'U'
    }
];

const UPLOAD_SLOTS: UploadSlot[] = DEPOTS.flatMap(({ key }) => [
    { depot: key, metric: 'estoque', label: `Estoque ${DEPOT_NOMES[key]}` },
    { depot: key, metric: 'pendencia', label: `Pendência ${DEPOT_NOMES[key]}` }
]);

const getUploadKey = (slot: UploadSlot) => `${slot.metric}_${slot.depot}`;
const getUploadField = (slot: UploadSlot) => `${slot.metric}_${slot.depot}` as keyof CompleteWheelRow;
const WEEKLY_BASE_INSERT_AFTER = 'GAUCHA1510P4P25';
const WEEKLY_BASE_INSERT_BEFORE = 'F51860B4A38HG';

const emptyRow = (): CompleteWheelRow => ({
    codigo: '',
    descricao: '',
    custo: 0,
    ordem: 0,
    ordemOrigem: undefined,
    fixa: true,
    pedido_pr: 0,
    estoque_pr: 0,
    pendencia_pr: 0,
    pedido_sc: 0,
    estoque_sc: 0,
    pendencia_sc: 0,
    pedido_cm: 0,
    estoque_cm: 0,
    pendencia_cm: 0,
    pedido_rs: 0,
    estoque_rs: 0,
    pendencia_rs: 0
});

const normalize = (value: unknown) =>
    String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Z0-9]/gi, '')
        .toUpperCase();

const normalizeDescriptionSearch = (value: unknown) =>
    String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/114[,.]3/g, '114')
        .replace(/139[,.]7/g, '139')
        .replace(/(\d+)[,.]0+(?=\D|$)/g, '$1')
        .replace(/[^A-Z0-9]/gi, '')
        .toUpperCase();

const parseNumber = (value: unknown) => {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    const raw = String(value || '').trim();
    if (!raw) return 0;
    const cleaned = raw.replace(/\s/g, '').replace(/[R$]/gi, '');
    const decimal = cleaned.includes(',')
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned;
    const parsed = Number.parseFloat(decimal);
    return Number.isFinite(parsed) ? parsed : 0;
};

const normalizeCodeKey = (value: unknown) => String(value || '').replace(/\s+/g, '').toUpperCase();

const normalizeUploadCode = (codigo: string, rules: ReplacementRule[] = DEFAULT_REPLACEMENT_RULES) => {
    let normalized = codigo.trim().toUpperCase();
    const activeRules = rules.filter(r => r.active);

    for (const rule of activeRules) {
        const currentPrefix = normalized.slice(0, 3);
        const matchesPrefix = rule.targetPrefixes.length === 0 || rule.targetPrefixes.includes(currentPrefix);

        if (!matchesPrefix) continue;

        if (rule.type === 'remove_asterisk') {
            if (/^[CR]/.test(normalized)) {
                normalized = normalized.replace(/\*/g, '');
            }
        }
        else if (rule.type === 'prefix_swap' && rule.oldPrefix && rule.newPrefix) {
            if (normalized.startsWith(rule.oldPrefix)) {
                normalized = rule.newPrefix + normalized.slice(rule.oldPrefix.length);
            }
        }
        else if (rule.type === 'suffix_replace' && rule.oldSuffix && rule.newSuffix) {
            if (normalized.endsWith(rule.oldSuffix)) {
                normalized = normalized.slice(0, -rule.oldSuffix.length) + rule.newSuffix;
            }
        }
        else if (rule.type === 'remove_char' && rule.charToRemove) {
            const regex = new RegExp(rule.charToRemove, 'g');
            normalized = normalized.replace(regex, '');
        }
    }

    return normalized;
};

const getFallbackOriginalExportCode = (codigo: string, descricao = '') => {
    const normalized = codigo.trim().toUpperCase();
    const prefix = normalized.slice(0, 3);
    const eToCPrefixes = ['E55', 'E56', 'E58', 'E63', 'E64', 'E87', 'E90'];
    let fallback = normalized;

    if (eToCPrefixes.includes(prefix)) {
        fallback = `C${normalized.slice(1)}`;
    }

    // Reverse all global replacement rules to restore original code
    fallback = revertReplacementRules(fallback);

    return fallback || codigo;
};;

const findValue = (row: Record<string, unknown>, aliases: string[]) => {
    const normalizedAliases = aliases.map(normalize);
    const key = Object.keys(row).find((candidate) => normalizedAliases.includes(normalize(candidate)));
    return key ? row[key] : undefined;
};

const getColumnValue = (row: Record<string, unknown>, index: number) => Object.values(row)[index];

const readWorkbookRows = async (file: File): Promise<Record<string, unknown>[]> => {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', raw: true });
    const sheetName = workbook.SheetNames.find((name) => normalize(name) === 'PRINCIPAL') || workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '', raw: true });
};

const readWorkbookAs2DArray = async (file: File): Promise<unknown[][]> => {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', raw: true });
    const sheetName = workbook.SheetNames.find((name) => normalize(name) === 'PRINCIPAL') || workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    return XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: true });
};


const loadUploadSummaries = (): Record<string, UploadSummary> => {
    try {
        const stored = localStorage.getItem(UPLOAD_SUMMARY_STORAGE_KEY);
        if (!stored) return {};
        const parsed = JSON.parse(stored);
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
};

const loadCodeMappings = (): Record<string, string> => {
    try {
        const stored = localStorage.getItem(CODE_MAPPING_STORAGE_KEY);
        if (!stored) return {};
        const parsed = JSON.parse(stored);
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
};

const loadExportCodeMappings = (): Record<string, ExportMapping> => {
    try {
        const stored = localStorage.getItem(EXPORT_CODE_MAPPING_STORAGE_KEY);
        if (!stored) return {};
        const parsed = JSON.parse(stored);
        if (!parsed || typeof parsed !== 'object') return {};

        return Object.entries(parsed as Record<string, unknown>).reduce<Record<string, ExportMapping>>((acc, [fixedCode, value]) => {
            if (typeof value === 'string') {
                acc[fixedCode] = { codigo: value };
            } else if (value && typeof value === 'object') {
                const mapping = value as Partial<ExportMapping>;
                if (mapping.codigo) acc[fixedCode] = { codigo: String(mapping.codigo), descricao: mapping.descricao ? String(mapping.descricao) : undefined };
            }
            return acc;
        }, {});
    } catch {
        return {};
    }
};

const mergeExportCodeMappings = (...sources: Record<string, ExportMapping>[]) => (
    sources.reduce<Record<string, ExportMapping>>((acc, source) => {
        Object.entries(source || {}).forEach(([fixedCode, mapping]) => {
            if (!mapping?.codigo) return;
            const current = acc[fixedCode];

            // Prioritize original codes that are different from the normalized/fixed base code.
            // A no-op mapping (where original code equals fixed base code) should never overwrite
            // a real mapped original code that is already registered.
            let finalCodigo = mapping.codigo;
            if (mapping.codigo === fixedCode && current?.codigo && current.codigo !== fixedCode) {
                finalCodigo = current.codigo;
            }

            acc[fixedCode] = {
                codigo: finalCodigo,
                descricao: mapping.descricao || current?.descricao
            };
        });
        return acc;
    }, {})
);

const loadReplacementRules = (): ReplacementRule[] => {
    try {
        const stored = localStorage.getItem(REPLACEMENT_RULES_STORAGE_KEY);
        if (!stored) return DEFAULT_REPLACEMENT_RULES;
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        return DEFAULT_REPLACEMENT_RULES;
    } catch {
        return DEFAULT_REPLACEMENT_RULES;
    }
};

// Helper to reverse the global replacement rules applied during import.
const revertReplacementRules = (codigo: string): string => {
    let result = codigo;
    let activeRules = DEFAULT_REPLACEMENT_RULES.filter(r => r.active);
    try {
        const stored = localStorage.getItem(REPLACEMENT_RULES_STORAGE_KEY);
        if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed) && parsed.length > 0) {
                activeRules = parsed.filter((r: any) => r.active);
            }
        }
    } catch {
        // Fallback to defaults
    }
    // Process in reverse order to undo transformations correctly.
    for (let i = activeRules.length - 1; i >= 0; i--) {
        const rule = activeRules[i];
        const matchesPrefix = rule.targetPrefixes.length === 0 || rule.targetPrefixes.some(p => result.startsWith(p));
        if (!matchesPrefix) continue;
        switch (rule.type) {
            case 'remove_asterisk':
                if (/^[CR]/.test(result) && !result.endsWith('*')) {
                    result = `${result}*`;
                }
                break;
            case 'prefix_swap':
                if (rule.oldPrefix && rule.newPrefix && result.startsWith(rule.newPrefix)) {
                    result = rule.oldPrefix + result.slice(rule.newPrefix.length);
                }
                break;
            case 'suffix_replace':
                if (rule.oldSuffix && rule.newSuffix && result.endsWith(rule.newSuffix)) {
                    result = result.slice(0, -rule.newSuffix.length) + rule.oldSuffix;
                }
                break;
            // remove_char cannot be reliably reversed; leave as is.
            default:
                break;
        }
    }
    return result;
};

const loadCatalogOrder = async () => {
    try {
        const response = await fetch('/tabela.csv');
        if (!response.ok) return new Map<string, number>();

        const text = await response.text();
        const order = new Map<string, number>();
        text.split(/\r?\n/).forEach((line, index) => {
            const codigo = line.split(';')[0]?.trim();
            if (codigo && !order.has(codigo)) order.set(codigo, index);
        });
        return order;
    } catch {
        return new Map<string, number>();
    }
};

export const AdminCompletePanel: React.FC<AdminCompletePanelProps> = ({ onBack, onViewHistory, onNavigate }) => {
    const tabela = useTabela();
    const [confirmar, setConfirmar] = useState<ConfirmDialogConfig | null>(null);
    const [menuAberto, setMenuAberto] = useState(false);
    const [rodaAberta, setRodaAberta] = useState<string | null>(null);
    const [mover, setMover] = useState<{ codigo: string; pos: string } | null>(null);
    const [posicao, setPosicao] = useState('');
    const [faltaEnviar, setFaltaEnviar] = useState(() => localStorage.getItem(FALTA_ENVIAR_KEY));
    const marcarEnvio = (falta: boolean) => { const v = falta ? '1' : '0'; localStorage.setItem(FALTA_ENVIAR_KEY, v); setFaltaEnviar(v); };
    const [view, setView] = useState<'dashboard' | 'table'>('dashboard');
    const [rows, setRows] = useState<CompleteWheelRow[]>([]);
    const [catalogOrder, setCatalogOrder] = useState<Map<string, number>>(new Map());
    const [query, setQuery] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [editingCode, setEditingCode] = useState<string | null>(null);
    const [draft, setDraft] = useState<CompleteWheelRow>(emptyRow);
    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
    const [isExportModalOpen, setIsExportModalOpen] = useState(false);
    const [isCrossVerificationModalOpen, setIsCrossVerificationModalOpen] = useState(false);
    const [pendingExport, setPendingExport] = useState<{ action: () => void; title: string } | null>(null);
    const [isSyncingCloud, setIsSyncingCloud] = useState(false);
    const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
    const [activeSettingsTab, setActiveSettingsTab] = useState<'vinculos' | 'regras' | 'tags' | 'custo'>('vinculos');
    const [itemCosts, setItemCosts] = useState<Record<string, number>>({});
    const [itemCostsSearchQuery, setItemCostsSearchQuery] = useState('');
    const [importReport, setImportReport] = useState<ImportReport | null>(null);
    const [uploadSummaries, setUploadSummaries] = useState<Record<string, UploadSummary>>(loadUploadSummaries);
    const [codeMappings, setCodeMappings] = useState<Record<string, string>>(loadCodeMappings);
    const [exportCodeMappings, setExportCodeMappings] = useState<Record<string, ExportMapping>>(loadExportCodeMappings);
    const [replacementRules, setReplacementRules] = useState<ReplacementRule[]>(loadReplacementRules);
    const [linkDrafts, setLinkDrafts] = useState<Record<string, string>>({});
    const [linkTargetItem, setLinkTargetItem] = useState<MissingImportItem | null>(null);
    const [isLinkingCode, setIsLinkingCode] = useState(false);
    const [linkSearch, setLinkSearch] = useState('');
    const [addTargetItem, setAddTargetItem] = useState<MissingImportItem | null>(null);
    const [photoTarget, setPhotoTarget] = useState<PhotoTarget | null>(null);
    const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(() => localStorage.getItem(CLOUD_SYNC_STATUS_STORAGE_KEY));
    const [globalTags, setGlobalTags] = useState<string[]>([]);
    const [newTagName, setNewTagName] = useState("");
    const [hasPendingCloudUpdate, setHasPendingCloudUpdate] = useState(false);
    const [isCheckingCloud, setIsCheckingCloud] = useState(false);
    const crossVerificationItems = useMemo(() => {
        const list: {
            importedCode: string;
            fixedCode: string;
            description: string;
            pedidoPR: number;
            pedidoSC: number;
            pedidoCM: number;
            pedidoRS: number;
            totalPedidos: number;
            foundInBase: boolean;
        }[] = [];
        const processedKeys = new Set<string>();

        // 1. From codeMappings (Código Planilha -> Código Base)
        (Object.entries(codeMappings) as [string, string][]).forEach(([importedCode, fixedCode]) => {
            const targetCodes = fixedCode.split(',').map(s => s.trim()).filter(Boolean);
            const matchedRows = rows.filter(r => targetCodes.includes(r.codigo));
            const totalPedidos = matchedRows.reduce((acc, r) => 
                acc + (r.pedido_pr || 0) + (r.pedido_sc || 0) + (r.pedido_cm || 0) + (r.pedido_rs || 0), 0
            );

            if (totalPedidos > 0) {
                processedKeys.add(importedCode);
                list.push({
                    importedCode,
                    fixedCode,
                    description: matchedRows.map(r => r.descricao).join(' | ') || 'Item não encontrado na base',
                    pedidoPR: matchedRows.reduce((acc, r) => acc + (r.pedido_pr || 0), 0),
                    pedidoSC: matchedRows.reduce((acc, r) => acc + (r.pedido_sc || 0), 0),
                    pedidoCM: matchedRows.reduce((acc, r) => acc + (r.pedido_cm || 0), 0),
                    pedidoRS: matchedRows.reduce((acc, r) => acc + (r.pedido_rs || 0), 0),
                    totalPedidos,
                    foundInBase: matchedRows.length > 0,
                });
            }
        });

        // 2. From exportCodeMappings (Código Base -> Código Planilha)
        (Object.entries(exportCodeMappings) as [string, ExportMapping][]).forEach(([fixedCode, exp]) => {
            if (!exp?.codigo || exp.codigo === fixedCode) return;
            const importedCode = exp.codigo;
            if (processedKeys.has(importedCode)) return;

            const matchedRow = rows.find(r => r.codigo === fixedCode);
            if (matchedRow) {
                const totalPedidos = (matchedRow.pedido_pr || 0) + (matchedRow.pedido_sc || 0) + (matchedRow.pedido_cm || 0) + (matchedRow.pedido_rs || 0);
                if (totalPedidos > 0) {
                    processedKeys.add(importedCode);
                    list.push({
                        importedCode,
                        fixedCode,
                        description: matchedRow.descricao,
                        pedidoPR: matchedRow.pedido_pr || 0,
                        pedidoSC: matchedRow.pedido_sc || 0,
                        pedidoCM: matchedRow.pedido_cm || 0,
                        pedidoRS: matchedRow.pedido_rs || 0,
                        totalPedidos,
                        foundInBase: true,
                    });
                }
            }
        });

        return list.sort((a, b) => a.importedCode.localeCompare(b.importedCode));
    }, [codeMappings, exportCodeMappings, rows]);

    const linkedItemsData: LinkedItem[] = useMemo(() => {
        return (Object.entries(codeMappings) as [string, string][])
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([importedCode, fixedCode]) => {
                const targetCodes = fixedCode.split(',').map(s => s.trim()).filter(Boolean);
                const links: LinkedItemLink[] = targetCodes.flatMap(tc => {
                    const foundRow = rows.find(r => r.codigo === tc);
                    return foundRow ? [{ link: tc, desc: foundRow.descricao }] : [];
                });
                return {
                    code: importedCode,
                    fixedCode,
                    links,
                };
            });
    }, [codeMappings, rows]);

    // Filtros Antigos
    const [showFilters, setShowFilters] = useState(false);
    const [filterLinha, setFilterLinha] = useState("");
    const [filterAro, setFilterAro] = useState("");
    const [filterFuracao, setFilterFuracao] = useState("");
    const [filterModelo, setFilterModelo] = useState("");
    const [filterAcabamento, setFilterAcabamento] = useState("");

    // Novos Filtros
    const [filterFactoryOrders, setFilterFactoryOrders] = useState(false);
    const [filterHasTags, setFilterHasTags] = useState(false);
    const [filterHasSketch, setFilterHasSketch] = useState(false);
    const [filterHasAudio, setFilterHasAudio] = useState(false);

    // Tags, Sketch e Audio States
    const [itemTags, setItemTags] = useState<Record<string, string[]>>({});

    const [sketches, setSketches] = useState<Record<string, string>>({});
    const [sketchModalOpen, setSketchModalOpen] = useState(false);
    const [activeSketchItem, setActiveSketchItem] = useState<{ codigo: string, title: string } | null>(null);

    const [audios, setAudios] = useState<Record<string, string>>({}); // codigo -> blobUrl
    const [audioPlayerOpen, setAudioPlayerOpen] = useState(false);
    const [activeAudioItem, setActiveAudioItem] = useState<{ codigo: string, title: string } | null>(null);

    const baseInputRef = useRef<HTMLInputElement | null>(null);
    const costFileInputRef = useRef<HTMLInputElement | null>(null);

    const markCloudSaved = () => {
        const timestamp = new Date().toISOString();
        localStorage.setItem(CLOUD_SYNC_STATUS_STORAGE_KEY, timestamp);
        setLastCloudSyncAt(timestamp);
    };

    const refreshSystem = () => {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.getRegistrations().then((registrations) => {
                registrations.forEach((registration) => registration.update());
            }).finally(() => window.location.reload());
            return;
        }

        window.location.reload();
    };

    const formatCloudSyncStatus = () => {
        if (!lastCloudSyncAt) return 'Ainda não buscou na nuvem';
        return `Igual à nuvem às ${new Date(lastCloudSyncAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    };

    // Lógicas de Carregamento
    const loadItemTags = async () => {
        const tags = await getItemTags();
        setItemTags(tags);
    };

    const loadSavedCodeMappings = async () => {
        const cloudImportMappings = await getPendenciaImportCodeMappings();
        const localImportMappings = loadCodeMappings();
        const next = { ...localImportMappings, ...cloudImportMappings };
        if (Object.keys(next).length === 0) return;

        setCodeMappings(next);
        localStorage.setItem(CODE_MAPPING_STORAGE_KEY, JSON.stringify(next));
    };

    const loadExportMappings = async () => {
        const cloudMappings = await getPendenciaExportCodeMappings();
        const localExportMappings = loadExportCodeMappings();
        const nextExportMappings = mergeExportCodeMappings(localExportMappings, cloudMappings);
        if (Object.keys(nextExportMappings).length === 0) return;

        setExportCodeMappings((current) => {
            const next = mergeExportCodeMappings(current, nextExportMappings);
            localStorage.setItem(EXPORT_CODE_MAPPING_STORAGE_KEY, JSON.stringify(next));
            return next;
        });
        savePendenciaExportCodeMappings(nextExportMappings);
    };

    const loadSketches = async () => {
        const localData = await getAllSketches();
        const cloudData = await getAllCloudSketches();
        const merged = { ...cloudData, ...localData };
        setSketches(merged);
        for (const [codigo, dataUrl] of Object.entries(cloudData)) {
            if (!localData[codigo]) await saveSketch(codigo, dataUrl as string);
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

    const loadAudios = async () => {
        const localKeys = await getAllAudioKeys();
        const urls: Record<string, string> = {};
        for (const key of localKeys) {
            const blob = await getAudio(key);
            if (blob) urls[key] = URL.createObjectURL(blob);
        }
        const cloudAudios = await getAllCloudAudios();
        for (const [codigo, base64] of Object.entries(cloudAudios)) {
            if (!urls[codigo]) {
                const blob = base64ToBlob(base64 as string);
                await saveAudio(codigo, blob);
                urls[codigo] = URL.createObjectURL(blob);
            }
        }
        setAudios(urls);
    };

    const loadItemCosts = async () => {
        const costs = await getItemCosts();
        setItemCosts(costs);
    };

    useEffect(() => {
        loadCatalogOrder().then(setCatalogOrder);
        getGlobalTags().then(setGlobalTags);
        loadItemTags();
        loadItemCosts();
        loadSavedCodeMappings();
        loadExportMappings();
        loadSketches();
        loadAudios();
    }, []);

    const fetchAndApplyCloudRows = useCallback(async (showToast = false) => {
        setIsCheckingCloud(true);
        try {
            const [cloudRows, costs] = await Promise.all([
                getPendenciaCompletaBaseRows(),
                getItemCosts()
            ]);

            setItemCosts(costs);

            if (cloudRows.length === 0) {
                setRows([]);
                setHasPendingCloudUpdate(false);
                if (showToast) toast.success('A tabela da nuvem está vazia.');
                return;
            }

            const stockRows = await getPendenciasInventory() || [];
            const stockByCode = new Map(stockRows.map((row: any) => [normalizeCodeKey(row.codigo), row]));

            const baseRows = cloudRows.map((row, index) => {
                const stockRow = stockByCode.get(normalizeCodeKey(row.codigo)) || {};
                const persistentCusto = costs[row.codigo] !== undefined ? costs[row.codigo] : (Number(row.custo ?? stockRow.preco) || 0);

                return {
                    ...emptyRow(),
                    codigo: row.codigo,
                    descricao: row.descricao,
                    custo: persistentCusto,
                    ordem: Number(row.ordem ?? index),
                    ordemOrigem: row.ordem_origem === 'importada' ? 'importada' as const : undefined,
                    fixa: row.ordem_origem !== 'temporaria' && row.ordem_origem !== 'importada',
                    estoque_pr: Number(stockRow.est_mk ?? stockRow.quantidade) || 0,
                    pendencia_pr: Number(stockRow.pend_mk) || 0,
                    estoque_sc: Number(stockRow.est_moleri) || 0,
                    pendencia_sc: Number(stockRow.pend_moleri) || 0,
                    estoque_cm: Number(stockRow.est_cm) || 0,
                    pendencia_cm: Number(stockRow.pend_cm) || 0,
                    estoque_rs: Number(stockRow.est_olimpo) || 0,
                    pendencia_rs: Number(stockRow.pend_olimpo) || 0
                };
            });

            const pedidos = await loadPedidosFabrica();
            const orderByCode = new Map<string, Partial<Record<DepotKey, number>>>();

            pedidos.forEach((pedido: { codigo: string; factory: string; quantidade: number }) => {
                const depot = DEPOTS.find((item) => DEPOT_FACTORIES[item.key] === pedido.factory)?.key;
                if (!depot) return;

                const current = orderByCode.get(pedido.codigo) || {};
                current[depot] = Number(pedido.quantidade) || 0;
                orderByCode.set(pedido.codigo, current);
            });

            const rowsWithOrders = baseRows.map((row) => {
                const orders = orderByCode.get(row.codigo);
                if (!orders) return row;

                return {
                    ...row,
                    pedido_pr: orders.pr ?? row.pedido_pr,
                    pedido_sc: orders.sc ?? row.pedido_sc,
                    pedido_cm: orders.cm ?? row.pedido_cm,
                    pedido_rs: orders.rs ?? row.pedido_rs
                };
            });

            setRows(rowsWithOrders);
            setHasPendingCloudUpdate(false);
            markCloudSaved();
            if (showToast) toast.success('Tudo igual à nuvem', { duration: 2000 });
        } catch (err) {
            console.error('Erro ao buscar dados da nuvem:', err);
            if (showToast) toast.error('Não deu para buscar na nuvem.');
        } finally {
            setIsCheckingCloud(false);
        }
    }, []);

    const checkForCloudUpdates = useCallback(async () => {
        try {
            const cloudRows = await getPendenciaCompletaBaseRows();
            if (cloudRows.length === 0 && rows.length === 0) return;

            const currentSig = rows.map(r => r.codigo).join(',');
            const cloudSig = cloudRows.map(r => r.codigo).join(',');

            if (currentSig !== cloudSig) {
                setHasPendingCloudUpdate(true);
            }
        } catch (e) {
            console.warn('Erro ao checar atualizações da nuvem:', e);
        }
    }, [rows]);

    useEffect(() => {
        fetchAndApplyCloudRows(false);
    }, [fetchAndApplyCloudRows]);

    useEffect(() => {
        const handleFocusOrVisibility = () => {
            if (document.visibilityState === 'visible') {
                if (rows.length === 0) {
                    fetchAndApplyCloudRows(false);
                } else {
                    checkForCloudUpdates();
                }
            }
        };

        window.addEventListener('focus', handleFocusOrVisibility);
        document.addEventListener('visibilitychange', handleFocusOrVisibility);

        const interval = setInterval(() => {
            if (document.visibilityState === 'visible' && rows.length > 0) {
                checkForCloudUpdates();
            }
        }, 60000);

        return () => {
            window.removeEventListener('focus', handleFocusOrVisibility);
            document.removeEventListener('visibilitychange', handleFocusOrVisibility);
            clearInterval(interval);
        };
    }, [rows, checkForCloudUpdates, fetchAndApplyCloudRows]);

    useEffect(() => {
        let isMounted = true;

        const syncOrdersFromPendencies = async () => {
            const pedidos = await loadPedidosFabrica();
            if (!isMounted || pedidos.length === 0) return;

            setRows((currentRows) => {
                const orderByCode = new Map<string, Partial<Record<DepotKey, number>>>();

                pedidos.forEach((pedido: { codigo: string; factory: string; quantidade: number }) => {
                    const depot = DEPOTS.find((item) => DEPOT_FACTORIES[item.key] === pedido.factory)?.key;
                    if (!depot) return;

                    const current = orderByCode.get(pedido.codigo) || {};
                    current[depot] = Number(pedido.quantidade) || 0;
                    orderByCode.set(pedido.codigo, current);
                });

                const nextRows = currentRows.map((row) => {
                    const orders = orderByCode.get(row.codigo);
                    if (!orders) return row;

                    return {
                        ...row,
                        pedido_pr: orders.pr ?? row.pedido_pr,
                        pedido_sc: orders.sc ?? row.pedido_sc,
                        pedido_cm: orders.cm ?? row.pedido_cm,
                        pedido_rs: orders.rs ?? row.pedido_rs
                    };
                });

                return nextRows;
            });
        };

        syncOrdersFromPendencies();

        return () => {
            isMounted = false;
        };
    }, []);

    const persistRows = (nextRows: CompleteWheelRow[]) => {
        setRows(nextRows);
        return savePendenciaCompletaBaseRows(nextRows.map((row, index) => ({
            codigo: row.codigo,
            descricao: row.descricao,
            custo: row.custo,
            ordem: row.ordem ?? index,
            ordem_origem: row.ordemOrigem || null,
            fixa: row.fixa !== false
        }))).then((success) => {
            if (!success) console.warn('Falha ao sincronizar tabela da Pendência Completa.');
            if (success) markCloudSaved();
            return success;
        });
    };

    const persistUploadSummaries = (nextSummaries: Record<string, UploadSummary>) => {
        setUploadSummaries(nextSummaries);
        localStorage.setItem(UPLOAD_SUMMARY_STORAGE_KEY, JSON.stringify(nextSummaries));
    };

    const persistCodeMappings = async (
        nextMappings: Record<string, string>,
        descriptions: Record<string, string | undefined> = {},
        importedCodesToSync?: string[]
    ) => {
        setCodeMappings(nextMappings);
        localStorage.setItem(CODE_MAPPING_STORAGE_KEY, JSON.stringify(nextMappings));
        const mappingsToSync = importedCodesToSync
            ? importedCodesToSync.reduce<Record<string, string>>((acc, importedCode) => {
                if (nextMappings[importedCode]) acc[importedCode] = nextMappings[importedCode];
                return acc;
            }, {})
            : nextMappings;
        const success = await savePendenciaImportCodeMappings(mappingsToSync, descriptions);
        if (!success) console.warn('Falha ao sincronizar vínculos de importação com o Supabase.');
        return success;
    };

    const handleClearAllCodeMappings = async () => {
        setCodeMappings({});
        localStorage.setItem(CODE_MAPPING_STORAGE_KEY, JSON.stringify({}));
        setExportCodeMappings({});
        localStorage.setItem(EXPORT_CODE_MAPPING_STORAGE_KEY, JSON.stringify({}));
        const importSuccess = await clearAllPendenciaImportCodeMappings();
        const exportSuccess = await clearAllPendenciaExportCodeMappings();
        if (!importSuccess || !exportSuccess) {
            toast.error('Erro ao excluir vínculos na nuvem.');
            return;
        }
        toast.success('Todos os vínculos de códigos foram excluídos.');
    };

    const persistExportCodeMappings = async (nextMappings: Record<string, ExportMapping>) => {
        setExportCodeMappings(nextMappings);
        localStorage.setItem(EXPORT_CODE_MAPPING_STORAGE_KEY, JSON.stringify(nextMappings));
        const success = await savePendenciaExportCodeMappings(nextMappings);
        if (!success) console.warn('Falha ao sincronizar vínculos de exportação com o Supabase.');
        return success;
    };

    const deleteCodeMapping = async (importedCode: string, fixedCode: string) => {
        const newMappings = { ...codeMappings };
        delete newMappings[importedCode];

        setCodeMappings(newMappings);
        localStorage.setItem(CODE_MAPPING_STORAGE_KEY, JSON.stringify(newMappings));
        const importDeleted = await deletePendenciaImportCodeMapping(importedCode);

        let exportDeleted = true;
        if (
            exportCodeMappings[fixedCode]?.codigo === importedCode ||
            normalizeUploadCode(exportCodeMappings[fixedCode]?.codigo || '', replacementRules) === importedCode
        ) {
            const nextExportMappings = { ...exportCodeMappings };
            delete nextExportMappings[fixedCode];
            setExportCodeMappings(nextExportMappings);
            localStorage.setItem(EXPORT_CODE_MAPPING_STORAGE_KEY, JSON.stringify(nextExportMappings));
            exportDeleted = await deletePendenciaExportCodeMapping(fixedCode);
        }

        if (!importDeleted || !exportDeleted) {
            toast.error('Vínculo excluído só neste aparelho. Não deu para excluir da nuvem.');
            return;
        }

        toast.success('Vínculo excluído');
    };

    const deleteCodeMappingsBatch = async (items: LinkedItem[]) => {
        if (items.length === 0) return;
        const toastId = toast.loading(`Excluindo ${items.length} vínculos`);
        try {
            const newMappings = { ...codeMappings };
            const nextExportMappings = { ...exportCodeMappings };
            let hasExportChanges = false;

            const importCodesToDelete: string[] = [];
            const exportCodesToDelete: string[] = [];

            for (const item of items) {
                delete newMappings[item.code];
                importCodesToDelete.push(item.code);

                const fixedCode = item.fixedCode || '';
                if (
                    exportCodeMappings[fixedCode]?.codigo === item.code ||
                    normalizeUploadCode(exportCodeMappings[fixedCode]?.codigo || '', replacementRules) === item.code
                ) {
                    delete nextExportMappings[fixedCode];
                    exportCodesToDelete.push(fixedCode);
                    hasExportChanges = true;
                }
            }

            setCodeMappings(newMappings);
            localStorage.setItem(CODE_MAPPING_STORAGE_KEY, JSON.stringify(newMappings));

            if (hasExportChanges) {
                setExportCodeMappings(nextExportMappings);
                localStorage.setItem(EXPORT_CODE_MAPPING_STORAGE_KEY, JSON.stringify(nextExportMappings));
            }

            await Promise.all([
                deletePendenciaImportCodeMappingsBatch(importCodesToDelete),
                deletePendenciaExportCodeMappingsBatch(exportCodesToDelete)
            ]);

            toast.success(`${items.length} vínculos excluídos`, { id: toastId });
        } catch (err) {
            console.error('Erro ao excluir lote de vínculos:', err);
            toast.error('Erro ao excluir lote de vínculos.', { id: toastId });
        }
    };

    const moveRow = (rowCode: string, direction: 'up' | 'down') => {
        const sorted = [...rows].sort((a, b) => a.ordem - b.ordem);
        const index = sorted.findIndex(r => r.codigo === rowCode);
        if (index === -1) return;

        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        if (targetIndex < 0 || targetIndex >= sorted.length) return;

        const [movedItem] = sorted.splice(index, 1);
        sorted.splice(targetIndex, 0, movedItem);

        const updated = sorted.map((r, i) => ({ ...r, ordem: i }));
        persistRows(updated);
    };

    const reordenar = (lista: CompleteWheelRow[], codigo: string, pos: number) => {
        const sorted = [...lista].sort((a, b) => a.ordem - b.ordem);
        const index = sorted.findIndex(r => r.codigo === codigo);
        if (index === -1 || index === pos - 1) return lista;
        const [movida] = sorted.splice(index, 1);
        sorted.splice(pos - 1, 0, movida);
        return sorted.map((r, i) => ({ ...r, ordem: i }));
    };
    const posicaoValida = (texto: string, total: number) => {
        const pos = parseInt(texto.trim(), 10);
        if (pos >= 1 && pos <= total) return pos;
        toast.error(`A posição vai de 1 a ${total}.`);
        return null;
    };
    const confirmarMover = () => {
        if (!mover) return;
        const pos = posicaoValida(mover.pos, rows.length);
        if (!pos) return;
        const next = reordenar(rows, mover.codigo, pos);
        setMover(null);
        if (next === rows) return;
        persistRows(next);
        toast.success(`Roda na posição ${pos}`);
    };

    const persistReplacementRules = (newRules: ReplacementRule[]) => {
        setReplacementRules(newRules);
        localStorage.setItem(REPLACEMENT_RULES_STORAGE_KEY, JSON.stringify(newRules));
    };

    const toggleRuleActive = (ruleId: string) => {
        const newRules = replacementRules.map(r =>
            r.id === ruleId ? { ...r, active: !r.active } : r
        );
        persistReplacementRules(newRules);
        toast.success('Regra atualizada');
    };

    const getFields = (item: CompleteWheelRow) => {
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

    const uniqueLinhas = useMemo(() => Array.from(new Set(rows.map(item => getFields(item).linha))).filter(Boolean).sort(), [rows]);

    const itemsForModelo = useMemo(() => rows.filter(item => !filterLinha || getFields(item).linha === filterLinha), [rows, filterLinha]);
    const uniqueModelos = useMemo(() => Array.from(new Set(itemsForModelo.map(item => getFields(item).model))).filter(Boolean).sort(), [itemsForModelo]);

    const itemsForAro = useMemo(() => itemsForModelo.filter(item => !filterModelo || getFields(item).model === filterModelo), [itemsForModelo, filterModelo]);
    const uniqueAros = useMemo(() => Array.from(new Set(itemsForAro.map(item => getFields(item).aro))).filter(Boolean).sort(), [itemsForAro]);

    const itemsForFuracao = useMemo(() => itemsForAro.filter(item => !filterAro || getFields(item).aro === filterAro), [itemsForAro, filterAro]);
    const uniqueFuracoes = useMemo(() => Array.from(new Set(itemsForFuracao.map(item => getFields(item).furacao))).filter(Boolean).sort(), [itemsForFuracao]);

    const itemsForAcabamento = useMemo(() => itemsForFuracao.filter(item => !filterFuracao || getFields(item).furacao === filterFuracao), [itemsForFuracao, filterFuracao]);
    const uniqueAcabamentos = useMemo(() => Array.from(new Set(itemsForAcabamento.map(item => getFields(item).acabamento))).filter(Boolean).sort(), [itemsForAcabamento]);


    const filteredRows = useMemo(() => {
        const terms = String(query || '')
            .split(/\s+/)
            .map(normalizeDescriptionSearch)
            .filter(Boolean);

        let baseRows = terms.length === 0 ? rows : rows.filter((row) => {
            const haystackCode = normalize(row.codigo);
            const haystackDesc = normalizeDescriptionSearch(row.descricao);
            return matchesSearchTerms(terms, row.descricao || '', (term) => haystackCode.includes(term) || haystackDesc.includes(term));
        });

        baseRows = baseRows.filter(item => {
            const { linha, aro, furacao, model, acabamento } = getFields(item);
            if (filterLinha && linha !== filterLinha) return false;
            if (filterAro && aro !== filterAro) return false;
            if (filterFuracao && furacao !== filterFuracao) return false;
            if (filterModelo && model !== filterModelo) return false;
            if (filterAcabamento && acabamento !== filterAcabamento) return false;

            if (filterFactoryOrders) {
                const hasOrder = (item.pedido_pr || 0) > 0 ||
                    (item.pedido_sc || 0) > 0 ||
                    (item.pedido_cm || 0) > 0 ||
                    (item.pedido_rs || 0) > 0;
                if (!hasOrder) return false;
            }
            if (filterHasTags && (!itemTags[item.codigo] || itemTags[item.codigo].length === 0)) return false;
            if (filterHasSketch && !sketches[item.codigo]) return false;
            if (filterHasAudio && !audios[item.codigo]) return false;

            return true;
        });

        const getOrder = (row: CompleteWheelRow) => row.ordem;

        return [...baseRows].sort((left, right) => getOrder(left) - getOrder(right));
    }, [catalogOrder, query, rows, filterLinha, filterAro, filterFuracao, filterModelo, filterAcabamento, filterFactoryOrders, filterHasTags, filterHasSketch, filterHasAudio, itemTags, sketches, audios]);

    const totals = useMemo(() => {
        return DEPOTS.reduce((acc, depot) => {
            acc[depot.key] = {
                estoque: rows.reduce((sum, row) => sum + Number(row[`estoque_${depot.key}`] || 0), 0),
                pendencia: rows.reduce((sum, row) => sum + Number(row[`pendencia_${depot.key}`] || 0), 0),
                pedido: rows.reduce((sum, row) => sum + Number(row[`pedido_${depot.key}`] || 0), 0)
            };
            return acc;
        }, {} as Record<DepotKey, { estoque: number; pendencia: number; pedido: number }>);
    }, [rows]);

    const getDepotValue = (row: CompleteWheelRow, depot: DepotKey, metric: MetricKey | 'pedido') => Number(row[`${metric}_${depot}` as keyof CompleteWheelRow] || 0);

    useEffect(() => {
        setCurrentPage(1);
    }, [query, rows.length, filterLinha, filterAro, filterFuracao, filterModelo, filterAcabamento]);

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'auto' });
    }, [currentPage]);

    const dashboardTotals = useMemo(() => {
        const stats = {
            totalStock: 0,
            totalPnd: 0,
            totalOrders: 0,
            byFactoryEst: { MK: 0, MOLERI: 0, CM: 0, OLIMPO: 0 },
            byFactoryPnd: { MK: 0, MOLERI: 0, CM: 0, OLIMPO: 0 },
            byFactoryOrders: { MK: 0, MOLERI: 0, CM: 0, OLIMPO: 0 }
        };

        rows.forEach(item => {
            const prEst = Number(item.estoque_pr || 0);
            const scEst = Number(item.estoque_sc || 0);
            const cmEst = Number(item.estoque_cm || 0);
            const rsEst = Number(item.estoque_rs || 0);

            const prPnd = Number(item.pendencia_pr || 0);
            const scPnd = Number(item.pendencia_sc || 0);
            const cmPnd = Number(item.pendencia_cm || 0);
            const rsPnd = Number(item.pendencia_rs || 0);

            const prOrd = Number(item.pedido_pr || 0);
            const scOrd = Number(item.pedido_sc || 0);
            const cmOrd = Number(item.pedido_cm || 0);
            const rsOrd = Number(item.pedido_rs || 0);

            stats.byFactoryEst.MK += prEst;
            stats.byFactoryEst.MOLERI += scEst;
            stats.byFactoryEst.CM += cmEst;
            stats.byFactoryEst.OLIMPO += rsEst;
            stats.totalStock += prEst + scEst + cmEst + rsEst;

            stats.byFactoryPnd.MK += prPnd;
            stats.byFactoryPnd.MOLERI += scPnd;
            stats.byFactoryPnd.CM += cmPnd;
            stats.byFactoryPnd.OLIMPO += rsPnd;
            stats.totalPnd += prPnd + scPnd + cmPnd + rsPnd;

            stats.byFactoryOrders.MK += prOrd;
            stats.byFactoryOrders.MOLERI += scOrd;
            stats.byFactoryOrders.CM += cmOrd;
            stats.byFactoryOrders.OLIMPO += rsOrd;
            stats.totalOrders += prOrd + scOrd + cmOrd + rsOrd;
        });

        return stats;
    }, [rows]);

    const itemsPerPage = 100;
    const totalPages = Math.ceil(filteredRows.length / itemsPerPage) || 1;
    const currentPageRows = filteredRows.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const firstVisibleItem = filteredRows.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
    const lastVisibleItem = Math.min(currentPage * itemsPerPage, filteredRows.length);
    const getCodeLinkSuggestions = (search: string, limit?: number) => {
        const terms = String(search || '')
            .split(/\s+/)
            .map(normalizeDescriptionSearch)
            .filter(Boolean);
        if (terms.length === 0) return limit ? rows.slice(0, limit) : rows;

        const matches = rows.filter((row) => {
            const haystack = `${normalizeDescriptionSearch(row.codigo)} ${normalizeDescriptionSearch(row.descricao)}`;
            return matchesSearchTerms(terms, row.descricao || '', (term) => haystack.includes(term));
        });

        return limit ? matches.slice(0, limit) : matches;
    };
    const linkSearchResults = useMemo(() => getCodeLinkSuggestions(linkSearch, 80), [linkSearch, rows]);
    const sugestoes = useMemo(() => {
        const achadas: Record<string, { n: number; unica?: CompleteWheelRow }> = {};
        importReport?.missingItems.forEach(item => {
            const r = getCodeLinkSuggestions(item.descricao === '-' ? item.codigo : item.descricao);
            achadas[item.codigo] = { n: r.length, unica: r.length === 1 ? r[0] : undefined };
        });
        return achadas;
    }, [importReport?.missingItems, rows]);

    const handleUpdateCost = async (codigo: string, value: string) => {
        const numericVal = parseNumber(value);
        const nextCosts = { ...itemCosts, [codigo]: numericVal };
        setItemCosts(nextCosts);

        await saveItemCosts(nextCosts);

        setRows(currentRows => currentRows.map(row =>
            row.codigo === codigo ? { ...row, custo: numericVal } : row
        ));
    };

    const handleDeleteCost = async (codigo: string) => {
        const nextCosts = { ...itemCosts };
        delete nextCosts[codigo];
        setItemCosts(nextCosts);
        await saveItemCosts(nextCosts);

        setRows(currentRows => currentRows.map(row =>
            row.codigo === codigo ? { ...row, custo: 0 } : row
        ));
        toast.success(`Custo do código ${codigo} removido.`);
    };

    const importCostsFile = async (file: File) => {
        const toastId = toast.loading('Lendo planilha de custos...');
        try {
            const rows2d = await readWorkbookAs2DArray(file);
            if (rows2d.length === 0) {
                toast.error('A planilha está vazia.', { id: toastId });
                return;
            }

            let headerRowIndex = -1;
            let codeColIndex = -1;
            let costColIndex = -1;

            const codeAliases = ['PRODUTO', 'PRODUTOS', 'CODIGO', 'CÓDIGO', 'COD', 'CÓD', 'ITEM', 'PCE_ITEM', 'REFERENCIA', 'REFERÊNCIA'];
            const costAliases = [
                'CUSTO', 'PRECO', 'PREÇO', 'VALOR',
                'VALOR UNITARIO', 'VALOR UNITÁRIO',
                'VLR UNITARIO', 'VLR UNITÁRIO',
                'VLR UNITARI', 'VLR UNITÁRI',
                'CUSTO UNITARIO', 'CUSTO UNITÁRIO'
            ];

            // Scan first 30 rows to detect headers
            for (let i = 0; i < Math.min(rows2d.length, 30); i++) {
                const row = rows2d[i];
                if (!Array.isArray(row)) continue;

                let foundCodeIndex = -1;
                let foundCostIndex = -1;

                for (let j = 0; j < row.length; j++) {
                    const cellVal = normalize(String(row[j] || ''));
                    if (!cellVal) continue;

                    if (foundCodeIndex === -1 && codeAliases.some(alias => normalize(alias) === cellVal || cellVal.includes(normalize(alias)))) {
                        foundCodeIndex = j;
                    }
                    if (foundCostIndex === -1 && costAliases.some(alias => normalize(alias) === cellVal || cellVal.includes(normalize(alias)))) {
                        foundCostIndex = j;
                    }
                }

                if (foundCodeIndex !== -1 && foundCostIndex !== -1) {
                    headerRowIndex = i;
                    codeColIndex = foundCodeIndex;
                    costColIndex = foundCostIndex;
                    break;
                }
            }

            // Fallback: If no headers found, check if column F (index 5) has codes and column W (index 22) has data
            if (headerRowIndex === -1) {
                for (let i = 0; i < Math.min(rows2d.length, 15); i++) {
                    const row = rows2d[i];
                    if (row && row[5] && String(row[5]).trim()) {
                        headerRowIndex = i;
                        codeColIndex = 5;
                        costColIndex = 22;
                        break;
                    }
                }
            }

            if (codeColIndex === -1 || costColIndex === -1 || headerRowIndex === -1) {
                toast.error('Não foi possível identificar as colunas de Código e Custo na planilha.', { id: toastId });
                return;
            }

            const nextCosts = { ...itemCosts };
            let importedCount = 0;
            const startIdx = headerRowIndex + 1;

            for (let i = startIdx; i < rows2d.length; i++) {
                const row = rows2d[i];
                if (!row || !Array.isArray(row)) continue;

                const rawCodigo = String(row[codeColIndex] || '').trim();
                if (!rawCodigo || rawCodigo === 'Produto' || rawCodigo === 'CODIGO') continue;

                const rawCusto = row[costColIndex];
                const custo = parseNumber(rawCusto);

                const codigo = normalizeUploadCode(rawCodigo, replacementRules);
                const mappedCodigo = codeMappings[codigo] || codigo;

                nextCosts[mappedCodigo] = custo;
                importedCount++;
            }

            if (importedCount === 0) {
                toast.error('Nenhum custo válido encontrado na planilha.', { id: toastId });
                return;
            }

            setItemCosts(nextCosts);
            const saved = await saveItemCosts(nextCosts);
            if (!saved) {
                toast.error('Custos salvos só neste aparelho. Não deu para mandar para a nuvem.', { duration: 6000 });
            }

            // Also update any matching rows in current dashboard rows
            setRows((currentRows) => {
                const updatedRows = currentRows.map((row) => {
                    const persistentCusto = nextCosts[row.codigo];
                    if (persistentCusto !== undefined) {
                        return { ...row, custo: persistentCusto };
                    }
                    return row;
                });

                savePendenciaCompletaBaseRows(updatedRows.map((row, index) => ({
                    codigo: row.codigo,
                    descricao: row.descricao,
                    custo: row.custo,
                    ordem: row.ordem ?? index,
                    ordem_origem: row.ordemOrigem || null,
                    fixa: row.fixa !== false
                })));

                return updatedRows;
            });

            toast.success(`${importedCount} custos importados e atualizados com sucesso.`, { id: toastId });
        } catch (error) {
            console.error(error);
            toast.error('Erro ao ler a planilha de custos.', { id: toastId });
        } finally {
            if (costFileInputRef.current) costFileInputRef.current.value = '';
        }
    };

    const importBaseFile = async (file: File) => {
        const toastId = toast.loading('Importando base semanal...');
        try {
            const latestItemCosts = await getItemCosts();
            if (Object.keys(latestItemCosts).length > 0) {
                setItemCosts(latestItemCosts);
            }
            const sheetRows = await readWorkbookRows(file);
            const mapped = sheetRows
                .map((sheetRow, index) => {
                    const codigo = String(findValue(sheetRow, ['PRODUTO', 'PCE_ITEM', 'CODIGO', 'CÓDIGO', 'COD', 'CÓD']) || '').trim();
                    const descricao = String(findValue(sheetRow, ['DESCRICAO', 'DESCRIÇÃO', 'CATALOGO', 'CATÁLOGO']) || '').trim();
                    const quantidade = parseNumber(findValue(sheetRow, ['QUANTIDADE', 'QTDE', 'QTD']));
                    const sheetCusto = parseNumber(findValue(sheetRow, ['CUSTO', 'PRECO', 'PREÇO', 'PRECO FABRICA', 'PREÇO FÁBRICA']));
                    const finalCusto = latestItemCosts[codigo] !== undefined ? latestItemCosts[codigo] : sheetCusto;
                    return { ...emptyRow(), codigo, descricao, custo: finalCusto, estoque_pr: quantidade, ordem: index, ordemOrigem: 'importada' as const, fixa: false };
                })
                .filter((row) => row.codigo && row.descricao);

            if (mapped.length === 0) {
                toast.error('Nenhum item com código e descrição foi encontrado.', { id: toastId });
                return;
            }

            const currentByCode = new Map<string, CompleteWheelRow>(rows.map((row) => [row.codigo, row]));
            const preservedRows = rows.filter((row) => row.fixa !== false);
            const fixedCodes = new Set(preservedRows.map((row) => row.codigo));
            const mergedRows = mapped.filter((baseRow) => !fixedCodes.has(baseRow.codigo)).map((baseRow) => {
                const current = currentByCode.get(baseRow.codigo);
                return {
                    ...baseRow,
                    fixa: false,
                    ...Object.fromEntries(
                        Object.entries(current || {}).filter(([key]) => key.startsWith('pedido_') || key.startsWith('estoque_') || key.startsWith('pendencia_'))
                    ),
                    estoque_pr: baseRow.estoque_pr
                };
            });
            const insertIndex = (() => {
                const afterIndex = preservedRows.findIndex((row) => normalizeCodeKey(row.codigo) === normalizeCodeKey(WEEKLY_BASE_INSERT_AFTER));
                if (afterIndex >= 0) return afterIndex + 1;

                const beforeIndex = preservedRows.findIndex((row) => normalizeCodeKey(row.codigo) === normalizeCodeKey(WEEKLY_BASE_INSERT_BEFORE));
                if (beforeIndex >= 0) return beforeIndex;

                return preservedRows.length;
            })();
            const merged = [
                ...preservedRows.slice(0, insertIndex),
                ...mergedRows,
                ...preservedRows.slice(insertIndex)
            ].map((row, index) => ({ ...row, ordem: index }));

            const saved = await persistRows(merged);
            if (!saved) {
                toast.error('Erro ao salvar a base semanal na nuvem.', { id: toastId });
                return;
            }

            await syncPendenciasToCloud(rowsToStockItems(merged), 'BaseSemanal_Completa');
            markCloudSaved();
            marcarEnvio(false);
            toast.success(`${mergedRows.length} rodas semanais importadas. ${preservedRows.length} fixas mantidas. ${merged.length} itens salvos na nuvem.`, { id: toastId });
        } catch (error) {
            console.error(error);
            toast.error('Erro ao ler a planilha da base semanal.', { id: toastId });
        } finally {
            if (baseInputRef.current) baseInputRef.current.value = '';
        }
    };

    const importMetricFile = async (file: File, slot: UploadSlot) => {
        if (rows.length === 0) {
            toast.error('Importe a tabela base antes do estoque e da pendência.');
            return;
        }

        const toastId = toast.loading(`Lendo ${slot.label}...`);
        try {
            const sheetRows = await readWorkbookRows(file);
            const quantities = new Map<string, { descricao: string; quantidade: number; custo: number; codigoOriginal?: string }>();
            const uploadExportCodeMappings: Record<string, ExportMapping> = {};
            const isPrStockUpload = slot.metric === 'estoque' && slot.depot === 'pr';
            const rowCodes = new Set(rows.map((row) => isPrStockUpload ? normalizeCodeKey(row.codigo) : row.codigo));

            sheetRows.forEach((sheetRow) => {
                const isStockUpload = slot.metric === 'estoque';
                const productCode = String(findValue(sheetRow, ['PRODUTO', 'PRODUTOS', 'PRDUTOS']) || '').trim();
                const rawSourceCodigo = String(
                    (isPrStockUpload ? productCode : '')
                    || findValue(sheetRow, ['PCE_ITEM', 'CODIGO', 'CÓDIGO', 'COD', 'CÓD', 'ITEM', 'REFERENCIA', 'REFERÊNCIA'])
                    || getColumnValue(sheetRow, 0)
                    || ''
                ).trim();
                const sourceCodigo = isPrStockUpload
                    ? normalizeCodeKey(rawSourceCodigo)
                    : normalizeUploadCode(rawSourceCodigo, replacementRules);
                const codigo = isPrStockUpload
                    ? sourceCodigo
                    : (codeMappings[sourceCodigo] || sourceCodigo);
                const descricao = String(
                    findValue(sheetRow, ['NOME_ITEM', 'DESCRICAO', 'DESCRIÇÃO', 'DESCPRODUTO', 'DESC PRODUTO', 'DESCRICAO PRODUTO', 'DESCRIÇÃO PRODUTO', 'NOME', 'PRODUTO DESCRICAO', 'PRODUTO DESCRIÇÃO'])
                    || getColumnValue(sheetRow, 1)
                    || ''
                ).trim();
                const qty = parseNumber(
                    isPrStockUpload
                        ? findValue(sheetRow, ['QTDE'])
                        : (
                            findValue(sheetRow, ['QUANTIDADE_PEDIDOS', 'QUANTIDADE', 'QTDE', 'QTD', 'QTDE DISPONIVEL', 'QTDE DISPONÍVEL', 'SALDO', 'ESTOQUE', 'ESTOQUE DISPONIVEL', 'ESTOQUE DISPONÍVEL', 'PENDENCIA', 'PENDÊNCIA'])
                            ?? getColumnValue(sheetRow, 2)
                        )
                );
                const custo = isPrStockUpload
                    ? 0
                    : parseNumber(findValue(sheetRow, ['VLR UNITARIO', 'VLR UNITÁRIO', 'VALOR UNITARIO', 'VALOR UNITÁRIO', 'PRECO', 'PREÇO', 'CUSTO']));
                if (!sourceCodigo) return;
                // Only register an export mapping if the raw code from the sheet is different from the normalized/fixed base code
                if (rawSourceCodigo && rawSourceCodigo !== codigo) {
                    const currentMapping = uploadExportCodeMappings[codigo];
                    const existingCode = currentMapping?.codigo;
                    // Prefer keeping the original code that has the most differences (e.g. starts with C or ends with *)
                    const finalCode = (existingCode && existingCode !== codigo) ? existingCode : rawSourceCodigo;
                    uploadExportCodeMappings[codigo] = {
                        codigo: finalCode,
                        descricao: currentMapping?.descricao || descricao || undefined
                    };
                }

                const current = quantities.get(codigo);
                quantities.set(codigo, {
                    descricao: current?.descricao || descricao || (codigo !== sourceCodigo ? `Vínculo: ${sourceCodigo}` : ''),
                    quantidade: (current?.quantidade || 0) + qty,
                    custo: current?.custo || custo,
                    codigoOriginal: current?.codigoOriginal || rawSourceCodigo || sourceCodigo
                });
            });

            const field = getUploadField(slot);
            const missingItems = isPrStockUpload
                ? []
                : Array.from(quantities.entries())
                    .filter(([codigo]) => !rowCodes.has(codigo))
                    .map(([codigo, item]) => ({
                        codigo,
                        codigoOriginal: item.codigoOriginal,
                        descricao: item.descricao || '-',
                        quantidade: item.quantidade
                    }));
            let matched = 0;
            let importedQuantity = 0;
            const nextRows = rows.map((row) => {
                const lookupCode = isPrStockUpload ? normalizeCodeKey(row.codigo) : row.codigo;
                const item = quantities.get(lookupCode);
                if (item === undefined) return row;
                matched += 1;
                importedQuantity += item.quantidade;
                return {
                    ...row,
                    [field]: item.quantidade,
                    custo: isPrStockUpload ? row.custo : (item.custo || row.custo)
                };
            });
            const missingQuantity = isPrStockUpload ? 0 : missingItems.reduce((sum, item) => sum + item.quantidade, 0);

            setImportReport({
                label: slot.label,
                uploadKey: getUploadKey(slot),
                fileName: file.name,
                field,
                totalLido: quantities.size,
                totalImportado: matched,
                quantidadeImportada: importedQuantity,
                quantidadeNaoImportada: missingQuantity,
                missingItems,
                pendingRows: nextRows,
                exportCodeMappings: uploadExportCodeMappings
            });
            toast.success(`${slot.label}: confira antes de salvar.`, { id: toastId });
        } catch (error) {
            console.error(error);
            toast.error(`Erro ao importar ${slot.label}.`, { id: toastId });
        }
    };

    const startEdit = (row?: CompleteWheelRow) => {
        setDraft(row ? { ...row } : { ...emptyRow(), fixa: true });
        setPosicao(row ? String(row.ordem + 1) : '');
        setEditingCode(row?.codigo || 'new');
    };

    const addMissingItemToFixedList = (item: MissingImportItem) => {
        if (!importReport) return;

        const alreadyExists = importReport.pendingRows.some((row) => row.codigo === item.codigo);
        if (alreadyExists) {
            setAddTargetItem(null);
            return;
        }

        const newRow = {
            ...emptyRow(),
            codigo: item.codigo,
            descricao: item.descricao === '-' ? item.codigo : item.descricao,
            ordem: importReport.pendingRows.length,
            ordemOrigem: 'importada' as const,
            fixa: false,
            [importReport.field]: item.quantidade
        } as CompleteWheelRow;

        setImportReport({
            ...importReport,
            totalImportado: importReport.totalImportado + 1,
            quantidadeImportada: importReport.quantidadeImportada + item.quantidade,
            quantidadeNaoImportada: Math.max(0, importReport.quantidadeNaoImportada - item.quantidade),
            missingItems: importReport.missingItems.filter((missingItem) => missingItem.codigo !== item.codigo),
            pendingRows: [...importReport.pendingRows, newRow],
            exportCodeMappings: mergeExportCodeMappings(
                importReport.exportCodeMappings,
                {
                    [newRow.codigo]: {
                        codigo: item.codigoOriginal || item.codigo,
                        descricao: item.descricao === '-' ? undefined : item.descricao
                    }
                }
            )
        });
        setAddTargetItem(null);
        toast.success(`${item.codigo} entra na tabela quando você salvar.`);
    };

    const linkMissingItemToExistingCode = (item: MissingImportItem, targetCodigoInput?: string) => {
        if (!importReport) return;

        const targetCodigo = (targetCodigoInput || linkDrafts[item.codigo] || '').trim();
        const targetRow = importReport.pendingRows.find((row) => row.codigo === targetCodigo);
        if (!targetRow) {
            toast.error('Informe um código existente da tabela para vincular.');
            return;
        }

        setIsLinkingCode(true);
        window.setTimeout(async () => {
            try {
                const nextRows = importReport.pendingRows.map((row) => (
                    row.codigo === targetCodigo
                        ? { ...row, [importReport.field]: Number(row[importReport.field] || 0) + item.quantidade }
                        : row
                ));
                const nextMappings = { ...codeMappings, [item.codigo]: targetCodigo };
                const targetExportMapping = {
                    [targetCodigo]: {
                        codigo: item.codigoOriginal || item.codigo,
                        descricao: item.descricao === '-' ? undefined : item.descricao
                    }
                };
                const nextExportMappings = mergeExportCodeMappings(exportCodeMappings, importReport.exportCodeMappings, targetExportMapping);

                const savedImportMappings = await persistCodeMappings(nextMappings, {
                    [item.codigo]: item.descricao === '-' ? undefined : item.descricao
                }, [item.codigo]);
                if (!savedImportMappings) {
                    toast.error('Vínculo salvo só neste aparelho. Não deu para mandar para a nuvem.');
                }
                const savedExportMappings = await persistExportCodeMappings(nextExportMappings);
                if (!savedExportMappings) {
                    toast.error('Vínculo salvo só neste aparelho. Não deu para mandar para a nuvem.');
                    return;
                }
                setImportReport({
                    ...importReport,
                    totalImportado: importReport.totalImportado + 1,
                    quantidadeImportada: importReport.quantidadeImportada + item.quantidade,
                    quantidadeNaoImportada: Math.max(0, importReport.quantidadeNaoImportada - item.quantidade),
                    missingItems: importReport.missingItems.filter((missingItem) => missingItem.codigo !== item.codigo),
                    pendingRows: nextRows,
                    exportCodeMappings: mergeExportCodeMappings(importReport.exportCodeMappings, targetExportMapping)
                });
                setLinkDrafts((current) => {
                    const next = { ...current };
                    delete next[item.codigo];
                    return next;
                });
                setLinkTargetItem(null);
                setLinkSearch('');
                if (savedImportMappings) {
                    toast.success(`${item.codigo} vinculado ao código ${targetCodigo}.`);
                }
            } finally {
                setIsLinkingCode(false);
            }
        }, 80);
    };

    const cancelPendingUpload = () => {
        setImportReport(null);
        toast('Cancelado. Nada foi salvo.');
    };

    const confirmPendingUpload = async () => {
        if (!importReport) return;

        const saved = await persistRows(importReport.pendingRows);
        if (!saved) {
            toast.error('Não deu para salvar a planilha na nuvem.');
            return;
        }
        const savedExportMappings = await persistExportCodeMappings(mergeExportCodeMappings(exportCodeMappings, importReport.exportCodeMappings));
        if (!savedExportMappings) {
            toast.error('Planilha salva, mas os códigos originais para exportar não foram.');
            return;
        }
        persistUploadSummaries({
            ...uploadSummaries,
            [importReport.uploadKey]: {
                fileName: importReport.fileName,
                totalItens: importReport.totalImportado,
                quantidadeTotal: importReport.quantidadeImportada
            }
        });
        marcarEnvio(true);
        setImportReport(null);
        setIsUploadModalOpen(true);
        toast.success(`${importReport.totalImportado} códigos salvos, ${importReport.quantidadeImportada} rodas.`);
    };

    const refazerPlanilha = (resetUploadSlot: UploadSlot) => {
        const key = getUploadKey(resetUploadSlot);
        const field = getUploadField(resetUploadSlot);
        const nextRows = rows.map((row) => ({ ...row, [field]: 0 }));
        const nextSummaries = { ...uploadSummaries };
        delete nextSummaries[key];

        persistRows(nextRows);
        persistUploadSummaries(nextSummaries);
        marcarEnvio(true);
        toast.success(`${resetUploadSlot.label} pronta para enviar de novo.`);
    };

    const openPhotoSelection = (row: CompleteWheelRow) => {
        const codigo = row.codigo.trim();
        const descricao = row.descricao.trim();

        if (!codigo || !descricao) {
            toast.error('Informe código e descrição antes de ajustar a foto.');
            return;
        }

        setPhotoTarget({ codigo, descricao });
    };

    const saveDraft = () => {
        const codigo = draft.codigo.trim();
        const descricao = draft.descricao.trim();
        if (!codigo || !descricao) {
            toast.error('Código e descrição são obrigatórios.');
            return;
        }

        const normalizedDraft = { ...draft, codigo, descricao, custo: Number(draft.custo) || 0, fixa: draft.fixa !== false };
        const exists = rows.some((row) => row.codigo === codigo);
        if (editingCode === 'new' && exists) {
            toast.error('Já existe uma roda com esse código.');
            return;
        }

        const pos = editingCode === 'new' ? null : posicaoValida(posicao, rows.length);
        if (editingCode !== 'new' && !pos) return;

        const nextRows = editingCode === 'new'
            ? [...rows, { ...normalizedDraft, ordem: rows.length, fixa: normalizedDraft.fixa !== false }]
            : rows.map((row) => (row.codigo === editingCode ? normalizedDraft : row));

        // Update persistent costs
        const nextCosts = { ...itemCosts, [codigo]: normalizedDraft.custo };
        setItemCosts(nextCosts);
        saveItemCosts(nextCosts);

        persistRows(pos && pos !== normalizedDraft.ordem + 1 ? reordenar(nextRows, codigo, pos) : nextRows);
        setEditingCode(null);
        toast.success(editingCode === 'new' ? 'Item adicionado.' : 'Item atualizado.');
    };

    const deleteRow = (codigo: string) => {
        persistRows(rows.filter((row) => row.codigo !== codigo));
        toast.success('Item removido da base.');
    };

    const rowsToStockItems = (sourceRows: CompleteWheelRow[]) => {
        const getOrder = (row: CompleteWheelRow) => row.ordem;

        return [...sourceRows]
            .sort((left, right) => getOrder(left) - getOrder(right))
            .map(row => ({
                codigo: row.codigo,
                descricao: row.descricao,
                local: 'SISTEMA',
                quantidade: row.estoque_pr || 0,
                preco: row.custo || 0,
                fixa: row.fixa !== false,
                est_mk: row.estoque_pr || 0,
                pend_mk: row.pendencia_pr || 0,
                est_moleri: row.estoque_sc || 0,
                pend_moleri: row.pendencia_sc || 0,
                est_cm: row.estoque_cm || 0,
                pend_cm: row.pendencia_cm || 0,
                est_olimpo: row.estoque_rs || 0,
                pend_olimpo: row.pendencia_rs || 0,
            }));
    };

    const clearVariableValues = async () => {
        const toastId = toast.loading('Limpando dados e arquivos...');
        try {
            const nextRows = rows
                .filter((row) => row.fixa !== false)
                .map((row) => ({
                    ...row,
                    estoque_pr: 0,
                    pendencia_pr: 0,
                    pedido_pr: 0,
                    estoque_sc: 0,
                    pendencia_sc: 0,
                    pedido_sc: 0,
                    estoque_cm: 0,
                    pendencia_cm: 0,
                    pedido_cm: 0,
                    estoque_rs: 0,
                    pendencia_rs: 0,
                    pedido_rs: 0
                }));
            setRows(nextRows);
            persistUploadSummaries({});

            const audioKeys = Array.from(new Set([...await getAllAudioKeys(), ...Object.keys(audios)]));
            const audioHistory: Record<string, string> = {};
            for (const codigo of audioKeys) {
                const blob = await getAudio(codigo);
                if (blob) {
                    const base64 = await new Promise<string>((resolve) => {
                        const reader = new FileReader();
                        reader.onloadend = () => resolve(reader.result as string);
                        reader.readAsDataURL(blob);
                    });
                    audioHistory[codigo] = base64;
                }
            }

            // Arquivar pedidos e metadados no Histórico e depois limpar da nuvem
            await archiveAndClearPedidos({
                tags: itemTags,
                sketches: sketches,
                audios: audioHistory,
                inventorySnapshot: rowsToStockItems(rows)
            });

            const savedBase = await persistRows(nextRows);
            if (!savedBase) {
                throw new Error('Falha ao salvar a base zerada na nuvem.');
            }
            await syncPendenciasToCloud(rowsToStockItems(nextRows), 'BaseFixa_Zerada');
            markCloudSaved();
            marcarEnvio(false);

            // Apagar rascunhos locais e na nuvem
            for (const codigo of Object.keys(sketches)) {
                await deleteSketch(codigo);
                await deleteCloudSketch(codigo);
            }
            setSketches({});

            // Apagar audios locais e na nuvem
            for (const codigo of audioKeys) {
                await deleteAudio(codigo);
                await deleteCloudAudio(codigo);
            }
            setAudios({});

            // Remover todas as tags dos itens
            const emptyTagsMap: Record<string, string[]> = {};
            for (const codigo of Object.keys(itemTags)) {
                if (itemTags[codigo] && itemTags[codigo].length > 0) {
                    emptyTagsMap[codigo] = [];
                }
            }
            if (Object.keys(emptyTagsMap).length > 0) {
                await saveItemTags(emptyTagsMap);
            }
            setItemTags({});

            localStorage.removeItem('inventory_cache');
            toast.success('Pedidos arquivados. Rodas semanais removidas e estoque/pendência zerados na nuvem.', { id: toastId });
        } catch (error) {
            console.error('Erro ao zerar valores e anexos:', error);
            toast.error('Erro parcial ao limpar anexos. Tente novamente.', { id: toastId });
        }
    };

    const syncToSupabase = async () => {
        setIsUploadModalOpen(false);
        setIsSyncingCloud(true);
        const toastId = toast.loading('Mandando para a nuvem');

        try {
            await syncPendenciasToCloud(rowsToStockItems(rows), 'BaseFixa_Completa');
            markCloudSaved();
            marcarEnvio(false);
            toast.success('Tudo na nuvem. Os outros aparelhos já veem.', { id: toastId });
        } catch (error) {
            console.error('Erro na sincronização:', error);
            toast.error('Não deu para mandar para a nuvem. Tente de novo.', { id: toastId });
        } finally {
            setIsSyncingCloud(false);
        }
    };

    const exportCompleteTable = async (blankOrders = false) => {
        const toastId = toast.loading(blankOrders ? 'Gerando planilha para impressão...' : 'Gerando planilha completa...');
        try {
            const workbook = new ExcelJS.Workbook();
            const worksheet = workbook.addWorksheet(blankOrders ? 'Tabela para Impressão' : 'Tabela Completa');

            // Configurar Página para Impressão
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
                printArea: `A1:N${rows.length + 3}`
            };

            // Definir Colunas
            worksheet.columns = [
                { header: 'DESCRIÇÃO', key: 'descricao', width: 40 },
                { header: 'CUSTO (R$)', key: 'custo', width: 15 },
                { header: 'EST. MK', key: 'est_pr', width: 9 },
                { header: 'PEND MK', key: 'pend_pr', width: 9 },
                { header: 'MK', key: 'order_pr', width: 9 },
                { header: 'EST. MOLERI', key: 'est_sc', width: 9 },
                { header: 'PEND MOLERI', key: 'pend_sc', width: 9 },
                { header: 'MOLERI', key: 'order_sc', width: 9 },
                { header: 'EST. CM', key: 'est_cm', width: 9 },
                { header: 'PEND CM', key: 'pend_cm', width: 9 },
                { header: 'CM', key: 'order_cm', width: 9 },
                { header: 'EST. OLIMPO', key: 'est_rs', width: 9 },
                { header: 'PEND OLIMPO', key: 'pend_rs', width: 9 },
                { header: 'OLIMPO', key: 'order_rs', width: 9 }
            ];

            // Adicionar Título no Topo
            worksheet.spliceRows(1, 0, []);
            const titleRow = worksheet.getRow(1);
            titleRow.height = 40;
            worksheet.mergeCells('A1:N1');
            const titleCell = worksheet.getCell('A1');
            const today = new Date().toLocaleDateString('pt-BR').split('/').join(' ');
            titleCell.value = `${blankOrders ? 'TABELA PARA IMPRESSÃO' : 'TABELA COMPLETA (GERAL)'} - ${today}`;
            titleCell.font = { bold: true, italic: true, size: 14 };
            titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

            // Cabeçalho na Linha 2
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

            // Adicionar Dados
            const getOrder = (row: CompleteWheelRow) => row.ordem;
            const orderedRows = [...rows].sort((left, right) => getOrder(left) - getOrder(right));

            orderedRows.forEach((item) => {
                const row = worksheet.addRow({
                    descricao: item.descricao,
                    custo: item.custo || 0,
                    est_pr: item.estoque_pr || 0,
                    pend_pr: item.pendencia_pr || 0,
                    order_pr: blankOrders ? '' : item.pedido_pr || 0,
                    est_sc: item.estoque_sc || 0,
                    pend_sc: item.pendencia_sc || 0,
                    order_sc: blankOrders ? '' : item.pedido_sc || 0,
                    est_cm: item.estoque_cm || 0,
                    pend_cm: item.pendencia_cm || 0,
                    order_cm: blankOrders ? '' : item.pedido_cm || 0,
                    est_rs: item.estoque_rs || 0,
                    pend_rs: item.pendencia_rs || 0,
                    order_rs: blankOrders ? '' : item.pedido_rs || 0
                });

                row.height = 23;
                row.eachCell((cell, colNumber) => {
                    cell.border = {
                        top: { style: 'thin', color: { argb: 'FF000000' } },
                        left: { style: 'thin', color: { argb: 'FF000000' } },
                        bottom: { style: 'thin', color: { argb: 'FF000000' } },
                        right: { style: 'thin', color: { argb: 'FF000000' } }
                    };
                    cell.font = { size: 11 };
                    cell.alignment = { vertical: 'middle' };

                    if (colNumber >= 3) {
                        cell.alignment = { vertical: 'middle', horizontal: 'center' };
                    }

                    if (colNumber === 2) {
                        cell.numFmt = '"R$ " #,##0.00';
                        cell.alignment = { vertical: 'middle', horizontal: 'right' };
                    }
                });
            });

            // Totais
            const lastDataRowIndex = orderedRows.length + 2;
            const totalRowIndex = lastDataRowIndex + 1;
            const totalRow = worksheet.addRow({});
            totalRow.height = 23;
            totalRow.getCell(1).value = 'TOTAL GERAL';
            totalRow.getCell(1).font = { bold: true, size: 10 };
            totalRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
            worksheet.mergeCells(`A${totalRowIndex}:B${totalRowIndex}`);

            const orderColumnIndexes = new Set([5, 8, 11, 14]);
            for (let i = 3; i <= 14; i++) {
                const cell = totalRow.getCell(i);
                const colLetter = worksheet.getColumn(i).letter;
                cell.value = blankOrders && orderColumnIndexes.has(i)
                    ? ''
                    : { formula: `SUM(${colLetter}3:${colLetter}${lastDataRowIndex})` };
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
            saveAs(blob, `${blankOrders ? 'Tabela_Para_Impressao' : 'Tabela_Completa_Geral'}_${dateStr}.xlsx`);

            setIsExportModalOpen(false);
            toast.success(blankOrders ? 'Tabela para impressão exportada com sucesso!' : 'Tabela completa exportada com sucesso!', { id: toastId });
        } catch (error) {
            console.error(error);
            toast.error('Erro ao gerar exportação completa.', { id: toastId });
        }
    };

    const exportCrossVerificationExcel = async () => {
        const toastId = toast.loading('Gerando planilha de verificação cruzada...');
        try {
            const workbook = new ExcelJS.Workbook();
            const worksheet = workbook.addWorksheet('Verificacao_Cruzada');

            worksheet.columns = [
                { header: 'Código Planilha (Original)', key: 'importedCode', width: 25 },
                { header: 'Código da Base (Vinculado)', key: 'fixedCode', width: 25 },
                { header: 'Descrição do Item', key: 'description', width: 45 },
                { header: 'Pedido MK', key: 'pedidoPR', width: 14 },
                { header: 'Pedido Moleri', key: 'pedidoSC', width: 14 },
                { header: 'Pedido CM', key: 'pedidoCM', width: 14 },
                { header: 'Pedido Olimpo', key: 'pedidoRS', width: 14 },
                { header: 'Total Pedidos', key: 'totalPedidos', width: 16 },
            ];

            const headerRow = worksheet.getRow(1);
            headerRow.height = 28;
            headerRow.eachCell((cell) => {
                cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
                cell.alignment = { vertical: 'middle', horizontal: 'center' };
            });

            crossVerificationItems.forEach((item) => {
                const row = worksheet.addRow({
                    importedCode: item.importedCode,
                    fixedCode: item.fixedCode,
                    description: item.description,
                    pedidoPR: item.pedidoPR || 0,
                    pedidoSC: item.pedidoSC || 0,
                    pedidoCM: item.pedidoCM || 0,
                    pedidoRS: item.pedidoRS || 0,
                    totalPedidos: item.totalPedidos || 0,
                });
                row.height = 22;
                row.eachCell((cell, colNumber) => {
                    cell.alignment = { vertical: 'middle', horizontal: colNumber >= 4 ? 'center' : 'left' };
                    cell.font = { size: 10 };
                });
            });

            const buffer = await workbook.xlsx.writeBuffer();
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            const dateStr = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-');
            saveAs(blob, `Verificacao_Cruzada_Pedidos_${dateStr}.xlsx`);
            toast.success('Planilha de Verificação Cruzada exportada!', { id: toastId });
        } catch (err) {
            console.error('Erro ao exportar verificação cruzada:', err);
            toast.error('Erro ao gerar a planilha.', { id: toastId });
        }
    };

    const handleExportRequest = (action: () => void, title: string) => {
        if (crossVerificationItems.length > 0) {
            setPendingExport({ action, title });
            setIsExportModalOpen(false);
            setIsCrossVerificationModalOpen(true);
        } else {
            action();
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

    const exportFactoryOrders = async (factoryKey: DepotKey, factoryName: string) => {
        const orderKey = `pedido_${factoryKey}` as keyof CompleteWheelRow;
        const orderRows = rows.filter((row) => Number(row[orderKey] || 0) > 0);

        if (orderRows.length === 0) {
            toast.error(`Nenhum pedido encontrado para a fábrica ${factoryName} nesta semana.`);
            return;
        }

        const toastId = toast.loading(`Gerando pedidos da ${factoryName}...`);
        try {
            const cloudMappings = await getPendenciaExportCodeMappings();
            const latestExportMappings = mergeExportCodeMappings(exportCodeMappings, loadExportCodeMappings(), cloudMappings);
            if (Object.keys(cloudMappings).length > 0) {
                setExportCodeMappings(latestExportMappings);
                localStorage.setItem(EXPORT_CODE_MAPPING_STORAGE_KEY, JSON.stringify(latestExportMappings));
                savePendenciaExportCodeMappings(latestExportMappings);
            }
            const manualReverseMappings = (Object.entries(codeMappings) as [string, string][]).reduce<Record<string, string>>((acc, [sourceCode, fixedCode]) => {
                if (!acc[fixedCode]) acc[fixedCode] = sourceCode;
                return acc;
            }, {});
            const getExportInfo = (row: CompleteWheelRow) => {
                const mapping = latestExportMappings[row.codigo];
                return {
                    codigo: mapping?.codigo || manualReverseMappings[row.codigo] || getFallbackOriginalExportCode(row.codigo, row.descricao),
                    descricao: mapping?.descricao || row.descricao
                };
            };
            const factoryOrders = orderRows.map((row) => {
                const exportInfo = getExportInfo(row);
                return {
                    'Código': exportInfo.codigo,
                    'Descrição': exportInfo.descricao,
                    'Quantidade': Number(row[orderKey])
                };
            });

            const workbook = new ExcelJS.Workbook();
            const worksheet = workbook.addWorksheet(`Pedidos ${factoryName}`);
            const today = new Date();
            const dateLabel = today.toLocaleDateString('pt-BR');
            const dateFile = today.toISOString().split('T')[0];
            const totalQuantity = factoryOrders.reduce((total, item) => total + item.Quantidade, 0);
            const border: Partial<ExcelJS.Borders> = {
                top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
                left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
                bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
                right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
            };

            worksheet.columns = [
                { header: 'Código', key: 'codigo', width: 24 },
                { header: 'Descrição', key: 'descricao', width: 58 },
                { header: 'Quantidade', key: 'quantidade', width: 16 }
            ];

            worksheet.spliceRows(1, 0, []);
            worksheet.mergeCells('A1:C1');
            const titleCell = worksheet.getCell('A1');
            titleCell.value = `PEDIDOS ${factoryName.toUpperCase()} - ${dateLabel}`;
            titleCell.font = { bold: true, size: 14, color: { argb: 'FF1E293B' } };
            titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
            titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
            titleCell.border = border;
            worksheet.getRow(1).height = 30;

            const headerRow = worksheet.getRow(2);
            headerRow.height = 26;
            headerRow.eachCell((cell) => {
                cell.font = { bold: true, size: 11, color: { argb: 'FF0F172A' } };
                cell.alignment = { horizontal: 'center', vertical: 'middle' };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
                cell.border = border;
            });

            factoryOrders.forEach((item) => {
                const row = worksheet.addRow({
                    codigo: item.Código,
                    descricao: item.Descrição,
                    quantidade: item.Quantidade
                });
                row.height = 24;
                row.eachCell((cell, colNumber) => {
                    cell.font = { size: 11, color: { argb: 'FF1E293B' } };
                    cell.border = border;
                    cell.alignment = {
                        horizontal: colNumber === 2 ? 'left' : 'center',
                        vertical: 'middle',
                        wrapText: colNumber === 2
                    };
                });
            });

            const totalRow = worksheet.addRow({
                codigo: 'TOTAL',
                descricao: `${factoryOrders.length} itens`,
                quantidade: totalQuantity
            });
            totalRow.height = 28;
            totalRow.eachCell((cell, colNumber) => {
                cell.font = { bold: true, size: 11, color: { argb: 'FF0F172A' } };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
                cell.border = {
                    top: { style: 'medium', color: { argb: 'FF64748B' } },
                    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
                    bottom: { style: 'medium', color: { argb: 'FF64748B' } },
                    right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
                };
                cell.alignment = {
                    horizontal: colNumber === 2 ? 'left' : 'center',
                    vertical: 'middle'
                };
            });

            worksheet.views = [{ state: 'frozen', ySplit: 2 }];
            worksheet.autoFilter = {
                from: 'A2',
                to: `C${factoryOrders.length + 2}`
            };

            const buffer = await workbook.xlsx.writeBuffer();
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            saveAs(blob, `Pedidos_${factoryName}_${dateFile}.xlsx`);
            setIsExportModalOpen(false);
            toast.success(`Planilha de pedidos da ${factoryName} exportada!`, { id: toastId });
        } catch (error) {
            console.error(error);
            toast.error(`Erro ao exportar pedidos da ${factoryName}.`, { id: toastId });
        }
    };

    const num = (v: number) => v.toLocaleString('pt-BR');
    const rodas = (v: number) => `${num(v)} ${v === 1 ? 'roda' : 'rodas'}`;
    const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const valor = (v: number, pend = false) => (v === 0 ? 'mk-zero' : pend ? 'mk-warn' : '');
    const pedir = (title: string, message: string, label: string, onClick: () => void) =>
        setConfirmar({ title, message, actions: [{ label, variant: 'danger', onClick }, { label: 'Voltar', onClick: () => {} }] });

    const enviadas = UPLOAD_SLOTS.filter(slot => uploadSummaries[getUploadKey(slot)]).length;
    const naoEnviou = enviadas > 0 && faltaEnviar !== '0';
    const situacao = isSyncingCloud ? 'Mandando para a nuvem' : isCheckingCloud ? 'Buscando na nuvem' : naoEnviou ? 'Falta mandar para a nuvem' : formatCloudSyncStatus();

    const mandar = () => setConfirmar({
        title: 'Mandar para a nuvem?', message: 'Todos os vendedores passam a ver este estoque e esta pendência.',
        actions: [{ label: 'Mandar', variant: 'primary', onClick: () => void syncToSupabase() }, { label: 'Voltar', onClick: () => {} }],
    });
    const fecharPlanilhas = () => {
        if (!naoEnviou) return setIsUploadModalOpen(false);
        setConfirmar({
            title: 'Falta mandar para a nuvem', message: 'Você enviou planilhas, mas os vendedores ainda veem o estoque antigo.',
            actions: [{ label: 'Continuar aqui', variant: 'primary', onClick: () => {} }, { label: 'Sair sem mandar', variant: 'danger', onClick: () => setIsUploadModalOpen(false) }],
        });
    };
    const pedirZerar = () => pedir('Zerar a semana?',
        'Os pedidos vão para o Histórico. Estoque, pendência, pedidos, etiquetas, bilhetes e áudios são zerados e as rodas semanais saem da tabela. As fixas ficam.',
        'Zerar a semana', () => { setMenuAberto(false); setIsUploadModalOpen(false); void clearVariableValues(); });
    const pedirApagar = (row: CompleteWheelRow) => pedir('Apagar esta roda da tabela?', `${row.descricao} (${row.codigo})`, 'Apagar roda', () => { setRodaAberta(null); deleteRow(row.codigo); });

    const listas: [string, string, (v: string) => void, string[]][] = [
        ['Linha', filterLinha, setFilterLinha, uniqueLinhas], ['Modelo', filterModelo, setFilterModelo, uniqueModelos], ['Aro e tala', filterAro, setFilterAro, uniqueAros],
        ['Furação', filterFuracao, setFilterFuracao, uniqueFuracoes], ['Acabamento', filterAcabamento, setFilterAcabamento, uniqueAcabamentos],
    ];
    const anotacoes: [string, boolean, (v: boolean) => void][] = [
        ['Com etiqueta', filterHasTags, setFilterHasTags], ['Com bilhete', filterHasSketch, setFilterHasSketch], ['Com áudio', filterHasAudio, setFilterHasAudio],
    ];
    const filtrosAtivos = listas.filter(l => l[1]).length + anotacoes.filter(a => a[1]).length;
    const limparFiltros = () => { listas.forEach(l => l[2]('')); anotacoes.forEach(a => a[2](false)); setFilterFactoryOrders(false); setQuery(''); };

    const verBilhete = (row: CompleteWheelRow) => { setActiveSketchItem({ codigo: row.codigo, title: row.descricao }); setSketchModalOpen(true); };
    const ouvirAudio = (row: CompleteWheelRow) => { setActiveAudioItem({ codigo: row.codigo, title: row.descricao }); setAudioPlayerOpen(true); };
    const trocarEtiqueta = async (codigo: string, tag: string) => {
        const atuais = itemTags[codigo] || [];
        const next = { ...itemTags, [codigo]: atuais.includes(tag) ? atuais.filter(t => t !== tag) : [...atuais, tag] };
        setItemTags(next);
        await saveItemTags(next);
    };

    const marcas = (row: CompleteWheelRow) => {
        const tags = itemTags[row.codigo] || [];
        if (row.fixa !== false && !tags.length && !sketches[row.codigo] && !audios[row.codigo]) return null;
        return (
            <div className="mk-marks">
                {row.fixa === false && <span className="mk-sem">Semanal</span>}
                {tags.map(tag => <span key={tag}>{tag}</span>)}
                {sketches[row.codigo] && <button type="button" onClick={() => verBilhete(row)} aria-label="Ver bilhete"><img src={sketches[row.codigo]} alt="" /></button>}
                {audios[row.codigo] && <button type="button" onClick={() => ouvirAudio(row)} aria-label="Ouvir áudio"><Volume2 size={18} /></button>}
            </div>
        );
    };
    const acoes = (row: CompleteWheelRow) => (
        <div className="mk-ac mk-ac5">
            <button type="button" onClick={() => moveRow(row.codigo, 'up')} disabled={row.ordem === 0} aria-label="Subir uma posição" title="Subir uma posição"><ArrowUp size={19} /></button>
            <button type="button" onClick={() => moveRow(row.codigo, 'down')} disabled={row.ordem === rows.length - 1} aria-label="Descer uma posição" title="Descer uma posição"><ArrowDown size={19} /></button>
            <button type="button" onClick={() => setMover({ codigo: row.codigo, pos: String(row.ordem + 1) })} aria-label={`Posição ${row.ordem + 1}. Trocar`} title="Escolher a posição"><Hash size={16} />{row.ordem + 1}</button>
            <button type="button" onClick={() => { setRodaAberta(null); startEdit(row); }}><Pencil size={18} />Editar</button>
            <button type="button" className="mk-optd" onClick={() => pedirApagar(row)} aria-label="Apagar roda" title="Apagar roda"><Trash2 size={19} /></button>
        </div>
    );
    const matriz = (get: (key: DepotKey, metric: MetricKey | 'pedido') => number) => (
        <div className="mk-mx">
            <span />{DEPOTS.map(d => <b key={d.key} className={corDe(d.key)}>{DEPOT_NOMES[d.key]}</b>)}
            <small>Est.</small>{DEPOTS.map(d => { const v = get(d.key, 'estoque'); return <strong key={d.key} className={valor(v)}>{num(v)}</strong>; })}
            <small>Pend.</small>{DEPOTS.map(d => { const v = get(d.key, 'pendencia'); return <strong key={d.key} className={valor(v, true)}>{num(v)}</strong>; })}
            <small className="mk-forte">Ped.</small>{DEPOTS.map(d => { const v = get(d.key, 'pedido'); return <strong key={d.key} className={v ? 'mk-sel' : 'mk-zero'}>{num(v)}</strong>; })}
        </div>
    );

    const avisoNuvem = hasPendingCloudUpdate && (
        <div className="mk-note mk-yel" role="status"><RefreshCw size={22} /><div>Tem tabela nova na nuvem</div>
            <button type="button" onClick={() => fetchAndApplyCloudRows(true)} disabled={isCheckingCloud}>Carregar</button>
            <button type="button" style={{ marginLeft: 0, padding: 0, width: 44 }} onClick={() => setHasPendingCloudUpdate(false)} aria-label="Ignorar"><X size={20} style={{ margin: 'auto' }} /></button>
        </div>
    );
    const rodaDaVez = rodaAberta ? rows.find(r => r.codigo === rodaAberta) : undefined;
    const carregando = isCheckingCloud && rows.length === 0;
    const lerArquivo = (fn: (file: File) => void) => (e: React.ChangeEvent<HTMLInputElement>) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) fn(file); };
    const custos = Object.entries(itemCosts)
        .map(([codigo, custo]) => ({ codigo, custo, desc: rows.find(r => r.codigo === codigo)?.descricao || '' }))
        .filter(c => { const q = normalize(itemCostsSearchQuery); return normalize(c.codigo).includes(q) || normalize(c.desc).includes(q); })
        .sort((a, b) => a.codigo.localeCompare(b.codigo));
    const somaTrocados = (k: 'totalPedidos' | 'pedidoPR' | 'pedidoSC' | 'pedidoCM' | 'pedidoRS') => crossVerificationItems.reduce((acc, i) => acc + i[k], 0);
    const fecharTrocados = () => { setIsCrossVerificationModalOpen(false); setPendingExport(null); };

    return (
        <TelaAdmin onNavigate={onNavigate}>
            <input ref={baseInputRef} type="file" accept={PLANILHAS} hidden onChange={lerArquivo(importBaseFile)} />
            <input ref={costFileInputRef} type="file" accept={PLANILHAS} hidden onChange={lerArquivo(importCostsFile)} />

            {view === 'dashboard' ? <>
                <Topo dentro titulo="Pendências" texto={situacao} onBack={onBack} voltar="Voltar à Administração">
                    <BotaoTopo icon={RefreshCw} nome="Atualizar" onClick={() => fetchAndApplyCloudRows(true)} disabled={isCheckingCloud} girando={isCheckingCloud} />
                </Topo>
                {avisoNuvem}
                {carregando ? <Carregando texto="Carregando as pendências" /> : <TotaisSemana t={dashboardTotals} />}
                <button type="button" className="mk-go" style={{ marginBottom: 10 }} onClick={() => setView('table')}><Table2 size={21} />Abrir a tabela</button>
                <ul className="mk-li mk-menu mk-2c">
                    <Opcao icon={CloudUpload} nome="Planilhas da semana" texto={naoEnviou ? 'Falta mandar para a nuvem' : `${enviadas} de ${UPLOAD_SLOTS.length} enviadas`} onClick={() => setIsUploadModalOpen(true)} />
                    <Opcao icon={Download} nome="Exportar" texto="Tabela, códigos trocados e pedidos" onClick={() => setIsExportModalOpen(true)} />
                    <Opcao icon={HistoryIcon} nome="Histórico" texto="Pedidos das semanas passadas" onClick={onViewHistory} />
                    <Opcao icon={Settings} nome="Configurar" texto="Vínculos, regras, etiquetas e custos" onClick={() => setIsSettingsModalOpen(true)} />
                </ul>
            </> : <>
                <div className="mk-bar">
                    <div className="mk-top">
                        <button type="button" className="mk-back mk-keep" onClick={() => setView('dashboard')} aria-label="Voltar às Pendências"><ArrowLeft size={26} /></button>
                        <div className="mk-ttl"><h1>Tabela da semana</h1><p className={naoEnviou ? 'mk-warn' : ''} role="status">{situacao}</p></div>
                        <button type="button" className="mk-ic" onClick={() => startEdit()} aria-label="Adicionar roda" title="Adicionar roda"><Plus size={22} /><span>Adicionar</span></button>
                        <button type="button" className="mk-ic" onClick={() => setMenuAberto(true)} aria-label="Mais opções" title="Mais opções"><EllipsisVertical size={22} /></button>
                    </div>
                    <div className="mk-ff">
                        <label className="mk-in"><Search size={21} /><span className="mk-sr">Buscar roda</span>
                            <input type="text" placeholder="Buscar roda" value={query} onChange={e => setQuery(e.target.value)} autoComplete="off" />
                            {query && <button type="button" onClick={() => setQuery('')} aria-label="Limpar busca"><X size={20} /></button>}
                        </label>
                        <button type="button" className={cn('mk-pick', filtrosAtivos > 0 && 'mk-sel')} onClick={() => setShowFilters(true)}><ListFilter size={18} />Filtros{filtrosAtivos > 0 && ` ${filtrosAtivos}`}</button>
                        <button type="button" className={cn('mk-pick', filterFactoryOrders && 'mk-sel')} aria-pressed={filterFactoryOrders} onClick={() => setFilterFactoryOrders(!filterFactoryOrders)}><Pin size={18} />Pedidos</button>
                    </div>
                </div>
                {avisoNuvem}

                {carregando ? <Carregando texto="Carregando a tabela" /> : filteredRows.length === 0 ? (
                    rows.length === 0
                        ? <Vazio icon={PackageOpen} titulo="A tabela está vazia" texto="Importe a planilha da base da semana para começar."><button type="button" className="mk-line" onClick={() => baseInputRef.current?.click()}><Upload size={19} />Importar tabela base</button></Vazio>
                        : <Vazio icon={SearchX} titulo="Nenhuma roda com esse filtro" texto="Mude a busca ou limpe os filtros."><button type="button" className="mk-line" onClick={limparFiltros}>Limpar filtros</button></Vazio>
                ) : tabela ? (
                    <table className="mk-pt">
                        <thead>
                            <tr><th rowSpan={2}>Roda</th>{DEPOTS.map(d => <th key={d.key} colSpan={3}><b className={corDe(d.key)}>{DEPOT_NOMES[d.key]}</b></th>)}</tr>
                            <tr>{DEPOTS.map(d => <React.Fragment key={d.key}><th>Est.</th><th>Pend.</th><th>Pedido</th></React.Fragment>)}</tr>
                        </thead>
                        <tbody>
                            {currentPageRows.map(row => (
                                <tr key={row.codigo}>
                                    <td><div className="mk-pt-r">
                                        <Thumb descricao={row.descricao} codigo={row.codigo} />
                                        <div className="mk-rd"><b>{row.descricao}</b><span className="mk-cod">{row.codigo}</span><p>{row.ordem + 1}ª, {row.custo ? reais(row.custo) : 'sem custo'}</p>{marcas(row)}</div>
                                        <button type="button" className="mk-more" onClick={() => setRodaAberta(row.codigo)} aria-label={`Mover, editar ou apagar ${row.descricao}`} title="Mover, editar ou apagar"><MoreHorizontal size={22} /></button>
                                    </div></td>
                                    {DEPOTS.map(d => {
                                        const [est, pend, ped] = (['estoque', 'pendencia', 'pedido'] as const).map(m => getDepotValue(row, d.key, m));
                                        return <React.Fragment key={d.key}><td className={valor(est)}>{num(est)}</td><td className={valor(pend, true)}>{num(pend)}</td><td className={ped ? '' : 'mk-zero'}>{ped ? <span className="mk-pd mk-sel">{num(ped)}</span> : 0}</td></React.Fragment>;
                                    })}
                                </tr>
                            ))}
                        </tbody>
                        <tfoot><tr><td>Total</td>{DEPOTS.map(d => <React.Fragment key={d.key}><td>{num(totals[d.key].estoque)}</td><td className="mk-warn">{num(totals[d.key].pendencia)}</td><td>{num(totals[d.key].pedido)}</td></React.Fragment>)}</tr></tfoot>
                    </table>
                ) : (
                    <ul className="mk-pcs">
                        {currentPageRows.map(row => (
                            <li key={row.codigo} className="mk-pc">
                                <div className="mk-pc-top"><Thumb descricao={row.descricao} codigo={row.codigo} />
                                    <div className="mk-rd"><b>{row.descricao}</b><span className="mk-cod">{row.codigo}</span><p><span>Custo <strong>{row.custo ? reais(row.custo) : 'não tem'}</strong></span></p></div></div>
                                {marcas(row)}
                                {matriz((k, m) => getDepotValue(row, k, m))}
                                {acoes(row)}
                            </li>
                        ))}
                    </ul>
                )}

                {filteredRows.length > 0 && (
                    <div className="mk-tot">
                        {!tabela && (
                            <div className="mk-mx">
                                <span />{DEPOTS.map(d => <b key={d.key} className={corDe(d.key)}>{DEPOT_NOMES[d.key]}</b>)}
                                <small>Est.</small>{DEPOTS.map(d => <strong key={d.key}>{num(totals[d.key].estoque)}</strong>)}
                                <small>Pend.</small>{DEPOTS.map(d => <strong key={d.key} className={valor(totals[d.key].pendencia, true)}>{num(totals[d.key].pendencia)}</strong>)}
                            </div>
                        )}
                        <div className="mk-pg">
                            <button type="button" className="mk-ic" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} aria-label="Página anterior"><ChevronLeft size={21} /></button>
                            <span>{num(firstVisibleItem)} a {num(lastVisibleItem)} de {rodas(filteredRows.length)}</span>
                            <button type="button" className="mk-ic" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} aria-label="Próxima página"><ChevronRight size={21} /></button>
                        </div>
                    </div>
                )}
            </>}

            {menuAberto && (
                <Sheet title="Tabela da semana" onClose={() => setMenuAberto(false)}>
                    <ul className="mk-li mk-menu">
                        <Opcao icon={RefreshCw} nome="Atualizar" texto="Busca a tabela da nuvem" disabled={isCheckingCloud} onClick={() => { setMenuAberto(false); void fetchAndApplyCloudRows(true); }} />
                        <Opcao icon={CloudUpload} nome="Planilhas da semana" texto="Tabela base, estoque e pendência" onClick={() => { setMenuAberto(false); setIsUploadModalOpen(true); }} />
                        <Opcao icon={Download} nome="Exportar" texto="Tabela, códigos trocados e pedidos" disabled={rows.length === 0} onClick={() => { setMenuAberto(false); setIsExportModalOpen(true); }} />
                        <Opcao icon={Smartphone} nome="Atualizar o app" texto="Busca a versão mais nova do sistema" onClick={refreshSystem} />
                    </ul>
                    <ul className="mk-li mk-menu"><Opcao apagar icon={RotateCcw} nome="Zerar a semana" texto="Guarda os pedidos no Histórico" disabled={rows.length === 0} onClick={pedirZerar} /></ul>
                </Sheet>
            )}

            {showFilters && (
                <Sheet title="Filtros" onClose={() => setShowFilters(false)}>
                    <div className="mk-two">
                        {listas.map(([nome, atual, mudar, opcoes]) => (
                            <label key={nome} className={cn('mk-pick', atual && 'mk-sel')}>
                                <span aria-hidden="true">{atual || nome}</span><ChevronDown size={18} aria-hidden="true" />
                                <select aria-label={nome} value={atual} onChange={e => mudar(e.target.value)}><option value="">{nome}: todos</option>{opcoes.map(o => <option key={o} value={o}>{o}</option>)}</select>
                            </label>
                        ))}
                    </div>
                    <h3>Mostrar só</h3>
                    <Marcas nome="Mostrar só" itens={anotacoes.map(([nome, on]) => ({ id: nome, nome, on }))} onToggle={id => { const a = anotacoes.find(x => x[0] === id)!; a[2](!a[1]); }} />
                    <div className="mk-end mk-envb2">
                        <button type="button" className="mk-line" onClick={limparFiltros}>Limpar</button>
                        <button type="button" className="mk-go" onClick={() => setShowFilters(false)}>Ver {rodas(filteredRows.length)}</button>
                    </div>
                </Sheet>
            )}

            {rodaDaVez && (
                <Sheet title="Roda da tabela" onClose={() => setRodaAberta(null)}>
                    <div className="mk-who"><Thumb descricao={rodaDaVez.descricao} codigo={rodaDaVez.codigo} /><div><b>{rodaDaVez.descricao}</b><span className="mk-cod">{rodaDaVez.codigo}</span></div></div>
                    {acoes(rodaDaVez)}
                </Sheet>
            )}

            {mover && (
                <Sheet title="Mudar de posição" onClose={() => setMover(null)}>
                    <form onSubmit={e => { e.preventDefault(); confirmarMover(); }}>
                        <p className="mk-hint">{rows.find(r => r.codigo === mover.codigo)?.descricao}</p>
                        <Campo nome={`Posição, de 1 a ${rows.length}`} icon={Hash} type="number" inputMode="numeric" min={1} max={rows.length} autoFocus value={mover.pos} onChange={pos => setMover({ ...mover, pos })} onFocus={e => e.target.select()} />
                        <button type="submit" className="mk-go"><Check size={20} />Mudar</button>
                    </form>
                </Sheet>
            )}

            {isUploadModalOpen && (
                <Sheet title="Planilhas da semana" className="mk-tall" onClose={fecharPlanilhas}>
                    {naoEnviou && <div className="mk-note mk-yel"><TriangleAlert size={22} /><div>Falta mandar para a nuvem<small>Os outros ainda veem o estoque antigo</small></div></div>}
                    <ul className="mk-li mk-menu"><Opcao icon={FileSpreadsheet} nome="Tabela base" texto={rows.length ? `${rodas(rows.length)} na tabela. Toque para importar outra` : 'Comece por aqui'} onClick={() => baseInputRef.current?.click()} /></ul>
                    <div className={cn('mk-us', rows.length === 0 && 'mk-off')}>
                        <span /><small>Estoque</small><small>Pendência</small>
                        {DEPOTS.map(d => (
                            <React.Fragment key={d.key}>
                                <b className={corDe(d.key)}>{DEPOT_NOMES[d.key]}</b>
                                {UPLOAD_SLOTS.filter(slot => slot.depot === d.key).map(slot => {
                                    const key = getUploadKey(slot), feito = uploadSummaries[key];
                                    return feito ? (
                                        <button key={key} type="button" className="mk-ok2" title={feito.fileName} aria-label={`${slot.label} enviado, ${num(feito.quantidadeTotal)}. Refazer`}
                                            onClick={() => pedir(`Refazer ${slot.label}?`, `Os valores de ${feito.fileName} (${num(feito.totalItens)} códigos, ${rodas(feito.quantidadeTotal)}) são zerados para você enviar outra planilha.`, 'Zerar e refazer', () => refazerPlanilha(slot))}>
                                            <Check size={18} strokeWidth={3} /><span>{num(feito.quantidadeTotal)}<small>refazer</small></span>
                                        </button>
                                    ) : (
                                        <label key={key} className="mk-arq"><Upload size={19} />Enviar
                                            <input type="file" accept={PLANILHAS} aria-label={`Enviar ${slot.label}`} disabled={rows.length === 0} onChange={lerArquivo(file => importMetricFile(file, slot))} />
                                        </label>
                                    );
                                })}
                            </React.Fragment>
                        ))}
                    </div>
                    <p className="mk-hint">Excel ou CSV com o código e a quantidade. Você confere antes de salvar.</p>
                    <div className="mk-stack">
                        <button type="button" className="mk-go" onClick={mandar} disabled={rows.length === 0 || isSyncingCloud}>{isSyncingCloud ? <Loader2 size={20} className="animate-spin" /> : <CloudUpload size={21} />}Mandar para a nuvem</button>
                        <button type="button" className="mk-line mk-del" onClick={pedirZerar} disabled={rows.length === 0}><RotateCcw size={19} />Zerar a semana</button>
                    </div>
                </Sheet>
            )}

            {importReport && (
                <Sheet title="Conferir a planilha" className="mk-tall">
                    <p className="mk-hint">{importReport.label}, {importReport.fileName}</p>
                    <div className="mk-tri">
                        <div><strong>{num(importReport.totalLido)}</strong><small>códigos lidos</small></div>
                        <div><strong>{num(importReport.totalImportado)}</strong><small>entram, {rodas(importReport.quantidadeImportada)}</small></div>
                        <div className={importReport.missingItems.length ? 'mk-amb' : ''}><strong>{num(importReport.missingItems.length)}</strong><small>sem roda, {num(importReport.quantidadeNaoImportada)} un.</small></div>
                    </div>
                    {importReport.missingItems.length === 0 ? <p className="mk-cer" style={{ margin: '0 4px 12px' }}><Check size={18} strokeWidth={3} />Todos os códigos estão na tabela</p> : (
                        <ul className="mk-li">
                            {importReport.missingItems.map(item => {
                                const s = sugestoes[item.codigo];
                                return (
                                    <li key={item.codigo} className="mk-rev">
                                        <div><div className="mk-rd"><b>{item.descricao === '-' ? 'Sem descrição' : item.descricao}</b><span className="mk-cod">{item.codigo}</span></div><strong className="mk-qtd">{num(item.quantidade)}</strong></div>
                                        {s?.unica && (
                                            <button type="button" className="mk-lig" disabled={isLinkingCode} onClick={() => linkMissingItemToExistingCode(item, s.unica!.codigo)}>
                                                <Thumb descricao={s.unica.descricao} codigo={s.unica.codigo} /><div className="mk-rd"><small>Parece esta. Toque para vincular</small><b>{s.unica.descricao}</b></div><Check size={20} strokeWidth={3} />
                                            </button>
                                        )}
                                        <div className="mk-two" style={{ margin: '8px 0 0' }}>
                                            <button type="button" className="mk-line" disabled={isLinkingCode} onClick={() => { setLinkTargetItem(item); setLinkSearch(item.descricao === '-' ? '' : item.descricao); }}><Link size={18} />Vincular{s && s.n > 1 && ` (${s.n})`}</button>
                                            <button type="button" className="mk-line" onClick={() => setAddTargetItem(item)}><Plus size={19} />Adicionar</button>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                    <div className="mk-end mk-envb2">
                        <button type="button" className="mk-line" onClick={cancelPendingUpload}>Cancelar</button>
                        <button type="button" className="mk-go" onClick={confirmPendingUpload}>Salvar {num(importReport.totalImportado)} códigos</button>
                    </div>
                </Sheet>
            )}

            {linkTargetItem && (
                <Sheet title="Qual é esta roda?" className="mk-tall" onClose={() => { if (!isLinkingCode) setLinkTargetItem(null); }}>
                    <p className="mk-hint">Na planilha: {linkTargetItem.descricao === '-' ? '' : linkTargetItem.descricao}<span className="mk-cod">{linkTargetItem.codigo}</span></p>
                    <Busca value={linkSearch} onChange={setLinkSearch} dica="Código ou descrição da tabela" autoFocus />
                    {linkSearchResults.length === 0 ? <Vazio icon={SearchX} titulo="Nenhuma roda encontrada" texto="Procure só pelo modelo e pelo aro." /> : (
                        <ul className="mk-li">{linkSearchResults.map(row => (
                            <li key={row.codigo}><button type="button" className="mk-pickrow" disabled={isLinkingCode} onClick={() => linkMissingItemToExistingCode(linkTargetItem, row.codigo)}>
                                <Thumb descricao={row.descricao} codigo={row.codigo} /><span className="mk-rd"><b>{row.descricao}</b><span className="mk-cod">{row.codigo}</span></span>
                                <span className="mk-tag" style={{ margin: 0 }}>{isLinkingCode ? <Loader2 size={18} className="animate-spin" /> : 'Usar'}</span>
                            </button></li>
                        ))}</ul>
                    )}
                </Sheet>
            )}

            {addTargetItem && (
                <Sheet title="Adicionar à tabela?" onClose={() => setAddTargetItem(null)}>
                    <div className="mk-who"><Thumb descricao={addTargetItem.descricao} codigo={addTargetItem.codigo} /><div><b>{addTargetItem.descricao}</b><span className="mk-cod">{addTargetItem.codigo}</span></div><strong className="mk-qtd">{num(addTargetItem.quantidade)}</strong></div>
                    <p className="mk-hint">Entra como roda semanal, com esta quantidade, quando você salvar a planilha.</p>
                    <div className="mk-end mk-envb2">
                        <button type="button" className="mk-line" onClick={() => setAddTargetItem(null)}>Voltar</button>
                        <button type="button" className="mk-go" onClick={() => addMissingItemToFixedList(addTargetItem)}><Plus size={20} />Adicionar</button>
                    </div>
                </Sheet>
            )}

            {isExportModalOpen && (
                <Sheet title="Exportar" onClose={() => setIsExportModalOpen(false)}>
                    <h3>Tabelas</h3>
                    <ul className="mk-li mk-menu">
                        <Opcao icon={Printer} nome="Para imprimir" texto="Pedidos em branco, para preencher" onClick={() => handleExportRequest(() => exportCompleteTable(true), 'Tabela para Impressão')} />
                        <Opcao icon={Table2} nome="Completa" texto="Estoque, pendência e pedidos" onClick={() => handleExportRequest(() => exportCompleteTable(false), 'Tabela Completa')} />
                        <Opcao icon={GitCompareArrows} nome="Códigos trocados" texto="Conferir os que geraram pedido" n={crossVerificationItems.length} onClick={() => { setPendingExport(null); setIsExportModalOpen(false); setIsCrossVerificationModalOpen(true); }} />
                    </ul>
                    <h3>Pedidos por fábrica</h3>
                    <div className="mk-fab4">
                        {DEPOTS.map(d => (
                            <button key={d.key} type="button" className={corDe(d.key)} onClick={() => handleExportRequest(() => exportFactoryOrders(d.key, DEPOT_NOMES[d.key]), `Pedidos ${DEPOT_NOMES[d.key]}`)}>
                                {DEPOT_NOMES[d.key]}<small>{rodas(totals[d.key].pedido)}</small><Download size={19} />
                            </button>
                        ))}
                    </div>
                </Sheet>
            )}

            {isCrossVerificationModalOpen && (
                <Sheet title="Códigos trocados" className="mk-tall" onClose={fecharTrocados}>
                    <p className="mk-hint">{pendingExport ? `Confira antes de baixar "${pendingExport.title}". Estas rodas têm pedido e vieram com outro código na planilha.` : 'Rodas com pedido que vieram com outro código na planilha.'}</p>
                    {crossVerificationItems.length === 0 ? <Vazio icon={GitCompareArrows} titulo="Nenhum código trocado com pedido" /> : <>
                        <div className="mk-pc" style={{ marginBottom: 10 }}>
                            <p className="mk-hint" style={{ margin: '0 0 8px' }}>{crossVerificationItems.length} {crossVerificationItems.length === 1 ? 'código' : 'códigos'}, {rodas(somaTrocados('totalPedidos'))} pedidas</p>
                            <div className="mk-mx mk-mx4">{DEPOTS.map(d => <b key={d.key} className={corDe(d.key)}>{DEPOT_NOMES[d.key]}</b>)}
                                {(['pedidoPR', 'pedidoSC', 'pedidoCM', 'pedidoRS'] as const).map(k => <strong key={k}>{num(somaTrocados(k))}</strong>)}</div>
                        </div>
                        <ul className="mk-li">
                            {crossVerificationItems.map(item => (
                                <li key={item.importedCode} className="mk-rev">
                                    <div><div className="mk-rd"><span className="mk-de"><span className="mk-cod">{item.importedCode}</span><Link size={15} /><span className="mk-cod">{item.fixedCode}</span></span><b>{item.description}</b></div><strong className="mk-qtd">{num(item.totalPedidos)}</strong></div>
                                    <p className="mk-pf">{([['pr', item.pedidoPR], ['sc', item.pedidoSC], ['cm', item.pedidoCM], ['rs', item.pedidoRS]] as [DepotKey, number][]).filter(x => x[1] > 0).map(([k, v]) => <b key={k} className={corDe(k)}>{DEPOT_NOMES[k]} {num(v)}</b>)}</p>
                                </li>
                            ))}
                        </ul>
                    </>}
                    <div className="mk-end mk-envb2">
                        <button type="button" className={pendingExport ? 'mk-line' : 'mk-go'} onClick={exportCrossVerificationExcel} disabled={crossVerificationItems.length === 0}><Download size={19} />{pendingExport ? 'Só esta lista' : 'Baixar esta lista'}</button>
                        {pendingExport && <button type="button" className="mk-go" onClick={() => { const baixar = pendingExport.action; fecharTrocados(); baixar(); }}><Download size={20} />Baixar</button>}
                    </div>
                </Sheet>
            )}

            {isSettingsModalOpen && (
                <Sheet title="Configurar" className="mk-tall mk-largo" onClose={() => setIsSettingsModalOpen(false)}>
                    <Abas nome="O que configurar" value={activeSettingsTab} onChange={setActiveSettingsTab} itens={[{ id: 'vinculos', nome: 'Vínculos' }, { id: 'regras', nome: 'Regras' }, { id: 'tags', nome: 'Etiquetas' }, { id: 'custo', nome: 'Custos' }]} />

                    {activeSettingsTab === 'vinculos' && (Object.keys(codeMappings).length === 0
                        ? <Vazio icon={Link2Off} titulo="Nenhum código vinculado" texto="Quando você vincular um código ao conferir uma planilha, ele aparece aqui." />
                        : <>
                            <p className="mk-hint">Códigos das planilhas que o app já liga sozinho a uma roda. Para trocar, exclua e vincule de novo na próxima planilha.</p>
                            <LinkedItemsTable data={linkedItemsData} onDelete={items => void (items.length === 1 ? deleteCodeMapping(items[0].code, items[0].fixedCode || '') : deleteCodeMappingsBatch(items))} />
                            <button type="button" className="mk-line mk-del mk-mais" onClick={() => pedir('Excluir todos os vínculos?', 'O app deixa de reconhecer os códigos diferentes nas próximas planilhas. Não dá para desfazer.', 'Excluir todos', () => void handleClearAllCodeMappings())}><Trash2 size={19} />Excluir todos os vínculos</button>
                        </>)}

                    {activeSettingsTab === 'regras' && <>
                        <p className="mk-hint">Trocas feitas nos códigos sempre que uma planilha entra.</p>
                        <div className="mk-stack">
                            {replacementRules.map(rule => (
                                <Interruptor key={rule.id} on={rule.active} onChange={() => toggleRuleActive(rule.id)} nome={rule.description}
                                    texto={[
                                        rule.type === 'prefix_swap' ? `Começo ${rule.oldPrefix} vira ${rule.newPrefix}` : rule.type === 'suffix_replace' ? `Fim ${rule.oldSuffix} vira ${rule.newSuffix}` : rule.type === 'remove_char' ? `Tira a letra ${rule.charToRemove}` : 'Tira o *',
                                        rule.targetPrefixes.length ? `Vale para ${rule.targetPrefixes.join(', ')}` : 'Vale para todos os códigos',
                                    ].join('. ')} />
                            ))}
                        </div>
                    </>}

                    {activeSettingsTab === 'tags' && <Etiquetas tags={globalTags} nova={newTagName} onNova={setNewTagName} onAdd={() => void handleAddTag()} onDelete={tag => void handleDeleteTag(tag)} />}

                    {activeSettingsTab === 'custo' && <>
                        <p className="mk-hint">O custo fica guardado mesmo depois de zerar a semana.</p>
                        <button type="button" className="mk-line" style={{ marginBottom: 10 }} onClick={() => costFileInputRef.current?.click()}><Upload size={19} />Importar planilha de custos</button>
                        {Object.keys(itemCosts).length === 0 ? <Vazio icon={Tag} titulo="Nenhum custo ainda" texto="Importe a planilha ou coloque o custo ao editar uma roda." /> : <>
                            <Busca value={itemCostsSearchQuery} onChange={setItemCostsSearchQuery} dica="Código ou descrição" />
                            <ListaCustos itens={custos} onSalvar={handleUpdateCost} onApagar={codigo => pedir('Apagar este custo?', codigo, 'Apagar custo', () => void handleDeleteCost(codigo))} />
                        </>}
                    </>}
                </Sheet>
            )}

            {editingCode && (
                <Sheet title={editingCode === 'new' ? 'Adicionar roda' : 'Editar roda'} className="mk-tall" onClose={() => setEditingCode(null)}>
                    <div className="mk-who">
                        <Thumb descricao={draft.descricao} codigo={draft.codigo} />
                        <div><b>{draft.descricao || 'Roda nova'}</b><span className="mk-cod">{draft.codigo}</span></div>
                        <button type="button" className="mk-ic" onClick={() => openPhotoSelection(draft)}><Camera size={20} />Foto</button>
                    </div>
                    <Campo nome="Código" value={draft.codigo} disabled={editingCode !== 'new'} onChange={codigo => setDraft(c => ({ ...c, codigo }))} />
                    <Campo nome="Descrição" value={draft.descricao} onChange={descricao => setDraft(c => ({ ...c, descricao }))} />
                    <div className={editingCode === 'new' ? '' : 'mk-par'}>
                        <Campo nome="Custo (R$)" type="number" min="0" step="0.01" inputMode="decimal" value={draft.custo || ''} onChange={v => setDraft(c => ({ ...c, custo: parseNumber(v) }))} />
                        {editingCode !== 'new' && <Campo nome="Posição na tabela" type="number" inputMode="numeric" min={1} max={rows.length} value={posicao} onChange={setPosicao} />}
                    </div>
                    <h3>Fica na tabela</h3>
                    <Abas nome="Fica na tabela" value={draft.fixa === false ? 'semana' : 'sempre'} onChange={v => setDraft(c => ({ ...c, fixa: v === 'sempre' }))} itens={[{ id: 'semana', nome: 'Só esta semana' }, { id: 'sempre', nome: 'Sempre' }]} />
                    <p className="mk-hint">{draft.fixa === false ? 'Sai da tabela quando a semana for zerada.' : 'Continua na tabela até você apagar.'}</p>
                    {editingCode !== 'new' && globalTags.length > 0 && <>
                        <h3>Etiquetas</h3>
                        <Marcas nome="Etiquetas" itens={[...new Set([...globalTags, ...(itemTags[editingCode] || [])])].map(tag => ({ id: tag, nome: tag, on: (itemTags[editingCode] || []).includes(tag) }))} onToggle={tag => void trocarEtiqueta(editingCode, tag)} />
                    </>}
                    {(sketches[draft.codigo] || audios[draft.codigo]) && editingCode !== 'new' && (
                        <div className="mk-two" style={{ marginTop: 12 }}>
                            {sketches[draft.codigo] && <button type="button" className="mk-line" onClick={() => verBilhete(draft)}><StickyNote size={19} />Ver bilhete</button>}
                            {audios[draft.codigo] && <button type="button" className="mk-line" onClick={() => ouvirAudio(draft)}><Volume2 size={19} />Ouvir áudio</button>}
                        </div>
                    )}
                    <div className="mk-end mk-envb2">
                        <button type="button" className="mk-line" onClick={() => setEditingCode(null)}>Cancelar</button>
                        <button type="button" className="mk-go" onClick={saveDraft}><Check size={20} />Salvar roda</button>
                    </div>
                </Sheet>
            )}

            {photoTarget && (
                <WheelPhotosModal target={photoTarget} items={rows} onClose={() => setPhotoTarget(null)}
                    onSaved={() => { setRows(current => [...current]); setDraft(current => ({ ...current })); }} />
            )}
            <SketchModal isOpen={sketchModalOpen} onClose={() => { setSketchModalOpen(false); setActiveSketchItem(null); }} title={activeSketchItem?.title || ''} initialData={activeSketchItem ? sketches[activeSketchItem.codigo] : null} readOnly />
            <AudioPlayerModal isOpen={audioPlayerOpen} onClose={() => { setAudioPlayerOpen(false); setActiveAudioItem(null); }} title={activeAudioItem?.title || ''} audioUrl={activeAudioItem ? audios[activeAudioItem.codigo] : null} readOnly />
            <ConfirmDialog config={confirmar} onClose={() => setConfirmar(null)} />
        </TelaAdmin>
    );
};

type Custo = { codigo: string; custo: number; desc: string };
const LISTA_CUSTOS = 40;
const ListaCustos: React.FC<{ itens: Custo[]; onSalvar: (codigo: string, valor: string) => void; onApagar: (codigo: string) => void }> = ({ itens, onSalvar, onApagar }) => {
    const [limite, setLimite] = useState(LISTA_CUSTOS);
    const texto = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (!itens.length) return <Vazio icon={SearchX} titulo="Nenhum custo encontrado" />;
    return (
        <>
            <ul className="mk-li">
                {itens.slice(0, limite).map(({ codigo, custo, desc }) => (
                    <li key={codigo} className="mk-custo">
                        <Thumb descricao={desc} codigo={codigo} />
                        <div className="mk-rd"><b>{desc || 'Fora da tabela'}</b><span className="mk-cod">{codigo}</span></div>
                        <label className="mk-in"><input key={custo} aria-label={`Custo de ${codigo}`} inputMode="decimal" defaultValue={texto(custo)} onFocus={e => e.target.select()}
                            onBlur={e => { if (e.target.value !== texto(custo)) onSalvar(codigo, e.target.value); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
                        <button type="button" className="mk-more" aria-label={`Apagar o custo de ${codigo}`} onClick={() => onApagar(codigo)}><Trash2 size={20} /></button>
                    </li>
                ))}
            </ul>
            {itens.length > limite && <button type="button" className="mk-line mk-mais" onClick={() => setLimite(l => l + LISTA_CUSTOS)}>Mostrar mais ({itens.length - limite})</button>}
        </>
    );
};
