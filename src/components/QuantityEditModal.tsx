import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { NumericKeypad } from './NumericKeypad';
import { getWheelPhotoUrl } from '../utils/photoUtils';

export type QuantityEditTarget = {
  codigo: string;
  descricao: string;
  quantidade: number;
};

interface QuantityEditModalProps {
  target: QuantityEditTarget | null;
  onClose: () => void;
  onSave: (codigo: string, quantidade: number) => void;
}

// Editar a quantidade de um item com teclado numérico (substitui o prompt do navegador).
export function QuantityEditModal({ target, onClose, onSave }: QuantityEditModalProps) {
  const [value, setValue] = useState(0);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (target) {
      setValue(target.quantidade);
      setTouched(false);
    }
  }, [target]);

  // Primeiro dígito substitui o valor atual; os seguintes vão compondo o número.
  const pressDigit = (digit: string) => {
    setValue(prev => {
      const base = touched ? String(prev === 0 ? '' : prev) : '';
      return Math.min(Number(base + digit), 9999);
    });
    setTouched(true);
  };

  const save = () => {
    if (!target) return;
    onSave(target.codigo, value);
    onClose();
  };

  return (
    <AnimatePresence>
      {target && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-sm"
        >
          <motion.div
            initial={{ y: 30, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-[28px] p-5 short:p-4 border border-slate-100 dark:border-slate-800 shadow-2xl max-h-[calc(100dvh-1.5rem)] overflow-y-auto"
            style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
          >
            <div className="flex items-center gap-3">
              <img
                src={getWheelPhotoUrl(target.descricao, target.codigo)}
                alt=""
                className="w-12 h-12 rounded-xl object-cover bg-slate-100 dark:bg-slate-800 shrink-0"
                onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">Alterar quantidade</p>
                <p className="font-black text-slate-900 dark:text-white text-sm leading-tight truncate">{target.descricao}</p>
                <p className="text-[11px] font-mono font-bold text-slate-400">#{target.codigo}</p>
              </div>
              <button onClick={onClose} className="w-10 h-10 shrink-0 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-4 my-4 short:my-3">
              <button
                onClick={() => { setValue(v => Math.max(0, v - 1)); setTouched(true); }}
                className="w-14 h-14 rounded-2xl border-2 border-slate-200 dark:border-slate-700 text-slate-500 flex items-center justify-center active:scale-90 transition-transform"
              >
                <Minus className="w-6 h-6" />
              </button>
              <div className="w-28 h-20 short:h-16 rounded-3xl bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center">
                <span className="text-5xl short:text-4xl font-black text-slate-900 dark:text-white tracking-tighter">{value}</span>
                {value !== target.quantidade && (
                  <span className="text-[10px] font-bold text-slate-400">antes: {target.quantidade}</span>
                )}
              </div>
              <button
                onClick={() => { setValue(v => Math.min(9999, v + 1)); setTouched(true); }}
                className="w-14 h-14 rounded-2xl border-2 border-slate-200 dark:border-slate-700 text-slate-500 flex items-center justify-center active:scale-90 transition-transform"
              >
                <Plus className="w-6 h-6" />
              </button>
            </div>

            <NumericKeypad
              onPress={pressDigit}
              onClear={() => { setValue(0); setTouched(true); }}
              onBackspace={() => { setValue(v => Math.floor(v / 10)); setTouched(true); }}
              className="[&>button]:h-12 short:[&>button]:h-11"
            />

            <button
              onClick={save}
              className="mt-4 short:mt-3 w-full h-14 short:h-12 rounded-2xl font-bold text-base bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-indigo-500/25 flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
            >
              <Check className="w-5 h-5" />
              {value === 0 ? 'Remover item' : `Salvar ${value}`}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
