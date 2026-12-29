import React, { useState, useEffect, useRef } from 'react';
import { Pause, Play, Trash2 } from 'lucide-react';
import { ConfirmDialog, ConfirmDialogConfig } from './ConfirmDialog';
import { Sheet } from './ui/parts';

interface AudioPlayerModalProps {
    isOpen: boolean;
    onClose: () => void;
    onDelete?: () => void;
    audioUrl: string | null;
    title: string;
    readOnly?: boolean;
}

export const AudioPlayerModal: React.FC<AudioPlayerModalProps> = ({ isOpen, onClose, onDelete, audioUrl, title, readOnly }) => {
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const audioRef = useRef<HTMLAudioElement>(null);
    const [confirmar, setConfirmar] = useState<ConfirmDialogConfig | null>(null);

    useEffect(() => {
        if (!isOpen) {
            setIsPlaying(false);
            if (audioRef.current) {
                audioRef.current.pause();
                audioRef.current.currentTime = 0;
            }
        }
    }, [isOpen]);

    const togglePlay = () => {
        if (audioRef.current) {
            if (isPlaying) {
                audioRef.current.pause();
            } else {
                audioRef.current.play();
            }
            setIsPlaying(!isPlaying);
        }
    };

    const formatTime = (time: number) => {
        const mins = Math.floor(time / 60);
        const secs = Math.floor(time % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    const handleTimeUpdate = () => {
        if (audioRef.current) {
            setCurrentTime(audioRef.current.currentTime);
        }
    };

    const handleLoadedMetadata = () => {
        if (audioRef.current) {
            setDuration(audioRef.current.duration);
        }
    };

    const handleEnded = () => {
        setIsPlaying(false);
        setCurrentTime(0);
    };

    if (!isOpen) return null;
    const total = Number.isFinite(duration) ? duration : 0;
    return (
        <>
            <Sheet title="Ouvir áudio" onClose={confirmar ? undefined : onClose}>
                <p className="mk-hint">{title}</p>
                <audio
                    ref={audioRef}
                    src={audioUrl || undefined}
                    onTimeUpdate={handleTimeUpdate}
                    onLoadedMetadata={handleLoadedMetadata}
                    onEnded={handleEnded}
                />
                <div className="mk-play">
                    <button type="button" onClick={togglePlay} aria-label={isPlaying ? 'Pausar' : 'Tocar'}>{isPlaying ? <Pause size={28} /> : <Play size={28} />}</button>
                    <div>
                        <progress max={1} value={total ? Math.min(1, currentTime / total) : 0} aria-label="Andamento do áudio" />
                        <p><span>{formatTime(currentTime)}</span><span>{total ? formatTime(total) : ''}</span></p>
                    </div>
                </div>
                <div className="mk-stack">
                    <button type="button" className="mk-line" onClick={onClose}>Fechar</button>
                    {!readOnly && onDelete && (
                        <button type="button" className="mk-line mk-del" onClick={() => setConfirmar({
                            title: 'Apagar este áudio?',
                            message: 'Ele sai deste aparelho e da nuvem. Não dá para desfazer.',
                            actions: [
                                { label: 'Apagar áudio', variant: 'danger', icon: <Trash2 size={20} />, onClick: () => { onDelete(); onClose(); } },
                                { label: 'Voltar', variant: 'secondary', onClick: () => {} },
                            ],
                        })}><Trash2 size={20} />Apagar áudio</button>
                    )}
                </div>
            </Sheet>
            <ConfirmDialog config={confirmar} onClose={() => setConfirmar(null)} />
        </>
    );
};
