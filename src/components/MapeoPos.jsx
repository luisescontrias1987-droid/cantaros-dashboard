// Editor de mapeo POS: asigna cada producto de Soft Restaurant sin
// mapear a un producto base existente o crea uno nuevo, y corrige las
// ventas ya subidas. Vive en Captura, debajo de la subida POS.
// Los mapeos se guardan en la tabla mapeo_pos (BD) y a partir de ahí
// aplican a las próximas subidas del reporte POS; las ventas pasadas
// se corrigen con "Corregir ventas pasadas" por clave.
import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Link2, Plus, Search, Wrench } from 'lucide-react';
import { useDashboard } from '../store/DashboardContext.jsx';
import { fmtMoney, fmtNum, num, weekNum } from '../lib/utils.js';
import { GRUPO_PROPUESTO_POS } from '../lib/posGrupoPropuesto.js';
import { SectionTitle } from './ui.jsx';

const norm = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const SQL_HINT =
  'Revisa que hayas corrido el SQL Supabase-Cantaros-Mapeo-POS-Editor.sql en Supabase y expuesto la tabla mapeo_pos en la Data API.';

export default function MapeoPos() {
  const d = useDashboard();
  const [unmapped, setUnmapped] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(null);
  const [correcting, setCorrecting] = useState(null);
  // Mapeos guardados en esta sesión, con su botón para corregir ventas pasadas.
  const [saved, setSaved] = useState([]);
  const [status, setStatus] = useState('');
  // Buscar un producto ya mapeado (para revisar o cambiar su asignación).
  const [editQuery, setEditQuery] = useState('');
  const [editResults, setEditResults] = useState([]);
  const [editLoading, setEditLoading] = useState(false);
  const [editExpanded, setEditExpanded] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [editSaving, setEditSaving] = useState(null);

  const grupos = useMemo(() => {
    const set = new Set();
    d.products.forEach((p) => {
      if (p.grupo) set.add(p.grupo);
    });
    return [...set].sort((a, b) => a.localeCompare(b, 'es'));
  }, [d.products]);

  const mappingOf = (posClave) => (d.effectivePosMap || {})[String(posClave)] || null;
  const productOf = (clave) => (d.productsByClave || {})[clave] || null;

  const refresh = async () => {
    const list = await d.loadUnmappedPos();
    setUnmapped(list);
  };

  useEffect(() => {
    if (!d.live) return;
    let alive = true;
    setLoading(true);
    d.loadUnmappedPos()
      .then((list) => {
        if (alive) setUnmapped(list);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.live]);

  // Búsqueda de ya mapeados con debounce (no pegarle a la BD por tecla).
  useEffect(() => {
    const q = editQuery.trim();
    if (q.length < 2) {
      setEditResults([]);
      return;
    }
    const t = setTimeout(async () => {
      setEditLoading(true);
      const res = await d.searchPosCatalog(q);
      setEditResults(res);
      setEditLoading(false);
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editQuery]);

  const totalUnmapped = useMemo(() => unmapped.reduce((a, r) => a + num(r.total), 0), [unmapped]);

  const filtered = useMemo(() => {
    const q = norm(search);
    if (!q) return unmapped;
    return unmapped.filter(
      (r) => norm(r.descripcion).includes(q) || norm(r.pos_clave).includes(q),
    );
  }, [unmapped, search]);

  const prodMatches = useMemo(() => {
    const q = norm(draft && draft.prodQuery);
    const list = d.products.filter((p) => {
      if (!q) return true;
      return norm(p.nombre).includes(q) || norm(p.grupo).includes(q) || norm(p.clave).includes(q);
    });
    return list.slice(0, 30);
  }, [d.products, draft]);

  const editProdMatches = useMemo(() => {
    const q = norm(editDraft && editDraft.prodQuery);
    const list = d.products.filter((p) => {
      if (!q) return true;
      return norm(p.nombre).includes(q) || norm(p.grupo).includes(q) || norm(p.clave).includes(q);
    });
    return list.slice(0, 30);
  }, [d.products, editDraft]);

  // Aviso si el nombre del producto nuevo ya existe en la base.
  const duplicateName = useMemo(() => {
    if (!draft || draft.mode !== 'nuevo' || !draft.nombre.trim()) return null;
    const n = norm(draft.nombre.trim());
    return d.products.find((p) => norm(p.nombre) === n) || null;
  }, [d.products, draft]);

  const openRow = (row) => {
    if (expanded === row.pos_clave) {
      setExpanded(null);
      return;
    }
    const proposed = GRUPO_PROPUESTO_POS[row.pos_clave] || '';
    setDraft({
      mode: 'existente',
      prodQuery: '',
      selectedClave: '',
      nombre: row.descripcion || 'Producto ' + row.pos_clave,
      grupo: grupos.includes(proposed) ? proposed : '',
      precio: row.avgPrice != null ? String(row.avgPrice) : '',
      costo: '',
    });
    setExpanded(row.pos_clave);
  };

  const saveRow = async (row) => {
    if (mappingOf(row.pos_clave)) return; // ya mapeado: no se guarda, solo se corrige
    setSaving(row.pos_clave);
    try {
      let productClave;
      let productName;
      let unitCost;
      if (draft.mode === 'existente') {
        const prod = productOf(draft.selectedClave);
        if (!prod) {
          setStatus('Elige un producto base para asignar.');
          setSaving(null);
          return;
        }
        productClave = prod.clave;
        productName = prod.nombre;
        unitCost = prod.costo_unitario;
        await d.savePosMapping(row.pos_clave, productClave, unitCost);
      } else {
        if (!draft.nombre.trim()) {
          setStatus('El producto nuevo necesita un nombre.');
          setSaving(null);
          return;
        }
        if (!draft.grupo) {
          setStatus('Elige un grupo para el producto nuevo.');
          setSaving(null);
          return;
        }
        const created = await d.createBaseProduct({
          nombre: draft.nombre.trim(),
          grupo: draft.grupo,
          precio_pos: draft.precio === '' ? null : num(draft.precio),
          costo_unitario: draft.costo === '' ? null : num(draft.costo),
        });
        productClave = created.clave;
        productName = created.nombre;
        unitCost = created.costo_unitario;
        await d.savePosMapping(row.pos_clave, productClave, unitCost);
      }
      setUnmapped((prev) => prev.filter((r) => r.pos_clave !== row.pos_clave));
      setSaved((prev) => [
        {
          pos_clave: row.pos_clave,
          descripcion: row.descripcion,
          product_clave: productClave,
          productName,
          corrected: null,
        },
        ...prev,
      ]);
      setExpanded(null);
      setStatus(
        'Mapeo guardado: ' +
          (row.descripcion || row.pos_clave) +
          ' → ' +
          productName +
          '. Las próximas subidas ya lo usan; corrige las ventas pasadas con el botón de abajo.',
      );
    } catch (err) {
      setStatus('No se pudo guardar: ' + (err.message || err) + ' ' + SQL_HINT);
    }
    setSaving(null);
  };

  const correctRow = async (posClave, descripcion) => {
    setCorrecting(posClave);
    try {
      const res = await d.applyMappingToHistory(posClave);
      setSaved((prev) =>
        prev.map((s) => (s.pos_clave === posClave ? { ...s, corrected: res.count } : s)),
      );
      await refresh();
      setStatus(
        'Ventas pasadas corregidas: ' +
          res.count +
          ' filas de ' +
          (descripcion || posClave) +
          ' ya tienen producto y grupo en el Panel.',
      );
    } catch (err) {
      setStatus('No se pudieron corregir las ventas pasadas: ' + (err.message || err) + ' ' + SQL_HINT);
    }
    setCorrecting(null);
  };

  const openEdit = (item) => {
    if (editExpanded === item.pos_clave) {
      setEditExpanded(null);
      return;
    }
    const m = mappingOf(item.pos_clave);
    const prod = m ? productOf(m[0]) : null;
    setEditDraft({
      prodQuery: '',
      selectedClave: prod ? prod.clave : '',
      costo: m && m[1] != null ? String(m[1]) : prod && prod.costo_unitario != null ? String(prod.costo_unitario) : '',
    });
    setEditExpanded(item.pos_clave);
  };

  const saveEdit = async (item) => {
    const wasMapped = !!mappingOf(item.pos_clave);
    const prod = productOf(editDraft.selectedClave);
    if (!prod) {
      setStatus('Elige un producto base para asignar.');
      return;
    }
    setEditSaving(item.pos_clave);
    try {
      const unitCost = editDraft.costo === '' ? prod.costo_unitario : num(editDraft.costo);
      await d.savePosMapping(item.pos_clave, prod.clave, unitCost);
      if (!wasMapped) {
        setSaved((prev) => [
          {
            pos_clave: item.pos_clave,
            descripcion: item.descripcion,
            product_clave: prod.clave,
            productName: prod.nombre,
            corrected: null,
          },
          ...prev,
        ]);
        await refresh();
      }
      setEditExpanded(null);
      setStatus(
        'Mapeo actualizado: ' +
          (item.descripcion || item.pos_clave) +
          ' → ' +
          prod.nombre +
          (wasMapped ? '.' : ' Las próximas subidas ya lo usan; corrige las ventas pasadas con el botón de abajo.'),
      );
    } catch (err) {
      setStatus('No se pudo guardar: ' + (err.message || err) + ' ' + SQL_HINT);
    }
    setEditSaving(null);
  };

  return (
    <div className="glass-card rounded-3xl p-4 sm:p-5">
      <SectionTitle
        title="Mapeo de productos Soft Restaurant"
        subtitle="Los productos del reporte POS que no tienen producto base caen en “Sin grupo” en el Panel. Aquí los asignas a uno existente o creas uno nuevo; el mapeo se guarda y aplica a las próximas subidas."
      />
      <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
        {loading ? (
          'Cargando productos sin mapear…'
        ) : (
          <>
            <b className="text-slate-900 dark:text-white">{fmtNum(unmapped.length)} productos sin mapear</b>
            {' · '}
            <b className="text-slate-900 dark:text-white">{fmtMoney(totalUnmapped)}</b> en ventas
          </>
        )}
      </p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        Guardar el mapeo no corrige las ventas ya subidas: después de guardar usa “Corregir ventas pasadas”
        y esas filas toman su grupo y costo en el Panel. Si un producto ya estaba mapeado, cambiarlo aquí lo sobrescribe.
      </p>
      {status && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{status}</p>}

      {saved.length > 0 && (
        <div className="mt-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/60 dark:border-emerald-400/20 p-3">
          <p className="text-sm font-bold text-emerald-800 dark:text-emerald-200">Mapeos guardados en esta sesión</p>
          <ul className="mt-2 space-y-2">
            {saved.map((s) => (
              <li key={s.pos_clave} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-slate-700 dark:text-slate-200">
                  {s.descripcion || s.pos_clave} → <b>{s.productName}</b>
                </span>
                {s.corrected == null ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={correcting === s.pos_clave}
                    onClick={() => correctRow(s.pos_clave, s.descripcion)}
                  >
                    <Wrench size={15} /> {correcting === s.pos_clave ? 'Corrigiendo…' : 'Corregir ventas pasadas'}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 size={15} /> {s.corrected} filas corregidas
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="relative mt-4">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar sin mapear por descripción o clave…"
          className="input pl-9"
          aria-label="Buscar producto sin mapear"
        />
      </div>

      {loading ? (
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Cargando…</p>
      ) : filtered.length ? (
        <ul className="mt-3 space-y-2">
          {filtered.map((r) => {
            const m = mappingOf(r.pos_clave);
            const mappedProd = m ? productOf(m[0]) : null;
            return (
              <li
                key={r.pos_clave}
                className="rounded-2xl bg-white/60 dark:bg-white/5 border border-white/60 dark:border-white/10 p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white text-sm">
                      {r.descripcion || 'Clave POS ' + r.pos_clave}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Clave {r.pos_clave} · {fmtMoney(r.total)} · {fmtNum(r.qty)} uds ·{' '}
                      {r.weeks.map((w) => 'Sem ' + weekNum(w)).join(', ')}
                    </p>
                    {m && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Ya mapeado: <b className="text-slate-700 dark:text-slate-200">{mappedProd ? mappedProd.nombre : m[0]}</b>
                        {mappedProd ? ' · ' + mappedProd.grupo : ''} · costo{' '}
                        {m[1] != null ? fmtMoney(m[1]) : 'sin costo'} — las próximas subidas ya lo usan.
                      </p>
                    )}
                  </div>
                  {m ? (
                    <button
                      type="button"
                      className="btn-secondary shrink-0"
                      disabled={correcting === r.pos_clave}
                      onClick={() => correctRow(r.pos_clave, r.descripcion)}
                    >
                      <Wrench size={15} /> {correcting === r.pos_clave ? 'Corrigiendo…' : 'Corregir ventas pasadas'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-primary shrink-0"
                      onClick={() => openRow(r)}
                    >
                      <Link2 size={15} /> {expanded === r.pos_clave ? 'Cerrar' : 'Mapear'}
                    </button>
                  )}
                </div>

                {expanded === r.pos_clave && !m && draft && (
                  <div className="mt-3 border-t border-slate-200/60 dark:border-white/10 pt-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={draft.mode === 'existente' ? 'btn-primary' : 'btn-secondary'}
                        onClick={() => setDraft({ ...draft, mode: 'existente' })}
                      >
                        Asignar a producto existente
                      </button>
                      <button
                        type="button"
                        className={draft.mode === 'nuevo' ? 'btn-primary' : 'btn-secondary'}
                        onClick={() => setDraft({ ...draft, mode: 'nuevo' })}
                      >
                        <Plus size={15} /> Crear producto nuevo
                      </button>
                    </div>

                    {draft.mode === 'existente' ? (
                      <div className="mt-3 grid gap-3">
                        <label className="block">
                          <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Buscar producto base
                          </span>
                          <input
                            type="search"
                            value={draft.prodQuery}
                            onChange={(e) => setDraft({ ...draft, prodQuery: e.target.value })}
                            placeholder="Escribe nombre, grupo o clave…"
                            className="input mt-1"
                          />
                        </label>
                        <label className="block">
                          <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Producto base
                          </span>
                          <select
                            value={draft.selectedClave}
                            onChange={(e) => setDraft({ ...draft, selectedClave: e.target.value })}
                            className="input mt-1"
                          >
                            <option value="">Elige un producto…</option>
                            {prodMatches.map((p) => (
                              <option key={p.clave} value={p.clave}>
                                {p.nombre} · {p.grupo} · {p.precio_pos != null ? fmtMoney(p.precio_pos) : 'sin precio'}
                              </option>
                            ))}
                          </select>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            Muestra hasta 30 coincidencias; afina la búsqueda para ver más.
                          </span>
                        </label>
                        {draft.selectedClave && productOf(draft.selectedClave) && (
                          <p className="text-sm text-slate-600 dark:text-slate-300">
                            Costo del producto:{' '}
                            {productOf(draft.selectedClave).costo_unitario != null
                              ? fmtMoney(productOf(draft.selectedClave).costo_unitario)
                              : 'sin costo'}{' '}
                            · se usará ese costo para las ventas.
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="mt-3 grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
                        <label className="block">
                          <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Nombre del producto
                          </span>
                          <input
                            type="text"
                            value={draft.nombre}
                            onChange={(e) => setDraft({ ...draft, nombre: e.target.value })}
                            className="input mt-1"
                          />
                        </label>
                        <label className="block">
                          <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Grupo
                          </span>
                          <select
                            value={draft.grupo}
                            onChange={(e) => setDraft({ ...draft, grupo: e.target.value })}
                            className="input mt-1"
                          >
                            <option value="">Elige un grupo…</option>
                            {grupos.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Precio de venta $
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={draft.precio}
                            onChange={(e) => setDraft({ ...draft, precio: e.target.value })}
                            className="input mt-1"
                          />
                        </label>
                        <label className="block">
                          <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Costo unitario $ (opcional)
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={draft.costo}
                            onChange={(e) => setDraft({ ...draft, costo: e.target.value })}
                            className="input mt-1"
                          />
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            Si no lo sabes, déjalo vacío; se puede poner después.
                          </span>
                        </label>
                        {duplicateName && (
                          <p className="text-sm text-amber-600 dark:text-amber-400 sm:col-span-2">
                            Ya existe “{duplicateName.nombre}” ({duplicateName.grupo}). Mejor usa “Asignar a producto
                            existente” para no duplicarlo.
                          </p>
                        )}
                      </div>
                    )}

                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={saving === r.pos_clave}
                        onClick={() => saveRow(r)}
                      >
                        {saving === r.pos_clave ? 'Guardando…' : 'Guardar mapeo'}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
          Sin productos sin mapear. Si subes un reporte POS con productos nuevos, aparecen aquí.
        </p>
      )}

      <div className="mt-5 border-t border-slate-200/60 dark:border-white/10 pt-4">
        <p className="font-bold text-slate-900 dark:text-white text-sm">Buscar un producto ya mapeado</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Busca por descripción para revisar o cambiar su asignación (producto base o costo).
        </p>
        <div className="relative mt-2">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="search"
            value={editQuery}
            onChange={(e) => setEditQuery(e.target.value)}
            placeholder="Ej. TECATE LIGHT…"
            className="input pl-9"
            aria-label="Buscar un producto ya mapeado"
          />
        </div>
        {editLoading && <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Buscando…</p>}
        {!editLoading && editResults.length > 0 && (
          <ul className="mt-3 space-y-2">
            {editResults.map((item) => {
              const m = mappingOf(item.pos_clave);
              const mappedProd = m ? productOf(m[0]) : null;
              return (
                <li
                  key={item.pos_clave}
                  className="rounded-2xl bg-white/60 dark:bg-white/5 border border-white/60 dark:border-white/10 p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white text-sm">{item.descripcion}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Clave {item.pos_clave} ·{' '}
                        {m ? (
                          <>
                            Asignado a <b className="text-slate-700 dark:text-slate-200">{mappedProd ? mappedProd.nombre : m[0]}</b>
                            {mappedProd ? ' · ' + mappedProd.grupo : ''} · costo{' '}
                            {m[1] != null ? fmtMoney(m[1]) : 'sin costo'}
                          </>
                        ) : (
                          'Sin mapear'
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary shrink-0"
                      onClick={() => openEdit(item)}
                    >
                      {editExpanded === item.pos_clave ? 'Cerrar' : 'Cambiar'}
                    </button>
                  </div>
                  {editExpanded === item.pos_clave && editDraft && (
                    <div className="mt-3 border-t border-slate-200/60 dark:border-white/10 pt-3 grid gap-3">
                      <label className="block">
                        <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Buscar producto base
                        </span>
                        <input
                          type="search"
                          value={editDraft.prodQuery}
                          onChange={(e) => setEditDraft({ ...editDraft, prodQuery: e.target.value })}
                          placeholder="Escribe nombre, grupo o clave…"
                          className="input mt-1"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Producto base
                        </span>
                        <select
                          value={editDraft.selectedClave}
                          onChange={(e) => setEditDraft({ ...editDraft, selectedClave: e.target.value })}
                          className="input mt-1"
                        >
                          <option value="">Elige un producto…</option>
                          {editProdMatches.map((p) => (
                            <option key={p.clave} value={p.clave}>
                              {p.nombre} · {p.grupo} · {p.precio_pos != null ? fmtMoney(p.precio_pos) : 'sin precio'}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Costo unitario $
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={editDraft.costo}
                          onChange={(e) => setEditDraft({ ...editDraft, costo: e.target.value })}
                          className="input mt-1"
                        />
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Vacío = el costo del producto base. Este costo solo cambia el mapeo, no el costo del
                          producto base.
                        </span>
                      </label>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={editSaving === item.pos_clave}
                          onClick={() => saveEdit(item)}
                        >
                          {editSaving === item.pos_clave ? 'Guardando…' : 'Guardar cambio'}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
