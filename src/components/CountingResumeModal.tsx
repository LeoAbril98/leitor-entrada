import React from 'react';
import { nomeOrigem } from './Header';
import { Sheet } from './ui/parts';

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
  if (!prompt) return null;
  const local = prompt.kind === 'local';
  return (
    <Sheet title={local ? 'Continuar a contagem de hoje?' : 'Bipes de hoje na nuvem'}>
      <p className="mk-hint">{local ? 'Ela ficou salva neste aparelho.' : 'Outro aparelho já bipou hoje. Quer juntar com esta contagem?'}</p>
      <div className="mk-dl">
        {prompt.kind === 'local' && <div>Origem<b>{nomeOrigem(prompt.origin)}{prompt.client ? `, ${prompt.client}` : ''}</b></div>}
        <div>Bipes<b>{prompt.readingsCount}</b></div>
        <div>Modelos<b>{prompt.uniqueCount}</b></div>
        {prompt.kind === 'local' && <div>Horário<b>{formatTime(prompt.startedAt)} até {formatTime(prompt.lastAt)}</b></div>}
      </div>
      <div className="mk-stack">
        <button type="button" className="mk-go" onClick={onContinue}>{local ? 'Continuar contagem' : 'Juntar os bipes'}</button>
        <button type="button" className="mk-line mk-del" onClick={onRenew}>Começar do zero</button>
      </div>
      <p className="mk-foot">Começar do zero apaga os bipes de hoje, inclusive os de outros aparelhos.</p>
    </Sheet>
  );
}
