-- =====================================================================
-- SVC Logvia — 05_demo.sql (dados extras para demonstração)
-- Rode DEPOIS do 04_seed.sql:  npm run db:demo  (ou: npm run db:setup -- --demo, que recria tudo)
-- Tudo passa pelos mesmos triggers do sistema (RN01–RN11, km, combustível,
-- aprovações, histórico, notificações e auditoria). Datas relativas a hoje.
-- Não roda duas vezes: se os usuários de demonstração já existem, para.
-- Senha dos usuários novos: Logvia@2026
-- =====================================================================
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM usuario WHERE email = 'admin@logvia.com.br') THEN
    RAISE EXCEPTION 'Rode antes o 04_seed.sql (usuário admin@logvia.com.br não encontrado).';
  END IF;
  IF EXISTS (SELECT 1 FROM usuario WHERE email = 'aline@logvia.com.br') THEN
    RAISE EXCEPTION 'Os dados de demonstração (05_demo.sql) já foram aplicados neste banco.';
  END IF;
END $$;

SELECT set_config('app.modo_seed', 'on', true);
SELECT set_config('app.usuario_id', (SELECT id_usuario::text FROM usuario WHERE email = 'admin@logvia.com.br'), true);

-- ---------------------------------------------------------------------
-- Mais 4 colaboradores com CNH (todos autorizados)
-- ---------------------------------------------------------------------
INSERT INTO usuario (nome_completo, matricula, email, senha_hash, telefone_ramal, setor_id, cargo, perfil_acesso, deve_trocar_senha)
SELECT u.nome, u.mat, u.email, '$2b$10$.hBu/Ij5EdUTjJlC2k5h/uZItehMiIn4UvbZ2WoH12C55xSj/8Oea', u.tel,
       (SELECT id_setor FROM setor WHERE sigla_setor = u.setor), u.cargo, 'Solicitante', false
FROM (VALUES
  ('Aline Cardoso Mota',   '2004', 'aline@logvia.com.br',   '(11) 98765-2004', 'COM',  'Executiva de contas'),
  ('Rafael Souza Pinto',   '3004', 'rafael@logvia.com.br',  '(11) 98765-3004', 'OPER', 'Coordenador de logística'),
  ('Tatiane Ramos Vieira', '1003', 'tatiane@logvia.com.br', '1003',            'ADM',  'Analista financeira'),
  ('Gustavo Moreira Lopes','3005', 'gustavo@logvia.com.br', '3005',            'OPER', 'Técnico de manutenção')
) AS u(nome, mat, email, tel, setor, cargo);

INSERT INTO condutor (usuario_id, numero_cnh, categoria_cnh, validade_cnh, arquivo_cnh, termo_assinado, data_termo)
SELECT (SELECT id_usuario FROM usuario WHERE email = c.email), c.cnh, c.cat, fn_hoje() + c.dias, '/seed/cnh-exemplo.svg', true, fn_hoje() - 90
FROM (VALUES
  ('aline@logvia.com.br',   '10000000008', 'B',  1200),
  ('rafael@logvia.com.br',  '10000000009', 'AB',  950),
  ('tatiane@logvia.com.br', '10000000010', 'B',  1500),
  ('gustavo@logvia.com.br', '10000000011', 'D',   700)
) AS c(email, cnh, cat, dias);

-- ---------------------------------------------------------------------
-- Mais 5 veículos (o Versa termina perto da revisão: aparece no alerta)
-- ---------------------------------------------------------------------
INSERT INTO veiculo (placa, renavam, marca, modelo, ano_modelo, cor, categoria_veiculo, tipo_combustivel,
                     capacidade_tanque, capacidade_passageiros, km_atual, filial_base,
                     vencimento_licenciamento, vencimento_seguro, km_proxima_revisao, status_veiculo) VALUES
  ('HBD3F45', '71234567890', 'Hyundai',    'HB20 Comfort',   2024, 'Azul',   'Hatch',  'Flex',   50, 5, 12000, 'Matriz',   fn_hoje() + 260, fn_hoje() + 280, 20000, 'Disponível'),
  ('RNT5G67', '72234567890', 'Renault',    'Logan Zen',      2023, 'Branco', 'Sedã',   'Flex',   50, 5, 30500, 'Filial 1', fn_hoje() + 190, fn_hoje() + 170, 40000, 'Disponível'),
  ('FRD8H90', '73234567890', 'Ford',       'Ranger XLS',     2022, 'Prata',  'Picape', 'Diesel', 80, 5, 54000, 'Filial 2', fn_hoje() + 140, fn_hoje() + 330, 60000, 'Disponível'),
  ('NSV1K23', '74234567890', 'Nissan',     'Versa Advance',  2024, 'Cinza',  'Sedã',   'Flex',   41, 5,  8000, 'Matriz',   fn_hoje() + 310, fn_hoje() + 300, 10000, 'Disponível'),
  ('VWX2M34', '75234567890', 'Volkswagen', 'Saveiro Robust', 2023, 'Branco', 'Picape', 'Flex',   55, 2, 41000, 'Filial 1', fn_hoje() + 230, fn_hoje() + 210, 50000, 'Disponível');

