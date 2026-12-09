# SPEC — SVC: Sistema de Reserva e Controle de Veículos Corporativos

**Empresa:** Logvia Transportes e Armazenagem Ltda. (fictícia)
**Curso:** Técnico em Desenvolvimento de Sistemas — Projeto 6/8

> ⚠️ **Documento reconstruído, não é o original do professor.**
> Este arquivo foi montado pelo Claude Code em 02/12/2026 a partir dos dois prompts do aluno (app e banco), que citavam a seção 10, as telas T01–T12, as regras RN01–RN11 e várias linhas das seções 2, 3, 4 e 5.
> Tudo que está marcado com **[R]** foi **inferido** para preencher lacunas e precisa ser conferido com o documento original. Quando o original estiver disponível, ele substitui este arquivo.

---

## 1. Apresentação

Hoje a Logvia controla os veículos corporativos em um caderno na portaria. Isso causa:

- falta de histórico de uso;
- falta de visibilidade dos dados da frota;
- impossibilidade de saber quem dirigia o carro quando chega uma multa;
- avarias descobertas tarde;
- nenhum controle dos vencimentos de licenciamento, seguro e CNH.

O SVC substitui o caderno por um sistema web para solicitar, aprovar, alocar, retirar e devolver veículos, com histórico completo.

## 2. Escopo

**Dentro do escopo**
- Cadastros de setores, usuários, veículos e condutores.
- Solicitação, aprovação (1 ou 2 níveis), alocação, check-out e check-in de reservas.
- Abastecimentos, ocorrências (multa, avaria, sinistro), alertas de vencimento e painel de indicadores.
- Notificações no sistema, histórico e auditoria.

**Fora do escopo desta versão**
- Rastreamento por GPS e telemetria.
- Integração com sistemas externos (DETRAN, seguradoras, cartão-combustível). **[R]**
- Aplicativo nativo; o sistema é web responsivo. **[R]**
- Envio de e-mail em produção; em desenvolvimento, o link de recuperação de senha pode ser registrado no console. **[R]**

**Desafio extra opcional** (só depois do sistema pronto): exibir o destino da reserva em um mapa.

## 3. Perfis de acesso

Cada usuário tem exatamente **um** perfil.

| Perfil | Quem é |
|---|---|
| Administrador | Mantém usuários, setores e a configuração do sistema. Não solicita reserva. |
| Solicitante | Colaborador cadastrado como condutor. Solicita reservas para si. |
| Gestor | Gestor de um setor. Aprova (nível 1) as reservas do seu setor e pode solicitar reservas. |
| Analista de frota | Equipe de Frota. Mantém veículos e condutores, aloca veículos, trata ocorrências e pendências. Pode solicitar reservas. |
| Portaria | Registra a saída (check-out) e o retorno (check-in) dos veículos. Não solicita reserva. |
| Gerente administrativo | Aprova (nível 2) as reservas com exceção (RN05) e acompanha o painel. Pode solicitar reservas. |

Quem solicita reserva precisa ter registro como **condutor** autorizado (T05, RN01).

## 4. Matriz de permissões

Legenda: **C** criar · **L** ler · **E** editar · **A** aprovar/agir · **—** sem acesso · "próprio" = só os registros do próprio usuário.

| Função | Administrador | Solicitante | Gestor | Analista de frota | Portaria | Gerente administrativo |
|---|---|---|---|---|---|---|
| Setores (T02) | C L E | — | L | L | — | L |
| Usuários (T03) | C L E | — | — | L | — | — |
| Veículos (T04) | L | L | L | C L E | L | L |
| Condutores (T05) | L | L (próprio) | L (próprio) | C L E | — | L (próprio) |
| Solicitar reserva (T06) | — | C | C | C | — | C |
| Aprovar nível 1 (T07) | — | — | A (seu setor) | — | — | — |
| Aprovar nível 2 (T07) | — | — | — | — | — | A |
| Alocar veículo (T07) | — | — | — | A | — | — |
| Check-out / check-in (T08, T09) | — | — | — | L | A | — |
| Abastecimento (T10) | — | C (próprio) | C (próprio) | C L E | — | C (próprio) |
| Ocorrências (T11) | L | L (próprio) + ciência | L (próprio) + ciência | C L E | — | L |
| Painel e vencimentos (T12) | L | — | L (seu setor) **[R]** | L | — | L |
| Histórico de reservas | L | L (próprio) | L (seu setor) | L | L (do dia) **[R]** | L |
| Log de auditoria | L | — | — | — | — | — |

