import Link from 'next/link';
import { dataHora } from '@/lib/formato';
import type { ReservaLista } from '@/lib/reservas';
import { Selo, Vazio } from './ui';

/** Lista compacta de reservas (cartões), usada nas filas de trabalho. */
export function ListaReservas({ itens, vazio, acao = 'Abrir' }: { itens: ReservaLista[]; vazio: string; acao?: string }) {
  if (itens.length === 0) return <Vazio>{vazio}</Vazio>;
  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {itens.map((r) => (
        <li key={r.id_reserva} className="cartao flex flex-col gap-2 p-4">
          <div className="flex items-start justify-between gap-2">
            <span className="font-semibold text-marca-escuro">{r.numero_reserva}</span>
            <Selo status={r.status_reserva} />
          </div>
          <p className="text-sm">{r.condutor_nome} <span className="text-gray-500">({r.setor})</span> → {r.destino_cidade} · {r.distancia_estimada_km} km</p>
          <p className="text-xs text-gray-600">{dataHora(r.data_hora_saida_prevista)} → {dataHora(r.data_hora_retorno_previsto)} · {r.filial_retirada}</p>
          {r.tipo_excecao && <p className="text-xs font-medium text-amber-800">Exceção (RN05): {r.tipo_excecao}</p>}
          <Link href={`/reservas/${r.id_reserva}`} className="btn-primario mt-1">{acao}</Link>
        </li>
      ))}
    </ul>
  );
}
