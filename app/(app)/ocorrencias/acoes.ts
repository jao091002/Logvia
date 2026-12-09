'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { exigirSessao } from '@/lib/auth';
import { arquivoInformado, salvarArquivo, validarArquivo } from '@/lib/arquivos';
import { queryUm, tx } from '@/lib/db';
import { dataHoraLocal, decimal, erroCampo, falha, id, lista, textoOpcional, validar, type EstadoForm } from '@/lib/form';

const vazio = (v: unknown) => (v === '' ? undefined : v);

const schema = z.object({
  tipo_ocorrencia: lista('o tipo', ['Multa', 'Avaria', 'Sinistro']),
  veiculo_id: id,
  data_hora_ocorrencia: dataHoraLocal('Data e hora'),
  condutor_id: z.preprocess(vazio, id.optional()),
  numero_auto_infracao: textoOpcional('Auto de infração', 20),
  numero_boletim: textoOpcional('Boletim de ocorrência', 30),
  descricao_ocorrencia: z.string().trim().min(1, 'Descreva a ocorrência.').max(800, 'Descrição: máximo de 800 caracteres.'),
  valor_ocorrencia: z.preprocess(vazio, decimal('Valor', 0, 99999999.99).optional()),
}).refine((d) => d.tipo_ocorrencia !== 'Multa' || d.numero_auto_infracao, { path: ['numero_auto_infracao'], message: 'Obrigatório para multa.' })
  .refine((d) => d.tipo_ocorrencia !== 'Sinistro' || d.numero_boletim, { path: ['numero_boletim'], message: 'Obrigatório para sinistro.' });

// T11 — registro pelo Analista de frota. Responsável sugerido pela RN09 (feito no banco).
export async function registrarOcorrencia(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('ocorrenciasEditar');
  const v = validar(schema, fd);
  if (!v.ok) return v.estado;
  const d = v.dados;

  const anexos = fd.getAll('anexos').filter(arquivoInformado);
  if (anexos.length > 3) return erroCampo(fd, 'anexos', 'No máximo 3 anexos.');
  for (const a of anexos) {
    const erro = await validarArquivo(a, 'Anexo');
    if (erro) return erroCampo(fd, 'anexos', erro);
  }

  let idOcorrencia = 0;
  try {
    const caminhos = await Promise.all(anexos.map((a) => salvarArquivo(a, 'ocorrencia')));
    await tx(s.id, async (q) => {
      const [o] = await q<{ id_ocorrencia: number }>(
        `insert into ocorrencia (numero_ocorrencia, tipo_ocorrencia, veiculo_id, condutor_id, data_hora_ocorrencia, numero_auto_infracao,
           numero_boletim, descricao_ocorrencia, valor_ocorrencia)
         values ('', $1, $2, $3, ($4::timestamp at time zone 'America/Sao_Paulo'), $5, $6, $7, $8) returning id_ocorrencia`,
        [d.tipo_ocorrencia, d.veiculo_id, d.condutor_id ?? null, d.data_hora_ocorrencia, d.numero_auto_infracao ?? null,
          d.numero_boletim ?? null, d.descricao_ocorrencia, d.valor_ocorrencia ?? null]);
      idOcorrencia = o.id_ocorrencia;
      for (const c of caminhos) await q(`insert into ocorrencia_anexo (ocorrencia_id, caminho_arquivo) values ($1, $2)`, [idOcorrencia, c]);
    });
  } catch (e) {
    return falha(fd, e);
  }
  redirect(`/ocorrencias/${idOcorrencia}?ok=1`);
}

// T11 — Analista de frota muda o status (Aberta → Em tratativa → Concluída).
export async function mudarStatusOcorrencia(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('ocorrenciasEditar');
  const v = validar(z.object({ id_ocorrencia: id, status_ocorrencia: lista('o status', ['Aberta', 'Em tratativa', 'Concluída']) }), fd);
  if (!v.ok) return v.estado;
  try {
    await tx(s.id, (q) => q(`update ocorrencia set status_ocorrencia = $1 where id_ocorrencia = $2`, [v.dados.status_ocorrencia, v.dados.id_ocorrencia]));
  } catch (e) {
    return falha(fd, e);
  }
  revalidatePath(`/ocorrencias/${v.dados.id_ocorrencia}`);
  return { sucesso: 'Status atualizado.' };
}

// T11 — o condutor responsável dá ciência (não pode ser desfeita).
export async function darCiencia(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('ocorrencias');
  const idOcorrencia = Number(fd.get('id_ocorrencia'));
  const o = await queryUm(`select 1 from ocorrencia o join condutor c on c.id_condutor = o.condutor_id where o.id_ocorrencia = $1 and c.usuario_id = $2`, [idOcorrencia, s.id]);
  if (!o) return { mensagem: 'Somente o condutor responsável pode dar ciência.' };
  try {
    await tx(s.id, (q) => q(`update ocorrencia set ciencia_condutor = true where id_ocorrencia = $1`, [idOcorrencia]));
  } catch (e) {
    return falha(fd, e);
  }
  revalidatePath(`/ocorrencias/${idOcorrencia}`);
  return { sucesso: 'Ciência registrada.' };
}
