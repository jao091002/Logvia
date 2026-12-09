'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { exigirSessao } from '@/lib/auth';
import { arquivoInformado, salvarArquivo, validarArquivo } from '@/lib/arquivos';
import { queryUm, tx } from '@/lib/db';
import { caixa, falha, id, inteiro, lista, textoOpcional, validar, valoresDe, type EstadoForm } from '@/lib/form';
import { COMBUSTIVEL_NIVEIS, FOTOS } from '@/lib/reservas';

const schema = z.object({
  reserva_id: id,
  km: inteiro('Km', 0, 9999999),
  nivel_combustivel: lista('o nível de combustível', COMBUSTIVEL_NIVEIS),
  check_pneus_ok: caixa, check_lataria_ok: caixa, check_documento_ok: caixa, check_equipamentos_ok: caixa, check_limpeza_ok: caixa,
  observacao: textoOpcional('Observação', 300),
  avarias_identificadas: caixa,
  descricao_avaria: textoOpcional('Descrição da avaria', 500),
}).superRefine((d, ctx) => {
  const todosOk = d.check_pneus_ok && d.check_lataria_ok && d.check_documento_ok && d.check_equipamentos_ok && d.check_limpeza_ok;
  if (!todosOk && !d.observacao) ctx.addIssue({ code: 'custom', path: ['observacao'], message: 'Descreva o item com problema (T08).' });
  if (d.avarias_identificadas && !d.descricao_avaria) ctx.addIssue({ code: 'custom', path: ['descricao_avaria'], message: 'Descreva a avaria (T09).' });
});

// T08 (saída) e T09 (retorno). RN06, RN07 e RN08 são aplicadas pelo banco.
export async function registrarChecklist(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('portariaRegistrar');
  const v = validar(schema, fd);
  if (!v.ok) return v.estado;
  const d = v.dados;

  const r = await queryUm<{ status_reserva: string }>(`select status_reserva from reserva where id_reserva = $1`, [d.reserva_id]);
  if (!r) return { mensagem: 'Reserva não encontrada.' };
  const tipo = r.status_reserva === 'Veículo alocado' ? 'Saída' : r.status_reserva === 'Em uso' ? 'Retorno' : null;
  if (!tipo) return { mensagem: `Não há check-out/check-in pendente para esta reserva (status: ${r.status_reserva}).` };

  const erros: Record<string, string> = {};
  const fotos: File[] = [];
  for (const [campo, rotulo] of FOTOS) {
    const f = fd.get(campo);
    if (!arquivoInformado(f)) { erros[campo] = `${rotulo} é obrigatória.`; continue; }
    const e = await validarArquivo(f, rotulo, true);
    if (e) erros[campo] = e; else fotos.push(f);
  }
  if (Object.keys(erros).length) return { erros, mensagem: 'Envie as 4 fotos do veículo.', valores: valoresDe(fd) };

  try {
    const caminhos = await Promise.all(fotos.map((f) => salvarArquivo(f, 'checklist')));
    await tx(s.id, async (q) => {
      const [c] = await q<{ id_checklist: number }>(
        `insert into checklist_veiculo (reserva_id, tipo, km, nivel_combustivel, check_pneus_ok, check_lataria_ok, check_documento_ok,
           check_equipamentos_ok, check_limpeza_ok, observacao, avarias_identificadas, descricao_avaria, porteiro_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) returning id_checklist`,
        [d.reserva_id, tipo, d.km, d.nivel_combustivel, d.check_pneus_ok, d.check_lataria_ok, d.check_documento_ok,
          d.check_equipamentos_ok, d.check_limpeza_ok, d.observacao ?? null,
          tipo === 'Retorno' && d.avarias_identificadas, tipo === 'Retorno' && d.avarias_identificadas ? d.descricao_avaria : null, s.id]);
      for (const caminho of caminhos) {
        await q(`insert into checklist_foto (checklist_id, caminho_arquivo) values ($1, $2)`, [c.id_checklist, caminho]);
      }
    });
  } catch (e) {
    return falha(fd, e);
  }
  revalidatePath('/portaria');
  redirect(`/portaria?ok=${tipo === 'Saída' ? 'saida' : 'retorno'}`);
}
