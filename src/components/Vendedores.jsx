// Vendedores: métricas del reporte Soft Restaurant "productos
// vendidos por mesero". La semana se detecta de la FECHA de cada
// renglón (un archivo puede traer varias semanas) y re-subir el
// mismo archivo no duplica (upsert por folio + cheque + movimiento).
// Reemplaza la captura manual de ventas por mesero que vivía en
// Captura: el reporte ya trae el total por vendedor.
// 'BARRA' y 'PARA LLEVAR' son estaciones, no meseros: no entran al
// ranking de vendedores (para incentivos) y se muestran aparte.
import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from 'recharts';
import { Banknote, Medal, Receipt, Trash2, Trophy, Upload, Users } from 'lucide-react';
import { useDashboard } from '../store/DashboardContext.jsx';
import { DIAS, MESES, fmtMoney, fmtNum, num, weekLabel } from '../lib/utils.js';
import KpiCard from './KpiCard.jsx';
import { EmptyState, PinModal, SectionTitle } from './ui.jsx';

const STATIONS = new Set(['BARRA', 'PARA LLEVAR']);
const tooltipStyle = {
  backgroundColor: 'rgba(255,255,255,0.95)',
  border: '1px solid #e2e8f0',
  borderRadius: 12,
  fontSize: 12,
};

function dayLabel(iso) {
  const p = String(iso).split('-').map(Number);
  const d = new Date(p[0], p[1] - 1, p[2]);
  return DIAS[(d.getDay() + 6) % 7] + ' ' + p[2] + ' ' + MESES[p[1] - 1];
}

