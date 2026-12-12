# Roadmap do QuDraw

Plano para o QuDraw representar as camadas e as arquiteturas da internet quântica, com redes que o aluno monta arrastando peças. Não cria regras.

Leia antes:

- `/docs/projeto/estado-atual.md`: de onde partimos.
- `/docs/simulacao/camadas-e-protocolos.md`: o que cada camada faz.
- `/docs/simulacao/componentes-e-arquiteturas.md`: as peças e as arquiteturas.
- `/docs/projeto/cenarios.md`: as 20 redes que definem quando cada fase está pronta.

## Situação em 11/12/2026

As fases 0 a 7 estão implementadas. O que cada parte do simulador faz hoje está em `/docs/projeto/estado-atual.md`.

| Fase | Código | Como foi conferido |
| :--- | :---: | :--- |
| 0. Fundação | Feito | Testes de exportar e importar, de semente e da contagem de fótons; lint e build passam |
| 1. Enlace | Feito | Cenários 1 a 3, em teste automático e no navegador |
| 2. Repetidores | Feito | Cenários 4 a 8, em teste automático e no navegador |
| 3. Aplicações | Feito | Cenários 9 a 12, em teste automático e no navegador |
| 4. Rede | Feito | Cenários 13 e 14, em teste automático e no navegador. Falta medir uma rede de 20 nós em um notebook comum |
| 5. Internet quântica | Feito | Cenários 15 e 16, em teste automático e no navegador |
| 6. Arquiteturas | Feito | Cenário 17, em teste automático e no navegador. Falta o teste com um aluno sem experiência |
| 7. Redes configuráveis | Feito | Cenários 18 a 20, em teste automático e no navegador, mais uma varredura de 180 combinações de parâmetros sem nenhuma rede travada |

"No navegador" quer dizer o fluxo do cenário feito pela interface em um Chrome sem tela, com placa de vídeo emulada. O que continua aberto está em "O que falta", no fim deste arquivo.

## A ideia em uma frase

Cada fase acende uma camada. O aluno sobe a pilha, do pulso de luz até uma internet de redes, e em cada degrau monta uma rede que só funciona por causa da camada nova.

## O que não muda

- A interface segue `/docs/ui/regras-ui.md`: visual, grid, painéis e o fluxo de arrastar e soltar.
- `Enviar fóton` continua existindo. A criação de pares entra ao lado.
- O nó atual continua sendo o `Node`, sem limite de conexões.
- A organização do código é mantida. Função nova entra em arquivo novo, ao lado dos atuais. Na prática, `/src/types/quantum.ts`, `/src/app/page.tsx` e os três componentes maiores foram reescritos, porque o estado da simulação passou a ser um objeto só; o visual foi mantido.
- Tudo roda no navegador, sem servidor.

## Visão geral

| Fase | Camada que acende | O aluno passa a poder | Cenários | MemoryCard | Tamanho |
| :--- | :--- | :--- | :---: | :--- | :---: |
| 0. Fundação | Nenhuma | Salvar e abrir redes; avançar passo a passo | | `mouse-4` | M |
| 1. Enlace | PE e AEC | Criar pares entre vizinhos | 1 a 3 | `mouse-2`, `mouse-5`, `mouse-3` | G |
| 2. Repetidores | PC e ESC | Ligar nós distantes | 4 a 8 | `mouse-5`, `mouse-3` | G |
| 3. Aplicações | APP | Gerar chaves e teletransportar | 9 a 12 | `mouse-3` | M |
| 4. Rede | Roteamento e divisão de recursos | Montar redes com vários caminhos e pedidos | 13 e 14 | nova | M |
| 5. Internet quântica | Recursão | Ligar redes entre si | 15 e 16 | nova | G |
| 6. Arquiteturas | Comparação | Rodar a mesma rede de formas diferentes | 17 | nova | M |
| 7. Redes configuráveis | APP, com duas aplicações novas | Rodar uma rede pronta mudando só os parâmetros | 18 a 20 | nova | M |

Tamanho é relativo: M é médio, G é grande. A `mouse-1` (seleção múltipla) pode entrar a qualquer momento e ajuda mais a partir da fase 4, quando as redes crescem.

