# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Quem avalia (público principal):** o professor e a banca do curso Técnico em Desenvolvimento de Sistemas (Projeto 6/8). Eles conferem o sistema contra o `SPEC.md`, os critérios de aceite (seção 12) e uma demonstração ao vivo.
- **Quem usa dentro da história (Logvia Transportes e Armazenagem Ltda., empresa fictícia):** colaboradores com exatamente um dos 6 perfis:
  - **Administrador:** mantém usuários e setores e não pede reserva.
  - **Solicitante:** condutor autorizado que pede carro para si.
  - **Gestor:** aprova o nível 1 do seu setor.
  - **Analista de frota:** cuida de veículos e condutores, aloca, trata ocorrências e pendências.
  - **Portaria:** faz o check-out e o check-in.
  - **Gerente administrativo:** aprova o nível 2 (exceções RN05) e acompanha o painel.
- **Aparelhos:** a Portaria usa celular ou tablet no pátio (checklist e as 4 fotos tiradas pela câmera). Os demais perfis usam computador. O celular precisa funcionar para todos, mas o caso de uso principal fora do desktop é a Portaria.

## Product Purpose

O SVC substitui o caderno da portaria por um sistema web. Nele se pede, aprova, aloca, retira e devolve veículo corporativo, com histórico completo. O sistema resolve cinco problemas da empresa:
- não havia histórico de uso;
- não havia visibilidade da frota;
- não dava para saber quem dirigia quando chega uma multa;
- avarias eram descobertas tarde;
- não havia controle de vencimentos (licenciamento, seguro e CNH).

**Sucesso:** boa nota e uma apresentação convincente. Isso exige:
- cumprir a SPEC e os 11 critérios de aceite;
- ter pelo menos 1 usuário de teste por perfil;
- mostrar o fluxo completo de ponta a ponta numa demonstração.

## Positioning

As regras de negócio (RN01–RN11) vivem no próprio banco PostgreSQL, em CHECKs, triggers e views. O app não consegue burlá-las. Exemplos:
- condutor com CNH vencida não pede reserva;
- reservas que se sobrepõem não dividem o mesmo veículo;
- mais de 500 km exige a gerente;
- o km de retorno não pode ser menor que o de saída;
- uma multa encontra sozinha o condutor que estava com o carro (RN09).

A interface deve deixar essas regras visíveis e compreensíveis, não escondê-las.

## Operating Context

- **Ciclo da reserva:** Solicitada → Aguardando gerente → Aprovada pelo gestor → Veículo alocado (ou Sem veículo disponível) → Em uso → Devolvida → Encerrada / Com pendência. Também pode terminar em Reprovada, Cancelada ou Não compareceu.
- **Rotinas por perfil:**
  - O gestor trabalha numa fila de aprovação.
  - A frota tem uma fila de alocação e outra de pendências.
  - A Portaria tem a lista de saídas do dia por filial, além dos veículos em uso aguardando retorno.
  - O painel mostra os vencimentos em até 30 dias e a revisão a menos de 1.000 km.
- **Arquivos:** cópia da CNH, 4 fotos por checklist (frente, traseira, lateral esquerda e direita), cupom de abastecimento e até 3 anexos por ocorrência. Formatos PDF, JPG ou PNG, até 5 MB cada.
- **Filiais:** Matriz, Filial 1, Filial 2 e Filial 3.

## Capabilities and Constraints

- **Stack existente:** Next.js 16 (App Router, server actions), React 19, TypeScript, Tailwind CSS 4, Zod, PostgreSQL no Neon (ou PGlite local) e Vercel Blob.
- **Formatos:** datas dd/mm/aaaa, horas hh:mm, valores em R$ com 2 casas, fuso America/Sao_Paulo.
- **Listagens:** paginação de 20 itens, com busca e filtros.
- **Erros de validação:** a mensagem aparece junto ao campo e o que foi digitado não se perde.
- **Exclusão:** só lógica.
- **LGPD:** a CNH aparece mascarada fora da Frota e do próprio condutor.
- **Autorização:** validada no servidor; abrir pela URL uma tela de outro perfil é bloqueado.
- **Fora do escopo:** GPS/telemetria, integrações externas, app nativo e e-mail em produção. Um mapa do destino é só um desafio extra opcional.
- **Pendência:** o `SPEC.md` foi reconstruído. Os trechos marcados **[R]** ainda precisam ser conferidos com o documento original do professor.

## Brand Commitments

- **Obrigatório:** o logo da Logvia em `public/logo-logvia.png` (caminhão + "LOGVIA Transportes e Armazenagem Ltda.").
- Nada mais da identidade atual foi declarado obrigatório.

## Evidence on Hand

- `SPEC.md`: requisitos, telas T01–T12, RN01–RN11 e critérios de aceite.
- `docs/DER.md` e `docs/MANUAL.md`.
- Dados de teste:
  - `db/04_seed.sql`: 1 usuário por perfil.
  - `db/05_demo.sql`: 8 semanas de uso, com viagens, abastecimentos, multas, avaria, sinistro e reservas em todas as etapas.
  - Senha de todos: `Logvia@2026`.
- **Imagens de exemplo** em `public/seed/`: CNH, fotos do checklist e cupom.
- **O que não existe:** a empresa é fictícia; não há clientes, depoimentos, métricas reais nem fotos reais da frota. Nada disso pode ser inventado como se fosse real.

## Product Principles

1. **A SPEC manda.** Toda tela atende ao que a SPEC pede. Nada de funcionalidade que a SPEC não pede.
2. **Cada perfil vê primeiro o que precisa fazer agora:** fila de aprovação, alocação, saídas do dia, pendências.
3. **A regra explica o "não".** Quando o sistema recusa algo, a mensagem diz qual regra (RN) foi aplicada e o que fazer.
4. **A demonstração conta a história.** Os dados e as telas devem permitir mostrar o ciclo completo de uma reserva em poucos minutos.
5. **A Portaria funciona com uma mão no pátio:** celular, câmera e poucos toques.
