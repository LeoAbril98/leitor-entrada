import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { Camera, Check, ChevronLeft, ChevronRight, Images, Star, Loader2, Play, Plus, Trash2, Upload, X } from 'lucide-react';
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

export interface PhotoItem { codigo: string; descricao: string }

const NO_IMG = 'https://placehold.co/200x200/e2e8f0/64748b?text=FOTO';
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
    <img src={url} alt="" loading="lazy" className={cn('w-full h-full object-contain', className)} onError={e => (e.currentTarget.src = NO_IMG)} />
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
        const msg = slot === 'principal'
            ? `Tirar a foto escolhida de ${codes.length} roda(s)? Elas voltam para a foto automática.`
            : `Tirar "${labelOf(slot)}" de ${codes.length} roda(s)?`;
        if (!window.confirm(msg)) return;
        setBusy(true);
        const ok = slot === 'principal' ? await deletePhotoOverrideMany(codes) : await deleteExtraPhoto(codes, slot);
        if (ok) { await reload(); toast.success('Removido.'); } else toast.error('Erro ao remover.');
        setBusy(false);
    };

    const removeLegacy = async () => {
        if (!window.confirm(`Apagar a foto antiga de grupo do ${me.model} ${me.finish}? As rodas sem foto escolhida voltam para a automática.`)) return;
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

    return (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-950/70 sm:p-4" onClick={onClose}>
            <div
                onClick={e => e.stopPropagation()}
                className="w-full max-w-3xl md:max-w-6xl max-h-[95vh] sm:max-h-[90vh] md:h-[88vh] overflow-hidden bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
            >
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <h2 className="text-lg font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
                            <Camera className="w-5 h-5 text-indigo-500" /> Fotos da roda
                        </h2>
                        <p className="text-xs font-bold text-slate-400 truncate">{me.codigo} · {me.descricao}</p>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><X className="w-5 h-5" /></button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden md:grid md:grid-cols-[minmax(0,1fr)_380px]">
                <div className="p-4 space-y-5 md:overflow-y-auto">
                    {/* 1. Os espaços de foto desta roda */}
                    <section>
                        <div className="flex items-center justify-between gap-2 mb-2">
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Fotos e vídeos desta roda · toque para trocar</p>
                            <label className={cn('shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-[11px] font-black cursor-pointer active:scale-95', uploading && 'opacity-50 pointer-events-none')}>
                                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Images className="w-3.5 h-3.5" />} Enviar várias
                                <input type="file" accept="image/*,video/*" multiple className="hidden" disabled={uploading} onChange={onUploadMany} />
                            </label>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {slots.map(s => {
                                const url = s.tipo === slot && pending ? pending : currentUrl(me, s.tipo);
                                return (
                                    <button key={s.tipo} onClick={() => pickSlot(s.tipo)} className="shrink-0 w-16 md:w-24 text-center">
                                        <div className={cn(
                                            'w-16 h-16 md:w-24 md:h-24 rounded-xl overflow-hidden flex items-center justify-center bg-white dark:bg-slate-800 border-2 transition-all',
                                            slot === s.tipo ? 'border-indigo-500 ring-2 ring-indigo-500/30' : url ? 'border-slate-200 dark:border-slate-700' : 'border-dashed border-slate-300 dark:border-slate-600'
                                        )}>
                                            {url ? <Media url={url} /> : <Plus className="w-6 h-6 text-slate-300" />}
                                        </div>
                                        <p className={cn('mt-1 text-[11px] font-black truncate', slot === s.tipo ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500')}>{s.label}</p>
                                    </button>
                                );
                            })}
                            <button onClick={addOther} className="shrink-0 w-16 md:w-24 text-center">
                                <div className="w-16 h-16 md:w-24 md:h-24 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 flex flex-col items-center justify-center text-slate-400 hover:border-indigo-400 hover:text-indigo-500">
                                    <Plus className="w-6 h-6" />
                                </div>
                                <p className="mt-1 text-[11px] font-black text-slate-400">Mais</p>
                            </button>
                        </div>
                        {posInExtras >= 0 && !pending && (
                            <div className="mt-3 flex items-center gap-2 flex-wrap rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-2 py-2">
                                <span className="text-[11px] font-black text-slate-500 mr-auto pl-1">{labelOf(slot)}</span>
                                <button disabled={busy || posInExtras === 0} onClick={() => move(-1)} className="h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-black text-slate-700 dark:text-slate-200 flex items-center gap-1 disabled:opacity-30 active:scale-95">
                                    <ChevronLeft className="w-4 h-4" /> Antes
                                </button>
                                <button disabled={busy || posInExtras === savedExtras.length - 1} onClick={() => move(1)} className="h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-black text-slate-700 dark:text-slate-200 flex items-center gap-1 disabled:opacity-30 active:scale-95">
                                    Depois <ChevronRight className="w-4 h-4" />
                                </button>
                                {slotUrl && !isVideoUrl(slotUrl) && (
                                    <button disabled={busy} onClick={makeMain} className="h-9 px-3 rounded-lg bg-indigo-600 text-white text-[11px] font-black flex items-center gap-1 active:scale-95">
                                        <Star className="w-3.5 h-3.5" /> Usar como principal
                                    </button>
                                )}
                            </div>
                        )}
                        {legacyGroup && (
                            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 px-3 py-2">
                                <p className="text-xs font-bold text-amber-800 dark:text-amber-300">Tem uma foto antiga de "grupo" valendo para todo {me.model} {me.finish} sem foto própria.</p>
                                <button disabled={busy} onClick={removeLegacy} className="shrink-0 text-[11px] font-black uppercase text-amber-700 dark:text-amber-300 underline">Apagar</button>
                            </div>
                        )}
                    </section>

                    {/* 2. Escolher a foto do espaço */}
                    <section>
                        <div className="flex items-center justify-between gap-2 mb-2">
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Escolher: {labelOf(slot)}</p>
                            {slotHasPhotoMarked && !pending && (
                                <button disabled={busy} onClick={remove} className="flex items-center gap-1 text-[11px] font-black uppercase text-red-500 hover:text-red-600">
                                    <Trash2 className="w-3.5 h-3.5" /> Tirar das marcadas
                                </button>
                            )}
                        </div>
                        <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-4 lg:grid-cols-5 gap-2">
                            <label className={cn(
                                'aspect-square rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-1 cursor-pointer text-center p-1',
                                uploading ? 'border-slate-300 opacity-60 cursor-wait' : 'border-indigo-300 dark:border-indigo-800 hover:border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/20'
                            )}>
                                {uploading ? <Loader2 className="w-6 h-6 text-indigo-500 animate-spin" /> : <Upload className="w-6 h-6 text-indigo-500" />}
                                <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400 leading-tight">{slot === 'principal' ? 'Enviar foto' : 'Enviar foto ou vídeo'}</span>
                                <input type="file" accept={slot === 'principal' ? 'image/*' : 'image/*,video/*'} className="hidden" disabled={uploading} onChange={onUpload} />
                            </label>
                            {options.filter(url => slot !== 'principal' || !isVideoUrl(url)).map(url => (
                                <button
                                    key={url}
                                    onClick={() => setPending(p => p === url ? null : url)}
                                    className={cn('relative aspect-square rounded-xl overflow-hidden bg-white dark:bg-slate-800 border-2 transition-all',
                                        pending === url ? 'border-indigo-500 ring-2 ring-indigo-500/30' : 'border-slate-200 dark:border-slate-700 hover:border-indigo-300')}
                                >
                                    <Media url={url} />
                                    {pending === url && (
                                        <span className="absolute top-1 right-1 w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow"><Check className="w-4 h-4" /></span>
                                    )}
                                </button>
                            ))}
                        </div>
                    </section>

                </div>

                    {/* 3. Em quais rodas vale (no PC: coluna da direita, sempre à vista) */}
                    <section className="px-4 pb-4 md:p-4 md:overflow-y-auto md:border-l md:border-slate-200 md:dark:border-slate-800 md:bg-slate-50/70 md:dark:bg-slate-950/40">
                        <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Vale para · {markedItems.length} marcada{markedItems.length !== 1 && 's'}</p>
                            {siblings.length > 1 && (
                                <div className="flex gap-1.5">
                                    {[
                                        { label: 'Só esta', codes: [me.codigo] },
                                        ...(sameFinish.length > 1 && sameFinish.length < siblings.length ? [{ label: `${me.finish || 'Acabamento'} (${sameFinish.length})`, codes: sameFinish.map(s => s.codigo) }] : []),
                                        { label: `Todas (${siblings.length})`, codes: siblings.map(s => s.codigo) },
                                    ].map(b => (
                                        <button key={b.label} onClick={() => setMarked(new Set(b.codes))} className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-black text-slate-600 dark:text-slate-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40">
                                            {b.label}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                            {siblings.map(s => {
                                const url = currentUrl(s, slot);
                                const on = marked.has(s.codigo);
                                return (
                                    <label key={s.codigo} className={cn('flex items-center gap-3 px-3 py-2 cursor-pointer', on && 'bg-indigo-50/60 dark:bg-indigo-950/20')}>
                                        <input type="checkbox" checked={on} onChange={() => toggle(s.codigo)} className="w-5 h-5 accent-indigo-600 shrink-0" />
                                        <div className="w-10 h-10 rounded-lg overflow-hidden bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center">
                                            {url ? <Media url={url} /> : <span className="text-[8px] font-black text-slate-300">SEM</span>}
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-sm font-bold text-slate-700 dark:text-slate-200 truncate">{s.descricao}</p>
                                            <p className="text-[11px] font-mono text-slate-400">{s.codigo}{s.codigo === me.codigo && ' · esta'}</p>
                                        </div>
                                    </label>
                                );
                            })}
                        </div>
                    </section>
                </div>

                <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2">
                    <button onClick={onClose} className="h-12 px-4 rounded-xl border border-slate-200 dark:border-slate-700 font-black text-sm text-slate-600 dark:text-slate-300">Fechar</button>
                    <button
                        onClick={save}
                        disabled={!pending || !markedItems.length || busy}
                        className="flex-1 h-12 rounded-xl bg-indigo-600 text-white font-black text-sm disabled:opacity-40 flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
                    >
                        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                        {pending ? `Salvar ${labelOf(slot)} em ${markedItems.length} roda${markedItems.length !== 1 ? 's' : ''}` : 'Escolha uma foto'}
                    </button>
                </div>
            </div>
        </div>
    );
};
