import React, { createContext, useContext, useState, useMemo } from 'react';
import { Market, DEFAULT_MARKET, marketByCode } from '../utils/marketEngine.ts';

interface MarketContextType {
  market: Market;
  setMarketCode: (code: string) => void;
}

const MarketContext = createContext<MarketContextType | undefined>(undefined);

export function MarketProvider({ children }: { children: React.ReactNode }) {
  const [marketCode, setMarketCode] = useState<string>(DEFAULT_MARKET.code);

  const value = useMemo(
    () => ({
      market: marketByCode(marketCode),
      setMarketCode,
    }),
    [marketCode]
  );

  return <MarketContext.Provider value={value}>{children}</MarketContext.Provider>;
}

export function useMarket() {
  const context = useContext(MarketContext);
  if (!context) {
    throw new Error('useMarket must be used within a MarketProvider');
  }
  return context;
}
