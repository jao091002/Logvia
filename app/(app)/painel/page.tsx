import Link from 'next/link';
import { Cartao, Selo, Titulo, Vazio } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query } from '@/lib/db';
import { data, hora, moeda, numero } from '@/lib/formato';

export const metadata = { title: 'Painel' };

interface Venc { tipo: string; id_veiculo: number | null; id_condutor: number | null; referencia: string; filial_base: string | null; data_vencimento: string | null; dias_restantes: number | null; km_restantes: number | null }
interface Ind { indicador: string; chave: string; referencia_id: number | null; valor: number; percentual: number | null }
interface Cal { id_reserva: number; numero_reserva: string; status_reserva: string; placa: string; condutor: string; saida: Date; retorno: Date; dia_ini: string; dia_fim: string }

const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

/** Barra horizontal simples; o valor sempre aparece em texto. */
function Barras({ itens, formatar, max }: { itens: Ind[]; formatar: (i: Ind) => string; max?: number }) {
  if (itens.length === 0) return <p className="text-sm text-gray-500">Sem dados.</p>;
  const teto = max ?? Math.max(...itens.map((i) => i.valor), 1);
  return (
    <ul className="space-y-2">
      {itens.map((i) => (
        <li key={i.chave} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-2 text-sm">
          <span className="truncate" title={i.chave}>{i.chave}</span>
          <span className="h-3 rounded-full bg-gray-100" aria-hidden="true">
            <span className="block h-3 rounded-full bg-marca" style={{ width: `${Math.min(100, (i.valor / teto) * 100)}%` }} />
          </span>
          <span className="whitespace-nowrap tabular-nums">{formatar(i)}</span>
        </li>
      ))}
    </ul>
  );
}

