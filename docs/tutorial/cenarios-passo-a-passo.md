# Cenários, Passo a Passo

Roteiro dos 20 cenários do QuDraw: o que clicar, o que observar e por que acontece. Este arquivo ensina a usar; não cria regras. Se você ainda não conhece a tela, comece por `/docs/tutorial/primeiros-passos.md`.

A descrição técnica de cada cenário, com o critério de conclusão, está em `/docs/projeto/cenarios.md`.

## Como abrir um cenário

1. Clique em `Histórico` e na aba `Cenários`.
2. Clique no nome do cenário. A rede é montada e um nó já abre selecionado.
3. Para recomeçar, clique em `Reiniciar`, no topo.

Também dá para abrir pelo endereço: `/?cenario=5` abre o cenário 5. O botão `Guia` abre a página `/cenarios`, com um resumo de cada um.

Cada cenário tem um desafio. Quando você chega ao resultado, o círculo ao lado do nome vira uma marca verde.

Há dois tipos de cenário:

- **Redes configuráveis (18 a 20).** Você escolhe os parâmetros em um formulário e clica em `Executar`. São o caminho mais rápido para ver uma aplicação funcionando.
- **Lições (1 a 17).** Cada uma isola um processo da rede. Seguem a ordem das camadas, do pulso de luz até a internet de redes.

Os números deste roteiro valem para a semente inicial de cada cenário. Com `Falhas` ligadas ou outra `Semente`, os valores mudam um pouco.

## Redes configuráveis

Os três cenários funcionam do mesmo jeito:

1. Abra o cenário. O formulário aparece abaixo do nome dele, na aba `Cenários`.
2. Mude os campos que quiser.
3. Clique em `Executar`. A rede é montada, os pedidos são feitos e o relógio começa a andar, já na velocidade adequada.
4. Quando todos os pedidos terminam, o relógio para sozinho.

`Montar` faz o mesmo sem ligar o relógio, para quem quer avançar passo a passo. `Reiniciar` remonta a rede com os mesmos parâmetros.

Campos comuns aos três:

| Campo | Valores | Efeito |
| :--- | :--- | :--- |
| `Nós` | 2 a 8 | Tamanho da linha |
| `Distância` | 1 a 5 | Células entre vizinhos |
| `Enlace` | Boa, Média, Ruim | Fidelidade inicial do par (0,95, 0,85 ou 0,70) e chance de o pulso chegar |
| `Memória` | Longa, Média, Curta | Quanto tempo o par dura; só importa com `Envelhecimento` ligado |
| `Falhas` | desligado ou ligado | Pulsos se perdem e purificações podem falhar |
| `Envelhecimento` | desligado ou ligado | Pares guardados perdem fidelidade |

### 18. Rede de chaves

Alice e Bob geram uma chave secreta. A rede é uma linha com Alice em uma ponta e Bob na outra.

Campos próprios: `Protocolo` (`E91 · repetidores` ou `BB84 · nós confiáveis`), `Rodadas` (200 a 2.000) e `Espião`.

**Primeira execução.** Deixe os valores iniciais (4 nós, E91, 400 rodadas) e clique em `Executar`.

- A rede cria pares entre vizinhos, purifica, troca, e entrega pares entre Alice e Bob. Cada par entregue é medido pelos dois.
- O painel de Alice mostra a seção `Chaves`. A linha do pedido informa os pares usados, o valor `S` e a taxa de erro.
- No passo 2.408, o pedido termina: `S 2,67`, chave de 97 bits, 2.000 pares de enlace gastos.
- Clique em R1 ou R2. Eles não têm a seção `Chaves`: os repetidores não conhecem a chave.

O valor `S` é o teste de Bell. Pares entrelaçados dão `S` acima de 2; qualquer coisa que não seja entrelaçamento dá 2 ou menos. É assim que Alice e Bob sabem que ninguém mexeu nos pares.

**Com espião.** Marque `Espião` e clique em `Executar`. O enlace do meio ganha a marca `Espião`. A rede trabalha do mesmo jeito e gasta os mesmos pares, mas o teste mede `S 1,02`. A chave é recusada e o pedido termina como `Não atendido`.

