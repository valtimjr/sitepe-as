---
description: Migra o projeto da escala 6x1 para a 4x2 (12h) com histórico de turnos, Almoço na Nova OS e Hora parada nos relatórios
argument-hint: "[data de corte yyyy-MM-dd] [empresa]"
---

Aplique neste projeto a migração descrita na skill `escala-4x2` (`.claude/skills/escala-4x2/SKILL.md`).
Leia a skill inteira antes de começar e siga as regras dela sem alterá-las.

Parâmetros (opcionais): $ARGUMENTS
- 1º: data de corte (padrão `2026-12-16`).
- 2º: empresa/`company` das novas linhas de `shifts` (padrão: a do projeto).

Passos:

1. Explore o projeto: onde ficam o cálculo de turno (6x1), a Nova OS, o Apontamento, os relatórios,
   os PDFs e as exportações. Liste os arquivos que vão mudar.
2. Se a planilha de escala deste projeto for diferente, monte a tabela dos 24 primeiros dias de cada
   grupo e confirme comigo antes de codificar.
3. Crie `src/domain/schedule/` com testes de funções puras primeiro (TDD), movendo a 6x1 para
   `legacy/` sem alterar o código e marcando `@deprecated`.
4. Rode o SQL da seção 3 (um comando por vez), adaptando nomes de tabelas, `company` e `ref_code`
   livres. Nunca grave arquivos de migração manualmente.
5. Integre na ordem da seção 7 da skill, mantendo as assinaturas públicas existentes e o visual do site.
6. Rode os testes novos e os existentes; corrija o que quebrar. Confira que relatórios de meses
   anteriores ao corte continuam iguais.
7. Resuma o que mudou, o que ficou desativado (6x1) e o que precisa de ação manual.
