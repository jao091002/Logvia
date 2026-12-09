-- =====================================================================
-- SVC Logvia — 02_functions.sql
-- Funções auxiliares, numeração RV/OC e triggers das regras RN01–RN11,
-- histórico (seção 5), notificações (RF07) e auditoria (RF05).
--
-- Variáveis de sessão (sempre com SET LOCAL / set_config(..., true)):
--   app.usuario_id       quem está agindo (obrigatória — D4)
--   app.comentario       comentário/motivo gravado no reserva_historico
--   app.execucao_sistema 'on' só dentro de fn_marcar_nao_compareceu(),
--                        fn_recalcular_autorizacao() e do bloqueio RN11 (D2)
--   app.modo_seed        'on' só no seed; desliga APENAS a regra das 2 h (D6)
-- Fuso: America/Sao_Paulo (D9).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Auxiliares
-- ---------------------------------------------------------------------
CREATE FUNCTION fn_hoje() RETURNS date LANGUAGE sql STABLE AS
$$ SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date $$;
COMMENT ON FUNCTION fn_hoje() IS 'Data de hoje no fuso America/Sao_Paulo (D9); equivale a CURRENT_DATE no fuso da empresa';

CREATE FUNCTION fn_usuario_atual() RETURNS bigint LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('app.usuario_id', true), '')::bigint $$;

CREATE FUNCTION fn_execucao_sistema() RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT coalesce(current_setting('app.execucao_sistema', true), '') = 'on' $$;

-- D4: sem app.usuario_id (e fora da execução do sistema) a operação é recusada.
CREATE FUNCTION fn_autor_obrigatorio() RETURNS bigint LANGUAGE plpgsql STABLE AS $$
DECLARE v bigint := fn_usuario_atual();
BEGIN
  IF v IS NULL AND NOT fn_execucao_sistema() THEN
    RAISE EXCEPTION 'Operação sem usuário identificado: defina SET LOCAL app.usuario_id (D4).';
  END IF;
  RETURN v;
END $$;

-- Condutor apto (RN01): usuário ativo, termo assinado, sem bloqueio vigente
-- e CNH válida até a data informada.
CREATE FUNCTION fn_condutor_apto(p_condutor bigint, p_ate date) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM condutor c JOIN usuario u ON u.id_usuario = c.usuario_id
    WHERE c.id_condutor = p_condutor
      AND u.status_usuario = 'Ativo'
      AND c.termo_assinado
      AND (c.bloqueado_ate IS NULL OR c.bloqueado_ate < fn_hoje())
      AND c.validade_cnh >= greatest(fn_hoje(), p_ate))
$$;

-- RN05: tipo de exceção da reserva.
CREATE FUNCTION fn_calcular_excecao(p_dist integer, p_saida timestamptz, p_retorno timestamptz)
RETURNS varchar LANGUAGE sql STABLE AS $$
  SELECT nullif(concat_ws(', ',
    CASE WHEN p_dist > 500 THEN 'Distância' END,
    CASE WHEN extract(isodow FROM p_saida AT TIME ZONE 'America/Sao_Paulo') IN (6, 7)
           OR extract(isodow FROM p_retorno AT TIME ZONE 'America/Sao_Paulo') IN (6, 7) THEN 'Fim de semana' END,
    CASE WHEN p_retorno - p_saida > interval '3 days' THEN 'Duração' END), '')::varchar
$$;

-- Numeração sequencial por ano (seção 5 e T11), protegida por lock de transação.
CREATE FUNCTION fn_proximo_numero_reserva() RETURNS varchar LANGUAGE plpgsql AS $$
DECLARE v_ano text := to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY'); v_n integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('RV-' || v_ano));
  SELECT coalesce(max(substr(numero_reserva, 9)::integer), 0) + 1 INTO v_n
    FROM reserva WHERE numero_reserva LIKE 'RV-' || v_ano || '-%';
  RETURN 'RV-' || v_ano || '-' || lpad(v_n::text, 5, '0');
END $$;

CREATE FUNCTION fn_proximo_numero_ocorrencia() RETURNS varchar LANGUAGE plpgsql AS $$
DECLARE v_ano text := to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY'); v_n integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('OC-' || v_ano));
  SELECT coalesce(max(substr(numero_ocorrencia, 9)::integer), 0) + 1 INTO v_n
    FROM ocorrencia WHERE numero_ocorrencia LIKE 'OC-' || v_ano || '-%';
  RETURN 'OC-' || v_ano || '-' || lpad(v_n::text, 4, '0');
END $$;

