import type { TireSpec } from '../lib/supabase';
import { getWheelPhotoDetails } from './photoUtils';
import type { StockWheel } from './stockSearch';

/**
 * Catálogo de pneus em PDF, no estilo do catálogo do Canva: um card por pneu com foto, medida,
 * índice, ficha (carga, velocidade, eficiência, aderência, ruído) e o estoque de cada filial.
 * Sem preço. Só entram pneus com estoque. Gera no aparelho com o estoque da hora.
 */

type RGB = [number, number, number];
const RED: RGB = [198, 40, 40];
const INK: RGB = [24, 24, 27];
const DARK: RGB = [18, 18, 20];
const MUTED: RGB = [113, 113, 122];
const LINE: RGB = [228, 228, 231];
const SOFT: RGB = [246, 246, 247];
// Etiqueta europeia: A verde ... G vermelho
const LETTER: Record<string, RGB> = {
    A: [21, 128, 61], B: [34, 197, 94], C: [132, 204, 22], D: [250, 204, 21],
    E: [245, 158, 11], F: [234, 88, 12], G: [220, 38, 38],
};

const PAGE_W = 210, PAGE_H = 297, M = 10;
const COLS = 2, ROWS = 3, GAP = 5;
const HEAD_H = 24, FOOT_H = 8;
const CARD_W = (PAGE_W - 2 * M - GAP * (COLS - 1)) / COLS;
const CARD_H = (PAGE_H - M - HEAD_H - FOOT_H - M / 2 - GAP * (ROWS - 1)) / ROWS;

const BRANDS: [RegExp, string][] = [
    [/^NA/, 'NANKANG'], [/^LING/, 'LINGLONG'], [/^LEAO/, 'LEAO TIRE'], [/^ROADC/, 'ROADCRUZA'],
];
const brandOf = (codigo: string) => BRANDS.find(([re]) => re.test(codigo.toUpperCase()))?.[1] || 'PNEUS';
const BRAND_ORDER = ['NANKANG', 'LINGLONG', 'LEAO TIRE', 'ROADCRUZA', 'PNEUS'];

/** Medida como no catálogo: 295/50R15 (225/70R15C para carga) */
const sizeOf = (w: StockWheel) => {
    const m = w.descricao.toUpperCase().match(/\d{3}\/\d{2}\s*Z?R\s*\d{2}C?/);
    return m ? m[0].replace(/\s+/g, '') : `${w.pneu}R${w.aro}`;
};

type Img = { data: string; w: number; h: number } | null;

async function loadImage(url: string, maxPx = 600, crop?: [number, number, number, number]): Promise<Img> {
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
        return { data: canvas.toDataURL('image/jpeg', 0.86), w: canvas.width, h: canvas.height };
    } catch {
        return null;
    }
}

export interface TireCatalogOptions {
    specs: TireSpec[];
    onProgress?: (done: number, total: number) => void;
}

