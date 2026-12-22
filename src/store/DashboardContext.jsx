// Store central: estado y acciones de datos (Supabase). Portado de
// vercel-app/index.html. La UI solo consume este contexto.
import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  FALLBACK_INV_WEEK,
  FALLBACK_WEEK,
  loadConfig as loadCfg,
  sb,
  sbAll,
  sbChunks,
  storageDelete,
  storageUpload,
} from '../lib/supabase.js';
import {
  findHeaderRow,
  headerIndex,
  invDerived,
  parseReportPeriod,
  parseVendedoresReport,
  pick,
  readSpreadsheetWithMeta,
  ensureXLSX,
} from '../lib/files.js';
import {
  AREAS,
  DIAS,
  ESTADO_RESERVA,
  ESTADO_VISITA,
  MESES,
  fmtDateDMY,
  fmtHour12,
  mondayOf,
  num,
  parseWeekRef,
  prevWeekMonday,
  reservationsRangeTitle,
  toISODate,
  weekDays,
  weekLabel,
  weekNum,
  weekRangeTitle,
  weekStartFromPeriodStart,
} from '../lib/utils.js';
import { POS_MAP } from '../lib/posMap.js';
import { invSummary, periodRange } from '../lib/period.js';

// Mapa efectivo POS: el estático (POS_MAP) + el guardado en la BD
// (mapeo_pos); si hay conflicto, GANA LA BD. Las entradas con
// product_clave null (ej. 10005 CLAMATO PARA CERVEZA) no cuentan
// como mapeo: esas filas siguen en "Sin grupo".
function effectivePosMapFrom(dbMap) {
  const eff = {};
  Object.keys(POS_MAP).forEach((k) => {
    const m = POS_MAP[k];
    if (m && m[0]) eff[k] = m;
  });
  Object.keys(dbMap || {}).forEach((k) => {
    const m = dbMap[k];
    if (m && m[0]) eff[k] = m;
  });
  return eff;
}

const DashboardContext = createContext(null);

export function useDashboard() {
  return useContext(DashboardContext);
}

