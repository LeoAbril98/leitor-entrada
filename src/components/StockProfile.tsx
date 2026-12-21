import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Copy, Download, Eye, FileDown, EyeOff, Loader2, LogIn, LogOut, Moon, QrCode, Settings, Share2, Sun, SunMoon, Tag, X } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { LOGIN_OBRIGATORIO, signIn, signOut } from '../lib/auth';
import QRCode from 'qrcode';
import toast from 'react-hot-toast';
import { cn } from '../utils';

export type ThemeMode = 'auto' | 'light' | 'dark';
export const THEMES = [
    { id: 'auto', label: 'Automático', Icon: SunMoon },
    { id: 'light', label: 'Claro', Icon: Sun },
    { id: 'dark', label: 'Escuro', Icon: Moon },
] as const;

/**
 * Link do catálogo para clientes: no próprio site do catálogo, ele mesmo; no do estoque,
 * o site catalogo-mkr.
 */
export const clientLink = () => import.meta.env.VITE_APP_MODE === 'catalogo'
    ? window.location.origin
    : (import.meta.env.VITE_CATALOGO_URL || CATALOGO_URL).replace(/\/+$/, '');

/** Site do catálogo para clientes (pode ser trocado pela variável VITE_CATALOGO_URL no Vercel) */
const CATALOGO_URL = 'https://catalogo-mkr.vercel.app';

/** Modo vendas mostra os preços; modo visita esconde, para mostrar a tela ao cliente. */
export type SalesMode = 'vendas' | 'visita';

/** Entrar com e-mail e senha (usado no Perfil do Estoque e na tela Preços do admin). */
export const LoginForm: React.FC<{ onDone?: () => void }> = ({ onDone }) => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [show, setShow] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email.trim() || !password) { setError('Preencha e-mail e senha'); return; }
        setBusy(true); setError('');
        const err = await signIn(email, password);
        setBusy(false);
        if (err) { setError(err); return; }
        toast.success('Pronto, preços liberados');
        onDone?.();
    };
    const field = 'w-full h-12 px-4 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-[15px] font-semibold text-zinc-900 dark:text-white placeholder:text-zinc-400 outline-none focus:ring-2 focus:ring-mkr-600/40';
    return (
        <form onSubmit={submit} className="space-y-2.5">
            <input type="email" inputMode="email" autoComplete="username" placeholder="E-mail" value={email} onChange={e => setEmail(e.target.value)} className={field} />
            <div className="relative">
                <input type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Senha" value={password} onChange={e => setPassword(e.target.value)} className={cn(field, 'pr-12')} />
                <button type="button" onClick={() => setShow(v => !v)} className="absolute right-1.5 top-1.5 w-9 h-9 rounded-xl flex items-center justify-center text-zinc-400" aria-label={show ? 'Esconder senha' : 'Mostrar senha'}>
                    {show ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
            </div>
            {error && <p className="text-[13px] font-bold text-mkr-600 dark:text-red-400">{error}</p>}
            <button type="submit" disabled={busy} className="w-full h-12 rounded-2xl bg-zinc-900 dark:bg-mkr-600 text-white text-sm font-black flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.98] transition-transform">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />} Entrar
            </button>
        </form>
    );
};

function useMediaQuery(query: string) {
    const [match, setMatch] = useState(() => !!window.matchMedia?.(query).matches);
    useEffect(() => {
        const m = window.matchMedia?.(query);
        if (!m) return;
        const on = () => setMatch(m.matches);
        on(); m.addEventListener('change', on);
        return () => m.removeEventListener('change', on);
    }, [query]);
    return match;
}

/**
 * Ajustes do Estoque: modo vendas/visita (login só se LOGIN_OBRIGATORIO), aparência
 * e, para a equipe, o QR code e o link da versão cliente.
 */