-- Seção 5: transições de status permitidas.
CREATE FUNCTION fn_transicao_valida(p_de text, p_para text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT (p_de, p_para) IN (
    ('Solicitada', 'Aguardando gerente'), ('Solicitada', 'Aprovada pelo gestor'), ('Solicitada', 'Reprovada'), ('Solicitada', 'Cancelada'),
    ('Aguardando gerente', 'Aprovada pelo gestor'), ('Aguardando gerente', 'Reprovada'), ('Aguardando gerente', 'Cancelada'),
    ('Aprovada pelo gestor', 'Veículo alocado'), ('Aprovada pelo gestor', 'Sem veículo disponível'), ('Aprovada pelo gestor', 'Cancelada'),
    ('Sem veículo disponível', 'Veículo alocado'), ('Sem veículo disponível', 'Cancelada'),
    ('Veículo alocado', 'Em uso'), ('Veículo alocado', 'Cancelada'), ('Veículo alocado', 'Não compareceu'),
    ('Em uso', 'Devolvida'),
    ('Devolvida', 'Encerrada'), ('Devolvida', 'Com pendência'),
    ('Com pendência', 'Encerrada'))
$$;

-- Quem pode aprovar (RF11). Nível 1: gestor do setor do solicitante; se o
-- solicitante é o próprio gestor, sobe para um Gerente administrativo.
-- Nível 2: Gerente administrativo. Ninguém aprova a própria reserva.
CREATE FUNCTION fn_pode_aprovar(p_reserva bigint, p_usuario bigint, p_nivel integer) RETURNS boolean LANGUAGE sql STABLE AS $$
  WITH r AS (
    SELECT u.id_usuario AS solicitante, s.gestor_id
    FROM reserva r JOIN condutor c ON c.id_condutor = r.condutor_id
    JOIN usuario u ON u.id_usuario = c.usuario_id JOIN setor s ON s.id_setor = u.setor_id
    WHERE r.id_reserva = p_reserva),
  a AS (SELECT perfil_acesso, status_usuario FROM usuario WHERE id_usuario = p_usuario)
  SELECT coalesce((
    SELECT p_usuario <> r.solicitante AND a.status_usuario = 'Ativo' AND CASE
      WHEN p_nivel = 1 AND r.gestor_id IS DISTINCT FROM r.solicitante THEN p_usuario = r.gestor_id
      ELSE a.perfil_acesso = 'Gerente administrativo' END
    FROM r, a), false)
$$;

-- Status automático do veículo (D13).
CREATE FUNCTION fn_status_calculado_veiculo(p_veiculo bigint) RETURNS varchar LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM reserva WHERE veiculo_id = p_veiculo AND status_reserva = 'Em uso') THEN 'Em uso'
    WHEN EXISTS (SELECT 1 FROM reserva WHERE veiculo_id = p_veiculo AND status_reserva = 'Veículo alocado') THEN 'Reservado'
    ELSE 'Disponível' END::varchar
$$;

CREATE FUNCTION fn_atualizar_status_veiculo(p_veiculo bigint) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_calc varchar := fn_status_calculado_veiculo(p_veiculo);
BEGIN
  UPDATE veiculo SET status_veiculo = v_calc
   WHERE id_veiculo = p_veiculo
     AND status_veiculo NOT IN ('Em manutenção', 'Inativo')
     AND status_veiculo <> v_calc;
END $$;

-- RN09: reserva em uso no momento (período real: check-out até check-in, ou até agora).
CREATE FUNCTION fn_reserva_no_momento(p_veiculo bigint, p_momento timestamptz) RETURNS bigint LANGUAGE sql STABLE AS $$
  SELECT r.id_reserva
  FROM reserva r
  JOIN checklist_veiculo s ON s.reserva_id = r.id_reserva AND s.tipo = 'Saída'
  LEFT JOIN checklist_veiculo t ON t.reserva_id = r.id_reserva AND t.tipo = 'Retorno'
  WHERE r.veiculo_id = p_veiculo
    AND p_momento >= s.data_hora
    AND p_momento <= coalesce(t.data_hora, now())
  ORDER BY s.data_hora DESC
  LIMIT 1
$$;

-- ---------------------------------------------------------------------
-- Notificações (RF07) — próximo responsável conforme a seção 5 (D11)
-- ---------------------------------------------------------------------
CREATE FUNCTION fn_notificar(p_usuario bigint, p_msg text, p_link text) RETURNS void LANGUAGE sql AS $$
  INSERT INTO notificacao (usuario_id, mensagem, link_registro) VALUES (p_usuario, left(p_msg, 300), left(p_link, 200))
$$;

CREATE FUNCTION fn_notificar_perfil(p_perfil text, p_msg text, p_link text, p_exceto bigint) RETURNS void LANGUAGE sql AS $$
  INSERT INTO notificacao (usuario_id, mensagem, link_registro)
  SELECT id_usuario, left(p_msg, 300), left(p_link, 200) FROM usuario
  WHERE perfil_acesso = p_perfil AND status_usuario = 'Ativo' AND id_usuario IS DISTINCT FROM p_exceto
$$;

