import React, { useState } from 'react';
import { KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { cn } from '../utils';
import { AppShell, ShellMode } from './ui/AppShell';
import { Campo, Topo } from './ui/campos';
import { Avisos } from './ui/parts';

interface AdminLoginProps {
    onLogin: () => void;
    onBack: () => void;
    onNavigate: (mode: ShellMode) => void;
    /** Aba de consulta: sem menu, só a senha e o voltar */
    semMenu?: boolean;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onLogin, onBack, onNavigate, semMenu }) => {
    const [password, setPassword] = useState("");
    const [isError, setIsError] = useState(false);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        // Senha simples como solicitado
        if (password === 'admin123') {
            toast.success("Administração liberada");
            onLogin();
        } else {
            setIsError(true);
            toast.error("Senha incorreta");
            setTimeout(() => setIsError(false), 500);
        }
    };

    const tela = (
        <>
            <Topo titulo="Administração" texto="Só para quem tem a senha" onBack={onBack} voltar="Voltar" dentro={semMenu} />
            <form className="mk-lg" onSubmit={handleSubmit}>
                <span><Lock size={38} /></span>
                <h2>Área da administração</h2>
                <Campo nome="Senha" icon={KeyRound} type="password" autoFocus value={password} onChange={setPassword}
                    placeholder="Digite a senha" className={cn(isError && 'mk-treme')} />
                <button type="submit" className="mk-go"><ShieldCheck size={21} />Entrar</button>
            </form>
        </>
    );

    return (
        <>
            <Avisos />
            {semMenu ? <div className="mk"><main className="mk-main">{tela}</main></div>
                : <AppShell active="admin-login" onNavigate={onNavigate}>{tela}</AppShell>}
        </>
    );
};
