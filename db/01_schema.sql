-- =====================================================================
-- SVC Logvia — 01_schema.sql
-- Extensões, tabelas, constraints, índices e COMMENT ON (rastreabilidade).
-- Fonte: SPEC.md seção 10 (+ itens auxiliares autorizados, ver docs/DER.md).
-- Convenções (SPEC seção 9): snake_case, PK id_<entidade>, FK <entidade>_id.
-- RNF06: todas as FKs são ON DELETE RESTRICT (nada com histórico é apagado).
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ---------------------------------------------------------------------
-- 10.1 setor (T02)  — gestor_id é adicionado depois de usuario (referência circular)
-- ---------------------------------------------------------------------
CREATE TABLE setor (
  id_setor      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome_setor    varchar(60) NOT NULL,
  sigla_setor   varchar(6)  NOT NULL,
  centro_custo  varchar(10) NOT NULL,
  status_setor  varchar(7)  NOT NULL DEFAULT 'Ativo',
  CONSTRAINT uq_setor_nome  UNIQUE (nome_setor),
  CONSTRAINT uq_setor_sigla UNIQUE (sigla_setor),
  CONSTRAINT ck_setor_sigla_maiuscula CHECK (sigla_setor ~ '^[A-Z0-9]{2,6}$'),
  CONSTRAINT ck_setor_centro_custo CHECK (centro_custo ~ '^\d{4}\.\d{2}$'),
  CONSTRAINT ck_setor_status CHECK (status_setor IN ('Ativo', 'Inativo'))
);

-- ---------------------------------------------------------------------
-- 10.2 usuario (T01, T03, RF01, RF03)
-- ---------------------------------------------------------------------
CREATE TABLE usuario (
  id_usuario        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome_completo     varchar(100) NOT NULL,
  matricula         varchar(10)  NOT NULL,
  email             varchar(120) NOT NULL,
  senha_hash        varchar(255) NOT NULL,
  telefone_ramal    varchar(15),
  setor_id          bigint NOT NULL REFERENCES setor (id_setor) ON DELETE RESTRICT,
  cargo             varchar(60)  NOT NULL,
  perfil_acesso     varchar(22)  NOT NULL,
  status_usuario    varchar(7)   NOT NULL DEFAULT 'Ativo',
  data_cadastro     timestamptz  NOT NULL DEFAULT now(),
  tentativas_login  smallint     NOT NULL DEFAULT 0,
  bloqueado_ate     timestamptz,
  deve_trocar_senha boolean      NOT NULL DEFAULT true,
  CONSTRAINT uq_usuario_matricula UNIQUE (matricula),
  CONSTRAINT ck_usuario_nome_2_palavras CHECK (btrim(nome_completo) ~ '^\S+(\s+\S+)+$'),
  CONSTRAINT ck_usuario_matricula CHECK (matricula ~ '^\d{1,10}$'),
  CONSTRAINT ck_usuario_email CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  CONSTRAINT ck_usuario_telefone CHECK (telefone_ramal IS NULL OR telefone_ramal ~ '^(\(\d{2}\) \d{5}-\d{4}|\d{4})$'),
  CONSTRAINT ck_usuario_perfil CHECK (perfil_acesso IN ('Administrador', 'Solicitante', 'Gestor', 'Analista de frota', 'Portaria', 'Gerente administrativo')),
  CONSTRAINT ck_usuario_status CHECK (status_usuario IN ('Ativo', 'Inativo')),
  CONSTRAINT ck_usuario_tentativas CHECK (tentativas_login >= 0)
);
CREATE UNIQUE INDEX uq_usuario_email_lower ON usuario (lower(email));
CREATE INDEX ix_usuario_setor ON usuario (setor_id);

ALTER TABLE setor ADD COLUMN gestor_id bigint REFERENCES usuario (id_usuario) ON DELETE RESTRICT;

