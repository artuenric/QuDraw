# Estado Atual do QuDraw

Retrato do código em 11/12/2026, depois da implementação das fases 0 a 7 do `/docs/projeto/roadmap.md`. Para aprender a usar, veja `/docs/tutorial/primeiros-passos.md`. Este arquivo descreve, não cria regras: as regras de interface continuam em `/docs/ui/regras-ui.md`. Atualize-o sempre que o comportamento do simulador mudar.

## O que é

O QuDraw é um simulador didático de redes quânticas que roda no navegador. O aluno monta a rede arrastando peças para um grid isométrico, liga os nós e acompanha, passo a passo, o que cada camada da internet quântica faz. O foco é mostrar o processo com clareza, não reproduzir a física de laboratório em detalhe.

## O que já dá para fazer

| Área | Ações disponíveis |
| :--- | :--- |
| Montar a rede | Arrastar `Node`, `Repetidor`, `Roteador` ou `Confiável` para o grid, ou clicar na peça e depois em uma célula. Arrastar um nó para mudá-lo de lugar. Uma célula aceita só um nó. |
| Ligar nós | Selecionar um nó e escolher o destino em `Conectar a...`. Em cada conexão: qualidade (Boa, Média, Ruim), tipo (Direto, BSM no meio, Fonte no meio), `Espião` e desconectar. Soltar a peça `BSM` ou `Fonte` sobre um enlace muda o tipo dele. |
| Configurar o nó | Nome, tipo, capacidade (1 a 12 slots), qualidade da memória (Longa, Média, Curta), recarga e `Reservar por enlace`. |
| Tempo | `Avançar` um passo, `Executar` e `Pausar`, em 1x, 4x, 16x, 64x ou 256x. |
| Camada física e de enlace | `Enviar fóton` e `Gerar par` em cada conexão. O par só vale depois do ACK. |
| Operações manuais | Selecionar um ou dois slots e usar `Medir`, `Liberar`, `Purificar`, `Trocar` ou `Teletransportar`. `Qubit` cria um qubit de dados no nó. |
| Pedidos | Em `Pedido`: destino, aplicação (Pares, Teletransporte, Chave, Codificação superdensa, Computação distribuída), arquitetura, purificação, fidelidade mínima e quantidade, ou a mensagem. `Comparar` roda o mesmo pedido com oito estratégias. |
| Acompanhar | `Histórico` tem quatro abas: `Registro` (números da rede, seletor de camada e eventos com passo e camada), `Pedidos` (situação de cada pedido e a forma de dividir recursos), `Cenários` e `Rede`. |
| Painel do nó | Além de memória e conexões: `Chaves` e `Dados` (o que as aplicações entregaram ao nó), `Camadas` (a pilha que o nó executa), `Rotas` e `Rede` (o grupo do nó, com `Recolher`). |
| Cenários | Os 20 de `/docs/projeto/cenarios.md`, com marca de concluído. O texto de apoio fica em `/cenarios`; `/?cenario=N` abre o cenário N. |
| Redes configuráveis | Os cenários 18 a 20 têm um formulário na aba `Cenários`: número de nós, distância, qualidade do enlace e da memória, e os parâmetros da aplicação. `Executar` monta a rede, faz os pedidos e liga o relógio, que para sozinho no fim. `Montar` só monta. Os parâmetros ficam guardados no navegador. |
| Arquivo | `Exportar` e `Importar` em JSON, na aba `Rede`, com `Falhas`, `Envelhecimento` e `Semente`. A rede também é salva no navegador a cada mudança. |
| Remover e navegar | Como antes: `Remover`, `Delete`, zoom na roda do mouse, vista com o botão direito ou `Shift` + arrastar, `Centralizar`. `Reiniciar` recarrega o cenário aberto, ou o exemplo inicial. |

Atalhos: `1` seleciona, `5` remove, `Esc` cancela, `espaço` executa ou pausa, `→` avança um passo.

## Como a simulação se comporta

- **O tempo anda em passos.** Luz e mensagens clássicas andam 1 célula por passo. O relógio é independente do desenho: a animação só interpola entre um passo e o seguinte.
- **Mesma semente, mesmo resultado.** Todos os sorteios saem de um gerador com semente, guardado no estado. Com `Falhas` e `Envelhecimento` desligados, nada é sorteado nas camadas 1 a 4.
- **O qubit só é medido quando alguém mede.** Um `|+⟩` guardado continua `|+⟩` até o aluno clicar em `Medir`.
- **A distância conta.** É o comprimento da linha no grid. Ela define o tempo de viagem e a chance de o pulso chegar.
- **Cada slot tem um estado**, e cada estado pertence a uma camada. Slot liberado passa pela recarga.
- **O pedido põe a rede para trabalhar.** O caminho é escolhido pelo menor custo; purificação e troca se repetem por nível até ligar as pontas.

