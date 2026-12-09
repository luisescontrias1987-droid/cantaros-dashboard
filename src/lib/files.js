// Lectura de archivos (CSV / Excel con SheetJS) e inventario derivado.
// Portado de vercel-app/index.html.
import { mondayOf, num, toISODate } from './utils.js';

let xlsxPromise = null;
export function ensureXLSX() {
  if (typeof window !== 'undefined' && window.XLSX) return Promise.resolve(window.XLSX);
  if (xlsxPromise) return xlsxPromise;
  xlsxPromise = import('xlsx').then((m) => m.default || m);
  return xlsxPromise;
}

// Lee un archivo .csv, .xls o .xlsx y devuelve sus filas como arreglos
// (primera hoja del libro en el caso de Excel) + el nombre de esa hoja,
// para detectar la semana ("Semana 48") del nombre de la hoja o del archivo.
export async function readSpreadsheetWithMeta(file) {
  const name = String(file.name || '').toLowerCase();
  if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
    const XLSX = await ensureXLSX();
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    return { rows: XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }), sheetName: wb.SheetNames[0] };
  }
  return { rows: parseCSV(await file.text()), sheetName: null };
}

export function parseCSV(text) {
  // Parser CSV con comillas, comas dentro de comillas y saltos \r\n.
  const rows = [];
  let cur = [];
  let inQ = false;
  let field = '';
  const s = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQ) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else inQ = false;
      } else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') {
      cur.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      cur.push(field);
      field = '';
      rows.push(cur);
      cur = [];
    } else field += c;
  }
  if (field !== '' || cur.length) {
    cur.push(field);
    rows.push(cur);
  }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
}

// Fecha de Excel: acepta Date, serial numérico de Excel (días desde
// 1899-12-30, lo que devuelve SheetJS sin cellDates) o texto
// dd/mm/aaaa o aaaa-mm-dd. Devuelve Date local (sin hora) o null.
export function parseExcelDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) {
    if (isNaN(v)) return null;
    return new Date(v.getFullYear(), v.getMonth(), v.getDate());
  }
  if (typeof v === 'number' && isFinite(v) && v > 20000 && v < 80000) {
    const d = new Date(Math.round((v - 25569) * 86400000));
    if (isNaN(d)) return null;
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return null;
}

// Reporte Soft Restaurant "PRODUCTOS VENDIDOS POR MESERO".
// Columnas: FOLIO, SERIEFOLIO, NUMCHEQUE, FECHA, CIERRE, MESA, MESERO,
// DESCUENTOCUENTA, CANTIDAD, CLAVEPROD, PRECIO, DESCUENTO,
// IDMESEROPRODUCTO, MOVIMIENTO, NOMBRE, DESCRIPCIONPRODUCTO,
// CLAVEGRUPO, DESCRIPCIONGRUPO, OBSERVACIONES.
// Reglas verificadas con el archivo SEMANA_49:
// - PRECIO ya trae el descuento aplicado (DESCUENTO es el %: Costillas
//   $949 al 20% = $759.20). El total del renglón es CANTIDAD × PRECIO;
//   NO se resta el descuento otra vez.
// - MESERO es el id numérico; NOMBRE es el vendedor ('BARRA' o
//   'PARA LLEVAR' cuando es venta de estación, no de mesero).
// - La semana ISO sale de FECHA (lunes). Un archivo puede traer varias
//   semanas (el de la 49 trae 3–6 dic = semana 49 y 7 dic = semana 50).
// - MOVIMIENTO es el número de renglón dentro del cheque; junto con
//   FOLIO + NUMCHEQUE identifica el renglón (IDMESEROPRODUCTO es
//   constante por folio y NO sirve de clave). Si el archivo no trae
//   MOVIMIENTO, se numera por orden dentro de cada folio.
// Devuelve { rows, weeks, skipped }: rows con week_start, fecha
// (aaaa-mm-dd), folio, numcheque, mesa, mesero_id, mesero, cantidad,
// claveprod, precio, descuento_pct, movimiento, producto, grupo, total;
// weeks ordenadas desc con renglones, total y vendedores por semana.
export function parseVendedoresReport(rows) {
  const headerAt = findHeaderRow(rows, 'folio');
  if (headerAt === -1) throw new Error('El archivo no trae la columna FOLIO del reporte de ventas por mesero.');
  const idx = headerIndex(rows[headerAt]);
  const need = ['folio', 'fecha', 'mesero', 'cantidad', 'precio', 'nombre'];
  if (need.some((n) => idx[n] == null)) {
    throw new Error('El archivo no trae las columnas del reporte (FOLIO, FECHA, MESERO, CANTIDAD, PRECIO, NOMBRE).');
  }
  const out = [];
  const perFolio = {};
  let skipped = 0;
  for (let i = headerAt + 1; i < rows.length; i++) {
    const r = rows[i];
    const folioRaw = pick(r, idx, ['folio']);
    if (folioRaw == null || String(folioRaw).trim() === '') {
      skipped++;
      continue;
    }
    const folio = Math.trunc(num(folioRaw));
    if (!folio) {
      skipped++;
      continue;
    }
    const fecha = parseExcelDate(pick(r, idx, ['fecha']));
    const mesero = String(pick(r, idx, ['nombre']) || '').trim();
    if (!fecha || !mesero) {
      skipped++;
      continue;
    }
    const numchequeRaw = pick(r, idx, ['numcheque']);
    const numcheque = numchequeRaw == null || String(numchequeRaw).trim() === '' ? null : Math.trunc(num(numchequeRaw));
    const folioKey = folio + '|' + (numcheque == null ? '' : numcheque);
    const movRaw = pick(r, idx, ['movimiento']);
    let movimiento;
    if (movRaw == null || String(movRaw).trim() === '') {
      perFolio[folioKey] = (perFolio[folioKey] || 0) + 1;
      movimiento = perFolio[folioKey];
    } else {
      movimiento = Math.trunc(num(movRaw));
    }
    const cantidad = num(pick(r, idx, ['cantidad']));
    const precio = num(pick(r, idx, ['precio']));
    out.push({
      week_start: toISODate(mondayOf(fecha)),
      fecha: toISODate(fecha),
      folio,
      numcheque,
      mesa: String(pick(r, idx, ['mesa']) || '').trim() || null,
      mesero_id: Math.trunc(num(pick(r, idx, ['mesero']))) || null,
      mesero,
      cantidad,
      claveprod: String(pick(r, idx, ['claveprod']) || '').trim() || null,
      precio,
      descuento_pct: num(pick(r, idx, ['descuento'])),
      movimiento,
      producto: String(pick(r, idx, ['descripcionproducto']) || '').trim() || null,
      grupo: String(pick(r, idx, ['descripciongrupo']) || '').trim() || null,
      total: Math.round(cantidad * precio * 100) / 100,
    });
  }
  // Resumen por semana (desc): renglones, total y vendedores.
  const byWeek = {};
  out.forEach((o) => {
    const w = byWeek[o.week_start] || (byWeek[o.week_start] = { week: o.week_start, rows: 0, total: 0, sellers: {} });
    w.rows += 1;
    w.total = Math.round((w.total + o.total) * 100) / 100;
    w.sellers[o.mesero] = true;
  });
  const weeks = Object.keys(byWeek)
    .sort()
    .reverse()
    .map((k) => ({ week: byWeek[k].week, rows: byWeek[k].rows, total: byWeek[k].total, sellers: Object.keys(byWeek[k].sellers).length }));
  return { rows: out, weeks, skipped };
}