CREATE FUNCTION fn_notificar_reserva(p_reserva bigint) RETURNS void LANGUAGE plpgsql AS $$
DECLARE r record; v_link text := '/reservas/' || p_reserva; v_txt text;
BEGIN
  SELECT rv.numero_reserva, rv.status_reserva, rv.observacao_frota, rv.data_hora_saida_prevista,
         c.usuario_id AS solicitante, s.gestor_id, v.placa, v.modelo
    INTO r
    FROM reserva rv JOIN condutor c ON c.id_condutor = rv.condutor_id
    JOIN usuario u ON u.id_usuario = c.usuario_id JOIN setor s ON s.id_setor = u.setor_id
    LEFT JOIN veiculo v ON v.id_veiculo = rv.veiculo_id
   WHERE rv.id_reserva = p_reserva;
  v_txt := 'Reserva ' || r.numero_reserva;

  CASE r.status_reserva
    WHEN 'Solicitada' THEN
      IF r.gestor_id IS DISTINCT FROM r.solicitante THEN
        PERFORM fn_notificar(r.gestor_id, v_txt || ' aguarda sua aprovação.', v_link);
      ELSE
        PERFORM fn_notificar_perfil('Gerente administrativo', v_txt || ' (solicitada pelo gestor do setor) aguarda aprovação.', v_link, r.solicitante);
      END IF;
    WHEN 'Aguardando gerente' THEN
      PERFORM fn_notificar_perfil('Gerente administrativo', v_txt || ' tem exceção (RN05) e aguarda sua aprovação.', v_link, r.solicitante);
    WHEN 'Aprovada pelo gestor' THEN
      PERFORM fn_notificar_perfil('Analista de frota', v_txt || ' foi aprovada e aguarda alocação de veículo.', v_link, NULL);
    WHEN 'Sem veículo disponível' THEN
      PERFORM fn_notificar(r.solicitante, v_txt || ': no momento não há veículo disponível. A Frota vai avisar se conseguir alocar.', v_link);
    WHEN 'Veículo alocado' THEN
      PERFORM fn_notificar(r.solicitante, v_txt || ': veículo ' || r.placa || ' (' || r.modelo || ') alocado.'
        || coalesce(' Instruções: ' || r.observacao_frota, ''), v_link);
      PERFORM fn_notificar_perfil('Portaria', v_txt || ': saída do veículo ' || r.placa || ' em '
        || to_char(r.data_hora_saida_prevista AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') || '.', v_link, NULL);
    WHEN 'Devolvida', 'Com pendência' THEN
      PERFORM fn_notificar_perfil('Analista de frota', v_txt || ' — ' || r.status_reserva || '.', v_link, NULL);
    WHEN 'Encerrada', 'Cancelada', 'Reprovada', 'Não compareceu' THEN
      PERFORM fn_notificar(r.solicitante, v_txt || ' — ' || r.status_reserva || '.', v_link);
    ELSE
      NULL;
  END CASE;
END $$;

-- ---------------------------------------------------------------------
-- Auditoria (RF05) — cadastros: setor, usuario, veiculo, condutor
-- TG_ARGV[0] = coluna PK; TG_ARGV[1] = coluna de status (para INATIVACAO)
-- ---------------------------------------------------------------------
CREATE FUNCTION trg_auditoria() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_old jsonb; v_new jsonb; v_acao text; v_autor bigint; v_status text := TG_ARGV[1];
BEGIN
  IF TG_OP <> 'INSERT' THEN v_old := to_jsonb(OLD); END IF;
  v_new := to_jsonb(NEW);
  IF TG_OP = 'UPDATE' THEN
    IF TG_TABLE_NAME = 'usuario' THEN
      -- tentativas de login não são alteração de cadastro
      IF (v_old - ARRAY['tentativas_login', 'bloqueado_ate']) = (v_new - ARRAY['tentativas_login', 'bloqueado_ate']) THEN
        RETURN NULL;
      END IF;
    ELSIF v_old = v_new THEN
      RETURN NULL;
    END IF;
  END IF;

  v_autor := fn_autor_obrigatorio();
  v_acao := CASE
    WHEN TG_OP = 'INSERT' THEN 'INSERT'
    WHEN v_status IS NOT NULL AND v_new ->> v_status = 'Inativo' AND v_old ->> v_status <> 'Inativo' THEN 'INATIVACAO'
    ELSE 'UPDATE' END;
  IF v_autor IS NULL THEN v_acao := 'AUTO_' || v_acao; END IF;

  IF TG_TABLE_NAME = 'usuario' THEN
    IF TG_OP = 'UPDATE' AND v_old ->> 'senha_hash' <> v_new ->> 'senha_hash' THEN
      v_new := v_new || jsonb_build_object('senha_alterada', true);
    END IF;
    v_old := v_old - 'senha_hash';
    v_new := v_new - 'senha_hash';
  END IF;

  INSERT INTO log_auditoria (usuario_id, tabela_afetada, registro_id, acao, valor_anterior, valor_novo)
  VALUES (v_autor, TG_TABLE_NAME, (v_new ->> TG_ARGV[0])::bigint, v_acao, v_old, v_new);
  RETURN NULL;
END $$;

CREATE TRIGGER trg_auditoria_setor AFTER INSERT OR UPDATE ON setor
  FOR EACH ROW EXECUTE FUNCTION trg_auditoria('id_setor', 'status_setor');
CREATE TRIGGER trg_auditoria_usuario AFTER INSERT OR UPDATE ON usuario
  FOR EACH ROW EXECUTE FUNCTION trg_auditoria('id_usuario', 'status_usuario');
CREATE TRIGGER trg_auditoria_veiculo AFTER INSERT OR UPDATE ON veiculo
  FOR EACH ROW EXECUTE FUNCTION trg_auditoria('id_veiculo', 'status_veiculo');
CREATE TRIGGER trg_auditoria_condutor AFTER INSERT OR UPDATE ON condutor
  FOR EACH ROW EXECUTE FUNCTION trg_auditoria('id_condutor');
CREATE TRIGGER trg_auditoria_marca_veiculo AFTER INSERT OR UPDATE ON marca_veiculo
  FOR EACH ROW EXECUTE FUNCTION trg_auditoria('id_marca', 'status_marca');

-- ---------------------------------------------------------------------
-- setor (T02) — D1: gestor com perfil de gestão
-- ---------------------------------------------------------------------
CREATE FUNCTION trg_setor_gestor_perfil() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.gestor_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM usuario WHERE id_usuario = NEW.gestor_id AND status_usuario = 'Ativo'
        AND perfil_acesso IN ('Gestor', 'Gerente administrativo')) THEN
    RAISE EXCEPTION 'T02: o gestor do setor precisa ser um usuário ativo com perfil Gestor ou Gerente administrativo.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_setor_gestor_perfil BEFORE INSERT OR UPDATE OF gestor_id ON setor
  FOR EACH ROW EXECUTE FUNCTION trg_setor_gestor_perfil();

-- ---------------------------------------------------------------------
-- usuario (T03)
-- ---------------------------------------------------------------------
CREATE FUNCTION trg_usuario_setor_ativo() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM setor WHERE id_setor = NEW.setor_id AND status_setor = 'Ativo') THEN
    RAISE EXCEPTION 'T03: o setor do usuário precisa estar ativo.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_usuario_setor_ativo BEFORE INSERT OR UPDATE OF setor_id ON usuario
  FOR EACH ROW EXECUTE FUNCTION trg_usuario_setor_ativo();

-- T03 observações: não é permitido inativar (ou rebaixar) o único Administrador ativo.
CREATE FUNCTION trg_usuario_unico_admin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.perfil_acesso = 'Administrador' AND OLD.status_usuario = 'Ativo'
     AND NOT (NEW.perfil_acesso = 'Administrador' AND NEW.status_usuario = 'Ativo')
     AND NOT EXISTS (SELECT 1 FROM usuario WHERE perfil_acesso = 'Administrador'
                       AND status_usuario = 'Ativo' AND id_usuario <> OLD.id_usuario) THEN
    RAISE EXCEPTION 'T03: não é permitido inativar o único Administrador ativo.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_usuario_unico_admin BEFORE UPDATE OF perfil_acesso, status_usuario ON usuario
  FOR EACH ROW EXECUTE FUNCTION trg_usuario_unico_admin();

