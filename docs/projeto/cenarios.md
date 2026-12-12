# Cenários

Redes prontas para abrir no QuDraw. Cada uma ensina um processo da internet quântica. Este arquivo descreve os cenários, não cria regras.

Os 20 estão implementados em `/src/lib/scenarios/index.ts`; as redes configuráveis (18 a 20) são montadas por `/src/lib/scenarios/experiments.ts`. Abrem pela aba `Cenários` do menu esquerdo ou pelo endereço `/?cenario=N`. O texto de apoio para o aluno aparece na página `/cenarios`. Cada cenário tem um desafio; quando o aluno chega ao resultado, o cenário ganha a marca de concluído.

O roteiro de uso, com os cliques de cada cenário, está em `/docs/tutorial/cenarios-passo-a-passo.md`.

Os cenários também servem de critério de conclusão: uma função está pronta quando o cenário que depende dela funciona como descrito aqui. Para camadas e regras didáticas, veja `/docs/simulacao/camadas-e-protocolos.md`; para as peças, `/docs/simulacao/componentes-e-arquiteturas.md`.

## Como ler

`A —4— B` é um enlace de 4 células entre A e B. Quando nada é dito, o enlace é direto e de qualidade Boa, e a memória é Longa. Os valores de fidelidade desconsideram o envelhecimento, menos no cenário 3. A fase é a do `/docs/projeto/roadmap.md`.

| # | Cenário | Camadas em foco | Fase |
| :---: | :--- | :--- | :---: |
| 1 | O fóton que não chegou | PE, AEC | 1 |
| 2 | Três jeitos de ligar | PE, AEC | 1 |
| 3 | A memória esquece | AEC | 1 |
| 4 | Minha primeira troca | ESC | 2 |
| 5 | Purificar antes ou depois | PC, ESC | 2 |
| 6 | A pilha completa | Todas | 2 |
| 7 | Salto de rã | ESC | 2 |
| 8 | Memória travada | AEC, ESC | 2 |
| 9 | Teletransporte | APP | 3 |
| 10 | BB84 com espião | PE, APP | 3 |
| 11 | Relé confiável ou repetidor | APP | 3 |
| 12 | Chave com prova quântica (E91) | APP | 3 |
| 13 | Dois caminhos | Rede | 4 |
| 14 | O gargalo | Rede | 4 |
| 15 | Três redes, um pedido | Internet | 5 |
| 16 | Uma rede dentro de um nó | Internet | 5 |
| 17 | Mesma rede, outra arquitetura | Todas | 6 |
| 18 | Rede de chaves | APP | 7 |
| 19 | Rede de dados | APP | 7 |
| 20 | Computação distribuída | APP | 7 |

## Enlace

### 1. O fóton que não chegou

- **Rede:** `A —8— B`, qualidade Ruim. Cada pulso tem 10% de chance de chegar.
- **O aluno:** seleciona A, clica em `Gerar par` e avança passo a passo.
- **O que aparece:** no passo 8, B já sabe se recebeu. A continua em `Aguardando` até o passo 16, quando chega o ACK ou o NAK.
- **O que se aprende:** quem envia não vê a perda. Sem a camada 2, A usaria um par que não existe.
- **Pronto quando:** o slot de A nunca muda de estado antes do passo 16.

### 2. Três jeitos de ligar

- **Rede:** três duplas separadas, todas com 4 células: uma direta, uma com medição no meio e uma com fonte no meio.
- **O aluno:** clica em `Gerar par` nas três duplas, no mesmo passo.
- **O que aparece:** os dois lados ficam sabendo do par no passo 4 (medição no meio), 6 (fonte no meio) e 8 (direto).
- **O que se aprende:** a posição da estação muda a espera, mesmo com a mesma distância.
- **Pronto quando:** os três tempos conferem, e soltar uma estação sobre o enlace direto o transforma em um dos outros tipos.

### 3. A memória esquece

