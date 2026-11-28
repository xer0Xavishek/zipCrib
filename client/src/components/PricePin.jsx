import { useMemo } from 'react';
import L from 'leaflet';
import { Marker, Popup } from 'react-leaflet';

/**
 * Creates a Leaflet divIcon styled as an Airbnb-like rent pill (`৳2,500`).
 *
 * @param {object} opts
 * @param {number|string} opts.price - Rent value in BDT.
 * @param {boolean} [opts.active=false] - Highlights pin in deep sage when hovered/selected.
 * @param {boolean} [opts.availableNow=false] - Adds an orange dot for immediate availability.
 */
export function createPricePinIcon({ price, active = false, availableNow = false }) {
  const formatted =
    typeof price === 'number' ? `৳${price.toLocaleString()}` : `৳${price}`;

  const bg = active ? '#4F6F4B' : '#FFFFFF';
  const text = active ? '#FFFFFF' : '#073642';
  const border = active ? '#3F5B3A' : '#EEE8D5';
  const dot = availableNow
    ? '<span style="display:inline-block;width:7px;height:7px;border-radius:9999px;background:#CB4B16;margin-right:5px;"></span>'
    : '';

  const width = Math.max(68, formatted.length * 8 + (availableNow ? 32 : 22));
  const height = 28;

  return L.divIcon({
    className: 'zipcrib-price-pin-wrapper',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;white-space:nowrap;padding:0 10px;border-radius:9999px;background:${bg};color:${text};border:1.5px solid ${border};font-family:Inter,sans-serif;font-size:12px;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,0.14);transition:all 150ms ease;">${dot}${formatted}</div>`,
    iconSize: [width, height],
    iconAnchor: [Math.round(width / 2), Math.round(height / 2)],
  });
}

/**
 * PricePin — React-Leaflet marker rendered with a custom BDT price pill divIcon.
 */
export default function PricePin({
  position,
  price,
  active = false,
  availableNow = false,
  onClick,
  children,
}) {
  const icon = useMemo(
    () => createPricePinIcon({ price, active, availableNow }),
    [price, active, availableNow]
  );

  return (
    <Marker
      position={position}
      icon={icon}
      zIndexOffset={active ? 500 : 0}
      eventHandlers={onClick ? { click: onClick } : undefined}
    >
      {children ? <Popup>{children}</Popup> : null}
    </Marker>
  );
}
