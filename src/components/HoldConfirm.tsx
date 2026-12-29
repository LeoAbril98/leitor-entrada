import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { ConfirmDialog, type ConfirmDialogConfig } from './ConfirmDialog';

interface HoldConfirmOptions {
  title: string;
  /** O que será perdido, em palavras simples */
  message: React.ReactNode;
  /** Texto do botão: "Segure para zerar" */
  action: string;
  icon?: React.ReactNode;
}

type Request = HoldConfirmOptions & { resolve: (ok: boolean) => void };
let show: ((request: Request) => void) | null = null;

/**
 * Confirmação das ações que apagam trabalho: troca o window.confirm por um aviso do app
 * em que é preciso segurar o botão. Uso: if (!await confirmHold({...})) return;
 */
export function confirmHold(options: HoldConfirmOptions): Promise<boolean> {
  return new Promise(resolve => {
    if (show) show({ ...options, resolve });
    else resolve(false); // sem a tela de aviso, nunca apaga
  });
}

/** Fica uma vez só, no App. */
export function HoldConfirmHost() {
  const [request, setRequest] = useState<Request | null>(null);

  useEffect(() => {
    show = next => setRequest(current => { current?.resolve(false); return next; });
    return () => { show = null; };
  }, []);

  useEffect(() => {
    if (!request) return;
    const cancel = () => { request.resolve(false); setRequest(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') cancel(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('popstate', cancel); // voltar do celular fecha sem apagar
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('popstate', cancel);
    };
  }, [request]);

  const config: ConfirmDialogConfig | null = request && {
    title: request.title,
    message: request.message,
    icon: request.icon ?? <Trash2 className="w-7 h-7" />,
    tone: 'red',
    actions: [
      { label: request.action, hold: true, onClick: () => request.resolve(true) },
      { label: 'Cancelar', variant: 'secondary', autoFocus: true, onClick: () => {} },
    ],
  };
  return (
    <ConfirmDialog
      config={config}
      className="z-[9000]"
      onClose={() => { request?.resolve(false); setRequest(null); }}
    />
  );
}
