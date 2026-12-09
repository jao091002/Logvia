import type { Sessao } from './auth';
import { VE_TODAS_RESERVAS } from './perfis';

export const STATUS_RESERVA = [
  'Solicitada', 'Aguardando gerente', 'Aprovada pelo gestor', 'Sem veículo disponível', 'Veículo alocado',
  'Em uso', 'Devolvida', 'Com pendência', 'Encerrada', 'Cancelada', 'Reprovada', 'Não compareceu',
] as const;
export const FILIAIS = ['Matriz', 'Filial 1', 'Filial 2', 'Filial 3'] as const;
export const FINALIDADES = ['Visita a cliente', 'Visita a filial', 'Serviço bancário/cartório', 'Treinamento', 'Outro'] as const;
export const CATEGORIAS = ['Hatch', 'Sedã', 'Utilitário', 'Picape'] as const;
export const COMBUSTIVEL_NIVEIS = ['Reserva', '1/4', '1/2', '3/4', 'Cheio'] as const;

/** T08/T09: as 4 fotos obrigatórias do checklist. */
export const FOTOS = [
  ['foto_frente', 'Foto da frente'],
  ['foto_traseira', 'Foto da traseira'],
  ['foto_lateral_esquerda', 'Foto da lateral esquerda'],
  ['foto_lateral_direita', 'Foto da lateral direita'],
] as const;

/** Status em que o solicitante ainda pode cancelar (seção 5, linha 10). */
export const CANCELAVEIS = ['Solicitada', 'Aguardando gerente', 'Aprovada pelo gestor', 'Sem veículo disponível', 'Veículo alocado'];

export interface FiltrosReserva {
  busca?: string; status?: string; veiculo?: string; condutor?: string; de?: string; ate?: string; filial?: string; pagina?: string;
}

/**
 * Visibilidade das reservas (seção 4): Administrador, Frota e Gerente veem
 * todas; o Gestor vê as próprias e as dos setores que gerencia; o
 * Solicitante vê só as próprias.
 */
export function montarFiltroReservas(s: Sessao, f: FiltrosReserva = {}) {
  const cond: string[] = [];
  const params: unknown[] = [];
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };

  if (!VE_TODAS_RESERVAS.includes(s.perfil)) {
    const eu = p(s.id);
    cond.push(s.perfil === 'Gestor'
      ? `(u.id_usuario = ${eu} or u.setor_id in (select id_setor from setor where gestor_id = ${eu}))`
      : `u.id_usuario = ${eu}`);
  }
  if (f.busca) {
    const b = p(`%${f.busca.trim()}%`);
    cond.push(`(r.numero_reserva ilike ${b} or u.nome_completo ilike ${b} or r.destino_cidade ilike ${b} or v.placa ilike ${b})`);
  }
  if (f.status) cond.push(`r.status_reserva = ${p(f.status)}`);
  if (f.veiculo) cond.push(`r.veiculo_id = ${p(Number(f.veiculo))}`);
  if (f.condutor) cond.push(`r.condutor_id = ${p(Number(f.condutor))}`);
  if (f.filial) cond.push(`r.filial_retirada = ${p(f.filial)}`);
  if (f.de && /^\d{4}-\d{2}-\d{2}$/.test(f.de)) cond.push(`r.data_hora_saida_prevista >= (${p(f.de)}::date)::timestamp at time zone 'America/Sao_Paulo'`);
  if (f.ate && /^\d{4}-\d{2}-\d{2}$/.test(f.ate)) cond.push(`r.data_hora_saida_prevista < ((${p(f.ate)}::date) + 1)::timestamp at time zone 'America/Sao_Paulo'`);

  return { where: cond.length ? `where ${cond.join(' and ')}` : '', params };
}

export const FROM_RESERVAS = `
  from reserva r
  join condutor c on c.id_condutor = r.condutor_id
  join usuario u on u.id_usuario = c.usuario_id
  join setor st on st.id_setor = u.setor_id
  left join veiculo v on v.id_veiculo = r.veiculo_id`;

export interface ReservaLista {
  id_reserva: number; numero_reserva: string; status_reserva: string; condutor_nome: string; setor: string;
  data_hora_saida_prevista: Date; data_hora_retorno_previsto: Date; destino_cidade: string; placa: string | null;
  tipo_excecao: string | null; filial_retirada: string; distancia_estimada_km: number;
}

export const COLUNAS_LISTA = `r.id_reserva, r.numero_reserva, r.status_reserva, u.nome_completo as condutor_nome, st.sigla_setor as setor,
  r.data_hora_saida_prevista, r.data_hora_retorno_previsto, r.destino_cidade, v.placa, r.tipo_excecao, r.filial_retirada, r.distancia_estimada_km`;
