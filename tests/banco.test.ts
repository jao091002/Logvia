// Validações obrigatórias do banco (docs/DER.md, seção 6), rodando os
// scripts reais de db/ num PostgreSQL em memória (PGlite).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite, type Transaction } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

let db: PGlite;
const ano = new Intl.DateTimeFormat('en', { timeZone: 'America/Sao_Paulo', year: 'numeric' }).format(new Date());

beforeAll(async () => {
  db = await PGlite.create({ extensions: { btree_gist } });
  for (const a of ['01_schema.sql', '02_functions.sql', '03_views.sql', '04_seed.sql']) {
    await db.exec(readFileSync(join('db', a), 'utf8'));
  }
}, 120_000);
afterAll(async () => db?.close());

/** Roda em transação e desfaz tudo no fim (cada teste parte do seed). */
async function emTransacao(email: string | null, fn: (tx: Transaction) => Promise<void>) {
  await db.transaction(async (tx) => {
    if (email) {
      await tx.query(`select set_config('app.usuario_id', (select id_usuario::text from usuario where email = $1), true)`, [email]);
    }
    await fn(tx);
    await tx.rollback();
  });
}
async function um<T = Record<string, unknown>>(tx: Transaction | PGlite, sql: string, p: unknown[] = []) {
  return (await tx.query<T>(sql, p)).rows[0];
}
const condutor = (email: string) =>
  `(select c.id_condutor from condutor c join usuario u on u.id_usuario = c.usuario_id where u.email = '${email}')`;
const novaReserva = (email: string, saida: string, retorno: string, km = 100, extra = '') => `
  insert into reserva (condutor_id, data_hora_saida_prevista, data_hora_retorno_previsto, filial_retirada,
    destino_cidade, destino_endereco, distancia_estimada_km, finalidade, descricao_finalidade, qtd_passageiros ${extra ? ', nomes_passageiros' : ''})
  values (${condutor(email)}, ${saida}, ${retorno}, 'Matriz', 'Campinas', 'Rua A, 1', ${km}, 'Visita a cliente', 'Teste',
    ${extra ? `1, '${extra}'` : '0'}) returning id_reserva, numero_reserva, tipo_excecao`;
// Próxima terça-feira, para não cair em fim de semana (RN05)
const terca = (h: string) => `((date_trunc('week', fn_hoje()::timestamp)::date + 8) + time '${h}') at time zone 'America/Sao_Paulo'`;

