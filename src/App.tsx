import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation, useParams } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import SearchParts from "./pages/SearchParts";
import PartsList from "./pages/PartsList";
import ServiceOrderList from "./pages/ServiceOrderList";
import Login from "./pages/Login";
import SignupPage from "./pages/SignupPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import UserSettingsPage from "./pages/UserSettingsPage";
import TimeTrackingPage from "./pages/TimeTrackingPage";
import AnnualSchedulePage from "./pages/AnnualSchedulePage";
import CustomListPage from "./pages/CustomListPage";
import MyCustomListsPage from "./pages/MyCustomListsPage";
import CustomMenuOverview from "./pages/CustomMenuOverview";
import CookiePolicyPage from "./pages/CookiePolicyPage";
import EmailConfirmationPage from "./pages/EmailConfirmationPage";
import { SessionContextProvider } from "./components/SessionContextProvider";
import AppHeader from "./components/AppHeader";
import CookieConsentBanner from "./components/CookieConsentBanner";
import { useOfflineSync } from "./hooks/useOfflineSync";
import WelcomeModal from "./components/WelcomeModal";
import ScheduleChoiceDialog from "./components/schedule/ScheduleChoiceDialog";
import { CompanyProvider, DEFAULT_COMPANY } from "./context/CompanyContext";
import { MobileNavProvider, useMobileNav } from "./context/MobileNavContext";
import { useIsCompact } from "./hooks/use-compact";
import { useAndroidBackButton } from "./hooks/useAndroidBackButton";
import { usePartsCatalogSync } from "./hooks/usePartsCatalogSync";
import BottomNav from "./components/mobile/BottomNav";
import MobileMoreDrawer from "./components/mobile/MobileMoreDrawer";
import MobileSearchOverlay from "./components/mobile/MobileSearchOverlay";
import PullToRefresh from "./components/mobile/PullToRefresh";
import PageTransition from "./components/motion/PageTransition";

const queryClient = new QueryClient();

// Páginas só de administração: baixadas apenas quando abertas
const DatabaseManagerPage = lazy(() => import("./pages/DatabaseManagerPage"));
const AdminReportPage = lazy(() => import("./pages/AdminReportPage"));

/** Esqueleto genérico de página (título, resumo e linhas). */
const PageLoader = () => (
  <div className="page-shell space-y-4 animate-content-in" aria-label="Carregando página" data-testid="page-loader">
    <div className="space-y-2">
      <Skeleton className="h-7 w-64 rounded-none" />
      <Skeleton className="h-4 w-80 rounded-none" />
    </div>
    <div className="flat-card divide-y">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 p-3">
          <Skeleton className="h-10 w-10 rounded-none" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-4 w-1/3 rounded-none" />
            <Skeleton className="h-3 w-2/3 rounded-none" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

const CompanyLayout = () => {
  const isCompact = useIsCompact();
  const { isMoreOpen, setMoreOpen, setSearchOpen, setRailPanel } = useMobileNav();
  const { pathname, search, hash } = useLocation();
  const { company } = useParams<{ company: string }>();
  useAndroidBackButton();
  usePartsCatalogSync(DEFAULT_COMPANY);

  // Fecha o "Mais", a busca e o painel da barra lateral ao navegar
  useEffect(() => {
    setMoreOpen(false);
    setSearchOpen(false);
    setRailPanel(null);
  }, [pathname, setMoreOpen, setSearchOpen, setRailPanel]);

  // Ao passar para o celular, o painel da barra lateral some; ao passar para o computador, o "Mais" do celular fecha
  useEffect(() => {
    if (isCompact) setRailPanel(null);
    else setMoreOpen(false);
  }, [isCompact, setRailPanel, setMoreOpen]);

  // Só existe a Usina Vale: qualquer outro prefixo (ex.: /citrosuco/...) é redirecionado
  if (company !== DEFAULT_COMPANY) {
    const rest = pathname.replace(/^\/[^/]+/, "");
    return <Navigate to={`/${DEFAULT_COMPANY}${rest}${search}${hash}`} replace />;
  }

  return (
    <>
      <AppHeader />
      <div className={isCompact ? "pb-bottom-nav" : "flex"}>
        {!isCompact && <BottomNav layout="rail" />}
        <div className="min-w-0 flex-1">
          <PullToRefresh enabled={isCompact}>
            <PageTransition>
              <Suspense fallback={<PageLoader />}>
                <Outlet />
              </Suspense>
            </PageTransition>
          </PullToRefresh>
        </div>
      </div>
      <WelcomeModal />
      <ScheduleChoiceDialog />
      <CookieConsentBanner />
      {isCompact && (
        <>
          <MobileMoreDrawer open={isMoreOpen} onOpenChange={setMoreOpen} />
          <BottomNav />
          <MobileSearchOverlay />
        </>
      )}
    </>
  );
};

const AppWrapper = () => {
  return (
    <BrowserRouter>
      <SessionContextProvider>
        <CompanyProvider>
          <MobileNavProvider>
            <AppContent />
          </MobileNavProvider>
        </CompanyProvider>
      </SessionContextProvider>
    </BrowserRouter>
  );
};

const AppContent = () => {
  useOfflineSync();
  
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/usina_vale" replace />} />
      
      {/* Routes that DON'T need company prefix (auth related mostly) */}
      <Route path="/login" element={<PageTransition><Login /></PageTransition>} />
      <Route path="/signup/:uuid" element={<PageTransition><SignupPage /></PageTransition>} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/forgot-password" element={<PageTransition><ForgotPasswordPage /></PageTransition>} />
      <Route path="/cookie-policy" element={<CookiePolicyPage />} />
      <Route path="/emailconfirmed" element={<EmailConfirmationPage />} />

      {/* Routes WITH company prefix */}
      <Route path="/:company" element={<CompanyLayout />}>
        <Route index element={<Index />} />
        <Route path="search-parts" element={<SearchParts />} />
        <Route path="parts-list" element={<PartsList />} />
        <Route path="service-orders" element={<ServiceOrderList />} />
        <Route path="admin" element={<DatabaseManagerPage />} />
        <Route path="settings" element={<UserSettingsPage />} />
        <Route path="time-tracking" element={<TimeTrackingPage />} />
        <Route path="escala" element={<AnnualSchedulePage />} />
        <Route path="admin-report" element={<AdminReportPage />} />
        <Route path="custom-list/:listId" element={<CustomListPage />} />

        <Route path="my-custom-lists" element={<MyCustomListsPage />} />
        <Route path="custom-menu-view" element={<CustomMenuOverview />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AppWrapper />
      <Sonner position="top-center" closeButton />
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;