// Lee el periodo de las filas de título del reporte POS, por ejemplo
// "PRODUCTOS VENDIDOS DEL 01/11/2026 AL 09/11/2026". Devuelve
// { start: Date, end: Date } o null si no hay periodo legible.
export function parseReportPeriod(rows) {
  const text = (rows || [])
    .slice(0, 12)
    .map((r) => r.map((c) => String(c == null ? '' : c)).join(' '))
    .join(' ');
  const m = text.match(/DEL\s+(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\s+AL\s+(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/i);
  if (!m) return null;
  const start = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  const end = new Date(Number(m[6]), Number(m[5]) - 1, Number(m[4]));
  if (isNaN(start) || isNaN(end)) return null;
  return { start, end };
}

// Normaliza un encabezado para buscarlo por nombre: minúsculas, espacios a
// guion bajo y fuera todo lo demás ("Costo unitario ($)" -> "costo_unitario").
// Sin esto, un encabezado con paréntesis o $ no empataba y esa columna se
// leía como vacía (el costo llegaba en 0 y todo el inventario valía $0).
function normHeader(h) {
  return String(h)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_áéíóúñü]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

export function findHeaderRow(rows, wanted) {
  // El CSV puede traer filas de título antes del encabezado: buscar la
  // primera fila que contenga la columna buscada.
  for (let i = 0; i < rows.length; i++) {
    const norm = rows[i].map((c) => normHeader(c));
    if (norm.indexOf(wanted) !== -1) return i;
  }
  return -1;
}

export function headerIndex(header) {
  const map = {};
  header.forEach((h, i) => {
    map[normHeader(h)] = i;
  });
  return map;
}

export function pick(row, idx, names) {
  for (const n of names) {
    const i = idx[n];
    if (i != null && row[i] != null && String(row[i]).trim() !== '') return row[i];
  }
  return null;
}

export function invDerived(v) {
  const total = num(v.almacen) + num(v.display) + num(v.barra);
  const base = num(v.inicial) + num(v.compras) - num(v.venta);
  const diferencia = total - base;
  const perdido = Math.max(0, -diferencia);
  const sobrante = Math.max(0, diferencia);
  const costo = num(v.costo);
  return {
    total,
    diferencia,
    perdido,
    pedido: 0,
    sobrante,
    valor_total: total * costo,
    perdido_pesos: perdido * costo,
    sobrante_pesos: sobrante * costo,
    pct_perdido:
      num(v.inicial) + num(v.compras) > 0 ? perdido / (num(v.inicial) + num(v.compras)) : 0,
    pct_sobrante:
      num(v.inicial) + num(v.compras) > 0 ? sobrante / (num(v.inicial) + num(v.compras)) : 0,
  };
}
