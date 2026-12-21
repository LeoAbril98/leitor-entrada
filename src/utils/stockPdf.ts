import { FINISH_NAMES } from './finishes';
import { getWheelPhotoDetails } from './photoUtils';
import { StockWheel, modelName } from './stockSearch';
import { TIRE_REPORT } from '../data/tireReport';

/**
 * PDF do estoque no padrão do relatório antigo (RGM568 com fotos): foto da roda à esquerda e,
 * ao lado, uma linha por medida com modelo, aro, furação, ET, acabamento, preços e quantidade.
 * Uma foto por modelo + acabamento. Gera no próprio aparelho com o que está na tela (filtros valem).
 */

type RGB = [number, number, number];
const RED: RGB = [198, 40, 40];
const INK: RGB = [24, 24, 27];
const MUTED: RGB = [113, 113, 122];
const LINE: RGB = [228, 228, 231];
const ZEBRA: RGB = [248, 248, 249];
const AMBER_BG: RGB = [254, 243, 199];
const AMBER_INK: RGB = [146, 64, 14];
const YELLOW: RGB = [255, 214, 0];
const RED_BG: RGB = [254, 236, 236];

const PAGE_W = 210, PAGE_H = 297, MARGIN = 10;
// Compacto como o relatório do sistema: linha de ~4,3 mm e foto de ~19 mm por modelo + acabamento
const ROW_H = 4.3, PHOTO_W = 24, MIN_GROUP_H = 19, FONT = 7.2;

/** Estoque livre da filial (total menos reservadas) */
const freeQty = (w: StockWheel, st: 'PR' | 'SC' | 'SP') => Math.max(0, w.qty[st] || 0);
/** Com defeito (PR + SC) */
const defQty = (w: StockWheel) => Math.max(0, w.extra?.PR?.d || 0) + Math.max(0, w.extra?.SC?.d || 0);
/** Estoque total da filial, como o sistema: livre + reservadas + com defeito + consignado */
export const totalQty = (w: StockWheel, st: 'PR' | 'SC' | 'SP') => {
    const e = w.extra?.[st];
    return freeQty(w, st) + Math.max(0, e?.r || 0) + Math.max(0, e?.d || 0) + Math.max(0, e?.c || 0);
};
// Colunas depois da foto (mm); somam 190 - 24 = 166
const COLS = [
    { key: 'modelo', label: 'MODELO', w: 16, align: 'left' },
    { key: 'aro', label: 'ARO', w: 16, align: 'center' },
    { key: 'pcd', label: 'FURAÇÃO', w: 22, align: 'center' },
    { key: 'et', label: 'ET', w: 8, align: 'center' },
    { key: 'acab', label: 'ACABAMENTO', w: 42, align: 'left' },
    { key: 'unit', label: 'UNITÁRIO', w: 17, align: 'right' },
    { key: 'jogo', label: 'JOGO', w: 19, align: 'right' },
    { key: 'pr', label: 'PR', w: 9, align: 'center' },
    { key: 'sc', label: 'SC', w: 9, align: 'center' },
    { key: 'def', label: 'DEF', w: 8, align: 'center' },
] as const;

const money = (n?: number) => n == null || !Number.isFinite(n) ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const finishText = (w: StockWheel) => {
    const name = FINISH_NAMES[w.acabSigla];
    if (!w.acabSigla || !name) return w.acabamento;
    return w.acabSigla === 'P' || w.acabSigla === name ? name : `${w.acabSigla} (${name})`;
};

/** Foto reduzida (JPEG) para o PDF não ficar pesado; null se não der para baixar */
async function loadImage(url: string, maxPx = 260, crop?: [number, number, number, number]): Promise<{ data: string; w: number; h: number } | null> {
    try {
        const res = await fetch(url, { mode: 'cors' });
        if (!res.ok) return null;
        const bmp = await createImageBitmap(await res.blob());
        const [sx, sy, sw, sh] = crop ? [crop[0] * bmp.width, crop[1] * bmp.height, crop[2] * bmp.width, crop[3] * bmp.height] : [0, 0, bmp.width, bmp.height];
        const scale = Math.min(1, maxPx / Math.max(sw, sh));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(sw * scale);
        canvas.height = Math.round(sh * scale);
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
        return { data: canvas.toDataURL('image/jpeg', 0.82), w: canvas.width, h: canvas.height };
    } catch {
        return null;
    }
}

export interface StockPdfOptions {
    /** Mostra preços (no modo visita/cliente não) */
    prices: boolean;
    onProgress?: (done: number, total: number) => void;
}