-- ---------------------------------------------------------------------
-- marca_veiculo (D18)
-- ---------------------------------------------------------------------
-- Renomear uma marca atualiza os veículos que usam o nome antigo.
CREATE FUNCTION trg_marca_renomear() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.nome_marca IS DISTINCT FROM OLD.nome_marca THEN
    PERFORM set_config('app.renomeando_marca', 'on', true);
    UPDATE veiculo SET marca = NEW.nome_marca WHERE lower(marca) = lower(OLD.nome_marca);
    PERFORM set_config('app.renomeando_marca', '', true);
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER trg_marca_renomear AFTER UPDATE OF nome_marca ON marca_veiculo
  FOR EACH ROW EXECUTE FUNCTION trg_marca_renomear();

-- ---------------------------------------------------------------------
-- veiculo (T04)
-- ---------------------------------------------------------------------
-- D18: a marca precisa estar cadastrada e ativa; grava a grafia oficial.
-- Só confere quando a marca muda: inativar uma marca não afeta os veículos dela.
CREATE FUNCTION trg_veiculo_marca() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_nome varchar; v_status varchar;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.marca IS NOT DISTINCT FROM OLD.marca THEN RETURN NEW; END IF;
  SELECT nome_marca, status_marca INTO v_nome, v_status FROM marca_veiculo WHERE lower(nome_marca) = lower(btrim(NEW.marca));
  IF v_nome IS NULL THEN
    RAISE EXCEPTION 'T04: a marca "%" não está cadastrada. Peça ao Administrador para incluí-la em Marcas.', NEW.marca;
  END IF;
  IF v_status <> 'Ativo' AND coalesce(current_setting('app.renomeando_marca', true), '') <> 'on' THEN
    RAISE EXCEPTION 'T04: a marca "%" está inativa.', v_nome;
  END IF;
  NEW.marca := v_nome;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_veiculo_marca BEFORE INSERT OR UPDATE OF marca ON veiculo
  FOR EACH ROW EXECUTE FUNCTION trg_veiculo_marca();

CREATE FUNCTION trg_veiculo_ano_modelo() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.ano_modelo < 2000 OR NEW.ano_modelo > extract(year FROM now() AT TIME ZONE 'America/Sao_Paulo') + 1 THEN
    RAISE EXCEPTION 'T04: o ano/modelo deve estar entre 2000 e o ano atual + 1.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_veiculo_ano_modelo BEFORE INSERT OR UPDATE OF ano_modelo ON veiculo
  FOR EACH ROW EXECUTE FUNCTION trg_veiculo_ano_modelo();

-- D5: só no cadastro/edição do campo. O check-in nunca é bloqueado.
CREATE FUNCTION trg_veiculo_km_revisao() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.km_proxima_revisao <= NEW.km_atual THEN
    RAISE EXCEPTION 'T04: o km da próxima revisão deve ser maior que o km atual (%).', NEW.km_atual;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_veiculo_km_revisao BEFORE INSERT OR UPDATE OF km_proxima_revisao ON veiculo
  FOR EACH ROW EXECUTE FUNCTION trg_veiculo_km_revisao();

-- Status: 'Reservado' e 'Em uso' são automáticos (D13).
CREATE FUNCTION trg_veiculo_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status_veiculo IN ('Reservado', 'Em uso') THEN
      RAISE EXCEPTION 'T04: os status Reservado e Em uso são definidos automaticamente.';
    END IF;
  ELSIF NEW.status_veiculo IS DISTINCT FROM OLD.status_veiculo THEN
    IF NEW.status_veiculo = 'Disponível' THEN
      NEW.status_veiculo := fn_status_calculado_veiculo(NEW.id_veiculo);
    ELSIF NEW.status_veiculo IN ('Reservado', 'Em uso')
          AND NEW.status_veiculo <> fn_status_calculado_veiculo(NEW.id_veiculo) THEN
      RAISE EXCEPTION 'T04: os status Reservado e Em uso são definidos automaticamente.';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_veiculo_status BEFORE INSERT OR UPDATE OF status_veiculo ON veiculo
  FOR EACH ROW EXECUTE FUNCTION trg_veiculo_status();

-- ---------------------------------------------------------------------
-- condutor (T05) — campo auto "autorizado"
-- ---------------------------------------------------------------------
CREATE FUNCTION trg_condutor_autorizado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.usuario_id <> OLD.usuario_id THEN
    IF NOT EXISTS (SELECT 1 FROM usuario WHERE id_usuario = NEW.usuario_id AND status_usuario = 'Ativo') THEN
      RAISE EXCEPTION 'T05: o condutor precisa ser um usuário ativo.';
    END IF;
  END IF;
  IF NOT NEW.termo_assinado THEN NEW.data_termo := NULL; END IF;
  NEW.autorizado := NEW.termo_assinado
    AND NEW.validade_cnh >= fn_hoje()
    AND (NEW.bloqueado_ate IS NULL OR NEW.bloqueado_ate < fn_hoje());
  RETURN NEW;
END $$;
CREATE TRIGGER trg_condutor_autorizado BEFORE INSERT OR UPDATE ON condutor
  FOR EACH ROW EXECUTE FUNCTION trg_condutor_autorizado();

