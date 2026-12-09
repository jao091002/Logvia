# Manual do usuário — SVC Logvia

O SVC Logvia controla o uso dos carros da empresa: do pedido de reserva até a devolução do veículo. Funciona no computador e no celular.

## Entrar no sistema

1. Acesse o endereço do sistema e informe seu **e-mail corporativo** e **senha**.
2. No primeiro acesso, o sistema pede para você **trocar a senha provisória**. A nova senha precisa ter no mínimo 8 caracteres, com letras e números.
3. Esqueceu a senha? Use **Esqueci minha senha** ou peça ao Administrador uma senha provisória.
4. Depois de 5 tentativas erradas, o acesso fica bloqueado por 15 minutos.

A tela **Início** mostra o que está esperando uma ação sua e as últimas notificações. O sino no topo leva às **Notificações**.

## Caminho de uma reserva

```
Solicitada → (Aguardando gerente) → Aprovada pelo gestor → Veículo alocado → Em uso → Devolvida → Encerrada
                                                                                        ↘ Com pendência
```

| Etapa | Quem faz | O que acontece |
|---|---|---|
| 1. Pedir | Solicitante (também Gestor, Analista de frota e Gerente) | Preenche a reserva com pelo menos **2 horas de antecedência**. |
| 2. Aprovar | Gestor do setor | Aprova ou reprova (reprovar exige motivo). |
| 3. Exceção | Gerente administrativo | Só quando a viagem passa de **500 km**, cai em **fim de semana** ou dura mais de **3 dias**. |
| 4. Alocar | Analista de frota | Escolhe um veículo livre, com documentos em dia e lugares suficientes. Se não houver, marca "Sem veículo disponível". |
| 5. Retirar | Portaria | Faz o **check-out**: km, combustível, estado e 4 fotos. A reserva passa para **Em uso**. |
| 6. Devolver | Portaria | Faz o **check-in** com os mesmos itens. Se tudo estiver certo, a reserva é **Encerrada**; se houver avaria ou combustível abaixo de 1/4, fica **Com pendência** para o Analista de frota resolver. |

Você recebe uma notificação a cada mudança. Se o veículo não for retirado em até **1 hora** depois do horário previsto, a reserva vira **Não compareceu**. Duas faltas em 30 dias **bloqueiam** o condutor por 30 dias.

## Telas por perfil

**Solicitante**
- **Nova reserva**: datas de saída e retorno, destino, finalidade, passageiros e distância estimada. O sistema avisa se a reserva vai precisar do Gerente.
- **Reservas**: acompanha seus pedidos e pode **cancelar** enquanto o carro não foi retirado.
- **Meu cadastro**: mostra sua CNH, o termo de responsabilidade e se você está **autorizado** a dirigir. Para alterar algo, procure o Analista de frota.
- **Abastecimentos**: registre cada abastecimento feito durante a reserva, com o **cupom fiscal** (foto ou PDF, até 5 MB). Marque "Completou o tanque" quando encher, para o cálculo de consumo.
- **Ocorrências**: veja multas e avarias em seu nome e clique em **Dar ciência**.

**Gestor**: tudo do Solicitante, mais **Aprovações** (reservas do seu setor) e o **Painel**. Não é possível aprovar a própria reserva; ela vai para o Gerente.

**Gerente administrativo**: aprova as **exceções** e vê todas as reservas e o Painel.

**Analista de frota**
- **Alocação**: lista as reservas aprovadas e sugere apenas veículos que podem ser usados.
- **Veículos**: cadastro e edição. As cores mostram a situação: **verde** disponível, **vermelho** reservado ou em uso, **amarelo** em manutenção, **cinza** inativo.
- **Condutores**: cadastro da CNH (cópia em PDF/JPG/PNG), registro do termo assinado e bloqueios.
- **Ocorrências**: informe o veículo e a data/hora; o sistema encontra sozinho quem estava com o carro (RN09). Multa exige o número do auto de infração; sinistro, o número do boletim. Até 3 anexos.
- Também resolve as reservas **Com pendência**.

**Portaria**: a tela **Portaria** lista as saídas e devoluções do dia. Abra a reserva, confira o veículo, preencha o checklist e tire as **4 fotos** (frente, traseira e laterais). No celular, o botão de foto abre a câmera.

**Administrador**: cadastra **Setores**, **Usuários** e **Marcas** de veículo. Uma marca nova aparece na hora no cadastro de veículos e no filtro "Marca" da lista de veículos; inativar tira a marca das opções sem alterar os veículos que já a usam. Também gera senhas provisórias e consulta a **Auditoria** (quem mudou o quê e quando). Um usuário só pode ser inativado depois de transferir suas pendências.

## Painel

Mostra os **vencimentos** (licenciamento, seguro e CNH nos próximos 30 dias; revisão a menos de 1.000 km), a **taxa de ocupação** da semana, km por veículo e por setor, gasto com combustível, ocorrências e um **calendário** da semana com cada reserva.

## Dicas

- Campos obrigatórios têm `*`. Se algo estiver errado, a mensagem aparece embaixo do campo e o que você digitou é mantido.
- As listas têm busca, filtros e 20 itens por página. Em **Reservas** é possível **exportar CSV**.
- Datas no formato dd/mm/aaaa e valores em reais (R$).
