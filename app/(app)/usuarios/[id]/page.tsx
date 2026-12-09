import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Enviar, Formulario } from '@/components/form';
import { FormUsuario, type UsuarioForm } from '@/components/form-usuario';
import { Cartao, Titulo } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';
import { redefinirSenhaUsuario } from '../acoes';

export const metadata = { title: 'Usuário' };

export default async function EditarUsuario({ params }: { params: Promise<{ id: string }> }) {
  await exigirSessao('usuariosEditar');
  const idUsuario = Number((await params).id);
  const u = await queryUm<UsuarioForm & { id_usuario: number; nome_completo: string; setor_id: number }>(
    `select id_usuario, nome_completo, matricula, email, telefone_ramal, setor_id, cargo, perfil_acesso, status_usuario from usuario where id_usuario = $1`, [idUsuario]);
  if (!u) notFound();
  const setores = await query<{ id_setor: number; sigla_setor: string; nome_setor: string }>(
    `select * from setor where status_setor = 'Ativo' or id_setor = $1 order by nome_setor`, [u.setor_id]);

  return (
    <>
      <Titulo titulo={u.nome_completo} descricao="Inativar só é permitido depois de transferir as pendências do usuário."
        acoes={<Link href="/usuarios" className="btn-secundario">Voltar</Link>} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Cartao titulo="Dados" className="lg:col-span-2">
          <FormUsuario u={u} setores={setores.map((x) => [x.id_setor, `${x.sigla_setor} — ${x.nome_setor}`])} />
        </Cartao>
        <Cartao titulo="Senha">
          <p className="mb-3 text-sm">Gera uma senha provisória e desbloqueia o acesso. O usuário deverá trocá-la no próximo login.</p>
          <Formulario acao={redefinirSenhaUsuario}>
            <input type="hidden" name="id_usuario" value={u.id_usuario} />
            <Enviar variante="secundario">Gerar senha provisória</Enviar>
          </Formulario>
        </Cartao>
      </div>
    </>
  );
}