export const ProfileSheet: React.FC<{
    open: boolean;
    onClose: () => void;
    client: boolean;
    theme: ThemeMode;
    onTheme: (t: ThemeMode) => void;
    session?: Session | null;
    mode: SalesMode;
    onMode: (m: SalesMode) => void;
    /** Baixa o relatório no formato do RGM568 com os dados do site */
    onDownloadCsv?: () => void;
    /** PDF com fotos (rodas ou pneus, com ou sem preço) */
    onDownloadPdf?: (what: 'roda' | 'pneu', withPrices: boolean) => void;
    /** Preços liberados (modo vendas): mostra as opções com preço */
    canPricePdf?: boolean;
}> = ({ open, onClose, client, theme, onTheme, session, mode, onMode, onDownloadCsv, onDownloadPdf, canPricePdf }) => {
    const [qr, setQr] = useState('');
    const link = clientLink();

    useEffect(() => {
        if (!open || client || qr) return;
        QRCode.toString(link, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#18181b', light: '#ffffff' } })
            .then(setQr)
            .catch(() => setQr(''));
    }, [open, client, link, qr]);

    const shareLink = async () => {
        const text = `Veja as rodas e pneus disponíveis na MKR Rodas: ${link}`;
        try {
            // No computador copia (para colar no WhatsApp Web); no celular abre o compartilhar
            if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) { await navigator.share({ title: 'MKR Rodas', text, url: link }); return; }
            await navigator.clipboard.writeText(link);
            toast.success('Link copiado: cole na conversa');
        } catch (err) {
            if ((err as Error)?.name !== 'AbortError') toast.error('Não foi possível compartilhar');
        }
    };

    const copyLink = async () => {
        try { await navigator.clipboard.writeText(link); toast.success('Link copiado'); }
        catch { toast.error('Não foi possível copiar'); }
    };

    const modeButtons = (
                                            <div>
                                                <div className="flex gap-2">
                                                    {([['vendas', 'Modo vendas', Tag], ['visita', 'Modo visita', EyeOff]] as const).map(([id, label, Icon]) => (
                                                        <button
                                                            key={id}
                                                            onClick={() => onMode(id)}
                                                            className={cn(
                                                                'flex-1 h-12 rounded-xl text-[14px] font-black border flex items-center justify-center gap-1.5 transition-colors',
                                                                mode === id
                                                                    ? 'bg-mkr-600 text-white border-transparent'
                                                                    : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400'
                                                            )}
                                                        >
                                                            <Icon className="w-4 h-4" /> {label}
                                                        </button>
                                                    ))}
                                                </div>
                                                <p className="mt-1.5 text-[12px] font-semibold text-zinc-500 dark:text-zinc-400">
                                                    {mode === 'vendas' ? 'Mostra os preços e a aba Preços.' : 'Esconde os preços para mostrar a tela ao cliente.'}
                                                </p>
                                            </div>
    );

    // Computador (tela larga e mouse): janela no meio; celular: gaveta de baixo
    const desktop = useMediaQuery('(min-width: 768px) and (pointer: fine)');

    const accountSection = (
        <section>
            <h3 className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-2">{session ? 'Conta' : LOGIN_OBRIGATORIO ? 'Entrar para ver os preços' : 'Modo'}</h3>
            {session ? (
                <div className="space-y-3">
                    <div className="flex items-center gap-3">
                        <span className="w-10 h-10 rounded-full bg-mkr-600 text-white flex items-center justify-center text-base font-black uppercase shrink-0">{session.user.email?.[0] ?? '?'}</span>
                        <p className="flex-1 min-w-0 text-[15px] font-bold text-zinc-800 dark:text-zinc-100 truncate">{session.user.email}</p>
                        <button onClick={() => { void signOut(); toast(LOGIN_OBRIGATORIO ? 'Você saiu. Preços escondidos.' : 'Você saiu.'); }} className="h-10 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-[13px] font-bold text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5 shrink-0">
                            <LogOut className="w-4 h-4" /> Sair
                        </button>
                    </div>
                    {modeButtons}
                </div>
            ) : session === null ? (
                // Sem login obrigatório: preços abertos, só a escolha de modo (vendas/visita)
                LOGIN_OBRIGATORIO ? <LoginForm /> : modeButtons
            ) : (
                <Loader2 className="w-5 h-5 animate-spin text-zinc-400" />
            )}
        </section>
    );

    const linkSection = (
        <section>
            <h3 className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5">
                <QrCode className="w-3.5 h-3.5" /> Link para clientes
            </h3>
            <p className="text-[13px] font-semibold text-zinc-500 dark:text-zinc-400 mb-3 leading-snug">
                Versão sem valores: mostra as rodas disponíveis, sem preço e sem quantidade.
                {!desktop && ' O cliente pode apontar a câmera para o QR code.'}
            </p>
            <div className={cn('mx-auto rounded-2xl bg-white p-3 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center', desktop ? 'w-40 h-40' : 'w-56 h-56')}>
                {qr
                    ? <div className="w-full h-full [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: qr }} />
                    : <QrCode className="w-10 h-10 text-zinc-300" />}
            </div>
            <p className="mt-2 text-center text-[13px] font-mono font-semibold text-zinc-500 dark:text-zinc-400 break-all">{link.replace(/^https?:\/\//, '')}</p>
            <div className="mt-3 flex gap-2">
                <button onClick={copyLink} className={cn('rounded-2xl text-sm font-bold flex items-center justify-center gap-2', desktop ? 'flex-1 h-11 bg-zinc-900 dark:bg-mkr-600 text-white hover:bg-zinc-800' : 'h-12 px-4 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200')}>
                    <Copy className="w-4 h-4" /> {desktop ? 'Copiar link' : 'Copiar'}
                </button>
                {/* No computador "Enviar" também só copia: fica um botão só */}
                {!desktop && (
                    <button onClick={shareLink} className="flex-1 h-12 rounded-2xl bg-zinc-900 dark:bg-mkr-600 text-white text-sm font-black flex items-center justify-center gap-2 shadow-lg shadow-zinc-900/25 active:scale-95 transition-transform">
                        <Share2 className="w-4 h-4" /> Enviar link
                    </button>
                )}
            </div>
        </section>
    );

    const reportSection = onDownloadCsv && !client ? (
        <section>
            <h3 className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-2">Relatório</h3>
            {onDownloadPdf && (
                <div className="mb-2 grid gap-2">
                    {canPricePdf ? (
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                onClick={() => onDownloadPdf('roda', true)}
                                className="h-12 rounded-2xl bg-zinc-900 dark:bg-mkr-600 text-white text-sm font-black flex items-center justify-center gap-2 active:scale-95 transition-transform"
                            >
                                <FileDown className="w-4 h-4" /> Rodas
                            </button>
                            <button
                                onClick={() => onDownloadPdf('roda', false)}
                                className="h-12 rounded-2xl border border-zinc-900 dark:border-mkr-600 text-zinc-900 dark:text-white text-sm font-black flex items-center justify-center gap-2 active:scale-95 transition-transform"
                            >
                                <FileDown className="w-4 h-4" /> Rodas sem preço
                            </button>
                        </div>
                    ) : (
                        <button
                            onClick={() => onDownloadPdf('roda', false)}
                            className="w-full h-12 rounded-2xl bg-zinc-900 dark:bg-mkr-600 text-white text-sm font-black flex items-center justify-center gap-2 active:scale-95 transition-transform"
                        >
                            <FileDown className="w-4 h-4" /> PDF de rodas (sem preço)
                        </button>
                    )}
                    {canPricePdf ? (
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                onClick={() => onDownloadPdf('pneu', true)}
                                className="h-12 rounded-2xl bg-zinc-900 dark:bg-mkr-600 text-white text-sm font-black flex items-center justify-center gap-2 active:scale-95 transition-transform"
                            >
                                <FileDown className="w-4 h-4" /> Pneus
                            </button>
                            <button
                                onClick={() => onDownloadPdf('pneu', false)}
                                className="h-12 rounded-2xl border border-zinc-900 dark:border-mkr-600 text-zinc-900 dark:text-white text-sm font-black flex items-center justify-center gap-2 active:scale-95 transition-transform"
                            >
                                <FileDown className="w-4 h-4" /> Pneus sem preço
                            </button>
                        </div>
                    ) : (
                        <button
                            onClick={() => onDownloadPdf('pneu', false)}
                            className="w-full h-12 rounded-2xl bg-zinc-900 dark:bg-mkr-600 text-white text-sm font-black flex items-center justify-center gap-2 active:scale-95 transition-transform"
                        >
                            <FileDown className="w-4 h-4" /> PDF de pneus (sem preço)
                        </button>
                    )}
                </div>
            )}
            <button
                onClick={onDownloadCsv}
                className="w-full h-12 rounded-2xl border border-zinc-200 dark:border-zinc-700 text-sm font-bold text-zinc-700 dark:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-600 flex items-center justify-center gap-2"
            >
                <Download className="w-4 h-4" /> Baixar CSV do estoque
            </button>
            <p className="mt-1.5 text-[12px] font-semibold text-zinc-400 leading-snug">PDFs com fotos: na aba do mesmo tipo levam o que está na lista (busca e filtros valem); na outra aba levam o estoque todo de rodas ou de pneus. O CSV sai no formato do relatório RGM568, com todo o estoque.</p>
        </section>
    ) : null;

    const themeSection = (
        <section>
            <h3 className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-2">Aparência</h3>
            <div className="flex gap-2">
                {THEMES.map(({ id, label, Icon }) => (
                    <button
                        key={id}
                        onClick={() => onTheme(id)}
                        className={cn(
                            'flex-1 h-11 rounded-xl text-[13px] font-bold border flex items-center justify-center gap-1.5 transition-colors',
                            theme === id
                                ? 'bg-zinc-800 dark:bg-zinc-200 text-white dark:text-zinc-900 border-transparent'
                                : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-600'
                        )}
                    >
                        <Icon className="w-4 h-4" /> {label}
                    </button>
                ))}
            </div>
        </section>
    );

    return (
        <AnimatePresence>
            {open && (
                <>
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="fixed inset-0 z-40 bg-zinc-950/50 backdrop-blur-sm"
                    />
                    <motion.div
                        initial={desktop ? { opacity: 0, scale: 0.96, y: 8 } : { y: '100%' }}
                        animate={desktop ? { opacity: 1, scale: 1, y: 0 } : { y: 0 }}
                        exit={desktop ? { opacity: 0, scale: 0.96, y: 8 } : { y: '100%' }}
                        transition={desktop ? { duration: 0.18, ease: 'easeOut' } : { type: 'spring', damping: 30, stiffness: 320 }}
                        className={cn(
                            'fixed z-50 flex flex-col bg-white dark:bg-zinc-900 shadow-2xl',
                            desktop
                                // Computador: janela no meio da tela, em duas colunas, sem rolar
                                ? cn('inset-0 m-auto h-fit max-h-[calc(100dvh-4rem)] rounded-[24px] border border-zinc-200/80 dark:border-zinc-800', client ? 'w-[440px]' : 'w-[min(820px,calc(100vw-4rem))]')
                                // Celular: gaveta que sobe de baixo
                                : 'inset-x-0 bottom-0 max-h-[90dvh] rounded-t-[28px]'
                        )}
                        role="dialog"
                        aria-label={client ? 'Aparência' : 'Ajustes'}
                    >
                        {!desktop && <div className="pt-2.5 flex justify-center"><span className="w-10 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-700" /></div>}
                        <div className={cn('px-5 flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800', desktop ? 'py-3.5 px-6' : 'pt-2 pb-3')}>
                            <h2 className="text-base font-black flex items-center gap-2">
                                {client ? <SunMoon className="w-5 h-5 text-mkr-600" /> : <Settings className="w-5 h-5 text-mkr-600" />}
                                {client ? 'Aparência' : 'Ajustes'}
                            </h2>
                            <button onClick={onClose} className="w-9 h-9 rounded-xl flex items-center justify-center text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Fechar">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {desktop && !client ? (
                            <div className="flex-1 overflow-y-auto grid grid-cols-[1fr_300px]">
                                <div className="p-6 space-y-7">
                                    {accountSection}
                                    {reportSection}
                                    {themeSection}
                                </div>
                                <div className="p-6 bg-zinc-50 dark:bg-zinc-950/40 border-l border-zinc-100 dark:border-zinc-800 rounded-br-[24px]">
                                    {linkSection}
                                </div>
                            </div>
                        ) : (
                            <div className={cn('flex-1 overflow-y-auto space-y-6 overscroll-contain', desktop ? 'p-6' : 'px-5 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]')}>
                                {!client && accountSection}
                                {!client && linkSection}
                                {reportSection}
                                {themeSection}
                            </div>
                        )}
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
};
