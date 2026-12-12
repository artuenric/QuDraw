# Primeiros Passos no QuDraw

Tutorial para quem abre o QuDraw pela primeira vez. Em cerca de 20 minutos você roda uma rede pronta, cria um par entrelaçado, liga dois nós distantes com um repetidor e monta uma rede sua. Este arquivo ensina a usar; não cria regras.

Depois dele, siga para `/docs/tutorial/cenarios-passo-a-passo.md`, que percorre os 20 cenários.

## Antes de começar

O QuDraw roda no navegador, sem instalar nada: https://qudraw.vercel.app. Para rodar na sua máquina, use `npm install` e `npm run dev` na pasta do projeto e abra `http://localhost:3000`.

Três ideias bastam para acompanhar o tutorial:

- **Par entrelaçado.** Dois qubits, um em cada nó, que se comportam como uma coisa só. É a matéria-prima da rede: serve para teletransportar um qubit, gerar uma chave secreta ou executar uma porta entre dois computadores.
- **Fidelidade (F).** A qualidade do par, de 0 a 1. Um par de 1,00 é perfeito; abaixo de 0,50 não serve para nada.
- **Passo.** A unidade de tempo do simulador. Luz e mensagens andam 1 célula do grid por passo.

## 1. Veja uma rede rodando

Comece por uma rede que já vem pronta.

1. Clique em `Histórico`, no canto superior esquerdo, abaixo do logo. O menu lateral abre.
2. Clique na aba `Cenários`.
3. Em `Redes configuráveis`, clique em `Rede de dados`. Aparece uma linha de 4 nós: Alice, dois repetidores (R1 e R2) e Bob. Abaixo do nome do cenário, surge um formulário.
4. No campo `Mensagem`, troque `OI` pelo seu nome (até 16 caracteres).
5. Clique em `Executar`.

O que acontece:

- Esferas azuis correm pelos enlaces: são pulsos de luz tentando criar pares entre vizinhos.
- Cubos escuros correm em seguida: são mensagens clássicas (confirmações e avisos).
- Linhas tracejadas aparecem acima dos enlaces: são os pares. Elas vão ficando mais longas, até uma ligar Alice a Bob.
- O painel direito mostra Bob. Na seção `Dados`, o seu nome aparece letra por letra.
- Quando tudo termina, o relógio para sozinho.

Você acabou de enviar um texto por **codificação superdensa** (cada par leva 2 bits) e, em seguida, dois qubits por **teletransporte**. Se uma letra chegou trocada, não é defeito: é o efeito da fidelidade do par, explicado no cenário 19.

## 2. Conheça a tela

| Região | O que tem |
| :--- | :--- |
| Centro | O grid. Cada nó ocupa uma célula; as linhas azuis são os enlaces. |
| Topo | `Selecionar`, `Remover`, `Centralizar` (volta a vista para a rede) e `Reiniciar` (recarrega o cenário aberto). |
| Embaixo, primeiro grupo | As peças de arrastar: `Node`, `Repetidor`, `Roteador`, `Confiável`, `BSM` e `Fonte`. |
| Embaixo, segundo grupo | O relógio: o passo atual, `Avançar` (um passo), `Executar` ou `Pausar`, e a velocidade (1x a 256x). |
| Esquerda | `Histórico`, com quatro abas: `Registro`, `Pedidos`, `Cenários` e `Rede`. |
| Direita | O painel do nó selecionado. Só aparece quando um nó está selecionado. |

Para mover a vista, arraste com o botão direito do mouse (ou `Shift` + arrastar). A roda do mouse aproxima e afasta.

| Tecla | Ação |
| :---: | :--- |
| `espaço` | Executar ou pausar |
| `→` | Avançar um passo (com o relógio pausado) |
| `1` | Modo selecionar |
| `5` | Modo remover |
| `Esc` | Cancelar o modo atual |
| `Delete` ou `Backspace` | Remover o nó selecionado |

## 3. Crie o seu primeiro par

Agora faça à mão o que a rede fez sozinha.

1. Na aba `Cenários`, em `Repetidores`, clique em `Minha primeira troca`. Aparecem três nós: Node A, Node B e Node C. Feche o menu lateral.
2. Clique no Node A. O painel direito mostra a memória dele (4 slots, todos `Livre`) e, em `Conexões`, o enlace com o Node B, de 3 células.
3. Na conexão com o Node B, clique em `Gerar par`. Um slot de A e um de B mudam para `Aguardando`.
4. Clique em `Avançar` três vezes (ou aperte `→`). A esfera chega ao Node B no passo 3, e uma linha tracejada passa a ligar os dois nós. Clique no Node B: o slot dele já mostra `↔ Node A`. Clique no Node A: o slot continua em `Aguardando`.
5. Avance mais três passos. Um cubo volta de B para A: é o ACK. No passo 6, o slot de A mostra `↔ Node B` e `F 0,95`. Só agora os dois lados sabem que o par existe.

