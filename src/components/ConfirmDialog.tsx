import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../utils';
import { HoldButton } from './HoldButton';

export type ConfirmAction = {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'danger' | 'secondary';
  icon?: React.ReactNode;
  /** Só executa se segurar o botão */
  hold?: boolean;
  autoFocus?: boolean;
};

export type ConfirmDialogConfig = {
  title: string;
  message?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: 'blue' | 'red' | 'amber';
  actions: ConfirmAction[];
};

interface ConfirmDialogProps {
  config: ConfirmDialogConfig | null;
  onClose: () => void;
  className?: string;
}

const TONES = {
  blue: 'from-blue-500 to-indigo-600 shadow-blue-500/25',
  red: 'from-rose-500 to-red-600 shadow-rose-500/25',
  amber: 'from-amber-500 to-orange-600 shadow-orange-500/25',
};

const VARIANTS = {
  primary: 'h-14 text-base bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-indigo-500/25',
  danger: 'h-12 text-sm bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border-2 border-rose-200 dark:border-rose-900/60',
  secondary: 'h-12 text-sm border-2 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200',
};

// Popup no visual do app, para substituir o confirm() do navegador.
export function ConfirmDialog({ config, onClose, className }: ConfirmDialogProps) {
  return (
    <AnimatePresence>
      {config && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className={cn('fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm', className)}
        >
          <motion.div
            initial={{ y: 30, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            role="alertdialog"
            aria-modal="true"
            aria-label={config.title}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-[28px] p-6 border border-slate-100 dark:border-slate-800 shadow-2xl"
            style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
          >
            <div className="flex flex-col items-center text-center">
              {config.icon && (
                <div className={cn(
                  'w-14 h-14 rounded-[18px] bg-gradient-to-br flex items-center justify-center text-white shadow-lg mb-4',
                  TONES[config.tone ?? 'blue']
                )}>
                  {config.icon}
                </div>
              )}
              <h2 className="text-xl font-black text-slate-900 dark:text-white">{config.title}</h2>
              {config.message && (
                <div className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">{config.message}</div>
              )}
            </div>

            <div className="mt-6 space-y-2.5">
              {config.actions.map((action) => action.hold ? (
                <HoldButton key={action.label} onConfirm={() => { action.onClick(); onClose(); }}>
                  {action.icon}
                  {action.label}
                </HoldButton>
              ) : (
                <button
                  key={action.label}
                  autoFocus={action.autoFocus}
                  onClick={() => {
                    onClose();
                    action.onClick();
                  }}
                  className={cn(
                    'w-full rounded-2xl font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform',
                    VARIANTS[action.variant ?? 'secondary']
                  )}
                >
                  {action.icon}
                  {action.label}
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