**Com BB84.** Desmarque `Espião`, escolha `BB84 · nós confiáveis` e clique em `Executar`. Os nós do meio passam a se chamar C1 e C2.

- Não há pares: cada enlace troca fótons e gera a própria chave. Termina no passo 16.
- Clique em C1. A seção `Chaves` mostra três chaves: uma com cada vizinho e a chave `Fim a fim`, de 100 bits. **O nó do meio conhece a chave de Alice e Bob.**
- Marque `Espião` e execute de novo. O enlace do meio mede erro de 27,7%, acima do limite de 11%, e a chave é recusada.

**Para experimentar.**

| Mudança | Resultado |
| :--- | :--- |
| `Enlace` Média (E91) | Concluído, com `S 2,79`, mas em 6.140 passos e 4.000 pares |
| `Enlace` Ruim (E91) | `Não atendido` no passo 38: o melhor par possível fica em 0,877, abaixo de 0,90 |
| 2 nós (E91) | 300 passos e 400 pares |
| 8 nós (E91) | 8.820 passos e 7.200 pares |
| `Falhas` e `Envelhecimento` (E91) | Concluído em 2.654 passos, com 2.642 pares |

O resultado com enlace Média surpreende: o par entregue é melhor (0,966 contra 0,939). O motivo é que pares de 0,85 são purificados logo no enlace, e os de 0,95 não. A conta vem no custo: o dobro de pares e mais que o dobro do tempo.

**O que fica.** A mesma linha serve aos dois protocolos. O BB84 é rápido e barato, mas exige confiar em todos os nós do meio. O E91 gasta milhares de pares, e em troca nenhum nó do meio conhece a chave.

### 19. Rede de dados

Alice envia a Bob um texto e, depois, qubits. O painel aberto é o de Bob, para ler o que chega.

Campos próprios: `Mensagem` (até 16 caracteres), `Qubits` (0 a 6), `Fidelidade mínima` e `Espião`.

**Primeira execução.** Deixe `OI` e 2 qubits e clique em `Executar`.

- Do passo 0 ao 56, vai a mensagem. Cada par entregue leva 2 bits por **codificação superdensa**: Alice aplica uma operação na metade dela e envia esse qubit a Bob, que mede os dois juntos. `OI` são 16 bits, portanto 8 pares.
- Na seção `Dados` de Bob, o texto aparece letra por letra. Um `□` marca a letra que ainda não chegou inteira.
- Do passo 56 ao 78, vão os 2 qubits, por **teletransporte**. Eles aparecem na memória de Bob como slots azuis cheios.
- Clique em Alice: a seção `Dados` mostra o texto e os bits enviados.

**Mensagem maior.** Escreva `REDE QUANTICA` e execute. São 104 bits, 52 pares e 320 passos. Bob lê `REDi SUANTICA`: 4 bits chegaram errados.

Não é defeito. O par entregue tem fidelidade 0,939; em cerca de 1 a cada 16 pares, a medição de Bob dá o resultado errado, e 2 bits saem trocados.

**Corrigindo.** Mude a `Fidelidade mínima` para 0,98 e execute. Agora a rede purifica mais uma vez antes de entregar: o par chega com 0,996 e o texto chega inteiro. O preço: 638 passos e 520 pares, o dobro.

**Com espião.** Volte para `OI`, marque `Espião` e execute. Bob lê `OC`. Os repetidores trabalham como antes, mas os pares que passam pelo enlace espionado chegam com fidelidade 0,50, e metade das leituras sai errada.

**Para experimentar.**

| Mudança (com `REDE QUANTICA`) | Resultado |
| :--- | :--- |
| 2 nós | 38 passos e 52 pares; 5 bits errados (pares de 0,950) |
| 8 nós | 1.164 passos e 936 pares; 3 bits errados (pares de 0,973) |
| `Falhas` e `Envelhecimento`, com `OI` | 3 qubits se perdem no caminho e são reenviados; termina no passo 84 |
| `Qubits` 0 | Só a mensagem é enviada |
| `Mensagem` vazia | Só os qubits são enviados |

