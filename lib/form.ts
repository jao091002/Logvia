import { z, type ZodType } from 'zod';
import { mensagemErroBanco } from './db';

/** Estado devolvido pelas server actions para o formulário (RNF04). */
export interface EstadoForm {
  erros?: Record<string, string>;
  mensagem?: string;
  sucesso?: string;
  valores?: Record<string, string>;
}

export function valoresDe(fd: FormData): Record<string, string> {
  const v: Record<string, string> = {};
  for (const [k, val] of fd.entries()) {
    if (typeof val === 'string' && !k.startsWith('$ACTION')) v[k] = v[k] ? `${v[k]},${val}` : val;
  }
  return v;
}

/** Valida o FormData com Zod; devolve dados ou o estado de erro por campo. */
export function validar<T>(schema: ZodType<T>, fd: FormData):
  { ok: true; dados: T } | { ok: false; estado: EstadoForm } {
  const bruto: Record<string, unknown> = {};
  for (const [k, val] of fd.entries()) bruto[k] = val;
  const r = schema.safeParse(bruto);
  if (r.success) return { ok: true, dados: r.data };
  const erros: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const campo = String(issue.path[0] ?? '_');
    erros[campo] ??= issue.message;
  }
  return { ok: false, estado: { erros, mensagem: 'Corrija os campos destacados.', valores: valoresDe(fd) } };
}

export function falha(fd: FormData, e: unknown): EstadoForm {
  return { mensagem: mensagemErroBanco(e), valores: valoresDe(fd) };
}

export function erroCampo(fd: FormData, campo: string, msg: string): EstadoForm {
  return { erros: { [campo]: msg }, mensagem: 'Corrija os campos destacados.', valores: valoresDe(fd) };
}

// ---- Construtores de campos a partir de strings do formulário ----
const vazioParaUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

export const texto = (rotulo: string, max: number) =>
  z.string({ error: `${rotulo} é obrigatório.` }).trim().min(1, `${rotulo} é obrigatório.`).max(max, `${rotulo}: máximo de ${max} caracteres.`);

export const textoOpcional = (rotulo: string, max: number) =>
  z.preprocess(vazioParaUndefined, z.string().trim().max(max, `${rotulo}: máximo de ${max} caracteres.`).optional());

export const inteiro = (rotulo: string, min: number, max: number) =>
  z.preprocess(vazioParaUndefined, z.coerce.number({ error: `${rotulo} é obrigatório.` })
    .int(`${rotulo} deve ser um número inteiro.`)
    .min(min, `${rotulo}: mínimo ${min}.`).max(max, `${rotulo}: máximo ${max}.`));

export const decimal = (rotulo: string, min: number, max: number) =>
  z.preprocess((v) => (typeof v === 'string' ? vazioParaUndefined(v.replace(',', '.')) : v),
    z.coerce.number({ error: `${rotulo} é obrigatório.` }).min(min, `${rotulo}: mínimo ${min}.`).max(max, `${rotulo}: máximo ${max}.`));

export const lista = <T extends string>(rotulo: string, valores: readonly [T, ...T[]]) =>
  z.enum(valores, { error: `Selecione ${rotulo.toLowerCase()}.` });

export const dataISO = (rotulo: string) =>
  z.string({ error: `${rotulo} é obrigatória.` }).regex(/^\d{4}-\d{2}-\d{2}$/, `${rotulo} é obrigatória.`);

export const dataHoraLocal = (rotulo: string) =>
  z.string({ error: `${rotulo} é obrigatória.` }).regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, `${rotulo} é obrigatória.`);

export const caixa = z.preprocess((v) => v === 'on' || v === 'true', z.boolean());

export const id = z.coerce.number().int().positive();
