---
name: escala-4x2
description: Use ao migrar um app de apontamento/OS da escala 6x1 (Turno A/B/C) para a escala 4x2 com turnos de 12h (modalidades "12 dias" e "semanal"), com histórico de turnos por funcionário, escolha obrigatória da escala, registro de Almoço na Nova OS e "Hora parada" (Aguardando serviço + Almoço) nos relatórios, mantendo os relatórios antigos idênticos.
---

# Escala 4x2 (12h) + Almoço + Hora parada

Guia completo para replicar, em outro projeto, a migração feita no app de OS/Apontamento
(React + TypeScript + Supabase + shadcn/ui + Tailwind). Siga a ordem dos passos. Adapte nomes
de tabelas/arquivos ao projeto de destino, **mas não mude as regras**.

---

## 1. Regras de negócio (não negociáveis)

| Item | Regra |
|---|---|
| Data de corte | `2026-12-16`. Antes dela vale a 6x1; a partir dela, a 4x2. |
| Turno Dia (4x2) | 07:00 → 19:00, almoço previsto **2h** (120 min) |
| Turno Noite (4x2) | 19:00 → 07:00, almoço previsto **2h** (120 min) |
| Turnos fixos (07:00–17:00 e 07:30–17:00) | Continuam como estão, folga no domingo, almoço previsto **1h24** (84 min) |
| 6x1 (Turno A/B/C) | **Desativada, não apagada.** Código movido para `legacy/`, marcado `@deprecated`, usado só para datas antes do corte |
| Quem estava em A/B/C | Fica **sem escala** a partir de 00:00 do corte |
| Escolha da escala | O funcionário escolhe **uma única vez** numa janela obrigatória. Depois, **só o admin troca** |
| Histórico | Cada troca vale **a partir do dia da troca** (inclusive). Dias anteriores nunca mudam |
| Sem escala | Sem aviso de "fora do turno" e sem cálculo de "Aguardando serviço" |
| Dia operacional | 07:00 → 06:59 do dia seguinte. Noite pertence ao dia em que começou |
| Datas | Sempre `yyyy-MM-dd` local. **Nunca** `toISOString()` para decidir o dia |
| Apontamento | O total continua entrada → saída (**não** desconta almoço) |
| Hora parada | = Aguardando serviço + Almoço. Mostrar o total e as duas subcategorias |
| Almoço não é espera | O intervalo de almoço ocupa o turno, então não vira "Aguardando" (não contar duas vezes) |
| Almoço fracionado | Pode haver vários almoços no dia. O Fim sugerido = Início + o que falta |
| Almoço acima do previsto | Pedir confirmação ("Salvar mesmo assim?"), não bloquear |
| Dados antigos | Itens de OS sem `is_almoco` são tratados como "não é almoço" |

### 1.1 Modalidades da 4x2

Todos os grupos começam no dia 0 = `2026-12-16`. Códigos: `D` = dia, `N` = noite, `F` = folga.

**Escala 12 dias** (o turno troca a cada 12 dias). Padrão de 24 dias:
`NNNNFFNNNNFFDDDDFFDDDDFF`. 6 grupos, defasados em 4 dias: o grupo `g` usa
`pattern[(dias + (g-1)*4) % 24]`.

| Grupo | Primeiros 24 dias a partir de 16/12/2026 |
|---|---|
| 1 | `NNNNFFNNNNFFDDDDFFDDDDFF` |
| 2 | `FFNNNNFFDDDDFFDDDDFFNNNN` |
| 3 | `NNFFDDDDFFDDDDFFNNNNFFNN` |
| 4 | `DDDDFFDDDDFFNNNNFFNNNNFF` |
| 5 | `FFDDDDFFNNNNFFNNNNFFDDDD` |
| 6 | `DDFFNNNNFFNNNNFFDDDDFFDD` |

**Escala semanal** (4 trabalha / 2 folga; o turno troca a cada 7 dias contados do corte).
Trabalho: `TTTTFF[(dias + workPhase) % 6]`. Turno: semana par = `firstTurn`, ímpar = o outro.

| Grupo | workPhase | firstTurn | Primeiros 24 dias |
|---|---|---|---|
| 1 | 0 | dia | `DDDDFFDNNNFFNNDDFFDDDNFF` |
| 2 | 2 | dia | |
| 3 | 4 | dia | |
| 4 | 0 | noite | `NNNNFFNDDDFFDDNNFFNNNDFF` |
| 5 | 2 | noite | |
| 6 | 4 | noite | |