O número de nós não decide o erro; quem decide é a fidelidade do par entregue. O que cresce com a rede é o custo: de 52 pares, com 2 nós, para 936, com 8.

**O que fica.** Um par transporta 2 bits ou 1 qubit, e é consumido no uso. O erro da mensagem acompanha a fidelidade do par, e fidelidade se compra com mais pares e mais tempo.

### 20. Computação distribuída

Vários processadores pequenos trabalham como um só. Cada um guarda um qubit de dados para cada vizinho, e os dois executam **portas remotas**: uma operação entre qubits que estão em máquinas diferentes.

Campos próprios: `Portas` (1 a 32) e `Fidelidade mínima`, que começa em 0,98.

**Primeira execução.** Deixe 3 processadores e 4 portas e clique em `Executar`.

- P1, P2 e P3 ganham qubits de dados (slots azuis cheios). P2 tem dois: um para cada vizinho.
- Cada porta consome um par. Depois da medição, 2 bits de correção viajam nos dois sentidos, e a porta termina quando eles chegam.
- Os dois pedidos terminam nos passos 16 e 26. A seção `Dados` de cada processador mostra `4/4 portas · F 0,989`.
- Cada pedido gastou 8 pares: os enlaces dão pares de 0,95, e para chegar a 0,98 a rede purifica, usando dois pares para obter um.

**Mais portas.** Mude `Portas` para 16 e execute. A fidelidade do resultado cai para 0,957. Cada porta herda o erro do par que usou, e os erros se multiplicam.

**Pares piores.** Com 16 portas, baixe a `Fidelidade mínima` para 0,90 e execute. A rede aceita os pares de 0,95 sem purificar. É mais rápido (36 passos, contra 122) e mais barato (16 pares por pedido, contra 32), mas o resultado fica em 0,440. Abaixo de 0,50, a computação não vale nada.

**Para experimentar.**

| Mudança | Resultado |
| :--- | :--- |
| `Enlace` Média, fidelidade 0,98 | `Não atendido`: o melhor par possível fica em 0,970 |
| `Enlace` Média, fidelidade 0,90, 16 portas | Concluído, com resultado 0,612 |
| 5 processadores | Quatro pedidos, um por par de vizinhos, todos com 0,989 |
| 2 processadores, 32 portas | Resultado 0,915, com 64 pares |

**O que fica.** Para gerar chave, pares de 0,90 bastam. Para computar, nem 0,98 sobra: o erro de cada porta se acumula. É por isso que a computação distribuída é a aplicação mais exigente de uma rede quântica.

## Enlace

### 1. O fóton que não chegou

**Rede.** A e B a 8 células, com enlace `Ruim`. Só 1 em cada 10 pulsos chega.

1. A já está selecionado. Na conexão com B, clique em `Gerar par`.
2. Avance 8 passos. A esfera chega a B. O registro mostra `B: pulso recebido` ou `B: pulso perdido`.
3. Olhe o slot de A: continua em `Aguardando`.
4. Avance mais 8 passos. O cubo chega a A com o ACK ou o NAK. Só agora o slot de A muda.
5. Repita algumas vezes e conte os NAK no registro.

**Por quê.** Quem envia não vê a perda. Durante 8 passos, B sabe o resultado e A não. Sem a confirmação da camada de enlace, A usaria um par que não existe.

### 2. Três jeitos de ligar

**Rede.** Três duplas a 4 células: A1–B1 direta, A2–B2 com medição no meio (`BSM`) e A3–B3 com fonte no meio.

1. Com o relógio parado, clique em A1 e em `Gerar par`. Faça o mesmo em A2 e em A3.
2. Avance passo a passo. Em cada dupla, anote o passo em que os slots dos dois nós passam a mostrar o parceiro.

**O que observar.** Os dois lados ficam sabendo do par no passo 4 (medição no meio), 6 (fonte no meio) e 8 (direto).