- **Rede:** três duplas iguais, com memória Longa, Média e Curta. Pares de fidelidade 0,95.
- **O aluno:** cria um par em cada dupla e deixa o tempo passar.
- **O que aparece:** a fidelidade cai abaixo de 0,90 depois de 75, 15 ou 3 passos, conforme a memória. Na Curta, o par é descartado 42 passos depois de criado.
- **O que se aprende:** entrelaçamento não se guarda para sempre; a rede corre contra o relógio.
- **Pronto quando:** esses tempos conferem e o slot descartado passa por `Recarga`.

## Repetidores

### 4. Minha primeira troca

- **Rede:** o exemplo que já abre hoje no QuDraw, `A —3— B —3— C`, com os três nós do tipo `Node`.
- **O aluno:** pede um par entre A e C, e o pedido fica `Sem caminho`, porque um nó comum não faz troca. Então muda o tipo de B para `Repetidor` e pede de novo.
- **O que aparece:** forma-se um par em cada enlace. B mede, avisa A e C, e a linha tracejada passa a ligar A e C diretamente.
- **O que se aprende:** A e C ficam entrelaçados sem que nenhum fóton tenha ido de um ao outro.
- **Pronto quando:** dois pares de 0,95 viram um de 0,90, e os slots de B voltam a ficar livres.

### 5. Purificar antes ou depois

- **Rede:** `A —2— R —2— B`, qualidade Média, pares de 0,85. O pedido é de fidelidade 0,90.
- **O aluno:** faz o pedido duas vezes, com purificação `Só nos enlaces` e `Só no fim`.
- **O que aparece:** purificar antes da troca entrega 0,94; depois da troca, 0,87. As duas formas gastam 4 pares.
- **O que se aprende:** é melhor corrigir cedo. Só a primeira forma atende ao pedido.
- **Pronto quando:** os dois valores conferem e o segundo pedido aparece como não atendido.

### 6. A pilha completa

- **Rede:** `A —2— B —2— C —2— D —2— E`, qualidade Média, com 8 slots nos nós do meio.
- **O aluno:** pede um par entre A e E, com o seletor passando de uma camada para outra.
- **O que aparece:** a sequência de 16 passos da tabela em `/docs/simulacao/camadas-e-protocolos.md`. Ao clicar em B, C e E, o painel mostra três pilhas diferentes.
- **O que se aprende:** cada camada entrega algo pronto para a de cima, e nem todo nó executa todas.
- **Pronto quando:** com falhas e envelhecimento desligados, passos, pares e fidelidades são iguais aos da tabela.

### 7. Salto de rã

- **Rede:** a do cenário 6, com um par A–C, dois pares C–D e um par D–E. B já trocou.
- **O aluno:** em C e em D, seleciona dois slots e clica em `Trocar`, escolhendo qual par C–D cada um usa. Depois da troca em C, o slot de D que guarda o par usado passa a mostrar `↔ A`.
- **O que aparece:** com a mesma escolha, surge A–E. Com escolhas diferentes, surgem A–D e C–E, e o pedido não é atendido.
- **O que se aprende:** os nós precisam combinar antes de agir, e isso exige um protocolo.
- **Pronto quando:** as duas escolhas levam aos dois resultados, e um pedido (modo automático) nunca cai no segundo.

### 8. Memória travada

- **Rede:** `A —2— B —8— C`. O primeiro enlace é Bom, o segundo é Ruim. B tem 4 slots e começa sem reserva; A e C têm 12. Um pedido de 8 pares entre A e C já está em andamento.
- **O aluno:** deixa rodar até B travar e depois liga `Reservar por enlace` em B, que divide os slots entre os dois lados.
- **O que aparece:** sem reserva, B enche de pares com A e não sobra slot para C. Com reserva, pares A–C continuam saindo.
- **O que se aprende:** a memória é um recurso da rede e precisa de regra de uso.
- **Pronto quando:** sem reserva a rede trava, quase sempre em menos de 100 passos; com reserva, não trava. Em 200 sementes, a trava veio em até 100 passos em 198, com mediana no passo 40.

