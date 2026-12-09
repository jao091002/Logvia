-- =====================================================================
-- SVC Logvia — 03_views.sql
-- Views das telas e indicadores. "Hoje" = fn_hoje() (CURRENT_DATE no fuso
-- America/Sao_Paulo, D9/D10): as views não dependem do job diário.
-- =====================================================================

-- RN02 / T07: veículos que podem ser alocados (sem olhar o período).
CREATE VIEW vw_veiculo_alocavel AS
SELECT v.*
FROM veiculo v
WHERE v.status_veiculo NOT IN ('Em manutenção', 'Inativo')
  AND v.vencimento_licenciamento >= fn_hoje()
  AND v.vencimento_seguro >= fn_hoje();
COMMENT ON VIEW vw_veiculo_alocavel IS 'RN02, T07 - veículos alocáveis; o período (RN03) e a capacidade (RN04) são aplicados em fn_veiculos_alocaveis()';

-- RN02 + RN03 + RN04 para um pedido concreto (T07).
CREATE FUNCTION fn_veiculos_alocaveis(p_saida timestamptz, p_retorno timestamptz, p_passageiros integer, p_ignorar_reserva bigint DEFAULT NULL)
RETURNS SETOF veiculo LANGUAGE sql STABLE AS $$
  SELECT v.* FROM vw_veiculo_alocavel v
  WHERE 1 + p_passageiros <= v.capacidade_passageiros
    AND NOT EXISTS (
      SELECT 1 FROM reserva r
      WHERE r.veiculo_id = v.id_veiculo
        AND r.status_reserva IN ('Veículo alocado', 'Em uso')
        AND r.id_reserva IS DISTINCT FROM p_ignorar_reserva
        AND fn_periodo_reserva(r.data_hora_saida_prevista, r.data_hora_retorno_previsto)
            && fn_periodo_reserva(p_saida, p_retorno))
  ORDER BY v.modelo, v.placa
$$;

-- T08: lista de reservas do dia (saídas até hoje + todos os veículos em uso).
CREATE VIEW vw_reservas_dia AS
SELECT r.id_reserva, r.numero_reserva, r.status_reserva, r.filial_retirada,
       r.data_hora_saida_prevista, r.data_hora_retorno_previsto, r.destino_cidade,
       CASE WHEN r.status_reserva = 'Veículo alocado' THEN 'Saída' ELSE 'Retorno' END AS movimento,
       v.id_veiculo, v.placa, v.modelo, v.km_atual,
       u.nome_completo AS condutor_nome
FROM reserva r
JOIN veiculo v ON v.id_veiculo = r.veiculo_id
JOIN condutor c ON c.id_condutor = r.condutor_id
JOIN usuario u ON u.id_usuario = c.usuario_id
WHERE (r.status_reserva = 'Veículo alocado'
       AND (r.data_hora_saida_prevista AT TIME ZONE 'America/Sao_Paulo')::date <= fn_hoje())
   OR r.status_reserva = 'Em uso';
COMMENT ON VIEW vw_reservas_dia IS 'T08 lista_reservas_dia - a tela filtra por filial_retirada';

-- T09: campos auto km_percorrido e atraso_minutos.
CREATE VIEW vw_checklist_resumo AS
SELECT r.id_reserva, r.numero_reserva, r.veiculo_id, r.condutor_id,
       s.km AS km_saida, s.data_hora AS data_hora_saida, s.nivel_combustivel AS combustivel_saida,
       t.km AS km_retorno, t.data_hora AS data_hora_retorno, t.nivel_combustivel AS combustivel_retorno,
       t.km - s.km AS km_percorrido,
       CASE WHEN t.id_checklist IS NOT NULL THEN
         greatest(0, floor(extract(epoch FROM t.data_hora - r.data_hora_retorno_previsto) / 60))::integer
       END AS atraso_minutos
FROM reserva r
JOIN checklist_veiculo s ON s.reserva_id = r.id_reserva AND s.tipo = 'Saída'
LEFT JOIN checklist_veiculo t ON t.reserva_id = r.id_reserva AND t.tipo = 'Retorno';
COMMENT ON VIEW vw_checklist_resumo IS 'T09 - km_percorrido (retorno - saída) e atraso_minutos (retorno real - retorno previsto)';

