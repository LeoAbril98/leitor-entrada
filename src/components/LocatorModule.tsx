import React, { useState, useEffect, useRef, useMemo } from 'react';
import { isDoubleBox } from '../utils/volumeRules';
import { toast } from 'react-hot-toast';
import {
    AlertTriangle, ArrowLeft, Camera, Check, Copy, History, Home, Link2, Loader2, MapPin, Maximize2, Package, RotateCcw, ScanBarcode, Search, Truck, WifiOff,
} from 'lucide-react';
import { ManualAddModal } from './ManualAddModal';
import { CameraScannerModal } from './CameraScannerModal';
import { WheelVariationsSelector } from './WheelVariationsSelector';
import { LocatorHistoryModal, LocatorHistoryItem } from './LocatorHistoryModal';
import { OtherBranchStock } from './OtherBranchStock';
import { AppShell, ShellMode } from './ui/AppShell';
import { Avisos, ScanField, ScanNav, Sheet, Stripes } from './ui/parts';
import { getInventory, getCountingCodeLinks, getCachedCountingCodeLinks, saveCountingCodeLink, CountingCodeLinks } from '../lib/supabase';
import { StockItem } from '../types';
import { finishLabelText, getWheelPhotoUrl } from '../utils/photoUtils';
import { extractModel } from '../utils/wheelVariations';
import { dataCurta } from '../services/homeSummary';
import { getRomaneios, fetchAndSyncRomaneios, Romaneio } from '../services/romaneioService';
import { getSCOrderedWheels, SCOrderedWheel } from '../services/scLoadOrderService';
import { romaneioOrigin } from '../utils/romaneioOrigin';
import { useHardwareScanner, isTouchDevice } from '../hooks/useHardwareScanner';

const cleanCode = (value: string) => String(value || '').trim().toUpperCase();
/** O número do local diminui conforme o texto cresce, para caber no quadro */
const tamanhoLocal = (t: string) => (t.length <= 4 ? undefined : { fontSize: t.length <= 6 ? 38 : t.length <= 10 ? 27 : 21 });
const stripZeros = (value: string) => value.replace(/^0+/, '');
const sameCode = (a: string, b: string) => {
    const ca = cleanCode(a);
    const cb = cleanCode(b);
    return ca === cb || stripZeros(ca) === stripZeros(cb);
};

interface LocatorModuleProps {
    onBackToMenu: () => void;
    onNavigate: (mode: ShellMode) => void;
}

