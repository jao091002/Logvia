'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { exigirSessao } from '@/lib/auth';
import { arquivoInformado, salvarArquivo, validarArquivo } from '@/lib/arquivos';
import { queryUm, tx } from '@/lib/db';
import { caixa, dataHoraLocal, decimal, erroCampo, falha, id, inteiro, lista, texto, validar, type EstadoForm } from '@/lib/form';

const schema = z.object({
  reserva_id: id,
  data_abastecimento: dataHoraLocal('Data e hora'),
  nome_posto: texto('Posto', 80),
  cidade_posto: texto('Cidade', 80),
  combustivel_abastecido: lista('o combustível', ['Gasolina', 'Etanol', 'Diesel']),
  litros: decimal('Litros', 0.01, 9999.99),
  valor_total: decimal('Valor total', 0.01, 999999.99),
  km_abastecimento: inteiro('Km no abastecimento', 0, 9999999),
  tanque_cheio: caixa,
  forma_pagamento: lista('a forma de pagamento', ['Cartão-combustível da empresa', 'Reembolso']),
});

// T10 — o condutor registra o abastecimento de uma reserva sua com check-out feito.
export async function registrarAbastecimento(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('abastecimentos');
  const v = validar(schema, fd);
  if (!v.ok) return v.estado;
  const d = v.dados;

  const r = await queryUm<{ veiculo_id: number; condutor_id: number }>(
    `select r.veiculo_id, r.condutor_id from reserva r join condutor c on c.id_condutor = r.condutor_id
      where r.id_reserva = $1 and c.usuario_id = $2`, [d.reserva_id, s.id]);
  if (!r) return erroCampo(fd, 'reserva_id', 'Selecione uma reserva sua.');

  const cupom = fd.get('cupom_fiscal_arquivo');
  if (!arquivoInformado(cupom)) return erroCampo(fd, 'cupom_fiscal_arquivo', 'Anexe o cupom fiscal.');
  const erro = await validarArquivo(cupom, 'Cupom fiscal');
  if (erro) return erroCampo(fd, 'cupom_fiscal_arquivo', erro);

  try {
    const caminho = await salvarArquivo(cupom, 'cupom');
    await tx(s.id, (q) => q(
      `insert into abastecimento (veiculo_id, reserva_id, condutor_id, data_abastecimento, nome_posto, cidade_posto, combustivel_abastecido,
         litros, valor_total, km_abastecimento, tanque_cheio, cupom_fiscal_arquivo, forma_pagamento)
       values ($1,$2,$3,($4::timestamp at time zone 'America/Sao_Paulo'),$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [r.veiculo_id, d.reserva_id, r.condutor_id, d.data_abastecimento, d.nome_posto, d.cidade_posto, d.combustivel_abastecido,
        d.litros, d.valor_total, d.km_abastecimento, d.tanque_cheio, caminho, d.forma_pagamento]));
  } catch (e) {
    return falha(fd, e);
  }
  redirect('/abastecimentos?ok=1');
}
