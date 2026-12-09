'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { exigirSessao } from '@/lib/auth';
import { tx } from '@/lib/db';
import { dataISO, falha, inteiro, lista, texto, validar, type EstadoForm } from '@/lib/form';
import { CATEGORIAS, FILIAIS } from '@/lib/reservas';

const anoMax = new Date().getFullYear() + 1;
const schema = z.object({
  id_veiculo: z.coerce.number().int().optional(),
  placa: z.string().trim().toUpperCase().regex(/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/, 'Placa inválida: use AAA9A99 (Mercosul) ou AAA9999.'),
  renavam: z.string().trim().regex(/^\d{11}$/, 'O RENAVAM tem 11 dígitos.'),
  marca: texto('Marca', 30),
  modelo: texto('Modelo', 40),
  ano_modelo: inteiro('Ano/modelo', 2000, anoMax),
  cor: texto('Cor', 20),
  categoria_veiculo: lista('a categoria', CATEGORIAS),
  tipo_combustivel: lista('o combustível', ['Flex', 'Gasolina', 'Etanol', 'Diesel']),
  capacidade_tanque: inteiro('Capacidade do tanque', 1, 999),
  capacidade_passageiros: inteiro('Capacidade de passageiros', 2, 9),
  km_atual: inteiro('Km atual', 0, 9999999),
  filial_base: lista('a filial', FILIAIS),
  vencimento_licenciamento: dataISO('Vencimento do licenciamento'),
  vencimento_seguro: dataISO('Vencimento do seguro'),
  km_proxima_revisao: inteiro('Km da próxima revisão', 1, 99999999),
  status_veiculo: lista('o status', ['Disponível', 'Em manutenção', 'Inativo']),
}).refine((d) => d.km_proxima_revisao > d.km_atual, { path: ['km_proxima_revisao'], message: 'Deve ser maior que o km atual.' });

// T04 — cadastro e edição (Analista de frota). Exclusão só lógica (status Inativo).
export async function salvarVeiculo(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('veiculosEditar');
  const v = validar(schema, fd);
  if (!v.ok) return v.estado;
  const d = v.dados;
  const campos = [d.placa, d.renavam, d.marca, d.modelo, d.ano_modelo, d.cor, d.categoria_veiculo, d.tipo_combustivel, d.capacidade_tanque,
    d.capacidade_passageiros, d.km_atual, d.filial_base, d.vencimento_licenciamento, d.vencimento_seguro, d.km_proxima_revisao, d.status_veiculo];
  let idVeiculo = d.id_veiculo;
  try {
    await tx(s.id, async (q) => {
      if (idVeiculo) {
        // "Disponível" é recalculado pelo banco (pode virar Reservado/Em uso — D13).
        await q(`update veiculo set placa=$1, renavam=$2, marca=$3, modelo=$4, ano_modelo=$5, cor=$6, categoria_veiculo=$7, tipo_combustivel=$8,
                   capacidade_tanque=$9, capacidade_passageiros=$10, km_atual=$11, filial_base=$12, vencimento_licenciamento=$13,
                   vencimento_seguro=$14, km_proxima_revisao=$15,
                   status_veiculo = case when $16 = 'Disponível' and status_veiculo in ('Reservado', 'Em uso') then status_veiculo else $16 end
                 where id_veiculo = $17`, [...campos, idVeiculo]);
      } else {
        const [r] = await q<{ id_veiculo: number }>(
          `insert into veiculo (placa, renavam, marca, modelo, ano_modelo, cor, categoria_veiculo, tipo_combustivel, capacidade_tanque,
             capacidade_passageiros, km_atual, filial_base, vencimento_licenciamento, vencimento_seguro, km_proxima_revisao, status_veiculo)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id_veiculo`, campos);
        idVeiculo = r.id_veiculo;
      }
    });
  } catch (e) {
    return falha(fd, e);
  }
  redirect(`/veiculos/${idVeiculo}?ok=1`);
}