export async function downloadStockPdf(wheels: StockWheel[], { prices, onProgress }: StockPdfOptions) {
    const { jsPDF } = await import('jspdf');
    // Mostra o estoque livre (total menos reservadas); entra toda roda com estoque total em PR ou SC,
    // mesmo a que está toda reservada, com defeito ou em consignado (sai com 0, em vermelho), como no sistema
    const qtyOf = (w: StockWheel) => freeQty(w, 'PR') + freeQty(w, 'SC');
    const rows = wheels.filter(w => w.kind === 'roda' && totalQty(w, 'PR') + totalQty(w, 'SC') > 0);

    // Grupos: mesmo modelo e acabamento em sequência (a lista já vem na ordem do relatório)
    const groups: StockWheel[][] = [];
    for (const w of rows) {
        const last = groups[groups.length - 1];
        if (last && last[0].model === w.model && (last[0].acabSigla || last[0].acabamento) === (w.acabSigla || w.acabamento)) last.push(w);
        else groups.push([w]);
    }

    // Fotos, várias ao mesmo tempo
    const photoUrls = groups.map(g => {
        const d = getWheelPhotoDetails(g[0].descricao, g[0].codigo);
        return d.isPlaceholder ? '' : d.url;
    });
    const unique = [...new Set(photoUrls.filter(Boolean))];
    const images = new Map<string, Awaited<ReturnType<typeof loadImage>>>();
    let done = 0;
    onProgress?.(0, unique.length);
    const queue = [...unique];
    await Promise.all(Array.from({ length: 8 }, async () => {
        while (queue.length) {
            const url = queue.shift()!;
            images.set(url, await loadImage(url));
            onProgress?.(++done, unique.length);
        }
    }));
    // Logo sem a margem branca do arquivo
    const logo = await loadImage('/logo.PNG', 600, [0.12, 0.29, 0.76, 0.44]);

    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    let y = 0;

    const header = (first: boolean) => {
        y = 7;
        if (logo) doc.addImage(logo.data, 'JPEG', MARGIN, y, 32, 32 * logo.h / logo.w);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(first ? 15 : 12);
        doc.setTextColor(...INK);
        doc.text(prices ? 'Estoque de rodas' : 'Estoque de rodas (sem preço)', PAGE_W / 2, y + 5, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(...MUTED);
        doc.text(`Quantidades em PR e SC  ·  ${new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`, PAGE_W / 2, y + 10, { align: 'center' });
        doc.setFontSize(8.5);
        doc.setTextColor(...INK);
        doc.text('MKR Rodas Exclusivas', PAGE_W - MARGIN, y + 3, { align: 'right' });
        doc.setTextColor(...MUTED);
        doc.text('(41) 3021-8680', PAGE_W - MARGIN, y + 7, { align: 'right' });
        doc.text('@mkrrodas  |  mkrrodas', PAGE_W - MARGIN, y + 11, { align: 'right' });
        y += 13;
        doc.setFillColor(...RED);
        doc.rect(MARGIN, y, PAGE_W - 2 * MARGIN, 0.6, 'F');
        y += 2;
        // Cabeçalho da tabela
        doc.setFillColor(...INK);
        doc.roundedRect(MARGIN, y, PAGE_W - 2 * MARGIN, 6, 1, 1, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(255, 255, 255);
        doc.text('FOTO', MARGIN + PHOTO_W / 2, y + 4, { align: 'center' });
        let x = MARGIN + PHOTO_W;
        for (const c of COLS) {
            if (!prices && (c.key === 'unit' || c.key === 'jogo')) { x += c.w; continue; }
            const tx = c.align === 'left' ? x + 1.5 : c.align === 'right' ? x + c.w - 1.5 : x + c.w / 2;
            doc.text(c.label, tx, y + 4, { align: c.align as 'left' | 'right' | 'center' });
            x += c.w;
        }
        y += 7;
    };

    header(true);
    const bottom = PAGE_H - 11;

    groups.forEach((g, gi) => {
        const h = Math.max(MIN_GROUP_H, g.length * ROW_H + 2);
        if (y + h > bottom) { doc.addPage(); header(false); }
        // Foto
        const img = photoUrls[gi] ? images.get(photoUrls[gi]) : null;
        const box = PHOTO_W - 4;
        if (img) {
            // Cabe na caixa sem deformar (largura da coluna × altura do grupo)
            const bh = Math.min(h - 2, box), scale = Math.min(box / img.w, bh / img.h);
            const iw = img.w * scale, ih = img.h * scale;
            doc.addImage(img.data, 'JPEG', MARGIN + 2 + (box - iw) / 2, y + 1 + (bh - ih) / 2, iw, ih);
        } else {
            doc.setFillColor(...ZEBRA);
            doc.roundedRect(MARGIN + 2, y + 1, box, Math.min(box, h - 2), 2, 2, 'F');
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7);
            doc.setTextColor(...MUTED);
            doc.text('sem foto', MARGIN + PHOTO_W / 2, y + 1 + Math.min(box, h - 2) / 2, { align: 'center' });
        }
        // Linhas
        g.forEach((w, i) => {
            const ry = y + 1 + i * ROW_H;
            const qty = qtyOf(w);
            const low = qty < 4; // PR + SC: menos de um jogo (4 un) → linha toda em vermelho
            if (low) { doc.setFillColor(...RED_BG); doc.rect(MARGIN + PHOTO_W, ry, PAGE_W - 2 * MARGIN - PHOTO_W, ROW_H, 'F'); }
            else if (i % 2 === 1) { doc.setFillColor(...ZEBRA); doc.rect(MARGIN + PHOTO_W, ry, PAGE_W - 2 * MARGIN - PHOTO_W, ROW_H, 'F'); }
            const values: Record<string, string> = {
                modelo: modelName(w.model),
                aro: (w.medida || w.aro).replace(/,0\b/, ''),
                pcd: w.furacao,
                et: w.et,
                acab: finishText(w),
                unit: money(w.preco?.unit),
                jogo: money(w.preco?.jogo),
                pr: String(freeQty(w, 'PR')),
                sc: String(freeQty(w, 'SC')),
                def: defQty(w) ? String(defQty(w)) : '',
            };
            let x = MARGIN + PHOTO_W;
            for (const c of COLS) {
                if (!prices && (c.key === 'unit' || c.key === 'jogo')) { x += c.w; continue; }
                const bold = c.key === 'modelo' || c.key === 'jogo' || c.key === 'pr' || c.key === 'sc' || c.key === 'def';
                doc.setFont('helvetica', bold ? 'bold' : 'normal');
                doc.setFontSize(FONT);
                doc.setTextColor(...(low ? RED : INK));
                // Com defeito: célula amarela com a quantidade
                if (c.key === 'def' && values.def) {
                    doc.setFillColor(...YELLOW);
                    doc.rect(x + 0.4, ry + 0.3, c.w - 0.8, ROW_H - 0.6, 'F');
                    doc.setTextColor(...INK);
                }
                let text = values[c.key] || '';
                const maxW = c.w - 3 - (c.key === 'acab' && w.foraDeLinha ? 8 : 0);
                // Acabamento comprido: diminui a letra até caber (sem cortar o nome)
                if (c.key === 'acab') for (let fs = FONT; fs > 5.6 && doc.getTextWidth(text) > maxW; fs -= 0.2) doc.setFontSize(fs);
                if (c.key === 'acab' && doc.getTextWidth(text) > maxW) text = text.replace(/\bBORDA\b/g, 'B.').replace(/\bDIAMANTADA\b/g, 'DIAM.');
                while (text.length > 1 && doc.getTextWidth(text) > maxW) text = text.slice(0, -1);
                const tx = c.align === 'left' ? x + 1.5 : c.align === 'right' ? x + c.w - 1.5 : x + c.w / 2;
                doc.text(text, tx, ry + ROW_H - 1.3, { align: c.align as 'left' | 'right' | 'center' });
                if (c.key === 'acab' && w.foraDeLinha) {
                    doc.setFillColor(...AMBER_BG);
                    doc.roundedRect(x + c.w - 8, ry + 0.6, 7, ROW_H - 1.2, 0.6, 0.6, 'F');
                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(5.5);
                    doc.setTextColor(...AMBER_INK);
                    doc.text('F.L', x + c.w - 4.5, ry + ROW_H - 1.4, { align: 'center' });
                }
                x += c.w;
            }
        });
        y += h;
        doc.setDrawColor(...LINE);
        doc.setLineWidth(0.25);
        doc.line(MARGIN, y, PAGE_W - MARGIN, y);
        y += 0.6;
    });

    // Rodapé com página x / y
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
        doc.setPage(p);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(...MUTED);
        doc.text(`${rows.length} itens  ·  PR e SC livres (sem reservadas)  ·  vermelho: menos de um jogo (PR + SC abaixo de 4 un)  ·  DEF amarelo: com defeito  ·  F.L = fora de linha`, MARGIN, PAGE_H - 6);
        doc.text(`Página ${p} / ${pages}`, PAGE_W - MARGIN, PAGE_H - 6, { align: 'right' });
    }

    doc.save(`ESTOQUE-MKR${prices ? '' : '-SEM-PRECO'}-${new Date().toLocaleDateString('sv-SE')}.pdf`);
}

