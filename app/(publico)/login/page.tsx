import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Campo, Enviar, Formulario } from '@/components/form';
import { Aviso } from '@/components/ui';
import { obterSessao } from '@/lib/auth';
import { entrar } from '../acoes';

export const metadata = { title: 'Entrar' };

export default async function Login({ searchParams }: { searchParams: Promise<{ senha?: string }> }) {
  if (await obterSessao()) redirect('/');
  const { senha } = await searchParams;
  return (
    <>
      <h1 className="mb-4 text-xl font-bold text-marca-escuro">Entrar</h1>
      {senha === 'redefinida' && <div className="mb-4"><Aviso tipo="sucesso">Senha redefinida. Entre com a nova senha.</Aviso></div>}
      <Formulario acao={entrar}>
        <Campo nome="email" rotulo="E-mail corporativo" tipo="email" autoComplete="username" inputMode="email" obrigatorio />
        <Campo nome="senha" rotulo="Senha" tipo="password" autoComplete="current-password" obrigatorio />
        <Enviar className="w-full sm:w-full">Entrar</Enviar>
      </Formulario>
      <p className="mt-4 text-center text-sm">
        <Link href="/esqueci-senha" className="link">Esqueci minha senha</Link>
      </p>
    </>
  );
}
