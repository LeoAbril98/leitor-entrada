import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

/**
 * false: preços e quantidades abertos sem login (temporário, para mostrar).
 * Para voltar a exigir: true aqui e rodar de novo supabase/precos_protegidos.sql.
 * A tela Preços do admin (edição) pede login sempre.
 */
export const LOGIN_OBRIGATORIO = false;

/**
 * Login da equipe (Supabase Auth, e-mail e senha). O aparelho fica logado até tocar em Sair.
 * undefined enquanto lê a sessão guardada; null sem login.
 */
export function useSession() {
    const [session, setSession] = useState<Session | null | undefined>(undefined);
    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => setSession(data.session));
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
        return () => subscription.unsubscribe();
    }, []);
    return session;
}

export async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (!error) return null;
    if (/invalid login|invalid credentials/i.test(error.message)) return 'E-mail ou senha incorretos';
    if (/fetch|network/i.test(error.message)) return 'Sem conexão. Tente de novo.';
    return 'Não foi possível entrar. Tente de novo.';
}

export const signOut = () => supabase.auth.signOut();