// ───────────────────────────── PNEUS ─────────────────────────────
// Mesmo visual do PDF de rodas, no lugar do relatório "ESTOQUE PNEUS" (RGM568):
// uma linha por pneu com foto, medida, descrição, marca, preço e quantidades em PR e SC.

const TIRE_BRANDS = ['NANKANG', 'LINGLONG', 'ROADCRUZA', 'DURABLE', 'PIRELLI', 'GOODYEAR', 'MICHELIN', 'CONTINENTAL', 'BRIDGESTONE',
    'FIRESTONE', 'DUNLOP', 'HANKOOK', 'KUMHO', 'WESTLAKE', 'XBRI', 'GOODRIDE', 'SAILUN', 'TOYO', 'YOKOHAMA', 'FEDERAL', 'BFGOODRICH',
    'GENERAL', 'COOPER', 'MAXXIS', 'TRIANGLE', 'ZETA', 'APLUS', 'ACHILLES', 'FALKEN', 'NEXEN', 'DELINTE', 'ATLAS', 'WANLI', 'ROADSTONE'];

// No cadastro quase nenhum pneu traz a marca escrita: ela sai pelo desenho da banda, como no relatório.
const TIRE_PATTERNS: [RegExp, string][] = [
    [/\bROADCRUZA\b|\bRA\s?1100\b/, 'ROADCRUZA'],
    // Temporários: o cadastro só traz o código T010 ("100M TL T010", "114MLINGLONG T010")
    [/\bTEMPOR[AÁ]RIO\b|\bGREEN-?\s?MAX\b|\bT010\b|LINGLONG/, 'LINGLONG'],
    [/\bN-?\s?605\b|\b\d{2,3}[A-Z]{1,2}(?:N|-)\s?605\b|\bNA-?\s?1\b|\bXR-?\s?611\b|\bRX-?\s?615\b|\bN-?\s?729\b|\bCW-?\s?20\b/, 'NANKANG'],
    [/\bDURABLE\b|\b107W\b/, 'DURABLE'],
];