-- T10: campo auto preco_litro.
CREATE VIEW vw_abastecimento AS
SELECT a.*, round(a.valor_total / a.litros, 3) AS preco_litro,
       v.placa, v.modelo, r.numero_reserva, u.nome_completo AS condutor_nome, u.id_usuario AS condutor_usuario_id
FROM abastecimento a
JOIN veiculo v ON v.id_veiculo = a.veiculo_id
JOIN reserva r ON r.id_reserva = a.reserva_id
JOIN condutor c ON c.id_condutor = a.condutor_id
JOIN usuario u ON u.id_usuario = c.usuario_id;
COMMENT ON VIEW vw_abastecimento IS 'T10 - preco_litro = valor_total / litros';

-- RN10: consumo médio entre dois abastecimentos de tanque cheio
-- (km entre os dois ÷ litros do último).
CREATE VIEW vw_consumo_medio AS
WITH cheios AS (
  SELECT a.veiculo_id, a.id_abastecimento, a.data_abastecimento, a.km_abastecimento, a.litros,
         lag(a.km_abastecimento) OVER (PARTITION BY a.veiculo_id ORDER BY a.km_abastecimento, a.data_abastecimento) AS km_anterior
  FROM abastecimento a
  WHERE a.tanque_cheio
)
SELECT c.veiculo_id, v.placa, v.modelo, c.id_abastecimento, c.data_abastecimento,
       c.km_anterior, c.km_abastecimento, c.km_abastecimento - c.km_anterior AS km_rodados, c.litros,
       round((c.km_abastecimento - c.km_anterior) / c.litros, 2) AS consumo_km_l,
       row_number() OVER (PARTITION BY c.veiculo_id ORDER BY c.km_abastecimento DESC) = 1 AS mais_recente
FROM cheios c
JOIN veiculo v ON v.id_veiculo = c.veiculo_id
WHERE c.km_anterior IS NOT NULL;
COMMENT ON VIEW vw_consumo_medio IS 'RN10 - consumo médio (km/l) entre dois abastecimentos de tanque cheio';

-- RF17 / T12: vencimentos em até 30 dias (e vencidos) + revisão a menos de 1.000 km.
CREATE VIEW vw_vencimentos AS
SELECT 'Licenciamento'::varchar AS tipo, v.id_veiculo, NULL::bigint AS id_condutor, v.placa::varchar AS referencia,
       v.filial_base, v.vencimento_licenciamento AS data_vencimento, (v.vencimento_licenciamento - fn_hoje()) AS dias_restantes,
       NULL::integer AS km_restantes
FROM veiculo v WHERE v.status_veiculo <> 'Inativo' AND v.vencimento_licenciamento <= fn_hoje() + 30
UNION ALL
SELECT 'Seguro', v.id_veiculo, NULL, v.placa, v.filial_base, v.vencimento_seguro, v.vencimento_seguro - fn_hoje(), NULL
FROM veiculo v WHERE v.status_veiculo <> 'Inativo' AND v.vencimento_seguro <= fn_hoje() + 30
UNION ALL
SELECT 'Revisão', v.id_veiculo, NULL, v.placa, v.filial_base, NULL, NULL, v.km_proxima_revisao - v.km_atual
FROM veiculo v WHERE v.status_veiculo <> 'Inativo' AND v.km_proxima_revisao - v.km_atual <= 1000
UNION ALL
SELECT 'CNH', NULL, c.id_condutor, u.nome_completo, NULL, c.validade_cnh, c.validade_cnh - fn_hoje(), NULL
FROM condutor c JOIN usuario u ON u.id_usuario = c.usuario_id
WHERE u.status_usuario = 'Ativo' AND c.validade_cnh <= fn_hoje() + 30;
COMMENT ON VIEW vw_vencimentos IS 'RF17, T12 - licenciamento, seguro e CNH em até 30 dias; revisão a menos de 1.000 km';

