# Camadas e Protocolos

Como o QuDraw representa as camadas da internet quântica: o que cada uma faz, que mensagens troca e o que o aluno vê. Descreve o que está implementado em `/src/lib`; não cria regras.

A base é o modelo de cinco camadas de Rodney Van Meter, *Quantum Networking* (ISTE/Wiley, 2014). As páginas citadas são as do livro impresso. O objetivo é explicar processos, então as regras de física foram simplificadas de propósito.

## As cinco camadas

| # | Camada | Protocolo | O que entrega para a camada de cima | Mensagens |
| :---: | :--- | :--- | :--- | :--- |
| 5 | Aplicação | APP | Chave secreta, qubit teletransportado, bits de uma mensagem, porta entre dois processadores | Bases usadas, correções |
| 4 | Composição de estados | ESC (troca de entrelaçamento) | Pares mais longos | Resultado da troca e novo parceiro |
| 3 | Gestão de erros | PC (purificação) | Pares melhores | Paridade medida |
| 2 | Enlace | AEC (entrelaçamento confirmado) | Pares confirmados entre vizinhos | ACK e NAK |
| 1 | Física | PE (entrelaçamento físico) | Tentativas de par | Pulsos de luz |

Fonte: seção 1.3.2 e Figura 1.4 (p. 14 a 18).

A ideia que o aluno precisa levar: **só a camada 1 envia algo quântico**. Todas as outras fazem operações locais e trocam mensagens clássicas. Por isso o simulador precisa mostrar as mensagens tanto quanto os fótons.

## As camadas 3 e 4 se repetem

Cada troca dobra o alcance do par. Depois dela, purifica-se de novo, agora entre nós mais distantes. O número entre parênteses é o nível: 0 para vizinhos, 1 para dois saltos, 2 para quatro saltos.

Em uma linha com cinco nós, cada nó executa uma pilha diferente:

| Nó | Papel | Camadas que executa |
| :---: | :--- | :--- |
| A e E | Pontas | PE, AEC, PC(0), ESC(0), PC(1), ESC(1), PC(2), APP |
| B e D | Trocam no nível 0 | PE, AEC, PC(0), ESC(0) |
| C | Troca no nível 1 | PE, AEC, PC(0), ESC(0), PC(1), ESC(1) |

B e D não sabem o que a aplicação faz. Clicar em cada nó e ver pilhas diferentes é uma das principais lições do simulador.

## A vida de um slot de memória

Cada slot tem um estado, e cada estado pertence a uma camada. O qubit "sobe" de camada conforme o par melhora.

```mermaid
stateDiagram-v2
  Recarregando --> Pronto: recarga termina
  Pronto --> Aguardando: pulso enviado
  Aguardando --> Recarregando: NAK ou tempo esgotado
  Aguardando --> Entrelaçado: ACK
  Entrelaçado --> Purificando: escolhido
  Purificando --> Entrelaçado: paridades iguais
  Purificando --> Recarregando: falhou ou foi sacrificado
  Entrelaçado --> Troca: fidelidade suficiente
  Troca --> Entrelaçado: fidelidade caiu
  Troca --> Recarregando: nó do meio trocou
  Entrelaçado --> Entregue: par chegou às pontas
  Entregue --> Recarregando: aplicação usou
```

| Estado | Na tela | Camada que controla | Nome no livro |
| :--- | :--- | :---: | :--- |
| Recarregando | `Recarga` | AEC | Uninitialized (Fig. 8.8, p. 165) |
| Pronto | `Livre` | AEC | Unentangled |
| Aguardando | `Aguardando` | AEC | InterimEntangled |
| Entrelaçado | Nome do parceiro e fidelidade | PC | Entangled (Fig. 9.6, p. 189) |
| Purificando | `Purificando` | PC | PurifyAttempt, SacrificeAttempt e as esperas de paridade |
| Troca | `Troca` | ESC | Entangled High-Fidelity e Awaiting Swap (Fig. 10.7, p. 207) |
| Entregue | Parceiro e fidelidade, ou o qubit | APP | Controle passa à aplicação |