As regras e os números estão em `/docs/simulacao/camadas-e-protocolos.md` e `/docs/simulacao/componentes-e-arquiteturas.md`.

## O que existe de cada camada

| Camada | O que existe |
| :--- | :--- |
| Física (PE) | Pulso sobre o enlace, perda por distância e qualidade, três tipos de enlace, fóton avulso |
| Enlace (AEC) | ACK, NAK, tempo esgotado, recarga do slot, reserva de slots por enlace |
| Gestão de erros (PC) | Fidelidade, envelhecimento, descarte abaixo de 0,50, purificação com sacrifício de um par |
| Composição de estados (ESC) | Troca de entrelaçamento por nível, aviso às pontas, detecção de memória travada |
| Aplicação (APP) | Pares, teletransporte, BB84 com espião, E91 com teste de Bell, relé confiável, codificação superdensa, porta remota da computação distribuída |
| Rede | Custo dos enlaces, escolha de caminho, tabela de rotas, quatro formas de dividir recursos |
| Internet | Redes agrupadas e recolhidas em um nó, rotas resumidas, pedido dividido entre redes |
| Arquiteturas | Seis no pedido e oito estratégias no comparador; três delas simplificadas |

## Como o código está organizado

Next.js 16, React 19, Three.js e Tailwind 4. Tudo roda no navegador, sem servidor nem banco de dados. A simulação fica em `/src/lib`, sem depender de React, e a interface só chama as ações.

| Arquivo | Papel |
| :--- | :--- |
| `/src/types/quantum.ts` | Tipos do estado da simulação. |
| `/src/lib/sim-rules.ts` | Constantes e fórmulas didáticas. |
| `/src/lib/sim-state.ts` | Criação do estado, sorteio com semente, registro e consultas. |
| `/src/lib/sim-clock.ts` | Avanço de um passo. |
| `/src/lib/actions.ts` | Ações do usuário. Cada uma recebe um estado e devolve outro. |
| `/src/lib/protocols/` | Uma camada por arquivo: `pe.ts`, `aec.ts`, `pc.ts`, `esc.ts`. |
| `/src/lib/network/` | `routing.ts` (caminho, tabela de rotas, pilha de camadas) e `session.ts` (pedidos e divisão de recursos). |
| `/src/lib/apps/` | `teleport.ts`, `bb84.ts`, `e91.ts`, `dense.ts` (codificação superdensa) e `compute.ts` (porta remota). |
| `/src/lib/scenarios/index.ts` | Os 20 cenários: rede, texto de apoio e desafio. |
| `/src/lib/scenarios/builder.ts` | Construtor de redes usado pelos cenários. |
| `/src/lib/scenarios/experiments.ts` | Redes configuráveis: campos do formulário, limites e montagem da rede a partir dos parâmetros. |
| `/src/lib/compare.ts` | Comparador de arquiteturas. |
| `/src/lib/storage.ts` | Exportar e importar em JSON. |
| `/src/lib/labels.ts` | Rótulos da interface. |
| `/src/lib/quantum-sim.ts` | Conversão do grid e exemplo inicial. |
| `/src/lib/sim.test.ts` e `/src/lib/experiments.test.ts` | Testes automáticos da simulação e das redes configuráveis. |
| `/src/app/page.tsx` | Tela principal: estado, relógio, seleção, salvamento. |
| `/src/app/cenarios/page.tsx` | Guia dos cenários. |
| `/src/components/QuantumCanvas3D.tsx` | Cena 3D: nós, enlaces, pares, pulsos e mensagens. |
| `/src/components/NodeInspector.tsx` e `/src/components/inspector/` | Painel direito e suas seções. |
| `/src/components/GroupPanel.tsx` | Painel de uma rede recolhida. |
| `/src/components/LeftDrawer.tsx` | Menu esquerdo, com as quatro abas. |
| `/src/components/ExperimentForm.tsx` | Formulário das redes configuráveis, montado a partir dos campos de `experiments.ts`. |
| `/src/components/BottomBar.tsx` | Peças de arrastar e controles de tempo. |
| `/src/components/Toolbar.tsx` | Barra superior, sem mudanças. |

## Como conferir

| Comando | O que confere |
| :--- | :--- |
| `npm test` | 62 testes: regras, ações, os 20 cenários, o comparador, as duas aplicações novas e as redes configuráveis |
| `npm run lint` | ESLint com a configuração do Next.js |
| `npm run build` | Tipos e build de produção |

## Tarefas do MemoryCard

