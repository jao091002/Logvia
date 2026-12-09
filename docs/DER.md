# DER — SVC Logvia (banco Neon / PostgreSQL)

> Versão de **plano**, aguardando aprovação. Conferida campo a campo contra a seção 10 do `SPEC.md`.
> Atenção: o `SPEC.md` atual foi **reconstruído** a partir dos prompts do aluno; os trechos marcados com [R] nele precisam ser conferidos com o documento original do professor.
> O dicionário de dados completo (com os `COMMENT ON COLUMN`) e as credenciais de teste entram neste arquivo na fase de execução.

## 1. Diagrama

Legenda: **AUX** = item auxiliar autorizado (fora da seção 10, vem das telas). Todas as FKs são `ON DELETE RESTRICT` (RNF06).

```mermaid
erDiagram
    setor ||--o{ usuario : "setor_id"
    usuario |o--o{ setor : "gestor_id"
    usuario ||--o| condutor : "usuario_id"
    usuario ||--o{ notificacao : "usuario_id"
    usuario |o--o{ log_auditoria : "usuario_id (NULL so em AUTO_)"
    usuario ||--o{ token_recuperacao : "AUX usuario_id"
    condutor ||--o{ reserva : "condutor_id"
    usuario |o--o{ reserva : "aprovador_id"
    veiculo |o--o{ reserva : "veiculo_id"
    reserva ||--o{ reserva_aprovacao : "reserva_id"
    usuario ||--o{ reserva_aprovacao : "aprovador_id"
    reserva ||--o{ reserva_historico : "reserva_id"
    usuario |o--o{ reserva_historico : "usuario_id (NULL so Sistema)"
    reserva ||--o{ checklist_veiculo : "reserva_id"
    usuario ||--o{ checklist_veiculo : "porteiro_id"
    checklist_veiculo ||--|{ checklist_foto : "checklist_id (4 fotos)"
    veiculo ||--o{ abastecimento : "veiculo_id"
    reserva ||--o{ abastecimento : "reserva_id"
    condutor ||--o{ abastecimento : "condutor_id"
    veiculo ||--o{ ocorrencia : "veiculo_id"
    reserva |o--o{ ocorrencia : "reserva_id (RN09)"
    condutor ||--o{ ocorrencia : "condutor_id"
    ocorrencia ||--o{ ocorrencia_anexo : "AUX ocorrencia_id"

    setor {
        bigint id_setor PK
        varchar60 nome_setor UK
        varchar6 sigla_setor UK "maiusculas"
        varchar10 centro_custo "9999.99"
        bigint gestor_id FK "Gestor ou Gerente administrativo"
        varchar status_setor "Ativo|Inativo"
    }
    usuario {
        bigint id_usuario PK
        varchar100 nome_completo "min 2 palavras"
        varchar10 matricula UK "so numeros"
        varchar120 email UK "unico em lower()"
        varchar255 senha_hash "bcrypt"
        varchar15 telefone_ramal
        bigint setor_id FK
        varchar60 cargo
        varchar perfil_acesso "6 perfis"
        varchar status_usuario "Ativo|Inativo"
        timestamptz data_cadastro
        smallint tentativas_login
        timestamptz bloqueado_ate
        boolean deve_trocar_senha "AUX T01/T03"
    }
    notificacao {
        bigint id_notificacao PK
        bigint usuario_id FK
        varchar300 mensagem
        varchar200 link_registro
        boolean lida
        timestamptz data_hora
    }
    log_auditoria {
        bigint id_log PK
        bigint usuario_id FK "NULL so se acao AUTO_"
        timestamptz data_hora
        varchar60 tabela_afetada
        bigint registro_id
        varchar20 acao
        jsonb valor_anterior
        jsonb valor_novo
    }
    veiculo {
        bigint id_veiculo PK
        varchar7 placa UK
        varchar11 renavam UK
        varchar30 marca
        varchar40 modelo
        smallint ano_modelo
        varchar20 cor
        varchar categoria_veiculo
        varchar tipo_combustivel
        smallint capacidade_tanque
        smallint capacidade_passageiros
        integer km_atual
        varchar filial_base
        date vencimento_licenciamento
        date vencimento_seguro
        integer km_proxima_revisao
        varchar status_veiculo
    }
    condutor {
        bigint id_condutor PK
        bigint usuario_id FK,UK
        varchar11 numero_cnh UK
        varchar categoria_cnh
        date validade_cnh
        varchar500 arquivo_cnh
        boolean termo_assinado
        date data_termo
        boolean autorizado "auto"
        date bloqueado_ate "auto RN11 ou manual"
        varchar300 motivo_bloqueio
    }
    reserva {
        bigint id_reserva PK
        varchar16 numero_reserva UK "RV-AAAA-NNNNN"
        bigint condutor_id FK
        timestamptz data_hora_saida_prevista
        timestamptz data_hora_retorno_previsto
        varchar filial_retirada
        varchar80 destino_cidade
        varchar200 destino_endereco
        integer distancia_estimada_km
        varchar finalidade
        varchar300 descricao_finalidade
        varchar categoria_desejada
        smallint qtd_passageiros
        varchar300 nomes_passageiros
        varchar60 tipo_excecao "auto RN05"
        bigint veiculo_id FK
        bigint aprovador_id FK
        varchar300 observacao_frota
        varchar status_reserva "12 status"
        timestamptz data_alocacao "AUX T07"
    }
    reserva_aprovacao {
        bigint id_aprovacao PK
        bigint reserva_id FK
        smallint nivel "1 ou 2"
        bigint aprovador_id FK
        varchar decisao_aprovacao
        varchar300 justificativa_aprovacao
        timestamptz data_hora
    }
    reserva_historico {
        bigint id_historico PK
        bigint reserva_id FK
        bigint usuario_id FK "NULL so Sistema"
        timestamptz data_hora
        varchar status_anterior
        varchar status_novo
        varchar300 comentario
    }
    checklist_veiculo {
        bigint id_checklist PK
        bigint reserva_id FK
        varchar tipo "Saida|Retorno"
        timestamptz data_hora
        integer km
        varchar nivel_combustivel
        boolean check_pneus_ok
        boolean check_lataria_ok
        boolean check_documento_ok
        boolean check_equipamentos_ok
        boolean check_limpeza_ok
        varchar300 observacao
        boolean avarias_identificadas
        varchar500 descricao_avaria
        bigint porteiro_id FK
    }
    checklist_foto {
        bigint id_foto PK
        bigint checklist_id FK
        varchar500 caminho_arquivo
    }
    abastecimento {
        bigint id_abastecimento PK
        bigint veiculo_id FK
        bigint reserva_id FK
        bigint condutor_id FK
        timestamptz data_abastecimento
        varchar80 nome_posto
        varchar80 cidade_posto
        varchar combustivel_abastecido
        numeric6_2 litros
        numeric8_2 valor_total
        integer km_abastecimento
        boolean tanque_cheio
        varchar500 cupom_fiscal_arquivo
        varchar forma_pagamento
    }
    ocorrencia {
        bigint id_ocorrencia PK
        varchar12 numero_ocorrencia UK "OC-AAAA-NNNN"
        varchar tipo_ocorrencia
        bigint veiculo_id FK
        bigint reserva_id FK "auto RN09"
        bigint condutor_id FK
        timestamptz data_hora_ocorrencia
        varchar20 numero_auto_infracao
        varchar30 numero_boletim
        text descricao_ocorrencia "ate 800"
        numeric10_2 valor_ocorrencia
        boolean ciencia_condutor
        varchar status_ocorrencia
    }
    ocorrencia_anexo {
        bigint id_anexo PK
        bigint ocorrencia_id FK
        varchar500 caminho_arquivo
    }
    token_recuperacao {
        bigint id_token PK
        bigint usuario_id FK
        varchar token_hash
        timestamptz expira_em
        timestamptz usado_em
    }
    marca_veiculo ||..o{ veiculo : "nome_marca = marca (trigger D18)"
    marca_veiculo {
        bigint id_marca PK
        varchar30 nome_marca UK
        varchar7 status_marca
    }
```