A permissão é validada **no servidor** em toda requisição (RNF02).

## 5. Ciclo de vida da reserva

Numeração: **RV-AAAA-NNNNN**, sequencial e reiniciada a cada ano.

| # | Evento | Status resultante | Quem atua |
|---|---|---|---|
| 1 | Solicitante cria a reserva (T06) | `Solicitada` | Solicitante; o Gestor do setor é avisado |
| 2 | Gestor reprova | `Reprovada` | Gestor |
| 3 | Gestor aprova, sem exceção | `Aprovada pelo gestor` | Gestor; a Frota é avisada |
| 4 | Gestor aprova, com exceção (RN05) | `Aguardando gerente` | Gestor / Sistema; o Gerente administrativo é avisado |
| 5 | Gerente aprova ou reprova | `Aprovada pelo gestor` **[R]** ou `Reprovada` | Gerente administrativo |
| 6 | Frota aloca um veículo, ou não há veículo | `Veículo alocado` ou `Sem veículo disponível` | Analista de frota; o solicitante é avisado e recebe a placa e as instruções |
| 7 | Retirada do veículo (check-out, T08) | `Em uso` | Portaria |
| 8 | Devolução (check-in, T09) | `Devolvida` → `Encerrada` ou `Com pendência` (RN07, RN08) | Portaria / Sistema; a pendência é resolvida pela Frota, que encerra a reserva |
| 9 | 1 hora após a saída prevista sem check-out | `Não compareceu` (conta para a RN11) | Sistema / Frota |
| 10 | Solicitante cancela antes do check-out | `Cancelada` | Solicitante. O motivo é obrigatório para `Cancelada`, `Reprovada` e `Não compareceu`. |

Toda mudança de status grava uma linha em `reserva_historico` (data/hora, usuário, status anterior, status novo, comentário) e gera uma notificação para o próximo responsável.

Lista completa de status: `Solicitada`, `Aguardando gerente`, `Aprovada pelo gestor`, `Sem veículo disponível`, `Veículo alocado`, `Em uso`, `Devolvida`, `Com pendência`, `Encerrada`, `Cancelada`, `Reprovada`, `Não compareceu`.

## 6. Requisitos funcionais

| Código | Requisito |
|---|---|
| RF01 | Autenticação por e-mail e senha (T01), com bloqueio por tentativas, recuperação de senha e troca obrigatória no primeiro acesso. |
| RF02 | Cadastro de setores (T02). **[R]** |
| RF03 | Cadastro de usuários com perfil de acesso (T03). **[R]** |
| RF04 | Controle de acesso por perfil conforme a matriz da seção 4. **[R]** |
| RF05 | Histórico das reservas e log de auditoria das alterações em cadastros. |
| RF06 | Tela "Minhas pendências" com o que aguarda ação do usuário logado. |
| RF07 | Notificações no sistema a cada mudança de status. |
| RF08 | Cadastro de veículos (T04). |
| RF09 | Cadastro de condutores com CNH e termo de responsabilidade (T05). |
| RF10 | Solicitação de reserva (T06). **[R]** |
| RF11 | Aprovação em 1 ou 2 níveis (T07). |
| RF12 | Alocação de veículo pela Frota (T07). **[R]** |
| RF13 | Calendário de ocupação e disponibilidade da frota. **[R]** |
| RF14 | Check-out e check-in com checklist e fotos (T08, T09). |
| RF15 | Registro de abastecimentos (T10). |
| RF16 | Registro de ocorrências: multa, avaria e sinistro (T11). |
| RF17 | Alertas de vencimento de licenciamento, seguro, revisão e CNH (T12). |
| RF18 | Painel de indicadores da frota (T12). |

## 7. Regras de negócio

