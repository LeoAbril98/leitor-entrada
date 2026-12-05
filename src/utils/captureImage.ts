import domtoimage from 'dom-to-image';

const isAppleWebKit = () =>
  typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ||
    (/Safari/.test(navigator.userAgent) && !/Chrome|CriOS|Android/.test(navigator.userAgent)));

/** Espera fontes e todas as fotos dentro do elemento terminarem de carregar. */
async function waitForAssets(el: HTMLElement) {
  try {
    await (document as any).fonts?.ready;
  } catch { /* ignore */ }

  const images = Array.from(el.querySelectorAll('img'));
  await Promise.all(
    images.map(img => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      return new Promise<void>(resolve => {
        const done = () => resolve();
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
        setTimeout(done, 4000); // não travar se uma foto não responder
      });
    })
  );
}

/** true quando a imagem saiu toda branca (falha comum do Safari na 1ª captura). */
async function isBlankPng(dataUrl: string): Promise<boolean> {
  const img = new Image();
  img.src = dataUrl;
  try {
    await img.decode();
  } catch {
    return true;
  }
  const w = 60;
  const h = Math.max(1, Math.round((img.height / img.width) * w));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  let dark = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] < 200 || data[i + 1] < 200 || data[i + 2] < 200) dark++;
  }
  // a tabela sempre tem textos/cabeçalho escuros; menos de 0,5% de pixels escuros = em branco
  return dark < (w * h) * 0.005;
}

/**
 * Gera o PNG de um elemento de forma confiável no iPhone/iPad.
 * O Safari às vezes devolve uma imagem em branco na primeira tentativa
 * (fotos/fontes ainda não "entraram" no desenho); então esperamos tudo carregar,
 * fazemos uma captura de aquecimento e conferimos se o resultado não saiu branco.
 */
export async function captureElementPng(el: HTMLElement, options: Parameters<typeof domtoimage.toPng>[1]): Promise<Blob> {
  await waitForAssets(el);

  if (isAppleWebKit()) {
    try {
      await domtoimage.toPng(el, options); // aquecimento, resultado descartado
    } catch { /* ignore */ }
  }

  let dataUrl = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    dataUrl = await domtoimage.toPng(el, options);
    if (!(await isBlankPng(dataUrl))) break;
    await new Promise(r => setTimeout(r, 300 * (attempt + 1)));
  }

  const res = await fetch(dataUrl);
  return res.blob();
}