## 2. Conferência com a seção 10 do SPEC

| Tabela da seção 10 | Campos no SPEC | Campos no DER | Situação |
|---|---|---|---|
| setor | 6 | 6 | igual |
| usuario | 13 | 13 + 1 AUX | igual + `deve_trocar_senha` (AUX) |
| notificacao | 6 | 6 | igual |
| log_auditoria | 8 | 8 | igual; `usuario_id` aceita NULL só com `acao` 'AUTO_…' (decisão D2); valores em `jsonb` |
| veiculo | 17 | 17 | igual |
| condutor | 11 | 11 | igual |
| reserva | 19 | 19 + 1 AUX | igual + `data_alocacao` (AUX, T07) |
| reserva_aprovacao | 7 | 7 | igual |
| checklist_veiculo | 15 | 15 | igual |
| checklist_foto | 3 | 3 | igual |
| abastecimento | 14 | 14 | igual |
| ocorrencia | 13 | 13 | igual |
| reserva_historico | 7 | 7 | igual; `usuario_id` aceita NULL só com comentário 'Automático (sistema)' (decisão D2) |

Auxiliares (fora da seção 10, autorizados): `ocorrencia_anexo` (T11), `token_recuperacao` (T01), `usuario.deve_trocar_senha` (T01/T03), `reserva.data_alocacao` (T07).

Campos auto das telas que **não** viram coluna, porque são calculados em view: `km_percorrido` e `atraso_minutos` (T09, `vw_checklist_resumo`), `preco_litro` (T10, `vw_abastecimento`), `lista_reservas_dia` (T08, `vw_reservas_dia`), `sem_disponibilidade` (T07, status `'Sem veículo disponível'`).

**Divergências: 0** de nome ou de valor de lista. Os dois `usuario_id` que aceitam NULL são a única mudança de obrigatoriedade, autorizada pela decisão D2.

## 3. Decisões e interpretações

