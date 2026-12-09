-- =====================================================================
-- SVC Logvia — 04_seed.sql (dados de teste)
-- Rode logo depois de 00_drop + 01 + 02 + 03 (banco vazio).
-- Senha de TODOS os usuários de teste: Logvia@2026
-- As datas são relativas à semana atual, para o seed continuar coerente
-- em qualquer dia em que for executado.
-- D6: app.modo_seed desliga APENAS a regra das 2 h de antecedência.
-- D4: o seed define app.usuario_id a cada ação, como o app faz.
-- =====================================================================
BEGIN;

SELECT set_config('app.modo_seed', 'on', true);
-- O admin será o usuário 1 (banco vazio). A FK de log_auditoria é deferida
-- e é conferida no COMMIT, quando o usuário 1 já existe.
SELECT set_config('app.usuario_id', '1', true);

-- ---------------------------------------------------------------------
-- Setores (4)
-- ---------------------------------------------------------------------
INSERT INTO setor (nome_setor, sigla_setor, centro_custo) VALUES
  ('Administração', 'ADM', '1000.01'),
  ('Comercial', 'COM', '2000.01'),
  ('Operações', 'OPER', '3000.01'),
  ('Frota e Portaria', 'FROTA', '4000.01');

-- ---------------------------------------------------------------------
-- Usuários (1+ por perfil). Hash bcrypt de "Logvia@2026".
-- ---------------------------------------------------------------------
INSERT INTO usuario (nome_completo, matricula, email, senha_hash, telefone_ramal, setor_id, cargo, perfil_acesso, deve_trocar_senha)
SELECT u.nome, u.mat, u.email, '$2b$10$.hBu/Ij5EdUTjJlC2k5h/uZItehMiIn4UvbZ2WoH12C55xSj/8Oea', u.tel,
       (SELECT id_setor FROM setor WHERE sigla_setor = u.setor), u.cargo, u.perfil, u.trocar
FROM (VALUES
  (1,  'Marina Souza Lima',     '1001', 'admin@logvia.com.br',    '1001',            'ADM',   'Coordenadora de TI',        'Administrador',          false),
  (2,  'Roberto Alves Costa',   '2001', 'gestor@logvia.com.br',   '(11) 98765-1001', 'COM',   'Gerente comercial',         'Gestor',                 false),
  (3,  'Helena Prado Ribeiro',  '1002', 'gerente@logvia.com.br',  '1002',            'ADM',   'Gerente administrativa',    'Gerente administrativo', false),
  (4,  'Diego Martins Rocha',   '4001', 'frota@logvia.com.br',    '4001',            'FROTA', 'Analista de frota',         'Analista de frota',      false),
  (5,  'José Carlos Pereira',   '4002', 'portaria@logvia.com.br', '4002',            'FROTA', 'Porteiro',                  'Portaria',               false),
  (6,  'Fernanda Lima Duarte',  '2002', 'fernanda@logvia.com.br', '(11) 98765-2002', 'COM',   'Executiva de vendas',       'Solicitante',            false),
  (7,  'Lucas Oliveira Santos', '3001', 'lucas@logvia.com.br',    '3001',            'OPER',  'Supervisor de operações',   'Solicitante',            false),
  (8,  'Paulo Henrique Dias',   '3002', 'paulo@logvia.com.br',    '3002',            'OPER',  'Técnico de operações',      'Solicitante',            false),
  (9,  'Bruno Teixeira Gomes',  '2003', 'bruno@logvia.com.br',    '2003',            'COM',   'Vendedor externo',          'Solicitante',            false),
  (10, 'Camila Nunes Ferreira', '3003', 'camila@logvia.com.br',   '3003',            'OPER',  'Assistente de operações',   'Solicitante',            true)
) AS u(ordem, nome, mat, email, tel, setor, cargo, perfil, trocar)
ORDER BY u.ordem;

-- Gestores dos setores (D1: Gestor ou Gerente administrativo)
UPDATE setor SET gestor_id = (SELECT id_usuario FROM usuario WHERE email = 'gestor@logvia.com.br') WHERE sigla_setor IN ('COM', 'OPER');
UPDATE setor SET gestor_id = (SELECT id_usuario FROM usuario WHERE email = 'gerente@logvia.com.br') WHERE sigla_setor IN ('ADM', 'FROTA');

