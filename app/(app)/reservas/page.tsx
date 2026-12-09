import Link from 'next/link';
import { Filtros, FiltroLista, FiltroTexto, Paginacao, Selo, Tabela, Titulo, Vazio } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';
import { dataHora } from '@/lib/formato';
import { pode } from '@/lib/perfis';
import { COLUNAS_LISTA, FILIAIS, FROM_RESERVAS, montarFiltroReservas, STATUS_RESERVA, type FiltrosReserva, type ReservaLista } from '@/lib/reservas';
import { executarRotinas } from '@/lib/rotinas';

export const metadata = { title: 'Reservas' };

// Histórico de reservas (RF05) com filtros, busca, paginação de 20 (RNF07) e CSV.
export default async function Reservas({ searchParams }: { searchParams: Promise<FiltrosReserva> }) {
  const s = await exigirSessao('reservas');
  await executarRotinas();
  const f = await searchParams;
  const pagina = Math.max(1, Number(f.pagina) || 1);
  const { where, params } = montarFiltroReservas(s, f);
  const total = (await queryUm<{ n: number }>(`select count(*)::int n ${FROM_RESERVAS} ${where}`, params))!.n;
  const lista = await query<ReservaLista>(
    `select ${COLUNAS_LISTA} ${FROM_RESERVAS} ${where} order by r.data_hora_saida_prevista desc limit 20 offset ${(pagina - 1) * 20}`, params);
  const veiculos = await query<{ id_veiculo: number; placa: string; modelo: string }>(`select id_veiculo, placa, modelo from veiculo order by placa`);
  const csv = new URLSearchParams(Object.entries(f).filter(([k, v]) => v && k !== 'pagina') as [string, string][]).toString();

  return (
    <>
      <Titulo titulo="Reservas" descricao="Histórico completo, conforme o seu perfil."
        acoes={<>
          <a className="btn-secundario" href={`/api/reservas/csv?${csv}`}>Exportar CSV</a>
          {pode(s.perfil, 'novaReserva') && <Link className="btn-primario" href="/reservas/nova">Nova reserva</Link>}
        </>} />
      <Filtros>
        <FiltroTexto nome="busca" rotulo="Busca" valor={f.busca} placeholder="Número, condutor, cidade ou placa" />
        <FiltroLista nome="status" rotulo="Status" valor={f.status} opcoes={[...STATUS_RESERVA]} />
        <FiltroLista nome="veiculo" rotulo="Veículo" valor={f.veiculo} opcoes={veiculos.map((v) => [String(v.id_veiculo), `${v.placa} · ${v.modelo}`])} />
        <FiltroLista nome="filial" rotulo="Filial" valor={f.filial} opcoes={[...FILIAIS]} />
        <FiltroTexto nome="de" rotulo="Saída a partir de" tipo="date" valor={f.de} />
        <FiltroTexto nome="ate" rotulo="Saída até" tipo="date" valor={f.ate} />
      </Filtros>
      {lista.length === 0 ? <Vazio>Nenhuma reserva encontrada.</Vazio> : (
        <>
          <ul className="space-y-3 md:hidden">
            {lista.map((r) => (
              <li key={r.id_reserva}>
                <Link href={`/reservas/${r.id_reserva}`} className="cartao block p-4">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-marca-escuro">{r.numero_reserva}</span>
                    <Selo status={r.status_reserva} />
                  </div>
                  <p className="mt-1 text-sm">{r.condutor_nome} · {r.destino_cidade}</p>
                  <p className="text-xs text-gray-600">{dataHora(r.data_hora_saida_prevista)} → {dataHora(r.data_hora_retorno_previsto)}{r.placa && ` · ${r.placa}`}</p>
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden md:block">
            <Tabela>
              <thead><tr><th>Número</th><th>Status</th><th>Condutor</th><th>Destino</th><th>Saída</th><th>Retorno</th><th>Veículo</th><th>Exceção</th></tr></thead>
              <tbody>
                {lista.map((r) => (
                  <tr key={r.id_reserva}>
                    <td><Link className="link" href={`/reservas/${r.id_reserva}`}>{r.numero_reserva}</Link></td>
                    <td><Selo status={r.status_reserva} /></td>
                    <td>{r.condutor_nome} <span className="text-xs text-gray-500">({r.setor})</span></td>
                    <td>{r.destino_cidade}</td>
                    <td className="whitespace-nowrap">{dataHora(r.data_hora_saida_prevista)}</td>
                    <td className="whitespace-nowrap">{dataHora(r.data_hora_retorno_previsto)}</td>
                    <td>{r.placa ?? '—'}</td>
                    <td className="text-xs">{r.tipo_excecao ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </Tabela>
          </div>
        </>
      )}
      <Paginacao pagina={pagina} total={total} params={{ ...f, pagina: undefined }} />
    </>
  );
}
