import React, { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowUp, Check, ChevronLeft, ChevronRight, IdCard, Images, Link2, Play, ChevronDown, Loader2, Share2, Boxes, CircleDot, FilterX, CircleSlash, Disc3, Moon, RefreshCw, Search, Settings, SlidersHorizontal, Sun, SunMoon, X } from 'lucide-react';
import { getItemPrices, getPdfPrices, getPriceTable, getStockSnapshot, getSystemCatalog, getRings, getWheelSpecs, getTireSpecs, ItemPrice, Ring, PriceTable, StockSnapshotRow, TireSpec, WheelSpec } from '../lib/supabase';
import { findTireSpec, TirePanel } from './TireSpec';
import { findSpec, SpecPanel } from './WheelSpec';
import { LOGIN_OBRIGATORIO, useSession } from '../lib/auth';
import { TIRE_REPORT } from '../data/tireReport';
import { getExtraPhotosOf, getPhotoVersion, isVideoUrl, getWheelGallery, getWheelPhotoDetails, subscribePhotos } from '../utils/photoUtils';
import { captureCard } from '../utils/shareCard';
import { buildStockWheels, hiddenFromStock, LINE_FILTERS, lineLabel, lineOf, modelName, matchesStockQuery, parseStockQuery, StockKind, StockState, StockWheel } from '../utils/stockSearch';
import { FINISH_NAMES } from '../utils/finishes';
import { FlagPR, FlagSC, FlagSP } from './StateFlags';
import { cn } from '../utils';
import { PriceSheet } from './PriceSheet';
import { CarSheet } from './CarSheet';
import { clientLink, ProfileSheet, SalesMode, ThemeMode } from './StockProfile';
import { downloadReportCsv } from '../utils/stockCsv';
import toast, { Toaster } from 'react-hot-toast';
import type { StockVisual } from './StockView';

// Última lista do estoque guardada no aparelho, para abrir na hora nas próximas vezes.
const STOCK_CACHE_KEY = '@MK_STOCK_CACHE_v1';
type StockCache = { at: number; rows: StockSnapshotRow[]; updatedAt?: string | null };

function readStockCache(): StockCache | null {
    try {
        const c = JSON.parse(localStorage.getItem(STOCK_CACHE_KEY) || 'null') as StockCache | null;
        return c && Array.isArray(c.rows) && c.rows.length ? c : null;
    } catch { return null; }
}

function writeStockCache(rows: StockSnapshotRow[], updatedAt: string | null) {
    try { localStorage.setItem(STOCK_CACHE_KEY, JSON.stringify({ at: Date.now(), rows, updatedAt })); }
    catch { /* sem espaço: só não guarda */ }
}

// Preços só existem com login: ficam guardados à parte e somem ao tocar em Sair.
const PRICE_CACHE_KEY = '@MK_PRICE_CACHE_v1';
type PriceData = { manual: Record<string, ItemPrice>; pdf: Record<string, ItemPrice>; table: PriceTable | null };
function readPriceCache(): PriceData | null {
    try { return JSON.parse(localStorage.getItem(PRICE_CACHE_KEY) || 'null'); } catch { return null; }
}

export function wheelsFromSnapshot(rows: StockSnapshotRow[], prices: Record<string, ItemPrice>, pdfPrices: Record<string, ItemPrice> = {}) {
    const map = (k: StockState) => new Map(rows.map(r => [String(r.codigo || '').trim().toUpperCase(), r[k]]));
    const wheels = buildStockWheels(rows as any, { PR: map('PR'), SC: map('SC'), SP: map('SP') }, prices, pdfPrices);
    indexTires(wheels);
    return wheels;
}

// Pneu sem foto usa a de outro com o mesmo desenho de banda (ex.: 96H e 98H N729 WL):
// tira o índice de carga/velocidade do começo e os hífens para comparar.
const tireGroups = new Map<string, StockWheel[]>();
const tireKey = (w: StockWheel) => w.acabamento.replace(/^\d{2,3}[A-Z]{1,2}\b[\s-]*/, '').replace(/-/g, '').trim();
function indexTires(wheels: StockWheel[]) {
    tireGroups.clear();
    for (const w of wheels) {
        if (w.kind !== 'pneu') continue;
        const k = tireKey(w);
        if (k) tireGroups.set(k, [...(tireGroups.get(k) || []), w]);
    }
}
// Só para mostrar na lista (com a etiqueta "ilustrativa"): a foto pode ter outra medida impressa,
// então não vai no WhatsApp.
function photoOf(w: StockWheel): ReturnType<typeof getWheelPhotoDetails> & { borrowed?: boolean } {
    const photo = getWheelPhotoDetails(w.descricao, w.codigo);
    if (w.kind !== 'pneu' || !photo.isPlaceholder) return photo;
    // Foto do próprio pneu tirada do relatório do sistema (a mesma do PDF)
    const doRelatorio = TIRE_REPORT[w.codigo.trim().toUpperCase()]?.foto;
    if (doRelatorio) return { ...photo, url: doRelatorio, isPlaceholder: false };
    for (const peer of tireGroups.get(tireKey(w)) || []) {
        if (peer.codigo === w.codigo) continue;
        const other = getWheelPhotoDetails(peer.descricao, peer.codigo);
        if (!other.isPlaceholder) return { ...other, borrowed: true };
    }
    return photo;
}

const PAGE = 40;
export const MAX_SHARE = 10;

export const STATES: { id: StockState; label: string; Flag: React.FC<{ className?: string }> }[] = [
    { id: 'PR', label: 'PR', Flag: FlagPR },
    { id: 'SC', label: 'SC', Flag: FlagSC },
    { id: 'SP', label: 'SP', Flag: FlagSP },
];

export const fmt = (n: number) => n.toLocaleString('pt-BR');
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const toggle = (list: string[], value: string) =>
    list.includes(value) ? list.filter(v => v !== value) : [...list, value];

// Fica com os chips mais usados primeiro, mas aro em ordem numérica.
const countBy = (wheels: StockWheel[], pick: (w: StockWheel) => string[]) => {
    const counts = new Map<string, number>();
    wheels.forEach(w => pick(w).forEach(k => k && counts.set(k, (counts.get(k) || 0) + 1)));
    return counts;
};

// client: versão para clientes (sem preços, sem quantidades e sem a aba Preços)
// Visual: só o app interno passa (StockView). Os sites de fora usam o desenho deste arquivo e nem baixam o outro
interface Props { onBackToMenu: () => void; standalone?: boolean; client?: boolean; Visual?: StockVisual }

