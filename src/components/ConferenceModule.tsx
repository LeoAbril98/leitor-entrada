import React, { useState, useEffect, useRef, useMemo } from 'react';
import { toast } from 'react-hot-toast';
import {
    AlertTriangle, ArrowLeft, Barcode, Boxes, Camera, Check, CheckCircle2, ChevronRight, CircleHelp, CloudUpload, FileText, Home, ImageOff,
    Link as LinkIcon, Loader2, LucideIcon, MapPin, Minus, MoreVertical, Pencil, Plus, PlusCircle, RotateCcw, Search, SearchX, Share2, Trash2, Truck, Unlink, Upload, User, X
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { ConferenceExportModal, createConferencePDFDoc } from './ConferenceExportModal';

import { ManualAddModal } from './ManualAddModal';
import { CameraScannerModal } from './CameraScannerModal';
import { 
    getInventory,
    getCloudCargaCodeMappings,
    saveCloudCargaCodeMapping,
    deleteCloudCargaCodeMapping,
    clearAllCloudCargaCodeMappings,
    getCloudCargaItems,
    saveCloudCargaItems,
    updateCloudCargaItemQty,
    clearCloudCargaItems
} from '../lib/supabase';
import { matchesSearchTerms } from '../utils/wheelVariations';
import { StockItem } from '../types';
import { cn } from '../utils';
import { isTouchDevice, useHardwareScanner } from '../hooks/useHardwareScanner';
import { ConfirmDialog, ConfirmDialogConfig } from './ConfirmDialog';
import { AppShell, ShellMode } from './ui/AppShell';
import { Avisos, QtyStepper, ScanField, ScanNav, Sheet, Stripes, Thumb, useTabela } from './ui/parts';

interface ConferenceModuleProps {
    onBackToMenu: () => void;
    onNavigate: (mode: ShellMode) => void;
}

type SubMode = 'carga-cm' | 'estoque';
type FilterStatus = 'todos' | 'ok' | 'divergentes' | 'pendentes' | 'erros';

export interface UnmatchedScan {
    id: string;
    code: string;
    reason: string;
    timestamp: string;
    count: number;
}

export interface CargaItem {
    id: string;
    codigo: string;
    descricao: string;
    cliente: string;
    qtdEsperada: number;
    qtdConferida: number;
    destino: string;
}

export interface ImportPreviewItem {
    id: string;
    rawDesc: string;
    cliente: string;
    qtdEsperada: number;
    selectedStock: StockItem | null;
}

// Amostra do "CAMINHAO DO DIA 20-08" (Curitiba p CM)
const SAMPLE_CURITIBA_CM = `CURITIBA P CM
13 M30 20X8 5x112 BD
(2 ULTRA REB, 11 ESTOQUE)

2 M30 20X8 5x112 Black
(ULTRA REBOQUES)

4 SURF 17 4X100 GF
(GP RODAS)

8 M37 20X9,0 6X139 BLACK
(4 FORTAL E 4 ESTOQUE)

4 M37 20X9,0 6X139,7 U BDS
(FORTAL)

4 M37 20X9,0 5X108 BDS
(FORTAL)

18 M6 15x7 5x112 HD
(MARCEL, ESTOQUE)

12 M02 15X6 4X98 42 SS
(4 RODOLFO E 8 ESTOQUE)

1 R87 20 5x120 Black
(ZAMBELLO)

8 M30 20 5x110 Black
(4 VN RODAS, 4 ESTOQUE)

1 R87 20 5x120 BD
(GABRIEL PARRA)

4 S50 18X7,5 6x139 BF
(FELIPE BRANDÃO)`;

/**
 * DICIONÁRIO E NORMALIZAÇÃO DE ACABAMENTOS
 * BD: Black Diamond
 * B: Black
 * BDS: Black Diamond Smoke / Smokle
 * HG: Hyper Gloss
 * HD: Hyper Diamond
 * GF: Grafite / Graphite
 * SS: Super Silver / Silver
 * BF: Black Face
 */
const FINISHING_MAP: Array<[RegExp, string]> = [
    [/\bBLACK\s+DIAMOND\s+SMOKLE?\b/gi, 'BDS'],
    [/\bBLACK\s+DIAMOND\b/gi, 'BD'],
    [/\bBLACK\s+FOSCO\b|\bBLACK\s+FACE\b/gi, 'BF'],
    [/\bHYPER\s+GLOSS\b/gi, 'HG'],
    [/\bHYPER\s+DIAMOND\b/gi, 'HD'],
    [/\bGLOSS\s+SHADOW\b/gi, 'GS'],
    [/\bGOLD\b|\bDOURAD[OA]\b/gi, 'GV'],
    [/\bGRAFITE\s+FOSCO\b|\bGRAFITE\b|\bGRAPHITE\b/gi, 'GF'],
    [/\bSUPER\s+SILVER\b|\bSILVER\b/gi, 'SS'],
    [/\bBLACK\b/gi, 'B']
];

export function normalizeWheelText(text: string): string {
    if (!text) return '';
    let normalized = text.toUpperCase().replace(/[×✕✖]/g, 'X');

    // Substituir acabamentos por siglas padronizadas
    for (const [regex, shortCode] of FINISHING_MAP) {
        normalized = normalized.replace(regex, shortCode);
    }

    // Limpar pontuações e hífens para dar espaço
    normalized = normalized.replace(/[-_.,/]/g, ' ');
    return normalized.replace(/\s+/g, ' ').trim();
}

/**
 * Busca inteligente multi-palavra que ignora variações como 17X7 vs 17X7,0 / 17X7.0
 * e permite termos em qualquer ordem (ex: "S56 17 5x100")
 */
export function isMatchSearchQuery(textToSearch: string, searchQuery: string): boolean {
    if (!searchQuery || !searchQuery.trim()) return true;
    if (!textToSearch) return false;

    // Normaliza o texto de busca e o alvo (substitui × por X)
    let cleanQuery = searchQuery.toUpperCase().replace(/[×✕✖]/g, 'X');
    // Trata X7,0 ou X7.0 como X7 para busca flexível de tala
    cleanQuery = cleanQuery.replace(/X(\d+)[,.]0\b/g, 'X$1');

    let cleanText = textToSearch.toUpperCase().replace(/[×✕✖]/g, 'X');
    cleanText = cleanText.replace(/X(\d+)[,.]0\b/g, 'X$1');

    const queryTokens = cleanQuery.split(/\s+/).filter(Boolean);

    return queryTokens.every(token => {
        if (cleanText.includes(token)) return true;

        const tokenWithZero = token.replace(/X(\d+)\b/g, 'X$1,0');
        if (cleanText.includes(tokenWithZero)) return true;

        const tokenWithDotZero = token.replace(/X(\d+)\b/g, 'X$1.0');
        if (cleanText.includes(tokenWithDotZero)) return true;

        return false;
    });
}

export function getFinishingToken(textNorm: string): string {
    if (!textNorm) return '';
    const upper = textNorm.toUpperCase();

    if (/\bBDS\b/.test(upper)) return 'BDS';
    if (/\bBD\b/.test(upper)) return 'BD';
    if (/\bBF\b|\bBLACK\s+FOSCO\b/.test(upper)) return 'BF';
    if (/\bHD\b/.test(upper)) return 'HD';
    if (/\bHG\b/.test(upper)) return 'HG';
    if (/\bGS\b/.test(upper)) return 'GS';
    if (/\bGV\b/.test(upper)) return 'GV';
    if (/\bGF\b|\bGRAFITE\s+FOSCO\b/.test(upper)) return 'GF';
    if (/\bSS\b/.test(upper)) return 'SS';
    if (/\bBLACK\b|\bB\b/.test(upper)) return 'B';
    return '';
}

/**
 * Normaliza códigos de modelo (ex: M02 -> M2, M06 -> M6)
 */
export function normalizeModelToken(model: string): string {
    if (!model) return '';
    let m = model.toUpperCase().trim();
    return m.replace(/^M0(\d)/, 'M$1');
}

/**
 * Extrai o número do Aro (diâmetro: 15, 17, 18, 20, etc.)
 */
export function extractDiameterToken(text: string): string {
    if (!text) return '';
    const upper = text.toUpperCase().replace(/[×✕✖]/g, 'X').trim();

    // 1. Padrão X: ex "20X8", "17X7", "15X6", "18X7,5", "20X9,0"
    const xMatch = upper.match(/\b(1[3-9]|2[0-4])\s*X\s*\d/);
    if (xMatch) return xMatch[1];

    // 2. Padrão de código do estoque MK: ex "M301770..." (Aro 17), "M372090..." (Aro 20), "M61570..." (Aro 15)
    const codeMatch = upper.match(/^[A-Z]+\d*(1[3-9]|2[0-4])\d{2}/);
    if (codeMatch) return codeMatch[1];

    // 3. Número isolado de Aro: ex "SURF 17 4X100" ou "M30 20 5X110" ou "M02 15 4X98"
    const standaloneMatch = upper.match(/\b(1[3-9]|2[0-4])\b/);
    if (standaloneMatch) return standaloneMatch[1];

    return '';
}

/**
 * Extrai o PCD / Furação da roda (ex: 5X112, 6X139, 5X108, 4X100, 4X98, 5X98, 5X110, 5X120)
 */
export function extractPcdToken(text: string): string {
    if (!text) return '';
    const upper = text.toUpperCase().replace(/[×✕✖]/g, 'X').replace(/\s+/g, '');

    // 1. Padrão explícito: ex 5X112, 6X139, 6X139.7, 6X139,7, 5X108, 4X100, 4X98, 5X98, 5X110, 5X120
    const match = upper.match(/([3-8]\s*X\s*\d{2,3}(?:[,.]\d)?)/);
    if (match) {
        let pcd = match[1].replace(',', '.');
        if (pcd.startsWith('6X139')) return '6X139';
        return pcd;
    }

    // 2. Padrão em código MK: ex 5112, 6139, 5108, 4100, 498, 598, 5110, 5120, 5114, 4108, 5100
    const codeMatch = upper.match(/(5112|6139|5108|4100|498|598|5110|5120|4108|5114|5100)/);
    if (codeMatch) {
        const val = codeMatch[1];
        if (val === '5112') return '5X112';
        if (val === '6139') return '6X139';
        if (val === '5108') return '5X108';
        if (val === '4100') return '4X100';
        if (val === '498') return '4X98';
        if (val === '598') return '5X98';
        if (val === '5110') return '5X110';
        if (val === '5120') return '5X120';
        if (val === '5100') return '5X100';
        if (val === '4108') return '4X108';
        if (val === '5114') return '5X114';
    }

    return '';
}

/**
 * Limpa chaves genéricas curtas (ex: "M30", "M37", "M6", "R87") do dicionário de vínculos para evitar falsos positivos.
 */
export function cleanUpBadMappings(rawMap: Record<string, string>): Record<string, string> {
    const cleaned: Record<string, string> = {};
    for (const [key, value] of Object.entries(rawMap || {})) {
        const trimmedKey = key.trim().toUpperCase();
        if (trimmedKey.length <= 4 || /^[A-Z]{1,3}\d{1,3}$/.test(trimmedKey)) {
            continue;
        }
        cleaned[key] = value;
    }
    return cleaned;
}

export function isWheelMatch(
    queryCodeOrDesc: string,
    targetDesc: string,
    targetCode: string,
    codeMappings: Record<string, string> = {}
): boolean {
    if (!queryCodeOrDesc || (!targetDesc && !targetCode)) return false;

    const qNorm = normalizeWheelText(queryCodeOrDesc);
    const tDescNorm = targetDesc ? normalizeWheelText(targetDesc) : '';
    const tCodeNorm = targetCode ? normalizeWheelText(targetCode) : '';

    if (qNorm && (qNorm === tDescNorm || qNorm === tCodeNorm)) return true;

    for (const [mapKey, mappedCode] of Object.entries(codeMappings || {})) {
        if (normalizeWheelText(mapKey) === qNorm) {
            if (mappedCode === targetCode || normalizeWheelText(mappedCode) === tCodeNorm) return true;
        }
    }

    return isMatchSearchQuery(targetDesc, queryCodeOrDesc) || isMatchSearchQuery(targetCode, queryCodeOrDesc);
}

export function extractModelFromCode(code: string): string {
    if (!code) return '';
    const upper = code.toUpperCase().trim();
    // Padrão do código MK: [MODELO](ARO 13-24)(TALA 2 digitos)...
    // Ex: K721560... -> K72
    // Ex: S501875... -> S50
    // Ex: G17411760... -> G1741
    const match = upper.match(/^([A-Z0-9]+?)(1[3-9]|2[0-4])\d{2}/);
    if (match) return match[1];

    const fallback = upper.match(/^([A-Z]+\d{1,3})/);
    return fallback ? fallback[1] : upper.split(/\s+/)[0] || '';
}

export function hasManualLinkCheck(itemDesc: string, codeMappings: Record<string, string> = {}): boolean {
    if (!itemDesc) return false;
    const norm = normalizeWheelText(itemDesc);
    return Object.keys(codeMappings).some(k => normalizeWheelText(k) === norm);
}

/** Roda que a pessoa escolheu em "Vincular" para este texto ou código */
export function rodaVinculada(texto: string, stock: StockItem[], codeMappings: Record<string, string> = {}): StockItem | null {
    const norm = texto ? normalizeWheelText(texto) : '';
    if (!norm) return null;
    for (const [chave, codigo] of Object.entries(codeMappings)) {
        if (normalizeWheelText(chave) !== norm) continue;
        const roda = stock.find(s => s.codigo && s.codigo.toUpperCase().trim() === codigo.toUpperCase().trim());
        if (roda) return roda;
    }
    return null;
}

/** Roda do estoque de uma linha da carga: o vínculo feito pela pessoa vale antes da busca automática */
export const rodaDaLinha = (item: { descricao: string; codigo: string }, stock: StockItem[], codeMappings: Record<string, string>) =>
    rodaVinculada(item.descricao, stock, codeMappings) || findStockMatchForItem(item.descricao, item.codigo, stock, codeMappings);

export function findStockMatchForItem(
    itemDesc: string,
    itemCode: string,
    stock: StockItem[],
    codeMappings: Record<string, string> = {}
): StockItem | null {
    if (!itemDesc && !itemCode) return null;

    const itemDescNorm = itemDesc ? normalizeWheelText(itemDesc) : '';
    const itemCodeNorm = itemCode ? itemCode.toUpperCase().trim() : '';

    // 0. VERIFICAÇÃO DIRETA: Se o código ou a descrição do item JÁ é um item cadastrado no banco de estoque
    if (itemCodeNorm) {
        const directCodeMatch = stock.find(s => s.codigo && s.codigo.toUpperCase().trim() === itemCodeNorm);
        if (directCodeMatch) return directCodeMatch;
    }
    if (itemDescNorm) {
        const directDescMatch = stock.find(s => s.descricao && normalizeWheelText(s.descricao) === itemDescNorm);
        if (directDescMatch) return directDescMatch;
    }

    // 1. PRIORIDADE MÁXIMA HISTÓRICO: Verificar se há vínculo salvo no Supabase/codeMappings
    for (const [mapKey, mappedCode] of Object.entries(codeMappings || {})) {
        if (normalizeWheelText(mapKey) === itemDescNorm) {
            const match = stock.find(s => s.codigo && s.codigo.toUpperCase().trim() === mappedCode.toUpperCase().trim());
            if (match) return match;
        }
    }

    // 2. BUSCA AUTOMÁTICA RIGOROSA POR 4 PILARES (Modelo + Aro + PCD + Acabamento)
    const rawItemModel = itemCode || (itemDesc ? itemDesc.trim().split(/\s+/)[0] : '') || '';
    const itemModel = normalizeModelToken(rawItemModel);
    const itemDiam = extractDiameterToken(itemDesc) || extractDiameterToken(itemCode);
    const itemPcd = extractPcdToken(itemDesc) || extractPcdToken(itemCode);
    const itemFinish = getFinishingToken(itemDescNorm);

    for (const s of stock) {
        const stockDescNorm = s.descricao ? normalizeWheelText(s.descricao) : '';
        const stockCodeNorm = s.codigo ? normalizeWheelText(s.codigo) : '';
        
        // Prioridade 1: Extrai o modelo diretamente da DESCRIÇÃO no Banco de Dados (ex: "K72", "M30", "S50", "SURF")
        // Fallback: Se a descrição estiver vazia, tenta extrair do código do item
        const firstWordStock = s.descricao ? s.descricao.trim().split(/\s+/)[0] : '';
        const stockRawModel = firstWordStock || extractModelFromCode(s.codigo) || '';
        const stockModel = normalizeModelToken(stockRawModel);

        // PILAR 1: Modelo DEVE ser idêntico (ex: K72 vs K72, M30 vs M30)
        if (!stockModel || !itemModel || stockModel !== itemModel) {
            continue;
        }

        // PILAR 2: Aro (Diâmetro) extraído da descrição (ou fallback do código)
        const stockDiam = extractDiameterToken(s.descricao) || extractDiameterToken(s.codigo);
        if (stockDiam && itemDiam && stockDiam !== itemDiam) {
            continue;
        }

        // PILAR 3: PCD (Furação) extraído da descrição (ou fallback do código)
        const stockPcd = extractPcdToken(s.descricao) || extractPcdToken(s.codigo);
        if (stockPcd && itemPcd && stockPcd !== itemPcd) {
            continue;
        }

        // PILAR 4: Acabamento/Cor extraído da descrição (ou fallback do código)
        const stockFinish = getFinishingToken(stockDescNorm) || getFinishingToken(stockCodeNorm);
        if (stockFinish && itemFinish && stockFinish !== itemFinish) {
            continue;
        }

        return s;
    }

    return null;
}

/**
 * Extrator nativo para arquivos Word (.docx) sem gerar caracteres corrompidos.
 */
async function decompressDeflate(compressedBytes: Uint8Array): Promise<string> {
    const chunk = compressedBytes as unknown as BufferSource;
    try {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(chunk);
        writer.close();
        const response = new Response(ds.readable);
        const buffer = await response.arrayBuffer();
        return new TextDecoder('utf-8').decode(buffer);
    } catch (e) {
        try {
            const ds = new DecompressionStream('deflate');
            const writer = ds.writable.getWriter();
            writer.write(chunk);
            writer.close();
            const response = new Response(ds.readable);
            const buffer = await response.arrayBuffer();
            return new TextDecoder('utf-8').decode(buffer);
        } catch (err) {
            console.error('Erro de descompactação Deflate:', err);
            return '';
        }
    }
}

async function extractDocxText(file: File): Promise<string> {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const bytes = new Uint8Array(arrayBuffer);
        const view = new DataView(arrayBuffer);

        let offset = 0;
        while (offset < bytes.length - 30) {
            if (view.getUint32(offset, true) === 0x04034b50) {
                const compressionMethod = view.getUint16(offset + 8, true);
                const compressedSize = view.getUint32(offset + 18, true);
                const fileNameLen = view.getUint16(offset + 26, true);
                const extraLen = view.getUint16(offset + 28, true);

                const fileNameBytes = bytes.subarray(offset + 30, offset + 30 + fileNameLen);
                const fileName = new TextDecoder('utf-8').decode(fileNameBytes);

                const dataOffset = offset + 30 + fileNameLen + extraLen;

                if (fileName === 'word/document.xml') {
                    const compressedData = bytes.subarray(dataOffset, dataOffset + compressedSize);
                    let xmlText = '';

                    if (compressionMethod === 0) {
                        xmlText = new TextDecoder('utf-8').decode(compressedData);
                    } else if (compressionMethod === 8) {
                        xmlText = await decompressDeflate(compressedData);
                    }

                    if (xmlText) {
                        const textWithLines = xmlText
                            .replace(/<\/w:p>/g, '\n')
                            .replace(/<w:tr[^>]*>/g, '\n')
                            .replace(/<\/w:tc>/g, ' ');

                        const plainText = textWithLines.replace(/<[^>]+>/g, '');
                        return plainText;
                    }
                }

                offset = dataOffset + compressedSize;
            } else {
                offset++;
            }
        }
    } catch (err) {
        console.error('Erro ao ler docx:', err);
    }
    return '';
}

