import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Acesso ao banco.
 * - Com DATABASE_URL: Neon (PostgreSQL serverless), via Pool/WebSocket
 *   (necessário para transações com SET LOCAL).
 * - Sem DATABASE_URL (só em desenvolvimento): PGlite local em ./.pglite,
 *   criado automaticamente com os scripts de db/.
 *
 * Toda escrita passa por tx(), que define app.usuario_id (D4) e,
 * opcionalmente, app.comentario (motivo gravado no histórico).
 */
export type Linha = Record<string, unknown>;
export type Consulta = <T = Linha>(sql: string, params?: unknown[]) => Promise<T[]>;

interface Driver {
  query: Consulta;
  transacao<T>(fn: (q: Consulta) => Promise<T>): Promise<T>;
}

const g = globalThis as unknown as { __svcDriver?: Promise<Driver> };

// OIDs: 20 int8, 1700 numeric, 1082 date. Datas viram 'AAAA-MM-DD' (sem fuso).
const parsers: Record<number, (v: string) => unknown> = {
  20: (v) => Number(v),
  1700: (v) => Number(v),
  1082: (v) => v,
};

async function criarDriver(): Promise<Driver> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool, types } = await import('@neondatabase/serverless');
    for (const [oid, fn] of Object.entries(parsers)) types.setTypeParser(Number(oid), fn);
    const pool = new Pool({ connectionString: url, max: 5 });
    return {
      query: async (sql, params = []) => (await pool.query(sql, params)).rows,
      async transacao(fn) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const r = await fn(async (sql, params = []) => (await client.query(sql, params)).rows);
          await client.query('COMMIT');
          return r;
        } catch (e) {
          await client.query('ROLLBACK').catch(() => {});
          throw e;
        } finally {
          client.release();
        }
      },
    };
  }

  if (process.env.VERCEL) {
    throw new Error('DATABASE_URL não configurada. Cadastre a string do Neon nas variáveis de ambiente da Vercel.');
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const { btree_gist } = await import('@electric-sql/pglite/contrib/btree_gist');
  const db = await PGlite.create({
    dataDir: process.env.PGLITE_DIR || join(process.cwd(), '.pglite'),
    extensions: { btree_gist },
    parsers,
  });
  const existe = await db.query(`select to_regclass('public.usuario') is not null as ok`);
  if (!(existe.rows[0] as { ok: boolean }).ok) {
    for (const a of ['01_schema.sql', '02_functions.sql', '03_views.sql', '04_seed.sql']) {
      await db.exec(readFileSync(join(process.cwd(), 'db', a), 'utf8'));
    }
  }
  // PGlite é um único processo: serializa as transações.
  let fila: Promise<unknown> = Promise.resolve();
  return {
    query: async (sql, params = []) => (await db.query(sql, params)).rows as never,
    transacao(fn) {
      const p = fila.then(() =>
        db.transaction(async (tx) => fn(async (sql, params = []) => (await tx.query(sql, params)).rows as never)),
      );
      fila = p.catch(() => {});
      return p;
    },
  };
}

function driver() {
  g.__svcDriver ??= criarDriver().catch((e) => {
    g.__svcDriver = undefined;
    throw e;
  });
  return g.__svcDriver;
}

/** Leitura simples (sem autor). */
export async function query<T = Linha>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await driver()).query<T>(sql, params);
}

export async function queryUm<T = Linha>(sql: string, params: unknown[] = []): Promise<T | undefined> {
  return (await query<T>(sql, params))[0];
}

/** Transação com autor (app.usuario_id) e comentário opcional. */
export async function tx<T>(
  usuarioId: number | null,
  fn: (q: Consulta) => Promise<T>,
  opcoes: { comentario?: string; sistema?: boolean } = {},
): Promise<T> {
  return (await driver()).transacao(async (q) => {
    await q(
      `select set_config('app.usuario_id', $1, true), set_config('app.comentario', $2, true)`,
      [usuarioId == null ? '' : String(usuarioId), opcoes.comentario ?? ''],
    );
    return fn(q);
  });
}

/** Traduz erros do PostgreSQL em mensagens para o usuário. */
export function mensagemErroBanco(e: unknown): string {
  const err = e as { code?: string; message?: string; constraint?: string };
  if (err?.code === '23P01') return 'RN03: o veículo já tem reserva nesse período (considerando 30 min de intervalo).';
  if (err?.code === '23505') {
    const mapa: Record<string, string> = {
      uq_usuario_email_lower: 'Já existe um usuário com este e-mail.',
      uq_usuario_matricula: 'Já existe um usuário com esta matrícula.',
      uq_veiculo_placa: 'Já existe um veículo com esta placa.',
      uq_veiculo_renavam: 'Já existe um veículo com este RENAVAM.',
      uq_condutor_cnh: 'Já existe um condutor com este número de CNH.',
      uq_condutor_usuario: 'Este usuário já é condutor.',
      uq_setor_nome: 'Já existe um setor com este nome.',
      uq_setor_sigla: 'Já existe um setor com esta sigla.',
      uq_marca_nome_lower: 'Esta marca já está cadastrada.',
      uq_checklist_reserva_tipo: 'Este checklist já foi registrado.',
      uq_aprovacao_reserva_nivel: 'Esta reserva já foi decidida neste nível.',
    };
    return mapa[err.constraint ?? ''] ?? 'Registro duplicado.';
  }
  if (err?.code === '23514') return `Valor inválido (${err.constraint ?? 'regra do banco'}).`;
  if (err?.code === 'P0001' && err.message) return err.message;
  console.error(e);
  return 'Não foi possível concluir a operação. Tente novamente.';
}
