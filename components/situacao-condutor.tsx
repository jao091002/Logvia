import { hojeISO } from '@/lib/formato';

type Cond = { autorizado: boolean; termo_assinado: boolean; validade_cnh: string; bloqueado_ate: string | null; status_usuario?: string };

/** Motivos que impedem o condutor de solicitar (RN01, RN11, termo). */
export function motivosCondutor(c: Cond) {
  const hoje = hojeISO();
  const m: string[] = [];
  if (c.status_usuario && c.status_usuario !== 'Ativo') m.push('usuário inativo');
  if (!c.termo_assinado) m.push('termo não assinado');
  if (c.validade_cnh < hoje) m.push('CNH vencida');
  if (c.bloqueado_ate && c.bloqueado_ate >= hoje) m.push('bloqueado');
  return m;
}

export function SituacaoCondutor({ c }: { c: Cond }) {
  const m = motivosCondutor(c);
  const ok = c.autorizado && m.length === 0;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${ok ? 'bg-green-50 text-green-800 ring-green-600/30' : 'bg-red-50 text-red-800 ring-red-600/30'}`}>
      {ok ? '✓ Autorizado' : `✕ Não autorizado${m.length ? ` (${m.join(', ')})` : ''}`}
    </span>
  );
}
