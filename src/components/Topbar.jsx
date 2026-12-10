// Barra superior glass: buscador, selector de semana, periodo, selector de tema y usuario.
// Para Hostess se ocultan buscador, semana y periodo (no los necesita en Reservaciones).
import React from 'react';
import { Search, ChevronDown, LogOut } from 'lucide-react';
import { weekLabel, weekNum } from '../lib/utils.js';
import { ThemeSelector } from './ThemeSelector.jsx';

export default function Topbar({
  view,
  query,
  onQuery,
  weekOptions,
  selectedWeek,
  onWeekChange,
  period,
  onPeriodChange,
  theme,
  onThemeChange,
  live,
  user,
  onLogout,
}) {
  const isHostess = user && user.role === 'hostess';
  // El selector de semana y el periodo solo mueven el Panel: en las demás
  // secciones se ocultan para no meter ruido (Inventario, Captura,
  // Vendedores y Reservaciones tienen su propio selector de semana).
  const showPanelControls = !isHostess && view === 'panel';
  return (
    <header className="glass-card safe-top sticky top-3 z-30 flex items-center gap-2 sm:gap-3 rounded-3xl px-3 sm:px-4 py-2.5">
      {!isHostess && (
        <div className="relative flex-1 min-w-0 hidden sm:block">
          <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Buscar producto, inventario o documento…"
            className="input pl-9"
            aria-label="Buscar"
          />
        </div>
      )}
      {showPanelControls && (
        <div className="relative flex-1 sm:flex-none min-w-0">
          {/* Móvil: etiqueta corta ("Semana 49") para que no se recorte;
              el rango completo se ve en la tarjeta de periodo del Panel.
              Cada select va envuelto en un div porque la clase .input
              fija display:block y anularía hidden/sm:hidden en el select. */}
          <div className="sm:hidden">
            <select
              value={selectedWeek}
              onChange={(e) => onWeekChange(e.target.value)}
              className="input appearance-none pr-8 font-semibold text-slate-800 dark:text-slate-100 w-full"
              aria-label="Semana"
            >
              {weekOptions.map((w) => (
                <option key={w.week_start} value={w.week_start}>
                  {'Semana ' + weekNum(w.week_start)}
                </option>
              ))}
            </select>
          </div>
          {/* Escritorio: etiqueta completa con el rango de fechas. */}
          <div className="hidden sm:block">
            <select
              value={selectedWeek}
              onChange={(e) => onWeekChange(e.target.value)}
              className="input appearance-none pr-8 font-semibold text-slate-800 dark:text-slate-100 w-full sm:w-auto"
              aria-label="Semana"
            >
              {weekOptions.map((w) => (
                <option key={w.week_start} value={w.week_start}>
                  {weekLabel(w.week_start)}
                </option>
              ))}
            </select>
          </div>
          <ChevronDown size={16} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        </div>
      )}
      {showPanelControls && (
        <div className="hidden md:flex rounded-full bg-slate-900/5 dark:bg-white/10 p-1 gap-1" role="group" aria-label="Periodo">
          {[
            { id: 'semana', label: 'Semana' },
            { id: 'mes', label: 'Mes' },
            { id: 'anio', label: 'Año' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onPeriodChange(p.id)}
              className={
                'rounded-full px-3 py-1.5 text-xs font-bold transition min-h-[32px] ' +
                (period === p.id ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-500 dark:text-slate-300')
              }
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
      <ThemeSelector theme={theme} onChange={onThemeChange} pillId="theme-pill-header" />
      <button
        type="button"
        onClick={onLogout}
        title="Salir / Cambiar usuario"
        aria-label="Salir / Cambiar usuario"
        className="flex items-center gap-2 pl-1 rounded-full hover:bg-white/50 dark:hover:bg-white/10 transition min-h-[44px] pr-1"
      >
        <img src="/logo-cantaros-navidad.png" alt="Cántaros, Cazos y Cantares" className="h-10 w-10 shrink-0 object-contain" />
        <span className="hidden xl:block text-left">
          <span className="block text-sm font-bold text-slate-900 dark:text-white leading-tight">{user ? user.name : 'Cántaros'}</span>
          <span className={'block text-xs leading-tight ' + (live ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400')}>
            {user ? user.roleLabel + ' · ' : ''}
            {live ? 'En vivo · Supabase' : 'Sin conexión'}
          </span>
        </span>
        <LogOut size={16} className="shrink-0 text-slate-400" aria-hidden="true" />
      </button>
    </header>
  );
}
