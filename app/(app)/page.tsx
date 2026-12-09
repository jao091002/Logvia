import Link from 'next/link';
import { Cartao, Titulo, Vazio } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query } from '@/lib/db';
import { dataHora } from '@/lib/formato';
import { executarRotinas } from '@/lib/rotinas';

export const metadata = { title: 'Início' };

// RF06 — Minhas pendências
export default async function Inicio() {
  const s = await exigirSessao('inicio');
  await executarRotinas();
  const pend = await query<{ tipo: string; descricao: string; link: string; data_ref: Date | null }>(
    `select tipo, descricao, link, data_ref from vw_minhas_pendencias where usuario_id = $1 order by data_ref nulls last limit 50`, [s.id]);
  const notif = await query<{ id_notificacao: number; mensagem: string; link_registro: string | null; lida: boolean; data_hora: Date }>(
    `select id_notificacao, mensagem, link_registro, lida, data_hora from notificacao where usuario_id = $1 order by data_hora desc limit 5`, [s.id]);
  const grupos = Object.entries(Object.groupBy(pend, (p) => p.tipo));

  return (
    <>
      <Titulo titulo={`Olá, ${s.nome.split(' ')[0]}`} descricao={`Perfil: ${s.perfil}`} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <h2 className="text-lg font-semibold text-gray-900">Minhas pendências</h2>
          {grupos.length === 0 && <Vazio>Nada aguardando sua ação agora.</Vazio>}
          {grupos.map(([tipo, itens]) => (
            <Cartao key={tipo} titulo={`${tipo} (${itens!.length})`}>
              <ul className="divide-y divide-gray-100">
                {itens!.map((p) => (
                  <li key={p.link + p.descricao}>
                    <Link href={p.link} className="flex min-h-11 flex-col justify-center gap-0.5 py-2 hover:text-marca sm:flex-row sm:items-center sm:justify-between">
                      <span className="font-medium">{p.descricao}</span>
                      <span className="text-xs text-gray-500">{dataHora(p.data_ref)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Cartao>
          ))}
        </div>
        <Cartao titulo="Notificações recentes" acoes={<Link href="/notificacoes" className="link text-sm">Ver todas</Link>}>
          {notif.length === 0 ? <p className="text-sm text-gray-500">Sem notificações.</p> : (
            <ul className="space-y-3">
              {notif.map((n) => (
                <li key={n.id_notificacao} className={`text-sm ${n.lida ? 'text-gray-500' : 'font-medium text-gray-900'}`}>
                  {n.link_registro ? <Link className="hover:text-marca" href={n.link_registro}>{n.mensagem}</Link> : n.mensagem}
                  <span className="block text-xs font-normal text-gray-500">{dataHora(n.data_hora)}</span>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </div>
    </>
  );
}
