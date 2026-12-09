// App principal: layout (fondo degradado + blobs), sidebar de escritorio,
// topbar, barra inferior móvil, saludo y cambio de vista con animación.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useDashboard } from './store/DashboardContext.jsx';
import { applyTheme, getInitialTheme } from './lib/themes.js';
import { ALLOWED_VIEWS, DEFAULT_VIEW, clearSessionUser, getSessionUser, saveSessionUser } from './lib/users.js';
import Sidebar from './components/Sidebar.jsx';
import Topbar from './components/Topbar.jsx';
import MobileNav from './components/MobileNav.jsx';
import Greeting from './components/Greeting.jsx';
import PinGate from './components/PinGate.jsx';
import Panel from './components/Panel.jsx';
import Vendedores from './components/Vendedores.jsx';
import Captura from './components/Captura.jsx';
import Horarios from './components/Horarios.jsx';
import Reservaciones from './components/Reservaciones.jsx';
import Inventory from './components/Inventory.jsx';
import Documents from './components/Documents.jsx';

const VIEWS = ['panel', 'vendedores', 'captura', 'horarios', 'inventario', 'cocina', 'documentos', 'reservaciones'];

export default function App() {
  const d = useDashboard();
  // Usuario activo (Admin, Luis Medellín o Hostess). La sesión vive en
  // sessionStorage (llave 'cantaros-usuario', por pestaña). La llave vieja
  // 'cantaros-pin-ok' sin usuario se ignora y se pide login de nuevo.
  const [user, setUser] = useState(() => getSessionUser());
  const [view, setView] = useState(() => {
    const u = getSessionUser();
    return u ? DEFAULT_VIEW[u.role] : 'panel';
  });
  const [query, setQuery] = useState('');
  // Tema visual: 'vidrio-oscuro' (default), 'claro' o 'vidrio'.
  // Se guarda en localStorage y persiste entre visitas. Reset único
  // (27 nov 2026): la primera carga arranca en Vidrio oscuro para
  // todos, aunque tuvieran preferencia guardada (ver lib/themes.js).
  const [theme, setTheme] = useState(() => getInitialTheme());
  const [booted, setBooted] = useState(false);
  const unlocked = !!user;

  const handleUnlock = useCallback((u) => {
    saveSessionUser(u.id);
    setUser(u);
    setView(DEFAULT_VIEW[u.role]);
  }, []);

  const handleLogout = useCallback(() => {
    clearSessionUser();
    setUser(null);
    setView('panel');
  }, []);

  // Si la vista actual no está permitida para el rol, ir a Reservaciones.
  useEffect(() => {
    if (user && !ALLOWED_VIEWS[user.role].includes(view)) setView('reservaciones');
  }, [user, view]);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!unlocked) return;
    let alive = true;
    d.boot().finally(() => {
      if (alive) setBooted(true);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked, user]);

  const navigate = useCallback((v) => {
    if (v === 'subir-pos') {
      // "Subir reporte POS" vive en Captura, debajo de la tarjeta de
      // inventario: ir a Captura y bajar a la tarjeta.
      setView('captura');
      setTimeout(() => {
        const el = document.querySelector('#subir-pos-card');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 350);
      return;
    }
    if (VIEWS.indexOf(v) !== -1) {
      const allowed = user ? ALLOWED_VIEWS[user.role] : VIEWS;
      setView(allowed.includes(v) ? v : 'reservaciones');
    }
    window.scrollTo({ top: 0 });
  }, [user]);

  const counts = useMemo(
    () => ({
      barra: d.invBarra.length,
      cocina: d.invCocina.length,
      docs: d.docs.length,
      reservaciones: d.reservaciones.length,
    }),
    [d.invBarra.length, d.invCocina.length, d.docs.length, d.reservaciones.length],
  );

  const progress = useMemo(() => {
    if (!d.weeks.length) return null;
    const agg = d.weeks[0];
    return {
      title: 'Margen de la semana',
      subtitle: 'Semana ' + (agg.week_start || ''),
      pct: Number(agg.margen_pct) || 0,
      caption: 'Margen bruto ' + (Number(agg.margen_pct) * 100 || 0).toFixed(1).replace('.', ',') + ' %',
    };
  }, [d.weeks]);

  if (!unlocked) {
    return (
      <div className="app-bg min-h-screen">
        <PinGate onUnlock={handleUnlock} />
      </div>
    );
  }

  return (
    <div className="app-bg min-h-screen">
      <div className="mx-auto flex max-w-[1440px] gap-5 p-3 sm:p-4">
        <Sidebar view={view} onNavigate={navigate} counts={counts} theme={theme} onThemeChange={setTheme} progress={progress} user={user} />
        <main className="flex-1 min-w-0 pb-28 lg:pb-8">
          <Topbar
            query={query}
            onQuery={setQuery}
            weekOptions={d.weeks}
            selectedWeek={d.selectedWeek}
            onWeekChange={(w) => d.changeWeek(w)}
            period={d.period}
            onPeriodChange={(p) => d.changePeriod(p)}
            theme={theme}
            onThemeChange={setTheme}
            live={d.live}
            user={user}
            onLogout={handleLogout}
          />
          {!booted && (
            <div className="glass-card rounded-3xl mt-4 px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
              {d.statusText}
            </div>
          )}
          {booted && d.configNeeded && (
            <div className="rounded-3xl mt-4 px-4 py-3 text-sm font-semibold bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30">
              Falta configurar Supabase en Vercel: define NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
              (tipo Config, Production + Preview) y redepliega. Sin eso la app no puede leer los datos.
            </div>
          )}
          {booted && d.liveError && !d.configNeeded && (
            <div className="rounded-3xl mt-4 px-4 py-3 text-sm font-semibold bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30">
              No se pudieron leer los datos de Supabase ({String(d.liveError.message || d.liveError)}). Revisa la conexión e intenta de nuevo.
            </div>
          )}
          {booted && !d.liveError && user.role !== 'hostess' && (
            <div className="mt-4">
              <Greeting onNavigate={navigate} />
            </div>
          )}
          <div className="mt-4">
            <AnimatePresence mode="wait">
              <motion.div
                key={view}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
              >
                {view === 'panel' && <Panel query={query} />}
                {view === 'vendedores' && <Vendedores />}
                {view === 'captura' && <Captura />}
                {view === 'horarios' && <Horarios />}
                {view === 'inventario' && <Inventory area="barra" query={query} />}
                {view === 'cocina' && <Inventory area="cocina" query={query} />}
                {view === 'documentos' && <Documents query={query} />}
                {view === 'reservaciones' && <Reservaciones canDelete={user.role === 'admin'} />}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
      <MobileNav view={view} onNavigate={navigate} user={user} />
    </div>
  );
}
