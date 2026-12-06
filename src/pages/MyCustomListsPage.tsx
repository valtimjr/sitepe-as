import React, { useState, useEffect, useCallback } from 'react';
import { useAppRefresh } from '@/hooks/useAppRefresh';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { List as ListIcon, FileText } from 'lucide-react';
import { MadeWithDyad } from '@/components/made-with-dyad';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/components/SessionContextProvider';
import { showSuccess, showError } from '@/utils/toast';
import { CustomList } from '@/types/supabase';
import { getCustomLists } from '@/services/customListService';
import { useCompany } from '@/context/CompanyContext';

const MyCustomListsPage: React.FC = () => {
  const { user, isLoading: isSessionLoading } = useSession();
  const { company, branding } = useCompany();
  const [lists, setLists] = useState<CustomList[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    document.title = `Minhas Listas Personalizadas - AutoBoard (${branding.name})`;
  }, [branding.name]);

  const loadLists = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const fetchedLists = await getCustomLists(user.id, company);
      setLists(fetchedLists);
    } catch (error) {
      showError('Erro ao carregar suas listas personalizadas.');
    } finally {
      setIsLoading(false);
    }
  }, [user, company]);

  useEffect(() => {
    if (!isSessionLoading) {
      loadLists();
    }
  }, [isSessionLoading, loadLists]);

  useAppRefresh(loadLists);

  if (isSessionLoading || isLoading) {
    return (
      <div className="page-shell max-w-4xl space-y-3" aria-label="Carregando listas" data-testid="my-lists-skeleton">
        <Skeleton className="h-12 w-72 rounded-none" />
        {[0, 1, 2, 3].map(i => (
          <Skeleton key={i} className="h-14 w-full rounded-none" />
        ))}
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center p-4 bg-background text-foreground">
        <p className="text-center text-muted-foreground py-8">Faça login para ver suas listas personalizadas.</p>
        <Link to="/login">
          <Button>Ir para Login</Button>
        </Link>
        <MadeWithDyad />
      </div>
    );
  }

  return (
    <div className="page-shell max-w-4xl animate-content-in">
      <div className="flex items-center gap-3 mb-6">
        <span className="icon-tile h-12 w-12">
          <ListIcon className="h-6 w-6" />
        </span>
        <div>
          <h1 className="page-title">Minhas Listas Personalizadas</h1>
          <p className="page-summary">{lists.length} {lists.length === 1 ? 'lista' : 'listas'} · {branding.name}</p>
        </div>
      </div>

      <Card className="w-full mb-8 rounded-none shadow-sm">
        <CardHeader>
          <CardTitle className="section-label">Listas criadas por você</CardTitle>
        </CardHeader>
        <CardContent>
          {lists.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">
              Você ainda não criou nenhuma lista personalizada nesta empresa.
              {/* Se o usuário for admin, sugere ir para o gerenciador */}
              {user && user.id && (
                <span className="block mt-4">
                  {/* Assumindo que o admin tem acesso ao menu-manager */}
                  Se você for um administrador, gerencie e crie listas em <Link to={`/${company}/menu-manager`} className="text-primary hover:underline">Gerenciar Menus & Listas</Link>.
                </span>
              )}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Título da Lista</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lists.map((list) => (
                    <TableRow key={list.id}>
                      <TableCell className="font-medium">{list.title}</TableCell>
                      <TableCell className="text-right">
                        <Link to={`/${company}/custom-list/${list.id}`}>
                          <Button variant="outline" size="sm" className="flex items-center gap-2">
                            <FileText className="h-4 w-4" /> Visualizar Itens
                          </Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
      <MadeWithDyad />
    </div>
  );
};

export default MyCustomListsPage;