-- RF13, RF18 / T12: indicadores da frota em linhas (indicador, chave, valor).
-- D8 — SUPOSIÇÃO A CONFIRMAR COM O PROFESSOR: horas úteis = seg–sex, 08h–18h
-- (10 h/dia, 50 h por semana). A taxa de ocupação usa a semana atual.
CREATE VIEW vw_painel_frota AS
WITH semana AS (
  SELECT (d::date + time '08:00') AT TIME ZONE 'America/Sao_Paulo' AS ini,
         (d::date + time '18:00') AT TIME ZONE 'America/Sao_Paulo' AS fim
  FROM generate_series(date_trunc('week', fn_hoje()::timestamp),
                       date_trunc('week', fn_hoje()::timestamp) + interval '4 days',
                       interval '1 day') AS d
),
ocupacao AS (
  SELECT v.id_veiculo, v.placa,
         coalesce(sum(CASE WHEN r.id_reserva IS NULL THEN 0 ELSE
           extract(epoch FROM least(s.fim, r.data_hora_retorno_previsto) - greatest(s.ini, r.data_hora_saida_prevista)) / 3600.0
         END), 0) AS horas
  FROM veiculo v
  CROSS JOIN semana s
  LEFT JOIN reserva r ON r.veiculo_id = v.id_veiculo
       AND r.status_reserva IN ('Veículo alocado', 'Em uso', 'Devolvida', 'Com pendência', 'Encerrada')
       AND r.data_hora_saida_prevista < s.fim AND r.data_hora_retorno_previsto > s.ini
  WHERE v.status_veiculo <> 'Inativo'
  GROUP BY v.id_veiculo, v.placa
),
km AS (
  SELECT cr.veiculo_id, cr.km_percorrido, u.setor_id
  FROM vw_checklist_resumo cr
  JOIN condutor c ON c.id_condutor = cr.condutor_id
  JOIN usuario u ON u.id_usuario = c.usuario_id
  WHERE cr.km_percorrido IS NOT NULL
)
SELECT 'Ocupação semanal'::varchar AS indicador, o.placa::varchar AS chave, o.id_veiculo AS referencia_id,
       round(o.horas::numeric, 1) AS valor, round((o.horas / 50.0 * 100)::numeric, 1) AS percentual
FROM ocupacao o
UNION ALL
SELECT 'Km por veículo', v.placa, v.id_veiculo, coalesce(sum(k.km_percorrido), 0), NULL
FROM veiculo v LEFT JOIN km k ON k.veiculo_id = v.id_veiculo
GROUP BY v.id_veiculo, v.placa
UNION ALL
SELECT 'Km por setor', s.sigla_setor, s.id_setor, sum(k.km_percorrido), NULL
FROM km k JOIN setor s ON s.id_setor = k.setor_id
GROUP BY s.id_setor, s.sigla_setor
UNION ALL
SELECT 'Gasto com combustível', v.placa, v.id_veiculo, sum(a.valor_total), NULL
FROM abastecimento a JOIN veiculo v ON v.id_veiculo = a.veiculo_id
GROUP BY v.id_veiculo, v.placa
UNION ALL
SELECT 'Ocorrências por tipo', o.tipo_ocorrencia, NULL, count(*), NULL
FROM ocorrencia o GROUP BY o.tipo_ocorrencia
UNION ALL
SELECT 'Ocorrências por condutor', u.nome_completo, c.id_condutor, count(*), NULL
FROM ocorrencia o JOIN condutor c ON c.id_condutor = o.condutor_id JOIN usuario u ON u.id_usuario = c.usuario_id
GROUP BY c.id_condutor, u.nome_completo;
COMMENT ON VIEW vw_painel_frota IS 'RF13, RF18, T12 - ocupação semanal (horas úteis seg-sex 08h-18h, D8), km por veículo/setor, gasto com combustível, ocorrências por tipo/condutor';

-- RF06: o que aguarda ação de cada usuário, conforme o perfil.
CREATE VIEW vw_minhas_pendencias AS
WITH rs AS (
  SELECT r.id_reserva, r.numero_reserva, r.status_reserva, r.data_hora_saida_prevista,
         u.id_usuario AS solicitante, u.nome_completo AS solicitante_nome, s.gestor_id
  FROM reserva r
  JOIN condutor c ON c.id_condutor = r.condutor_id
  JOIN usuario u ON u.id_usuario = c.usuario_id
  JOIN setor s ON s.id_setor = u.setor_id
)
-- Gestor: aprovação nível 1 do seu setor
SELECT rs.gestor_id AS usuario_id, 'Aprovar reserva'::varchar AS tipo,
       (rs.numero_reserva || ' - ' || rs.solicitante_nome)::varchar AS descricao,
       ('/reservas/' || rs.id_reserva)::varchar AS link, rs.data_hora_saida_prevista AS data_ref
