'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { exigirSessao } from '@/lib/auth';
import { arquivoInformado, salvarArquivo, validarArquivo } from '@/lib/arquivos';
import { tx } from '@/lib/db';
import { caixa, dataISO, erroCampo, falha, id, lista, textoOpcional, validar, type EstadoForm } from '@/lib/form';

const CATEGORIAS_CNH = ['B', 'AB', 'C', 'AC', 'D', 'AD', 'E', 'AE'] as const;
const vazio = (v: unknown) => (v === '' ? undefined : v);

const schema = z.object({
  id_condutor: z.preprocess(vazio, id.optional()),
  usuario_id: z.preprocess(vazio, id.optional()),
  numero_cnh: z.string().trim().regex(/^\d{11}$/, 'O número da CNH tem 11 dígitos.'),
  categoria_cnh: lista('a categoria', CATEGORIAS_CNH),
  validade_cnh: dataISO('Validade da CNH'),
  termo_assinado: caixa,
  data_termo: z.preprocess(vazio, dataISO('Data do termo').optional()),
  bloqueado_ate: z.preprocess(vazio, dataISO('Bloqueado até').optional()),
  motivo_bloqueio: textoOpcional('Motivo do bloqueio', 300),
}).refine((d) => !d.termo_assinado || d.data_termo, { path: ['data_termo'], message: 'Informe a data em que o termo foi assinado.' })
  .refine((d) => !d.bloqueado_ate || d.motivo_bloqueio, { path: ['motivo_bloqueio'], message: 'Informe o motivo do bloqueio.' })
  .refine((d) => d.id_condutor || d.usuario_id, { path: ['usuario_id'], message: 'Selecione o usuário.' });

// T05 — cadastro e edição de condutor (Analista de frota). "autorizado" é calculado pelo banco.
export async function salvarCondutor(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('condutoresEditar');
  const v = validar(schema, fd);
  if (!v.ok) return v.estado;
  const d = v.dados;

  const arq = fd.get('arquivo_cnh');
  if (arquivoInformado(arq)) {
    const erro = await validarArquivo(arq, 'Cópia da CNH');
    if (erro) return erroCampo(fd, 'arquivo_cnh', erro);
  } else if (!d.id_condutor) {
    return erroCampo(fd, 'arquivo_cnh', 'Anexe a cópia da CNH.');
  }

  let idCondutor = d.id_condutor;
  try {
    const caminho = arquivoInformado(arq) ? await salvarArquivo(arq, 'cnh') : null;
    const campos = [d.numero_cnh, d.categoria_cnh, d.validade_cnh, d.termo_assinado, d.termo_assinado ? d.data_termo : null,
      d.bloqueado_ate ?? null, d.bloqueado_ate ? d.motivo_bloqueio : null];
    await tx(s.id, async (q) => {
      if (idCondutor) {
        await q(`update condutor set numero_cnh=$1, categoria_cnh=$2, validade_cnh=$3, termo_assinado=$4, data_termo=$5,
                   bloqueado_ate=$6, motivo_bloqueio=$7, arquivo_cnh = coalesce($8, arquivo_cnh)
                 where id_condutor = $9`, [...campos, caminho, idCondutor]);
      } else {
        const [r] = await q<{ id_condutor: number }>(
          `insert into condutor (numero_cnh, categoria_cnh, validade_cnh, termo_assinado, data_termo, bloqueado_ate, motivo_bloqueio, arquivo_cnh, usuario_id)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id_condutor`, [...campos, caminho, d.usuario_id]);
        idCondutor = r.id_condutor;
      }
    });
  } catch (e) {
    return falha(fd, e);
  }
  redirect(`/condutores/${idCondutor}?ok=1`);
}