| # | Decisão | Base |
|---|---|---|
| D1 | `setor.gestor_id` aceita usuário ativo com perfil `'Gestor'` ou `'Gerente administrativo'`. **Interpretação a confirmar com o professor.** | SPEC 10.1, "perfil de gestão" |
| D2 | Ações de rotina sem usuário logado: `reserva_historico.usuario_id` e `log_auditoria.usuario_id` aceitam NULL só com `CHECK (usuario_id IS NOT NULL OR comentario = 'Automático (sistema)')` e `CHECK (usuario_id IS NOT NULL OR acao LIKE 'AUTO\_%')`. Só `fn_marcar_nao_compareceu()`, `fn_recalcular_autorizacao()` e o bloqueio automático da RN11 ligam `app.execucao_sistema = 'on'`. Ações automáticas dentro da transação de um usuário (check-in, RN08) ficam com o id dele. | SPEC seção 5, linha 9: "Sistema / Frota" |
| D3 | Limitação de D2: o banco não impede que outro código rode `SET LOCAL app.execucao_sistema`, porque o app usa o mesmo usuário do banco. Proteção adotada: as funções ligam a variável internamente, e um teste do app procura qualquer outro uso dela no código. | Decisão técnica |
| D4 | Sem `app.usuario_id` (e fora de D2), todo trigger que grava autor dá `RAISE EXCEPTION`. O app define a variável em cada transação; o seed também. | Decisão do aluno |
| D5 | `km_proxima_revisao > km_atual` é validado só em INSERT/UPDATE desse campo (T04). O check-in nunca é bloqueado por ele. O alerta de 1.000 km fica na `vw_vencimentos`. | SPEC 10.5 |
| D6 | Seed: `SET LOCAL app.modo_seed = 'on'` desliga **só** a regra das 2 h de antecedência. RN01, RN03, RN04, RN06 e todos os CHECKs continuam ativos, e o seed é coerente com eles. | Decisão do aluno |
| D7 | Abastecimento: `km_abastecimento >=` km do checklist de Saída e, se já houver Retorno, `<=` km do Retorno. | SPEC 10.11 |
| D8 | Horas úteis da taxa de ocupação: seg–sex, 08h–18h, constante documentada na view. **Suposição a confirmar com o professor.** | SPEC não define |
| D9 | Fuso America/Sao_Paulo para a RN05 (fim de semana), as 2 h, o "Não compareceu" e as datas. | RNF05 |
| D10 | Sem `pg_cron`: as funções diárias ficam no banco e são chamadas pelo app (Vercel Cron ou rota protegida). As views usam `CURRENT_DATE`. | Decisão do aluno |
| D11 | Notificação do próximo responsável, pela coluna "Quem atua" da seção 5: Solicitada → gestor do setor do condutor; Aguardando gerente → todos os Gerentes administrativos ativos; Aprovada pelo gestor → todos os Analistas de frota ativos; Sem veículo disponível e Veículo alocado → solicitante (+ toda a Portaria no alocado); Devolvida e Com pendência → Analistas de frota; Encerrada, Cancelada, Reprovada e Não compareceu → solicitante. | SPEC seção 5 |
| D12 | Depois da aprovação do Gerente, a reserva volta para `'Aprovada pelo gestor'` e segue para a Frota, porque a lista de status não tem "aprovada pelo gerente". | SPEC seção 5, linha 5 [R] |
| D13 | `status_veiculo` automático: `'Reservado'` enquanto houver reserva `'Veículo alocado'` para ele; `'Em uso'` no check-out; volta a `'Disponível'` no check-in, no cancelamento ou no "Não compareceu", se não houver outra alocação. `'Reservado'` **não** impede nova alocação em outro horário (quem impede sobreposição é a RN03). | SPEC 10.5 |
| D14 | Check-in, na transação do porteiro: grava `'Devolvida'` e, em seguida, `'Encerrada'` ou `'Com pendência'` (RN07 ou avaria). São duas linhas no histórico, ambas com o porteiro como autor. | SPEC seção 5, linha 8 |
| D15 | O checklist exige 4 fotos, garantidas por um trigger de constraint `DEFERRABLE INITIALLY DEFERRED`, conferido no COMMIT. | T08, T09 |
| D16 | RN09: a reserva sugerida é a do mesmo veículo, com status `'Em uso'`, `'Devolvida'`, `'Com pendência'` ou `'Encerrada'`, cujo período **real** (check-out até check-in, ou até agora se ainda em uso) contém a data/hora da ocorrência. | SPEC RN09 |
| D17 | E-mail único sem diferenciar maiúsculas: índice único em `lower(email)`. | SPEC 10.2 |
| D18 | Marcas de veículo cadastradas pelo Administrador na tabela auxiliar `marca_veiculo`. `veiculo.marca` continua `varchar(30)` como no SPEC; o trigger `trg_veiculo_marca` exige marca cadastrada e ativa (só quando a marca muda) e grava a grafia oficial. Renomear propaga aos veículos; inativar não mexe neles. Pedido do aluno em 07/12/2026. | T04 (pedido do aluno) |

## 4. Rastreabilidade

