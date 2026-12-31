import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { HomeMenu } from './components/HomeMenu';
import type { ShellMode } from './components/ui/AppShell';
import { Abertura, LogoCarregando } from './components/ui/LogoCarregando';
import { getExtraPhotos, getPhotoOverrides } from './lib/supabase';

// Módulos carregados sob demanda: só baixa o código da tela que for aberta.
const CountingModule = lazy(() => import('./components/CountingModule').then(m => ({ default: m.CountingModule })));
const LocatorModule = lazy(() => import('./components/LocatorModule').then(m => ({ default: m.LocatorModule })));
const PendenciesModule = lazy(() => import('./components/PendenciesModule').then(m => ({ default: m.PendenciesModule })));
const AdminLogin = lazy(() => import('./components/AdminLogin').then(m => ({ default: m.AdminLogin })));
const AdminDashboard = lazy(() => import('./components/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const AdminManagementPanel = lazy(() => import('./components/AdminManagementPanel').then(m => ({ default: m.AdminManagementPanel })));
const AdminSettingsPanel = lazy(() => import('./components/AdminSettingsPanel').then(m => ({ default: m.AdminSettingsPanel })));
const AdminCompletePanel = lazy(() => import('./components/AdminCompletePanel').then(m => ({ default: m.AdminCompletePanel })));
const UpdateWheelsModule = lazy(() => import('./components/UpdateWheelsModule').then(m => ({ default: m.UpdateWheelsModule })));
const ConferenceModule = lazy(() => import('./components/ConferenceModule').then(m => ({ default: m.ConferenceModule })));
const HistoryModule = lazy(() => import('./components/HistoryModule').then(m => ({ default: m.HistoryModule })));
const RomaneioModule = lazy(() => import('./components/RomaneioModule').then(m => ({ default: m.RomaneioModule })));
const SCLoadOrderModule = lazy(() => import('./components/SCLoadOrderModule').then(m => ({ default: m.SCLoadOrderModule })));
const AdminRomaneioPanel = lazy(() => import('./components/AdminRomaneioPanel').then(m => ({ default: m.AdminRomaneioPanel })));
const AdminSpecsPanel = lazy(() => import('./components/AdminSpecsPanel').then(m => ({ default: m.AdminSpecsPanel })));
const AdminPriceTablePanel = lazy(() => import('./components/AdminPriceTablePanel').then(m => ({ default: m.AdminPriceTablePanel })));
const AdminPricesPanel = lazy(() => import('./components/AdminPricesPanel').then(m => ({ default: m.AdminPricesPanel })));
const StockInterno = lazy(() => import('./components/StockView').then(m => ({ default: m.StockInterno })));
const StockModule = lazy(() => import('./components/StockModule').then(m => ({ default: m.StockModule })));
const LabelsModule = lazy(() => import('./components/LabelsModule').then(m => ({ default: m.LabelsModule })));

type AppMode = 'menu' | 'stock' | 'counting' | 'locator' | 'pendencies' | 'sc-load-order' | 'cm-load-order' | 'update-wheels' | 'conference' | 'romaneio' | 'labels' | 'admin-login' | 'admin-dashboard' | 'admin-management' | 'admin-panel' | 'admin-history' | 'admin-settings' | 'admin-complete' | 'admin-romaneio' | 'admin-prices' | 'admin-specs' | 'admin-price-table';

// Endereço de cada tela. Todos com um único nível para continuar funcionando com base './'.
const ROUTES: Record<AppMode, string> = {
  'menu': '/',
  'stock': '/estoque',
  'counting': '/contagem',
  'locator': '/localizador',
  'pendencies': '/pendencias',
  'sc-load-order': '/pedido-sc',
  'cm-load-order': '/pedido-cm',
  'update-wheels': '/atualizar-rodas',
  'conference': '/conferencia',
  'romaneio': '/romaneio',
  'labels': '/etiquetas',
  'admin-login': '/admin',
  'admin-dashboard': '/admin-painel',
  'admin-management': '/admin-pendencias',
  'admin-panel': '/admin-tabela',
  'admin-history': '/admin-historico',
  'admin-settings': '/admin-ajustes',
  'admin-complete': '/pendencia-completa',
  'admin-romaneio': '/admin-romaneio',
  'admin-prices': '/admin-precos',
  'admin-specs': '/admin-fichas',
  'admin-price-table': '/admin-tabela-precos',
};

// Endereços antigos que continuam aceitos.
const ROUTE_ALIASES: Record<string, AppMode> = {
  '/pendencia': 'pendencies',
  '/p': 'pendencies',
  '/labels': 'labels',
};

// Telas admin que, abertas direto pelo endereço, pedem a senha.
// '/pendencia-completa' continua com acesso direto, como já era, e libera o painel
// (antes o "voltar" dela já levava ao painel admin sem senha).
const PROTECTED_ADMIN: AppMode[] = ['admin-dashboard', 'admin-management', 'admin-panel', 'admin-settings', 'admin-romaneio', 'admin-prices', 'admin-specs', 'admin-price-table'];
const ADMIN_UNLOCK_KEY = '@MK_ADMIN_UNLOCKED';
const HISTORY_BACK_KEY = '@MK_ADMIN_HISTORY_BACK';

type HistoryState = { mode: AppMode; prev: AppMode | null };

const normalizePath = (path: string) => {
  const clean = path.replace(/\/index\.html$/, '').replace(/\/+$/, '').toLowerCase();
  return clean === '' ? '/' : clean;
};

const modeFromPath = (path: string): AppMode | null => {
  const normalized = normalizePath(path);
  const found = (Object.keys(ROUTES) as AppMode[]).find(m => ROUTES[m] === normalized);
  if (normalized === STOCK_ONLY_PATH) return 'stock';
  return found ?? ROUTE_ALIASES[normalized] ?? null;
};

const isAdminUnlocked = () => sessionStorage.getItem(ADMIN_UNLOCK_KEY) === '1';

// Link de consulta para quem é de fora: a aba aberta por /consulta fica presa no Estoque
// (sem menu; outro endereço digitado nessa aba volta para o Estoque).
// A trava vale só para aquela aba (sessionStorage): abrir o app pelo endereço normal,
// em outra aba ou depois de fechar, funciona inteiro. A senha admin também solta a aba.
// Não é segurança de verdade (não há login): só esconde as outras áreas.
const STOCK_ONLY_PATH = '/consulta';
const STOCK_ONLY_KEY = '@MK_STOCK_ONLY';
// Versão anterior prendia o aparelho inteiro; solta quem ficou preso.
localStorage.removeItem(STOCK_ONLY_KEY);
if (normalizePath(window.location.pathname) === STOCK_ONLY_PATH) sessionStorage.setItem(STOCK_ONLY_KEY, '1');
const isStockOnly = () => sessionStorage.getItem(STOCK_ONLY_KEY) === '1';
const routeOf = (mode: AppMode) => (mode === 'stock' && isStockOnly() ? STOCK_ONLY_PATH : ROUTES[mode]);

const guard = (mode: AppMode): AppMode => {
  if (isStockOnly()) return mode === 'admin-login' ? mode : 'stock';
  if (mode === 'admin-complete') sessionStorage.setItem(ADMIN_UNLOCK_KEY, '1');
  return PROTECTED_ADMIN.includes(mode) && !isAdminUnlocked() ? 'admin-login' : mode;
};

const readState = (): HistoryState | null => {
  const st = window.history.state as HistoryState | null;
  return st && typeof st.mode === 'string' && st.mode in ROUTES ? st : null;
};

// Quem entra por /consulta (de fora) continua com o carregando neutro
const ModuleLoading = () => !isStockOnly() ? <LogoCarregando tela /> : (
  <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
    <div className="w-10 h-10 rounded-full border-4 border-slate-200 dark:border-slate-800 border-t-indigo-500 animate-spin" />
  </div>
);

const getInitialMode = (): AppMode => {
  const fromState = readState()?.mode;
  return guard(fromState ?? modeFromPath(window.location.pathname) ?? 'menu');
};

export default function App() {
  const [mode, setMode] = useState<AppMode>(getInitialMode);
  const [adminHistoryBackMode, setAdminHistoryBackMode] = useState<'admin-management' | 'admin-complete'>(
    () => (sessionStorage.getItem(HISTORY_BACK_KEY) === 'admin-complete' ? 'admin-complete' : 'admin-management')
  );

  // Abre a tela nova criando uma entrada no histórico (o voltar do celular retorna aqui).
  const navigate = useCallback((to: AppMode, opts: { replace?: boolean } = {}) => {
    const target = guard(to);
    const current = readState();
    const state: HistoryState = {
      mode: target,
      prev: opts.replace ? current?.prev ?? null : current?.mode ?? null,
    };
    const url = routeOf(target) + window.location.search;
    if (opts.replace) window.history.replaceState(state, '', url);
    else window.history.pushState(state, '', url);
    setMode(target);
  }, []);

  // Botão "voltar" dos módulos: se a tela anterior no histórico é o destino, volta de verdade;
  // senão troca a entrada atual, para não empilhar telas repetidas.
  const goBack = useCallback((to: AppMode) => {
    if (readState()?.prev === to) {
      window.history.back();
    } else {
      navigate(to, { replace: true });
    }
  }, [navigate]);

  // Primeira carga: grava a tela atual no histórico e corrige endereços desconhecidos.
  useEffect(() => {
    const current = readState();
    window.history.replaceState(
      { mode, prev: current?.prev ?? null } satisfies HistoryState,
      '',
      routeOf(mode) + window.location.search
    );

    const onPopState = () => {
      const st = readState();
      const next = guard(st?.mode ?? modeFromPath(window.location.pathname) ?? 'menu');
      if (next !== st?.mode) {
        window.history.replaceState({ mode: next, prev: st?.prev ?? null } satisfies HistoryState, '', routeOf(next));
      }
      setMode(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tema e overrides de fotos globais
  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else if (savedTheme === 'light') {
      document.documentElement.classList.remove('dark');
    }

    // Fotos cadastradas (pneus e correções): abre com as da última visita e atualiza quando a nuvem responde
    const PHOTO_CACHE = '@MKR_PHOTO_OVERRIDES';
    (async () => {
      const { setPhotoOverrides } = await import('./utils/photoUtils');
      let antes = '';
      try {
        antes = localStorage.getItem(PHOTO_CACHE) || '';
        const guardadas = JSON.parse(antes || 'null');
        if (Array.isArray(guardadas) && guardadas.length) setPhotoOverrides(guardadas);
      } catch { /* cache inválido: espera a nuvem */ }
      const overrides = await getPhotoOverrides();
      if (!overrides?.length) return;
      const json = JSON.stringify(overrides);
      if (json === antes) return;
      try { localStorage.setItem(PHOTO_CACHE, json); } catch { /* sem espaço */ }
      setPhotoOverrides(overrides);
    })();
    getExtraPhotos().then(async rows => {
      if (!rows.length) return;
      const { setExtraPhotos } = await import('./utils/photoUtils');
      setExtraPhotos(rows);
    });
  }, []);

  // Reset scroll on view change
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [mode]);

  const openAdminHistory = (from: 'admin-management' | 'admin-complete') => {
    setAdminHistoryBackMode(from);
    sessionStorage.setItem(HISTORY_BACK_KEY, from);
    navigate('admin-history');
  };

  const backToMenu = () => goBack('menu');
  const openFromMenu = (m: ShellMode) => (m === 'menu' ? backToMenu() : navigate(m));
  // Dentro da Administração, o menu leva ao painel, sem pedir a senha de novo
  const openFromAdmin = (m: ShellMode) => (m === 'admin-login' ? goBack('admin-dashboard') : openFromMenu(m));

  const renderScreen = () => {
    switch (mode) {
      case 'menu':
        return <HomeMenu onSelectMode={(m) => navigate(m)} />;
      case 'locator':
        return <LocatorModule onBackToMenu={backToMenu} onNavigate={openFromMenu} />;
      case 'pendencies':
        return <PendenciesModule onBackToMenu={backToMenu} onNavigate={openFromMenu} />;
      case 'sc-load-order':
      case 'cm-load-order':
        return <SCLoadOrderModule origem={mode === 'cm-load-order' ? 'CM' : 'SC'} onBack={() => goBack('romaneio')} onNavigate={openFromMenu} />;
      case 'update-wheels':
        return <UpdateWheelsModule onBackToMenu={backToMenu} onNavigate={openFromMenu} />;
      case 'conference':
        return <ConferenceModule onBackToMenu={backToMenu} onNavigate={openFromMenu} />;
      case 'admin-login':
        return (
          <AdminLogin
            onLogin={() => {
              sessionStorage.removeItem(STOCK_ONLY_KEY);
              sessionStorage.setItem(ADMIN_UNLOCK_KEY, '1');
              navigate('admin-dashboard', { replace: true });
            }}
            onNavigate={openFromMenu}
            semMenu={isStockOnly()}
            onBack={() => (isStockOnly() ? navigate('stock', { replace: true }) : backToMenu())}
          />
        );
      case 'admin-dashboard':
        return (
          <AdminDashboard
            onNavigate={openFromAdmin}
            onSelectModule={(mod) => {
              if (mod === 'pendencies') navigate('admin-management');
              if (mod === 'settings') navigate('admin-settings');
              if (mod === 'complete') navigate('admin-complete');
              if (mod === 'romaneio') navigate('admin-romaneio');
              if (mod === 'prices') navigate('admin-prices');
              if (mod === 'specs') navigate('admin-specs');
              if (mod === 'price-table') navigate('admin-price-table');
            }}
            onLogout={() => {
              sessionStorage.removeItem(ADMIN_UNLOCK_KEY);
              goBack('menu');
            }}
          />
        );
      case 'admin-prices':
        return <AdminPricesPanel onBack={() => goBack('admin-dashboard')} onNavigate={openFromAdmin} />;
      case 'admin-price-table':
        return <AdminPriceTablePanel onBack={() => goBack('admin-dashboard')} onNavigate={openFromAdmin} />;
      case 'admin-specs':
        return <AdminSpecsPanel onBack={() => goBack('admin-dashboard')} onNavigate={openFromAdmin} />;
      case 'admin-romaneio':
        return <AdminRomaneioPanel onBack={() => goBack('admin-dashboard')} onNavigate={openFromAdmin} />;
      case 'romaneio':
        return <RomaneioModule onBackToMenu={backToMenu} onOpenSCOrder={() => navigate('sc-load-order')} onOpenCMOrder={() => navigate('cm-load-order')} onNavigate={openFromMenu} />;
      case 'stock':
        return isStockOnly()
          ? <StockModule onBackToMenu={backToMenu} standalone />
          : <StockInterno onBackToMenu={backToMenu} onNavigate={openFromMenu} />;
      case 'labels':
        return <LabelsModule onBackToMenu={backToMenu} onNavigate={openFromMenu} />;
      case 'admin-management':
        return (
          <AdminManagementPanel
            onNavigate={openFromAdmin}
            onBack={() => goBack('admin-dashboard')}
            onViewTable={() => navigate('admin-panel')}
            onViewHistory={() => openAdminHistory('admin-management')}
          />
        );
      case 'admin-history':
        return <HistoryModule onBack={() => goBack(adminHistoryBackMode)} onNavigate={openFromAdmin} />;
      case 'admin-panel':
        return <PendenciesModule onBackToMenu={() => goBack('admin-management')} onNavigate={openFromMenu} isAdmin={true} />;
      case 'admin-settings':
        return <AdminSettingsPanel onBack={() => goBack('admin-dashboard')} onNavigate={openFromAdmin} />;
      case 'admin-complete':
        return (
          <AdminCompletePanel
            onNavigate={openFromAdmin}
            onBack={() => goBack('admin-dashboard')}
            onViewHistory={() => openAdminHistory('admin-complete')}
          />
        );
      case 'counting':
      default:
        return <CountingModule onBackToMenu={backToMenu} onNavigate={openFromMenu} />;
    }
  };

  return <>
    <Suspense fallback={<ModuleLoading />}>{renderScreen()}</Suspense>
    {!isStockOnly() && <Abertura />}
  </>;
}