export const StockModule: React.FC<Props> = ({ onBackToMenu, standalone = false, client = false, Visual }) => {
    const [rows, setRows] = useState<StockSnapshotRow[] | null>(null);
    // Login da equipe: libera os preços. Modo visita esconde os preços mesmo logado.
    const session = useSession();
    const [mode, setMode] = useState<SalesMode>(() => localStorage.getItem('stock_mode') === 'visita' ? 'visita' : 'vendas');
    useEffect(() => { localStorage.setItem('stock_mode', mode); }, [mode]);
    const [priceData, setPriceData] = useState<PriceData | null>(null);
    const liberado = !!session || !LOGIN_OBRIGATORIO;
    const showPrices = !client && liberado && mode === 'vendas';
    // Sem login vê como o cliente: sem quantidades nem filiais.
    const hideQty = client || !liberado;
    // Catálogo do sistema (SGM568 + rodas novas com estoque das linhas C, E, F, G, I, K, L, M, R e S,
    // que o robô acrescenta de hora em hora): só essas rodas aparecem. Sem catálogo, aparecem todas.
    const [catalog, setCatalog] = useState<Set<string> | null>(null);
    useEffect(() => { getSystemCatalog().then(setCatalog).catch(() => setCatalog(null)); }, []);
    const wheels = useMemo(() => {
        const list = rows && wheelsFromSnapshot(rows, showPrices ? priceData?.manual ?? {} : {}, showPrices ? priceData?.pdf ?? {} : {});
        if (!list || !catalog) return list;
        return list.filter(w => w.kind !== 'roda' || catalog.has(String(w.codigo).trim().toUpperCase()));
    }, [rows, priceData, showPrices, catalog]);
    const [error, setError] = useState(false);
    const [updatedAt, setUpdatedAt] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    // Link com filtro (?aro=15&fura=4X100…) ou com rodas escolhidas (?sel=COD1,COD2), mandado pelo vendedor
    const [linkParams] = useState(() => new URLSearchParams(window.location.search));
    const listParam = (k: string) => (linkParams.get(k) || '').split(',').map(v => v.trim()).filter(Boolean);
    const [picked, setPicked] = useState<string[]>(() => listParam('sel'));
    const [query, setQuery] = useState(() => linkParams.get('q') || '');
    const [chipAros, setChipAros] = useState<string[]>(() => listParam('aro'));
    const [chipFuras, setChipFuras] = useState<string[]>(() => listParam('fura'));
    const [state, setState] = useState<StockState | 'ALL'>('ALL');
    // Zeradas aparecem por padrão (0 0 0); o filtro "Só com estoque" esconde
    const [onlyStock, setOnlyStock] = useState(false);
    const [gerando, setGerando] = useState<{ feito: number; total: number } | null>(null);
    const [escondido, setEscondido] = useState(false);
    const pdfEscondido = useRef(false);
    const [limit, setLimit] = useState(PAGE);
    const [zoom, setZoom] = useState<StockWheel | null>(null);
    // Fichas técnicas (cubo, anel, carga, assentamento): abertas para todos, guardadas no aparelho
    const [specs, setSpecs] = useState<WheelSpec[]>(() => {
        try { return JSON.parse(localStorage.getItem('@MK_SPEC_CACHE_v1') || '[]'); } catch { return []; }
    });
    const [rings, setRings] = useState<Ring[]>(() => {
        try { return JSON.parse(localStorage.getItem('@MK_RING_CACHE_v1') || '[]'); } catch { return []; }
    });
    const [tireSpecs, setTireSpecs] = useState<TireSpec[]>(() => {
        try { return JSON.parse(localStorage.getItem('@MK_TIRE_SPEC_CACHE_v1') || '[]'); } catch { return []; }
    });
    const loadSpecs = useCallback(() => {
        getTireSpecs()
            .then(list => { setTireSpecs(list); try { localStorage.setItem('@MK_TIRE_SPEC_CACHE_v1', JSON.stringify(list)); } catch { /* sem espaço */ } })
            .catch(err => console.warn('Fichas de pneus indisponíveis (rodou pneus_ficha.sql?):', err));
        getWheelSpecs()
            .then(list => { setSpecs(list); try { localStorage.setItem('@MK_SPEC_CACHE_v1', JSON.stringify(list)); } catch { /* sem espaço */ } })
            .catch(err => console.warn('Fichas técnicas indisponíveis (rodou rodas_ficha.sql?):', err));
        getRings()
            .then(list => { setRings(list); try { localStorage.setItem('@MK_RING_CACHE_v1', JSON.stringify(list)); } catch { /* sem espaço */ } })
            .catch(err => console.warn('Anéis indisponíveis (rodou rodas_aneis.sql?):', err));
    }, []);
    const zoomCardRef = useRef<HTMLDivElement>(null);
    // Fotos da roda ampliada: principal + etiqueta, real, caixa... (cadastradas no admin)
    const [zoomIdx, setZoomIdx] = useState(0);
    const zoomTouchX = useRef<number | null>(null);
    useEffect(() => setZoomIdx(0), [zoom]);
    const galleryVersion = useSyncExternalStore(subscribePhotos, getPhotoVersion);
    const zoomGallery = useMemo(() => {
        if (!zoom) return [];
        const list = getWheelGallery(zoom.descricao, zoom.codigo);
        return list[0]?.tipo === 'principal' ? list : [{ tipo: 'principal', label: 'Principal', url: '' }, ...list];
    }, [zoom, galleryVersion]);
    const zoomExtra = zoomIdx > 0 ? zoomGallery[zoomIdx] : undefined;
    const stepZoom = (d: number) => setZoomIdx(i => (i + d + zoomGallery.length) % zoomGallery.length);
    const [lines, setLines] = useState<string[]>(() => listParam('linha'));
    const [acabs, setAcabs] = useState<string[]>(() => listParam('acab'));
    // Situação: '' todas, 'em' só em linha, 'fora' só fora de linha (F.L)
    const [situacao, setSituacao] = useState<'' | 'em' | 'fora'>(() => { const v = listParam('situacao')[0]; return v === 'em' || v === 'fora' ? v : ''; });
    const [ets, setEts] = useState<string[]>(() => listParam('et'));
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [profileOpen, setProfileOpen] = useState(false);
    const [kind, setKind] = useState<StockKind>(() => linkParams.get('tipo') === 'pneu' ? 'pneu' : 'roda');
    // Aba aberta: lista do estoque (Rodas/Pneus), tabela de Preços ou consulta por Carro
    const [view, setView] = useState<'stock' | 'precos' | 'carros'>('stock');
    const prices = view !== 'stock';
    // Sem preço liberado, a aba Preços não existe
    useEffect(() => { if (!showPrices && view === 'precos') setView('stock'); }, [showPrices, view]);
    const openView = (next: 'precos' | 'carros') => {
        if (view === next) return;
        exitSelecting(); clearAll(); setView(next); window.scrollTo({ top: 0 });
    };
    // Aparência: Automático (segue o celular, inclusive se ele trocar com a página aberta),
    // Claro ou Escuro. A escolha fica em localStorage 'theme', a mesma chave do app.
    const [theme, setTheme] = useState<ThemeMode>(() => {
        const saved = localStorage.getItem('theme');
        return saved === 'light' || saved === 'dark' ? saved : 'auto';
    });
    useEffect(() => {
        const media = window.matchMedia?.('(prefers-color-scheme: dark)');
        const apply = () => document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'auto' && !!media?.matches));
        apply();
        if (theme === 'auto') localStorage.removeItem('theme'); else localStorage.setItem('theme', theme);
        if (theme !== 'auto' || !media) return;
        media.addEventListener('change', apply);
        return () => media.removeEventListener('change', apply);
    }, [theme]);
    const [showTop, setShowTop] = useState(false);
    // A faixa de aro/furação fica sempre recolhida: abre pela setinha, ao tocar na busca
    // ou passando o mouse no topo (computador).
    const compact = true;
    // Palavras da aba: roda (feminino) ou pneu (masculino)
    const noun = kind === 'pneu'
        ? { one: 'pneu', many: 'pneus', none: 'Nenhum pneu encontrado', hint: 'Tente outro aro ou medida', sel: 'selecionado', sels: 'selecionados' }
        : { one: 'roda', many: 'rodas', none: 'Nenhuma roda encontrada', hint: 'Tente outro aro ou furação', sel: 'selecionada', sels: 'selecionadas' };
    const [headerH, setHeaderH] = useState(0);
    const headerRef = useRef<HTMLElement>(null);
    // Faixa escondida aberta de novo sem subir: pela setinha (celular) ou passando o mouse (computador)
    const [peek, setPeek] = useState(false);
    const peekRef = useRef(false);
    const animUntil = useRef(0);
    const setPeekBoth = (v: boolean) => {
        if (peekRef.current === v) return;
        peekRef.current = v; setPeek(v);
        animUntil.current = Date.now() + 350;
    };

    // Seleção de várias rodas para mandar juntas no WhatsApp
    const [selecting, setSelecting] = useState(false);
    const [selected, setSelected] = useState<string[]>([]);
    const [, setReadyTick] = useState(0);
    const files = useRef(new Map<string, File | null | undefined>());
    const sentinel = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let cancelled = false;
        setError(false);
        // Mostra na hora a última lista guardada no aparelho e troca pela nova quando chegar.
        const cached = readStockCache();
        if (cached) { setRows(cached.rows); setUpdatedAt(cached.updatedAt ?? null); }
        getStockSnapshot()
            .then(snap => {
                if (cancelled) return;
                setRows(snap.rows);
                setUpdatedAt(snap.updatedAt);
                writeStockCache(snap.rows, snap.updatedAt);
            })
            .catch(() => {
                if (cancelled) return;
                if (!cached) setError(true);
                // Cliente não precisa saber de estoque: mostra o catálogo guardado sem aviso
                else if (!client) toast.error(`Sem conexão: mostrando o estoque de ${new Date(cached.at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`, { id: 'stock-offline' });
            });
        return () => { cancelled = true; };
    }, [attempt]);

    // Preços: só com login (o Supabase não devolve nada sem login). A versão cliente nem pede.
    const userId = session?.user.id;
    useEffect(() => {
        if (client || session === undefined) return;
        if (!userId && LOGIN_OBRIGATORIO) { localStorage.removeItem(PRICE_CACHE_KEY); setPriceData(null); return; }
        let cancelled = false;
        const cached = readPriceCache();
        if (cached) setPriceData(cached);
        Promise.all([getItemPrices(), getPdfPrices(), getPriceTable()])
            .then(([manual, pdf, table]) => {
                if (cancelled) return;
                const data = { manual: manual.prices, pdf, table };
                setPriceData(data);
                try { localStorage.setItem(PRICE_CACHE_KEY, JSON.stringify(data)); } catch { /* sem espaço */ }
            })
            .catch(err => { console.warn('Preços indisponíveis:', err); if (!cancelled && !cached) toast.error('Não foi possível carregar os preços', { id: 'prices-error' }); });
        return () => { cancelled = true; };
    }, [client, userId, session === undefined, attempt]);

    // Sem quantidades (cliente): todas as filiais e sem o filtro de estoque
    useEffect(() => { if (hideQty) { setState('ALL'); setOnlyStock(false); } }, [hideQty]);

    useEffect(() => { loadSpecs(); }, [loadSpecs, attempt]);

    const deferredQuery = useDeferredValue(query);
    const parsed = useMemo(() => parseStockQuery(deferredQuery), [deferredQuery]);

    // Base: o que tem saldo (no estado escolhido), antes dos filtros de busca.
    const base = useMemo(() => (wheels || []).filter(w => {
        if (w.kind !== kind) return false;
        // Link com rodas escolhidas: só elas, tenham ou não saldo
        if (picked.length) return picked.includes(w.codigo);
        // Outras marcas (fora das linhas MKR) não fazem parte do catálogo: ficam fora da lista e da busca.
        if (w.kind === 'roda' && lineOf(w) === 'OUTRAS') return false;
        // Tiradas do catálogo (cliente e equipe)
        if (hiddenFromStock(w)) return false;
        // Cliente: o catálogo inteiro (sem selo; quantidades não aparecem)
        if (client) return true;
        // Filial escolhida: o que tem saldo nela. Todas: tudo, zeradas inclusive, ou só com estoque.
        if (state !== 'ALL') return w.qty[state] > 0;
        return !onlyStock || w.total > 0;
    }), [wheels, kind, state, onlyStock, client, picked]);

    // Busca + aro + furação; os filtros do painel (linha, acabamento, ET) vêm depois.
    const searched = useMemo(
        () => base.filter(w => matchesStockQuery(w, parsed, chipAros, chipFuras)),
        [base, parsed, chipAros, chipFuras]
    );
    const byLine = useMemo(() => lines.length ? searched.filter(w => lines.includes(lineOf(w))) : searched, [searched, lines]);
    const byAcab = useMemo(() => acabs.length ? byLine.filter(w => acabs.includes(acabKey(w))) : byLine, [byLine, acabs]);
    const byEt = useMemo(() => ets.length ? byAcab.filter(w => ets.includes(w.et)) : byAcab, [byAcab, ets]);
    const results = useMemo(() => !situacao ? byEt : byEt.filter(w => !!w.foraDeLinha === (situacao === 'fora')), [byEt, situacao]);
    const flCount = useMemo(() => byEt.filter(w => w.foraDeLinha).length, [byEt]);

    // Opções do painel: só o que existe com os filtros anteriores, mais usadas primeiro.
    const lineOptions = useMemo(() => {
        const counts = countBy(searched, w => [lineOf(w)]);
        return LINE_FILTERS.filter(l => counts.has(l) || lines.includes(l)).map(l => [l, counts.get(l) || 0] as const);
    }, [searched, lines]);
    // Acabamento pela sigla do código (B, BD e BDS são opções separadas), em ordem alfabética
    const acabOptions = useMemo(() => {
        const counts = countBy(byLine, w => [acabKey(w)]);
        acabs.forEach(a => counts.has(a) || counts.set(a, 0));
        return [...counts.entries()].filter(([a]) => a).sort((a, b) => a[0].localeCompare(b[0]));
    }, [byLine, acabs]);
    const etOptions = useMemo(() => {
        const counts = countBy(byAcab, w => [w.et]);
        ets.forEach(e => counts.has(e) || counts.set(e, 0));
        return [...counts.entries()].sort((a, b) => Number(a[0]) - Number(b[0]));
    }, [byAcab, ets]);

    const panelCount = lines.length + acabs.length + ets.length + (situacao ? 1 : 0) + (onlyStock ? 1 : 0);

    const aroChips = useMemo(() => {
        const counts = countBy(base, w => [w.aro]);
        return [...counts.keys()].sort((a, b) => Number(a) - Number(b));
    }, [base]);

    // Furações que existem nos aros escolhidos (ou todas).
    const furaChips = useMemo(() => {
        const aros = [...parsed.aros, ...chipAros];
        const scope = aros.length ? base.filter(w => aros.includes(w.aro)) : base;
        const counts = countBy(scope, w => kind === 'pneu' ? [w.pneu] : w.furacaoKeys);
        [...(kind === 'pneu' ? parsed.pneus : parsed.furacoes), ...chipFuras].forEach(f => counts.has(f) || counts.set(f, 0));
        if (kind === 'pneu') return [...counts.keys()].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
        // Ordem numérica: 3x112, 4x98, 4x100, 4x108… 5x100, 5x114…
        const num = (f: string) => f.split('X').map(Number);
        return [...counts.keys()].sort((a, b) => num(a)[0] - num(b)[0] || num(a)[1] - num(b)[1]);
    }, [base, parsed, chipAros, chipFuras, kind]);

    const activeAros = new Set([...parsed.aros, ...chipAros]);
    const activeFuras = new Set([...(kind === 'pneu' ? parsed.pneus : parsed.furacoes), ...chipFuras]);
    const hasFilters = query.trim() !== '' || chipAros.length > 0 || chipFuras.length > 0 || panelCount > 0;

    // Chip ativo que veio do texto: clicar tira do texto.
    const removeTokens = (test: (token: ReturnType<typeof parseStockQuery>) => boolean) =>
        setQuery(q => q.split(/\s+/).filter(t => t && !test(parseStockQuery(t))).join(' '));

    const onAro = (aro: string) => {
        if (parsed.aros.includes(aro)) removeTokens(t => t.aros.includes(aro));
        else setChipAros(list => toggle(list, aro));
    };
    const onFura = (fura: string) => {
        if (kind === 'pneu' && parsed.pneus.includes(fura)) removeTokens(t => t.pneus.includes(fura));
        else if (kind === 'roda' && parsed.furacoes.includes(fura)) removeTokens(t => t.furacoes.includes(fura));
        else setChipFuras(list => toggle(list, fura));
    };

    const clearPanel = () => { setLines([]); setAcabs([]); setEts([]); setSituacao(''); setOnlyStock(false); };
    const clearAll = () => { setQuery(''); setChipAros([]); setChipFuras([]); clearPanel(); };
    const switchKind = (next: StockKind) => {
        if (prices) { setView('stock'); setQuery(''); window.scrollTo({ top: 0 }); }
        if (next === kind) return;
        clearAll();
        setKind(next);
        window.scrollTo({ top: 0 });
    };

    // Faixa aberta some de novo depois de 120px rolados para baixo na mesma direção.
    useEffect(() => {
        let last = Math.max(0, window.scrollY);
        let run = 0;
        let frame = 0;
        const update = () => {
            frame = 0;
            const y = Math.max(0, window.scrollY);
            const max = document.documentElement.scrollHeight - window.innerHeight;
            const dy = y - last;
            last = y;
            setShowTop(y > 700);
            if (y >= max - 4) run = 0; // rebote no fim da página: não mexe
            else run = (dy > 0) === (run > 0) ? run + dy : dy;
            // Aberta: volta a esconder quando desce a lista (sem tirar o foco da busca)
            if (peekRef.current && run > 120 && document.activeElement?.tagName !== 'INPUT') { setPeekBoth(false); run = 0; }
        };
        const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => { window.removeEventListener('scroll', onScroll); if (frame) cancelAnimationFrame(frame); };
    }, []);

    // O cabeçalho é fixo; o espaço reservado acompanha a altura dele aberto,
    // para a lista não pular quando a faixa some.
    useLayoutEffect(() => {
        const el = headerRef.current;
        if (!el) return;
        // Mede só com a faixa fechada, para a lista não pular quando ela abre por cima
        let timer = 0;
        const measure = () => {
            if (peekRef.current) return;
            const wait = animUntil.current - Date.now();
            if (wait > 0) { clearTimeout(timer); timer = window.setTimeout(measure, wait + 20); return; }
            setHeaderH(el.offsetHeight);
        };
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => { ro.disconnect(); clearTimeout(timer); };
    }, []);

    const byCode = useMemo(() => new Map((wheels || []).map(w => [w.codigo, w])), [wheels]);

    const toggleSelect = useCallback((w: StockWheel) => {
        setSelected(list => {
            if (list.includes(w.codigo)) return list.filter(c => c !== w.codigo);
            if (list.length >= MAX_SHARE) { toast.error(`Máximo de ${MAX_SHARE} fotos por envio`); return list; }
            // Já baixa a foto agora: o celular só abre o compartilhar se for logo após o toque.
            if (!files.current.has(w.codigo)) {
                files.current.set(w.codigo, undefined);
                photoFile(w).then(f => { files.current.set(w.codigo, f); setReadyTick(t => t + 1); });
            }
            return [...list, w.codigo];
        });
    }, []);

    const exitSelecting = () => { setSelecting(false); setSelected([]); };
    const preparing = selected.some(c => files.current.get(c) === undefined);
    const selectedPhotos = selected.filter(c => files.current.get(c)).length;

    const sendSelected = async () => {
        if (!window.isSecureContext) { toast.error(INSECURE_MSG, { duration: 6000 }); return; }
        const items = selected.map(c => byCode.get(c)).filter((w): w is StockWheel => !!w);
        // Só as fotos, sem texto junto. O texto da lista só vai quando nenhuma roda tem foto.
        const text = items.map(w => `• ${wheelLine(w)}`).join('\n');
        const photos = items.map(w => files.current.get(w.codigo)).filter((f): f is File => !!f);
        try {
            if (isDesktop() && photos.length) {
                // Computador: uma foto vai copiada (Ctrl+V na conversa); várias, baixadas para arrastar
                if (photos.length === 1) await copyImage(photos[0]);
                else { photos.forEach(downloadFile); toast.success(`${photos.length} fotos baixadas: arraste para a conversa`); }
            } else if (photos.length && navigator.canShare?.({ files: photos })) {
                await navigator.share({ files: photos });
            } else if (navigator.share) {
                await navigator.share({ text });
            } else {
                await navigator.clipboard.writeText(text);
                toast.success('Lista copiada: cole na conversa');
                return;
            }
            exitSelecting();
        } catch (err) {
            if ((err as Error)?.name !== 'AbortError') toast.error('Não foi possível compartilhar');
        }
    };

    /** Link do catálogo de clientes: com as rodas escolhidas, ou com a busca/filtros desta tela */
    const buildLink = (codes?: string[]) => {
        const p = new URLSearchParams();
        if (kind === 'pneu') p.set('tipo', 'pneu');
        if (codes?.length) p.set('sel', codes.join(','));
        else {
            if (query.trim()) p.set('q', query.trim());
            if (chipAros.length) p.set('aro', chipAros.join(','));
            if (chipFuras.length) p.set('fura', chipFuras.join(','));
            if (lines.length) p.set('linha', lines.join(','));
            if (acabs.length) p.set('acab', acabs.join(','));
            if (situacao) p.set('situacao', situacao);
            if (ets.length) p.set('et', ets.join(','));
        }
        const qs = p.toString().replace(/%2C/gi, ',');
        return clientLink() + (qs ? `/?${qs}` : '');
    };

    const sendLink = async (codes?: string[]) => {
        const url = buildLink(codes);
        try {
            // No computador o compartilhar do sistema atrapalha: copia o link para colar no WhatsApp Web
            if (navigator.share && !isDesktop()) await navigator.share({ text: url });
            else { await navigator.clipboard.writeText(url); toast.success('Link copiado: cole na conversa'); }
            exitSelecting();
        } catch (err) {
            if ((err as Error)?.name !== 'AbortError') {
                try { await navigator.clipboard.writeText(url); toast.success('Link copiado: cole na conversa'); }
                catch { toast.error('Não foi possível compartilhar'); }
            }
        }
    };

    const showAll = () => {
        setPicked([]);
        window.history.replaceState(null, '', window.location.pathname);
    };

    // Volta ao topo da lista e recomeça a paginação quando o filtro muda.
    useEffect(() => { setLimit(PAGE); }, [parsed, chipAros, chipFuras, state, onlyStock, lines, acabs, ets, situacao, kind, picked]);

    useEffect(() => {
        const el = sentinel.current;
        if (!el) return;
        const io = new IntersectionObserver(entries => {
            if (entries[0].isIntersecting) setLimit(l => l + PAGE);
        }, { rootMargin: '600px' });
        io.observe(el);
        return () => io.disconnect();
    }, [results.length, limit]);

    const visible = results.slice(0, limit);

    const ajustes = (
            <ProfileSheet
                open={profileOpen}
                onClose={() => setProfileOpen(false)}
                client={client}
                theme={theme}
                onTheme={setTheme}
                session={session}
                mode={mode}
                onMode={setMode}
                // Com preços sempre (também no modo visita, que esconde os preços da tela)
                onDownloadCsv={rows ? () => downloadReportCsv(wheelsFromSnapshot(rows, priceData?.manual ?? {}, priceData?.pdf ?? {})) : undefined}
                canPricePdf={showPrices}
                onDownloadPdf={rows ? async (what: 'roda' | 'pneu', withPrices: boolean) => {
                    // Na aba do mesmo tipo vale a lista da tela (busca e filtros); na outra aba vai o estoque todo desse tipo
                    const list = kind === what ? results : (wheels || []).filter(w => w.kind === what && !hiddenFromStock(w));
                    // Rodas: já vêm só as do catálogo do sistema (zeradas inclusive), como no relatório do sistema
                    const items = list.filter(w => w.kind === what);
                    if (!items.length) {
                        toast.error(what === 'roda' ? 'Nenhuma roda na lista para o PDF.' : 'Nenhum pneu na lista para o PDF.');
                        return;
                    }
                    setProfileOpen(false);
                    // App interno: janela com a logo animada (dá para esconder e seguir pelo aviso do topo). Sites: só o aviso
                    const id = 'gerar-pdf';
                    pdfEscondido.current = !Visual;
                    setEscondido(false);
                    const andamento = (d: number, t: number) => {
                        if (Visual) setGerando({ feito: d, total: t });
                        if (pdfEscondido.current) toast.loading(t ? `Gerando o PDF… fotos ${d} de ${t}` : 'Gerando o PDF…', { id });
                    };
                    andamento(0, 0);
                    try {
                        const pdf = await import('../utils/stockPdf');
                        if (what === 'pneu' && !items.some(pdf.isReportTire)) {
                            toast.error('Nenhum pneu Nankang, Linglong, Roadcruza ou Durable na lista.', { id });
                            return;
                        }
                        const opts = {
                            prices: withPrices && showPrices,
                            onProgress: andamento,
                        };
                        if (what === 'roda') await pdf.downloadStockPdf(items, opts);
                        else await pdf.downloadTirePdf(items, opts);
                        toast.success('PDF baixado', { id });
                    } catch (err) {
                        console.error(err);
                        toast.error('Não deu para gerar o PDF.', { id });
                    } finally {
                        setGerando(null);
                    }
                } : undefined}
            />
    );

    // Uma parte dela vira a imagem mandada ao cliente: é igual no app e nos sites
    const fotoAmpliada = (
            <AnimatePresence>
                {zoom && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setZoom(null)}
                        className="fixed inset-0 z-50 bg-zinc-950/80 backdrop-blur-sm flex items-center justify-center px-3 py-[max(env(safe-area-inset-top),0.75rem)] sm:p-6 overflow-y-auto overscroll-contain"
                    >
                        <motion.div
                            initial={{ scale: 0.92 }}
                            animate={{ scale: 1 }}
                            exit={{ scale: 0.92 }}
                            className="w-full max-w-md my-auto bg-white dark:bg-zinc-900 rounded-[28px] px-4 pt-4 sm:px-5 sm:pt-5 shadow-2xl"
                            onClick={e => e.stopPropagation()}
                        >
                            {/* O que vai na imagem do "Card completo" */}
                            <div ref={zoomCardRef}>
                                {/* Foto: setas ou arrastar para o lado; altura acompanha a tela */}
                                <div className="relative"
                                    onTouchStart={e => { zoomTouchX.current = e.touches[0].clientX; }}
                                    onTouchEnd={e => {
                                        const x0 = zoomTouchX.current; zoomTouchX.current = null;
                                        if (x0 == null || zoomGallery.length < 2) return;
                                        const dx = e.changedTouches[0].clientX - x0;
                                        if (Math.abs(dx) > 40) stepZoom(dx < 0 ? 1 : -1);
                                    }}>
                                    {zoomExtra ? (
                                        <div className={cn("w-full h-[clamp(170px,30svh,340px)] rounded-2xl border-2 border-zinc-300 dark:border-zinc-600 overflow-hidden flex items-center justify-center", isVideoUrl(zoomExtra.url) ? "bg-black" : "bg-white")}>
                                            {isVideoUrl(zoomExtra.url) ? (
                                                <video key={zoomExtra.url} src={zoomExtra.url} controls autoPlay playsInline className="w-full h-full object-contain" />
                                            ) : <img src={zoomExtra.url} alt={`${zoom.descricao} · ${zoomExtra.label}`} draggable className="w-full h-full object-contain" />}
                                        </div>
                                    ) : (
                                        <WheelPhoto wheel={zoom} className="w-full h-[clamp(170px,30svh,340px)]" />
                                    )}
                                    {zoomGallery.length > 1 && (
                                        <>
                                            <button data-share-hide aria-label="Foto anterior" onClick={() => stepZoom(-1)}
                                                className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700 shadow flex items-center justify-center text-zinc-700 dark:text-zinc-200 active:scale-90 transition-transform">
                                                <ChevronLeft className="w-5 h-5" />
                                            </button>
                                            <button data-share-hide aria-label="Próxima foto" onClick={() => stepZoom(1)}
                                                className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700 shadow flex items-center justify-center text-zinc-700 dark:text-zinc-200 active:scale-90 transition-transform">
                                                <ChevronRight className="w-5 h-5" />
                                            </button>
                                            {/* Tela baixa: bolinhas no lugar das miniaturas */}
                                            <div data-share-hide className="absolute bottom-2.5 inset-x-0 flex justify-center pointer-events-none [@media(min-height:780px)]:hidden">
                                                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-zinc-900/70 shadow-md">
                                                    {zoomGallery.map((g, i) => <span key={g.tipo} className={cn('h-2 rounded-full transition-all', zoomIdx === i ? 'w-5 bg-white' : 'w-2 bg-white/45')} />)}
                                                </div>
                                            </div>
                                        </>
                                    )}
                                </div>
                                {zoomGallery.length > 1 && (
                                    <div data-share-hide className="mt-2.5 hidden [@media(min-height:780px)]:flex gap-2 overflow-x-auto pb-0.5">
                                        {zoomGallery.map((g, i) => (
                                            <button key={g.tipo} onClick={() => setZoomIdx(i)} title={g.label} aria-label={g.label} className="shrink-0">
                                                <div className={cn('w-12 h-12 rounded-xl overflow-hidden bg-white border-2 transition-colors', zoomIdx === i ? 'border-mkr-500' : 'border-zinc-200 dark:border-zinc-700')}>
                                                    {i === 0 ? <WheelPhoto wheel={zoom} className="w-full h-full !border-0 !shadow-none !rounded-none" /> : isVideoUrl(g.url) ? (
                                                        <span className="relative block w-full h-full bg-black">
                                                            <video src={`${g.url}#t=0.1`} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                                                            <span className="absolute inset-0 flex items-center justify-center"><span className="w-6 h-6 rounded-full bg-black/60 flex items-center justify-center"><Play className="w-3 h-3 text-white fill-white" /></span></span>
                                                        </span>
                                                    ) : <img src={g.url} alt={g.label} loading="lazy" className="w-full h-full object-contain" />}
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                )}
                                <p className="mt-3 text-[14px] font-bold text-zinc-800 dark:text-zinc-100 leading-snug">{zoom.descricao}</p>
                                <p data-share-hide className="text-xs font-mono text-zinc-400 mt-1">{zoom.codigo}</p>
                                <SpecPanel key={zoom.codigo} wheel={zoom} spec={findSpec(specs, zoom)} rings={rings} canEdit={false} onSaved={loadSpecs} />
                                <TirePanel wheel={zoom} spec={findTireSpec(tireSpecs, zoom)} />
                            </div>
                            {/* Botões sempre à mão no rodapé */}
                            <div className="sticky bottom-0 -mx-4 px-4 pb-4 sm:-mx-5 sm:px-5 sm:pb-5 rounded-b-[28px] bg-white dark:bg-zinc-900">
                                <ZoomShare key={zoom.codigo} wheel={zoom} photoUrl={zoomExtra?.url} gallery={zoomGallery} onShowMain={() => setZoomIdx(0)} cardRef={zoomCardRef} onClose={() => setZoom(null)} />
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
    );

    if (Visual) return (
        <Visual
            {...{
                wheels, visible, results, error, updatedAt, hasMore: limit < results.length, sentinel, retry: () => setAttempt(a => a + 1),
                kind, switchKind, view, openView, prices, showPrices, hideQty, noun, priceTable: priceData?.table ?? null, deferredQuery,
                query, setQuery, hasFilters, clearAll, peek, setPeek: setPeekBoth,
                aroChips, activeAros, onAro, furaChips, activeFuras, onFura, state, setState,
                filtersOpen, setFiltersOpen, panelCount, clearPanel, lineOptions, lines, setLines, acabOptions, acabs, setAcabs,
                etOptions, ets, setEts, situacao, setSituacao, emLinha: byEt.length - flCount, foraDeLinha: flCount, onlyStock, setOnlyStock,
                picked, showAll, showTop, setZoom, openAjustes: () => setProfileOpen(true), theme, setTheme,
                selecting, setSelecting, exitSelecting, selected, selectedPhotos, preparing, toggleSelect, sendLink, sendSelected,
                selectedWheels: selected.map(c => byCode.get(c)).filter((w): w is StockWheel => !!w), semFoto: (c: string) => files.current.get(c) === null,
                ajustes, fotoAmpliada,
                gerando: escondido ? null : gerando, esconderGerando: () => { pdfEscondido.current = true; setEscondido(true); toast.loading('Gerando o PDF…', { id: 'gerar-pdf' }); },
            }}
        />
    );

    return (
        <div className="min-h-screen bg-[#F2F2F3] dark:bg-zinc-950 text-zinc-800 dark:text-zinc-100 transition-colors pb-10">
            <Toaster position="top-center" />
            {/* HEADER + FILTROS (fixos no topo) */}
            <header
                ref={headerRef}
                onMouseEnter={e => { if (e.nativeEvent instanceof MouseEvent && window.matchMedia?.('(hover: hover)').matches) setPeekBoth(true); }}
                onMouseLeave={() => { if (peekRef.current && window.matchMedia?.('(hover: hover)').matches && document.activeElement?.tagName !== 'INPUT') setPeekBoth(false); }}
                className="bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800 fixed top-0 inset-x-0 z-20 shadow-sm">
                <div className="max-w-5xl mx-auto px-4 pt-3 pb-2.5">
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 shrink-0">
                            {standalone ? (
                                <img src="/logo 2.svg" alt="MKR Rodas" className="h-9 w-auto max-w-[120px] object-contain mix-blend-multiply dark:invert dark:mix-blend-screen" />
                            ) : (
                            <button
                                onClick={onBackToMenu}
                                className="p-2 shrink-0 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 rounded-xl hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors font-bold flex items-center gap-2 shadow-sm"
                                aria-label="Voltar ao menu"
                            >
                                <ArrowLeft className="w-5 h-5" />
                                <span className="hidden sm:inline text-sm">Menu</span>
                            </button>
                            )}
                            <h1 className="hidden sm:flex text-lg font-black text-zinc-800 dark:text-zinc-100 items-center gap-2">
                                <span className="p-1.5 bg-mkr-50 dark:bg-mkr-950/60 rounded-lg text-mkr-600 dark:text-mkr-400 border border-mkr-200/60 dark:border-mkr-800/60">
                                    <Boxes className="w-4 h-4" />
                                </span>
                                Estoque
                            </h1>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                        {!prices && (
                        <button
                            onClick={() => setFiltersOpen(true)}
                            className={cn(
                                'relative h-10 min-w-9 sm:min-w-10 px-2 sm:px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-sm font-bold border transition-colors shrink-0',
                                panelCount > 0
                                    ? 'bg-mkr-600 border-mkr-600 text-white shadow-md shadow-mkr-600/25'
                                    : 'bg-zinc-100 dark:bg-zinc-800 border-transparent text-zinc-600 dark:text-zinc-300'
                            )}
                            aria-label="Abrir filtros"
                        >
                            <SlidersHorizontal className="w-4.5 h-4.5" />
                            <span className="hidden sm:inline">Filtros</span>
                            {panelCount > 0 && (
                                <span className="min-w-5 h-5 px-1 rounded-full bg-white text-mkr-700 text-[11px] font-black flex items-center justify-center">{panelCount}</span>
                            )}
                        </button>
                        )}
                        <button
                            onClick={() => setProfileOpen(true)}
                            className="h-10 w-10 rounded-xl flex items-center justify-center bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 shrink-0"
                            aria-label={client ? 'Aparência' : 'Ajustes'}
                            title={client ? 'Aparência' : 'Ajustes'}
                        >
                            {client ? <SunMoon className="w-5 h-5" /> : <Settings className="w-5 h-5" />}
                        </button>
                        </div>
                    </div>

                    {/* Abas */}
                    <div className="mt-2.5">
                        <div className={cn('grid p-1 rounded-2xl bg-zinc-100 dark:bg-zinc-800', showPrices ? 'grid-cols-4' : 'grid-cols-3')} role="tablist">
                            {(['roda', 'pneu'] as const).map(k => (
                                <button
                                    key={k}
                                    role="tab"
                                    aria-selected={!prices && kind === k}
                                    onClick={() => switchKind(k)}
                                    className={cn(
                                        'h-10 rounded-xl text-[15px] font-black transition-all',
                                        !prices && kind === k ? 'bg-white dark:bg-zinc-900 text-mkr-700 dark:text-mkr-300 shadow-sm' : 'text-zinc-500 dark:text-zinc-400'
                                    )}
                                >
                                    {k === 'roda' ? 'Rodas' : 'Pneus'}
                                </button>
                            ))}
                            {([['precos', 'Preços'], ['carros', 'Carros']] as const).filter(([id]) => showPrices || id !== 'precos').map(([id, label]) => (
                            <button
                                key={id}
                                role="tab"
                                aria-selected={view === id}
                                onClick={() => openView(id)}
                                className={cn(
                                    'h-10 rounded-xl text-[15px] font-black transition-all',
                                    view === id ? 'bg-white dark:bg-zinc-900 text-mkr-600 dark:text-red-400 shadow-sm' : 'text-zinc-500 dark:text-zinc-400'
                                )}
                            >
                                {label}
                            </button>
                            ))}
                        </div>
                    </div>

                    {/* Busca (a aba Carros usa a busca do próprio widget) */}
                    <div className={cn('relative mt-3', view === 'carros' && 'hidden')}>
                        <Search className="w-4.5 h-4.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
                        <input
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            placeholder={prices ? 'Ex: M30 · aro 18 · polida' : kind === 'pneu' ? 'Ex: 15 205/60 · linha' : 'Ex: 14 15 4x100 · modelo'}
                            inputMode="search"
                            enterKeyHint="search"
                            autoCapitalize="characters"
                            autoCorrect="off"
                            spellCheck={false}
                            onFocus={() => setPeekBoth(true)}
                            onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                            className="w-full h-12 pl-11 pr-11 rounded-2xl bg-zinc-100 dark:bg-zinc-800 border border-transparent focus:border-mkr-500 focus:bg-white dark:focus:bg-zinc-900 outline-none text-base font-semibold placeholder:font-medium placeholder:text-zinc-400 transition-colors"
                        />
                        {hasFilters && (
                            <button
                                onClick={clearAll}
                                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-xl flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                                aria-label="Limpar busca e filtros"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        )}
                    </div>

                    {/* Aro, furação e filial: somem ao rolar para baixo */}
                    <div className={cn('grid transition-[grid-template-rows,opacity] duration-300 ease-out', (compact && !peek) || prices ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100')} aria-hidden={(compact && !peek) || prices}>
                    <div className="overflow-hidden min-h-0">
                    <ChipRow label="Aro">
                        {aroChips.map(aro => (
                            <Chip key={aro} active={activeAros.has(aro)} onClick={() => onAro(aro)}>{aro}"</Chip>
                        ))}
                    </ChipRow>

                    {/* Furação */}
                    <ChipRow label={kind === 'pneu' ? 'Medida' : 'Furação'}>
                        {furaChips.map(f => (
                            <Chip key={f} active={activeFuras.has(f)} onClick={() => onFura(f)} mono>{f.toLowerCase()}</Chip>
                        ))}
                    </ChipRow>

                    {/* Estado */}
                    <div className="flex items-center gap-1.5 mt-2 overflow-x-auto no-scrollbar -mx-4 px-4">
                        <div className={cn('flex p-0.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 shrink-0', hideQty && 'hidden')}>
                            {(['ALL', ...STATES.map(s => s.id)] as const).map(id => {
                                const s = STATES.find(x => x.id === id);
                                return (
                                    <button
                                        key={id}
                                        onClick={() => setState(id)}
                                        className={cn(
                                            'h-8 px-3 rounded-[10px] text-xs font-bold flex items-center gap-1.5 transition-colors',
                                            state === id ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-sm' : 'text-zinc-500 dark:text-zinc-400'
                                        )}
                                    >
                                        {s && <s.Flag className="w-4 h-3" />}
                                        {s ? s.label : 'Todos'}
                                    </button>
                                );
                            })}
                        </div>
                        {hasFilters && (
                            <button
                                onClick={clearAll}
                                className="ml-auto h-9 pl-2.5 pr-3 rounded-xl text-xs font-bold shrink-0 flex items-center gap-1.5 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-900/50 active:scale-95 transition-transform"
                            >
                                <FilterX className="w-4 h-4" />
                                <span className="sm:hidden">Limpar</span>
                                <span className="hidden sm:inline">Limpar filtros</span>
                            </button>
                        )}
                    </div>
                    </div>
                    </div>
                </div>
                {panelCount > 0 && !prices && (
                    <div className="max-w-5xl mx-auto px-4 pb-2.5 -mt-0.5 flex gap-1.5 overflow-x-auto no-scrollbar">
                        {lines.map(l => <ActiveTag key={`l${l}`} onRemove={() => setLines(x => toggle(x, l))}>{lineLabel(l)}</ActiveTag>)}
                        {acabs.map(a => <ActiveTag key={`a${a}`} onRemove={() => setAcabs(x => toggle(x, a))}>{acabName(a) ? `${a} · ${acabName(a)}` : a}</ActiveTag>)}
                        {ets.map(e => <ActiveTag key={`e${e}`} onRemove={() => setEts(x => toggle(x, e))}>{`ET ${e}`}</ActiveTag>)}
                        {situacao && <ActiveTag onRemove={() => setSituacao('')}>{situacao === 'fora' ? 'Fora de linha' : 'Em linha'}</ActiveTag>}
                        {onlyStock && <ActiveTag onRemove={() => setOnlyStock(false)}>Só com estoque</ActiveTag>}
                    </div>
                )}
                {/* Setinha: abre (ou fecha) a faixa de aro/furação sem precisar subir */}
                {compact && !prices && (
                    <button
                        onClick={() => setPeekBoth(!peek)}
                        className="absolute left-1/2 -translate-x-1/2 top-full -mt-px h-6 pl-2.5 pr-3 rounded-b-xl bg-white/95 dark:bg-zinc-900/95 border border-t-0 border-zinc-200/80 dark:border-zinc-800 shadow-sm flex items-center gap-1 text-[11px] font-bold text-zinc-500 dark:text-zinc-400"
                        aria-label={peek ? 'Esconder aro e furação' : 'Mostrar aro e furação'}
                    >
                        <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', peek && 'rotate-180')} />
                        {peek ? 'Esconder' : kind === 'pneu' ? 'Aro e medida' : 'Aro e furação'}
                    </button>
                )}
            </header>

            <div style={{ height: headerH + 16 }} aria-hidden />

            {prices && (
                <main className="max-w-3xl mx-auto px-3 sm:px-4 pt-3 pb-24">
                    {view === 'precos'
                        ? <PriceSheet query={deferredQuery} table={priceData?.table ?? null} />
                        : <CarSheet />}
                </main>
            )}

            {/* LISTA */}
            <main hidden={prices} className={cn('max-w-5xl mx-auto px-3 sm:px-4 pt-3', selecting ? 'pb-56' : 'pb-24')}>
                {!wheels && !error && <StockLoading />}

                {wheels && updatedAt && !client && <UpdatedNotice at={updatedAt} />}

                {picked.length > 0 && wheels && (
                    <div className="mb-2.5 rounded-2xl bg-mkr-600 text-white px-4 py-3 flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                            <p className="text-[15px] font-black leading-tight">Separamos para você</p>
                            <p className="text-[12px] font-semibold text-white/80">{results.length} {results.length === 1 ? (kind === 'pneu' ? 'pneu' : 'roda') : noun.many}</p>
                        </div>
                        <button onClick={showAll} className="h-9 px-3 rounded-xl bg-white/15 text-[13px] font-bold shrink-0">Ver catálogo</button>
                    </div>
                )}

                {error && (
                    <div className="mt-10 flex flex-col items-center text-center gap-3 text-zinc-500">
                        <CircleSlash className="w-10 h-10 text-zinc-300" />
                        <p className="text-sm font-semibold">Não foi possível carregar o estoque.</p>
                        <button onClick={() => setAttempt(a => a + 1)} className="h-10 px-4 rounded-xl bg-zinc-900 dark:bg-zinc-800 text-white text-sm font-bold flex items-center gap-2">
                            <RefreshCw className="w-4 h-4" /> Tentar de novo
                        </button>
                    </div>
                )}

                {wheels && results.length === 0 && (
                    <div className="mt-12 flex flex-col items-center text-center gap-2 text-zinc-500 px-6">
                        <Search className="w-10 h-10 text-zinc-300 dark:text-zinc-700" />
                        <p className="text-sm font-bold text-zinc-700 dark:text-zinc-200">{noun.none}</p>
                        <p className="text-xs">{noun.hint}{onlyStock && !hideQty && ', ou tire o “Só com estoque”'}.</p>
                        {hasFilters && (
                            <button onClick={clearAll} className="mt-2 h-9 px-4 rounded-xl bg-mkr-600 text-white text-xs font-bold">Limpar filtros</button>
                        )}
                    </div>
                )}

                <div className="grid gap-2.5 md:grid-cols-2">
                    {visible.map(w => (
                        <WheelCard
                            key={w.codigo}
                            wheel={w}
                            focus={state}
                            client={hideQty}
                            onPhoto={setZoom}
                            selecting={selecting}
                            selected={selecting && selected.includes(w.codigo)}
                            onToggle={toggleSelect}
                        />
                    ))}
                </div>

                {limit < results.length && <div ref={sentinel} className="h-16" />}
            </main>

            {/* BOTÕES FLUTUANTES: voltar ao topo + selecionar para enviar */}
            <div className={cn('fixed right-4 z-30 flex items-center gap-2 transition-all', selecting ? (selected.length ? 'bottom-[calc(11.5rem+env(safe-area-inset-bottom))]' : 'bottom-[calc(6.5rem+env(safe-area-inset-bottom))]') : 'bottom-[max(1.25rem,env(safe-area-inset-bottom))]')}>
                <AnimatePresence>
                    {showTop && (
                        <motion.button
                            initial={{ opacity: 0, y: 16, scale: 0.9 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 16, scale: 0.9 }}
                            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                            className="w-12 h-12 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 shadow-xl shadow-zinc-900/25 flex items-center justify-center active:scale-90 transition-transform"
                            aria-label="Voltar ao topo"
                        >
                            <ArrowUp className="w-5 h-5 stroke-[2.5]" />
                        </motion.button>
                    )}
                </AnimatePresence>
                {wheels && !selecting && !prices && (
                    <button
                        onClick={() => setSelecting(true)}
                        className="h-12 pl-3.5 pr-4 rounded-2xl bg-zinc-900 dark:bg-mkr-600 text-white shadow-xl shadow-zinc-900/30 flex items-center gap-2 text-sm font-black active:scale-90 transition-transform"
                        aria-label={`Selecionar ${noun.many} para enviar`}
                    >
                        <Share2 className="w-5 h-5" /> Enviar
                    </button>
                )}
            </div>

            {/* BARRA DE SELEÇÃO */}
            <AnimatePresence>
                {selecting && (
                    <motion.div
                        initial={{ y: '100%' }}
                        animate={{ y: 0 }}
                        exit={{ y: '100%' }}
                        transition={{ type: 'spring', damping: 30, stiffness: 320 }}
                        className="fixed inset-x-0 bottom-0 z-30 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 shadow-[0_-8px_30px_rgba(0,0,0,0.08)] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
                    >
                        <div className="max-w-5xl mx-auto px-4 pt-3 flex flex-col gap-2.5">
                            <div className="flex items-baseline justify-between gap-3">
                                <p className="text-sm font-black text-zinc-800 dark:text-zinc-100">
                                    {selected.length === 0 ? `Toque nos ${kind === 'pneu' ? 'pneus' : 'cartões'} para escolher, ou mande o link` : `${selected.length} ${selected.length === 1 ? 'item' : 'itens'} · máx. ${MAX_SHARE}`}
                                </p>
                                {selected.length > 0 && (
                                    <p className="text-[11px] font-bold text-zinc-400 shrink-0">
                                        {selectedPhotos} com foto · ou mande o link
                                    </p>
                                )}
                            </div>
                            {/* Prévia: as fotos que vão no WhatsApp, na ordem; toque para tirar */}
                            {selected.length > 0 && (
                                <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 pb-0.5">
                                    {selected.map(c => byCode.get(c)).filter((w): w is StockWheel => !!w).map(w => (
                                        <button
                                            key={w.codigo}
                                            onClick={() => toggleSelect(w)}
                                            className="relative shrink-0 w-14 h-14 rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                                            aria-label={`Tirar ${w.descricao}`}
                                        >
                                            <WheelPhoto wheel={w} className="w-full h-full" />
                                            {files.current.get(w.codigo) === null && (
                                                <span className="absolute inset-x-0 bottom-0 bg-amber-500/90 text-white text-[8px] font-black text-center leading-3 py-px">SEM FOTO</span>
                                            )}
                                            <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-zinc-900/70 text-white flex items-center justify-center">
                                                <X className="w-2.5 h-2.5 stroke-[3]" />
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )}
                            <div className="flex gap-2">
                                <button onClick={exitSelecting} className="h-12 px-4 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-sm font-bold text-zinc-600 dark:text-zinc-300">
                                    Cancelar
                                </button>
                                {selected.length === 0 ? (
                                    // Nada escolhido: manda o link do catálogo já com esta busca
                                    <button
                                        onClick={() => sendLink()}
                                        className="flex-1 h-12 rounded-2xl bg-zinc-900 dark:bg-mkr-600 text-white text-sm font-black flex items-center justify-center gap-2 shadow-lg shadow-zinc-900/25 active:scale-95 transition-transform"
                                    >
                                        <Link2 className="w-4 h-4" /> {isDesktop() ? 'Copiar link' : 'Link'}{hasFilters ? ` desta busca (${results.length})` : ' do catálogo'}
                                    </button>
                                ) : (
                                    <>
                                        <button
                                            onClick={() => sendLink(selected)}
                                            className="h-12 px-4 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-sm font-black flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
                                        >
                                            <Link2 className="w-4 h-4" /> {isDesktop() ? 'Copiar link' : 'Link'}
                                        </button>
                                        <button
                                            onClick={sendSelected}
                                            disabled={preparing}
                                            className="flex-1 h-12 rounded-2xl bg-zinc-900 dark:bg-mkr-600 disabled:opacity-40 text-white text-sm font-black flex items-center justify-center gap-2 shadow-lg shadow-zinc-900/25 active:scale-95 transition-transform"
                                        >
                                            {preparing ? <><Loader2 className="w-4 h-4 animate-spin" /> Preparando…</> : <><Images className="w-4 h-4" /> Fotos</>}
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* PAINEL DE FILTROS */}
            <AnimatePresence>
                {filtersOpen && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setFiltersOpen(false)}
                            className="fixed inset-0 z-40 bg-zinc-950/50 backdrop-blur-sm"
                        />
                        <motion.div
                            initial={{ y: '100%' }}
                            animate={{ y: 0 }}
                            exit={{ y: '100%' }}
                            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
                            className="fixed z-50 inset-x-0 bottom-0 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-[520px] max-h-[85dvh] flex flex-col bg-white dark:bg-zinc-900 rounded-t-[28px] shadow-2xl"
                            role="dialog"
                            aria-label="Filtros do estoque"
                        >
                            <div className="pt-2.5 flex justify-center"><span className="w-10 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-700" /></div>
                            <div className="px-5 pt-2 pb-3 flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800">
                                <h2 className="text-base font-black flex items-center gap-2">
                                    <SlidersHorizontal className="w-4.5 h-4.5 text-mkr-600" /> Filtros
                                </h2>
                                <button onClick={() => setFiltersOpen(false)} className="w-9 h-9 rounded-xl flex items-center justify-center text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Fechar filtros">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 overscroll-contain">
                                {kind === 'roda' && <>
                                <FilterSection title="Linha">
                                    {lineOptions.map(([l, n]) => (
                                        <Chip key={l} active={lines.includes(l)} onClick={() => setLines(x => toggle(x, l))}>
                                            {lineLabel(l)} <Count n={n} active={lines.includes(l)} />
                                        </Chip>
                                    ))}
                                </FilterSection>

                                <FilterSection title="Acabamento">
                                    {acabOptions.map(([a, n]) => (
                                        <Chip key={a} active={acabs.includes(a)} onClick={() => setAcabs(x => toggle(x, a))} title={acabName(a) || undefined}>
                                            <span className="font-black">{a}</span>
                                            {acabName(a) && <span className={`ml-1 text-[10px] font-semibold ${acabs.includes(a) ? 'text-white/75' : 'text-zinc-400'}`}>{acabName(a).toLowerCase()}</span>}
                                            <Count n={n} active={acabs.includes(a)} />
                                        </Chip>
                                    ))}
                                </FilterSection>

                                <FilterSection title="ET (offset)">
                                    {etOptions.map(([e, n]) => (
                                        <Chip key={e} active={ets.includes(e)} onClick={() => setEts(x => toggle(x, e))} mono>
                                            {e ? `ET ${e}` : 'Sem ET'} <Count n={n} active={ets.includes(e)} />
                                        </Chip>
                                    ))}
                                </FilterSection>

                                {(flCount > 0 || situacao) && (
                                <FilterSection title="Situação">
                                    <Chip active={situacao === 'em'} onClick={() => setSituacao(v => v === 'em' ? '' : 'em')}>
                                        Em linha <Count n={byEt.length - flCount} active={situacao === 'em'} />
                                    </Chip>
                                    <Chip active={situacao === 'fora'} onClick={() => setSituacao(v => v === 'fora' ? '' : 'fora')}>
                                        Fora de linha <Count n={flCount} active={situacao === 'fora'} />
                                    </Chip>
                                </FilterSection>
                                )}
                                </>}
                                {!hideQty && (
                                <FilterSection title="Estoque">
                                        <button
                                            onClick={() => setOnlyStock(v => !v)}
                                            className={cn(
                                                'h-9 px-3 rounded-full text-xs font-bold border shrink-0 transition-colors',
                                                onlyStock
                                                    ? 'bg-zinc-800 dark:bg-zinc-200 text-white dark:text-zinc-900 border-transparent'
                                                    : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400'
                                            )}
                                        >
                                            Só com estoque
                                        </button>
                                    </FilterSection>
                                )}

                            </div>

                            <div className="px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-zinc-100 dark:border-zinc-800 flex gap-2">
                                <button onClick={clearPanel} className="h-12 px-5 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-sm font-bold text-zinc-600 dark:text-zinc-300">
                                    Limpar
                                </button>
                                <button onClick={() => { setFiltersOpen(false); window.scrollTo({ top: 0 }); }} className="flex-1 h-12 rounded-2xl bg-mkr-600 text-white text-sm font-black shadow-lg shadow-mkr-600/25">
                                    Ver {fmt(results.length)} {results.length === 1 ? noun.one : noun.many}
                                </button>
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>

            {ajustes}

            {fotoAmpliada}
        </div>
    );
};

/**
 * Manda a foto (como arquivo, não link) para o WhatsApp ou outro app pelo menu de compartilhar do celular.
 * Sem esse menu (computador), copia a imagem para colar na conversa.
 */

export const wheelLine = (w: StockWheel) => w.kind === 'pneu'
    ? `PNEU ${w.medida} ${w.acabamento}`.trim()
    : [modelName(w.model), w.medida || `${w.aro}"`, w.furacao, w.et && `ET${w.et}`, w.acabamento].filter(Boolean).join(' ');

/** Baixa a foto da roda como arquivo; null se não tiver foto ou falhar. */
async function photoFile(w: StockWheel, url?: string): Promise<File | null> {
    const photo = getWheelPhotoDetails(w.descricao, w.codigo); // nunca a emprestada
    if (!url && photo.isPlaceholder) return null;
    try {
        const blob = await fetch(url || photo.url, { mode: 'cors' }).then(r => { if (!r.ok) throw new Error(); return r.blob(); });
        const ext = ({ 'video/quicktime': 'mov', 'video/mp4': 'mp4', 'video/webm': 'webm', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as Record<string, string>)[blob.type]
            || (url && url.split('?')[0].split('.').pop()) || 'jpg';
        return new File([blob], `${w.codigo}.${ext}`, { type: blob.type });
    } catch {
        return null;
    }
}

// Compartilhar e copiar só existem em site https. Aberto pelo IP do computador (http://192.168…) não funciona.
const INSECURE_MSG = 'Compartilhar só funciona no site publicado (https). Pelo endereço de teste do computador o celular bloqueia.';

/** Manda a imagem pelo compartilhar do celular; sem ele, copia para colar na conversa. */
async function shareFile(file: File) {
    if (!window.isSecureContext) { toast.error(INSECURE_MSG, { duration: 6000 }); return false; }
    try {
        if (!isDesktop() && navigator.canShare?.({ files: [file] })) {
            await navigator.share({ files: [file] });
            return true;
        }
        await copyImage(file);
        return true;
    } catch (err) {
        if ((err as Error)?.name !== 'AbortError') toast.error('Não foi possível compartilhar');
        return false;
    }
}

/** Manda vários arquivos juntos (WhatsApp recebe todos de uma vez); no computador, baixa cada um */
async function shareFiles(files: File[]) {
    if (files.length === 1) return shareFile(files[0]);
    if (!window.isSecureContext) { toast.error(INSECURE_MSG, { duration: 6000 }); return false; }
    try {
        if (!isDesktop() && navigator.canShare?.({ files })) {
            await navigator.share({ files });
            return true;
        }
        files.forEach((f, i) => setTimeout(() => downloadFile(f), i * 300));
        toast.success(`${files.length} arquivos baixados: arraste para a conversa`);
        return true;
    } catch (err) {
        if ((err as Error)?.name !== 'AbortError') toast.error('Não foi possível compartilhar');
        return false;
    }
}

type GalleryItem = { tipo: string; label: string; url: string };

/**
 * Compartilhar da foto ampliada, em duas opções:
 * 1. Fotos e vídeos: marca quais e manda todos juntos.
 * 2. Card completo: sempre com a foto principal + a ficha.
 * Os arquivos são preparados antes do toque, porque o celular só abre o compartilhar logo após ele.
 */
const ZoomShare: React.FC<{
    wheel: StockWheel; photoUrl?: string; gallery?: GalleryItem[];
    cardRef: React.RefObject<HTMLDivElement | null>; onShowMain: () => void; onClose: () => void;
}> = ({ wheel: w, photoUrl, gallery = [], cardRef, onShowMain, onClose }) => {
    const [mode, setMode] = useState<'closed' | 'menu' | 'pick'>('closed');
    const [picked, setPicked] = useState<string[]>([]);
    const [pickFiles, setPickFiles] = useState<Record<string, File | null | undefined>>({});
    const [card, setCard] = useState<File | null | undefined>(undefined);
    const items = gallery.filter(g => g.url);

    // O card é fotografado ao abrir as opções, sempre com a foto principal na tela
    useEffect(() => {
        if (mode !== 'menu' || !cardRef.current) return;
        if (photoUrl) { setCard(undefined); onShowMain(); return; } // volta para a principal e fotografa depois
        let off = false;
        setCard(undefined);
        const el = cardRef.current;
        const t = setTimeout(() => {
            const imgs = [...el.querySelectorAll('img')];
            Promise.all(imgs.map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; })))
                .then(() => captureCard(el, w.codigo))
                .then(c => { if (!off) setCard(c); })
                .catch(err => { console.warn('Card não gerado', err); if (!off) setCard(null); });
        }, 50);
        return () => { off = true; clearTimeout(t); };
    }, [mode, w, cardRef, photoUrl]); // eslint-disable-line react-hooks/exhaustive-deps

    const load = (key: string) => {
        if (pickFiles[key] !== undefined) return;
        const item = items.find(i => i.tipo === key);
        if (!item) return;
        (item.tipo === 'principal' ? photoFile(w) : photoFile(w, item.url))
            .then(f => setPickFiles(cur => ({ ...cur, [key]: f && new File([f], `${w.codigo}-${item.label.replace(/\s+/g, '-').toLowerCase()}.${f.name.split('.').pop()}`, { type: f.type }) })));
    };
    const togglePick = (key: string) => {
        if (picked.includes(key)) { setPicked(cur => cur.filter(k => k !== key)); return; }
        setPicked(cur => [...cur, key]);
        load(key); // baixa já ao marcar
    };
    const openPick = () => {
        // Já vem marcada a foto que está na tela (ou a principal)
        const first = items.find(i => i.url === photoUrl) || items[0];
        if (first && !picked.length) { setPicked([first.tipo]); load(first.tipo); }
        setMode('pick');
    };
    const pickedLoading = picked.some(k => pickFiles[k] === undefined);
    const sendPicked = async () => {
        const files = picked.map(k => pickFiles[k]).filter((f): f is File => !!f);
        if (!files.length) { toast.error('Não deu para baixar o que foi marcado.'); return; }
        if (await shareFiles(files)) setMode('closed');
    };

    const bigOption = (label: string, sub: string, icon: React.ReactNode, onClick: () => void, loading = false) => (
        <button onClick={onClick} disabled={loading}
            className="flex-1 min-h-[5rem] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 flex flex-col items-center justify-center gap-1 px-2 active:scale-95 transition-transform disabled:opacity-60">
            {loading ? <Loader2 className="w-5 h-5 animate-spin text-zinc-400" /> : icon}
            <span className="text-[13px] font-black text-zinc-900 dark:text-white leading-tight">{label}</span>
            <span className="text-[10.5px] font-semibold text-zinc-400 leading-tight">{sub}</span>
        </button>
    );

    if (mode === 'pick') return (
        <div className="mt-3 space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400">Marque o que vai mandar</p>
            {items.length === 0 ? (
                <p className="py-4 text-center text-sm font-bold text-zinc-400">{w.kind === 'pneu' ? 'Esse pneu não tem foto' : 'Essa roda não tem foto'}</p>
            ) : (
                <div className="grid grid-cols-4 gap-2">
                    {items.map(g => {
                        const on = picked.includes(g.tipo);
                        const n = picked.indexOf(g.tipo) + 1;
                        return (
                            <button key={g.tipo} onClick={() => togglePick(g.tipo)} className="text-center">
                                <div className={cn('relative aspect-square rounded-xl overflow-hidden border-2 bg-white flex items-center justify-center transition-colors', on ? 'border-mkr-500' : 'border-zinc-200 dark:border-zinc-700')}>
                                    {isVideoUrl(g.url) ? (
                                        <span className="relative block w-full h-full bg-black">
                                            <video src={`${g.url}#t=0.1`} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                                            <span className="absolute inset-0 flex items-center justify-center"><Play className="w-4 h-4 text-white fill-white drop-shadow" /></span>
                                        </span>
                                    ) : <img src={g.url} alt={g.label} loading="lazy" className="w-full h-full object-contain" />}
                                    <span className={cn('absolute top-1 right-1 w-5 h-5 rounded-full border-2 flex items-center justify-center text-[10px] font-black',
                                        on ? 'bg-mkr-600 border-mkr-600 text-white' : 'bg-white/90 border-zinc-300 text-transparent')}>
                                        {on && pickFiles[g.tipo] === undefined ? <Loader2 className="w-3 h-3 animate-spin" /> : n || ''}
                                    </span>
                                </div>
                            </button>
                        );
                    })}
                </div>
            )}
            <div className="flex gap-2">
                <button onClick={() => setMode('menu')} className="h-11 px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-sm font-bold text-zinc-600 dark:text-zinc-300">Voltar</button>
                <button onClick={sendPicked} disabled={!picked.length || pickedLoading}
                    className="flex-1 h-11 rounded-xl bg-zinc-900 dark:bg-mkr-600 text-white text-sm font-black flex items-center justify-center gap-2 disabled:opacity-50 active:scale-95 transition-transform">
                    {pickedLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                    {picked.length ? `Enviar ${picked.length}` : 'Marque acima'}
                </button>
            </div>
        </div>
    );

    if (mode === 'menu') return (
        <div className="mt-3 space-y-2">
            <div className="flex gap-2">
                {bigOption('Fotos e vídeos', 'escolha quais mandar', <Images className="w-5 h-5 text-zinc-700 dark:text-zinc-200" />, openPick)}
                {bigOption('Card completo', 'foto principal + ficha', <IdCard className="w-5 h-5 text-mkr-600 dark:text-red-400" />, async () => {
                    if (card) { if (await shareFile(card)) setMode('closed'); }
                    else toast.error('Não foi possível montar o card');
                }, card === undefined)}
            </div>
            <button onClick={() => setMode('closed')} className="w-full h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-sm font-bold text-zinc-600 dark:text-zinc-300">Voltar</button>
        </div>
    );
    return (
        <div className="mt-3 flex gap-2">
            <button onClick={onClose} className="h-11 px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-sm font-bold text-zinc-700 dark:text-zinc-200">Fechar</button>
            <button onClick={() => setMode('menu')} className="flex-1 h-11 rounded-xl bg-zinc-900 dark:bg-mkr-600 text-white text-sm font-black flex items-center justify-center gap-2 shadow-lg shadow-zinc-900/25 active:scale-95 transition-transform">
                <Share2 className="w-4 h-4" /> Compartilhar
            </button>
        </div>
    );
};

/** Computador (mouse): copiar é melhor que a janela de compartilhar do sistema */
export const isDesktop = () => !window.matchMedia?.('(pointer: coarse)').matches;

/** Copia a imagem para colar na conversa (Ctrl+V); se o navegador não deixar, baixa o arquivo */
async function copyImage(file: File) {
    try {
        // Área de transferência só aceita PNG
        const png = file.type === 'image/png' ? file : await toPng(file);
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
        toast.success('Imagem copiada: cole na conversa (Ctrl+V)');
    } catch {
        downloadFile(file);
        toast.success('Imagem baixada: arraste para a conversa');
    }
}

function downloadFile(file: File) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function toPng(blob: Blob): Promise<Blob> {
    const bmp = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width; canvas.height = bmp.height;
    canvas.getContext('2d')!.drawImage(bmp, 0, 0);
    return new Promise((ok, fail) => canvas.toBlob(b => b ? ok(b) : fail(new Error()), 'image/png'));
}

/** Aviso de quando o estoque foi atualizado; fica amarelo se passou de 2 dias. */
const UpdatedNotice: React.FC<{ at: string }> = ({ at }) => {
    const d = new Date(at);
    if (Number.isNaN(d.getTime())) return null;
    const old = Date.now() - d.getTime() > 2 * 24 * 3600 * 1000;
    const today = d.toDateString() === new Date().toDateString();
    const when = today
        ? `hoje às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
        : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    return (
        <p className={cn(
            'mb-2.5 mx-1 text-[11px] font-bold flex items-center gap-1.5',
            old ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-400 dark:text-zinc-500'
        )}>
            <RefreshCw className="w-3 h-3" />
            Estoque atualizado {when}{old && ' · pode estar desatualizado'}
        </p>
    );
};

const LOADING_STEPS = ['Buscando rodas e pneus', 'Somando estoque do PR', 'Conferindo SC e SP', 'Separando por linha'];

/** Carregamento: roda girando, etapas que se alternam e cartões “fantasma” com brilho passando. */
const StockLoading: React.FC = () => {
    const [step, setStep] = useState(0);
    useEffect(() => {
        const t = window.setInterval(() => setStep(s => (s + 1) % LOADING_STEPS.length), 1400);
        return () => window.clearInterval(t);
    }, []);
    return (
        <div role="status" aria-live="polite">
            <div className="flex flex-col items-center pt-6 pb-7">
                <div className="relative w-20 h-20">
                    <span className="absolute inset-0 rounded-full bg-mkr-400/20 animate-ping" />
                    <div className="relative w-20 h-20 rounded-full bg-gradient-to-br from-mkr-500 to-zinc-800 shadow-xl shadow-mkr-500/30 flex items-center justify-center">
                        <Disc3 className="w-11 h-11 text-white animate-spin [animation-duration:1.2s]" strokeWidth={1.6} />
                    </div>
                </div>
                <AnimatePresence mode="wait">
                    <motion.p
                        key={step}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.25 }}
                        className="mt-4 text-sm font-bold text-zinc-600 dark:text-zinc-300"
                    >
                        {LOADING_STEPS[step]}…
                    </motion.p>
                </AnimatePresence>
                <div className="mt-2.5 w-40 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-mkr-500 to-zinc-800 stock-progress" />
                </div>
            </div>
            <div className="grid gap-2.5 md:grid-cols-2">
                {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="bg-white dark:bg-zinc-900 rounded-[22px] p-3 border border-zinc-100 dark:border-zinc-800 flex gap-3" style={{ opacity: 1 - i * 0.13 }}>
                        <div className="w-[100px] h-[100px] rounded-2xl shimmer shrink-0" />
                        <div className="flex-1 flex flex-col">
                            <div className="h-4 w-16 rounded-md shimmer" />
                            <div className="h-3 w-4/5 rounded-md shimmer mt-2" />
                            <div className="mt-auto grid grid-cols-3 gap-1.5">
                                {[0, 1, 2].map(j => <div key={j} className="h-11 rounded-xl shimmer" />)}
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};


const FilterSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <section>
        <h3 className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-2">{title}</h3>
        <div className="flex flex-wrap gap-1.5">{children}</div>
    </section>
);

const Count: React.FC<{ n: number; active: boolean }> = ({ n, active }) => (
    <span className={cn('ml-1 text-[11px] font-semibold tabular-nums', active ? 'text-white/75' : 'text-zinc-400')}>{n}</span>
);

/** Acabamento para o filtro: a sigla do código (BD, BDS, HG…); sem sigla, o texto sem o "F.L" */
const acabKey = (w: StockWheel) => w.acabSigla || w.acabamento.replace(/\s*F\.?L\.?\*?$/i, '').trim();
/** Nome por extenso da sigla, para a dica do filtro */
export const acabName = (key: string) => FINISH_NAMES[key] && FINISH_NAMES[key] !== key ? FINISH_NAMES[key] : '';

const ActiveTag: React.FC<{ onRemove: () => void; children: React.ReactNode }> = ({ onRemove, children }) => (
    <button
        onClick={onRemove}
        className="h-7 pl-2.5 pr-1.5 rounded-full bg-mkr-50 dark:bg-mkr-950/60 border border-mkr-200 dark:border-mkr-800 text-mkr-700 dark:text-mkr-300 text-[12px] font-bold whitespace-nowrap flex items-center gap-1 shrink-0"
    >
        {children}<X className="w-3.5 h-3.5" />
    </button>
);

const ChipRow: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => React.Children.count(children) === 0 ? null : (
    <div className="flex items-center gap-2 mt-2">
        <span className="text-[10px] font-black uppercase tracking-wide text-zinc-400 w-[52px] shrink-0">{label}</span>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mr-4 pr-4 py-0.5">{children}</div>
    </div>
);

const Chip: React.FC<{ active: boolean; onClick: () => void; mono?: boolean; title?: string; children: React.ReactNode }> = ({ active, onClick, mono, title, children }) => (
    <button
        onClick={onClick}
        title={title}
        aria-pressed={active}
        className={cn(
            'h-8 px-3 rounded-full text-[13px] font-bold whitespace-nowrap border transition-all active:scale-95 shrink-0',
            mono && 'font-mono text-[12px]',
            active
                ? 'bg-mkr-600 border-mkr-600 text-white shadow-md shadow-mkr-600/25'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
        )}
    >
        {children}
    </button>
);

/** No card: avisa que a roda tem mais fotos (etiqueta, real, caixa...) para ver na foto ampliada */
export const MorePhotosBadge: React.FC<{ codigo: string }> = ({ codigo }) => {
    useSyncExternalStore(subscribePhotos, getPhotoVersion);
    const extras = getExtraPhotosOf(codigo);
    const n = extras.length;
    if (!n) return null;
    const videos = extras.filter(e => isVideoUrl(e.url)).length;
    return (
        <span className="absolute top-1.5 right-1.5 flex items-center gap-0.5 rounded-full bg-zinc-900/80 text-white text-[10px] font-black px-1.5 py-0.5 shadow pointer-events-none">
            <Images className="w-3 h-3" />+{n}
            {videos > 0 && <Play className="w-2.5 h-2.5 ml-0.5 fill-white" />}
        </span>
    );
};

export const WheelPhoto: React.FC<{ wheel: StockWheel; className?: string }> = ({ wheel, className }) => {
    // Refaz quando as fotos trocadas no admin chegam (elas carregam depois da lista)
    const photosVersion = useSyncExternalStore(subscribePhotos, getPhotoVersion);
    const photo = useMemo(() => photoOf(wheel), [wheel, photosVersion]);
    // Internet ruim: tenta a foto mais uma vez antes de desistir; foto nova (url) começa do zero
    const [erro, setErro] = useState({ url: '', vezes: 0 });
    const vezes = erro.url === photo.url ? erro.vezes : 0;
    const failed = vezes === 1 || vezes > 2;
    useEffect(() => {
        if (vezes !== 1) return;
        const t = setTimeout(() => setErro(e => e.vezes === 1 ? { ...e, vezes: 2 } : e), 3000);
        return () => clearTimeout(t);
    }, [vezes, erro.url]);
    // Pneu sem foto cadastrada (ou que não carregou): desenho de pneu.
    if (wheel.kind === 'pneu' && (photo.isPlaceholder || failed)) {
        return (
            <div className={cn('rounded-2xl bg-gradient-to-b from-zinc-700 to-zinc-900 flex items-center justify-center overflow-hidden', className)}>
                <div className="w-[72%] aspect-square rounded-full border-[10px] border-zinc-950 bg-zinc-600 flex items-center justify-center shadow-inner">
                    <CircleDot className="w-1/2 h-1/2 text-zinc-300" strokeWidth={1.5} />
                </div>
            </div>
        );
    }
    const empty = photo.isPlaceholder || failed;
    return (
        // As fotos já vêm com fundo branco: o quadro também é branco e a foto vai até a borda (sem moldura cinza em volta)
        <div className={cn('relative rounded-2xl flex items-center justify-center overflow-hidden', empty
            ? 'border border-zinc-200/70 dark:border-zinc-700/70 bg-gradient-to-b from-zinc-50 to-zinc-200/70 dark:from-zinc-800 dark:to-zinc-950'
            : 'bg-white border-2 border-zinc-300 dark:border-zinc-600 shadow-[0_3px_10px_-3px_rgba(0,0,0,0.25)]', className)}>
            {photo.borrowed && !empty && (
                <span className="absolute inset-x-0 bottom-0 z-10 bg-zinc-900/75 text-white text-[8px] font-black uppercase tracking-wider text-center py-0.5 pointer-events-none">Ilustrativa</span>
            )}
            {empty ? (
                <div className="flex flex-col items-center text-zinc-300 dark:text-zinc-600">
                    <Disc3 className="w-1/3 h-1/3 min-w-8 min-h-8" strokeWidth={1.4} />
                    <span className="text-[9px] font-bold uppercase tracking-wider mt-1">Sem foto</span>
                </div>
            ) : (
                <img
                    src={photo.url}
                    alt={wheel.descricao}
                    loading="lazy"
                    decoding="async"
                    onError={() => setErro({ url: photo.url, vezes: vezes + 1 })}
                    draggable
                    style={{ WebkitTouchCallout: 'default', WebkitUserDrag: 'element' } as React.CSSProperties}
                    className="w-full h-full object-contain select-auto"
                />
            )}
        </div>
    );
};

/**
 * Saldo por filial. A filial com rodas com defeito (fora do número) fica amarela, com setinha:
 * o toque abre embaixo o total dela (boas + com defeito).
 */
const QtyGrid: React.FC<{ wheel: StockWheel; focus?: StockState | 'ALL' }> = ({ wheel: w, focus }) => {
    const [open, setOpen] = useState<StockState | null>(null);
    const defOf = (id: StockState) => w.extra?.[id]?.d || 0;
    const openState = open && defOf(open) > 0 ? STATES.find(s => s.id === open) : undefined;
    return (
        <>
            <div className="mt-auto pt-2.5 grid grid-cols-3 gap-1.5">
                {STATES.map(({ id, Flag }) => {
                    const n = w.qty[id];
                    const d = defOf(id);
                    const content = (
                        <>
                            <span className={cn('flex items-center gap-1 text-[11px] font-black uppercase tracking-wide', d ? 'text-amber-800 dark:text-amber-300' : 'text-zinc-500 dark:text-zinc-400')}>
                                <Flag className="w-4.5 h-3.5" />{id}
                            </span>
                            <span className="flex items-center gap-0.5 text-[20px] font-black tabular-nums leading-none text-zinc-900 dark:text-white">
                                {fmt(n)}
                                {d > 0 && <ChevronDown className={cn('w-3.5 h-3.5 text-amber-700 dark:text-amber-300 transition-transform', open === id && 'rotate-180')} />}
                            </span>
                        </>
                    );
                    const cls = cn(
                        'h-14 rounded-xl flex flex-col items-center justify-center gap-1 border transition-colors',
                        d > 0
                            ? cn('bg-amber-50 dark:bg-amber-950/40', open === id || focus === id ? 'border-amber-400 dark:border-amber-700' : 'border-amber-200 dark:border-amber-900/60')
                            : cn(focus === id ? 'border-mkr-400 dark:border-mkr-700' : 'border-transparent', n > 0 ? 'bg-zinc-100 dark:bg-zinc-800/80' : 'bg-zinc-50/50 dark:bg-zinc-800/30 opacity-50')
                    );
                    return d > 0 ? (
                        <button
                            key={id}
                            type="button"
                            onClick={e => { e.stopPropagation(); setOpen(v => v === id ? null : id); }}
                            aria-expanded={open === id}
                            className={cn(cls, 'active:scale-95')}
                            title={`${id}: ${fmt(n)} boas · ${fmt(d)} com defeito`}
                        >
                            {content}
                        </button>
                    ) : (
                        <div key={id} className={cls} title={`${id}: ${fmt(n)} un`}>{content}</div>
                    );
                })}
            </div>
            {openState && (() => {
                const d = defOf(openState.id), boas = w.qty[openState.id] || 0;
                return (
                    <p className="mt-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-[12.5px] font-bold leading-snug">
                        {openState.id}: total {fmt(boas + d)} · {fmt(boas)} {boas === 1 ? 'boa' : 'boas'} · {fmt(d)} com defeito
                    </p>
                );
            })()}
        </>
    );
};

interface WheelCardProps {
    wheel: StockWheel;
    focus: StockState | 'ALL';
    client?: boolean;
    onPhoto: (w: StockWheel) => void;
    selecting: boolean;
    selected: boolean;
    onToggle: (w: StockWheel) => void;
}

const WheelCard: React.FC<WheelCardProps> = React.memo(({ wheel: w, focus, client, onPhoto, selecting, selected, onToggle }) => (
    <article
        onClick={selecting ? () => onToggle(w) : undefined}
        className={cn(
            'relative bg-white dark:bg-zinc-900 rounded-[22px] p-3 border shadow-[0_4px_24px_rgba(0,0,0,0.03)] dark:shadow-[0_4px_24px_rgba(0,0,0,0.3)] flex gap-3 transition-all',
            selecting && 'cursor-pointer select-none active:scale-[0.98]',
            selected ? 'border-mkr-600 ring-2 ring-mkr-600/30' : 'border-zinc-100 dark:border-zinc-800'
        )}
    >
        {/* div e não button: dentro de botão o iPad/iPhone não deixa segurar e arrastar a foto */}
        <div
            role="button"
            tabIndex={0}
            onClick={selecting ? undefined : () => onPhoto(w)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (selecting) onToggle(w); else onPhoto(w); } }}
            className="shrink-0 relative"
            aria-label={selecting ? `Selecionar ${w.descricao}` : `Ampliar foto de ${w.descricao}`}
        >
            <WheelPhoto wheel={w} className="w-[100px] h-[100px] sm:w-[108px] sm:h-[108px]" />
            {!selecting && <MorePhotosBadge codigo={w.codigo} />}
            {selecting && (
                <span className={cn(
                    'absolute top-1.5 left-1.5 w-7 h-7 rounded-full border-2 flex items-center justify-center shadow-md transition-colors',
                    selected ? 'bg-mkr-600 border-mkr-600 text-white' : 'bg-white/90 dark:bg-zinc-900/90 border-zinc-300 dark:border-zinc-600 text-transparent'
                )}>
                    <Check className="w-4 h-4 stroke-[3]" />
                </span>
            )}
        </div>

        <div className="flex-1 min-w-0 flex flex-col">
            <h2 className={cn('font-black tracking-tight text-zinc-900 dark:text-white leading-tight truncate', client ? 'text-[20px]' : 'text-[17px]')}>{modelName(w.model)}</h2>
            <p className={cn('mt-0.5 font-semibold text-zinc-500 dark:text-zinc-400 leading-snug line-clamp-2', client ? 'text-[13.5px]' : 'text-[12.5px]')}>
                {w.kind === 'pneu' ? w.acabamento || 'Pneu' : wheelLine(w)}
            </p>
            {w.foraDeLinha && (
                <span className="mt-1 self-start px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wide bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">Fora de linha</span>
            )}
            {w.preco && !client && (
                <p className="mt-1 flex items-baseline gap-x-2 gap-y-0 flex-wrap leading-tight">
                    <span className="text-[18px] font-black text-zinc-900 dark:text-white tabular-nums">{brl(w.preco.jogo)}<span className="text-[12px] font-bold text-zinc-500 dark:text-zinc-400 ml-1">jogo (4 un)</span></span>
                    <span className="text-[13px] font-bold text-zinc-500 dark:text-zinc-400 tabular-nums">{brl(w.preco.unit)} un</span>
                </p>
            )}

            {/* Cliente não vê saldo: no lugar, as medidas da roda */}
            {client ? (w.kind === 'roda' ? (
                <div className="mt-auto pt-2.5">
                    <div className="grid grid-cols-3 divide-x divide-zinc-200 dark:divide-zinc-700/70 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/60 py-2">
                        {[['Aro', (w.medida || w.aro).replace(/X/i, '×')], ['Furação', w.furacao.replace(/X/gi, '×')], ['ET', w.et]].map(([label, value]) => (
                            <div key={label} className="flex flex-col items-center justify-center gap-1 min-w-0 px-1">
                                <span className="text-[10px] font-black uppercase tracking-[0.08em] text-zinc-400">{label}</span>
                                <span className={cn('font-black tabular-nums leading-none text-zinc-900 dark:text-white truncate max-w-full', (value || '').length > 6 ? 'text-[13px]' : 'text-[17px]')}>{value || '—'}</span>
                            </div>
                        ))}
                    </div>
                </div>
            ) : null) : (
            <QtyGrid wheel={w} focus={focus} />
            )}

        </div>
    </article>
));
