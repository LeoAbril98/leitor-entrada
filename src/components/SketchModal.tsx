import React, { useRef, useEffect, useState } from 'react';
import { Eraser, Save, Trash2 } from 'lucide-react';
import { cn } from '../utils';
import { ConfirmDialog, ConfirmDialogConfig } from './ConfirmDialog';
import { Sheet } from './ui/parts';

const CANETAS = [['#ef4444', 'Vermelha'], ['#1e293b', 'Preta'], ['#2563eb', 'Azul']];

interface SketchModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave?: (dataUrl: string) => void;
    onDelete?: () => void;
    initialData?: string | null;
    title: string;
    readOnly?: boolean;
}

export const SketchModal: React.FC<SketchModalProps> = ({ isOpen, onClose, onSave, onDelete, initialData, title, readOnly }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [color, setColor] = useState('#1e293b'); // Slate 800 (Preto suave)
    const lineWidth = 3;
    const [confirmar, setConfirmar] = useState<ConfirmDialogConfig | null>(null);

    // Configurações do Canvas
    useEffect(() => {
        if (isOpen && canvasRef.current) {
            const canvas = canvasRef.current;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';

                // Se houver dado inicial, carregar
                if (initialData) {
                    const img = new Image();
                    img.onload = () => ctx.drawImage(img, 0, 0);
                    img.src = initialData;
                } else {
                    // Limpar fundo
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                }
            }
        }
    }, [isOpen, initialData]);

    const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
        if (readOnly) return;
        setIsDrawing(true);
        draw(e);
    };

    const stopDrawing = () => {
        if (isDrawing) {
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext('2d');
            ctx?.beginPath();
        }
        setIsDrawing(false);
    };

    const draw = (e: React.MouseEvent | React.TouchEvent) => {
        if (!isDrawing || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const rect = canvas.getBoundingClientRect();
        let clientX, clientY;

        if ('touches' in e) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else {
            clientX = e.clientX;
            clientY = e.clientY;
        }

        // Em tela estreita o papel encolhe: sem isto o traço sai longe do dedo
        const x = (clientX - rect.left) * (canvas.width / rect.width);
        const y = (clientY - rect.top) * (canvas.height / rect.height);

        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, y);
    };

    const clearCanvas = () => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (ctx && canvas) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    };

    const handleSave = () => {
        if (canvasRef.current && onSave) {
            const dataUrl = canvasRef.current.toDataURL('image/png');
            onSave(dataUrl);
            onClose();
        }
    };

    if (!isOpen) return null;
    return (
        <>
            <Sheet title="Rascunho" onClose={confirmar ? undefined : onClose}>
                <p className="mk-hint">{title}</p>
                <div className="mk-paper">
                    <canvas
                        ref={canvasRef}
                        width={350}
                        height={350}
                        onMouseDown={startDrawing}
                        onMouseMove={draw}
                        onMouseUp={stopDrawing}
                        onMouseLeave={stopDrawing}
                        onTouchStart={startDrawing}
                        onTouchMove={draw}
                        onTouchEnd={stopDrawing}
                    />
                </div>
                {!readOnly && (
                    <>
                        <div className="mk-pens">
                            {CANETAS.map(([cor, nome]) => (
                                <button key={cor} type="button" className={cn(color === cor && 'on')} aria-pressed={color === cor} aria-label={`Caneta ${nome.toLowerCase()}`} onClick={() => setColor(cor)}><i style={{ background: cor }} /></button>
                            ))}
                            <button type="button" className="mk-line" onClick={clearCanvas}><Eraser size={20} />Limpar</button>
                        </div>
                        <div className="mk-stack">
                            {onSave && <button type="button" className="mk-go" onClick={handleSave}><Save size={21} />Salvar rascunho</button>}
                            {initialData && onDelete && (
                                <button type="button" className="mk-line mk-del" onClick={() => setConfirmar({
                                    title: 'Apagar este rascunho?',
                                    message: 'Ele sai deste aparelho e da nuvem. Não dá para desfazer.',
                                    actions: [
                                        { label: 'Apagar rascunho', variant: 'danger', icon: <Trash2 size={20} />, onClick: () => { onDelete(); onClose(); } },
                                        { label: 'Voltar', variant: 'secondary', onClick: () => {} },
                                    ],
                                })}><Trash2 size={20} />Apagar rascunho</button>
                            )}
                        </div>
                    </>
                )}
            </Sheet>
            <ConfirmDialog config={confirmar} onClose={() => setConfirmar(null)} />
        </>
    );
};
