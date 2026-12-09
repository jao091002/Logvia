import { DadosCondutor, SQL_CONDUTOR, SQL_NAO_COMPARECEU, type CondutorDetalhe, type Falta } from '@/components/dados-condutor';
import { Aviso, Titulo } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';

export const metadata = { title: 'Meu cadastro' };

// T05 — o próprio condutor vê seus dados (L próprio). Alterações são feitas pelo Analista de frota.
export default async function MeuCadastro() {
  const s = await exigirSessao('meuCadastro');
  const c = await queryUm<CondutorDetalhe>(`${SQL_CONDUTOR} where c.usuario_id = $1`, [s.id]);
  const faltas = c ? await query<Falta>(SQL_NAO_COMPARECEU, [c.id_condutor]) : [];
  return (
    <>
      <Titulo titulo="Meu cadastro de condutor" descricao="Para alterar CNH, termo ou bloqueio, procure o Analista de frota." />
      {!c
        ? <Aviso tipo="alerta">Você ainda não está cadastrado como condutor. Procure o Analista de frota para enviar sua CNH e assinar o termo de responsabilidade.</Aviso>
        : <DadosCondutor c={c} cnhCompleta faltas={faltas} />}
    </>
  );
}
