import React, { useState, useRef, useEffect } from 'react';
import { Mic, RotateCcw, Save, Square } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { cn } from '../utils';
import { Sheet } from './ui/parts';

interface AudioRecorderModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (blob: Blob) => void;
    title: string;
}

export const AudioRecorderModal: React.FC<AudioRecorderModalProps> = ({ isOpen, onClose, onSave, title }) => {
    const [isRecording, setIsRecording] = useState(false);
    const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
    const [audioUrl, setAudioUrl] = useState<string | null>(null);
    const [duration, setDuration] = useState(0);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const timerRef = useRef<NodeJS.Timeout | null>(null);
    const chunksRef = useRef<Blob[]>([]);

    useEffect(() => {
        if (!isOpen) {
            stopRecording();
            setAudioBlob(null);
            setAudioUrl(null);
            setDuration(0);
        }
    }, [isOpen]);

    const startRecording = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mediaRecorder = new MediaRecorder(stream);
            mediaRecorderRef.current = mediaRecorder;
            chunksRef.current = [];

            mediaRecorder.ondataavailable = (e) => {
                if (e.data.size > 0) chunksRef.current.push(e.data);
            };

            mediaRecorder.onstop = () => {
                const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
                setAudioBlob(blob);
                setAudioUrl(URL.createObjectURL(blob));
                stream.getTracks().forEach(track => track.stop());
            };

            mediaRecorder.start();
            setIsRecording(true);
            setDuration(0);
            timerRef.current = setInterval(() => {
                setDuration(prev => prev + 1);
            }, 1000);
        } catch (err) {
            console.error("Erro ao acessar microfone:", err);
            toast.error("Permissão de microfone negada ou não disponível.");
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current && isRecording) {
            mediaRecorderRef.current.stop();
            setIsRecording(false);
            if (timerRef.current) clearInterval(timerRef.current);
        }
    };

    const formatDuration = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    const handleSave = () => {
        if (audioBlob) {
            onSave(audioBlob);
            onClose();
        }
    };

    if (!isOpen) return null;
    return (
        <Sheet title="Gravar áudio" onClose={onClose}>
            <p className="mk-hint">{title}</p>
            <div className={cn('mk-rec', isRecording && 'on')} role="status">
                <strong>{formatDuration(duration)}</strong>
                <span>{isRecording ? 'Gravando' : audioBlob ? 'Pronto para salvar' : 'Toque para começar'}</span>
            </div>
            {!audioBlob ? (
                isRecording
                    ? <button type="button" className="mk-line mk-sel" onClick={stopRecording}><Square size={20} />Parar gravação</button>
                    : <button type="button" className="mk-go" onClick={startRecording}><Mic size={21} />Começar a gravar</button>
            ) : (
                <div className="mk-stack">
                    <audio src={audioUrl!} controls style={{ width: '100%' }} />
                    <button type="button" className="mk-go" onClick={handleSave}><Save size={21} />Salvar áudio</button>
                    <button type="button" className="mk-line" onClick={() => { setAudioBlob(null); setAudioUrl(null); setDuration(0); }}><RotateCcw size={20} />Gravar de novo</button>
                </div>
            )}
        </Sheet>
    );
};
