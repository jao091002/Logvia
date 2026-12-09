import { ListaReservas } from '@/components/lista-reservas';
import { Titulo } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query } from '@/lib/db';
import { COLUNAS_LISTA, FROM_RESERVAS, type ReservaLista } from '@/lib/reservas';

export const metadata = { title: 'Aprovações' };

// T07 — fila de aprovação do Gestor (nível 1) e do Gerente administrativo (nível 2)
export default async function Aprovacoes() {
  const s = await exigirSessao('aprovacoes');
  const itens = await query<ReservaLista>(
    `select ${COLUNAS_LISTA} ${FROM_RESERVAS}
      where (r.status_reserva = 'Solicitada' and fn_pode_aprovar(r.id_reserva, $1, 1))
         or (r.status_reserva = 'Aguardando gerente' and fn_pode_aprovar(r.id_reserva, $1, 2))
      order by r.data_hora_saida_prevista`, [s.id]);
  return (
    <>
      <Titulo titulo="Aprovações"
        descricao={s.perfil === 'Gestor'
          ? 'Reservas do seu setor aguardando aprovação (nível 1).'
          : 'Reservas com exceção (RN05) e reservas solicitadas por gestores.'} />
      <ListaReservas itens={itens} vazio="Nenhuma reserva aguardando sua decisão." acao="Analisar" />
    </>
  );
}