**Por quê.** No enlace direto, a luz vai e a resposta volta: duas viagens inteiras. Com a estação no meio, cada viagem tem metade do tamanho.

**Para experimentar.** Arraste a peça `BSM` e solte sobre o enlace A1–B1. Ele muda de tipo.

### 3. A memória esquece

**Rede.** Três duplas iguais, com memória `Longa` (L1–L2), `Média` (M1–M2) e `Curta` (C1–C2). Aqui o envelhecimento está ligado.

1. Gere um par em cada dupla: clique em L1, M1 e C1 e use `Gerar par`.
2. Clique em `Executar` e acompanhe a fidelidade nos slots.

**O que observar.** Os pares nascem com 0,95. A fidelidade cai abaixo de 0,90 depois de 3 passos na memória Curta, 15 na Média e 75 na Longa. Na Curta, o par é descartado depois de 42 passos, e o slot passa por `Recarga`.

**Por quê.** Entrelaçamento não se guarda para sempre. Tudo o que a rede faz depois, purificar e trocar, é uma corrida contra esse relógio.

## Repetidores

### 4. Minha primeira troca

**Rede.** Node A, Node B e Node C, com dois enlaces de 3 células.

O passo a passo completo está nas partes 3 e 4 de `/docs/tutorial/primeiros-passos.md`. Em resumo:

1. No Node A, clique em `Pedir`. O pedido fica `Sem caminho`: um nó comum não faz troca.
2. Mude o tipo do Node B para `Repetidor` e peça de novo.
3. Clique em `Executar`.

**O que observar.** Forma-se um par em cada enlace. O Node B mede, avisa as pontas, e a linha tracejada passa a ligar A e C. O par final tem fidelidade 0,90.

**Por quê.** A troca de entrelaçamento junta dois pares curtos em um longo. Nenhum fóton foi de A até C.

### 5. Purificar antes ou depois

**Rede.** A —2— R —2— B, com enlaces de qualidade `Média`, que dão pares de 0,85.

1. Em A, na seção `Pedido`, escolha `Purificação`: `Só nos enlaces`. Deixe a fidelidade mínima em 0,90. Clique em `Pedir` e em `Executar`.
2. Quando terminar, mude para `Só no fim` e clique em `Pedir` de novo.
3. Compare os dois na aba `Pedidos`.

**O que observar.** O primeiro pedido entrega um par de 0,94. O segundo chega a 0,87 e termina como `Não atendido`. Os dois gastam 4 pares.

**Por quê.** A purificação funciona melhor em pares bons. Purificar dois pares de 0,85 dá 0,97; depois da troca, sobra 0,94. Trocar primeiro derruba os pares para 0,72, e daí a purificação só recupera até 0,87. É melhor corrigir cedo.

### 6. A pilha completa

**Rede.** A —2— B —2— C —2— D —2— E, com qualidade `Média`.

1. Em A, clique em `Pedir`. O destino já é E.
2. Avance passo a passo. Na aba `Registro`, troque a camada em destaque para acompanhar uma de cada vez.
3. Ao final, clique em B, C e E e compare a seção `Camadas`.

**O que observar.**

| Passo | Camada | O que acontece | Fidelidade |
| :---: | :---: | :--- | :---: |
| 2 | `PE` | Os pulsos chegam | |
| 4 | `AEC` | Os ACK voltam: 4 pares por enlace | 0,850 |
| 6 | `PC` | Purificação entre vizinhos: 2 pares por enlace | 0,970 |
| 8 | `ESC` | B e D trocam: 2 pares A–C e 2 pares C–E | 0,941 |
| 12 | `PC` | Purificação a dois saltos: 1 par de cada lado | 0,996 |
| 16 | `ESC` | C troca: 1 par A–E | 0,992 |

**Por quê.** Cada camada entrega algo pronto para a de cima, e purificação e troca se repetem a cada nível. Foram 16 pares de enlace para 1 par final. Dos 16 passos, só 2 foram de luz viajando; o resto foi espera por mensagens.

### 7. Salto de rã

