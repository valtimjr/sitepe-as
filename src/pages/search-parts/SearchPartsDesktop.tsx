import React, { useState, useEffect } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Part, searchParts as searchPartsService } from '@/services/partListService';
import { MadeWithDyad } from '@/components/made-with-dyad';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Search, Tag } from 'lucide-react';
import { ResponsivePopover, ResponsivePopoverContent, ResponsivePopoverTrigger } from '@/components/responsive/ResponsivePopover';
import AddPartPopover from '@/components/AddPartPopover';
import { useAppRefresh } from '@/hooks/useAppRefresh';
import { ScrollArea } from '@/components/ui/scroll-area';
import RelatedPartDisplay from '@/components/RelatedPartDisplay';
import { useCompany } from '@/context/CompanyContext';
import { parseTags } from '@/lib/partTags';

const SearchPartsDesktop = () => {
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';

  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [displayedParts, setDisplayedParts] = useState<Part[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { company, branding } = useCompany();

  useEffect(() => {
    // Sincroniza a query do URL com o estado se ela mudar
    const q = searchParams.get('q');
    if (q !== null) {
      setSearchQuery(q);
    }
  }, [searchParams]);

  useEffect(() => {
    const performSearch = async () => {
      setIsLoading(true);
      const results = await searchPartsService(searchQuery, company);
      setDisplayedParts(results);
      setIsLoading(false);
    };
    const handler = setTimeout(() => {
      performSearch();
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery, company]);

  useAppRefresh(async () => {
    const results = await searchPartsService(searchQuery, company);
    setDisplayedParts(results);
  });

  return (
    <div className="page-shell">
      <div className="flex items-center gap-3 mb-6">
        <span className="icon-tile h-12 w-12">
          <Search className="h-6 w-6" />
        </span>
        <div>
          <h1 className="page-title">Pesquisar Peças</h1>
          <p className="page-summary">
            {isLoading ? 'Buscando…' : `${displayedParts.length} ${displayedParts.length === 1 ? 'peça' : 'peças'}`} · {branding.name}
          </p>
        </div>
      </div>

      <div className="flat-card p-4 mb-8">
          <div className="space-y-4">
            <div>
              <Label htmlFor="part-search" className="section-label">Código, descrição ou tags</Label>
              <Input
                id="part-search"
                type="text"
                placeholder="Buscar peça por código, descrição ou tags..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-none mt-1"
              />
            </div>

            {isLoading ? (
              <div className="space-y-2" aria-label="Carregando peças" data-testid="search-parts-skeleton">
                {[0, 1, 2, 3, 4, 5].map(i => (
                  <Skeleton key={i} className="h-10 w-full rounded-none" />
                ))}
              </div>
            ) : displayedParts.length === 0 && searchQuery.length > 0 ? (
              <p className="text-center text-muted-foreground py-4">Nenhuma peça encontrada para "{searchQuery}".</p>
            ) : displayedParts.length === 0 && searchQuery.length === 0 ? (
              <p className="text-center text-muted-foreground py-4">Nenhuma peça disponível.</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[50px]"></TableHead>
                      <TableHead>Código</TableHead>
                      <TableHead>Nome</TableHead>
                      <TableHead>Descrição</TableHead>
                      <TableHead>Tags</TableHead>
                      <TableHead>Relacionados</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {displayedParts.map((part) => {
                      const tags = parseTags(part.tags);
                      return (
                        <TableRow key={part.id}>
                          <TableCell className="w-[50px] text-center">
                            <AddPartPopover part={part} company={company} align="start" idPrefix="page" />
                          </TableCell>
                          <TableCell className="font-medium">{part.codigo}</TableCell>
                          <TableCell>{part.name || 'N/A'}</TableCell>
                          <TableCell>{part.descricao}</TableCell>
                          <TableCell>
                            {tags.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {tags.map(tag => (
                                  <Badge key={tag} variant="secondary" className="font-normal">
                                    {tag}
                                  </Badge>
                                ))}
                              </div>
                            ) : (
                              'N/A'
                            )}
                          </TableCell>
                          <TableCell>
                            {part.itens_relacionados && part.itens_relacionados.length > 0 ? (
                              <ResponsivePopover>
                                <ResponsivePopoverTrigger>
                                  <Button variant="ghost" size="sm" className="text-blue-600 dark:text-blue-400 flex items-center gap-1 h-auto py-0 px-1">
                                    <Tag className="h-3 w-3" /> {part.itens_relacionados.length}
                                  </Button>
                                </ResponsivePopoverTrigger>
                                <ResponsivePopoverContent title="Itens Relacionados" popoverClassName="w-auto max-w-xs p-2">
                                  <p className="font-bold mb-1 text-sm hidden lg:block">Itens Relacionados:</p>
                                  <ScrollArea className="max-h-96">
                                    <ul className="list-disc list-inside text-xs text-muted-foreground space-y-1">
                                      {part.itens_relacionados.map(rel => (
                                        <li key={rel.codigo} className="list-none ml-0">
                                          <RelatedPartDisplay item={rel} />
                                        </li>
                                      ))}
                                    </ul>
                                  </ScrollArea>
                                </ResponsivePopoverContent>
                              </ResponsivePopover>
                            ) : (
                              'N/A'
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
      </div>
      <MadeWithDyad />
    </div>
  );
};

export default SearchPartsDesktop;
