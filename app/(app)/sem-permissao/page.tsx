import Link from 'next/link';
import { Aviso, Titulo } from '@/components/ui';

export const metadata = { title: 'Acesso negado' };

export default function SemPermissao() {
  return (
    <>
      <Titulo titulo="Acesso negado (403)" />
      <Aviso tipo="erro">Seu perfil não tem permissão para acessar esta tela. A verificação é feita no servidor (RF04).</Aviso>
      <p className="mt-4"><Link href="/" className="link">Voltar ao início</Link></p>
    </>
  );
}
