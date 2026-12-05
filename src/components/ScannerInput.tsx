import React, { forwardRef } from 'react';
import { Barcode } from 'lucide-react';

interface ScannerInputProps {
    value: string;
    onChange: (value: string) => void;
    onSubmit: (e: React.FormEvent) => void;
    placeholder?: string;
}

export const ScannerInput = forwardRef<HTMLInputElement, ScannerInputProps>(
    ({ value, onChange, onSubmit, placeholder = 'Leia ou digite o código...' }, ref) => {
        return (
            <form onSubmit={onSubmit} className="relative flex gap-2">
                <div className="relative flex-1">
                    <div className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                        <Barcode className="w-6 h-6" />
                    </div>
                    <input
                        ref={ref}
                        type="text"
                        value={value}
                        onChange={(e) => onChange(e.target.value)}
                        placeholder={placeholder}
                        className="w-full h-16 pl-14 pr-4 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-2xl text-xl font-mono scanner-input transition-all shadow-sm"
                        autoComplete="off"
                    />
                </div>
            </form>
        );
    }
);
ScannerInput.displayName = 'ScannerInput';
