import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { X, MapPin, ExternalLink, Edit3, Check, RotateCcw } from 'lucide-react';
import { getCargoCoords, getCoordKeyForCargo } from '../data/bibliotecaCoords';
import { useCargos } from '../context/CargosContext';

const DEFAULT_CHACO_CENTER = { lat: -26.8, lng: -60.3 };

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

export function LibraryMapModal({ cargo, isOpen, onClose, allowEdit = false }) {
  const { customCoords, saveCustomCoord, removeCustomCoord } = useCargos();
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);

  const coords = useMemo(
    () => (isOpen && cargo ? getCargoCoords(cargo, customCoords) : null),
    [isOpen, cargo, customCoords]
  );
  const coordKey = useMemo(() => getCoordKeyForCargo(cargo), [cargo]);

  const [isEditing, setIsEditing] = useState(false);
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [dirInput, setDirInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setIsEditing(false);
      setFormError(null);
    }
  }, [isOpen, cargo?.id]);

  const startEditing = () => {
    setLatInput(coords ? String(coords.lat) : '');
    setLngInput(coords ? String(coords.lng) : '');
    setDirInput(coords?.direccion || '');
    setFormError(null);
    setIsEditing(true);
  };

  const canModifyCoords =
    allowEdit &&
    Boolean(coordKey) &&
    (!coords || coords.source === 'localidad' || coords.source === 'custom');

  const viewLat = isEditing && Number.isFinite(Number(latInput)) && latInput !== ''
    ? Number(latInput)
    : coords?.lat ?? DEFAULT_CHACO_CENTER.lat;
  const viewLng = isEditing && Number.isFinite(Number(lngInput)) && lngInput !== ''
    ? Number(lngInput)
    : coords?.lng ?? DEFAULT_CHACO_CENTER.lng;
  const showMap = Boolean(coords) || isEditing;

  useEffect(() => {
    if (!isOpen || !showMap || !mapContainerRef.current) return undefined;

    const initialZoom =
      coords?.source === 'bp' || coords?.source === 'custom'
        ? 16
        : coords?.source === 'localidad'
        ? 13
        : 7;

    const map = L.map(mapContainerRef.current, {
      zoomControl: true,
      scrollWheelZoom: true,
    }).setView([viewLat, viewLng], initialZoom);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([viewLat, viewLng], {
      icon: markerIcon,
      draggable: isEditing,
    }).addTo(map);

    const detalle = [coords?.direccion, coords?.localidad || cargo?.localidad]
      .filter(Boolean)
      .join(', ');
    marker.bindPopup(
      `<div style="font-family:system-ui,sans-serif;min-width:160px;max-width:240px">
        <strong style="font-size:13px;color:#0f172a">${escapeHtml(cargo?.nombre || coords?.nombre || '')}</strong>
        ${cargo?.bp ? `<div style="font-size:11px;color:#0284c7;margin-top:2px">B.P. ${escapeHtml(cargo.bp)}</div>` : ''}
        ${detalle ? `<div style="font-size:11px;color:#475569;margin-top:4px">${escapeHtml(detalle)}</div>` : ''}
      </div>`
    );

    if (isEditing) {
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        setLatInput(pos.lat.toFixed(7));
        setLngInput(pos.lng.toFixed(7));
      });
      map.on('click', (ev) => {
        marker.setLatLng(ev.latlng);
        setLatInput(ev.latlng.lat.toFixed(7));
        setLngInput(ev.latlng.lng.toFixed(7));
      });
    }

    markerRef.current = marker;
    mapInstanceRef.current = map;
    const timer = setTimeout(() => map.invalidateSize(), 250);

    return () => {
      clearTimeout(timer);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      markerRef.current = null;
    };
  }, [isOpen, showMap, isEditing, coords?.lat, coords?.lng, coords?.source, cargo?.id]);

  // Sincroniza marcador si el usuario edita los inputs manualmente
  useEffect(() => {
    if (!isEditing || !markerRef.current || !mapInstanceRef.current) return;
    const parsedLat = Number(latInput);
    const parsedLng = Number(lngInput);
    if (
      latInput !== '' &&
      lngInput !== '' &&
      Number.isFinite(parsedLat) &&
      Number.isFinite(parsedLng) &&
      parsedLat >= -90 &&
      parsedLat <= 90 &&
      parsedLng >= -180 &&
      parsedLng <= 180
    ) {
      markerRef.current.setLatLng([parsedLat, parsedLng]);
      mapInstanceRef.current.panTo([parsedLat, parsedLng]);
    }
  }, [isEditing, latInput, lngInput]);

  if (!isOpen || !cargo) return null;

  const handleLatChange = (val) => {
    // Permite pegar directamente "lat, lng" copiado de Google Maps
    const pairMatch = val.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (pairMatch) {
      setLatInput(pairMatch[1]);
      setLngInput(pairMatch[2]);
      return;
    }
    setLatInput(val);
  };

  const handleSaveCoords = async (e) => {
    e.preventDefault();
    const parsedLat = Number(String(latInput).replace(',', '.'));
    const parsedLng = Number(String(lngInput).replace(',', '.'));
    if (
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      setFormError('Ingresá coordenadas válidas (ej: -27.451792 y -59.002517).');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await saveCustomCoord(coordKey, {
        lat: parsedLat,
        lng: parsedLng,
        direccion: dirInput,
      });
      setIsEditing(false);
    } catch (err) {
      setFormError(err?.message || 'No se pudieron guardar las coordenadas.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveCustom = async () => {
    if (!coordKey) return;
    setSaving(true);
    setFormError(null);
    try {
      await removeCustomCoord(coordKey);
      setIsEditing(false);
    } catch (err) {
      setFormError(err?.message || 'No se pudo restaurar la ubicación aproximada.');
    } finally {
      setSaving(false);
    }
  };

  const googleMapsUrl = coords
    ? `https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}`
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

        {showMap ? (
          <>
            <div className="relative z-0">
              <div ref={mapContainerRef} className="w-full h-[50vh] min-h-[280px]" />
            </div>

            {isEditing && (
              <form
                onSubmit={handleSaveCoords}
                className="p-4 border-t border-slate-800 bg-slate-950/90 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-amber-300">
                    Hacé clic en el mapa, arrastrá el pin o pegá las coordenadas de Google Maps:
                  </p>
                  {coords?.source === 'custom' && (
                    <button
                      type="button"
                      onClick={handleRemoveCustom}
                      disabled={saving}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-rose-300 transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Restaurar aproximado
                    </button>
                  )}
                </div>

                {formError && (
                  <p className="text-xs text-rose-400 font-semibold">{formError}</p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Latitud (o &quot;lat, lng&quot;)
                    </label>
                    <input
                      type="text"
                      value={latInput}
                      onChange={(e) => handleLatChange(e.target.value)}
                      placeholder="-27.451792"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Longitud
                    </label>
                    <input
                      type="text"
                      value={lngInput}
                      onChange={(e) => setLngInput(e.target.value)}
                      placeholder="-59.002517"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Dirección (opcional)
                    </label>
                    <input
                      type="text"
                      value={dirInput}
                      onChange={(e) => setDirInput(e.target.value)}
                      placeholder="Ej. Av. Sarmiento 1200"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditing(false);
                      setFormError(null);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-300"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {saving ? 'Guardando...' : 'Guardar ubicación'}
                  </button>
                </div>
              </form>
            )}

            {!isEditing && coords && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-slate-800 bg-slate-900/80">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-slate-400">
                    {coords.source === 'bp'
                      ? [coords.direccion, coords.localidad].filter(Boolean).join(', ')
                      : coords.source === 'custom'
                      ? `Ubicación manual: ${[coords.direccion, coords.localidad].filter(Boolean).join(', ')}`
                      : `Aproximado por localidad: ${coords.localidad}`}
                  </span>
                  {canModifyCoords && (
                    <button
                      type="button"
                      onClick={startEditing}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-colors"
                    >
                      <Edit3 className="w-3 h-3" />
                      {coords.source === 'custom' ? 'Editar coordenadas' : 'Agregar coordenadas exactas'}
                    </button>
                  )}
                </div>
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
            )}
          </>
        ) : (
          <div className="p-10 text-center space-y-3">
            <MapPin className="w-14 h-14 mx-auto text-slate-700" />
            <div>
              <p className="text-sm font-bold text-slate-300">Ubicación no disponible</p>
              <p className="text-xs text-slate-500 mt-1">
                No hay coordenadas cargadas para esta biblioteca ({cargo.localidad}).
              </p>
            </div>
            {canModifyCoords && (
              <button
                type="button"
                onClick={startEditing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Agregar coordenadas manualmente
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
