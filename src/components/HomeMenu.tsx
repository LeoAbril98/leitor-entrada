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
    Boxes
} from 'lucide-react';
import { Toaster } from 'react-hot-toast';

// Home: os botões aparecem um depois do outro ao abrir o app
const homeGrid = { hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } } };
const homeCard = {
    hidden: { opacity: 0, y: 14, scale: 0.97 },
    show: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring' as const, stiffness: 380, damping: 28 } },
};
import { getLastUpdate, clearLocalInventoryCache } from '../lib/supabase';
import { cn } from '../utils';
import { getExportImageStyle, setExportImageStyle, ExportImageStyle } from '../utils/exportImageStyle';
import { getDoubleBoxRules, saveDoubleBoxRules, resetDoubleBoxRules, DEFAULT_DOUBLE_BOX_RULES } from '../utils/volumeRules';

interface HomeMenuProps {
    onSelectMode: (mode: 'counting' | 'locator' | 'pendencies' | 'update-wheels' | 'conference' | 'admin-login' | 'romaneio' | 'labels' | 'stock') => void;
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
        <div className="relative h-[100dvh] max-h-[100dvh] bg-[#F4F7FE] dark:bg-slate-950 text-slate-800 dark:text-slate-100 antialiased w-full flex justify-center overflow-hidden transition-colors select-none">
            <Toaster position="top-center" />

            {/* Fundo vivo: manchas de cor que se movem devagar atrás dos botões */}
            <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
                <motion.div
                    className="absolute -top-24 -left-20 w-80 h-80 rounded-full bg-indigo-400/25 dark:bg-indigo-500/15 blur-3xl"
                    animate={{ x: [0, 60, -10, 0], y: [0, 40, 90, 0], scale: [1, 1.15, 0.95, 1] }}
                    transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
                />
                <motion.div
                    className="absolute top-1/3 -right-24 w-80 h-80 rounded-full bg-rose-400/20 dark:bg-rose-500/12 blur-3xl"
                    animate={{ x: [0, -70, 10, 0], y: [0, -50, 30, 0], scale: [1, 0.9, 1.1, 1] }}
                    transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
                />
                <motion.div
                    className="absolute -bottom-28 left-1/4 w-96 h-96 rounded-full bg-cyan-300/25 dark:bg-cyan-500/10 blur-3xl"
                    animate={{ x: [0, 50, -40, 0], y: [0, -40, -10, 0], scale: [1, 1.1, 1, 1] }}
                    transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut' }}
                />
            </div>

            {/* Container Principal adaptável (Mobile até Desktop) */}
            <main className="w-full max-w-md md:max-w-4xl lg:max-w-5xl xl:max-w-6xl h-full flex flex-col justify-between relative z-10 overflow-hidden px-4 sm:px-6 md:px-8">

                {/* HEADER (Logo Centralizada com Botões de Ajustes/Perfil no Desktop) */}
                <header className="flex-shrink-0 pt-6 sm:pt-8 md:pt-10 pb-2 md:pb-4 relative flex justify-center items-center">
                    <motion.img
                        initial={{ opacity: 0, y: -16, scale: 0.85, filter: 'blur(8px)' }}
                        animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                        transition={{ type: 'spring', stiffness: 200, damping: 20 }}
                        src="/logo 2.svg"
                        alt="MKR Rodas"
                        className="h-16 sm:h-20 md:h-24 lg:h-28 w-auto max-w-[320px] md:max-w-[420px] object-contain mix-blend-multiply dark:invert dark:mix-blend-screen transition-transform hover:scale-105"
                    />

                    {/* Ações no Desktop (Ajustes e Perfil) */}
                    <div className="hidden md:flex items-center gap-2.5 absolute right-0">
                        <button
                            onClick={() => setActiveModal('ajustes')}
                            className={cn(
                                "group h-10 px-3.5 rounded-2xl border text-xs sm:text-sm font-semibold transition-all duration-200 flex items-center gap-2 active:scale-95 shadow-xs hover:shadow-md hover:-translate-y-0.5 cursor-pointer",
                                activeModal === 'ajustes'
                                    ? "bg-indigo-600 text-white border-indigo-600 shadow-indigo-500/25"
                                    : "bg-white/90 dark:bg-slate-900/90 backdrop-blur border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:border-indigo-300 dark:hover:border-indigo-800/80 hover:text-indigo-600 dark:hover:text-indigo-400"
                            )}
                            title="Abrir Ajustes"
                        >
                            <Settings className="w-4 h-4 stroke-[2.2] transition-transform duration-500 ease-out group-hover:rotate-90 group-hover:scale-110" />
                            <span>Ajustes</span>
                        </button>

