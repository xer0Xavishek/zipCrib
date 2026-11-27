import { useMemo, useRef, useState } from 'react';
import { Marker } from 'react-leaflet';
import { reverseGeocodeApi, searchPlacesApi } from '../api/geo';
import { DHAKA_CENTER } from '../utils/leafletSetup';
import Button from './Button';
import Input from './Input';
import MapView from './MapView';

/**
 * LocationPicker — draggable Dhaka map pin + submit-only Nominatim place search.
 *
 * Why: OSM Nominatim policy forbids per-keystroke autocomplete, and Dhaka
 * addresses can be incomplete or written in Banglish. Searching on submit and
 * letting owners drag the pin guarantees exact coordinates.
 *
 * @param {object} props
 * @param {{ lat: number, lng: number, address?: string, area?: string }} [props.value]
 * @param {(next: { lat: number, lng: number, address: string, area: string }) => void} props.onChange
 * @param {string} [props.label='Pin exact location on map']
 */
export default function LocationPicker({
  value,
  onChange,
  label = 'Pin exact location on map',
}) {
  const lat = value?.lat ?? DHAKA_CENTER[0];
  const lng = value?.lng ?? DHAKA_CENTER[1];

  const [query, setQuery] = useState(value?.address || '');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [reversing, setReversing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const markerRef = useRef(null);

  const emitChange = (next) => {
    if (onChange) onChange(next);
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    if (query.trim().length < 2) {
      setErrorMsg('Enter at least 2 characters to search.');
      return;
    }

    setErrorMsg('');
    setSearching(true);
    try {
      const res = await searchPlacesApi(query.trim());
      const items = res.data?.items || [];
      setResults(items);
      if (items.length === 0) {
        setErrorMsg('No matching place found in Bangladesh. Try dragging the pin manually.');
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Place search failed. Drag the pin instead.');
    } finally {
      setSearching(false);
    }
  };

  const handlePickResult = (item) => {
    setQuery(item.displayName);
    setResults([]);
    emitChange({
      lat: item.lat,
      lng: item.lng,
      address: item.displayName,
      area: item.area || value?.area || '',
    });
  };

  const handlePinMove = async (nextLat, nextLng) => {
    // Update coordinates immediately so the marker never snaps back while waiting
    emitChange({
      lat: nextLat,
      lng: nextLng,
      address: value?.address || query,
      area: value?.area || '',
    });

    setReversing(true);
    setErrorMsg('');
    try {
      const res = await reverseGeocodeApi(nextLat, nextLng);
      const data = res.data;
      if (data?.displayName) {
        setQuery(data.displayName);
        emitChange({
          lat: nextLat,
          lng: nextLng,
          address: data.displayName,
          area: data.area || value?.area || '',
        });
      }
    } catch {
      // Non-fatal: keep the exact dragged coordinates even if reverse lookup fails
    } finally {
      setReversing(false);
    }
  };

  const dragHandlers = useMemo(
    () => ({
      dragend() {
        const marker = markerRef.current;
        if (marker) {
          const pos = marker.getLatLng();
          handlePinMove(pos.lat, pos.lng);
        }
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [value?.area, value?.address, query]
  );

  return (
    <div className="space-y-3">
      {label && <p className="text-sm font-medium text-heading">{label}</p>}

      {/* Submit-only place search (never fires on keystroke) */}
      <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2">
        <Input
          aria-label="Search neighborhood or street in Bangladesh"
          placeholder="Search e.g. Mirpur 10, Dhanmondi 27, Uttara Sector 7..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          wrapperClassName="flex-1"
        />
        <Button type="submit" variant="secondary" loading={searching} className="shrink-0">
          Find on map
        </Button>
      </form>

      {errorMsg && (
        <p className="text-xs text-error" role="alert">
          {errorMsg}
        </p>
      )}

      {results.length > 0 && (
        <ul className="divide-y divide-surface-alt rounded-xl border border-surface-alt bg-white shadow-sm">
          {results.map((item, idx) => (
            <li key={`${item.lat}-${item.lng}-${idx}`}>
              <button
                type="button"
                onClick={() => handlePickResult(item)}
                className="w-full px-3.5 py-2.5 text-left text-xs text-heading hover:bg-sage-tint/50 transition-colors"
              >
                <span className="font-medium">{item.displayName}</span>
                {item.area && (
                  <span className="ml-2 text-primary font-semibold">({item.area})</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      <MapView
        center={[lat, lng]}
        zoom={15}
        onMapClick={({ lat: nextLat, lng: nextLng }) => handlePinMove(nextLat, nextLng)}
        className="h-72"
      >
        <Marker
          ref={markerRef}
          position={[lat, lng]}
          draggable
          eventHandlers={dragHandlers}
        />
      </MapView>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-body">
        <span>
          Pinned: <strong>{Number(lat).toFixed(5)}, {Number(lng).toFixed(5)}</strong>
          {reversing ? ' · Looking up address…' : ''}
        </span>
        <span>Drag the pin or click the map to adjust</span>
      </div>
    </div>
  );
}
