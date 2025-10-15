import 'server-only';


import { NextRequest } from 'next/server';
import { verifyToken } from './jwt';
import { serialManager } from './serial-manager';

/**
 * Extrai e valida o JWT do cookie da requisição
 */
export function getSerialPortFromRequest(request: NextRequest): string | null {
  try {
    // Obter token do cookie
    const token = request.cookies.get('serial-token')?.value;
    
    if (!token) {
      return null;
    }

    // Verificar token
    const payload = verifyToken(token);
    if (!payload) {
      return null;
    }

    // Verificar se a porta ainda está conectada
    if (!serialManager.isConnected(payload.serialPortPath)) {
      return null;
    }

    return payload.serialPortPath;
  } catch (error) {
    console.error('Erro ao extrair porta serial da requisição:', error);
    return null;
  }
}

/**
 * Middleware para verificar autenticação em rotas protegidas
 */
export function requireAuth(request: NextRequest): { 
  success: boolean; 
  portPath?: string; 
  error?: string 
} {
  const portPath = getSerialPortFromRequest(request);
  
  if (!portPath) {
    return {
      success: false,
      error: 'Token inválido ou porta não conectada'
    };
  }

  return {
    success: true,
    portPath
  };
}
