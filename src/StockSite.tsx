import React, { useEffect } from 'react';
import { StockModule } from './components/StockModule';
import { Abertura } from './components/ui/LogoCarregando';
import { getExtraPhotos, getPhotoOverrides } from './lib/supabase';
import { setExtraPhotos, setPhotoOverrides } from './utils/photoUtils';

// Escolha salva (claro/escuro); sem escolha, segue o modo do celular.
// Aplicado antes da primeira tela, para não piscar claro.
const savedTheme = localStorage.getItem('theme');
document.documentElement.classList.toggle('dark',
    savedTheme ? savedTheme === 'dark' : !!window.matchMedia?.('(prefers-color-scheme: dark)').matches);

// Fotos trocadas no admin, guardadas da última visita: a primeira tela já abre com elas,
// sem mostrar a foto automática e trocar segundos depois.
const PHOTO_CACHE = '@MKR_PHOTO_OVERRIDES';
try {
    const cached = JSON.parse(localStorage.getItem(PHOTO_CACHE) || 'null');
    if (Array.isArray(cached) && cached.length) setPhotoOverrides(cached);
} catch { /* cache inválido: espera o Supabase */ }

/**
 * Site separado só do Estoque (build com VITE_APP_MODE=estoque).
 * Não traz as outras telas do app: quem recebe esse endereço não tem como chegar nelas.
 */
export default function StockSite() {
    useEffect(() => {
        // Fotos cadastradas por código no admin (pneus e correções de rodas)
        getPhotoOverrides().then(overrides => {
            if (!overrides?.length) return;
            const json = JSON.stringify(overrides);
            if (json === localStorage.getItem(PHOTO_CACHE)) return; // nada mudou: não redesenha
            try { localStorage.setItem(PHOTO_CACHE, json); } catch { /* sem espaço */ }
            setPhotoOverrides(overrides);
        });
        // Etiqueta, foto real, na caixa... (galeria da foto ampliada)
        getExtraPhotos().then(rows => { if (rows.length) setExtraPhotos(rows); });
    }, []);

    // Versão para clientes, sem valores e sem quantidades: o site do catálogo inteiro
    // (VITE_APP_MODE=catalogo) ou o endereço /cliente do site do estoque
    const client = import.meta.env.VITE_APP_MODE === 'catalogo'
        || window.location.pathname.replace(/\/+$/, '') === '/cliente';
    return <><StockModule onBackToMenu={() => {}} standalone client={client} /><Abertura /></>;
}
