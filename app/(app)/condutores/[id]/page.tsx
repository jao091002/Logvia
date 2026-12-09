import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DadosCondutor, SQL_CONDUTOR, SQL_NAO_COMPARECEU, type CondutorDetalhe, type Falta } from '@/components/dados-condutor';
import { FormCondutor } from '@/components/form-condutor';
import { Aviso, Cartao, Titulo } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';
import { pode } from '@/lib/perfis';

export const metadata = { title: 'Condutor' };

export default async function DetalheCondutor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; editar?: string }> }) {
  const s = await exigirSessao('condutores');
  const idCondutor = Number((await params).id);
  const { ok, editar } = await searchParams;
  const c = await queryUm<CondutorDetalhe>(`${SQL_CONDUTOR} where c.id_condutor = $1`, [idCondutor]);
  if (!c) notFound();
  const podeEditar = pode(s.perfil, 'condutoresEditar');
  const faltas = await query<Falta>(SQL_NAO_COMPARECEU, [idCondutor]);

  return (
    <>
      <Titulo titulo={c.nome_completo} descricao="Condutor"
        acoes={<>
          {podeEditar && !editar && <Link href="?editar=1" className="btn-primario">Editar</Link>}
          <Link href="/condutores" className="btn-secundario">Voltar</Link>
        </>} />
      {ok && <div className="mb-4"><Aviso tipo="sucesso">Condutor salvo.</Aviso></div>}
      {podeEditar && editar
        ? <Cartao titulo="Editar condutor"><FormCondutor c={c} /></Cartao>
        : <DadosCondutor c={c} cnhCompleta={podeEditar} faltas={faltas} />}
    </>
  );
}
