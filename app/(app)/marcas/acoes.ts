'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { exigirSessao } from '@/lib/auth';
import { tx } from '@/lib/db';
import { falha, id, lista, validar, type EstadoForm } from '@/lib/form';

const vazio = (v: unknown) => (v === '' ? undefined : v);
const schema = z.object({
  id_marca: z.preprocess(vazio, id.optional()),
  nome_marca: z.preprocess((v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : v),
    z.string({ error: 'Informe o nome da marca.' }).min(1, 'Informe o nome da marca.').max(30, 'Nome: máximo de 30 caracteres.')),
  status_marca: z.preprocess(vazio, lista('o status', ['Ativo', 'Inativo']).optional()),
});

// D18 — Administrador cadastra, renomeia e inativa marcas. A nova marca já aparece
// no formulário e no filtro de veículos (ambos leem a tabela marca_veiculo).
export async function salvarMarca(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('marcasEditar');
  const v = validar(schema, fd);
  if (!v.ok) return v.estado;
  const d = v.dados;
  try {
    await tx(s.id, async (q) => {
      if (d.id_marca) {
        await q(`update marca_veiculo set nome_marca = $1, status_marca = coalesce($2, status_marca) where id_marca = $3`,
          [d.nome_marca, d.status_marca ?? null, d.id_marca]);
      } else {
        await q(`insert into marca_veiculo (nome_marca, status_marca) values ($1, coalesce($2, 'Ativo'))`, [d.nome_marca, d.status_marca ?? null]);
      }
    });
  } catch (e) {
    return falha(fd, e);
  }
  redirect(`/marcas?ok=${encodeURIComponent(d.nome_marca)}`);
}
