import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
    ScanBarcode,
    MapPin,
    ClipboardList,
    RotateCcw,
    Lock,
    Database,
    ChevronRight,
    ClipboardCheck,
    Sun,
    Moon,
    Home,
    CheckSquare,
    Settings,
    User,
    X,
    Shield,
    Sparkles,
    Truck,
    ListTodo,
    Tag,
    Boxes,
    ListChecks,
    Package
} from 'lucide-react';
import { Toaster } from 'react-hot-toast';
import { getLastUpdate, clearLocalInventoryCache } from '../lib/supabase';
import { cn } from '../utils';
import { getExportImageStyle, setExportImageStyle, ExportImageStyle } from '../utils/exportImageStyle';
import { getDoubleBoxRules, saveDoubleBoxRules, resetDoubleBoxRules, DEFAULT_DOUBLE_BOX_RULES } from '../utils/volumeRules';

type HomeMode = 'counting' | 'locator' | 'pendencies' | 'update-wheels' | 'conference' | 'admin-login' | 'romaneio' | 'labels' | 'stock';

interface HomeTile {
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    tileBg: string;
    tileBorder: string;
    iconColor: string;
}

// Home dark grafite: cores translúcidas de cada módulo (fundo ~16–20%, borda ~35%)
const OPERATION_MODULES: (HomeTile & { mode: HomeMode })[] = [
    { mode: 'counting', title: 'Contagem', subtitle: 'Entrada de estoque', icon: ScanBarcode, tileBg: 'rgba(99,102,241,.18)', tileBorder: 'rgba(99,102,241,.35)', iconColor: '#A5B4FC' },
    { mode: 'locator', title: 'Localização', subtitle: 'Buscar posição', icon: MapPin, tileBg: 'rgba(16,185,129,.16)', tileBorder: 'rgba(16,185,129,.35)', iconColor: '#6EE7B7' },
    { mode: 'romaneio', title: 'Romaneio', subtitle: 'Cargas e expedição', icon: Truck, tileBg: 'rgba(244,63,94,.16)', tileBorder: 'rgba(244,63,94,.35)', iconColor: '#FDA4AF' },
    { mode: 'pendencies', title: 'Pendências', subtitle: 'Gestão de pedidos', icon: ListChecks, tileBg: 'rgba(249,115,22,.16)', tileBorder: 'rgba(249,115,22,.35)', iconColor: '#FDBA74' },
];

// 'expedicao' abre o modal da Área Expedição (Conferência e sincronizar locais), como antes
const QUERY_ROWS: (HomeTile & { mode: HomeMode | 'expedicao' })[] = [
    { mode: 'stock', title: 'Estoque', subtitle: 'PR, SC e SP por aro e furação', icon: Boxes, tileBg: 'rgba(6,182,212,.16)', tileBorder: 'rgba(6,182,212,.35)', iconColor: '#67E8F9' },
    { mode: 'expedicao', title: 'Área Expedição', subtitle: 'Conferência e sincronizar locais', icon: Package, tileBg: 'rgba(200,30,10,.20)', tileBorder: 'rgba(224,35,18,.45)', iconColor: '#FF9D8A' },
];

const formatSyncDate = (value: string | null) => {
    const d = value ? new Date(value) : null;
    if (!d || isNaN(d.getTime())) return '--/--, --:--';
    return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
};

interface HomeMenuProps {
    onSelectMode: (mode: HomeMode) => void;
}

