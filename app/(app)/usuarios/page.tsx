import Link from 'next/link';
import { Filtros, FiltroLista, FiltroTexto, Paginacao, Selo, Tabela, Titulo, Vazio } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';
import { pode, PERFIS } from '@/lib/perfis';
import { Aviso } from '@/components/ui';

export const metadata = { title: 'Usuários' };

interface U { id_usuario: number; nome_completo: string; matricula: string; email: string; sigla_setor: string; cargo: string; perfil_acesso: string; status_usuario: string; condutor: boolean }

// T03 — usuários (Administrador edita; Analista de frota consulta)
export default async function Usuarios({ searchParams }: { searchParams: Promise<{ busca?: string; perfil?: string; status?: string; pagina?: string; ok?: string }> }) {
  const s = await exigirSessao('usuarios');
  const f = await searchParams;
  const pagina = Math.max(1, Number(f.pagina) || 1);
  const cond: string[] = []; const p: unknown[] = [];
  if (f.busca) { p.push(`%${f.busca}%`); cond.push(`(u.nome_completo ilike $${p.length} or u.email ilike $${p.length} or u.matricula ilike $${p.length})`); }
  if (f.perfil) { p.push(f.perfil); cond.push(`u.perfil_acesso = $${p.length}`); }
  if (f.status) { p.push(f.status); cond.push(`u.status_usuario = $${p.length}`); }
  const base = `from usuario u join setor st on st.id_setor = u.setor_id ${cond.length ? `where ${cond.join(' and ')}` : ''}`;
  const total = (await queryUm<{ n: number }>(`select count(*)::int n ${base}`, p))!.n;
  const lista = await query<U>(`select u.id_usuario, u.nome_completo, u.matricula, u.email, st.sigla_setor, u.cargo, u.perfil_acesso, u.status_usuario,
      exists (select 1 from condutor c where c.usuario_id = u.id_usuario) condutor
    ${base} order by u.status_usuario, u.nome_completo limit 20 offset ${(pagina - 1) * 20}`, p);
  const podeEditar = pode(s.perfil, 'usuariosEditar');

  return (
    <>
      <Titulo titulo="Usuários" acoes={podeEditar && <Link href="/usuarios/novo" className="btn-primario">Cadastrar usuário</Link>} />
      {f.ok && <div className="mb-4"><Aviso tipo="sucesso">Usuário salvo.</Aviso></div>}
      <Filtros>
        <FiltroTexto nome="busca" rotulo="Busca" valor={f.busca} placeholder="Nome, e-mail ou matrícula" />
        <FiltroLista nome="perfil" rotulo="Perfil" valor={f.perfil} opcoes={[...PERFIS]} />
        <FiltroLista nome="status" rotulo="Status" valor={f.status} opcoes={['Ativo', 'Inativo']} />
      </Filtros>
      {lista.length === 0 ? <Vazio>Nenhum usuário encontrado.</Vazio> : (
        <Tabela>
          <thead><tr><th>Nome</th><th>Matrícula</th><th>E-mail</th><th>Setor</th><th>Perfil</th><th>Condutor</th><th>Status</th></tr></thead>
          <tbody>
            {lista.map((u) => (
              <tr key={u.id_usuario}>
                <td>{podeEditar ? <Link className="link" href={`/usuarios/${u.id_usuario}`}>{u.nome_completo}</Link> : u.nome_completo}<span className="block text-xs text-gray-500">{u.cargo}</span></td>
                <td>{u.matricula}</td>
                <td className="break-all">{u.email}</td>
                <td>{u.sigla_setor}</td>
                <td>{u.perfil_acesso}</td>
                <td>{u.condutor ? 'Sim' : '—'}</td>
                <td><Selo status={u.status_usuario} /></td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
      <Paginacao pagina={pagina} total={total} params={{ ...f, pagina: undefined, ok: undefined }} />
    </>
  );
}
