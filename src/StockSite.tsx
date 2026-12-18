import React, { useEffect } from 'react';
import { StockModule } from './components/StockModule';
import { getPhotoOverrides } from './lib/supabase';
import { setPhotoOverrides } from './utils/photoUtils';

// Escolha salva (claro/escuro); sem escolha, segue o modo do celular.
// Aplicado antes da primeira tela, para não piscar claro.
const savedTheme = localStorage.getItem('theme');
document.documentElement.classList.toggle('dark',
    savedTheme ? savedTheme === 'dark' : !!window.matchMedia?.('(prefers-color-scheme: dark)').matches);

/**
 * Site separado só do Estoque (build com VITE_APP_MODE=estoque).
 * Não traz as outras telas do app: quem recebe esse endereço não tem como chegar nelas.
 */
export default function StockSite() {
    useEffect(() => {
        // Fotos cadastradas por código no admin (pneus e correções de rodas)
        getPhotoOverrides().then(overrides => {
            if (overrides?.length) setPhotoOverrides(overrides);
        });
    }, []);

    // Versão para clientes, sem valores e sem quantidades: o site do catálogo inteiro
    // (VITE_APP_MODE=catalogo) ou o endereço /cliente do site do estoque
    const client = import.meta.env.VITE_APP_MODE === 'catalogo'
        || window.location.pathname.replace(/\/+$/, '') === '/cliente';
    return <StockModule onBackToMenu={() => {}} standalone client={client} />;
}
