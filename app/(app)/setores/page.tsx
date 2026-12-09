import Link from 'next/link';
import { Campo, Enviar, Formulario, Grade, Selecao } from '@/components/form';
import { Aviso, Cartao, Selo, Tabela, Titulo, Vazio } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query } from '@/lib/db';
import { pode } from '@/lib/perfis';
import { salvarSetor } from './acoes';

export const metadata = { title: 'Setores' };

interface S { id_setor: number; nome_setor: string; sigla_setor: string; centro_custo: string; status_setor: string; gestor_id: number | null; gestor: string | null; usuarios: number }

// T02 — setores. Administrador cadastra e edita; os demais perfis com acesso só consultam.
export default async function Setores({ searchParams }: { searchParams: Promise<{ editar?: string; novo?: string; ok?: string }> }) {
  const s = await exigirSessao('setores');
  const f = await searchParams;
  const podeEditar = pode(s.perfil, 'setoresEditar');
  const setores = await query<S>(`select st.*, g.nome_completo gestor,
      (select count(*)::int from usuario u where u.setor_id = st.id_setor and u.status_usuario = 'Ativo') usuarios
    from setor st left join usuario g on g.id_usuario = st.gestor_id order by st.status_setor, st.nome_setor`);
  const editando = podeEditar && f.editar ? setores.find((x) => x.id_setor === Number(f.editar)) : undefined;
  const mostrarForm = podeEditar && (f.novo || editando);
  const gestores = mostrarForm ? await query<{ id_usuario: number; nome_completo: string; perfil_acesso: string }>(
    `select id_usuario, nome_completo, perfil_acesso from usuario where status_usuario = 'Ativo' and perfil_acesso in ('Gestor', 'Gerente administrativo') order by nome_completo`) : [];

  return (
    <>
      <Titulo titulo="Setores" acoes={podeEditar && !mostrarForm && <Link href="?novo=1" className="btn-primario">Cadastrar setor</Link>} />
      {f.ok && <div className="mb-4"><Aviso tipo="sucesso">Setor salvo.</Aviso></div>}
      {mostrarForm && (
        <Cartao titulo={editando ? `Editar ${editando.sigla_setor}` : 'Novo setor'} className="mb-4">
          <Formulario acao={salvarSetor}>
            {editando && <input type="hidden" name="id_setor" value={editando.id_setor} />}
            <Grade colunas={3}>
              <Campo nome="nome_setor" rotulo="Nome" padrao={editando?.nome_setor} maxLength={60} obrigatorio />
              <Campo nome="sigla_setor" rotulo="Sigla" padrao={editando?.sigla_setor} maxLength={6} obrigatorio ajuda="2 a 6 letras maiúsculas ou números." />
              <Campo nome="centro_custo" rotulo="Centro de custo" padrao={editando?.centro_custo} maxLength={7} placeholder="1001.01" obrigatorio />
              <Selecao nome="gestor_id" rotulo="Gestor" opcoes={gestores.map((g) => [g.id_usuario, `${g.nome_completo} (${g.perfil_acesso})`])} padrao={editando?.gestor_id}
                vazio="Sem gestor" ajuda="Sem gestor, os usuários do setor não conseguem solicitar reservas." />
              <Selecao nome="status_setor" rotulo="Status" opcoes={['Ativo', 'Inativo']} padrao={editando?.status_setor ?? 'Ativo'} vazio={false} />
            </Grade>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Enviar>Salvar setor</Enviar>
              <Link href="/setores" className="btn-secundario">Cancelar</Link>
            </div>
          </Formulario>
        </Cartao>
      )}
      {setores.length === 0 ? <Vazio>Nenhum setor cadastrado.</Vazio> : (
        <Tabela>
          <thead><tr><th>Sigla</th><th>Nome</th><th>Centro de custo</th><th>Gestor</th><th>Usuários ativos</th><th>Status</th>{podeEditar && <th><span className="sr-only">Ações</span></th>}</tr></thead>
          <tbody>
            {setores.map((x) => (
              <tr key={x.id_setor}>
                <td className="font-semibold">{x.sigla_setor}</td>
                <td>{x.nome_setor}</td>
                <td>{x.centro_custo}</td>
                <td>{x.gestor ?? <span className="font-semibold text-red-700">Sem gestor</span>}</td>
                <td>{x.usuarios}</td>
                <td><Selo status={x.status_setor} /></td>
                {podeEditar && <td><Link className="link" href={`?editar=${x.id_setor}`}>Editar</Link></td>}
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
    </>
  );
}
