import React, { useEffect, useMemo, useState } from 'react';
import { v4 as uuid } from 'uuid';
import { ArrowDown, ArrowUp, Loader2, Plus, Repeat, Search, X } from 'lucide-react';
import { Sheet, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import ResponsiveSheetContent from '@/components/responsive/ResponsiveSheetContent';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { fullName, type AdminUser, type AttributeOption } from '@/components/admin/users/userTypes';
import { FOUR_BY_TWO_KEYS, fourByTwoLabel, toOpDate } from '@/domain/schedule';
import { matchesQuery } from '@/lib/textNormalize';
import { shiftLabel, type ShiftRow } from '@/services/shiftService';
import { memberId, withGuestChange, type ScheduleTeam, type TeamMember } from '@/types/scheduleTeam';
import { showError, showSuccess } from '@/utils/toast';

interface TeamEditorSheetProps {
  open: boolean;
  /** `null` = nova equipe. */
  team: ScheduleTeam | null;
  users: AdminUser[];
  professions: AttributeOption[];
  shifts: ShiftRow[];
  onSave: (team: { id?: string; name: string; members: TeamMember[] }) => Promise<void>;
  onClose: () => void;
  /** Abre a troca de escala de quem já está salvo na equipe. */
  onChangeSchedule?: (memberId: string) => void;
  /** Troca de pessoas sem conta já gravada: entra também no rascunho. */
  guestChange?: GuestChangeSync | null;
}

export interface GuestChangeSync {
  validFrom: string;
  picks: Record<string, string>;
}

const ALL = 'all';

const TeamEditorSheet: React.FC<TeamEditorSheetProps> = ({ open, team, users, professions, shifts, onSave, onClose, onChangeSchedule, guestChange }) => {
  const [name, setName] = useState('');
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [query, setQuery] = useState('');
  const [profession, setProfession] = useState(ALL);
  const [guestName, setGuestName] = useState('');
  const [guestKey, setGuestKey] = useState(FOUR_BY_TWO_KEYS[0]);
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(team?.name ?? '');
    setMembers(team?.members ?? []);
    setQuery('');
    setProfession(ALL);
    setGuestName('');
    setGuestKey(FOUR_BY_TWO_KEYS[0]);
    // Só reinicia ao abrir ou trocar de equipe: uma troca de escala gravada não apaga o rascunho
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, team?.id]);

  useEffect(() => {
    if (!guestChange) return;
    setMembers(list => list.map(m => (m.type === 'guest' && guestChange.picks[m.id] ? withGuestChange(m, guestChange.validFrom, guestChange.picks[m.id]) : m)));
  }, [guestChange]);

  const savedIds = useMemo(() => new Set((team?.members ?? []).map(memberId)), [team]);

  const userById = useMemo(() => new Map(users.map(u => [u.id, u])), [users]);
  const professionByCode = useMemo(() => new Map(professions.map(p => [p.ref_code, p.name])), [professions]);
  const shiftByCode = useMemo(() => new Map(shifts.map(s => [String(s.ref_code), shiftLabel(s)])), [shifts]);
  const selected = useMemo(() => new Set(members.map(memberId)), [members]);

  const visible = users.filter(
    u => (profession === ALL || String(u.profession_code) === profession) && matchesQuery([u.first_name, u.last_name, u.badge], query),
  );

  const userInfo = (u: AdminUser) =>
    [
      u.profession_code == null ? 'Sem profissão' : professionByCode.get(u.profession_code) ?? `Código ${u.profession_code}`,
      u.shift_code == null ? 'Sem escala' : shiftByCode.get(String(u.shift_code)) ?? 'Sem escala',
    ].join(' · ');

  const describe = (m: TeamMember) => {
    if (m.type === 'guest') {
      const today = toOpDate(new Date());
      const key = (m.changes ?? []).filter(c => c.validFrom <= today).pop()?.scheduleKey ?? m.scheduleKey;
      return { title: m.name, info: `Sem conta · ${fourByTwoLabel(key)}` };
    }
    const u = userById.get(m.userId);
    return u ? { title: fullName(u), info: userInfo(u) } : { title: 'Usuário removido', info: 'Não está mais no AutoBoard' };
  };

  const remove = (id: string) => setMembers(list => list.filter(m => memberId(m) !== id));
  const toggleUser = (id: string) => (selected.has(id) ? remove(id) : setMembers(list => [...list, { type: 'user', userId: id }]));
  const move = (index: number, delta: number) =>
    setMembers(list => {
      const next = [...list];
      [next[index], next[index + delta]] = [next[index + delta], next[index]];
      return next;
    });
  const addGuest = () => {
    if (!guestName.trim()) return;
    setMembers(list => [...list, { type: 'guest', id: uuid(), name: guestName.trim(), scheduleKey: guestKey }]);
    setGuestName('');
  };

  const dirty = name.trim() !== (team?.name ?? '') || !!guestName.trim() || JSON.stringify(members) !== JSON.stringify(team?.members ?? []);
  const canSave = !!name.trim() && members.length > 0 && dirty && !saving;

  const requestClose = () => {
    if (saving) return;
    if (dirty) setConfirmDiscard(true);
    else onClose();
  };

  const save = async () => {
    if (!canSave) return;
    if (guestName.trim()) {
      showError(`Toque em Adicionar para incluir ${guestName.trim()}, ou apague o nome.`);
      return;
    }
    setSaving(true);
    try {
      await onSave({ id: team?.id, name, members });
      showSuccess(`Equipe ${name.trim()} salva.`);
      onClose();
    } catch (err: any) {
      console.error('Erro ao salvar equipe:', err);
      showError('Não foi possível salvar a equipe. ' + (err?.message ?? ''));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={o => !o && requestClose()}>
        <ResponsiveSheetContent fixedHeight className="w-full sm:max-w-lg" data-testid="team-editor">
          <SheetHeader className="border-b p-4 pr-12 text-left sm:p-6 sm:pr-12">
            <SheetTitle>{team ? 'Editar equipe' : 'Nova equipe'}</SheetTitle>
            <SheetDescription>A equipe aparece para todos os admins e moderadores.</SheetDescription>
          </SheetHeader>

          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-4 sm:p-6">
            <div className="space-y-1.5">
              <Label htmlFor="team-name">Nome da equipe</Label>
              <Input id="team-name" value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Elétrica" maxLength={60} />
            </div>

            <section className="space-y-2">
              <h3 className="section-label">Usuários do AutoBoard</h3>
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Nome ou crachá" aria-label="Buscar usuários" className="pl-9" />
                </div>
                <div className="w-40 shrink-0">
                  <Select value={profession} onValueChange={setProfession}>
                    <SelectTrigger aria-label="Profissão">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>Todas as profissões</SelectItem>
                      {professions.map(p => (
                        <SelectItem key={p.ref_code} value={String(p.ref_code)}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <ul className="max-h-64 divide-y overflow-y-auto border" data-testid="team-user-options">
                {visible.map(u => (
                  <li key={u.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 can-hover:hover:bg-muted">
                      <Checkbox checked={selected.has(u.id)} onCheckedChange={() => toggleUser(u.id)} aria-label={fullName(u)} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {fullName(u)}
                          {u.badge && <span className="font-normal text-muted-foreground"> #{u.badge}</span>}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">{userInfo(u)}</span>
                      </span>
                    </label>
                  </li>
                ))}
                {!visible.length && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nenhum usuário encontrado.</li>}
              </ul>
            </section>

            <section className="space-y-2">
              <h3 className="section-label">Pessoa sem conta</h3>
              <Input
                value={guestName}
                onChange={e => setGuestName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') addGuest();
                }}
                placeholder="Nome da pessoa"
                aria-label="Nome da pessoa sem conta"
                maxLength={60}
              />
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <Select value={guestKey} onValueChange={setGuestKey}>
                    <SelectTrigger aria-label="Grupo">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FOUR_BY_TWO_KEYS.map(k => (
                        <SelectItem key={k} value={k}>
                          {fourByTwoLabel(k)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button type="button" variant="secondary" onClick={addGuest} disabled={!guestName.trim()}>
                  <Plus className="mr-1 h-4 w-4" /> Adicionar
                </Button>
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="section-label">Na equipe ({members.length})</h3>
              {members.length ? (
                <ol className="divide-y border" data-testid="team-members">
                  {members.map((m, i) => {
                    const { title, info } = describe(m);
                    return (
                      <li key={memberId(m)} className="flex items-center gap-1 py-1 pl-3 pr-1">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{title}</p>
                          <p className="truncate text-xs text-muted-foreground">{info}</p>
                        </div>
                        {onChangeSchedule && savedIds.has(memberId(m)) && (m.type === 'guest' || userById.has(m.userId)) && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => onChangeSchedule(memberId(m))}
                            aria-label={`Trocar escala de ${title}`}
                            data-testid="team-member-change-schedule"
                          >
                            <Repeat className="h-4 w-4" />
                          </Button>
                        )}
                        <Button type="button" variant="ghost" size="icon" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Subir ${title}`}>
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                        <Button type="button" variant="ghost" size="icon" onClick={() => move(i, 1)} disabled={i === members.length - 1} aria-label={`Descer ${title}`}>
                          <ArrowDown className="h-4 w-4" />
                        </Button>
                        <Button type="button" variant="ghost" size="icon" onClick={() => remove(memberId(m))} aria-label={`Remover ${title}`}>
                          <X className="h-4 w-4" />
                        </Button>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">Escolha pelo menos 1 pessoa.</p>
              )}
            </section>
          </div>

          <div className="flex gap-2 border-t bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <Button type="button" variant="outline" className="flex-1" onClick={requestClose} disabled={saving}>
              Cancelar
            </Button>
            <Button type="button" className="flex-1" onClick={save} disabled={!canSave}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salvar
            </Button>
          </div>
        </ResponsiveSheetContent>
      </Sheet>

      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Descartar alterações?</AlertDialogTitle>
            <AlertDialogDescription>As mudanças feitas nesta equipe não foram salvas.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction onClick={onClose}>Descartar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default TeamEditorSheet;