-- ---------------------------------------------------------------------
-- Marcas (D18): as usadas pela frota + algumas comuns; Peugeot inativa.
-- ---------------------------------------------------------------------
INSERT INTO marca_veiculo (nome_marca, status_marca) VALUES
  ('Chevrolet', 'Ativo'), ('Fiat', 'Ativo'), ('Ford', 'Ativo'), ('Honda', 'Ativo'), ('Hyundai', 'Ativo'),
  ('Jeep', 'Ativo'), ('Nissan', 'Ativo'), ('Renault', 'Ativo'), ('Toyota', 'Ativo'), ('Volkswagen', 'Ativo'),
  ('Peugeot', 'Inativo');

-- ---------------------------------------------------------------------
-- Veículos (6): 1 com seguro vencido, 1 com licenciamento vencendo em
-- 20 dias, 1 em manutenção, os demais disponíveis.
-- ---------------------------------------------------------------------
INSERT INTO veiculo (placa, renavam, marca, modelo, ano_modelo, cor, categoria_veiculo, tipo_combustivel,
                     capacidade_tanque, capacidade_passageiros, km_atual, filial_base,
                     vencimento_licenciamento, vencimento_seguro, km_proxima_revisao, status_veiculo) VALUES
  ('RIO2A18', '12345678901', 'Fiat',      'Argo Drive',   2022, 'Branco', 'Hatch',      'Flex',   48, 5, 35210, 'Matriz',   fn_hoje() + 200, fn_hoje() - 5,   40000, 'Disponível'),
  ('LOG1V26', '23456789012', 'Volkswagen','Virtus',       2023, 'Prata',  'Sedã',       'Flex',   52, 5, 18050, 'Matriz',   fn_hoje() + 20,  fn_hoje() + 240, 25000, 'Disponível'),
  ('ABC1234', '34567890123', 'Fiat',      'Strada',       2019, 'Branco', 'Picape',     'Flex',   55, 2, 91200, 'Filial 1', fn_hoje() + 150, fn_hoje() + 120, 95000, 'Em manutenção'),
  ('BRA2E19', '45678901234', 'Fiat',      'Fiorino',      2021, 'Branco', 'Utilitário', 'Flex',   50, 2, 23000, 'Matriz',   fn_hoje() + 300, fn_hoje() + 310, 30000, 'Disponível'),
  ('QWE4R56', '56789012345', 'Toyota',    'Corolla XEi',  2024, 'Preto',  'Sedã',       'Flex',   50, 5, 48000, 'Matriz',   fn_hoje() + 180, fn_hoje() + 90,  49400, 'Disponível'),
  ('MNB7C89', '67890123456', 'Chevrolet', 'S10 LT',       2023, 'Cinza',  'Picape',     'Diesel', 76, 5, 61000, 'Filial 2', fn_hoje() + 220, fn_hoje() + 200, 70000, 'Disponível');

-- ---------------------------------------------------------------------
-- Condutores: 1 com CNH vencida, 1 que será bloqueado pela RN11,
-- 1 com termo não assinado, os demais autorizados.
-- ---------------------------------------------------------------------
INSERT INTO condutor (usuario_id, numero_cnh, categoria_cnh, validade_cnh, arquivo_cnh, termo_assinado, data_termo)
SELECT (SELECT id_usuario FROM usuario WHERE email = c.email), c.cnh, c.cat, c.validade, '/seed/cnh-exemplo.svg', c.termo,
       CASE WHEN c.termo THEN fn_hoje() - 60 END
FROM (VALUES
  ('fernanda@logvia.com.br', '10000000001', 'B',  fn_hoje() + 900, true),
  ('lucas@logvia.com.br',    '10000000002', 'AB', fn_hoje() + 25,  true),   -- CNH vence em 25 dias (alerta)
  ('paulo@logvia.com.br',    '10000000003', 'B',  fn_hoje() - 10,  true),   -- CNH vencida
  ('bruno@logvia.com.br',    '10000000004', 'B',  fn_hoje() + 700, true),   -- será bloqueado (RN11)
  ('camila@logvia.com.br',   '10000000005', 'B',  fn_hoje() + 800, false),  -- termo não assinado
  ('gestor@logvia.com.br',   '10000000006', 'AB', fn_hoje() + 500, true),
  ('frota@logvia.com.br',    '10000000007', 'D',  fn_hoje() + 600, true)
) AS c(email, cnh, cat, validade, termo);

