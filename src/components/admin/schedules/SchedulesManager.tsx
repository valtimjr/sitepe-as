import React, { useState } from 'react';
import { CalendarDays, Clock } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useScheduleTemplates } from '@/hooks/useScheduleTemplates';
import { useShiftTypes } from '@/hooks/useShiftTypes';
import type { ScheduleTemplate } from '@/services/scheduleTemplateService';
import ShiftTypeList from './shift-types/ShiftTypeList';
import TemplateList from './templates/TemplateList';
import TemplateEditor from './templates/TemplateEditor';

/** Painel → Escalas: escalas personalizadas e a biblioteca de horários. */
const SchedulesManager: React.FC = () => {
  const { shiftTypes, error: typesError, reload: reloadTypes, put } = useShiftTypes();
  const { templates, people, error: tplError, reload: reloadTemplates } = useScheduleTemplates();
  const [tab, setTab] = useState('templates');
  // Cópia fixa ao abrir: recarregar a lista não reinicia o editor
  const [editing, setEditing] = useState<ScheduleTemplate | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  const openEditor = (t: ScheduleTemplate | null) => {
    setEditing(t);
    setEditorOpen(true);
  };

  return (
    <div className="space-y-4">
      {(typesError || tplError) && <p className="text-sm text-destructive">Não foi possível carregar as escalas. Recarregue a página.</p>}
      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <TabsList className="grid h-11 w-full grid-cols-2">
          <TabsTrigger value="templates" className="flex h-9 items-center gap-2" data-testid="tab-templates">
            <CalendarDays className="h-4 w-4" /> Escalas
          </TabsTrigger>
          <TabsTrigger value="types" className="flex h-9 items-center gap-2" data-testid="tab-shift-types">
            <Clock className="h-4 w-4" /> Horários
          </TabsTrigger>
        </TabsList>
        <TabsContent value="templates">
          <TemplateList templates={templates} people={people} onNew={() => openEditor(null)} onEdit={openEditor} onChanged={reloadTemplates} />
        </TabsContent>
        <TabsContent value="types">
          <ShiftTypeList
            shiftTypes={shiftTypes}
            templates={templates ?? []}
            onChanged={reloadTypes}
            onSaved={t => {
              put(t);
              reloadTemplates();
            }}
          />
        </TabsContent>
      </Tabs>

      <TemplateEditor open={editorOpen} onOpenChange={setEditorOpen} template={editing} shiftTypes={shiftTypes ?? []} onSaved={reloadTemplates} />
    </div>
  );
};

export default SchedulesManager;
