import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { History, CloudDownload, Play, RotateCcw } from 'lucide-react';

export type ResumePrompt =
  | {
      kind: 'local';
      origin: string;
      client: string;
      readingsCount: number;
      uniqueCount: number;
      startedAt: number;
      lastAt: number;
    }
  | {
      kind: 'cloud';
      readingsCount: number;
      uniqueCount: number;
      cloud: { codigo: string; quantidade: number }[];
    };

interface CountingResumeModalProps {
  prompt: ResumePrompt | null;
  onContinue: () => void;
  onRenew: () => void;
}

const formatTime = (ts: number) =>
  new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export function CountingResumeModal({ prompt, onContinue, onRenew }: CountingResumeModalProps) {
  return (
    <AnimatePresence>
      {prompt && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
        >
          <motion.div
            initial={{ y: 30, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-[28px] p-6 border border-slate-100 dark:border-slate-800 shadow-2xl"
            style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
          >
            <div className="flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-[18px] bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/25 mb-4">
                {prompt.kind === 'local' ? <History className="w-7 h-7" /> : <CloudDownload className="w-7 h-7" />}
              </div>

              {prompt.kind === 'local' ? (
                <>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white">Continuar contagem?</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Existe uma contagem de hoje em andamento neste aparelho.
                  </p>
                  <div className="w-full mt-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700/60 p-4 text-left space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500 dark:text-slate-400">Origem</span>
                      <span className="font-black text-slate-900 dark:text-white">
                        {prompt.origin}
                        {prompt.client ? ` · ${prompt.client}` : ''}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500 dark:text-slate-400">Bipes</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {prompt.readingsCount} ({prompt.uniqueCount} códigos)
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500 dark:text-slate-400">Horário</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {formatTime(prompt.startedAt)} até {formatTime(prompt.lastAt)}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white">Bipes de hoje na nuvem</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Já existem <b className="text-slate-800 dark:text-slate-200">{prompt.readingsCount} bipes</b> ({prompt.uniqueCount} códigos)
                    feitos hoje em outro aparelho. Quer juntar com esta contagem?
                  </p>
                </>
              )}
            </div>

            <div className="mt-6 space-y-2.5">
              <button
                onClick={onContinue}
                className="w-full h-14 rounded-2xl font-bold text-base bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-indigo-500/25 flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
              >
                <Play className="w-5 h-5" />
                {prompt.kind === 'local' ? 'Continuar contagem' : 'Juntar os bipes'}
              </button>
              <button
                onClick={onRenew}
                className="w-full h-12 rounded-2xl font-bold text-sm border-2 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
              >
                <RotateCcw className="w-4 h-4" />
                Começar do zero
              </button>
              <p className="text-[11px] text-center text-slate-400 dark:text-slate-500 leading-snug pt-1">
                Começar do zero apaga os bipes de hoje, inclusive os de outros aparelhos.
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