A lição está na espera do item 4: **quem envia o pulso só sabe que deu certo quando a resposta volta**. Por isso o par leva 6 passos para ficar pronto, e não 3.

Abra `Histórico`, aba `Registro`, para ver a sequência. Cada linha tem o passo e a camada que agiu: `PE` (o pulso) e `AEC` (o ACK).

## 4. Ligue dois nós distantes

O Node A e o Node C não têm enlace direto. Para entrelaçá-los, a rede precisa de um repetidor no meio.

1. Clique no Node A. Na seção `Pedido`, o destino já está em Node C. Clique em `Pedir`.
2. Abra `Histórico`, aba `Pedidos`. O pedido P1 aparece como `Sem caminho`: um nó comum não repassa entrelaçamento.
3. Clique no Node B. No topo do painel, em `Tipo:`, troque `Node` por `Repetidor`.
4. Clique de novo no Node A e em `Pedir`.
5. Clique em `Executar`.

O que acontece, em 9 passos:

- A rede cria um par em cada enlace (A–B e B–C). Isso leva 6 passos, como no item anterior.
- O Node B faz a **troca de entrelaçamento**: mede os dois qubits dele e avisa as pontas.
- A mensagem leva 3 passos para chegar. Então a linha tracejada passa a ligar A e C diretamente.
- O pedido P2 aparece como `Concluído`, com `F 0,902`.

Duas coisas para notar. Primeiro, **nenhum fóton foi de A até C**; o par surgiu de dois pares menores. Segundo, a fidelidade caiu: dois pares de 0,95 viraram um de 0,90 (0,95 × 0,95). Quanto mais trocas, pior o par. A correção para isso é a purificação, tema do cenário 5.

## 5. Olhe uma camada por vez

A internet quântica é organizada em cinco camadas. Cada uma entrega algo pronto para a de cima.

| Sigla | Camada | O que faz |
| :---: | :--- | :--- |
| `PE` | Física | Dispara pulsos de luz |
| `AEC` | Enlace | Confirma o par com ACK ou NAK |
| `PC` | Gestão de erros | Purifica: gasta dois pares para obter um melhor |
| `ESC` | Composição de estados | Troca: junta dois pares em um mais longo |
| `APP` | Aplicação | Usa o par: chave, teletransporte, dados, computação |

1. Na aba `Cenários`, abra `A pilha completa` (cenário 6).
2. No Node A, clique em `Pedir` (o destino já é E).
3. Na aba `Registro`, em `Camada`, clique em `ESC`. Só o que pertence à troca fica azul; o resto fica cinza.
4. Avance passo a passo e troque a camada em destaque: `PE`, `AEC`, `PC`, `ESC`.
5. Clique nos nós B, C e E e compare a seção `Camadas` de cada um. São três pilhas diferentes: os nós do meio não executam a aplicação.

## 6. Leia o painel do nó

| Seção | O que mostra | O que dá para fazer |
| :--- | :--- | :--- |
| `Memória` | Os slots e o estado de cada um | Mudar `Capacidade`, `Qualidade` e `Recarga`. Criar um qubit de dados (`Qubit`). Clicar em um ou dois slots ocupados e usar `Medir`, `Liberar`, `Purificar`, `Trocar` ou `Teletransportar` |
| `Chaves` | Chaves secretas que o nó guarda | Aparece só quando o nó tem chave |
| `Dados` | Mensagens enviadas ou recebidas e computações em andamento | Aparece só quando o nó participa de uma |
| `Conexões` | Os enlaces do nó, com o comprimento em células | Ligar a outro nó, mudar qualidade e tipo, ligar o `Espião` (o ícone de olho), desconectar, `Enviar fóton`, `Gerar par` |
| `Pedido` | O formulário de pedido | Escolher destino, aplicação, arquitetura, purificação, fidelidade mínima e quantidade. `Comparar` roda o mesmo pedido com oito estratégias |
| `Camadas` | A pilha de camadas que o nó executa | |
| `Rotas` | Para onde o nó encaminha cada destino, e a que custo | |
| `Rede` | A rede a que o nó pertence | Digitar o nome de uma rede para pôr o nó nela; `Recolher` mostra a rede inteira como um nó só |

Os estados de um slot, na ordem em que costumam aparecer:

| Na tela | Significado |
| :--- | :--- |
| `Livre` | Pronto para uma nova tentativa |
| `Aguardando` e `até N` | Pulso enviado; a resposta (ACK ou NAK) deve chegar até o passo N |
| `↔ nome` e `F` | Guarda metade de um par com aquele nó, com a fidelidade indicada |
| `↔ nome` e `Purificando` | O par está em uma purificação |
| `↔ nome` e `Troca` | O par está em uma troca |
| `\|+⟩`, `\|0⟩`, `\|1⟩` | Guarda um qubit de dados (slot azul cheio). O cadeado indica que ele ainda não pode ser usado |
| `Recarga` | O slot acabou de ser usado; o número são os passos que faltam para ficar livre |

## 7. Monte a sua rede