export default function Vendedores() {
  const d = useDashboard();
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState('');
  const [loadError, setLoadError] = useState('');
  const [pinTarget, setPinTarget] = useState(null); // semana a eliminar
  const [pinError, setPinError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showAllProducts, setShowAllProducts] = useState(false);

  useEffect(() => {
    d.refreshVendedores().catch(() => {
      setLoadError('No se pudieron leer las ventas de vendedores. Si es la primera vez, corre el archivo Supabase-Cantaros-Vendedores.sql en el editor SQL de Supabase y expón la tabla ventas_vendedor_detalle en la Data API.');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Métricas de la semana visible, calculadas del detalle subido.
  const m = useMemo(() => {
    const rows = d.vendedorRows || [];
    const sellers = {};
    const stations = {};
    const daily = {};
    const products = {};
    rows.forEach((r) => {
      const total = num(r.total);
      const qty = num(r.cantidad);
      const name = String(r.mesero || '').trim() || 'Sin nombre';
      const ticket = (r.folio ?? '') + '|' + (r.numcheque ?? '');
      const target = STATIONS.has(name.toUpperCase()) ? stations : sellers;
      const s = target[name] || (target[name] = { name, total: 0, lines: 0, tickets: {}, qty: 0 });
      s.total += total;
      s.lines += 1;
      s.qty += qty;
      s.tickets[ticket] = true;
      const day = daily[r.fecha] || (daily[r.fecha] = { fecha: r.fecha, label: dayLabel(r.fecha), total: 0 });
      day.total += total;
      const p = products[r.producto || 'Sin producto'] || (products[r.producto || 'Sin producto'] = { product: r.producto || 'Sin producto', total: 0, qty: 0, bySeller: {} });
      p.total += total;
      p.qty += qty;
      const ps = p.bySeller[name] || (p.bySeller[name] = { name, total: 0, qty: 0 });
      ps.total += total;
      ps.qty += qty;
    });
    const ranking = Object.values(sellers)
      .map((s) => ({ ...s, tickets: Object.keys(s.tickets).length }))
      .sort((a, b) => b.total - a.total);
    const stationList = Object.values(stations)
      .map((s) => ({ ...s, tickets: Object.keys(s.tickets).length }))
      .sort((a, b) => b.total - a.total);
    const totalAll = rows.reduce((a, r) => a + num(r.total), 0);
    const totalSellers = ranking.reduce((a, s) => a + s.total, 0);
    const perProduct = Object.values(products)
      .map((p) => {
        const top = Object.values(p.bySeller).sort((a, b) => b.total - a.total)[0] || { name: '—', total: 0, qty: 0 };
        return { ...p, topSeller: top.name, topTotal: top.total, topQty: top.qty };
      })
      .sort((a, b) => b.total - a.total);
    return {
      rows: rows.length,
      totalAll,
      totalSellers,
      ranking,
      stationList,
      top3: ranking.slice(0, 3),
      daily: Object.values(daily).sort((a, b) => (a.fecha < b.fecha ? -1 : 1)),
      waiterChart: ranking.slice(0, 8).map((s) => ({ name: s.name, total: Math.round(s.total * 100) / 100 })),
      perProduct,
      topByRevenue: perProduct.slice(0, 8),
      topByQty: perProduct
        .slice()
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 8),
    };
  }, [d.vendedorRows]);

  const changeWeek = async (w) => {
    if (!w || w === d.vendedorWeek) return;
    setBusy(true);
    try {
      d.setVendedorWeek(w);
      await d.refreshVendedores(w);
    } catch (e) {
      setStatus('No se pudo cargar la semana: ' + (e.message || e));
    }
    setBusy(false);
  };

  const submitUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setStatus('Elige el archivo del reporte (.xls, .xlsx o .csv).');
      return;
    }
    setBusy(true);
    setStatus('Subiendo…');
    try {
      const res = await d.uploadVendedores({ file });
      setStatus(
        'Reporte subido: ' + fmtNum(res.total) + ' renglones. ' +
          res.weeks.map((w) => weekLabel(w.week) + ': ' + fmtNum(w.rows) + ' renglones, ' + fmtMoney(w.total)).join(' · ') +
          (res.skipped ? ' (' + res.skipped + ' renglones sin folio, fecha o vendedor no se subieron).' : ''),
      );
      setLoadError('');
    } catch (err) {
      setStatus('No se pudo subir: ' + (err.message || err));
    }
    setBusy(false);
  };

  const confirmDeleteWeek = async (pin) => {
    if (pin !== '2026') {
      setPinError('PIN incorrecto.');
      return;
    }
    setPinError('');
    const target = pinTarget;
    setPinTarget(null);
    setBusy(true);
    try {
      await d.deleteVendedorWeek(target.week);
      setStatus('Reporte eliminado: ' + weekLabel(target.week) + ' (' + fmtNum(target.rows) + ' renglones).');
    } catch (err) {
      setStatus('No se pudo eliminar: ' + (err.message || err));
    }
    setBusy(false);
  };

  const hasData = d.vendedorWeeks.length > 0 && d.vendedorWeek;

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-3xl p-4 sm:p-5">
        <SectionTitle
          title="Subir reporte por mesero"
          subtitle="Reporte de Soft Restaurant 'productos vendidos por mesero' (.xls, .xlsx o .csv). La semana se detecta de la fecha de cada venta; un archivo puede traer varias semanas. Re-subir el mismo archivo no duplica."
        />
        {loadError && (
          <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">{loadError}</p>
        )}
        <form onSubmit={submitUpload} className="mt-4 grid gap-3 sm:grid-cols-3 [&>*]:min-w-0">
          <label className="block sm:col-span-2">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Archivo del reporte</span>
            <input type="file" accept=".csv,.xls,.xlsx" onChange={(e) => setFile(e.target.files && e.target.files[0])} className="input mt-1" />
          </label>
          <div className="flex items-end">
            <button type="submit" className="btn-primary w-full justify-center" disabled={busy}>
              <Upload size={16} /> Subir reporte
            </button>
          </div>
        </form>
        {status && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{status}</p>}
      </div>

      {hasData && (
        <>
          <div className="glass-card rounded-3xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SectionTitle title={'Ventas de la ' + weekLabel(d.vendedorWeek)} subtitle="El total incluye barra y para llevar; el ranking es solo de meseros." />
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Semana</span>
                <select value={d.vendedorWeek} onChange={(e) => changeWeek(e.target.value)} className="input mt-1" disabled={busy}>
                  {d.vendedorWeeks.map((w) => (
                    <option key={w.week} value={w.week}>
                      {weekLabel(w.week)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
              <KpiCard icon={Banknote} label="Venta total" value={fmtMoney(m.totalAll)} sub={fmtNum(m.rows) + ' renglones'} index={0} />
              <KpiCard
                icon={Trophy}
                label="Top vendedor"
                value={m.top3[0] ? fmtMoney(m.top3[0].total) : '—'}
                sub={m.top3[0] ? m.top3[0].name : 'Sin ventas'}
                index={1}
              />
              <KpiCard icon={Users} label="Meseros con venta" value={fmtNum(m.ranking.length)} sub={'Venta de meseros ' + fmtMoney(m.totalSellers)} index={2} />
              <KpiCard
                icon={Receipt}
                label="Cuentas atendidas"
                value={fmtNum(m.ranking.reduce((a, s) => a + s.tickets, 0))}
                sub="Folios distintos de meseros"
                index={3}
              />
            </div>
          </div>

          {m.top3.length > 0 && (
            <div className="glass-card rounded-3xl p-4 sm:p-5">
              <SectionTitle title="Top 3 de la semana" subtitle="Para incentivos: el primer lugar queda destacado." />
              <div className="mt-4 grid gap-3 sm:grid-cols-3 [&>*]:min-w-0">
                {m.top3.map((s, i) => (
                  <motion.div
                    key={s.name}
                    className={
                      'rounded-3xl p-4 border ' +
                      (i === 0
                        ? 'bg-amber-500/15 border-amber-500/40'
                        : 'bg-white/60 dark:bg-white/5 border-white/60 dark:border-white/10')
                    }
                    whileHover={{ y: -5 }}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                  >
                    <div className="flex items-center gap-2">
                      {i === 0 ? (
                        <Trophy size={20} className="text-amber-500" />
                      ) : (
                        <Medal size={20} className="text-slate-400" />
                      )}
                      <span className="text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {i + 1}.º lugar
                      </span>
                    </div>
                    <p className="mt-2 font-extrabold text-slate-900 dark:text-white">{s.name}</p>
                    <p className="mt-1 text-xl font-extrabold text-cyan-700 dark:text-cyan-300">{fmtMoney(s.total)}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {fmtNum(s.lines)} renglones · {fmtNum(s.tickets)} cuentas
                    </p>
                  </motion.div>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
            <div className="glass-card rounded-3xl p-4 sm:p-5">
              <SectionTitle title="Venta por mesero" subtitle="Los 8 que más vendieron." />
              <div className="mt-3 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={m.waiterChart} layout="vertical" margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={false} tickFormatter={(v) => '$' + (v >= 1000 ? Math.round(v / 1000) + 'k' : v)} />
                    <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmtMoney(v)} />
                    <Bar dataKey="total" name="Venta" radius={[0, 8, 8, 0]}>
                      {m.waiterChart.map((entry, i) => (
                        <Cell key={entry.name} fill={i === 0 ? '#f59e0b' : '#0891b2'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="glass-card rounded-3xl p-4 sm:p-5">
              <SectionTitle title="Venta por día" subtitle="Total por día de la semana (meseros + estaciones)." />
              <div className="mt-3 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={m.daily} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={false} tickFormatter={(v) => '$' + (v >= 1000 ? Math.round(v / 1000) + 'k' : v)} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmtMoney(v)} />
                    <Bar dataKey="total" name="Venta" fill="#0891b2" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="glass-card rounded-3xl p-4 sm:p-5">
            <SectionTitle title="Ranking de meseros" subtitle="Sin barra ni para llevar. Ordenado de mayor a menor venta." />
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 pr-2">Vendedor</th>
                    <th className="py-2 pr-2 text-right">Cuentas</th>
                    <th className="py-2 pr-2 text-right">Renglones</th>
                    <th className="py-2 pr-2 text-right">Venta</th>
                    <th className="py-2 text-right">% del total</th>
                  </tr>
                </thead>
                <tbody>
                  {m.ranking.map((s, i) => (
                    <tr key={s.name} className={'border-t border-slate-200/70 dark:border-white/10 ' + (i === 0 ? 'bg-amber-500/10 font-semibold' : '')}>
                      <td className="py-2 pr-2">{i + 1}</td>
                      <td className="py-2 pr-2 font-semibold text-slate-800 dark:text-slate-100">{s.name}</td>
                      <td className="py-2 pr-2 text-right">{fmtNum(s.tickets)}</td>
                      <td className="py-2 pr-2 text-right">{fmtNum(s.lines)}</td>
                      <td className="py-2 pr-2 text-right">{fmtMoney(s.total)}</td>
                      <td className="py-2 text-right">{m.totalSellers ? ((s.total / m.totalSellers) * 100).toFixed(1).replace('.', ',') + ' %' : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="glass-card rounded-3xl p-4 sm:p-5">
            <SectionTitle
              title="Por producto: quién vendió más"
              subtitle="De cada producto, el vendedor (o estación) que más vendió. Ordenado por venta del producto."
              action={
                m.perProduct.length > 12 ? (
                  <button type="button" className="btn-secondary" onClick={() => setShowAllProducts(!showAllProducts)}>
                    {showAllProducts ? 'Ver menos' : 'Ver todos (' + m.perProduct.length + ')'}
                  </button>
                ) : null
              }
            />
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-2">Producto</th>
                    <th className="py-2 pr-2">Mejor vendedor</th>
                    <th className="py-2 pr-2 text-right">Cantidad</th>
                    <th className="py-2 text-right">Venta del mejor</th>
                  </tr>
                </thead>
                <tbody>
                  {(showAllProducts ? m.perProduct : m.perProduct.slice(0, 12)).map((p) => (
                    <tr key={p.product} className="border-t border-slate-200/70 dark:border-white/10">
                      <td className="py-2 pr-2 font-semibold text-slate-800 dark:text-slate-100">{p.product}</td>
                      <td className="py-2 pr-2">{p.topSeller}</td>
                      <td className="py-2 pr-2 text-right">{fmtNum(p.topQty)}</td>
                      <td className="py-2 text-right">{fmtMoney(p.topTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
            <div className="glass-card rounded-3xl p-4 sm:p-5">
              <SectionTitle title="Top productos por venta" subtitle="Los 8 productos con más venta en la semana." />
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-2">Producto</th>
                      <th className="py-2 pr-2 text-right">Cantidad</th>
                      <th className="py-2 text-right">Venta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.topByRevenue.map((p) => (
                      <tr key={p.product} className="border-t border-slate-200/70 dark:border-white/10">
                        <td className="py-2 pr-2 font-semibold text-slate-800 dark:text-slate-100">{p.product}</td>
                        <td className="py-2 pr-2 text-right">{fmtNum(p.qty)}</td>
                        <td className="py-2 text-right">{fmtMoney(p.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="glass-card rounded-3xl p-4 sm:p-5">
              <SectionTitle title="Top productos por cantidad" subtitle="Los 8 productos más vendidos en piezas." />
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-2">Producto</th>
                      <th className="py-2 pr-2 text-right">Cantidad</th>
                      <th className="py-2 text-right">Venta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.topByQty.map((p) => (
                      <tr key={p.product} className="border-t border-slate-200/70 dark:border-white/10">
                        <td className="py-2 pr-2 font-semibold text-slate-800 dark:text-slate-100">{p.product}</td>
                        <td className="py-2 pr-2 text-right">{fmtNum(p.qty)}</td>
                        <td className="py-2 text-right">{fmtMoney(p.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {m.stationList.length > 0 && (
            <div className="glass-card rounded-3xl p-4 sm:p-5">
              <SectionTitle title="Ventas de estación" subtitle="Barra y para llevar no son meseros: no entran al ranking ni al top." />
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-2">Estación</th>
                      <th className="py-2 pr-2 text-right">Cuentas</th>
                      <th className="py-2 pr-2 text-right">Renglones</th>
                      <th className="py-2 text-right">Venta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.stationList.map((s) => (
                      <tr key={s.name} className="border-t border-slate-200/70 dark:border-white/10">
                        <td className="py-2 pr-2 font-semibold text-slate-800 dark:text-slate-100">{s.name}</td>
                        <td className="py-2 pr-2 text-right">{fmtNum(s.tickets)}</td>
                        <td className="py-2 pr-2 text-right">{fmtNum(s.lines)}</td>
                        <td className="py-2 text-right">{fmtMoney(s.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {!hasData && !loadError && (
        <EmptyState
          title="Aún no hay reportes por mesero subidos"
          subtitle="Sube el reporte de Soft Restaurant con el formulario de arriba para ver métricas, tops y gráficas por semana."
        />
      )}

      {d.vendedorWeeks.length > 0 && (
        <div className="glass-card rounded-3xl p-4 sm:p-5">
          <SectionTitle title="Reportes subidos" subtitle="Eliminar una semana borra todos sus renglones. Pide PIN 2026." />
          <ul className="mt-3 space-y-2">
            {d.vendedorWeeks.map((w) => (
              <li key={w.week} className="flex items-center justify-between gap-3 rounded-2xl bg-white/60 dark:bg-white/5 border border-white/60 dark:border-white/10 px-3 py-2.5">
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {weekLabel(w.week)} · {fmtNum(w.rows)} renglones · {fmtMoney(w.total)}
                </span>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => {
                    setPinError('');
                    setPinTarget(w);
                  }}
                  disabled={busy}
                >
                  <Trash2 size={15} /> Eliminar
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <PinModal
        open={!!pinTarget}
        title="Eliminar reporte de vendedores"
        message={
          pinTarget
            ? '¿Eliminar el reporte de la ' + weekLabel(pinTarget.week) + '? Se borran ' + fmtNum(pinTarget.rows) + ' renglones (' + fmtMoney(pinTarget.total) + '). Escribe el PIN 2026 para confirmar.'
            : ''
        }
        error={pinError}
        onCancel={() => setPinTarget(null)}
        onOk={confirmDeleteWeek}
      />
    </div>
  );
}
