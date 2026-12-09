import Link from 'next/link';
import { Campo, Enviar, Formulario, Selecao } from '@/components/form';
import { Aviso, Cartao, Selo, Tabela, Titulo, Vazio } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query } from '@/lib/db';
import { pode } from '@/lib/perfis';
import { salvarMarca } from './acoes';

export const metadata = { title: 'Marcas' };

interface M { id_marca: number; nome_marca: string; status_marca: string; veiculos: number }

// D18 — marcas de veículo. Administrador cadastra; Analista de frota consulta.
export default async function Marcas({ searchParams }: { searchParams: Promise<{ editar?: string; ok?: string }> }) {
  const s = await exigirSessao('marcas');
  const f = await searchParams;
  const podeEditar = pode(s.perfil, 'marcasEditar');
  const marcas = await query<M>(`select m.*, (select count(*)::int from veiculo v where v.marca = m.nome_marca) veiculos
    from marca_veiculo m order by m.status_marca, m.nome_marca`);
  const editando = podeEditar && f.editar ? marcas.find((m) => m.id_marca === Number(f.editar)) : undefined;
  const filtro = (nome: string) => `/veiculos?marca=${encodeURIComponent(nome)}`;

  return (
    <>
      <Titulo titulo="Marcas de veículo"
        descricao="As marcas ativas aparecem no cadastro de veículos e no filtro da lista de veículos." />
      {f.ok && (
        <div className="mb-4">
          <Aviso tipo="sucesso">
            Marca <strong>{f.ok}</strong> salva. Ela já está disponível no cadastro e no filtro de veículos.{' '}
            <Link className="link" href={filtro(f.ok)}>Ver veículos desta marca</Link>
          </Aviso>
        </div>
      )}

      {podeEditar && (
        <Cartao titulo={editando ? `Editar ${editando.nome_marca}` : 'Adicionar marca'} className="mb-4">
          <Formulario key={`${editando?.id_marca ?? 'nova'}-${f.ok ?? ''}`} acao={salvarMarca} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-start">
            {editando && <input type="hidden" name="id_marca" value={editando.id_marca} />}
            <Campo nome="nome_marca" rotulo="Nome da marca" padrao={editando?.nome_marca} maxLength={30} obrigatorio
              ajuda={editando ? 'Renomear atualiza os veículos desta marca.' : 'Ex.: Renault, Hyundai, BYD.'} />
            <Selecao nome="status_marca" rotulo="Status" opcoes={['Ativo', 'Inativo']} padrao={editando?.status_marca ?? 'Ativo'} vazio={false}
              ajuda="Inativa: some das opções, os veículos ficam." />
            <div className="flex flex-col gap-2 sm:mt-6 sm:flex-row">
              <Enviar>{editando ? 'Salvar' : 'Adicionar'}</Enviar>
              {editando && <Link href="/marcas" className="btn-secundario">Cancelar</Link>}
            </div>
          </Formulario>
        </Cartao>
      )}

      {marcas.length === 0 ? <Vazio>Nenhuma marca cadastrada.</Vazio> : (
        <Tabela>
          <thead><tr><th>Marca</th><th>Veículos</th><th>Status</th><th><span className="sr-only">Ações</span></th></tr></thead>
          <tbody>
            {marcas.map((m) => (
              <tr key={m.id_marca}>
                <td className="font-semibold">{m.nome_marca}</td>
                <td>{m.veiculos > 0 ? <Link className="link" href={filtro(m.nome_marca)}>{m.veiculos} veículo(s)</Link> : '—'}</td>
                <td><Selo status={m.status_marca} /></td>
                <td className="whitespace-nowrap">{podeEditar && <Link className="link" href={`?editar=${m.id_marca}`}>Editar</Link>}</td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
    </>
  );
}
