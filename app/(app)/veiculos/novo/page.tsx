import Link from 'next/link';
import { FormVeiculo } from '@/components/form-veiculo';
import { Cartao, Titulo } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { marcasParaFormulario } from '@/lib/marcas';

export const metadata = { title: 'Cadastrar veículo' };

export default async function NovoVeiculo() {
  await exigirSessao('veiculosEditar');
  const marcas = await marcasParaFormulario();
  return (
    <>
      <Titulo titulo="Cadastrar veículo" acoes={<Link href="/veiculos" className="btn-secundario">Voltar</Link>} />
      <Cartao><FormVeiculo marcas={marcas} /></Cartao>
    </>
  );
}