```mermaid
flowchart LR
  F0[0 Fundação] --> F1[1 Enlace]
  F1 --> F2[2 Repetidores]
  F2 --> F3[3 Aplicações]
  F2 --> F4[4 Rede]
  F4 --> F5[5 Internet quântica]
  F3 --> F6[6 Arquiteturas]
  F4 --> F6
  F3 --> F7[7 Redes configuráveis]
```

O BB84 (cenário 10) não usa pares e só depende da fase 0. Pode ser feito em paralelo com a fase 1, por outra pessoa.

## Fases

### Fase 0: Fundação

- Criar o relógio em passos, separado da animação do canvas: avançar um passo, executar e pausar. Arquivo novo: `/src/lib/sim-clock.ts`.
- Exportar e importar a rede em JSON, com número de versão. Os cenários usam esse formato.
- Permitir sorteios repetíveis e desligar falhas e envelhecimento, para que todos na aula vejam o mesmo resultado.
- Corrigir a contagem de fótons simultâneos, aceitar no grid só as peças do QuDraw e consertar o `npm run lint`.
- Criar testes automáticos para `/src/lib`.

**Pronto quando:** a rede exportada volta idêntica, os testes passam e o resto da interface está como hoje.

### Fase 1: Enlace

- Trocar o slot livre ou ocupado pelos sete estados de memória, incluindo a recarga.
- Calcular a distância do enlace pelo comprimento da linha no grid e dar a ele qualidade e tipo, nas linhas de `Conexões`.
- Criar a ação de gerar par, com pulso, ACK, NAK e tempo esgotado. Arquivos novos: `/src/lib/protocols/pe.ts` e `/src/lib/protocols/aec.ts`.
- Adicionar o repetidor e as estações do meio (BSM e fonte) às peças arrastáveis.
- Mostrar a camada em três lugares: etiqueta no `Histórico`, seção `Camadas` no nó e seletor de camada.
- Permitir mover um nó, já que a distância passa a importar.

**Pronto quando:** os cenários 1, 2 e 3 funcionam.

### Fase 2: Repetidores

- Criar o pedido: com quem, fidelidade mínima e quantidade.
- Purificar dois pares, com sacrifício de um deles: `/src/lib/protocols/pc.ts`.
- Trocar entrelaçamento e avisar as pontas: `/src/lib/protocols/esc.ts`.
- Repetir as duas camadas em cada nível, até ligar as pontas.
- Desenhar o par entre nós distantes.
- Oferecer dois modos: no manual, o aluno escolhe os pares; no automático, o protocolo escolhe. O manual é o que permite errar e ver o salto de rã.

**Pronto quando:** os cenários 4 a 8 funcionam. Neste ponto o QuDraw já é um simulador de rede de entrelaçamento e pode ir para a sala de aula.

### Fase 3: Aplicações

- Acrescentar ao pedido a escolha da arquitetura.
- Implementar teletransporte, BB84 e E91, um arquivo para cada em `/src/lib/apps/`.
- Adicionar o nó confiável e a arquitetura de relé, com os planos quântico, de segredos e de dados.
- Adicionar o teletransporte salto a salto como segunda arquitetura.

**Pronto quando:** os cenários 9 a 12 funcionam.

### Fase 4: Rede

- Adicionar o roteador e a tabela de rotas, visível no painel do nó.
- Calcular o custo de cada enlace e escolher o caminho.
- Atender vários pedidos ao mesmo tempo, com as quatro formas de dividir recursos.

**Pronto quando:** os cenários 13 e 14 funcionam, e uma rede com 20 nós roda sem travar em um notebook comum.

### Fase 5: Internet quântica

- Agrupar nós em uma `Rede`, que pode ser recolhida ou aberta.
- Resumir as rotas para redes distantes.
- Dividir um pedido entre redes e mostrar a divisão.

**Pronto quando:** os cenários 15 e 16 funcionam.

### Fase 6: Arquiteturas

- Adicionar versões simplificadas do enlace codificado, da quase assíncrona e da sem memória.
- Criar a tabela que compara arquiteturas na mesma rede.
- Organizar os 17 cenários como percurso de estudo, com um desafio em cada um.

