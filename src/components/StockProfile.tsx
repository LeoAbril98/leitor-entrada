import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Copy, Eye, EyeOff, Loader2, LogIn, LogOut, Moon, QrCode, Share2, Sun, SunMoon, Tag, UserRound, X } from 'lucide-react';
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

/**
 * Perfil do Estoque: login (libera os preços), modo vendas/visita, aparência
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
}> = ({ open, onClose, client, theme, onTheme, session, mode, onMode }) => {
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
                        initial={{ y: '100%' }}
                        animate={{ y: 0 }}
                        exit={{ y: '100%' }}
                        transition={{ type: 'spring', damping: 30, stiffness: 320 }}
                        className="fixed z-50 inset-x-0 bottom-0 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-[520px] max-h-[90dvh] flex flex-col bg-white dark:bg-zinc-900 rounded-t-[28px] shadow-2xl"
                        role="dialog"
                        aria-label={client ? 'Aparência' : 'Perfil'}
                    >
                        <div className="pt-2.5 flex justify-center"><span className="w-10 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-700" /></div>
                        <div className="px-5 pt-2 pb-3 flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800">
                            <h2 className="text-base font-black flex items-center gap-2">
                                {client ? <SunMoon className="w-5 h-5 text-mkr-600" /> : <UserRound className="w-5 h-5 text-mkr-600" />}
                                {client ? 'Aparência' : 'Perfil'}
                            </h2>
                            <button onClick={onClose} className="w-9 h-9 rounded-xl flex items-center justify-center text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Fechar">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6 overscroll-contain pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                            {!client && (
                                <section>
                                    <h3 className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-2">{session || !LOGIN_OBRIGATORIO ? 'Conta' : 'Entrar para ver os preços'}</h3>
                                    {session ? (
                                        <div className="space-y-3">
                                            <div className="flex items-center gap-3">
                                                <span className="w-10 h-10 rounded-full bg-mkr-600 text-white flex items-center justify-center text-base font-black uppercase shrink-0">{session.user.email?.[0] ?? '?'}</span>
                                                <p className="flex-1 min-w-0 text-[15px] font-bold text-zinc-800 dark:text-zinc-100 truncate">{session.user.email}</p>
                                                <button onClick={() => { void signOut(); toast('Você saiu. Preços escondidos.'); }} className="h-10 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-[13px] font-bold text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5 shrink-0">
                                                    <LogOut className="w-4 h-4" /> Sair
                                                </button>
                                            </div>
                                            {modeButtons}
                                        </div>
                                    ) : session === null ? (
                                        <div className="space-y-4">
                                            {!LOGIN_OBRIGATORIO && modeButtons}
                                            <LoginForm />
                                        </div>
                                    ) : (
                                        <Loader2 className="w-5 h-5 animate-spin text-zinc-400" />
                                    )}
                                </section>
                            )}

                            {!client && (
                                <section>
                                    <h3 className="text-[11px] font-black uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5">
                                        <QrCode className="w-3.5 h-3.5" /> Link para clientes
                                    </h3>
                                    <p className="text-[13px] font-semibold text-zinc-500 dark:text-zinc-400 mb-3 leading-snug">
                                        Versão sem valores: mostra as rodas disponíveis, sem preço e sem quantidade.
                                        O cliente pode apontar a câmera para o QR code.
                                    </p>
                                    <div className="mx-auto w-56 h-56 rounded-2xl bg-white p-3 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center">
                                        {qr
                                            ? <div className="w-full h-full [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: qr }} />
                                            : <QrCode className="w-10 h-10 text-zinc-300" />}
                                    </div>
                                    <p className="mt-2 text-center text-[13px] font-mono font-semibold text-zinc-500 dark:text-zinc-400 break-all">{link.replace(/^https?:\/\//, '')}</p>
                                    <div className="mt-3 flex gap-2">
                                        <button onClick={copyLink} className="h-12 px-4 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-sm font-bold text-zinc-700 dark:text-zinc-200 flex items-center gap-2">
                                            <Copy className="w-4 h-4" /> Copiar
                                        </button>
                                        <button onClick={shareLink} className="flex-1 h-12 rounded-2xl bg-zinc-900 dark:bg-mkr-600 text-white text-sm font-black flex items-center justify-center gap-2 shadow-lg shadow-zinc-900/25 active:scale-95 transition-transform">
                                            <Share2 className="w-4 h-4" /> Enviar link
                                        </button>
                                    </div>
                                </section>
                            )}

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
                                                    : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400'
                                            )}
                                        >
                                            <Icon className="w-4 h-4" /> {label}
                                        </button>
                                    ))}
                                </div>
                            </section>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
};
