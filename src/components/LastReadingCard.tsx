import React from 'react';
import { motion } from 'motion/react';
import { MapPin, AlertTriangle } from 'lucide-react';
import { Reading, StockItem } from '../types';
import { cn } from '../utils';
import { getWheelPhotoUrl } from '../utils/photoUtils';

interface LastReadingCardProps {
  reading: Reading;
  item?: StockItem;
  /** Quantas vezes esse código já foi bipado nesta contagem. */
  count: number;
}

// Destaque do último item bipado: foto e descrição grandes para conferir de longe.
export function LastReadingCard({ reading, item, count }: LastReadingCardProps) {
  const found = !!item;

  return (
    <motion.div
      key={reading.id}
      initial={{ y: -14, scale: 0.96, opacity: 0.4 }}
      animate={{ y: 0, scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      className={cn(
        'mb-3 sm:mb-5 flex items-center gap-3 sm:gap-4 p-3 sm:p-4 short:p-2.5 rounded-[22px] border-2 shadow-sm',
        found
          ? 'bg-white dark:bg-slate-900 border-emerald-200 dark:border-emerald-900/60'
          : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-900/60'
      )}
    >
      <div className={cn(
        'w-16 h-16 sm:w-20 sm:h-20 short:w-14 short:h-14 shrink-0 rounded-2xl overflow-hidden flex items-center justify-center',
        found ? 'bg-slate-100 dark:bg-slate-800' : 'bg-rose-100 dark:bg-rose-900/40'
      )}>
        {found ? (
          <img
            src={getWheelPhotoUrl(item.descricao, item.codigo)}
            alt=""
            className="w-full h-full object-cover"
            onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }}
          />
        ) : (
          <AlertTriangle className="w-8 h-8 text-rose-500" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className={cn(
          'text-[10px] font-black uppercase tracking-widest',
          found ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
        )}>
          {found ? 'Último lido' : 'Último lido · não encontrado no estoque'}
        </p>
        <p className="font-black text-slate-900 dark:text-white text-base sm:text-xl short:text-base leading-tight line-clamp-2">
          {found ? item.descricao : reading.codigo}
        </p>
        <div className="flex items-center gap-2 mt-0.5 text-[11px] sm:text-xs font-bold text-slate-400">
          {found && <span className="font-mono">#{item.codigo}</span>}
          {found && item.local && (
            <span className="inline-flex items-center gap-0.5 text-indigo-500">
              <MapPin className="w-3 h-3" />
              {item.local}
            </span>
          )}
        </div>
      </div>

      <div className="shrink-0 text-center pl-1">
        <span className="block text-[10px] font-black text-slate-400 uppercase">Total</span>
        {/* Placar: o número pula a cada leitura */}
        <motion.span
          key={count}
          initial={{ scale: 1.8, y: -6 }}
          animate={{ scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 520, damping: 16 }}
          className={cn('block text-3xl sm:text-4xl short:text-3xl font-black leading-none tabular-nums', found ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white')}
        >
          {count}
        </motion.span>
      </div>
    </motion.div>
  );
}
