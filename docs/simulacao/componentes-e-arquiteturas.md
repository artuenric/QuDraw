# Componentes e Arquiteturas

As peças que o aluno arrasta para montar redes e as arquiteturas que pode rodar nelas. Descreve o que está implementado em `/src/lib`; não cria regras. As camadas estão em `/docs/simulacao/camadas-e-protocolos.md`; as páginas citadas são de Van Meter, *Quantum Networking* (2014).

## Nós

O papel de um nó depende de quantas conexões ele tem (p. 196). O simulador aplica isso: se o aluno tentar ligar um terceiro enlace a um repetidor, a ligação é recusada, porque ali é preciso um roteador. Pelo mesmo motivo, um nó com três enlaces não pode virar repetidor.

| Peça | Conexões | O que faz | Slots ao criar |
| :--- | :---: | :--- | :---: |
| Nó final (`Node`) | Sem limite | Roda a aplicação e faz pedidos; não repassa pares | 4 |
| Repetidor | Até 2 | Purifica e troca; não escolhe caminho | 8 |
| Nó confiável | Sem limite | Repassa chaves de QKD e conhece todas elas | 8 |
| Roteador | Sem limite | Faz o que o repetidor faz e fica onde os caminhos se dividem | 8 |
| Rede | várias | Agrupa uma rede inteira, que passa a agir como um nó só | |

O tipo de um nó pode ser trocado no painel direito. Qualquer nó pode fazer um pedido.

No livro, o nó final tem uma conexão só. Aqui ele continua sem limite, para não mudar o que o `Node` já faz hoje.

## Enlaces

Há três formas de criar um par entre vizinhos (p. 161). A diferença que o aluno percebe é **quando cada lado fica sabendo**. Em um enlace de 4 células:

| Tipo | Como funciona | A sabe no passo | B sabe no passo |
| :--- | :--- | :---: | :---: |
| Direto (memória a memória) | A envia luz, B recebe e responde | 8 | 4 |
| Medição no meio (BSM) | A e B enviam luz; a estação mede e avisa os dois | 4 | 4 |
| Fonte no meio | A estação envia um fóton do par para cada lado; A e B avisam um ao outro | 6 | 6 |

As estações do meio são peças arrastáveis: **soltar uma estação sobre um enlace muda o tipo dele**. Isso atende à `mouse-5`, que prevê o BSM como dispositivo.

Qualidade do enlace, com valores didáticos escolhidos para dar contraste:

| Qualidade | Chance por célula | Chance em 4 células | Chance em 16 células | Fidelidade inicial |
| :--- | :---: | :---: | :---: | :---: |
| Boa | 95% | 81% | 44% | 0,95 |
| Média | 90% | 66% | 19% | 0,85 |
| Ruim | 75% | 32% | 1% | 0,70 |

Qualidade da memória: um par de fidelidade 0,95 cai abaixo de 0,90 depois de 75 passos (longa), 15 passos (média) ou 3 passos (curta).

Cada enlace pode ter um `Espião`, que intercepta todos os fótons do BB84. Ele também estraga os pares entrelaçados cujo caminho passa pelo enlace: na hora do uso, valem 0,50.

## Pedidos

Na internet clássica, um pacote pede "leve isto até lá". Na quântica, a aplicação pede "construa este estado entre estes nós" (p. 292). No QuDraw, o aluno seleciona um nó e preenche a seção `Pedido`:

| Campo | Opções |
| :--- | :--- |
| Destino | Qualquer outro nó |
| Aplicação | Pares, Teletransporte, Chave, Codificação superdensa ou Computação distribuída |
| Arquitetura | As que servem à aplicação escolhida |
| Purificação | Em cada nível, Só nos enlaces, Só no fim ou Sem purificação |
| Fidelidade mínima | De 0,50 a 0,99 |
| Quantidade | Pares, qubits, fótons ou portas, conforme a aplicação. Na codificação superdensa, o campo é a `Mensagem`, de até 16 caracteres |

