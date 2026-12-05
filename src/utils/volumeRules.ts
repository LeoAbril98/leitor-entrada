// Regra de volumes (caixas): medidas que vão 2 rodas por caixa.
// Configurável em Ajustes (menu inicial); guardada neste aparelho.

const STORAGE_KEY = '@MK_VOLUME_DOUBLE_BOX_RULES';
export const DEFAULT_DOUBLE_BOX_RULES = ['13X', '14X', '15X6'];

let cache: string[] | null = null;

export function getDoubleBoxRules(): string[] {
  if (cache) return cache;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    const parsed = saved ? JSON.parse(saved) : null;
    cache = Array.isArray(parsed) ? parsed.filter((r): r is string => typeof r === 'string' && r.trim() !== '') : DEFAULT_DOUBLE_BOX_RULES;
  } catch {
    cache = DEFAULT_DOUBLE_BOX_RULES;
  }
  return cache;
}

export function saveDoubleBoxRules(rules: string[]) {
  const clean = Array.from(new Set(rules.map(r => r.trim().toUpperCase().replace(/\s+/g, '')).filter(Boolean)));
  cache = clean;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  return clean;
}

export function resetDoubleBoxRules() {
  cache = null;
  localStorage.removeItem(STORAGE_KEY);
  return getDoubleBoxRules();
}

/** true quando a roda (descrição + código) vai 2 por caixa. */
export function isDoubleBox(text: string): boolean {
  const upper = text.toUpperCase();
  return getDoubleBoxRules().some(rule => upper.includes(rule));
}

/** Quantidade de caixas para N rodas desse item. */
export function boxCount(text: string, quantidade: number): number {
  return isDoubleBox(text) ? Math.ceil(quantidade / 2) : quantidade;
}
