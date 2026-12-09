import { Filtros, FiltroLista, FiltroTexto, Paginacao, Tabela, Titulo, Vazio } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';
import { dataHora } from '@/lib/formato';

export const metadata = { title: 'Auditoria' };

interface L { id_log: number; data_hora: Date; usuario: string | null; tabela_afetada: string; registro_id: number; acao: string; valor_anterior: unknown; valor_novo: unknown }

/** Mostra só os campos que mudaram (UPDATE) ou o registro inteiro (INSERT/DELETE). */
function diferencas(antes: unknown, depois: unknown): [string, unknown, unknown][] {
  const a = (antes ?? {}) as Record<string, unknown>;
  const d = (depois ?? {}) as Record<string, unknown>;
  const chaves = [...new Set([...Object.keys(a), ...Object.keys(d)])];
  return chaves.filter((k) => !antes || !depois || JSON.stringify(a[k]) !== JSON.stringify(d[k])).map((k) => [k, a[k], d[k]]);
}
const fmt = (v: unknown) => (v === undefined ? '' : v === null ? '∅' : typeof v === 'object' ? JSON.stringify(v) : String(v));

// RNF — log de auditoria (somente Administrador)
export default async function Auditoria({ searchParams }: { searchParams: Promise<{ tabela?: string; acao?: string; registro?: string; de?: string; pagina?: string }> }) {
  await exigirSessao('auditoria');
  const f = await searchParams;
  const pagina = Math.max(1, Number(f.pagina) || 1);
  const cond: string[] = []; const p: unknown[] = [];
  if (f.tabela) { p.push(f.tabela); cond.push(`l.tabela_afetada = $${p.length}`); }
  if (f.acao) { p.push(f.acao); cond.push(`l.acao = $${p.length}`); }
  if (f.registro && /^\d+$/.test(f.registro)) { p.push(Number(f.registro)); cond.push(`l.registro_id = $${p.length}`); }
  if (f.de) { p.push(f.de); cond.push(`(l.data_hora at time zone 'America/Sao_Paulo')::date >= $${p.length}`); }
  const base = `from log_auditoria l left join usuario u on u.id_usuario = l.usuario_id ${cond.length ? `where ${cond.join(' and ')}` : ''}`;
  const [tot, tabelas] = await Promise.all([
    queryUm<{ n: number }>(`select count(*)::int n ${base}`, p),
    query<{ tabela_afetada: string }>(`select distinct tabela_afetada from log_auditoria order by 1`),
  ]);
  const lista = await query<L>(`select l.*, u.nome_completo usuario ${base} order by l.id_log desc limit 30 offset ${(pagina - 1) * 30}`, p);

  return (
    <>
      <Titulo titulo="Auditoria" descricao="Toda inclusão, alteração e inativação é registrada pelo banco. Ações automáticas aparecem como AUTO_ e sem usuário." />
      <Filtros>
        <FiltroLista nome="tabela" rotulo="Tabela" valor={f.tabela} opcoes={tabelas.map((t) => t.tabela_afetada)} />
        <FiltroLista nome="acao" rotulo="Ação" valor={f.acao} opcoes={['INSERT', 'UPDATE', 'INATIVACAO', 'AUTO_INSERT', 'AUTO_UPDATE']} />
        <FiltroTexto nome="registro" rotulo="ID do registro" valor={f.registro} />
        <FiltroTexto nome="de" rotulo="A partir de" tipo="date" valor={f.de} />
      </Filtros>
      {lista.length === 0 ? <Vazio>Nenhum registro.</Vazio> : (
        <Tabela>
          <thead><tr><th>Data</th><th>Usuário</th><th>Tabela</th><th>ID</th><th>Ação</th><th>Alterações</th></tr></thead>
          <tbody>
            {lista.map((l) => (
              <tr key={l.id_log}>
                <td className="whitespace-nowrap">{dataHora(l.data_hora)}</td>
                <td>{l.usuario ?? <em>Sistema</em>}</td>
                <td>{l.tabela_afetada}</td>
                <td>{l.registro_id}</td>
                <td>{l.acao}</td>
                <td className="min-w-[16rem]">
                  <details>
                    <summary className="cursor-pointer text-marca">{diferencas(l.valor_anterior, l.valor_novo).length} campo(s)</summary>
                    <ul className="mt-1 space-y-0.5 font-mono text-xs">
                      {diferencas(l.valor_anterior, l.valor_novo).map(([k, a, d]) => (
                        <li key={k} className="break-all"><strong>{k}</strong>: {l.valor_anterior && l.valor_novo ? <>{fmt(a)} → {fmt(d)}</> : fmt(d ?? a)}</li>
                      ))}
                    </ul>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
      <Paginacao pagina={pagina} total={tot!.n} porPagina={30} params={{ ...f, pagina: undefined }} />
    </>
  );
}