/**
 * Função de parsing para extrair itens da Carga CM.
 */
export function parseCargaText(rawText: string, targetDestino: string = 'CURITIBA P CM'): CargaItem[] {
    const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    
    let currentDestino = 'CURITIBA P CM';
    const items: CargaItem[] = [];
    let pendingItem: Partial<CargaItem> | null = null;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        if (/CURITIBA/i.test(line)) {
            currentDestino = 'CURITIBA P CM';
            continue;
        } else if (/JOINVILLE/i.test(line)) {
            currentDestino = 'JOINVILLE P CM';
            continue;
        }

        if (/total\s+\d+/i.test(line)) continue;

        const matchNumberStart = line.match(/^(\d+)\s+(.+)$/);
        
        if (matchNumberStart) {
            if (pendingItem && pendingItem.descricao) {
                items.push({
                    id: `item_${Date.now()}_${items.length}_${Math.random().toString(36).substring(2, 6)}`,
                    codigo: extractModelCode(pendingItem.descricao),
                    descricao: pendingItem.descricao,
                    cliente: pendingItem.cliente || 'Sem obs',
                    qtdEsperada: pendingItem.qtdEsperada || 1,
                    qtdConferida: 0,
                    destino: pendingItem.destino || currentDestino
                });
                pendingItem = null;
            }

            const qtd = parseInt(matchNumberStart[1], 10);
            let remainder = matchNumberStart[2].trim();

            let cliente = '';
            const parenMatch = remainder.match(/\(([^)]+)\)/);
            if (parenMatch) {
                cliente = parenMatch[1].trim();
                remainder = remainder.replace(/\([^)]+\)/, '').trim();
            }

            pendingItem = {
                qtdEsperada: qtd,
                descricao: remainder,
                cliente: cliente,
                destino: currentDestino
            };
        } else if (pendingItem) {
            const parenMatch = line.match(/\(([^)]+)\)/) || line.match(/^(.+)$/);
            if (parenMatch) {
                const textInside = (parenMatch[1] || line).replace(/[()]/g, '').trim();
                if (pendingItem.cliente) {
                    pendingItem.cliente += ' ' + textInside;
                } else {
                    pendingItem.cliente = textInside;
                }
            }
        }
    }

    if (pendingItem && pendingItem.descricao) {
        items.push({
            id: `item_${Date.now()}_${items.length}_${Math.random().toString(36).substring(2, 6)}`,
            codigo: extractModelCode(pendingItem.descricao),
            descricao: pendingItem.descricao,
            cliente: pendingItem.cliente || 'Sem obs',
            qtdEsperada: pendingItem.qtdEsperada || 1,
            qtdConferida: 0,
            destino: pendingItem.destino || currentDestino
        });
    }

    if (targetDestino && items.some(it => it.destino === targetDestino)) {
        return items.filter(it => it.destino === targetDestino);
    }

    return items;
}