O código cobre quatro das cinco tarefas. Os arquivos das tarefas não foram alterados; atualizar a situação delas cabe a quem cuida do quadro.

| Tarefa | Tema | No código |
| :--- | :--- | :--- |
| `mouse-1` | Seleção múltipla e edição em lote | Não feito |
| `mouse-2` | Recarga das memórias, superposição e colapso | Feito |
| `mouse-3` | Camadas da rede e execução de protocolos | Feito |
| `mouse-4` | Salvar, exportar e importar a rede em JSON | Feito |
| `mouse-5` | Tipos de hardware: nó comum, repetidor e BSM | Feito |

## Elementos de interface sem regra

Estes elementos são novos e seguem as sugestões do roadmap. Nenhum está em `/docs/ui/regras-ui.md`; incluir ou mudar regras depende de aprovação.

| Elemento | Onde está |
| :--- | :--- |
| Controles de tempo | Embaixo, ao lado das peças de arrastar |
| Peças novas (Repetidor, Roteador, Confiável, BSM, Fonte) | Embaixo, junto ao `Node` |
| Abas `Pedidos`, `Cenários` e `Rede`, e o seletor de camada | Menu esquerdo |
| Par entrelaçado | Linha tracejada entre os dois nós, acima do enlace |
| Mensagem clássica | Cubo escuro sobre a linha do enlace; o pulso de luz é uma esfera |
| Seleção de slot | O clique seleciona o slot; as ações ficam em botões abaixo dos slots |
| Seções `Pedido`, `Camadas`, `Chaves`, `Dados`, `Rotas` e `Rede` | Painel direito |
| Formulário das redes configuráveis | Aba `Cenários` do menu esquerdo, abaixo do cenário aberto |
| Velocidade 256x | Controles de tempo |
| Ajuste automático da vista | Ao abrir um cenário que não cabe na vista inicial, a câmera se afasta e centraliza |
| Texto de apoio dos cenários | Página `/cenarios`, fora do simulador |

## Limites conhecidos

- **Arquiteturas simplificadas.** Enlace codificado, quase assíncrona e sem memória usam regras didáticas, descritas em `/docs/simulacao/componentes-e-arquiteturas.md`. O código de superfície não entra.
- **Caminho com visão global.** O caminho de um pedido é calculado sobre a rede inteira. A tabela de rotas mostrada no nó é que é resumida por rede.
- **Sem seleção múltipla.** Um nó entra em uma rede pelo campo `Rede` do painel, um de cada vez.
- **Problema das listas diferentes** (livro, p. 168) não é reproduzido: as duas pontas sempre purificam os mesmos pares.
- **Redes configuráveis só em linha.** Os cenários 18 a 20 montam uma linha de 2 a 8 nós. Outras formas de rede continuam sendo montadas à mão.
- **O valor S oscila.** O teste de Bell usa uma amostra dos pares, então S muda de uma semente para outra e, com poucas rodadas, pode passar do máximo teórico de 2,83. Por isso o mínimo é de 200 rodadas.
- **Codificação superdensa simplificada.** O qubit codificado vai direto de uma ponta à outra, sem parar nos repetidores. Com `Falhas`, a chance de perda cresce com o caminho, e em redes longas o pedido pode desistir.
- **Qubits recebidos ocupam memória.** Um qubit teletransportado fica no destino até ser medido ou liberado. Na rede de dados, as pontas têm 12 slots e o envio é limitado a 6 qubits.
- **Redes grandes com falhas podem não atender.** Com `Falhas` e `Envelhecimento` ligados, enlaces longos e muitos nós, alguns pedidos terminam como `Não atendido`. É o comportamento esperado, não um travamento.
- **Não medido:** desempenho com redes grandes em um notebook comum e uso por alunos.
- **Sem ícone do site.** O navegador pede `/favicon.ico` e recebe erro 404; já era assim.

## Problemas da versão anterior, já corrigidos

1. Fótons simultâneos eram todos contados como armazenados, mesmo sem vaga.
2. Qualquer coisa solta no grid criava um nó.
3. `npm run lint` falhava.
4. Recarregar a página apagava a rede.

Corrigidos na fase 7, com teste automático para cada um:

5. Um pedido de teletransporte parava para sempre quando a memória da origem enchia de pares antes de haver vaga para o qubit a enviar. Agora a origem descarta um par para guardá-lo.
6. Em enlaces diretos de 3 células ou mais, com `Falhas`, um NAK atrasado liberava um slot que já estava em uso por outra tentativa, e o nó deixava de conseguir trocar.
7. Em redes muito ruins, um pedido podia rodar sem fim. Agora ele termina como `Não atendido` depois de 1.500 passos sem receber nenhum par.
