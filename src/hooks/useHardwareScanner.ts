import { useEffect, useRef } from 'react';

/**
 * Celular/tablet (tela de toque). Neles, manter um campo focado faz o iOS mostrar
 * a barra nativa com setas ˄ ˅ quando há leitor/teclado físico (USB-C/Bluetooth).
 */
export const isTouchDevice = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 1);

const isEditable = (el: EventTarget | null) => {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
};

interface UseHardwareScannerOptions {
  /** Liga/desliga a captura (desligar quando algum modal estiver aberto). */
  enabled: boolean;
  /** Texto digitado até agora (mostrado no campo). */
  value: string;
  onChange: (value: string) => void;
  /** Chamado com o código completo quando o leitor manda Enter. */
  onScan: (code: string) => void;
}

/**
 * Recebe o leitor de código de barras físico sem precisar de campo focado.
 * O leitor funciona como teclado: as teclas chegam no documento e o Enter confirma.
 * Se a pessoa tocar no campo para digitar, o campo assume normalmente.
 */
export function useHardwareScanner({ enabled, value, onChange, onScan }: UseHardwareScannerOptions) {
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const onScanRef = useRef(onScan);
  valueRef.current = value;
  onChangeRef.current = onChange;
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Enter') {
        const code = valueRef.current.trim();
        if (!code) return;
        e.preventDefault();
        onScanRef.current(code);
        onChangeRef.current('');
        return;
      }

      if (e.key === 'Backspace') {
        if (!valueRef.current) return;
        e.preventDefault();
        const next = valueRef.current.slice(0, -1);
        valueRef.current = next;
        onChangeRef.current(next);
        return;
      }

      if (e.key.length === 1) {
        e.preventDefault();
        // Atualiza o ref na hora: o leitor digita mais rápido que o React redesenha.
        const next = valueRef.current + e.key;
        valueRef.current = next;
        onChangeRef.current(next);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled]);
}
