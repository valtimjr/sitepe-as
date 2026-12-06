import React, { useState } from 'react';
import { Check, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { Part } from '@/services/partListService';
import { usePartSearch } from './usePartSearch';
import FavoriteSuggestionsList from '@/components/search/FavoriteSuggestionsList';
import type { PickedPart } from './mergeParts';

interface ServiceOrderPartPickerProps {
  onConfirm: (part: PickedPart) => void;
  onCancel: () => void;
}

/** Busca de peça inline (desktop) com favoritos, sugestões da profissão e resultados. */
const ServiceOrderPartPicker: React.FC<ServiceOrderPartPickerProps> = ({ onConfirm }) => {
  const { query, setQuery, results, suggestions, listsLoading, isFavorite, toggleFavorite } = usePartSearch();
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [selectedPart, setSelectedPart] = useState<Part | null>(null);
  const [quantity, setQuantity] = useState<number | ''>(1);
  const [quantityError, setQuantityError] = useState(false);
  const [manualDescription, setManualDescription] = useState('');
  const [manualCode, setManualCode] = useState('');

  const handleSelectPart = (part: Part) => {
    setSelectedPart(part);
    setQuery(part.descricao);
    setManualDescription(part.descricao);
    setManualCode(part.codigo);
    setIsSearchFocused(false);
  };

  const handleSearchChange = (value: string) => {
    if (selectedPart) {
      setSelectedPart(null);
      setManualCode('');
      setManualDescription(value);
    }
    setQuery(value);
  };

  const handleConfirm = () => {
    if (!manualDescription) return;
    const qtyNum = quantity === '' ? 0 : Number(quantity);
    if (quantity === '' || isNaN(qtyNum) || qtyNum <= 0) {
      setQuantityError(true);
      return;
    }
    onConfirm({ codigo_peca: manualCode, descricao: manualDescription, quantidade: qtyNum });
  };

  const renderResults = () => {
    if (results.length === 0 && query.trim()) {
      return <div className="px-3 py-2 text-sm text-muted-foreground">Nenhuma peça encontrada.</div>;
    }
    return (
      <FavoriteSuggestionsList
        items={query.trim() ? results : suggestions}
        isLoading={!query.trim() && listsLoading}
        onSelect={handleSelectPart}
        isFavorite={isFavorite}
        onToggleFavorite={toggleFavorite}
      />
    );
  };

  return (
    <div className="grid gap-3 relative">
      <div className="relative z-50">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Buscar peça..."
          value={query}
          onChange={(e) => handleSearchChange(e.target.value)}
          onFocus={() => setIsSearchFocused(true)}
          onBlur={() => setTimeout(() => setIsSearchFocused(false), 150)}
          className="pl-9"
          autoFocus
          autoComplete="off"
        />
        {isSearchFocused && !selectedPart && (
          <div className="absolute z-[60] w-full mt-1 bg-popover border shadow-2xl max-h-60 overflow-y-auto">
            {renderResults()}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_2fr_auto_auto] gap-3 relative z-40 items-start">
        <Input
          placeholder="Código"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value)}
          className="font-mono text-sm"
        />
        <Input
          placeholder="Descrição"
          value={manualDescription}
          onChange={(e) => setManualDescription(e.target.value)}
          className="text-sm"
        />
        <div className="flex flex-col gap-1 w-full md:w-20">
          <Input
            type="number"
            value={quantity}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '') setQuantity('');
              else {
                const parsed = parseInt(val, 10);
                setQuantity(isNaN(parsed) ? '' : parsed);
              }
              setQuantityError(false);
            }}
            className={cn('w-full text-center', quantityError && 'border-destructive focus-visible:ring-destructive')}
          />
          {quantityError && (
            <p className="text-[10px] text-destructive text-center mt-1">O valor tem que ser maior que "0"</p>
          )}
        </div>
        <Button onClick={handleConfirm} disabled={!manualDescription}>
          <Check className="h-4 w-4 mr-2" /> Salvar
        </Button>
      </div>
    </div>
  );
};

export default ServiceOrderPartPicker;
