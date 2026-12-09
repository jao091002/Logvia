import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Checklists, SQL_CHECKLISTS, type Checklist } from '@/components/checklists';
import { AreaTexto, Enviar, Formulario, Selecao } from '@/components/form';
import { Aviso, Cartao, Dados, Selo, Titulo } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';
import { dataHora, moeda, numero } from '@/lib/formato';
import { CANCELAVEIS, FROM_RESERVAS, montarFiltroReservas } from '@/lib/reservas';
import { alocar, cancelar, decidir, encerrarPendencia } from '../acoes';

export const metadata = { title: 'Reserva' };

interface Reserva {
  id_reserva: number; numero_reserva: string; status_reserva: string; condutor_nome: string; condutor_usuario: number; setor: string;
  data_hora_saida_prevista: Date; data_hora_retorno_previsto: Date; filial_retirada: string; destino_cidade: string; destino_endereco: string;
  distancia_estimada_km: number; finalidade: string; descricao_finalidade: string; categoria_desejada: string | null; qtd_passageiros: number;
  nomes_passageiros: string | null; tipo_excecao: string | null; placa: string | null; modelo: string | null; observacao_frota: string | null;
  aprovador: string | null; data_alocacao: Date | null;
}

export default async function DetalheReserva({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  const s = await exigirSessao('reservas');
  const idReserva = Number((await params).id);
  if (!Number.isInteger(idReserva)) notFound();
  const { where, params: p } = montarFiltroReservas(s);
  const r = await queryUm<Reserva>(
    `select r.*, u.nome_completo as condutor_nome, u.id_usuario as condutor_usuario, st.sigla_setor as setor, v.placa, v.modelo,
            ap.nome_completo as aprovador
       ${FROM_RESERVAS} left join usuario ap on ap.id_usuario = r.aprovador_id
       ${where ? `${where} and` : 'where'} r.id_reserva = $${p.length + 1}`, [...p, idReserva]);
  // A Gerente/Gestor também enxerga reservas que aguardam a sua decisão.
  if (!r) notFound();

  const [historico, aprovacoes, checklists, resumo, abastecimentos, ocorrencias, podeN1, podeN2] = await Promise.all([
    query<{ data_hora: Date; status_anterior: string | null; status_novo: string; comentario: string | null; usuario: string | null }>(
      `select h.data_hora, h.status_anterior, h.status_novo, h.comentario, u.nome_completo as usuario
         from reserva_historico h left join usuario u on u.id_usuario = h.usuario_id where h.reserva_id = $1 order by h.data_hora, h.id_historico`, [idReserva]),
    query<{ nivel: number; decisao_aprovacao: string; justificativa_aprovacao: string | null; data_hora: Date; aprovador: string }>(
      `select a.nivel, a.decisao_aprovacao, a.justificativa_aprovacao, a.data_hora, u.nome_completo as aprovador
         from reserva_aprovacao a join usuario u on u.id_usuario = a.aprovador_id where a.reserva_id = $1 order by a.nivel`, [idReserva]),
    query<Checklist>(SQL_CHECKLISTS, [idReserva]),
    queryUm<{ km_percorrido: number | null; atraso_minutos: number | null }>(`select km_percorrido, atraso_minutos from vw_checklist_resumo where id_reserva = $1`, [idReserva]),
    query<{ id_abastecimento: number; data_abastecimento: Date; litros: number; valor_total: number; preco_litro: number; km_abastecimento: number; tanque_cheio: boolean; nome_posto: string }>(
      `select id_abastecimento, data_abastecimento, litros, valor_total, preco_litro, km_abastecimento, tanque_cheio, nome_posto from vw_abastecimento where reserva_id = $1 order by data_abastecimento`, [idReserva]),
    query<{ id_ocorrencia: number; numero_ocorrencia: string; tipo_ocorrencia: string; status_ocorrencia: string }>(
      `select id_ocorrencia, numero_ocorrencia, tipo_ocorrencia, status_ocorrencia from ocorrencia where reserva_id = $1 order by id_ocorrencia`, [idReserva]),
    queryUm<{ ok: boolean }>(`select fn_pode_aprovar($1, $2, 1) as ok`, [idReserva, s.id]),
    queryUm<{ ok: boolean }>(`select fn_pode_aprovar($1, $2, 2) as ok`, [idReserva, s.id]),
  ]);

  const nivelDecisao = r.status_reserva === 'Solicitada' && podeN1?.ok ? 1 : r.status_reserva === 'Aguardando gerente' && podeN2?.ok ? 2 : 0;
  const ehFrota = s.perfil === 'Analista de frota';
  const podeAlocar = ehFrota && ['Aprovada pelo gestor', 'Sem veículo disponível', 'Veículo alocado'].includes(r.status_reserva);
  const ehDono = r.condutor_usuario === s.id;
  const veiculos = podeAlocar
    ? await query<{ id_veiculo: number; placa: string; modelo: string; categoria_veiculo: string; capacidade_passageiros: number; filial_base: string }>(
      `select id_veiculo, placa, modelo, categoria_veiculo, capacidade_passageiros, filial_base from fn_veiculos_alocaveis($1, $2, $3, $4)`,
      [r.data_hora_saida_prevista, r.data_hora_retorno_previsto, r.qtd_passageiros, idReserva])
    : [];
  const ok = (await searchParams).ok;

  return (
    <>
      <Titulo titulo={`Reserva ${r.numero_reserva}`} descricao={<span className="inline-flex flex-wrap items-center gap-2"><Selo status={r.status_reserva} />{r.tipo_excecao && <span className="text-amber-800">Exceção (RN05): {r.tipo_excecao}</span>}</span>}
        acoes={<Link href="/reservas" className="btn-secundario">Voltar</Link>} />
      {ok === 'criada' && <div className="mb-4"><Aviso tipo="sucesso">Reserva solicitada. O aprovador foi notificado.</Aviso></div>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Cartao titulo="Dados da reserva">
            <Dados itens={[
              ['Condutor', `${r.condutor_nome} (${r.setor})`],
              ['Saída prevista', dataHora(r.data_hora_saida_prevista)],
              ['Retorno previsto', dataHora(r.data_hora_retorno_previsto)],
              ['Filial de retirada', r.filial_retirada],
              ['Destino', `${r.destino_endereco} — ${r.destino_cidade}`],
              ['Distância estimada', `${numero(r.distancia_estimada_km)} km`],
              ['Finalidade', `${r.finalidade}: ${r.descricao_finalidade}`],
              ['Categoria desejada', r.categoria_desejada ?? 'Indiferente'],
              ['Passageiros', r.qtd_passageiros ? `${r.qtd_passageiros} — ${r.nomes_passageiros}` : 'Nenhum'],
              ['Veículo', r.placa ? `${r.placa} · ${r.modelo}` : '—'],
              ['Data da alocação', dataHora(r.data_alocacao)],
              ['Instruções da Frota', r.observacao_frota ?? '—'],
              ...(resumo?.km_percorrido != null ? [['Km percorrido', `${numero(resumo.km_percorrido)} km`] as [string, string], ['Atraso na devolução', `${resumo.atraso_minutos} min`] as [string, string]] : []),
            ]} />
          </Cartao>

          <Checklists lista={checklists} />

          {abastecimentos.length > 0 && (
            <Cartao titulo="Abastecimentos">
              <ul className="divide-y divide-gray-100 text-sm">
                {abastecimentos.map((a) => (
                  <li key={a.id_abastecimento} className="py-2">
                    {dataHora(a.data_abastecimento)} · {a.nome_posto} · {numero(a.litros, 2)} L · {moeda(a.valor_total)} ({moeda(a.preco_litro)}/L) · {numero(a.km_abastecimento)} km {a.tanque_cheio && '· tanque cheio'}
                  </li>
                ))}
              </ul>
            </Cartao>
          )}

          {ocorrencias.length > 0 && (
            <Cartao titulo="Ocorrências">
              <ul className="space-y-1 text-sm">
                {ocorrencias.map((o) => (
                  <li key={o.id_ocorrencia}><Link className="link" href={`/ocorrencias/${o.id_ocorrencia}`}>{o.numero_ocorrencia}</Link> · {o.tipo_ocorrencia} · <Selo status={o.status_ocorrencia} /></li>
                ))}
              </ul>
            </Cartao>
          )}
        </div>

        <div className="space-y-4">
          {nivelDecisao > 0 && (
            <Cartao titulo={`Sua decisão (nível ${nivelDecisao})`}>
              <Formulario acao={decidir}>
                <input type="hidden" name="reserva_id" value={idReserva} />
                <input type="hidden" name="nivel" value={nivelDecisao} />
                <AreaTexto nome="justificativa" rotulo="Justificativa" max={300} ajuda="Obrigatória para reprovar." />
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Enviar variante="sucesso" nome="decisao" valor="Aprovar">Aprovar</Enviar>
                  <Enviar variante="perigo" nome="decisao" valor="Reprovar">Reprovar</Enviar>
                </div>
              </Formulario>
            </Cartao>
          )}

          {podeAlocar && (
            <Cartao titulo={r.status_reserva === 'Veículo alocado' ? 'Trocar veículo' : 'Alocar veículo'}>
              {veiculos.length === 0 && <div className="mb-3"><Aviso tipo="alerta">Nenhum veículo disponível no período (RN02, RN03, RN04).</Aviso></div>}
              <Formulario acao={alocar}>
                <input type="hidden" name="reserva_id" value={idReserva} />
                <Selecao nome="veiculo_id" rotulo="Veículo" opcoes={veiculos.map((v) => [v.id_veiculo, `${v.placa} · ${v.modelo} · ${v.categoria_veiculo} · ${v.capacidade_passageiros} lugares · ${v.filial_base}`])}
                  ajuda={`Só aparecem veículos sem conflito de horário e com documentos em dia. Categoria desejada: ${r.categoria_desejada ?? 'Indiferente'}.`} />
                <AreaTexto nome="observacao_frota" rotulo="Instruções para o solicitante" max={300} padrao={r.observacao_frota} />
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Enviar nome="acao" valor="alocar">Alocar</Enviar>
                  {r.status_reserva === 'Aprovada pelo gestor' && <Enviar variante="secundario" nome="acao" valor="sem_veiculo">Sem veículo disponível</Enviar>}
                </div>
              </Formulario>
            </Cartao>
          )}

          {ehFrota && r.status_reserva === 'Com pendência' && (
            <Cartao titulo="Resolver pendência">
              <Formulario acao={encerrarPendencia}>
                <input type="hidden" name="reserva_id" value={idReserva} />
                <AreaTexto nome="comentario" rotulo="Como foi resolvida" max={300} obrigatorio />
                <Enviar>Encerrar reserva</Enviar>
              </Formulario>
            </Cartao>
          )}

          {ehDono && CANCELAVEIS.includes(r.status_reserva) && (
            <Cartao titulo="Cancelar reserva">
              <Formulario acao={cancelar}>
                <input type="hidden" name="reserva_id" value={idReserva} />
                <AreaTexto nome="motivo" rotulo="Motivo" max={300} obrigatorio />
                <Enviar variante="perigo">Cancelar reserva</Enviar>
              </Formulario>
            </Cartao>
          )}

          {aprovacoes.length > 0 && (
            <Cartao titulo="Aprovações">
              <ul className="space-y-2 text-sm">
                {aprovacoes.map((a) => (
                  <li key={a.nivel}><b>Nível {a.nivel}</b> · {a.decisao_aprovacao === 'Aprovar' ? 'Aprovada' : 'Reprovada'} por {a.aprovador} em {dataHora(a.data_hora)}{a.justificativa_aprovacao && <> — “{a.justificativa_aprovacao}”</>}</li>
                ))}
              </ul>
            </Cartao>
          )}

          <Cartao titulo="Linha do tempo">
            <ol className="relative space-y-4 border-l-2 border-marca-claro pl-4">
              {historico.map((h, i) => (
                <li key={i} className="text-sm">
                  <span className="absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full bg-marca" aria-hidden="true" />
                  <Selo status={h.status_novo} />
                  <p className="mt-1 text-xs text-gray-600">{dataHora(h.data_hora)} · {h.usuario ?? 'Sistema'}</p>
                  {h.comentario && <p className="text-gray-800">{h.comentario}</p>}
                </li>
              ))}
            </ol>
          </Cartao>
        </div>
      </div>
    </>
  );
}
