import React from 'react';
import { AlertTriangle, MapPin } from 'lucide-react';
import { Reading, StockItem } from '../types';
import { Stripes, Thumb } from './ui/parts';

interface LastReadingCardProps {
  reading: Reading;
  item?: StockItem;
  /** Quantas vezes esse código já foi bipado nesta contagem. */
  count: number;
  onLinkCode: (codigo: string) => void;
}

// Destaque do último item bipado: foto e descrição grandes para conferir de longe.
export function LastReadingCard({ reading, item, count, onLinkCode }: LastReadingCardProps) {
  if (!item) return (
    <div className="mk-alert" role="status">
      <AlertTriangle size={28} />
      <div><b>Código não encontrado</b><small>{reading.codigo}{count > 1 ? `, ${count} vezes` : ''}</small></div>
      <button type="button" onClick={() => onLinkCode(reading.codigo)}>Vincular</button>
    </div>
  );
  return (
    <div key={reading.id} className="mk-last mk-red" role="status">
      <Stripes />
      <Thumb descricao={item.descricao} codigo={item.codigo} />
      <div>
        <small>Último lido</small>
        <h2>{item.descricao}</h2>
        <span className="mk-cod">{item.codigo}</span>
        {item.local && <p><MapPin size={18} />{item.local}</p>}
      </div>
      <div className="mk-n"><strong>{count}</strong><small>desta roda</small></div>
    </div>
  );
}
