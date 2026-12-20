import type { WheelSpec } from '../lib/supabase';
import { FINISH_NAMES } from './finishes';
import { getWheelPhotoDetails } from './photoUtils';
import type { StockWheel } from './stockSearch';

/**
 * Catálogo de rodas em PDF no estilo do catálogo do Canva: páginas por linha (C, K, S…), um card
 * por modelo + acabamento com foto, sigla grande, nome do acabamento e a tabela de aro, furação,
 * ET, cubo e o estoque de PR, SC e SP. Sem preço. Só medidas com estoque; busca e filtros valem.
 */

type RGB = [number, number, number];
const RED: RGB = [198, 40, 40];
const INK: RGB = [24, 24, 27];
const DARK: RGB = [18, 18, 20];
const MUTED: RGB = [113, 113, 122];
const LINE: RGB = [228, 228, 231];
const SOFT: RGB = [246, 246, 247];
const WHITE: RGB = [255, 255, 255];

const PAGE_W = 210, PAGE_H = 297, M = 10, TAB_W = 9;
const HEAD_H = 24, FOOT_H = 9, GAP = 5;
const COLW = (PAGE_W - 2 * M - TAB_W - GAP) / 2;
const TOP_H = 40, TH_H = 5.5, ROW_H = 5.2, PAD = 4;
// Colunas da tabela (somam COLW - 2*PAD)
const COLS = [
    { key: 'aro', label: 'ARO', w: 0.15 },
    { key: 'pcd', label: 'FURAÇÃO', w: 0.25 },
    { key: 'et', label: 'ET', w: 0.1 },
    { key: 'cubo', label: 'CUBO', w: 0.2 },
    { key: 'PR', label: 'PR', w: 0.1 },
    { key: 'SC', label: 'SC', w: 0.1 },
    { key: 'SP', label: 'SP', w: 0.1 },
] as const;

const linhaOf = (w: StockWheel) => w.model.toUpperCase().match(/^[A-Z]+/)?.[0] || '—';
const finishName = (w: StockWheel) => FINISH_NAMES[w.acabSigla] || w.acabamento;
const specFor = (specs: WheelSpec[], w: StockWheel) => {
    const same = specs.filter(s => s.modelo === w.model && s.furacao === w.furacao);
    return same.find(s => s.aro === w.aro) ?? same.find(s => s.aro === '') ?? null;
};
const cuboText = (s: WheelSpec | null) => !s?.cubo ? '—'
    : `${String(s.cubo).replace('.', ',')}${s.cubo_tipo === 'anel' ? ' A' : ''}`;

type Img = { data: string; w: number; h: number } | null;

async function loadImage(url: string, maxPx = 240, crop?: [number, number, number, number]): Promise<Img> {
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
        return { data: canvas.toDataURL('image/jpeg', 0.74), w: canvas.width, h: canvas.height };
    } catch {
        return null;
    }
}

export interface WheelCatalogOptions {
    specs: WheelSpec[];
    onProgress?: (done: number, total: number) => void;
}

