import Link from 'next/link';
import { FormCondutor } from '@/components/form-condutor';
import { Aviso, Cartao, Titulo } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query } from '@/lib/db';
import { PERFIS_SOLICITANTES } from '@/lib/perfis';

export const metadata = { title: 'Cadastrar condutor' };

export default async function NovoCondutor() {
  await exigirSessao('condutoresEditar');
  const usuarios = await query<{ id_usuario: number; nome_completo: string; perfil_acesso: string }>(
    `select u.id_usuario, u.nome_completo, u.perfil_acesso from usuario u
      where u.status_usuario = 'Ativo' and u.perfil_acesso = any($1) and not exists (select 1 from condutor c where c.usuario_id = u.id_usuario)
      order by u.nome_completo`, [PERFIS_SOLICITANTES]);
  return (
    <>
      <Titulo titulo="Cadastrar condutor" acoes={<Link href="/condutores" className="btn-secundario">Voltar</Link>} />
      {usuarios.length === 0
        ? <Aviso>Todos os usuários ativos que solicitam reserva já são condutores. Cadastre o usuário primeiro em Usuários.</Aviso>
        : <Cartao><FormCondutor usuarios={usuarios.map((u) => [u.id_usuario, `${u.nome_completo} (${u.perfil_acesso})`])} /></Cartao>}
    </>
  );
}