export function DashboardProvider({ children }) {
  const [live, setLive] = useState(false);
  const [liveError, setLiveError] = useState(null);
  const [configNeeded, setConfigNeeded] = useState(false);
  const [statusText, setStatusText] = useState('Conectando…');
  const [weeks, setWeeks] = useState([]);
  const [selectedWeek, setSelectedWeek] = useState(FALLBACK_WEEK);
  const [period, setPeriod] = useState('semana');
  const [horariosWeek, setHorariosWeek] = useState(() => toISODate(mondayOf(new Date())));
  const [products, setProducts] = useState([]);
  const [productsByClave, setProductsByClave] = useState({});
  const [salesRows, setSalesRows] = useState([]);
  const [salesDesc, setSalesDesc] = useState({});
  // Mapeo POS guardado en la BD (tabla mapeo_pos, editor en Captura):
  // { [pos_clave]: [product_clave, unit_cost] }. Se lee al arrancar y
  // se combina con POS_MAP; la BD gana si hay conflicto.
  const [posMapDb, setPosMapDb] = useState({});
  const [invResumen, setInvResumen] = useState([]);
  const [invBarra, setInvBarra] = useState([]);
  const [invCocina, setInvCocina] = useState([]);
  // Semana visible de inventario por área: independiente de la semana
  // global del Panel (como horariosWeek / reservacionesWeek). Solo se
  // inicializa en loadAll mientras siga en FALLBACK_INV_WEEK; después
  // solo la cambia el usuario (desplegable) o una subida.
  const [invViewWeekBarra, setInvViewWeekBarra] = useState(FALLBACK_INV_WEEK);
  const [invViewWeekCocina, setInvViewWeekCocina] = useState(FALLBACK_INV_WEEK);
  const [docs, setDocs] = useState([]);
  const [staff, setStaff] = useState([]);
  const [horarios, setHorarios] = useState([]);
  const [eventos, setEventos] = useState([]);
  const [reservacionesWeek, setReservacionesWeek] = useState(() => toISODate(mondayOf(new Date())));
  const [reservaciones, setReservaciones] = useState([]);
  // Bitácora de recepción: visitas sin reservación (walk-ins) de la
  // semana visible de Reservaciones.
  const [visitas, setVisitas] = useState([]);
  const [horariosReady, setHorariosReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // Ventas por vendedor (reporte "productos vendidos por mesero"):
  // semanas con detalle subido, semana visible y renglones de esa semana.
  const [vendedorWeeks, setVendedorWeeks] = useState([]); // [{ week, rows, total }]
  const [vendedorWeek, setVendedorWeek] = useState(null);
  const [vendedorRows, setVendedorRows] = useState([]);
  const [undoStaff, setUndoStaff] = useState(null);
  const undoTimerRef = useRef(null);
  // Si el usuario ya eligió semana a mano (desplegable del Topbar),
  // loadAll conserva su elección; si no, el Panel abre en la última
  // semana CON VENTAS (la más reciente de ventas_semanales).
  const userPickedWeekRef = useRef(false);

  // Mapa efectivo POS (estático + BD): se recalcula cuando cambia posMapDb.
  const effectivePosMap = useMemo(() => effectivePosMapFrom(posMapDb), [posMapDb]);

  const stateRef = useRef({});
  stateRef.current = {
    weeks, selectedWeek, period, horariosWeek, products, productsByClave,
    salesRows, salesDesc, posMapDb, effectivePosMap, invResumen, invBarra, invCocina, invViewWeekBarra,
    invViewWeekCocina, docs, staff, horarios, eventos, reservacionesWeek,
    reservaciones, horariosReady, loaded,
    vendedorWeeks, vendedorWeek, vendedorRows, undoStaff,
    visitas,
  };

  const setStatus = useCallback((ok, msg) => {
    setStatusText(msg);
    if (ok === true) setLiveError(null);
  }, []);

  const loadHorariosData = useCallback(async (weekOverride) => {
    const s = stateRef.current;
    const week = weekOverride || s.horariosWeek;
    try {
      const results = await Promise.all([
        sb('staff', { select: '*', query: { activo: 'eq.true' }, order: 'nombre.asc', limit: 500 }),
        sb('horarios', { select: '*', query: { week_start: 'eq.' + week }, limit: 1000 }),
        sb('eventos', { select: '*', query: { week_start: 'eq.' + week }, order: 'dia.asc', limit: 200 }),
      ]);
      setStaff(results[0] || []);
      setHorarios(results[1] || []);
      setEventos(results[2] || []);
      setHorariosReady(true);
    } catch (e) {
      setStaff([]);
      setHorarios([]);
      setEventos([]);
      setHorariosReady(false);
    }
  }, []);

  // Reservaciones: su propia semana (independiente de Horarios y del Panel)
  // y su propia lista de eventos de esa semana.
  const loadReservacionesData = useCallback(async (weekOverride) => {
    const s = stateRef.current;
    const week = weekOverride || s.reservacionesWeek;
    try {
      setReservaciones(
        (await sb('eventos', { select: '*', query: { week_start: 'eq.' + week }, order: 'dia.asc', limit: 200 })) || [],
      );
    } catch (e) {
      setReservaciones([]);
    }
  }, []);

  // Lunes ISO de una fecha (para recargar las visitas de la semana a la
  // que pertenece una fecha); si no hay fecha válida, la semana visible.
  const mondayOfFecha = (fecha, fallback) => {
    const p = String(fecha || '').split('-').map(Number);
    if (p.length < 3 || !p[0]) return fallback;
    return toISODate(mondayOf(new Date(p[0], p[1] - 1, p[2])));
  };

  // Bitácora de recepción: visitas sin reservación cuya fecha cae en la
  // semana visible de Reservaciones, ordenadas por fecha y hora.
  const loadVisitasData = useCallback(async (weekOverride) => {
    const s = stateRef.current;
    const week = weekOverride || s.reservacionesWeek;
    const days = weekDays(week);
    const gte = toISODate(days[0]);
    const lte = toISODate(days[6]);
    try {
      setVisitas(
        (await sb('visitas_recepcion', {
          select: '*',
          query: { fecha: ['gte.' + gte, 'lte.' + lte] },
          order: 'fecha.asc,hora_llegada.asc',
          limit: 500,
        })) || [],
      );
    } catch (e) {
      setVisitas([]);
    }
  }, []);

  const changeReservacionesWeek = useCallback(
    async (iso) => {
      const p = iso.split('-').map(Number);
      const monday = toISODate(mondayOf(new Date(p[0], p[1] - 1, p[2])));
      setReservacionesWeek(monday);
      await loadReservacionesData(monday);
      await loadVisitasData(monday);
      return monday;
    },
    [loadReservacionesData, loadVisitasData],
  );

  // Carga las filas de inventario de un área para una semana dada.
  const loadInvArea = useCallback(async (area, week) => {
    const table = area === 'barra' ? 'inventory_weekly' : 'inventory_cocina';
    const setter = area === 'barra' ? setInvBarra : setInvCocina;
    try {
      setter((await sb(table, { select: '*', query: { week_start: 'eq.' + week }, order: 'producto.asc', limit: 1000 })) || []);
    } catch (e) {
      setter([]);
    }
  }, []);

  // Semanas con inventario subido para un área, desc (desplegables).
  const invWeeksFor = useCallback((area) => {
    const s = stateRef.current;
    const set = {};
    s.invResumen.forEach((r) => {
      if (r.area === area) set[r.week_start] = true;
    });
    return Object.keys(set).sort().reverse();
  }, []);

  // Cambia la semana visible de inventario de un área y carga sus filas.
  const changeInvWeek = useCallback(
    async (area, iso) => {
      const p = String(iso).split('-').map(Number);
      const monday = toISODate(mondayOf(new Date(p[0], p[1] - 1, p[2])));
      if (area === 'barra') setInvViewWeekBarra(monday);
      else setInvViewWeekCocina(monday);
      await loadInvArea(area, monday);
      return monday;
    },
    [loadInvArea],
  );

  const loadWeekData = useCallback(async (overrides = {}) => {
    const s = stateRef.current;
    const w = overrides.week || s.selectedWeek;
    const per = overrides.period || s.period;
    const range = periodRange(w, per);
    const q =
      range.mode === 'eq'
        ? { week_start: 'eq.' + w }
        : { week_start: ['gte.' + range.gte, 'lte.' + range.lte] };
    try {
      setSalesRows((await sbAll('weekly_sales', { select: '*', query: q, order: 'total.desc' })) || []);
    } catch (e) {
      setSalesRows([]);
    }
    try {
      const imp = (await sbAll('ventas_pos_import', { select: 'clave,descripcion', query: q })) || [];
      const desc = {};
      imp.forEach((r) => {
        desc[String(r.clave)] = r.descripcion;
      });
      setSalesDesc(desc);
    } catch (e) {
      setSalesDesc({});
    }
    // El inventario se carga según la semana visible de cada área, NO
    // derivada de la semana global del Panel.
    const invW = overrides.invBarraWeek || s.invViewWeekBarra || FALLBACK_INV_WEEK;
    await loadInvArea('barra', invW);
    const invWC = overrides.invCocinaWeek || s.invViewWeekCocina || FALLBACK_INV_WEEK;
    await loadInvArea('cocina', invWC);
    await loadHorariosData();
    await loadReservacionesData();
    await loadVisitasData();
  }, [loadHorariosData, loadReservacionesData, loadVisitasData, loadInvArea]);

  // Mapeo POS de la BD (tabla mapeo_pos, editor en Captura): si la tabla
  // aún no existe (falta correr el SQL del editor), no rompe el
  // arranque: la app sigue con el mapa estático y el editor avisa al guardar.
  const loadPosMap = useCallback(async () => {
    try {
      const rows =
        (await sbAll('mapeo_pos', { select: 'pos_clave,product_clave,unit_cost' })) || [];
      const map = {};
      rows.forEach((r) => {
        if (r.pos_clave && r.product_clave) {
          map[String(r.pos_clave)] = [r.product_clave, r.unit_cost == null ? null : num(r.unit_cost)];
        }
      });
      setPosMapDb(map);
      return map;
    } catch (e) {
      setPosMapDb({});
      return {};
    }
  }, []);

  const buildWeekList = useCallback((weeksArr, invArr, current) => {
    const all = {};
    weeksArr.forEach((w) => {
      all[w.week_start] = true;
    });
    invArr.forEach((r) => {
      all[r.week_start] = true;
    });
    const list = Object.keys(all).sort().reverse();
    if (!list.length) list.push(FALLBACK_WEEK);
    // Última semana CON VENTAS (ventas_semanales); si no hay ventas, la
    // más reciente de la lista combinada. FALLBACK_WEEK solo es el
    // placeholder inicial antes de cargar.
    const latestSales = weeksArr.length
      ? weeksArr.map((w) => w.week_start).sort().reverse()[0]
      : null;
    const fallback = latestSales || list[0];
    if (userPickedWeekRef.current) {
      return { list, selected: list.indexOf(current) !== -1 ? current : fallback };
    }
    return { list, selected: fallback };
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const results = await Promise.all([
        sbAll('ventas_semanales', { select: '*', order: 'week_start.desc' }),
        sbAll('inventario_semanal_resumen', { select: '*', order: 'week_start.desc' }),
        sbAll('products', { select: 'clave,nombre,grupo,precio_pos,costo_unitario', order: 'nombre.asc' }),
        sbAll('documents', { select: '*', order: 'title.asc' }),
      ]);
      const w = results[0] || [];
      const inv = results[1] || [];
      const prods = results[2] || [];
      setWeeks(w);
      setInvResumen(inv);
      setProducts(prods);
      // Solo documentos con archivo real: las filas sin file_url (ejemplos
      // viejos) no se muestran aunque sigan en la tabla.
      setDocs((results[3] || []).filter((x) => x.file_url));
      const byClave = {};
      prods.forEach((p) => {
        byClave[p.clave] = p;
      });
      setProductsByClave(byClave);
      await loadPosMap();
      setLoaded(true);
      setLiveError(null);
      setLive(true);
      setStatusText('En vivo · Supabase');
      const { selected } = buildWeekList(w, inv, stateRef.current.selectedWeek);
      setSelectedWeek(selected);
      // La semana visible de inventario solo se inicializa mientras siga
      // en FALLBACK_INV_WEEK (primera carga): una vez que el usuario la
      // cambió o una subida la fijó, loadAll no la pisa. Se inicializa a
      // la última semana con inventario de cada área.
      const latestInvWeek = (area) => {
        const list = inv
          .filter((r) => r.area === area)
          .map((r) => r.week_start)
          .sort()
          .reverse();
        return list[0] || FALLBACK_INV_WEEK;
      };
      const effBarra =
        stateRef.current.invViewWeekBarra === FALLBACK_INV_WEEK ? latestInvWeek('barra') : stateRef.current.invViewWeekBarra;
      const effCocina =
        stateRef.current.invViewWeekCocina === FALLBACK_INV_WEEK ? latestInvWeek('cocina') : stateRef.current.invViewWeekCocina;
      if (stateRef.current.invViewWeekBarra === FALLBACK_INV_WEEK) setInvViewWeekBarra(effBarra);
      if (stateRef.current.invViewWeekCocina === FALLBACK_INV_WEEK) setInvViewWeekCocina(effCocina);
      await loadWeekData({ week: selected, invBarraWeek: effBarra, invCocinaWeek: effCocina });
    } catch (e) {
      setLiveError(e);
      setLive(false);
      setStatusText('Error al leer Supabase');
      throw e;
    }
  }, [buildWeekList, loadWeekData, loadPosMap]);

  const boot = useCallback(async () => {
    const ok = await loadCfg();
    if (!ok) {
      setConfigNeeded(true);
      setStatusText('Sin conexión a Supabase');
      return false;
    }
    setConfigNeeded(false);
    setStatusText('Conectando a Supabase…');
    try {
      await loadAll();
      return true;
    } catch (e) {
      return false;
    }
  }, [loadAll]);

  const changeWeek = useCallback(
    async (w) => {
      // Elección manual del usuario: a partir de aquí loadAll la conserva.
      userPickedWeekRef.current = true;
      setSelectedWeek(w);
      setStatusText('Cargando periodo…');
      await loadWeekData({ week: w });
      setStatusText('En vivo · Supabase');
    },
    [loadWeekData],
  );

  const changePeriod = useCallback(
    async (p) => {
      setPeriod(p);
      setStatusText('Cargando periodo…');
      await loadWeekData({ period: p });
      setStatusText('En vivo · Supabase');
    },
    [loadWeekData],
  );

  const changeHorariosWeek = useCallback(
    async (iso) => {
      const p = iso.split('-').map(Number);
      const monday = toISODate(mondayOf(new Date(p[0], p[1] - 1, p[2])));
      setHorariosWeek(monday);
      await loadHorariosData(monday);
      return monday;
    },
    [loadHorariosData],
  );

  /* ---------------- ventas por vendedor (reporte por mesero) ---------------- */
  // Lee las semanas con detalle subido y los renglones de la semana
  // visible. La semana visible es independiente de la del Panel.
  const refreshVendedores = useCallback(async (weekOverride) => {
    const all =
      (await sbAll('ventas_vendedor_detalle', {
        select: 'week_start,total',
        order: 'week_start.desc',
      })) || [];
    const byWeek = {};
    all.forEach((r) => {
      const w = byWeek[r.week_start] || (byWeek[r.week_start] = { week: r.week_start, rows: 0, total: 0 });
      w.rows += 1;
      w.total = Math.round((w.total + num(r.total)) * 100) / 100;
    });
    const list = Object.keys(byWeek)
      .sort()
      .reverse()
      .map((w) => byWeek[w]);
    setVendedorWeeks(list);
    const current = weekOverride || stateRef.current.vendedorWeek || (list[0] && list[0].week) || null;
    if (current) {
      setVendedorWeek(current);
      setVendedorRows(
        (await sbAll('ventas_vendedor_detalle', {
          select: '*',
          query: { week_start: 'eq.' + current },
          order: 'fecha.asc',
        })) || [],
      );
    } else {
      setVendedorWeek(null);
      setVendedorRows([]);
    }
    return list;
  }, []);

  // Sube el reporte "productos vendidos por mesero" (.xls/.xlsx/.csv).
  // Cada renglón lleva su semana ISO según su FECHA, así que un archivo
  // puede cubrir varias semanas. Re-subir el mismo archivo no duplica:
  // upsert por (week_start, folio, numcheque, movimiento).
  const uploadVendedores = useCallback(
    async ({ file }) => {
      const meta = await readSpreadsheetWithMeta(file);
      const parsed = parseVendedoresReport(meta.rows);
      if (!parsed.rows.length) throw new Error('El archivo no trae renglones de ventas por mesero.');
      const byWeek = {};
      parsed.rows.forEach((r) => {
        (byWeek[r.week_start] || (byWeek[r.week_start] = [])).push(r);
      });
      for (const week of Object.keys(byWeek).sort()) {
        const batch = byWeek[week];
        for (let i = 0; i < batch.length; i += 40) {
          await sb('ventas_vendedor_detalle', {
            method: 'POST',
            body: batch.slice(i, i + 40),
            prefer: 'resolution=merge-duplicates,return=representation',
            query: { on_conflict: 'week_start,folio,numcheque,movimiento' },
          });
        }
      }
      await refreshVendedores(parsed.weeks[0] && parsed.weeks[0].week);
      return { weeks: parsed.weeks, total: parsed.rows.length, skipped: parsed.skipped };
    },
    [refreshVendedores],
  );

  // Borra todos los renglones de detalle de una semana (con PIN en la UI).
  const deleteVendedorWeek = useCallback(
    async (week) => {
      await sb('ventas_vendedor_detalle', { method: 'DELETE', query: { week_start: 'eq.' + week } });
      await refreshVendedores();
    },
    [refreshVendedores],
  );

  /* ---------------- subidas ---------------- */
  const uploadPOS = useCallback(
    async ({ file, week }) => {
      const meta = await readSpreadsheetWithMeta(file);
      const rows = meta.rows;
      // Semana, en orden: (1) periodo del propio reporte
      // ("PRODUCTOS VENDIDOS DEL 01/11/2026 AL 09/11/2026"), (2) nombre de
      // la hoja o del archivo ("Semana 48"), (3) la semana elegida.
      let detectedFrom = null;
      let periodText = null;
      const periodInfo = parseReportPeriod(rows);
      if (periodInfo) {
        week = weekStartFromPeriodStart(periodInfo.start);
        detectedFrom = 'periodo';
        periodText = fmtDateDMY(periodInfo.start) + ' – ' + fmtDateDMY(periodInfo.end);
      } else {
        const det =
          parseWeekRef(meta.sheetName, stateRef.current.selectedWeek) ||
          parseWeekRef(file.name, stateRef.current.selectedWeek);
        if (det) {
          week = det;
          detectedFrom = 'hoja';
        }
      }
      const headerAt = findHeaderRow(rows, 'clave');
      if (headerAt === -1) throw new Error('El archivo no trae la columna CLAVE del reporte.');
      const idx = headerIndex(rows[headerAt]);
      if (idx.clave == null || idx.cantidad == null || idx.venta_total == null) {
        throw new Error('El archivo no trae las columnas del reporte (CLAVE, CANTIDAD, VENTA_TOTAL).');
      }
      const stagingByClave = {};
      const salesByClave = {};
      const noCost = [];
      for (let i = headerAt + 1; i < rows.length; i++) {
        const r = rows[i];
        const clave = String(pick(r, idx, ['clave']) || '').trim();
        if (!clave) continue;
        // La importación también guarda una fila por semana+clave: si Soft
        // repite la clave, se suman cantidades y totales y la descripción
        // conserva ambos productos.
        const st = {
          week_start: week,
          clave,
          descripcion: pick(r, idx, ['descripcion']) || null,
          grupo: pick(r, idx, ['grupo']) || null,
          precio: num(pick(r, idx, ['precio'])),
          cantidad: num(pick(r, idx, ['cantidad'])),
          venta_total: num(pick(r, idx, ['venta_total'])),
          costo: num(pick(r, idx, ['costo'])),
          costo_total: num(pick(r, idx, ['costo_total'])),
          venta_costo: num(pick(r, idx, ['venta_costo'])),
          precio_de_venta: num(pick(r, idx, ['precio_de_venta'])),
          precio_de_catalogo: num(pick(r, idx, ['precio_de_catalogo'])),
          venta_total_precio_catalogo: num(pick(r, idx, ['venta_total_precio_catalogo'])),
          tasa_iva: num(pick(r, idx, ['tasa_iva'])),
        };
        const prevSt = stagingByClave[clave];
        if (prevSt) {
          if (st.descripcion && prevSt.descripcion && !prevSt.descripcion.includes(st.descripcion)) {
            prevSt.descripcion += ' + ' + st.descripcion;
          }
          prevSt.cantidad += st.cantidad;
          prevSt.venta_total += st.venta_total;
          prevSt.costo_total += st.costo_total;
          prevSt.venta_costo += st.venta_costo;
          prevSt.venta_total_precio_catalogo += st.venta_total_precio_catalogo;
          prevSt.precio = prevSt.cantidad ? prevSt.venta_total / prevSt.cantidad : st.precio;
          prevSt.precio_de_venta = prevSt.precio;
        } else {
          stagingByClave[clave] = st;
        }
        // Mapa efectivo (estático + BD): las claves mapeadas desde el
        // editor en Captura ya aplican a las subidas nuevas.
        const map = (stateRef.current.effectivePosMap || POS_MAP)[clave];
        const qty = num(pick(r, idx, ['cantidad']));
        const price = num(pick(r, idx, ['precio']));
        const total = num(pick(r, idx, ['venta_total']));
        // Soft puede repetir una clave para dos productos (ej. 17002 en
        // semana 51). weekly_sales guarda una fila por semana+clave, así
        // que se suman cantidad y venta; el precio unitario queda
        // ponderado. La descripción de la importación conserva ambos productos.
        const prev = salesByClave[clave];
        if (prev) {
          prev.qty += qty;
          prev.total += total;
          prev.unit_price = prev.qty ? prev.total / prev.qty : price;
        } else {
          salesByClave[clave] = {
            week_start: week,
            product_clave: map ? map[0] : null,
            pos_clave: clave,
            qty,
            unit_price: price,
            unit_cost: map ? map[1] : null,
            total,
            source: 'soft_restaurant',
          };
        }
        if ((!map || map[1] == null) && !noCost.includes(pick(r, idx, ['descripcion']) || clave)) {
          noCost.push(pick(r, idx, ['descripcion']) || clave);
        }
      }
      const staging = Object.values(stagingByClave);
      const sales = Object.values(salesByClave);
      // Re-subir la misma semana reemplaza la importación anterior en vez
      // de duplicarla o tronar a medias contra el índice único.
      await sb('ventas_pos_import', { method: 'DELETE', query: { week_start: 'eq.' + week } });
      await sb('weekly_sales', {
        method: 'DELETE',
        query: { week_start: 'eq.' + week, source: 'eq.soft_restaurant' },
      });
      await sbChunks('ventas_pos_import', staging);
      await sbChunks('weekly_sales', sales);
      await loadAll();
      return { week, detected: !!detectedFrom, detectedFrom, periodText, total: staging.length, noCost };
    },
    [loadAll],
  );

  /* ---------------- mapeo POS (editor en Captura) ---------------- */
  // Guarda (o actualiza) el mapeo de una clave POS en la BD (mapeo_pos):
  // a partir de aquí las subidas nuevas del reporte POS ya usan este
  // producto y costo. Si la clave ya estaba en el mapa estático, la BD
  // gana. No toca el costo del producto base: el costo del mapeo es
  // independiente (un mismo producto base puede venderse a distinto
  // costo por presentación, ej. Pacífico Suave).
  const savePosMapping = useCallback(
    async (posClave, productClave, unitCost) => {
      const body = {
        pos_clave: String(posClave),
        product_clave: productClave,
        unit_cost: unitCost == null || unitCost === '' ? null : num(unitCost),
        updated_at: new Date().toISOString(),
      };
      await sb('mapeo_pos', {
        method: 'POST',
        body,
        prefer: 'resolution=merge-duplicates,return=representation',
        query: { on_conflict: 'pos_clave' },
      });
      setPosMapDb((prev) => ({ ...prev, [String(posClave)]: [productClave, body.unit_cost] }));
      await loadAll();
      return body;
    },
    [loadAll],
  );

  // Crea un producto base nuevo en products. La clave es la siguiente
  // B + número libre (las claves son B001..B193 y contiguas); se lee
  // la lista fresca antes de generarla para no chocar. El costo puede
  // quedar null (se puede poner después); la app ya muestra "—".
  const createBaseProduct = useCallback(
    async ({ nombre, grupo, precio_pos, costo_unitario }) => {
      const name = String(nombre || '').trim();
      if (!name) throw new Error('El producto necesita un nombre.');
      if (!grupo) throw new Error('Elige un grupo para el producto.');
      const existing = (await sbAll('products', { select: 'clave' })) || [];
      let max = 0;
      existing.forEach((p) => {
        const m = /^B(\d+)$/.exec(String(p.clave || ''));
        if (m) max = Math.max(max, parseInt(m[1], 10));
      });
      const clave = 'B' + String(max + 1).padStart(3, '0');
      const body = {
        clave,
        nombre: name,
        grupo,
        precio_pos: precio_pos == null || precio_pos === '' ? null : num(precio_pos),
        costo_unitario: costo_unitario == null || costo_unitario === '' ? null : num(costo_unitario),
      };
      const inserted = await sb('products', { method: 'POST', body, prefer: 'return=representation' });
      await loadAll();
      return (Array.isArray(inserted) ? inserted[0] : inserted) || body;
    },
    [loadAll],
  );

  // Corrige las ventas YA subidas de una clave POS: pone product_clave
  // y unit_cost (del mapa efectivo) a las filas que hoy tienen
  // product_clave NULL. Devuelve cuántas filas se corrigieron.
  const applyMappingToHistory = useCallback(
    async (posClave) => {
      const map = (stateRef.current.effectivePosMap || {})[String(posClave)];
      if (!map || !map[0]) throw new Error('Esa clave POS no tiene mapeo guardado.');
      const updated =
        (await sb('weekly_sales', {
          method: 'PATCH',
          query: { pos_clave: 'eq.' + String(posClave), product_clave: 'is.null' },
          body: { product_clave: map[0], unit_cost: map[1] == null ? null : map[1] },
          prefer: 'return=representation',
        })) || [];
      await loadAll();
      return { count: Array.isArray(updated) ? updated.length : 0 };
    },
    [loadAll],
  );

  // Productos POS sin mapear (filas de weekly_sales con product_clave
  // NULL), agrupados por clave POS: venta total, unidades y semanas
  // donde aparece, con su descripción del reporte importado.
  const loadUnmappedPos = useCallback(async () => {
    try {
      const [rows, imp] = await Promise.all([
        sbAll('weekly_sales', {
          select: 'week_start,pos_clave,total,qty',
          query: { product_clave: 'is.null' },
        }),
        sbAll('ventas_pos_import', { select: 'clave,descripcion' }),
      ]);
      const desc = {};
      (imp || []).forEach((r) => {
        desc[String(r.clave)] = r.descripcion;
      });
      const agg = {};
      (rows || []).forEach((r) => {
        const k = String(r.pos_clave);
        const a = agg[k] || (agg[k] = { pos_clave: k, descripcion: desc[k] || null, total: 0, qty: 0, weeks: {} });
        a.total += num(r.total);
        a.qty += num(r.qty);
        a.weeks[r.week_start] = true;
      });
      return Object.values(agg)
        .map((a) => ({
          ...a,
          weeks: Object.keys(a.weeks).sort(),
          avgPrice: a.qty ? Math.round((a.total / a.qty) * 100) / 100 : null,
        }))
        .sort((a, b) => b.total - a.total);
    } catch (e) {
      return [];
    }
  }, []);

  // Busca en el catálogo POS importado (ventas_pos_import) por
  // descripción, para revisar o cambiar un mapeo ya existente.
  const searchPosCatalog = useCallback(async (q) => {
    const query = String(q || '').trim();
    if (query.length < 2) return [];
    try {
      const rows =
        (await sb('ventas_pos_import', {
          select: 'clave,descripcion',
          query: { descripcion: 'ilike.*' + query + '*' },
          order: 'descripcion.asc',
          limit: 20,
        })) || [];
      return rows.map((r) => ({ pos_clave: String(r.clave), descripcion: r.descripcion }));
    } catch (e) {
      return [];
    }
  }, []);

  const uploadInventory = useCallback(
    async ({ file, area, week }) => {
      const meta = await readSpreadsheetWithMeta(file);
      const rows = meta.rows;
      // La semana elegida en el formulario es la autoridad: el nombre de
      // la hoja o del archivo ya no la sobrescribe. Si no viene semana,
      // la semana ISO anterior (la que acaba de cerrar).
      if (!week) week = prevWeekMonday();
      const headerAt = findHeaderRow(rows, 'producto');
      if (headerAt === -1) throw new Error('El archivo no trae la columna PRODUCTO.');
      const idx = headerIndex(rows[headerAt]);
      const out = [];
      for (let i = headerAt + 1; i < rows.length; i++) {
        const r = rows[i];
        const producto = String(pick(r, idx, ['producto']) || '').trim();
        if (!producto) continue;
        const others = r.filter((c, j) => j !== idx.producto && String(c == null ? '' : c).trim() !== '');
        if (!others.length) continue;
        if (/^resumen/i.test(producto)) continue;
        const v = {
          inicial: num(pick(r, idx, ['inicial', 'inventario_inicial'])),
          compras: num(pick(r, idx, ['compras'])),
          almacen: num(pick(r, idx, ['almacen', 'almacén'])),
          display: num(pick(r, idx, ['display'])),
          barra: num(pick(r, idx, ['barra'])),
          venta: num(pick(r, idx, ['venta'])),
          costo: num(pick(r, idx, ['costo', 'costo_unitario'])),
          minimo: num(pick(r, idx, ['minimo', 'mínimo'])),
        };
        const d = invDerived(v);
        out.push({
          week_start: week,
          seccion: pick(r, idx, ['seccion', 'sección']) || null,
          producto,
          unidad: pick(r, idx, ['unidad']) || null,
          inicial: v.inicial,
          compras: v.compras,
          almacen: v.almacen,
          display: v.display,
          barra: v.barra,
          venta: v.venta,
          total: d.total,
          diferencia: d.diferencia,
          minimo: v.minimo,
          perdido: d.perdido,
          pedido: d.pedido,
          sobrante: d.sobrante,
          costo: v.costo,
          valor_total: d.valor_total,
          perdido_pesos: d.perdido_pesos,
          pct_perdido: d.pct_perdido,
          sobrante_pesos: d.sobrante_pesos,
          pct_sobrante: d.pct_sobrante,
        });
      }
      const table = area === 'barra' ? 'inventory_weekly' : 'inventory_cocina';
      for (let i = 0; i < out.length; i += 40) {
        await sb(table, {
          method: 'POST',
          body: out.slice(i, i + 40),
          prefer: 'resolution=merge-duplicates,return=representation',
          query: { on_conflict: 'week_start,producto' },
        });
      }
      await loadAll();
      // Tras subir, la vista de inventario de esa área cambia a la semana
      // subida, para que se vea el contenido del archivo recién subido.
      await changeInvWeek(area, week);
      const perdido = out.reduce((a, r) => a + r.perdido_pesos, 0);
      const sobrante = out.reduce((a, r) => a + r.sobrante_pesos, 0);
      return { week, total: out.length, perdido, sobrante };
    },
    [loadAll, changeInvWeek],
  );

  /* ---------------- eliminar semana de ventas (PIN en la UI) ---------------- */
  const refreshUploadedWeeks = useCallback(async () => {
    const rows =
      (await sbAll('weekly_sales', {
        select: 'week_start',
        query: { source: 'eq.soft_restaurant' },
        order: 'week_start.desc',
      })) || [];
    const counts = {};
    rows.forEach((r) => {
      counts[r.week_start] = (counts[r.week_start] || 0) + 1;
    });
    return Object.keys(counts)
      .sort()
      .reverse()
      .map((w) => ({ week: w, count: counts[w] }));
  }, []);

  const deleteWeek = useCallback(
    async (week) => {
      await sb('weekly_sales', {
        method: 'DELETE',
        query: { week_start: 'eq.' + week, source: 'eq.soft_restaurant' },
      });
      await sb('ventas_pos_import', { method: 'DELETE', query: { week_start: 'eq.' + week } });
      await loadAll();
    },
    [loadAll],
  );

  /* ---------------- documentos ---------------- */
  const reloadDocs = useCallback(async () => {
    setDocs(((await sb('documents', { select: '*', order: 'title.asc' })) || []).filter((x) => x.file_url));
  }, []);

  const uploadDoc = useCallback(
    async ({ file, title, category, note }) => {
      const safe = String(file.name).replace(/[^A-Za-z0-9._-]/g, '_');
      const path = Date.now() + '-' + safe;
      const fileUrl = await storageUpload('documentos', path, file);
      await sb('documents', {
        method: 'POST',
        body: { title, category, note: note || null, file_url: fileUrl, file_path: path },
        prefer: 'return=representation',
      });
      await reloadDocs();
      return fileUrl;
    },
    [reloadDocs],
  );

  const deleteDoc = useCallback(
    async ({ id, filePath }) => {
      if (filePath) await storageDelete('documentos', filePath);
      await sb('documents', { method: 'DELETE', query: { id: 'eq.' + id } });
      await reloadDocs();
    },
    [reloadDocs],
  );

  /* ---------------- horarios: turnos y personal ---------------- */
  const saveShift = useCallback(
    async (staffId, dia, v) => {
      const s = stateRef.current;
      if (!v) {
        await sb('horarios', {
          method: 'DELETE',
          query: { week_start: 'eq.' + s.horariosWeek, staff_id: 'eq.' + staffId, dia: 'eq.' + dia },
        });
      } else {
        await sb('horarios', {
          method: 'POST',
          body: { week_start: s.horariosWeek, staff_id: staffId, dia, turno: v },
          prefer: 'resolution=merge-duplicates,return=representation',
          query: { on_conflict: 'week_start,staff_id,dia' },
        });
      }
      setHorarios((prev) => {
        const i = prev.findIndex((h) => h.staff_id === staffId && h.dia === dia);
        if (!v) {
          if (i !== -1) {
            const next = prev.slice();
            next.splice(i, 1);
            return next;
          }
          return prev;
        }
        if (i !== -1) {
          const next = prev.slice();
          next[i] = { ...next[i], turno: v };
          return next;
        }
        return [...prev, { week_start: s.horariosWeek, staff_id: staffId, dia, turno: v }];
      });
    },
    [],
  );

  const clearUndoTimer = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  }, []);

  const setUndoStaffTimed = useCallback(
    (undo) => {
      setUndoStaff(undo);
      clearUndoTimer();
      undoTimerRef.current = setTimeout(() => {
        setUndoStaff(null);
        loadHorariosData();
      }, 10000);
    },
    [clearUndoTimer, loadHorariosData],
  );

  const undoStaffChange = useCallback(async () => {
    const u = stateRef.current.undoStaff;
    if (!u) return;
    clearUndoTimer();
    await sb('staff', {
      method: 'PATCH',
      query: { id: 'eq.' + u.id },
      body: { nombre: u.prev.nombre, area: u.prev.area, activo: u.prev.activo },
    });
    setUndoStaff(null);
    await loadHorariosData();
  }, [clearUndoTimer, loadHorariosData]);

  const saveStaffEdit = useCallback(
    async (id, prev, nombre, area) => {
      await sb('staff', {
        method: 'PATCH',
        query: { id: 'eq.' + id },
        body: { nombre, area },
      });
      setUndoStaffTimed({ id, prev, kind: 'edit', until: Date.now() + 10000 });
      await loadHorariosData();
    },
    [loadHorariosData, setUndoStaffTimed],
  );

  const deleteStaff = useCallback(
    async (id, prev) => {
      await sb('staff', {
        method: 'PATCH',
        query: { id: 'eq.' + id },
        body: { activo: false },
      });
      setUndoStaffTimed({ id, prev, kind: 'delete', until: Date.now() + 10000 });
      await loadHorariosData();
    },
    [loadHorariosData, setUndoStaffTimed],
  );

  const submitStaff = useCallback(
    async (nombre, area) => {
      await sb('staff', {
        method: 'POST',
        body: { nombre, area, activo: true },
        prefer: 'return=representation',
      });
      await loadHorariosData();
    },
    [loadHorariosData],
  );

  const submitEvent = useCallback(
    async (body) => {
      await sb('eventos', { method: 'POST', body, prefer: 'return=representation' });
      await loadReservacionesData(body.week_start);
      await loadHorariosData();
    },
    [loadHorariosData, loadReservacionesData],
  );

  // Edita una reservación (PATCH por id): cambia cualquier campo, incluido
  // el estado. La cancelación no borra la ficha, solo cambia su estado.
  const updateEvent = useCallback(
    async (id, body) => {
      await sb('eventos', { method: 'PATCH', query: { id: 'eq.' + id }, body });
      await loadReservacionesData(body.week_start || stateRef.current.reservacionesWeek);
      await loadHorariosData();
    },
    [loadHorariosData, loadReservacionesData],
  );

  const deleteEvent = useCallback(
    async (id, week) => {
      await sb('eventos', { method: 'DELETE', query: { id: 'eq.' + id } });
      await loadReservacionesData(week);
      await loadHorariosData();
    },
    [loadHorariosData, loadReservacionesData],
  );

  /* ---------------- bitácora de recepción (walk-ins) ---------------- */
  const submitVisita = useCallback(
    async (body) => {
      await sb('visitas_recepcion', { method: 'POST', body, prefer: 'return=representation' });
      await loadVisitasData(mondayOfFecha(body.fecha, stateRef.current.reservacionesWeek));
    },
    [loadVisitasData],
  );

  const updateVisita = useCallback(
    async (id, body) => {
      await sb('visitas_recepcion', { method: 'PATCH', query: { id: 'eq.' + id }, body });
      await loadVisitasData(mondayOfFecha(body.fecha, stateRef.current.reservacionesWeek));
    },
    [loadVisitasData],
  );

  const deleteVisita = useCallback(
    async (id, week) => {
      await sb('visitas_recepcion', { method: 'DELETE', query: { id: 'eq.' + id } });
      await loadVisitasData(week);
    },
    [loadVisitasData],
  );

  const exportScheduleXLSX = useCallback(async () => {
    const XLSX = await ensureXLSX();
    const s = stateRef.current;
    const days = weekDays(s.horariosWeek);
    const aoa = [
      ['Semana ' + weekNum(s.horariosWeek) + ' · ' + weekRangeTitle(s.horariosWeek)],
      ['Cántaros, Cazos y Cantares · Calle Sol #840 Oriente, Ciudad Juárez'],
      [],
      ['#', 'Nombre'].concat(days.map((d, i) => DIAS[i])),
    ];
    const shiftMap = {};
    s.horarios.forEach((h) => {
      shiftMap[h.staff_id + '|' + h.dia] = h.turno || '';
    });
    let n = 0;
    AREAS.forEach((area) => {
      const members = s.staff.filter((x) => x.area === area);
      if (!members.length) return;
      aoa.push([area]);
      members.forEach((m) => {
        n++;
        aoa.push([n, m.nombre].concat(days.map((d) => shiftMap[m.id + '|' + toISODate(d)] || '')));
      });
    });
    if (s.eventos.length) {
      aoa.push([]);
      aoa.push(['Reservaciones de la semana']);
      aoa.push(['Día', 'Hora', 'Reservación', 'Tipo', 'Personas', 'Anticipo', 'Notas']);
      s.eventos.forEach((e) => {
        const d = days.find((x) => toISODate(x) === e.dia);
        const label = d ? DIAS[days.indexOf(d)] + ' ' + d.getDate() + ' ' + MESES[d.getMonth()] : e.dia;
        aoa.push([label, e.hora || '', e.titulo, e.tipo_evento || '', e.personas || '', e.anticipo != null ? num(e.anticipo) : '', e.nota || '']);
      });
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 6 }, { wch: 30 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Horarios');
    const fname = 'horarios-semana' + weekNum(s.horariosWeek) + '-' + s.horariosWeek + '.xlsx';
    XLSX.writeFile(wb, fname);
    return fname;
  }, []);

  const exportReservationsXLSX = useCallback(async () => {
    const XLSX = await ensureXLSX();
    const s = stateRef.current;
    const days = weekDays(s.reservacionesWeek);
    const aoa = [
      ['Semana ' + weekNum(s.reservacionesWeek) + ' · ' + reservationsRangeTitle(s.reservacionesWeek)],
      ['Cántaros, Cazos y Cantares · Calle Sol #840 Oriente, Ciudad Juárez'],
      [],
      ['Día', 'Hora', 'Reservación', 'Teléfono', 'Tipo', 'Personas', 'Mesa', 'Estado', 'Alergias', 'Canal', 'Anticipo', 'Notas'],
    ];
    s.reservaciones.forEach((e) => {
      const d = days.find((x) => toISODate(x) === e.dia);
      const label = d ? DIAS[days.indexOf(d)] + ' ' + d.getDate() + ' ' + MESES[d.getMonth()] : e.dia;
      aoa.push([
        label,
        e.hora || '',
        e.titulo,
        e.telefono || '',
        e.tipo_evento || '',
        e.personas || '',
        e.mesa || '',
        ESTADO_RESERVA[e.estado] || 'Pendiente',
        e.alergias || '',
        e.canal || '',
        e.anticipo != null ? num(e.anticipo) : '',
        e.nota || '',
      ]);
    });
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 16 }, { wch: 12 }, { wch: 34 }, { wch: 16 }, { wch: 14 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 22 }, { wch: 12 }, { wch: 12 }, { wch: 36 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Reservaciones');
    // Hoja 2: bitácora de recepción (visitas sin reservación) de la misma semana.
    const boa = [
      ['Bitácora de recepción · Semana ' + weekNum(s.reservacionesWeek) + ' · ' + reservationsRangeTitle(s.reservacionesWeek)],
      ['Cántaros, Cazos y Cantares · Calle Sol #840 Oriente, Ciudad Juárez'],
      [],
      ['Fecha', 'Hora llegada', 'Nombre', 'Mesa', 'Comensales', 'Primera visita', 'Cumpleaños', 'Teléfono', 'Alergias', 'Estado'],
    ];
    (s.visitas || []).forEach((v) => {
      const d = days.find((x) => toISODate(x) === v.fecha);
      const label = d ? DIAS[days.indexOf(d)] + ' ' + d.getDate() + ' ' + MESES[d.getMonth()] : v.fecha;
      boa.push([
        label,
        fmtHour12(v.hora_llegada),
        v.nombre || '',
        v.mesa || '',
        v.comensales || '',
        v.primera_visita ? 'Sí' : 'No',
        v.cumpleanos || '',
        v.telefono || '',
        v.alergias || '',
        ESTADO_VISITA[v.estado] || 'Sentado',
      ]);
    });
    const bws = XLSX.utils.aoa_to_sheet(boa);
    bws['!cols'] = [{ wch: 16 }, { wch: 12 }, { wch: 30 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 12 }, { wch: 16 }, { wch: 22 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, bws, 'Bitácora');
    const fname = 'reservaciones-semana' + weekNum(s.reservacionesWeek) + '-' + s.reservacionesWeek + '.xlsx';
    XLSX.writeFile(wb, fname);
    return fname;
  }, []);

  const value = useMemo(
    () => ({
      live, liveError, configNeeded, statusText,
      weeks, selectedWeek, period, horariosWeek,
      products, productsByClave, salesRows, salesDesc,
      posMapDb, effectivePosMap,
      invResumen, invBarra, invCocina, invViewWeekBarra, invViewWeekCocina,
      docs, staff, horarios, eventos, horariosReady, loaded,
      reservacionesWeek, reservaciones, visitas,
      vendedorWeeks, vendedorWeek, vendedorRows,
      undoStaff,
      setLive, setStatusText, setSelectedWeek, setPeriod, setHorariosWeek,
      setVendedorWeek,
      boot, loadAll, loadWeekData, loadHorariosData, loadReservacionesData,
      loadVisitasData, loadPosMap,
      changeWeek, changePeriod, changeHorariosWeek, changeReservacionesWeek,
      changeInvWeek, invWeeksFor,
      refreshVendedores, uploadVendedores, deleteVendedorWeek,
      uploadPOS, uploadInventory,
      savePosMapping, createBaseProduct, applyMappingToHistory,
      loadUnmappedPos, searchPosCatalog,
      refreshUploadedWeeks, deleteWeek,
      reloadDocs, uploadDoc, deleteDoc,
      saveShift, saveStaffEdit, deleteStaff, undoStaffChange, submitStaff,
      submitEvent, updateEvent, deleteEvent,
      submitVisita, updateVisita, deleteVisita,
      exportScheduleXLSX, exportReservationsXLSX,
      invSummaryFor: (area) =>
        invSummary(
          stateRef.current.invResumen,
          area,
          area === 'barra' ? stateRef.current.invViewWeekBarra : stateRef.current.invViewWeekCocina,
          area === 'barra' ? stateRef.current.invBarra : stateRef.current.invCocina,
        ),
    }),
    [
      live, liveError, configNeeded, statusText, weeks, selectedWeek, period,
      horariosWeek, products, productsByClave, salesRows, salesDesc, invResumen,
      posMapDb, effectivePosMap,
      invBarra, invCocina, invViewWeekBarra, invViewWeekCocina, docs, staff, horarios,
      eventos, horariosReady, loaded, reservacionesWeek, reservaciones,
      visitas,
      vendedorWeeks, vendedorWeek, vendedorRows,
      undoStaff, boot, loadAll, loadWeekData, loadHorariosData,
      loadReservacionesData, loadVisitasData, loadPosMap,
      changeWeek, changePeriod, changeHorariosWeek,
      changeReservacionesWeek, changeInvWeek, invWeeksFor,
      refreshVendedores, uploadVendedores,
      deleteVendedorWeek, uploadPOS, uploadInventory, refreshUploadedWeeks,
      savePosMapping, createBaseProduct, applyMappingToHistory,
      loadUnmappedPos, searchPosCatalog,
      deleteWeek, reloadDocs, uploadDoc, deleteDoc, saveShift, saveStaffEdit,
      deleteStaff, undoStaffChange, submitStaff, submitEvent, updateEvent,
      deleteEvent, submitVisita, updateVisita, deleteVisita,
      exportScheduleXLSX, exportReservationsXLSX,
    ],
  );

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}
