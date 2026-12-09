import { salvarVeiculo } from '@/app/(app)/veiculos/acoes';
import { CATEGORIAS, FILIAIS } from '@/lib/reservas';
import { Campo, Enviar, Formulario, Grade, Selecao } from './form';

export type VeiculoForm = Partial<Record<
  'id_veiculo' | 'placa' | 'renavam' | 'marca' | 'modelo' | 'ano_modelo' | 'cor' | 'categoria_veiculo' | 'tipo_combustivel' |
  'capacidade_tanque' | 'capacidade_passageiros' | 'km_atual' | 'filial_base' | 'vencimento_licenciamento' | 'vencimento_seguro' |
  'km_proxima_revisao' | 'status_veiculo', string | number>>;

/** T04 — formulário de veículo */
export function FormVeiculo({ v = {}, marcas }: { v?: VeiculoForm; marcas: string[] }) {
  const statusEditavel = v.status_veiculo === 'Reservado' || v.status_veiculo === 'Em uso' ? 'Disponível' : v.status_veiculo;
  return (
    <Formulario acao={salvarVeiculo}>
      {v.id_veiculo && <input type="hidden" name="id_veiculo" value={v.id_veiculo} />}
      <Grade colunas={3}>
        <Campo nome="placa" rotulo="Placa" padrao={v.placa} maxLength={7} autoCapitalize="characters" obrigatorio ajuda="Mercosul AAA9A99 ou antiga AAA9999." />
        <Campo nome="renavam" rotulo="RENAVAM" padrao={v.renavam} inputMode="numeric" maxLength={11} obrigatorio ajuda="11 dígitos." />
        <Selecao nome="marca" rotulo="Marca" opcoes={marcas} padrao={v.marca} obrigatorio
          ajuda="Não está na lista? O Administrador cadastra em Marcas." />
        <Campo nome="modelo" rotulo="Modelo" padrao={v.modelo} maxLength={40} obrigatorio />
        <Campo nome="ano_modelo" rotulo="Ano/modelo" tipo="number" inputMode="numeric" padrao={v.ano_modelo} obrigatorio />
        <Campo nome="cor" rotulo="Cor" padrao={v.cor} maxLength={20} obrigatorio />
        <Selecao nome="categoria_veiculo" rotulo="Categoria" opcoes={[...CATEGORIAS]} padrao={v.categoria_veiculo} obrigatorio />
        <Selecao nome="tipo_combustivel" rotulo="Combustível" opcoes={['Flex', 'Gasolina', 'Etanol', 'Diesel']} padrao={v.tipo_combustivel} obrigatorio />
        <Selecao nome="filial_base" rotulo="Filial base" opcoes={[...FILIAIS]} padrao={v.filial_base} obrigatorio />
        <Campo nome="capacidade_tanque" rotulo="Capacidade do tanque (L)" tipo="number" inputMode="numeric" padrao={v.capacidade_tanque} obrigatorio />
        <Campo nome="capacidade_passageiros" rotulo="Passageiros (com o condutor)" tipo="number" inputMode="numeric" min={2} max={9} padrao={v.capacidade_passageiros} obrigatorio />
        <Campo nome="km_atual" rotulo="Km atual" tipo="number" inputMode="numeric" padrao={v.km_atual} obrigatorio ajuda="Atualizado automaticamente a cada check-in." />
        <Campo nome="km_proxima_revisao" rotulo="Km da próxima revisão" tipo="number" inputMode="numeric" padrao={v.km_proxima_revisao} obrigatorio />
        <Campo nome="vencimento_licenciamento" rotulo="Vencimento do licenciamento" tipo="date" padrao={v.vencimento_licenciamento} obrigatorio />
        <Campo nome="vencimento_seguro" rotulo="Vencimento do seguro" tipo="date" padrao={v.vencimento_seguro} obrigatorio />
        <Selecao nome="status_veiculo" rotulo="Status" opcoes={['Disponível', 'Em manutenção', 'Inativo']} padrao={statusEditavel ?? 'Disponível'} vazio={false}
          ajuda="Reservado e Em uso são definidos automaticamente pelas reservas." />
      </Grade>
      <Enviar>Salvar veículo</Enviar>
    </Formulario>
  );
}
