import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import {
  DHAKA_CENTER,
  FALLBACK_MAP_TILE_URL,
  FALLBACK_OSM_ATTRIBUTION,
  MAP_TILE_URL,
  OSM_ATTRIBUTION,
} from '../utils/leafletSetup';
import PricePin from './PricePin';

/**
 * Fans out overlapping markers that fall in the same coordinate bucket so
 * neighboring price pills remain legible and individually clickable.
 */
function spreadOverlappingMarkers(markers) {
  const buckets = new Map();
  markers.forEach((m) => {
    const key = `${Number(m.lat).toFixed(3)},${Number(m.lng).toFixed(3)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(m);
  });

  const spread = [];
  buckets.forEach((group) => {
    if (group.length === 1) {
      spread.push(group[0]);
      return;
    }
    const radius = 0.0014;
    group.forEach((m, idx) => {
      const angle = (2 * Math.PI * idx) / group.length;
      spread.push({
        ...m,
        lat: Number(m.lat) + radius * Math.sin(angle),
        lng: Number(m.lng) + radius * Math.cos(angle),
      });
    });
  });
  return spread;
}

/**
 * Syncs Leaflet map center/zoom when parent props change after initial mount.
 */
function MapViewController({ center, zoom, onMapClick, onBoundsChange }) {
  const map = useMap();

  useEffect(() => {
    if (Array.isArray(center) && center.length === 2) {
      map.setView(center, zoom ?? map.getZoom(), { animate: true });
    }
  }, [center, zoom, map]);

  useMapEvents({
    click(e) {
      if (onMapClick) {
        onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    },
    moveend() {
      if (onBoundsChange) {
        const b = map.getBounds();
        const c = map.getCenter();
        onBoundsChange({
          center: { lat: c.lat, lng: c.lng },
          zoom: map.getZoom(),
          bounds: {
            north: b.getNorth(),
            south: b.getSouth(),
            east: b.getEast(),
            west: b.getWest(),
          },
        });
      }
    },
  });

  return null;
}

/**
 * MapView — reusable OpenStreetMap + Leaflet map centered on Dhaka by default.
 *
 * Always displays required OpenStreetMap attribution and reads the tile URL
 * template from `VITE_MAP_TILE_URL`.
 *
 * @param {object} props
 * @param {[number, number]} [props.center=[23.8103, 90.4125]] - [lat, lng].
 * @param {number} [props.zoom=12] - Initial zoom level.
 * @param {Array<object>} [props.markers=[]] - Optional markers ({ id, lat, lng, price?, title?, area?, active?, availableNow?, popupContent? }).
 * @param {(marker: object) => void} [props.onMarkerClick] - Marker click callback.
 * @param {(coords: { lat: number, lng: number }) => void} [props.onMapClick] - Background click callback.
 * @param {(view: object) => void} [props.onBoundsChange] - Fired after pan/zoom ends.
 * @param {string} [props.className='h-80'] - Height / sizing Tailwind classes.
 * @param {React.ReactNode} [props.children] - Optional additional react-leaflet layers.
 */
export default function MapView({
  center = DHAKA_CENTER,
  zoom = 12,
  markers = [],
  onMarkerClick,
  onMapClick,
  onBoundsChange,
  className = 'h-80',
  children,
}) {
  const [useFallbackTiles, setUseFallbackTiles] = useState(false);

  const displayMarkers = useMemo(
    () => spreadOverlappingMarkers(markers),
    [markers]
  );

  return (
    <div
      className={`w-full overflow-hidden rounded-card border border-surface-alt bg-surface-alt/40 ${className}`}
    >
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom
        className="h-full w-full"
      >
        <TileLayer
          key={useFallbackTiles ? 'carto' : 'osm'}
          url={useFallbackTiles ? FALLBACK_MAP_TILE_URL : MAP_TILE_URL}
          attribution={useFallbackTiles ? FALLBACK_OSM_ATTRIBUTION : OSM_ATTRIBUTION}
          eventHandlers={
            !useFallbackTiles
              ? {
                  tileerror: () => setUseFallbackTiles(true),
                }
              : undefined
          }
        />
        <MapViewController
          center={center}
          zoom={zoom}
          onMapClick={onMapClick}
          onBoundsChange={onBoundsChange}
        />

        {displayMarkers.map((m) => {
          const pos = [m.lat, m.lng];
          if (m.price !== undefined && m.price !== null) {
            const displayMarkers = useMemo(
    () => spreadOverlappingMarkers(markers),
    [markers]
  );

  return (
              <PricePin
                key={m.id || `${m.lat}-${m.lng}`}
                position={pos}
                price={m.price}
                active={Boolean(m.active)}
                availableNow={Boolean(m.availableNow)}
                onClick={onMarkerClick ? () => onMarkerClick(m) : undefined}
              >
                {m.popupContent || (m.title ? <span className="text-xs font-medium">{m.title}</span> : null)}
              </PricePin>
            );
          }

          const displayMarkers = useMemo(
    () => spreadOverlappingMarkers(markers),
    [markers]
  );

  return (
            <Marker
              key={m.id || `${m.lat}-${m.lng}`}
              position={pos}
              eventHandlers={onMarkerClick ? { click: () => onMarkerClick(m) } : undefined}
            >
              {(m.popupContent || m.title) && (
                <Popup>{m.popupContent || m.title}</Popup>
              )}
            </Marker>
          );
        })}

        {children}
      </MapContainer>
    </div>
  );
}
