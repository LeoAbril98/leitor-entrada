import React, { forwardRef } from 'react';
import { RotateCcw, Sparkles, PackagePlus } from 'lucide-react';
import { GroupedReading, Origin } from '../types';
import { getWheelPhotoDetails } from '../utils/photoUtils';
import { MkrLogo } from './MkrLogo';
import { FlagSC, FlagRS } from './StateFlags';
import { FlagCM } from './FlagCM';

// Imagem da contagem pensada para o celular/WhatsApp: cards grandes, quantidade em destaque.
// Paleta da empresa: branco, cinza, preto e vermelho.
// O layout antigo (tabela) continua em ExportTable e pode ser escolhido em Ajustes.

export const EXPORT_CARDS_WIDTH = 640;

const BLACK = '#111111';
const RED = '#d71920';
const GRAY_TEXT = '#6b7280';
const GRAY_LINE = '#e5e7eb';
const GRAY_BG = '#f3f4f6';

type FlagComponent = React.FC<{ className?: string }>;
type IconComponent = React.FC<{ size?: number; strokeWidth?: number; color?: string }>;

// De onde vieram as rodas: estados/filiais mostram a bandeira; as demais origens, um ícone.
const ORIGIN_INFO: Record<string, { code?: string; name: string; flag?: FlagComponent; icon?: IconComponent }> = {
  'SC': { code: 'SC', name: 'Santa Catarina', flag: FlagSC },
  'RS': { code: 'RS', name: 'Rio Grande do Sul', flag: FlagRS },
  'CM': { code: 'CM', name: 'Campinas', flag: FlagCM },
  'DEVOLUÇÃO': { name: 'Devolução', icon: RotateCcw },
  'POLIMENTO': { name: 'Polimento', icon: Sparkles },
  'AVULSA': { name: 'Entrada Avulsa', icon: PackagePlus },
};

/** Bloco "Origem" do cabeçalho: bandeira (ou ícone) + nome em destaque. */
function OriginBadge({ origin, client }: { origin: Origin | null; client?: string }) {
  if (!origin) return null;
  const info = ORIGIN_INFO[origin] ?? { name: origin };
  const Flag = info.flag;
  const Icon = info.icon;
  return (
    <div style={{
      marginTop: '14px', display: 'flex', alignItems: 'center', gap: '14px',
      backgroundColor: '#1d1d1d', border: '1px solid #2e2e2e', borderRadius: '16px', padding: '12px 16px',
    }}>
      {Flag ? (
        <div style={{
          width: '60px', height: '42px', flexShrink: 0, borderRadius: '7px', overflow: 'hidden',
          border: '2px solid #ffffff', boxShadow: '0 2px 6px rgba(0,0,0,0.45)', display: 'flex',
        }}>
          <Flag className="w-full h-full rounded-none shadow-none" />
        </div>
      ) : Icon ? (
        <div style={{
          width: '46px', height: '46px', flexShrink: 0, borderRadius: '12px', backgroundColor: RED,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Icon size={26} strokeWidth={2.4} color="#ffffff" />
        </div>
      ) : null}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.18em', color: '#9ca3af', textTransform: 'uppercase' }}>
          Origem
        </div>
        <div style={{ fontSize: '24px', fontWeight: 900, lineHeight: 1.1, color: '#ffffff', marginTop: '2px', whiteSpace: 'nowrap' }}>
          {info.name}
          {info.code ? <span style={{ fontWeight: 800, color: RED, marginLeft: '8px', fontSize: '18px' }}>{info.code}</span> : null}
        </div>
        {client ? (
          <div style={{ fontSize: '14px', fontWeight: 600, color: '#d1d5db', marginTop: '3px' }}>{client}</div>
        ) : null}
      </div>
    </div>
  );
}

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
            <div style={{ fontSize: '30px', fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1.05, whiteSpace: 'nowrap' }}>
              Chegou hoje
            </div>
            <MkrLogo height={30} color="#ffffff" />
          </div>
          <div style={{ marginTop: '6px', fontSize: '14px', fontWeight: 600, color: '#9ca3af' }}>
            {dateLabel}
            {totalPages && totalPages > 1 ? ` · parte ${page} de ${totalPages}` : ''}
          </div>
          <OriginBadge origin={origin} client={personLabel && client ? client : undefined} />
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
                    <div style={{ fontSize: '14px', fontWeight: 600, color: GRAY_TEXT, marginTop: '6px', whiteSpace: 'nowrap' }}>
                      Estoque agora: <span style={{ fontWeight: 900, color: BLACK }}>{stockNow}</span>
                    </div>
                  )}
                </div>

                <div style={{
                  flexShrink: 0, minWidth: '76px', textAlign: 'center', backgroundColor: GRAY_BG,
                  borderRadius: '14px', padding: '8px 10px',
                }}>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: GRAY_TEXT, marginBottom: '2px', whiteSpace: 'nowrap' }}>chegou</div>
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
          {/* nowrap: o dom-to-image copia larguras calculadas e o texto pode sair 1px mais largo,
              quebrando a linha e ficando cortado (acontecia com "1 roda · 1 modelo"). */}
          <div style={{ fontSize: '18px', fontWeight: 900, color: BLACK, whiteSpace: 'nowrap' }}>
            {totalReadings} {totalReadings === 1 ? 'roda' : 'rodas'}
            <span style={{ fontWeight: 600, color: GRAY_TEXT }}> · {totalUnique} {totalUnique === 1 ? 'modelo' : 'modelos'}</span>
          </div>
          <div style={{ fontSize: '12px', fontWeight: 600, color: '#9ca3af', textAlign: 'right', whiteSpace: 'nowrap', marginLeft: '12px' }}>
            {totalVolumes} {totalVolumes === 1 ? 'caixa' : 'caixas'} · {timeLabel}
          </div>
        </div>
      </div>
    );
  }
);

ExportCards.displayName = 'ExportCards';
