import { Campo, Enviar, Formulario } from '@/components/form';
import { redefinirSenha } from '../../acoes';

export const metadata = { title: 'Nova senha' };

export default async function RedefinirSenha({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <>
      <h1 className="mb-4 text-xl font-bold text-marca-escuro">Criar nova senha</h1>
      <Formulario acao={redefinirSenha}>
        <input type="hidden" name="token" value={token} />
        <Campo nome="senha" rotulo="Nova senha" tipo="password" autoComplete="new-password" ajuda="Mínimo de 8 caracteres, com letras e números." obrigatorio />
        <Campo nome="confirmacao" rotulo="Confirme a nova senha" tipo="password" autoComplete="new-password" obrigatorio />
        <Enviar className="w-full sm:w-full">Salvar senha</Enviar>
      </Formulario>
    </>
  );
}