| Req. | Onde é garantido | Objeto(s) |
|---|---|---|
| RF01 | constraint + trigger + aplicação | `usuario` (`uq_usuario_email_lower`, `status_usuario`, `tentativas_login`, `bloqueado_ate`, `deve_trocar_senha`), `token_recuperacao`; bloqueio de 15 min e link de 1 h no app |
| RF02 | constraint | `setor` (`uq_setor_nome`, `uq_setor_sigla`, `ck_setor_sigla_maiuscula`, `ck_setor_centro_custo`), `trg_setor_gestor_perfil` (D1) |
| RF03 | constraint + trigger + aplicação | `usuario` (`ck_usuario_perfil`, `ck_usuario_matricula`, `ck_usuario_nome_2_palavras`), `trg_usuario_unico_admin`; transferência de pendências antes de inativar: aplicação |
| RF04 | aplicação | Matriz da seção 4 validada no servidor (middleware + checagem em cada ação) |
| RF05 | trigger | `trg_reserva_historico` → `reserva_historico`; `trg_auditoria_*` → `log_auditoria` |
| RF06 | view | `vw_minhas_pendencias` |
| RF07 | trigger | `trg_reserva_notificacao` → `notificacao` (D11) |
| RF08 | constraint + trigger | `veiculo` (`ck_veiculo_placa`, `ck_veiculo_renavam`, listas, `ck_veiculo_capacidade_passageiros`), `trg_veiculo_ano_modelo`, `trg_veiculo_km_revisao` (D5) |
| RF09 | constraint + trigger + função | `condutor` (`ck_condutor_cnh`, `ck_condutor_data_termo`, `ck_condutor_motivo_bloqueio`), `trg_condutor_autorizado`, `fn_recalcular_autorizacao()` |
| RF10 | constraint + trigger | `reserva` (`ck_reserva_periodo`, `ck_reserva_passageiros`, `ck_reserva_nomes_passageiros`), `trg_reserva_numero`, `trg_reserva_antecedencia_2h`, `trg_reserva_rn01`, `trg_reserva_excecao` |
| RF11 | constraint + trigger | `reserva_aprovacao` (`uq_aprovacao_reserva_nivel`, `ck_aprovacao_justificativa`), `trg_fluxo_aprovacao` |
| RF12 | trigger + view | `trg_reserva_alocacao` (RN02, RN04, `data_alocacao`, D13), `vw_veiculo_alocavel` |
| RF13 | view | `vw_painel_frota` (calendário de ocupação da semana) |
| RF14 | constraint + trigger + view | `checklist_veiculo` (`uq_checklist_reserva_tipo`, `ck_checklist_observacao`, `ck_checklist_descricao_avaria`), `trg_checklist_saida`, `trg_checklist_retorno`, `trg_checklist_4_fotos` (D15), `vw_reservas_dia`, `vw_checklist_resumo` |
| RF15 | constraint + trigger + view | `abastecimento` (`ck_abastecimento_litros`, `ck_abastecimento_valor`), `trg_abastecimento_valida` (período, combustível, tanque, D7), `vw_abastecimento` |
| RF16 | constraint + trigger | `ocorrencia` (`ck_ocorrencia_auto_infracao`, `ck_ocorrencia_boletim`, `ck_ocorrencia_descricao_800`), `trg_ocorrencia_numero`, `trg_ocorrencia_rn09` |
| RF17 | view | `vw_vencimentos` |
| RF18 | view | `vw_painel_frota` |
| RN01 | trigger | `trg_reserva_rn01` (`autorizado` + `validade_cnh >= retorno previsto`) |
| RN02 | trigger + view | `trg_reserva_alocacao`, `vw_veiculo_alocavel` |
| RN03 | constraint | `ex_reserva_sobreposicao` (`EXCLUDE USING gist` com 30 min, só para `'Veículo alocado'` e `'Em uso'`) |
| RN04 | trigger | `trg_reserva_alocacao` |
| RN05 | trigger | `trg_reserva_excecao` (fuso America/Sao_Paulo) + `trg_fluxo_aprovacao` |
| RN06 | trigger | `trg_checklist_saida`, `trg_checklist_retorno` |
| RN07 | trigger | `trg_checklist_retorno` → `'Com pendência'` |
| RN08 | trigger | `trg_checklist_retorno` → `ocorrencia` `'Avaria'` |
| RN09 | trigger | `trg_ocorrencia_rn09` (D16) |
| RN10 | view | `vw_consumo_medio` |
| RN11 | trigger | `trg_reserva_rn11` (bloqueio automático com `app.execucao_sistema`) |
| RNF01 | constraint + aplicação | `usuario.senha_hash`; hash bcrypt gerado no app |
| RNF02 | aplicação | Middleware + checagem de perfil em cada server action e rota |
| RNF03 | aplicação | Layout responsivo |
| RNF04 | constraint + aplicação | CHECKs do banco como última barreira; mensagens junto ao campo no app |
| RNF05 | tipos + aplicação | `numeric(p,2)`, `timestamptz`, fuso nas funções; formatação dd/mm/aaaa no app |
| RNF06 | constraint | Todas as FKs `ON DELETE RESTRICT`; inativação por `status_*` |
| RNF07 | aplicação | Paginação de 20, busca e filtros |
| RNF08 | aplicação | Máscara do `numero_cnh` conforme o perfil |
| RNF09 | aplicação | Limite de 5 MB e formatos; o banco guarda só o caminho |

## 5. Arquivos gerados

