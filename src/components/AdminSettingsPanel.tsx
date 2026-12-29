import React, { useState, useEffect, useMemo } from 'react';
import { Camera, Check, ChevronLeft, ChevronRight, Copy, ImageOff, ListFilter, RefreshCw, RotateCcw, SearchX } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { 
    getInventory, 
    getPhotoOverrides, 
    deletePhotoOverride
} from '../lib/supabase';
import { 
    getWheelPhotoUrl, 
    setPhotoOverrides, 
    getModelAndFinish,
    getWheelPhotoDetails,
    WheelPhotoDetails,
    PhotoStatusType
} from '../utils/photoUtils';
import { StockItem } from '../types';
import { WheelPhotosModal } from './WheelPhotosModal';
import { cn } from '../utils';
import { ConfirmDialog, ConfirmDialogConfig } from './ConfirmDialog';
import { ShellMode } from './ui/AppShell';
import { BotaoTopo, Busca, Filtros, Topo, Vazio } from './ui/campos';
import { Carregando, TelaAdmin } from './ui/EntrarEquipe';
import { Sheet } from './ui/parts';

interface AdminSettingsPanelProps {
    onBack: () => void;
    onNavigate: (mode: ShellMode) => void;
}

type TabType = 'all' | 'no_photo' | 'fallback' | 'exact' | 'override';
type SortOption = 'no_photo_first' | 'codigo_asc' | 'descricao_asc' | 'stock_desc' | 'stock_asc';