export const LocatorModule: React.FC<LocatorModuleProps> = ({ onBackToMenu, onNavigate }) => {
    const [inputValue, setInputValue] = useState('');
    // Abre na hora com a última cópia salva no aparelho; a atualizada chega em seguida
    const [stock, setStock] = useState<StockItem[]>(() => {
        try {
            const cached = JSON.parse(localStorage.getItem('@MK_INVENTORY_CACHE') || '[]');
            return Array.isArray(cached) ? cached : [];
        } catch { return []; }
    });
    const [loadingStock, setLoadingStock] = useState(true);
    // Código bipado enquanto o estoque ainda baixava: busca assim que chegar
    const pendingCode = useRef<string | null>(null);
    const [scannedItem, setScannedItem] = useState<StockItem | null>(null);
    const [scanError, setScanError] = useState(false);
    const [isManualAddOpen, setIsManualAddOpen] = useState(false);
    const [isCameraOpen, setIsCameraOpen] = useState(false);
    const [isPhotoZoomOpen, setIsPhotoZoomOpen] = useState(false);
    const [copiedCode, setCopiedCode] = useState(false);
    const [history, setHistory] = useState<LocatorHistoryItem[]>([]);
    const [isHistoryOpen, setIsHistoryOpen] = useState(false);
    const [romaneios, setRomaneios] = useState<Romaneio[]>([]);
    // Rodas pedidas da carga de SC (lista criada a partir do romaneio de SC)
    const [scOrdered, setScOrdered] = useState<SCOrderedWheel[]>([]);
    // Vínculos de código feitos na contagem (ex.: A1010 -> B2121) valem aqui também
    const [codeLinks, setCodeLinks] = useState<CountingCodeLinks>(() => getCachedCountingCodeLinks());
    // Último código bipado que não existe no estoque (mostra o botão de vincular)
    const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
    const [linkingCode, setLinkingCode] = useState<string | null>(null);
    // Quando o estoque veio da cópia salva (sem internet): data da última atualização
    const [staleSince, setStaleSince] = useState<string | null>(null);
    // Código lido que chegou a esta roda por vínculo
    const [linkedFrom, setLinkedFrom] = useState<string | null>(null);

    // Ajustes, Perfil ou variações abertos: o leitor e o foco esperam
    const [menuAberto, setMenuAberto] = useState(false);
    const [variacoesAbertas, setVariacoesAbertas] = useState(false);
    const janelaAberta = menuAberto || variacoesAbertas || isManualAddOpen || isPhotoZoomOpen || isHistoryOpen || isCameraOpen || !!linkingCode;

    const isTouch = useMemo(() => isTouchDevice(), []);
    const inputRef = useRef<HTMLInputElement>(null);

    // Audio refs
    const successSound = useRef<HTMLAudioElement | null>(null);
    const errorSound = useRef<HTMLAudioElement | null>(null);

    useEffect(() => {
        successSound.current = new Audio('/sounds/success.mp3');
        errorSound.current = new Audio('/sounds/error.mp3');
        if (successSound.current) successSound.current.load();
        if (errorSound.current) errorSound.current.load();

        // Carregar histórico local limitado aos últimos 10 itens
        try {
            const savedHistory = localStorage.getItem('@LOCATOR_HISTORY');
            if (savedHistory) {
                const parsed = JSON.parse(savedHistory);
                setHistory(Array.isArray(parsed) ? parsed.slice(0, 10) : []);
            }
        } catch (e) {
            console.error('Erro ao ler histórico de localização', e);
        }

        const fetchStock = async () => {
            const startedAt = Date.now();
            try {
                const data = await getInventory();
                if (data && data.length > 0) {
                    setStock(data as StockItem[]);
                }
                // getInventory só grava a data quando busca na nuvem; data antiga = usou a cópia salva (sem internet)
                const lastSync = localStorage.getItem('@MK_INVENTORY_LAST_SYNC');
                const lastSyncAt = lastSync ? Date.parse(lastSync) : NaN;
                setStaleSince(data && data.length > 0 && !(lastSyncAt >= startedAt - 1000) ? (lastSync || 'desconhecida') : null);
            } catch (err) {
                console.error('Erro ao buscar do Supabase', err);
            } finally {
                setLoadingStock(false);
            }
        };
        fetchStock();
        getCountingCodeLinks().then(setCodeLinks);

        // Carregar romaneios para checar se item está no caminhão
        try {
            setRomaneios(getRomaneios());
            fetchAndSyncRomaneios().then((list) => {
                if (list && list.length > 0) {
                    setRomaneios(list);
                }
            }).catch(() => { });
        } catch (e) {
            console.error('Erro ao ler romaneios no localizador:', e);
        }
    }, []);

    // Pedidos de rodas de SC das cargas de SC que ainda estão na lista de romaneios
    useEffect(() => {
        const scCargaIds = romaneios.filter(r => romaneioOrigin(r) === 'SC').map(r => r.id);
        if (scCargaIds.length === 0) { setScOrdered([]); return; }
        let cancelled = false;
        getSCOrderedWheels(scCargaIds)
            .then(list => { if (!cancelled) setScOrdered(list); })
            .catch(err => console.warn('Pedidos de SC indisponíveis no localizador:', err));
        return () => { cancelled = true; };
    }, [romaneios]);

    // No celular o leitor físico é recebido sem prender o foco (senão o teclado fica abrindo sozinho)
    useHardwareScanner({
        enabled: isTouch && !janelaAberta,
        value: inputValue,
        onChange: setInputValue,
        onScan: (code) => lookupCode(code),
    });

    useEffect(() => {
        if (!isTouch && !janelaAberta) {
            const focusInput = () => {
                if (document.activeElement?.closest('details')) return;
                if (document.activeElement?.tagName !== 'INPUT' || document.activeElement === inputRef.current) {
                    inputRef.current?.focus({ preventScroll: true });
                }
            };
            focusInput();
            const interval = setInterval(focusInput, 1000);
            return () => clearInterval(interval);
        }
    }, [isTouch, janelaAberta]);

    const addToHistory = (item: StockItem) => {
        setHistory((prev) => {
            const filtered = prev.filter(h => h.codigo !== item.codigo);
            const updated: LocatorHistoryItem[] = [
                {
                    id: `${item.codigo}-${Date.now()}`,
                    codigo: item.codigo,
                    descricao: item.descricao,
                    local: item.local || '---',
                    quantidade: item.quantidade ?? 0,
                    timestamp: Date.now(),
                },
                ...filtered,
            ].slice(0, 10);
            try {
                localStorage.setItem('@LOCATOR_HISTORY', JSON.stringify(updated));
            } catch (e) {
                console.error('Erro ao gravar histórico', e);
            }
            return updated;
        });
    };

    const handleClearHistory = () => {
        setHistory([]);
        try {
            localStorage.removeItem('@LOCATOR_HISTORY');
            toast.success('Histórico limpo');
        } catch (e) {
            console.error(e);
        }
    };

    const handleResetQuery = () => {
        setNotFoundCode(null);
        setLinkedFrom(null);
        if (scannedItem) {
            setScannedItem(null);
            setInputValue('');
            toast.success('Pronto para nova consulta');
        } else {
            setInputValue('');
        }
        inputRef.current?.focus();
    };

    // Roda chegando: romaneios do PR e pedidos de rodas da carga de SC.
    // O romaneio de SC em si não conta: aquela carga não vem toda para cá, só o que foi pedido.
    const romaneioMatch = useMemo(() => {
        if (!scannedItem) return null;
        const target = scannedItem.codigo;

        let prQtd = 0;
        let prTitulo = '';
        for (const r of romaneios) {
            if (romaneioOrigin(r) !== 'PR') continue;
            const matches = (r.itens || []).filter(it => sameCode(it.codigo, target) || (!!it.codigoOriginal && sameCode(it.codigoOriginal, target)));
            if (matches.length === 0) continue;
            if (!prTitulo) prTitulo = r.titulo || r.numero || 'Carga atual';
            matches.forEach(m => { prQtd += Number(m.quantidade) || 0; });
        }

        const scMatches = scOrdered.filter(w => sameCode(w.codigo, target));
        const scQtd = scMatches.reduce((acc, w) => acc + w.quantidade, 0);
        const scCargas = [...new Set(scMatches.map(w => w.cargaNumero).filter(Boolean))].join(', ');

        if (prQtd <= 0 && scQtd <= 0) return null;
        const isCaixaDupla = isDoubleBox(`${scannedItem.descricao || ''} ${cleanCode(target)}`.toUpperCase());
        const total = prQtd + scQtd;
        return {
            quantidade: total,
            caixas: isCaixaDupla ? Math.ceil(total / 2) : total,
            pr: prQtd > 0 ? { quantidade: prQtd, titulo: prTitulo } : null,
            sc: scQtd > 0 ? { quantidade: scQtd, cargas: scCargas } : null,
        };
    }, [scannedItem, romaneios, scOrdered]);

    const playSound = (ok: boolean) => {
        const sound = ok ? successSound.current : errorSound.current;
        if (sound) {
            sound.currentTime = 0;
            sound.play().catch(() => { });
        }
    };

    const showItem = (item: StockItem, fromCode?: string) => {
        setScannedItem(item);
        setNotFoundCode(null);
        setLinkedFrom(fromCode && !sameCode(fromCode, item.codigo) ? fromCode : null);
        addToHistory(item);
        setInputValue('');
        playSound(true);
    };

    /** Bipe, câmera, busca manual ou histórico: acha a roda (seguindo vínculos de código) ou avisa que não existe. */
    const lookupCode = (rawCode: string) => {
        const scanned = rawCode.trim();
        if (!scanned) return;
        const linked = codeLinks[scanned];
        const found = stock.find(item => item.codigo === (linked ?? scanned));

        if (found) {
            showItem(found, scanned);
            toast.success(linked ? `${scanned} → ${found.codigo}` : 'Item localizado');
            return;
        }

        // Ainda baixando o estoque: não diz "não encontrado"; procura quando terminar
        if (loadingStock) {
            pendingCode.current = scanned;
            setInputValue('');
            toast.loading(`Carregando o estoque… ${scanned} aparece assim que terminar`, { id: 'locator-pending' });
            return;
        }

        setScannedItem(null);
        setLinkedFrom(null);
        setNotFoundCode(scanned);
        setScanError(true);
        setTimeout(() => setScanError(false), 400);
        playSound(false);
        // Vibração longa e dupla (Android; o iPhone não permite vibrar pela web)
        try { navigator.vibrate?.([250, 120, 250]); } catch { /* ignore */ }
        toast.error(`Código não encontrado: ${scanned}`);
        setInputValue('');
    };

    useEffect(() => {
        if (loadingStock || !pendingCode.current) return;
        const code = pendingCode.current;
        pendingCode.current = null;
        toast.dismiss('locator-pending');
        lookupCode(code);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loadingStock, stock]);

    const handleSearch = (e?: React.FormEvent) => {
        e?.preventDefault();
        lookupCode(inputValue);
    };

    const handleManualSearch = (codigo: string) => lookupCode(codigo);

    /** Vincula um código não cadastrado a uma roda do estoque (o mesmo vínculo da contagem). */
    const linkCode = async (fromCode: string, toCode: string) => {
        setLinkingCode(null);
        const target = stock.find(item => item.codigo === toCode);
        if (!fromCode || !target || fromCode === toCode) return;
        setCodeLinks(prev => ({ ...prev, [fromCode]: toCode }));
        showItem(target, fromCode);
        const saved = await saveCountingCodeLink(fromCode, toCode, target.descricao);
        if (saved) toast.success(`${fromCode} agora abre ${target.descricao}`, { icon: '🔗', duration: 3000 });
        else toast(`${fromCode} vinculado neste aparelho, mas não foi salvo na nuvem.`, { icon: '⚠️', duration: 4000 });
    };


    const handleCopyCode = (codigo: string) => {
        navigator.clipboard.writeText(codigo);
        setCopiedCode(true);
        toast.success(`Código #${codigo} copiado!`);
        setTimeout(() => setCopiedCode(false), 2000);
    };

    const nav = (
        <ScanNav onCamera={() => setIsCameraOpen(true)} itens={[
            { nome: 'Início', icon: Home, onClick: onBackToMenu },
            { nome: 'Buscar', icon: Search, onClick: () => setIsManualAddOpen(true) },
            { nome: 'Histórico', icon: History, onClick: () => setIsHistoryOpen(true), badge: history.length },
            { nome: 'Nova busca', icon: RotateCcw, onClick: handleResetQuery },
        ]} />
    );

    const roda = () => {
        if (!scannedItem) return null;
        const { codigo, descricao } = scannedItem;
        const semEstoque = (Number(scannedItem.quantidade) || 0) <= 0;
        const local = String(scannedItem.local || '').trim();
        // getInventory troca local vazio/traços por "Sem local"
        const semLocal = !local || /^sem local$/i.test(local) || /^[-_]+$/.test(local);
        const acabamento = finishLabelText(descricao, codigo);
        const vem = romaneioMatch;
        return (
            <div className="mk-split mk-loc">
                <div>
                    <button type="button" className="mk-stage" onClick={() => setIsPhotoZoomOpen(true)} aria-label="Ampliar a foto">
                        <Stripes />
                        <img key={codigo} src={getWheelPhotoUrl(descricao, codigo)} alt="" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />
                        <i aria-hidden="true"><Maximize2 size={17} /></i>
                        <em>{extractModel(descricao, codigo)}</em>
                    </button>
                    <div className="mk-name">
                        <h2>{descricao}</h2>
                        <p>
                            {acabamento && <span>{acabamento}</span>}
                            <button type="button" onClick={() => handleCopyCode(codigo)} aria-label={`Copiar o código ${codigo}`}>{codigo}{copiedCode ? <Check size={16} /> : <Copy size={16} />}</button>
                            {linkedFrom && <span><Link2 size={16} />Código lido: {linkedFrom}</span>}
                        </p>
                    </div>
                    <div className="mk-duo">
                        {semLocal
                            ? <div className="mk-miss"><h3><AlertTriangle size={18} />Local</h3><strong style={{ fontSize: 24, marginTop: 8 }}>Sem local</strong></div>
                            : <div className="mk-red"><Stripes /><h3><MapPin size={18} />Local</h3><strong style={tamanhoLocal(local)}>{local}</strong></div>}
                        <div>
                            <h3><Package size={18} />Estoque aqui</h3>
                            <strong className={semEstoque ? 'mk-warn' : undefined}>{scannedItem.quantidade}</strong>
                            {semEstoque && <p className="mk-warn">{vem ? 'Tem roda chegando' : 'Sem estoque'}</p>}
                        </div>
                    </div>
                </div>
                <div>
                    <WheelVariationsSelector currentItem={scannedItem} allStock={stock} onSelectVariation={item => showItem(item)} onOverlay={setVariacoesAbertas} />
                    <OtherBranchStock key={codigo} codigo={codigo} />
                    {vem && (
                        <div className="mk-truck">
                            <Truck size={28} />
                            <div>
                                <b>{vem.quantidade} {vem.quantidade === 1 ? 'roda chegando' : 'rodas chegando'}, {vem.caixas} {vem.caixas === 1 ? 'caixa' : 'caixas'}</b>
                                {vem.pr && <p>Caminhão do Paraná, {vem.pr.titulo}<strong>{vem.pr.quantidade}</strong></p>}
                                {vem.sc && <p>Pedidas da carga de SC{vem.sc.cargas ? ` ${vem.sc.cargas}` : ''}<strong>{vem.sc.quantidade}</strong></p>}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        );
    };

    return (
        <AppShell active="locator" onNavigate={onNavigate} nav={nav} onOverlay={setMenuAberto}>
            {scanError && <div className="mk-flash" />}
            <Avisos />

            <div className="mk-top mk-many">
                <button type="button" className="mk-back" onClick={onBackToMenu} aria-label="Voltar ao Início"><ArrowLeft size={26} /></button>
                <div className="mk-ttl">
                    <h1>Localização</h1>
                    <p>{stock.length > 0 ? `${stock.length.toLocaleString('pt-BR')} rodas no cadastro` : 'Onde está a roda'}</p>
                </div>
                <button type="button" className="mk-ic mk-desk" onClick={() => setIsCameraOpen(true)} aria-label="Ler com a câmera"><Camera size={21} /><span>Câmera</span></button>
                <button type="button" className="mk-ic mk-desk" onClick={() => setIsManualAddOpen(true)} aria-label="Buscar roda"><Search size={21} /><span>Buscar</span></button>
                <button type="button" className="mk-ic mk-desk" onClick={() => setIsHistoryOpen(true)} aria-label="Consultas recentes"><History size={21} /><span>Histórico</span></button>
                <button type="button" className="mk-ic mk-desk" onClick={handleResetQuery} aria-label="Nova busca"><RotateCcw size={21} /><span>Nova busca</span></button>
            </div>

            {loadingStock && (
                <div className="mk-note" role="status">
                    <Loader2 size={24} className="mk-spin" />
                    <div>{stock.length === 0 ? 'Baixando o estoque' : 'Atualizando o estoque'}<small>{stock.length === 0 ? 'Já pode bipar: a roda aparece assim que terminar' : 'Você já pode bipar'}</small></div>
                </div>
            )}
            {/* Sem internet: os dados são da última cópia salva */}
            {staleSince && (
                <div className="mk-note mk-yel" role="status">
                    <WifiOff size={24} />
                    <div>Sem conexão<small>Estoque e locais {dataCurta(staleSince) ? `de ${dataCurta(staleSince)}` : 'da última cópia salva'}. Podem ter mudado.</small></div>
                </div>
            )}

            <ScanField ref={inputRef} value={inputValue} onChange={setInputValue} onSubmit={handleSearch} />

            {scannedItem ? roda() : notFoundCode ? (
                <div className="mk-alert mk-col" role="alert">
                    <AlertTriangle size={30} />
                    <div><b>Código não encontrado</b><small>{notFoundCode}</small></div>
                    <p>Se esta roda tem outro código no estoque, vincule uma vez. Nas próximas ela abre direto.</p>
                    <button type="button" onClick={() => setLinkingCode(notFoundCode)}><Link2 size={19} />Vincular a uma roda</button>
                </div>
            ) : (
                <div className="mk-empty">
                    <span><ScanBarcode size={44} /></span>
                    <h2>Pronto para bipar</h2>
                    <p>Bipe a etiqueta da roda ou digite o código para ver o local e o estoque.</p>
                </div>
            )}

            {isPhotoZoomOpen && scannedItem && (
                <Sheet title={extractModel(scannedItem.descricao, scannedItem.codigo) || 'Foto'} onClose={() => setIsPhotoZoomOpen(false)}>
                    <img className="mk-zoom" src={getWheelPhotoUrl(scannedItem.descricao, scannedItem.codigo)} alt={scannedItem.descricao} />
                    <div className="mk-who"><div><b>{scannedItem.descricao}</b><span className="mk-cod">{scannedItem.codigo}</span>{finishLabelText(scannedItem.descricao, scannedItem.codigo)}</div></div>
                </Sheet>
            )}

            <ManualAddModal
                isOpen={isManualAddOpen}
                onClose={() => setIsManualAddOpen(false)}
                stock={stock}
                onAdd={handleManualSearch}
                mode="search"
            />

            {/* Vincular código não cadastrado a uma roda do estoque (mesmo vínculo usado na contagem) */}
            <ManualAddModal
                isOpen={!!linkingCode}
                onClose={() => setLinkingCode(null)}
                stock={stock}
                mode="search"
                title={`Qual roda é ${linkingCode ?? ''}?`}
                subtitle="Escolha a roda do estoque; nas próximas vezes esse código já abre direto"
                onAdd={(codigo) => { if (linkingCode) void linkCode(linkingCode, codigo); }}
            />

            <CameraScannerModal
                isOpen={isCameraOpen}
                onClose={() => setIsCameraOpen(false)}
                onScan={handleManualSearch}
            />

            <LocatorHistoryModal
                isOpen={isHistoryOpen}
                onClose={() => setIsHistoryOpen(false)}
                history={history}
                onSelectItem={handleManualSearch}
                onClearHistory={handleClearHistory}
            />
        </AppShell>
    );
};