function extractModelCode(desc: string): string {
    const firstWord = desc.split(/\s+/)[0] || '';
    return firstWord.toUpperCase();
}

export function generateConferencePDF(
    cargaDocName: string,
    cargaItems: CargaItem[],
    stock: StockItem[],
    codeMappings: Record<string, string>,
    unmatchedScans: UnmatchedScan[] = []
) {
    try {
        const doc = createConferencePDFDoc(cargaDocName, cargaItems, stock, codeMappings, unmatchedScans);
        const cleanDocName = cargaDocName.replace(/[^a-zA-Z0-9_-]/g, '_');
        doc.save(`Relatorio_Conferencia_${cleanDocName}.pdf`);
        toast.success('Relatório PDF gerado com sucesso!');
    } catch (err) {
        console.error('Erro ao gerar PDF:', err);
        toast.error('Erro ao gerar o relatório PDF');
    }
}

const PAGINA = 60;
/** O motivo guardado sai no PDF como sempre; na tela vai em palavras curtas */
const motivo = (m: string) => m.startsWith('Cota da Carga Excedida') ? 'Passou da quantidade da lista'
    : m.startsWith('Roda não consta') ? 'Não está na lista da carga'
        : m.startsWith('Item não cadastrado') ? 'Não está no cadastro' : m;
const num = (n: number) => n.toLocaleString('pt-BR');

/** Certa, faltam 5, sobra 1 ou sem bipar */
const Situacao: React.FC<{ bipado: number; certo: number }> = ({ bipado, certo }) => (
    bipado === 0 ? <span>Sem bipar</span>
        : bipado === certo ? <span className="mk-cer"><Check size={17} strokeWidth={3} />Certa</span>
            : bipado > certo ? <span className="mk-warn"><AlertTriangle size={16} />Sobra {num(bipado - certo)}</span>
                : <span className="mk-warn"><AlertTriangle size={16} />{certo - bipado === 1 ? 'Falta' : 'Faltam'} {num(certo - bipado)}</span>
);

const Passos: React.FC<{ valor: number; nome: string; onMuda: (delta: number) => void; onAbrir?: () => void }> = ({ valor, nome, onMuda, onAbrir }) => (
    <div className="mk-stp">
        <button type="button" onClick={() => onMuda(-1)} disabled={valor === 0} aria-label={`Tirar uma de ${nome}`}><Minus size={20} /></button>
        {onAbrir
            ? <button type="button" onClick={onAbrir} aria-label={`${valor} bipadas, mudar`}>{valor}</button>
            : <strong>{valor}</strong>}
        <button type="button" onClick={() => onMuda(1)} aria-label={`Somar uma em ${nome}`}><Plus size={20} /></button>
    </div>
);

const Foto: React.FC<{ item?: StockItem | null }> = ({ item }) => (
    item ? <Thumb descricao={item.descricao} codigo={item.codigo} /> : <span className="mk-th mk-noimg"><ImageOff size={24} /></span>
);

