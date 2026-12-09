'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { exigirPerfil, exigirSessao } from '@/lib/auth';
import { queryUm, tx } from '@/lib/db';
import { dataHoraLocal, erroCampo, falha, id, inteiro, lista, texto, textoOpcional, validar, type EstadoForm } from '@/lib/form';
import { CANCELAVEIS, CATEGORIAS, FILIAIS, FINALIDADES } from '@/lib/reservas';

const TS = `::timestamp at time zone 'America/Sao_Paulo'`;

const schemaReserva = z.object({
  saida: dataHoraLocal('Data/hora de saída'),
  retorno: dataHoraLocal('Data/hora de retorno'),
  filial_retirada: lista('a filial de retirada', FILIAIS),
  destino_cidade: texto('Cidade de destino', 80),
  destino_endereco: texto('Endereço de destino', 200),
  distancia_estimada_km: inteiro('Distância estimada', 1, 99999),
  finalidade: lista('a finalidade', FINALIDADES),
  descricao_finalidade: texto('Descrição da finalidade', 300),
  categoria_desejada: z.enum([...CATEGORIAS, 'Indiferente']).optional().or(z.literal('').transform(() => undefined)),
  qtd_passageiros: inteiro('Quantidade de passageiros', 0, 8),
  nomes_passageiros: textoOpcional('Nomes dos passageiros', 300),
}).superRefine((d, ctx) => {
  if (d.retorno <= d.saida) ctx.addIssue({ code: 'custom', path: ['retorno'], message: 'O retorno deve ser depois da saída.' });
  if (d.qtd_passageiros > 0 && !d.nomes_passageiros) ctx.addIssue({ code: 'custom', path: ['nomes_passageiros'], message: 'Informe os nomes dos passageiros.' });
});

// T06 — Solicitar reserva
export async function criarReserva(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('novaReserva');
  if (!s.condutorId) return { mensagem: 'Você não tem cadastro de condutor. Procure a Frota.' };
  const v = validar(schemaReserva, fd);
  if (!v.ok) return v.estado;
  const d = v.dados;
  let novo: number;
  try {
    const [r] = await tx(s.id, (q) => q<{ id_reserva: number }>(
      `insert into reserva (condutor_id, data_hora_saida_prevista, data_hora_retorno_previsto, filial_retirada, destino_cidade,
         destino_endereco, distancia_estimada_km, finalidade, descricao_finalidade, categoria_desejada, qtd_passageiros, nomes_passageiros)
       values ($1, $2${TS}, $3${TS}, $4, $5, $6, $7, $8, $9, $10, $11, $12) returning id_reserva`,
      [s.condutorId, d.saida, d.retorno, d.filial_retirada, d.destino_cidade, d.destino_endereco, d.distancia_estimada_km,
        d.finalidade, d.descricao_finalidade, d.categoria_desejada ?? null, d.qtd_passageiros,
        d.qtd_passageiros > 0 ? d.nomes_passageiros : null]), { comentario: 'Solicitação criada' });
    novo = r.id_reserva;
  } catch (e) {
    return falha(fd, e);
  }
  redirect(`/reservas/${novo}?ok=criada`);
}

// T07 — Aprovar/Reprovar (nível 1 ou 2). A permissão é conferida pelo banco (fn_pode_aprovar).
export async function decidir(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('aprovacoes');
  const reserva = id.parse(fd.get('reserva_id'));
  const nivel = z.coerce.number().int().min(1).max(2).parse(fd.get('nivel'));
  const decisao = String(fd.get('decisao'));
  const just = String(fd.get('justificativa') ?? '').trim();
  if (decisao !== 'Aprovar' && decisao !== 'Reprovar') return { mensagem: 'Escolha aprovar ou reprovar.' };
  if (decisao === 'Reprovar' && !just) return erroCampo(fd, 'justificativa', 'A justificativa é obrigatória para reprovar.');
  if (just.length > 300) return erroCampo(fd, 'justificativa', 'Máximo de 300 caracteres.');
  try {
    await tx(s.id, (q) => q(
      `insert into reserva_aprovacao (reserva_id, nivel, aprovador_id, decisao_aprovacao, justificativa_aprovacao) values ($1, $2, $3, $4, $5)`,
      [reserva, nivel, s.id, decisao, just || null]));
  } catch (e) {
    return falha(fd, e);
  }
  revalidatePath(`/reservas/${reserva}`);
  return { sucesso: decisao === 'Aprovar' ? 'Reserva aprovada.' : 'Reserva reprovada.' };
}

