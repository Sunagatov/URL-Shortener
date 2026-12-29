export interface User {
  id?: string;
  email: string;
  firstName?: string;
  lastName?: string;
  country?: string;
  age?: number;
  authProvider?: string;
  createdAt?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthContextType {
  isAuthenticated: boolean;
  sessionVersion: number;
  user: User | null;
  login: (tokens: AuthTokens, user: User | null, rememberMe?: boolean) => void;
  updateUser: (user: User) => void;
  logout: () => Promise<void>;
  clearSession: () => void;
}
