import React, { forwardRef } from 'react';
import { GroupedReading, Origin } from '../types';
import { getWheelPhotoDetails } from '../utils/photoUtils';

// Imagem da contagem pensada para o celular/WhatsApp: cards grandes, quantidade em destaque.
// Paleta da empresa: branco, cinza, preto e vermelho.
// O layout antigo (tabela) continua em ExportTable e pode ser escolhido em Ajustes.

export const EXPORT_CARDS_WIDTH = 640;

const BLACK = '#111111';
const RED = '#d71920';
const GRAY_TEXT = '#6b7280';
const GRAY_LINE = '#e5e7eb';
const GRAY_BG = '#f3f4f6';

const ORIGIN_LABEL: Record<string, string> = {
  'DEVOLUÇÃO': 'Devolução',
  'SC': 'SC · Santa Catarina',
  'RS': 'RS · Rio Grande do Sul',
  'CM': 'CM · Campinas',
  'POLIMENTO': 'Polimento',
  'AVULSA': 'Entrada Avulsa',
};

/** Ordena juntando o mesmo modelo e, dentro dele, aro menor primeiro. */
export function sortForWhatsapp(items: GroupedReading[]): GroupedReading[] {
  const key = (item: GroupedReading) => {
    const desc = item.descricao.toUpperCase();
    const model = desc.split(/\s+/)[0];
    const aro = Number(desc.match(/(\d{2})X/)?.[1] ?? 99);
    return { model, aro, desc };
  };
  return [...items].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    // não cadastrados vão para o fim
    if (a.found !== b.found) return a.found ? -1 : 1;
    return ka.model.localeCompare(kb.model) || ka.aro - kb.aro || ka.desc.localeCompare(kb.desc);
  });
}

interface ExportCardsProps {
  groupedData: GroupedReading[];
  origin: Origin | null;
  client?: string;
  personLabel?: string | null;
  totalUnique: number;
  totalReadings: number;
  totalVolumes: number;
  page?: number;
  totalPages?: number;
  /** Estoque atual no sistema (antes de dar entrada no que chegou). */
  stockBefore: (codigo: string) => number | undefined;
}

export const ExportCards = forwardRef<HTMLDivElement, ExportCardsProps>(
  ({ groupedData, origin, client, personLabel, totalUnique, totalReadings, totalVolumes, page, totalPages, stockBefore }, ref) => {
    const originLabel = ORIGIN_LABEL[origin ?? ''] ?? origin ?? '';
    const now = new Date();
    const rawDate = now.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
    const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
    const timeLabel = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    return (
      <div
        ref={ref}
        style={{
          position: 'absolute',
          left: '-9999px',
          top: '0',
          width: `${EXPORT_CARDS_WIDTH}px`,
          backgroundColor: '#ffffff',
          fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif',
          color: BLACK,
        }}
      >
        {/* Cabeçalho preto com detalhe vermelho */}
        <div style={{ backgroundColor: BLACK, color: '#ffffff', padding: '22px 26px 18px', borderBottom: `5px solid ${RED}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: '30px', fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1.05 }}>
              Chegou hoje
            </div>
            <div style={{ fontSize: '15px', fontWeight: 900, letterSpacing: '0.18em' }}>MKR</div>
          </div>
          <div style={{ marginTop: '8px', fontSize: '18px', fontWeight: 800 }}>
            {originLabel}
            {personLabel && client ? <span style={{ fontWeight: 600, color: '#d1d5db' }}> · {client}</span> : null}
          </div>
          <div style={{ marginTop: '4px', fontSize: '14px', fontWeight: 600, color: '#9ca3af' }}>
            {dateLabel}
            {totalPages && totalPages > 1 ? ` · parte ${page} de ${totalPages}` : ''}
          </div>
        </div>

        {/* Cards */}
        <div style={{ padding: '14px 18px 6px', backgroundColor: GRAY_BG }}>
          {groupedData.map((item) => {
            const photo = getWheelPhotoDetails(item.descricao, item.codigo);
            const before = stockBefore(item.codigo);
            const hasStock = item.found && before !== undefined && Number.isFinite(before);
            const stockNow = hasStock ? Math.max(0, before as number) + item.quantidade : 0;

            return (
              <div
                key={item.codigo}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '16px',
                  backgroundColor: '#ffffff',
                  border: `2px solid ${item.found ? GRAY_LINE : RED}`,
                  borderRadius: '18px',
                  padding: '12px 16px 12px 12px',
                  marginBottom: '10px',
                }}
              >
                <div style={{
                  width: '92px', height: '92px', flexShrink: 0, borderRadius: '14px', overflow: 'hidden',
                  backgroundColor: GRAY_BG, display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {item.found && !photo.isPlaceholder ? (
                    <img
                      src={photo.url}
                      alt=""
                      crossOrigin="anonymous"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    />
                  ) : (
                    <span style={{ fontSize: '11px', fontWeight: 700, color: item.found ? '#9ca3af' : RED }}>
                      {item.found ? 'SEM FOTO' : '???'}
                    </span>
                  )}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  {item.found ? (
                    <div style={{ fontSize: '21px', fontWeight: 900, lineHeight: 1.2, color: BLACK }}>
                      {item.descricao}
                    </div>
                  ) : (
                    <>
                      <div style={{ fontSize: '18px', fontWeight: 900, color: RED }}>Não cadastrado no estoque</div>
                      <div style={{ fontSize: '13px', fontWeight: 600, color: GRAY_TEXT, fontFamily: 'monospace', marginTop: '2px' }}>
                        {item.codigo}
                      </div>
                    </>
                  )}
                  {hasStock && (
                    <div style={{ fontSize: '14px', fontWeight: 600, color: GRAY_TEXT, marginTop: '6px' }}>
                      Estoque agora: <span style={{ fontWeight: 900, color: BLACK }}>{stockNow}</span>
                    </div>
                  )}
                </div>

                <div style={{
                  flexShrink: 0, minWidth: '76px', textAlign: 'center', backgroundColor: GRAY_BG,
                  borderRadius: '14px', padding: '8px 10px',
                }}>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: GRAY_TEXT, marginBottom: '2px' }}>chegou</div>
                  <div style={{ fontSize: '40px', fontWeight: 900, lineHeight: 1, color: BLACK }}>{item.quantidade}</div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Rodapé com totais */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '14px 26px 18px', backgroundColor: GRAY_BG, borderTop: `1px solid ${GRAY_LINE}`,
        }}>
          <div style={{ fontSize: '18px', fontWeight: 900, color: BLACK }}>
            {totalReadings} {totalReadings === 1 ? 'roda' : 'rodas'}
            <span style={{ fontWeight: 600, color: GRAY_TEXT }}> · {totalUnique} {totalUnique === 1 ? 'modelo' : 'modelos'}</span>
          </div>
          <div style={{ fontSize: '12px', fontWeight: 600, color: '#9ca3af', textAlign: 'right' }}>
            {totalVolumes} {totalVolumes === 1 ? 'caixa' : 'caixas'} · {timeLabel}
          </div>
        </div>
      </div>
    );
  }
);

ExportCards.displayName = 'ExportCards';
