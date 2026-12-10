# Diretrizes para Agentes de IA

## Leitura Obrigatória
Antes de qualquer análise ou implementação neste repositório, é obrigatório consultar `/docs/index.md` para identificar o contexto e as regras aplicáveis à tarefa.

## Precedência
As regras, definições e padrões documentados em `/docs` constituem a verdade absoluta do projeto e têm precedência estrita sobre qualquer código legado ou comportamento pré-existente.

## Governança e Não-Destrutividade
É estritamente proibido alterar, sobrescrever ou apagar regras documentadas em `/docs` sem consulta prévia e autorização explícita do usuário.

## Diretrizes de Escrita e Manutenção
Para orientações sobre a estrutura de arquivos, nomenclatura, formato de identificadores e ciclo de vida das regras, consulte `/docs/AGENTS.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