| Código | Regra |
|---|---|
| RN01 | Só solicita reserva o condutor autorizado com CNH válida até a data do retorno previsto. |
| RN02 | Não pode ser alocado veículo com licenciamento ou seguro vencido, ou com status `Em manutenção` ou `Inativo`. |
| RN03 | Um veículo não pode ter reservas com períodos sobrepostos, considerando 30 minutos de intervalo entre usos. |
| RN04 | Condutor + passageiros ≤ capacidade de passageiros do veículo. |
| RN05 | Exceção: distância estimada > 500 km, saída ou retorno em sábado/domingo, ou duração > 3 dias. A reserva com exceção exige também a aprovação do Gerente administrativo. |
| RN06 | Km de saída = km atual do veículo. Km de retorno > km de saída. O check-in atualiza o km atual do veículo. |
| RN07 | Devolução com menos de 1/2 tanque → `Com pendência`. |
| RN08 | Avaria marcada no check-in abre automaticamente uma ocorrência do tipo Avaria, vinculada ao condutor da reserva. |
| RN09 | Ocorrência com data/hora → o sistema localiza a reserva em uso naquele momento e sugere o condutor. |
| RN10 | Consumo médio (km/l) = km rodados entre dois abastecimentos de tanque cheio ÷ litros do último abastecimento. |
| RN11 | 2 ou mais `Não compareceu` em 30 dias → condutor bloqueado por 15 dias. |

## 8. Requisitos não funcionais

| Código | Requisito |
|---|---|
| RNF01 | Senhas armazenadas só com hash bcrypt. |
| RNF02 | Autorização validada no servidor em toda requisição. **[R]** |
| RNF03 | Interface responsiva (computador e celular). **[R]** |
| RNF04 | Validação com mensagem junto ao campo, sem apagar o que o usuário digitou. **[R]** |
| RNF05 | Datas dd/mm/aaaa, horas hh:mm, valores em R$ com 2 casas, fuso America/Sao_Paulo. |
| RNF06 | Exclusão somente lógica; nada com histórico é apagado. |
| RNF07 | Listagens com paginação de 20 itens, busca e filtros. **[R]** |
| RNF08 | LGPD: número da CNH visível só para a Frota e o próprio condutor; nos demais lugares, mascarado. **[R]** |
| RNF09 | Arquivos de até 5 MB, nos formatos PDF, JPG e PNG. |

## 9. Convenções do modelo de dados

- Nomes em snake_case, sem acentos.
- Chave primária: `id_<entidade>`. Chave estrangeira: `<entidade>_id`, ou o nome do papel (`gestor_id`, `aprovador_id`, `porteiro_id`, `condutor_id`).
- Campos "auto" são preenchidos pelo sistema.
- É permitido criar tabelas auxiliares quando necessário.

## 10. Modelo de dados

Tipos: texto (N), texto longo, inteiro, decimal (p,s), moeda, data, data/hora, lista, sim/não, arquivo, e-mail.

### 10.1 setor
| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| id_setor | inteiro | Sim | Gerado pelo sistema |
| nome_setor | texto (60) | Sim | Único |
| sigla_setor | texto (6) | Sim | Maiúsculas, única (ex.: MONT, ALMOX) |
| centro_custo | texto (10) | Sim | Formato 9999.99 |
| gestor_id | → usuario | Não | Usuário ativo com perfil de gestão |
| status_setor | lista | Sim | Ativo, Inativo |

### 10.2 usuario
| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| id_usuario | inteiro | Sim | Gerado pelo sistema |
| nome_completo | texto (100) | Sim | Mínimo 2 palavras |
| matricula | texto (10) | Sim | Única; somente números |
| email | e-mail (120) | Sim | Único; usado no login |
| senha_hash | texto (255) | Sim | Hash bcrypt (RNF01) |
| telefone_ramal | texto (15) | Não | (99) 99999-9999 ou ramal de 4 dígitos |
| setor_id | → setor | Sim | Setores ativos |
| cargo | texto (60) | Sim | |
| perfil_acesso | lista | Sim | Administrador, Solicitante, Gestor, Analista de frota, Portaria, Gerente administrativo |
| status_usuario | lista | Sim | Ativo, Inativo |
| data_cadastro | data/hora | Sim | Auto |
| tentativas_login | inteiro | Sim | Auto; 5 erros bloqueiam |
| bloqueado_ate | data/hora | Não | Auto; agora + 15 min |

