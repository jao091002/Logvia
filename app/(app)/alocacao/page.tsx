import { ListaReservas } from '@/components/lista-reservas';
import { Titulo } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query } from '@/lib/db';
import { COLUNAS_LISTA, FROM_RESERVAS, type ReservaLista } from '@/lib/reservas';

export const metadata = { title: 'Alocação' };

// T07 — fila da Frota: alocar veículo e resolver pendências
export default async function Alocacao() {
  await exigirSessao('alocacao');
  const [aAlocar, pendencias] = await Promise.all([
    query<ReservaLista>(`select ${COLUNAS_LISTA} ${FROM_RESERVAS}
      where r.status_reserva in ('Aprovada pelo gestor', 'Sem veículo disponível') order by r.data_hora_saida_prevista`),
    query<ReservaLista>(`select ${COLUNAS_LISTA} ${FROM_RESERVAS}
      where r.status_reserva = 'Com pendência' order by r.data_hora_retorno_previsto`),
  ]);
  return (
    <>
      <Titulo titulo="Alocação de veículos" descricao="Reservas aprovadas aguardando veículo e devoluções com pendência." />
      <h2 className="mb-3 text-lg font-semibold">Aguardando alocação ({aAlocar.length})</h2>
      <ListaReservas itens={aAlocar} vazio="Nenhuma reserva aguardando alocação." acao="Alocar" />
      <h2 className="mb-3 mt-8 text-lg font-semibold">Com pendência ({pendencias.length})</h2>
      <ListaReservas itens={pendencias} vazio="Nenhuma pendência." acao="Resolver" />
    </>
  );
}