Um slot em `Troca` guarda um par bom o bastante, à espera do par do outro lado.

`Recarregando` é o tempo de recarga que a tarefa `mouse-2` já prevê.

## Exemplo completo, passo a passo

Rede `A —2— B —2— C —2— D —2— E`, em que o número é a distância em células. Cada enlace começa com 4 pares de fidelidade 0,85, nenhuma operação falha e o envelhecimento está desligado. A luz e as mensagens andam uma célula por passo.

| Passo | Camada | O que acontece | Pares | Fidelidade |
| :---: | :---: | :--- | :--- | :---: |
| 0 | PE | Pulsos de luz saem em todos os enlaces | nenhum confirmado | |
| 2 | PE | Pulsos chegam; quem recebe já sabe o resultado | | |
| 4 | AEC | ACK volta; agora os dois lados sabem | 4 por enlace | 0,850 |
| 6 | PC(0) | Paridades trocadas entre vizinhos | 2 por enlace | 0,970 |
| 8 | ESC(0) | B e D trocam e avisam | 2 em A–C, 2 em C–E | 0,941 |
| 12 | PC(1) | Paridades trocadas a dois saltos | 1 em A–C, 1 em C–E | 0,996 |
| 16 | ESC(1) | C troca e avisa A e E | 1 em A–E | 0,992 |

Foram 16 pares de enlace para entregar 1 par de ponta a ponta. Dos 16 passos, só 2 foram de luz viajando; o resto foi espera por mensagem clássica. É esse o recado do exemplo.

## Regras didáticas

| O que | Regra no simulador |
| :--- | :--- |
| Tempo | Luz e mensagens andam 1 célula por passo |
| Distância | Comprimento da linha do enlace no grid, em células, arredondado |
| Chance de um pulso chegar | Chance por célula, elevada à distância do enlace: 95% em 4 células dá 0,95⁴ = 81% |
| Troca | F = F₁ × F₂ (eq. 10.10, p. 202) |
| Purificação com dois pares iguais | F' = F² / (F² + (1−F)²) (eq. 9.29, p. 184) |
| Chance de a purificação dar certo | F² + (1−F)² |
| Envelhecimento | F(t) = 0,25 + (F − 0,25) × e^(−t/T), com T de 1.000 passos (memória Longa), 200 (Média) ou 40 (Curta) |
| Quando purificar | Um par abaixo de 0,95 é purificado antes da troca, uma rodada por nível. No último nível, o alvo é a fidelidade do pedido |
| Par inútil | Abaixo de 0,50 é descartado |
| Fidelidade pedida | O aluno escolhe no pedido. Referência do livro (p. 267): 0,90 para chave e 0,98 para as demais aplicações. O formulário sugere 0,98 para a computação distribuída e 0,90 para as outras |
| Custo de um enlace | Passos até os dois lados saberem do par, divididos pela chance de o pulso chegar |
| Chave BB84 | Rejeitada quando a taxa de erro passa de 11% |
| Teste de Bell (E91) | S = 2√2 × (4F − 1) / 3. A chave só é aceita com S acima de 2 |
| Medição de um qubit com ruído | Com fidelidade F, `\|0⟩` ou `\|1⟩` sai trocado em 2(1 − F)/3 das vezes |
| Codificação superdensa | Cada par entregue leva 2 bits. Quem envia manda a sua metade do par pelo caminho, e ela leva 1 passo por célula. Quem recebe lê os 2 bits certos com chance F; senão, lê um dos outros três valores. Um texto usa 8 bits por caractere |
| Qubit perdido na codificação superdensa | Com `Falhas`, o qubit enviado chega com a chance de um pulso atravessar todos os enlaces do caminho. Se ele se perde, os 2 bits voltam para a fila. O pedido desiste depois de 10 perdas por par da mensagem |
| Porta remota (computação distribuída) | Cada porta consome 1 par. Os 2 bits de correção viajam nos dois sentidos ao mesmo tempo, e a porta termina quando chegam (seção 4.4 do livro). A fidelidade do resultado é o produto das fidelidades dos pares usados |
| Espião sobre pares | Um par cujo caminho passa por um enlace com `Espião` vale 0,50 quando é usado, mesmo que a rede registre um valor maior. O teste de Bell dá S perto de 1 e o denuncia |
| Pedido sem progresso | Um pedido em andamento que passa 1.500 passos sem receber nenhum par termina como `Não atendido` |

