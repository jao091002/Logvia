// Gera o dicionário de dados (Markdown) a partir do próprio banco: tipos, nulos,
// padrões e os COMMENT ON de cada coluna. Uso: node scripts/dicionario.mjs > saida.md
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

const db = new PGlite({ extensions: { btree_gist } });
for (const f of ['00_drop.sql', '01_schema.sql', '02_functions.sql', '03_views.sql']) {
  await db.exec(readFileSync(new URL(`../db/${f}`, import.meta.url), 'utf8'));
}

const tabelas = (await db.query(`
  select c.relname, obj_description(c.oid) descr from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' order by c.oid`)).rows;

const out = [];
for (const t of tabelas) {
  out.push(`### ${t.relname}\n`);
  if (t.descr) out.push(`${t.descr}\n`);
  out.push('| Coluna | Tipo | Nulo | Padrão | Descrição / origem |', '|---|---|---|---|---|');
  const cols = (await db.query(`
    select a.attname, format_type(a.atttypid, a.atttypmod) tipo, not a.attnotnull nulo,
           pg_get_expr(d.adbin, d.adrelid) padrao, a.attidentity, col_description(a.attrelid, a.attnum) descr
    from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    where a.attrelid = $1::regclass and a.attnum > 0 and not a.attisdropped order by a.attnum`, [t.relname])).rows;
  for (const c of cols) {
    const padrao = c.attidentity ? 'identity' : (c.padrao ?? '');
    const cel = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
    out.push(`| ${c.attname} | ${cel(c.tipo)} | ${c.nulo ? 'sim' : 'não'} | ${cel(padrao)} | ${cel(c.descr)} |`);
  }
  out.push('');
}
console.log(out.join('\n'));
await db.close();
