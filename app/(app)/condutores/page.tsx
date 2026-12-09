import Link from 'next/link';
import { SituacaoCondutor } from '@/components/situacao-condutor';
import { Filtros, FiltroLista, FiltroTexto, Paginacao, Tabela, Titulo, Vazio } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';
import { data, mascararCnh } from '@/lib/formato';
import { pode } from '@/lib/perfis';

export const metadata = { title: 'Condutores' };

interface C {
  id_condutor: number; nome_completo: string; sigla_setor: string; numero_cnh: string; categoria_cnh: string; validade_cnh: string;
  termo_assinado: boolean; autorizado: boolean; bloqueado_ate: string | null; status_usuario: string;
}

// T05 — lista de condutores (número da CNH mascarado — RNF05)
export default async function Condutores({ searchParams }: { searchParams: Promise<{ busca?: string; situacao?: string; pagina?: string }> }) {
  const s = await exigirSessao('condutores');
  const f = await searchParams;
  const pagina = Math.max(1, Number(f.pagina) || 1);
  const cond: string[] = []; const p: unknown[] = [];
  if (f.busca) { p.push(`%${f.busca}%`); cond.push(`u.nome_completo ilike $${p.length}`); }
  if (f.situacao === 'Autorizado') cond.push('c.autorizado');
  if (f.situacao === 'Não autorizado') cond.push('not c.autorizado');
  if (f.situacao === 'CNH vence em 30 dias') cond.push('c.validade_cnh between fn_hoje() and fn_hoje() + 30');
  const where = cond.length ? `where ${cond.join(' and ')}` : '';
  const base = `from condutor c join usuario u on u.id_usuario = c.usuario_id join setor st on st.id_setor = u.setor_id ${where}`;
  const total = (await queryUm<{ n: number }>(`select count(*)::int n ${base}`, p))!.n;
  const lista = await query<C>(`select c.*, u.nome_completo, u.status_usuario, st.sigla_setor ${base} order by u.nome_completo limit 20 offset ${(pagina - 1) * 20}`, p);

  return (
    <>
      <Titulo titulo="Condutores" descricao="Quem solicita reserva precisa estar cadastrado e autorizado (RN01)."
        acoes={pode(s.perfil, 'condutoresEditar') && <Link href="/condutores/novo" className="btn-primario">Cadastrar condutor</Link>} />
      <Filtros>
        <FiltroTexto nome="busca" rotulo="Nome" valor={f.busca} />
        <FiltroLista nome="situacao" rotulo="Situação" valor={f.situacao} opcoes={['Autorizado', 'Não autorizado', 'CNH vence em 30 dias']} />
      </Filtros>
      {lista.length === 0 ? <Vazio>Nenhum condutor encontrado.</Vazio> : (
        <Tabela>
          <thead><tr><th>Nome</th><th>Setor</th><th>CNH</th><th>Validade</th><th>Situação</th></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id_condutor}>
                <td><Link className="link" href={`/condutores/${c.id_condutor}`}>{c.nome_completo}</Link></td>
                <td>{c.sigla_setor}</td>
                <td className="whitespace-nowrap">{mascararCnh(c.numero_cnh)} · {c.categoria_cnh}</td>
                <td>{data(c.validade_cnh)}</td>
                <td><SituacaoCondutor c={c} /></td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
      <Paginacao pagina={pagina} total={total} params={{ ...f, pagina: undefined }} />
    </>
  );
}