**Rede.** A linha de cinco nós, já com um par A–C, dois pares C–D e um par D–E. Aqui a troca é feita à mão.

1. Em C, clique no slot `↔ A` e em um dos slots `↔ D`. Clique em `Trocar`.
2. Clique em D. Um dos slots mudou: mostra `↔ A` e `Troca`. É o par que C acabou de usar. O outro continua como `↔ C`.
3. Clique no slot `↔ A` e no slot `↔ E`. Clique em `Trocar`.
4. Avance 8 passos, até as mensagens chegarem, e clique em A. O slot mostra `↔ E`: o par A–E existe.
5. Clique em `Reiniciar` e repita, mas em D escolha o slot `↔ C`, o par que C **não** usou.

**O que observar.** Na segunda vez, A termina com um par `↔ D`, e E, com um par `↔ C`. A e E não ficam ligados.

**Por quê.** C e D usaram pares diferentes do mesmo enlace. Na tela, você vê qual par C usou; em uma rede real, D só saberia disso quando a mensagem de C chegasse. É o erro que o livro chama de salto de rã. Para evitá-lo, os nós precisam combinar antes de agir. Em um pedido, é o protocolo que faz isso.

### 8. Memória travada

**Rede.** A —2— B —8— C. O primeiro enlace é `Bom` e curto; o segundo é `Ruim` e longo. B tem 4 slots. Um pedido de 8 pares entre A e C já está em andamento.

1. Clique em `Executar` e escolha 16x.
2. Acompanhe a memória de B, que já está selecionado.
3. Clique em `Reiniciar`. Antes de executar, marque `Reservar por enlace` na memória de B. Execute de novo, em 64x.

**O que observar.** Na primeira vez, os quatro slots de B enchem com pares `↔ A`, e o registro mostra "memória travada". Na segunda, B guarda metade dos slots para cada lado, e os pares A–C saem.

**Por quê.** O enlace com A produz pares muito mais depressa que o enlace com C. Sem regra, o lado rápido ocupa toda a memória e não sobra slot para o lado lento. A memória é um recurso da rede e precisa de regra de uso.

## Aplicações

### 9. Teletransporte

**Rede.** A —4— B. A tem um par pronto com B e um qubit `|+⟩` a enviar.

1. Em A, clique no slot do qubit e no slot `↔ B`. Clique em `Teletransportar`.
2. Clique em B. O qubit está lá, com um cadeado.
3. Selecione o slot e clique em `Medir`. O registro mostra "qubit bloqueado até a correção chegar".
4. Avance 4 passos. O cadeado some.

**O que observar.** O qubit some de A no instante da medição. O par também some. Em B, o qubit só pode ser usado quando os 2 bits de correção chegam.

**Por quê.** O teletransporte consome o par e não deixa cópia. Sem os 2 bits, que viajam na velocidade da luz, o qubit de B não serve. Nenhuma informação anda mais rápido que a luz.

### 10. BB84 com espião

**Rede.** A —4— B.

1. Em A, na seção `Pedido`, escolha `Aplicação`: `Chave` e `Arquitetura`: `Relé confiável`. A quantidade passa a 1.000 fótons.
2. Clique em `Pedir` e em `Executar`. A seção `Chaves` mostra os fótons recebidos, os que foram medidos na mesma base e a taxa de erro.
3. Na conexão com B, clique no ícone de olho para ligar o `Espião`. Clique em `Pedir` de novo.

**O que observar.** Sem espião, o erro é 0% e a chave é aceita. Com espião, o erro fica perto de 25% e a chave é rejeitada.

**Por quê.** O espião precisa medir o fóton para lê-lo, e não sabe em que base ele foi preparado. Erra a base em metade das vezes; nessas, o bit de Bob sai errado em metade dos casos. O resultado é 1 erro a cada 4 bits. Espiar deixa rastro.

### 11. Relé confiável ou repetidor

**Rede.** Duas linhas iguais, A —4— M —4— B. Na de cima, M1 é um nó `Confiável`; na de baixo, M2 é um `Repetidor`.

