// Reservaciones + Bitácora de recepción: un solo libro de reservaciones
// (nombre, teléfono, día/hora, comensales, mesa, estado, alergias,
// canal, anticipo) con fichas legibles, edición y cambio de estado de
// un toque, y bitácora de visitas sin reservación para la recepción
// (mesa, primera visita, cumpleaños para promociones, alergias, estado).
// La cancelación NO borra la ficha, solo cambia su estado: así queda el
// cierre del día (cuántas había, cuántas vinieron, cuántas fallaron).
// La imagen/PDF del reporte siguen siendo solo de reservaciones; el
// Excel trae las dos hojas (Reservaciones + Bitácora).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Cake, CalendarDays, Check, ClipboardList, Eye,
  FileSpreadsheet, FileText, Pencil, Phone, Plus, Star, Trash2, UserCheck, Ban,
} from 'lucide-react';
import { useDashboard } from '../store/DashboardContext.jsx';
import {
  DIAS, ESTADO_RESERVA, ESTADO_VISITA, MESES, fmtHour12, fmtMoney, num,
  reservationsRangeTitle, toISODate, weekDays, weekLabel, weekNum,
} from '../lib/utils.js';
import { drawReservationsCanvas } from '../lib/canvas.js';
import { printReservationsPDF } from '../lib/print.js';
import { Chip, ConfirmModal, Modal, WeekStepper } from './ui.jsx';

// "7:00 PM" -> "19:00" (para precargar el input de hora al editar);
// si ya viene en 24h se deja tal cual.
const to24h = (h12) => {
  if (!h12) return '19:00';
  const m = String(h12).match(/(\d{1,2}):(\d{2})\s*([AP]M)/i);
  if (!m) return String(h12);
  let h = parseInt(m[1], 10);
  const ap = m[3].toUpperCase();
  if (ap === 'PM' && h !== 12) h += 12;
  if (ap === 'AM' && h === 12) h = 0;
  return String(h).padStart(2, '0') + ':' + m[2];
};

// "19:00" -> "7:00 PM" (así se guarda la hora de la reservación).
const fmtHour = (hhmm) => {
  if (!hhmm) return '';
  const p = String(hhmm).split(':');
  let h = parseInt(p[0], 10);
  const m = String(p[1] || '00').padStart(2, '0');
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  if (h === 0) h = 12;
  return h + ':' + m + ' ' + ap;
};

const telHref = (t) => 'tel:' + String(t || '').replace(/\D/g, '');

const fmtFechaCorta = (iso) => {
  if (!iso) return '';
  const p = String(iso).split('-');
  if (p.length < 3) return String(iso);
  return Number(p[2]) + ' ' + MESES[Number(p[1]) - 1];
};

const dayLabel = (days, iso) => {
  const dd = days.find((x) => toISODate(x) === iso);
  return dd ? DIAS[days.indexOf(dd)] + ' ' + dd.getDate() + ' ' + MESES[dd.getMonth()] : iso;
};

const nowHHMM = () => {
  const n = new Date();
  return String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0');
};

const TIPOS_EVENTO = ['Cumpleaños', 'Posada', 'Graduación', 'Boda', 'XV años', 'Empresarial', 'Otro'];
const CANALES = ['WhatsApp', 'Llamada', 'En persona', 'Facebook', 'Instagram', 'Otro'];
const COMENSALES_CHIPS = [2, 4, 6, 8, 10, 15, 20];

const ESTADO_BADGE = {
  pendiente: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  confirmada: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
  llego: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  no_llego: 'bg-red-500/15 text-red-700 dark:text-red-300',
  cancelada: 'bg-slate-500/15 text-slate-500 dark:text-slate-400',
};
const VISITA_BADGE = {
  espera: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  sentado: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  retiro: 'bg-slate-500/15 text-slate-500 dark:text-slate-400',
};

function EstadoBadge({ label, tone }) {
  return <span className={'shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ' + tone}>{label}</span>;
}

// Campo con etiqueta + ayuda textual corta debajo.
function Field({ label, hint, children, span }) {
  return (
    <label className={'block ' + (span || '')}>
      <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</span>
      {hint ? (
        <span className="mt-0.5 block text-[11px] font-normal normal-case tracking-normal text-slate-400 dark:text-slate-500">
          {hint}
        </span>
      ) : null}
      <span className="mt-1 block">{children}</span>
    </label>
  );
}