São aproximações boas o bastante para comparar redes e entender causas, não para prever o desempenho de equipamentos reais.

## O que pode dar errado

Os erros ensinam tanto quanto o funcionamento normal, e o livro descreve quatro que cabem bem no simulador:

| Problema | O que acontece | Referência | No QuDraw |
| :--- | :--- | :--- | :--- |
| Salto de rã | C e D escolhem pares diferentes do mesmo enlace. Em vez de A–E, sobram A–D e C–E | p. 204 | Cenário 7, com a troca manual |
| Listas diferentes | Os dois lados escolhem pares distintos para purificar, porque um ainda não recebeu o aviso | p. 168 | Não reproduzido |
| Memória travada | Todos os slots guardam pares sem parceiro, e não sobra espaço para criar outro | p. 206 | Cenário 8 |
| Par vencido | A fidelidade cai durante a espera, e o par volta para a purificação ou é descartado | p. 207 | Cenário 3 |

## Onde aparece na tela

| Elemento | Lugar | Situação |
| :--- | :--- | :--- |
| Estado de cada slot | No próprio slot, painel direito | Cabe na `regras-ui-007` |
| Pilha do nó | Seção `Camadas` no painel direito | Cabe na `regras-ui-007` |
| Mensagens clássicas | Cubo escuro sobre a linha do enlace; a luz é uma esfera | Cabe na `regras-ui-003` |
| Camada de cada evento | Etiqueta no registro do menu esquerdo | Cabe na `regras-ui-006` |
| Ver uma camada por vez | Seletor na aba `Registro` do menu esquerdo. O que é da camada fica em azul e o resto em cinza, sem cor nova | Precisa de regra nova |
| Par entrelaçado | Linha tracejada entre os dois nós, acima do enlace | Precisa de regra nova |
| Avançar um passo, executar e pausar | Embaixo, ao lado das peças de arrastar | Precisa de regra nova |
| Texto recebido e portas executadas | Seção `Dados` no painel direito | Cabe na `regras-ui-007` |

Os elementos marcados com "precisa de regra nova" foram implementados como descrito e aguardam aprovação para entrar em `/docs/ui/regras-ui.md`.

## Tipos

Estão em `/src/types/quantum.ts`. Os principais para as camadas:

| Tipo | O que guarda |
| :--- | :--- |
| `Layer` | `PE`, `AEC`, `PC`, `ESC` ou `APP` |
| `SlotState` | Os sete estados do slot |
| `MemorySlot` | Estado, par, enlace, pedido, qubit e prazos de um slot |
| `BellPair` | As duas pontas, nível, fidelidade, fase e o passo em que cada ponta fica sabendo do estado atual |
| `Flight` | O que viaja sobre os enlaces (fóton, pulso ou mensagem), com camada, rota e passos de saída e chegada. Serve só para desenhar |
| `Timer` | O que vai acontecer em um passo futuro: chegada de pulso, ACK, resultado de purificação, aviso de troca, chegada do qubit da codificação superdensa, fim de uma porta remota |
| `SimulationEvent` | Linha do registro, com passo e camada |

## Leitura complementar

O livro é de 2014. Para a visão mais recente da área: RFC 9340, *Architectural Principles for a Quantum Internet* (IRTF, 2023), e Dahlberg e outros, *A link layer protocol for quantum networks* (SIGCOMM, 2019).