### 10.3 notificacao
| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| id_notificacao | inteiro | Sim | |
| usuario_id | → usuario | Sim | Destinatário |
| mensagem | texto (300) | Sim | |
| link_registro | texto (200) | Não | Link para o registro |
| lida | sim/não | Sim | Padrão Não |
| data_hora | data/hora | Sim | Auto |

### 10.4 log_auditoria
| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| id_log | inteiro | Sim | |
| usuario_id | → usuario | Sim | Quem alterou |
| data_hora | data/hora | Sim | Auto |
| tabela_afetada | texto (60) | Sim | |
| registro_id | inteiro | Sim | |
| acao | texto (20) | Sim | Inclusão, alteração, inativação |
| valor_anterior | texto longo | Não | |
| valor_novo | texto longo | Não | |

### 10.5 veiculo
| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| id_veiculo | inteiro | Sim | |
| placa | texto (7) | Sim | Mercosul AAA9A99 ou antiga AAA9999; única |
| renavam | texto (11) | Sim | 11 dígitos; único |
| marca | texto (30) | Sim | |
| modelo | texto (40) | Sim | |
| ano_modelo | inteiro (4) | Sim | Entre 2000 e o ano atual + 1 |
| cor | texto (20) | Sim | |
| categoria_veiculo | lista | Sim | Hatch, Sedã, Utilitário, Picape |
| tipo_combustivel | lista | Sim | Flex, Gasolina, Etanol, Diesel |
| capacidade_tanque | inteiro (3) | Sim | Litros, > 0 |
| capacidade_passageiros | inteiro | Sim | 2 a 9, incluindo o condutor |
| km_atual | inteiro (7) | Sim | Atualizado a cada check-in |
| filial_base | lista | Sim | Matriz, Filial 1, Filial 2, Filial 3 |
| vencimento_licenciamento | data | Sim | |
| vencimento_seguro | data | Sim | |
| km_proxima_revisao | inteiro | Sim | Maior que km_atual; alerta quando faltarem 1.000 km |
| status_veiculo | lista | Sim | Disponível, Em manutenção, Inativo, Reservado (auto), Em uso (auto) |

### 10.6 condutor
| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| id_condutor | inteiro | Sim | |
| usuario_id | → usuario | Sim | Usuário ativo; único |
| numero_cnh | texto (11) | Sim | 11 dígitos; único; visível só para a Frota e o próprio condutor |
| categoria_cnh | lista | Sim | B, AB, C, AC, D, AD, E, AE (mínimo B) |
| validade_cnh | data | Sim | Precisa ser futura para autorizar |
| arquivo_cnh | arquivo | Sim | PDF ou imagem, até 5 MB |
| termo_assinado | sim/não | Sim | Precisa ser Sim para autorizar |
| data_termo | data | Sim* | *Obrigatória se termo_assinado = Sim |
| autorizado | sim/não | Sim | Auto: CNH válida + termo assinado + sem bloqueio |
| bloqueado_ate | data | Não | Auto (RN11) ou manual pela Frota |
| motivo_bloqueio | texto (300) | Não | Obrigatório no bloqueio |