describe('Validações do banco (docs/DER.md §6)', () => {
  it('1. conformidade de nomes com a seção 10 do SPEC.md: 0 divergências', async () => {
    const spec = readFileSync('SPEC.md', 'utf8');
    const secao10 = spec.slice(spec.indexOf('## 10. Modelo de dados'), spec.indexOf('## 11.'));
    const esperado: string[] = [];
    let tabela = '';
    for (const linha of secao10.split('\n')) {
      const t = linha.match(/^### 10\.\d+ (\w+)/);
      if (t) { tabela = t[1]; continue; }
      const c = linha.match(/^\| (\w+) \|/);
      if (tabela && c && c[1] !== 'Campo') esperado.push(`${tabela}.${c[1]}`);
    }
    expect(esperado.length).toBeGreaterThan(130);
    const { rows } = await db.query<{ col: string }>(
      `select table_name || '.' || column_name as col from information_schema.columns where table_schema = 'public'`);
    const existentes = new Set(rows.map((r) => r.col));
    const faltando = esperado.filter((c) => !existentes.has(c));
    expect(faltando).toEqual([]);
  });

  it('2. condutor com CNH vencida não consegue criar reserva', async () => {
    await emTransacao('paulo@logvia.com.br', async (tx) => {
      await expect(tx.query(novaReserva('paulo@logvia.com.br', terca('08:00'), terca('12:00')))).rejects.toThrow(/RN01/);
    });
  });

  it('3. reserva sobreposta no mesmo veículo dá erro e o veículo some da lista alocável', async () => {
    await emTransacao('fernanda@logvia.com.br', async (tx) => {
      const a = await um<{ id_reserva: number }>(tx, novaReserva('fernanda@logvia.com.br', terca('08:00'), terca('12:00')));
      const b = await um<{ id_reserva: number }>(tx, novaReserva('lucas@logvia.com.br', terca('12:10'), terca('16:00')));
      for (const id of [a.id_reserva, b.id_reserva]) {
        await tx.query(`select set_config('app.usuario_id', (select id_usuario::text from usuario where email = 'gestor@logvia.com.br'), true)`);
        await tx.query(`insert into reserva_aprovacao (reserva_id, nivel, aprovador_id, decisao_aprovacao)
                        values ($1, 1, fn_usuario_atual(), 'Aprovar')`, [id]);
      }
      await tx.query(`select set_config('app.usuario_id', (select id_usuario::text from usuario where email = 'frota@logvia.com.br'), true)`);
      await tx.query(`update reserva set veiculo_id = (select id_veiculo from veiculo where placa = 'QWE4R56'), status_reserva = 'Veículo alocado' where id_reserva = $1`, [a.id_reserva]);
      const lista = await tx.query<{ placa: string }>(
        `select placa from fn_veiculos_alocaveis(${terca('12:10')}, ${terca('16:00')}, 0)`);
      expect(lista.rows.map((r) => r.placa)).not.toContain('QWE4R56');
      await expect(tx.query(`update reserva set veiculo_id = (select id_veiculo from veiculo where placa = 'QWE4R56'), status_reserva = 'Veículo alocado' where id_reserva = $1`, [b.id_reserva]))
        .rejects.toThrow(/ex_reserva_sobreposicao/);
    });
  });

  it('4. reserva de 650 km recebe tipo_excecao = Distância e exige o nível 2', async () => {
    await emTransacao('fernanda@logvia.com.br', async (tx) => {
      const r = await um<{ id_reserva: number; tipo_excecao: string }>(tx, novaReserva('fernanda@logvia.com.br', terca('06:00'), terca('22:00'), 650));
      expect(r.tipo_excecao).toBe('Distância');
      await tx.query(`select set_config('app.usuario_id', (select id_usuario::text from usuario where email = 'gestor@logvia.com.br'), true)`);
      await tx.query(`insert into reserva_aprovacao (reserva_id, nivel, aprovador_id, decisao_aprovacao) values ($1, 1, fn_usuario_atual(), 'Aprovar')`, [r.id_reserva]);
      const s = await um<{ status_reserva: string }>(tx, `select status_reserva from reserva where id_reserva = $1`, [r.id_reserva]);
      expect(s.status_reserva).toBe('Aguardando gerente');
    });
  });

  it('5. veículo com seguro vencido não aparece em vw_veiculo_alocavel', async () => {
    const { rows } = await db.query<{ placa: string }>(`select placa from vw_veiculo_alocavel`);
    expect(rows.map((r) => r.placa)).not.toContain('RIO2A18');
    expect(rows.map((r) => r.placa)).not.toContain('ABC1234'); // em manutenção
  });

  it('6. check-in com km menor que a saída dá erro; avaria cria ocorrência', async () => {
    const insereRetorno = (km: number, avaria: boolean) => `
      insert into checklist_veiculo (reserva_id, tipo, km, nivel_combustivel, check_pneus_ok, check_lataria_ok, check_documento_ok,
        check_equipamentos_ok, check_limpeza_ok, avarias_identificadas, descricao_avaria, observacao, porteiro_id)
      values ((select id_reserva from reserva where status_reserva = 'Em uso'), 'Retorno', ${km}, 'Cheio', true, ${!avaria}, true, true, true,
        ${avaria}, ${avaria ? "'Para-choque amassado'" : 'null'}, ${avaria ? "'Lataria'" : 'null'}, fn_usuario_atual())
      returning id_checklist`;
    await emTransacao('portaria@logvia.com.br', async (tx) => {
      await expect(tx.query(insereRetorno(18000, false))).rejects.toThrow(/RN06/);
    });
    await emTransacao('portaria@logvia.com.br', async (tx) => {
      const antes = await um<{ n: number }>(tx, `select count(*)::int n from ocorrencia where tipo_ocorrencia = 'Avaria'`);
      await tx.query(insereRetorno(18200, true));
      const depois = await um<{ n: number }>(tx, `select count(*)::int n from ocorrencia where tipo_ocorrencia = 'Avaria'`);
      expect(depois.n).toBe(antes.n + 1);
      const r = await um<{ status_reserva: string }>(tx, `select status_reserva from reserva r join checklist_veiculo c on c.reserva_id = r.id_reserva and c.tipo = 'Retorno' and c.km = 18200`);
      expect(r.status_reserva).toBe('Com pendência');
    });
  });

  it('7. multa dentro de uma reserva recebe a reserva e o condutor corretos (RN09)', async () => {
    const o = await um<{ numero_reserva: string; email: string }>(db, `
      select r.numero_reserva, u.email from ocorrencia o join reserva r on r.id_reserva = o.reserva_id
      join condutor c on c.id_condutor = o.condutor_id join usuario u on u.id_usuario = c.usuario_id
      where o.tipo_ocorrencia = 'Multa'`);
    expect(o.numero_reserva).toBe(`RV-${ano}-00001`);
    expect(o.email).toBe('fernanda@logvia.com.br');
  });

  it('8. vw_consumo_medio bate com a conta à mão: (48400 - 48050) / 32 = 10,94 km/l', async () => {
    const c = await um<{ consumo_km_l: string }>(db, `select consumo_km_l from vw_consumo_medio where placa = 'QWE4R56' and mais_recente`);
    expect(Number(c.consumo_km_l)).toBeCloseTo(350 / 32, 2);
  });

  it('9. vw_painel_frota mostra a ocupação semanal de todos os veículos ativos', async () => {
    const n = await um<{ veiculos: number; linhas: number }>(db, `
      select (select count(*)::int from veiculo where status_veiculo <> 'Inativo') veiculos,
             (select count(*)::int from vw_painel_frota where indicador = 'Ocupação semanal') linhas`);
    expect(n.linhas).toBe(n.veiculos);
  });

  it('10. inativar o único Administrador ativo dá erro', async () => {
    await emTransacao('admin@logvia.com.br', async (tx) => {
      await expect(tx.query(`update usuario set status_usuario = 'Inativo' where email = 'admin@logvia.com.br'`))
        .rejects.toThrow(/único Administrador/);
    });
  });

  it('11. numeração RV-AAAA-00001, RV-AAAA-00002 e OC-AAAA-0001', async () => {
    const { rows } = await db.query<{ n: string }>(`select numero_reserva n from reserva order by id_reserva limit 2`);
    expect(rows.map((r) => r.n)).toEqual([`RV-${ano}-00001`, `RV-${ano}-00002`]);
    const o = await um<{ n: string }>(db, `select numero_ocorrencia n from ocorrencia order by id_ocorrencia limit 1`);
    expect(o.n).toBe(`OC-${ano}-0001`);
  });

  it('12. fn_marcar_nao_compareceu() sem usuário grava NULL + "Automático (sistema)"; UPDATE manual sem usuário falha', async () => {
    const { rows } = await db.query<{ usuario_id: number | null; comentario: string }>(
      `select usuario_id, comentario from reserva_historico where status_novo = 'Não compareceu'`);
    expect(rows.length).toBe(2);
    for (const r of rows) {
      expect(r.usuario_id).toBeNull();
      expect(r.comentario).toBe('Automático (sistema)');
    }
    await emTransacao(null, async (tx) => {
      await expect(tx.query(`update reserva set status_reserva = 'Cancelada' where status_reserva = 'Solicitada'`))
        .rejects.toThrow(/sem usuário identificado/);
    });
  });
});

describe('Regras complementares', () => {
  it('T06: fora do seed, a saída exige 2 h de antecedência', async () => {
    await emTransacao('fernanda@logvia.com.br', async (tx) => {
      await expect(tx.query(novaReserva('fernanda@logvia.com.br', `now() + interval '1 hour'`, `now() + interval '3 hours'`)))
        .rejects.toThrow(/2 horas/);
    });
  });

  it('RN11: condutor bloqueado não consegue solicitar', async () => {
    await emTransacao('bruno@logvia.com.br', async (tx) => {
      await expect(tx.query(novaReserva('bruno@logvia.com.br', terca('08:00'), terca('12:00')))).rejects.toThrow(/RN01/);
    });
  });

  it('RN04: passageiros acima da capacidade dão erro na alocação', async () => {
    await emTransacao('lucas@logvia.com.br', async (tx) => {
      const r = await um<{ id_reserva: number }>(tx, novaReserva('lucas@logvia.com.br', terca('08:00'), terca('12:00'), 50, 'Ana Souza'));
      await tx.query(`select set_config('app.usuario_id', (select id_usuario::text from usuario where email = 'gestor@logvia.com.br'), true)`);
      await tx.query(`insert into reserva_aprovacao (reserva_id, nivel, aprovador_id, decisao_aprovacao) values ($1, 1, fn_usuario_atual(), 'Aprovar')`, [r.id_reserva]);
      await tx.query(`select set_config('app.usuario_id', (select id_usuario::text from usuario where email = 'frota@logvia.com.br'), true)`);
      await tx.query(`update reserva set qtd_passageiros = 2, nomes_passageiros = 'Ana; Beto' where id_reserva = $1`, [r.id_reserva]);
      await expect(tx.query(`update reserva set veiculo_id = (select id_veiculo from veiculo where placa = 'BRA2E19'), status_reserva = 'Veículo alocado' where id_reserva = $1`, [r.id_reserva]))
        .rejects.toThrow(/RN04/);
    });
  });

  it('Gestor que solicita: a aprovação vai para o Gerente administrativo', async () => {
    const n = await um<{ n: number }>(db, `
      select count(*)::int n from vw_minhas_pendencias p join usuario u on u.id_usuario = p.usuario_id
      where u.email = 'gerente@logvia.com.br' and p.tipo = 'Aprovar reserva do gestor'`);
    expect(n.n).toBe(1);
    const g = await um<{ pode: boolean }>(db, `
      select fn_pode_aprovar((select max(r.id_reserva) from reserva r where r.condutor_id = ${condutor('gestor@logvia.com.br')}),
                             (select id_usuario from usuario where email = 'gestor@logvia.com.br'), 1) pode`);
    expect(g.pode).toBe(false);
  });

  it('D18: veículo só aceita marca cadastrada e ativa; grava a grafia oficial', async () => {
    await emTransacao('frota@logvia.com.br', async (tx) => {
      const ins = (marca: string, placa: string, renavam: string) => tx.query(`
        insert into veiculo (placa, renavam, marca, modelo, ano_modelo, cor, categoria_veiculo, tipo_combustivel, capacidade_tanque,
          capacidade_passageiros, km_atual, filial_base, vencimento_licenciamento, vencimento_seguro, km_proxima_revisao)
        values ('${placa}', '${renavam}', '${marca}', 'Teste', 2024, 'Azul', 'Hatch', 'Flex', 45, 5, 0, 'Matriz', fn_hoje() + 100, fn_hoje() + 100, 10000)
        returning marca`);
      await tx.query('savepoint s1');
      await expect(ins('Marca Inexistente', 'TST1A11', '99999999901')).rejects.toThrow(/não está cadastrada/);
      await tx.query('rollback to savepoint s1');
      await expect(ins('Peugeot', 'TST1A12', '99999999902')).rejects.toThrow(/inativa/);
      await tx.query('rollback to savepoint s1');
      const r = await ins('  hyundai', 'TST1A13', '99999999903');
      expect((r.rows[0] as { marca: string }).marca).toBe('Hyundai');
    });
  });

  it('D18: renomear a marca atualiza os veículos; inativar não mexe neles', async () => {
    await emTransacao('admin@logvia.com.br', async (tx) => {
      await tx.query(`update marca_veiculo set nome_marca = 'Volkswagen VW' where nome_marca = 'Volkswagen'`);
      const v = await um<{ marca: string }>(tx, `select marca from veiculo where placa = 'LOG1V26'`);
      expect(v.marca).toBe('Volkswagen VW');
      await tx.query(`update marca_veiculo set status_marca = 'Inativo' where nome_marca = 'Fiat'`);
      const n = await um<{ n: number }>(tx, `select count(*)::int n from veiculo where marca = 'Fiat'`);
      expect(n.n).toBe(3);
      await expect(tx.query(`insert into marca_veiculo (nome_marca) values ('FIAT')`)).rejects.toThrow(/uq_marca_nome_lower/);
    });
  });

  it('Seção 5: cancelar sem motivo dá erro', async () => {
    await emTransacao('lucas@logvia.com.br', async (tx) => {
      await expect(tx.query(`update reserva set status_reserva = 'Cancelada' where numero_reserva = 'RV-${ano}-00006'`))
        .rejects.toThrow(/motivo/);
    });
  });
});
