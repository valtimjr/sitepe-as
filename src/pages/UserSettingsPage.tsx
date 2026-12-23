"use client";

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Save, Loader2, Settings, Lock, User as UserIcon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { normalizeBadge } from '@/lib/badge';
import { MadeWithDyad } from '@/components/made-with-dyad';
import { supabase } from '@/integrations/supabase/client';
import { showSuccess, showError } from '@/utils/toast';
import { useSession } from '@/components/SessionContextProvider';
import ChangePasswordForm from '@/components/ChangePasswordForm';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useCompany } from '@/context/CompanyContext';
import { Checkbox } from '@/components/ui/checkbox';
import { SCHEDULE_CUTOFF, toOpDate } from '@/domain/schedule';
import { shiftLabel } from '@/services/shiftService';
import { fetchShifts } from '@/hooks/useShiftAssignments';
import { parseCustomKey } from '@/domain/schedule';

type AttributeItem = { name: string; ref_code: number | null };

const BADGE_TAKEN_MESSAGE = 'Este crachá já está cadastrado. Fale com o administrador.';

const UserSettingsPage: React.FC = () => {
  const { user, isLoading: isSessionLoading, profile: sessionProfile, refreshProfile } = useSession();
  const { company, branding } = useCompany();
  
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [badge, setBadge] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [suggestParts, setSuggestParts] = useState(true);
  
  const [professionCode, setProfessionCode] = useState('');
  const [shiftCode, setShiftCode] = useState('');
  // A partir de 16/12/2026 a escala é escolhida uma única vez; depois, só o admin troca
  const shiftLocked = toOpDate(new Date()) >= SCHEDULE_CUTOFF && sessionProfile?.role !== 'admin';
  
  const [availableProfessions, setAvailableProfessions] = useState<AttributeItem[]>([]);
  const [availableShifts, setAvailableShifts] = useState<AttributeItem[]>([]);

  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [badgeError, setBadgeError] = useState('');
  const badgeLocked = !!sessionProfile?.badge?.trim();

  useEffect(() => {
    document.title = `Configurações do Usuário - AutoBoard (${branding.name})`;
  }, [branding.name]);

  useEffect(() => {
    if (!isSessionLoading && sessionProfile) {
      setFirstName(sessionProfile.first_name || '');
      setLastName(sessionProfile.last_name || '');
      setBadge(sessionProfile.badge || '');
      setAvatarUrl(sessionProfile.avatar_url || '');
      setSuggestParts(sessionProfile.suggest_parts !== false);
      setProfessionCode(sessionProfile.profession_code ? sessionProfile.profession_code.toString() : '');
      setShiftCode(sessionProfile.shift_code ? sessionProfile.shift_code.toString() : '');
    }
  }, [sessionProfile, isSessionLoading]);

  useEffect(() => {
    const fetchAttributes = async () => {
      try {
        const [profRes, shiftRes] = await Promise.all([
          supabase.from('professions').select('name, ref_code').eq('company', company).order('name'),
          fetchShifts(company)
        ]);
        
        if (profRes.data && profRes.data.length > 0) setAvailableProfessions(profRes.data);
        // Escalas personalizadas são dadas pelo Painel; aqui só aparece a atual
        const own = shiftRes.filter(s => s.ref_code != null && (!parseCustomKey(s.schedule_key) || String(s.ref_code) === String(sessionProfile?.shift_code ?? '')));
        if (own.length > 0) setAvailableShifts(own.map(s => ({ name: shiftLabel(s), ref_code: Number(s.ref_code) })));
      } catch (e) {
        console.error('Error fetching attributes:', e);
      }
    };
    if (user) fetchAttributes();
  }, [company, user, sessionProfile?.shift_code]);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showError('Usuário não autenticado.');
      return;
    }

    const sendBadge = !badgeLocked && normalizeBadge(badge) !== '';

    setIsSavingProfile(true);
    try {
      if (sendBadge) {
        const { data: available, error: rpcError } = await supabase.rpc('is_badge_available', { p_badge: badge });
        if (rpcError) throw rpcError;
        if (!available) {
          setBadgeError(BADGE_TAKEN_MESSAGE);
          return;
        }
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          first_name: firstName,
          last_name: lastName,
          ...(sendBadge ? { badge: badge.trim() } : {}),
          avatar_url: avatarUrl,
          suggest_parts: suggestParts,
          profession_code: professionCode ? parseInt(professionCode) : null,
          ...(shiftLocked ? {} : { shift_code: shiftCode ? parseInt(shiftCode) : null }),
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id);

      if (error) {
        throw error;
      }

      await refreshProfile();
      showSuccess('Perfil atualizado com sucesso!');
    } catch (error: any) {
      if (error?.message?.includes('badge_taken')) {
        setBadgeError(BADGE_TAKEN_MESSAGE);
        return;
      }
      showError(`Erro ao atualizar perfil: ${error.message}`);
    } finally {
      setIsSavingProfile(false);
    }
  };

  if (isSessionLoading) {
    return (
      <div className="page-shell max-w-2xl space-y-4" aria-label="Carregando configurações" data-testid="settings-skeleton">
        <Skeleton className="h-12 w-64 rounded-none" />
        <Skeleton className="h-10 w-full rounded-none" />
        <Skeleton className="h-96 w-full rounded-none" />
      </div>
    );
  }

  if (!user) return null;

  const getInitials = (fName: string | null, lName: string | null) => {
    const first = fName ? fName.charAt(0) : '';
    const last = lName ? lName.charAt(0) : '';
    return (first + last).toUpperCase() || <UserIcon className="h-6 w-6" />;
  };

  return (
    <div className="page-shell max-w-2xl">
      <div className="flex items-center gap-3 mb-6">
        <span className="icon-tile h-12 w-12">
          <Settings className="h-6 w-6" />
        </span>
        <div>
          <h1 className="page-title">Configurações</h1>
          <p className="page-summary">{[firstName, lastName].filter(Boolean).join(' ') || 'Usuário'} · {branding.name}</p>
        </div>
      </div>

      <Tabs defaultValue="profile" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="profile">Meu Perfil</TabsTrigger>
          <TabsTrigger value="password">Alterar Senha</TabsTrigger>
        </TabsList>
        <TabsContent value="profile">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Editar Perfil</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleProfileSubmit} className="space-y-4">
                <div className="flex flex-col items-center gap-4 mb-4">
                  <Avatar className="h-24 w-24 rounded-full">
                    <AvatarImage src={avatarUrl || undefined} alt="Avatar do Usuário" />
                    <AvatarFallback>{getInitials(firstName, lastName)}</AvatarFallback>
                  </Avatar>
                  <div className="w-full">
                    <Label htmlFor="avatar-url">URL do Avatar (Opcional)</Label>
                    <Input
                      id="avatar-url"
                      type="url"
                      value={avatarUrl}
                      onChange={(e) => setAvatarUrl(e.target.value)}
                      placeholder="https://exemplo.com/avatar.jpg"
                      disabled={isSavingProfile}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="first-name">Nome</Label>
                    <Input
                      id="first-name"
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                      disabled={isSavingProfile}
                    />
                  </div>
                  <div>
                    <Label htmlFor="last-name">Sobrenome</Label>
                    <Input
                      id="last-name"
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      required
                      disabled={isSavingProfile}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="profession">Profissão</Label>
                    <Select 
                      key={`prof-${professionCode}`} 
                      value={professionCode || undefined} 
                      onValueChange={setProfessionCode} 
                      disabled={isSavingProfile}
                    >
                      <SelectTrigger id="profession">
                        <SelectValue placeholder="Selecione sua profissão" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableProfessions.map(p => (
                          <SelectItem key={p.ref_code} value={p.ref_code!.toString()}>{p.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="shift">Turno</Label>
                    <Select 
                      key={`shift-${shiftCode}`}
                      value={shiftCode || undefined} 
                      onValueChange={setShiftCode} 
                      disabled={isSavingProfile || shiftLocked}
                    >
                      <SelectTrigger id="shift">
                        <SelectValue placeholder="Selecione seu turno" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableShifts.map(s => (
                          <SelectItem key={s.ref_code} value={s.ref_code!.toString()}>{s.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {shiftLocked && <p className="text-xs text-muted-foreground">Para trocar a escala, fale com o administrador.</p>}
                  </div>
                </div>
                <div>
                  <Label htmlFor="badge">Crachá{badgeLocked ? '' : ' (Opcional)'}</Label>
                  {badgeLocked ? (
                    <>
                      <div className="relative">
                        <Input
                          id="badge"
                          type="text"
                          value={badge}
                          readOnly
                          aria-describedby="badge-hint"
                          className="pr-9 bg-muted/50 cursor-not-allowed"
                        />
                        <Lock className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                      </div>
                      <p id="badge-hint" className="text-xs text-muted-foreground mt-1">Para alterar, fale com o administrador.</p>
                    </>
                  ) : (
                    <>
                      <Input
                        id="badge"
                        type="text"
                        inputMode="numeric"
                        value={badge}
                        onChange={(e) => {
                          setBadge(e.target.value);
                          if (badgeError) setBadgeError('');
                        }}
                        disabled={isSavingProfile}
                        aria-invalid={!!badgeError}
                        aria-describedby="badge-hint"
                        className={badgeError ? 'border-destructive focus-visible:ring-destructive' : ''}
                      />
                      {badgeError ? (
                        <p id="badge-hint" className="text-sm text-destructive mt-1">{badgeError}</p>
                      ) : (
                        <p id="badge-hint" className="text-xs text-muted-foreground mt-1">
                          Usado para entrar no app. Só números. Depois de salvo, só o administrador poderá alterar.
                        </p>
                      )}
                    </>
                  )}
                </div>
                
                <div className="flex items-start space-x-2.5 p-3.5 bg-muted/40 rounded-lg border">
                  <Checkbox
                    id="suggest-parts"
                    checked={suggestParts}
                    onCheckedChange={(checked) => setSuggestParts(checked === true)}
                    disabled={isSavingProfile}
                  />
                  <div className="grid gap-1.5 leading-none">
                    <Label
                      htmlFor="suggest-parts"
                      className="text-sm font-bold leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                    >
                      Habilitar Sugestões de Peças
                    </Label>
                    <p className="text-xs text-muted-foreground leading-normal">
                      Mostra sugestões automáticas das peças mais utilizadas pela sua profissão ao focar ou realizar pesquisas nos campos de busca.
                    </p>
                  </div>
                </div>
                
                <Button type="submit" className="w-full" disabled={isSavingProfile}>
                  {isSavingProfile ? (
                    <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Salvando...</>
                  ) : (
                    <><Save className="mr-2 h-4 w-4" /> Salvar Alterações</>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="password">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Alterar Senha</CardTitle>
            </CardHeader>
            <CardContent>
              <ChangePasswordForm onPasswordChanged={() => {}} />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <MadeWithDyad />
    </div>
  );
};

export default UserSettingsPage;