// T12 — vencimentos, indicadores e calendário da semana (RF13, RF17, RF18)
export default async function Painel() {
  const s = await exigirSessao('painel');
  const gestor = s.perfil === 'Gestor';
  // Gestor vê CNH e ocorrências apenas dos condutores dos setores que gere (seção 4 — "seu setor").
  const setoresGestor = gestor ? `(select id_setor from setor where gestor_id = ${Number(s.id)})` : null;

  const [venc, ind, cal, semana] = await Promise.all([
    query<Venc>(`select v.* from vw_vencimentos v
      ${gestor ? `where v.tipo <> 'CNH' or v.id_condutor in (select c.id_condutor from condutor c join usuario u on u.id_usuario = c.usuario_id where u.setor_id in ${setoresGestor})` : ''}
      order by coalesce(v.dias_restantes, v.km_restantes / 100), v.tipo`),
    query<Ind>(`select * from vw_painel_frota p
      ${gestor ? `where p.indicador <> 'Ocorrências por condutor' or p.referencia_id in (select c.id_condutor from condutor c join usuario u on u.id_usuario = c.usuario_id where u.setor_id in ${setoresGestor})` : ''}
      order by p.indicador, p.valor desc`),
    query<Cal>(`select r.id_reserva, r.numero_reserva, r.status_reserva, v.placa, u.nome_completo condutor,
        r.data_hora_saida_prevista saida, r.data_hora_retorno_previsto retorno,
        (r.data_hora_saida_prevista at time zone 'America/Sao_Paulo')::date::text dia_ini,
        (r.data_hora_retorno_previsto at time zone 'America/Sao_Paulo')::date::text dia_fim
      from reserva r join veiculo v on v.id_veiculo = r.veiculo_id join condutor c on c.id_condutor = r.condutor_id join usuario u on u.id_usuario = c.usuario_id
      where r.status_reserva in ('Veículo alocado', 'Em uso', 'Devolvida', 'Com pendência', 'Encerrada')
        and r.data_hora_saida_prevista < ((date_trunc('week', fn_hoje()::timestamp) + interval '7 days') at time zone 'America/Sao_Paulo')
        and r.data_hora_retorno_previsto >= (date_trunc('week', fn_hoje()::timestamp) at time zone 'America/Sao_Paulo')
      order by v.placa, r.data_hora_saida_prevista`),
    query<{ dia: string }>(`select d::date::text dia from generate_series(date_trunc('week', fn_hoje()::timestamp), date_trunc('week', fn_hoje()::timestamp) + interval '6 days', interval '1 day') d`),
  ]);
  const grupo = (nome: string) => ind.filter((i) => i.indicador === nome);
  const ocupacao = grupo('Ocupação semanal');
  const mediaOcupacao = ocupacao.length ? ocupacao.reduce((a, i) => a + (i.percentual ?? 0), 0) / ocupacao.length : 0;
  const placas = [...new Set(cal.map((c) => c.placa))];

  return (
    <>
      <Titulo titulo="Painel da frota" descricao="Indicadores calculados com a data de hoje. Ocupação: horas úteis seg–sex, 08h–18h (50 h/semana)." />

      <Cartao titulo="Vencimentos (até 30 dias) e revisões (menos de 1.000 km)" className="mb-4">
        {venc.length === 0 ? <p className="text-sm text-gray-500">Nada vencendo.</p> : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {venc.map((v, i) => {
              const vencido = (v.dias_restantes ?? 1) < 0 || (v.km_restantes ?? 1) < 0;
              const href = v.id_veiculo ? `/veiculos/${v.id_veiculo}` : s.perfil === 'Gestor' || s.perfil === 'Gerente administrativo' ? undefined : `/condutores/${v.id_condutor}`;
              const texto = v.tipo === 'Revisão'
                ? (v.km_restantes! < 0 ? `revisão atrasada ${numero(-v.km_restantes!)} km` : `faltam ${numero(v.km_restantes!)} km`)
                : `${data(v.data_vencimento!)} · ${v.dias_restantes! < 0 ? `vencido há ${-v.dias_restantes!} dia(s)` : v.dias_restantes === 0 ? 'vence hoje' : `em ${v.dias_restantes} dia(s)`}`;
              return (
                <li key={i} className={`rounded-lg border px-3 py-2 text-sm ${vencido ? 'border-red-300 bg-red-50' : 'border-amber-300 bg-amber-50'}`}>
                  <span className="font-semibold">{v.tipo}</span> · {href ? <Link className="link" href={href}>{v.referencia}</Link> : v.referencia}
                  <span className={`block ${vencido ? 'font-semibold text-red-800' : 'text-amber-900'}`}>{texto}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Cartao>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Cartao titulo={`Taxa de ocupação da semana — média ${numero(mediaOcupacao, 1)}%`}>
          <Barras itens={ocupacao.map((o) => ({ ...o, valor: o.percentual ?? 0 }))} max={100} formatar={(i) => `${numero(i.valor, 1)}% · ${numero(ocupacao.find((o) => o.chave === i.chave)!.valor, 1)} h`} />
        </Cartao>
        <Cartao titulo="Km rodados por veículo"><Barras itens={grupo('Km por veículo')} formatar={(i) => `${numero(i.valor)} km`} /></Cartao>
        <Cartao titulo="Km rodados por setor"><Barras itens={grupo('Km por setor')} formatar={(i) => `${numero(i.valor)} km`} /></Cartao>
        <Cartao titulo="Gasto com combustível por veículo"><Barras itens={grupo('Gasto com combustível')} formatar={(i) => moeda(i.valor)} /></Cartao>
        <Cartao titulo="Ocorrências por tipo"><Barras itens={grupo('Ocorrências por tipo')} formatar={(i) => String(i.valor)} /></Cartao>
        <Cartao titulo="Ocorrências por condutor"><Barras itens={grupo('Ocorrências por condutor')} formatar={(i) => String(i.valor)} /></Cartao>
      </div>

      <Cartao titulo="Calendário de ocupação da semana" className="mt-4">
        {placas.length === 0 ? <Vazio>Nenhum veículo reservado nesta semana.</Vazio> : (
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[46rem] table-fixed border-collapse text-xs">
              <thead>
                <tr>
                  <th className="w-24 border-b border-gray-200 p-2 text-left">Veículo</th>
                  {semana.map((d, i) => <th key={d.dia} className="border-b border-gray-200 p-2 text-left">{DIAS[i]} {data(d.dia).slice(0, 5)}</th>)}
                </tr>
              </thead>
              <tbody>
                {placas.map((placa) => (
                  <tr key={placa}>
                    <th className="border-b border-gray-100 p-2 text-left align-top font-semibold">{placa}</th>
                    {semana.map((d) => {
                      const doDia = cal.filter((c) => c.placa === placa && c.dia_ini <= d.dia && c.dia_fim >= d.dia);
                      return (
                        <td key={d.dia} className="border-b border-l border-gray-100 p-1 align-top">
                          {doDia.map((c) => (
                            <Link key={c.id_reserva} href={`/reservas/${c.id_reserva}`} className="mb-1 block rounded bg-red-50 p-1 ring-1 ring-red-200 hover:bg-red-100" title={`${c.numero_reserva} · ${c.condutor}`}>
                              <span className="block font-semibold">{c.dia_ini === d.dia ? hora(c.saida) : '…'}–{c.dia_fim === d.dia ? hora(c.retorno) : '…'}</span>
                              <span className="block truncate">{c.condutor.split(' ')[0]}</span>
                              <span className="sr-only"><Selo status={c.status_reserva} /></span>
                            </Link>
                          ))}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>
    </>
  );
}
