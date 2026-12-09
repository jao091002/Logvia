import type { Sessao } from '@/lib/auth';

/**
 * Quem vê quais ocorrências: Administrador, Analista de frota e Gerente administrativo veem todas;
 * Gestor vê as dos condutores dos setores que gere; os demais, só as próprias.
 * Acrescenta os parâmetros em `p` e devolve a condição SQL (aliases o, c = condutor, u = usuario do condutor).
 */
export function filtroVisibilidadeOcorrencia(s: Sessao, p: unknown[]) {
  if (['Administrador', 'Analista de frota', 'Gerente administrativo'].includes(s.perfil)) return 'true';
  p.push(s.id);
  const n = p.length;
  if (s.perfil === 'Gestor') return `(c.usuario_id = $${n} or u.setor_id in (select id_setor from setor where gestor_id = $${n}))`;
  return `c.usuario_id = $${n}`;
}
