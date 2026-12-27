import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ScanFeedback, ScanSignal, scanSignal } from './ScanFeedback';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { captureElementPng } from '../utils/captureImage';
import { Toaster, toast } from 'react-hot-toast';
import { Barcode, ArrowLeftRight, Trash2, Undo2 } from 'lucide-react';
import { cn } from '../utils';
import { downloadExportFile } from '../utils/downloadExportFile';

import { getInventory, saveCloudReading, getCloudReadings, clearCloudReadings, adjustCloudReading, USE_LOCAL_DB, getCountingCodeLinks, getCachedCountingCodeLinks, saveCountingCodeLink, CountingCodeLinks } from '../lib/supabase';
import { CountingResumeModal, ResumePrompt } from './CountingResumeModal';
import { ConfirmDialog, ConfirmDialogConfig } from './ConfirmDialog';
import { useHardwareScanner, isTouchDevice } from '../hooks/useHardwareScanner';
import { boxCount } from '../utils/volumeRules';
import { QuantityEditModal, QuantityEditTarget } from './QuantityEditModal';
import { LastReadingCard } from './LastReadingCard';

const BACKUP_KEY = '@MK_LAST_COUNT_BACKUP';

const isSameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

// Guarda a última contagem encerrada, por segurança, antes de apagar.
const backupCount = (origin: string | null, client: string, readings: Reading[]) => {
  if (readings.length === 0) return;
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify({ origin, client, readings, archivedAt: new Date().toISOString() }));
  } catch {
    // sem espaço: segue sem backup
  }
};

const countUnique = (list: { codigo: string }[]) => new Set(list.map(r => r.codigo)).size;

import { Origin, Reading, GroupedReading, StockItem } from '../types';
import { originPersonLabel } from '../constants';

import { SetupView } from './SetupView';
import { Header } from './Header';
import { ScannerInput } from './ScannerInput';
import { ResultsList } from './ResultsList';
import { ExportTable } from './ExportTable';
import { ExportCards, EXPORT_CARDS_WIDTH, sortForWhatsapp } from './ExportCards';
import { getExportImageStyle, ExportImageStyle } from '../utils/exportImageStyle';
import { ExportModal, ExportStatus, ExportFile } from './ExportModal';
import { ManualAddModal } from './ManualAddModal';
import { CameraScannerModal } from './CameraScannerModal';
import { CountingBottomNav } from './CountingBottomNav';

