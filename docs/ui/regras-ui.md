# Regras de Interface e Visualização (UI)

Diretrizes visuais e comportamentais obrigatórias para a interface do QuDraw.

### [regras-ui-001] Base Branca, Azul Saturado e Conformidade WCAG
A interface e o fundo do canvas devem priorizar branco (`#FFFFFF`), com azul saturado estilo caixa d'água (`#005CE6`) como cor de destaque principal e contraste em conformidade com WCAG em todos os textos e controles.

### [regras-ui-002] Plano Infinito Composto Apenas por Linhas
O plano isométrico do canvas deve ser desenhado exclusivamente com linhas de grade sobre fundo branco, formando um plano infinito de quadrados sem blocos sólidos 3D ou padrão de tabuleiro de xadrez.

### [regras-ui-003] Fóton Trafegando Exatamente Sobre a Linha
Ao enviar um fóton ou bit entre nós conectados, o elemento visual deve percorrer exatamente sobre a linha do enlace (mesma altura `y` e eixo da linha, dividindo o mesmo espaço que a linha, sem arco acima dela).

### [regras-ui-004] Tipografia Única Poppins
A fonte `Poppins` deve ser utilizada como tipografia padrão em toda a interface, sendo proibido usar fontes monoespaçadas ou de estilo código nos componentes de UI.

### [regras-ui-005] Zero Copy e Zero Emojis na Interface
A interface não deve conter textos descritivos/promocionais ("copy") nem emojis. Utilizar exclusivamente rótulos funcionais diretos e ícones profissionais consistentes.

### [regras-ui-006] Organização Minimalista do Canvas e Menus
O canto superior esquerdo exibe apenas o ícone e o nome `QuDraw`. As funções de estrutura e visualização (`Selecionar`, `Remover`, `Centralizar`, `Reiniciar`) ficam agrupadas em um card centralizado no topo. O registro de simulação e as estatísticas da rede ficam em um menu lateral esquerdo retrátil, oculto por padrão. A criação/adição de nós deve priorizar fluxos de baixa poluição visual, como drag-and-drop.

### [regras-ui-007] Painel Direito de Configuração e Envio Intuitivo
A barra lateral direita é dedicada à inspeção e configuração do nó selecionado (ou propriedades compartilhadas na seleção múltipla), exibindo nome, tipo do nó, posição no grid, capacidade/slots de memória de forma simples (sem barras redundantes) e controles diretos para conectar nós e enviar fótons.
