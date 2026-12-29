import React from 'react';
import { AlertTriangle, ArrowLeft, Download, FileImage, FileSpreadsheet, Loader2, Share2 } from 'lucide-react';
import { downloadExportFile } from '../utils/downloadExportFile';
import { Sheet } from './ui/parts';

const isIOS = () =>
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** No iOS, abre a folha de compartilhar com os arquivos. Retorna true se tratou (inclusive cancelado). */
async function shareFilesOnIOS(list: ExportFile[]): Promise<boolean> {
    if (!isIOS() || typeof navigator.share !== 'function') return false;
    const asFiles = list.map(f => (f.blob instanceof File ? f.blob : new File([f.blob], f.name, { type: f.blob.type })));
    if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: asFiles })) return false;
    try {
        await navigator.share({ files: asFiles });
    } catch (error) {
        if (!(error instanceof Error && error.name === 'AbortError')) return false;
    }
    return true;
}

export type ExportStatus = 'idle' | 'generating' | 'ready' | 'error';

export type ExportFile = { blob: Blob | File; name: string; type: 'excel' | 'csv' | 'image' };

interface ExportModalProps {
    isOpen: boolean;
    status: ExportStatus;
    onClose: () => void;
    onShareImage: () => void;
    onShareCsv: () => void;
    files: ExportFile[];
    hasFiles: boolean;
    /** Origem e totais mostrados antes de enviar */
    resumo: [string, React.ReactNode][];
}
const FileItem: React.FC<{ file: ExportFile; onDownload: () => void }> = ({ file, onDownload }) => {
    const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);

    React.useEffect(() => {
        if (file.type === 'image') {
            const url = URL.createObjectURL(file.blob);
            setPreviewUrl(url);
            return () => URL.revokeObjectURL(url);
        }
    }, [file]);

    const getFriendlyName = (name: string, type: string) => {
        if (type === 'excel') return 'Planilha de Contagem';
        if (type === 'csv') return 'Contagem CSV (abre no Excel)';
        if (name.includes('_parte')) {
            const part = name.match(/_parte(\d+)/)?.[1];
            return `Imagem da Contagem (Parte ${part})`;
        }
        return 'Imagem da Contagem';
    };

    return (
        <li>
            <span className="mk-th" style={{ display: 'grid', placeItems: 'center', color: '#15161a' }}>
                {file.type !== 'image' ? <FileSpreadsheet size={26} /> : previewUrl ? <img src={previewUrl} alt="" /> : <FileImage size={26} />}
            </span>
            <div className="mk-rd">
                <b>{getFriendlyName(file.name, file.type)}</b>
                <p>{file.type === 'excel' ? 'Excel (.xlsx)' : file.type === 'csv' ? 'CSV (.csv)' : `PNG, ${(file.blob.size / 1024).toFixed(0)} KB`}</p>
            </div>
            <button type="button" className="mk-ic" onClick={onDownload} aria-label={`Baixar ${getFriendlyName(file.name, file.type)}`}><Download size={21} /></button>
        </li>
    );
};

export const ExportModal: React.FC<ExportModalProps> = ({
    isOpen,
    status,
    onClose,
    onShareImage,
    onShareCsv,
    files,
    hasFiles,
    resumo
}) => {
    const [view, setView] = React.useState<'options' | 'downloadList'>('options');
    const [isDownloadingAll, setIsDownloadingAll] = React.useState(false);

    React.useEffect(() => {
        if (!isOpen) {
            setView('options');
            setIsDownloadingAll(false);
        }
    }, [isOpen]);

    const handleDownload = async (file: ExportFile) => {
        // iPhone/iPad: "baixar" um arquivo pelo link abre uma tela branca no app instalado.
        // Usa a folha de compartilhar do iOS (Salvar Imagem / Salvar em Arquivos).
        if (await shareFilesOnIOS([file])) return;
        downloadExportFile(file.blob, file.name);
    };

    const handleDownloadAll = async () => {
        if (isDownloadingAll) return;
        if (await shareFilesOnIOS(files)) return;
        setIsDownloadingAll(true);
        for (let i = 0; i < files.length; i++) {
            downloadExportFile(files[i].blob, files[i].name);
            await new Promise(resolve => setTimeout(resolve, 600)); // wait 600ms between downloads to avoid browser blocking
        }
        setIsDownloadingAll(false);
    };

    if (!isOpen) return null;
    const gerando = status === 'generating' || status === 'idle';
    return (
        <Sheet title={view === 'downloadList' ? 'Arquivos da contagem' : 'Fechar contagem'} onClose={gerando ? undefined : onClose}>
            {view === 'options' && (
                <div className="mk-dl">{resumo.map(([nome, valor]) => <div key={nome}>{nome}<b>{valor}</b></div>)}</div>
            )}

            {gerando && (
                <div className="mk-note" role="status">
                    <Loader2 size={26} className="mk-spin" /><div>Gerando os arquivos<small>Pode levar alguns segundos</small></div>
                </div>
            )}

            {status === 'error' && (
                <div className="mk-alert" role="alert">
                    <AlertTriangle size={28} /><div><b>Não deu para gerar os arquivos</b><small>Feche e toque em Exportar de novo.</small></div>
                </div>
            )}

            {status === 'ready' && hasFiles && view === 'options' && (
                <>
                    <div className="mk-stack">
                        <button type="button" className="mk-go" onClick={onShareImage}><Share2 size={21} />Enviar imagens</button>
                        <button type="button" className="mk-line" onClick={onShareCsv}><FileSpreadsheet size={20} />Enviar CSV</button>
                        <button type="button" className="mk-line" onClick={() => setView('downloadList')}><Download size={20} />Baixar arquivos</button>
                    </div>
                    <p className="mk-foot">O CSV abre no Excel. Se o aparelho não puder compartilhar, ele é baixado. O Excel completo está em "Baixar arquivos".</p>
                </>
            )}

            {status === 'ready' && hasFiles && view === 'downloadList' && (
                <>
                    <ul className="mk-li mk-files">
                        {files.map((file, idx) => <FileItem key={idx} file={file} onDownload={() => handleDownload(file)} />)}
                    </ul>
                    <div className="mk-stack">
                        <button type="button" className="mk-go" onClick={handleDownloadAll} disabled={isDownloadingAll}>
                            {isDownloadingAll ? <Loader2 size={21} className="mk-spin" /> : <Download size={21} />}{isDownloadingAll ? 'Baixando' : 'Baixar todos'}
                        </button>
                        <button type="button" className="mk-line" onClick={() => setView('options')}><ArrowLeft size={20} />Voltar</button>
                    </div>
                </>
            )}
        </Sheet>
    );
};