```
db/00_drop.sql       apaga e recria o schema public
db/01_schema.sql     tabelas, CHECKs, UNIQUEs, FKs, EXCLUDE e COMMENT ON de todas as colunas
db/02_functions.sql  funções de regra, triggers, auditoria, notificações e rotinas diárias
db/03_views.sql      views da alocação, portaria, consumo, vencimentos, painel e pendências
db/04_seed.sql       dados de teste coerentes com RN01/RN03/RN04/RN06 e com todos os CHECKs
scripts/db-setup.mjs roda 00→04 no Neon (DATABASE_URL) ou no PGlite local (--local)
scripts/dicionario.mjs gera a seção 7 deste arquivo a partir do banco
tests/banco.test.ts  as 12 validações + 7 testes extras
```

## 6. Validações

As 12 validações abaixo estão automatizadas em `tests/banco.test.ts` e foram **executadas no PGlite** (PostgreSQL 17 compilado para WebAssembly), com o mesmo SQL que vai para o Neon: **19/19 testes passaram** (12 validações + 7 extras, incluindo as marcas — D18). Cada teste roda numa transação desfeita no final.

> Pendente: repetir no Neon depois que o `DATABASE_URL` for colocado no `.env.local` (`npm run db:setup` e as consultas abaixo). Até lá, o resultado vale para o PGlite.

1. Conformidade de nomes via `information_schema.columns` × seção 10 do SPEC → "0 divergências".
2. Condutor com CNH vencida não cria reserva → erro RN01.
3. Reserva sobreposta no mesmo veículo → erro, e o veículo some de `vw_veiculo_alocavel`.
4. Reserva de 650 km recebe `tipo_excecao = 'Distância'` e vai para `'Aguardando gerente'`.
5. Veículo com seguro vencido não aparece em `vw_veiculo_alocavel`.
6. Check-in com km menor que a de saída → erro; avaria cria ocorrência.
7. Multa dentro de uma reserva recebe o `reserva_id` e o condutor corretos (RN09).
8. `vw_consumo_medio` confere com a conta feita à mão (10,94 km/l no seed).
9. `vw_painel_frota` mostra a ocupação de todos os veículos na semana.
10. Inativar o único Administrador ativo → erro.
11. Numeração `RV-AAAA-00001`, `RV-AAAA-00002` e `OC-AAAA-0001`.
12. `fn_marcar_nao_compareceu()` sem usuário logado grava histórico com NULL + 'Automático (sistema)'; um UPDATE manual sem `app.usuario_id` falha.

Além disso, as telas foram testadas com o app rodando (servidor de produção + PGlite): todas as rotas abertas com cada perfil (permissões conforme a seção 4) e as gravações de veículo, setor, usuário, condutor, abastecimento e ocorrência feitas pelas mesmas server actions do navegador, inclusive os casos que devem falhar.

## 7. Dicionário de dados

Gerado por `node scripts/dicionario.mjs` a partir do banco (tipos reais e `COMMENT ON` de cada coluna). As restrições (CHECK, UNIQUE, FK) estão em `db/01_schema.sql` e resumidas na seção 2.

### setor

SPEC 10.1 / T02 / RF02

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_setor | bigint | não | identity | SPEC 10.1 - PK gerada pelo sistema |
| nome_setor | character varying(60) | não |  | T02 - Nome do setor; único |
| sigla_setor | character varying(6) | não |  | T02 - Sigla; maiúsculas, única |
| centro_custo | character varying(10) | não |  | T02 - Centro de custo no formato 9999.99 |
| status_setor | character varying(7) | não | 'Ativo'::character varying | T02 - Ativo/Inativo; RNF06 exclusão lógica |
| gestor_id | bigint | sim |  | T02 - Gestor do setor; usuário ativo com perfil Gestor ou Gerente administrativo (D1, interpretação a confirmar) |

### usuario

SPEC 10.2 / T01, T03 / RF01, RF03

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_usuario | bigint | não | identity | SPEC 10.2 - PK |
| nome_completo | character varying(100) | não |  | T03 - Nome completo; mínimo 2 palavras |
| matricula | character varying(10) | não |  | T03 - Matrícula; única, somente números |
| email | character varying(120) | não |  | T01, T03 - E-mail de login; único sem diferenciar maiúsculas |
| senha_hash | character varying(255) | não |  | T03 - Hash bcrypt da senha; RNF01 |
| telefone_ramal | character varying(15) | sim |  | T03 - (99) 99999-9999 ou ramal de 4 dígitos |
| setor_id | bigint | não |  | T03 - Setor ativo do usuário |
| cargo | character varying(60) | não |  | T03 - Cargo |
| perfil_acesso | character varying(22) | não |  | T03 - Um dos 6 perfis da seção 3; RF04 |
| status_usuario | character varying(7) | não | 'Ativo'::character varying | T03 - Ativo/Inativo; inativo não faz login; RNF06 |
| data_cadastro | timestamp with time zone | não | now() | T03 - Auto |
| tentativas_login | smallint | não | 0 | T01 - Auto; 5 erros bloqueiam |
| bloqueado_ate | timestamp with time zone | sim |  | T01 - Auto; agora + 15 minutos |
| deve_trocar_senha | boolean | não | true | AUXILIAR - T01/T03 troca obrigatória no 1º acesso com senha provisória |

### notificacao

SPEC 10.3 / RF07

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_notificacao | bigint | não | identity | SPEC 10.3 - PK |
| usuario_id | bigint | não |  | RF07 - Destinatário (próximo responsável, seção 5) |
| mensagem | character varying(300) | não |  | RF07 - Texto da notificação |
| link_registro | character varying(200) | sim |  | RF07 - Link para o registro |
| lida | boolean | não | false | RF07 - Lida; padrão false |
| data_hora | timestamp with time zone | não | now() | RF07 - Auto |