-- ---------------------------------------------------------------------
-- reserva (T06, T07, seção 5)
-- ---------------------------------------------------------------------
CREATE FUNCTION trg_reserva_bi() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_setor bigint; v_gestor bigint;
BEGIN
  PERFORM fn_autor_obrigatorio();
  NEW.status_reserva := 'Solicitada';
  NEW.numero_reserva := fn_proximo_numero_reserva();
  NEW.veiculo_id := NULL;
  NEW.aprovador_id := NULL;
  NEW.data_alocacao := NULL;

  -- RN01
  IF NOT fn_condutor_apto(NEW.condutor_id, (NEW.data_hora_retorno_previsto AT TIME ZONE 'America/Sao_Paulo')::date) THEN
    RAISE EXCEPTION 'RN01: condutor não autorizado ou com CNH vencida até a data de retorno.';
  END IF;

  -- T06: mínimo 2 h de antecedência (desligado só no seed — D6)
  IF coalesce(current_setting('app.modo_seed', true), '') <> 'on'
     AND NEW.data_hora_saida_prevista < now() + interval '2 hours' THEN
    RAISE EXCEPTION 'T06: a saída precisa ter no mínimo 2 horas de antecedência.';
  END IF;

  -- Setor sem gestor: não há quem aprove o nível 1
  SELECT u.setor_id, s.gestor_id INTO v_setor, v_gestor
    FROM condutor c JOIN usuario u ON u.id_usuario = c.usuario_id JOIN setor s ON s.id_setor = u.setor_id
   WHERE c.id_condutor = NEW.condutor_id;
  IF v_gestor IS NULL THEN
    RAISE EXCEPTION 'T06: o setor do solicitante não tem gestor definido; não é possível solicitar reserva.';
  END IF;

  -- RN05
  NEW.tipo_excecao := fn_calcular_excecao(NEW.distancia_estimada_km, NEW.data_hora_saida_prevista, NEW.data_hora_retorno_previsto);
  RETURN NEW;
END $$;
CREATE TRIGGER trg_reserva_bi BEFORE INSERT ON reserva FOR EACH ROW EXECUTE FUNCTION trg_reserva_bi();

CREATE FUNCTION trg_reserva_bu() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v record;
BEGIN
  IF NEW.numero_reserva <> OLD.numero_reserva OR NEW.condutor_id <> OLD.condutor_id THEN
    RAISE EXCEPTION 'O número e o condutor da reserva não podem ser alterados.';
  END IF;

  IF (NEW.distancia_estimada_km, NEW.data_hora_saida_prevista, NEW.data_hora_retorno_previsto)
     IS DISTINCT FROM (OLD.distancia_estimada_km, OLD.data_hora_saida_prevista, OLD.data_hora_retorno_previsto) THEN
    IF OLD.status_reserva <> 'Solicitada' THEN
      RAISE EXCEPTION 'Período e distância só podem ser alterados enquanto a reserva está Solicitada.';
    END IF;
    NEW.tipo_excecao := fn_calcular_excecao(NEW.distancia_estimada_km, NEW.data_hora_saida_prevista, NEW.data_hora_retorno_previsto);
  END IF;

  IF NEW.status_reserva <> OLD.status_reserva AND NOT fn_transicao_valida(OLD.status_reserva, NEW.status_reserva) THEN
    RAISE EXCEPTION 'Mudança de status inválida: % → %.', OLD.status_reserva, NEW.status_reserva;
  END IF;

  IF NEW.veiculo_id IS DISTINCT FROM OLD.veiculo_id AND NEW.status_reserva <> 'Veículo alocado' THEN
    RAISE EXCEPTION 'T07: o veículo só pode ser definido na alocação.';
  END IF;

  -- Alocação (T07): RN01, RN02, RN04. RN03 é garantida pela constraint ex_reserva_sobreposicao.
  IF NEW.status_reserva = 'Veículo alocado'
     AND (OLD.status_reserva <> 'Veículo alocado' OR NEW.veiculo_id IS DISTINCT FROM OLD.veiculo_id) THEN
    IF NEW.veiculo_id IS NULL THEN
      RAISE EXCEPTION 'T07: informe o veículo a ser alocado.';
    END IF;
    SELECT * INTO v FROM veiculo WHERE id_veiculo = NEW.veiculo_id;
    IF v.status_veiculo IN ('Em manutenção', 'Inativo') THEN
      RAISE EXCEPTION 'RN02: o veículo % está com status %.', v.placa, v.status_veiculo;
    END IF;
    IF v.vencimento_licenciamento < fn_hoje() OR v.vencimento_seguro < fn_hoje() THEN
      RAISE EXCEPTION 'RN02: o veículo % está com licenciamento ou seguro vencido.', v.placa;
    END IF;
    IF 1 + NEW.qtd_passageiros > v.capacidade_passageiros THEN
      RAISE EXCEPTION 'RN04: condutor + % passageiro(s) excede a capacidade do veículo % (%).',
        NEW.qtd_passageiros, v.placa, v.capacidade_passageiros;
    END IF;
    IF NOT fn_condutor_apto(NEW.condutor_id, (NEW.data_hora_retorno_previsto AT TIME ZONE 'America/Sao_Paulo')::date) THEN
      RAISE EXCEPTION 'RN01: o condutor não está autorizado ou a CNH vence antes do retorno.';
    END IF;
    NEW.data_alocacao := now();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_reserva_bu BEFORE UPDATE ON reserva FOR EACH ROW EXECUTE FUNCTION trg_reserva_bu();

-- Histórico + notificação + status do veículo + RN11 (seção 5).
CREATE FUNCTION trg_reserva_status() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_autor bigint; v_coment text;
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status_reserva <> OLD.status_reserva THEN
    v_autor := fn_autor_obrigatorio();
    v_coment := nullif(btrim(coalesce(current_setting('app.comentario', true), '')), '');
    IF v_autor IS NULL THEN
      v_coment := 'Automático (sistema)';
    END IF;
    IF NEW.status_reserva IN ('Cancelada', 'Reprovada', 'Não compareceu') AND v_coment IS NULL THEN
      RAISE EXCEPTION 'Seção 5: informe o motivo para o status %.', NEW.status_reserva;
    END IF;
    INSERT INTO reserva_historico (reserva_id, usuario_id, status_anterior, status_novo, comentario)
    VALUES (NEW.id_reserva, v_autor, CASE WHEN TG_OP = 'UPDATE' THEN OLD.status_reserva END,
            NEW.status_reserva, left(v_coment, 300));
    PERFORM fn_notificar_reserva(NEW.id_reserva);
    IF NEW.status_reserva = 'Não compareceu' THEN
      PERFORM fn_rn11_verificar(NEW.condutor_id);
    END IF;
  END IF;
  IF NEW.veiculo_id IS NOT NULL THEN
    PERFORM fn_atualizar_status_veiculo(NEW.veiculo_id);
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.veiculo_id IS NOT NULL AND OLD.veiculo_id IS DISTINCT FROM NEW.veiculo_id THEN
    PERFORM fn_atualizar_status_veiculo(OLD.veiculo_id);
  END IF;
  RETURN NULL;