### 10.7 reserva
| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| id_reserva | inteiro | Sim | |
| numero_reserva | texto (16) | Sim | Auto, RV-AAAA-NNNNN |
| condutor_id | → condutor | Sim | Usuário logado (RN01) |
| data_hora_saida_prevista | data/hora | Sim | Mínimo 2 h a partir de agora |
| data_hora_retorno_previsto | data/hora | Sim | Maior que a saída |
| filial_retirada | lista | Sim | Matriz, Filial 1, Filial 2, Filial 3 |
| destino_cidade | texto (80) | Sim | |
| destino_endereco | texto (200) | Sim | |
| distancia_estimada_km | inteiro | Sim | > 0; informada pelo solicitante |
| finalidade | lista | Sim | Visita a cliente, Visita a filial, Serviço bancário/cartório, Treinamento, Outro |
| descricao_finalidade | texto (300) | Sim | |
| categoria_desejada | lista | Não | Hatch, Sedã, Utilitário, Picape, Indiferente |
| qtd_passageiros | inteiro | Sim | 0 a 8, além do condutor |
| nomes_passageiros | texto (300) | Sim* | *Obrigatório se qtd_passageiros > 0 |
| tipo_excecao | texto (60) | Não | Auto (RN05): Distância, Fim de semana, Duração |
| veiculo_id | → veiculo | Não | Preenchido na alocação |
| aprovador_id | → usuario | Não | |
| observacao_frota | texto (300) | Não | |
| status_reserva | lista | Sim | Ver seção 5 |

### 10.8 reserva_aprovacao
| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| id_aprovacao | inteiro | Sim | |
| reserva_id | → reserva | Sim | |
| nivel | inteiro | Sim | 1 = Gestor, 2 = Gerente administrativo |
| aprovador_id | → usuario | Sim | |
| decisao_aprovacao | lista | Sim | Aprovar, Reprovar |
| justificativa_aprovacao | texto (300) | Sim* | *Obrigatória ao reprovar |
| data_hora | data/hora | Sim | Auto |

### 10.9 checklist_veiculo
| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| id_checklist | inteiro | Sim | |
| reserva_id | → reserva | Sim | Um de cada tipo por reserva |
| tipo | lista | Sim | Saída, Retorno |
| data_hora | data/hora | Sim | Auto |
| km | inteiro | Sim | RN06 |
| nivel_combustivel | lista | Sim | Reserva, 1/4, 1/2, 3/4, Cheio |
| check_pneus_ok | sim/não | Sim | Pneus e estepe |
| check_lataria_ok | sim/não | Sim | |
| check_documento_ok | sim/não | Sim | CRLV |
| check_equipamentos_ok | sim/não | Sim | Triângulo, macaco, chave de roda |
| check_limpeza_ok | sim/não | Sim | |
| observacao | texto (300) | Sim* | *Obrigatória se algum item = Não |
| avarias_identificadas | sim/não | Sim | |
| descricao_avaria | texto (500) | Sim* | *Obrigatória se houver avaria |
| porteiro_id | → usuario | Sim | Usuário logado |

### 10.10 checklist_foto
| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| id_foto | inteiro | Sim | |
| checklist_id | → checklist_veiculo | Sim | |
| caminho_arquivo | arquivo | Sim | Até 5 MB |

### 10.11 abastecimento
| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| id_abastecimento | inteiro | Sim | |
| veiculo_id | → veiculo | Sim | Da reserva em uso |
| reserva_id | → reserva | Sim | |
| condutor_id | → condutor | Sim | |
| data_abastecimento | data/hora | Sim | Dentro do período da reserva |
| nome_posto | texto (80) | Sim | |
| cidade_posto | texto (80) | Sim | |
| combustivel_abastecido | lista | Sim | Compatível com o veículo |
| litros | decimal (6,2) | Sim | > 0 e ≤ capacidade do tanque |
| valor_total | moeda | Sim | > 0 |
| km_abastecimento | inteiro | Sim | Entre o km de saída e o atual |
| tanque_cheio | sim/não | Sim | Usado na RN10 |
| cupom_fiscal_arquivo | arquivo | Sim | Foto ou PDF |
| forma_pagamento | lista | Sim | Cartão-combustível da empresa, Reembolso |

### 10.12 ocorrencia
| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| id_ocorrencia | inteiro | Sim | |
| numero_ocorrencia | texto (12) | Sim | Auto, OC-AAAA-NNNN |
| tipo_ocorrencia | lista | Sim | Multa, Avaria, Sinistro |
| veiculo_id | → veiculo | Sim | |
| reserva_id | → reserva | Não | Auto (RN09) |
| condutor_id | → condutor | Sim | Sugerido pela reserva; editável |
| data_hora_ocorrencia | data/hora | Sim | |
| numero_auto_infracao | texto (20) | Sim* | *Obrigatório para Multa |
| numero_boletim | texto (30) | Sim* | *Obrigatório para Sinistro |
| descricao_ocorrencia | texto longo | Sim | Até 800 caracteres |
| valor_ocorrencia | moeda | Não | Valor da multa ou do reparo |
| ciencia_condutor | sim/não | Sim | Padrão Não |
| status_ocorrencia | lista | Sim | Aberta, Em tratativa, Concluída |

