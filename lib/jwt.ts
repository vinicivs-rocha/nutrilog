import 'server-only';

import jwt from 'jsonwebtoken';
import { JWTPayload } from '@/types/serial';

// Chave secreta do JWT (deve estar em variável de ambiente)
const JWT_SECRET =
  process.env.JWT_SECRET || 'fallback-secret-key-for-development-only';

// Tempo de expiração: 1 hora
const JWT_EXPIRES_IN = '1h';

/**
 * Gera um token JWT para uma porta serial
 */
export function generateToken(serialPortPath: string): string {
  const payload: Omit<JWTPayload, 'iat' | 'exp'> = {
    serialPortPath,
  };

  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });
}

/**
 * Verifica e decodifica um token JWT
 */
export function verifyToken(token: string): JWTPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as JWTPayload;
    return decoded;
  } catch (error) {
    console.error('Erro ao verificar token JWT:', error);
    return null;
  }
}

/**
 * Verifica se um token está expirado
 */
export function isTokenExpired(token: string): boolean {
  try {
    const decoded = jwt.decode(token) as JWTPayload;
    if (!decoded || !decoded.exp) {
      return true;
    }

    const now = Math.floor(Date.now() / 1000);
    return decoded.exp < now;
  } catch (error) {
    console.error('Erro ao verificar se token está expirado:', error);
    return true;
  }
}

/**
 * Obtém o tempo restante até expiração (em segundos)
 */
export function getTokenTimeRemaining(token: string): number {
  try {
    const decoded = jwt.decode(token) as JWTPayload;
    if (!decoded || !decoded.exp) {
      return 0;
    }

    const now = Math.floor(Date.now() / 1000);
    return Math.max(0, decoded.exp - now);
  } catch (error) {
    console.error('Erro ao obter tempo restante até expiração:', error);
    return 0;
  }
}
