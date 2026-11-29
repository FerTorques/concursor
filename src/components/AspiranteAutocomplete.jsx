import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, UserCheck } from 'lucide-react';

function normalizeSearchText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function AspiranteAutocomplete({
  value,
  onChange,
  onSelectAspirante,
  aspirantes = [],
  placeholder = 'Ej. Gómez, María Laura',
  accentColor = 'amber',
  inputRef: externalRef = null,
  inputClassName = ''
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = useMemo(() => {
    if (!aspirantes || aspirantes.length === 0) return [];
    const normQuery = normalizeSearchText(value);
    if (!normQuery) return aspirantes.slice(0, 12);
    const tokens = normQuery.split(/\s+/).filter(Boolean);
    return aspirantes
      .filter((a) => {
        const haystack = normalizeSearchText(`${a.apellido_nombres} ${a.dni}`);
        return tokens.every((t) => haystack.includes(t));
      })
      .slice(0, 12);
  }, [aspirantes, value]);

  const handleSelect = (asp) => {
    onSelectAspirante?.(asp);
    setIsOpen(false);
    setHighlightIdx(-1);
  };

  const handleKeyDown = (e) => {
    if (!isOpen || filtered.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((prev) => (prev + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((prev) => (prev <= 0 ? filtered.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && highlightIdx >= 0 && filtered[highlightIdx]) {
      e.preventDefault();
      handleSelect(filtered[highlightIdx]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const focusBorder =
    accentColor === 'rose'
      ? 'focus:border-rose-500'
      : accentColor === 'sky'
      ? 'focus:border-sky-500'
      : 'focus:border-amber-500';

  const hasList = aspirantes && aspirantes.length > 0;

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <input
          ref={externalRef}
          type="text"
          placeholder={placeholder}
          value={value}
          onFocus={() => {
            if (hasList) setIsOpen(true);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setHighlightIdx(-1);
            if (hasList) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          autoComplete="off"
          className={
            inputClassName ||
            `w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 ${
              hasList ? 'pr-8' : ''
            } text-sm text-white placeholder-slate-500 focus:outline-none ${focusBorder}`
          }
        />
        {hasList && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setIsOpen((prev) => !prev)}
            title={`Buscar en ${aspirantes.length} aspirantes del concurso`}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-400 p-0.5"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isOpen && hasList && (
        <div className="absolute left-0 right-0 mt-1 z-50 rounded-xl border border-slate-700 bg-slate-950 shadow-2xl overflow-hidden">
          <div className="px-2.5 py-1 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between text-[10px] text-slate-400">
            <span className="flex items-center gap-1 font-semibold text-purple-300">
              <UserCheck className="w-3 h-3" />
              Aspirantes del concurso ({aspirantes.length})
            </span>
            <span>{filtered.length} coincidencia{filtered.length === 1 ? '' : 's'}</span>
          </div>
          {filtered.length > 0 ? (
            <div className="max-h-44 overflow-y-auto divide-y divide-slate-800/70">
              {filtered.map((asp, idx) => (
                <button
                  key={asp.id || `${asp.dni}-${idx}`}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(asp);
                  }}
                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                    idx === highlightIdx
                      ? 'bg-purple-900/50 text-white'
                      : 'hover:bg-slate-800/80 text-slate-200'
                  }`}
                >
                  <span className="font-semibold truncate">{asp.apellido_nombres}</span>
                  <span className="font-mono text-[11px] text-purple-300 flex-shrink-0">
                    DNI {asp.dni}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="px-3 py-2.5 text-xs text-slate-500 italic">
              Sin coincidencias en la lista de este concurso. Podés escribir el nombre manualmente.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