## Aplicações

### 9. Teletransporte

- **Rede:** `A —4— B`, com um par pronto e um qubit a enviar em A.
- **O aluno:** em A, seleciona o slot do qubit e o do par e clica em `Teletransportar`. Depois tenta medir o qubit em B antes da hora.
- **O que aparece:** o qubit some de A no momento da medição. Em B ele fica bloqueado por 4 passos, até chegarem os 2 bits de correção.
- **O que se aprende:** o par é consumido, não há cópia e nenhuma informação anda mais rápido que a luz.
- **Pronto quando:** B só libera o qubit depois da mensagem.

### 10. BB84 com espião

- **Rede:** `A —4— B`, com um espião que pode ser ligado no enlace.
- **O aluno:** pede uma chave pela arquitetura `Relé confiável`, com 1.000 fótons. Depois liga o `Espião` na conexão e pede outra.
- **O que aparece:** bits, bases e descartes em sequência. Sem espião, a taxa de erro é 0%. Com todos os fótons interceptados, fica perto de 25%, e a chave é rejeitada.
- **O que se aprende:** espiar deixa rastro.
- **Pronto quando:** as duas taxas conferem em uma rodada de 1.000 fótons.

O livro dá outro número para esse caso (metade dos bits, na p. 100). O valor correto para interceptação total é 25%: o espião erra a base em metade das vezes e, nessas, o erro aparece em metade dos bits.

### 11. Relé confiável ou repetidor

- **Rede:** duas linhas iguais, `A —4— M —4— B`. Em uma, M é um nó confiável; na outra, um repetidor.
- **O aluno:** pede uma chave em cada linha (`Relé confiável` na primeira, `Purificar e trocar` na segunda, em 64x) e depois abre o painel de cada M.
- **O que aparece:** a seção `Chaves` do nó confiável mostra a chave inteira de ponta a ponta. O repetidor não tem chave nenhuma.
- **O que se aprende:** é por isso que as redes QKD atuais precisam de nós protegidos, e por que se quer uma rede de entrelaçamento.
- **Pronto quando:** o painel de M mostra a chave no primeiro caso e nenhuma no segundo.

### 12. Chave com prova quântica (E91)

- **Rede:** três duplas a 2 células, com qualidade Boa, Média e Ruim.
- **O aluno:** em cada dupla, pede uma chave por `Purificar e trocar`, sem purificação, com fidelidade mínima 0,50 e 400 pares, e olha o valor S do teste de Bell. A velocidade 64x ajuda.
- **O que aparece:** S em torno de 2,64, 2,26 e 1,70. Como é uma amostra de 400 pares, o valor oscila cerca de 0,2 para mais ou para menos, e a dupla de qualidade Média às vezes fica abaixo de 2 (11 de 60 sementes). Com 2.000 pares, a oscilação cai para 0,1. Acima de 2, o par é comprovadamente quântico; abaixo, a chave é recusada.
- **O que se aprende:** o próprio par prova que é seguro.
- **Pronto quando:** os três valores de S conferem, com a margem esperada de um sorteio.

## Rede

### 13. Dois caminhos

- **Rede:** R1 em (0,0) e R2 em (2,4), os dois roteadores. O nó final A está ligado a R1, e B a R2.
  - Por cima: R1, X (2,0) e R2. São 2 saltos, e o segundo é um enlace Ruim de 4 células.
  - Por baixo: R1, Y (-2,0), Z (-2,4) e R2. São 3 saltos Bons, de 2, 4 e 4 células.
- **O aluno:** aposta em um caminho, faz o pedido de A para B e vê a seção `Rotas` de R1.
- **O que aparece:** custo 29,7 por cima e 24,1 por baixo. O roteador escolhe o caminho mais comprido e com mais saltos.
- **O que se aprende:** o caminho mais curto nem sempre é o melhor. O pior enlace é quem decide.
- **Pronto quando:** os custos conferem, e mudar o enlace Ruim para Bom inverte a escolha (o custo por cima cai para 14,3).