/** Tira a marca do texto do pneu: { marca, desc } (a ROADCRUZA fica também na descrição, como no relatório) */
function splitBrand(text: string) {
    // Estepe temporário: o relatório mostra só "TEMPORÁRIO" no lugar de "100M TL T010"
    if (/\bT010\b/.test(text)) return { marca: 'LINGLONG', desc: 'TEMPORÁRIO' };
    const words = text.split(' ');
    const idx = words.findIndex(w => TIRE_BRANDS.includes(w.replace(/[^A-Z]/g, '')));
    if (idx < 0) {
        const hit = TIRE_PATTERNS.find(([re]) => re.test(text));
        return { marca: hit ? hit[1] : '', desc: text };
    }
    const marca = words[idx].replace(/[^A-Z]/g, '');
    const keep = marca === 'ROADCRUZA' && idx < words.length - 1;
    const desc = keep ? text : words.filter((_, i) => i !== idx).join(' ');
    return { marca, desc: desc.trim() };
}

/** Marcas do relatório "ESTOQUE PNEUS": só elas entram no PDF de pneus */
const REPORT_TIRE_BRANDS = new Set(['NANKANG', 'LINGLONG', 'ROADCRUZA', 'DURABLE']);
const reportOf = (w: StockWheel) => TIRE_REPORT[w.codigo.trim().toUpperCase()];
export const isReportTire = (w: StockWheel) => w.kind === 'pneu' && (!!reportOf(w) || REPORT_TIRE_BRANDS.has(splitBrand(w.acabamento).marca));

/** Texto da linha do pneu no PDF: medida, descrição e marca (como no relatório do sistema, quando o pneu está nele) */
export function tireRowText(w: StockWheel) {
    const rep = reportOf(w);
    const m = rep?.nome.match(/^(\d{3}\/\d{2}\s*Z?R\s*\d{2})\s*(.*)$/);
    if (rep && m) return { medida: m[1].replace(/\s+/g, ''), desc: m[2], marca: rep.marca, nome: rep.nome };
    const { marca, desc } = splitBrand(w.acabamento);
    const medida = w.medida.replace(' ', '');
    return { medida, desc, marca, nome: `${medida} ${desc}`.trim() };
}