### log_auditoria

SPEC 10.4 / RF05

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_log | bigint | não | identity | SPEC 10.4 - PK |
| usuario_id | bigint | sim |  | RF05 - Quem alterou; NULL só em ação automática (acao AUTO_*), SPEC seção 5 linha 9 "Sistema / Frota" (D2) |
| data_hora | timestamp with time zone | não | now() | RF05 - Auto |
| tabela_afetada | character varying(60) | não |  | RF05 - Tabela alterada |
| registro_id | bigint | não |  | RF05 - PK do registro alterado |
| acao | character varying(20) | não |  | RF05 - INSERT, UPDATE, INATIVACAO; prefixo AUTO_ quando feito pelo sistema |
| valor_anterior | jsonb | sim |  | RF05 - Registro antes (jsonb; sem senha_hash) |
| valor_novo | jsonb | sim |  | RF05 - Registro depois (jsonb; sem senha_hash) |

### veiculo

SPEC 10.5 / T04 / RF08

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_veiculo | bigint | não | identity | SPEC 10.5 - PK |
| placa | character varying(7) | não |  | T04 - Mercosul AAA9A99 ou antiga AAA9999; única, maiúsculas |
| renavam | character varying(11) | não |  | T04 - 11 dígitos; único |
| marca | character varying(30) | não |  | T04 - Marca |
| modelo | character varying(40) | não |  | T04 - Modelo |
| ano_modelo | smallint | não |  | T04 - Entre 2000 e ano atual + 1 (trigger) |
| cor | character varying(20) | não |  | T04 - Cor |
| categoria_veiculo | character varying(10) | não |  | T04 - Hatch, Sedã, Utilitário, Picape |
| tipo_combustivel | character varying(8) | não |  | T04 - Flex, Gasolina, Etanol, Diesel |
| capacidade_tanque | smallint | não |  | T04 - Litros; até 3 dígitos, > 0; limite do abastecimento (T10) |
| capacidade_passageiros | smallint | não |  | T04 - 2 a 9 incluindo o condutor; RN04 |
| km_atual | integer | não |  | T04 - Até 7 dígitos; atualizado no check-in (RN06) |
| filial_base | character varying(8) | não |  | T04 - Matriz, Filial 1, Filial 2, Filial 3 |
| vencimento_licenciamento | date | não |  | T04 - RN02, RF17 |
| vencimento_seguro | date | não |  | T04 - RN02, RF17 |
| km_proxima_revisao | integer | não |  | T04 - > km_atual só no cadastro/edição (D5); alerta a 1.000 km (RF17) |
| status_veiculo | character varying(13) | não | 'Disponível'::character varying | T04 - Disponível, Em manutenção, Inativo, Reservado (auto), Em uso (auto); RN02 |

### condutor

SPEC 10.6 / T05 / RF09

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_condutor | bigint | não | identity | SPEC 10.6 - PK |
| usuario_id | bigint | não |  | T05 - Usuário ativo; único |
| numero_cnh | character varying(11) | não |  | T05 - 11 dígitos; único; visível só para a Frota e o próprio condutor (RNF08, app) |
| categoria_cnh | character varying(2) | não |  | T05 - B, AB, C, AC, D, AD, E, AE (mínimo B) |
| validade_cnh | date | não |  | T05 - Validade da CNH; RN01 |
| arquivo_cnh | character varying(500) | não |  | T05 - Caminho da cópia da CNH (PDF/JPG/PNG até 5 MB, RNF09) |
| termo_assinado | boolean | não | false | T05 - Termo de responsabilidade; necessário para autorizar |
| data_termo | date | sim |  | T05 - Obrigatória se termo_assinado |
| autorizado | boolean | não | false | T05 - Auto: CNH válida + termo assinado + sem bloqueio; RN01 |
| bloqueado_ate | date | sim |  | T05 - Auto (RN11) ou manual pela Frota |
| motivo_bloqueio | character varying(300) | sim |  | T05 - Obrigatório quando há bloqueio; RN11 preenche automaticamente |

### reserva