### 14. O gargalo

- **Rede:** A e B ligados a R1; C e D ligados a R2; um único enlace entre R1 e R2. Pedidos de A para C e de B para D ao mesmo tempo.
- **O aluno:** pede 3 pares de A para C e 3 de B para D no mesmo passo, e repete trocando a `Divisão` na aba `Pedidos`: circuito, por tempo, memória dividida e estatística. Entre uma rodada e outra, usa `Esvaziar` nas quatro pontas, porque os pares entregues continuam na memória.
- **O que aparece:** pares entregues por pedido e os passos em que cada um começa e termina, em cada forma.
- **O que se aprende:** a forma de dividir muda o resultado, mesmo sem mexer na rede.
- **Pronto quando:** em circuito, o segundo pedido só começa depois do primeiro; nas outras três, ambos avançam juntos.

É uma versão reduzida da rede de 13 nós da Figura 13.1 do livro.

## Internet quântica

### 15. Três redes, um pedido

- **Rede:** a da Figura 15.3 (p. 297). Net1 tem os nós 11 e 19; Net5 tem 51, 52 e 55; Net7 tem 71 e 77. O nó 51 é um roteador e liga as três.
- **O aluno:** pede um par entre 11 e 77 e abre a tabela de rotas do nó 11.
- **O que aparece:** a tabela tem só quatro linhas: nó 19, Net1, Net5 e Net7. O pedido é dividido no nó 51, um trecho para cada lado, e depois unido por uma troca. Os dois trechos aparecem na aba `Pedidos` como P1.1 e P1.2.
- **O que se aprende:** nenhum nó precisa conhecer a internet inteira. O caminho 11, 19, 51, 71, 77 é a linha de cinco nós do cenário 6, agora com três donos.
- **Pronto quando:** o pedido é atendido sem que a tabela do nó 11 tenha linhas para os nós 71 e 77.

### 16. Uma rede dentro de um nó

- **Rede:** a do cenário 15, com Net5 recolhida em um nó só.
- **O aluno:** faz o pedido com Net5 recolhida; depois clica na rede, usa `Abrir` e repete.
- **O que aparece:** o mesmo resultado nas duas formas; a versão aberta mostra o trabalho interno.
- **O que se aprende:** é a ideia da arquitetura recursiva: uma rede age como um nó.
- **Pronto quando:** recolher ou abrir não altera o resultado do pedido.

## Arquiteturas

### 17. Mesma rede, outra arquitetura

- **Rede:** a do cenário 6.
- **O aluno:** em A, escolhe E como destino e clica em `Comparar`. Depois muda a qualidade dos enlaces e da memória, liga as falhas e compara de novo.
- **O que aparece:** uma lista com oito estratégias, cada uma com fidelidade, passos, pares gastos e a pilha de camadas que usa.
- **O que se aprende:** não existe a melhor arquitetura; cada uma exige um tipo de equipamento.
- **Pronto quando:** os valores iniciais são os da tabela em `/docs/simulacao/componentes-e-arquiteturas.md`, e há pelo menos um ajuste em que outra arquitetura vence.

## Redes configuráveis

Diferem dos anteriores em dois pontos: a rede é montada a partir de parâmetros, e os pedidos já saem feitos. O aluno preenche o formulário que aparece abaixo do nome do cenário, na aba `Cenários`, e clica em `Executar`. O relógio começa na velocidade indicada e para sozinho quando todos os pedidos terminam. `Montar` monta a rede sem ligar o relógio. Os parâmetros ficam guardados no navegador, e `Reiniciar` os mantém.