**Invariante de cobertura (testar!):** em cada modalidade, todo dia há exatamente 2 grupos no
Dia, 2 na Noite e 2 de folga (2 funcionários por turno na mesma função).

> Se a planilha do outro projeto for diferente, **primeiro** monte a tabela dos 24 primeiros dias
> de cada grupo a partir da planilha, escreva o teste com ela, e só depois ajuste `phase`/`workPhase`.

---

## 2. Arquitetura (princípios do Matt Pocock)

Um **módulo profundo** `src/domain/schedule/` sem React/Supabase, com interface pequena:

```
src/domain/schedule/
  types.ts              OpDate (branded), DaySchedule, ShiftDefinition, Assignment, SCHEDULE_CUTOFF
  fourByTwo.ts          FOUR_BY_TWO (escalas como dados), fourByTwoDayCode, preview, chaves
  fixed.ts              FIXED_LUNCH_MINUTES = 84, turnos fixos antigos
  legacy/sixByOne.ts    @deprecated – código 6x1 original SEM alterações
  assignments.ts        shiftRowToDefinition, assignmentFor, assignmentsFromCurrentShift
  resolveDaySchedule.ts resolveDaySchedule(date, assignments) → DaySchedule   ← interface única
  lunch.ts              lunchUsedMinutes, suggestLunchEnd, lunchExcess, formatLunch
  idleTime.ts           computeDayTimes(items, window) → OS/Percurso/Almoço/Aguardando/Hora parada
  index.ts              re-exporta tudo
```

O resto do app (serviço de turnos, hooks, relatórios) **só** chama `resolveDaySchedule` e
`computeDayTimes`. Mantenha as assinaturas públicas antigas do serviço de turnos como adaptador.

### 2.1 Tipos

```ts
export type OpDate = string & { readonly __brand: 'OpDate' };
export const SCHEDULE_CUTOFF = '2026-12-16' as OpDate;
export type Turn = 'dia' | 'noite';
export type DayCode = 'D' | 'N' | 'F';

export type DaySchedule =
  | { kind: 'work'; entry: string; exit: string; lunchMinutes: number; turn: Turn; label: string }
  | { kind: 'off'; label: string }
  | { kind: 'none' };                       // sem escala

export type ShiftDefinition =
  | { type: 'fourByTwo'; key: string }      // '4x2-12d-g1' … '4x2-sem-g6'
  | { type: 'fixed'; name: string; entry: string; exit: string; sundayOff?: boolean }
  | { type: 'sixByOne'; turn: 'Turno A' | 'Turno B' | 'Turno C' };

export interface Assignment { validFrom: OpDate; shift: ShiftDefinition | null } // null = sem escala
```

- `toOpDate(Date)` usa `getFullYear/getMonth/getDate` (local). `daysBetween` e `addDays` usam
  `Date.UTC` para ficarem imunes a horário de verão.

### 2.2 Escalas como dados

```ts
export const FOUR_BY_TWO = {
  doze: { label: 'Escala 12 dias', pattern: 'NNNNFFNNNNFFDDDDFFDDDDFF',
    groups: [1,2,3,4,5,6].map(g => ({ group: g, phase: (g - 1) * 4 })) },
  semanal: { label: 'Escala semanal', workPattern: 'TTTTFF',
    groups: [ {group:1,workPhase:0,firstTurn:'dia'}, {group:2,workPhase:2,firstTurn:'dia'},
              {group:3,workPhase:4,firstTurn:'dia'}, {group:4,workPhase:0,firstTurn:'noite'},
              {group:5,workPhase:2,firstTurn:'noite'}, {group:6,workPhase:4,firstTurn:'noite'} ] },
} as const satisfies ScheduleDefinition;
```

Chaves: `4x2-12d-g{n}` e `4x2-sem-g{n}` (regex `^4x2-(12d|sem)-g(\d+)$`).
`fourByTwoDayCode(key, date)` retorna `null` antes do corte.

### 2.3 Resolução do dia

```ts
resolveShiftDay(date, shift):
  shift null      → antes do corte: padrão antigo 07:00–17:00 (comportamento legado); depois: none
  fourByTwo       → código D/N/F → work (07–19 / 19–07, almoço 120) | off
  fixed           → domingo = off se sundayOff; senão work (almoço 84)
  sixByOne        → antes do corte: legacy getShiftSchedule (almoço 0); depois: none

resolveDaySchedule(date, assignments) = resolveShiftDay(date, assignmentFor(date, assignments)?.shift ?? null)
```