-- ---------------------------------------------------------------------
-- Helpers temporários (pg_temp: somem no fim da sessão)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION pg_temp.demo_como(p_email text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('app.usuario_id', (SELECT id_usuario::text FROM usuario WHERE email = p_email), true);
$$;

CREATE OR REPLACE FUNCTION pg_temp.demo_ts(p_dia date, p_hora text) RETURNS timestamptz LANGUAGE sql AS $$
  SELECT (p_dia + p_hora::time) AT TIME ZONE 'America/Sao_Paulo';
$$;

CREATE OR REPLACE FUNCTION pg_temp.demo_reserva(p_email text, p_saida timestamptz, p_retorno timestamptz, p_dist integer,
  p_cidade text, p_endereco text, p_finalidade text, p_desc text, p_qtd integer DEFAULT 0, p_nomes text DEFAULT NULL,
  p_categoria text DEFAULT 'Indiferente', p_filial text DEFAULT 'Matriz')
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE v_id bigint;
BEGIN
  PERFORM pg_temp.demo_como(p_email);
  PERFORM set_config('app.comentario', 'Solicitação criada', true);
  INSERT INTO reserva (condutor_id, data_hora_saida_prevista, data_hora_retorno_previsto, filial_retirada,
                       destino_cidade, destino_endereco, distancia_estimada_km, finalidade, descricao_finalidade,
                       categoria_desejada, qtd_passageiros, nomes_passageiros)
  VALUES ((SELECT c.id_condutor FROM condutor c JOIN usuario u ON u.id_usuario = c.usuario_id WHERE u.email = p_email),
          p_saida, p_retorno, p_filial, p_cidade, p_endereco, p_dist, p_finalidade, p_desc, p_categoria, p_qtd, p_nomes)
  RETURNING id_reserva INTO v_id;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.demo_aprovar(p_reserva bigint, p_ate_nivel integer DEFAULT 2) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_aprov bigint;
BEGIN
  SELECT id_usuario INTO v_aprov FROM usuario WHERE fn_pode_aprovar(p_reserva, id_usuario, 1) ORDER BY id_usuario LIMIT 1;
  PERFORM set_config('app.usuario_id', v_aprov::text, true);
  INSERT INTO reserva_aprovacao (reserva_id, nivel, aprovador_id, decisao_aprovacao) VALUES (p_reserva, 1, v_aprov, 'Aprovar');
  IF p_ate_nivel >= 2 AND (SELECT status_reserva FROM reserva WHERE id_reserva = p_reserva) = 'Aguardando gerente' THEN
    SELECT id_usuario INTO v_aprov FROM usuario WHERE fn_pode_aprovar(p_reserva, id_usuario, 2) ORDER BY id_usuario LIMIT 1;
    PERFORM set_config('app.usuario_id', v_aprov::text, true);
    INSERT INTO reserva_aprovacao (reserva_id, nivel, aprovador_id, decisao_aprovacao, justificativa_aprovacao)
    VALUES (p_reserva, 2, v_aprov, 'Aprovar', 'Exceção justificada pela necessidade da operação');
  END IF;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.demo_reprovar(p_reserva bigint, p_motivo text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_aprov bigint;
BEGIN
  SELECT id_usuario INTO v_aprov FROM usuario WHERE fn_pode_aprovar(p_reserva, id_usuario, 1) ORDER BY id_usuario LIMIT 1;
  PERFORM set_config('app.usuario_id', v_aprov::text, true);
  INSERT INTO reserva_aprovacao (reserva_id, nivel, aprovador_id, decisao_aprovacao, justificativa_aprovacao)
  VALUES (p_reserva, 1, v_aprov, 'Reprovar', p_motivo);
END $$;

CREATE OR REPLACE FUNCTION pg_temp.demo_alocar(p_reserva bigint, p_placa text, p_obs text DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_temp.demo_como('frota@logvia.com.br');
  PERFORM set_config('app.comentario', 'Veículo ' || p_placa || ' alocado', true);
  UPDATE reserva SET veiculo_id = (SELECT id_veiculo FROM veiculo WHERE placa = p_placa),
                     observacao_frota = p_obs, status_reserva = 'Veículo alocado'
   WHERE id_reserva = p_reserva;
END $$;

-- Muda o status com motivo (cancelar, sem veículo, encerrar pendência), como o usuário faria na tela.
CREATE OR REPLACE FUNCTION pg_temp.demo_status(p_reserva bigint, p_email text, p_status text, p_motivo text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_temp.demo_como(p_email);
  PERFORM set_config('app.comentario', p_motivo, true);
  UPDATE reserva SET status_reserva = p_status WHERE id_reserva = p_reserva;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.demo_checklist(p_reserva bigint, p_tipo text, p_data timestamptz, p_km integer, p_comb text,
  p_avaria text DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_id bigint; v_porteiro bigint := (SELECT id_usuario FROM usuario WHERE email = 'portaria@logvia.com.br');
BEGIN
  PERFORM set_config('app.usuario_id', v_porteiro::text, true);
  INSERT INTO checklist_veiculo (reserva_id, tipo, data_hora, km, nivel_combustivel, check_pneus_ok, check_lataria_ok,
                                 check_documento_ok, check_equipamentos_ok, check_limpeza_ok, observacao,
                                 avarias_identificadas, descricao_avaria, porteiro_id)
  VALUES (p_reserva, p_tipo, p_data, p_km, p_comb, true, p_avaria IS NULL, true, true, true,
          CASE WHEN p_avaria IS NOT NULL THEN 'Lataria com avaria registrada' END, p_avaria IS NOT NULL, p_avaria, v_porteiro)
  RETURNING id_checklist INTO v_id;
  INSERT INTO checklist_foto (checklist_id, caminho_arquivo) VALUES
    (v_id, '/seed/foto-frente.svg'), (v_id, '/seed/foto-traseira.svg'),
    (v_id, '/seed/foto-lateral-esquerda.svg'), (v_id, '/seed/foto-lateral-direita.svg');
END $$;

-- Viagem completa: pedido → aprovação → alocação → check-out → check-in.
CREATE OR REPLACE FUNCTION pg_temp.demo_viagem(p_email text, p_placa text, p_saida timestamptz, p_retorno timestamptz,
  p_dist integer, p_cidade text, p_endereco text, p_finalidade text, p_desc text, p_comb_retorno text,
  p_avaria text DEFAULT NULL, p_qtd integer DEFAULT 0, p_nomes text DEFAULT NULL) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE v_id bigint; v_km integer;
BEGIN
  v_id := pg_temp.demo_reserva(p_email, p_saida, p_retorno, p_dist, p_cidade, p_endereco, p_finalidade, p_desc, p_qtd, p_nomes,
                               'Indiferente', (SELECT filial_base FROM veiculo WHERE placa = p_placa));
  PERFORM pg_temp.demo_aprovar(v_id);
  PERFORM pg_temp.demo_alocar(v_id, p_placa);
  SELECT km_atual INTO v_km FROM veiculo WHERE placa = p_placa;
  PERFORM pg_temp.demo_checklist(v_id, 'Saída', p_saida + interval '5 minutes', v_km, 'Cheio');
  PERFORM pg_temp.demo_checklist(v_id, 'Retorno', p_retorno - interval '10 minutes', v_km + p_dist, p_comb_retorno, p_avaria);
  RETURN v_id;
END $$;

-- Abastecimento lançado pelo próprio condutor; km contado a partir do check-out.
CREATE OR REPLACE FUNCTION pg_temp.demo_abast(p_reserva bigint, p_quando timestamptz, p_posto text, p_cidade text, p_comb text,
  p_litros numeric, p_preco numeric, p_km_rodados integer, p_cheio boolean, p_pagamento text DEFAULT 'Cartão-combustível da empresa')
RETURNS void LANGUAGE plpgsql AS $$
DECLARE r record; v_km integer;
BEGIN
  SELECT * INTO r FROM reserva WHERE id_reserva = p_reserva;
  SELECT km INTO v_km FROM checklist_veiculo WHERE reserva_id = p_reserva AND tipo = 'Saída';
  PERFORM set_config('app.usuario_id', (SELECT usuario_id::text FROM condutor WHERE id_condutor = r.condutor_id), true);
  INSERT INTO abastecimento (veiculo_id, reserva_id, condutor_id, data_abastecimento, nome_posto, cidade_posto,
                             combustivel_abastecido, litros, valor_total, km_abastecimento, tanque_cheio,
                             cupom_fiscal_arquivo, forma_pagamento)
  VALUES (r.veiculo_id, p_reserva, r.condutor_id, p_quando, p_posto, p_cidade, p_comb, p_litros,
          round(p_litros * p_preco, 2), v_km + p_km_rodados, p_cheio, '/seed/cupom-exemplo.svg', p_pagamento);
END $$;

-- Ocorrência registrada pela frota; o RN09 encontra a reserva e o condutor pela data/hora.
CREATE OR REPLACE FUNCTION pg_temp.demo_ocorrencia(p_tipo text, p_placa text, p_quando timestamptz, p_desc text,
  p_valor numeric, p_auto text DEFAULT NULL, p_boletim text DEFAULT NULL) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE v_id bigint;
BEGIN
  PERFORM pg_temp.demo_como('frota@logvia.com.br');
  INSERT INTO ocorrencia (tipo_ocorrencia, veiculo_id, data_hora_ocorrencia, numero_auto_infracao, numero_boletim,
                          descricao_ocorrencia, valor_ocorrencia)
  VALUES (p_tipo, (SELECT id_veiculo FROM veiculo WHERE placa = p_placa), p_quando, p_auto, p_boletim, p_desc, p_valor)
  RETURNING id_ocorrencia INTO v_id;
  RETURN v_id;
END $$;

-- Andamento da ocorrência: tratativa da frota e ciência do condutor.
CREATE OR REPLACE FUNCTION pg_temp.demo_ocorrencia_andamento(p_id bigint, p_status text, p_ciencia boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ciencia THEN
    PERFORM set_config('app.usuario_id', (SELECT c.usuario_id::text FROM ocorrencia o JOIN condutor c ON c.id_condutor = o.condutor_id
                                           WHERE o.id_ocorrencia = p_id), true);
    UPDATE ocorrencia SET ciencia_condutor = true WHERE id_ocorrencia = p_id;
  END IF;
  IF p_status <> 'Aberta' THEN
    PERFORM pg_temp.demo_como('frota@logvia.com.br');
    UPDATE ocorrencia SET status_ocorrencia = p_status WHERE id_ocorrencia = p_id;
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- Movimento das últimas 8 semanas, desta semana e das próximas
-- ---------------------------------------------------------------------
DO $$
DECLARE
  seg date := date_trunc('week', fn_hoje()::timestamp)::date;   -- segunda-feira desta semana
  r bigint; o bigint;
BEGIN
  -- ===== Histórico (encerradas, com abastecimentos e ocorrências) =====
  r := pg_temp.demo_viagem('aline@logvia.com.br', 'HBD3F45', pg_temp.demo_ts(seg - 56, '08:00'), pg_temp.demo_ts(seg - 56, '18:00'),
       210, 'Campinas', 'Rua Barão de Jaguara, 900 - Centro', 'Visita a cliente', 'Reunião trimestral com cliente de varejo', '3/4');
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 56, '15:30'), 'Posto Shell Anhanguera', 'Campinas', 'Etanol', 32, 4.29, 160, true);

  r := pg_temp.demo_viagem('rafael@logvia.com.br', 'FRD8H90', pg_temp.demo_ts(seg - 55, '07:30'), pg_temp.demo_ts(seg - 54, '19:00'),
       430, 'Ribeirão Preto', 'Av. Presidente Vargas, 2100', 'Visita a filial', 'Implantação do novo processo de expedição', '1/2', NULL,
       1, 'Marcos Antunes');
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 55, '11:00'), 'Posto Graal Bandeirantes', 'Limeira', 'Diesel', 38, 6.09, 190, true);
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 54, '16:30'), 'Posto Ipiranga Anhanguera', 'Pirassununga', 'Diesel', 30, 6.15, 380, true);

  r := pg_temp.demo_viagem('tatiane@logvia.com.br', 'NSV1K23', pg_temp.demo_ts(seg - 52, '09:00'), pg_temp.demo_ts(seg - 52, '16:00'),
       60, 'Barueri', 'Al. Rio Negro, 500 - Alphaville', 'Serviço bancário/cartório', 'Registro de contrato em cartório', 'Cheio');

  r := pg_temp.demo_viagem('gustavo@logvia.com.br', 'VWX2M34', pg_temp.demo_ts(seg - 49, '08:00'), pg_temp.demo_ts(seg - 49, '17:30'),
       140, 'Mogi das Cruzes', 'Av. Vereador Narciso Yague Guimarães, 1000', 'Visita a filial', 'Manutenção das empilhadeiras', 'Cheio',
       NULL, 1, 'Júlio Barros');
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 49, '16:45'), 'Posto BR Mogi', 'Mogi das Cruzes', 'Gasolina', 14, 6.19, 135, true);

  r := pg_temp.demo_viagem('fernanda@logvia.com.br', 'MNB7C89', pg_temp.demo_ts(seg - 48, '08:00'), pg_temp.demo_ts(seg - 48, '18:00'),
       260, 'São José dos Campos', 'Av. São João, 2200 - Jardim Esplanada', 'Visita a cliente', 'Proposta de transporte dedicado', '1/2');
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 48, '13:00'), 'Posto Dutra Km 150', 'São José dos Campos', 'Diesel', 25, 6.09, 130, false);

  -- Exceção de distância (RN05): aprovada pelo gestor e pela gerente
  r := pg_temp.demo_viagem('gestor@logvia.com.br', 'RNT5G67', pg_temp.demo_ts(seg - 46, '06:00'), pg_temp.demo_ts(seg - 45, '21:00'),
       870, 'Rio de Janeiro', 'Av. Rio Branco, 1 - Centro', 'Visita a cliente', 'Negociação de contrato com operadora portuária', '1/2');
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 46, '10:30'), 'Posto Graal Resende', 'Resende', 'Gasolina', 36, 6.29, 380, true);
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 45, '15:00'), 'Posto Shell Dutra', 'Barra Mansa', 'Gasolina', 34, 6.35, 780, true, 'Reembolso');

  r := pg_temp.demo_viagem('lucas@logvia.com.br', 'HBD3F45', pg_temp.demo_ts(seg - 42, '08:00'), pg_temp.demo_ts(seg - 42, '12:00'),
       50, 'Guarulhos', 'Rod. Presidente Dutra, Km 225', 'Treinamento', 'Curso de direção defensiva', 'Cheio');

  r := pg_temp.demo_viagem('aline@logvia.com.br', 'NSV1K23', pg_temp.demo_ts(seg - 41, '09:00'), pg_temp.demo_ts(seg - 41, '18:00'),
       180, 'Sorocaba', 'Av. Dom Aguirre, 3000', 'Visita a cliente', 'Visita técnica ao centro de distribuição', '3/4');
  o := pg_temp.demo_ocorrencia('Multa', 'NSV1K23', pg_temp.demo_ts(seg - 41, '10:12'),
       'Estacionar em local proibido na Av. Dom Aguirre.', 195.23, 'S987654321');
  PERFORM pg_temp.demo_ocorrencia_andamento(o, 'Concluída', true);

  -- Fim de semana (RN05) e devolução com 1/4 de tanque (RN07) → pendência resolvida pela frota
  r := pg_temp.demo_viagem('rafael@logvia.com.br', 'FRD8H90', pg_temp.demo_ts(seg - 37, '08:00'), pg_temp.demo_ts(seg - 37, '18:00'),
       300, 'Santos', 'Av. Mário Covas, 300 - Porto', 'Treinamento', 'Treinamento de segurança no terminal portuário', '1/4');
  PERFORM pg_temp.demo_status(r, 'frota@logvia.com.br', 'Encerrada', 'Pendência resolvida: veículo abastecido pela frota e valor descontado.');

  r := pg_temp.demo_viagem('gustavo@logvia.com.br', 'MNB7C89', pg_temp.demo_ts(seg - 35, '08:00'), pg_temp.demo_ts(seg - 35, '17:00'),
       200, 'Jundiaí', 'Av. Antônio Frederico Ozanam, 1000', 'Visita a filial', 'Troca de peças da esteira', 'Cheio',
       NULL, 2, 'Júlio Barros; Ana Paula Reis');
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 35, '16:30'), 'Posto Castelo', 'Jundiaí', 'Diesel', 24, 6.05, 195, true);

  r := pg_temp.demo_viagem('frota@logvia.com.br', 'RNT5G67', pg_temp.demo_ts(seg - 34, '07:00'), pg_temp.demo_ts(seg - 32, '19:00'),
       520, 'Bauru', 'Av. Nações Unidas, 4000', 'Visita a filial', 'Vistoria da frota da filial de Bauru', '1/2');
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 34, '11:00'), 'Posto Castello Branco', 'Botucatu', 'Etanol', 40, 4.19, 230, true);
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 32, '14:00'), 'Posto Bauru Centro', 'Bauru', 'Etanol', 38, 4.25, 470, true);

  r := pg_temp.demo_viagem('tatiane@logvia.com.br', 'HBD3F45', pg_temp.demo_ts(seg - 31, '09:00'), pg_temp.demo_ts(seg - 31, '15:00'),
       70, 'São Paulo', 'Av. Paulista, 1000 - Bela Vista', 'Serviço bancário/cartório', 'Assinatura de contrato de financiamento', 'Cheio');

  -- Avaria no check-in (RN08): ocorrência automática; pendência encerrada depois do conserto
  r := pg_temp.demo_viagem('fernanda@logvia.com.br', 'NSV1K23', pg_temp.demo_ts(seg - 28, '08:00'), pg_temp.demo_ts(seg - 28, '18:00'),
       230, 'Campinas', 'Av. Norte-Sul, 1500 - Cambuí', 'Visita a cliente', 'Apresentação de proposta comercial', '3/4',
       'Para-choque dianteiro amassado após manobra no estacionamento do cliente.');
  SELECT id_ocorrencia INTO o FROM ocorrencia WHERE reserva_id = r AND tipo_ocorrencia = 'Avaria';
  PERFORM pg_temp.demo_como('frota@logvia.com.br');
  UPDATE ocorrencia SET valor_ocorrencia = 850.00 WHERE id_ocorrencia = o;
  PERFORM pg_temp.demo_ocorrencia_andamento(o, 'Concluída', true);
  PERFORM pg_temp.demo_status(r, 'frota@logvia.com.br', 'Encerrada', 'Pendência resolvida: para-choque reparado na oficina credenciada.');

  r := pg_temp.demo_viagem('lucas@logvia.com.br', 'VWX2M34', pg_temp.demo_ts(seg - 27, '08:00'), pg_temp.demo_ts(seg - 27, '17:00'),
       120, 'Atibaia', 'Rua José Lucas, 500', 'Visita a filial', 'Coleta de material para inventário', '3/4');

  r := pg_temp.demo_viagem('aline@logvia.com.br', 'MNB7C89', pg_temp.demo_ts(seg - 25, '08:00'), pg_temp.demo_ts(seg - 25, '18:00'),
       310, 'Taubaté', 'Av. Independência, 800', 'Visita a cliente', 'Visita a cliente do setor automotivo', '1/2');
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 25, '12:30'), 'Posto Dutra Km 110', 'Taubaté', 'Diesel', 30, 6.12, 150, true);

  -- Sinistro (com boletim) durante a viagem; avaria no retorno; ocorrência em tratativa
  r := pg_temp.demo_viagem('gustavo@logvia.com.br', 'RNT5G67', pg_temp.demo_ts(seg - 21, '09:00'), pg_temp.demo_ts(seg - 21, '17:00'),
       160, 'Itu', 'Rua Paula Souza, 200 - Centro', 'Visita a filial', 'Instalação de equipamentos no armazém', '3/4',
       'Lanterna traseira quebrada e risco no para-lama (colisão leve em semáforo).');
  o := pg_temp.demo_ocorrencia('Sinistro', 'RNT5G67', pg_temp.demo_ts(seg - 21, '13:20'),
       'Colisão traseira leve em semáforo na Rod. Castello Branco; terceiro identificado, sem feridos.', 3200.00, NULL, 'BO-2026-118734');
  PERFORM pg_temp.demo_ocorrencia_andamento(o, 'Em tratativa', true);
  PERFORM pg_temp.demo_status(r, 'frota@logvia.com.br', 'Encerrada', 'Pendência encaminhada para o seguro (sinistro em tratativa).');

  r := pg_temp.demo_viagem('rafael@logvia.com.br', 'HBD3F45', pg_temp.demo_ts(seg - 20, '07:00'), pg_temp.demo_ts(seg - 19, '19:00'),
       380, 'Ribeirão Preto', 'Av. Presidente Vargas, 2100', 'Visita a filial', 'Auditoria de processos', '1/2');
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 20, '11:00'), 'Posto Graal Bandeirantes', 'Limeira', 'Etanol', 36, 4.39, 180, true);
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 19, '15:00'), 'Posto Ipiranga Anhanguera', 'Pirassununga', 'Etanol', 33, 4.35, 360, true);

  r := pg_temp.demo_viagem('gestor@logvia.com.br', 'NSV1K23', pg_temp.demo_ts(seg - 17, '08:00'), pg_temp.demo_ts(seg - 17, '18:00'),
       240, 'Campinas', 'Rod. Santos Dumont, Km 66 - Viracopos', 'Visita a cliente', 'Reunião com cliente de carga aérea', 'Cheio');
  o := pg_temp.demo_ocorrencia('Multa', 'NSV1K23', pg_temp.demo_ts(seg - 17, '09:40'),
       'Excesso de velocidade até 20% acima do limite na Rod. dos Bandeirantes.', 130.16, 'A555123987');
  PERFORM pg_temp.demo_ocorrencia_andamento(o, 'Em tratativa', true);
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 17, '17:00'), 'Posto Shell Viracopos', 'Campinas', 'Gasolina', 25, 6.25, 235, true, 'Reembolso');

  r := pg_temp.demo_viagem('tatiane@logvia.com.br', 'FRD8H90', pg_temp.demo_ts(seg - 14, '08:00'), pg_temp.demo_ts(seg - 14, '17:00'),
       90, 'Barueri', 'Al. Rio Negro, 500 - Alphaville', 'Outro', 'Transporte de mobiliário para o escritório', 'Cheio');

  r := pg_temp.demo_viagem('lucas@logvia.com.br', 'MNB7C89', pg_temp.demo_ts(seg - 13, '06:00'), pg_temp.demo_ts(seg - 12, '20:00'),
       560, 'Presidente Prudente', 'Av. Washington Luiz, 1500', 'Visita a filial', 'Abertura do novo ponto de apoio', '1/2',
       NULL, 1, 'Paulo Henrique Dias');
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 13, '10:00'), 'Posto Castello Branco', 'Avaré', 'Diesel', 40, 6.10, 260, true);
  PERFORM pg_temp.demo_abast(r, pg_temp.demo_ts(seg - 12, '14:00'), 'Posto Raposo Tavares', 'Ourinhos', 'Diesel', 38, 6.18, 520, true);

  r := pg_temp.demo_viagem('fernanda@logvia.com.br', 'HBD3F45', pg_temp.demo_ts(seg - 11, '08:00'), pg_temp.demo_ts(seg - 11, '18:00'),
       200, 'Sorocaba', 'Av. Dom Aguirre, 3000', 'Visita a cliente', 'Renovação de contrato de armazenagem', '1/2');

  r := pg_temp.demo_viagem('aline@logvia.com.br', 'RNT5G67', pg_temp.demo_ts(seg - 6, '08:00'), pg_temp.demo_ts(seg - 6, '18:00'),
       150, 'Santos', 'Rua XV de Novembro, 100 - Centro', 'Visita a cliente', 'Visita a despachante aduaneiro', '3/4');
  -- Multa ainda sem ciência da condutora: aparece como pendência para ela
  o := pg_temp.demo_ocorrencia('Multa', 'RNT5G67', pg_temp.demo_ts(seg - 6, '11:05'),
       'Avançar sinal vermelho na Av. Ana Costa.', 293.47, 'B246813579');

  r := pg_temp.demo_viagem('gustavo@logvia.com.br', 'NSV1K23', pg_temp.demo_ts(seg - 4, '08:00'), pg_temp.demo_ts(seg - 4, '17:00'),
       210, 'Campinas', 'Av. John Boyd Dunlop, 3900', 'Visita a filial', 'Revisão do sistema de climatização', 'Cheio');

  -- Devolvido na reserva (RN07): pendência AINDA ABERTA para a frota resolver
  r := pg_temp.demo_viagem('rafael@logvia.com.br', 'VWX2M34', pg_temp.demo_ts(seg - 3, '08:00'), pg_temp.demo_ts(seg - 3, '16:00'),
       90, 'Arujá', 'Rod. Presidente Dutra, Km 205', 'Visita a filial', 'Entrega de documentos e lacres', 'Reserva');

  -- ===== Hoje =====
  -- Em uso agora (saiu há 3 h), com um abastecimento no caminho
  r := pg_temp.demo_reserva('aline@logvia.com.br', now() - interval '3 hours', now() + interval '5 hours',
       180, 'Campinas', 'Av. Norte-Sul, 1500 - Cambuí', 'Visita a cliente', 'Treinamento do cliente no novo portal de rastreio');
  PERFORM pg_temp.demo_aprovar(r);
  PERFORM pg_temp.demo_alocar(r, 'HBD3F45', 'Chave na portaria da Matriz.');
  PERFORM pg_temp.demo_checklist(r, 'Saída', now() - interval '170 minutes', (SELECT km_atual FROM veiculo WHERE placa = 'HBD3F45'), 'Cheio');
  PERFORM pg_temp.demo_abast(r, now() - interval '1 hour', 'Posto Shell Bandeirantes', 'Jundiaí', 'Etanol', 18, 4.29, 70, false);

  -- Saída prevista para daqui a 2 h: aparece na tela da Portaria
  r := pg_temp.demo_reserva('rafael@logvia.com.br', now() + interval '2 hours', now() + interval '9 hours',
       140, 'Mogi das Cruzes', 'Av. Vereador Narciso Yague Guimarães, 1000', 'Visita a filial', 'Inventário mensal do armazém',
       1, 'Gustavo Moreira Lopes', 'Picape', 'Filial 2');
  PERFORM pg_temp.demo_aprovar(r);
  PERFORM pg_temp.demo_alocar(r, 'FRD8H90', 'Levar EPI e lona para a caçamba.');

  -- ===== Próximas semanas (fila de aprovação e alocação) =====
  -- Aguardando o gestor (nível 1)
  r := pg_temp.demo_reserva('rafael@logvia.com.br', pg_temp.demo_ts(seg + 8, '09:00'), pg_temp.demo_ts(seg + 8, '17:00'),
       100, 'Jundiaí', 'Av. Jundiaí, 1200', 'Visita a filial', 'Reunião de planejamento de 2027');
  r := pg_temp.demo_reserva('aline@logvia.com.br', pg_temp.demo_ts(seg + 9, '08:00'), pg_temp.demo_ts(seg + 9, '18:00'),
       220, 'Campinas', 'Av. Norte-Sul, 1500 - Cambuí', 'Visita a cliente', 'Fechamento de contrato anual', 2, 'Bruno Teixeira Gomes; Fernanda Lima Duarte');
  r := pg_temp.demo_reserva('tatiane@logvia.com.br', pg_temp.demo_ts(seg + 10, '09:00'), pg_temp.demo_ts(seg + 10, '12:00'),
       40, 'São Paulo', 'Rua Boa Vista, 254 - Centro', 'Serviço bancário/cartório', 'Autenticação de documentos societários');

  -- Fim de semana: aprovada pelo gestor, aguardando a gerente (nível 2)
  r := pg_temp.demo_reserva('gustavo@logvia.com.br', pg_temp.demo_ts(seg + 12, '07:00'), pg_temp.demo_ts(seg + 12, '16:00'),
       160, 'Santos', 'Av. Mário Covas, 300 - Porto', 'Outro', 'Manutenção emergencial no terminal (parada programada)', 0, NULL, 'Picape');
  PERFORM pg_temp.demo_aprovar(r, 1);

  -- Aprovadas, esperando a frota alocar
  r := pg_temp.demo_reserva('fernanda@logvia.com.br', pg_temp.demo_ts(seg + 8, '08:00'), pg_temp.demo_ts(seg + 8, '18:00'),
       200, 'Sorocaba', 'Av. Dom Aguirre, 3000', 'Visita a cliente', 'Apresentação de resultados do trimestre', 0, NULL, 'Sedã');
  PERFORM pg_temp.demo_aprovar(r);
  r := pg_temp.demo_reserva('lucas@logvia.com.br', pg_temp.demo_ts(seg + 9, '07:30'), pg_temp.demo_ts(seg + 9, '17:30'),
       130, 'Atibaia', 'Rua José Lucas, 500', 'Visita a filial', 'Inventário do estoque de peças', 1, 'Paulo Henrique Dias', 'Utilitário');
  PERFORM pg_temp.demo_aprovar(r);

  -- Sem veículo disponível (picape já ocupada no período)
  r := pg_temp.demo_reserva('gustavo@logvia.com.br', pg_temp.demo_ts(seg + 7, '08:00'), pg_temp.demo_ts(seg + 7, '17:00'),
       80, 'Cajamar', 'Rod. Anhanguera, Km 33', 'Visita a filial', 'Retirada de equipamentos para conserto', 0, NULL, 'Picape');
  PERFORM pg_temp.demo_aprovar(r);
  PERFORM pg_temp.demo_status(r, 'frota@logvia.com.br', 'Sem veículo disponível',
       'Todas as picapes estão alocadas nesse dia; tentaremos remanejar até sexta.');

  -- Já alocadas (o veículo aparece como Reservado)
  r := pg_temp.demo_reserva('gestor@logvia.com.br', pg_temp.demo_ts(seg + 8, '08:00'), pg_temp.demo_ts(seg + 8, '19:00'),
       300, 'São José dos Campos', 'Av. Cassiano Ricardo, 600', 'Visita a cliente', 'Visita ao cliente da indústria aeroespacial');
  PERFORM pg_temp.demo_aprovar(r);
  PERFORM pg_temp.demo_alocar(r, 'RNT5G67', NULL);
  r := pg_temp.demo_reserva('aline@logvia.com.br', pg_temp.demo_ts(seg + 11, '09:00'), pg_temp.demo_ts(seg + 11, '15:00'),
       120, 'Guarulhos', 'Rod. Hélio Smidt, s/n - Aeroporto', 'Visita a cliente', 'Visita ao terminal de cargas');
  PERFORM pg_temp.demo_aprovar(r);
  PERFORM pg_temp.demo_alocar(r, 'NSV1K23', 'Veículo próximo da revisão: rodar só o necessário.');

  -- Reprovada pelo gestor
  r := pg_temp.demo_reserva('lucas@logvia.com.br', pg_temp.demo_ts(seg + 15, '18:00'), pg_temp.demo_ts(seg + 15, '22:00'),
       30, 'São Paulo', 'Rua Augusta, 1500', 'Outro', 'Jantar de confraternização da equipe');
  PERFORM pg_temp.demo_reprovar(r, 'Uso fora do horário de trabalho e sem finalidade de serviço.');

  -- Canceladas (pelo solicitante antes da aprovação, e depois de alocada)
  r := pg_temp.demo_reserva('aline@logvia.com.br', pg_temp.demo_ts(seg + 13, '09:00'), pg_temp.demo_ts(seg + 13, '17:00'),
       150, 'Santos', 'Rua XV de Novembro, 100 - Centro', 'Visita a cliente', 'Visita ao despachante');
  PERFORM pg_temp.demo_status(r, 'aline@logvia.com.br', 'Cancelada', 'Reunião remarcada pelo cliente.');
  r := pg_temp.demo_reserva('tatiane@logvia.com.br', pg_temp.demo_ts(seg + 14, '08:00'), pg_temp.demo_ts(seg + 14, '12:00'),
       60, 'Barueri', 'Al. Rio Negro, 500 - Alphaville', 'Serviço bancário/cartório', 'Assinatura de aditivo contratual');
  PERFORM pg_temp.demo_aprovar(r);
  PERFORM pg_temp.demo_alocar(r, 'VWX2M34', NULL);
  PERFORM pg_temp.demo_status(r, 'tatiane@logvia.com.br', 'Cancelada', 'Assinatura passou a ser digital; viagem desnecessária.');
END $$;

COMMIT;