O pedido é o que põe a rede para trabalhar, e as estatísticas passam a ser por pedido. Ele termina como `Concluído`, `Não atendido` (a fidelidade pedida não foi alcançada, a chave foi rejeitada ou nenhum par chegou em 1.500 passos) ou `Sem caminho`.

O que cada aplicação faz com um par entregue:

| Aplicação | Uso do par | O que fica no nó |
| :--- | :--- | :--- |
| Pares | Nenhum; o par fica guardado nas pontas | O par, na memória |
| Teletransporte | Leva 1 qubit, com 2 bits de correção | O qubit, na memória do destino |
| Chave | É medido pelos dois lados (E91) | A chave, na seção `Chaves` |
| Codificação superdensa | Leva 2 bits; quem envia manda a sua metade do par | O texto, na seção `Dados` |
| Computação distribuída | Executa 1 porta remota, com 2 bits de correção em cada sentido | Um qubit de dados em cada ponta e o resultado, na seção `Dados` |

As redes configuráveis (cenários 18 a 20 de `/docs/projeto/cenarios.md`) fazem esses pedidos sozinhas, a partir dos parâmetros.

## Arquiteturas de comunicação

A arquitetura define como os nós cooperam para ligar as duas pontas. A primeira é a das redes QKD já instaladas; as outras seis são as comparadas no livro (p. 248 e 249).

| Arquitetura | Como funciona | Camadas | O que exige | No QuDraw |
| :--- | :--- | :--- | :--- | :--- |
| Relé confiável | Uma chave por enlace, repassada de nó em nó | PE, APP | Confiar em todos os nós do meio | Completa |
| Teletransporte salto a salto | O dado é teletransportado um enlace por vez | PE, AEC, APP | Pares quase perfeitos | Completa |
| Purificar e trocar | Pares curtos viram longos, com purificação em cada nível | PE, AEC, PC e ESC repetidos, APP | Memória duradoura; aceita pares fracos | Completa |
| Enlace codificado | Cada enlace usa correção de erros; todas as trocas ocorrem juntas | PE, AEC, dois protocolos de codificação, ESC, APP | Muita memória por nó | Simplificada |
| Código de superfície | Como a anterior, com outro código de correção | Semelhante à anterior | Muita memória por nó | Fora do simulador |
| Quase assíncrona | Muitos pulsos garantem a chegada; mensagens seguem em um só sentido | PE, AEC, ESC, APP | Pares de 0,95 ou mais | Simplificada |
| Sem memória | Cada qubit viaja codificado em muitos fótons, como um pacote | PE, APP | Enlaces com alta chance de chegada | Simplificada |

### Regras das arquiteturas simplificadas

As três usam a função 3x² − 2x³ para imitar o efeito da correção de erros: valores acima de 0,5 sobem, e valores abaixo descem.

| Arquitetura | Regra no simulador |
| :--- | :--- |
| Enlace codificado | Cada enlace junta 4 pares em um par codificado, e a fidelidade passa duas vezes pela função. Depois, as trocas acontecem sem purificação |
| Quase assíncrona | O nó não espera a confirmação do enlace para seguir. A purificação acontece só nos enlaces |
| Sem memória | O qubit viaja de nó em nó, sem criar pares. A chance por célula passa duas vezes pela função, e a cada salto a fidelidade é multiplicada pela do enlace, depois de passar uma vez pela função |

### Mesma rede, resultados diferentes

Na linha `A —2— B —2— C —2— D —2— E`, com enlaces de fidelidade 0,85 e sem falhas nem envelhecimento:

| Estratégia | Fidelidade final | Passos | Pares gastos | Atende a 0,90 |
| :--- | :---: | :---: | :---: | :---: |
| Teletransporte salto a salto | 0,522 | 12 | 4 | Não |
| Trocar sem purificar | 0,522 | 10 | 4 | Não |
| Purificar só no fim | 0,544 | 18 | 8 | Não |
| Purificar só nos enlaces | 0,885 | 12 | 8 | Não |
| Purificar em cada nível | 0,992 | 16 | 16 | Sim |
| Enlace codificado | 0,958 | 12 | 16 | Sim |
| Quase assíncrona | 0,885 | 10 | 8 | Não |
| Sem memória | 0,778 | 8 | 4 envios | Não |