                        <button
                            onClick={() => setActiveModal('perfil')}
                            className={cn(
                                "group h-10 px-3.5 rounded-2xl border text-xs sm:text-sm font-semibold transition-all duration-200 flex items-center gap-2 active:scale-95 shadow-xs hover:shadow-md hover:-translate-y-0.5 cursor-pointer",
                                activeModal === 'perfil'
                                    ? "bg-indigo-600 text-white border-indigo-600 shadow-indigo-500/25"
                                    : "bg-white/90 dark:bg-slate-900/90 backdrop-blur border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:border-indigo-300 dark:hover:border-indigo-800/80 hover:text-indigo-600 dark:hover:text-indigo-400"
                            )}
                            title="Abrir Perfil"
                        >
                            <User className="w-4 h-4 stroke-[2.2] transition-transform duration-200 ease-out group-hover:scale-115 group-hover:-translate-y-0.5" />
                            <span>Perfil</span>
                        </button>
                    </div>
                </header>

                {/* GRID DE MÓDULOS (Mobile: 2 colunas | Desktop: 4 colunas com ícones lado a lado) */}
                <section className="flex-1 pb-3 flex flex-col justify-center min-h-0">
                    <motion.div variants={homeGrid} initial="hidden" animate="show" className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 md:gap-4 lg:gap-6 w-full">

                        {/* 1. Módulo: Contagem */}
                        <motion.div variants={homeCard} whileHover={{ y: -4 }} whileTap={{ scale: 0.94 }}
                            onClick={() => onSelectMode('counting')}
                            className="group col-span-1 bg-white dark:bg-slate-900 rounded-[24px] sm:rounded-[26px] p-4 sm:p-5 md:p-6 shadow-[0_4px_24px_rgba(0,0,0,0.03)] dark:shadow-[0_4px_24px_rgba(0,0,0,0.3)] border border-slate-100/90 dark:border-slate-800/80 flex flex-col items-center text-center cursor-pointer transition-shadow duration-200 hover:shadow-lg"
                        >
                            <div className="home-icon w-14 h-14 sm:w-16 sm:h-16 md:w-18 md:h-18 rounded-[18px] sm:rounded-[20px] md:rounded-[22px] bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/25 mb-2.5 sm:mb-3">
                                <ScanBarcode className="w-7 h-7 sm:w-8 sm:h-8 md:w-9 md:h-9 stroke-[2.2]" />
                            </div>
                            <h3 className="font-bold text-slate-900 dark:text-white text-[15px] sm:text-[16px] md:text-[17px] tracking-tight leading-tight">
                                Contagem
                            </h3>
                            <p className="text-[11px] sm:text-[12px] md:text-[13px] text-slate-400 dark:text-slate-500 mt-0.5 leading-snug line-clamp-1 font-medium">
                                Entrada de estoque
                            </p>
                        </motion.div>

                        {/* 2. Módulo: Localização */}
                        <motion.div variants={homeCard} whileHover={{ y: -4 }} whileTap={{ scale: 0.94 }}
                            onClick={() => onSelectMode('locator')}
                            className="group col-span-1 bg-white dark:bg-slate-900 rounded-[24px] sm:rounded-[26px] p-4 sm:p-5 md:p-6 shadow-[0_4px_24px_rgba(0,0,0,0.03)] dark:shadow-[0_4px_24px_rgba(0,0,0,0.3)] border border-slate-100/90 dark:border-slate-800/80 flex flex-col items-center text-center cursor-pointer transition-shadow duration-200 hover:shadow-lg"
                        >
                            <div className="home-icon w-14 h-14 sm:w-16 sm:h-16 md:w-18 md:h-18 rounded-[18px] sm:rounded-[20px] md:rounded-[22px] bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-white shadow-lg shadow-emerald-500/25 mb-2.5 sm:mb-3">
                                <MapPin className="w-7 h-7 sm:w-8 sm:h-8 md:w-9 md:h-9 stroke-[2.2]" />
                            </div>
                            <h3 className="font-bold text-slate-900 dark:text-white text-[15px] sm:text-[16px] md:text-[17px] tracking-tight leading-tight">
                                Localização
                            </h3>
                            <p className="text-[11px] sm:text-[12px] md:text-[13px] text-slate-400 dark:text-slate-500 mt-0.5 leading-snug line-clamp-1 font-medium">
                                Buscar posição
                            </p>
                        </motion.div>

