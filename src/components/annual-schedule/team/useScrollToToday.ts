import { useLayoutEffect, useRef } from 'react';

/** Rola só o contêiner, na horizontal, até a coluna de hoje (ou volta ao início nos outros meses). */
export const useScrollToToday = (monthKey: string, stickyWidth = 0) => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const today = box.querySelector('[aria-current="date"]');
    box.scrollLeft = today ? box.scrollLeft + today.getBoundingClientRect().left - box.getBoundingClientRect().left - stickyWidth - 8 : 0;
  }, [monthKey, stickyWidth]);
  return ref;
};
