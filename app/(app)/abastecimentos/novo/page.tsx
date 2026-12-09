import Link from 'next/link';
import { ArquivoCampo, Caixa, Campo, Enviar, Formulario, Grade, Selecao } from '@/components/form';
import { Aviso, Cartao, Titulo } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query } from '@/lib/db';
import { dataHora, numero } from '@/lib/formato';
import { registrarAbastecimento } from '../acoes';

export const metadata = { title: 'Registrar abastecimento' };

// T10 — só reservas do próprio condutor que já tiveram check-out (últimos 30 dias).
export default async function NovoAbastecimento() {
  const s = await exigirSessao('abastecimentos');
  const reservas = await query<{ id_reserva: number; numero_reserva: string; placa: string; tipo_combustivel: string; capacidade_tanque: number; data_hora: Date; km: number }>(
    `select r.id_reserva, r.numero_reserva, v.placa, v.tipo_combustivel, v.capacidade_tanque, ck.data_hora, ck.km
       from reserva r join condutor c on c.id_condutor = r.condutor_id join veiculo v on v.id_veiculo = r.veiculo_id
       join checklist_veiculo ck on ck.reserva_id = r.id_reserva and ck.tipo = 'Saída'
      where c.usuario_id = $1 and ck.data_hora >= now() - interval '30 days'
      order by ck.data_hora desc`, [s.id]);

  return (
    <>
      <Titulo titulo="Registrar abastecimento" acoes={<Link href="/abastecimentos" className="btn-secundario">Voltar</Link>} />
      {reservas.length === 0 ? <Aviso>Você não tem reservas com check-out nos últimos 30 dias.</Aviso> : (
        <Cartao>
          <Formulario acao={registrarAbastecimento}>
            <Selecao nome="reserva_id" rotulo="Reserva" obrigatorio padrao={reservas[0].id_reserva}
              opcoes={reservas.map((r) => [r.id_reserva, `${r.numero_reserva} · ${r.placa} (${r.tipo_combustivel}, ${r.capacidade_tanque} L) · saída ${dataHora(r.data_hora)} · ${numero(r.km)} km`])} />
            <Grade colunas={3}>
              <Campo nome="data_abastecimento" rotulo="Data e hora" tipo="datetime-local" obrigatorio />
              <Campo nome="nome_posto" rotulo="Posto" maxLength={80} obrigatorio />
              <Campo nome="cidade_posto" rotulo="Cidade" maxLength={80} obrigatorio />
              <Selecao nome="combustivel_abastecido" rotulo="Combustível" opcoes={['Gasolina', 'Etanol', 'Diesel']} obrigatorio ajuda="Flex aceita gasolina ou etanol." />
              <Campo nome="litros" rotulo="Litros" inputMode="decimal" obrigatorio ajuda="Até a capacidade do tanque." />
              <Campo nome="valor_total" rotulo="Valor total (R$)" inputMode="decimal" obrigatorio />
              <Campo nome="km_abastecimento" rotulo="Km no abastecimento" tipo="number" inputMode="numeric" obrigatorio ajuda="Entre o km de saída e o de retorno." />
              <Selecao nome="forma_pagamento" rotulo="Forma de pagamento" opcoes={['Cartão-combustível da empresa', 'Reembolso']} obrigatorio />
            </Grade>
            <Caixa nome="tanque_cheio" rotulo="Completou o tanque" ajuda="Usado no cálculo do consumo médio (RN10)." />
            <ArquivoCampo nome="cupom_fiscal_arquivo" rotulo="Cupom fiscal" obrigatorio camera />
            <Enviar>Registrar abastecimento</Enviar>
          </Formulario>
        </Cartao>
      )}
    </>
  );
}
