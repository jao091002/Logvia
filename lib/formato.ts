// RNF05: datas dd/mm/aaaa, horas hh:mm, R$ com 2 casas, fuso America/Sao_Paulo.
export const FUSO = 'America/Sao_Paulo';

const fData = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric' });
const fHora = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' });
const fMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fNum = new Intl.NumberFormat('pt-BR');

type Entrada = Date | string | null | undefined;

function paraDate(v: Entrada): Date | null {
  if (v == null || v === '') return null;
  return v instanceof Date ? v : new Date(v);
}

/** Data 'AAAA-MM-DD' (coluna date) ou instante (timestamptz) → dd/mm/aaaa. */
export function data(v: Entrada) {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [a, m, d] = v.split('-');
    return `${d}/${m}/${a}`;
  }
  const d = paraDate(v);
  return d ? fData.format(d) : '—';
}

export function hora(v: Entrada) {
  const d = paraDate(v);
  return d ? fHora.format(d) : '—';
}

export function dataHora(v: Entrada) {
  const d = paraDate(v);
  return d ? `${fData.format(d)} ${fHora.format(d)}` : '—';
}

export function moeda(v: number | string | null | undefined) {
  return v == null || v === '' ? '—' : fMoeda.format(Number(v));
}

export function numero(v: number | string | null | undefined, casas?: number) {
  if (v == null || v === '') return '—';
  return casas == null
    ? fNum.format(Number(v))
    : new Intl.NumberFormat('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(Number(v));
}

/** Valor para <input type="datetime-local"> no fuso de São Paulo. */
export function paraInputDataHora(v: Entrada) {
  const d = paraDate(v);
  if (!d) return '';
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(d).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Hoje (AAAA-MM-DD) no fuso de São Paulo. */
export function hojeISO() {
  return paraInputDataHora(new Date()).slice(0, 10);
}

/** RNF08 (LGPD): número da CNH mascarado. */
export function mascararCnh(cnh: string) {
  return `•••••••${cnh.slice(-4)}`;
}
