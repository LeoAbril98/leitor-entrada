import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
    AlertTriangle, Check, ChevronLeft, ChevronRight, Download, FileText, Home, Loader2, MapPin, Package, Pencil,
    Printer, Save, Search, Tag, Trash2, Truck, User, UserPlus, Users
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { jsPDF } from 'jspdf';
import domtoimage from 'dom-to-image';

import { getInventory } from '../lib/supabase';
import { getWheelPhotoUrl, getModelAndFinish, NO_PHOTO_IMAGE } from '../utils/photoUtils';
import { 
    extractModel, 
    extractAro, 
    extractTala, 
    extractMedida, 
    extractFuracao, 
    extractET,
    matchesSearchTerms,
} from '../utils/wheelVariations';
import { BarcodeDisplay } from '../utils/barcodeUtils';
import { StockItem } from '../types';
import { cn } from '../utils';
import { AppShell, ShellMode } from './ui/AppShell';
import { Avisos, Sheet, Thumb } from './ui/parts';
import { Abas, BotaoTopo, Busca, Campo, Contador, Filtros, Interruptor, Marcas, Topo, Vazio } from './ui/campos';

interface LabelsModuleProps {
    onBackToMenu: () => void;
    onNavigate: (mode: ShellMode) => void;
}

type LabelType = 'wheel' | 'volume' | 'location' | 'custom';
type LabelSize = '100x50' | '100x80' | '80x40';
export type PrintFormatMode = 'normal' | 'thermal';
export type PreviewViewMode = 'sheet' | 'single';

export interface ShippingCustomer {
    id: string;
    name: string;
    phone?: string;
    doc?: string; // CPF ou CNPJ
    cep: string;
    street: string;
    number: string;
    complement?: string;
    neighborhood: string;
    city: string;
    state: string;
    carrier?: string;
    notes?: string;
}

export const CUSTOMERS_STORAGE_KEY = 'mkr_shipping_customers';

export const DEFAULT_CUSTOMERS: ShippingCustomer[] = [
    {
        id: 'cust-1',
        name: 'AUTO PEÇAS CURITIBA LTDA',
        phone: '(41) 99876-5432',
        doc: '12.345.678/0001-90',
        cep: '80010-000',
        street: 'Rua XV de Novembro',
        number: '1200',
        complement: 'Galpão 2',
        neighborhood: 'Centro',
        city: 'Curitiba',
        state: 'PR',
        carrier: 'Rodonaves',
        notes: 'Horário comercial'
    },
    {
        id: 'cust-2',
        name: 'MKR SÃO PAULO DISTRIBUIDORA',
        phone: '(11) 98765-4321',
        doc: '98.765.432/0001-10',
        cep: '01001-000',
        street: 'Praça da Sé',
        number: '100',
        complement: 'Bloco A',
        neighborhood: 'Sé',
        city: 'São Paulo',
        state: 'SP',
        carrier: 'Braspress',
        notes: 'Entregar na doca dos fundos'
    }
];

export interface LabelData {
    id: string;
    type: LabelType;
    title: string;
    subtitle?: string;
    code: string;
    details?: string;
    model?: string;
    finish?: string;
    aro?: string;
    tala?: string;
    furacao?: string;
    et?: string;
    photoUrl?: string;
    volumeCurrent?: number;
    volumeTotal?: number;
    client?: string;
    destination?: string;
    carrier?: string;
    copies: number;
    date: string;
    hasDefect?: boolean;
    defectReason?: string;
    // Dados de Envio / Volume (Endereço Completo)
    phone?: string;
    cep?: string;
    street?: string;
    number?: string;
    complement?: string;
    neighborhood?: string;
    city?: string;
    state?: string;
}

const COMMON_DEFECTS = [
    'Arranhão na Face',
    'Defeito de Pintura',
    'Borda Amassada',
    'Roda Empenada',
    'Porosidade / Bolha',
    'Usinagem Incorreta',
    'Furação Incorreta',
    'Desbalanceada'
];

const formatDefectText = (reason?: string): string => {
    const clean = (reason || 'REPROVADA QC').trim().toUpperCase();
    if (clean.startsWith('DEFEITO')) return clean;
    return `DEFEITO: ${clean}`;
};

interface A4CardProps {
    label: LabelData;
    index: number;
    showLogo: boolean;
    showDate: boolean;
    showPhoto: boolean;
    showBarcode: boolean;
    className?: string;
}