### 10.13 reserva_historico
| Campo | Tipo | Obrig. | Regra |
|---|---|---|---|
| id_historico | inteiro | Sim | |
| reserva_id | → reserva | Sim | |
| usuario_id | → usuario | Sim | Quem mudou o status |
| data_hora | data/hora | Sim | Auto |
| status_anterior | lista | Não | Vazio na criação |
| status_novo | lista | Sim | |
| comentario | texto (300) | Sim* | *Obrigatório para Cancelada, Reprovada e Não compareceu |

## 11. Telas

Os campos de cada tela são os da seção 10. Abaixo, só o que é específico da tela.

| Tela | Nome | Particularidades |
|---|---|---|
| T01 | Login | E-mail e senha. 5 tentativas erradas bloqueiam por 15 min. "Esqueci minha senha" gera link válido por 1 hora. Troca obrigatória no primeiro acesso com senha provisória (mínimo 8 caracteres, letras e números). |
| T02 | Setores | Campos de 10.1. |
| T03 | Usuários | Campos de 10.2. Observações: não é permitido inativar o único Administrador ativo; usuário com demandas abertas sob sua responsabilidade só é inativado depois de transferir as pendências. |
| T04 | Veículos | Campos de 10.5. Status por cor na listagem. |
| T05 | Condutores | Campos de 10.6. Cópia da CNH: PDF, JPG ou PNG até 5 MB. |
| T06 | Solicitar reserva | Campos de 10.7 preenchidos pelo solicitante. Saída com no mínimo 2 h de antecedência. A distância estimada é informada pelo solicitante. |
| T07 | Aprovação e alocação | Decisão e justificativa (10.8). Alocação: veículo, observação da Frota, **data da alocação (auto)** e **sem disponibilidade** (registra o status `Sem veículo disponível`). Só aparecem veículos alocáveis (RN02, RN03, RN04). |
| T08 | Check-out | **Lista de reservas do dia** por filial e horário. Checklist de saída (10.9) e **4 fotos**: frente, traseira, lateral esquerda e lateral direita (até 5 MB cada). |
| T09 | Check-in | Checklist de retorno e 4 fotos. Campos auto: **km percorrido** (retorno − saída) e **atraso em minutos** (retorno real − retorno previsto). Botão para comparar com as fotos da saída. |
| T10 | Abastecimento | Campos de 10.11. Campo auto: **preço por litro** (valor total ÷ litros). |
| T11 | Ocorrências | Campos de 10.12. **Anexos: até 3 arquivos de 5 MB.** |
| T12 | Painel e vencimentos | Vencimentos em até 30 dias (licenciamento, seguro, CNH) e revisão a menos de 1.000 km. Indicadores: taxa de ocupação, km por veículo e por setor, gasto com combustível, ocorrências por tipo e por condutor. Calendário de ocupação da semana. |

## 12. Critérios de aceite

1. Condutor com CNH vencida não consegue solicitar reserva.
2. Duas reservas sobrepostas: o mesmo veículo não aparece disponível para a segunda.
3. Reserva de mais de 500 km exige a aprovação do Gerente administrativo.
4. Veículo com seguro vencido não aparece para alocação.
5. No check-in, km menor que a de saída é recusado; avaria marcada abre uma ocorrência.
6. Multa com data/hora dentro de uma reserva sugere o condutor correto.
7. O consumo médio é calculado corretamente entre dois abastecimentos de tanque cheio.
8. O painel mostra a ocupação de todos os veículos na semana.
9. Não é possível inativar o único Administrador ativo.
10. Abrir pela URL uma tela de outro perfil é bloqueado no servidor.
11. Existe ao menos 1 usuário de teste por perfil, com as credenciais documentadas.