END $$;

-- RN11: 2 ou mais "Não compareceu" em 30 dias → bloqueio de 15 dias.
CREATE FUNCTION fn_rn11_verificar(p_condutor bigint) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_qtd integer; v_prev text := coalesce(current_setting('app.execucao_sistema', true), '');
        v_usuario bigint; v_ate date := fn_hoje() + 15;
BEGIN
  SELECT count(*) INTO v_qtd FROM reserva
   WHERE condutor_id = p_condutor AND status_reserva = 'Não compareceu'
     AND data_hora_saida_prevista >= now() - interval '30 days';
  IF v_qtd >= 2 THEN
    PERFORM set_config('app.execucao_sistema', 'on', true);
    UPDATE condutor SET bloqueado_ate = v_ate,
                        motivo_bloqueio = 'RN11 - 2 não comparecimentos em 30 dias'
     WHERE id_condutor = p_condutor AND (bloqueado_ate IS NULL OR bloqueado_ate < v_ate)
     RETURNING usuario_id INTO v_usuario;
    PERFORM set_config('app.execucao_sistema', v_prev, true);
    IF v_usuario IS NOT NULL THEN
      PERFORM fn_notificar(v_usuario, 'Você foi bloqueado para novas reservas até '
        || to_char(v_ate, 'DD/MM/YYYY') || ' (RN11: 2 não comparecimentos em 30 dias).', '/meu-cadastro');
    END IF;
  END IF;
END $$;

CREATE TRIGGER trg_reserva_status AFTER INSERT OR UPDATE OF status_reserva, veiculo_id ON reserva
  FOR EACH ROW EXECUTE FUNCTION trg_reserva_status();

-- ---------------------------------------------------------------------
-- reserva_aprovacao (T07, RF11, RN05)
-- ---------------------------------------------------------------------
CREATE FUNCTION trg_aprovacao_bi() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r record;
BEGIN
  NEW.aprovador_id := coalesce(NEW.aprovador_id, fn_usuario_atual());
  IF NEW.aprovador_id IS DISTINCT FROM fn_usuario_atual() THEN
    RAISE EXCEPTION 'T07: o aprovador deve ser o usuário logado.';
  END IF;
  SELECT * INTO r FROM reserva WHERE id_reserva = NEW.reserva_id FOR UPDATE;
  IF NEW.nivel = 1 AND r.status_reserva <> 'Solicitada' THEN
    RAISE EXCEPTION 'T07: a reserva % não está aguardando a aprovação do gestor.', r.numero_reserva;
  END IF;
  IF NEW.nivel = 2 AND r.status_reserva <> 'Aguardando gerente' THEN
    RAISE EXCEPTION 'T07: a reserva % não está aguardando a aprovação do gerente.', r.numero_reserva;
  END IF;
  IF NOT fn_pode_aprovar(NEW.reserva_id, NEW.aprovador_id, NEW.nivel) THEN
    RAISE EXCEPTION 'T07: você não tem permissão para decidir esta reserva no nível %.', NEW.nivel;
  END IF;
  NEW.data_hora := now();
  RETURN NEW;
END $$;
CREATE TRIGGER trg_aprovacao_bi BEFORE INSERT ON reserva_aprovacao FOR EACH ROW EXECUTE FUNCTION trg_aprovacao_bi();

CREATE FUNCTION trg_fluxo_aprovacao() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_exc varchar; v_novo varchar;
BEGIN
  SELECT tipo_excecao INTO v_exc FROM reserva WHERE id_reserva = NEW.reserva_id;
  IF NEW.decisao_aprovacao = 'Reprovar' THEN
    v_novo := 'Reprovada';
    PERFORM set_config('app.comentario', 'Nível ' || NEW.nivel || ': ' || NEW.justificativa_aprovacao, true);
  ELSE
    v_novo := CASE WHEN NEW.nivel = 1 AND v_exc IS NOT NULL THEN 'Aguardando gerente' ELSE 'Aprovada pelo gestor' END;
    PERFORM set_config('app.comentario', 'Aprovada no nível ' || NEW.nivel
      || CASE WHEN v_novo = 'Aguardando gerente' THEN ' (exceção RN05: ' || v_exc || ')' ELSE '' END
      || coalesce('. ' || nullif(btrim(NEW.justificativa_aprovacao), ''), ''), true);
  END IF;
  UPDATE reserva SET status_reserva = v_novo, aprovador_id = NEW.aprovador_id WHERE id_reserva = NEW.reserva_id;
  RETURN NULL;
END $$;
CREATE TRIGGER trg_fluxo_aprovacao AFTER INSERT ON reserva_aprovacao FOR EACH ROW EXECUTE FUNCTION trg_fluxo_aprovacao();

