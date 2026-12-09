'use server';

import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { exigirSessao } from '@/lib/auth';
import { queryUm, tx } from '@/lib/db';
import { falha, id, lista, texto, validar, valoresDe, type EstadoForm } from '@/lib/form';
import { PERFIS } from '@/lib/perfis';

const vazio = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const schema = z.object({
  id_usuario: z.preprocess(vazio, id.optional()),
  nome_completo: texto('Nome completo', 100).regex(/^\S+(\s+\S+)+$/, 'Informe nome e sobrenome.'),
  matricula: z.string().trim().regex(/^\d{1,10}$/, 'Matrícula: até 10 dígitos.'),
  email: z.string().trim().toLowerCase().max(120).email('E-mail inválido.'),
  telefone_ramal: z.preprocess(vazio, z.string().trim().regex(/^(\(\d{2}\) \d{5}-\d{4}|\d{4})$/, 'Use (99) 99999-9999 ou ramal de 4 dígitos.').optional()),
  setor_id: id,
  cargo: texto('Cargo', 60),
  perfil_acesso: lista('o perfil', PERFIS),
  status_usuario: lista('o status', ['Ativo', 'Inativo']),
});

/** Senha provisória legível: 4 letras + 4 dígitos (atende a regra de senha). */
function senhaProvisoria() {
  const letras = 'abcdefghjkmnpqrstuvwxyz';
  return Array.from({ length: 4 }, () => letras[randomInt(letras.length)]).join('') + String(randomInt(10000)).padStart(4, '0');
}

/** T03: demandas abertas que impedem inativar o usuário (precisam ser transferidas antes). */
async function pendenciasAbertas(idUsuario: number) {
  const r = await queryUm<{ gestor: number; reservas: number; acoes: number }>(`select
      (select count(*)::int from setor where gestor_id = $1 and status_setor = 'Ativo') gestor,
      (select count(*)::int from reserva r join condutor c on c.id_condutor = r.condutor_id
        where c.usuario_id = $1 and r.status_reserva in ('Solicitada', 'Aguardando gerente', 'Aprovada pelo gestor', 'Veículo alocado', 'Em uso')) reservas,
      (select count(*)::int from vw_minhas_pendencias where usuario_id = $1) acoes`, [idUsuario]);
  const m: string[] = [];
  if (r!.gestor) m.push(`é gestor de ${r!.gestor} setor(es) — defina outro gestor em Setores`);
  if (r!.reservas) m.push(`tem ${r!.reservas} reserva(s) em andamento`);
  if (r!.acoes) m.push(`tem ${r!.acoes} pendência(s) para agir`);
  return m;
}

// T03 — cadastro de usuários (Administrador). Novo usuário recebe senha provisória e troca no 1º acesso.
export async function salvarUsuario(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('usuariosEditar');
  const v = validar(schema, fd);
  if (!v.ok) return v.estado;
  const d = v.dados;

  if (d.id_usuario && d.status_usuario === 'Inativo') {
    const atual = await queryUm<{ status_usuario: string }>(`select status_usuario from usuario where id_usuario = $1`, [d.id_usuario]);
    if (atual?.status_usuario === 'Ativo') {
      const m = await pendenciasAbertas(d.id_usuario);
      if (m.length) return { mensagem: `Não é possível inativar: o usuário ${m.join('; ')}.`, valores: valoresDe(fd) };
    }
  }

  const campos = [d.nome_completo, d.matricula, d.email, d.telefone_ramal ?? null, d.setor_id, d.cargo, d.perfil_acesso, d.status_usuario];
  let senha: string | null = null;
  let idUsuario = d.id_usuario;
  try {
    await tx(s.id, async (q) => {
      if (idUsuario) {
        await q(`update usuario set nome_completo=$1, matricula=$2, email=$3, telefone_ramal=$4, setor_id=$5, cargo=$6, perfil_acesso=$7, status_usuario=$8
                 where id_usuario=$9`, [...campos, idUsuario]);
      } else {
        senha = senhaProvisoria();
        const [r] = await q<{ id_usuario: number }>(
          `insert into usuario (nome_completo, matricula, email, telefone_ramal, setor_id, cargo, perfil_acesso, status_usuario, senha_hash, deve_trocar_senha)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,true) returning id_usuario`, [...campos, await bcrypt.hash(senha, 10)]);
        idUsuario = r.id_usuario;
      }
    });
  } catch (e) {
    return falha(fd, e);
  }
  if (senha) return { sucesso: `Usuário cadastrado. Senha provisória: ${senha} — entregue ao usuário; ele deverá trocá-la no primeiro acesso.` };
  redirect(`/usuarios?ok=1`);
}

// T03 — gera nova senha provisória (o usuário troca no próximo acesso).
export async function redefinirSenhaUsuario(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao('usuariosEditar');
  const idUsuario = Number(fd.get('id_usuario'));
  const senha = senhaProvisoria();
  try {
    await tx(s.id, async (q) => q(`update usuario set senha_hash = $1, deve_trocar_senha = true, tentativas_login = 0, bloqueado_ate = null where id_usuario = $2`,
      [await bcrypt.hash(senha, 10), idUsuario]));
  } catch (e) {
    return falha(fd, e);
  }
  return { sucesso: `Nova senha provisória: ${senha}` };
}