                        {/* 3. Módulo: Romaneio */}
                        <motion.div variants={homeCard} whileHover={{ y: -4 }} whileTap={{ scale: 0.94 }}
                            onClick={() => onSelectMode('romaneio')}
                            className="group col-span-1 bg-white dark:bg-slate-900 rounded-[24px] sm:rounded-[26px] p-4 sm:p-5 md:p-6 shadow-[0_4px_24px_rgba(0,0,0,0.03)] dark:shadow-[0_4px_24px_rgba(0,0,0,0.3)] border border-slate-100/90 dark:border-slate-800/80 flex flex-col items-center text-center cursor-pointer transition-shadow duration-200 hover:shadow-lg relative group"
                        >
                            <div className="home-icon w-14 h-14 sm:w-16 sm:h-16 md:w-18 md:h-18 rounded-[18px] sm:rounded-[20px] md:rounded-[22px] bg-gradient-to-br from-rose-500 to-pink-600 flex items-center justify-center text-white shadow-lg shadow-rose-500/25 mb-2.5 sm:mb-3 transition-transform group-hover:scale-105">
                                <Truck className="w-7 h-7 sm:w-8 sm:h-8 md:w-9 md:h-9 stroke-[2.2]" />
                            </div>
                            <h3 className="font-bold text-slate-900 dark:text-white text-[15px] sm:text-[16px] md:text-[17px] tracking-tight leading-tight">
                                Romaneio
                            </h3>
                            <p className="text-[11px] sm:text-[12px] md:text-[13px] text-slate-400 dark:text-slate-500 mt-0.5 leading-snug line-clamp-1 font-medium">
                                Cargas e expedição
                            </p>
                        </motion.div>

                        {/* 4. Módulo: Pendências */}
                        <motion.div variants={homeCard} whileHover={{ y: -4 }} whileTap={{ scale: 0.94 }}
                            onClick={() => onSelectMode('pendencies')}
                            className="group col-span-1 bg-white dark:bg-slate-900 rounded-[24px] sm:rounded-[26px] p-4 sm:p-5 md:p-6 shadow-[0_4px_24px_rgba(0,0,0,0.03)] dark:shadow-[0_4px_24px_rgba(0,0,0,0.3)] border border-slate-100/90 dark:border-slate-800/80 flex flex-col items-center text-center cursor-pointer transition-shadow duration-200 hover:shadow-lg"
                        >
                            <div className="home-icon w-14 h-14 sm:w-16 sm:h-16 md:w-18 md:h-18 rounded-[18px] sm:rounded-[20px] md:rounded-[22px] bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-white shadow-lg shadow-orange-500/25 mb-2.5 sm:mb-3">
                                <ListTodo className="w-7 h-7 sm:w-8 sm:h-8 md:w-9 md:h-9 stroke-[2.2]" />
                            </div>
                            <h3 className="font-bold text-slate-900 dark:text-white text-[15px] sm:text-[16px] md:text-[17px] tracking-tight leading-tight">
                                Pendências
                            </h3>
                            <p className="text-[11px] sm:text-[12px] md:text-[13px] text-slate-400 dark:text-slate-500 mt-0.5 leading-snug line-clamp-1 font-medium">
                                Gestão de pedidos
                            </p>
                        </motion.div>

