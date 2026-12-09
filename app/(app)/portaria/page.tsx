import Link from 'next/link';
import { Aviso, Filtros, FiltroLista, Selo, Titulo, Vazio } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query } from '@/lib/db';
import { dataHora, numero } from '@/lib/formato';
import { FILIAIS } from '@/lib/reservas';
import { executarRotinas } from '@/lib/rotinas';

export const metadata = { title: 'Portaria' };

interface Linha {
  id_reserva: number; numero_reserva: string; status_reserva: string; filial_retirada: string; movimento: string;
  data_hora_saida_prevista: Date; data_hora_retorno_previsto: Date; placa: string; modelo: string; km_atual: number;
  condutor_nome: string; destino_cidade: string;
}

// T08 — lista de reservas do dia (saídas e retornos), filtrada por filial
export default async function Portaria({ searchParams }: { searchParams: Promise<{ filial?: string; ok?: string }> }) {
  const s = await exigirSessao('portaria');
  await executarRotinas();
  const { filial, ok } = await searchParams;
  const linhas = await query<Linha>(
    `select * from vw_reservas_dia where ($1::text is null or filial_retirada = $1)
      order by case movimento when 'Saída' then data_hora_saida_prevista else data_hora_retorno_previsto end`, [filial || null]);
  const registrar = s.perfil === 'Portaria';

  return (
    <>
      <Titulo titulo="Portaria" descricao="Saídas de hoje (ou atrasadas) e veículos em uso aguardando retorno." />
      {ok && <div className="mb-4"><Aviso tipo="sucesso">{ok === 'saida' ? 'Saída registrada. Reserva em uso.' : 'Retorno registrado.'}</Aviso></div>}
      <Filtros>
        <FiltroLista nome="filial" rotulo="Filial" valor={filial} opcoes={[...FILIAIS]} />
      </Filtros>
      {linhas.length === 0 ? <Vazio>Nenhuma saída ou retorno pendente.</Vazio> : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {linhas.map((l) => {
            const atrasado = l.movimento === 'Retorno' && new Date(l.data_hora_retorno_previsto) < new Date();
            return (
              <li key={l.id_reserva} className="cartao flex flex-col gap-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-lg font-bold text-marca-escuro">{l.placa}</span>
                  <Selo status={l.status_reserva} />
                </div>
                <p className="text-sm">{l.modelo} · {numero(l.km_atual)} km</p>
                <p className="text-sm"><b>{l.condutor_nome}</b> → {l.destino_cidade}</p>
                <p className="text-xs text-gray-600">
                  {l.numero_reserva} · {l.filial_retirada} · {l.movimento === 'Saída' ? `saída ${dataHora(l.data_hora_saida_prevista)}` : `retorno ${dataHora(l.data_hora_retorno_previsto)}`}
                </p>
                {atrasado && <p className="text-xs font-semibold text-red-700">Retorno atrasado</p>}
                {registrar
                  ? <Link href={`/portaria/${l.id_reserva}`} className={l.movimento === 'Saída' ? 'btn-primario' : 'btn-sucesso'}>{l.movimento === 'Saída' ? 'Registrar saída (check-out)' : 'Registrar retorno (check-in)'}</Link>
                  : <Link href={`/reservas/${l.id_reserva}`} className="btn-secundario">Ver reserva</Link>}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