`assignmentFor` = a entrada mais recente com `validFrom <= date` (empate: a última inserida).
`assignmentsFromCurrentShift(shift)` (fallback sem histórico): vale desde `2000-01-01` e, se for 6x1,
acrescenta `{ validFrom: CUTOFF, shift: null }`.

### 2.4 Almoço e Hora parada

```ts
suggestLunchEnd(start, planned, used) = start + max(0, planned - used)   // null se nada falta
lunchUsedMinutes(items, excludeId)    // soma itens is_almoco, ignorando o que está em edição
lunchExcess(planned, used, new)       // { total, exceeds: total > planned }
computeDayTimes(items, window | null) // window null = folga/sem escala → waiting = 0
  osMinutes, percursoMinutes, lunchMinutes, waitingMinutes,
  idleMinutes = waiting + lunch, totalMinutes = os + percurso + waiting + lunch,
  waitingIntervals (lacunas do turno, considerando almoço como ocupado), lunchIntervals
```

Horários em "minutos operacionais" (07:00 = 0, 06:59 = 1439) para atravessar a meia-noite.

---

## 3. Banco (Supabase)

> Rode cada comando separado. **Não** escreva arquivos em `supabase/migrations/`.

### 3.1 Turnos 4x2 em `shifts`

Adicionar coluna `schedule_key text` e 12 linhas (ajuste `company`):

```sql
ALTER TABLE public.shifts ADD COLUMN IF NOT EXISTS schedule_key text;

INSERT INTO public.shifts (ref_code, name, company, schedule_key) VALUES
 (11,'4x2 12 dias · Grupo 1','usina_vale','4x2-12d-g1'), (12,'4x2 12 dias · Grupo 2','usina_vale','4x2-12d-g2'),
 (13,'4x2 12 dias · Grupo 3','usina_vale','4x2-12d-g3'), (14,'4x2 12 dias · Grupo 4','usina_vale','4x2-12d-g4'),
 (15,'4x2 12 dias · Grupo 5','usina_vale','4x2-12d-g5'), (16,'4x2 12 dias · Grupo 6','usina_vale','4x2-12d-g6'),
 (21,'4x2 Semanal · Grupo 1','usina_vale','4x2-sem-g1'), (22,'4x2 Semanal · Grupo 2','usina_vale','4x2-sem-g2'),
 (23,'4x2 Semanal · Grupo 3','usina_vale','4x2-sem-g3'), (24,'4x2 Semanal · Grupo 4','usina_vale','4x2-sem-g4'),
 (25,'4x2 Semanal · Grupo 5','usina_vale','4x2-sem-g5'), (26,'4x2 Semanal · Grupo 6','usina_vale','4x2-sem-g6');
```

### 3.2 Histórico `shift_assignments`

```sql
CREATE TABLE public.shift_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company text NOT NULL DEFAULT 'usina_vale',
  shift_ref_code integer,                 -- NULL = sem escala
  valid_from date NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shift_assignments_user_day_key UNIQUE (user_id, valid_from)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shift_assignments TO authenticated, service_role;
ALTER TABLE public.shift_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY shift_assignments_select ON public.shift_assignments FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin_or_moderator());
CREATE POLICY shift_assignments_admin_insert ON public.shift_assignments FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY shift_assignments_admin_update ON public.shift_assignments FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY shift_assignments_admin_delete ON public.shift_assignments FOR DELETE TO authenticated USING (public.is_admin());
```

O funcionário **não** insere direto: usa a RPC `choose_my_schedule` (SECURITY DEFINER).

### 3.3 Seed do histórico

```sql
-- Turno atual vale desde sempre
INSERT INTO public.shift_assignments (user_id, company, shift_ref_code, valid_from)
SELECT p.id, coalesce(s.company,'usina_vale'), p.shift_code, DATE '2000-01-01'
  FROM public.profiles p LEFT JOIN public.shifts s ON s.ref_code = p.shift_code
 WHERE p.shift_code IS NOT NULL
ON CONFLICT (user_id, valid_from) DO NOTHING;

-- Quem está na 6x1 fica sem escala no corte
INSERT INTO public.shift_assignments (user_id, company, shift_ref_code, valid_from)
SELECT p.id, s.company, NULL, DATE '2026-12-16'
  FROM public.profiles p JOIN public.shifts s ON s.ref_code = p.shift_code
 WHERE s.name IN ('Turno A','Turno B','Turno C')
ON CONFLICT (user_id, valid_from) DO NOTHING;
```