                        {/* 5. Módulo: Estoque (PR, SC e SP com foto) */}
                        <motion.div variants={homeCard} whileHover={{ y: -4 }} whileTap={{ scale: 0.94 }}
                            onClick={() => onSelectMode('stock')}
                            className="group col-span-2 md:col-span-2 bg-white dark:bg-slate-900 rounded-[20px] sm:rounded-[22px] px-4 py-3.5 md:py-4 shadow-[0_4px_24px_rgba(0,0,0,0.03)] dark:shadow-[0_4px_24px_rgba(0,0,0,0.3)] border border-slate-100/90 dark:border-slate-800/80 flex items-center gap-3.5 cursor-pointer transition-shadow hover:shadow-lg"
                        >
                            <div className="home-icon w-11 h-11 sm:w-12 sm:h-12 md:w-13 md:h-13 rounded-[14px] bg-gradient-to-br from-cyan-400 to-sky-600 flex items-center justify-center text-white shadow-md shadow-cyan-500/25 shrink-0">
                                <Boxes className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.2]" />
                            </div>
                            <div className="flex-1 text-left min-w-0">
                                <h3 className="font-bold text-slate-900 dark:text-white text-[14px] sm:text-[15px] md:text-[16px] tracking-tight leading-tight">
                                    Estoque
                                </h3>
                                <p className="text-[11px] sm:text-[12px] md:text-[13px] text-slate-400 dark:text-slate-500 leading-none mt-1 truncate font-medium">
                                    PR, SC e SP por aro e furação
                                </p>
                            </div>
                            <ChevronRight className="text-slate-300 dark:text-slate-600 w-5 h-5 shrink-0" />
                        </motion.div>

                        {/* 6. Módulo: Área Expedição (Unifica Conferência e Sincronizar Locais) */}
                        <motion.div variants={homeCard} whileHover={{ y: -4 }} whileTap={{ scale: 0.94 }}
                            onClick={() => setActiveModal('expedicao')}
                            className="group col-span-2 md:col-span-2 bg-white dark:bg-slate-900 rounded-[20px] sm:rounded-[22px] px-4 py-3.5 md:py-4 shadow-[0_4px_24px_rgba(0,0,0,0.03)] dark:shadow-[0_4px_24px_rgba(0,0,0,0.3)] border border-slate-100/90 dark:border-slate-800/80 flex items-center gap-3.5 cursor-pointer transition-shadow hover:shadow-lg"
                        >
                            <div className="home-icon w-11 h-11 sm:w-12 sm:h-12 md:w-13 md:h-13 rounded-[14px] bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/25 shrink-0">
                                <Truck className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.2]" />
                            </div>
                            <div className="flex-1 text-left min-w-0">
                                <h3 className="font-bold text-slate-900 dark:text-white text-[14px] sm:text-[15px] md:text-[16px] tracking-tight leading-tight">
                                    Área Expedição
                                </h3>
                                <p className="text-[11px] sm:text-[12px] md:text-[13px] text-slate-400 dark:text-slate-500 leading-none mt-1 truncate font-medium">
                                    Conferência e sincronizar locais
                                </p>
                            </div>
                            <ChevronRight className="text-slate-300 dark:text-slate-600 w-5 h-5 shrink-0" />
                        </motion.div>

                    </motion.div>

                    {/* Detalhe da Última Atualização */}
                    <div className="mt-3.5 sm:mt-5 md:mt-6 flex items-center justify-center gap-1.5 text-slate-400 dark:text-slate-500">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                        <span className="text-[11px] sm:text-xs md:text-sm font-medium">
                            Última sincronização:{' '}
                            <span className="font-semibold text-slate-600 dark:text-slate-300">
                                {supabaseUpdate && !isNaN(new Date(supabaseUpdate).getTime())
                                    ? `${new Date(supabaseUpdate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${new Date(supabaseUpdate).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                                    : '--/--, --:--'}
                            </span>
                        </span>
                    </div>
                </section>

                {/* BOTTOM NAVIGATION (Apenas no Mobile - No desktop os atalhos ficam no cabeçalho) */}
                <div className="md:hidden flex-shrink-0 w-full flex justify-center pb-safe sm:pb-3">
                    <nav className="w-full max-w-md md:max-w-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 shadow-[0_4px_24px_rgba(0,0,0,0.06)] dark:shadow-[0_4px_24px_rgba(0,0,0,0.3)] rounded-[28px] px-8 py-2.5 flex justify-around items-center z-10 transition-all">
                        <button
                            onClick={() => setActiveModal('none')}
                            className={cn(
                                "group flex flex-col items-center gap-1 transition-all duration-200 w-20 active:scale-95 hover:-translate-y-0.5",
                                activeModal === 'none' ? "text-indigo-600 dark:text-indigo-400 font-bold" : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                            )}
                        >
                            <Home className="w-5 h-5 stroke-[2.2] transition-transform duration-200 group-hover:scale-110" />
                            <span className="text-[10px] font-semibold">Início</span>
                        </button>

                        <button
                            onClick={() => setActiveModal('ajustes')}
                            className={cn(
                                "group flex flex-col items-center gap-1 transition-all duration-200 w-20 active:scale-95 hover:-translate-y-0.5",
                                activeModal === 'ajustes' ? "text-indigo-600 dark:text-indigo-400 font-bold" : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                            )}
                        >
                            <Settings className="w-5 h-5 stroke-[2.2] transition-transform duration-500 ease-out group-hover:rotate-90 group-hover:scale-110" />
                            <span className="text-[10px] font-semibold">Ajustes</span>
                        </button>

                        <button
                            onClick={() => setActiveModal('perfil')}
                            className={cn(
                                "group flex flex-col items-center gap-1 transition-all duration-200 w-20 active:scale-95 hover:-translate-y-0.5",
                                activeModal === 'perfil' ? "text-indigo-600 dark:text-indigo-400 font-bold" : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                            )}
                        >
                            <User className="w-5 h-5 stroke-[2.2] transition-transform duration-200 ease-out group-hover:scale-120 group-hover:-translate-y-0.5" />
                            <span className="text-[10px] font-semibold">Perfil</span>
                        </button>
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
