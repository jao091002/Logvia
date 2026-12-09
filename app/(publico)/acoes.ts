'use server';

import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { redirect } from 'next/navigation';
import { criarSessao, encerrarSessao, exigirSessao, senhaValida } from '@/lib/auth';
import { query, queryUm, tx } from '@/lib/db';
import { erroCampo, falha, valoresDe, type EstadoForm } from '@/lib/form';

const MSG_LOGIN = 'E-mail ou senha incorretos.';

// T01: login com bloqueio após 5 tentativas (15 minutos).
export async function entrar(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const email = String(fd.get('email') ?? '').trim();
  const senha = String(fd.get('senha') ?? '');
  const valores = { email };
  if (!email) return { erros: { email: 'Informe o e-mail.' }, valores };
  if (!senha) return { erros: { senha: 'Informe a senha.' }, valores };

  const u = await queryUm<{ id_usuario: number; senha_hash: string; status_usuario: string; tentativas_login: number; bloqueado_ate: Date | null; deve_trocar_senha: boolean }>(
    `select id_usuario, senha_hash, status_usuario, tentativas_login, bloqueado_ate, deve_trocar_senha
       from usuario where lower(email) = lower($1)`, [email]);
  if (!u) return { mensagem: MSG_LOGIN, valores };
  if (u.bloqueado_ate && new Date(u.bloqueado_ate) > new Date()) {
    const min = Math.ceil((new Date(u.bloqueado_ate).getTime() - Date.now()) / 60000);
    return { mensagem: `Acesso bloqueado por excesso de tentativas. Tente de novo em ${min} minuto(s).`, valores };
  }
  if (u.status_usuario !== 'Ativo') return { mensagem: 'Usuário inativo. Procure o administrador.', valores };

  if (!(await bcrypt.compare(senha, u.senha_hash))) {
    const tentativas = u.tentativas_login + 1;
    if (tentativas >= 5) {
      await query(`update usuario set tentativas_login = 0, bloqueado_ate = now() + interval '15 minutes' where id_usuario = $1`, [u.id_usuario]);
      return { mensagem: 'Senha incorreta 5 vezes. Acesso bloqueado por 15 minutos.', valores };
    }
    await query(`update usuario set tentativas_login = $2, bloqueado_ate = null where id_usuario = $1`, [u.id_usuario, tentativas]);
    return { mensagem: `${MSG_LOGIN} Tentativa ${tentativas} de 5.`, valores };
  }

  await query(`update usuario set tentativas_login = 0, bloqueado_ate = null where id_usuario = $1`, [u.id_usuario]);
  await criarSessao(u.id_usuario);
  redirect(u.deve_trocar_senha ? '/trocar-senha' : '/');
}

export async function sair() {
  await encerrarSessao();
  redirect('/login');
}

// T01: "Esqueci minha senha" — link válido por 1 hora. Sem e-mail em produção
// nesta versão: o link é registrado no log do servidor (SPEC seção 2).
export async function solicitarRecuperacao(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const email = String(fd.get('email') ?? '').trim();
  if (!email) return { erros: { email: 'Informe o e-mail.' } };
  const u = await queryUm<{ id_usuario: number }>(
    `select id_usuario from usuario where lower(email) = lower($1) and status_usuario = 'Ativo'`, [email]);
  if (u) {
    const token = randomBytes(32).toString('base64url');
    const hash = createHash('sha256').update(token).digest('hex');
    await query(`insert into token_recuperacao (usuario_id, token_hash, expira_em) values ($1, $2, now() + interval '1 hour')`, [u.id_usuario, hash]);
    const base = process.env.APP_URL || 'http://localhost:3000';
    console.log(`[SVC] Link de recuperação de senha para ${email}: ${base}/redefinir-senha/${token}`);
  }
  return { sucesso: 'Se o e-mail estiver cadastrado, enviamos um link válido por 1 hora. (Em desenvolvimento, o link aparece no terminal do servidor.)' };
}

export async function redefinirSenha(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const token = String(fd.get('token') ?? '');
  const senha = String(fd.get('senha') ?? '');
  const conf = String(fd.get('confirmacao') ?? '');
  if (!senhaValida(senha)) return erroCampo(fd, 'senha', 'Mínimo de 8 caracteres, com letras e números.');
  if (senha !== conf) return erroCampo(fd, 'confirmacao', 'As senhas não conferem.');
  const hash = createHash('sha256').update(token).digest('hex');
  const t = await queryUm<{ id_token: number; usuario_id: number }>(
    `select id_token, usuario_id from token_recuperacao where token_hash = $1 and usado_em is null and expira_em > now()`, [hash]);
  if (!t) return { mensagem: 'Link inválido ou expirado. Solicite um novo.' };
  try {
    await tx(t.usuario_id, async (q) => {
      await q(`update usuario set senha_hash = $2, deve_trocar_senha = false, tentativas_login = 0, bloqueado_ate = null where id_usuario = $1`,
        [t.usuario_id, await bcrypt.hash(senha, 10)]);
      await q(`update token_recuperacao set usado_em = now() where id_token = $1`, [t.id_token]);
    });
  } catch (e) {
    return falha(fd, e);
  }
  redirect('/login?senha=redefinida');
}

// T01/T03: troca obrigatória no primeiro acesso com senha provisória.
export async function trocarSenha(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const s = await exigirSessao(undefined, { permitirTrocaPendente: true });
  const atual = String(fd.get('atual') ?? '');
  const senha = String(fd.get('senha') ?? '');
  const conf = String(fd.get('confirmacao') ?? '');
  const u = await queryUm<{ senha_hash: string }>(`select senha_hash from usuario where id_usuario = $1`, [s.id]);
  if (!u || !(await bcrypt.compare(atual, u.senha_hash))) return { erros: { atual: 'Senha atual incorreta.' }, valores: valoresDe(fd) };
  if (!senhaValida(senha)) return { erros: { senha: 'Mínimo de 8 caracteres, com letras e números.' } };
  if (senha === atual) return { erros: { senha: 'A nova senha deve ser diferente da atual.' } };
  if (senha !== conf) return { erros: { confirmacao: 'As senhas não conferem.' } };
  try {
    await tx(s.id, (q) => q(`update usuario set senha_hash = $2, deve_trocar_senha = false where id_usuario = $1`, [s.id, bcryptHash(senha)]));
  } catch (e) {
    return falha(fd, e);
  }
  redirect('/');
}

function bcryptHash(s: string) {
  return bcrypt.hashSync(s, 10);
}