1. Em A1, peça uma `Chave` com B1 pela arquitetura `Relé confiável`.
2. Em A2, peça uma `Chave` com B2 pela arquitetura `Purificar e trocar`.
3. Execute em 64x ou mais, até os dois terminarem.
4. Clique em M1 e depois em M2.

**O que observar.** M1 tem a seção `Chaves`, com a chave `Fim a fim` inteira. M2 não tem chave nenhuma.

**Por quê.** No relé, cada enlace gera uma chave, e o nó do meio usa uma para repassar a outra; ele vê tudo. No repetidor, o nó do meio só une pares e nunca mede nada que revele a chave. É por isso que as redes QKD atuais precisam de nós protegidos, e por que se quer uma rede de entrelaçamento. O cenário 18 repete a comparação com qualquer número de nós.

### 12. Chave com prova quântica (E91)

**Rede.** Três duplas a 2 células, com enlace `Boa` (A1–B1), `Média` (A2–B2) e `Ruim` (A3–B3).

1. Em A1, A2 e A3, faça o mesmo pedido: `Aplicação`: `Chave`; `Arquitetura`: `Purificar e trocar`; `Purificação`: `Sem purificação`; fidelidade mínima 0,50; 400 pares.
2. Execute em 64x ou mais.
3. Leia o valor `S` na seção `Chaves` de cada nó.

**O que observar.** `S` fica em torno de 2,64, 2,26 e 1,70. É uma amostra: com 400 pares, cada valor oscila cerca de 0,2 para mais ou para menos. A primeira chave é aceita e a terceira, quase sempre, é recusada. A segunda costuma ser aceita, mas pode cair abaixo de 2; com 2.000 pares, isso deixa de acontecer.

**Por quê.** `S` mede o quanto as respostas dos dois lados combinam. Acima de 2, só entrelaçamento explica o resultado. Um par de 0,70 já não passa no teste. O próprio par prova que é seguro, e essa prova não depende de confiar no equipamento.

## Rede

### 13. Dois caminhos

**Rede.** Dois roteadores, R1 e R2, ligados por dois caminhos. Por cima, R1–X–R2: 2 saltos, mas o segundo é um enlace `Ruim` de 4 células. Por baixo, R1–Y–Z–R2: 3 saltos `Bons`.

1. Antes de rodar, aposte: por onde o pedido vai?
2. Em A, clique em `Pedir`. O destino já é B. Execute.
3. Clique em R1 e veja a seção `Rotas`.

**O que observar.** Os pares se formam por baixo, passando por Y e Z. Na tabela de R1, o destino R2 sai por Y. O custo é 24,1 por baixo; por cima, seria 29,7.

**Por quê.** O custo de um enlace é o tempo médio para ele entregar um par. O enlace Ruim perde tantos pulsos que, sozinho, custa mais que os três enlaces Bons juntos. O caminho mais curto nem sempre é o melhor.

**Para experimentar.** Em X, mude a qualidade do enlace com R2 para `Boa`. O custo por cima cai para 14,3, e o roteador muda de caminho.

### 14. O gargalo

**Rede.** A e B ligados a R1; C e D ligados a R2; um único enlace entre R1 e R2.

1. Na aba `Pedidos`, escolha a `Divisão`: `Circuito`.
2. Com o relógio parado, em A, peça 3 pares com destino C. Em B, peça 3 pares com destino D.
3. Execute e anote, na aba `Pedidos`, os passos em que cada pedido começa e termina.
4. Quando os dois terminarem, pause o relógio. Os pares entregues continuam na memória das pontas: em A, B, C e D, clique em `Esvaziar`.
5. Sem reiniciar, mude a `Divisão` para `Por tempo` e faça os dois pedidos de novo. Repita com `Memória dividida` e `Estatística`, esvaziando as pontas entre uma rodada e outra. Cada pedido guarda a forma de dividir que valia quando foi feito.

**O que observar.** Passos gastos por cada pedido, contados a partir do momento em que os dois foram feitos:

| Divisão | A → C termina em | B → D começa em | B → D termina em |
| :--- | :---: | :---: | :---: |
| `Circuito` | 45 | 45 | 92 |
| `Por tempo` | 53 | 0 | 98 |
| `Memória dividida` | 53 | 0 | 93 |
| `Estatística` | 53 | 0 | 93 |

Em `Circuito`, o segundo pedido só começa quando o primeiro termina. Nas outras três, os dois avançam juntos, e o primeiro demora um pouco mais.

**Por quê.** Os dois pedidos disputam o enlace R1–R2. A forma de dividir esse recurso muda quem espera e quanto, sem mexer em nenhum equipamento.

## Internet quântica

### 15. Três redes, um pedido

**Rede.** Sete nós em três redes: Net1 (11 e 19), Net5 (51, 52 e 55) e Net7 (71 e 77). O roteador 51 liga as três.

1. Em 11, veja a seção `Rotas`.
2. Na seção `Pedido`, escolha o destino 77 e clique em `Pedir`. Execute.
3. Acompanhe a aba `Pedidos`.

**O que observar.** A tabela de rotas do nó 11 tem só quatro linhas: o nó 19 e as redes Net1, Net5 e Net7. Os nós 71 e 77 não aparecem. O pedido P1 é dividido em P1.1 e P1.2, um trecho de cada lado do nó 51, e depois os dois são unidos por uma troca.

**Por quê.** Nenhum nó precisa conhecer a internet inteira. Cada um sabe o caminho dentro da própria rede e para qual vizinho mandar o que vai para as outras.

### 16. Uma rede dentro de um nó

**Rede.** A do cenário 15, com a Net5 recolhida em um nó só.

1. Em 11, escolha o destino 77 e clique em `Pedir`. Execute até terminar.
2. Clique na Net5 e em `Abrir`. Os nós 51, 52 e 55 reaparecem.
3. Repita o pedido.

**O que observar.** O resultado é o mesmo nas duas formas. A versão aberta mostra o trabalho interno da Net5.

**Por quê.** É a ideia da arquitetura recursiva: vista de fora, uma rede inteira age como um nó. Quem está fora não precisa saber como ela funciona por dentro.

## Arquiteturas

### 17. Mesma rede, outra arquitetura

**Rede.** A linha de cinco nós do cenário 6.

1. Em A, com o destino E, clique em `Comparar`.
2. Leia a lista: oito estratégias, cada uma com fidelidade, passos e pares gastos.
3. Mude a qualidade dos enlaces ou da memória, ligue as `Falhas` na aba `Rede` e compare de novo.

**O que observar.** Com os valores iniciais:

| Estratégia | Fidelidade | Passos | Pares | Atende a 0,90 |
| :--- | :---: | :---: | :---: | :---: |
| Teletransporte salto a salto | 0,522 | 12 | 4 | Não |
| Trocar sem purificar | 0,522 | 10 | 4 | Não |
| Purificar só no fim | 0,544 | 18 | 8 | Não |
| Purificar só nos enlaces | 0,885 | 12 | 8 | Não |
| Purificar em cada nível | 0,992 | 16 | 16 | Sim |
| Enlace codificado | 0,958 | 12 | 16 | Sim |
| Quase assíncrona | 0,885 | 10 | 8 | Não |
| Sem memória | 0,778 | 8 | 4 envios | Não |

**Por quê.** Cada arquitetura troca uma coisa por outra: velocidade por fidelidade, pares por memória. Com enlaces melhores, as estratégias baratas passam a atender. Não existe a melhor arquitetura; cada uma exige um tipo de equipamento.

## Sequências sugeridas

| Objetivo | Cenários |
| :--- | :--- |
| Demonstração de 10 minutos | 19, 18 e 20, só com `Executar` |
| Aula sobre enlace e repetidores | 1, 2, 3, 4, 5 e 6 |
| Aula sobre distribuição de chaves | 10, 11, 12 e 18 |
| Aula sobre redes e internet | 13, 14, 15 e 16 |
| Percurso completo | 1 a 17, na ordem, e depois 18 a 20 |