export async function downloadWheelCatalogPdf(wheels: StockWheel[], { specs, onProgress }: WheelCatalogOptions) {
    const { jsPDF } = await import('jspdf');
    const stock = (w: StockWheel) => Math.max(0, w.qty.PR || 0) + Math.max(0, w.qty.SC || 0) + Math.max(0, w.qty.SP || 0);
    const rows = wheels.filter(w => w.kind === 'roda' && stock(w) > 0);
    if (!rows.length) throw new Error('sem rodas com estoque');

    // Cards: mesmo modelo + acabamento (a lista já vem na ordem do relatório)
    const groups: StockWheel[][] = [];
    const byKey = new Map<string, StockWheel[]>();
    for (const w of rows) {
        const k = `${w.model}|${w.acabSigla || w.acabamento}`;
        const g = byKey.get(k);
        if (g) g.push(w);
        else { const n = [w]; byKey.set(k, n); groups.push(n); }
    }
    // Linhas na ordem em que aparecem
    const linhas: string[] = [];
    for (const g of groups) if (!linhas.includes(linhaOf(g[0]))) linhas.push(linhaOf(g[0]));

    // Fotos
    const urls = groups.map(g => { const d = getWheelPhotoDetails(g[0].descricao, g[0].codigo); return d.isPlaceholder ? '' : d.url; });
    const unique = [...new Set(urls.filter(Boolean))];
    const images = new Map<string, Img>();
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
    const logo = await loadImage('/logo.PNG', 600, [0.12, 0.29, 0.76, 0.44]);

    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    const date = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    let page = 0;

    const newPage = (linha: string) => {
        if (page++) doc.addPage();
        doc.setFillColor(...DARK);
        doc.rect(0, 0, PAGE_W, HEAD_H - 4, 'F');
        doc.setFillColor(...RED);
        doc.rect(0, HEAD_H - 4, PAGE_W, 1.2, 'F');
        if (logo) {
            const lw = 34, lh = lw * logo.h / logo.w;
            doc.setFillColor(...WHITE);
            doc.roundedRect(M - 2, (HEAD_H - 4 - lh) / 2 - 2, lw + 4, lh + 4, 2, 2, 'F');
            doc.addImage(logo.data, 'JPEG', M, (HEAD_H - 4 - lh) / 2, lw, lh);
        }
        doc.setFont('helvetica', 'bolditalic');
        doc.setFontSize(20);
        doc.setTextColor(...WHITE);
        doc.text('CATÁLOGO DE', PAGE_W / 2 + 6, 9.5, { align: 'center' });
        doc.setTextColor(...RED);
        doc.text('RODAS', PAGE_W / 2 + 6, 16.5, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(200, 200, 205);
        doc.text('Estoque de', PAGE_W - M, 9, { align: 'right' });
        doc.text(date, PAGE_W - M, 13, { align: 'right' });
        // Aba lateral com a linha, como no catálogo
        doc.setFillColor(...RED);
        doc.rect(PAGE_W - TAB_W, HEAD_H + 2, TAB_W, PAGE_H - HEAD_H - FOOT_H - 4, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.setTextColor(...WHITE);
        doc.text(`LINHA  ${linha}`, PAGE_W - TAB_W / 2 - 2.2, HEAD_H + 12, { angle: -90 });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(...MUTED);
        doc.text('MKR Rodas Exclusivas  ·  (41) 3021-8680  ·  @mkrrodas', PAGE_W / 2, PAGE_H - 5, { align: 'center' });
        doc.text(String(page), PAGE_W - TAB_W / 2, PAGE_H - 5, { align: 'center' });
    };

    const cardH = (g: StockWheel[]) => TOP_H + TH_H + g.length * ROW_H + PAD + 1;

    const card = (g: StockWheel[], img: Img, x: number, y: number) => {
        const w0 = g[0], h = cardH(g);
        doc.setDrawColor(...LINE);
        doc.setLineWidth(0.3);
        doc.setFillColor(...WHITE);
        doc.roundedRect(x, y, COLW, h, 3, 3, 'FD');

        // Foto
        const ps = TOP_H - 4;
        if (img) {
            const r = Math.min(ps / img.w, ps / img.h);
            doc.addImage(img.data, 'JPEG', x + PAD + (ps - img.w * r) / 2, y + 2 + (ps - img.h * r) / 2, img.w * r, img.h * r);
        } else {
            doc.setFillColor(...SOFT);
            doc.circle(x + PAD + ps / 2, y + 2 + ps / 2, ps / 2.5, 'F');
        }

        // Etiqueta da linha + sigla + acabamento
        const tx = x + PAD + ps + 3;
        const tag = `LINHA  ${linhaOf(w0)}`;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        const tw = doc.getTextWidth(tag) + 5;
        doc.setFillColor(...RED);
        doc.roundedRect(tx, y + 5, tw, 4.6, 1, 1, 'F');
        doc.setTextColor(...WHITE);
        doc.text(tag, tx + 2.5, y + 8.3);
        doc.setFont('helvetica', 'bolditalic');
        doc.setFontSize(17);
        doc.setTextColor(...INK);
        const sigla = [w0.model, w0.acabSigla].filter(Boolean).join(' ');
        doc.text(sigla, tx, y + 18);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(...MUTED);
        doc.text(finishName(w0).toUpperCase(), tx, y + 23, { maxWidth: COLW - (tx - x) - PAD });
        if (g.some(w => w.foraDeLinha)) {
            doc.setFontSize(6.5);
            doc.setTextColor(...RED);
            doc.text('FORA DE LINHA', tx, y + 31);
        }

        // Tabela
        const tw0 = COLW - 2 * PAD;
        let ty = y + TOP_H;
        doc.setFillColor(...DARK);
        doc.roundedRect(x + PAD, ty, tw0, TH_H, 1, 1, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        doc.setTextColor(...WHITE);
        let cx = x + PAD;
        for (const c of COLS) {
            doc.text(c.label, cx + c.w * tw0 / 2, ty + 3.7, { align: 'center' });
            cx += c.w * tw0;
        }
        ty += TH_H;
        g.forEach((w, i) => {
            if (i % 2) {
                doc.setFillColor(...SOFT);
                doc.rect(x + PAD, ty, tw0, ROW_H, 'F');
            }
            const s = specFor(specs, w);
            const vals: Record<string, string> = {
                aro: w.medida, pcd: w.furacao, et: w.et || '—', cubo: cuboText(s),
            };
            let cx2 = x + PAD;
            for (const c of COLS) {
                const cw = c.w * tw0, mid = cx2 + cw / 2;
                if (c.key === 'PR' || c.key === 'SC' || c.key === 'SP') {
                    const q = Math.max(0, w.qty[c.key] || 0);
                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(8);
                    doc.setTextColor(...(q > 0 ? RED : [190, 190, 196] as RGB));
                    doc.text(String(q), mid, ty + 3.6, { align: 'center' });
                } else {
                    doc.setFont('helvetica', c.key === 'aro' ? 'bold' : 'normal');
                    doc.setFontSize(7.2);
                    doc.setTextColor(...INK);
                    doc.text(vals[c.key], mid, ty + 3.6, { align: 'center' });
                }
                cx2 += cw;
            }
            ty += ROW_H;
        });
    };

    // Duas colunas: cada card vai na coluna mais vazia; linha nova começa página nova
    const top = HEAD_H + 2, bottom = PAGE_H - FOOT_H - 2;
    for (const linha of linhas) {
        newPage(linha);
        const colY = [top, top];
        groups.forEach((g, gi) => {
            if (linhaOf(g[0]) !== linha) return;
            const h = cardH(g);
            let c = colY[0] <= colY[1] ? 0 : 1;
            if (colY[c] + h > bottom) {
                const other = 1 - c;
                if (colY[other] + h <= bottom) c = other;
                else { newPage(linha); colY[0] = colY[1] = top; c = 0; }
            }
            card(g, images.get(urls[gi]) ?? null, M + c * (COLW + GAP), colY[c]);
            colY[c] += h + GAP;
        });
    }

    doc.save(`CATALOGO-RODAS-MKR-${new Date().toLocaleDateString('sv-SE')}.pdf`);
}