// T07 — Alocação pela Frota (RN01, RN02, RN03, RN04 no banco)
export async function alocar(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('alocacao');
  const reserva = id.parse(fd.get('reserva_id'));
  const acao = String(fd.get('acao'));
  const obs = String(fd.get('observacao_frota') ?? '').trim();
  if (obs.length > 300) return erroCampo(fd, 'observacao_frota', 'Máximo de 300 caracteres.');
  try {
    if (acao === 'sem_veiculo') {
      await tx(s.id, (q) => q(
        `update reserva set status_reserva = 'Sem veículo disponível', observacao_frota = $2 where id_reserva = $1`,
        [reserva, obs || null]), { comentario: obs || 'Sem veículo disponível no período' });
    } else {
      const veiculo = Number(fd.get('veiculo_id'));
      if (!veiculo) return erroCampo(fd, 'veiculo_id', 'Selecione o veículo.');
      const placa = await queryUm<{ placa: string }>(`select placa from veiculo where id_veiculo = $1`, [veiculo]);
      await tx(s.id, (q) => q(
        `update reserva set veiculo_id = $2, observacao_frota = $3, status_reserva = 'Veículo alocado' where id_reserva = $1`,
        [reserva, veiculo, obs || null]), { comentario: `Veículo ${placa?.placa ?? ''} alocado` });
    }
  } catch (e) {
    return falha(fd, e);
  }
  revalidatePath(`/reservas/${reserva}`);
  return { sucesso: acao === 'sem_veiculo' ? 'Registrado: sem veículo disponível.' : 'Veículo alocado. O solicitante e a Portaria foram avisados.' };
}

// Seção 5, linha 10 — cancelamento pelo solicitante (motivo obrigatório)
export async function cancelar(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('reservas');
  const reserva = id.parse(fd.get('reserva_id'));
  const motivo = String(fd.get('motivo') ?? '').trim();
  if (!motivo) return erroCampo(fd, 'motivo', 'Informe o motivo do cancelamento.');
  if (motivo.length > 300) return erroCampo(fd, 'motivo', 'Máximo de 300 caracteres.');
  const r = await queryUm<{ status_reserva: string; usuario_id: number }>(
    `select r.status_reserva, c.usuario_id from reserva r join condutor c on c.id_condutor = r.condutor_id where r.id_reserva = $1`, [reserva]);
  if (!r || r.usuario_id !== s.id) return { mensagem: 'Só o próprio solicitante pode cancelar a reserva.' };
  if (!CANCELAVEIS.includes(r.status_reserva)) return { mensagem: `Não é possível cancelar uma reserva com status ${r.status_reserva}.` };
  try {
    await tx(s.id, (q) => q(`update reserva set status_reserva = 'Cancelada' where id_reserva = $1`, [reserva]), { comentario: motivo });
  } catch (e) {
    return falha(fd, e);
  }
  revalidatePath(`/reservas/${reserva}`);
  return { sucesso: 'Reserva cancelada.' };
}

// Seção 5, linha 8 — a Frota resolve a pendência e encerra
export async function encerrarPendencia(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('alocacao');
  exigirPerfil(s, ['Analista de frota']);
  const reserva = id.parse(fd.get('reserva_id'));
  const coment = String(fd.get('comentario') ?? '').trim();
  if (!coment) return erroCampo(fd, 'comentario', 'Descreva como a pendência foi resolvida.');
  if (coment.length > 300) return erroCampo(fd, 'comentario', 'Máximo de 300 caracteres.');
  try {
    await tx(s.id, (q) => q(`update reserva set status_reserva = 'Encerrada' where id_reserva = $1`, [reserva]), { comentario: coment });
  } catch (e) {
    return falha(fd, e);
  }
  revalidatePath(`/reservas/${reserva}`);
  return { sucesso: 'Pendência resolvida e reserva encerrada.' };
}