export const HomeMenu: React.FC<HomeMenuProps> = ({ onSelectMode }) => {
    const [supabaseUpdate, setSupabaseUpdate] = useState<string | null>(null);
    const [activeModal, setActiveModal] = useState<'none' | 'ajustes' | 'perfil' | 'expedicao'>('none');

    const [isDarkMode, setIsDarkMode] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('theme');
            if (saved === 'dark') return true;
            if (saved === 'light') return false;
            return document.documentElement.classList.contains('dark');
        }
        return false;
    });

    useEffect(() => {
        if (isDarkMode) {
            document.documentElement.classList.add('dark');
            localStorage.setItem('theme', 'dark');
        } else {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('theme', 'light');
        }
    }, [isDarkMode]);

    const toggleTheme = () => setIsDarkMode(prev => !prev);

    // Regra de volumes: medidas que vão 2 rodas por caixa
    const [boxRules, setBoxRules] = useState<string[]>(() => getDoubleBoxRules());
    const [newBoxRule, setNewBoxRule] = useState('');
    const addBoxRule = () => {
        if (!newBoxRule.trim()) return;
        setBoxRules(saveDoubleBoxRules([...boxRules, newBoxRule]));
        setNewBoxRule('');
    };
    const [imageStyle, setImageStyleState] = useState<ExportImageStyle>(() => getExportImageStyle());
    const chooseImageStyle = (style: ExportImageStyle) => {
        setExportImageStyle(style);
        setImageStyleState(style);
    };
    const isDefaultBoxRules = boxRules.join('|') === DEFAULT_DOUBLE_BOX_RULES.join('|');

    useEffect(() => {
        getLastUpdate().then(res => {
            if (res && res.date) {
                setSupabaseUpdate(res.date);
            }
        });
    }, []);

    return (
        <div className="home-graphite h-[100dvh] max-h-[100dvh] text-graphite-text antialiased w-full flex justify-center overflow-hidden select-none">
            <Toaster position="top-center" />

            <main className="w-full max-w-md md:max-w-2xl h-full flex flex-col relative px-4 sm:px-6">
                <div className="flex-1 min-h-0 overflow-y-auto pt-5 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

                    {/* Logo + sincronização */}
                    <header className="flex flex-col items-center gap-3">
                        <img
                            src="/logo-dark.svg"
                            alt="MKR Rodas Exclusivas"
                            className="h-14 sm:h-16 w-auto max-w-[260px] object-contain"
                        />
                        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[.06] px-3.5 py-1.5 text-[12px]">
                            <span className="w-2 h-2 rounded-full bg-[#10B981] shadow-[0_0_0_3px_rgba(16,185,129,.18)] shrink-0" />
                            <span className="text-[#94A3B8] font-medium">Última sincronização:</span>
                            <span className="font-bold text-white">{formatSyncDate(supabaseUpdate)}</span>
                        </div>
                    </header>

                    {/* Operação */}
                    <h2 className="mt-5 mb-3 text-[13px] font-bold uppercase tracking-[.08em] text-graphite-label">Operação</h2>
                    <div className="grid grid-cols-2 gap-[14px]">
                        {OPERATION_MODULES.map(m => {
                            const Icon = m.icon;
                            return (
                                <button
                                    key={m.mode}
                                    type="button"
                                    onClick={() => onSelectMode(m.mode)}
                                    className="home-graphite-card min-h-[148px] px-4 min-[380px]:px-5 py-4 flex flex-col items-start justify-start gap-3 text-left"
                                >
                                    <span
                                        className="w-16 h-16 rounded-[20px] flex items-center justify-center border shrink-0"
                                        style={{ background: m.tileBg, borderColor: m.tileBorder, color: m.iconColor }}
                                    >
                                        <Icon className="w-7 h-7" strokeWidth={2} />
                                    </span>
                                    <span className="flex flex-col gap-1 min-w-0">
                                        <span className="text-[19px] font-extrabold leading-tight tracking-[-0.01em] text-white whitespace-nowrap">{m.title}</span>
                                        <span className="text-[13.5px] leading-snug text-graphite-muted">{m.subtitle}</span>
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Consulta e conferência */}
                    <h2 className="mt-5 mb-3 text-[13px] font-bold uppercase tracking-[.08em] text-graphite-label">Consulta e conferência</h2>
                    <div className="flex flex-col gap-3">
                        {QUERY_ROWS.map(r => {
                            const Icon = r.icon;
                            return (
                                <button
                                    key={r.title}
                                    type="button"
                                    onClick={() => (r.mode === 'expedicao' ? setActiveModal('expedicao') : onSelectMode(r.mode))}
                                    className="home-graphite-card is-row min-h-[88px] p-4 flex items-center gap-4 text-left"
                                >
                                    <span
                                        className="w-14 h-14 rounded-[18px] flex items-center justify-center border shrink-0"
                                        style={{ background: r.tileBg, borderColor: r.tileBorder, color: r.iconColor }}
                                    >
                                        <Icon className="w-6 h-6" strokeWidth={2} />
                                    </span>
                                    <span className="flex-1 min-w-0 flex flex-col gap-1">
                                        <span className="text-[17px] font-extrabold leading-tight text-white whitespace-nowrap">{r.title}</span>
                                        <span className="text-[13.5px] leading-snug text-graphite-muted">{r.subtitle}</span>
                                    </span>
                                    <ChevronRight className="w-5 h-5 shrink-0 text-graphite-chevron" strokeWidth={2} />
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Navegação inferior flutuante */}
                <div className="flex-shrink-0 pt-2 pb-[max(12px,env(safe-area-inset-bottom))]">
                    <nav className="bg-graphite-nav border border-graphite-border rounded-[28px] p-2 flex gap-2 shadow-[0_10px_26px_rgba(0,0,0,.35)]">
                        {([
                            { key: 'none', label: 'Início', icon: Home },
                            { key: 'ajustes', label: 'Ajustes', icon: Settings },
                            { key: 'perfil', label: 'Perfil', icon: User },
                        ] as const).map(item => {
                            const Icon = item.icon;
                            const active = activeModal === item.key;
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    onClick={() => setActiveModal(item.key)}
                                    aria-current={active ? 'page' : undefined}
                                    className={cn(
                                        "flex-1 min-h-14 rounded-[20px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors duration-150",
                                        active ? "bg-brand-red text-white" : "text-graphite-label hover:text-graphite-text"
                                    )}
                                >
                                    <Icon className="w-5 h-5" strokeWidth={2} />
                                    {item.label}
                                </button>
                            );
                        })}
                    </nav>
                </div>
            </main>

            {/* MODAIS CUSTOMIZADOS (Ajustes, Perfil) */}
            <AnimatePresence>
                {activeModal !== 'none' && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setActiveModal('none')}
                            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-40 transition-opacity"
                        />

                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[90%] max-w-sm sm:max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-[28px] shadow-2xl p-6 z-50 border border-slate-100 dark:border-slate-800"
                        >

                            {/* Modal: AJUSTES */}
                            {activeModal === 'ajustes' && (
                                <div>
                                    <div className="w-12 h-12 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3 mx-auto">
                                        <Settings className="w-6 h-6" />
                                    </div>
                                    <h3 className="text-base font-bold text-center text-slate-900 dark:text-white mb-1">
                                        Ajustes do Aplicativo
                                    </h3>
                                    <p className="text-xs text-center text-slate-400 mb-4">
                                        Preferências e manutenção do terminal
                                    </p>

                                    <div className="flex flex-col gap-2.5 mb-5">
                                        {/* Bloco Banco de Dados MK */}
                                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex flex-col gap-2.5">
                                            <div className="flex justify-between items-center">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                                                        <Database className="w-4 h-4" />
                                                    </div>
                                                    <div>
                                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block leading-none">
                                                            Banco MK
                                                        </span>
                                                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mt-0.5">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Conectado
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    <span className="text-[10px] text-slate-400 uppercase tracking-wider block leading-none mb-0.5">Última Att.</span>
                                                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                                        {supabaseUpdate && !isNaN(new Date(supabaseUpdate).getTime())
                                                            ? `${new Date(supabaseUpdate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${new Date(supabaseUpdate).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                                                            : '--/--, --:--'}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Alternador de Tema */}
                                        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Tema do Aplicativo</span>
                                            <button
                                                onClick={toggleTheme}
                                                className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg text-xs font-bold shadow-sm"
                                            >
                                                {isDarkMode ? (
                                                    <>
                                                        <Sun className="w-3.5 h-3.5 text-amber-500" />
                                                        <span>Claro</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Moon className="w-3.5 h-3.5 text-slate-600" />
                                                        <span>Escuro</span>
                                                    </>
                                                )}
                                            </button>
                                        </div>

                                        {/* Modelo da imagem exportada na Contagem */}
                                        <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                                            <div className="min-w-0">
                                                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">Imagem da Contagem</span>
                                                <span className="text-[10px] text-slate-400 leading-snug block">Nova: cards para WhatsApp · Clássica: tabela antiga</span>
                                            </div>
                                            <div className="flex shrink-0 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-700">
                                                {(['nova', 'classica'] as const).map(opt => (
                                                    <button
                                                        key={opt}
                                                        onClick={() => chooseImageStyle(opt)}
                                                        className={cn(
                                                            'px-3 py-1.5 rounded-md text-xs font-bold transition-colors',
                                                            imageStyle === opt
                                                                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                                                                : 'text-slate-500 dark:text-slate-400'
                                                        )}
                                                    >
                                                        {opt === 'nova' ? 'Nova' : 'Clássica'}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        {/* Regra de volumes (caixa dupla) */}
                                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                                            <div className="flex items-center justify-between mb-1">
                                                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Caixa dupla (2 rodas por caixa)</span>
                                                {!isDefaultBoxRules && (
                                                    <button
                                                        onClick={() => setBoxRules(resetDoubleBoxRules())}
                                                        className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase"
                                                    >
                                                        Padrão
                                                    </button>
                                                )}
                                            </div>
                                            <p className="text-[10px] text-slate-400 mb-2 leading-snug">
                                                Rodas cuja descrição contém estas medidas contam meia caixa. As demais, 1 caixa por roda.
                                            </p>
                                            <div className="flex flex-wrap gap-1.5 mb-2">
                                                {boxRules.map(rule => (
                                                    <span key={rule} className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-xs font-bold font-mono text-slate-700 dark:text-slate-200">
                                                        {rule}
                                                        <button
                                                            onClick={() => setBoxRules(saveDoubleBoxRules(boxRules.filter(r => r !== rule)))}
                                                            className="w-5 h-5 rounded-md flex items-center justify-center text-slate-400 hover:text-rose-500"
                                                            title={`Remover ${rule}`}
                                                        >
                                                            <X className="w-3 h-3" />
                                                        </button>
                                                    </span>
                                                ))}
                                                {boxRules.length === 0 && (
                                                    <span className="text-[11px] text-slate-400 italic">Nenhuma: toda roda conta 1 caixa</span>
                                                )}
                                            </div>
                                            <form
                                                onSubmit={(e) => { e.preventDefault(); addBoxRule(); }}
                                                className="flex gap-1.5"
                                            >
                                                <input
                                                    value={newBoxRule}
                                                    onChange={(e) => setNewBoxRule(e.target.value.toUpperCase())}
                                                    placeholder="Ex: 15X7"
                                                    className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-base sm:text-xs font-mono font-bold uppercase outline-none focus:border-indigo-500"
                                                />
                                                <button type="submit" className="h-9 px-3 rounded-lg bg-indigo-600 text-white text-xs font-bold">
                                                    Adicionar
                                                </button>
                                            </form>
                                        </div>

                                        {/* Redefinir Cache */}
                                        <button
                                            onClick={() => {
                                                if (window.confirm("Deseja limpar todo o cache local e recarregar o App? Isso resolve problemas de dados desatualizados.")) {
                                                    clearLocalInventoryCache();
                                                }
                                            }}
                                            className="flex items-center justify-between p-3 rounded-xl bg-rose-50/50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900/40 text-rose-600 dark:text-rose-400 text-left transition-colors"
                                        >
                                            <div className="flex items-center gap-2">
                                                <RotateCcw className="w-4 h-4" />
                                                <span className="text-xs font-semibold">Redefinir Cache Local</span>
                                            </div>
                                            <span className="text-[10px] uppercase font-bold opacity-75">Limpar</span>
                                        </button>

                                        {/* Info Versão */}
                                        <div className="text-center pt-2">
                                            <span className="text-[11px] text-slate-400 font-mono">
                                                MKR Expedição v2.4 • PWA
                                            </span>
                                        </div>
                                    </div>

                                    <button
                                        onClick={() => setActiveModal('none')}
                                        className="w-full bg-slate-900 dark:bg-slate-800 text-white font-semibold rounded-xl py-2.5 text-xs hover:bg-slate-800 transition-colors"
                                    >
                                        Concluir
                                    </button>
                                </div>
                            )}

                            {/* Modal: PERFIL */}
                            {activeModal === 'perfil' && (
                                <div>
                                    <div className="w-12 h-12 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3 mx-auto">
                                        <User className="w-6 h-6" />
                                    </div>
                                    <h3 className="text-base font-bold text-center text-slate-900 dark:text-white mb-1">
                                        Perfil do Operador
                                    </h3>
                                    <p className="text-xs text-center text-slate-400 mb-4">
                                        Terminal de Expedição & Estoque
                                    </p>

                                    <div className="flex flex-col gap-2.5 mb-5">
                                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs">
                                            <div className="text-slate-400 text-[10px] uppercase font-bold">Unidade</div>
                                            <div className="font-bold text-slate-800 dark:text-slate-100 mt-0.5">MKR Rodas - Almoxarifado Central</div>
                                        </div>

                                        <button
                                            onClick={() => { setActiveModal('none'); onSelectMode('admin-login'); }}
                                            className="w-full flex items-center justify-center gap-2 p-3 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
                                        >
                                            <Lock className="w-4 h-4 text-emerald-400" />
                                            <span>Acessar Painel Administrativo</span>
                                        </button>
                                    </div>

                                    <button
                                        onClick={() => setActiveModal('none')}
                                        className="w-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold rounded-xl py-2.5 text-xs hover:bg-slate-200 transition-colors"
                                    >
                                        Fechar
                                    </button>
                                </div>
                            )}

                            {/* Modal: ÁREA EXPEDIÇÃO */}
                            {activeModal === 'expedicao' && (
                                <div>
                                    <div className="flex items-center justify-between mb-5 pb-3.5 border-b border-slate-100 dark:border-slate-800">
                                        <div className="flex items-center gap-3">
                                            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 via-sky-500 to-blue-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/25">
                                                <Truck className="w-6 h-6 stroke-[2.2]" />
                                            </div>
                                            <div>
                                                <h3 className="text-base font-black text-slate-900 dark:text-white leading-tight">
                                                    Área de Expedição
                                                </h3>
                                                <p className="text-xs text-slate-400 font-medium">
                                                    Selecione o módulo de trabalho
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => setActiveModal('none')}
                                            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                        >
                                            <X className="w-5 h-5" />
                                        </button>
                                    </div>

                                    <div className="flex flex-col gap-3 mb-5">
                                        {/* Opção 1: Conferência */}
                                        <div
                                            onClick={() => {
                                                setActiveModal('none');
                                                onSelectMode('conference');
                                            }}
                                            className="group p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 hover:bg-sky-50/70 dark:hover:bg-sky-950/40 border border-slate-100 dark:border-slate-700/60 hover:border-sky-300 dark:hover:border-sky-800/80 flex items-center gap-3.5 cursor-pointer active:scale-[0.98] transition-all duration-200 shadow-xs hover:shadow-md"
                                        >
                                            <div className="w-12 h-12 rounded-[14px] bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center text-white shadow-md shadow-sky-500/25 shrink-0 group-hover:scale-105 transition-transform duration-200">
                                                <ClipboardCheck className="w-6 h-6 stroke-[2.2]" />
                                            </div>
                                            <div className="flex-1 text-left min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                                                        Conferência
                                                    </h4>
                                                    <span className="px-2 py-0.5 bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-[10px] font-black uppercase rounded-md">
                                                        Cargas
                                                    </span>
                                                </div>
                                                <p className="text-xs text-slate-400 dark:text-slate-400 mt-0.5 leading-snug">
                                                    Verificar e validar produtos para expedição
                                                </p>
                                            </div>
                                            <ChevronRight className="text-slate-300 dark:text-slate-600 group-hover:text-sky-500 group-hover:translate-x-0.5 transition-all w-5 h-5 shrink-0" />
                                        </div>

                                        {/* Opção 2: Sincronizar Locais */}
                                        <div
                                            onClick={() => {
                                                setActiveModal('none');
                                                onSelectMode('update-wheels');
                                            }}
                                            className="group p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 hover:bg-purple-50/70 dark:hover:bg-purple-950/40 border border-slate-100 dark:border-slate-700/60 hover:border-purple-300 dark:hover:border-purple-800/80 flex items-center gap-3.5 cursor-pointer active:scale-[0.98] transition-all duration-200 shadow-xs hover:shadow-md"
                                        >
                                            <div className="w-12 h-12 rounded-[14px] bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white shadow-md shadow-purple-500/25 shrink-0 group-hover:scale-105 transition-transform duration-200">
                                                <RotateCcw className="w-6 h-6 stroke-[2.2]" />
                                            </div>
                                            <div className="flex-1 text-left min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                                                        Sincronizar Locais
                                                    </h4>
                                                    <span className="px-2 py-0.5 bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-[10px] font-black uppercase rounded-md">
                                                        Estoque
                                                    </span>
                                                </div>
                                                <p className="text-xs text-slate-400 dark:text-slate-400 mt-0.5 leading-snug">
                                                    Atualizar locais e ruas das rodas no sistema
                                                </p>
                                            </div>
                                            <ChevronRight className="text-slate-300 dark:text-slate-600 group-hover:text-purple-500 group-hover:translate-x-0.5 transition-all w-5 h-5 shrink-0" />
                                        </div>

                                        {/* Opção 3: Gerar Etiquetas */}
                                        <div
                                            onClick={() => {
                                                setActiveModal('none');
                                                onSelectMode('labels');
                                            }}
                                            className="group p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 hover:bg-amber-50/70 dark:hover:bg-amber-950/40 border border-slate-100 dark:border-slate-700/60 hover:border-amber-300 dark:hover:border-amber-800/80 flex items-center gap-3.5 cursor-pointer active:scale-[0.98] transition-all duration-200 shadow-xs hover:shadow-md"
                                        >
                                            <div className="w-12 h-12 rounded-[14px] bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-white shadow-md shadow-orange-500/25 shrink-0 group-hover:scale-105 transition-transform duration-200">
                                                <Tag className="w-6 h-6 stroke-[2.2]" />
                                            </div>
                                            <div className="flex-1 text-left min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                                                        Gerar Etiquetas
                                                    </h4>
                                                    <span className="px-2 py-0.5 bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-black uppercase rounded-md">
                                                        Térmica / A4
                                                    </span>
                                                </div>
                                                <p className="text-xs text-slate-400 dark:text-slate-400 mt-0.5 leading-snug">
                                                    Etiquetas de rodas, volumes de envio e prateleiras
                                                </p>
                                            </div>
                                            <ChevronRight className="text-slate-300 dark:text-slate-600 group-hover:text-amber-500 group-hover:translate-x-0.5 transition-all w-5 h-5 shrink-0" />
                                        </div>
                                    </div>

                                    <button
                                        onClick={() => setActiveModal('none')}
                                        className="w-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl py-2.5 text-xs transition-colors"
                                    >
                                        Fechar
                                    </button>
                                </div>
                            )}
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </div>
    );
};
