import React from 'react';
import { cn } from '../utils';
import { Sheet } from './ui/parts';

export type ConfirmAction = {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'danger' | 'secondary';
  icon?: React.ReactNode;
};

export type ConfirmDialogConfig = {
  title: string;
  message?: React.ReactNode;
  actions: ConfirmAction[];
};

// Janela no visual do app, para substituir o confirm() do navegador.
export function ConfirmDialog({ config, onClose }: { config: ConfirmDialogConfig | null; onClose: () => void }) {
  if (!config) return null;
  return (
    <Sheet title={config.title} onClose={onClose}>
      {config.message && <p className="mk-hint">{config.message}</p>}
      <div className="mk-stack">
        {config.actions.map(action => (
          <button key={action.label} type="button" onClick={() => { onClose(); action.onClick(); }}
            className={cn('mk-line', action.variant === 'primary' && 'mk-sel', action.variant === 'danger' && 'mk-del')}>
            {action.icon}{action.label}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
