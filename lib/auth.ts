import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { queryUm } from './db';
import { pode, type Perfil, type Recurso } from './perfis';

export const COOKIE_SESSAO = 'svc_sessao';
const DURACAO_SEG = 8 * 60 * 60; // 8 horas

export interface Sessao {
  id: number;
  nome: string;
  email: string;
  perfil: Perfil;
  setorId: number;
  deveTrocarSenha: boolean;
  condutorId: number | null;
}

function segredo() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET ausente ou curta (mínimo 32 caracteres). Veja o .env.example.');
  return s;
}

function assinar(payload: string) {
  return createHmac('sha256', segredo()).update(payload).digest('base64url');
}

export async function criarSessao(usuarioId: number) {
  const payload = Buffer.from(JSON.stringify({ u: usuarioId, e: Math.floor(Date.now() / 1000) + DURACAO_SEG })).toString('base64url');
  const jar = await cookies();
  jar.set(COOKIE_SESSAO, `${payload}.${assinar(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: DURACAO_SEG,
  });
}

export async function encerrarSessao() {
  (await cookies()).delete(COOKIE_SESSAO);
}

function lerToken(valor: string | undefined): number | null {
  if (!valor) return null;
  const [payload, assinatura] = valor.split('.');
  if (!payload || !assinatura) return null;
  const esperado = Buffer.from(assinar(payload));
  const recebido = Buffer.from(assinatura);
  if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) return null;
  try {
    const { u, e } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (typeof u !== 'number' || typeof e !== 'number' || e < Date.now() / 1000) return null;
    return u;
  } catch {
    return null;
  }
}

/** Sessão atual, revalidada no banco a cada requisição (usuário ativo e perfil atual). */
export const obterSessao = cache(async (): Promise<Sessao | null> => {
  const id = lerToken((await cookies()).get(COOKIE_SESSAO)?.value);
  if (!id) return null;
  const u = await queryUm<{
    id_usuario: number; nome_completo: string; email: string; perfil_acesso: Perfil;
    setor_id: number; deve_trocar_senha: boolean; id_condutor: number | null;
  }>(
    `select u.id_usuario, u.nome_completo, u.email, u.perfil_acesso, u.setor_id, u.deve_trocar_senha, c.id_condutor
       from usuario u left join condutor c on c.usuario_id = u.id_usuario
      where u.id_usuario = $1 and u.status_usuario = 'Ativo'`,
    [id],
  );
  if (!u) return null;
  return {
    id: u.id_usuario,
    nome: u.nome_completo,
    email: u.email,
    perfil: u.perfil_acesso,
    setorId: u.setor_id,
    deveTrocarSenha: u.deve_trocar_senha,
    condutorId: u.id_condutor,
  };
});

/**
 * Exige login (e, se informado, permissão ao recurso). Usado em TODA página,
 * server action e rota — é aqui que a matriz da seção 4 é garantida.
 */
export async function exigirSessao(recurso?: Recurso, opcoes: { permitirTrocaPendente?: boolean } = {}): Promise<Sessao> {
  const s = await obterSessao();
  if (!s) redirect('/login');
  if (s.deveTrocarSenha && !opcoes.permitirTrocaPendente) redirect('/trocar-senha');
  if (recurso && !pode(s.perfil, recurso)) redirect('/sem-permissao');
  return s;
}

export function exigirPerfil(s: Sessao, perfis: readonly Perfil[]) {
  if (!perfis.includes(s.perfil)) redirect('/sem-permissao');
}

/** Política de senha (T01): mínimo 8 caracteres, com letras e números. */
export function senhaValida(senha: string) {
  return senha.length >= 8 && /[A-Za-zÀ-ÿ]/.test(senha) && /\d/.test(senha);
}
