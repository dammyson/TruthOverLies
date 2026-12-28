import React, {createContext, useCallback, useContext, useRef} from 'react';

/** Bottom tab positions, in the order they appear in the tab bar. */
export const TAB = {home: 0, saved: 1, plans: 2, bible: 3, profile: 4} as const;

type TabNavContextType = {
  jumpTo: (index: number) => void;
  registerJump: (fn: (index: number) => void) => void;
};

const TabNavContext = createContext<TabNavContextType>({
  jumpTo: () => {},
  registerJump: () => {},
});

export function TabNavProvider({children}: {children: React.ReactNode}) {
  const jumpFnRef = useRef<((index: number) => void) | null>(null);

  const registerJump = useCallback((fn: (index: number) => void) => {
    jumpFnRef.current = fn;
  }, []);

  const jumpTo = useCallback((index: number) => {
    jumpFnRef.current?.(index);
  }, []);

  return (
    <TabNavContext.Provider value={{jumpTo, registerJump}}>
      {children}
    </TabNavContext.Provider>
  );
}

export function useTabNav() {
  return useContext(TabNavContext);
}