1. Na aba `Cenários`, clique em `Exemplo inicial`. Clique em `Remover` (ou aperte `5`) e depois em cada um dos três nós, para limpar o grid. Volte para `Selecionar`.
2. Arraste um `Node` para uma célula. Arraste um `Repetidor` para outra, a 2 ou 3 células de distância, e outro `Node` mais adiante.
3. Clique no primeiro nó. Em `Conexões`, no campo `Conectar a...`, escolha o repetidor. Faça o mesmo do repetidor para o último nó.
4. Para renomear um nó, clique no nome dele, no topo do painel, e digite.
5. No primeiro nó, faça um pedido para o último e clique em `Executar`.

Para variar a rede:

- **Distância.** Arraste um nó para outra célula. O número sobre o enlace é o comprimento, em células. Enlace mais longo demora mais e perde mais pulsos.
- **Qualidade do enlace.** Em cada conexão: `Boa` (pares de 0,95), `Média` (0,85) ou `Ruim` (0,70).
- **Tipo de enlace.** Solte a peça `BSM` ou `Fonte` sobre um enlace para pôr uma estação no meio. O par fica pronto mais cedo.
- **Memória.** `Longa`, `Média` ou `Curta`: quanto tempo o par aguenta guardado antes de perder fidelidade.
- **Mais de dois enlaces.** Um `Repetidor` aceita só dois. Para ligar três ou mais, use um `Roteador`.

Na aba `Rede` do menu lateral ficam três controles que valem para a rede inteira:

| Controle | Desligado | Ligado |
| :--- | :--- | :--- |
| `Falhas` | Todo pulso chega e toda operação dá certo | Pulsos se perdem e purificações podem falhar |
| `Envelhecimento` | A fidelidade não muda com o tempo | Pares guardados perdem fidelidade a cada passo |
| `Semente` | | Muda os sorteios. Com a mesma semente, o resultado se repete |

No exemplo inicial, os dois primeiros começam ligados. Os cenários desligam um deles, ou os dois, quando a lição pede números exatos. Se a sua rede se comporta de forma diferente a cada tentativa, é por causa deles: desligue para estudar o processo, ligue para ver a rede como ela seria de verdade.

## 8. Guarde o seu trabalho

- A rede é salva no navegador a cada mudança. Ao recarregar a página, ela volta como estava.
- Na aba `Rede`, `Exportar` baixa a rede em um arquivo `qudraw-rede.json`, e `Importar` abre um arquivo desses. Use para entregar um exercício ou levar a rede para outro computador.
- `Reiniciar`, no topo, recarrega o cenário aberto do começo.

## Quando algo não sai como esperado

| O que aparece | Por quê | O que fazer |
| :--- | :--- | :--- |
| Pedido `Sem caminho` | Não há enlace até o destino, ou um nó do meio é um `Node` comum | Ligue os nós; troque o tipo do nó do meio para `Repetidor`, `Roteador` ou, para chave por relé, `Confiável` |
| Pedido `Não atendido` logo no início | O melhor par que a rede consegue fica abaixo da fidelidade pedida | Melhore a qualidade dos enlaces, use purificação `Em cada nível` ou baixe a fidelidade mínima |
| Pedido `Não atendido` depois de muito tempo, com "nenhuma entrega em 1500 passos" no registro | A rede não conseguiu entregar nenhum par: enlaces longos demais, memória curta ou slots insuficientes | Aproxime os nós, use memória `Longa` ou aumente a capacidade |
| Um pedido repetido termina como `Não atendido` | Os pares entregues antes continuam na memória das pontas, e não sobra slot para os novos | Clique em `Esvaziar` na memória das duas pontas, ou selecione o par e use `Liberar` |
| `NAK` no registro | O pulso se perdeu no enlace | Nada: a rede tenta de novo. Em enlace `Ruim` e longo, isso é o normal |
| "memória travada" no registro | Todos os slots do nó guardam pares do mesmo lado | Ligue `Reservar por enlace` no nó, ou aumente a capacidade (cenário 8) |
| Um repetidor recusa o terceiro enlace | Repetidor liga só dois vizinhos | Troque o tipo para `Roteador` |
| A chave foi recusada | A taxa de erro passou de 11% (BB84) ou o valor S ficou abaixo de 2 (E91) | Veja se há um `Espião` ligado no caminho; em E91, use mais pares ou enlaces melhores |
| O relógio anda, mas nada muda | Não há pedido em andamento | Faça um pedido, ou use `Gerar par` |
| A rede sumiu da tela | A vista foi movida | Clique em `Centralizar` |

## Para onde ir agora

- `/docs/tutorial/cenarios-passo-a-passo.md`: os 20 cenários, um por um.
- A página `/cenarios` do próprio simulador (botão `Guia`, na aba `Cenários`): um resumo de cada cenário, com link para abri-lo.
- `/docs/simulacao/camadas-e-protocolos.md`: as regras e as fórmulas por trás de cada camada.
- `/docs/simulacao/componentes-e-arquiteturas.md`: os tipos de nó, de enlace e as arquiteturas.
