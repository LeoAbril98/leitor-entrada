import React, { useEffect, useRef, useState } from 'react';
import { animate, motion, useReducedMotion } from 'motion/react';

/** Número que sobe até o valor (e anima de novo quando o valor muda). */
export function CountUp({ value, format = String, duration = 0.7 }: { value: number; format?: (n: number) => string; duration?: number }) {
    const reduce = useReducedMotion();
    const [shown, setShown] = useState(reduce ? value : 0);
    const from = useRef(0);
    useEffect(() => {
        if (reduce || !Number.isFinite(value)) { setShown(value); return; }
        const c = animate(from.current, value, {
            duration, ease: 'easeOut',
            onUpdate: v => setShown(Math.round(v)),
        });
        from.current = value;
        return () => c.stop();
    }, [value, duration, reduce]);
    return <>{format(shown)}</>;
}

const CONFETTI_COLORS = ['#c62828', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899'];

/** Chuva de confete por ~2 s (comemorar carga conferida). Não bloqueia toques. */
export function Confetti({ fire }: { fire: number }) {
    const [pieces, setPieces] = useState<{ id: number; x: number; r: number; d: number; c: string; s: number }[]>([]);
    useEffect(() => {
        if (!fire) return;
        setPieces(Array.from({ length: 70 }, (_, i) => ({
            id: fire * 1000 + i,
            x: Math.random() * 100,
            r: (Math.random() - 0.5) * 720,
            d: 1.4 + Math.random() * 1.2,
            c: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
            s: 6 + Math.random() * 6,
        })));
        const t = setTimeout(() => setPieces([]), 2800);
        return () => clearTimeout(t);
    }, [fire]);
    if (!pieces.length) return null;
    return (
        <div className="fixed inset-0 z-[70] pointer-events-none overflow-hidden">
            {pieces.map(p => (
                <motion.span
                    key={p.id}
                    className="absolute top-0 rounded-[2px]"
                    style={{ left: `${p.x}%`, width: p.s, height: p.s * 0.45, background: p.c }}
                    initial={{ y: -20, rotate: 0, opacity: 1 }}
                    animate={{ y: '105vh', rotate: p.r, x: (Math.random() - 0.5) * 120, opacity: [1, 1, 0.8] }}
                    transition={{ duration: p.d, ease: [0.2, 0.6, 0.4, 1] }}
                />
            ))}
        </div>
    );
}