-- ---------------------------------------------------------------------
-- 10.3 notificacao (RF07)
-- ---------------------------------------------------------------------
CREATE TABLE notificacao (
  id_notificacao bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id     bigint NOT NULL REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  mensagem       varchar(300) NOT NULL,
  link_registro  varchar(200),
  lida           boolean NOT NULL DEFAULT false,
  data_hora      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_notificacao_usuario ON notificacao (usuario_id, lida, data_hora DESC);

-- ---------------------------------------------------------------------
-- 10.4 log_auditoria (RF05)
-- usuario_id aceita NULL só em ação automática do sistema (D2; SPEC seção 5, linha 9).
-- A FK é DEFERRABLE para o seed poder registrar a auditoria antes de o
-- primeiro usuário existir (verificada no COMMIT).
-- ---------------------------------------------------------------------
CREATE TABLE log_auditoria (
  id_log         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id     bigint REFERENCES usuario (id_usuario) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED,
  data_hora      timestamptz NOT NULL DEFAULT now(),
  tabela_afetada varchar(60) NOT NULL,
  registro_id    bigint NOT NULL,
  acao           varchar(20) NOT NULL,
  valor_anterior jsonb,
  valor_novo     jsonb,
  CONSTRAINT ck_log_auditoria_autor CHECK (usuario_id IS NOT NULL OR acao LIKE 'AUTO\_%')
);
CREATE INDEX ix_log_auditoria_tabela ON log_auditoria (tabela_afetada, registro_id);

-- ---------------------------------------------------------------------
-- 10.5 veiculo (T04, RF08)
-- ---------------------------------------------------------------------
CREATE TABLE veiculo (
  id_veiculo               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  placa                    varchar(7)  NOT NULL,
  renavam                  varchar(11) NOT NULL,
  marca                    varchar(30) NOT NULL,
  modelo                   varchar(40) NOT NULL,
  ano_modelo               smallint    NOT NULL,
  cor                      varchar(20) NOT NULL,
  categoria_veiculo        varchar(10) NOT NULL,
  tipo_combustivel         varchar(8)  NOT NULL,
  capacidade_tanque        smallint    NOT NULL,
  capacidade_passageiros   smallint    NOT NULL,
  km_atual                 integer     NOT NULL,
  filial_base              varchar(8)  NOT NULL,
  vencimento_licenciamento date        NOT NULL,
  vencimento_seguro        date        NOT NULL,
  km_proxima_revisao       integer     NOT NULL,
  status_veiculo           varchar(13) NOT NULL DEFAULT 'Disponível',
  CONSTRAINT uq_veiculo_placa   UNIQUE (placa),
  CONSTRAINT uq_veiculo_renavam UNIQUE (renavam),
  CONSTRAINT ck_veiculo_placa CHECK (placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  CONSTRAINT ck_veiculo_renavam CHECK (renavam ~ '^\d{11}$'),
  CONSTRAINT ck_veiculo_categoria CHECK (categoria_veiculo IN ('Hatch', 'Sedã', 'Utilitário', 'Picape')),
  CONSTRAINT ck_veiculo_combustivel CHECK (tipo_combustivel IN ('Flex', 'Gasolina', 'Etanol', 'Diesel')),
  CONSTRAINT ck_veiculo_capacidade_tanque CHECK (capacidade_tanque BETWEEN 1 AND 999),
  CONSTRAINT ck_veiculo_capacidade_passageiros CHECK (capacidade_passageiros BETWEEN 2 AND 9),
  CONSTRAINT ck_veiculo_km_atual CHECK (km_atual BETWEEN 0 AND 9999999),
  CONSTRAINT ck_veiculo_filial CHECK (filial_base IN ('Matriz', 'Filial 1', 'Filial 2', 'Filial 3')),
  CONSTRAINT ck_veiculo_status CHECK (status_veiculo IN ('Disponível', 'Em manutenção', 'Inativo', 'Reservado', 'Em uso'))
);

-- ---------------------------------------------------------------------
-- 10.6 condutor (T05, RF09)
-- ---------------------------------------------------------------------
CREATE TABLE condutor (
  id_condutor     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id      bigint NOT NULL REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  numero_cnh      varchar(11) NOT NULL,
  categoria_cnh   varchar(2)  NOT NULL,
  validade_cnh    date        NOT NULL,
  arquivo_cnh     varchar(500) NOT NULL,
  termo_assinado  boolean     NOT NULL DEFAULT false,
  data_termo      date,
  autorizado      boolean     NOT NULL DEFAULT false,
  bloqueado_ate   date,
  motivo_bloqueio varchar(300),
  CONSTRAINT uq_condutor_usuario UNIQUE (usuario_id),
  CONSTRAINT uq_condutor_cnh UNIQUE (numero_cnh),
  CONSTRAINT ck_condutor_cnh CHECK (numero_cnh ~ '^\d{11}$'),
  CONSTRAINT ck_condutor_categoria CHECK (categoria_cnh IN ('B', 'AB', 'C', 'AC', 'D', 'AD', 'E', 'AE')),
  CONSTRAINT ck_condutor_data_termo CHECK (NOT termo_assinado OR data_termo IS NOT NULL),
  CONSTRAINT ck_condutor_motivo_bloqueio CHECK (bloqueado_ate IS NULL OR motivo_bloqueio IS NOT NULL)
);

-- ---------------------------------------------------------------------
-- 10.7 reserva (T06, T07, seção 5)
-- ---------------------------------------------------------------------
-- Período usado pela RN03 (30 min de intervalo). Função IMMUTABLE porque
-- timestamptz + interval é STABLE e não pode ser usado direto no índice.
CREATE FUNCTION fn_periodo_reserva(p_saida timestamptz, p_retorno timestamptz)
RETURNS tstzrange LANGUAGE sql IMMUTABLE AS
$$ SELECT tstzrange(p_saida, p_retorno + interval '30 minutes') $$;

CREATE TABLE reserva (
  id_reserva                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  numero_reserva             varchar(16) NOT NULL,
  condutor_id                bigint NOT NULL REFERENCES condutor (id_condutor) ON DELETE RESTRICT,
  data_hora_saida_prevista   timestamptz NOT NULL,
  data_hora_retorno_previsto timestamptz NOT NULL,
  filial_retirada            varchar(8)  NOT NULL,
  destino_cidade             varchar(80) NOT NULL,
  destino_endereco           varchar(200) NOT NULL,
  distancia_estimada_km      integer     NOT NULL,
  finalidade                 varchar(26) NOT NULL,
  descricao_finalidade       varchar(300) NOT NULL,
  categoria_desejada         varchar(11),
  qtd_passageiros            smallint    NOT NULL DEFAULT 0,
  nomes_passageiros          varchar(300),
  tipo_excecao               varchar(60),
  veiculo_id                 bigint REFERENCES veiculo (id_veiculo) ON DELETE RESTRICT,
  aprovador_id               bigint REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  observacao_frota           varchar(300),
  status_reserva             varchar(22) NOT NULL DEFAULT 'Solicitada',
  data_alocacao              timestamptz,
  CONSTRAINT uq_reserva_numero UNIQUE (numero_reserva),
  CONSTRAINT ck_reserva_numero CHECK (numero_reserva ~ '^RV-\d{4}-\d{5}$'),
  CONSTRAINT ck_reserva_periodo CHECK (data_hora_retorno_previsto > data_hora_saida_prevista),
  CONSTRAINT ck_reserva_filial CHECK (filial_retirada IN ('Matriz', 'Filial 1', 'Filial 2', 'Filial 3')),
  CONSTRAINT ck_reserva_distancia CHECK (distancia_estimada_km > 0),
  CONSTRAINT ck_reserva_finalidade CHECK (finalidade IN ('Visita a cliente', 'Visita a filial', 'Serviço bancário/cartório', 'Treinamento', 'Outro')),
  CONSTRAINT ck_reserva_categoria CHECK (categoria_desejada IS NULL OR categoria_desejada IN ('Hatch', 'Sedã', 'Utilitário', 'Picape', 'Indiferente')),
  CONSTRAINT ck_reserva_passageiros CHECK (qtd_passageiros BETWEEN 0 AND 8),
  CONSTRAINT ck_reserva_nomes_passageiros CHECK (qtd_passageiros = 0 OR nullif(btrim(nomes_passageiros), '') IS NOT NULL),
  CONSTRAINT ck_reserva_status CHECK (status_reserva IN ('Solicitada', 'Aguardando gerente', 'Aprovada pelo gestor', 'Sem veículo disponível', 'Veículo alocado', 'Em uso', 'Devolvida', 'Com pendência', 'Encerrada', 'Cancelada', 'Reprovada', 'Não compareceu')),
  CONSTRAINT ck_reserva_alocada_tem_veiculo CHECK (status_reserva NOT IN ('Veículo alocado', 'Em uso', 'Devolvida', 'Com pendência', 'Encerrada') OR veiculo_id IS NOT NULL),
  -- RN03: sem sobreposição no mesmo veículo, com 30 min de intervalo, nas reservas ativas.
  CONSTRAINT ex_reserva_sobreposicao EXCLUDE USING gist (
    veiculo_id WITH =,
    fn_periodo_reserva(data_hora_saida_prevista, data_hora_retorno_previsto) WITH &&
  ) WHERE (status_reserva IN ('Veículo alocado', 'Em uso'))
);
CREATE INDEX ix_reserva_condutor ON reserva (condutor_id);
CREATE INDEX ix_reserva_veiculo ON reserva (veiculo_id);
CREATE INDEX ix_reserva_status ON reserva (status_reserva);
CREATE INDEX ix_reserva_saida ON reserva (data_hora_saida_prevista);

-- ---------------------------------------------------------------------
-- 10.8 reserva_aprovacao (T07, RF11)
-- ---------------------------------------------------------------------
CREATE TABLE reserva_aprovacao (
  id_aprovacao            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reserva_id              bigint NOT NULL REFERENCES reserva (id_reserva) ON DELETE RESTRICT,
  nivel                   smallint NOT NULL,
  aprovador_id            bigint NOT NULL REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  decisao_aprovacao       varchar(8) NOT NULL,
  justificativa_aprovacao varchar(300),
  data_hora               timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_aprovacao_reserva_nivel UNIQUE (reserva_id, nivel),
  CONSTRAINT ck_aprovacao_nivel CHECK (nivel IN (1, 2)),
  CONSTRAINT ck_aprovacao_decisao CHECK (decisao_aprovacao IN ('Aprovar', 'Reprovar')),
  CONSTRAINT ck_aprovacao_justificativa CHECK (decisao_aprovacao = 'Aprovar' OR nullif(btrim(justificativa_aprovacao), '') IS NOT NULL)
);

-- ---------------------------------------------------------------------
-- 10.13 reserva_historico (seção 5, RF05)
-- usuario_id aceita NULL só em ação automática do sistema (D2; SPEC seção 5, linha 9).
-- ---------------------------------------------------------------------
CREATE TABLE reserva_historico (
  id_historico    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reserva_id      bigint NOT NULL REFERENCES reserva (id_reserva) ON DELETE RESTRICT,
  usuario_id      bigint REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  data_hora       timestamptz NOT NULL DEFAULT now(),
  status_anterior varchar(22),
  status_novo     varchar(22) NOT NULL,
  comentario      varchar(300),
  CONSTRAINT ck_historico_autor CHECK (usuario_id IS NOT NULL OR comentario = 'Automático (sistema)'),
  CONSTRAINT ck_historico_motivo CHECK (status_novo NOT IN ('Cancelada', 'Reprovada', 'Não compareceu') OR nullif(btrim(comentario), '') IS NOT NULL)
);
CREATE INDEX ix_historico_reserva ON reserva_historico (reserva_id, data_hora);

-- ---------------------------------------------------------------------
-- 10.9 checklist_veiculo (T08, T09, RF14)
-- ---------------------------------------------------------------------
CREATE TABLE checklist_veiculo (
  id_checklist          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reserva_id            bigint NOT NULL REFERENCES reserva (id_reserva) ON DELETE RESTRICT,
  tipo                  varchar(7) NOT NULL,
  data_hora             timestamptz NOT NULL DEFAULT now(),
  km                    integer NOT NULL,
  nivel_combustivel     varchar(7) NOT NULL,
  check_pneus_ok        boolean NOT NULL,
  check_lataria_ok      boolean NOT NULL,
  check_documento_ok    boolean NOT NULL,
  check_equipamentos_ok boolean NOT NULL,
  check_limpeza_ok      boolean NOT NULL,
  observacao            varchar(300),
  avarias_identificadas boolean NOT NULL DEFAULT false,
  descricao_avaria      varchar(500),
  porteiro_id           bigint NOT NULL REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT uq_checklist_reserva_tipo UNIQUE (reserva_id, tipo),
  CONSTRAINT ck_checklist_tipo CHECK (tipo IN ('Saída', 'Retorno')),
  CONSTRAINT ck_checklist_km CHECK (km BETWEEN 0 AND 9999999),
  CONSTRAINT ck_checklist_combustivel CHECK (nivel_combustivel IN ('Reserva', '1/4', '1/2', '3/4', 'Cheio')),
  CONSTRAINT ck_checklist_observacao CHECK (
    (check_pneus_ok AND check_lataria_ok AND check_documento_ok AND check_equipamentos_ok AND check_limpeza_ok)
    OR nullif(btrim(observacao), '') IS NOT NULL),
  CONSTRAINT ck_checklist_descricao_avaria CHECK (NOT avarias_identificadas OR nullif(btrim(descricao_avaria), '') IS NOT NULL)
);

-- ---------------------------------------------------------------------
-- 10.10 checklist_foto (T08, T09)
-- ---------------------------------------------------------------------
CREATE TABLE checklist_foto (
  id_foto         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  checklist_id    bigint NOT NULL REFERENCES checklist_veiculo (id_checklist) ON DELETE RESTRICT,
  caminho_arquivo varchar(500) NOT NULL
);
CREATE INDEX ix_checklist_foto ON checklist_foto (checklist_id);

-- ---------------------------------------------------------------------
-- 10.11 abastecimento (T10, RF15)
-- ---------------------------------------------------------------------
CREATE TABLE abastecimento (
  id_abastecimento       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  veiculo_id             bigint NOT NULL REFERENCES veiculo (id_veiculo) ON DELETE RESTRICT,
  reserva_id             bigint NOT NULL REFERENCES reserva (id_reserva) ON DELETE RESTRICT,
  condutor_id            bigint NOT NULL REFERENCES condutor (id_condutor) ON DELETE RESTRICT,
  data_abastecimento     timestamptz NOT NULL,
  nome_posto             varchar(80) NOT NULL,
  cidade_posto           varchar(80) NOT NULL,
  combustivel_abastecido varchar(8) NOT NULL,
  litros                 numeric(6,2) NOT NULL,
  valor_total            numeric(8,2) NOT NULL,
  km_abastecimento       integer NOT NULL,
  tanque_cheio           boolean NOT NULL,
  cupom_fiscal_arquivo   varchar(500) NOT NULL,
  forma_pagamento        varchar(29) NOT NULL,
  CONSTRAINT ck_abastecimento_combustivel CHECK (combustivel_abastecido IN ('Gasolina', 'Etanol', 'Diesel')),
  CONSTRAINT ck_abastecimento_litros CHECK (litros > 0),
  CONSTRAINT ck_abastecimento_valor CHECK (valor_total > 0),
  CONSTRAINT ck_abastecimento_km CHECK (km_abastecimento BETWEEN 0 AND 9999999),
  CONSTRAINT ck_abastecimento_pagamento CHECK (forma_pagamento IN ('Cartão-combustível da empresa', 'Reembolso'))
);
CREATE INDEX ix_abastecimento_veiculo ON abastecimento (veiculo_id, km_abastecimento);

-- ---------------------------------------------------------------------
-- 10.12 ocorrencia (T11, RF16)
-- ---------------------------------------------------------------------
CREATE TABLE ocorrencia (
  id_ocorrencia        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  numero_ocorrencia    varchar(12) NOT NULL,
  tipo_ocorrencia      varchar(8) NOT NULL,
  veiculo_id           bigint NOT NULL REFERENCES veiculo (id_veiculo) ON DELETE RESTRICT,
  reserva_id           bigint REFERENCES reserva (id_reserva) ON DELETE RESTRICT,
  condutor_id          bigint NOT NULL REFERENCES condutor (id_condutor) ON DELETE RESTRICT,
  data_hora_ocorrencia timestamptz NOT NULL,
  numero_auto_infracao varchar(20),
  numero_boletim       varchar(30),
  descricao_ocorrencia text NOT NULL,
  valor_ocorrencia     numeric(10,2),
  ciencia_condutor     boolean NOT NULL DEFAULT false,
  status_ocorrencia    varchar(12) NOT NULL DEFAULT 'Aberta',
  CONSTRAINT uq_ocorrencia_numero UNIQUE (numero_ocorrencia),
  CONSTRAINT ck_ocorrencia_numero CHECK (numero_ocorrencia ~ '^OC-\d{4}-\d{4}$'),
  CONSTRAINT ck_ocorrencia_tipo CHECK (tipo_ocorrencia IN ('Multa', 'Avaria', 'Sinistro')),
  CONSTRAINT ck_ocorrencia_auto_infracao CHECK (tipo_ocorrencia <> 'Multa' OR nullif(btrim(numero_auto_infracao), '') IS NOT NULL),
  CONSTRAINT ck_ocorrencia_boletim CHECK (tipo_ocorrencia <> 'Sinistro' OR nullif(btrim(numero_boletim), '') IS NOT NULL),
  CONSTRAINT ck_ocorrencia_descricao_800 CHECK (char_length(descricao_ocorrencia) BETWEEN 1 AND 800),
  CONSTRAINT ck_ocorrencia_valor CHECK (valor_ocorrencia IS NULL OR valor_ocorrencia >= 0),
  CONSTRAINT ck_ocorrencia_status CHECK (status_ocorrencia IN ('Aberta', 'Em tratativa', 'Concluída'))
);
CREATE INDEX ix_ocorrencia_veiculo ON ocorrencia (veiculo_id, data_hora_ocorrencia);

-- ---------------------------------------------------------------------
-- AUXILIARES autorizados (saem das telas, não da seção 10)
-- ---------------------------------------------------------------------
CREATE TABLE ocorrencia_anexo (
  id_anexo        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ocorrencia_id   bigint NOT NULL REFERENCES ocorrencia (id_ocorrencia) ON DELETE RESTRICT,
  caminho_arquivo varchar(500) NOT NULL
);

-- D18: lista de marcas cadastrada pelo Administrador. veiculo.marca continua
-- varchar(30) como no SPEC; um trigger exige que o valor exista aqui.
CREATE TABLE marca_veiculo (
  id_marca     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome_marca   varchar(30) NOT NULL,
  status_marca varchar(7)  NOT NULL DEFAULT 'Ativo',
  CONSTRAINT ck_marca_nome CHECK (btrim(nome_marca) <> '' AND nome_marca = btrim(nome_marca)),
  CONSTRAINT ck_marca_status CHECK (status_marca IN ('Ativo', 'Inativo'))
);
CREATE UNIQUE INDEX uq_marca_nome_lower ON marca_veiculo (lower(nome_marca));

CREATE TABLE token_recuperacao (
  id_token   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id bigint NOT NULL REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  token_hash varchar(64) NOT NULL,
  expira_em  timestamptz NOT NULL,
  usado_em   timestamptz,
  CONSTRAINT uq_token_hash UNIQUE (token_hash)
);

-- =====================================================================
-- COMMENT ON (rastreabilidade de cada coluna)
-- =====================================================================
COMMENT ON TABLE setor IS 'SPEC 10.1 / T02 / RF02';
COMMENT ON COLUMN setor.id_setor IS 'SPEC 10.1 - PK gerada pelo sistema';
COMMENT ON COLUMN setor.nome_setor IS 'T02 - Nome do setor; único';
COMMENT ON COLUMN setor.sigla_setor IS 'T02 - Sigla; maiúsculas, única';
COMMENT ON COLUMN setor.centro_custo IS 'T02 - Centro de custo no formato 9999.99';
COMMENT ON COLUMN setor.gestor_id IS 'T02 - Gestor do setor; usuário ativo com perfil Gestor ou Gerente administrativo (D1, interpretação a confirmar)';
COMMENT ON COLUMN setor.status_setor IS 'T02 - Ativo/Inativo; RNF06 exclusão lógica';

COMMENT ON TABLE usuario IS 'SPEC 10.2 / T01, T03 / RF01, RF03';
COMMENT ON COLUMN usuario.id_usuario IS 'SPEC 10.2 - PK';
COMMENT ON COLUMN usuario.nome_completo IS 'T03 - Nome completo; mínimo 2 palavras';
COMMENT ON COLUMN usuario.matricula IS 'T03 - Matrícula; única, somente números';
COMMENT ON COLUMN usuario.email IS 'T01, T03 - E-mail de login; único sem diferenciar maiúsculas';
COMMENT ON COLUMN usuario.senha_hash IS 'T03 - Hash bcrypt da senha; RNF01';
COMMENT ON COLUMN usuario.telefone_ramal IS 'T03 - (99) 99999-9999 ou ramal de 4 dígitos';
COMMENT ON COLUMN usuario.setor_id IS 'T03 - Setor ativo do usuário';
COMMENT ON COLUMN usuario.cargo IS 'T03 - Cargo';
COMMENT ON COLUMN usuario.perfil_acesso IS 'T03 - Um dos 6 perfis da seção 3; RF04';
COMMENT ON COLUMN usuario.status_usuario IS 'T03 - Ativo/Inativo; inativo não faz login; RNF06';
COMMENT ON COLUMN usuario.data_cadastro IS 'T03 - Auto';
COMMENT ON COLUMN usuario.tentativas_login IS 'T01 - Auto; 5 erros bloqueiam';
COMMENT ON COLUMN usuario.bloqueado_ate IS 'T01 - Auto; agora + 15 minutos';
COMMENT ON COLUMN usuario.deve_trocar_senha IS 'AUXILIAR - T01/T03 troca obrigatória no 1º acesso com senha provisória';

COMMENT ON TABLE notificacao IS 'SPEC 10.3 / RF07';
COMMENT ON COLUMN notificacao.id_notificacao IS 'SPEC 10.3 - PK';
COMMENT ON COLUMN notificacao.usuario_id IS 'RF07 - Destinatário (próximo responsável, seção 5)';
COMMENT ON COLUMN notificacao.mensagem IS 'RF07 - Texto da notificação';
COMMENT ON COLUMN notificacao.link_registro IS 'RF07 - Link para o registro';
COMMENT ON COLUMN notificacao.lida IS 'RF07 - Lida; padrão false';
COMMENT ON COLUMN notificacao.data_hora IS 'RF07 - Auto';

COMMENT ON TABLE log_auditoria IS 'SPEC 10.4 / RF05';
COMMENT ON COLUMN log_auditoria.id_log IS 'SPEC 10.4 - PK';
COMMENT ON COLUMN log_auditoria.usuario_id IS 'RF05 - Quem alterou; NULL só em ação automática (acao AUTO_*), SPEC seção 5 linha 9 "Sistema / Frota" (D2)';
COMMENT ON COLUMN log_auditoria.data_hora IS 'RF05 - Auto';
COMMENT ON COLUMN log_auditoria.tabela_afetada IS 'RF05 - Tabela alterada';
COMMENT ON COLUMN log_auditoria.registro_id IS 'RF05 - PK do registro alterado';
COMMENT ON COLUMN log_auditoria.acao IS 'RF05 - INSERT, UPDATE, INATIVACAO; prefixo AUTO_ quando feito pelo sistema';
COMMENT ON COLUMN log_auditoria.valor_anterior IS 'RF05 - Registro antes (jsonb; sem senha_hash)';
COMMENT ON COLUMN log_auditoria.valor_novo IS 'RF05 - Registro depois (jsonb; sem senha_hash)';

COMMENT ON TABLE veiculo IS 'SPEC 10.5 / T04 / RF08';
COMMENT ON COLUMN veiculo.id_veiculo IS 'SPEC 10.5 - PK';
COMMENT ON COLUMN veiculo.placa IS 'T04 - Mercosul AAA9A99 ou antiga AAA9999; única, maiúsculas';
COMMENT ON COLUMN veiculo.renavam IS 'T04 - 11 dígitos; único';
COMMENT ON COLUMN veiculo.marca IS 'T04 - Marca';
COMMENT ON COLUMN veiculo.modelo IS 'T04 - Modelo';
COMMENT ON COLUMN veiculo.ano_modelo IS 'T04 - Entre 2000 e ano atual + 1 (trigger)';
COMMENT ON COLUMN veiculo.cor IS 'T04 - Cor';
COMMENT ON COLUMN veiculo.categoria_veiculo IS 'T04 - Hatch, Sedã, Utilitário, Picape';
COMMENT ON COLUMN veiculo.tipo_combustivel IS 'T04 - Flex, Gasolina, Etanol, Diesel';
COMMENT ON COLUMN veiculo.capacidade_tanque IS 'T04 - Litros; até 3 dígitos, > 0; limite do abastecimento (T10)';
COMMENT ON COLUMN veiculo.capacidade_passageiros IS 'T04 - 2 a 9 incluindo o condutor; RN04';
COMMENT ON COLUMN veiculo.km_atual IS 'T04 - Até 7 dígitos; atualizado no check-in (RN06)';
COMMENT ON COLUMN veiculo.filial_base IS 'T04 - Matriz, Filial 1, Filial 2, Filial 3';
COMMENT ON COLUMN veiculo.vencimento_licenciamento IS 'T04 - RN02, RF17';
COMMENT ON COLUMN veiculo.vencimento_seguro IS 'T04 - RN02, RF17';
COMMENT ON COLUMN veiculo.km_proxima_revisao IS 'T04 - > km_atual só no cadastro/edição (D5); alerta a 1.000 km (RF17)';
COMMENT ON COLUMN veiculo.status_veiculo IS 'T04 - Disponível, Em manutenção, Inativo, Reservado (auto), Em uso (auto); RN02';

COMMENT ON TABLE condutor IS 'SPEC 10.6 / T05 / RF09';
COMMENT ON COLUMN condutor.id_condutor IS 'SPEC 10.6 - PK';
COMMENT ON COLUMN condutor.usuario_id IS 'T05 - Usuário ativo; único';
COMMENT ON COLUMN condutor.numero_cnh IS 'T05 - 11 dígitos; único; visível só para a Frota e o próprio condutor (RNF08, app)';
COMMENT ON COLUMN condutor.categoria_cnh IS 'T05 - B, AB, C, AC, D, AD, E, AE (mínimo B)';
COMMENT ON COLUMN condutor.validade_cnh IS 'T05 - Validade da CNH; RN01';
COMMENT ON COLUMN condutor.arquivo_cnh IS 'T05 - Caminho da cópia da CNH (PDF/JPG/PNG até 5 MB, RNF09)';
COMMENT ON COLUMN condutor.termo_assinado IS 'T05 - Termo de responsabilidade; necessário para autorizar';
COMMENT ON COLUMN condutor.data_termo IS 'T05 - Obrigatória se termo_assinado';
COMMENT ON COLUMN condutor.autorizado IS 'T05 - Auto: CNH válida + termo assinado + sem bloqueio; RN01';
COMMENT ON COLUMN condutor.bloqueado_ate IS 'T05 - Auto (RN11) ou manual pela Frota';
COMMENT ON COLUMN condutor.motivo_bloqueio IS 'T05 - Obrigatório quando há bloqueio; RN11 preenche automaticamente';

COMMENT ON TABLE reserva IS 'SPEC 10.7 / T06, T07 / RF10, RF12 / seção 5';
COMMENT ON COLUMN reserva.id_reserva IS 'SPEC 10.7 - PK';
COMMENT ON COLUMN reserva.numero_reserva IS 'Seção 5 - Auto RV-AAAA-NNNNN, sequência por ano';
COMMENT ON COLUMN reserva.condutor_id IS 'T06 - Condutor autorizado (RN01)';
COMMENT ON COLUMN reserva.data_hora_saida_prevista IS 'T06 - Mínimo 2 h a partir de agora (trigger; desligado só no seed, D6)';
COMMENT ON COLUMN reserva.data_hora_retorno_previsto IS 'T06 - Maior que a saída; RN01, RN03';
COMMENT ON COLUMN reserva.filial_retirada IS 'T06 - Matriz, Filial 1, Filial 2, Filial 3';
COMMENT ON COLUMN reserva.destino_cidade IS 'T06 - Cidade de destino';
COMMENT ON COLUMN reserva.destino_endereco IS 'T06 - Endereço de destino';
COMMENT ON COLUMN reserva.distancia_estimada_km IS 'T06 - Informada pelo solicitante, > 0; RN05';
COMMENT ON COLUMN reserva.finalidade IS 'T06 - Lista de finalidades';
COMMENT ON COLUMN reserva.descricao_finalidade IS 'T06 - Descrição';
COMMENT ON COLUMN reserva.categoria_desejada IS 'T06 - Categoria desejada ou Indiferente';
COMMENT ON COLUMN reserva.qtd_passageiros IS 'T06 - 0 a 8 além do condutor; RN04';
COMMENT ON COLUMN reserva.nomes_passageiros IS 'T06 - Obrigatório se qtd_passageiros > 0';
COMMENT ON COLUMN reserva.tipo_excecao IS 'T07 - Auto RN05: Distância, Fim de semana, Duração';
COMMENT ON COLUMN reserva.veiculo_id IS 'T07 - Veículo alocado; RN02, RN03, RN04';
COMMENT ON COLUMN reserva.aprovador_id IS 'T07 - Último aprovador';
COMMENT ON COLUMN reserva.observacao_frota IS 'T07 - Observação/instruções da Frota';
COMMENT ON COLUMN reserva.status_reserva IS 'Seção 5 - 12 status';
COMMENT ON COLUMN reserva.data_alocacao IS 'AUXILIAR - campo da tela T07 (Data da alocação, auto)';

COMMENT ON TABLE reserva_aprovacao IS 'SPEC 10.8 / T07 / RF11';
COMMENT ON COLUMN reserva_aprovacao.id_aprovacao IS 'SPEC 10.8 - PK';
COMMENT ON COLUMN reserva_aprovacao.reserva_id IS 'T07 - Reserva avaliada';
COMMENT ON COLUMN reserva_aprovacao.nivel IS 'T07 - 1 = Gestor, 2 = Gerente administrativo (RN05)';
COMMENT ON COLUMN reserva_aprovacao.aprovador_id IS 'T07 - Quem decidiu';
COMMENT ON COLUMN reserva_aprovacao.decisao_aprovacao IS 'T07 - Aprovar/Reprovar';
COMMENT ON COLUMN reserva_aprovacao.justificativa_aprovacao IS 'T07 - Obrigatória ao reprovar';
COMMENT ON COLUMN reserva_aprovacao.data_hora IS 'T07 - Auto';

COMMENT ON TABLE reserva_historico IS 'SPEC 10.13 / seção 5 / RF05';
COMMENT ON COLUMN reserva_historico.id_historico IS 'SPEC 10.13 - PK';
COMMENT ON COLUMN reserva_historico.reserva_id IS 'Seção 5 - Reserva';
COMMENT ON COLUMN reserva_historico.usuario_id IS 'Seção 5 - Quem mudou o status; NULL só em ação automática com comentário "Automático (sistema)" - SPEC seção 5 linha 9 "Sistema / Frota" (D2)';
COMMENT ON COLUMN reserva_historico.data_hora IS 'Seção 5 - Auto';
COMMENT ON COLUMN reserva_historico.status_anterior IS 'Seção 5 - NULL na criação';
COMMENT ON COLUMN reserva_historico.status_novo IS 'Seção 5 - Novo status';
COMMENT ON COLUMN reserva_historico.comentario IS 'Seção 5 linha 10 - Motivo obrigatório para Cancelada, Reprovada, Não compareceu';

COMMENT ON TABLE checklist_veiculo IS 'SPEC 10.9 / T08, T09 / RF14';
COMMENT ON COLUMN checklist_veiculo.id_checklist IS 'SPEC 10.9 - PK';
COMMENT ON COLUMN checklist_veiculo.reserva_id IS 'T08/T09 - Reserva; um checklist de cada tipo';
COMMENT ON COLUMN checklist_veiculo.tipo IS 'T08/T09 - Saída ou Retorno';
COMMENT ON COLUMN checklist_veiculo.data_hora IS 'T08/T09 - Auto';
COMMENT ON COLUMN checklist_veiculo.km IS 'T08/T09 - RN06';
COMMENT ON COLUMN checklist_veiculo.nivel_combustivel IS 'T08/T09 - Reserva, 1/4, 1/2, 3/4, Cheio; RN07';
COMMENT ON COLUMN checklist_veiculo.check_pneus_ok IS 'T08/T09 - Pneus e estepe';
COMMENT ON COLUMN checklist_veiculo.check_lataria_ok IS 'T08/T09 - Lataria';
COMMENT ON COLUMN checklist_veiculo.check_documento_ok IS 'T08/T09 - CRLV';
COMMENT ON COLUMN checklist_veiculo.check_equipamentos_ok IS 'T08/T09 - Triângulo, macaco, chave de roda';
COMMENT ON COLUMN checklist_veiculo.check_limpeza_ok IS 'T08/T09 - Limpeza';
COMMENT ON COLUMN checklist_veiculo.observacao IS 'T08 - Obrigatória se algum item = false';
COMMENT ON COLUMN checklist_veiculo.avarias_identificadas IS 'T09 - RN08';
COMMENT ON COLUMN checklist_veiculo.descricao_avaria IS 'T09 - Obrigatória se houver avaria; RN08';
COMMENT ON COLUMN checklist_veiculo.porteiro_id IS 'T08/T09 - Usuário da Portaria que registrou';

COMMENT ON TABLE checklist_foto IS 'SPEC 10.10 / T08, T09 - 4 fotos por checklist (D15)';
COMMENT ON COLUMN checklist_foto.id_foto IS 'SPEC 10.10 - PK';
COMMENT ON COLUMN checklist_foto.checklist_id IS 'T08/T09 - Checklist';
COMMENT ON COLUMN checklist_foto.caminho_arquivo IS 'T08/T09 - Caminho da foto (até 5 MB, RNF09)';

COMMENT ON TABLE abastecimento IS 'SPEC 10.11 / T10 / RF15';
COMMENT ON COLUMN abastecimento.id_abastecimento IS 'SPEC 10.11 - PK';
COMMENT ON COLUMN abastecimento.veiculo_id IS 'T10 - Veículo da reserva';
COMMENT ON COLUMN abastecimento.reserva_id IS 'T10 - Reserva';
COMMENT ON COLUMN abastecimento.condutor_id IS 'T10 - Condutor da reserva';
COMMENT ON COLUMN abastecimento.data_abastecimento IS 'T10 - Dentro do período da reserva (trigger)';
COMMENT ON COLUMN abastecimento.nome_posto IS 'T10 - Posto';
COMMENT ON COLUMN abastecimento.cidade_posto IS 'T10 - Cidade do posto';
COMMENT ON COLUMN abastecimento.combustivel_abastecido IS 'T10 - Compatível com o veículo (trigger)';
COMMENT ON COLUMN abastecimento.litros IS 'T10 - > 0 e <= capacidade do tanque (trigger); RN10';
COMMENT ON COLUMN abastecimento.valor_total IS 'T10 - > 0; RNF05';
COMMENT ON COLUMN abastecimento.km_abastecimento IS 'T10 - >= km de saída e <= km de retorno se houver (D7); RN10';
COMMENT ON COLUMN abastecimento.tanque_cheio IS 'T10 - RN10';
COMMENT ON COLUMN abastecimento.cupom_fiscal_arquivo IS 'T10 - Caminho do cupom (foto ou PDF, RNF09)';
COMMENT ON COLUMN abastecimento.forma_pagamento IS 'T10 - Cartão-combustível da empresa, Reembolso';

COMMENT ON TABLE ocorrencia IS 'SPEC 10.12 / T11 / RF16';
COMMENT ON COLUMN ocorrencia.id_ocorrencia IS 'SPEC 10.12 - PK';
COMMENT ON COLUMN ocorrencia.numero_ocorrencia IS 'T11 - Auto OC-AAAA-NNNN';
COMMENT ON COLUMN ocorrencia.tipo_ocorrencia IS 'T11 - Multa, Avaria, Sinistro';
COMMENT ON COLUMN ocorrencia.veiculo_id IS 'T11 - Veículo';
COMMENT ON COLUMN ocorrencia.reserva_id IS 'T11 - Auto RN09 pela data/hora';
COMMENT ON COLUMN ocorrencia.condutor_id IS 'T11 - Sugerido pela reserva (RN09); editável';
COMMENT ON COLUMN ocorrencia.data_hora_ocorrencia IS 'T11 - Data/hora do fato; RN09';
COMMENT ON COLUMN ocorrencia.numero_auto_infracao IS 'T11 - Obrigatório para Multa';
COMMENT ON COLUMN ocorrencia.numero_boletim IS 'T11 - Obrigatório para Sinistro';
COMMENT ON COLUMN ocorrencia.descricao_ocorrencia IS 'T11 - Até 800 caracteres';
COMMENT ON COLUMN ocorrencia.valor_ocorrencia IS 'T11 - Valor da multa ou do reparo; RNF05';
COMMENT ON COLUMN ocorrencia.ciencia_condutor IS 'T11 - Ciência do condutor; padrão false';
COMMENT ON COLUMN ocorrencia.status_ocorrencia IS 'T11 - Aberta, Em tratativa, Concluída';

COMMENT ON TABLE ocorrencia_anexo IS 'AUXILIAR - T11 Anexos (até 3 x 5 MB)';
COMMENT ON TABLE marca_veiculo IS 'AUXILIAR D18 - Marcas de veículo cadastradas pelo Administrador; alimentam o formulário e o filtro de T04';
COMMENT ON COLUMN marca_veiculo.id_marca IS 'AUXILIAR D18 - PK';
COMMENT ON COLUMN marca_veiculo.nome_marca IS 'AUXILIAR D18 - Nome da marca (até 30, como veiculo.marca); único sem diferenciar maiúsculas';
COMMENT ON COLUMN marca_veiculo.status_marca IS 'AUXILIAR D18 - Ativo/Inativo; inativa some das opções de cadastro, mas os veículos existentes ficam como estão (RNF06)';
COMMENT ON COLUMN ocorrencia_anexo.id_anexo IS 'AUXILIAR T11 - PK';
COMMENT ON COLUMN ocorrencia_anexo.ocorrencia_id IS 'AUXILIAR T11 - Ocorrência';
COMMENT ON COLUMN ocorrencia_anexo.caminho_arquivo IS 'AUXILIAR T11 - Caminho do anexo (RNF09)';

COMMENT ON TABLE token_recuperacao IS 'AUXILIAR - T01 link de recuperação válido por 1 hora';
COMMENT ON COLUMN token_recuperacao.id_token IS 'AUXILIAR T01 - PK';
COMMENT ON COLUMN token_recuperacao.usuario_id IS 'AUXILIAR T01 - Usuário';
COMMENT ON COLUMN token_recuperacao.token_hash IS 'AUXILIAR T01 - SHA-256 do token (o token puro nunca é gravado)';
COMMENT ON COLUMN token_recuperacao.expira_em IS 'AUXILIAR T01 - Agora + 1 hora';
COMMENT ON COLUMN token_recuperacao.usado_em IS 'AUXILIAR T01 - Uso único';
