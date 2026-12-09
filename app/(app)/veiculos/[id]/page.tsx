import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FormVeiculo, type VeiculoForm } from '@/components/form-veiculo';
import { Aviso, Cartao, Dados, Selo, Titulo } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';
import { data, dataHora, moeda, numero } from '@/lib/formato';
import { marcasParaFormulario } from '@/lib/marcas';
import { pode } from '@/lib/perfis';

export const metadata = { title: 'Veículo' };

export default async function DetalheVeiculo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; editar?: string }> }) {
  const s = await exigirSessao('veiculos');
  const idVeiculo = Number((await params).id);
  const { ok, editar } = await searchParams;
  const v = await queryUm<VeiculoForm & { id_veiculo: number; status_veiculo: string; km_atual: number; km_proxima_revisao: number }>(
    `select * from veiculo where id_veiculo = $1`, [idVeiculo]);
  if (!v) notFound();
  const podeEditar = pode(s.perfil, 'veiculosEditar');
  const verTudo = s.perfil !== 'Solicitante';

  const [ultimo, usos, ocorr, abast, consumo] = await Promise.all([
    queryUm<{ nome_completo: string; data_hora: Date; numero_reserva: string }>(
      `select u.nome_completo, c.data_hora, r.numero_reserva from reserva r join checklist_veiculo c on c.reserva_id = r.id_reserva and c.tipo = 'Saída'
         join condutor cd on cd.id_condutor = r.condutor_id join usuario u on u.id_usuario = cd.usuario_id
        where r.veiculo_id = $1 order by c.data_hora desc limit 1`, [idVeiculo]),
    verTudo ? query<{ id_reserva: number; numero_reserva: string; status_reserva: string; condutor: string; data_hora_saida_prevista: Date; km_percorrido: number | null }>(
      `select r.id_reserva, r.numero_reserva, r.status_reserva, u.nome_completo as condutor, r.data_hora_saida_prevista, cr.km_percorrido
         from reserva r join condutor cd on cd.id_condutor = r.condutor_id join usuario u on u.id_usuario = cd.usuario_id
         left join vw_checklist_resumo cr on cr.id_reserva = r.id_reserva
        where r.veiculo_id = $1 order by r.data_hora_saida_prevista desc limit 10`, [idVeiculo]) : Promise.resolve([]),
    verTudo ? query<{ id_ocorrencia: number; numero_ocorrencia: string; tipo_ocorrencia: string; status_ocorrencia: string; data_hora_ocorrencia: Date }>(
      `select id_ocorrencia, numero_ocorrencia, tipo_ocorrencia, status_ocorrencia, data_hora_ocorrencia from ocorrencia where veiculo_id = $1 order by data_hora_ocorrencia desc limit 10`, [idVeiculo]) : Promise.resolve([]),
    verTudo ? query<{ id_abastecimento: number; data_abastecimento: Date; litros: number; valor_total: number; km_abastecimento: number; tanque_cheio: boolean }>(
      `select id_abastecimento, data_abastecimento, litros, valor_total, km_abastecimento, tanque_cheio from abastecimento where veiculo_id = $1 order by data_abastecimento desc limit 10`, [idVeiculo]) : Promise.resolve([]),
    queryUm<{ consumo_km_l: number }>(`select consumo_km_l from vw_consumo_medio where veiculo_id = $1 and mais_recente`, [idVeiculo]),
  ]);
  const kmRevisao = v.km_proxima_revisao - v.km_atual;

  return (
    <>
      <Titulo titulo={`${v.placa} · ${v.marca} ${v.modelo}`} descricao={<Selo status={v.status_veiculo} />}
        acoes={<>
          {podeEditar && !editar && <Link href="?editar=1" className="btn-primario">Editar</Link>}
          <Link href="/veiculos" className="btn-secundario">Voltar</Link>
        </>} />
      {ok && <div className="mb-4"><Aviso tipo="sucesso">Veículo salvo.</Aviso></div>}
      {podeEditar && editar ? <Cartao titulo="Editar veículo"><FormVeiculo v={v} marcas={await marcasParaFormulario(String(v.marca))} /></Cartao> : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <Cartao titulo="Dados">
              <Dados itens={[
                ['RENAVAM', String(v.renavam)], ['Ano/modelo', String(v.ano_modelo)], ['Cor', String(v.cor)],
                ['Categoria', String(v.categoria_veiculo)], ['Combustível', String(v.tipo_combustivel)], ['Filial base', String(v.filial_base)],
                ['Tanque', `${v.capacidade_tanque} L`], ['Passageiros (com o condutor)', String(v.capacidade_passageiros)],
                ['Km atual', `${numero(v.km_atual)} km`],
                ['Próxima revisão', <span key="r" className={kmRevisao <= 1000 ? 'font-semibold text-amber-800' : ''}>{numero(v.km_proxima_revisao)} km (faltam {numero(kmRevisao)} km)</span>],
                ['Vencimento do licenciamento', data(String(v.vencimento_licenciamento))],
                ['Vencimento do seguro', data(String(v.vencimento_seguro))],
                ['Quem usou por último', ultimo ? `${ultimo.nome_completo} (${ultimo.numero_reserva}, ${dataHora(ultimo.data_hora)})` : '—'],
                ['Consumo médio (RN10)', consumo ? `${numero(consumo.consumo_km_l, 2)} km/l` : 'Sem dados (2 abastecimentos de tanque cheio)'],
              ]} />
            </Cartao>
            {verTudo && (
              <Cartao titulo="Histórico de uso">
                {usos.length === 0 ? <p className="text-sm text-gray-500">Sem reservas.</p> : (
                  <ul className="divide-y divide-gray-100 text-sm">
                    {usos.map((u) => (
                      <li key={u.id_reserva} className="flex flex-wrap items-center gap-2 py-2">
                        <Link className="link" href={`/reservas/${u.id_reserva}`}>{u.numero_reserva}</Link>
                        <Selo status={u.status_reserva} /> {u.condutor} · {dataHora(u.data_hora_saida_prevista)}{u.km_percorrido != null && ` · ${numero(u.km_percorrido)} km`}
                      </li>
                    ))}
                  </ul>
                )}
              </Cartao>
            )}
          </div>
          {verTudo && (
            <div className="space-y-4">
              <Cartao titulo="Ocorrências">
                {ocorr.length === 0 ? <p className="text-sm text-gray-500">Nenhuma.</p> : (
                  <ul className="space-y-2 text-sm">
                    {ocorr.map((o) => (
                      <li key={o.id_ocorrencia}><Link className="link" href={`/ocorrencias/${o.id_ocorrencia}`}>{o.numero_ocorrencia}</Link> · {o.tipo_ocorrencia} · <Selo status={o.status_ocorrencia} /><span className="block text-xs text-gray-500">{dataHora(o.data_hora_ocorrencia)}</span></li>
                    ))}
                  </ul>
                )}
              </Cartao>
              <Cartao titulo="Abastecimentos">
                {abast.length === 0 ? <p className="text-sm text-gray-500">Nenhum.</p> : (
                  <ul className="space-y-2 text-sm">
                    {abast.map((a) => (
                      <li key={a.id_abastecimento}>{dataHora(a.data_abastecimento)} · {numero(a.litros, 2)} L · {moeda(a.valor_total)} · {numero(a.km_abastecimento)} km{a.tanque_cheio && ' · cheio'}</li>
                    ))}
                  </ul>
                )}
              </Cartao>
            </div>
          )}
        </div>
      )}
    </>
  );
}