export const AdminSettingsPanel: React.FC<AdminSettingsPanelProps> = ({ onBack, onNavigate }) => {
    const [stock, setStock] = useState<StockItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    
    // Filtros e Busca
    const [searchQuery, setSearchQuery] = useState("");
    const [activeTab, setActiveTab] = useState<TabType>('all');
    const [selectedModel, setSelectedModel] = useState<string>("");
    const [selectedAro, setSelectedAro] = useState<string>("");
    const [selectedFinish, setSelectedFinish] = useState<string>("");
    const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'out_of_stock'>('all');
    const [sortBy, setSortBy] = useState<SortOption>('no_photo_first');

    // Paginação
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState<number>(24);

    // Modal de Foto
    const [photoItem, setPhotoItem] = useState<{ codigo: string; descricao: string } | null>(null);
    const [copiedCode, setCopiedCode] = useState<string | null>(null);

    useEffect(() => {
        loadData();
    }, []);

    // Resetar para página 1 sempre que os filtros mudarem
    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery, activeTab, selectedModel, selectedAro, selectedFinish, stockFilter, sortBy, itemsPerPage]);

    const loadData = async () => {
        setIsLoading(true);
        try {
            const [inventory, overrides] = await Promise.all([
                getInventory(),
                getPhotoOverrides()
            ]);
            setPhotoOverrides(overrides);
            setStock(inventory || []);
        } catch (error) {
            console.error(error);
            toast.error("Erro ao carregar dados do catálogo");
        } finally {
            setIsLoading(false);
        }
    };

    const handleRefresh = async () => {
        setIsRefreshing(true);
        try {
            const [inventory, overrides] = await Promise.all([
                getInventory(),
                getPhotoOverrides()
            ]);
            setPhotoOverrides(overrides);
            setStock(inventory || []);
            toast.success("Catálogo e fotos atualizados!");
        } catch (error) {
            toast.error("Erro ao recarregar dados");
        } finally {
            setIsRefreshing(false);
        }
    };

    // Copiar código do item
    const handleCopyCode = (codigo: string, e: React.MouseEvent) => {
        e.stopPropagation();
        navigator.clipboard.writeText(codigo);
        setCopiedCode(codigo);
        toast.success(`Código ${codigo} copiado!`);
        setTimeout(() => setCopiedCode(null), 2000);
    };

    // Estatísticas Globais (KPIs)
    const metrics = useMemo(() => {
        let total = stock.length;
        let noPhoto = 0;
        let fallback = 0;
        let exact = 0;
        let override = 0;
        let inStock = 0;

        stock.forEach(item => {
            const details = getWheelPhotoDetails(item.descricao, item.codigo);
            if (details.hasOverride) override++;
            if (details.status === 'none') noPhoto++;
            else if (details.status === 'fallback') fallback++;
            else if (details.status === 'exact') exact++;

            if ((item.quantidade || 0) > 0) inStock++;
        });

        return { total, noPhoto, fallback, exact, override, inStock };
    }, [stock]);

    // Opções únicas de Modelos
    const availableModels = useMemo(() => {
        const map = new Map<string, number>();
        stock.forEach(item => {
            const { modelCode } = getModelAndFinish(item.descricao);
            if (modelCode) {
                map.set(modelCode, (map.get(modelCode) || 0) + 1);
            }
        });
        return Array.from(map.entries())
            .map(([model, count]) => ({ model, count }))
            .sort((a, b) => a.model.localeCompare(b.model));
    }, [stock]);

    // Opções únicas de Aros
    const availableAros = useMemo(() => {
        const map = new Map<string, number>();
        stock.forEach(item => {
            const match = item.descricao.toUpperCase().match(/\b(1[3-9]|2[0-6])(?=X|\b)/);
            if (match) {
                const aro = match[1];
                map.set(aro, (map.get(aro) || 0) + 1);
            }
        });
        return Array.from(map.entries())
            .map(([aro, count]) => ({ aro, count }))
            .sort((a, b) => Number(a.aro) - Number(b.aro));
    }, [stock]);

    // Opções únicas de Acabamentos
    const availableFinishes = useMemo(() => {
        const map = new Map<string, number>();
        stock.forEach(item => {
            const { finishAbbr } = getModelAndFinish(item.descricao);
            if (finishAbbr) {
                map.set(finishAbbr, (map.get(finishAbbr) || 0) + 1);
            }
        });
        return Array.from(map.entries())
            .map(([finish, count]) => ({ finish, count }))
            .sort((a, b) => a.finish.localeCompare(b.finish));
    }, [stock]);

    // Filtragem Completa e Ordenação
    const filteredItemsWithDetails = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();

        return stock
            .map(item => {
                const details = getWheelPhotoDetails(item.descricao, item.codigo);
                const aroMatch = item.descricao.toUpperCase().match(/\b(1[3-9]|2[0-6])(?=X|\b)/);
                const itemAroNumber = aroMatch ? aroMatch[1] : '';
                return {
                    item,
                    details,
                    itemAroNumber
                };
            })
            .filter(({ item, details, itemAroNumber }) => {
                // 1. Filtro por Aba de Status
                if (activeTab === 'no_photo' && details.status !== 'none') return false;
                if (activeTab === 'fallback' && details.status !== 'fallback') return false;
                if (activeTab === 'exact' && details.status !== 'exact') return false;
                if (activeTab === 'override' && !details.hasOverride) return false;

                // 2. Filtro por Busca de Texto
                if (query) {
                    const matchCode = item.codigo.toLowerCase().includes(query);
                    const matchDesc = item.descricao.toLowerCase().includes(query);
                    const matchModel = details.modelCode.toLowerCase().includes(query);
                    const matchFinish = details.finishAbbr.toLowerCase().includes(query);
                    if (!matchCode && !matchDesc && !matchModel && !matchFinish) return false;
                }

                // 3. Filtro por Modelo
                if (selectedModel && details.modelCode !== selectedModel) return false;

                // 4. Filtro por Aro
                if (selectedAro && itemAroNumber !== selectedAro) return false;

                // 5. Filtro por Acabamento
                if (selectedFinish && details.finishAbbr !== selectedFinish) return false;

                // 6. Filtro por Estoque
                const stockQty = item.quantidade || 0;
                if (stockFilter === 'in_stock' && stockQty <= 0) return false;
                if (stockFilter === 'out_of_stock' && stockQty > 0) return false;

                return true;
            })
            .sort((a, b) => {
                if (sortBy === 'no_photo_first') {
                    // Ordem de prioridade: Sem foto (0) > Genérica (1) > Override (2) > Exata (3)
                    const getRank = (status: PhotoStatusType) => {
                        if (status === 'none') return 0;
                        if (status === 'fallback') return 1;
                        if (status === 'override_item' || status === 'override_model') return 2;
                        return 3;
                    };
                    const rankA = getRank(a.details.status);
                    const rankB = getRank(b.details.status);
                    if (rankA !== rankB) return rankA - rankB;
                    return a.item.descricao.localeCompare(b.item.descricao);
                }
                if (sortBy === 'codigo_asc') {
                    return a.item.codigo.localeCompare(b.item.codigo);
                }
                if (sortBy === 'descricao_asc') {
                    return a.item.descricao.localeCompare(b.item.descricao);
                }
                if (sortBy === 'stock_desc') {
                    return (b.item.quantidade || 0) - (a.item.quantidade || 0);
                }
                if (sortBy === 'stock_asc') {
                    return (a.item.quantidade || 0) - (b.item.quantidade || 0);
                }
                return 0;
            });
    }, [stock, activeTab, searchQuery, selectedModel, selectedAro, selectedFinish, stockFilter, sortBy]);

    // Paginação
    const totalItems = filteredItemsWithDetails.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
    const paginatedItems = useMemo(() => {
        const start = (currentPage - 1) * itemsPerPage;
        return filteredItemsWithDetails.slice(start, start + itemsPerPage);
    }, [filteredItemsWithDetails, currentPage, itemsPerPage]);

    // Abrir Modal de Foto
    const handleOpenPhotoSelection = (item: StockItem) => setPhotoItem({ codigo: item.codigo, descricao: item.descricao });

    // Remover Override / Restaurar Padrão
    const [filtrar, setFiltrar] = useState(false);
    const [confirmar, setConfirmar] = useState<ConfirmDialogConfig | null>(null);
    const handleRemoveOverride = async (item: StockItem, details: WheelPhotoDetails) => {
        const isItemOverride = details.status === 'override_item';
        const loadingToast = toast.loading("Restaurando foto original...");
        try {
            const success = await deletePhotoOverride({
                model: details.modelCode,
                finish: details.finishAbbr,
                item_codigo: isItemOverride ? item.codigo : undefined
            });

            if (success) {
                toast.success("Foto restaurada com sucesso!", { id: loadingToast });
                const overrides = await getPhotoOverrides();
                setPhotoOverrides(overrides);
                setStock(current => [...current]);
            } else {
                toast.error("Não deu para tirar a foto trocada", { id: loadingToast });
            }
        } catch (err) {
            toast.error("Erro ao comunicar com o servidor", { id: loadingToast });
        }
    };

    // Limpar todos os filtros
    const handleClearFilters = () => {
        setSearchQuery("");
        setActiveTab('all');
        setSelectedModel("");
        setSelectedAro("");
        setSelectedFinish("");
        setStockFilter('all');
        setSortBy('no_photo_first');
    };

    // Filtros da janela (a busca e a situação da foto ficam na tela)
    const ligados = [selectedModel, selectedAro, selectedFinish, stockFilter !== 'all', sortBy !== 'no_photo_first'].filter(Boolean).length;
    const SITUACAO = { none: 'Sem foto', fallback: 'Parecida', exact: 'Certa' } as Record<string, string>;
    const pedirRestauro = (item: StockItem, details: WheelPhotoDetails) => setConfirmar({
        title: 'Voltar à foto do catálogo?',
        message: details.status === 'override_item'
            ? `A foto enviada para o código ${item.codigo} sai.`
            : `A foto enviada para todas as ${details.modelCode} ${details.finishAbbr} sai.`,
        actions: [{ label: 'Tirar a foto enviada', variant: 'danger', onClick: () => void handleRemoveOverride(item, details) }, { label: 'Voltar', onClick: () => {} }],
    });
    const escolha = (nome: string, value: string, onChange: (v: string) => void, opcoes: [string, string][]) => (
        <label className="mk-field"><span>{nome}</span><span className="mk-in">
            <select aria-label={nome} value={value} onChange={e => onChange(e.target.value)}>{opcoes.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        </span></label>
    );

    return (
        <TelaAdmin onNavigate={onNavigate}>
            <Topo dentro titulo="Fotos das rodas" texto={isLoading ? 'Carregando' : `${metrics.total.toLocaleString('pt-BR')} rodas no cadastro`} onBack={onBack} voltar="Voltar à Administração">
                <BotaoTopo icon={RefreshCw} nome="Atualizar" onClick={handleRefresh} disabled={isRefreshing || isLoading} girando={isRefreshing} />
            </Topo>
            <Filtros nome="Situação da foto" value={activeTab} onChange={setActiveTab} itens={[
                { id: 'all', nome: 'Todas', n: metrics.total },
                { id: 'no_photo', nome: 'Sem foto', n: metrics.noPhoto, atencao: metrics.noPhoto > 0 },
                { id: 'fallback', nome: 'Parecida', n: metrics.fallback },
                { id: 'exact', nome: 'Certa', n: metrics.exact },
                { id: 'override', nome: 'Enviada', n: metrics.override },
            ]} />
            <div className="mk-bf">
                <Busca value={searchQuery} onChange={setSearchQuery} dica="Código, modelo ou cor" />
                <button type="button" className={cn('mk-ic', ligados > 0 && 'mk-sel')} onClick={() => setFiltrar(true)} aria-label={ligados ? `Filtrar, ${ligados} ligados` : 'Filtrar'}><ListFilter size={21} />{ligados > 0 && <b>{ligados}</b>}<span>Filtrar</span></button>
            </div>
            {activeTab === 'fallback' && <p className="mk-dica">Usam a foto de outra cor do mesmo modelo.</p>}

            {isLoading ? <Carregando texto="Carregando o cadastro" />
                : totalItems === 0 ? (
                    <Vazio icon={activeTab === 'no_photo' && !ligados && !searchQuery ? Check : SearchX} titulo={activeTab === 'no_photo' && !ligados && !searchQuery ? 'Todas têm foto' : 'Nenhuma roda encontrada'} texto="Mude a busca ou limpe os filtros.">
                        <button type="button" className="mk-line" onClick={handleClearFilters}>Limpar filtros</button>
                    </Vazio>
                ) : <>
                    <p className="mk-dica">{totalItems.toLocaleString('pt-BR')} {totalItems === 1 ? 'roda encontrada' : 'rodas encontradas'}</p>
                    <ul className="mk-fo">
                        {paginatedItems.map(({ item, details }) => {
                            const semFoto = details.status === 'none';
                            return (
                                <li key={item.codigo} className="mk-pc">
                                    <div className={cn('mk-im', semFoto && 'mk-no')}>
                                        {semFoto ? <ImageOff size={40} /> : <img src={details.url} alt="" loading="lazy" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} onLoad={e => { e.currentTarget.style.visibility = ''; }} />}
                                        <em className={cn(semFoto && 'mk-amb')}>{details.hasOverride ? 'Enviada' : SITUACAO[details.status] ?? 'Certa'}</em>
                                    </div>
                                    <b>{item.descricao}</b>
                                    <button type="button" className="mk-cod mk-cp" aria-label={`Copiar o código ${item.codigo}`} onClick={e => handleCopyCode(item.codigo, e)}>{item.codigo}{copiedCode === item.codigo ? <Check size={15} /> : <Copy size={14} />}</button>
                                    <p>Estoque <strong>{(item.quantidade || 0).toLocaleString('pt-BR')}</strong></p>
                                    <p style={{ marginBottom: 8 }}>{[details.modelCode, details.finishAbbr].filter(Boolean).join(', ')}{details.hasOverride && (details.overrideScope === 'item' ? '. Foto só deste código' : '. Foto de todo o grupo')}</p>
                                    <div>
                                        <button type="button" className={semFoto ? 'mk-tag mk-w' : 'mk-line'} onClick={() => handleOpenPhotoSelection(item)}><Camera size={18} />{semFoto ? 'Colocar foto' : 'Trocar foto'}</button>
                                        {details.hasOverride && <button type="button" className="mk-ic" title="Voltar à foto do catálogo" aria-label="Voltar à foto do catálogo" onClick={() => pedirRestauro(item, details)}><RotateCcw size={19} /></button>}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                    {totalPages > 1 && (
                        <div className="mk-pgs">
                            <button type="button" className="mk-ic" aria-label="Página anterior" disabled={currentPage === 1} onClick={() => { setCurrentPage(p => Math.max(1, p - 1)); window.scrollTo(0, 0); }}><ChevronLeft size={22} /></button>
                            <div>Página {currentPage} de {totalPages}<small>{(currentPage - 1) * itemsPerPage + 1} a {Math.min(currentPage * itemsPerPage, totalItems)} de {totalItems.toLocaleString('pt-BR')}</small></div>
                            <button type="button" className="mk-ic" aria-label="Próxima página" disabled={currentPage === totalPages} onClick={() => { setCurrentPage(p => Math.min(totalPages, p + 1)); window.scrollTo(0, 0); }}><ChevronRight size={22} /></button>
                        </div>
                    )}
                </>}

            {filtrar && (
                <Sheet title="Filtrar" onClose={() => setFiltrar(false)}>
                    <div className="mk-sels">
                        {escolha('Modelo', selectedModel, setSelectedModel, [['', `Todos (${availableModels.length})`], ...availableModels.map(({ model, count }): [string, string] => [model, `${model} (${count})`])])}
                        {escolha('Aro', selectedAro, setSelectedAro, [['', 'Todos'], ...availableAros.map(({ aro, count }): [string, string] => [aro, `Aro ${aro} (${count})`])])}
                        {escolha('Acabamento', selectedFinish, setSelectedFinish, [['', 'Todos'], ...availableFinishes.map(({ finish, count }): [string, string] => [finish, `${finish} (${count})`])])}
                        {escolha('Estoque', stockFilter, v => setStockFilter(v as typeof stockFilter), [['all', `Todos (${stock.length})`], ['in_stock', 'Só com estoque'], ['out_of_stock', 'Sem estoque']])}
                        {escolha('Ordem', sortBy, v => setSortBy(v as SortOption), [['no_photo_first', 'Sem foto primeiro'], ['codigo_asc', 'Código, A a Z'], ['descricao_asc', 'Descrição, A a Z'], ['stock_desc', 'Maior estoque'], ['stock_asc', 'Menor estoque']])}
                        {escolha('Por página', String(itemsPerPage), v => setItemsPerPage(Number(v)), [['24', '24'], ['48', '48'], ['96', '96']])}
                    </div>
                    <div className="mk-end mk-envb2">
                        <button type="button" className="mk-line" onClick={handleClearFilters}>Limpar</button>
                        <button type="button" className="mk-go" onClick={() => setFiltrar(false)}>Ver {totalItems.toLocaleString('pt-BR')} {totalItems === 1 ? 'roda' : 'rodas'}</button>
                    </div>
                </Sheet>
            )}
            <ConfirmDialog config={confirmar} onClose={() => setConfirmar(null)} />
            {/* Fotos da roda: principal, etiqueta, real, caixa... por código, nas rodas marcadas */}
            {photoItem && (
                <WheelPhotosModal target={photoItem} items={stock} onClose={() => setPhotoItem(null)} onSaved={() => setStock(current => [...current])} />
            )}
        </TelaAdmin>
    );
};