SPEC 10.7 / T06, T07 / RF10, RF12 / seção 5

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_reserva | bigint | não | identity | SPEC 10.7 - PK |
| numero_reserva | character varying(16) | não |  | Seção 5 - Auto RV-AAAA-NNNNN, sequência por ano |
| condutor_id | bigint | não |  | T06 - Condutor autorizado (RN01) |
| data_hora_saida_prevista | timestamp with time zone | não |  | T06 - Mínimo 2 h a partir de agora (trigger; desligado só no seed, D6) |
| data_hora_retorno_previsto | timestamp with time zone | não |  | T06 - Maior que a saída; RN01, RN03 |
| filial_retirada | character varying(8) | não |  | T06 - Matriz, Filial 1, Filial 2, Filial 3 |
| destino_cidade | character varying(80) | não |  | T06 - Cidade de destino |
| destino_endereco | character varying(200) | não |  | T06 - Endereço de destino |
| distancia_estimada_km | integer | não |  | T06 - Informada pelo solicitante, > 0; RN05 |
| finalidade | character varying(26) | não |  | T06 - Lista de finalidades |
| descricao_finalidade | character varying(300) | não |  | T06 - Descrição |
| categoria_desejada | character varying(11) | sim |  | T06 - Categoria desejada ou Indiferente |
| qtd_passageiros | smallint | não | 0 | T06 - 0 a 8 além do condutor; RN04 |
| nomes_passageiros | character varying(300) | sim |  | T06 - Obrigatório se qtd_passageiros > 0 |
| tipo_excecao | character varying(60) | sim |  | T07 - Auto RN05: Distância, Fim de semana, Duração |
| veiculo_id | bigint | sim |  | T07 - Veículo alocado; RN02, RN03, RN04 |
| aprovador_id | bigint | sim |  | T07 - Último aprovador |
| observacao_frota | character varying(300) | sim |  | T07 - Observação/instruções da Frota |
| status_reserva | character varying(22) | não | 'Solicitada'::character varying | Seção 5 - 12 status |
| data_alocacao | timestamp with time zone | sim |  | AUXILIAR - campo da tela T07 (Data da alocação, auto) |

### reserva_aprovacao

SPEC 10.8 / T07 / RF11

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_aprovacao | bigint | não | identity | SPEC 10.8 - PK |
| reserva_id | bigint | não |  | T07 - Reserva avaliada |
| nivel | smallint | não |  | T07 - 1 = Gestor, 2 = Gerente administrativo (RN05) |
| aprovador_id | bigint | não |  | T07 - Quem decidiu |
| decisao_aprovacao | character varying(8) | não |  | T07 - Aprovar/Reprovar |
| justificativa_aprovacao | character varying(300) | sim |  | T07 - Obrigatória ao reprovar |
| data_hora | timestamp with time zone | não | now() | T07 - Auto |

### reserva_historico

SPEC 10.13 / seção 5 / RF05

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_historico | bigint | não | identity | SPEC 10.13 - PK |
| reserva_id | bigint | não |  | Seção 5 - Reserva |
| usuario_id | bigint | sim |  | Seção 5 - Quem mudou o status; NULL só em ação automática com comentário "Automático (sistema)" - SPEC seção 5 linha 9 "Sistema / Frota" (D2) |
| data_hora | timestamp with time zone | não | now() | Seção 5 - Auto |
| status_anterior | character varying(22) | sim |  | Seção 5 - NULL na criação |
| status_novo | character varying(22) | não |  | Seção 5 - Novo status |
| comentario | character varying(300) | sim |  | Seção 5 linha 10 - Motivo obrigatório para Cancelada, Reprovada, Não compareceu |

### checklist_veiculo

SPEC 10.9 / T08, T09 / RF14

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_checklist | bigint | não | identity | SPEC 10.9 - PK |
| reserva_id | bigint | não |  | T08/T09 - Reserva; um checklist de cada tipo |
| tipo | character varying(7) | não |  | T08/T09 - Saída ou Retorno |
| data_hora | timestamp with time zone | não | now() | T08/T09 - Auto |
| km | integer | não |  | T08/T09 - RN06 |
| nivel_combustivel | character varying(7) | não |  | T08/T09 - Reserva, 1/4, 1/2, 3/4, Cheio; RN07 |
| check_pneus_ok | boolean | não |  | T08/T09 - Pneus e estepe |
| check_lataria_ok | boolean | não |  | T08/T09 - Lataria |
| check_documento_ok | boolean | não |  | T08/T09 - CRLV |
| check_equipamentos_ok | boolean | não |  | T08/T09 - Triângulo, macaco, chave de roda |
| check_limpeza_ok | boolean | não |  | T08/T09 - Limpeza |
| observacao | character varying(300) | sim |  | T08 - Obrigatória se algum item = false |
| avarias_identificadas | boolean | não | false | T09 - RN08 |
| descricao_avaria | character varying(500) | sim |  | T09 - Obrigatória se houver avaria; RN08 |
| porteiro_id | bigint | não |  | T08/T09 - Usuário da Portaria que registrou |

### checklist_foto

SPEC 10.10 / T08, T09 - 4 fotos por checklist (D15)

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_foto | bigint | não | identity | SPEC 10.10 - PK |
| checklist_id | bigint | não |  | T08/T09 - Checklist |
| caminho_arquivo | character varying(500) | não |  | T08/T09 - Caminho da foto (até 5 MB, RNF09) |

### abastecimento

SPEC 10.11 / T10 / RF15

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_abastecimento | bigint | não | identity | SPEC 10.11 - PK |
| veiculo_id | bigint | não |  | T10 - Veículo da reserva |
| reserva_id | bigint | não |  | T10 - Reserva |
| condutor_id | bigint | não |  | T10 - Condutor da reserva |
| data_abastecimento | timestamp with time zone | não |  | T10 - Dentro do período da reserva (trigger) |
| nome_posto | character varying(80) | não |  | T10 - Posto |
| cidade_posto | character varying(80) | não |  | T10 - Cidade do posto |
| combustivel_abastecido | character varying(8) | não |  | T10 - Compatível com o veículo (trigger) |
| litros | numeric(6,2) | não |  | T10 - > 0 e <= capacidade do tanque (trigger); RN10 |
| valor_total | numeric(8,2) | não |  | T10 - > 0; RNF05 |
| km_abastecimento | integer | não |  | T10 - >= km de saída e <= km de retorno se houver (D7); RN10 |
| tanque_cheio | boolean | não |  | T10 - RN10 |
| cupom_fiscal_arquivo | character varying(500) | não |  | T10 - Caminho do cupom (foto ou PDF, RNF09) |
| forma_pagamento | character varying(29) | não |  | T10 - Cartão-combustível da empresa, Reembolso |