export const CountingModule = ({ onBackToMenu }: { onBackToMenu: () => void }) => {
  const [view, setView] = useState<'setup' | 'counting'>('setup');
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [client, setClient] = useState(''); // Estado para Devolução
  const [readings, setReadings] = useState<Reading[]>(() => {
    const saved = localStorage.getItem('@MK_SAVED_READINGS');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return [];
      }
    }
    return [];
  });
  const [scanError, setScanError] = useState(false);
  const [scanSig, setScanSig] = useState<ScanSignal>(null);
  const [inputValue, setInputValue] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [customStock, setCustomStock] = useState<StockItem[]>([]);
  const [isManualAddOpen, setIsManualAddOpen] = useState(false);
  // Código não cadastrado sendo vinculado a uma roda do estoque (abre a busca)
  const [linkingCode, setLinkingCode] = useState<string | null>(null);
  // Vínculos salvos: código lido -> código do nosso estoque
  const [codeLinks, setCodeLinks] = useState<CountingCodeLinks>(() => getCachedCountingCodeLinks());
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [resumePrompt, setResumePrompt] = useState<ResumePrompt | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogConfig | null>(null);
  const [quantityEdit, setQuantityEdit] = useState<QuantityEditTarget | null>(null);
  const [imageStyle, setImageStyle] = useState<ExportImageStyle>(() => getExportImageStyle());

  // Export Modal State
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportStatus, setExportStatus] = useState<ExportStatus>('idle');
  const [isSyncing, setIsSyncing] = useState(false);
  const [generatedFiles, setGeneratedFiles] = useState<{ files: ExportFile[]; fileName: string }>({ files: [], fileName: '' });

  const inputRef = useRef<HTMLInputElement>(null);
  // No celular/iPad o campo não fica focado sozinho (evita a barra ˄ ˅ do iOS com leitor USB);
  // o leitor é recebido direto pelo useHardwareScanner.
  const isTouch = useMemo(() => isTouchDevice(), []);
  const exportRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Audio refs
  const successSound = useRef<HTMLAudioElement | null>(null);
  const errorSound = useRef<HTMLAudioElement | null>(null);

  const [defaultStock, setDefaultStock] = useState<StockItem[]>([]);

  // Load custom stock from localStorage on mount, or fetch the default CSV
  const fetchStock = async () => {
    try {
      const data = await getInventory();
      if (data && data.length > 0) {
        setDefaultStock(data as StockItem[]); // We are using defaultStock to hold the DB data
      }
    } catch (err) {
      console.error('Erro ao buscar do Supabase', err);
    }
  };

  useEffect(() => {
    // Carregar os áudios
    successSound.current = new Audio('/sounds/success.mp3');
    errorSound.current = new Audio('/sounds/error.mp3');
    // Preload them
    if (successSound.current) successSound.current.load();
    if (errorSound.current) errorSound.current.load();

    fetchStock();
    getCountingCodeLinks().then(setCodeLinks);
  }, []);

  const currentStock = defaultStock;

  const clearLocalCount = () => {
    setOrigin(null);
    setClient('');
    setReadings([]);
    setInputValue('');
    localStorage.removeItem('@MK_SAVED_READINGS');
    localStorage.removeItem('@MK_SAVED_ORIGIN');
    localStorage.removeItem('@MK_SAVED_CLIENT');
  };

  // Ao entrar: contagem de hoje -> pergunta se continua; de outro dia -> começa nova.
  useEffect(() => {
    const savedOrigin = localStorage.getItem('@MK_SAVED_ORIGIN');
    const savedClient = localStorage.getItem('@MK_SAVED_CLIENT') || '';

    if (readings.length === 0 || !savedOrigin) {
      if (readings.length > 0) clearLocalCount();
      return;
    }

    const timestamps = readings.map(r => r.timestamp).filter(t => Number.isFinite(t));
    const lastAt = timestamps.length ? Math.max(...timestamps) : 0;
    const startedAt = timestamps.length ? Math.min(...timestamps) : 0;

    if (lastAt && isSameDay(lastAt, Date.now())) {
      setOrigin(savedOrigin as Origin);
      setClient(savedClient);
      setResumePrompt({
        kind: 'local',
        origin: savedOrigin,
        client: savedClient,
        readingsCount: readings.length,
        uniqueCount: countUnique(readings),
        startedAt,
        lastAt,
      });
    } else {
      backupCount(savedOrigin, savedClient, readings);
      clearLocalCount();
      const day = lastAt ? new Date(lastAt).toLocaleDateString('pt-BR') : 'outro dia';
      toast(`A contagem de ${day} foi encerrada. Comece uma nova.`, { icon: '📅', duration: 4000 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Salvar no localStorage sempre que as leituras mudarem a partir de uma contagem
  useEffect(() => {
    localStorage.setItem('@MK_SAVED_READINGS', JSON.stringify(readings));
    if (origin) localStorage.setItem('@MK_SAVED_ORIGIN', origin);
    if (client) localStorage.setItem('@MK_SAVED_CLIENT', client);
  }, [readings, origin, client]);

  // Auto-focus input field (apenas quando no topo para não pular a rolagem)
  useEffect(() => {
    if (!isTouch && view === 'counting' && !isManualAddOpen && !isExportModalOpen && !isCameraOpen && !quantityEdit && !confirmDialog) {
      const focusInput = () => {
        if (window.scrollY > 120) return;
        if (
          document.activeElement?.tagName !== 'INPUT' ||
          document.activeElement === inputRef.current
        ) {
          inputRef.current?.focus({ preventScroll: true });
        }
      };
      focusInput();
      // Keep focus even if user clicks away
      const interval = setInterval(focusInput, 1000);
      return () => clearInterval(interval);
    }
  }, [isTouch, view, isManualAddOpen, isExportModalOpen, isCameraOpen, quantityEdit, confirmDialog]);

  const handleStartCounting = async () => {
    if (!origin) {
      toast.error('Selecione uma origem para começar');
      return;
    }

    setView('counting');

    // Se outro aparelho já bipou hoje, pergunta se junta ou começa do zero
    if (!USE_LOCAL_DB && readings.length === 0) {
      const cloud = await getCloudReadings();
      if (cloud.length > 0) {
        setResumePrompt({
          kind: 'cloud',
          readingsCount: cloud.reduce((acc, c) => acc + c.quantidade, 0),
          uniqueCount: cloud.length,
          cloud,
        });
      }
    }
  };

  // Junta os bipes da nuvem sem perder os locais: para cada código fica a maior quantidade.
  const mergeCloudReadings = (cloud: { codigo: string; quantidade: number }[]) => {
    const localCounts: Record<string, number> = {};
    readings.forEach(r => { localCounts[r.codigo] = (localCounts[r.codigo] || 0) + 1; });

    const now = Date.now();
    const extra: Reading[] = [];
    // Outro aparelho pode ter bipado antes do vínculo existir: soma já na roda vinculada
    const byCode: Record<string, number> = {};
    cloud.forEach(cr => { const c = codeLinks[cr.codigo] ?? cr.codigo; byCode[c] = (byCode[c] || 0) + cr.quantidade; });
    Object.entries(byCode).map(([codigo, quantidade]) => ({ codigo, quantidade })).forEach(cr => {
      const missing = cr.quantidade - (localCounts[cr.codigo] || 0);
      for (let i = 0; i < missing; i++) {
        extra.push({ id: `cloud-${cr.codigo}-${now}-${i}-${Math.random()}`, codigo: cr.codigo, timestamp: now - i });
      }
    });
    if (extra.length > 0) setReadings(prev => [...extra, ...prev]);
    return extra.length;
  };

  const handleSyncFromCloud = async (opts: { silent?: boolean } = {}) => {
    setIsSyncing(true);
    const cloudReadings = await getCloudReadings();
    const added = mergeCloudReadings(cloudReadings);
    if (added > 0) {
      toast.success(`${added} bipe${added > 1 ? 's' : ''} de outro aparelho adicionado${added > 1 ? 's' : ''}!`);
    } else if (!opts.silent) {
      toast('Contagem já está igual à da nuvem.', { icon: '✅' });
    }
    setIsSyncing(false);
  };

  const handleResumeContinue = () => {
    const prompt = resumePrompt;
    setResumePrompt(null);
    if (!prompt) return;
    if (prompt.kind === 'local') {
      setView('counting');
      if (!USE_LOCAL_DB) handleSyncFromCloud({ silent: true });
    } else {
      const added = mergeCloudReadings(prompt.cloud);
      toast.success(`${added} bipes juntados à contagem`);
    }
  };

  const handleResumeRenew = () => {
    const prompt = resumePrompt;
    setResumePrompt(null);
    if (!USE_LOCAL_DB) clearCloudReadings();
    if (prompt?.kind === 'local') {
      backupCount(origin, client, readings);
      clearLocalCount();
      setView('setup');
    }
    toast.success('Contagem nova iniciada');
  };

  const handleAddReading = (e?: React.FormEvent, directCode?: string) => {
    e?.preventDefault();
    const scanned = (directCode || inputValue).trim();
    if (!scanned) return;
    // Código vinculado (ex.: A1010 -> B2121): conta direto na roda do nosso estoque
    const code = codeLinks[scanned] ?? scanned;
    const viaLink = code !== scanned;

    const newReading: Reading = {
      id: crypto.randomUUID(),
      codigo: code,
      timestamp: Date.now(),
    };

    setReadings(prev => [newReading, ...prev]);
    if (!directCode) {
      setInputValue('');
      // No toque, solta o campo depois de digitar para a barra do teclado sumir
      if (isTouch) inputRef.current?.blur();
    }

    // Sincronizar com a nuvem se não estiver em modo local
    if (!USE_LOCAL_DB) {
      saveCloudReading(code, 1);
    }

    // Feedback
    const found = currentStock.some(item => item.codigo === code);
    setScanSig(scanSignal(found));
    if (found) {
      if (successSound.current) {
        successSound.current.currentTime = 0;
        successSound.current.play().catch(() => { });
      }
      toast.success(viaLink ? `Lido: ${scanned} → ${code}` : `Lido: ${code}`, { duration: viaLink ? 1800 : 1000 });
    } else {
      setScanError(true);
      setTimeout(() => setScanError(false), 400); // Pisca por 400ms
      // Vibração longa e dupla: no depósito o som pode passar despercebido (Android; o iPhone não permite vibrar pela web)
      try { navigator.vibrate?.([250, 120, 250]); } catch { /* ignore */ }

      if (errorSound.current) {
        errorSound.current.currentTime = 0;
        errorSound.current.play().catch(() => { });
      }
      toast.error(`Não encontrado: ${code}`, { duration: 1500 });
    }
  };

  useHardwareScanner({
    enabled: isTouch && view === 'counting' && !isManualAddOpen && !isExportModalOpen && !isCameraOpen && !resumePrompt && !confirmDialog && !quantityEdit,
    value: inputValue,
    onChange: setInputValue,
    onScan: (code) => handleAddReading(undefined, code),
  });

  const handleCameraScan = (scannedCode: string) => {
    handleAddReading(undefined, scannedCode);
  };

  const handleManualAdd = (codigo: string, quantity: number) => {
    if (quantity < 1) return;

    const newReadings: Reading[] = Array.from({ length: quantity }).map((_, i) => ({
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}-${i}`,
      codigo,
      timestamp: Date.now() + i, // slight offset to maintain order
    }));

    setReadings(prev => [...newReadings, ...prev]);

    // Sincronizar com a nuvem
    if (!USE_LOCAL_DB) {
      saveCloudReading(codigo, quantity);
    }

    if (successSound.current) {
      successSound.current.currentTime = 0;
      successSound.current.play().catch(() => { });
    }
    toast.success(`Adicionado: ${quantity}x ${codigo}`, { duration: 2000 });
  };

  /** Diz que o código lido `fromCode` é a roda `toCode` do estoque: corrige esta contagem e lembra para as próximas. */
  const linkCode = async (fromCode: string, toCode: string) => {
    setLinkingCode(null);
    if (!fromCode || !toCode || fromCode === toCode) return;
    const target = currentStock.find(item => item.codigo === toCode);

    const moved = readings.filter(r => r.codigo === fromCode).length;
    const alreadyThere = readings.filter(r => r.codigo === toCode).length;
    setReadings(prev => prev.map(r => (r.codigo === fromCode ? { ...r, codigo: toCode } : r)));
    setCodeLinks(prev => ({ ...prev, [fromCode]: toCode }));

    if (!USE_LOCAL_DB && moved > 0) {
      // A contagem compartilhada na nuvem também passa os bipes para a roda certa
      adjustCloudReading(fromCode, -moved, 0);
      adjustCloudReading(toCode, moved, alreadyThere + moved);
    }

    const saved = await saveCountingCodeLink(fromCode, toCode, target?.descricao);
    const name = target?.descricao || toCode;
    if (saved) {
      toast.success(`${fromCode} agora conta como ${name}`, { duration: 3000, icon: '🔗' });
    } else {
      toast(`${fromCode} vinculado neste aparelho, mas não foi salvo na nuvem.`, { icon: '⚠️', duration: 4000 });
    }
  };

  const undoLastReading = () => {
    if (readings.length === 0) return;
    const removed = readings[0];
    const remaining = readings.filter(r => r.codigo === removed.codigo).length - 1;
    setReadings(prev => prev.slice(1));
    adjustCloudReading(removed.codigo, -1, remaining);
    toast.success('Última leitura removida');
  };

  const clearAllReadings = () => {
    if (readings.length === 0) return;
    setConfirmDialog({
      title: 'Apagar toda a contagem?',
      message: <>Os <b>{readings.length} bipes</b> serão apagados, inclusive os de outros aparelhos hoje.</>,
      icon: <Trash2 className="w-7 h-7" />,
      tone: 'red',
      actions: [
        { label: 'Não, manter', variant: 'primary', onClick: () => {} },
        {
          label: 'Sim, apagar tudo',
          variant: 'danger',
          icon: <Trash2 className="w-4 h-4" />,
          onClick: () => {
            backupCount(origin, client, readings);
            setReadings([]);
            if (!USE_LOCAL_DB) clearCloudReadings();
            toast.success('Contagem limpa');
          },
        },
      ],
    });
  };

  const doRemoveReadingGroup = (codigo: string) => {
    const currentScroll = window.scrollY;
    const removed = readings.filter(r => r.codigo === codigo);
    const qty = removed.length;
    setReadings(prev => prev.filter(r => r.codigo !== codigo));
    adjustCloudReading(codigo, -qty, 0);

    // Aviso com "Desfazer" por alguns segundos
    toast((t) => (
      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold">{qty} leitura{qty > 1 ? 's' : ''} removida{qty > 1 ? 's' : ''}</span>
        <button
          onClick={() => {
            toast.dismiss(t.id);
            setReadings(prev => [...prev.filter(r => r.codigo !== codigo), ...removed].sort((a, b) => b.timestamp - a.timestamp));
            adjustCloudReading(codigo, qty, qty);
            toast.success('Item restaurado', { duration: 1500 });
          }}
          className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-black uppercase tracking-wide active:scale-95"
        >
          Desfazer
        </button>
      </div>
    ), { duration: 6000, icon: '🗑️' });
    requestAnimationFrame(() => {
      window.scrollTo({ top: currentScroll, behavior: 'instant' as ScrollBehavior });
    });
  };

  const removeReadingGroup = (codigo: string) => {
    const qty = readings.filter(r => r.codigo === codigo).length;
    const desc = currentStock.find(item => item.codigo === codigo)?.descricao;
    setConfirmDialog({
      title: 'Remover este item?',
      message: <>Todas as <b>{qty} leitura{qty > 1 ? 's' : ''}</b> de <b>{desc || codigo}</b> serão removidas.</>,
      icon: <Trash2 className="w-7 h-7" />,
      tone: 'red',
      actions: [
        { label: 'Não, manter', variant: 'primary', onClick: () => {} },
        { label: 'Sim, remover', variant: 'danger', icon: <Trash2 className="w-4 h-4" />, onClick: () => doRemoveReadingGroup(codigo) },
      ],
    });
  };

  const handleEditQuantity = (codigo: string, newQty: number, promptUser: boolean = false) => {
    let finalQty = newQty;
    const currentQty = readings.filter(r => r.codigo === codigo).length;

    if (promptUser) {
      // Abre o teclado numérico; o salvar chama esta função de novo sem promptUser
      setQuantityEdit({
        codigo,
        descricao: currentStock.find(item => item.codigo === codigo)?.descricao || codigo,
        quantidade: currentQty,
      });
      return;
    } else {
      if (isNaN(finalQty) || finalQty < 0) return;
    }

    if (finalQty === currentQty) return; // no change

    if (finalQty === 0) {
      removeReadingGroup(codigo);
      return;
    }

    const currentScroll = window.scrollY;
    adjustCloudReading(codigo, finalQty - currentQty, finalQty);

    setReadings(prev => {
      // Filtrar leituras que não são deste código
      const outrasLeituras = prev.filter(r => r.codigo !== codigo);
      // Pega as leituras atuais deste código para manter o mesmo timestamp das primeiras
      const leiturasDeste = prev.filter(r => r.codigo === codigo);

      const result = [...outrasLeituras];

      // Adiciona N vezes a leitura baseada na quantidade solicitada, do mais antigo pro mais novo (para ficar na mesma ordem)
      for (let i = 0; i < finalQty; i++) {
        if (i < leiturasDeste.length) {
          result.push(leiturasDeste[i]); // reaproveita os dados e IDs originais
        } else {
          result.push({
            id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}-${i}`,
            codigo: codigo,
            timestamp: Date.now() + i // slight offset
          });
        }
      }

      // Re-ordena pelo timestamp (descrente, mais novo primeiro) para o fluxo da UI se manter igual
      return result.sort((a, b) => b.timestamp - a.timestamp);
    });

    requestAnimationFrame(() => {
      window.scrollTo({ top: currentScroll, behavior: 'instant' as ScrollBehavior });
    });

  };

  const handleExportClick = () => {
    if (allGroupedData.length === 0 && readings.length === 0) {
      toast.error('Nada para exportar');
      return;
    }

    setImageStyle(getExportImageStyle());
    setIsExportModalOpen(true);
    setExportStatus('generating');

    // We wait for the modal to fully render before starting the heavy generation
    setTimeout(() => {
      generateExportFiles();
    }, 500);
  };

  const generateExportFiles = async () => {
    try {
      // 1. Gerar Excel (Formato Lado a Lado)
      const sortedAlphaData = [...allGroupedData].sort((a, b) => 
        a.descricao.localeCompare(b.descricao)
      );
      
      const worksheetData = [];
      const maxRows = Math.max(sortedAlphaData.length, readings.length);

      for (let i = 0; i < maxRows; i++) {
        const itemAgrupado = sortedAlphaData[i];
        const itemLido = readings[i];

        worksheetData.push({
          'Código': itemAgrupado ? itemAgrupado.codigo : '',
          'Descrição': itemAgrupado ? itemAgrupado.descricao : '',
          'Quant.': itemAgrupado ? itemAgrupado.quantidade : '',
          ' ': '',   // Primeira coluna vazia
          '  ': '',  // Segunda coluna vazia
          'Item Lido (Histórico)': itemLido ? itemLido.codigo : ''
        });
      }

      const ws = XLSX.utils.json_to_sheet(worksheetData);

      // Definindo a largura das colunas
      ws['!cols'] = [
        { wch: 18 }, // A: Código
        { wch: 45 }, // B: Descrição
        { wch: 10 }, // C: Quant.
        { wch: 5 },  // D: Vazio
        { wch: 5 },  // E: Vazio
        { wch: 22 }, // F: Item Lido (Histórico)
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Contagem");

      const now = new Date();
      const dateString = now.toISOString().split('T')[0];
      const timeString = now.toTimeString().split(' ')[0].replace(/:/g, '-').substring(0, 5);
      const fileName = `contagem_${origin}_${dateString}_${timeString}`;

      // Gerar Arquivo Excel na Memória
      const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const excelBlob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const excelFile = new File([excelBlob], `${fileName}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      // BOM preserva acentos no Excel; ponto e vírgula separa as colunas em pt-BR.
      const csv = Papa.unparse(worksheetData, { delimiter: ';', newline: '\r\n', escapeFormulae: true });
      const csvFile = new File(['\uFEFF', csv], `${fileName}.csv`, { type: 'text/csv' });

      // 2. Generate Images
      const imageFiles: { blob: Blob | File; name: string; type: 'excel' | 'image' }[] = [];

      for (let i = 0; i < chunks.length; i++) {
        const el = exportRefs.current[i];
        if (el) {
          el.style.display = 'block';

          try {
            // Espera as fotos carregarem e refaz se o Safari devolver imagem em branco
            const imageBlob = imageStyle === 'nova'
              ? await (() => {
                  // Gera em resolução dobrada para o texto não borrar quando o WhatsApp comprime
                  const w = el.offsetWidth || EXPORT_CARDS_WIDTH;
                  const h = el.offsetHeight;
                  return captureElementPng(el, {
                    bgcolor: '#ffffff',
                    width: w * 2,
                    height: h * 2,
                    quality: 1,
                    style: {
                      display: 'block',
                      position: 'static',
                      left: '0',
                      transform: 'scale(2)',
                      transformOrigin: 'top left',
                      width: `${w}px`,
                      height: `${h}px`,
                    }
                  });
                })()
              : await captureElementPng(el, {
                  bgcolor: '#ffffff',
                  width: 900,
                  quality: 1,
                  style: {
                    display: 'block',
                    position: 'static',
                    left: '0'
                  }
                });

            el.style.display = 'none';
            const imgFileName = chunks.length > 1 ? `${fileName}_parte${i + 1}.png` : `${fileName}.png`;
            const imgFile = new File([imageBlob], imgFileName, { type: 'image/png' });
            imageFiles.push({ blob: imgFile, name: imgFileName, type: 'image' });
          } catch (error) {
            console.error('Erro ao capturar imagem:', error);
            el.style.display = 'none';
          }
        }
      }

      setGeneratedFiles({
        files: [
          { blob: excelFile, name: `${fileName}.xlsx`, type: 'excel' },
          { blob: csvFile, name: `${fileName}.csv`, type: 'csv' },
          ...imageFiles
        ],
        fileName: fileName
      });

      setExportStatus('ready');

    } catch (error) {
      console.error('Erro ao gerar exportação:', error);
      setExportStatus('error');
    }
  };

  const handleShareImage = async () => {
    const images = generatedFiles.files.filter(f => f.type === 'image').map(f => f.blob as File);
    if (images.length === 0) return;

    const personLabel = originPersonLabel(origin);
    const shareTitle = personLabel && client ? `Contagem ${origin} - ${client}` : `Contagem ${origin}`;
    const shareText = personLabel && client ? `Rodas que vieram de: ${origin} / ${personLabel}: ${client}` : `Rodas que vieram de: ${origin}`;

    if (navigator.canShare && navigator.canShare({ files: images })) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          files: images
        });
        toast.success('Imagem compartilhada com sucesso!');
        // Keep modal open so they can share excel next if they want, or download.
      } catch (error) {
        console.log('Compartilhamento de imagem cancelado ou falhou', error);
      }
    } else {
      toast.error("Compartilhamento não disponível. Selecione 'Baixar Arquivos'.");
    }
  };

  const handleShareCsv = async () => {
    const csvExport = generatedFiles.files.find(f => f.type === 'csv');
    if (!csvExport) {
      toast.error('A planilha ainda não está pronta. Gere a exportação novamente.');
      return;
    }
    const csvFile = csvExport.blob as File;

    const personLabel = originPersonLabel(origin);
    const shareTitle = personLabel && client ? `Contagem ${origin} - ${client}` : `Contagem ${origin}`;
    const shareText = personLabel && client ? `Segue o relatório CSV da contagem: ${origin} / ${personLabel}: ${client}` : `Segue o relatório CSV da contagem: ${origin}`;

    try {
      if (typeof navigator.share === 'function' &&
          typeof navigator.canShare === 'function' &&
          navigator.canShare({ files: [csvFile] })) {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          files: [csvFile]
        });
        toast.success('Planilha enviada ao compartilhamento do dispositivo.');
        return;
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        toast('Compartilhamento cancelado ou sem aplicativo disponível. Use “Baixar Arquivos” para salvar o CSV.');
        return;
      }
      console.warn('Compartilhamento de CSV indisponível; usando download:', error);
    }

    try {
      downloadExportFile(csvExport.blob, csvExport.name);
      toast('Download do CSV iniciado. Abra Downloads e anexe a planilha no WhatsApp ou e-mail.', { duration: 7000, icon: '📥' });
    } catch (error) {
      console.error('Erro ao baixar planilha:', error);
      toast.error('Não foi possível baixar o CSV. Tente “Baixar Arquivos”.');
    }
  };

  const startNewCounting = () => {
    backupCount(origin, client, readings);
    if (!USE_LOCAL_DB && readings.length > 0) clearCloudReadings();
    clearLocalCount();
    setView('setup');
  };

  // Volta para a escolha da origem mantendo os bipes (entrada escolhida errada).
  const changeOrigin = () => setView('setup');

  const resetCounting = () => {
    if (readings.length === 0) {
      changeOrigin();
      return;
    }
    setConfirmDialog({
      title: 'Voltar?',
      message: <>Esta contagem tem <b>{readings.length} bipes</b> em <b>{origin}</b>{client ? ` · ${client}` : ''}.</>,
      icon: <Undo2 className="w-7 h-7" />,
      actions: [
        { label: 'Não, continuar bipando', variant: 'primary', onClick: () => {} },
        { label: 'Trocar tipo de entrada', variant: 'secondary', icon: <ArrowLeftRight className="w-4 h-4" />, onClick: changeOrigin },
        { label: 'Sim, começar nova contagem', variant: 'danger', icon: <Trash2 className="w-4 h-4" />, onClick: startNewCounting },
      ],
    });
  };

  // Todos os itens da contagem (exportação e totais usam esta lista, sem o filtro de busca)
  const allGroupedData = useMemo(() => {
    const groups: Record<string, number> = {};
    const orderedCodes: string[] = [];

    readings.forEach(r => {
      if (!groups[r.codigo]) {
        groups[r.codigo] = 0;
        orderedCodes.push(r.codigo);
      }
      groups[r.codigo]++;
    });

    return orderedCodes.map((codigo): GroupedReading => {
      const quantidade = groups[codigo];
      const stockItem = currentStock.find(item => item.codigo === codigo);
      return {
        codigo,
        quantidade,
        descricao: stockItem?.descricao || 'Não encontrado no estoque',
        local: stockItem?.local || '---',
        found: !!stockItem
      };
    });
  }, [readings, currentStock]);

  // Lista da tela, com o filtro de busca aplicado
  const groupedData = useMemo(() => {
    return allGroupedData.filter(item => {
      if (!searchTerm) return true;
      const terms = searchTerm.toUpperCase().trim().split(/\s+/).filter(Boolean);
      const desc = item.descricao.toUpperCase();
      const cod = item.codigo.toUpperCase();

      return terms.every(term => {
          const escapedTerm = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const endsWithDigit = /\d$/.test(term);
          const rightBoundary = endsWithDigit ? '(?![0-9])' : '';
          const regex = new RegExp(`(^|\\s|X|/|-)${escapedTerm}${rightBoundary}`, 'i');
          
          return regex.test(desc) || cod.startsWith(term);
      });
    });
  }, [allGroupedData, searchTerm]);

  // Imagem nova: 10 modelos por imagem (parte 1, 2...), agrupados por modelo/aro. Clássica: 15 por imagem, A-Z.
  const chunks = useMemo(() => {
    const sorted = imageStyle === 'nova'
      ? sortForWhatsapp(allGroupedData)
      : [...allGroupedData].sort((a, b) => a.descricao.localeCompare(b.descricao));
    const size = imageStyle === 'nova' ? 10 : 15;
    const result = [];
    for (let i = 0; i < sorted.length; i += size) {
      result.push(sorted.slice(i, i + size));
    }
    if (result.length === 0) result.push([]);
    return result;
  }, [allGroupedData, imageStyle]);

  const lastReading = readings[0]?.codigo || '---';
  const totalUnique = Object.keys(readings.reduce((acc, r) => ({ ...acc, [r.codigo]: true }), {})).length;

  // Lógica de cálculo de Volumes (Caixas)
  const totalVolumes = useMemo(() => {
    return allGroupedData.reduce((acc, item) => {
      // Regra de caixa dupla configurável em Ajustes (padrão: aros 13, 14 e 15x6)
      return acc + boxCount(`${item.descricao} ${item.codigo}`, item.quantidade);
    }, 0);
  }, [allGroupedData]);

  const resumeModal = (
    <CountingResumeModal prompt={resumePrompt} onContinue={handleResumeContinue} onRenew={handleResumeRenew} />
  );

  if (view === 'setup') {
    return (
      <>
      <SetupView
        origin={origin}
        setOrigin={setOrigin}
        client={client}
        setClient={setClient}
        onStartCounting={handleStartCounting}
        defaultStockCount={defaultStock.length}
        onBackToMenu={onBackToMenu}
        keptReadingsCount={readings.length}
      />
      <Toaster position="top-center" />
      <ScanFeedback signal={scanSig} />
      {resumeModal}
      </>
    );
  }

  return (
    <div className={cn(
      "min-h-screen transition-colors pb-28 sm:pb-32 md:pb-20",
      scanError ? "bg-red-500/20 dark:bg-red-900/40" : "bg-slate-50 dark:bg-slate-950"
    )}>
      {scanError && (
        <div className="fixed inset-0 z-50 pointer-events-none border-8 border-red-500/50 animate-pulse" />
      )}
      <Toaster position="top-center" />
      <ScanFeedback signal={scanSig} />
      {resumeModal}
      <ConfirmDialog config={confirmDialog} onClose={() => setConfirmDialog(null)} />

      {/* Header Stats */}
      <Header
        origin={origin}
        client={client}
        onReset={resetCounting}
        onUndo={undoLastReading}
        onClear={clearAllReadings}
        onExport={handleExportClick}
        onBackToMenu={onBackToMenu}
        onSync={!USE_LOCAL_DB ? () => handleSyncFromCloud() : undefined}
        isSyncing={isSyncing}
        readingsCount={readings.length}
        uniqueCount={totalUnique}
        totalVolumes={totalVolumes}
        lastReading={lastReading}
      />

      <main className="max-w-5xl mx-auto px-4 mt-3 sm:mt-6">
        <section className="mb-3 sm:mb-6 flex gap-3">
          <div className="flex-1">
            <ScannerInput
              ref={inputRef}
              value={inputValue}
              onChange={setInputValue}
              onSubmit={handleAddReading}
              placeholder={isTouch ? 'Bipe com o leitor ou toque para digitar' : undefined}
            />
          </div>
          {/* Botão de busca manual visível em telas sm/desktop; no mobile fica na Bottom Nav */}
          <button
            onClick={() => setIsManualAddOpen(true)}
            className="hidden sm:flex h-16 px-6 bg-slate-100 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-2xl font-bold items-center justify-center gap-2 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors shrink-0"
            title="Adicionar item manualmente"
          >
            <span>Busca Manual</span>
          </button>
        </section>

        {readings.length > 0 && (
          <LastReadingCard
            reading={readings[0]}
            item={currentStock.find(item => item.codigo === readings[0].codigo)}
            count={readings.filter(r => r.codigo === readings[0].codigo).length}
          />
        )}

        <ResultsList
          groupedData={groupedData}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          onRemoveGroup={removeReadingGroup}
          onEditQuantity={handleEditQuantity}
          onLinkCode={setLinkingCode}
        />

        <QuantityEditModal
          target={quantityEdit}
          onClose={() => setQuantityEdit(null)}
          onSave={(codigo, qty) => {
            const before = readings.filter(r => r.codigo === codigo).length;
            handleEditQuantity(codigo, qty, false);
            if (qty > 0 && qty !== before) toast.success(`Quantidade atualizada para ${qty}`);
          }}
        />
      </main>

      {/* BARRA DE NAVEGAÇÃO INFERIOR MOBILE */}
      <div className="md:hidden">
        <CountingBottomNav
          onGoHome={onBackToMenu}
          onOpenSearch={() => setIsManualAddOpen(true)}
          onOpenScanner={() => setIsCameraOpen(true)}
          onUndo={undoLastReading}
          onExport={handleExportClick}
          readingsCount={readings.length}
          canUndo={readings.length > 0}
          isSearchOpen={isManualAddOpen}
        />
      </div>

      {/* Modal da Câmera para Escaneamento Mobile */}
      <CameraScannerModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onScan={handleCameraScan}
      />

      <div className="fixed top-0 left-[-9999px] z-[-10]">
        {chunks.map((chunk, i) => imageStyle === 'nova' ? (
          <ExportCards
            key={`nova-${i}`}
            ref={(el) => { exportRefs.current[i] = el; }}
            groupedData={chunk}
            origin={origin}
            client={client}
            personLabel={originPersonLabel(origin)}
            totalUnique={totalUnique}
            totalReadings={readings.length}
            totalVolumes={totalVolumes}
            page={i + 1}
            totalPages={chunks.length}
            stockBefore={(codigo) => currentStock.find(item => item.codigo === codigo)?.quantidade}
          />
        ) : (
          <ExportTable
            key={`classica-${i}`}
            ref={(el) => { exportRefs.current[i] = el; }}
            groupedData={chunk}
            origin={origin}
            client={client}
            totalUnique={totalUnique}
            totalReadings={readings.length}
            totalVolumes={totalVolumes}
            page={i + 1}
            totalPages={chunks.length}
          />
        ))}
      </div>

      {/* Manual Add Modal */}
      <ManualAddModal
        isOpen={isManualAddOpen}
        onClose={() => setIsManualAddOpen(false)}
        stock={currentStock}
        onAdd={handleManualAdd}
      />

      {/* Vincular código não cadastrado a uma roda do estoque */}
      <ManualAddModal
        isOpen={!!linkingCode}
        onClose={() => setLinkingCode(null)}
        stock={currentStock}
        mode="search"
        title={`Qual roda é ${linkingCode ?? ''}?`}
        subtitle="Escolha a roda do estoque; nas próximas vezes esse código já conta como ela"
        onAdd={(codigo) => { if (linkingCode) void linkCode(linkingCode, codigo); }}
      />

      {/* Modal de Exportação */}
      <ExportModal
        isOpen={isExportModalOpen}
        status={exportStatus}
        onClose={() => setIsExportModalOpen(false)}
        onShareImage={handleShareImage}
        onShareCsv={handleShareCsv}
        files={generatedFiles.files}
        hasFiles={generatedFiles.files.length > 0}
      />
    </div>
  );
}
