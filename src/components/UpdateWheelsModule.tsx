import React, { useState, useEffect, useRef, useMemo } from 'react';
import { toast } from 'react-hot-toast';
import {
    AlertTriangle, ArrowLeft, Check, CheckCircle2, Download, Eraser, FileSpreadsheet, History, Home, ImageOff, LucideIcon,
    MapPin, ScanBarcode, Search, Trash2, Volume2, VolumeX, X
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { ConfirmDialog, ConfirmDialogConfig } from './ConfirmDialog';
import { ManualAddModal } from './ManualAddModal';
import { WheelLocationReading, ConsolidatedWheel, StockItem } from '../types';
import { getInventory } from '../lib/supabase';
import { cn } from '../utils';
import { isTouchDevice, useHardwareScanner } from '../hooks/useHardwareScanner';
import { AppShell, ShellMode } from './ui/AppShell';
import { Avisos, ScanField, Sheet, Stripes, Thumb, useTabela } from './ui/parts';

interface UpdateWheelsModuleProps {
    onBackToMenu: () => void;
    onNavigate: (mode: ShellMode) => void;
}

interface UpdateHistoryEntry {
    id: string;
    timestamp: number;
    data: ConsolidatedWheel[];
    locationCount: number;
    itemCount: number;
}

export const UpdateWheelsModule: React.FC<UpdateWheelsModuleProps> = ({ onBackToMenu, onNavigate }) => {
    const [view, setView] = useState<'scanning' | 'consolidated'>('scanning');
    const [historicoAberto, setHistoricoAberto] = useState(false);
    const [menuAberto, setMenuAberto] = useState(false);
    const [confirmar, setConfirmar] = useState<ConfirmDialogConfig | null>(null);
    const janelaAberta = historicoAberto || menuAberto || confirmar !== null;
    const tabela = useTabela();
    const [isTouch] = useState(isTouchDevice);
    const [tab, setTab] = useState<'all' | 'audit'>('all');
    const [readings, setReadings] = useState<WheelLocationReading[]>(() => {
        const saved = localStorage.getItem('@MK_WHEEL_LOCATION_READINGS');
        return saved ? JSON.parse(saved) : [];
    });
    const [currentLocation, setCurrentLocation] = useState(() => {
        return localStorage.getItem('@MK_LAST_LOCATION') || '';
    });
    const [inputValue, setInputValue] = useState('');
    const [stock, setStock] = useState<StockItem[]>([]);
    const [isManualAddOpen, setIsManualAddOpen] = useState(false);
    const [isMuted, setIsMuted] = useState(() => localStorage.getItem('@MK_UPDATE_MUTED') === 'true');
    const [includeDescriptionInExport, setIncludeDescriptionInExport] = useState(false);
    const [history, setHistory] = useState<UpdateHistoryEntry[]>(() => {
        const saved = localStorage.getItem('@MK_WHEEL_UPDATE_HISTORY');
        return saved ? JSON.parse(saved) : [];
    });

    const inputRef = useRef<HTMLInputElement>(null);
    const localRef = useRef<HTMLInputElement>(null);
    const successSound = useRef<HTMLAudioElement | null>(null);
    const errorSound = useRef<HTMLAudioElement | null>(null);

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
                console.error('Erro ao buscar do Supabase', err);
            }
        };
        fetchStock();
    }, []);

    useEffect(() => {
        localStorage.setItem('@MK_WHEEL_LOCATION_READINGS', JSON.stringify(readings));
    }, [readings]);

    useEffect(() => {
        localStorage.setItem('@MK_LAST_LOCATION', currentLocation);
    }, [currentLocation]);

    useEffect(() => {
        localStorage.setItem('@MK_UPDATE_MUTED', String(isMuted));
    }, [isMuted]);

    useEffect(() => {
        localStorage.setItem('@MK_WHEEL_UPDATE_HISTORY', JSON.stringify(history));
    }, [history]);

    useEffect(() => {
        if (janelaAberta) return;
        if (view === 'scanning' && currentLocation && !isManualAddOpen) {
            if (isTouch) return;
            const focusInput = () => {
                if (document.activeElement?.tagName !== 'INPUT' || document.activeElement === inputRef.current) {
                    inputRef.current?.focus({ preventScroll: true });
                }
            };
            focusInput();
            const interval = setInterval(focusInput, 1000);
            return () => clearInterval(interval);
        } else if (view === 'scanning' && !currentLocation && !isManualAddOpen) {
            localRef.current?.focus();
        }
    }, [view, currentLocation, isManualAddOpen, janelaAberta]);

    const playSound = (type: 'success' | 'error') => {
        if (isMuted) return;
        const sound = type === 'success' ? successSound.current : errorSound.current;
        if (sound) {
            sound.currentTime = 0;
            sound.play().catch(() => { });
        }
    };

    const handleAddReading = (e?: React.FormEvent, lido?: string) => {
        e?.preventDefault();
        const code = (lido ?? inputValue).trim().toUpperCase();
        if (!code) return;

        if (!currentLocation.trim()) {
            toast.error('Diga o local antes de bipar');
            localRef.current?.focus();
            playSound('error');
            return;
        }

        const newReading: WheelLocationReading = {
            id: crypto.randomUUID(),
            roda: code,
            local: currentLocation.toUpperCase().trim(),
            timestamp: Date.now(),
        };

        setReadings(prev => [newReading, ...prev]);
        setInputValue('');
        playSound('success');
        toast.success(`${code} em ${currentLocation}`);
    };

    const handleManualSearch = (codigo: string) => {
        if (!currentLocation.trim()) {
            toast.error('Diga o local antes de escolher a roda');
            localRef.current?.focus();
            return;
        }

        const newReading: WheelLocationReading = {
            id: crypto.randomUUID(),
            roda: codigo.toUpperCase(),
            local: currentLocation.toUpperCase().trim(),
            timestamp: Date.now(),
        };

        setReadings(prev => [newReading, ...prev]);
        playSound('success');
        toast.success(`${codigo} em ${currentLocation}`);
    };

    // Leitor físico: vale mesmo sem o campo ativo (depois de tocar num botão)
    useHardwareScanner({
        enabled: view === 'scanning' && !janelaAberta && !isManualAddOpen,
        value: inputValue, onChange: setInputValue, onScan: code => handleAddReading(undefined, code),
    });

    const clearAll = () => {
        setConfirmar({
            title: 'Limpar tudo o que foi bipado?', message: 'Apaga as rodas e os locais desta lista. As planilhas já geradas continuam no histórico.',
            actions: [
                { label: 'Limpar a lista', variant: 'danger', icon: <Trash2 size={19} />, onClick: () => { setReadings([]); toast.success('Lista limpa'); } },
                { label: 'Voltar', onClick: () => {} },
            ],
        });
    };

    const handleClearLocal = () => {
        setCurrentLocation('');
        localRef.current?.focus();
    };

    const consolidatedData = useMemo(() => {
        const groups: Record<string, { locais: Set<string>, latestTimestamp: number }> = {};
        
        readings.forEach(r => {
            if (!groups[r.roda]) {
                groups[r.roda] = { locais: new Set(), latestTimestamp: r.timestamp };
            }
            groups[r.roda].locais.add(r.local);
            // Garante que o timestamp seja sempre o da última bipagem daquela roda
            if (r.timestamp > groups[r.roda].latestTimestamp) {
                groups[r.roda].latestTimestamp = r.timestamp;
            }
        });

        return Object.entries(groups)
            .map(([roda, data]) => ({
                roda,
                locais: Array.from(data.locais).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })),
                latestTimestamp: data.latestTimestamp
            }))
            // ORDENAÇÃO: Maior timestamp (mais recente) no topo
            .sort((a, b) => b.latestTimestamp - a.latestTimestamp)
            // Remove o campo temporário para manter compatibilidade com o tipo ConsolidatedWheel
            .map(({ roda, locais }): ConsolidatedWheel => ({ roda, locais }));
    }, [readings]);

    const expectedWheels = useMemo(() => {
        if (!currentLocation || currentLocation.trim().length < 2) return [];
        const search = currentLocation.trim().toUpperCase();
        return stock.filter(item => {
            if (!item.local) return false;
            const itemLocal = item.local.toUpperCase();
            return itemLocal.includes(search);
        });
    }, [stock, currentLocation]);

    const auditData = useMemo(() => {
        const aqui = currentLocation.toUpperCase().trim();
        return expectedWheels.map(item => {
            const isScanned = consolidatedData.some(c => c.roda === item.codigo.toUpperCase() && c.locais.includes(aqui));
            return {
                ...item,
                isScanned
            };
        }).sort((a, b) => Number(a.isScanned) - Number(b.isScanned));
    }, [expectedWheels, consolidatedData, currentLocation]);

    const handleExportExcel = () => {
        const worksheetData = consolidatedData.map(item => {
            const base = { 'Roda': item.roda, 'Locais': item.locais.join(', ') };
            if (includeDescriptionInExport) {
                const dbItem = stock.find(s => s.codigo === item.roda);
                return { ...base, 'Descrição': dbItem?.descricao || '---' };
            }
            return base;
        });

        const ws = XLSX.utils.json_to_sheet(worksheetData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Atualização Rodas");
        const fileName = `atualizacao_rodas_${new Date().toISOString().split('T')[0]}.xlsx`;
        XLSX.writeFile(wb, fileName);
        
        // Save to History
        const newEntry: UpdateHistoryEntry = {
            id: crypto.randomUUID(),
            timestamp: Date.now(),
            data: consolidatedData,
            locationCount: Array.from(new Set(readings.map(r => r.local))).length,
            itemCount: consolidatedData.length
        };
        setHistory(prev => [newEntry, ...prev].slice(0, 20)); // Keep last 20

        toast.success('Planilha gerada e salva no histórico');
    };

    const baixarDeNovo = (h: UpdateHistoryEntry) => {
        const ws = XLSX.utils.json_to_sheet(h.data.map(item => ({ 'Roda': item.roda, 'Locais': item.locais.join(', ') })));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Histórico Atualização");
        XLSX.writeFile(wb, `historico_rodas_${new Date(h.timestamp).toISOString().split('T')[0]}.xlsx`);
        toast.success('Planilha baixada');
    };

    const doCadastro = (codigo: string) => stock.find(s => s.codigo.toUpperCase() === codigo);
    const linhas = consolidatedData.map(item => ({ ...item, db: doCadastro(item.roda) }));
    const locais = new Set(readings.map(r => r.local)).size;
    const achadas = auditData.filter(a => a.isScanned).length;
    const bipando = view === 'scanning';
    const finalizar = () => { setView('consolidated'); window.scrollTo({ top: 0 }); };
    const voltar = () => { setView('scanning'); window.scrollTo({ top: 0 }); };

    const nav = bipando ? (
        <nav className="mk-nav mk-nav-acao" aria-label="Atalhos">
            <button type="button" onClick={onBackToMenu}><span><Home size={23} /></span>Início</button>
            <button type="button" onClick={() => setIsManualAddOpen(true)}><span><Search size={23} /></span>Buscar</button>
            <button type="button" onClick={() => setHistoricoAberto(true)}><span><History size={23} /></span>Histórico</button>
            <button type="button" className="mk-go" onClick={finalizar} disabled={readings.length === 0}>Finalizar</button>
        </nav>
    ) : (
        <nav className="mk-nav mk-nav2" aria-label="Atalhos">
            <button type="button" className="mk-line" onClick={voltar}><ScanBarcode size={21} />Voltar a bipar</button>
            <button type="button" className="mk-go" onClick={handleExportExcel} disabled={readings.length === 0}><FileSpreadsheet size={21} />Gerar Excel</button>
        </nav>
    );
    const topo = (nome: string, Icon: LucideIcon, onClick: () => void) => (
        <button type="button" className="mk-ic mk-desk" onClick={onClick} aria-label={nome}><Icon size={21} /><span>{nome}</span></button>
    );
    const foto = (db?: StockItem) => db ? <Thumb descricao={db.descricao} codigo={db.codigo} /> : <span className="mk-th mk-noimg"><ImageOff size={24} /></span>;
    const nome = (codigo: string, db?: StockItem) => (
        <>{db ? <b>{db.descricao}</b> : <b className="mk-warn">Não está no cadastro</b>}<span className="mk-cod">{codigo}</span></>
    );
    const chips = (roda: string, ls: string[]) => (
        <div className="mk-chs">{ls.map(l => (
            <span key={l} className="mk-chip mk-sel"><MapPin size={16} />{l}
                <button type="button" onClick={() => setReadings(prev => prev.filter(r => !(r.roda === roda && r.local === l)))} aria-label={`Tirar o local ${l} de ${roda}`}><X size={17} /></button></span>
        ))}</div>
    );
    const apagar = (roda: string) => (
        <button type="button" className="mk-more" onClick={() => setReadings(prev => prev.filter(r => r.roda !== roda))} aria-label={`Tirar ${roda} da lista`}><Trash2 size={20} /></button>
    );

    const bipadas = () => linhas.length === 0 ? (
        <div className="mk-empty"><span><ScanBarcode size={44} /></span><h2>Nada bipado ainda</h2>
            <p>{currentLocation ? `Bipe as rodas que estão em ${currentLocation}.` : 'Diga o local e bipe as rodas que estão nele.'}</p></div>
    ) : tabela ? (
        <table className="mk-tb mk-tbl">
            <thead><tr><th>Roda</th><th>Antes</th><th>Estoque</th><th>Novo local</th><th><span className="mk-sr">Tirar</span></th></tr></thead>
            <tbody>{linhas.map(({ roda, locais: ls, db }) => (
                <tr key={roda}>
                    <td><div>{foto(db)}<div className="mk-rd">{nome(roda, db)}</div></div></td>
                    <td className="mk-word">{db?.local || '---'}</td><td>{db?.quantidade ?? '---'}</td><td>{chips(roda, ls)}</td><td>{apagar(roda)}</td>
                </tr>
            ))}</tbody>
        </table>
    ) : (
        <ul className="mk-li mk-cnt">{linhas.map(({ roda, locais: ls, db }) => (
            <li key={roda}>
                {foto(db)}
                <div className="mk-rd">
                    <div className="mk-rowhd mk-rh"><div>{nome(roda, db)}</div>{apagar(roda)}</div>
                    {db && <p><span>Antes <strong>{db.local || '---'}</strong></span><span>Estoque <strong>{db.quantidade}</strong></span></p>}
                    {chips(roda, ls)}
                </div>
            </li>
        ))}</ul>
    );

    const esperadas = () => auditData.length === 0 ? (
        <div className="mk-empty"><span><MapPin size={44} /></span><h2>Nenhuma roda esperada</h2><p>No cadastro não há roda com o local {currentLocation}.</p></div>
    ) : (
        <ul className="mk-li mk-cnt mk-aud">{auditData.map(item => (
            <li key={item.codigo}>
                <Thumb descricao={item.descricao} codigo={item.codigo} />
                <div className="mk-rd"><b>{item.descricao}</b><span className="mk-cod">{item.codigo}</span>
                    <p>{item.isScanned ? <span className="mk-cer"><Check size={17} strokeWidth={3} />Achada</span> : <span className="mk-warn"><AlertTriangle size={16} />Falta achar</span>}
                        {item.local.toUpperCase().trim() !== currentLocation.trim() && <span>Local <strong>{item.local}</strong></span>}<span>Estoque <strong>{item.quantidade}</strong></span></p></div>
                {!item.isScanned && <button type="button" className="mk-tag" onClick={() => handleManualSearch(item.codigo)} aria-label={`${item.descricao} está aqui`}>Está aqui</button>}
            </li>
        ))}</ul>
    );

    return (
        <AppShell active="update-wheels" onNavigate={onNavigate} nav={nav} onOverlay={setMenuAberto}>
            <Avisos />
            <div className="mk-top mk-many">
                <button type="button" className={cn('mk-back', !bipando && 'mk-keep')} onClick={bipando ? onBackToMenu : voltar} aria-label={bipando ? 'Voltar ao Início' : 'Voltar a bipar'}><ArrowLeft size={26} /></button>
                <div className="mk-ttl"><h1>{bipando ? 'Locais' : 'Resultado'}</h1><p>{bipando ? 'Bipe as rodas e diga onde estão' : 'Confira antes de gerar a planilha'}</p></div>
                {bipando ? <>
                    <button type="button" className={cn('mk-ic', isMuted && 'mk-sel')} aria-pressed={isMuted} onClick={() => setIsMuted(!isMuted)} aria-label={isMuted ? 'Ligar o som' : 'Desligar o som'}>{isMuted ? <VolumeX size={21} /> : <Volume2 size={21} />}</button>
                    {topo('Buscar', Search, () => setIsManualAddOpen(true))}
                    {topo('Histórico', History, () => setHistoricoAberto(true))}
                    <button type="button" className="mk-go mk-desk mk-fin" onClick={finalizar} disabled={readings.length === 0}><Check size={20} />Finalizar{linhas.length > 0 && ` ${linhas.length}`}</button>
                </> : <>
                    {topo('Voltar a bipar', ScanBarcode, voltar)}
                    <button type="button" className="mk-go mk-desk mk-fin" onClick={handleExportExcel} disabled={readings.length === 0}><FileSpreadsheet size={20} />Gerar Excel</button>
                </>}
            </div>

            {bipando ? <>
                <div className="mk-cab mk-cabl">
                    <label className="mk-local mk-red">
                        <Stripes /><MapPin size={30} />
                        <span><small>{currentLocation ? 'Bipando no local' : 'Onde as rodas estão?'}</small>
                            <input ref={localRef} type="text" value={currentLocation} placeholder="Ex: A7" autoComplete="off" spellCheck={false} autoCapitalize="characters" enterKeyHint="done"
                                onChange={e => { setCurrentLocation(e.target.value.toUpperCase()); setTab('all'); }}
                                onKeyDown={e => { if (e.key === 'Enter' && currentLocation.trim()) (isTouch ? e.currentTarget.blur() : inputRef.current?.focus()); }} /></span>
                        {currentLocation && <button type="button" onClick={e => { e.preventDefault(); handleClearLocal(); }}><Eraser size={20} />Trocar</button>}
                    </label>
                    <ScanField ref={inputRef} value={inputValue} onChange={setInputValue} onSubmit={handleAddReading} />
                </div>
                <div className={cn('mk-tabs', currentLocation ? 'mk-tab3' : 'mk-tab1')}>
                    <button type="button" aria-pressed={tab === 'all'} className={cn(tab === 'all' && 'mk-sel')} onClick={() => setTab('all')}>Bipadas<small>{linhas.length}</small></button>
                    {currentLocation && <button type="button" aria-pressed={tab === 'audit'} className={cn(tab === 'audit' && 'mk-sel')} onClick={() => setTab('audit')}><span>Esperadas<span className="mk-emq"> em {currentLocation}</span></span><small>{achadas} de {auditData.length}</small></button>}
                    <button type="button" onClick={clearAll} disabled={readings.length === 0} aria-label="Limpar tudo"><Trash2 size={20} /></button>
                </div>
                {tab === 'audit' && currentLocation ? esperadas() : bipadas()}
            </> : (
                <div className="mk-larg">
                    <div className="mk-duo">
                        <div className="mk-red"><Stripes /><h3><CheckCircle2 size={18} />Rodas</h3><strong>{linhas.length}</strong></div>
                        <div><h3><MapPin size={18} />Locais</h3><strong>{locais}</strong></div>
                    </div>
                    <label className="mk-note mk-marq">
                        <div>Descrição na planilha<small>Sai com o nome da roda ao lado do código</small></div>
                        <input type="checkbox" checked={includeDescriptionInExport} onChange={() => setIncludeDescriptionInExport(!includeDescriptionInExport)} />
                        <i aria-hidden="true"><Check size={18} strokeWidth={3} /></i>
                    </label>
                    <ul className="mk-li">{linhas.map(({ roda, locais: ls, db }) => (
                        <li key={roda}>{foto(db)}<div className="mk-rd">{nome(roda, db)}</div><div className="mk-lcs">{ls.map(l => <b key={l}>{l}</b>)}</div></li>
                    ))}</ul>
                </div>
            )}

            {historicoAberto && (
                <Sheet title="Planilhas geradas" onClose={() => setHistoricoAberto(false)}>
                    <p className="mk-hint">As últimas 20, guardadas neste aparelho.</p>
                    {history.length === 0 ? <p className="mk-hint">Nenhuma planilha gerada ainda.</p> : (
                        <ul className="mk-li">{history.map(h => (
                            <li key={h.id}><button type="button" className="mk-opt" onClick={() => baixarDeNovo(h)}>
                                <span><FileSpreadsheet size={22} /></span>
                                <div><b>{new Date(h.timestamp).toLocaleDateString('pt-BR')} às {new Date(h.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</b>
                                    <small>{h.itemCount} {h.itemCount === 1 ? 'roda' : 'rodas'}, {h.locationCount} {h.locationCount === 1 ? 'local' : 'locais'}</small></div>
                                <Download size={21} />
                            </button></li>
                        ))}</ul>
                    )}
                </Sheet>
            )}
            <ConfirmDialog config={confirmar} onClose={() => setConfirmar(null)} />
            <ManualAddModal isOpen={isManualAddOpen} onClose={() => setIsManualAddOpen(false)} stock={stock} onAdd={handleManualSearch} mode="search" />
        </AppShell>
    );
};
