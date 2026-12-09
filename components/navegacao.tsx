'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Icone } from './ui';

export interface ItemNav { href: string; rotulo: string; icone: string }

function ativo(caminho: string, href: string) {
  if (href === '/') return caminho === '/';
  if (href === '/reservas') return caminho === '/reservas' || (/^\/reservas\/\d+/.test(caminho));
  return caminho === href || caminho.startsWith(`${href}/`);
}

function Lista({ itens, aoClicar }: { itens: ItemNav[]; aoClicar?: () => void }) {
  const caminho = usePathname();
  return (
    <ul className="space-y-1">
      {itens.map((i) => {
        const a = ativo(caminho, i.href);
        return (
          <li key={i.href}>
            <Link
              href={i.href}
              onClick={aoClicar}
              aria-current={a ? 'page' : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                a ? 'bg-white text-marca-escuro' : 'text-blue-100 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icone nome={i.icone} />
              {i.rotulo}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Menu lateral fixo no desktop. */
export function MenuLateral({ itens }: { itens: ItemNav[] }) {
  return (
    <nav aria-label="Menu principal" className="px-3 py-4">
      <Lista itens={itens} />
    </nav>
  );
}

/** Menu em gaveta no celular. */
export function MenuMovel({ itens }: { itens: ItemNav[] }) {
  // Os links fecham a gaveta ao clicar (aoClicar), então não é preciso observar a rota.
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button
        type="button"
        className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-white hover:bg-white/10 lg:hidden"
        aria-expanded={aberto}
        aria-controls="menu-movel"
        aria-label={aberto ? 'Fechar menu' : 'Abrir menu'}
        onClick={() => setAberto((v) => !v)}
      >
        <Icone nome="menu" className="h-6 w-6" />
      </button>
      {aberto && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Fechar menu" className="absolute inset-0 bg-black/40" onClick={() => setAberto(false)} />
          <nav id="menu-movel" aria-label="Menu principal" className="absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto bg-marca-escuro px-3 py-4 shadow-xl">
            <Lista itens={itens} aoClicar={() => setAberto(false)} />
          </nav>
        </div>
      )}
    </>
  );
}
