import React, { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { X, MapPin, ExternalLink } from 'lucide-react';
import { getCargoCoords } from '../data/bibliotecaCoords';

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const markerIcon = L.divIcon({
  className: '',
  html: `
    <div style="width:34px;height:44px;filter:drop-shadow(0 4px 6px rgba(0,0,0,.45));">
      <svg viewBox="0 0 24 24" width="34" height="44" fill="#f43f5e" stroke="#fff" stroke-width="1.5">
        <path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" />
        <circle cx="12" cy="10" r="2.6" fill="#fff" stroke="none" />
      </svg>
    </div>`,
  iconSize: [34, 44],
  iconAnchor: [17, 44],
  popupAnchor: [0, -40],
});

export function LibraryMapModal({ cargo, isOpen, onClose }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const coords = useMemo(
    () => (isOpen && cargo ? getCargoCoords(cargo) : null),
    [isOpen, cargo]
  );
  const lat = coords?.lat;
  const lng = coords?.lng;

  useEffect(() => {
    if (!isOpen || !coords || !mapContainerRef.current) return undefined;

    const map = L.map(mapContainerRef.current, {
      zoomControl: true,
      scrollWheelZoom: true,
    }).setView([lat, lng], coords.source === 'bp' ? 16 : 13);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([lat, lng], { icon: markerIcon }).addTo(map);
    const detalle = [coords.direccion, coords.localidad].filter(Boolean).join(', ');
    marker.bindPopup(
      `<div style="font-family:system-ui,sans-serif;min-width:160px;max-width:240px">
        <strong style="font-size:13px;color:#0f172a">${escapeHtml(cargo.nombre || coords.nombre)}</strong>
        ${cargo.bp ? `<div style="font-size:11px;color:#0284c7;margin-top:2px">B.P. ${escapeHtml(cargo.bp)}</div>` : ''}
        ${detalle ? `<div style="font-size:11px;color:#475569;margin-top:4px">${escapeHtml(detalle)}</div>` : ''}
      </div>`
    );

    mapInstanceRef.current = map;
    const timer = setTimeout(() => map.invalidateSize(), 250);

    return () => {
      clearTimeout(timer);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [isOpen, coords, lat, lng, cargo]);

  if (!isOpen || !cargo) return null;

  const googleMapsUrl = coords
    ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
    : null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-slate-800 bg-slate-800/40">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-rose-400 mb-1">
              <MapPin className="w-4 h-4 flex-shrink-0" />
              <span className="text-[10px] font-black uppercase tracking-widest">Ubicación de la biblioteca</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white line-clamp-2 leading-snug">
              {cargo.nombre}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {cargo.bp ? `B.P. ${cargo.bp} • ` : ''}
              {cargo.localidad}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors flex-shrink-0"
            aria-label="Cerrar mapa"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {coords ? (
          <>
            <div className="relative z-0">
              <div ref={mapContainerRef} className="w-full h-[55vh] min-h-[300px]" />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-slate-800 bg-slate-900/80">
              <span className="text-[11px] text-slate-400">
                {coords.source === 'bp'
                  ? [coords.direccion, coords.localidad].filter(Boolean).join(', ')
                  : `Aproximado por localidad: ${coords.localidad}`}
              </span>
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-400 hover:text-sky-300 transition-colors"
              >
                Abrir en Google Maps
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </>
        ) : (
          <div className="p-10 text-center">
            <MapPin className="w-14 h-14 mx-auto text-slate-700 mb-3" />
            <p className="text-sm font-bold text-slate-300">Ubicación no disponible</p>
            <p className="text-xs text-slate-500 mt-1">
              No hay coordenadas cargadas para esta biblioteca ({cargo.localidad}).
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