// Igual que Field pero en <div> (para grupos con botones: chips, Sí/No).
function FieldGroup({ label, hint, children, span }) {
  return (
    <div className={'block ' + (span || '')}>
      <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</span>
      {hint ? (
        <span className="mt-0.5 block text-[11px] font-normal normal-case tracking-normal text-slate-400 dark:text-slate-500">
          {hint}
        </span>
      ) : null}
      <div className="mt-1">{children}</div>
    </div>
  );
}

// Campos del formulario de reservación (crear y editar comparten).
function ReservationFields({ form, setForm, days, showEstado }) {
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <>
      <Field label="Día" hint="Día de la semana">
        <select value={form.dia} onChange={(e) => set('dia', e.target.value)} className="input" required>
          {days.map((dd, i) => (
            <option key={toISODate(dd)} value={toISODate(dd)}>
              {DIAS[i]} {dd.getDate()} {MESES[dd.getMonth()]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Hora" hint="Hora de la reservación">
        <input type="time" value={form.hora} onChange={(e) => set('hora', e.target.value)} className="input" />
      </Field>
      <Field label="Reservación / nombre" hint="¿A nombre de quién queda?">
        <input
          value={form.titulo}
          onChange={(e) => set('titulo', e.target.value)}
          className="input"
          placeholder="Ej. Posada de la familia Gómez"
          required
        />
      </Field>
      <Field label="Teléfono" hint="Para confirmar o avisar cambios por WhatsApp">
        <input
          type="tel"
          inputMode="tel"
          value={form.telefono}
          onChange={(e) => set('telefono', e.target.value)}
          className="input"
          placeholder="Ej. 656 123 4567"
        />
      </Field>
      <Field label="Tipo de evento" hint="Qué se celebra">
        <select value={form.tipo} onChange={(e) => set('tipo', e.target.value)} className="input">
          {TIPOS_EVENTO.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Cantidad de personas" hint="Comensales esperados">
        <input
          type="number"
          min="1"
          inputMode="numeric"
          value={form.personas}
          onChange={(e) => set('personas', e.target.value)}
          className="input"
          placeholder="Ej. 25"
        />
      </Field>
      <Field label="Mesa" hint="Si ya sabes dónde se sienta">
        <input value={form.mesa} onChange={(e) => set('mesa', e.target.value)} className="input" placeholder="Ej. 12 o Terraza 3" />
      </Field>
      <Field label="Anticipo ($)" hint="Lo que dejó apartado">
        <input
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          value={form.anticipo}
          onChange={(e) => set('anticipo', e.target.value)}
          className="input"
          placeholder="0.00"
        />
      </Field>
      <Field label="Alergias" hint="Se marca en ámbar en la ficha">
        <input
          value={form.alergias}
          onChange={(e) => set('alergias', e.target.value)}
          className="input"
          placeholder="Ej. Sin gluten, nuez"
        />
      </Field>
      <Field label="Canal" hint="Por dónde llegó la reservación">
        <select value={form.canal} onChange={(e) => set('canal', e.target.value)} className="input">
          {CANALES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Notas" hint="Ocasión, zona preferida, lo demás" span="sm:col-span-2">
        <input value={form.nota} onChange={(e) => set('nota', e.target.value)} className="input" placeholder="Ej. Mesa larga en terraza" />
      </Field>
      {showEstado ? (
        <Field label="Estado" hint="La cancelación no borra la ficha">
          <select value={form.estado} onChange={(e) => set('estado', e.target.value)} className="input">
            {Object.entries(ESTADO_RESERVA).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
    </>
  );
}

// Campos del formulario de la bitácora (crear y editar comparten).
function VisitaFields({ form, setForm, days }) {
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <>
      <Field label="Fecha" hint="Día de la llegada">
        <select value={form.fecha} onChange={(e) => set('fecha', e.target.value)} className="input" required>
          {days.map((dd, i) => (
            <option key={toISODate(dd)} value={toISODate(dd)}>
              {DIAS[i]} {dd.getDate()} {MESES[dd.getMonth()]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Hora de llegada" hint="A qué hora entró">
        <input type="time" value={form.hora} onChange={(e) => set('hora', e.target.value)} className="input" />
      </Field>
      <Field label="Nombre" hint="Opcional: así queda en la bitácora">
        <input value={form.nombre} onChange={(e) => set('nombre', e.target.value)} className="input" placeholder="Ej. Familia Gómez" />
      </Field>
      <Field label="Mesa" hint="Dónde se sentó">
        <input value={form.mesa} onChange={(e) => set('mesa', e.target.value)} className="input" placeholder="Ej. 5 o Terraza 2" />
      </Field>
      <FieldGroup label="Comensales" hint="Toca un número o escríbelo" span="sm:col-span-2">
        <input
          type="number"
          min="1"
          inputMode="numeric"
          value={form.comensales}
          onChange={(e) => set('comensales', e.target.value)}
          className="input"
          placeholder="Ej. 4"
        />
        <span className="mt-2 flex flex-wrap gap-1.5">
          {COMENSALES_CHIPS.map((n) => (
            <button
              type="button"
              key={n}
              onClick={() => set('comensales', String(n))}
              className={
                'rounded-full px-3 py-1.5 text-xs font-bold min-h-[36px] ' +
                (form.comensales === String(n)
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-white/70 text-slate-600 hover:bg-white dark:bg-white/10 dark:text-slate-200')
              }
            >
              {n}
            </button>
          ))}
        </span>
      </FieldGroup>
      <FieldGroup label="¿Primera visita?" hint="Para saludarlo como nuevo">
        <span className="flex gap-2">
          <Chip active={form.primera_visita === true} onClick={() => set('primera_visita', true)}>
            Sí
          </Chip>
          <Chip active={form.primera_visita === false} onClick={() => set('primera_visita', false)}>
            No
          </Chip>
        </span>
      </FieldGroup>
      <Field label="Cumpleaños" hint="Para enviarle promociones">
        <input type="date" value={form.cumpleanos} onChange={(e) => set('cumpleanos', e.target.value)} className="input" />
      </Field>
      <Field label="Teléfono" hint="Para enviarle promociones por WhatsApp">
        <input
          type="tel"
          inputMode="tel"
          value={form.telefono}
          onChange={(e) => set('telefono', e.target.value)}
          className="input"
          placeholder="Ej. 656 123 4567"
        />
      </Field>
      <Field label="Alergias" hint="Se marca en ámbar en la ficha">
        <input
          value={form.alergias}
          onChange={(e) => set('alergias', e.target.value)}
          className="input"
          placeholder="Ej. Sin gluten, nuez"
        />
      </Field>
      <Field label="Estado" hint="En qué quedó la visita">
        <select value={form.estado} onChange={(e) => set('estado', e.target.value)} className="input">
          {Object.entries(ESTADO_VISITA).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </Field>
    </>
  );
}

function ReservaCard({ e, days, canDelete, onEdit, onEstado, onDelete }) {
  const estado = e.estado || 'pendiente';
  const det = [];
  if (e.hora) det.push(e.hora);
  if (e.tipo_evento) det.push(e.tipo_evento);
  if (e.personas) det.push(e.personas + ' pers.');
  if (e.mesa) det.push('Mesa ' + e.mesa);
  return (
    <article className="rounded-2xl bg-white/60 dark:bg-white/5 border border-white/60 dark:border-white/10 px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={'text-base font-bold text-slate-900 dark:text-white leading-snug ' + (estado === 'cancelada' ? 'line-through opacity-60' : '')}>
            {e.titulo}
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
            {dayLabel(days, e.dia)}
            {det.length ? ' · ' + det.join(' · ') : ''}
          </p>
          {e.telefono ? (
            <a
              href={telHref(e.telefono)}
              className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-cyan-700 hover:underline dark:text-cyan-300"
            >
              <Phone size={14} /> {e.telefono}
            </a>
          ) : null}
        </div>
        <EstadoBadge label={ESTADO_RESERVA[estado] || 'Pendiente'} tone={ESTADO_BADGE[estado] || ESTADO_BADGE.pendiente} />
      </div>
      {e.alergias ? (
        <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-200 px-3 py-2 text-sm font-semibold">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" /> Alergias: {e.alergias}
        </p>
      ) : null}
      {e.nota ? <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">Nota: {e.nota}</p> : null}
      <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
        {e.canal ? (
          <span className="rounded-full bg-slate-900/5 dark:bg-white/10 px-2.5 py-1 font-semibold text-slate-600 dark:text-slate-300">
            {e.canal}
          </span>
        ) : null}
        {e.anticipo != null && num(e.anticipo) > 0 ? (
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-700 dark:text-emerald-300">
            Anticipo {fmtMoney(e.anticipo)}
          </span>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn-secondary !py-1.5 !min-h-[36px] !text-xs" onClick={() => onEdit(e)}>
          <Pencil size={14} /> Editar
        </button>
        {estado === 'pendiente' ? (
          <button
            type="button"
            className="rounded-full px-3 py-1.5 text-xs font-bold min-h-[36px] bg-cyan-500/15 text-cyan-700 hover:bg-cyan-500/25 dark:text-cyan-300"
            onClick={() => onEstado(e, 'confirmada')}
          >
            <span className="inline-flex items-center gap-1">
              <Check size={14} /> Confirmar
            </span>
          </button>
        ) : null}
        {estado !== 'llego' && estado !== 'cancelada' ? (
          <button
            type="button"
            className="rounded-full px-3 py-1.5 text-xs font-bold min-h-[36px] bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300"
            onClick={() => onEstado(e, 'llego')}
          >
            <span className="inline-flex items-center gap-1">
              <UserCheck size={14} /> Llegó
            </span>
          </button>
        ) : null}
        {estado !== 'no_llego' && estado !== 'cancelada' ? (
          <button
            type="button"
            className="rounded-full px-3 py-1.5 text-xs font-bold min-h-[36px] bg-red-500/10 text-red-600 hover:bg-red-500/20 dark:text-red-300"
            onClick={() => onEstado(e, 'no_llego')}
          >
            <span className="inline-flex items-center gap-1">
              <Ban size={14} /> No llegó
            </span>
          </button>
        ) : null}
        {estado !== 'cancelada' ? (
          <button
            type="button"
            className="rounded-full px-3 py-1.5 text-xs font-bold min-h-[36px] bg-slate-500/10 text-slate-600 hover:bg-slate-500/20 dark:text-slate-300"
            onClick={() => onEstado(e, 'cancelada')}
          >
            Cancelar
          </button>
        ) : null}
        {canDelete ? (
          <button
            type="button"
            aria-label={'Eliminar reservación ' + e.titulo}
            onClick={() => onDelete(e)}
            className="rounded-full p-2 text-red-500 hover:bg-red-500/10 min-h-[36px] min-w-[36px] flex items-center justify-center shrink-0"
          >
            <Trash2 size={16} />
          </button>
        ) : null}
      </div>
    </article>
  );
}

function VisitaCard({ v, days, canDelete, onEdit, onDelete }) {
  const estado = v.estado || 'sentado';
  const det = [];
  if (v.hora_llegada) det.push(fmtHour12(v.hora_llegada));
  if (v.comensales) det.push(v.comensales + ' pers.');
  if (v.mesa) det.push('Mesa ' + v.mesa);
  return (
    <article className="rounded-2xl bg-white/60 dark:bg-white/5 border border-white/60 dark:border-white/10 px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-bold text-slate-900 dark:text-white leading-snug">{v.nombre || 'Sin nombre'}</p>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
            {dayLabel(days, v.fecha)}
            {det.length ? ' · ' + det.join(' · ') : ''}
          </p>
          {v.telefono ? (
            <a
              href={telHref(v.telefono)}
              className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-cyan-700 hover:underline dark:text-cyan-300"
            >
              <Phone size={14} /> {v.telefono}
            </a>
          ) : null}
        </div>
        <span className="flex flex-col items-end gap-1.5 shrink-0">
          <EstadoBadge label={ESTADO_VISITA[estado] || 'Sentado'} tone={VISITA_BADGE[estado] || VISITA_BADGE.sentado} />
          {v.primera_visita ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-700 dark:text-amber-300">
              <Star size={12} /> Primera visita
            </span>
          ) : null}
        </span>
      </div>
      {v.cumpleanos ? (
        <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-300">
          <Cake size={15} /> Cumpleaños: {fmtFechaCorta(v.cumpleanos)}
        </p>
      ) : null}
      {v.alergias ? (
        <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-200 px-3 py-2 text-sm font-semibold">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" /> Alergias: {v.alergias}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn-secondary !py-1.5 !min-h-[36px] !text-xs" onClick={() => onEdit(v)}>
          <Pencil size={14} /> Editar
        </button>
        {canDelete ? (
          <button
            type="button"
            aria-label={'Eliminar visita ' + (v.nombre || v.fecha)}
            onClick={() => onDelete(v)}
            className="rounded-full p-2 text-red-500 hover:bg-red-500/10 min-h-[36px] min-w-[36px] flex items-center justify-center shrink-0"
          >
            <Trash2 size={16} />
          </button>
        ) : null}
      </div>
    </article>
  );
}

const EMPTY_EV = {
  dia: '',
  hora: '19:00',
  titulo: '',
  tipo: 'Posada',
  personas: '',
  anticipo: '',
  nota: '',
  telefono: '',
  mesa: '',
  alergias: '',
  canal: 'WhatsApp',
  estado: 'pendiente',
};

const defaultVisitaFecha = (ds) => {
  const today = toISODate(new Date());
  const iso = ds.map((x) => toISODate(x));
  if (iso.includes(today)) return today;
  return iso[0] || '';
};

const EMPTY_VIS = {
  fecha: '',
  hora: nowHHMM(),
  nombre: '',
  mesa: '',
  comensales: '',
  primera_visita: false,
  cumpleanos: '',
  telefono: '',
  alergias: '',
  estado: 'sentado',
};

export default function Reservaciones({ canDelete = true }) {
  const d = useDashboard();
  const [tab, setTab] = useState('reservaciones');
  const [evForm, setEvForm] = useState(EMPTY_EV);
  const [visForm, setVisForm] = useState(EMPTY_VIS);
  const [editEv, setEditEv] = useState(null);
  const [editVis, setEditVis] = useState(null);
  const [imgOpen, setImgOpen] = useState(false);
  // Borrado con mantener-para-confirmar: { kind: 'reserva'|'visita', item }
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [imgUrl, setImgUrl] = useState('');
  const [status, setStatus] = useState('');
  const canvasRef = useRef(null);

  const days = useMemo(() => weekDays(d.reservacionesWeek), [d.reservacionesWeek]);
  const visitas = d.visitas || [];

  const summary = useMemo(() => {
    const res = d.reservaciones || [];
    const est = (x) => x || 'pendiente';
    return {
      total: res.length,
      llegaron: res.filter((e) => est(e.estado) === 'llego').length,
      noLlegaron: res.filter((e) => est(e.estado) === 'no_llego').length,
      canceladas: res.filter((e) => est(e.estado) === 'cancelada').length,
      walkins: visitas.length,
      walkinPers: visitas.reduce((a, v) => a + num(v.comensales), 0),
    };
  }, [d.reservaciones, visitas]);

  useEffect(() => {
    if (imgOpen && canvasRef.current) {
      drawReservationsCanvas(canvasRef.current, {
        eventos: d.reservaciones,
        reservacionesWeek: d.reservacionesWeek,
      });
      setImgUrl(canvasRef.current.toDataURL('image/png'));
    }
  }, [imgOpen, d.reservaciones, d.reservacionesWeek]);

  useEffect(() => {
    setEvForm((f) => ({ ...f, dia: toISODate(days[4]) }));
  }, [days]);

  useEffect(() => {
    setVisForm((f) => ({ ...f, fecha: defaultVisitaFecha(days) }));
  }, [days]);

  const submitEvent = async (e) => {
    e.preventDefault();
    if (!evForm.dia || !evForm.titulo.trim()) {
      setStatus('La reservación necesita día y nombre.');
      return;
    }
    await d.submitEvent({
      week_start: d.reservacionesWeek,
      dia: evForm.dia,
      hora: fmtHour(evForm.hora),
      titulo: evForm.titulo.trim(),
      tipo_evento: evForm.tipo,
      personas: evForm.personas ? Number(evForm.personas) : null,
      anticipo: evForm.anticipo ? Number(evForm.anticipo) : null,
      nota: evForm.nota.trim() || null,
      telefono: evForm.telefono.trim() || null,
      mesa: evForm.mesa.trim() || null,
      alergias: evForm.alergias.trim() || null,
      canal: evForm.canal,
      estado: 'pendiente',
    });
    setEvForm({ ...EMPTY_EV, dia: toISODate(days[4]) });
    setStatus('Reservación agregada a la ' + weekLabel(d.reservacionesWeek) + '.');
  };

  const setEstadoReserva = async (e, estado) => {
    await d.updateEvent(e.id, { estado, week_start: d.reservacionesWeek });
    setStatus('Reservación de ' + e.titulo + ': ' + (ESTADO_RESERVA[estado] || estado) + '.');
  };

  const openEditEv = (e) => {
    setEditEv({
      target: e,
      form: {
        dia: e.dia || '',
        hora: to24h(e.hora),
        titulo: e.titulo || '',
        tipo: e.tipo_evento || 'Posada',
        personas: e.personas != null ? String(e.personas) : '',
        anticipo: e.anticipo != null ? String(e.anticipo) : '',
        nota: e.nota || '',
        telefono: e.telefono || '',
        mesa: e.mesa || '',
        alergias: e.alergias || '',
        canal: e.canal || 'WhatsApp',
        estado: e.estado || 'pendiente',
      },
    });
  };

  const saveEditEv = async (e) => {
    e.preventDefault();
    if (!editEv.form.dia || !editEv.form.titulo.trim()) {
      setStatus('La reservación necesita día y nombre.');
      return;
    }
    await d.updateEvent(editEv.target.id, {
      week_start: d.reservacionesWeek,
      dia: editEv.form.dia,
      hora: fmtHour(editEv.form.hora),
      titulo: editEv.form.titulo.trim(),
      tipo_evento: editEv.form.tipo,
      personas: editEv.form.personas ? Number(editEv.form.personas) : null,
      anticipo: editEv.form.anticipo ? Number(editEv.form.anticipo) : null,
      nota: editEv.form.nota.trim() || null,
      telefono: editEv.form.telefono.trim() || null,
      mesa: editEv.form.mesa.trim() || null,
      alergias: editEv.form.alergias.trim() || null,
      canal: editEv.form.canal,
      estado: editEv.form.estado,
    });
    setEditEv(null);
    setStatus('Reservación actualizada.');
  };

  const submitVisita = async (e) => {
    e.preventDefault();
    if (!visForm.fecha) {
      setStatus('La visita necesita fecha.');
      return;
    }
    await d.submitVisita({
      fecha: visForm.fecha,
      hora_llegada: visForm.hora || null,
      nombre: visForm.nombre.trim() || null,
      mesa: visForm.mesa.trim() || null,
      comensales: visForm.comensales ? Number(visForm.comensales) : null,
      primera_visita: !!visForm.primera_visita,
      cumpleanos: visForm.cumpleanos || null,
      telefono: visForm.telefono.trim() || null,
      alergias: visForm.alergias.trim() || null,
      estado: visForm.estado,
    });
    setVisForm({ ...EMPTY_VIS, fecha: defaultVisitaFecha(days), hora: nowHHMM() });
    setStatus('Visita registrada en la bitácora.');
  };

  const openEditVis = (v) => {
    setEditVis({
      target: v,
      form: {
        fecha: v.fecha || '',
        hora: to24h(v.hora_llegada),
        nombre: v.nombre || '',
        mesa: v.mesa || '',
        comensales: v.comensales != null ? String(v.comensales) : '',
        primera_visita: !!v.primera_visita,
        cumpleanos: v.cumpleanos || '',
        telefono: v.telefono || '',
        alergias: v.alergias || '',
        estado: v.estado || 'sentado',
      },
    });
  };

  const saveEditVis = async (e) => {
    e.preventDefault();
    if (!editVis.form.fecha) {
      setStatus('La visita necesita fecha.');
      return;
    }
    await d.updateVisita(editVis.target.id, {
      fecha: editVis.form.fecha,
      hora_llegada: editVis.form.hora || null,
      nombre: editVis.form.nombre.trim() || null,
      mesa: editVis.form.mesa.trim() || null,
      comensales: editVis.form.comensales ? Number(editVis.form.comensales) : null,
      primera_visita: !!editVis.form.primera_visita,
      cumpleanos: editVis.form.cumpleanos || null,
      telefono: editVis.form.telefono.trim() || null,
      alergias: editVis.form.alergias.trim() || null,
      estado: editVis.form.estado,
    });
    setEditVis(null);
    setStatus('Visita actualizada.');
  };

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Reservaciones</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {weekLabel(d.reservacionesWeek)} · {reservationsRangeTitle(d.reservacionesWeek)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <WeekStepper week={d.reservacionesWeek} onChange={(iso) => d.changeReservacionesWeek(iso)} />
            {tab === 'reservaciones' ? (
              <button type="button" className="btn-secondary" onClick={() => setImgOpen(true)}>
                <Eye size={16} /> Ver imagen
              </button>
            ) : null}
            <button
              type="button"
              className="btn-secondary"
              onClick={async () => {
                try {
                  await d.exportReservationsXLSX();
                  setStatus('Excel de reservaciones descargado (hojas Reservaciones + Bitácora).');
                } catch (err) {
                  setStatus('No se pudo exportar el Excel: ' + (err.message || err));
                }
              }}
            >
              <FileSpreadsheet size={16} /> Exportar Excel
            </button>
            {tab === 'reservaciones' ? (
              <button
                type="button"
                className="btn-secondary"
                onClick={() =>
                  printReservationsPDF(
                    { eventos: d.reservaciones, horariosWeek: d.reservacionesWeek },
                    () => setStatus('El navegador bloqueó la ventana emergente. Permite ventanas emergentes para este sitio.'),
                  )
                }
              >
                <FileText size={16} /> Exportar PDF
              </button>
            ) : null}
          </div>
        </div>

        <div className="mt-4 flex gap-1 rounded-full bg-slate-900/5 dark:bg-white/10 p-1 w-fit" role="tablist" aria-label="Reservaciones o bitácora">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'reservaciones'}
            onClick={() => setTab('reservaciones')}
            className={
              'rounded-full px-3.5 py-2 text-sm font-bold transition min-h-[44px] inline-flex items-center gap-1.5 ' +
              (tab === 'reservaciones' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-500 dark:text-slate-300')
            }
          >
            <CalendarDays size={16} /> Reservaciones
            {d.reservaciones.length ? <span className="text-xs opacity-75">({d.reservaciones.length})</span> : null}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'bitacora'}
            onClick={() => setTab('bitacora')}
            className={
              'rounded-full px-3.5 py-2 text-sm font-bold transition min-h-[44px] inline-flex items-center gap-1.5 ' +
              (tab === 'bitacora' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-500 dark:text-slate-300')
            }
          >
            <ClipboardList size={16} /> Bitácora de recepción
            {visitas.length ? <span className="text-xs opacity-75">({visitas.length})</span> : null}
          </button>
        </div>

        {tab === 'reservaciones' ? (
          <>
            <form onSubmit={submitEvent} className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-4 [&>*]:min-w-0">
              <ReservationFields form={evForm} setForm={setEvForm} days={days} showEstado={false} />
              <div className="flex items-end">
                <button type="submit" className="btn-primary w-full justify-center">
                  <Plus size={16} /> Agregar reservación
                </button>
              </div>
            </form>

            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 rounded-2xl bg-white/50 dark:bg-white/5 border border-white/60 dark:border-white/10 px-3 py-2.5 text-sm text-slate-600 dark:text-slate-300">
              <span>
                <strong className="text-slate-900 dark:text-white">Reservaciones {summary.total}</strong>
              </span>
              <span>
                Llegaron <strong className="text-emerald-700 dark:text-emerald-300">{summary.llegaron}</strong>
              </span>
              <span>
                No llegaron <strong className="text-red-600 dark:text-red-300">{summary.noLlegaron}</strong>
              </span>
              <span>
                Canceladas <strong className="text-slate-500 dark:text-slate-400">{summary.canceladas}</strong>
              </span>
              <span>
                Sin reservación <strong className="text-slate-900 dark:text-white">{summary.walkins}</strong> ({summary.walkinPers} personas)
              </span>
            </div>

            {d.reservaciones.length ? (
              <div className="mt-4 space-y-2">
                {d.reservaciones.map((e) => (
                  <ReservaCard
                    key={e.id}
                    e={e}
                    days={days}
                    canDelete={canDelete}
                    onEdit={openEditEv}
                    onEstado={setEstadoReserva}
                    onDelete={(ev) => setDeleteTarget({ kind: 'reserva', item: ev })}
                  />
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Sin reservaciones esta semana.</p>
            )}
          </>
        ) : (
          <>
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
              Clientes que llegan sin reservación: anótalos aquí con mesa, comensales y estado, para que no queden en hojas sueltas.
            </p>
            <form onSubmit={submitVisita} className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-4 [&>*]:min-w-0">
              <VisitaFields form={visForm} setForm={setVisForm} days={days} />
              <div className="flex items-end">
                <button type="submit" className="btn-primary w-full justify-center">
                  <Plus size={16} /> Registrar llegada
                </button>
              </div>
            </form>

            {visitas.length ? (
              <div className="mt-4 space-y-2">
                {visitas.map((v) => (
                  <VisitaCard
                    key={v.id}
                    v={v}
                    days={days}
                    canDelete={canDelete}
                    onEdit={openEditVis}
                    onDelete={(vv) => setDeleteTarget({ kind: 'visita', item: vv })}
                  />
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Sin visitas registradas esta semana.</p>
            )}
          </>
        )}
        {status && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{status}</p>}
      </div>

      <Modal open={imgOpen} onClose={() => setImgOpen(false)} title={'Reservaciones · ' + weekLabel(d.reservacionesWeek)} wide>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {reservationsRangeTitle(d.reservacionesWeek)} · {d.reservaciones.length} reservacion(es) · lista para compartir por WhatsApp.
        </p>
        <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
        {imgUrl && <img src={imgUrl} alt={'Reservaciones de la ' + weekLabel(d.reservacionesWeek)} className="mt-3 w-full rounded-2xl border border-slate-200/70 dark:border-white/10" />}
        {imgUrl && (
          <a href={imgUrl} download={'reservaciones-semana' + weekNum(d.reservacionesWeek) + '-' + d.reservacionesWeek + '.png'} className="btn-primary mt-4 inline-flex">
            Descargar PNG
          </a>
        )}
      </Modal>


      <ConfirmModal
        open={!!deleteTarget}
        title={deleteTarget && deleteTarget.kind === 'visita' ? 'Eliminar visita' : 'Eliminar reservación'}
        confirmLabel="Sí, eliminar"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          const t = deleteTarget;
          setDeleteTarget(null);
          if (!t) return;
          if (t.kind === 'visita') {
            await d.deleteVisita(t.item.id, d.reservacionesWeek);
            setStatus('Visita eliminada de la bitácora.');
          } else {
            await d.deleteEvent(t.item.id, d.reservacionesWeek);
            setStatus('Reservación eliminada: ' + (t.item.titulo || '') + '.');
          }
        }}
      >
        <p>
          {deleteTarget && deleteTarget.kind === 'visita' ? (
            <>¿Eliminar la visita de <b>{deleteTarget.item.nombre || 'sin nombre'}</b> de la bitácora? Esto borra el registro; si solo no llegó, mejor cambia su estado.</>
          ) : deleteTarget ? (
            <>¿Eliminar la reservación de <b>{deleteTarget.item.titulo}</b>? Esto borra la ficha; si solo canceló o no llegó, mejor cambia su estado para que quede en el cierre del día.</>
          ) : null}
        </p>
        <p className="mt-2 text-xs">Mantén presionado el botón de eliminar. Si sueltas antes, no se borra nada.</p>
      </ConfirmModal>

      <Modal open={!!editEv} onClose={() => setEditEv(null)} title="Editar reservación" wide>
        {editEv ? (
          <form onSubmit={saveEditEv} className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
            <ReservationFields form={editEv.form} setForm={(updater) => setEditEv((prev) => ({ ...prev, form: typeof updater === 'function' ? updater(prev.form) : updater }))} days={days} showEstado />
            <div className="sm:col-span-2 flex gap-2">
              <button type="button" className="btn-secondary flex-1" onClick={() => setEditEv(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn-primary flex-1 justify-center">
                Guardar cambios
              </button>
            </div>
          </form>
        ) : null}
      </Modal>

      <Modal open={!!editVis} onClose={() => setEditVis(null)} title="Editar visita" wide>
        {editVis ? (
          <form onSubmit={saveEditVis} className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
            <VisitaFields form={editVis.form} setForm={(updater) => setEditVis((prev) => ({ ...prev, form: typeof updater === 'function' ? updater(prev.form) : updater }))} days={days} />
            <div className="sm:col-span-2 flex gap-2">
              <button type="button" className="btn-secondary flex-1" onClick={() => setEditVis(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn-primary flex-1 justify-center">
                Guardar cambios
              </button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
