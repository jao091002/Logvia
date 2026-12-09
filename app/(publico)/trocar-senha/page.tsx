import { Campo, Enviar, Formulario } from '@/components/form';
import { Aviso } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { sair, trocarSenha } from '../acoes';

export const metadata = { title: 'Trocar senha' };

export default async function TrocarSenha() {
  const s = await exigirSessao(undefined, { permitirTrocaPendente: true });
  return (
    <>
      <h1 className="mb-2 text-xl font-bold text-marca-escuro">Trocar senha</h1>
      {s.deveTrocarSenha && <div className="mb-4"><Aviso tipo="alerta">Primeiro acesso: troque a senha provisória para continuar.</Aviso></div>}
      <Formulario acao={trocarSenha}>
        <Campo nome="atual" rotulo="Senha atual" tipo="password" autoComplete="current-password" obrigatorio />
        <Campo nome="senha" rotulo="Nova senha" tipo="password" autoComplete="new-password" ajuda="Mínimo de 8 caracteres, com letras e números." obrigatorio />
        <Campo nome="confirmacao" rotulo="Confirme a nova senha" tipo="password" autoComplete="new-password" obrigatorio />
        <Enviar className="w-full sm:w-full">Salvar nova senha</Enviar>
      </Formulario>
      <form action={sair} className="mt-4 text-center">
        <button className="link text-sm" type="submit">Sair</button>
      </form>
    </>
  );
}