**Pronto quando:** o cenário 17 funciona e um aluno sem experiência conclui o percurso sem ajuda.

### Fase 7: Redes configuráveis

- Montar a rede a partir de parâmetros (número de nós, distância, qualidade do enlace e da memória), com os pedidos já feitos: `/src/lib/scenarios/experiments.ts`.
- Mostrar os parâmetros em um formulário na aba `Cenários`, com `Executar` e `Montar`.
- Implementar a codificação superdensa e a porta remota da computação distribuída: `/src/lib/apps/dense.ts` e `/src/lib/apps/compute.ts`.
- Fazer o espião afetar também os pares entrelaçados, para o teste de Bell denunciá-lo.
- Encerrar o pedido que passa 1.500 passos sem receber nenhum par, para que nenhuma combinação de parâmetros rode para sempre.
- Escrever o tutorial de uso em `/docs/tutorial`.

**Pronto quando:** os cenários 18 a 20 funcionam com os valores iniciais, e nenhuma combinação de parâmetros deixa a rede travada.

## Decisões de interface

As regras de interface atuais não cobrem tudo o que é novo. Cada item foi implementado conforme a sugestão, para o simulador funcionar. Qualquer mudança em `/docs/ui/regras-ui.md` depende de aprovação; se a decisão for outra, o código muda.

| # | Pergunta | Como está no código |
| :---: | :--- | :--- |
| 1 | Onde ficam avançar, executar e pausar? A `regras-ui-006` fixa os quatro botões do topo. | Na parte de baixo, junto às peças de arrastar |
| 2 | Onde o aluno abre cenários e arquivos? | No menu esquerdo, nas abas `Cenários` e `Rede` |
| 3 | Onde fica o seletor de camadas? | No menu esquerdo, acima do registro |
| 4 | A estação do meio é uma peça no grid ou uma propriedade do enlace? | Peça que se solta sobre o enlace e passa a fazer parte dele; também dá para escolher o tipo na conexão |
| 5 | Como desenhar um par entre nós que não são vizinhos? A `regras-ui-003` trata só de fótons e bits. | Linha tracejada, acima da linha cheia do enlace |
| 6 | Antes, clicar em um slot ocupado o liberava. Como o aluno escolhe ou mede um qubit? | O clique seleciona, e os botões abaixo dos slots oferecem as ações, entre elas `Liberar` |
| 7 | Onde entra a explicação para o aluno? A `regras-ui-005` proíbe texto descritivo na interface. | Na página `/cenarios`, fora do simulador |
| 8 | "Entrelaçamento" ou "emaranhamento"? A `mouse-5` usa o segundo; estes documentos, o primeiro. | "Entrelaçamento", na interface e nos documentos |
| 9 | Onde o aluno muda os parâmetros de uma rede configurável? | Em um formulário na aba `Cenários`, abaixo do cenário aberto |
| 10 | Onde aparece o que uma aplicação entregou (texto recebido, portas executadas)? | Na seção `Dados` do painel direito, logo abaixo da memória, ao lado de `Chaves` |
| 11 | O que fazer quando a rede não cabe na vista inicial? | Ao abrir o cenário, a vista se afasta e centraliza só quando a rede não cabe |

## O que falta

- Aprovar ou ajustar as decisões de interface acima e registrar as regras em `/docs/ui/regras-ui.md`.
- Atualizar a situação das tarefas no MemoryCard (`mouse-2` a `mouse-5`).
- `mouse-1`: seleção múltipla e edição em lote. Hoje um nó entra em uma rede pelo campo `Rede`, um de cada vez.
- Testar o percurso dos 20 cenários e o tutorial de `/docs/tutorial` com alunos.
- Medir o desempenho com redes de 20 nós ou mais em um notebook comum.
- Reproduzir o problema das listas diferentes na purificação (livro, p. 168).
- Calcular o caminho só com o que cada nó conhece, em vez de usar a rede inteira.

## Fora do escopo por enquanto

- Física detalhada de lasers, detectores e memórias.
- Código de superfície: aparece só na tabela de arquiteturas dos documentos.
- Estados com três ou mais nós (GHZ e cluster).
- Contas de usuário e servidor próprio.