const A4CardComponent: React.FC<A4CardProps> = ({
    label,
    index,
    showLogo,
    showDate,
    showPhoto,
    showBarcode,
    className = ""
}) => {
    return (
        <div 
            className={`a4-print-card p-3 rounded-xl border-2 border-dashed relative flex flex-col justify-between transition-all select-none text-slate-900 bg-white ${
                label.hasDefect
                    ? 'border-rose-400 bg-rose-50/20'
                    : 'border-slate-300 bg-white'
            } ${className}`}
            style={{ minHeight: '195px', boxSizing: 'border-box' }}
        >
            {/* Faixa de defeito se houver */}
            {label.hasDefect && (
                <div 
                    className="w-full bg-black text-white px-2 py-1 rounded-md mb-2 flex items-center justify-center gap-1.5 shadow-sm"
                    style={{ minHeight: '22px' }}
                >
                    <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
                    <span 
                        className={`font-black uppercase tracking-wide text-center leading-tight whitespace-nowrap shrink-0 ${
                            formatDefectText(label.defectReason).length > 28 ? 'text-[7px]' : 'text-[8px] sm:text-[8.5px]'
                        }`}
                    >
                        {formatDefectText(label.defectReason)}
                    </span>
                </div>
            )}

            {/* Header da Etiqueta */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-1 mb-1.5">
                <div className="flex items-center gap-1.5">
                    <span className="font-black text-[11px] tracking-tight text-slate-900 whitespace-nowrap shrink-0">
                        {showLogo ? "MKR RODAS" : label.title}
                    </span>
                    {label.type === 'volume' && (
                        <span className="text-[7.5px] font-black uppercase px-1.5 py-0.5 rounded bg-slate-900 text-white whitespace-nowrap">
                            EXPEDIÇÃO
                        </span>
                    )}
                </div>
                {showDate && (
                    <span className="text-[8.5px] font-mono font-bold text-slate-500 whitespace-nowrap shrink-0">
                        {label.date}
                    </span>
                )}
            </div>

            {/* Se for etiqueta de Volume: Layout Logístico Completo */}
            {label.type === 'volume' ? (
                <div className="flex-1 flex flex-col justify-between my-0.5 min-h-0">
                    {/* Destaque do Volume */}
                    <div className="flex items-center justify-between bg-slate-900 text-white px-2 py-1 rounded-md mb-1 shadow-sm">
                        <span className="text-[8px] font-black uppercase tracking-wider text-slate-300">VOLUME DE ENVIO</span>
                        <div className="flex items-center gap-1">
                            <span className="text-[9px] font-bold text-slate-400">VOL:</span>
                            <span className="text-sm font-black text-amber-300">
                                {label.volumeCurrent} / {label.volumeTotal}
                            </span>
                        </div>
                    </div>

                    {/* Destinatário */}
                    <div className="mb-1">
                        <span className="text-[7.5px] font-black uppercase text-slate-400 block tracking-wider">DESTINATÁRIO:</span>
                        <div className="font-black text-[11.5px] leading-tight text-slate-900 truncate">
                            {label.client}
                        </div>
                        {label.phone && (
                            <div className="text-[8px] font-bold text-slate-600">
                                Tel: {label.phone}
                            </div>
                        )}
                    </div>

                    {/* Endereço Completo */}
                    <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-200 text-[8.5px] leading-tight text-slate-800 mb-1">
                        <div className="font-bold text-slate-900 truncate">
                            {label.street ? `${label.street}${label.number ? ', nº ' + label.number : ''}${label.complement ? ' (' + label.complement + ')' : ''}` : 'Endereço não informado'}
                        </div>
                        <div className="text-slate-600 truncate">
                            {label.neighborhood ? `${label.neighborhood} • ` : ''}CEP: {label.cep || '---'}
                        </div>
                        <div className="font-black text-slate-900 uppercase text-[9.5px] mt-0.5 truncate">
                            {label.city || label.destination || 'CIDADE'}{label.state ? ` - ${label.state}` : ''}
                        </div>
                    </div>

                    {/* Rodapé: Pedido / Transportadora / Observações */}
                    <div className="flex items-center justify-between text-[7.5px] font-bold text-slate-600 border-t border-slate-200 pt-1">
                        <span className="truncate max-w-[50%]">
                            {label.code && !label.code.startsWith('VOL-') ? label.code : (label.details ? `CONTEÚDO: ${label.details}` : 'CARGA REGISTRADA')}
                        </span>
                        {label.carrier && (
                            <span className="uppercase text-slate-800 truncate max-w-[48%] font-black">
                                TRANS: {label.carrier}
                            </span>
                        )}
                    </div>
                </div>
            ) : (
                /* Corpo da Etiqueta Padrão de Roda / Local / Custom */
                <div className="flex gap-2.5 items-center my-1 flex-1">
                    {label.type === 'wheel' && showPhoto && label.photoUrl && (
                        <div className="w-13 h-13 rounded-lg bg-slate-50 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                            <img 
                                src={label.photoUrl} 
                                alt="Roda" 
                                crossOrigin="anonymous" 
                                className="w-full h-full object-cover" 
                                onError={(e) => (e.currentTarget.style.display = 'none')}
                            />
                        </div>
                    )}
                    <div className="flex-1 min-w-0">
                        {label.type === 'wheel' && (
                            <>
                                <div className="font-black text-[11px] leading-snug text-slate-900 line-clamp-2">
                                    {label.subtitle}
                                </div>
                                <div className="text-[9.5px] font-mono font-bold text-slate-900 whitespace-nowrap block mt-1">
                                    COD: {label.code}
                                </div>
                            </>
                        )}

                        {label.type === 'location' && (
                            <div className="text-center py-1">
                                <div className="text-[8px] uppercase text-slate-400 font-black">POSIÇÃO</div>
                                <div className="text-sm font-black text-slate-900">{label.details}</div>
                            </div>
                        )}

                        {label.type === 'custom' && (
                            <div>
                                <div className="font-black text-[10.5px] text-slate-900">{label.title}</div>
                                <div className="text-[8.5px] text-slate-500">{label.subtitle}</div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Código de barras: NÃO exibe em volume */}
            {showBarcode && label.type !== 'volume' && (
                <div className="pt-1.5 border-t border-slate-200 mt-auto flex justify-center">
                    <BarcodeDisplay value={label.code} height={24} barWidth={1.15} showText={true} />
                </div>
            )}
        </div>
    );
};

interface ThermalCardProps {
    label: LabelData;
    index: number;
    labelSize: LabelSize;
    showLogo: boolean;
    showDate: boolean;
    showPhoto: boolean;
    showBarcode: boolean;
    isPrintOrExport?: boolean;
    className?: string;
}

const ThermalCardComponent: React.FC<ThermalCardProps> = ({
    label,
    index,
    labelSize,
    showLogo,
    showDate,
    showPhoto,
    showBarcode,
    isPrintOrExport = false,
    className = ""
}) => {
    const isSquare = labelSize === '100x80';
    const isCompact = labelSize === '80x40';

    return (
        <div 
            className={`thermal-export-card bg-white text-slate-900 rounded-xl flex flex-col justify-between select-none relative overflow-hidden ${
                isPrintOrExport 
                    ? 'border-2 border-slate-400' 
                    : `border-2 shadow-xl p-3.5 sm:p-5 ${label.hasDefect ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-slate-300'} ${
                        isSquare 
                            ? 'w-full sm:w-[420px] min-h-[300px]' 
                            : isCompact 
                            ? 'w-full sm:w-[340px] min-h-[180px]' 
                            : 'w-full sm:w-[400px] min-h-[220px]'
                    }`
            } ${className}`}
            style={isPrintOrExport ? {
                width: isCompact ? '80mm' : '100mm',
                minWidth: isCompact ? '80mm' : '100mm',
                maxWidth: isCompact ? '80mm' : '100mm',
                height: isCompact ? '40mm' : isSquare ? '80mm' : '50mm',
                minHeight: isCompact ? '40mm' : isSquare ? '80mm' : '50mm',
                maxHeight: isCompact ? '40mm' : isSquare ? '80mm' : '50mm',
                boxSizing: 'border-box',
                padding: isCompact ? '2mm' : '3mm'
            } : undefined}
        >
            {/* FAIXA DESTACADA DE DEFEITO SE ATIVO */}
            {label.hasDefect && (
                <div 
                    className={`w-full bg-black text-white px-2 py-1 rounded-md mb-2 flex items-center justify-center gap-1.5 shadow-sm ${
                        !isPrintOrExport ? '-mx-4 -mt-4 sm:-mx-5 sm:-mt-5 mb-2' : ''
                    }`}
                    style={{ minHeight: '24px' }}
                >
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span 
                        className={`font-black uppercase tracking-wide text-center leading-tight whitespace-nowrap shrink-0 ${
                            formatDefectText(label.defectReason).length > 28 ? 'text-[8px]' : 'text-[9px] sm:text-[9.5px]'
                        }`}
                    >
                        {formatDefectText(label.defectReason)}
                    </span>
                </div>
            )}

            {/* Cabeçalho da Etiqueta */}
            <div className="flex items-center justify-between border-b-2 border-slate-900 pb-1 mb-1">
                {showLogo ? (
                    <div className="flex items-center gap-1.5">
                        <span className="font-black tracking-tighter text-xs sm:text-sm text-slate-900 whitespace-nowrap shrink-0">
                            MKR RODAS
                        </span>
                        <span className={`text-[8.5px] font-black uppercase px-1.5 py-0.5 rounded text-white whitespace-nowrap shrink-0 ${label.hasDefect ? 'bg-rose-700' : 'bg-slate-900'}`}>
                            {label.hasDefect ? 'BLOQUEADA' : 'EXPEDIÇÃO'}
                        </span>
                    </div>
                ) : (
                    <span className="font-black text-xs uppercase text-slate-900 whitespace-nowrap shrink-0">
                        {label.title}
                    </span>
                )}

                {showDate && (
                    <span className="text-[9px] font-mono font-bold text-slate-600 whitespace-nowrap shrink-0">
                        {label.date}
                    </span>
                )}
            </div>

            {/* Se for etiqueta de Volume: Layout Logístico Térmico Dedicado */}
            {label.type === 'volume' ? (
                <div className="flex-1 flex flex-col justify-between my-0.5 min-h-0">
                    {/* Destaque do Volume */}
                    <div className="flex items-center justify-between bg-slate-900 text-white px-2.5 py-1 rounded-md mb-1 shadow-sm">
                        <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-300">EXPEDIÇÃO MKR</span>
                        <div className="flex items-center gap-1.5">
                            <span className="text-[9px] font-bold text-slate-400">VOL:</span>
                            <span className="text-base sm:text-lg font-black text-amber-300">
                                {label.volumeCurrent} de {label.volumeTotal}
                            </span>
                        </div>
                    </div>

                    {/* Destinatário */}
                    <div className="mb-0.5">
                        <span className="text-[7.5px] font-black uppercase text-slate-500 block tracking-wider">DESTINATÁRIO:</span>
                        <h4 className="font-black text-xs sm:text-sm text-slate-900 leading-tight truncate">
                            {label.client}
                        </h4>
                        {label.phone && (
                            <span className="text-[8.5px] font-bold text-slate-600 block">
                                Tel: {label.phone}
                            </span>
                        )}
                    </div>

                    {/* Endereço Completo */}
                    <div className="bg-slate-50 p-1.5 rounded-md border border-slate-200 text-[8.5px] sm:text-[9.5px] leading-tight text-slate-800 mb-0.5">
                        <div className="font-bold text-slate-900 truncate">
                            {label.street ? `${label.street}${label.number ? ', nº ' + label.number : ''}${label.complement ? ' (' + label.complement + ')' : ''}` : 'Endereço não informado'}
                        </div>
                        <div className="text-slate-600 truncate">
                            {label.neighborhood ? `${label.neighborhood} • ` : ''}CEP: {label.cep || '---'}
                        </div>
                        <div className="font-black text-slate-900 uppercase text-[9.5px] sm:text-[10.5px] mt-0.5 truncate">
                            {label.city || label.destination || 'CIDADE'}{label.state ? ` - ${label.state}` : ''}
                        </div>
                    </div>

                    {/* Rodapé: Pedido, Transportadora e Observações */}
                    <div className="flex items-center justify-between text-[8px] font-bold text-slate-600 border-t border-slate-200 pt-1 mt-0.5">
                        <span className="truncate max-w-[50%]">
                            {label.code && !label.code.startsWith('VOL-') ? label.code : (label.details ? `CONTEÚDO: ${label.details}` : 'CARGA REGISTRADA')}
                        </span>
                        {label.carrier && (
                            <span className="uppercase text-slate-800 truncate max-w-[48%] font-black">
                                TRANS: {label.carrier}
                            </span>
                        )}
                    </div>
                </div>
            ) : (
                /* Corpo da Etiqueta Padrão de Roda / Local / Custom */
                <div className="flex-1 flex gap-2.5 items-center my-0.5 min-h-0">
                    {/* Foto da Roda */}
                    {label.type === 'wheel' && showPhoto && label.photoUrl && (
                        <div className={`${isCompact ? 'w-11 h-11' : isSquare ? 'w-16 h-16' : 'w-13 h-13'} rounded-lg overflow-hidden bg-slate-50 border border-slate-200 shrink-0`}>
                            <img 
                                src={label.photoUrl} 
                                alt="Roda" 
                                crossOrigin="anonymous" 
                                className="w-full h-full object-cover" 
                                onError={(e) => (e.currentTarget.style.display = 'none')}
                            />
                        </div>
                    )}

                    <div className="flex-1 min-w-0">
                        {label.type === 'wheel' && (
                            <>
                                <h4 className="font-black text-xs sm:text-sm text-slate-900 leading-snug line-clamp-2">
                                    {label.subtitle}
                                </h4>
                                <div className="text-[10px] font-mono font-bold text-slate-900 mt-1 whitespace-nowrap block">
                                    COD: {label.code}
                                </div>
                            </>
                        )}

                        {label.type === 'location' && (
                            <div className="text-center py-1">
                                <div className="text-[8px] font-black uppercase text-slate-500">LOCALIZAÇÃO DE ESTOQUE</div>
                                <h4 className="font-black text-lg sm:text-xl text-slate-900 tracking-tight my-0.5">
                                    {label.details}
                                </h4>
                                <p className="text-[10px] font-medium text-slate-600">{label.subtitle}</p>
                            </div>
                        )}

                        {label.type === 'custom' && (
                            <div>
                                <h4 className="font-black text-sm text-slate-900">{label.title}</h4>
                                <p className="text-[10px] text-slate-600 font-medium">{label.subtitle}</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Rodapé da Etiqueta: Código de Barras (NÃO exibe em volume) */}
            {showBarcode && label.type !== 'volume' && (
                <div className="pt-1 border-t border-slate-200 mt-1 flex flex-col items-center justify-center">
                    <BarcodeDisplay 
                        value={label.code} 
                        height={isCompact ? 22 : isSquare ? 36 : 28}
                        barWidth={isCompact ? 1.1 : 1.3}
                        showText={true}
                    />
                </div>
            )}
        </div>
    );
};

export const LabelsModule: React.FC<LabelsModuleProps> = ({ onBackToMenu, onNavigate }) => {
    const [stock, setStock] = useState<StockItem[]>([]);
    const [isLoadingStock, setIsLoadingStock] = useState(false);
    
    // Tipo de etiqueta ativo
    const [activeType, setActiveType] = useState<LabelType>('wheel');
    const [labelSize, setLabelSize] = useState<LabelSize>('100x50');
    
    // Modo de impressão: normal (A4 com várias na página) ou thermal (térmica rolo individual)
    const [printFormat, setPrintFormat] = useState<PrintFormatMode>('normal');
    const [previewView, setPreviewView] = useState<PreviewViewMode>('sheet');
    
    // Opções de layout
    const [showLogo, setShowLogo] = useState(true);
    const [showBarcode, setShowBarcode] = useState(true);
    const [showPhoto, setShowPhoto] = useState(true);
    const [showDate, setShowDate] = useState(true);

    // Formulário: Etiqueta de Roda
    const [wheelSearchQuery, setWheelSearchQuery] = useState("");
    const [selectedAroFilter, setSelectedAroFilter] = useState<string>("");
    const [selectedWheel, setSelectedWheel] = useState<StockItem | null>(null);
    const [wheelCopies, setWheelCopies] = useState<number>(4); // Padrão: 4 cópias para 1 jogo de rodas
    
    const [escolhendoRoda, setEscolhendoRoda] = useState(false);
    const [previewIndex, setPreviewIndex] = useState(0);
    const [clienteParaApagar, setClienteParaApagar] = useState<ShippingCustomer | null>(null);

    // Defeito / Avaria QC
    const [hasDefect, setHasDefect] = useState(false);
    const [defectReason, setDefectReason] = useState("");

    // Formulário: Etiqueta de Volume & Destinatário
    const [volOrderNumber, setVolOrderNumber] = useState("");
    const [volClient, setVolClient] = useState("");
    const [volPhone, setVolPhone] = useState("");
    const [volCep, setVolCep] = useState("");
    const [volStreet, setVolStreet] = useState("");
    const [volNumber, setVolNumber] = useState("");
    const [volComplement, setVolComplement] = useState("");
    const [volNeighborhood, setVolNeighborhood] = useState("");
    const [volCity, setVolCity] = useState("");
    const [volState, setVolState] = useState("");
    const [volCarrier, setVolCarrier] = useState("");
    const [volTotal, setVolTotal] = useState<number>(4);
    const [volNotes, setVolNotes] = useState("");
    const [isLoadingCep, setIsLoadingCep] = useState(false);

    // Cadastro e Gestão de Clientes
    const [customers, setCustomers] = useState<ShippingCustomer[]>(() => {
        try {
            const saved = localStorage.getItem(CUSTOMERS_STORAGE_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
        } catch (e) {
            console.error("Erro ao carregar clientes salvos:", e);
        }
        return DEFAULT_CUSTOMERS;
    });
    const [customerSearch, setCustomerSearch] = useState("");
    const [showCustomerModal, setShowCustomerModal] = useState(false);
    const [customerModalMode, setCustomerModalMode] = useState<'list' | 'create' | 'edit'>('list');
    const [editingCustomer, setEditingCustomer] = useState<ShippingCustomer | null>(null);

    // Form do Modal de Clientes
    const [custModalName, setCustModalName] = useState("");
    const [custModalDoc, setCustModalDoc] = useState("");
    const [custModalPhone, setCustModalPhone] = useState("");
    const [custModalCep, setCustModalCep] = useState("");
    const [custModalStreet, setCustModalStreet] = useState("");
    const [custModalNumber, setCustModalNumber] = useState("");
    const [custModalComplement, setCustModalComplement] = useState("");
    const [custModalNeighborhood, setCustModalNeighborhood] = useState("");
    const [custModalCity, setCustModalCity] = useState("");
    const [custModalState, setCustModalState] = useState("");
    const [custModalCarrier, setCustModalCarrier] = useState("");
    const [custModalNotes, setCustModalNotes] = useState("");
    const [isLoadingModalCep, setIsLoadingModalCep] = useState(false);

    // Formulário: Etiqueta de Localização
    const [locPosition, setLocPosition] = useState("RUA A - PRAT 01");
    const [locSection, setLocSection] = useState("Almoxarifado Central");
    const [locCopies, setLocCopies] = useState<number>(2);

    // Formulário: Etiqueta Personalizada
    const [customTitle, setCustomTitle] = useState("MKR RODAS");
    const [customSubtitle, setCustomSubtitle] = useState("Produto para Expedição");
    const [customCode, setCustomCode] = useState("MKR-12345");
    const [customCopies, setCustomCopies] = useState<number>(1);

    useEffect(() => {
        loadStockData();
    }, []);

    const loadStockData = async () => {
        setIsLoadingStock(true);
        try {
            const data = await getInventory();
            setStock(data || []);
            if (data && data.length > 0) {
                setSelectedWheel(data[0]);
            }
        } catch (error) {
            console.error("Erro ao carregar estoque para etiquetas:", error);
        } finally {
            setIsLoadingStock(false);
        }
    };

    const saveCustomersToStorage = (updatedList: ShippingCustomer[]) => {
        setCustomers(updatedList);
        try {
            localStorage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(updatedList));
        } catch (e) {
            console.error("Erro ao salvar clientes:", e);
        }
    };

    // Consulta de CEP via API pública ViaCEP
    const handleSearchCep = async (cepOverride?: string) => {
        const targetCep = (cepOverride || volCep).replace(/\D/g, '');
        if (targetCep.length !== 8) {
            toast.error("Informe um CEP com 8 dígitos.");
            return;
        }

        setIsLoadingCep(true);
        const toastId = toast.loading("Buscando o CEP");
        try {
            const res = await fetch(`https://viacep.com.br/ws/${targetCep}/json/`);
            if (!res.ok) throw new Error("Erro de conexão com ViaCEP");
            const data = await res.json();
            if (data.erro) {
                toast.error("CEP não localizado. Preencha manualmente.", { id: toastId });
                return;
            }

            setVolStreet(data.logradouro || "");
            setVolNeighborhood(data.bairro || "");
            setVolCity(data.localidade || "");
            setVolState(data.uf || "");
            setVolCep(`${targetCep.slice(0, 5)}-${targetCep.slice(5)}`);
            toast.success(`Endereço localizado: ${data.localidade}/${data.uf}`, { id: toastId });
        } catch (err) {
            console.error("Erro ao buscar CEP:", err);
            toast.error("Falha ao buscar CEP. Preencha os campos manualmente.", { id: toastId });
        } finally {
            setIsLoadingCep(false);
        }
    };

    // Consulta de CEP para o Modal de Clientes
    const handleSearchModalCep = async () => {
        const targetCep = custModalCep.replace(/\D/g, '');
        if (targetCep.length !== 8) {
            toast.error("Informe um CEP com 8 dígitos.");
            return;
        }

        setIsLoadingModalCep(true);
        const toastId = toast.loading("Buscando o CEP");
        try {
            const res = await fetch(`https://viacep.com.br/ws/${targetCep}/json/`);
            if (!res.ok) throw new Error("Erro de conexão");
            const data = await res.json();
            if (data.erro) {
                toast.error("CEP não localizado.", { id: toastId });
                return;
            }

            setCustModalStreet(data.logradouro || "");
            setCustModalNeighborhood(data.bairro || "");
            setCustModalCity(data.localidade || "");
            setCustModalState(data.uf || "");
            setCustModalCep(`${targetCep.slice(0, 5)}-${targetCep.slice(5)}`);
            toast.success(`Endereço: ${data.localidade}/${data.uf}`, { id: toastId });
        } catch (err) {
            console.error("Erro ao buscar CEP:", err);
            toast.error("Falha ao consultar CEP.", { id: toastId });
        } finally {
            setIsLoadingModalCep(false);
        }
    };

    // Selecionar cliente para preencher a etiqueta de envio
    const handleSelectCustomer = (cust: ShippingCustomer) => {
        setVolClient(cust.name);
        setVolPhone(cust.phone || "");
        setVolCep(cust.cep || "");
        setVolStreet(cust.street || "");
        setVolNumber(cust.number || "");
        setVolComplement(cust.complement || "");
        setVolNeighborhood(cust.neighborhood || "");
        setVolCity(cust.city || "");
        setVolState(cust.state || "");
        if (cust.carrier) setVolCarrier(cust.carrier);
        if (cust.notes) setVolNotes(cust.notes);
        
        setCustomerSearch("");
        setShowCustomerModal(false);
        toast.success(`Cliente "${cust.name}" na etiqueta`);
    };

    // Salvar os dados digitados na tela de volume diretamente como cliente
    const handleSaveCurrentAsCustomer = () => {
        if (!volClient.trim()) {
            toast.error("Preencha o nome do cliente antes de salvar.");
            return;
        }

        const existingIndex = customers.findIndex(
            c => c.name.trim().toLowerCase() === volClient.trim().toLowerCase()
        );

        const newCustomer: ShippingCustomer = {
            id: existingIndex >= 0 ? customers[existingIndex].id : `cust-${Date.now()}`,
            name: volClient.trim(),
            phone: volPhone.trim(),
            cep: volCep.trim(),
            street: volStreet.trim(),
            number: volNumber.trim(),
            complement: volComplement.trim(),
            neighborhood: volNeighborhood.trim(),
            city: volCity.trim(),
            state: volState.trim(),
            carrier: volCarrier.trim(),
            notes: volNotes.trim()
        };

        let updatedList: ShippingCustomer[];
        if (existingIndex >= 0) {
            updatedList = [...customers];
            updatedList[existingIndex] = newCustomer;
            toast.success(`Cadastro de "${volClient}" atualizado!`);
        } else {
            updatedList = [newCustomer, ...customers];
            toast.success(`Cliente "${volClient}" salvo`);
        }

        saveCustomersToStorage(updatedList);
    };

    // Salvar do Modal (Novo ou Edição)
    const handleSaveModalCustomer = () => {
        if (!custModalName.trim()) {
            toast.error("O nome do cliente é obrigatório.");
            return;
        }

        const newCustomer: ShippingCustomer = {
            id: editingCustomer ? editingCustomer.id : `cust-${Date.now()}`,
            name: custModalName.trim(),
            doc: custModalDoc.trim(),
            phone: custModalPhone.trim(),
            cep: custModalCep.trim(),
            street: custModalStreet.trim(),
            number: custModalNumber.trim(),
            complement: custModalComplement.trim(),
            neighborhood: custModalNeighborhood.trim(),
            city: custModalCity.trim(),
            state: custModalState.trim(),
            carrier: custModalCarrier.trim(),
            notes: custModalNotes.trim()
        };

        let updatedList: ShippingCustomer[];
        if (editingCustomer) {
            updatedList = customers.map(c => c.id === editingCustomer.id ? newCustomer : c);
            toast.success("Cliente atualizado");
        } else {
            updatedList = [newCustomer, ...customers];
            toast.success("Cliente salvo");
        }

        saveCustomersToStorage(updatedList);
        setCustomerModalMode('list');
        setEditingCustomer(null);
    };

    const handleOpenEditCustomer = (cust: ShippingCustomer) => {
        setEditingCustomer(cust);
        setCustModalName(cust.name || "");
        setCustModalDoc(cust.doc || "");
        setCustModalPhone(cust.phone || "");
        setCustModalCep(cust.cep || "");
        setCustModalStreet(cust.street || "");
        setCustModalNumber(cust.number || "");
        setCustModalComplement(cust.complement || "");
        setCustModalNeighborhood(cust.neighborhood || "");
        setCustModalCity(cust.city || "");
        setCustModalState(cust.state || "");
        setCustModalCarrier(cust.carrier || "");
        setCustModalNotes(cust.notes || "");
        setCustomerModalMode('edit');
    };

    const handleOpenCreateCustomer = () => {
        setEditingCustomer(null);
        setCustModalName("");
        setCustModalDoc("");
        setCustModalPhone("");
        setCustModalCep("");
        setCustModalStreet("");
        setCustModalNumber("");
        setCustModalComplement("");
        setCustModalNeighborhood("");
        setCustModalCity("");
        setCustModalState("");
        setCustModalCarrier("");
        setCustModalNotes("");
        setCustomerModalMode('create');
    };

    const handleDeleteCustomer = (id: string) => {
        saveCustomersToStorage(customers.filter(c => c.id !== id));
        setClienteParaApagar(null);
        toast.success("Cliente apagado");
    };

    // Filtro de clientes para autocomplete e busca
    const filteredCustomers = useMemo(() => {
        const query = customerSearch.trim().toLowerCase();
        if (!query) return customers;
        return customers.filter(c => 
            c.name.toLowerCase().includes(query) ||
            c.city.toLowerCase().includes(query) ||
            (c.doc && c.doc.includes(query)) ||
            (c.phone && c.phone.includes(query))
        );
    }, [customers, customerSearch]);

    // Aros disponíveis no estoque para filtro rápido
    const availableAros = useMemo(() => {
        const set = new Set<string>();
        stock.forEach(item => {
            const aro = extractAro(item.descricao).replace('"', '');
            if (aro) set.add(aro);
        });
        return Array.from(set).sort((a, b) => Number(a) - Number(b));
    }, [stock]);

    // Filtro inteligente de rodas do catálogo (Multi-token: busca "15 4x100", "c10 bd", etc.)
    const filteredWheels = useMemo(() => {
        let list = stock;

        // Filtro por Aro rápido se selecionado
        if (selectedAroFilter) {
            list = list.filter(item => {
                const aro = extractAro(item.descricao).replace('"', '');
                return aro === selectedAroFilter;
            });
        }

        if (!wheelSearchQuery.trim()) return list.slice(0, 20);

        // Divide a busca em múltiplos termos: ex: "15 4X100" -> ["15", "4X100"]
        const tokens = wheelSearchQuery
            .toLowerCase()
            .trim()
            .split(/\s+/)
            .filter(Boolean);

        return list.filter(item => {
            const desc = item.descricao.toLowerCase();
            const code = item.codigo.toLowerCase();
            const model = extractModel(item.descricao, item.codigo).toLowerCase();
            const aro = extractAro(item.descricao).replace('"', '').toLowerCase();
            const tala = extractTala(item.descricao).toLowerCase();
            const medida = extractMedida(item.descricao).toLowerCase();
            const furacao = extractFuracao(item.descricao).toLowerCase();
            const { finishAbbr } = getModelAndFinish(item.descricao);
            const finish = (finishAbbr || '').toLowerCase();

            // Normalização de furação e aro para garantir correspondência com barras, traços ou X
            const furacaoNorm = furacao.replace(/[\/\-]/g, 'x');
            const descNorm = desc.replace(/[\/\-]/g, 'x');

            const searchable = `${code} ${desc} ${descNorm} ${model} aro ${aro} ${aro} ${tala} ${medida} ${furacao} ${furacaoNorm} ${finish}`;

            // Cada token digitado pelo usuário deve estar presente na representação da roda
            return matchesSearchTerms(tokens, item.descricao, token => {
                const cleanToken = token.replace(/[\/\-]/g, 'x');
                return searchable.includes(token) || searchable.includes(cleanToken);
            });
        }).slice(0, 30);
    }, [stock, wheelSearchQuery, selectedAroFilter]);

    // Extrair detalhes completos da roda selecionada
    const currentWheelDetails = useMemo(() => {
        if (!selectedWheel) return null;
        const { modelCode, finishAbbr } = getModelAndFinish(selectedWheel.descricao);
        const photoUrl = getWheelPhotoUrl(selectedWheel.descricao, selectedWheel.codigo);
        
        const aro = extractAro(selectedWheel.descricao).replace('"', '');
        const tala = extractTala(selectedWheel.descricao);
        const medida = extractMedida(selectedWheel.descricao);
        const furacao = extractFuracao(selectedWheel.descricao);
        const et = extractET(selectedWheel.descricao);

        return {
            codigo: selectedWheel.codigo,
            descricao: selectedWheel.descricao,
            model: modelCode,
            finish: finishAbbr,
            aro,
            tala,
            medida,
            furacao,
            et,
            photoUrl,
            quantidade: selectedWheel.quantidade || 0
        };
    }, [selectedWheel]);

    // Gerar lista de etiquetas ativas para pré-visualização e impressão
    const activeLabels = useMemo<LabelData[]>(() => {
        const currentDate = new Date().toLocaleDateString('pt-BR');

        if (activeType === 'wheel') {
            if (!currentWheelDetails) return [];
            const labels: LabelData[] = [];
            for (let i = 1; i <= wheelCopies; i++) {
                labels.push({
                    id: `wheel-${currentWheelDetails.codigo}-${i}`,
                    type: 'wheel',
                    title: `RODA ${currentWheelDetails.model || ''}`,
                    subtitle: currentWheelDetails.descricao,
                    code: currentWheelDetails.codigo,
                    model: currentWheelDetails.model,
                    finish: currentWheelDetails.finish,
                    aro: currentWheelDetails.aro,
                    tala: currentWheelDetails.tala,
                    furacao: currentWheelDetails.furacao,
                    et: currentWheelDetails.et,
                    photoUrl: currentWheelDetails.photoUrl,
                    copies: wheelCopies,
                    date: currentDate,
                    hasDefect: hasDefect,
                    defectReason: hasDefect ? (defectReason.trim() || 'PEÇA AVARIADA / REPROVADA QC') : undefined
                });
            }
            return labels;
        }

        if (activeType === 'volume') {
            const labels: LabelData[] = [];
            const total = Math.max(1, volTotal);
            for (let i = 1; i <= total; i++) {
                labels.push({
                    id: `vol-${volOrderNumber || 'PED'}-${i}`,
                    type: 'volume',
                    title: `EXPEDIÇÃO MKR RODAS`,
                    subtitle: volClient || 'CLIENTE GERAL',
                    code: volOrderNumber ? `PED-${volOrderNumber}-${i}` : `VOL-${i}/${total}`,
                    client: volClient || 'CLIENTE NÃO INFORMADO',
                    destination: volCity ? `${volCity}${volState ? ' - ' + volState : ''}` : '',
                    carrier: volCarrier || 'RETIRADA',
                    details: volNotes,
                    volumeCurrent: i,
                    volumeTotal: total,
                    copies: 1,
                    date: currentDate,
                    phone: volPhone,
                    cep: volCep,
                    street: volStreet,
                    number: volNumber,
                    complement: volComplement,
                    neighborhood: volNeighborhood,
                    city: volCity,
                    state: volState
                });
            }
            return labels;
        }

        if (activeType === 'location') {
            const labels: LabelData[] = [];
            for (let i = 1; i <= locCopies; i++) {
                labels.push({
                    id: `loc-${locPosition}-${i}`,
                    type: 'location',
                    title: 'ENDEREÇO DE ESTOQUE',
                    subtitle: locSection,
                    code: locPosition.toUpperCase().replace(/\s+/g, '-'),
                    details: locPosition,
                    copies: locCopies,
                    date: currentDate
                });
            }
            return labels;
        }

        // Custom
        const labels: LabelData[] = [];
        for (let i = 1; i <= customCopies; i++) {
            labels.push({
                id: `custom-${i}`,
                type: 'custom',
                title: customTitle,
                subtitle: customSubtitle,
                code: customCode,
                copies: customCopies,
                date: currentDate
            });
        }
        return labels;
    }, [
        activeType, 
        currentWheelDetails, 
        wheelCopies, 
        hasDefect, 
        defectReason,
        volOrderNumber, 
        volClient, 
        volPhone,
        volCep,
        volStreet,
        volNumber,
        volComplement,
        volNeighborhood,
        volCity, 
        volState,
        volCarrier, 
        volTotal, 
        volNotes,
        locPosition,
        locSection,
        locCopies,
        customTitle,
        customSubtitle,
        customCode,
        customCopies
    ]);

    // Imprimir via Janela do Navegador (suporta Normal A4 com várias na página e Térmica Rolo)
    const handlePrint = (overrideFormat?: PrintFormatMode) => {
        if (activeLabels.length === 0) {
            toast.error("Nenhuma etiqueta para imprimir.");
            return;
        }
        if (overrideFormat && overrideFormat !== printFormat) {
            setPrintFormat(overrideFormat);
        }
        setTimeout(() => {
            window.print();
        }, 60);
    };

    // Agrupamento de etiquetas em folhas A4 (máximo 8 etiquetas por folha: 2 colunas x 4 linhas)
    const a4Pages = useMemo(() => {
        const pages: LabelData[][] = [];
        const pageSize = 8;
        for (let i = 0; i < activeLabels.length; i += pageSize) {
            pages.push(activeLabels.slice(i, i + pageSize));
        }
        return pages.length > 0 ? pages : [[]];
    }, [activeLabels]);

    // Exportar em PDF idêntico à pré-visualização (Folha A4 completa ou Etiquetas Térmicas individuais)
    const handleExportPdf = async () => {
        if (activeLabels.length === 0) {
            toast.error("Nenhuma etiqueta para exportar.");
            return;
        }

        const toastId = toast.loading(
            printFormat === 'normal' 
                ? "Gerando o PDF da folha A4" 
                : "Gerando o PDF da térmica"
        );

        const containerId = printFormat === 'normal' ? 'normal-a4-print-area' : 'thermal-print-area';
        const container = document.getElementById(containerId);

        if (!container) {
            toast.error("Área de impressão não encontrada.", { id: toastId });
            return;
        }

        // Salvar estado visual original do container
        const wasHidden = container.classList.contains('hidden');
        const origPosition = container.style.position;
        const origLeft = container.style.left;
        const origTop = container.style.top;
        const origZIndex = container.style.zIndex;
        const origOpacity = container.style.opacity;
        const origVisibility = container.style.visibility;
        const origDisplay = container.style.display;
        const origWidth = container.style.width;
        const origMaxWidth = container.style.maxWidth;

        try {
            // Tornar o container renderizável pelo domtoimage (posicionado atrás da tela para não piscar)
            if (wasHidden) {
                container.classList.remove('hidden');
            }
            const isSquareThermal = labelSize === '100x80';
            const isCompactThermal = labelSize === '80x40';
            const thermalWidthMm = isCompactThermal ? 80 : 100;

            container.style.position = 'fixed';
            container.style.left = '0';
            container.style.top = '0';
            container.style.zIndex = '-9999';
            container.style.opacity = '1';
            container.style.visibility = 'visible';
            container.style.display = 'block';
            container.style.width = printFormat === 'normal' ? '210mm' : `${thermalWidthMm}mm`;
            container.style.maxWidth = 'none';

            // Aguarda o carregamento de fontes e renderização do layout
            if (document.fonts) {
                await document.fonts.ready;
            }
            await new Promise((resolve) => setTimeout(resolve, 100));

            if (printFormat === 'normal') {
                // PDF FOLHA A4 (210 x 297 mm)
                const doc = new jsPDF({
                    orientation: 'portrait',
                    unit: 'mm',
                    format: 'a4'
                });

                const pageElements = container.querySelectorAll<HTMLElement>('.a4-export-page');
                if (pageElements.length === 0) {
                    throw new Error("Nenhuma página A4 encontrada para exportar.");
                }

                // Resolução 3x para folha A4 (794 x 1123 px em 96 DPI -> 2382 x 3369 px, ~300 DPI de qualidade gráfica)
                const a4W = 794;
                const a4H = 1123;
                const scale = 3;

                for (let i = 0; i < pageElements.length; i++) {
                    const pageEl = pageElements[i];
                    toast.loading(`Renderizando folha A4 (${i + 1} de ${pageElements.length})...`, { id: toastId });

                    const imgData = await domtoimage.toPng(pageEl, {
                        bgcolor: '#ffffff',
                        width: a4W * scale,
                        height: a4H * scale,
                        style: {
                            transform: `scale(${scale})`,
                            transformOrigin: 'top left',
                            width: `${a4W}px`,
                            height: `${a4H}px`,
                            minHeight: `${a4H}px`,
                            maxHeight: `${a4H}px`,
                            backgroundColor: '#ffffff'
                        },
                        imagePlaceholder: NO_PHOTO_IMAGE
                    });

                    if (i > 0) {
                        doc.addPage('a4', 'portrait');
                    }

                    // A imagem preenche exatamente a folha A4 (210 x 297 mm)
                    doc.addImage(imgData, 'PNG', 0, 0, 210, 297);
                }

                doc.save(`etiquetas-folha-a4-mkr-${Date.now()}.pdf`);
                toast.success("PDF baixado", { id: toastId });

            } else {
                // PDF TÉRMICO INDIVIDUAL (1 página por etiqueta)
                const isSquare = labelSize === '100x80';
                const isCompact = labelSize === '80x40';
                const widthMm = isCompact ? 80 : 100;
                const heightMm = isCompact ? 40 : isSquare ? 80 : 50;

                const doc = new jsPDF({
                    orientation: 'landscape',
                    unit: 'mm',
                    format: [widthMm, heightMm]
                });

                const cardElements = container.querySelectorAll<HTMLElement>('.thermal-export-card');
                if (cardElements.length === 0) {
                    throw new Error("Nenhuma etiqueta térmica encontrada para exportar.");
                }

                // Resolução 3x para impressão térmica de alta nitidez
                const widthPx = Math.round((widthMm * 96) / 25.4);
                const heightPx = Math.round((heightMm * 96) / 25.4);
                const scale = 3;

                for (let i = 0; i < cardElements.length; i++) {
                    const cardEl = cardElements[i];
                    toast.loading(`Renderizando etiqueta térmica (${i + 1} de ${cardElements.length})...`, { id: toastId });

                    const imgData = await domtoimage.toPng(cardEl, {
                        bgcolor: '#ffffff',
                        width: widthPx * scale,
                        height: heightPx * scale,
                        style: {
                            transform: `scale(${scale})`,
                            transformOrigin: 'top left',
                            width: `${widthPx}px`,
                            height: `${heightPx}px`,
                            minHeight: `${heightPx}px`,
                            maxHeight: `${heightPx}px`,
                            backgroundColor: '#ffffff'
                        },
                        imagePlaceholder: NO_PHOTO_IMAGE
                    });

                    if (i > 0) {
                        doc.addPage([widthMm, heightMm], 'landscape');
                    }

                    doc.addImage(imgData, 'PNG', 0, 0, widthMm, heightMm);
                }

                doc.save(`etiquetas-termica-mkr-${Date.now()}.pdf`);
                toast.success("PDF baixado", { id: toastId });
            }
        } catch (err) {
            console.error("Erro ao gerar PDF:", err);
            toast.error("Erro ao gerar PDF das etiquetas", { id: toastId });
        } finally {
            // Restaurar estado visual original do container
            if (wasHidden) {
                container.classList.add('hidden');
            }
            container.style.position = origPosition;
            container.style.left = origLeft;
            container.style.top = origTop;
            container.style.zIndex = origZIndex;
            container.style.opacity = origOpacity;
            container.style.visibility = origVisibility;
            container.style.display = origDisplay;
            container.style.width = origWidth;
            container.style.maxWidth = origMaxWidth;
        }
    };

    const papel = (formato: PrintFormatMode) => { setPrintFormat(formato); setPreviewView(formato === 'normal' ? 'sheet' : 'single'); };
    const mudaCep = (val: string) => {
        setVolCep(val);
        const digits = val.replace(/\D/g, '');
        if (digits.length === 8) handleSearchCep(digits);
    };
    const botaoCep = (buscando: boolean, buscar: () => void) => (
        <button type="button" onClick={buscar} disabled={buscando} aria-label="Buscar endereço pelo CEP">{buscando ? <Loader2 size={20} className="animate-spin" /> : <Search size={20} />}</button>
    );
    const abrirClientes = () => { setEditingCustomer(null); setCustomerSearch(""); setCustomerModalMode('list'); setShowCustomerModal(true); };
    const voltarParaLista = () => { setCustomerModalMode('list'); setEditingCustomer(null); };

    const total = activeLabels.length;
    const folhas = Math.ceil(total / 8);
    const etiquetas = `${total} ${total === 1 ? 'etiqueta' : 'etiquetas'}`;
    const situacao = !total ? 'Escolha a roda para começar'
        : printFormat === 'normal' ? `${etiquetas} em ${folhas} ${folhas === 1 ? 'folha' : 'folhas'} A4`
        : `${etiquetas} na térmica, ${labelSize.replace('x', ' x ')} mm`;
    const vista = Math.min(previewIndex, Math.max(0, total - 1));
    const cartao = { showLogo, showDate, showPhoto, showBarcode };

    const nav = (
        <nav className="mk-nav mk-nav-acao mk-nav-ped" aria-label="Atalhos">
            <button type="button" onClick={onBackToMenu}><Home size={23} />Início</button>
            <button type="button" onClick={handleExportPdf} disabled={!total} aria-label="Baixar PDF"><Download size={23} />PDF</button>
            <button type="button" className="mk-go" onClick={() => handlePrint()} disabled={!total}><Printer size={20} />Imprimir {total}</button>
        </nav>
    );

    return (
        <div className={printFormat === 'normal' ? 'print-format-normal' : 'print-format-thermal'}>
            {/* ESTILOS DE IMPRESSÃO DINÂMICOS (FOLHA NORMAL A4 vs TÉRMICA ROLO) */}
            <style>{`
                @media print {
                    body, html {
                        background: #ffffff !important;
                        color: #000000 !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    * {
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    body * {
                        visibility: hidden;
                    }

                    /* MODO FOLHA NORMAL / A4 */
                    .print-format-normal #normal-a4-print-area,
                    .print-format-normal #normal-a4-print-area * {
                        visibility: visible;
                    }
                    .print-format-normal #normal-a4-print-area {
                        position: absolute;
                        left: 0;
                        top: 0;
                        width: 100%;
                        margin: 0;
                        padding: 0;
                        display: block !important;
                    }
                    .print-format-normal .a4-print-page {
                        width: 100% !important;
                        box-sizing: border-box !important;
                        page-break-after: always !important;
                        break-after: page !important;
                        padding: 0 !important;
                    }
                    .print-format-normal .a4-print-page:last-child {
                        page-break-after: avoid !important;
                        break-after: avoid !important;
                    }
                    .print-format-normal .a4-print-grid {
                        display: grid !important;
                        grid-template-columns: repeat(2, 1fr) !important;
                        gap: 3mm !important;
                        width: 100% !important;
                        box-sizing: border-box !important;
                    }
                    .print-format-normal .a4-print-card {
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                        box-sizing: border-box !important;
                    }

                    /* MODO IMPRESSORA TÉRMICA (ROLO 1 POR FOLHA) */
                    .print-format-thermal #thermal-print-area,
                    .print-format-thermal #thermal-print-area * {
                        visibility: visible;
                    }
                    .print-format-thermal #thermal-print-area {
                        position: absolute;
                        left: 0;
                        top: 0;
                        width: 100%;
                        margin: 0;
                        padding: 0;
                        display: block !important;
                    }
                    .print-format-thermal .thermal-label-page {
                        page-break-after: always !important;
                        break-after: page !important;
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                        margin: 0 !important;
                        box-shadow: none !important;
                        border: none !important;
                        box-sizing: border-box !important;
                    }
                    .print-format-thermal .thermal-label-page:last-child {
                        page-break-after: avoid !important;
                        break-after: avoid !important;
                    }

                    @page {
                        size: ${printFormat === 'normal' ? 'A4 portrait' : labelSize === '100x80' ? '100mm 80mm' : labelSize === '80x40' ? '80mm 40mm' : '100mm 50mm'};
                        margin: ${printFormat === 'normal' ? '6mm' : '0'};
                    }
                }
            `}</style>

            <AppShell active="labels" onNavigate={onNavigate} nav={nav}>
                <Avisos />
                <Topo titulo="Etiquetas" texto={situacao} onBack={onBackToMenu}>
                    <BotaoTopo icon={Download} nome="Baixar PDF" onClick={handleExportPdf} disabled={!total} soDesk />
                    <button type="button" className="mk-go mk-desk mk-fin" onClick={() => handlePrint()} disabled={!total}><Printer size={20} />Imprimir {total}</button>
                </Topo>

                <div className="mk-tipos" role="group" aria-label="Tipo de etiqueta">
                    {([['wheel', 'Roda', Package], ['volume', 'Volume', Truck], ['location', 'Local', MapPin], ['custom', 'Livre', FileText]] as const).map(([id, nome, Icon]) => (
                        <button key={id} type="button" aria-pressed={activeType === id} className={cn(activeType === id && 'mk-sel')} onClick={() => { setActiveType(id); setPreviewIndex(0); }}><Icon size={22} />{nome}</button>
                    ))}
                </div>

                <div className="mk-etiq">
                    <div>
                        {activeType === 'wheel' && (
                            <>
                                <div className="mk-card">
                                    {currentWheelDetails ? (
                                        <div className="mk-who">
                                            <Thumb descricao={currentWheelDetails.descricao} codigo={currentWheelDetails.codigo} />
                                            <div><b>{currentWheelDetails.descricao}</b><span className="mk-cod">{currentWheelDetails.codigo}</span></div>
                                            <button type="button" className="mk-line" onClick={() => setEscolhendoRoda(true)} aria-label="Trocar a roda"><Search size={19} />Trocar</button>
                                        </div>
                                    ) : (
                                        <button type="button" className="mk-go mk-esc" onClick={() => setEscolhendoRoda(true)} disabled={isLoadingStock}>
                                            {isLoadingStock ? <Loader2 size={21} className="animate-spin" /> : <Search size={21} />}{isLoadingStock ? 'Carregando as rodas' : 'Escolher a roda'}
                                        </button>
                                    )}
                                    <Interruptor on={hasDefect} onChange={setHasDefect} icon={AlertTriangle} nome="Roda com defeito" texto="Sai marcada como peça bloqueada" />
                                    {hasDefect && (
                                        <div className="mk-def2">
                                            <Campo nome="O que ela tem?" value={defectReason} onChange={setDefectReason} placeholder="Ex: arranhão na borda" />
                                            <Marcas nome="Defeitos comuns" itens={COMMON_DEFECTS.map(d => ({ id: d, nome: d, on: defectReason === d }))} onToggle={setDefectReason} />
                                        </div>
                                    )}
                                </div>
                                <h2 className="mk-sub">Quantas etiquetas</h2>
                                <Filtros nome="Quantas etiquetas" value={wheelCopies} onChange={setWheelCopies} itens={[{ id: 1, nome: 'Uma' }, { id: 2, nome: 'Par' }, { id: 4, nome: 'Jogo' }, { id: 8, nome: 'Dois jogos' }]} />
                            </>
                        )}

                        {activeType === 'volume' && (
                            <>
                                <div className="mk-two">
                                    <button type="button" className="mk-line" onClick={abrirClientes}><Users size={19} />Clientes salvos</button>
                                    <button type="button" className="mk-line" onClick={handleSaveCurrentAsCustomer}><Save size={19} />Salvar cliente</button>
                                </div>
                                <Campo nome="Cliente" icon={User} value={volClient} onChange={setVolClient} placeholder="Nome ou razão social" />
                            <div className="mk-par">
                                <Campo nome="CEP" value={volCep} onChange={mudaCep} placeholder="00000-000" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleSearchCep(); } }} inputMode="numeric" maxLength={9} acao={botaoCep(isLoadingCep, () => handleSearchCep())} />
                                <Campo nome="Telefone" value={volPhone} onChange={setVolPhone} placeholder="(00) 00000-0000" inputMode="tel" />
                            </div>
                            <Campo nome="Rua" value={volStreet} onChange={setVolStreet} placeholder="Ex: Av. Brasil" />
                            <div className="mk-par">
                                <Campo nome="Número" value={volNumber} onChange={setVolNumber} placeholder="Ex: 1200 ou S/N" />
                                <Campo nome="Complemento" value={volComplement} onChange={setVolComplement} placeholder="Galpão, sala" />
                            </div>
                            <div className="mk-ter">
                                <Campo nome="Bairro" value={volNeighborhood} onChange={setVolNeighborhood} placeholder="Ex: Centro" />
                                <Campo nome="Cidade" value={volCity} onChange={setVolCity} placeholder="Ex: Curitiba" />
                                <Campo nome="UF" value={volState} onChange={v => setVolState(v.toUpperCase())} placeholder="PR" maxLength={2} />
                            </div>
                                <div className="mk-par">
                                    <Campo nome="Pedido ou NF" value={volOrderNumber} onChange={setVolOrderNumber} placeholder="Ex: PED-8945" />
                                    <Campo nome="Transportadora" value={volCarrier} onChange={setVolCarrier} placeholder="Ex: Braspress" />
                                </div>
                                <Campo nome="Observação ou conteúdo" value={volNotes} onChange={setVolNotes} placeholder="Ex: 4 rodas C10 aro 15" />
                                <h2 className="mk-sub">Volumes</h2>
                                <Contador nome="Total de volumes" value={volTotal} max={100} onChange={setVolTotal} texto={volTotal > 1 ? `sai de 1 a ${volTotal}` : 'sai 1 de 1'} />
                            </>
                        )}

                        {activeType === 'location' && (
                            <>
                                <Campo nome="Posição ou rua" icon={MapPin} value={locPosition} onChange={setLocPosition} placeholder="Ex: RUA A - PRAT. 04" />
                                <Campo nome="Setor" value={locSection} onChange={setLocSection} placeholder="Ex: Almoxarifado Central" />
                                <h2 className="mk-sub">Quantas etiquetas</h2>
                                <Contador nome="Quantas etiquetas" value={locCopies} max={50} onChange={setLocCopies} />
                            </>
                        )}

                        {activeType === 'custom' && (
                            <>
                                <Campo nome="Título" value={customTitle} onChange={setCustomTitle} />
                                <Campo nome="Texto menor" value={customSubtitle} onChange={setCustomSubtitle} />
                                <Campo nome="Código" value={customCode} onChange={setCustomCode} placeholder="Vira código de barras" />
                                <h2 className="mk-sub">Quantas etiquetas</h2>
                                <Contador nome="Quantas etiquetas" value={customCopies} max={100} onChange={setCustomCopies} />
                            </>
                        )}

                        <h2 className="mk-sub">Papel</h2>
                        <div className="mk-two mk-papel" role="group" aria-label="Papel">
                            <button type="button" aria-pressed={printFormat === 'normal'} className={cn(printFormat === 'normal' && 'mk-sel')} onClick={() => papel('normal')}><FileText size={22} /><span><b>Folha A4</b><small>Até 8 por folha</small></span></button>
                            <button type="button" aria-pressed={printFormat === 'thermal'} className={cn(printFormat === 'thermal' && 'mk-sel')} onClick={() => papel('thermal')}><Printer size={22} /><span><b>Térmica</b><small>Uma por vez, no rolo</small></span></button>
                        </div>
                        {printFormat === 'thermal' && (
                            <>
                                <h2 className="mk-sub">Tamanho da térmica</h2>
                                <div className="mk-tam" role="group" aria-label="Tamanho da térmica">
                                    {([['100x50', 'Zebra'], ['100x80', 'Com foto grande'], ['80x40', 'Compacta']] as const).map(([id, nome]) => (
                                        <button key={id} type="button" aria-pressed={labelSize === id} className={cn(labelSize === id && 'mk-sel')} onClick={() => setLabelSize(id)}><b>{id.replace('x', ' x ')} mm</b><small>{nome}</small></button>
                                    ))}
                                </div>
                            </>
                        )}

                        <h2 className="mk-sub">O que aparece</h2>
                        <Marcas nome="O que aparece" itens={[
                            { id: 'logo', nome: 'Logo MKR', on: showLogo },
                            { id: 'barras', nome: 'Código de barras', on: showBarcode },
                            ...(activeType === 'wheel' ? [{ id: 'foto', nome: 'Foto da roda', on: showPhoto }] : []),
                            { id: 'data', nome: 'Data', on: showDate },
                        ]} onToggle={id => ({ logo: setShowLogo, barras: setShowBarcode, foto: setShowPhoto, data: setShowDate } as Record<string, React.Dispatch<React.SetStateAction<boolean>>>)[id](v => !v)} />
                    </div>

                    <section aria-label="Como vai sair" className="mk-previa">
                        <h2 className="mk-sub">Como vai sair</h2>
                        {!total ? <Vazio icon={Tag} titulo="Nenhuma etiqueta ainda" /> : (
                            <>
                                <Abas nome="Como mostrar" value={previewView} onChange={v => setPreviewView(v)} itens={[{ id: 'sheet', nome: 'Folha A4' }, { id: 'single', nome: 'Uma de perto' }]} />
                                {previewView === 'sheet' ? (
                                    <div className="mk-folha">
                                        {activeLabels.map((lbl, idx) => <A4CardComponent key={lbl.id} label={lbl} index={idx} {...cartao} />)}
                                    </div>
                                ) : (
                                    <>
                                        <div className="mk-folha mk-uma"><ThermalCardComponent label={activeLabels[vista]} index={vista} labelSize={labelSize} {...cartao} /></div>
                                        {total > 1 && (
                                            <div className="mk-pg">
                                                <button type="button" className="mk-ic" onClick={() => setPreviewIndex(vista - 1)} disabled={vista === 0} aria-label="Etiqueta anterior"><ChevronLeft size={21} /></button>
                                                <span>Etiqueta {vista + 1} de {total}</span>
                                                <button type="button" className="mk-ic" onClick={() => setPreviewIndex(vista + 1)} disabled={vista >= total - 1} aria-label="Próxima etiqueta"><ChevronRight size={21} /></button>
                                            </div>
                                        )}
                                    </>
                                )}
                            </>
                        )}
                    </section>
                </div>

                {escolhendoRoda && (
                    <Sheet title="Escolher a roda" onClose={() => setEscolhendoRoda(false)} className="mk-tall">
                        <Busca value={wheelSearchQuery} onChange={setWheelSearchQuery} dica="Aro, furação ou modelo. Ex: 15 4x100" />
                        <Marcas nome="Aro" rolar semVisto itens={[{ id: '', nome: 'Todos', on: !selectedAroFilter }, ...availableAros.map(aro => ({ id: aro, nome: `Aro ${aro}`, on: selectedAroFilter === aro }))]}
                            onToggle={aro => setSelectedAroFilter(selectedAroFilter === aro ? "" : aro)} />
                        {!filteredWheels.length ? <Vazio icon={Search} titulo="Nenhuma roda encontrada" texto="Tente só o aro ou só a furação." /> : (
                            <ul className="mk-li">{filteredWheels.map(item => (
                                <li key={item.codigo}><button type="button" className="mk-pickrow" aria-pressed={selectedWheel?.codigo === item.codigo} onClick={() => { setSelectedWheel(item); setEscolhendoRoda(false); }}>
                                    <Thumb descricao={item.descricao} codigo={item.codigo} />
                                    <div className="mk-rd"><b>{item.descricao}</b><span className="mk-cod">{item.codigo}</span></div>
                                    {selectedWheel?.codigo === item.codigo ? <Check size={22} strokeWidth={3} /> : <ChevronRight size={21} />}
                                </button></li>
                            ))}</ul>
                        )}
                        <p className="mk-hint">{stock.length.toLocaleString('pt-BR')} rodas no cadastro. A lista mostra as primeiras da busca.</p>
                    </Sheet>
                )}

                {showCustomerModal && (
                    <Sheet key={customerModalMode} title={customerModalMode === 'list' ? 'Clientes salvos' : customerModalMode === 'create' ? 'Novo cliente' : 'Editar cliente'} className="mk-tall"
                        onClose={() => customerModalMode === 'list' ? setShowCustomerModal(false) : voltarParaLista()}>
                        {customerModalMode === 'list' ? (
                            <>
                                <Busca value={customerSearch} onChange={setCustomerSearch} dica="Nome, cidade, CNPJ ou telefone" />
                                {!filteredCustomers.length ? <Vazio icon={Users} titulo="Nenhum cliente encontrado" /> : (
                                    <ul className="mk-li mk-cls">{filteredCustomers.map(cust => (
                                        <li key={cust.id}>
                                            <div className="mk-rd">
                                                <b>{cust.name}</b>{cust.doc && <span className="mk-cod">{cust.doc}</span>}
                                                <p>{cust.street ? `${cust.street}, ${cust.number || 'S/N'}${cust.complement ? `, ${cust.complement}` : ''}` : 'Sem endereço'}</p>
                                                <p>{[cust.neighborhood, [cust.city, cust.state].filter(Boolean).join(', '), cust.cep].filter(Boolean).join(' - ')}</p>
                                                {(cust.phone || cust.carrier) && <p>{[cust.phone, cust.carrier].filter(Boolean).join(' - ')}</p>}
                                            </div>
                                            <div>
                                                <button type="button" className="mk-tag" onClick={() => handleSelectCustomer(cust)}>Usar</button>
                                                <button type="button" className="mk-more" onClick={() => handleOpenEditCustomer(cust)} aria-label={`Editar ${cust.name}`}><Pencil size={19} /></button>
                                                <button type="button" className="mk-more" onClick={() => setClienteParaApagar(cust)} aria-label={`Apagar ${cust.name}`}><Trash2 size={19} /></button>
                                            </div>
                                        </li>
                                    ))}</ul>
                                )}
                                <button type="button" className="mk-go" onClick={handleOpenCreateCustomer}><UserPlus size={21} />Novo cliente</button>
                            </>
                        ) : (
                            <form onSubmit={e => { e.preventDefault(); handleSaveModalCustomer(); }}>
                                <Campo nome="Nome ou razão social" value={custModalName} onChange={setCustModalName} />
                                <div className="mk-par">
                                    <Campo nome="CPF ou CNPJ" value={custModalDoc} onChange={setCustModalDoc} />
                                    <Campo nome="Transportadora" value={custModalCarrier} onChange={setCustModalCarrier} placeholder="Ex: Braspress" />
                                </div>
                            <div className="mk-par">
                                <Campo nome="CEP" value={custModalCep} onChange={setCustModalCep} placeholder="00000-000" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleSearchModalCep(); } }} inputMode="numeric" maxLength={9} acao={botaoCep(isLoadingModalCep, handleSearchModalCep)} />
                                <Campo nome="Telefone" value={custModalPhone} onChange={setCustModalPhone} placeholder="(00) 00000-0000" inputMode="tel" />
                            </div>
                            <Campo nome="Rua" value={custModalStreet} onChange={setCustModalStreet} placeholder="Ex: Av. Brasil" />
                            <div className="mk-par">
                                <Campo nome="Número" value={custModalNumber} onChange={setCustModalNumber} placeholder="Ex: 1200 ou S/N" />
                                <Campo nome="Complemento" value={custModalComplement} onChange={setCustModalComplement} placeholder="Galpão, sala" />
                            </div>
                            <div className="mk-ter">
                                <Campo nome="Bairro" value={custModalNeighborhood} onChange={setCustModalNeighborhood} placeholder="Ex: Centro" />
                                <Campo nome="Cidade" value={custModalCity} onChange={setCustModalCity} placeholder="Ex: Curitiba" />
                                <Campo nome="UF" value={custModalState} onChange={v => setCustModalState(v.toUpperCase())} placeholder="PR" maxLength={2} />
                            </div>
                                <div className="mk-end mk-envb2"><button type="button" className="mk-line" onClick={voltarParaLista}>Cancelar</button><button type="submit" className="mk-go"><Check size={21} />Salvar cliente</button></div>
                            </form>
                        )}
                    </Sheet>
                )}

                {clienteParaApagar && (
                    <Sheet title="Apagar este cliente?" onClose={() => setClienteParaApagar(null)}>
                        <p className="mk-hint">{clienteParaApagar.name} sai da lista de clientes salvos.</p>
                        <div className="mk-pilha"><button type="button" className="mk-line mk-del" onClick={() => handleDeleteCustomer(clienteParaApagar.id)}><Trash2 size={19} />Apagar</button><button type="button" className="mk-line" onClick={() => setClienteParaApagar(null)}>Voltar</button></div>
                    </Sheet>
                )}
            </AppShell>

            {/* ÁREA DE IMPRESSÃO / EXPORTAÇÃO FOLHA A4 (ATÉ 8 ETIQUETAS POR FOLHA) */}
            <div id="normal-a4-print-area" className="hidden print:block">
                {a4Pages.map((pageLabels, pageIdx) => (
                    <div 
                        key={pageIdx} 
                        className="a4-export-page a4-print-page bg-white text-slate-900"
                        style={{
                            width: '210mm',
                            minWidth: '210mm',
                            minHeight: '297mm',
                            padding: '8mm',
                            boxSizing: 'border-box',
                            backgroundColor: '#ffffff'
                        }}
                    >
                        <div className="a4-print-grid grid grid-cols-2 gap-3">
                            {pageLabels.map((lbl, idx) => (
                                <A4CardComponent 
                                    key={lbl.id} 
                                    label={lbl} 
                                    index={pageIdx * 8 + idx}
                                    showLogo={showLogo}
                                    showDate={showDate}
                                    showPhoto={showPhoto}
                                    showBarcode={showBarcode}
                                />
                            ))}
                        </div>
                    </div>
                ))}
            </div>

            {/* ÁREA DE IMPRESSÃO / EXPORTAÇÃO TÉRMICA (1 ETIQUETA POR PÁGINA) */}
            <div id="thermal-print-area" className="hidden print:block">
                {activeLabels.map((label, idx) => (
                    <div key={label.id} className="thermal-label-page flex justify-center items-center">
                        <ThermalCardComponent
                            label={label}
                            index={idx}
                            labelSize={labelSize}
                            showLogo={showLogo}
                            showDate={showDate}
                            showPhoto={showPhoto}
                            showBarcode={showBarcode}
                            isPrintOrExport={true}
                        />
                    </div>
                ))}
            </div>
        </div>
    );
};
