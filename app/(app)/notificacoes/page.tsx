import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { Paginacao, Titulo, Vazio } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';
import { dataHora } from '@/lib/formato';

export const metadata = { title: 'Notificações' };

async function marcarTodas() {
  'use server';
  const s = await exigirSessao('notificacoes');
  await query(`update notificacao set lida = true where usuario_id = $1 and not lida`, [s.id]);
  revalidatePath('/', 'layout');
}

export default async function Notificacoes({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const s = await exigirSessao('notificacoes');
  const pagina = Math.max(1, Number((await searchParams).pagina) || 1);
  const total = (await queryUm<{ n: number }>(`select count(*)::int n from notificacao where usuario_id = $1`, [s.id]))!.n;
  const lista = await query<{ id_notificacao: number; mensagem: string; link_registro: string | null; lida: boolean; data_hora: Date }>(
    `select * from notificacao where usuario_id = $1 order by data_hora desc, id_notificacao desc limit 20 offset $2`, [s.id, (pagina - 1) * 20]);
  return (
    <>
      <Titulo titulo="Notificações" acoes={<form action={marcarTodas}><button className="btn-secundario" type="submit">Marcar todas como lidas</button></form>} />
      {lista.length === 0 ? <Vazio>Sem notificações.</Vazio> : (
        <ul className="cartao divide-y divide-gray-100">
          {lista.map((n) => (
            <li key={n.id_notificacao} className="flex gap-3 px-4 py-3">
              <span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 flex-none rounded-full ${n.lida ? 'bg-gray-300' : 'bg-marca'}`} />
              <div className="min-w-0 text-sm">
                {n.link_registro ? <Link href={n.link_registro} className={`hover:text-marca ${n.lida ? 'text-gray-600' : 'font-semibold'}`}>{n.mensagem}</Link>
                  : <span className={n.lida ? 'text-gray-600' : 'font-semibold'}>{n.mensagem}</span>}
                <p className="text-xs text-gray-500">{dataHora(n.data_hora)}{!n.lida && ' · não lida'}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Paginacao pagina={pagina} total={total} params={{}} />
    </>
  );
}