A rede é sempre uma linha. Parâmetros comuns: `Nós` (2 a 8), `Distância` entre vizinhos (1 a 5 células), `Enlace` (Boa, Média, Ruim), `Memória` (Longa, Média, Curta), `Falhas` e `Envelhecimento`. Os dois últimos começam desligados. O desafio dos três é o mesmo: levar todos os pedidos até o fim, atendidos ou não.

Os valores abaixo são os da semente inicial, com 4 nós a 2 células, salvo indicação.

### 18. Rede de chaves

- **Rede:** Alice e Bob nas pontas. Com o protocolo E91, os nós do meio são repetidores (R1, R2...); com o BB84, são nós confiáveis (C1, C2...).
- **Parâmetros próprios:** `Protocolo`, `Rodadas` (200 a 2.000; inicial 400) e `Espião`, que fica no enlace do meio.
- **Pedido:** uma chave entre Alice e Bob. No E91, por `Purificar e trocar`, com purificação em cada nível e fidelidade mínima 0,90. No BB84, por `Relé confiável`.
- **O que aparece:** no E91, chave de 97 bits com S 2,67, no passo 2.408, com 2.000 pares gastos; os repetidores não têm chave. No BB84, chave de 100 bits no passo 16; cada nó confiável guarda a chave de ponta a ponta.
- **Com espião:** o E91 mede S 1,02 e o BB84 mede 27,7% de erro no enlace espionado. Nos dois casos a chave é recusada.
- **O que se aprende:** a mesma linha serve aos dois protocolos, mas só com repetidores os nós do meio ficam sem conhecer a chave.
- **Pronto quando:** os valores conferem; com enlace Ruim, o pedido E91 termina como não atendido (melhor par de 0,877).

### 19. Rede de dados

- **Rede:** Alice e Bob nas pontas, com repetidores no meio. As pontas têm 12 slots, porque os qubits recebidos ficam na memória.
- **Parâmetros próprios:** `Mensagem` (até 16 caracteres; inicial `OI`), `Qubits` (0 a 6; inicial 2), `Fidelidade mínima` (inicial 0,90) e `Espião`.
- **Pedidos:** dois, atendidos um por vez (divisão em circuito). Primeiro a mensagem, por codificação superdensa; depois os qubits, por teletransporte.
- **O que aparece:** `OI` chega sem erro no passo 56, e os 2 qubits, no passo 78. A seção `Dados` de Bob mostra o texto letra por letra. `REDE QUANTICA` (52 pares) chega como `REDi SUANTICA`, com 4 bits errados, porque os pares têm 0,939. Com fidelidade mínima 0,98, chega inteira, ao custo do dobro de pares (520 contra 260).
- **Com espião:** os pares chegam com 0,50, e `OI` vira `OC`.
- **O que se aprende:** um par transporta 2 bits ou 1 qubit, e o erro da mensagem acompanha a fidelidade do par.
- **Pronto quando:** os valores conferem e, com falhas ligadas, o qubit perdido no caminho é reenviado.

### 20. Computação distribuída

- **Rede:** de 2 a 8 processadores (P1, P2...), todos nós finais com 8 slots. O valor inicial é 3.
- **Parâmetros próprios:** `Portas` (1 a 32; inicial 4) e `Fidelidade mínima` (inicial 0,98, a referência do livro para computação, p. 267).
- **Pedidos:** um por par de vizinhos. Cada processador guarda um qubit de dados por pedido, e cada porta remota consome um par.
- **O que aparece:** com os valores iniciais, os dois pedidos terminam nos passos 16 e 26, com resultado 0,989 e 8 pares cada. Com 16 portas, o resultado cai para 0,957. Com 16 portas e fidelidade mínima 0,90, os pares de 0,95 são aceitos sem purificação, e o resultado fica em 0,440.
- **O que se aprende:** computar exige pares muito melhores do que gerar chave, porque o erro de cada porta se acumula.
- **Pronto quando:** os valores conferem; com enlace Média e fidelidade 0,98, o pedido não é atendido (melhor par de 0,970).
