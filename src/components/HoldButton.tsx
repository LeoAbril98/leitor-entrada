import React, { useEffect, useRef, useState } from 'react';
import { cn } from '../utils';

export const HOLD_MS = 1000;

interface HoldButtonProps {
  onConfirm: () => void;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}

/** Botão que só executa se for segurado até encher (toque, mouse, ou Enter/Espaço no teclado). */
export const HoldButton: React.FC<HoldButtonProps> = ({ onConfirm, disabled, className, children }) => {
  const [holding, setHolding] = useState(false);
  const [released, setReleased] = useState(false);
  const byKey = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const confirm = useRef(onConfirm);
  confirm.current = onConfirm;

  const stop = (early = true) => {
    if (timer.current === undefined) return;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    setHolding(false);
    setReleased(early);
  };
  const start = (key: boolean) => {
    if (disabled || timer.current !== undefined) return;
    byKey.current = key;
    setHolding(true);
    setReleased(false);
    timer.current = window.setTimeout(() => {
      stop(false);
      navigator.vibrate?.(40);
      confirm.current();
    }, HOLD_MS);
  };
  useEffect(() => {
    const leave = () => stop();
    window.addEventListener('blur', leave); // trocou de janela segurando: cancela
    return () => { window.removeEventListener('blur', leave); window.clearTimeout(timer.current); };
  }, []);

  const isKey = (e: React.KeyboardEvent) => e.key === 'Enter' || e.key === ' ';
  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={(e) => { if (e.button === 0 && e.isPrimary) start(false); }}
      onPointerUp={() => stop()}
      onPointerLeave={() => stop()}
      onPointerCancel={() => stop()}
      // O campo do leitor puxa o foco sozinho: com mouse ou toque, perder o foco não é soltar
      onBlur={() => { if (byKey.current) stop(); }}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (isKey(e)) { e.preventDefault(); if (!e.repeat) start(true); } }}
      onKeyUp={(e) => { if (isKey(e)) { e.preventDefault(); stop(); } }}
      className={cn(
        'relative h-14 w-full touch-none select-none overflow-hidden rounded-2xl bg-rose-600 text-base font-bold text-white [-webkit-touch-callout:none] disabled:opacity-50',
        className
      )}
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 origin-left bg-rose-900"
        style={{ transform: `scaleX(${holding ? 1 : 0})`, transition: `transform ${holding ? HOLD_MS : 150}ms linear` }}
      />
      <span className="relative flex items-center justify-center gap-2" aria-live="polite">
        {released ? 'Segure até encher' : children}
      </span>
    </button>
  );
};
