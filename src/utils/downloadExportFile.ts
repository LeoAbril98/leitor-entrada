export function downloadExportFile(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Dar tempo para o navegador iniciar o download antes de liberar o arquivo.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