-- ---------------------------------------------------------------------
-- checklist_veiculo (T08, T09, RF14) — RN06, RN07, RN08
-- ---------------------------------------------------------------------
CREATE FUNCTION trg_checklist_bi() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r record; v record; s record;
BEGIN
  PERFORM fn_autor_obrigatorio();
  IF NOT EXISTS (SELECT 1 FROM usuario WHERE id_usuario = NEW.porteiro_id AND perfil_acesso = 'Portaria' AND status_usuario = 'Ativo') THEN
    RAISE EXCEPTION 'T08/T09: o checklist deve ser registrado por um usuário ativo da Portaria.';
  END IF;
  SELECT * INTO r FROM reserva WHERE id_reserva = NEW.reserva_id FOR UPDATE;
  SELECT * INTO v FROM veiculo WHERE id_veiculo = r.veiculo_id;
  IF NEW.tipo = 'Saída' THEN
    IF r.status_reserva <> 'Veículo alocado' THEN
      RAISE EXCEPTION 'T08: só é possível registrar a saída de reserva com veículo alocado (status atual: %).', r.status_reserva;
    END IF;
    IF NEW.km <> v.km_atual THEN
      RAISE EXCEPTION 'RN06: o km de saída (%) deve ser igual ao km atual do veículo (%).', NEW.km, v.km_atual;
    END IF;
  ELSE
    IF r.status_reserva <> 'Em uso' THEN
      RAISE EXCEPTION 'T09: só é possível registrar o retorno de reserva Em uso (status atual: %).', r.status_reserva;
    END IF;
    SELECT * INTO s FROM checklist_veiculo WHERE reserva_id = NEW.reserva_id AND tipo = 'Saída';
    IF NEW.km <= s.km THEN
      RAISE EXCEPTION 'RN06: o km de retorno (%) deve ser maior que o km de saída (%).', NEW.km, s.km;
    END IF;
    IF NEW.data_hora < s.data_hora THEN
      RAISE EXCEPTION 'T09: a data do retorno não pode ser anterior à da saída.';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_checklist_bi BEFORE INSERT ON checklist_veiculo FOR EACH ROW EXECUTE FUNCTION trg_checklist_bi();

CREATE FUNCTION trg_checklist_ai() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r record; v_pendencia boolean; v_motivos text;
BEGIN
  SELECT * INTO r FROM reserva WHERE id_reserva = NEW.reserva_id;
  IF NEW.tipo = 'Saída' THEN
    PERFORM set_config('app.comentario', 'Check-out com ' || NEW.km || ' km e combustível ' || NEW.nivel_combustivel, true);
    UPDATE reserva SET status_reserva = 'Em uso' WHERE id_reserva = NEW.reserva_id;
  ELSE
    -- RN06: o check-in atualiza o km atual (sem validar a revisão — D5)
    UPDATE veiculo SET km_atual = NEW.km WHERE id_veiculo = r.veiculo_id;
    PERFORM set_config('app.comentario', 'Check-in com ' || NEW.km || ' km e combustível ' || NEW.nivel_combustivel, true);
    UPDATE reserva SET status_reserva = 'Devolvida' WHERE id_reserva = NEW.reserva_id;

    -- RN08: avaria abre ocorrência vinculada ao condutor da reserva
    IF NEW.avarias_identificadas THEN
      INSERT INTO ocorrencia (tipo_ocorrencia, veiculo_id, reserva_id, condutor_id, data_hora_ocorrencia, descricao_ocorrencia)
      VALUES ('Avaria', r.veiculo_id, r.id_reserva, r.condutor_id, NEW.data_hora,
              left('Avaria registrada no check-in: ' || NEW.descricao_avaria, 800));
    END IF;

    -- RN07 / RN08: pendência
    v_pendencia := NEW.nivel_combustivel IN ('Reserva', '1/4') OR NEW.avarias_identificadas;
    v_motivos := concat_ws('; ',
      CASE WHEN NEW.nivel_combustivel IN ('Reserva', '1/4') THEN 'RN07 - devolvido com menos de 1/2 tanque' END,
      CASE WHEN NEW.avarias_identificadas THEN 'RN08 - avaria registrada' END);
    PERFORM set_config('app.comentario', coalesce(nullif(v_motivos, ''), 'Devolução sem pendências'), true);
    UPDATE reserva SET status_reserva = CASE WHEN v_pendencia THEN 'Com pendência' ELSE 'Encerrada' END
     WHERE id_reserva = NEW.reserva_id;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER trg_checklist_ai AFTER INSERT ON checklist_veiculo FOR EACH ROW EXECUTE FUNCTION trg_checklist_ai();

-- D15: exatamente 4 fotos por checklist, conferido no COMMIT.
CREATE FUNCTION trg_checklist_4_fotos() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT count(*) FROM checklist_foto WHERE checklist_id = NEW.id_checklist) <> 4 THEN
    RAISE EXCEPTION 'T08/T09: o checklist exige 4 fotos (frente, traseira, lateral esquerda e lateral direita).';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER trg_checklist_4_fotos AFTER INSERT ON checklist_veiculo
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION trg_checklist_4_fotos();

CREATE FUNCTION trg_checklist_foto_limite() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT count(*) FROM checklist_foto WHERE checklist_id = NEW.checklist_id) >= 4 THEN
    RAISE EXCEPTION 'T08/T09: o checklist já tem 4 fotos.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_checklist_foto_limite BEFORE INSERT ON checklist_foto FOR EACH ROW EXECUTE FUNCTION trg_checklist_foto_limite();

