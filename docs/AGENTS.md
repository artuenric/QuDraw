# Governança de Documentação para Agentes

Diretrizes obrigatórias para criação, manutenção e ciclo de vida da documentação técnica e regras em `/docs`.

## 1. Nomenclatura e Organização
- **Nomes de Arquivos:** Novos arquivos e diretórios em `/docs` devem obrigatoriamente utilizar formato `kebab-case` (ex.: `/docs/ui/regras-ui.md`).
- **Caminhos Relativos:** Todas as referências a arquivos e caminhos devem ser relativas à raiz do repositório (ex.: `/docs/ui/regras-ui.md`). O uso de caminhos absolutos do sistema operacional é estritamente proibido.
- **Princípio de Agrupamento:** Não crie um arquivo novo para cada regra isolada. Regras afins devem ser agrupadas no arquivo temático correspondente ao seu contexto.

## 2. Formato Mínimo de Regra
Ao registrar uma regra em qualquer arquivo sob `/docs`, utilize a estrutura:
- **Título da Regra:** Definição clara e direta do tópico.
- **ID Único:** Formato `[nome-do-arquivo]-[sequencial_3_digitos]` (ex.: `regras-ui-001`, `regras-ui-002`). O sequencial numérico é incremental e único dentro do arquivo.
- **Descrição Breve:** Explicação concisa da regra, restrição técnica ou diretriz mandatória.

### Exemplo
```markdown
### [nome-do-arquivo-001] Título da Regra
Descrição concisa explicando o padrão técnico obrigatório e suas restrições.
```

## 3. Ciclo de Vida e Regras de Modificação
- **Adição sob Demanda:** Novos arquivos ou regras só podem ser criados mediante solicitação ou autorização explícita do usuário (ex.: `/docxt add <instrução>` ou comandos como "anota isso").
- **Imutabilidade e Não-Destrutividade:** Regras vigentes nunca devem ser apagadas, modificadas ou sobrescritas por iniciativa autônoma.
- **Substituição com Confirmação:** Caso uma regra precise ser alterada ou substituída após aprovação do usuário, a regra anterior é removida e a nova regra recebe um **novo ID sequencial** (nunca reutilize IDs anteriores).
