import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSession } from '@/components/SessionContextProvider';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import IndividualSchedule from '@/components/annual-schedule/IndividualSchedule';
import TeamSchedule from '@/components/annual-schedule/team/TeamSchedule';

const AnnualSchedulePage: React.FC = () => {
  const { user, profile } = useSession();
  const [params, setParams] = useSearchParams();
  const canSeeTeams = !!user && (profile?.role === 'admin' || profile?.role === 'moderator');
  const teamMode = canSeeTeams && params.get('modo') === 'equipe';

  return (
    <div className="page-shell max-w-7xl animate-content-in space-y-4" data-testid="annual-schedule-page">
      {canSeeTeams && (
        <ToggleGroup
          type="single"
          variant="outline"
          value={teamMode ? 'equipe' : 'individual'}
          onValueChange={v => v && setParams(v === 'equipe' ? { modo: 'equipe' } : {}, { replace: true })}
          className="justify-start"
          aria-label="Modo da escala"
          data-testid="escala-mode"
        >
          <ToggleGroupItem value="individual" className="rounded-none">Individual</ToggleGroupItem>
          <ToggleGroupItem value="equipe" className="rounded-none">Equipe</ToggleGroupItem>
        </ToggleGroup>
      )}
      {teamMode ? <TeamSchedule /> : <IndividualSchedule />}
    </div>
  );
};

export default AnnualSchedulePage;
