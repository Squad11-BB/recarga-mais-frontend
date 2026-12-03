import { useEffect, useMemo } from 'react'
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Coordenada } from '../../services/contratos'
import estilos from './MapaBase.module.css'

const URL_TILES =
  (import.meta.env.VITE_MAPA_TILES as string | undefined) ??
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

/** Marco Zero, Recife: onde o mapa abre quando o ponto ainda não tem local. */
const CENTRO_PADRAO: Coordenada = { lat: -8.0631, lng: -34.8711 }

const PIN = L.divIcon({
  className: estilos.marcador,
  html: `<svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7z" fill="#FCDF30" stroke="#0F1B2D" stroke-width="1.6"/><circle cx="12" cy="9" r="2.6" fill="#0F1B2D"/></svg>`,
  iconSize: [34, 34],
  iconAnchor: [17, 34],
})

const arredondar = (c: { lat: number; lng: number }): Coordenada => ({
  lat: Math.round(c.lat * 1e6) / 1e6,
  lng: Math.round(c.lng * 1e6) / 1e6,
})

function AoClicar({ aoMudar }: { aoMudar(c: Coordenada): void }) {
  useMapEvents({ click: (e) => aoMudar(arredondar(e.latlng)) })
  return null
}

/** Centraliza no ponto quando ele muda por fora (por exemplo, digitado nos campos). */
function Acompanhar({ valor }: { valor: Coordenada | null }) {
  const mapa = useMap()
  useEffect(() => {
    if (valor && !mapa.getBounds().contains(valor)) mapa.panTo(valor)
  }, [mapa, valor])
  return null
}

/**
 * Mapa para marcar onde fica o ponto: clique no mapa ou arraste o pino.
 * Quem não usa mouse informa latitude e longitude nos campos ao lado (o formulário cuida disso).
 */
export function SeletorLocal({
  valor,
  aoMudar,
  descricao,
}: {
  valor: Coordenada | null
  aoMudar(c: Coordenada): void
  descricao: string
}) {
  const eventos = useMemo(
    () => ({
      dragend: (e: L.LeafletEvent) => aoMudar(arredondar((e.target as L.Marker).getLatLng())),
    }),
    [aoMudar],
  )
  return (
    <div role="group" aria-label={descricao} style={{ height: 280, borderRadius: 16, overflow: 'hidden' }}>
      <MapContainer
        center={valor ?? CENTRO_PADRAO}
        zoom={valor ? 16 : 13}
        className={estilos.leaflet}
        style={{ height: '100%', width: '100%', cursor: 'crosshair' }}
      >
        <TileLayer url={URL_TILES} attribution="&copy; OpenStreetMap" />
        <AoClicar aoMudar={aoMudar} />
        <Acompanhar valor={valor} />
        {valor && <Marker position={valor} icon={PIN} draggable eventHandlers={eventos} keyboard={false} />}
      </MapContainer>
    </div>
  )
}
