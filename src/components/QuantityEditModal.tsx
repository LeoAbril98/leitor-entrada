import React, { useEffect, useState } from 'react';
import { Keypad, QtyStepper, Sheet, Thumb } from './ui/parts';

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

  if (!target) return null;
  return (
    <Sheet title="Alterar quantidade" onClose={onClose}>
      <div className="mk-who">
        <Thumb descricao={target.descricao} codigo={target.codigo} />
        <div><b>{target.descricao}</b><span className="mk-cod">{target.codigo}</span></div>
      </div>
      <QtyStepper value={value} min={0} onChange={v => { setValue(v); setTouched(true); }}
        texto={value !== target.quantidade ? `antes: ${target.quantidade}` : value === 1 ? 'roda' : 'rodas'} />
      <Keypad onPress={pressDigit} onClear={() => { setValue(0); setTouched(true); }}
        onBackspace={() => { setValue(v => Math.floor(v / 10)); setTouched(true); }} />
      <button type="button" className="mk-go" onClick={save}>{value === 0 ? 'Tirar da contagem' : `Salvar ${value}`}</button>
    </Sheet>
  );
}
