import Link from 'next/link';
import { Campo, Enviar, Formulario } from '@/components/form';
import { solicitarRecuperacao } from '../acoes';

export const metadata = { title: 'Recuperar senha' };

export default function EsqueciSenha() {
  return (
    <>
      <h1 className="mb-2 text-xl font-bold text-marca-escuro">Recuperar senha</h1>
      <p className="mb-4 text-sm text-gray-600">Informe seu e-mail corporativo. Você vai receber um link válido por 1 hora.</p>
      <Formulario acao={solicitarRecuperacao}>
        <Campo nome="email" rotulo="E-mail corporativo" tipo="email" inputMode="email" obrigatorio />
        <Enviar className="w-full sm:w-full">Enviar link</Enviar>
      </Formulario>
      <p className="mt-4 text-center text-sm"><Link href="/login" className="link">Voltar ao login</Link></p>
    </>
  );
}