-- ---------------------------------------------------------------------
-- abastecimento (T10, RF15) — D7
-- ---------------------------------------------------------------------
CREATE FUNCTION trg_abastecimento_valida() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r record; v record; s record; t record;
BEGIN
  SELECT * INTO r FROM reserva WHERE id_reserva = NEW.reserva_id;
  IF r.veiculo_id IS DISTINCT FROM NEW.veiculo_id OR r.condutor_id <> NEW.condutor_id THEN
    RAISE EXCEPTION 'T10: o veículo e o condutor devem ser os da reserva %.', r.numero_reserva;
  END IF;
  SELECT * INTO s FROM checklist_veiculo WHERE reserva_id = NEW.reserva_id AND tipo = 'Saída';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'T10: a reserva % ainda não teve check-out.', r.numero_reserva;
  END IF;
  SELECT * INTO t FROM checklist_veiculo WHERE reserva_id = NEW.reserva_id AND tipo = 'Retorno';
  IF NEW.data_abastecimento < s.data_hora OR NEW.data_abastecimento > coalesce(t.data_hora, now()) THEN
    RAISE EXCEPTION 'T10: a data do abastecimento está fora do período da reserva.';
  END IF;
  SELECT * INTO v FROM veiculo WHERE id_veiculo = NEW.veiculo_id;
  IF NOT (NEW.combustivel_abastecido = v.tipo_combustivel
          OR (v.tipo_combustivel = 'Flex' AND NEW.combustivel_abastecido IN ('Gasolina', 'Etanol'))) THEN
    RAISE EXCEPTION 'T10: % não é compatível com o veículo (%).', NEW.combustivel_abastecido, v.tipo_combustivel;
  END IF;
  IF NEW.litros > v.capacidade_tanque THEN
    RAISE EXCEPTION 'T10: os litros (%) excedem a capacidade do tanque (% L).', NEW.litros, v.capacidade_tanque;
  END IF;
  IF NEW.km_abastecimento < s.km OR (t.km IS NOT NULL AND NEW.km_abastecimento > t.km) THEN
    RAISE EXCEPTION 'T10: o km do abastecimento deve ficar entre o km de saída (%)%.', s.km,
      coalesce(' e o km de retorno (' || t.km || ')', '');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_abastecimento_valida BEFORE INSERT OR UPDATE ON abastecimento
  FOR EACH ROW EXECUTE FUNCTION trg_abastecimento_valida();

-- ---------------------------------------------------------------------
-- ocorrencia (T11, RF16) — numeração e RN09
-- ---------------------------------------------------------------------
CREATE FUNCTION trg_ocorrencia_bi() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_veiculo bigint; v_condutor bigint;
BEGIN
  NEW.numero_ocorrencia := fn_proximo_numero_ocorrencia();
  IF NEW.reserva_id IS NULL THEN
    NEW.reserva_id := fn_reserva_no_momento(NEW.veiculo_id, NEW.data_hora_ocorrencia);
  END IF;
  IF NEW.reserva_id IS NOT NULL THEN
    SELECT veiculo_id, condutor_id INTO v_veiculo, v_condutor FROM reserva WHERE id_reserva = NEW.reserva_id;
    IF v_veiculo IS DISTINCT FROM NEW.veiculo_id THEN
      RAISE EXCEPTION 'T11: a reserva informada não é deste veículo.';
    END IF;
    NEW.condutor_id := coalesce(NEW.condutor_id, v_condutor);
  END IF;
  IF NEW.condutor_id IS NULL THEN
    RAISE EXCEPTION 'RN09: nenhuma reserva estava em uso neste veículo nesse horário; informe o condutor.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_ocorrencia_bi BEFORE INSERT ON ocorrencia FOR EACH ROW EXECUTE FUNCTION trg_ocorrencia_bi();

CREATE FUNCTION trg_ocorrencia_bu() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.numero_ocorrencia <> OLD.numero_ocorrencia THEN
    RAISE EXCEPTION 'T11: o número da ocorrência não pode ser alterado.';
  END IF;
  IF OLD.ciencia_condutor AND NOT NEW.ciencia_condutor THEN
    RAISE EXCEPTION 'T11: a ciência do condutor não pode ser desfeita.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_ocorrencia_bu BEFORE UPDATE ON ocorrencia FOR EACH ROW EXECUTE FUNCTION trg_ocorrencia_bu();

CREATE FUNCTION trg_ocorrencia_ai() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM fn_notificar(c.usuario_id, 'Ocorrência ' || NEW.numero_ocorrencia || ' (' || NEW.tipo_ocorrencia
    || ') registrada em seu nome. Confira e dê ciência.', '/ocorrencias/' || NEW.id_ocorrencia)
  FROM condutor c WHERE c.id_condutor = NEW.condutor_id;
  RETURN NULL;
END $$;
CREATE TRIGGER trg_ocorrencia_ai AFTER INSERT ON ocorrencia FOR EACH ROW EXECUTE FUNCTION trg_ocorrencia_ai();

-- ---------------------------------------------------------------------
-- Rotinas diárias (D10: chamadas pelo app — Vercel Cron ou rota protegida)
-- ---------------------------------------------------------------------
-- Seção 5, linha 9: "Não compareceu" 1 h após a saída prevista sem check-out.
CREATE FUNCTION fn_marcar_nao_compareceu() RETURNS integer LANGUAGE plpgsql AS $$
DECLARE v_qtd integer;
        v_prev_sis text := coalesce(current_setting('app.execucao_sistema', true), '');
        v_prev_com text := coalesce(current_setting('app.comentario', true), '');
BEGIN
  PERFORM set_config('app.execucao_sistema', 'on', true);
  PERFORM set_config('app.comentario', 'Automático (sistema)', true);
  UPDATE reserva SET status_reserva = 'Não compareceu'
   WHERE status_reserva = 'Veículo alocado'
     AND data_hora_saida_prevista + interval '1 hour' < now();
  GET DIAGNOSTICS v_qtd = ROW_COUNT;
  PERFORM set_config('app.execucao_sistema', v_prev_sis, true);
  PERFORM set_config('app.comentario', v_prev_com, true);
  RETURN v_qtd;
END $$;

-- T05: recalcula o campo "autorizado" (a CNH vence e o bloqueio expira com o tempo).
CREATE FUNCTION fn_recalcular_autorizacao() RETURNS integer LANGUAGE plpgsql AS $$
DECLARE v_qtd integer; v_prev text := coalesce(current_setting('app.execucao_sistema', true), '');
BEGIN
  PERFORM set_config('app.execucao_sistema', 'on', true);
  UPDATE condutor SET autorizado = NOT autorizado   -- o trigger recalcula o valor correto
   WHERE autorizado IS DISTINCT FROM (termo_assinado AND validade_cnh >= fn_hoje()
                                      AND (bloqueado_ate IS NULL OR bloqueado_ate < fn_hoje()));
  GET DIAGNOSTICS v_qtd = ROW_COUNT;
  PERFORM set_config('app.execucao_sistema', v_prev, true);
  RETURN v_qtd;
END $$;