/** Ordem do relatório do sistema: pelo nome, texto puro ("125/70R19" antes de "125/80R17") */
const byReportName = (a: StockWheel, b: StockWheel) => {
    const x = tireRowText(a).nome, y = tireRowText(b).nome;
    return x < y ? -1 : x > y ? 1 : 0;
};

const T_ROW_H = 22, T_PHOTO_W = 30;
// Colunas depois da foto (mm); somam 190 - 30 = 160
const T_COLS = [
    { key: 'medida', label: 'MEDIDA', w: 30, align: 'left' },
    { key: 'desc', label: 'DESCRIÇÃO', w: 58, align: 'left' },
    { key: 'marca', label: 'MARCA', w: 26, align: 'left' },
    { key: 'preco', label: 'PREÇO', w: 24, align: 'right' },
    { key: 'pr', label: 'PR', w: 11, align: 'center' },
    { key: 'sc', label: 'SC', w: 11, align: 'center' },
] as const;

export async function downloadTirePdf(tires: StockWheel[], { prices, onProgress }: StockPdfOptions) {
    const { jsPDF } = await import('jspdf');
    const qtyOf = (w: StockWheel) => freeQty(w, 'PR') + freeQty(w, 'SC');
    const rows = tires.filter(isReportTire).sort(byReportName);

    // Foto cadastrada no app; sem ela, a do relatório do sistema
    const photoUrls = rows.map(w => {
        const d = getWheelPhotoDetails(w.descricao, w.codigo);
        return d.isPlaceholder ? reportOf(w)?.foto || '' : d.url;
    });
    const unique = [...new Set(photoUrls.filter(Boolean))];
    const images = new Map<string, Awaited<ReturnType<typeof loadImage>>>();
    let done = 0;
    onProgress?.(0, unique.length);
    const queue = [...unique];
    await Promise.all(Array.from({ length: 8 }, async () => {
        while (queue.length) {
            const url = queue.shift()!;
            images.set(url, await loadImage(url, 320));
            onProgress?.(++done, unique.length);
        }
    }));
    const logo = await loadImage('/logo.PNG', 600, [0.12, 0.29, 0.76, 0.44]);

    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    let y = 0;

    const header = (first: boolean) => {
        y = MARGIN;
        if (logo) doc.addImage(logo.data, 'JPEG', MARGIN, y, 38, 38 * logo.h / logo.w);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(first ? 15 : 12);
        doc.setTextColor(...INK);
        doc.text(prices ? 'Estoque de pneus' : 'Estoque de pneus (sem preço)', PAGE_W / 2, y + 5, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(...MUTED);
        doc.text(`Quantidades em PR e SC  ·  ${new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`, PAGE_W / 2, y + 10, { align: 'center' });
        doc.setTextColor(...INK);
        doc.text('MKR Rodas Exclusivas', PAGE_W - MARGIN, y + 3, { align: 'right' });
        doc.setTextColor(...MUTED);
        doc.text('(41) 3021-8680', PAGE_W - MARGIN, y + 7, { align: 'right' });
        doc.text('@mkrrodas  |  mkrrodas', PAGE_W - MARGIN, y + 11, { align: 'right' });
        y += 15;
        doc.setFillColor(...RED);
        doc.rect(MARGIN, y, PAGE_W - 2 * MARGIN, 0.8, 'F');
        y += 3;
        doc.setFillColor(...INK);
        doc.roundedRect(MARGIN, y, PAGE_W - 2 * MARGIN, 7, 1.2, 1.2, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(255, 255, 255);
        doc.text('FOTO', MARGIN + T_PHOTO_W / 2, y + 4.6, { align: 'center' });
        let x = MARGIN + T_PHOTO_W;
        for (const c of T_COLS) {
            if (!prices && c.key === 'preco') { x += c.w; continue; }
            const tx = c.align === 'left' ? x + 1.5 : c.align === 'right' ? x + c.w - 1.5 : x + c.w / 2;
            doc.text(c.label, tx, y + 4.6, { align: c.align as 'left' | 'right' | 'center' });
            x += c.w;
        }
        y += 9;
    };

    /** Desenho simples de pneu para quem não tem foto */
    const tireIcon = (cx: number, cy: number, r: number) => {
        doc.setFillColor(39, 39, 42);
        doc.circle(cx, cy, r, 'F');
        doc.setFillColor(161, 161, 170);
        doc.circle(cx, cy, r * 0.55, 'F');
        doc.setFillColor(228, 228, 231);
        doc.circle(cx, cy, r * 0.2, 'F');
    };

    header(true);
    const bottom = PAGE_H - 14;

    rows.forEach((w, i) => {
        if (y + T_ROW_H > bottom) { doc.addPage(); header(false); }
        const qty = qtyOf(w);
        const low = qty < 4; // menos de um jogo → linha em vermelho
        const rowW = PAGE_W - 2 * MARGIN;
        if (low) { doc.setFillColor(...RED_BG); doc.rect(MARGIN, y, rowW, T_ROW_H, 'F'); }
        else if (i % 2 === 1) { doc.setFillColor(...ZEBRA); doc.rect(MARGIN, y, rowW, T_ROW_H, 'F'); }

        // Foto
        const img = photoUrls[i] ? images.get(photoUrls[i]) : null;
        const box = T_PHOTO_W - 4, bh = T_ROW_H - 2;
        if (img) {
            const scale = Math.min(box / img.w, bh / img.h);
            const iw = img.w * scale, ih = img.h * scale;
            doc.addImage(img.data, 'JPEG', MARGIN + 2 + (box - iw) / 2, y + 1 + (bh - ih) / 2, iw, ih);
        } else {
            tireIcon(MARGIN + T_PHOTO_W / 2, y + T_ROW_H / 2, Math.min(box, bh) / 2 - 0.5);
        }

        const { medida, desc, marca } = tireRowText(w);
        const values: Record<string, string> = {
            medida,
            desc,
            marca,
            preco: money(w.preco?.unit),
            pr: String(Math.max(0, w.qty.PR || 0)),
            sc: String(Math.max(0, w.qty.SC || 0)),
        };
        const baseline = y + T_ROW_H / 2 + 1.3;
        let x = MARGIN + T_PHOTO_W;
        for (const c of T_COLS) {
            if (!prices && c.key === 'preco') { x += c.w; continue; }
            const bold = c.key === 'medida' || c.key === 'preco' || c.key === 'pr' || c.key === 'sc';
            doc.setFont('helvetica', bold ? 'bold' : 'normal');
            const big = c.key === 'medida' || c.key === 'desc';
            doc.setFontSize(big ? 12 : 11);
            doc.setTextColor(...(low ? RED : INK));
            const maxW = c.w - 3;
            const tx = c.align === 'left' ? x + 1.5 : c.align === 'right' ? x + c.w - 1.5 : x + c.w / 2;
            const text = values[c.key] || '';
            if (c.key === 'desc') {
                // Descrição em até 2 linhas
                let fs = 12;
                let lines: string[] = doc.splitTextToSize(text, maxW);
                while (lines.length > 2 && fs > 8.5) { fs -= 0.3; doc.setFontSize(fs); lines = doc.splitTextToSize(text, maxW); }
                lines = lines.slice(0, 2);
                const lh = fs * 0.42;
                const top = baseline - (lines.length - 1) * lh / 2;
                lines.forEach((l, li) => doc.text(l, tx, top + li * lh));
            } else {
                let t = text;
                // Diminui a letra até caber (marca comprida como ROADCRUZA); só corta em último caso
                for (let fs = big ? 12 : 11; fs > 8 && doc.getTextWidth(t) > maxW; fs -= 0.25) doc.setFontSize(fs);
                while (t.length > 1 && doc.getTextWidth(t) > maxW) t = t.slice(0, -1);
                doc.text(t, tx, baseline, { align: c.align as 'left' | 'right' | 'center' });
            }
            x += c.w;
        }
        y += T_ROW_H;
        doc.setDrawColor(...LINE);
        doc.setLineWidth(0.25);
        doc.line(MARGIN, y, PAGE_W - MARGIN, y);
    });

    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
        doc.setPage(p);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(...MUTED);
        doc.text(`${rows.length} pneus  ·  em vermelho: menos de um jogo (PR + SC abaixo de 4 un)${prices ? '  ·  preço por unidade' : ''}`, MARGIN, PAGE_H - 7);
        doc.text(`Página ${p} / ${pages}`, PAGE_W - MARGIN, PAGE_H - 7, { align: 'right' });
    }

    doc.save(`ESTOQUE-PNEUS-MKR${prices ? '' : '-SEM-PRECO'}-${new Date().toLocaleDateString('sv-SE')}.pdf`);
}