export const ConferenceModule: React.FC<ConferenceModuleProps> = ({ onBackToMenu, onNavigate }) => {
    const [subMode, setSubMode] = useState<SubMode>('carga-cm');
    // Última roda bipada, em destaque no topo. Na carga guarda a linha da lista; "fora" é o que não bateu com nada
    const [ultima, setUltima] = useState<{ modo: SubMode; id: string; fora?: boolean } | null>(null);
    const [confirmar, setConfirmar] = useState<ConfirmDialogConfig | null>(null);
    const [maisAberto, setMaisAberto] = useState(false);
    const [menuAberto, setMenuAberto] = useState(false);
    const [itemAberto, setItemAberto] = useState<string | null>(null);
    const [buscaAberta, setBuscaAberta] = useState(false);
    const [baixando, setBaixando] = useState(true);
    const [limite, setLimite] = useState(PAGINA);
    const fimDaLista = useRef<HTMLDivElement>(null);
    const tabela = useTabela();
    const [isTouch] = useState(isTouchDevice);

    // -------------------------------------------------------------
    // ESTADO DE ESTOQUE SUPABASE & HISTÓRICO DE VÍNCULOS
    // -------------------------------------------------------------
    const [stock, setStock] = useState<StockItem[]>([]);
    const [scannedMap, setScannedMap] = useState<Record<string, number>>(() => {
        const saved = localStorage.getItem('@MK_CONFERENCE_READINGS');
        if (saved) {
            try { return JSON.parse(saved); } catch (e) { return {}; }
        }
        return {};
    });

    // Mapeamento Histórico Permanente (Ex: { "COD_BIPADO": "CODIGO_ESTOQUE" })
    const [codeMappings, setCodeMappings] = useState<Record<string, string>>(() => {
        const saved = localStorage.getItem('@MK_WHEEL_CODE_MAPPINGS');
        if (saved) {
            try { 
                const parsed = JSON.parse(saved); 
                return cleanUpBadMappings(parsed);
            } catch (e) { return {}; }
        }
        return {};
    });

    // -------------------------------------------------------------
    // ESTADO PARA CARGA DE CM (OPÇÃO 1)
    // -------------------------------------------------------------
    const [cargaItems, setCargaItems] = useState<CargaItem[]>(() => {
        const saved = localStorage.getItem('@MK_CARGA_CM_ITEMS_LIST');
        if (saved) {
            try { return JSON.parse(saved); } catch (e) { return []; }
        }
        return parseCargaText(SAMPLE_CURITIBA_CM, 'CURITIBA P CM');
    });
    const [cargaDocName, setCargaDocName] = useState<string>(() => {
        return localStorage.getItem('@MK_CARGA_CM_DOCNAME') || 'CAMINHAO DO DIA (Curitiba p CM)';
    });

    // Estado do Modal de Exportação em PDF
    const [isExportModalOpen, setIsExportModalOpen] = useState(false);

    const handleExportClick = () => {
        if (cargaItems.length === 0) {
            toast.error('Nenhuma carga importada para exportar');
            return;
        }
        setIsExportModalOpen(true);
    };

    const [vinculosAbertos, setVinculosAbertos] = useState(false);
    const [mappingSearchTerm, setMappingSearchTerm] = useState('');
    const [isCloudSyncing, setIsCloudSyncing] = useState(false);

    // -------------------------------------------------------------
    // MODAIS DE IMPORTAÇÃO, ADIÇÃO MANUAL, PRÉVIA E VINCULAÇÃO
    // -------------------------------------------------------------
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
    const [importPreviewItems, setImportPreviewItems] = useState<ImportPreviewItem[]>([]);
    const [pendingDocName, setPendingDocName] = useState<string>('');
    const [stockSelectorRowId, setStockSelectorRowId] = useState<string | null>(null);
    const [previewSearchTerm, setPreviewSearchTerm] = useState<string>('');

    const [isAddLineModalOpen, setIsAddLineModalOpen] = useState(false);
    const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
    const [linkingTargetItem, setLinkingTargetItem] = useState<CargaItem | null>(null);
    const [stockSearchTerm, setStockSearchTerm] = useState('');
    const [pasteText, setPasteText] = useState('');

    // Formulário manual para adicionar item à carga CM
    const [newItemDesc, setNewItemDesc] = useState('');
    const [newItemCliente, setNewItemCliente] = useState('');
    const [newItemQtd, setNewItemQtd] = useState(1);

    // -------------------------------------------------------------
    // ESTADOS COMPARTILHADOS (INPUT, MODAIS, SOM)
    // -------------------------------------------------------------
    const [inputValue, setInputValue] = useState('');
    const [scanError, setScanError] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [activeFilter, setActiveFilter] = useState<FilterStatus>('todos');
    const [isManualAddOpen, setIsManualAddOpen] = useState(false);
    const [isCameraOpen, setIsCameraOpen] = useState(false);

    // Lista de leituras erradas / não previstas na conferência
    const [unmatchedScans, setUnmatchedScans] = useState<UnmatchedScan[]>(() => {
        const saved = localStorage.getItem('@MK_CARGA_CM_UNMATCHED_SCANS');
        if (saved) {
            try { return JSON.parse(saved); } catch (e) { return []; }
        }
        return [];
    });

    useEffect(() => {
        localStorage.setItem('@MK_CARGA_CM_UNMATCHED_SCANS', JSON.stringify(unmatchedScans));
    }, [unmatchedScans]);

    const addUnmatchedScan = (code: string, reason: string) => {
        setUnmatchedScans(prev => {
            const existingIndex = prev.findIndex(item => item.code === code);
            const now = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            if (existingIndex !== -1) {
                const updated = [...prev];
                updated[existingIndex] = {
                    ...updated[existingIndex],
                    count: updated[existingIndex].count + 1,
                    timestamp: now,
                    reason
                };
                return updated;
            } else {
                return [
                    {
                        id: `err_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                        code,
                        reason,
                        timestamp: now,
                        count: 1
                    },
                    ...prev
                ];
            }
        });
    };

    const handleRemoveUnmatchedScan = (id: string) => {
        setUnmatchedScans(prev => prev.filter(i => i.id !== id));
        toast.success('Leitura errada removida da lista');
    };

    const handleClearAllUnmatchedScans = () => {
        setUnmatchedScans([]);
        toast.success('Lista de erros limpa com sucesso');
    };

    const inputRef = useRef<HTMLInputElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const successSound = useRef<HTMLAudioElement | null>(null);
    const errorSound = useRef<HTMLAudioElement | null>(null);

    // Carregar estoque Supabase
    useEffect(() => {
        successSound.current = new Audio('/sounds/success.mp3');
        errorSound.current = new Audio('/sounds/error.mp3');
        if (successSound.current) successSound.current.load();
        if (errorSound.current) errorSound.current.load();

        const fetchStock = async () => {
            try {
                const data = await getInventory();
                if (data && data.length > 0) {
                    setStock(data as StockItem[]);
                }
            } catch (err) {
                console.error('Erro ao buscar estoque', err);
            } finally {
                setBaixando(false);
            }
        };
        fetchStock();
    }, []);

    // Sincronização inicial com o Supabase (Mapeamentos de Código + Lista Ativa da Carga CM)
    useEffect(() => {
        async function syncCloudOnMount() {
            setIsCloudSyncing(true);
            try {
                // 1. Buscar vínculos do Supabase
                const cloudMappings = await getCloudCargaCodeMappings();
                if (Object.keys(cloudMappings).length > 0) {
                    setCodeMappings(prev => {
                        const merged = cleanUpBadMappings({ ...prev, ...cloudMappings });
                        localStorage.setItem('@MK_WHEEL_CODE_MAPPINGS', JSON.stringify(merged));
                        return merged;
                    });
                }

                // 2. Buscar lista ativa da carga CM do Supabase (PC -> Celular)
                const cloudCarga = await getCloudCargaItems();
                if (cloudCarga && cloudCarga.items.length > 0) {
                    setCargaItems(cloudCarga.items);
                    setCargaDocName(cloudCarga.docName);
                    localStorage.setItem('@MK_CARGA_CM_ITEMS_LIST', JSON.stringify(cloudCarga.items));
                    localStorage.setItem('@MK_CARGA_CM_DOCNAME', cloudCarga.docName);
                }
            } catch (e) {
                console.warn('Erro na sincronização inicial do Supabase:', e);
            } finally {
                setIsCloudSyncing(false);
            }
        }
        syncCloudOnMount();
    }, []);

    // Persistência de Mapeamentos e Bipagens
    useEffect(() => {
        localStorage.setItem('@MK_CONFERENCE_READINGS', JSON.stringify(scannedMap));
    }, [scannedMap]);

    useEffect(() => {
        localStorage.setItem('@MK_WHEEL_CODE_MAPPINGS', JSON.stringify(codeMappings));
    }, [codeMappings]);

    useEffect(() => {
        localStorage.setItem('@MK_CARGA_CM_ITEMS_LIST', JSON.stringify(cargaItems));
        localStorage.setItem('@MK_CARGA_CM_DOCNAME', cargaDocName);
    }, [cargaItems, cargaDocName]);

    const janelaAberta = menuAberto || maisAberto || vinculosAbertos || itemAberto !== null || confirmar !== null;

    // Leitor físico: vale mesmo sem o campo ativo (depois de tocar num botão ou rolar a lista)
    const podeBipar = !janelaAberta && !isManualAddOpen && !isCameraOpen && !isImportModalOpen && !isPreviewModalOpen && !isAddLineModalOpen && !isLinkModalOpen && !isExportModalOpen;
    useHardwareScanner({ enabled: podeBipar, value: inputValue, onChange: setInputValue, onScan: code => handleScan(undefined, code) });

    // Auto-foco inteligente (apenas quando no topo da página para evitar pulos de scroll)
    useEffect(() => {
        if (podeBipar && !isTouch) {
            const focusInput = () => {
                if (window.scrollY > 120) return;
                if (document.activeElement?.tagName !== 'INPUT' || document.activeElement === inputRef.current) {
                    inputRef.current?.focus({ preventScroll: true });
                }
            };
            focusInput();
            const interval = setInterval(focusInput, 1000);
            return () => clearInterval(interval);
        }
    }, [subMode, podeBipar, isTouch]);

    // -------------------------------------------------------------
    // LÓGICA DE ESCANEAMENTO INTELIGENTE (COM ACABAMENTOS E VÍNCULOS)
    // -------------------------------------------------------------
    const handleScan = (e?: React.FormEvent, lido?: string) => {
        e?.preventDefault();
        const code = (lido ?? inputValue).trim();
        if (!code) return;

        if (subMode === 'estoque') {
            addEstoqueCount(code, 1);
        } else if (subMode === 'carga-cm') {
            addCargaCount(code, 1);
        }
        setInputValue('');
    };

    const addEstoqueCount = (code: string, qty: number = 1) => {
        const itemExists = stock.some(s => isWheelMatch(code, s.descricao, s.codigo, codeMappings));
        setScannedMap(prev => ({ ...prev, [code]: (prev[code] || 0) + qty }));
        setUltima({ modo: 'estoque', id: code, fora: !itemExists });

        if (itemExists) {
            playSuccess();
            toast.success(`Conferido: ${code} (+${qty})`, { duration: 1200 });
        } else {
            triggerError();
            addUnmatchedScan(code, 'Item não cadastrado no banco de estoque');
            toast.error(`Item não cadastrado no estoque: ${code}`, { duration: 2000 });
        }
    };

    const addCargaCount = (code: string, qty: number = 1) => {
        const stockMatch = rodaVinculada(code, stock, codeMappings) ||
                           findStockMatchForItem(code, code, stock, codeMappings) ||
                           stock.find(s => isWheelMatch(code, s.descricao, s.codigo, codeMappings));
        const codeToMatch = stockMatch ? stockMatch.descricao : code;
        // O texto da linha pode não parecer com a roda: se ela foi vinculada, vale o vínculo
        const ehDaLinha = (item: CargaItem) => isWheelMatch(codeToMatch, item.descricao, item.codigo, codeMappings)
            || (!!stockMatch && rodaVinculada(item.descricao, stock, codeMappings)?.codigo === stockMatch.codigo);

        // 1ª Passada: Buscar item que ainda não atingiu a quantidade esperada
        const matchingIndex = cargaItems.findIndex(item => {
            return ehDaLinha(item) && item.qtdConferida < item.qtdEsperada;
        });

        if (matchingIndex !== -1) {
            const targetItem = cargaItems[matchingIndex];
            updateCargaItemQty(targetItem.id, targetItem.qtdConferida + qty);
            setUltima({ modo: 'carga-cm', id: targetItem.id });
            playSuccess();
            toast.success(`Lida: ${targetItem.descricao} (+${qty})`, { duration: 1500 });
        } else {
            // 2ª Passada: Se já atingiu a cota de todos os clientes com essa roda/acabamento
            const fallbackIndex = cargaItems.findIndex(item => {
                return ehDaLinha(item);
            });

            if (fallbackIndex !== -1) {
                const targetItem = cargaItems[fallbackIndex];
                updateCargaItemQty(targetItem.id, targetItem.qtdConferida + qty);
                setUltima({ modo: 'carga-cm', id: targetItem.id });
                playSuccess();
                addUnmatchedScan(code, `Cota da Carga Excedida (${targetItem.descricao})`);
                toast(`Passou da quantidade da lista: ${targetItem.descricao} (+${qty})`, { duration: 2500 });
            } else {
                setUltima({ modo: 'carga-cm', id: code, fora: true });
                triggerError();
                addUnmatchedScan(code, 'Roda não consta no manifesto da Carga CM');
                toast.error(`Não está na lista da carga: ${code}`, { duration: 2500 });
            }
        }
    };

    const updateCargaItemQty = (id: string, newQty: number) => {
        const currentScroll = window.scrollY;
        const targetQty = Math.max(0, newQty);
        setCargaItems(prev => prev.map(item => {
            if (item.id === id) {
                return { ...item, qtdConferida: targetQty };
            }
            return item;
        }));
        updateCloudCargaItemQty(id, targetQty);
        requestAnimationFrame(() => {
            window.scrollTo({ top: currentScroll, behavior: 'instant' as ScrollBehavior });
        });
    };

    const updateEstoqueQty = (codigo: string, delta: number) => {
        const currentScroll = window.scrollY;
        setScannedMap(prev => ({ ...prev, [codigo]: Math.max(0, (prev[codigo] || 0) + delta) }));
        requestAnimationFrame(() => {
            window.scrollTo({ top: currentScroll, behavior: 'instant' as ScrollBehavior });
        });
    };

    const deleteCargaItemRow = (id: string) => {
        const currentScroll = window.scrollY;
        setCargaItems(prev => {
            const next = prev.filter(i => i.id !== id);
            saveCloudCargaItems(next, cargaDocName);
            return next;
        });
        toast.success('Linha removida da lista');
        requestAnimationFrame(() => {
            window.scrollTo({ top: currentScroll, behavior: 'instant' as ScrollBehavior });
        });
    };

    // -------------------------------------------------------------
    // SALVAR VÍNCULO NO HISTÓRICO PERMANENTE
    // -------------------------------------------------------------
    const handleSaveCodeLink = (stockItem: StockItem) => {
        if (!linkingTargetItem) return;

        const cargoDescKey = linkingTargetItem.descricao.toUpperCase().trim();

        const updated = cleanUpBadMappings({
            ...codeMappings,
            [cargoDescKey]: stockItem.codigo
        });

        setCodeMappings(updated);
        localStorage.setItem('@MK_WHEEL_CODE_MAPPINGS', JSON.stringify(updated));
        
        // Persistir no Supabase
        saveCloudCargaCodeMapping(cargoDescKey, stockItem.codigo, stockItem.descricao);

        setIsLinkModalOpen(false);
        setLinkingTargetItem(null);
        setStockSearchTerm('');

        toast.success(`Vínculo salvo: ${stockItem.codigo}`);
    };

    const handleRemoveLink = async (item: CargaItem) => {
        const key = item.descricao.toUpperCase().trim();
        const newMap = { ...codeMappings };
        delete newMap[key];
        setCodeMappings(newMap);
        localStorage.setItem('@MK_WHEEL_CODE_MAPPINGS', JSON.stringify(newMap));
        
        await deleteCloudCargaCodeMapping(key);
        toast.success(`Vínculo removido para ${item.descricao}`);
    };

    const handleDeleteMapping = async (docText: string) => {
        const key = docText.toUpperCase().trim();
        const updated = { ...codeMappings };
        delete updated[key];
        setCodeMappings(updated);
        localStorage.setItem('@MK_WHEEL_CODE_MAPPINGS', JSON.stringify(updated));
        
        await deleteCloudCargaCodeMapping(key);
        toast.success(`Vínculo removido: ${docText}`);
    };

    const handleClearAllMappings = async () => {
        setCodeMappings({});
        localStorage.removeItem('@MK_WHEEL_CODE_MAPPINGS');
        await clearAllCloudCargaCodeMappings();
        toast.success('Vínculos apagados');
    };

    const pedirApagarVinculos = () => setConfirmar({
        title: 'Apagar todos os vínculos?', message: 'O app esquece todas as rodas vinculadas, em todos os aparelhos.',
        actions: [{ label: 'Apagar todos', variant: 'danger', icon: <Trash2 size={19} />, onClick: handleClearAllMappings }, { label: 'Voltar', onClick: () => {} }],
    });

    const playSuccess = () => {
        if (successSound.current) {
            successSound.current.currentTime = 0;
            successSound.current.play().catch(() => {});
        }
    };

    const triggerError = () => {
        setScanError(true);
        setTimeout(() => setScanError(false), 400);
        if (errorSound.current) {
            errorSound.current.currentTime = 0;
            errorSound.current.play().catch(() => {});
        }
    };

    // -------------------------------------------------------------
    // OPERAÇÕES DE ZERAR E ADICIONAR NOVA CARGA
    // -------------------------------------------------------------
    const handleZerarBipagensCarga = () => {
        setConfirmar({
            title: 'Zerar os bipes?', message: 'A lista da carga continua. Só o que já foi bipado volta a zero.',
            actions: [{
                label: 'Zerar os bipes', variant: 'danger', icon: <RotateCcw size={19} />,
                onClick: () => {
                    setCargaItems(prev => prev.map(i => ({ ...i, qtdConferida: 0 })));
                    toast.success('Bipes zerados');
                },
            }, { label: 'Voltar', onClick: () => {} }],
        });
    };

    const handleNovaCargaLimparTudo = () => {
        setConfirmar({
            title: 'Começar uma nova carga?', message: 'Apaga a lista de agora e o que já foi bipado, em todos os aparelhos.',
            actions: [{
                label: 'Apagar e começar outra', variant: 'danger', icon: <Trash2 size={19} />,
                onClick: () => {
                    setCargaItems([]);
                    setUltima(null);
                    setCargaDocName('Nova Carga CM');
                    localStorage.removeItem('@MK_CARGA_CM_ITEMS_LIST');
                    localStorage.removeItem('@MK_CARGA_CM_DOCNAME');
                    clearCloudCargaItems();
                    setIsImportModalOpen(true);
                    toast.success('Lista apagada');
                },
            }, { label: 'Voltar', onClick: () => {} }],
        });
    };

    const handleAddManualItemToCarga = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newItemDesc.trim()) {
            toast.error('Informe a descrição/modelo da roda');
            return;
        }

        const newItem: CargaItem = {
            id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            codigo: extractModelCode(newItemDesc),
            descricao: newItemDesc.trim(),
            cliente: newItemCliente.trim() || 'Estoque',
            qtdEsperada: Math.max(1, newItemQtd),
            qtdConferida: 0,
            destino: 'CURITIBA P CM'
        };

        setCargaItems(prev => {
            const next = [...prev, newItem];
            saveCloudCargaItems(next, cargaDocName);
            return next;
        });
        setIsAddLineModalOpen(false);
        setNewItemDesc('');
        setNewItemCliente('');
        setNewItemQtd(1);
        toast.success(`Roda adicionada: ${newItem.descricao}`);
    };

    // -------------------------------------------------------------
    // ETAPA 1: LER E EXTRAIR DOCUMENTO -> PASSA PARA A PRÉVIA DE VALIDAÇÃO
    // -------------------------------------------------------------
    const processExtractedTextToPreview = (rawText: string, docName: string) => {
        const parsed = parseCargaText(rawText, 'CURITIBA P CM');
        if (parsed.length === 0) {
            toast.error('Nenhuma roda reconhecida. Veja o arquivo ou o texto.');
            return;
        }

        // Criar lista da prévia tentando relacionar cada item com o estoque DB
        const previewList: ImportPreviewItem[] = parsed.map(item => {
            const stockMatch = findStockMatchForItem(item.descricao, item.codigo, stock, codeMappings);

            return {
                id: item.id,
                rawDesc: item.descricao,
                cliente: item.cliente,
                qtdEsperada: item.qtdEsperada,
                selectedStock: stockMatch
            };
        });

        setImportPreviewItems(previewList);
        setPendingDocName(docName);
        setIsImportModalOpen(false);
        setIsPreviewModalOpen(true);
        toast.success(`${parsed.length} linhas lidas`);
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const docName = file.name;

        try {
            let textContent = '';

            if (file.name.toLowerCase().endsWith('.docx')) {
                textContent = await extractDocxText(file);
            } else if (file.name.toLowerCase().endsWith('.xlsx') || file.name.toLowerCase().endsWith('.xls') || file.name.toLowerCase().endsWith('.csv')) {
                const buffer = await file.arrayBuffer();
                const wb = XLSX.read(buffer, { type: 'array' });
                const wsname = wb.SheetNames[0];
                const ws = wb.Sheets[wsname];
                textContent = XLSX.utils.sheet_to_txt(ws);
            } else {
                textContent = await file.text();
            }

            if (!textContent.trim()) {
                toast.error('Não foi possível ler texto do arquivo.');
                return;
            }

            processExtractedTextToPreview(textContent, docName);
        } catch (err) {
            console.error(err);
            toast.error('Erro ao processar arquivo.');
        }

        e.target.value = '';
    };

    const handlePasteImport = () => {
        if (!pasteText.trim()) {
            toast.error('Cole o texto da lista primeiro.');
            return;
        }
        processExtractedTextToPreview(pasteText, 'Texto Colado (Curitiba p CM)');
        setPasteText('');
    };

    const handleLoadSample = () => {
        processExtractedTextToPreview(SAMPLE_CURITIBA_CM, 'CAMINHAO DO DIA (Curitiba p CM)');
    };

    // -------------------------------------------------------------
    // ETAPA 2: AÇÕES NA TABELA DE PRÉVIA / CONFERÊNCIA DA IMPORTAÇÃO
    // -------------------------------------------------------------
    const handleUpdatePreviewQty = (id: string, newQty: number) => {
        setImportPreviewItems(prev => prev.map(p => p.id === id ? { ...p, qtdEsperada: Math.max(1, newQty) } : p));
    };

    const handleRemovePreviewRow = (id: string) => {
        setImportPreviewItems(prev => prev.filter(p => p.id !== id));
    };

    const handleSelectStockForPreviewRow = (rowId: string, stockItem: StockItem | null) => {
        setImportPreviewItems(prev => prev.map(p => {
            if (p.id === rowId) {
                return { ...p, selectedStock: stockItem };
            }
            return p;
        }));
        setStockSelectorRowId(null);
        setPreviewSearchTerm('');
    };

    const handleAddBlankPreviewRow = () => {
        const newItem: ImportPreviewItem = {
            id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            rawDesc: 'NOVA RODA',
            cliente: 'Estoque',
            qtdEsperada: 1,
            selectedStock: null
        };
        setImportPreviewItems(prev => [...prev, newItem]);
    };

    const handleConfirmImportPreview = () => {
        if (importPreviewItems.length === 0) {
            toast.error('Nenhum item na lista para confirmar.');
            return;
        }

        const newMappings = { ...codeMappings };

        const finalCargaItems: CargaItem[] = importPreviewItems.map(p => {
            const stockItem = p.selectedStock;

            // Se o usuário associou uma roda do estoque DB, cria a chave persistente
            if (stockItem) {
                const rawKey = p.rawDesc.toUpperCase().trim();
                newMappings[rawKey] = stockItem.codigo;
            }

            const finalDesc = stockItem ? stockItem.descricao : p.rawDesc;
            const finalCode = stockItem ? stockItem.codigo : extractModelCode(p.rawDesc);

            return {
                id: p.id,
                codigo: finalCode,
                descricao: finalDesc,
                cliente: p.cliente,
                qtdEsperada: p.qtdEsperada,
                qtdConferida: 0,
                destino: 'CURITIBA P CM'
            };
        });

        // Salvar mapeamentos persistentes local + Supabase
        const cleaned = cleanUpBadMappings(newMappings);
        setCodeMappings(cleaned);
        localStorage.setItem('@MK_WHEEL_CODE_MAPPINGS', JSON.stringify(cleaned));

        for (const p of importPreviewItems) {
            if (p.selectedStock) {
                const rawKey = p.rawDesc.toUpperCase().trim();
                saveCloudCargaCodeMapping(rawKey, p.selectedStock.codigo, p.selectedStock.descricao);
            }
        }

        const docTitle = pendingDocName || cargaDocName;
        setCargaItems(finalCargaItems);
        setCargaDocName(docTitle);
        setIsPreviewModalOpen(false);

        // Salvar itens da carga no Supabase para sincronização PC -> Celular
        saveCloudCargaItems(finalCargaItems, docTitle);

        toast.success(`Carga pronta: ${finalCargaItems.length} linhas`);
    };

    // -------------------------------------------------------------
    // CÁLCULOS E ESTATÍSTICAS
    // -------------------------------------------------------------
    const cargaStats = useMemo(() => {
        let totalDoc = cargaItems.reduce((acc, i) => acc + i.qtdEsperada, 0);
        let totalConferidos = cargaItems.reduce((acc, i) => acc + i.qtdConferida, 0);
        let okCount = 0;
        let divergentesCount = 0;
        let pendentesCount = 0;

        cargaItems.forEach(item => {
            if (item.qtdConferida === item.qtdEsperada && item.qtdEsperada > 0) okCount++;
            else if (item.qtdConferida > 0 && item.qtdConferida !== item.qtdEsperada) divergentesCount++;
            else if (item.qtdConferida === 0) pendentesCount++;
        });

        return { totalDoc, totalConferidos, okCount, divergentesCount, pendentesCount };
    }, [cargaItems]);

    const estoqueList = useMemo(() => {
        const allCodes = new Set([...stock.map(s => s.codigo), ...Object.keys(scannedMap)]);
        const stockMap = new Map<string, StockItem>(stock.map(s => [s.codigo, s]));

        return Array.from(allCodes).map(codigo => {
            const stockItem = stockMap.get(codigo);
            const qtdSistema = stockItem ? stockItem.quantidade : 0;
            const qtdConferida = scannedMap[codigo] || 0;
            const descricao = stockItem ? stockItem.descricao : 'Item Não Cadastrado';
            const local = stockItem ? stockItem.local : '---';

            let status: 'ok' | 'divergente' | 'sobra' | 'pendente' = 'pendente';
            if (qtdConferida === 0) {
                status = 'pendente';
            } else if (qtdConferida === qtdSistema) {
                status = 'ok';
            } else if (qtdConferida > qtdSistema || !stockItem) {
                status = 'sobra';
            } else {
                status = 'divergente';
            }

            return { codigo, descricao, local, qtdSistema, qtdConferida, status };
        });
    }, [stock, scannedMap]);

    const estoqueStats = useMemo(() => {
        let totalItems = stock.length;
        let totalConferidos = 0;
        let okCount = 0;
        let divergentesCount = 0;
        let pendentesCount = 0;

        estoqueList.forEach(item => {
            if (item.qtdConferida > 0) totalConferidos++;
            if (item.status === 'ok') okCount++;
            if (item.status === 'divergente' || item.status === 'sobra') divergentesCount++;
            if (item.status === 'pendente') pendentesCount++;
        });

        return { totalItems, totalConferidos, okCount, divergentesCount, pendentesCount };
    }, [stock, estoqueList]);

    const filteredCodeMappings = useMemo(() => {
        const entries = Object.entries(codeMappings) as [string, string][];
        if (!mappingSearchTerm.trim()) return entries;
        const term = mappingSearchTerm.toUpperCase().trim();
        return entries.filter(([docText, stockCode]) => {
            const stockDesc = stock.find(s => s.codigo === stockCode)?.descricao || '';
            return docText.toUpperCase().includes(term) || stockCode.toUpperCase().includes(term) || stockDesc.toUpperCase().includes(term);
        });
    }, [codeMappings, stock, mappingSearchTerm]);

    const filteredCargaList = useMemo(() => {
        return cargaItems.filter(item => {
            if (searchTerm) {
                const match = isWheelMatch(searchTerm, item.descricao, item.codigo, codeMappings) ||
                              item.cliente.toUpperCase().includes(searchTerm.toUpperCase().trim());
                if (!match) return false;
            }
            if (activeFilter === 'ok') return item.qtdConferida === item.qtdEsperada && item.qtdEsperada > 0;
            if (activeFilter === 'divergentes') return item.qtdConferida > 0 && item.qtdConferida !== item.qtdEsperada;
            if (activeFilter === 'pendentes') return item.qtdConferida === 0;
            return true;
        });
    }, [cargaItems, searchTerm, activeFilter, codeMappings]);

    const filteredEstoqueList = useMemo(() => {
        return estoqueList.filter(item => {
            if (searchTerm) {
                const match = isWheelMatch(searchTerm, item.descricao, item.codigo, codeMappings) ||
                              item.local.toUpperCase().includes(searchTerm.toUpperCase().trim());
                if (!match) return false;
            }
            if (activeFilter === 'ok') return item.status === 'ok';
            if (activeFilter === 'divergentes') return item.status === 'divergente' || item.status === 'sobra';
            if (activeFilter === 'pendentes') return item.status === 'pendente';
            return true;
        });
    }, [estoqueList, searchTerm, activeFilter, codeMappings]);

    // Filtragem de estoque para modal de vinculação
    const filteredStockForLink = useMemo(() => {
        if (!stockSearchTerm.trim()) return stock.slice(0, 15);
        return stock.filter(s => {
            return matchesSearchTerms(stockSearchTerm.trim().split(/\s+/), s.descricao || '', t => isMatchSearchQuery(s.descricao, t) || isMatchSearchQuery(s.codigo, t));
        }).slice(0, 30);
    }, [stock, stockSearchTerm]);

    // Filtragem de estoque para modal de prévia
    const filteredStockForPreview = useMemo(() => {
        if (!previewSearchTerm.trim()) return stock.slice(0, 15);
        return stock.filter(s => {
            return matchesSearchTerms(previewSearchTerm.trim().split(/\s+/), s.descricao || '', t => isMatchSearchQuery(s.descricao, t) || isMatchSearchQuery(s.codigo, t));
        }).slice(0, 30);
    }, [stock, previewSearchTerm]);

    // Exportação Excel
    const handleExportCargaExcel = () => {
        if (cargaItems.length === 0) {
            toast.error('Nenhum dado para exportar');
            return;
        }

        const dataToExport = cargaItems.map(item => ({
            'Item / Roda': item.descricao,
            'Código Modelo': item.codigo,
            'Cliente / Observação': item.cliente,
            'Qtd Esperada (Doc)': item.qtdEsperada,
            'Qtd Bipada': item.qtdConferida,
            'Diferença': item.qtdConferida - item.qtdEsperada,
            'Status Carga': item.qtdConferida === item.qtdEsperada ? 'OK' :
                           item.qtdConferida > item.qtdEsperada ? 'SOBRA / EXTRA' :
                           item.qtdConferida > 0 ? 'INCOMPLETO' : 'PENDENTE'
        }));

        const ws = XLSX.utils.json_to_sheet(dataToExport);
        ws['!cols'] = [
            { wch: 35 }, { wch: 15 }, { wch: 30 }, { wch: 18 }, { wch: 16 }, { wch: 12 }, { wch: 18 }
        ];

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Conferência Carga CM");

        const dateStr = new Date().toISOString().split('T')[0];
        XLSX.writeFile(wb, `conferencia_carga_CM_${dateStr}.xlsx`);
        toast.success('Relatório da Carga CM exportado!');
    };

    const handleExportEstoqueExcel = () => {
        if (estoqueList.length === 0) {
            toast.error('Nenhum dado para exportar');
            return;
        }

        const dataToExport = estoqueList.map(item => ({
            'Código': item.codigo,
            'Descrição': item.descricao,
            'Local': item.local,
            'Qtd Sistema': item.qtdSistema,
            'Qtd Conferida': item.qtdConferida,
            'Diferença': item.qtdConferida - item.qtdSistema,
            'Status Estoque': item.status === 'ok' ? 'OK' :
                              item.status === 'sobra' ? 'SOBRA / EXTRA' :
                              item.status === 'divergente' ? 'FALTANDO' : 'PENDENTE'
        }));

        const ws = XLSX.utils.json_to_sheet(dataToExport);
        ws['!cols'] = [
            { wch: 18 }, { wch: 45 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 18 }
        ];

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Conferência Estoque");

        const dateStr = new Date().toISOString().split('T')[0];
        XLSX.writeFile(wb, `conferencia_estoque_${dateStr}.xlsx`);
        toast.success('Relatório de Estoque exportado!');
    };

    // -------------------------------------------------------------
    // TELA
    // -------------------------------------------------------------
    const naCarga = subMode === 'carga-cm';
    const erros = unmatchedScans.reduce((n, e) => n + e.count, 0);
    const vendoErros = naCarga && activeFilter === 'erros';
    const total = naCarga ? filteredCargaList.length : filteredEstoqueList.length;
    const temMais = !vendoErros && limite < total;

    // O estoque tem mais de mil códigos: a lista cresce ao rolar
    useEffect(() => { setLimite(PAGINA); }, [subMode, activeFilter, searchTerm]);
    useEffect(() => {
        const el = fimDaLista.current;
        if (!el) return;
        const io = new IntersectionObserver(e => { if (e[0].isIntersecting) setLimite(l => l + PAGINA); }, { rootMargin: '800px' });
        io.observe(el);
        return () => io.disconnect();
    }, [temMais, limite]);

    const trocarModo = (modo: SubMode) => {
        if (modo === subMode) return;
        setSubMode(modo);
        setActiveFilter('todos');
        setSearchTerm('');
        setBuscaAberta(false);
        window.scrollTo({ top: 0 });
    };
    const casar = (item: CargaItem) => rodaDaLinha(item, stock, codeMappings);
    const vincular = (item: CargaItem, busca: string) => { setLinkingTargetItem(item); setStockSearchTerm(busca); setIsLinkModalOpen(true); };
    const vincularLido = (code: string) => vincular({
        id: `err_link_${Date.now()}`, codigo: code, descricao: code, cliente: 'Leitura Incorreta', qtdEsperada: 1, qtdConferida: 0, destino: 'CURITIBA P CM',
    }, code);
    const enviarNuvem = async () => {
        const aviso = toast.loading('Enviando a lista');
        const ok = await saveCloudCargaItems(cargaItems, cargaDocName);
        if (ok) toast.success('Lista enviada para os outros aparelhos', { id: aviso });
        else toast.error('Não deu para enviar. Veja a internet e tente de novo.', { id: aviso });
    };
    const zerarEstoque = () => setConfirmar({
        title: 'Zerar a conferência do estoque?', message: 'Apaga tudo o que já foi bipado aqui. O estoque do sistema não muda.',
        actions: [{
            label: 'Zerar', variant: 'danger', icon: <RotateCcw size={19} />,
            onClick: () => {
                setScannedMap({});
                setUltima(null);
                localStorage.removeItem('@MK_CONFERENCE_READINGS');
                toast.success('Conferência zerada');
            },
        }, { label: 'Voltar', onClick: () => {} }],
    });
    const limparCodigo = (codigo: string) => setScannedMap(prev => { const n = { ...prev }; delete n[codigo]; return n; });

    const estoqueVazio = Object.keys(scannedMap).length === 0;
    const nav = (
        <ScanNav onCamera={() => setIsCameraOpen(true)} itens={[
            { nome: 'Início', icon: Home, onClick: onBackToMenu },
            { nome: 'Buscar', icon: Search, onClick: () => setIsManualAddOpen(true) },
            naCarga ? { nome: 'Importar', icon: Upload, onClick: () => setIsImportModalOpen(true) } : { nome: 'Zerar', icon: RotateCcw, onClick: zerarEstoque, disabled: estoqueVazio },
            { nome: 'Exportar', icon: Share2, onClick: naCarga ? handleExportClick : handleExportEstoqueExcel, disabled: naCarga && cargaItems.length === 0 },
        ]} />
    );
    const topo = (nome: string, Icon: LucideIcon, onClick: () => void, disabled = false) => (
        <button type="button" className="mk-ic mk-desk" onClick={onClick} disabled={disabled} aria-label={nome}><Icon size={21} /><span>{nome}</span></button>
    );

    const filtros: [FilterStatus, string, number][] = naCarga
        ? [['todos', 'Todas', cargaItems.length], ['ok', 'Certas', cargaStats.okCount], ['divergentes', 'Diferentes', cargaStats.divergentesCount], ['pendentes', 'Sem bipar', cargaStats.pendentesCount], ['erros', 'Com erro', erros]]
        : [['todos', 'Todas', estoqueList.length], ['ok', 'Certas', estoqueStats.okCount], ['divergentes', 'Diferentes', estoqueStats.divergentesCount], ['pendentes', 'Sem bipar', estoqueStats.pendentesCount]];
    const feito = naCarga ? cargaStats.totalConferidos : estoqueStats.totalConferidos;
    const meta = naCarga ? cargaStats.totalDoc : estoqueStats.totalItems;

    const cartaoUltima = () => {
        if (!ultima || ultima.modo !== subMode || (vendoErros && !tabela)) return null;
        if (ultima.fora) return (
            <div className="mk-alert mk-ult" role="status">
                <AlertTriangle size={28} />
                <div><b>{naCarga ? 'Não está na lista' : 'Não está no cadastro'}</b><small>{ultima.id}</small></div>
                <button type="button" onClick={() => vincularLido(ultima.id)}>Vincular</button>
            </div>
        );
        const linha = naCarga ? cargaItems.find(i => i.id === ultima.id) : undefined;
        const doEstoque = naCarga ? undefined : estoqueList.find(i => i.codigo === ultima.id);
        const roda = linha ? casar(linha) : stock.find(s => s.codigo === ultima.id);
        const nome = linha?.descricao ?? doEstoque?.descricao;
        if (!nome) return null;
        return (
            <div key={`${ultima.id}-${linha?.qtdConferida ?? doEstoque?.qtdConferida}`} className="mk-last mk-red mk-ult" role="status">
                <Stripes />
                <Foto item={roda} />
                <div>
                    <small>Última bipada</small>
                    <h2>{nome}</h2>
                    <small>{linha ? linha.cliente : `Local ${doEstoque?.local || '---'}`}</small>
                </div>
                <div className="mk-n"><strong>{linha?.qtdConferida ?? doEstoque?.qtdConferida}</strong><small>de {linha?.qtdEsperada ?? doEstoque?.qtdSistema}</small></div>
            </div>
        );
    };

    const botaoVincular = (item: CargaItem) => stock.length > 0 && (
        <button type="button" className="mk-tag mk-amb" onClick={() => vincular(item, item.codigo)}><LinkIcon size={17} />Vincular à roda do estoque</button>
    );
    const maisDaLinha = (item: CargaItem) => (
        <button type="button" className="mk-more" onClick={() => setItemAberto(item.id)} aria-label={`Opções de ${item.descricao}`}><MoreVertical size={21} /></button>
    );
    const limparLinha = (item: { codigo: string; descricao: string; qtdConferida: number }) => item.qtdConferida > 0 && (
        <button type="button" className="mk-more" onClick={() => limparCodigo(item.codigo)} aria-label={`Limpar os bipes de ${item.descricao}`}><Trash2 size={20} /></button>
    );
    const semLinhas = <div className="mk-empty"><span><SearchX size={44} /></span><h2>Nenhuma roda aqui</h2><p>Mude o filtro ou a busca.</p></div>;

    const listaCarga = () => {
        if (cargaItems.length === 0) return (
            <div className="mk-empty"><span><Truck size={44} /></span><h2>Nenhuma carga</h2><p>Importe a lista da CM para começar a conferir.</p>
                <button type="button" className="mk-go" onClick={() => setIsImportModalOpen(true)}><Upload size={21} />Importar lista</button></div>
        );
        if (filteredCargaList.length === 0) return semLinhas;
        const linhas = filteredCargaList.slice(0, limite).map(item => ({ item, roda: casar(item) }));
        if (tabela) return (
            <table className="mk-tb mk-tbc">
                <thead><tr><th>Roda</th><th>Cliente</th><th>Na lista</th><th>Bipado</th><th>Situação</th><th><span className="mk-sr">Opções</span></th></tr></thead>
                <tbody>{linhas.map(({ item, roda }) => (
                    <tr key={item.id}>
                        <td><div><Foto item={roda} /><div className="mk-rd"><b>{item.descricao}</b>{roda ? <span className="mk-cod">{roda.codigo}</span> : botaoVincular(item)}</div></div></td>
                        <td className="mk-word">{item.cliente}</td>
                        <td className="mk-big">{item.qtdEsperada}</td>
                        <td><Passos valor={item.qtdConferida} nome={item.descricao} onMuda={d => updateCargaItemQty(item.id, item.qtdConferida + d)} onAbrir={() => setItemAberto(item.id)} /></td>
                        <td className="mk-word"><Situacao bipado={item.qtdConferida} certo={item.qtdEsperada} /></td>
                        <td>{maisDaLinha(item)}</td>
                    </tr>
                ))}</tbody>
            </table>
        );
        return (
            <ul className="mk-li mk-cnt">{linhas.map(({ item, roda }) => (
                <li key={item.id}>
                    <Foto item={roda} />
                    <div className="mk-rd">
                        <div className="mk-rowhd mk-rh"><div><b>{item.descricao}</b>{roda && <span className="mk-cod">{roda.codigo}</span>}</div>{maisDaLinha(item)}</div>
                        {!roda && botaoVincular(item)}
                        <p><span><User size={15} />{item.cliente}</span></p>
                        <div>
                            <p><strong>{item.qtdConferida} de {item.qtdEsperada}</strong><Situacao bipado={item.qtdConferida} certo={item.qtdEsperada} /></p>
                            <Passos valor={item.qtdConferida} nome={item.descricao} onMuda={d => updateCargaItemQty(item.id, item.qtdConferida + d)} onAbrir={() => setItemAberto(item.id)} />
                        </div>
                    </div>
                </li>
            ))}</ul>
        );
    };

    const listaEstoque = () => {
        if (stock.length === 0 && baixando) return <div role="status" aria-label="Baixando o estoque">{[0, 1, 2, 3].map(i => <div key={i} className="mk-skel" style={{ height: 112 }} />)}</div>;
        if (filteredEstoqueList.length === 0) return semLinhas;
        const linhas = filteredEstoqueList.slice(0, limite);
        if (tabela) return (
            <table className="mk-tb mk-tbc">
                <thead><tr><th>Roda</th><th>Local</th><th>No sistema</th><th>Bipado</th><th>Situação</th><th><span className="mk-sr">Limpar</span></th></tr></thead>
                <tbody>{linhas.map(item => (
                    <tr key={item.codigo}>
                        <td><div><Thumb descricao={item.descricao} codigo={item.codigo} /><div className="mk-rd"><b>{item.descricao}</b><span className="mk-cod">{item.codigo}</span></div></div></td>
                        <td className="mk-word">{item.local}</td>
                        <td className="mk-big">{item.qtdSistema}</td>
                        <td><Passos valor={item.qtdConferida} nome={item.descricao} onMuda={d => updateEstoqueQty(item.codigo, d)} /></td>
                        <td className="mk-word"><Situacao bipado={item.qtdConferida} certo={item.qtdSistema} /></td>
                        <td>{limparLinha(item)}</td>
                    </tr>
                ))}</tbody>
            </table>
        );
        return (
            <ul className="mk-li mk-cnt">{linhas.map(item => (
                <li key={item.codigo}>
                    <Thumb descricao={item.descricao} codigo={item.codigo} />
                    <div className="mk-rd">
                        <div className="mk-rowhd mk-rh"><div><b>{item.descricao}</b><span className="mk-cod">{item.codigo}</span></div>{limparLinha(item)}</div>
                        <p><span><MapPin size={15} className="mk-pin" />{item.local}</span></p>
                        <div>
                            <p><strong>{item.qtdConferida} de {item.qtdSistema}</strong><Situacao bipado={item.qtdConferida} certo={item.qtdSistema} /></p>
                            <Passos valor={item.qtdConferida} nome={item.descricao} onMuda={d => updateEstoqueQty(item.codigo, d)} />
                        </div>
                    </div>
                </li>
            ))}</ul>
        );
    };

    const listaErros = () => unmatchedScans.length === 0 ? (
        <div className="mk-empty"><span><CheckCircle2 size={44} /></span><h2>Nenhum bipe com erro</h2><p>Tudo o que foi bipado bateu com a lista.</p></div>
    ) : (
        <>
            <div className="mk-errh"><h2>Bipes com erro</h2><button type="button" onClick={handleClearAllUnmatchedScans}>Limpar todos</button></div>
            <ul className="mk-li mk-cnt">{unmatchedScans.map(err => {
                const roda = rodaDaLinha({ descricao: err.code, codigo: err.code }, stock, codeMappings);
                return (
                    <li key={err.id}>
                        {roda ? <Foto item={roda} /> : <span className="mk-th mk-noimg"><CircleHelp size={28} /></span>}
                        <div className="mk-rd">
                            <div className="mk-rowhd mk-rh">
                                <div><b>{roda?.descricao ?? 'Código desconhecido'}</b><span className="mk-cod">{err.code}</span></div>
                                <button type="button" className="mk-more" onClick={() => handleRemoveUnmatchedScan(err.id)} aria-label={`Tirar ${err.code} da lista de erros`}><Trash2 size={20} /></button>
                            </div>
                            <p><span className="mk-warn"><AlertTriangle size={16} />{motivo(err.reason)}</span></p>
                            <p><span><strong>{err.count}x</strong> lida</span><span>Última às {err.timestamp}</span></p>
                            <button type="button" className="mk-tag" onClick={() => vincularLido(err.code)}><LinkIcon size={17} />Vincular à roda certa</button>
                        </div>
                    </li>
                );
            })}</ul>
        </>
    );

    const aberto = itemAberto ? cargaItems.find(i => i.id === itemAberto) : undefined;
    const semVinculo = importPreviewItems.filter(i => !i.selectedStock).length;
    const linhaEscolhendo = stockSelectorRowId ? importPreviewItems.find(i => i.id === stockSelectorRowId) : undefined;
    const escolherNaPrevia = (item: ImportPreviewItem) => { setStockSelectorRowId(item.id); setPreviewSearchTerm(item.selectedStock?.codigo || extractModelCode(item.rawDesc)); };
    const opcaoMais = (Icon: LucideIcon, nome: string, dica: string, acao: () => void, cor?: boolean, disabled = false) => (
        <li><button type="button" className={cn('mk-opt', cor && 'mk-optd')} disabled={disabled} onClick={() => { setMaisAberto(false); acao(); }}>
            <span><Icon size={22} /></span><div><b>{nome}</b><small>{dica}</small></div>{!cor && <ChevronRight size={21} />}
        </button></li>
    );
    const resultados = (itens: StockItem[], escolher: (s: StockItem) => void) => itens.length === 0
        ? <p className="mk-hint">Nenhuma roda encontrada.</p>
        : <ul className="mk-li">{itens.map(s => (
            <li key={s.codigo}><button type="button" className="mk-pickrow" onClick={() => escolher(s)}>
                <Thumb descricao={s.descricao} codigo={s.codigo} />
                <div className="mk-rd"><b>{s.descricao}</b><span className="mk-cod">{s.codigo}</span><p><span><MapPin size={15} className="mk-pin" />{s.local}</span></p></div>
                <ChevronRight size={21} />
            </button></li>
        ))}</ul>;
    const campoBusca = (valor: string, mudar: (v: string) => void, dica: string, foco = false) => (
        <label className="mk-in mk-filter">
            <Search size={21} /><span className="mk-sr">{dica}</span>
            <input type="text" value={valor} onChange={e => mudar(e.target.value)} placeholder={dica} autoComplete="off" spellCheck={false} autoFocus={foco} />
            {valor && <button type="button" onClick={() => mudar('')} aria-label="Limpar a busca"><X size={20} /></button>}
        </label>
    );

    return (
        <AppShell active="conference" onNavigate={onNavigate} nav={nav} onOverlay={setMenuAberto}>
            {scanError && <div className="mk-flash" />}
            <Avisos />

            <div className="mk-top mk-many">
                <button type="button" className="mk-back" onClick={onBackToMenu} aria-label="Voltar ao Início"><ArrowLeft size={26} /></button>
                <div className="mk-ttl"><h1>Conferência</h1><p>{naCarga ? cargaDocName : 'Compara o que você bipou com o sistema'}</p></div>
                {topo('Câmera', Camera, () => setIsCameraOpen(true))}
                {topo('Buscar', Search, () => setIsManualAddOpen(true))}
                {naCarga ? topo('Importar lista', Upload, () => setIsImportModalOpen(true)) : topo('Zerar', RotateCcw, zerarEstoque, estoqueVazio)}
                {topo('Exportar', Share2, naCarga ? handleExportClick : handleExportEstoqueExcel, naCarga && cargaItems.length === 0)}
                {naCarga && <button type="button" className="mk-ic" onClick={() => setMaisAberto(true)} aria-label="Mais opções da carga"><MoreVertical size={22} /></button>}
            </div>

            <div className="mk-cab">
                <div>
                    <div className="mk-tabs mk-tab2" role="tablist">
                        <button type="button" role="tab" aria-selected={naCarga} className={cn(naCarga && 'mk-sel')} onClick={() => trocarModo('carga-cm')}><Truck size={19} />Carga CM</button>
                        <button type="button" role="tab" aria-selected={!naCarga} className={cn(!naCarga && 'mk-sel')} onClick={() => trocarModo('estoque')}><Boxes size={19} />Estoque</button>
                    </div>
                    <ScanField ref={inputRef} value={inputValue} onChange={setInputValue} onSubmit={handleScan} dica={naCarga ? 'Bipe ou digite código ou modelo' : undefined} />
                    <div className="mk-prog">
                        <p>
                            <b>{num(feito)}</b> de {num(meta)} {naCarga ? 'rodas' : 'códigos bipados'}
                            {!vendoErros && <button type="button" className={cn('mk-ic mk-so', buscaAberta && 'mk-sel')} aria-expanded={buscaAberta}
                                onClick={() => { if (buscaAberta) setSearchTerm(''); setBuscaAberta(!buscaAberta); }} aria-label="Achar na lista"><Search size={20} /></button>}
                        </p>
                        <i><u style={{ width: `${meta ? Math.min(100, (feito / meta) * 100) : 0}%` }} /></i>
                    </div>
                </div>
                {cartaoUltima()}
            </div>

            <div className={cn('mk-cab2', vendoErros && 'mk-sobusca')}>
                <div className="mk-fil" style={{ gridTemplateColumns: `repeat(${filtros.length}, minmax(0, 1fr))` }}>
                    {filtros.map(([id, nome, n]) => (
                        <button key={id} type="button" aria-pressed={activeFilter === id} onClick={() => setActiveFilter(id)}
                            className={cn(activeFilter === id ? 'mk-sel' : id === 'erros' && n > 0 && 'mk-amb')}><b>{num(n)}</b><small>{nome}</small></button>
                    ))}
                </div>
                {!vendoErros && (tabela || buscaAberta) && campoBusca(searchTerm, setSearchTerm, naCarga ? 'Achar roda ou cliente na lista' : 'Achar roda, código ou local', !tabela)}
            </div>

            {vendoErros ? listaErros() : naCarga ? listaCarga() : listaEstoque()}
            {temMais && <div ref={fimDaLista} style={{ height: 40 }} />}

            {maisAberto && (
                <Sheet title="Carga CM" onClose={() => setMaisAberto(false)}>
                    <p className="mk-hint">{cargaDocName}: {cargaItems.length} {cargaItems.length === 1 ? 'linha' : 'linhas'}, {num(cargaStats.totalDoc)} rodas</p>
                    <ul className="mk-li">
                        {opcaoMais(Upload, 'Importar lista', 'Word, Excel ou texto colado', () => setIsImportModalOpen(true))}
                        {opcaoMais(PlusCircle, 'Adicionar uma roda', 'Que não veio na lista', () => setIsAddLineModalOpen(true))}
                        {opcaoMais(LinkIcon, 'Vínculos salvos', `${Object.keys(codeMappings).length} textos que o app já conhece`, () => { setMappingSearchTerm(''); setVinculosAbertos(true); })}
                        {opcaoMais(CloudUpload, 'Enviar para os outros aparelhos', 'Manda a lista de novo para a nuvem', enviarNuvem)}
                    </ul>
                    <ul className="mk-li">
                        {opcaoMais(RotateCcw, 'Zerar os bipes', 'A lista continua', handleZerarBipagensCarga, true)}
                        {opcaoMais(Trash2, 'Nova carga', 'Apaga esta lista e começa outra', handleNovaCargaLimparTudo, true)}
                    </ul>
                </Sheet>
            )}

            {aberto && (() => {
                const roda = casar(aberto);
                const salvo = !!roda && hasManualLinkCheck(aberto.descricao, codeMappings);
                const falta = aberto.qtdEsperada - aberto.qtdConferida;
                return (
                    <Sheet title="Roda da carga" onClose={() => setItemAberto(null)}>
                        <div className="mk-who"><Foto item={roda} /><div><b>{aberto.descricao}</b>{roda && <span className="mk-cod">{roda.codigo}</span>}</div></div>
                        <QtyStepper value={aberto.qtdConferida} min={0} onChange={v => updateCargaItemQty(aberto.id, v)}
                            texto={`de ${aberto.qtdEsperada} na lista${falta > 0 ? `, ${falta === 1 ? 'falta' : 'faltam'} ${falta}` : falta < 0 ? `, sobra ${-falta}` : ', certa'}`} />
                        <div className="mk-dl"><div>Cliente<b>{aberto.cliente}</b></div><div>Vínculo<b>{salvo ? 'Salvo' : roda ? 'Automático' : 'Sem vínculo'}</b></div></div>
                        <div className={cn(salvo && 'mk-two')} style={salvo ? undefined : { marginBottom: 10 }}>
                            <button type="button" className="mk-line" onClick={() => vincular(aberto, roda?.codigo || aberto.codigo)}><LinkIcon size={19} />{roda ? 'Trocar roda' : 'Vincular à roda do estoque'}</button>
                            {salvo && <button type="button" className="mk-line" onClick={() => handleRemoveLink(aberto)}><Unlink size={19} />Tirar vínculo</button>}
                        </div>
                        <button type="button" className="mk-line mk-del" onClick={() => { setItemAberto(null); deleteCargaItemRow(aberto.id); }}><Trash2 size={19} />Tirar da lista</button>
                    </Sheet>
                );
            })()}

            {vinculosAbertos && (
                <Sheet title="Vínculos salvos" className="mk-tall" onClose={() => setVinculosAbertos(false)}>
                    <p className="mk-hint">O texto da lista e a roda que o app entende. Vale para todos os aparelhos.</p>
                    {campoBusca(mappingSearchTerm, setMappingSearchTerm, 'Achar texto, código ou roda')}
                    {filteredCodeMappings.length === 0
                        ? <p className="mk-hint">{Object.keys(codeMappings).length === 0 ? 'Nenhum vínculo salvo. Quando você vincular uma roda, ela aparece aqui.' : 'Nenhum vínculo encontrado.'}</p>
                        : <ul className="mk-li">{filteredCodeMappings.map(([texto, codigo]) => {
                            const roda = stock.find(s => s.codigo === codigo);
                            return (
                                <li key={texto} className="mk-vinc">
                                    <Foto item={roda} />
                                    <div className="mk-rd"><small>{texto}</small><b>{roda?.descricao || 'Roda do estoque'}</b><span className="mk-cod">{codigo}</span></div>
                                    <button type="button" className="mk-more" onClick={() => handleDeleteMapping(texto)} aria-label={`Apagar o vínculo ${texto}`}><Trash2 size={20} /></button>
                                </li>
                            );
                        })}</ul>}
                    <button type="button" className="mk-line mk-del" onClick={pedirApagarVinculos} disabled={Object.keys(codeMappings).length === 0}><Trash2 size={19} />Apagar todos os vínculos</button>
                </Sheet>
            )}

            {isImportModalOpen && (
                <Sheet title="Importar lista" onClose={() => setIsImportModalOpen(false)}>
                    <h3>Arquivo</h3>
                    <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept=".docx, .xlsx, .xls, .csv, .txt" hidden />
                    <button type="button" className="mk-go" onClick={() => fileInputRef.current?.click()}><Upload size={21} />Escolher arquivo</button>
                    <p className="mk-hint" style={{ marginTop: 7 }}>Word, Excel, CSV ou texto</p>
                    <h3>Ou cole o texto</h3>
                    <textarea className="mk-ta" rows={4} value={pasteText} onChange={e => setPasteText(e.target.value)} aria-label="Texto da lista" placeholder="Ex: 13 M30 20X8 5x112 BD (2 ULTRA REB, 11 ESTOQUE)" />
                    <button type="button" className="mk-line" style={{ marginBottom: 12 }} onClick={handlePasteImport}>Ler o texto colado</button>
                    <ul className="mk-li"><li><button type="button" className="mk-opt" onClick={handleLoadSample}>
                        <span><FileText size={22} /></span><div><b>Usar a lista de exemplo</b><small>12 linhas, para treinar</small></div><ChevronRight size={21} />
                    </button></li></ul>
                </Sheet>
            )}

            {isPreviewModalOpen && (
                <Sheet title="Conferir antes de iniciar" className="mk-tall" onClose={() => setIsPreviewModalOpen(false)}>
                    {semVinculo > 0 && <div className="mk-note mk-yel"><AlertTriangle size={22} /><div>{semVinculo} {semVinculo === 1 ? 'roda' : 'rodas'} sem vínculo<small>Escolha a roda certa ou deixe só o texto</small></div></div>}
                    {importPreviewItems.length === 0
                        ? <p className="mk-hint">Nenhuma roda na lista. Adicione uma abaixo.</p>
                        : <ul className="mk-li">{importPreviewItems.map(item => (
                            <li key={item.id} className="mk-rev">
                                <div>
                                    <div className="mk-rd"><b>{item.rawDesc}</b><p>{item.cliente}</p></div>
                                    <input type="number" inputMode="numeric" min={1} value={item.qtdEsperada} onFocus={e => e.currentTarget.select()} onChange={e => handleUpdatePreviewQty(item.id, parseInt(e.target.value) || 1)} aria-label={`Quantidade de ${item.rawDesc}`} />
                                    <button type="button" className="mk-more" onClick={() => handleRemovePreviewRow(item.id)} aria-label={`Tirar ${item.rawDesc}`}><Trash2 size={20} /></button>
                                </div>
                                {item.selectedStock
                                    ? <button type="button" className="mk-lig" onClick={() => escolherNaPrevia(item)} aria-label={`Trocar a roda de ${item.rawDesc}`}>
                                        <Foto item={item.selectedStock} /><div className="mk-rd"><b>{item.selectedStock.descricao}</b><span className="mk-cod">{item.selectedStock.codigo}</span></div><Pencil size={18} /></button>
                                    : <button type="button" className="mk-tag mk-amb" onClick={() => escolherNaPrevia(item)}><Search size={18} />Escolher a roda do estoque</button>}
                            </li>
                        ))}</ul>}
                    <button type="button" className="mk-line" onClick={handleAddBlankPreviewRow}><PlusCircle size={19} />Adicionar roda</button>
                    <div className="mk-end mk-envb2">
                        <button type="button" className="mk-line" onClick={() => setIsPreviewModalOpen(false)}>Cancelar</button>
                        <button type="button" className="mk-go" onClick={handleConfirmImportPreview}>Iniciar com {importPreviewItems.length} {importPreviewItems.length === 1 ? 'linha' : 'linhas'}</button>
                    </div>
                </Sheet>
            )}
            {isPreviewModalOpen && linhaEscolhendo && (
                <Sheet title="Escolher a roda" className="mk-tall" onClose={() => setStockSelectorRowId(null)}>
                    <p className="mk-hint">Na lista está escrito <b>{linhaEscolhendo.rawDesc}</b></p>
                    {campoBusca(previewSearchTerm, setPreviewSearchTerm, 'Nome, modelo ou código', true)}
                    <button type="button" className="mk-line" style={{ marginBottom: 10 }} onClick={() => handleSelectStockForPreviewRow(linhaEscolhendo.id, null)}>Deixar só o texto da lista</button>
                    {resultados(filteredStockForPreview, s => handleSelectStockForPreviewRow(linhaEscolhendo.id, s))}
                </Sheet>
            )}

            {isAddLineModalOpen && (
                <Sheet title="Adicionar uma roda" onClose={() => setIsAddLineModalOpen(false)}>
                    <form onSubmit={handleAddManualItemToCarga}>
                        <label className="mk-field"><span>Roda</span><span className="mk-in"><input type="text" required value={newItemDesc} onChange={e => setNewItemDesc(e.target.value)} placeholder="Ex: M30 20X8 5x112 BD" /></span></label>
                        <label className="mk-field"><span>Cliente ou observação</span><span className="mk-in"><input type="text" value={newItemCliente} onChange={e => setNewItemCliente(e.target.value)} placeholder="Ex: GP RODAS, ESTOQUE" /></span></label>
                        <label className="mk-field"><span>Quantidade</span><span className="mk-in"><input type="number" inputMode="numeric" min={1} value={newItemQtd} onFocus={e => e.currentTarget.select()} onChange={e => setNewItemQtd(parseInt(e.target.value) || 1)} /></span></label>
                        <button type="submit" className="mk-go"><Plus size={21} />Adicionar à lista</button>
                    </form>
                </Sheet>
            )}

            {isLinkModalOpen && linkingTargetItem && (
                <Sheet title="Vincular roda" className="mk-tall" onClose={() => { setIsLinkModalOpen(false); setLinkingTargetItem(null); }}>
                    <p className="mk-hint">Qual roda do estoque é <b>{linkingTargetItem.descricao}</b>? O app lembra nas próximas cargas.</p>
                    {campoBusca(stockSearchTerm, setStockSearchTerm, 'Nome, modelo ou código', true)}
                    {resultados(filteredStockForLink, handleSaveCodeLink)}
                </Sheet>
            )}

            <ConfirmDialog config={confirmar} onClose={() => setConfirmar(null)} />
            <ManualAddModal isOpen={isManualAddOpen} onClose={() => setIsManualAddOpen(false)} stock={stock}
                onAdd={(codigo, qty) => (naCarga ? addCargaCount : addEstoqueCount)(codigo, qty || 1)} />
            <CameraScannerModal isOpen={isCameraOpen} onClose={() => setIsCameraOpen(false)} onScan={codigo => (naCarga ? addCargaCount : addEstoqueCount)(codigo, 1)} />
            <ConferenceExportModal isOpen={isExportModalOpen} onClose={() => setIsExportModalOpen(false)} cargaDocName={cargaDocName} cargaItems={cargaItems}
                stock={stock} codeMappings={codeMappings} unmatchedScans={unmatchedScans} />
        </AppShell>
    );
};