`profiles.shift_code` continua sendo o **turno atual** (compatibilidade) e é atualizado pelas RPCs.
No dia do corte, um job (ou a própria leitura pelo histórico) deixa A/B/C como "sem escala".

### 3.4 RPCs

- `choose_my_schedule(p_ref_code int) returns date` — SECURITY DEFINER, `search_path = public`.
  Valida `auth.uid()`, exige `schedule_key LIKE '4x2-%'`, recusa (`already_chosen`) se já existir
  registro com `valid_from >= '2026-12-16'` e `shift_ref_code IS NOT NULL`. Grava com
  `valid_from = greatest(hoje em America/Sao_Paulo, corte)`, preservando o turno antigo em
  `2000-01-01` se ainda não houver histórico. Atualiza `profiles.shift_code`.
- `admin_set_user_schedule(p_user_id uuid, p_ref_code int, p_valid_from date)` — só `is_admin()`.
  Upsert em `(user_id, valid_from)`; recalcula `profiles.shift_code` com o vigente hoje.
- `auto_fill_timesheets_for_date(check_date)` (cron): busca o turno vigente pelo histórico
  (`valid_from <= check_date ORDER BY valid_from DESC, created_at DESC LIMIT 1`, fallback
  `profiles.shift_code`) e:
  - `schedule_key LIKE '4x2-%'`: ignora antes do corte; calcula D/N/F com as mesmas fórmulas
    (12 dias: `substr(pattern, ((dias + (g-1)*4) % 24) + 1, 1)`; semanal:
    `substr('TTTTFF', ((dias + ((g-1)%3)*2) % 6) + 1, 1)` e turno por `(dias/7) % 2`).
  - 6x1: bloco mantido, marcado `-- @deprecated`, com `IF check_date >= '2026-12-16' THEN CONTINUE`.
  - Fixos: como antes.

Se o projeto de destino tiver trigger impedindo o usuário de alterar o próprio `shift_code`,
libere só dentro da RPC com `set_config('app.schedule_choice','on', true)` e cheque isso no trigger.

---

## 4. Integração no app

1. **Adaptador** (`shiftService.ts`): delega ao domínio e mantém `calculateDailyTimesAndGaps`,
   `validateTimesAgainstShift`, `resolveShiftScheduleInfo`. O breakdown ganha `lunchMinutes`,
   `lunchIntervals` e `idleMinutes`. Aceita um "ref" de escala com histórico.
2. **Hook `useShiftAssignments`**: busca `shift_assignments` + `shifts` uma vez (cache) e expõe
   `buildScheduleRef(assignments, shiftRows, currentShiftCode)` usado por Nova OS, gráficos,
   apontamento e relatórios. Substitui as buscas de turno repetidas.
3. **Janela obrigatória `ScheduleChoiceDialog`** (no layout principal): aparece para quem está
   logado, sem escala e com data ≥ corte. Não fecha com Esc/clique fora, sem "X". Passo 1: modalidade
   (2 cards). Passo 2: grupo (`RadioGroup`) com `SchedulePreview` dos próximos 12 dias (blocos D/N/F).
   Botão "Confirmar escala" → RPC. Visitantes e turnos fixos nunca veem.
4. **Admin (Usuários)**: seletor com 4x2 (modalidade · grupo) + fixos; bloco "Histórico de turnos"
   (`ShiftHistory`) com data de início de cada troca; salvar = `admin_set_user_schedule` a partir de hoje.
   A/B/C aparecem como "6x1 (até 15/12/2026)", só leitura.
5. **Nova OS – Almoço**: `ServiceOrderData.is_almoco?: boolean` (no JSON do item, sem migração).
   Seletor de 3 opções **OS | Percurso | Almoço**. No Almoço: só Início e Fim + duração. Ao digitar
   o Início, o Fim é **sugerido** (borda tracejada âmbar + "Sugerido — confira"), nada é salvo até
   "Salvar". Excesso → `AlertDialog` "Almoço acima do previsto (2h). Total no dia: 2h30. Salvar
   mesmo assim?". Validação de sobreposição continua.
6. **Dia de OS**: card de almoço (`OsLunchCard`, ícone `UtensilsCrossed`, âmbar), bloco âmbar na
   barra do dia, resumo "Hora parada" com `IdleBreakdown` (Aguardando · Almoço).
