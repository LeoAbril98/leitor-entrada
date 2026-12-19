/**
 * Acabamentos das rodas MKR pela sigla do código.
 *
 * O código é: modelo + aro + tala + sigla da furação (4A = 4x98, 4B = 4x100…) + ET
 * (às vezes com uma letra antes: A = anel, U = específica) + sigla do acabamento.
 * Lendo de trás para frente, as letras do fim até o primeiro número são o acabamento:
 *   S561660B5D35B → B (BLACK)      C91540B410P → P (POLIDA)
 *
 * A descrição do sistema escreve o mesmo acabamento de vários jeitos (BLACK DIAM, BLACK DIA,
 * "A BLACK DIAMOND"…); a sigla do código não. Tabela tirada do relatório RGM568 (coluna
 * Acabamento × fim do código), dez/2026.
 */
export const FINISH_NAMES: Record<string, string> = {
    P: 'POLIDA',
    BRUTA: 'BRUTA',
    B: 'BLACK',
    BG: 'BLACK GLOSS',
    BF: 'BLACK FOSCO',
    BD: 'BLACK DIAMOND',
    BDS: 'BLACK DIAMOND SMOKE',
    BFD: 'BLACK FOSCO DIAMOND',
    FBD: 'FACE BLACK DIAMOND',
    LBD: 'LIP BLACK DIAMOND',
    LBF: 'LIP BLACK FOSCO',
    D: 'DIAMOND',
    HD: 'HYPER DIAMOND',
    HG: 'HYPER GLOSS',
    HB: 'HYPER BLACK',
    HS: 'HYPER SILVER',
    SS: 'SILVER STAR',
    SD: 'SILVER DIAMOND',
    GS: 'GLOSS SHADOW',
    GL: 'GLOSS',
    GB: 'GRAPHITE BRILHANTE',
    GF: 'GRAPHITE FOSCO',
    GD: 'GRAPHITE DIAMOND',
    GDC: 'GRAPHITE DIAMOND CLARO',
    GDE: 'GRAPHITE DIAMOND ESCURO',
    GFD: 'GRAPHITE FOSCO DIAMOND',
    FGF: 'GRAPHITE FOSCO BORDA PRETA',
    GV: 'GOLD',
    GVL: 'GOLD BORDA DIAMANTADA',
    GBL: 'GOLD BLACK LIP',
    DD: 'DOURADA DIAMANTADA',
    OV: 'OURO VELHO',
    OVF: 'OURO VELHO FOSCO',
    LVD: 'VERMELHA BORDA DIAMANTADA',
    CR: 'CROMADA',
    BRONZE: 'BRONZE FOSCO',
    BZF: 'BRONZE FOSCO',
    BZ: 'BRONZE',
};

/** Siglas cadastradas diferente para o mesmo acabamento (erro de cadastro): valem como a da direita */
const SAME_FINISH: Record<string, string> = { OURO: 'OV' };

// 'C09' e 'C9' são o mesmo modelo
const compactModel = (model: string) => model.toUpperCase().trim().replace(/^([A-Z]+)0+(\d)/, '$1$2');

/**
 * Sigla do acabamento pelo fim do código, ou '' se o código não termina numa sigla conhecida.
 * Com o modelo, só confia em código que começa por ele (códigos de outras marcas seguem outro padrão).
 */
export function finishFromCode(codigo?: string, model?: string): string {
    const code = String(codigo || '').toUpperCase().trim();
    if (!code) return '';
    if (model && !code.startsWith(compactModel(model)) && !code.startsWith(model.toUpperCase().trim())) return '';
    const found = code.match(/\d([A-Z]+)$/)?.[1] || '';
    const sigla = SAME_FINISH[found] || found;
    return FINISH_NAMES[sigla] ? sigla : '';
}

/** Marca "F.L" no fim da descrição (F.L, FL, F.L*): o card mantém, depois do acabamento */
export const hasFL = (descricao: string) => /\bF\.?\s?L\.?\*?\s*$/i.test(descricao.trim());
