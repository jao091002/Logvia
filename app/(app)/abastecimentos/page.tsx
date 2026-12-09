import Link from 'next/link';
import { Aviso, Filtros, FiltroTexto, Paginacao, Tabela, Titulo, Vazio } from '@/components/ui';
import { urlArquivo } from '@/lib/arquivos';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';
import { dataHora, moeda, numero } from '@/lib/formato';

export const metadata = { title: 'Abastecimentos' };

interface A {
  id_abastecimento: number; data_abastecimento: Date; placa: string; modelo: string; numero_reserva: string; reserva_id: number;
  condutor_nome: string; nome_posto: string; cidade_posto: string; combustivel_abastecido: string; litros: number; valor_total: number;
  preco_litro: number; km_abastecimento: number; tanque_cheio: boolean; forma_pagamento: string; cupom_fiscal_arquivo: string;
}

// T10 — o Analista de frota vê todos; os demais, os próprios.
export default async function Abastecimentos({ searchParams }: { searchParams: Promise<{ placa?: string; de?: string; ate?: string; pagina?: string; ok?: string }> }) {
  const s = await exigirSessao('abastecimentos');
  const f = await searchParams;
  const pagina = Math.max(1, Number(f.pagina) || 1);
  const cond: string[] = []; const p: unknown[] = [];
  if (s.perfil !== 'Analista de frota') { p.push(s.id); cond.push(`condutor_usuario_id = $${p.length}`); }
  if (f.placa) { p.push(`%${f.placa}%`); cond.push(`placa ilike $${p.length}`); }
  if (f.de) { p.push(f.de); cond.push(`(data_abastecimento at time zone 'America/Sao_Paulo')::date >= $${p.length}`); }
  if (f.ate) { p.push(f.ate); cond.push(`(data_abastecimento at time zone 'America/Sao_Paulo')::date <= $${p.length}`); }
  const where = cond.length ? `where ${cond.join(' and ')}` : '';
  const [tot] = await Promise.all([queryUm<{ n: number; litros: number; valor: number }>(
    `select count(*)::int n, coalesce(sum(litros),0) litros, coalesce(sum(valor_total),0) valor from vw_abastecimento ${where}`, p)]);
  const lista = await query<A>(`select * from vw_abastecimento ${where} order by data_abastecimento desc limit 20 offset ${(pagina - 1) * 20}`, p);

  return (
    <>
      <Titulo titulo="Abastecimentos" descricao={s.perfil === 'Analista de frota' ? 'Todos os abastecimentos da frota.' : 'Seus abastecimentos.'}
        acoes={<Link href="/abastecimentos/novo" className="btn-primario">Registrar abastecimento</Link>} />
      {f.ok && <div className="mb-4"><Aviso tipo="sucesso">Abastecimento registrado.</Aviso></div>}
      <Filtros>
        <FiltroTexto nome="placa" rotulo="Placa" valor={f.placa} />
        <FiltroTexto nome="de" rotulo="De" tipo="date" valor={f.de} />
        <FiltroTexto nome="ate" rotulo="Até" tipo="date" valor={f.ate} />
      </Filtros>
      <p className="mb-3 text-sm text-gray-700">{tot!.n} registro(s) · {numero(tot!.litros, 2)} L · {moeda(tot!.valor)}</p>
      {lista.length === 0 ? <Vazio>Nenhum abastecimento encontrado.</Vazio> : (
        <Tabela>
          <thead><tr><th>Data</th><th>Veículo</th><th>Reserva</th><th>Condutor</th><th>Posto</th><th>Litros</th><th>Valor</th><th>R$/L</th><th>Km</th><th>Cupom</th></tr></thead>
          <tbody>
            {lista.map((a) => (
              <tr key={a.id_abastecimento}>
                <td className="whitespace-nowrap">{dataHora(a.data_abastecimento)}</td>
                <td>{a.placa}</td>
                <td><Link className="link" href={`/reservas/${a.reserva_id}`}>{a.numero_reserva}</Link></td>
                <td>{a.condutor_nome}</td>
                <td>{a.nome_posto} · {a.cidade_posto}</td>
                <td className="whitespace-nowrap">{numero(a.litros, 2)} {a.combustivel_abastecido}{a.tanque_cheio && ' · cheio'}</td>
                <td className="whitespace-nowrap">{moeda(a.valor_total)}<span className="block text-xs text-gray-500">{a.forma_pagamento}</span></td>
                <td>{numero(a.preco_litro, 3)}</td>
                <td>{numero(a.km_abastecimento)}</td>
                <td><a className="link" href={urlArquivo(a.cupom_fiscal_arquivo)!} target="_blank" rel="noreferrer">Ver</a></td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
      <Paginacao pagina={pagina} total={tot!.n} params={{ ...f, pagina: undefined, ok: undefined }} />
    </>
  );
}
