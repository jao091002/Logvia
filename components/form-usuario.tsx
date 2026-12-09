import { salvarUsuario } from '@/app/(app)/usuarios/acoes';
import { PERFIS } from '@/lib/perfis';
import { Campo, Enviar, Formulario, Grade, Selecao } from './form';

export interface UsuarioForm {
  id_usuario?: number; nome_completo?: string; matricula?: string; email?: string; telefone_ramal?: string | null;
  setor_id?: number; cargo?: string; perfil_acesso?: string; status_usuario?: string;
}

/** T03 — formulário de usuário */
export function FormUsuario({ u = {}, setores }: { u?: UsuarioForm; setores: [number, string][] }) {
  return (
    <Formulario acao={salvarUsuario}>
      {u.id_usuario && <input type="hidden" name="id_usuario" value={u.id_usuario} />}
      <Grade colunas={3}>
        <Campo nome="nome_completo" rotulo="Nome completo" padrao={u.nome_completo} maxLength={100} obrigatorio />
        <Campo nome="matricula" rotulo="Matrícula" padrao={u.matricula} inputMode="numeric" maxLength={10} obrigatorio />
        <Campo nome="email" rotulo="E-mail corporativo" tipo="email" padrao={u.email} maxLength={120} obrigatorio />
        <Campo nome="telefone_ramal" rotulo="Telefone ou ramal" padrao={u.telefone_ramal} maxLength={15} ajuda="(99) 99999-9999 ou 4 dígitos." />
        <Selecao nome="setor_id" rotulo="Setor" opcoes={setores} padrao={u.setor_id} obrigatorio />
        <Campo nome="cargo" rotulo="Cargo" padrao={u.cargo} maxLength={60} obrigatorio />
        <Selecao nome="perfil_acesso" rotulo="Perfil de acesso" opcoes={[...PERFIS]} padrao={u.perfil_acesso} obrigatorio />
        <Selecao nome="status_usuario" rotulo="Status" opcoes={['Ativo', 'Inativo']} padrao={u.status_usuario ?? 'Ativo'} vazio={false} />
      </Grade>
      {!u.id_usuario && <p className="text-sm text-gray-600">Uma senha provisória será gerada e exibida após salvar. Quem solicita reserva também precisa do cadastro de condutor (Analista de frota).</p>}
      <Enviar>Salvar usuário</Enviar>
    </Formulario>
  );
}
