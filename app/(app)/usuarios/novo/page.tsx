import Link from 'next/link';
import { FormUsuario } from '@/components/form-usuario';
import { Cartao, Titulo } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query } from '@/lib/db';

export const metadata = { title: 'Cadastrar usuário' };

export default async function NovoUsuario() {
  await exigirSessao('usuariosEditar');
  const setores = await query<{ id_setor: number; sigla_setor: string; nome_setor: string }>(`select * from setor where status_setor = 'Ativo' order by nome_setor`);
  return (
    <>
      <Titulo titulo="Cadastrar usuário" acoes={<Link href="/usuarios" className="btn-secundario">Voltar</Link>} />
      <Cartao><FormUsuario setores={setores.map((x) => [x.id_setor, `${x.sigla_setor} — ${x.nome_setor}`])} /></Cartao>
    </>
  );
}
