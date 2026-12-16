import React, { useState } from 'react';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useSession } from '@/components/SessionContextProvider';
import LoginModal from '@/components/LoginModal';
import MoreMenuContent from '@/components/rail/MoreMenuContent';
import AnimatedHeight from '@/components/motion/AnimatedHeight';

interface MobileMoreDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** "Mais" do celular/tablet: gaveta de baixo com ferramentas, listas e conta. */
const MobileMoreDrawer: React.FC<MobileMoreDrawerProps> = ({ open, onOpenChange }) => {
  const { session, profile } = useSession();
  const [isLoginOpen, setIsLoginOpen] = useState(false);

  return (
    <>
      <Drawer open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
        <DrawerContent
          className="max-h-[85vh] pb-safe rounded-none [&>div:first-child]:rounded-none"
          data-testid="mobile-more-drawer"
        >
          <DrawerHeader className="text-left pb-2">
            <DrawerTitle>Mais opções</DrawerTitle>
            <DrawerDescription>{session ? `Conectado como ${profile?.first_name || 'Usuário'}` : 'Você está navegando como visitante'}</DrawerDescription>
          </DrawerHeader>
          <div className="overflow-y-auto overflow-x-hidden overscroll-contain pb-4">
            <AnimatedHeight>
              <MoreMenuContent showLists onClose={() => onOpenChange(false)} onLogin={() => setIsLoginOpen(true)} />
            </AnimatedHeight>
          </div>
        </DrawerContent>
      </Drawer>
      <LoginModal isOpen={isLoginOpen} onOpenChange={setIsLoginOpen} />
    </>
  );
};

export default MobileMoreDrawer;
