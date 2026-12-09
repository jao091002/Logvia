import Image from 'next/image';
import Link from 'next/link';
import { MenuLateral, MenuMovel } from '@/components/navegacao';
import { Icone } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { queryUm } from '@/lib/db';
import { MENU, pode } from '@/lib/perfis';
import { sair } from '../(publico)/acoes';

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const s = await exigirSessao();
  const itens = MENU.filter((m) => pode(s.perfil, m.recurso))
    .filter((m) => m.recurso !== 'meuCadastro' || s.condutorId)
    .map(({ href, rotulo, icone }) => ({ href, rotulo, icone }));
  const n = await queryUm<{ n: number }>(`select count(*)::int as n from notificacao where usuario_id = $1 and not lida`, [s.id]);
  const naoLidas = n?.n ?? 0;

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Menu lateral (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-y-auto bg-marca-escuro lg:flex">
        <Link href="/" className="m-3 rounded-xl bg-white p-2">
          <Image src="/logo-logvia.png" alt="Logvia — início" width={512} height={341} className="mx-auto h-auto w-40" priority />
        </Link>
        <MenuLateral itens={itens} />
      </aside>

      {/* Cabeçalho */}
      <header className="sticky top-0 z-20 flex h-16 items-center gap-2 bg-marca-escuro px-3 text-white shadow lg:bg-white lg:px-6 lg:text-gray-900">
        <MenuMovel itens={itens} />
        <Link href="/" className="rounded-lg bg-white px-2 py-1 lg:hidden">
          <Image src="/logo-logvia.png" alt="Logvia — início" width={512} height={341} className="h-9 w-auto" />
        </Link>
        <div className="ml-auto flex items-center gap-1 sm:gap-3">
          <Link href="/notificacoes" className="relative inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-white/10 lg:hover:bg-gray-100"
            aria-label={`Notificações${naoLidas ? `: ${naoLidas} não lidas` : ''}`}>
            <Icone nome="bell" className="h-6 w-6" />
            {naoLidas > 0 && (
              <span className="absolute right-1 top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-xs font-bold text-white">{naoLidas > 99 ? '99+' : naoLidas}</span>
            )}
          </Link>
          <div className="hidden text-right text-sm leading-tight sm:block">
            <p className="font-semibold">{s.nome}</p>
            <p className="text-xs opacity-80">{s.perfil}</p>
          </div>
          <form action={sair}>
            <button type="submit" className="inline-flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-white/10 lg:hover:bg-gray-100" aria-label="Sair">
              <Icone nome="logout" /> <span className="hidden sm:inline">Sair</span>
            </button>
          </form>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
