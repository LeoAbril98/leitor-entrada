import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, X } from 'lucide-react';

/** Sinal de leitura: ok = achou no estoque. n muda a cada leitura (mesmo código lido de novo). */
export type ScanSignal = { ok: boolean; n: number } | null;

let counter = 0;
export const scanSignal = (ok: boolean): ScanSignal => ({ ok, n: ++counter });

/**
 * Check verde (leu certo) ou X vermelho tremendo (não encontrado) no meio da tela, por ~0,7 s.
 * Dá para perceber com o canto do olho, sem ler o aviso. Não bloqueia toques (pointer-events: none).
 */
export function ScanFeedback({ signal }: { signal: ScanSignal }) {
    const [shown, setShown] = useState<ScanSignal>(null);
    useEffect(() => {
        if (!signal) return;
        setShown(signal);
        const t = setTimeout(() => setShown(s => (s?.n === signal.n ? null : s)), signal.ok ? 650 : 900);
        return () => clearTimeout(t);
    }, [signal]);

    return (
        <div className="fixed inset-0 z-[60] pointer-events-none flex items-center justify-center">
            <AnimatePresence>
                {shown && (
                    <motion.div
                        key={shown.n}
                        initial={{ scale: 0.4, opacity: 0 }}
                        animate={shown.ok
                            ? { scale: [0.4, 1.12, 1], opacity: 1 }
                            : { scale: 1, opacity: 1, x: [0, -14, 14, -10, 10, -5, 5, 0] }}
                        exit={{ scale: 0.8, opacity: 0 }}
                        transition={shown.ok ? { duration: 0.32, ease: 'easeOut' } : { duration: 0.45, ease: 'easeInOut' }}
                        className={
                            'w-28 h-28 rounded-full flex items-center justify-center shadow-2xl ring-8 ' +
                            (shown.ok
                                ? 'bg-emerald-500 text-white ring-emerald-500/25'
                                : 'bg-rose-500 text-white ring-rose-500/25')
                        }
                    >
                        {shown.ok
                            ? <Check className="w-16 h-16" strokeWidth={3.5} />
                            : <X className="w-16 h-16" strokeWidth={3.5} />}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
