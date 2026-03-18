'use client';

import { createContext, useContext, useState, Dispatch, SetStateAction } from 'react';

interface LoadingContextType {
  isProcessing: boolean;
  setIsProcessing: Dispatch<SetStateAction<boolean>>;
}

export const LoadingContext = createContext<LoadingContextType>({
  isProcessing: false,
  setIsProcessing: () => {},
});

export const useLoading = () => useContext(LoadingContext);

interface LoadingProviderProps {
  children: React.ReactNode;
  isProcessing: boolean;
}

export function LoadingProvider({ children, isProcessing }: LoadingProviderProps) {
  const [processing, setProcessing] = useState(isProcessing);

  // Sync external isProcessing to context
  useState(() => {
    setProcessing(isProcessing);
  });

  return (
    <LoadingContext.Provider value={{ isProcessing: processing, setIsProcessing: setProcessing }}>
      {children}
    </LoadingContext.Provider>
  );
}
