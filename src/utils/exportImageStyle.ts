// Modelo da imagem exportada na Contagem. "nova" = cards para celular; "classica" = tabela antiga.
export type ExportImageStyle = 'nova' | 'classica';

const STORAGE_KEY = '@MK_EXPORT_IMAGE_STYLE';

export function getExportImageStyle(): ExportImageStyle {
  return localStorage.getItem(STORAGE_KEY) === 'classica' ? 'classica' : 'nova';
}

export function setExportImageStyle(style: ExportImageStyle) {
  localStorage.setItem(STORAGE_KEY, style);
}