FROM rs WHERE rs.status_reserva = 'Solicitada' AND rs.gestor_id IS DISTINCT FROM rs.solicitante
UNION ALL
-- Gerente administrativo: nível 2 (exceção) e nível 1 quando o gestor é o solicitante
SELECT g.id_usuario,
       CASE WHEN rs.status_reserva = 'Aguardando gerente' THEN 'Aprovar exceção (RN05)' ELSE 'Aprovar reserva do gestor' END,
       rs.numero_reserva || ' - ' || rs.solicitante_nome, '/reservas/' || rs.id_reserva, rs.data_hora_saida_prevista
FROM rs CROSS JOIN usuario g
WHERE g.perfil_acesso = 'Gerente administrativo' AND g.status_usuario = 'Ativo' AND g.id_usuario <> rs.solicitante
  AND (rs.status_reserva = 'Aguardando gerente' OR (rs.status_reserva = 'Solicitada' AND rs.gestor_id = rs.solicitante))
UNION ALL
-- Analista de frota: alocação, sem veículo e pendências
SELECT a.id_usuario,
       CASE rs.status_reserva WHEN 'Aprovada pelo gestor' THEN 'Alocar veículo'
                              WHEN 'Sem veículo disponível' THEN 'Tentar alocar novamente'
                              ELSE 'Resolver pendência' END,
       rs.numero_reserva || ' - ' || rs.solicitante_nome, '/reservas/' || rs.id_reserva, rs.data_hora_saida_prevista
FROM rs CROSS JOIN usuario a
WHERE a.perfil_acesso = 'Analista de frota' AND a.status_usuario = 'Ativo'
  AND rs.status_reserva IN ('Aprovada pelo gestor', 'Sem veículo disponível', 'Com pendência')
UNION ALL
-- Analista de frota: ocorrências abertas
SELECT a.id_usuario, 'Tratar ocorrência', o.numero_ocorrencia || ' - ' || o.tipo_ocorrencia,
       '/ocorrencias/' || o.id_ocorrencia, o.data_hora_ocorrencia
FROM ocorrencia o CROSS JOIN usuario a
WHERE a.perfil_acesso = 'Analista de frota' AND a.status_usuario = 'Ativo' AND o.status_ocorrencia = 'Aberta'
UNION ALL
-- Portaria: saídas e retornos
SELECT p.id_usuario, CASE d.movimento WHEN 'Saída' THEN 'Registrar saída' ELSE 'Registrar retorno' END,
       d.numero_reserva || ' - ' || d.placa || ' - ' || d.condutor_nome, '/portaria/' || d.id_reserva,
       CASE d.movimento WHEN 'Saída' THEN d.data_hora_saida_prevista ELSE d.data_hora_retorno_previsto END
FROM vw_reservas_dia d CROSS JOIN usuario p
WHERE p.perfil_acesso = 'Portaria' AND p.status_usuario = 'Ativo'
UNION ALL
-- Condutor: retirar/devolver veículo
SELECT rs.solicitante, CASE rs.status_reserva WHEN 'Veículo alocado' THEN 'Retirar veículo na portaria' ELSE 'Devolver veículo' END,
       rs.numero_reserva, '/reservas/' || rs.id_reserva, rs.data_hora_saida_prevista
FROM rs WHERE rs.status_reserva IN ('Veículo alocado', 'Em uso')
UNION ALL
-- Condutor: ocorrências sem ciência
SELECT c.usuario_id, 'Dar ciência em ocorrência', o.numero_ocorrencia || ' - ' || o.tipo_ocorrencia,
       '/ocorrencias/' || o.id_ocorrencia, o.data_hora_ocorrencia
FROM ocorrencia o JOIN condutor c ON c.id_condutor = o.condutor_id
WHERE NOT o.ciencia_condutor;
COMMENT ON VIEW vw_minhas_pendencias IS 'RF06 - pendências por usuário, conforme o perfil';
