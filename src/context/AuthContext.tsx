import React, { createContext, useContext, useState, useEffect } from 'react';

interface AuthContextType {
  isAuthenticated: boolean;
  login: (operatorId: string, accessKey: string) => boolean;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    // Check local storage auth token
    const storedAuth = localStorage.getItem('tactical_auth');
    if (storedAuth === 'true') {
      setIsAuthenticated(true);
    }
    // Simulate brief initial engine spin
    const timer = setTimeout(() => {
      setLoading(false);
    }, 400);

    return () => clearTimeout(timer);
  }, []);

  const login = (operatorId: string, accessKey: string): boolean => {
    // Operators credentials
    if (operatorId.trim() === 'tactics1' && accessKey.trim() === 'analysis') {
      localStorage.setItem('tactical_auth', 'true');
      setIsAuthenticated(true);
      return true;
    }
    return false;
  };

  const logout = () => {
    localStorage.removeItem('tactical_auth');
    setIsAuthenticated(false);
  };

  if (loading) {
    return (
      <div className="tac-shell flex items-center justify-center min-h-screen">
        <div className="flex flex-col items-center gap-3">
          <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-[#e2e8f0] border-t-[#059669]" />
          <p className="tac-label">Starting engine</p>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ isAuthenticated, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