7. **Apontamento**: "Usar horário do turno", "+" rápido, "Gerar escala" e auto-preenchimento usam
   `resolveDaySchedule` por data. "Gerar escala" mostra 4x2 + fixos; 6x1 só para meses antes do corte.
8. **Relatórios / PDF / exportações**:
   - Snapshot do admin busca `shift_assignments` e calcula cada dia com o turno da época.
   - Totais: `lunchMinutes`, `idleMinutes`; Total = OS + Percurso + Aguardando + Almoço.
   - Gráficos: fatia/barra "Almoço" `#f59e0b`; card "Hora parada" com subcategorias.
   - PDF: linhas "Hora parada", "   Aguardando Serviço", "   Almoço"; itens de almoço com fundo
     `[255,251,235]` e texto `[180,83,9]`, rótulo "[ALMOÇO]".
   - CSV: coluna "Tipo" (OS / Percurso / Almoço). Copiar/WhatsApp: bloco "Almoço\nHH:MM-HH:MM".
   - Contagem de OS e totais de "Horas em OS" excluem itens `is_almoco`.

---

## 5. Design (manter o tema do site)

- Nada de visual novo: cantos retos (`rounded-none`), classes existentes (`page-shell`, `page-title`,
  `page-summary`, `section-label`, `flat-card`, `card-interactive`, `icon-tile`, `kbd`), só tokens
  (`primary`, `muted`, `card`, `border`, `destructive`, `foreground`), `font-heading` e `tabular-nums`.
- Cores: OS azul (`primary`), Percurso vermelho, Aguardando verde, **Almoço âmbar**
  (`bg-amber-500`, texto `text-amber-600 dark:text-amber-400`, fundo `bg-amber-50/40 dark:bg-amber-950/10`).
  Toda cor nova com variante `dark:`.
- Componentes shadcn/ui existentes (Dialog, AlertDialog, Select, RadioGroup, ToggleGroup, Tooltip,
  Sheet). Ícones `lucide-react`. Animações já existentes, respeitando "reduzir movimento".
- Celular: gaveta com rodapé fixo h-12 + safe-area. Computador: painel lateral, `Ctrl+Enter`.
- Textos em pt-BR, no tom atual. `aria-label` nos blocos da barra, `aria-invalid` em erros.

---

## 6. Testes

Funções puras como specs Playwright sem navegador (`test()` puro importando `src/domain/schedule`):

- Tabela dos 24 primeiros dias de cada grupo (seção 1.1).
- Cobertura: 2 D, 2 N, 2 F por dia em cada modalidade, por 120 dias.
- 4x2 retorna `null` antes do corte.
- **Regressão 6x1**: para A/B/C em várias datas de 2024–2026, `resolveDaySchedule` == `getShiftSchedule` legado.
- 6x1 vira `none` a partir do corte.
- Histórico: troca vale a partir do dia; `shift: null` → `none`; fixos com almoço 84.
- Almoço: `suggestLunchEnd('11:00',120,0)='13:00'`, `('15:00',120,60)='16:00'`, `('11:30',84,0)='12:54'`,
  `('23:30',120,0)='01:30'`, `('12:00',120,120)=null`; excesso; item em edição ignorado.
- Hora parada: OS 07–11 + Almoço 11–13 + OS 14–19 em 07–19 → OS 540, Almoço 120, Aguardando 60
  (13:00–14:00), Hora parada 180, Total 720.

E2E: janela obrigatória aparece e não fecha sem escolha; funcionário não troca de novo; Almoço na
Nova OS sugere o Fim sem salvar, 2º almoço sugere o restante, excesso pede confirmação; barra e
resumo mostram almoço âmbar e Hora parada; relatório de mês antigo inalterado.

---

## 7. Ordem de execução

1. Domínio + testes puros (TDD) → 2. SQL (shifts, tabela, RLS, seed, RPCs, cron) →
3. Adaptador do serviço de turnos → 4. Hook de histórico → 5. Janela obrigatória →
6. Admin → 7. Nova OS Almoço → 8. Dia de OS → 9. Apontamento → 10. Relatórios/PDF/exportações →
11. Rodar todos os specs (novos e antigos) e conferir claro/escuro, 390px e desktop.

Referência de implementação neste projeto: `src/domain/schedule/`, `src/hooks/useShiftAssignments.ts`,
`src/components/schedule/`, `src/components/admin/users/ShiftHistory.tsx`,
`src/components/service-orders/OsLunchCard.tsx`, `IdleBreakdown.tsx`, `e2e-tests/schedule-domain.spec.ts`.
