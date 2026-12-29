import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { Check, ChevronLeft, ChevronRight, ImageOff, Images, Loader2, Play, Plus, Star, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import {
    deleteExtraPhoto,
    deletePhotoOverride,
    deletePhotoOverrideMany,
    getExtraPhotos,
    getPhotoOverrides,
    saveExtraPhoto,
    setExtraPhotoOrder,
    savePhotoOverrideMany,
    uploadPhotoToStorage,
    uploadVideoToStorage,
} from '../lib/supabase';
import {
    getActiveOverrides,
    getExtraPhotosOf,
    getModelAndFinish,
    getPhotoVersion,
    getWheelPhotoDetails,
    isVideoUrl,
    mediaLabels,
    PHOTO_SLOTS,
    photoMap,
    setExtraPhotos,
    setPhotoOverrides,
    slotLabel,
    subscribePhotos,
} from '../utils/photoUtils';
import { finishFromCode } from '../utils/finishes';
import { cn } from '../utils';
import { ConfirmDialog, ConfirmDialogConfig } from './ConfirmDialog';
import { Sheet } from './ui/parts';
import './ui/telas.css';

export interface PhotoItem { codigo: string; descricao: string }

/** Limite de tamanho do vídeo (o Supabase recusa arquivos grandes) */
const MAX_VIDEO_MB = 50;

/** Miniatura de foto ou de vídeo (o vídeo mostra o primeiro quadro com um ▶ por cima) */
const Media: React.FC<{ url: string; className?: string }> = ({ url, className }) => isVideoUrl(url) ? (
    <span className="relative w-full h-full block bg-black">
        <video src={`${url}#t=0.1`} muted playsInline preload="metadata" className={cn('w-full h-full object-cover', className)} />
        <span className="absolute inset-0 flex items-center justify-center">
            <span className="w-7 h-7 rounded-full bg-black/60 flex items-center justify-center"><Play className="w-3.5 h-3.5 text-white fill-white" /></span>
        </span>
    </span>
) : (
    <img src={url} alt="" loading="lazy" className={cn('w-full h-full object-contain', className)} onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />
);

/** Envia uma foto (compactada) ou um vídeo (como está). Devolve a URL ou lança o motivo. */
async function uploadMedia(file: File): Promise<string> {
    const video = file.type.startsWith('video/') || isVideoUrl(file.name);
    if (video && file.size > MAX_VIDEO_MB * 1024 * 1024) {
        throw new Error(`O vídeo ${file.name} tem ${Math.round(file.size / 1048576)} MB. O máximo é ${MAX_VIDEO_MB} MB: grave mais curto ou em resolução menor (1080p).`);
    }
    const url = video ? await uploadVideoToStorage(file) : await uploadPhotoToStorage(await compress(file), file.name);
    if (!url) throw new Error(`Falha ao enviar ${file.name}.`);
    return url;
}

const infoOf = (i: PhotoItem) => {
    const { modelCode, finishAbbr } = getModelAndFinish(i.descricao);
    return { ...i, model: modelCode, finish: finishFromCode(i.codigo, modelCode) || finishAbbr };
};

/** Reduz a foto (lado maior 1200px) antes de enviar */
const compress = (file: File, max = 1200, quality = 0.8): Promise<Blob> => new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) { reject(new Error('canvas')); return; }
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob(b => b ? resolve(b) : reject(new Error('blob')), 'image/jpeg', quality);
    };
    img.onerror = reject;
    img.src = url;
});

/** URL da foto que a roda tem hoje no espaço (principal = a que aparece em todo lugar) */
const currentUrl = (item: PhotoItem, tipo: string) => {
    if (tipo === 'principal') {
        const d = getWheelPhotoDetails(item.descricao, item.codigo);
        return d.isPlaceholder ? '' : d.url;
    }
    return getExtraPhotosOf(item.codigo).find(p => p.tipo === tipo)?.url || '';
};