export async function downloadTireCatalogPdf(all: StockWheel[], { specs, onProgress }: TireCatalogOptions) {
    const { jsPDF } = await import('jspdf');
    const specOf = new Map(specs.map(s => [s.codigo.trim().toUpperCase(), s]));
    const stock = (w: StockWheel) => (w.qty.PR || 0) + (w.qty.SC || 0) + (w.qty.SP || 0);
    const tires = all
        .filter(w => w.kind === 'pneu' && stock(w) > 0)
        .sort((a, b) => BRAND_ORDER.indexOf(brandOf(a.codigo)) - BRAND_ORDER.indexOf(brandOf(b.codigo))
            || Number(a.aro) - Number(b.aro) || a.pneu.localeCompare(b.pneu));
    if (!tires.length) throw new Error('sem pneus com estoque');

    // Foto do catálogo; sem ela, a foto do site
    const urls = tires.map(w => {
        const code = w.codigo.trim().toUpperCase();
        return [`/pneus-catalogo/${code}.jpg`, getWheelPhotoDetails(w.descricao, w.codigo)] as const;
    });
    const images: Img[] = [];
    let done = 0;
    onProgress?.(0, tires.length);
    await Promise.all(urls.map(async ([cat, site], i) => {
        images[i] = await loadImage(cat) ?? (site.isPlaceholder ? null : await loadImage(site.url));
        onProgress?.(++done, tires.length);
    }));
    const logo = await loadImage('/logo.PNG', 600, [0.12, 0.29, 0.76, 0.44]);

    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    const date = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const perPage = COLS * ROWS;
    const pages = Math.ceil(tires.length / perPage);

    const header = (page: number) => {
        doc.setFillColor(...DARK);
        doc.rect(0, 0, PAGE_W, HEAD_H - 4, 'F');
        doc.setFillColor(...RED);
        doc.rect(0, HEAD_H - 4, PAGE_W, 1.2, 'F');
        if (logo) {
            // Logo preto em fundo escuro: caixa branca arredondada atrás
            const lw = 34, lh = lw * logo.h / logo.w;
            doc.setFillColor(255, 255, 255);
            doc.roundedRect(M - 2, (HEAD_H - 4 - lh) / 2 - 2, lw + 4, lh + 4, 2, 2, 'F');
            doc.addImage(logo.data, 'JPEG', M, (HEAD_H - 4 - lh) / 2, lw, lh);
        }
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bolditalic');
        doc.setFontSize(20);
        doc.text('CATÁLOGO DE', PAGE_W / 2 + 6, 9.5, { align: 'center' });
        doc.setTextColor(...RED);
        doc.setFontSize(20);
        doc.text('PNEUS', PAGE_W / 2 + 6, 16.5, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(200, 200, 205);
        doc.text('Estoque de', PAGE_W - M, 8, { align: 'right' });
        doc.text(date, PAGE_W - M, 12, { align: 'right' });
        doc.text(`Página ${page} de ${pages}`, PAGE_W - M, 16, { align: 'right' });
        // Rodapé
        doc.setFontSize(7.5);
        doc.setTextColor(...MUTED);
        doc.text('MKR Rodas Exclusivas  ·  (41) 3021-8680  ·  @mkrrodas', PAGE_W / 2, PAGE_H - 5, { align: 'center' });
    };

    const card = (w: StockWheel, img: Img, x: number, y: number) => {
        const s = specOf.get(w.codigo.trim().toUpperCase());
        const brand = brandOf(w.codigo);
        doc.setDrawColor(...LINE);
        doc.setLineWidth(0.3);
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(x, y, CARD_W, CARD_H, 3, 3, 'FD');

        // Faixa "LINHA <marca>"
        const tag = `LINHA ${brand}`;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        const tw = doc.getTextWidth(tag) + 5;
        doc.setFillColor(...DARK);
        doc.roundedRect(x + 4, y + 4, tw, 4.6, 1, 1, 'F');
        doc.setTextColor(255, 255, 255);
        doc.text(tag, x + 6.5, y + 7.3);

        // Marca + modelo
        doc.setFont('helvetica', 'bolditalic');
        doc.setFontSize(11);
        doc.setTextColor(...INK);
        const name = brand === 'PNEUS' ? '' : brand.replace(' TIRE', '');
        doc.text(name, x + 4, y + 14);
        doc.setTextColor(...RED);
        doc.text(s?.modelo || '', x + 5 + doc.getTextWidth(name), y + 14);

        // Medida grande + índice
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(15);
        doc.setTextColor(...INK);
        doc.text(sizeOf(w), x + 4, y + 21);
        doc.setFontSize(8.5);
        doc.setTextColor(...RED);
        doc.text(s?.indice || w.acabamento.split(' ')[0] || '', x + 4, y + 25.5);

        // Foto
        const ph = CARD_H - 27 - 13, pw = CARD_W * 0.5 - 4;
        const side = Math.min(ph, pw);
        if (img) {
            const r = Math.min(side / img.w, side / img.h);
            doc.addImage(img.data, 'JPEG', x + 4 + (pw - img.w * r) / 2, y + 27 + (ph - img.h * r) / 2, img.w * r, img.h * r);
        } else {
            doc.setFillColor(...SOFT);
            doc.circle(x + 4 + pw / 2, y + 27 + ph / 2, side / 2.4, 'F');
        }

        // Ficha
        const fx = x + CARD_W * 0.5 + 1, fw = CARD_W * 0.5 - 5;
        const rows: [string, string, string?][] = [
            ['CARGA MÁX.', s?.carga ? `${s.carga} kg` : '—'],
            ['VELOCIDADE MÁX.', s?.velocidade_kmh ? `${s.velocidade_kmh} km/h` : '—'],
            ['EFICIÊNCIA', s?.eficiencia || '—', s?.eficiencia || undefined],
            ['ADERÊNCIA NO MOLHADO', s?.aderencia || '—', s?.aderencia || undefined],
            ['RUÍDO EXTERNO', s?.ruido_db ? `${s.ruido_db} dB` : '—'],
        ];
        const rh = Math.min(7.6, (CARD_H - 13 - 6 - 13) / rows.length);
        let ry = y + 6;
        for (const [label, value, letter] of rows) {
            doc.setFillColor(...SOFT);
            doc.roundedRect(fx, ry, fw, rh - 1.2, 1.2, 1.2, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(5.8);
            doc.setTextColor(...MUTED);
            doc.text(label, fx + 2, ry + (rh - 1.2) / 2 + 1);
            if (letter && LETTER[letter]) {
                doc.setFillColor(...LETTER[letter]);
                doc.roundedRect(fx + fw - 8, ry + 0.9, 6, rh - 3, 0.8, 0.8, 'F');
                doc.setFontSize(8.5);
                doc.setTextColor(...(letter === 'D' ? INK : [255, 255, 255] as RGB));
                doc.text(value, fx + fw - 5, ry + (rh - 1.2) / 2 + 1.1, { align: 'center' });
            } else {
                doc.setFontSize(8.5);
                doc.setTextColor(...INK);
                doc.text(value, fx + fw - 2, ry + (rh - 1.2) / 2 + 1.1, { align: 'right' });
            }
            ry += rh;
        }
        if (s?.obs) {
            doc.setFont('helvetica', 'italic');
            doc.setFontSize(6.5);
            doc.setTextColor(...MUTED);
            doc.text(s.obs, fx + 1, ry + 2.5, { maxWidth: fw });
        }

        // Estoque
        const by = y + CARD_H - 12;
        doc.setDrawColor(...LINE);
        doc.line(x + 4, by - 1.5, x + CARD_W - 4, by - 1.5);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        doc.setTextColor(...MUTED);
        doc.text('ESTOQUE', x + 4, by + 5.2);
        const states = ['PR', 'SC', 'SP'] as const;
        const bw = (CARD_W - 22 - 4 * 2) / 3;
        states.forEach((st, i) => {
            const bx = x + 20 + i * (bw + 2), q = Math.max(0, w.qty[st] || 0);
            doc.setFillColor(...(q > 0 ? RED : SOFT));
            doc.roundedRect(bx, by, bw, 8, 1.5, 1.5, 'F');
            doc.setFontSize(6.5);
            doc.setTextColor(...(q > 0 ? [255, 220, 220] as RGB : MUTED));
            doc.text(st, bx + 3, by + 5.2);
            doc.setFontSize(11);
            doc.setTextColor(...(q > 0 ? [255, 255, 255] as RGB : MUTED));
            doc.text(String(q), bx + bw - 3, by + 5.6, { align: 'right' });
        });
    };

    tires.forEach((w, i) => {
        const slot = i % perPage;
        if (slot === 0) {
            if (i) doc.addPage();
            header(i / perPage + 1);
        }
        const col = slot % COLS, row = Math.floor(slot / COLS);
        card(w, images[i], M + col * (CARD_W + GAP), HEAD_H + row * (CARD_H + GAP));
    });

    doc.save(`CATALOGO-PNEUS-MKR-${new Date().toLocaleDateString('sv-SE')}.pdf`);
}
