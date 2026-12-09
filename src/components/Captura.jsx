// Captura semanal: subida de inventarios de barra y cocina, subida
// del reporte POS de Soft Restaurant y editor de mapeo POS (debajo de
// la tarjeta de inventario). La venta por mesero ya NO se captura a
// mano: ahora se sube el reporte "productos vendidos por mesero" en
// la sección Vendedores, que detecta la semana de cada venta y saca
// métricas y tops.
import React, { useEffect, useMemo, useState } from 'react';
import { Upload } from 'lucide-react';
import { useDashboard } from '../store/DashboardContext.jsx';
import { fmtMoney, prevWeekMonday, recentWeekMondays, weekLabel } from '../lib/utils.js';
import { SectionTitle } from './ui.jsx';
import PosUpload from './PosUpload.jsx';
import MapeoPos from './MapeoPos.jsx';

export default function Captura() {
  const d = useDashboard();
  const [invFile, setInvFile] = useState(null);
  const [invArea, setInvArea] = useState('barra');
  // Por defecto, la semana ISO anterior (la que acaba de cerrar).
  const [invWeek, setInvWeek] = useState(() => prevWeekMonday());
  const [invStatus, setInvStatus] = useState('');
  const [busy, setBusy] = useState(false);

  // Semanas del desplegable: unión de las semanas con inventario del
  // área elegida + la semana actual y las 7 anteriores, desc.
  const invWeekOptions = useMemo(() => {
    const set = {};
    d.invWeeksFor(invArea).forEach((w) => {
      set[w] = true;
    });
    recentWeekMondays(8).forEach((w) => {
      set[w] = true;
    });
    return Object.keys(set).sort().reverse();
  }, [invArea, d.invResumen, d.invWeeksFor]);

  // Si al cambiar de área la semana elegida ya no está entre las
  // opciones, vuelve a la semana anterior (la que acaba de cerrar).
  useEffect(() => {
    if (!invWeekOptions.includes(invWeek)) setInvWeek(prevWeekMonday());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invWeekOptions]);

  const submitInv = async (e) => {
    e.preventDefault();
    if (!invFile) {
      setInvStatus('Elige el archivo de inventario (.csv, .xls o .xlsx).');
      return;
    }
    setBusy(true);
    setInvStatus('Subiendo…');
    try {
      const res = await d.uploadInventory({ file: invFile, area: invArea, week: invWeek });
      setInvStatus(
        'Inventario de ' + (invArea === 'barra' ? 'barra' : 'cocina') + ' subido: ' + res.total + ' productos en la ' +
          weekLabel(res.week) + '. Perdido ' + fmtMoney(res.perdido) + ' · Sobrante ' + fmtMoney(res.sobrante) + '.',
      );
    } catch (err) {
      setInvStatus('No se pudo subir: ' + (err.message || err));
    }
    setBusy(false);
  };

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-3xl p-4 sm:p-5">
        <SectionTitle title="Subir inventario" subtitle="Archivo de inventario de barra o cocina (.csv, .xls o .xlsx). Los faltantes y sobrantes se calculan solos. Las ventas por mesero se suben ahora desde la sección Vendedores." />
        <form onSubmit={submitInv} className="mt-4 grid gap-3 sm:grid-cols-4 [&>*]:min-w-0">
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Archivo</span>
            <input type="file" accept=".csv,.xls,.xlsx" onChange={(e) => setInvFile(e.target.files && e.target.files[0])} className="input mt-1" />
          </label>
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Área</span>
            <select value={invArea} onChange={(e) => setInvArea(e.target.value)} className="input mt-1">
              <option value="barra">Barra</option>
              <option value="cocina">Cocina</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Semana</span>
            <select value={invWeek} onChange={(e) => setInvWeek(e.target.value)} className="input mt-1">
              {invWeekOptions.map((w) => (
                <option key={w} value={w}>
                  {weekLabel(w)}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <button type="submit" className="btn-primary w-full justify-center" disabled={busy}>
              <Upload size={16} /> Subir inventario
            </button>
          </div>
        </form>
        {invStatus && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{invStatus}</p>}
      </div>

      <PosUpload />

      <MapeoPos />
    </div>
  );
}
