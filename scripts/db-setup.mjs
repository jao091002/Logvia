// Cria o banco do zero: roda db/00_drop.sql … db/04_seed.sql na ordem.
//   npm run db:setup              → usa DATABASE_URL (.env.local) no Neon
//   npm run db:setup -- --local   → usa o PGlite local em ./.pglite (sem Neon)
//   npm run db:setup -- --demo    → recria e já coloca os dados de demonstração (05_demo.sql)
//   npm run db:demo               → só aplica o 05_demo.sql num banco já criado (não apaga nada)
// Atenção: 00_drop.sql APAGA todos os dados.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

for (const f of ['.env.local', '.env']) {
  if (existsSync(f)) process.loadEnvFile(f);
}
const somenteDemo = process.argv.includes('--only-demo');
const arquivos = somenteDemo
  ? ['05_demo.sql']
  : ['00_drop.sql', '01_schema.sql', '02_functions.sql', '03_views.sql', '04_seed.sql',
     ...(process.argv.includes('--demo') ? ['05_demo.sql'] : [])];
const local = process.argv.includes('--local') || !process.env.DATABASE_URL;

if (local) {
  const { PGlite } = await import('@electric-sql/pglite');
  const { btree_gist } = await import('@electric-sql/pglite/contrib/btree_gist');
  const db = await PGlite.create({ dataDir: process.env.PGLITE_DIR || './.pglite', extensions: { btree_gist } });
  for (const a of arquivos) {
    process.stdout.write(`PGlite: ${a} ... `);
    await db.exec(readFileSync(join('db', a), 'utf8'));
    console.log('ok');
  }
  await db.close();
} else {
  const { Pool } = await import('@neondatabase/serverless');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  for (const a of arquivos) {
    process.stdout.write(`Neon: ${a} ... `);
    await pool.query(readFileSync(join('db', a), 'utf8'));
    console.log('ok');
  }
  await pool.end();
}
console.log('Banco pronto. Senha de todos os usuários de teste: Logvia@2026');
