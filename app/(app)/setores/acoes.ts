'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { exigirSessao } from '@/lib/auth';
import { queryUm, tx } from '@/lib/db';
import { falha, id, lista, texto, validar, valoresDe, type EstadoForm } from '@/lib/form';

const vazio = (v: unknown) => (v === '' ? undefined : v);
const schema = z.object({
  id_setor: z.preprocess(vazio, id.optional()),
  nome_setor: texto('Nome', 60),
  sigla_setor: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,6}$/, 'Sigla: 2 a 6 letras maiúsculas ou números.'),
  centro_custo: z.string().trim().regex(/^\d{4}\.\d{2}$/, 'Centro de custo no formato 9999.99.'),
  status_setor: lista('o status', ['Ativo', 'Inativo']),
  gestor_id: z.preprocess(vazio, id.optional()),
});

// T02 — cadastro de setores (Administrador). Exclusão só lógica.
export async function salvarSetor(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('setoresEditar');
  const v = validar(schema, fd);
  if (!v.ok) return v.estado;
  const d = v.dados;
  if (d.id_setor && d.status_setor === 'Inativo') {
    const ativos = await queryUm<{ n: number }>(`select count(*)::int n from usuario where setor_id = $1 and status_usuario = 'Ativo'`, [d.id_setor]);
    if (ativos!.n > 0) return { mensagem: `O setor tem ${ativos!.n} usuário(s) ativo(s). Transfira-os antes de inativar.`, valores: valoresDe(fd) };
  }
  try {
    await tx(s.id, async (q) => {
      const campos = [d.nome_setor, d.sigla_setor, d.centro_custo, d.status_setor, d.gestor_id ?? null];
      if (d.id_setor) {
        await q(`update setor set nome_setor=$1, sigla_setor=$2, centro_custo=$3, status_setor=$4, gestor_id=$5 where id_setor=$6`, [...campos, d.id_setor]);
      } else {
        await q(`insert into setor (nome_setor, sigla_setor, centro_custo, status_setor, gestor_id) values ($1,$2,$3,$4,$5)`, campos);
      }
    });
  } catch (e) {
    return falha(fd, e);
  }
  redirect('/setores?ok=1');
}