/**
 * Fotos de uma roda: principal, etiqueta, foto real, na caixa e outras.
 * Cada foto é gravada por código, nas rodas que você marcar (nada de "grupo" automático).
 */
export const WheelPhotosModal: React.FC<{
    target: PhotoItem;
    /** Rodas do cadastro: as do mesmo modelo aparecem para marcar */
    items: PhotoItem[];
    onClose: () => void;
    onSaved?: () => void;
}> = ({ target, items, onClose, onSaved }) => {
    useSyncExternalStore(subscribePhotos, getPhotoVersion); // redesenha quando as fotos recarregam
    const me = useMemo(() => infoOf(target), [target]);

    const siblings = useMemo(() => {
        const seen = new Set<string>();
        const list = [target, ...items]
            .filter(i => i.codigo && i.descricao && !seen.has(i.codigo) && seen.add(i.codigo))
            .map(infoOf)
            .filter(i => i.model === me.model);
        const rest = list.filter(i => i.codigo !== me.codigo)
            .sort((a, b) => Number(b.finish === me.finish) - Number(a.finish === me.finish) || a.descricao.localeCompare(b.descricao));
        return [list.find(i => i.codigo === me.codigo) || me, ...rest];
    }, [target, items, me]);

    const [slot, setSlot] = useState('principal');
    const [newSlots, setNewSlots] = useState<string[]>([]);
    const [pending, setPending] = useState<string | null>(null);
    const [marked, setMarked] = useState<Set<string>>(() => new Set([target.codigo]));
    const [uploaded, setUploaded] = useState<string[]>([]);
    const [uploading, setUploading] = useState(false);
    const [busy, setBusy] = useState(false);

    const otherSlots = [...new Set([
        ...getExtraPhotosOf(me.codigo).map(p => p.tipo).filter(t => !PHOTO_SLOTS.some(s => s.tipo === t)),
        ...newSlots,
    ])];
    const otherLabels = mediaLabels(otherSlots.map(tipo => ({ tipo, url: (tipo === slot && pending) || currentUrl(me, tipo) })));
    const slots = [...PHOTO_SLOTS, ...otherSlots.map((tipo, i) => ({ tipo, label: currentUrl(me, tipo) || (tipo === slot && pending) ? otherLabels[i] : 'Nova' }))];
    const labelOf = (tipo: string) => slots.find(s => s.tipo === tipo)?.label || slotLabel(tipo);

    // Fotos para escolher: as enviadas agora, as já usadas nas rodas do modelo e as do catálogo
    const options = useMemo(() => {
        const { itemOverrides, photoOverrides } = getActiveOverrides();
        const used = siblings.flatMap(s => [itemOverrides[s.codigo], ...getExtraPhotosOf(s.codigo).map(p => p.url)]);
        const catalog = Object.values((photoMap as Record<string, Record<string, string>>)[me.model] || {});
        return [...new Set([...uploaded, ...used, ...Object.values(photoOverrides[me.model] || {}), ...catalog].filter(Boolean))];
    }, [siblings, uploaded, me.model, getPhotoVersion()]); // eslint-disable-line react-hooks/exhaustive-deps

    const legacyGroup = getActiveOverrides().photoOverrides[me.model]?.[me.finish];
    const markedItems = siblings.filter(s => marked.has(s.codigo));
    const sameFinish = siblings.filter(s => s.finish === me.finish);

    const reload = async () => {
        const [ov, ex] = await Promise.all([getPhotoOverrides(), getExtraPhotos()]);
        setPhotoOverrides(ov);
        setExtraPhotos(ex);
        onSaved?.();
    };

    const toggle = (codigo: string) => setMarked(cur => {
        const next = new Set(cur);
        if (next.has(codigo)) next.delete(codigo); else next.add(codigo);
        return next;
    });

    const pickSlot = (tipo: string) => { setSlot(tipo); setPending(null); };

    const addOther = () => {
        const tipo = `outra-${Date.now()}`;
        setNewSlots(cur => [...cur, tipo]);
        pickSlot(tipo);
    };

    const onUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const input = e.currentTarget;
        const file = input.files?.[0];
        if (!file) return;
        if (slot === 'principal' && file.type.startsWith('video/')) {
            toast.error('A principal tem que ser foto. Para vídeo, use "Mais" ou "Enviar várias".');
            input.value = '';
            return;
        }
        setUploading(true);
        const t = toast.loading(file.type.startsWith('video/') ? 'Enviando vídeo...' : 'Enviando foto...');
        try {
            const url = await uploadMedia(file);
            setUploaded(cur => [url, ...cur]);
            setPending(url);
            toast.success('Enviado. Confira as rodas marcadas e salve.', { id: t });
        } catch (err) {
            toast.error((err as Error).message || 'Falha ao enviar.', { id: t, duration: 7000 });
        } finally {
            setUploading(false);
            input.value = '';
        }
    };

    /** Várias fotos e vídeos de uma vez: cada um vira um espaço novo, já salvo nas rodas marcadas */
    const onUploadMany = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const input = e.currentTarget;
        const files = [...(input.files || [])];
        input.value = '';
        if (!files.length) return;
        const codes = markedItems.map(m => m.codigo);
        if (!codes.length) { toast.error('Marque pelo menos uma roda em "Vale para".'); return; }
        setUploading(true);
        const t = toast.loading(`Enviando 1 de ${files.length}...`);
        let ok = 0;
        const errors: string[] = [];
        const start = Date.now();
        for (const [i, file] of files.entries()) {
            toast.loading(`Enviando ${i + 1} de ${files.length}...`, { id: t });
            try {
                const url = await uploadMedia(file);
                if (await saveExtraPhoto(codes, `outra-${start}-${String(i).padStart(2, '0')}`, url, 10 + otherSlots.length + i)) ok++;
                else errors.push(`Não salvou ${file.name}: o Supabase recusou. Rode de novo o rodas_fotos.sql (versão nova).`);
            } catch (err) {
                errors.push((err as Error).message);
            }
        }
        await reload();
        setUploading(false);
        if (ok) toast.success(`${ok} arquivo${ok > 1 ? 's' : ''} salvo${ok > 1 ? 's' : ''} em ${codes.length} roda${codes.length > 1 ? 's' : ''}.`, { id: t });
        else toast.dismiss(t);
        errors.forEach(msg => toast.error(msg, { duration: 8000 }));
    };

    const save = async () => {
        if (!pending || !markedItems.length) return;
        setBusy(true);
        const ordem = slots.findIndex(s => s.tipo === slot);
        const ok = slot === 'principal'
            ? await savePhotoOverrideMany(markedItems, pending)
            : await saveExtraPhoto(markedItems.map(m => m.codigo), slot, pending, ordem);
        if (ok) {
            await reload();
            setPending(null);
            setNewSlots(cur => cur.filter(t => t !== slot));
            toast.success(`${labelOf(slot)} salva em ${markedItems.length} roda${markedItems.length > 1 ? 's' : ''}.`);
        } else {
            toast.error(slot === 'principal' ? 'Erro ao salvar a foto.' : 'O Supabase recusou a gravação. Rode de novo o rodas_fotos.sql (versão nova).', { duration: 8000 });
        }
        setBusy(false);
    };

    const remove = async () => {
        const codes = markedItems.map(m => m.codigo);
        if (!codes.length) return;
        setBusy(true);
        const ok = slot === 'principal' ? await deletePhotoOverrideMany(codes) : await deleteExtraPhoto(codes, slot);
        if (ok) { await reload(); toast.success('Removido.'); } else toast.error('Erro ao remover.');
        setBusy(false);
    };

    const removeLegacy = async () => {
        setBusy(true);
        if (await deletePhotoOverride({ model: me.model, finish: me.finish })) { await reload(); toast.success('Foto de grupo removida.'); }
        else toast.error('Erro ao remover.');
        setBusy(false);
    };

    // Organizar: as fotos/vídeos extras já salvos desta roda, na ordem em que aparecem
    const savedExtras = getExtraPhotosOf(me.codigo).filter(p => !PHOTO_SLOTS.some(s => s.tipo === p.tipo));
    const posInExtras = savedExtras.findIndex(p => p.tipo === slot);
    const slotUrl = currentUrl(me, slot);

    const move = async (dir: -1 | 1) => {
        const j = posInExtras + dir;
        if (posInExtras < 0 || j < 0 || j >= savedExtras.length) return;
        const order = savedExtras.map(p => p.tipo);
        [order[posInExtras], order[j]] = [order[j], order[posInExtras]];
        setBusy(true);
        // Vale para esta roda e para as marcadas que têm as mesmas fotos
        const codes = [...new Set([me.codigo, ...markedItems.map(m => m.codigo)])];
        const ok = await setExtraPhotoOrder(codes, order.map((tipo, i) => ({ tipo, ordem: 10 + i })));
        if (ok) await reload(); else toast.error('Erro ao mudar a ordem.');
        setBusy(false);
    };

    const makeMain = async () => {
        if (!slotUrl || isVideoUrl(slotUrl) || !markedItems.length) return;
        setBusy(true);
        if (await savePhotoOverrideMany(markedItems, slotUrl)) {
            await reload();
            toast.success(`Virou a principal em ${markedItems.length} roda${markedItems.length > 1 ? 's' : ''}.`);
        } else toast.error('Erro ao salvar a principal.');
        setBusy(false);
    };

    const slotHasPhotoMarked = markedItems.some(m => currentUrl(m, slot));
    const n = markedItems.length;
    const rodas = (q: number) => `${q} ${q === 1 ? 'roda' : 'rodas'}`;
    const [confirmar, setConfirmar] = useState<ConfirmDialogConfig | null>(null);
    const perguntar = (title: string, message: string, label: string, acao: () => void) =>
        setConfirmar({ title, message, actions: [{ label, variant: 'danger', onClick: acao }, { label: 'Voltar', onClick: () => {} }] });
    const aceita = slot === 'principal' ? 'image/*' : 'image/*,video/*';

    return (
        <Sheet title="Fotos da roda" className="mk-tall mk-ftw" onClose={onClose}>
            <p className="mk-hint">{me.descricao}<span className="mk-cod">{me.codigo}</span></p>
            <div className="mk-ftg">
                <div>
                    {/* 1. Os espaços de foto desta roda */}
                    <h3>Fotos e vídeos desta roda</h3>
                    <div className="mk-esp">
                        {slots.map(s => {
                            const url = s.tipo === slot && pending ? pending : currentUrl(me, s.tipo);
                            return (
                                <button key={s.tipo} type="button" aria-pressed={slot === s.tipo} onClick={() => pickSlot(s.tipo)}>
                                    <span className={cn(!url && 'mk-oco')}>{url ? <Media url={url} /> : <Plus size={22} />}</span>{s.label}
                                </button>
                            );
                        })}
                        <button type="button" onClick={addOther}><span className="mk-oco"><Plus size={22} /></span>Mais</button>
                    </div>
                    {posInExtras >= 0 && !pending && (
                        <div className="mk-mcs">
                            <button type="button" disabled={busy || posInExtras === 0} onClick={() => move(-1)}><ChevronLeft size={18} />Antes</button>
                            <button type="button" disabled={busy || posInExtras === savedExtras.length - 1} onClick={() => move(1)}>Depois<ChevronRight size={18} /></button>
                            {slotUrl && !isVideoUrl(slotUrl) && <button type="button" disabled={busy} onClick={makeMain}><Star size={17} />Usar como principal</button>}
                        </div>
                    )}
                    <label className={cn('mk-line mk-arq', uploading && 'mk-off')}>
                        {uploading ? <Loader2 size={19} className="animate-spin" /> : <Images size={19} />}Enviar várias de uma vez
                        <input type="file" accept="image/*,video/*" multiple disabled={uploading} onChange={onUploadMany} />
                    </label>
                    {legacyGroup && (
                        <div className="mk-note"><div>Foto antiga de grupo<small>Vale para toda {me.model} {me.finish} sem foto própria</small></div>
                            <button type="button" disabled={busy} onClick={() => perguntar('Apagar a foto de grupo?', `As ${me.model} ${me.finish} sem foto escolhida voltam para a automática.`, 'Apagar foto de grupo', removeLegacy)}>Apagar</button></div>
                    )}

                    {/* 2. Escolher a foto do espaço */}
                    <h3>Escolher: {labelOf(slot)}
                        {slotHasPhotoMarked && !pending && <button type="button" disabled={busy} onClick={() => perguntar(slot === 'principal' ? 'Tirar a foto escolhida?' : `Tirar ${labelOf(slot)}?`,
                            slot === 'principal' ? `${rodas(n)}: volta a foto automática.` : `Sai de ${rodas(n)}.`, `Tirar de ${rodas(n)}`, remove)}>Tirar das marcadas</button>}
                    </h3>
                    <div className="mk-ops">
                        <label className={cn('mk-oco mk-arq', uploading && 'mk-off')}>
                            {uploading ? <Loader2 size={22} className="animate-spin" /> : <Upload size={22} />}{slot === 'principal' ? 'Enviar foto' : 'Foto ou vídeo'}
                            <input type="file" accept={aceita} disabled={uploading} onChange={onUpload} />
                        </label>
                        {options.filter(url => slot !== 'principal' || !isVideoUrl(url)).map(url => (
                            <button key={url} type="button" aria-label="Escolher esta foto" aria-pressed={pending === url} onClick={() => setPending(p => p === url ? null : url)}>
                                <Media url={url} />{pending === url && <i><Check size={17} strokeWidth={3} /></i>}
                            </button>
                        ))}
                    </div>
                </div>

                {/* 3. Em quais rodas vale (no computador: coluna da direita) */}
                <div>
                    <h3>Vale para {rodas(n)}</h3>
                    {siblings.length > 1 && (
                        <div className="mk-mcs">
                            {[
                                { label: 'Só esta', codes: [me.codigo] },
                                ...(sameFinish.length > 1 && sameFinish.length < siblings.length ? [{ label: `${me.finish || 'Acabamento'} (${sameFinish.length})`, codes: sameFinish.map(s => s.codigo) }] : []),
                                { label: `Todas (${siblings.length})`, codes: siblings.map(s => s.codigo) },
                            ].map(b => <button key={b.label} type="button" onClick={() => setMarked(new Set(b.codes))}>{b.label}</button>)}
                        </div>
                    )}
                    <ul className="mk-li mk-mrc">
                        {siblings.map(s => {
                            const url = currentUrl(s, slot);
                            const on = marked.has(s.codigo);
                            return (
                                <li key={s.codigo}>
                                    <button type="button" role="checkbox" aria-checked={on} className="mk-pickrow" onClick={() => toggle(s.codigo)}>
                                        <i>{on && <Check size={18} strokeWidth={3} />}</i>
                                        <span className={cn('mk-th', !url && 'mk-noimg')}>{url ? <Media url={url} /> : <ImageOff size={20} />}</span>
                                        <span className="mk-rd"><b>{s.descricao}</b><span className="mk-cod">{s.codigo}{s.codigo === me.codigo && ', esta'}</span></span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </div>
            <div className="mk-end mk-envb2">
                <button type="button" className="mk-line" onClick={onClose}>Fechar</button>
                <button type="button" className="mk-go" onClick={save} disabled={!pending || !n || busy}>
                    {busy && <Loader2 size={20} className="animate-spin" />}{pending ? (n ? `Salvar em ${rodas(n)}` : 'Marque uma roda') : 'Escolha uma foto'}
                </button>
            </div>
            <ConfirmDialog config={confirmar} onClose={() => setConfirmar(null)} />
        </Sheet>
    );
};