É a lista que o botão `Comparar` mostra no cenário 17. O aluno monta a rede uma vez e troca a estratégia para ver o motivo. Mudar a qualidade dos enlaces, a memória ou ligar as falhas muda quem vence.

## Da linha à rede

Com três ou mais conexões por nó, surgem dois problemas novos.

**Escolher o caminho** (capítulo 14). O custo de um enlace é o tempo médio para entregar um par, e o caminho escolhido é o de menor soma. Quem limita o caminho é o pior enlace, então o trajeto mais curto pode perder.

**Dividir recursos** (capítulo 13). Quando dois pedidos passam pelo mesmo enlace, há quatro formas de dividir:

| Forma | Regra | No livro, com 5 pedidos |
| :--- | :--- | :---: |
| Circuito | Um pedido usa o caminho inteiro até terminar | um por vez |
| Por tempo | Cada pedido tem sua vez | 201 pares/s |
| Memória dividida | Cada pedido recebe parte dos slots | 228 pares/s |
| Estatística | Quem precisa usa o que estiver livre | 257 pares/s |

Os números são da simulação do livro (p. 262) e servem de referência para a ordem esperada.

No simulador, a forma de dividir é escolhida em `Divisão`, na aba `Pedidos`, e vale para a rede inteira a partir daquele momento. Cada pedido registra a forma em uso quando foi feito. Na divisão por tempo, a vez de cada pedido dura 6 passos.

## Da rede à internet quântica

Uma internet liga redes de donos e tecnologias diferentes. A proposta do livro é a arquitetura recursiva, QRNA (capítulo 15): **uma rede inteira se comporta como um único nó**.

No QuDraw, isso vira três funções:

1. **Agrupar.** O aluno escreve o nome da rede no campo `Rede` do painel de cada nó; nós com o mesmo nome formam uma rede. Ela pode ser recolhida em um nó só ou aberta de novo.
2. **Conhecer só o necessário.** A seção `Rotas` de cada nó é detalhada para a própria rede e resumida para as redes distantes. De fora, ninguém vê o interior da rede alheia. É uma simplificação: o caminho do pedido é calculado com a rede inteira à vista, e a tabela mostra o que cada nó precisaria saber.
3. **Dividir o pedido.** Um pedido entre redes vira pedidos menores, separados nos nós de fronteira, e o aluno acompanha essa divisão na aba `Pedidos` (P1.1, P1.2).

As quatro perguntas que definem uma arquitetura de rede (p. 286) servem de roteiro: o que se pede, como se dá nome às coisas, por onde passa e quem usa os recursos.

## Tipos

Estão em `/src/types/quantum.ts`. Os principais para esta parte:

| Tipo | O que guarda |
| :--- | :--- |
| `NodeRole` | `end`, `repeater`, `trusted` ou `router` |
| `LinkKind` e `Quality` | Tipo e qualidade do enlace; `Quality` também vale para a memória |
| `Architecture` | As seis arquiteturas do pedido |
| `PurifyPolicy` | Onde o pedido purifica: `all`, `links`, `end` ou `none` |
| `Multiplexing` | As quatro formas de dividir recursos |
| `NetworkRequest` | O pedido: pontas, caminho, situação, pares entregues e gastos. `parentRequestId` liga um pedido menor ao pedido entre redes que o gerou. `dense` e `compute` guardam o andamento da mensagem e das portas |
| `RequestApp` | As cinco aplicações: `pairs`, `teleport`, `key`, `dense` e `compute` |
| `NetworkGroup` | Nome da rede e se está recolhida. Cada nó aponta para a sua rede em `groupId` |
| `KeyRecord` | Uma chave guardada em um nó, de enlace ou de ponta a ponta |

## Redes de QKD

Para as redes QKD, o projeto europeu SECOQC usa três planos (p. 109): o **quântico**, com os enlaces; o de **segredos**, que guarda e repassa chaves; e o de **dados**, em que as aplicações usam essas chaves. No simulador, o plano quântico aparece com a etiqueta `PE`, e os outros dois, com a etiqueta `APP`.