### ocorrencia

SPEC 10.12 / T11 / RF16

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_ocorrencia | bigint | não | identity | SPEC 10.12 - PK |
| numero_ocorrencia | character varying(12) | não |  | T11 - Auto OC-AAAA-NNNN |
| tipo_ocorrencia | character varying(8) | não |  | T11 - Multa, Avaria, Sinistro |
| veiculo_id | bigint | não |  | T11 - Veículo |
| reserva_id | bigint | sim |  | T11 - Auto RN09 pela data/hora |
| condutor_id | bigint | não |  | T11 - Sugerido pela reserva (RN09); editável |
| data_hora_ocorrencia | timestamp with time zone | não |  | T11 - Data/hora do fato; RN09 |
| numero_auto_infracao | character varying(20) | sim |  | T11 - Obrigatório para Multa |
| numero_boletim | character varying(30) | sim |  | T11 - Obrigatório para Sinistro |
| descricao_ocorrencia | text | não |  | T11 - Até 800 caracteres |
| valor_ocorrencia | numeric(10,2) | sim |  | T11 - Valor da multa ou do reparo; RNF05 |
| ciencia_condutor | boolean | não | false | T11 - Ciência do condutor; padrão false |
| status_ocorrencia | character varying(12) | não | 'Aberta'::character varying | T11 - Aberta, Em tratativa, Concluída |

### ocorrencia_anexo

AUXILIAR - T11 Anexos (até 3 x 5 MB)

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_anexo | bigint | não | identity | AUXILIAR T11 - PK |
| ocorrencia_id | bigint | não |  | AUXILIAR T11 - Ocorrência |
| caminho_arquivo | character varying(500) | não |  | AUXILIAR T11 - Caminho do anexo (RNF09) |

### marca_veiculo

AUXILIAR D18 - Marcas de veículo cadastradas pelo Administrador; alimentam o formulário e o filtro de T04

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_marca | bigint | não | identity | AUXILIAR D18 - PK |
| nome_marca | character varying(30) | não |  | AUXILIAR D18 - Nome da marca (até 30, como veiculo.marca); único sem diferenciar maiúsculas |
| status_marca | character varying(7) | não | 'Ativo'::character varying | AUXILIAR D18 - Ativo/Inativo; inativa some das opções de cadastro, mas os veículos existentes ficam como estão (RNF06) |

### token_recuperacao

AUXILIAR - T01 link de recuperação válido por 1 hora

| Coluna | Tipo | Nulo | Padrão | Descrição / origem |
|---|---|---|---|---|
| id_token | bigint | não | identity | AUXILIAR T01 - PK |
| usuario_id | bigint | não |  | AUXILIAR T01 - Usuário |
| token_hash | character varying(64) | não |  | AUXILIAR T01 - SHA-256 do token (o token puro nunca é gravado) |
| expira_em | timestamp with time zone | não |  | AUXILIAR T01 - Agora + 1 hora |
| usado_em | timestamp with time zone | sim |  | AUXILIAR T01 - Uso único |

## 8. Credenciais de teste (seed)

Senha de **todos**: `Logvia@2026` (hash bcrypt no seed). Dados fictícios — empresa fictícia de projeto acadêmico.

| E-mail | Nome | Perfil | Situação no seed |
|---|---|---|---|
| admin@logvia.com.br | Marina | Administrador | único Administrador ativo |
| gestor@logvia.com.br | Roberto | Gestor (COM e OPER) | também condutor; tem reserva aguardando o Gerente (R9) |
| gerente@logvia.com.br | Helena | Gerente administrativo (gestora de ADM e FROTA) | aprova as exceções (RN05) |
| frota@logvia.com.br | Diego | Analista de frota | também condutor |
| portaria@logvia.com.br | José | Portaria | check-out e check-in |
| fernanda@logvia.com.br | Fernanda | Solicitante | condutora autorizada; reserva Em uso (R6) |
| lucas@logvia.com.br | Lucas | Solicitante | CNH vence em 25 dias |
| paulo@logvia.com.br | Paulo | Solicitante | CNH vencida (não consegue reservar) |
| bruno@logvia.com.br | Bruno | Solicitante | bloqueado pela RN11 (2 não comparecimentos) |
| camila@logvia.com.br | Camila | Solicitante | termo não assinado; troca a senha no 1º acesso |

Marcas: Chevrolet, Fiat, Ford, Honda, Hyundai, Jeep, Nissan, Renault, Toyota, Volkswagen (ativas) e Peugeot (inativa).

Veículos: RIO2A18 (seguro vencido), LOG1V26 (licenciamento vence em 20 dias; em uso), ABC1234 (em manutenção), BRA2E19, QWE4R56 (revisão a 1.400 km), MNB7C89 (diesel).
