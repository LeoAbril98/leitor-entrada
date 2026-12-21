/**
 * Pneus do relatório "ESTOQUE PNEUS" do sistema (RGM568): nome como o relatório escreve
 * (coluna Medida) e marca. O PDF de pneus usa este nome, nesta ordem, no lugar da descrição
 * do cadastro. Pneu novo fora desta lista sai com a descrição do cadastro.
 * foto: tirada do PDF do sistema, para os que não têm foto cadastrada no app.
 */
export const TIRE_REPORT: Record<string, { nome: string; marca: string; foto?: string }> = {
    'LING000092': { nome: '125/70R19 TEMPORÁRIO', marca: 'LINGLONG' },
    'LING000037': { nome: '125/80R17 TEMPORÁRIO', marca: 'LINGLONG' },
    'LING000078': { nome: '135/90R17 TEMPORÁRIO', marca: 'LINGLONG' },
    'LEAO000002': { nome: '155/80R19 TEMPORÁRIO', marca: 'LINGLONG', foto: '/pneus/relatorio/LEAO000002.webp' },
    'LING000038': { nome: '165/40R17 GREEN-MAX', marca: 'LINGLONG' },
    'NA0018': { nome: '165/80R15 87T NA1 WR FAIXA BRANCA', marca: 'NANKANG', foto: '/pneus/relatorio/NA0018.webp' },
    'ROADC000157': { nome: '175/75R13 RA 1100 ROADCRUZA LETRA BRANCA', marca: 'ROADCRUZA' },
    'NA003': { nome: '175/80R13 86S N-605 WR FAIXA BRANCA', marca: 'NANKANG' },
    'NA0002': { nome: '205/60R15 91H XR-611 WL LETRA BRANCA G/T', marca: 'NANKANG' },
    'NA0019': { nome: '205/70R14 98T NA1 WR FAIXA BRANCA', marca: 'NANKANG', foto: '/pneus/relatorio/NA0019.webp' },
    'NA0001': { nome: '215/60R 14 91H RX-615 LETRA BRANCA G/T', marca: 'NANKANG' },
    'NA004': { nome: '215/60R15 94H N-729 WL LETRAS BRANCAS', marca: 'NANKANG' },
    'NA000007': { nome: '215/70R15 98HN 605 FAIXA BRANCA', marca: 'NANKANG', foto: '/pneus/relatorio/NA000007.webp' },
    'NA006': { nome: '225/60R14 94H N729 WL LETRAS BRANCAS', marca: 'NANKANG' },
    'NA001': { nome: '225/60R15 96V XR611 WL LETRA BRANCA G/T', marca: 'NANKANG' },
    'NA0007': { nome: '225/70R15 100H N-605 WR FAIXA BRANCA', marca: 'NANKANG' },
    'NA000026': { nome: '225/70R15 CW20 FAIXA MAIS LARGA', marca: 'NANKANG' },
    'NA0000007': { nome: '235/60R14 96H N729 WL LETRAS BRANCAS', marca: 'NANKANG' },
    'NA008': { nome: '235/60R15 98H N729 WL LETRAS BRANCAS', marca: 'NANKANG' },
    'NA009': { nome: '245/60R14 98H N729 WL LETRAS BRANCAS', marca: 'NANKANG' },
    'NA0010': { nome: '255/60R15 102H N729 WL LETRAS BRANCAS', marca: 'NANKANG' },
    'ROADC000158': { nome: '275/40R22 RA1100 ROADCRUZA', marca: 'ROADCRUZA' },
    'NA000028': { nome: '275/60R15 N-729 WL LETRAS BRANCAS', marca: 'NANKANG' },
    'NA0017': { nome: '295/30R26 107W', marca: 'DURABLE' },
    'NA0011': { nome: '295/50R15 108H N729 WL LETRAS BRANCAS', marca: 'NANKANG', foto: '/pneus/relatorio/NA0011.webp' },
};
