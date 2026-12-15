import React, { useEffect } from 'react';
import { StockModule } from './components/StockModule';
import { getPhotoOverrides } from './lib/supabase';
import { setPhotoOverrides } from './utils/photoUtils';

/**
 * Site separado só do Estoque (build com VITE_APP_MODE=estoque).
 * Não traz as outras telas do app: quem recebe esse endereço não tem como chegar nelas.
 */
export default function StockSite() {
    useEffect(() => {
        const theme = localStorage.getItem('theme');
        document.documentElement.classList.toggle('dark', theme === 'dark');
        // Fotos cadastradas por código no admin (pneus e correções de rodas)
        getPhotoOverrides().then(overrides => {
            if (overrides?.length) setPhotoOverrides(overrides);
        });
    }, []);

    return <StockModule onBackToMenu={() => {}} standalone />;
}
