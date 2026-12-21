import { AwsClient } from 'aws4fetch';

/**
 * Gera um link temporário para o navegador mandar um vídeo direto para o Cloudflare R2
 * (o vídeo não passa por aqui). R2 não cobra tráfego de saída.
 *
 * Variáveis na Vercel: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET,
 * R2_PUBLIC_URL (ex.: https://pub-xxxx.r2.dev). Sem elas, responde 501 e o app usa o Supabase.
 */
const MAX_MB = 100;
const EXTS = ['mp4', 'mov', 'm4v', 'webm', '3gp'];

export default async function handler(req, res) {
    const reply = (body, status = 200) => {
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(body));
    };
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return reply({ message: 'Método inválido.' }, 405); }

    const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = process.env;
    if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET || !R2_PUBLIC_URL) {
        return reply({ message: 'R2 não configurado.' }, 501);
    }

    let body = req.body;
    if (body === undefined) {
        let raw = '';
        for await (const chunk of req) { raw += chunk; if (raw.length > 2048) return reply({ message: 'Pedido grande demais.' }, 413); }
        try { body = JSON.parse(raw); } catch { return reply({ message: 'Pedido inválido.' }, 400); }
    }
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return reply({ message: 'Pedido inválido.' }, 400); } }

    const name = String(body?.name || 'video');
    const type = String(body?.type || 'video/mp4');
    const size = Number(body?.size || 0);
    const ext = (name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!type.startsWith('video/') || !EXTS.includes(ext)) return reply({ message: 'Só vídeos (mp4, mov, webm).' }, 415);
    if (!size || size > MAX_MB * 1024 * 1024) return reply({ message: `Vídeo acima de ${MAX_MB} MB.` }, 413);

    const base = (name.replace(/\.[^.]+$/, '') || 'video').normalize('NFD').replace(/[^\w-]/g, '').slice(0, 40) || 'video';
    const key = `videos/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${base}.${ext}`;

    const client = new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, service: 's3', region: 'auto' });
    const url = new URL(`https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}/${key}`);
    url.searchParams.set('X-Amz-Expires', '900');
    const signed = await client.sign(new Request(url, { method: 'PUT' }), { aws: { signQuery: true } });

    return reply({ uploadUrl: signed.url, publicUrl: `${R2_PUBLIC_URL.replace(/\/+$/, '')}/${key}` });
}