-- ---------------------------------------------------------------------
-- Helpers temporários do seed (pg_temp: somem no fim da sessão)
-- ---------------------------------------------------------------------
CREATE FUNCTION pg_temp.seed_como(p_email text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('app.usuario_id', (SELECT id_usuario::text FROM usuario WHERE email = p_email), true);
$$;

CREATE FUNCTION pg_temp.seed_ts(p_dia date, p_hora text) RETURNS timestamptz LANGUAGE sql AS $$
  SELECT (p_dia + p_hora::time) AT TIME ZONE 'America/Sao_Paulo';
$$;

CREATE FUNCTION pg_temp.seed_reserva(p_email text, p_saida timestamptz, p_retorno timestamptz, p_dist integer,
  p_cidade text, p_endereco text, p_finalidade text, p_desc text, p_qtd integer DEFAULT 0, p_nomes text DEFAULT NULL)
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE v_id bigint;
BEGIN
  PERFORM pg_temp.seed_como(p_email);
  PERFORM set_config('app.comentario', 'Solicitação criada', true);
  INSERT INTO reserva (condutor_id, data_hora_saida_prevista, data_hora_retorno_previsto, filial_retirada,
                       destino_cidade, destino_endereco, distancia_estimada_km, finalidade, descricao_finalidade,
                       categoria_desejada, qtd_passageiros, nomes_passageiros)
  VALUES ((SELECT c.id_condutor FROM condutor c JOIN usuario u ON u.id_usuario = c.usuario_id WHERE u.email = p_email),
          p_saida, p_retorno, 'Matriz', p_cidade, p_endereco, p_dist, p_finalidade, p_desc, 'Indiferente', p_qtd, p_nomes)
  RETURNING id_reserva INTO v_id;
  RETURN v_id;
END $$;

-- Aprova no nível 1 (gestor do setor ou, se o gestor é o solicitante, o gerente)
-- e, se houver exceção (RN05), no nível 2.
CREATE FUNCTION pg_temp.seed_aprovar(p_reserva bigint, p_ate_nivel integer DEFAULT 2) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_aprov bigint;
BEGIN
  SELECT id_usuario INTO v_aprov FROM usuario
   WHERE fn_pode_aprovar(p_reserva, id_usuario, 1) ORDER BY id_usuario LIMIT 1;
  PERFORM set_config('app.usuario_id', v_aprov::text, true);
  INSERT INTO reserva_aprovacao (reserva_id, nivel, aprovador_id, decisao_aprovacao)
  VALUES (p_reserva, 1, v_aprov, 'Aprovar');
  IF p_ate_nivel >= 2 AND (SELECT status_reserva FROM reserva WHERE id_reserva = p_reserva) = 'Aguardando gerente' THEN
    SELECT id_usuario INTO v_aprov FROM usuario
     WHERE fn_pode_aprovar(p_reserva, id_usuario, 2) ORDER BY id_usuario LIMIT 1;
    PERFORM set_config('app.usuario_id', v_aprov::text, true);
    INSERT INTO reserva_aprovacao (reserva_id, nivel, aprovador_id, decisao_aprovacao, justificativa_aprovacao)
    VALUES (p_reserva, 2, v_aprov, 'Aprovar', 'Exceção justificada pela demanda do cliente');
  END IF;
END $$;

CREATE FUNCTION pg_temp.seed_alocar(p_reserva bigint, p_placa text, p_obs text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_temp.seed_como('frota@logvia.com.br');
  PERFORM set_config('app.comentario', 'Veículo ' || p_placa || ' alocado', true);
  UPDATE reserva SET veiculo_id = (SELECT id_veiculo FROM veiculo WHERE placa = p_placa),
                     observacao_frota = p_obs, status_reserva = 'Veículo alocado'
   WHERE id_reserva = p_reserva;
END $$;

CREATE FUNCTION pg_temp.seed_checklist(p_reserva bigint, p_tipo text, p_data timestamptz, p_km integer, p_comb text,
  p_avaria boolean DEFAULT false, p_desc_avaria text DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_id bigint; v_porteiro bigint := (SELECT id_usuario FROM usuario WHERE email = 'portaria@logvia.com.br');
BEGIN
  PERFORM set_config('app.usuario_id', v_porteiro::text, true);
  INSERT INTO checklist_veiculo (reserva_id, tipo, data_hora, km, nivel_combustivel, check_pneus_ok, check_lataria_ok,
                                 check_documento_ok, check_equipamentos_ok, check_limpeza_ok, observacao,
                                 avarias_identificadas, descricao_avaria, porteiro_id)
  VALUES (p_reserva, p_tipo, p_data, p_km, p_comb, true, NOT p_avaria, true, true, true,
          CASE WHEN p_avaria THEN 'Lataria com avaria registrada' END, p_avaria, p_desc_avaria, v_porteiro)
  RETURNING id_checklist INTO v_id;
  INSERT INTO checklist_foto (checklist_id, caminho_arquivo) VALUES
    (v_id, '/seed/foto-frente.svg'), (v_id, '/seed/foto-traseira.svg'),
    (v_id, '/seed/foto-lateral-esquerda.svg'), (v_id, '/seed/foto-lateral-direita.svg');
END $$;

-- ---------------------------------------------------------------------
-- Reservas
-- ---------------------------------------------------------------------
DO $$
DECLARE
  seg date := date_trunc('week', fn_hoje()::timestamp)::date;   -- segunda-feira desta semana
  r1 bigint; r2 bigint; r3 bigint; r4 bigint; r5 bigint; r6 bigint; r7 bigint; r8 bigint; r9 bigint;
  v_corolla bigint := (SELECT id_veiculo FROM veiculo WHERE placa = 'QWE4R56');
  v_fernanda bigint := (SELECT c.id_condutor FROM condutor c JOIN usuario u ON u.id_usuario = c.usuario_id WHERE u.email = 'fernanda@logvia.com.br');
  v_qtd integer;
BEGIN
  -- R1: encerrada, com checklists, 3 abastecimentos (2 de tanque cheio, RN10) e 1 multa (RN09)
  r1 := pg_temp.seed_reserva('fernanda@logvia.com.br', pg_temp.seed_ts(seg - 14, '08:00'), pg_temp.seed_ts(seg - 12, '18:00'),
        320, 'Campinas', 'Av. Norte-Sul, 1500 - Cambuí', 'Visita a cliente', 'Apresentação comercial para cliente de armazenagem');
  PERFORM pg_temp.seed_aprovar(r1);
  PERFORM pg_temp.seed_alocar(r1, 'QWE4R56', 'Retirar a chave na portaria da Matriz.');
  PERFORM pg_temp.seed_checklist(r1, 'Saída', pg_temp.seed_ts(seg - 14, '08:05'), 48000, 'Cheio');
  PERFORM pg_temp.seed_como('fernanda@logvia.com.br');
  INSERT INTO abastecimento (veiculo_id, reserva_id, condutor_id, data_abastecimento, nome_posto, cidade_posto,
                             combustivel_abastecido, litros, valor_total, km_abastecimento, tanque_cheio,
                             cupom_fiscal_arquivo, forma_pagamento) VALUES
    (v_corolla, r1, v_fernanda, pg_temp.seed_ts(seg - 14, '12:00'), 'Posto Bandeirantes', 'Jundiaí',  'Gasolina', 40.00, 239.60, 48050, true,  '/seed/cupom-exemplo.svg', 'Cartão-combustível da empresa'),
    (v_corolla, r1, v_fernanda, pg_temp.seed_ts(seg - 13, '09:00'), 'Posto Cambuí',       'Campinas', 'Gasolina', 15.00,  91.35, 48250, false, '/seed/cupom-exemplo.svg', 'Cartão-combustível da empresa'),
    (v_corolla, r1, v_fernanda, pg_temp.seed_ts(seg - 12, '15:00'), 'Posto Anhanguera',   'Campinas', 'Gasolina', 32.00, 193.28, 48400, true,  '/seed/cupom-exemplo.svg', 'Reembolso');
  PERFORM pg_temp.seed_checklist(r1, 'Retorno', pg_temp.seed_ts(seg - 12, '17:40'), 48420, '3/4');

  -- Multa dentro do período de R1: o trigger RN09 acha a reserva e o condutor
  PERFORM pg_temp.seed_como('frota@logvia.com.br');
  INSERT INTO ocorrencia (tipo_ocorrencia, veiculo_id, data_hora_ocorrencia, numero_auto_infracao,
                          descricao_ocorrencia, valor_ocorrencia)
  VALUES ('Multa', v_corolla, pg_temp.seed_ts(seg - 13, '10:30'), 'A123456789',
          'Excesso de velocidade até 20% acima do limite na Rod. Dom Pedro I.', 130.16);

  -- R2: devolvida com 1/4 de tanque e avaria → Com pendência (RN07) + ocorrência automática (RN08)
  r2 := pg_temp.seed_reserva('lucas@logvia.com.br', pg_temp.seed_ts(seg - 7, '09:00'), pg_temp.seed_ts(seg - 7, '17:00'),
        180, 'Sorocaba', 'Rua da Penha, 200 - Centro', 'Visita a filial', 'Inventário no armazém de Sorocaba');
  PERFORM pg_temp.seed_aprovar(r2);
  PERFORM pg_temp.seed_alocar(r2, 'BRA2E19', NULL);
  PERFORM pg_temp.seed_checklist(r2, 'Saída', pg_temp.seed_ts(seg - 7, '09:10'), 23000, '3/4');
  PERFORM pg_temp.seed_checklist(r2, 'Retorno', pg_temp.seed_ts(seg - 7, '16:50'), 23180, '1/4', true,
                                 'Risco na porta traseira direita.');

  -- R7 e R8: Bruno não compareceu duas vezes → RN11 bloqueia por 15 dias
  r7 := pg_temp.seed_reserva('bruno@logvia.com.br', pg_temp.seed_ts(seg - 6, '08:00'), pg_temp.seed_ts(seg - 6, '12:00'),
        40, 'Guarulhos', 'Rod. Hélio Smidt, s/n', 'Visita a cliente', 'Reunião com cliente no aeroporto');
  PERFORM pg_temp.seed_aprovar(r7);
  PERFORM pg_temp.seed_alocar(r7, 'LOG1V26', NULL);
  r8 := pg_temp.seed_reserva('bruno@logvia.com.br', pg_temp.seed_ts(seg - 5, '08:00'), pg_temp.seed_ts(seg - 5, '12:00'),
        35, 'Osasco', 'Av. dos Autonomistas, 1000', 'Serviço bancário/cartório', 'Reconhecimento de firma');
  PERFORM pg_temp.seed_aprovar(r8);
  PERFORM pg_temp.seed_alocar(r8, 'LOG1V26', NULL);
  -- Rotina diária, como o cron faz: sem usuário logado (D2)
  PERFORM set_config('app.usuario_id', '', true);
  v_qtd := fn_marcar_nao_compareceu();

  -- R3: 650 km → exceção "Distância", aprovada pelo gestor e aguardando o gerente (RN05)
  r3 := pg_temp.seed_reserva('fernanda@logvia.com.br', pg_temp.seed_ts(seg + 8, '06:00'), pg_temp.seed_ts(seg + 8, '22:00'),
        650, 'Belo Horizonte', 'Av. Afonso Pena, 3000 - Funcionários', 'Visita a cliente', 'Visita técnica a centro de distribuição');
  PERFORM pg_temp.seed_aprovar(r3, 1);

  -- R4: fim de semana → exceção "Fim de semana", aguardando o gestor
  r4 := pg_temp.seed_reserva('lucas@logvia.com.br', pg_temp.seed_ts(seg + 12, '08:00'), pg_temp.seed_ts(seg + 12, '18:00'),
        120, 'Santos', 'Av. Conselheiro Nébias, 500', 'Treinamento', 'Treinamento de segurança no porto',
        1, 'Ana Beatriz Moura');

  -- R5: alocada para a próxima segunda
  r5 := pg_temp.seed_reserva('lucas@logvia.com.br', pg_temp.seed_ts(seg + 7, '08:00'), pg_temp.seed_ts(seg + 7, '17:00'),
        90, 'Jundiaí', 'Av. Jundiaí, 1200', 'Visita a filial', 'Auditoria de estoque', 2, 'Rafael Lima; Sônia Costa');
  PERFORM pg_temp.seed_aprovar(r5);
  PERFORM pg_temp.seed_alocar(r5, 'MNB7C89', 'Picape com caçamba vazia; levar EPI.');

  -- R6: em uso agora (check-out há 50 min)
  r6 := pg_temp.seed_reserva('fernanda@logvia.com.br', now() - interval '1 hour', now() + interval '5 hours',
        110, 'São José dos Campos', 'Av. Cassiano Ricardo, 600', 'Visita a cliente', 'Reunião de renovação de contrato');
  PERFORM pg_temp.seed_aprovar(r6);
  PERFORM pg_temp.seed_alocar(r6, 'LOG1V26', NULL);
  PERFORM pg_temp.seed_checklist(r6, 'Saída', now() - interval '50 minutes', 18050, 'Cheio');

  -- R9: o próprio gestor solicita → a aprovação sobe para o Gerente administrativo
  r9 := pg_temp.seed_reserva('gestor@logvia.com.br', pg_temp.seed_ts(seg + 9, '09:00'), pg_temp.seed_ts(seg + 9, '15:00'),
        60, 'Jundiaí', 'Rua do Retiro, 300', 'Visita a cliente', 'Negociação de contrato anual');
END $$;

COMMIT;
