import React, { createContext, useContext } from 'react';
import { CompanyType } from '@/types/company';

interface CompanyContextType {
  company: CompanyType;
  branding: {
    logo: string;
    name: string;
    primaryColor: string;
  };
}

export const DEFAULT_COMPANY: CompanyType = 'usina_vale';

const value: CompanyContextType = {
  company: DEFAULT_COMPANY,
  branding: {
    logo: '/Usina Vale.png',
    name: 'Usina Vale',
    primaryColor: '#006400',
  },
};

const CompanyContext = createContext<CompanyContextType>(value);

/** Só existe a Usina Vale. Prefixos desconhecidos são redirecionados no CompanyLayout (App.tsx). */
export const CompanyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <CompanyContext.Provider value={value}>{children}</CompanyContext.Provider>
);

export const useCompany = () => useContext(CompanyContext);
