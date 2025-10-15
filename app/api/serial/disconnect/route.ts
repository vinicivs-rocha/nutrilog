import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { serialManager } from '@/lib/serial-manager';
import { websocketManager } from '@/lib/websocket-manager';
import { ApiResponse } from '@/types/serial';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    // Verificar autenticação
    const auth = requireAuth(request);

    if (!auth.success) {
      const response: ApiResponse = {
        success: false,
        error: auth.error || 'Não autenticado',
      };
      return NextResponse.json(response, { status: 401 });
    }

    const portPath = auth.portPath!;
    const body = await request.json();
    const { clientId } = body;

    // Desconectar da porta serial
    const disconnected = await serialManager.disconnect(portPath);

    // Desassociar cliente da porta via WebSocket se clientId for fornecido
    if (clientId) {
      websocketManager.disassociateClientFromPort(clientId);
    }

    if (!disconnected) {
      const response: ApiResponse = {
        success: false,
        error: 'Falha ao desconectar do dispositivo',
      };
      return NextResponse.json(response, { status: 500 });
    }

    // Criar resposta e limpar cookie
    const response: ApiResponse = {
      success: true,
      message: `Desconectado do dispositivo ${portPath}`,
      data: {
        devicePath: portPath,
        status: 'disconnected',
      },
    };

    const nextResponse = NextResponse.json(response);

    // Limpar cookie
    nextResponse.cookies.set('serial-token', '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 0, // Expira imediatamente
      path: '/',
    });

    return nextResponse;
  } catch (error) {
    console.error('Erro na API de desconexão serial:', error);

    const response: ApiResponse = {
      success: false,
      error: 'Falha ao desconectar do dispositivo',
    };
    return NextResponse.json(response, { status: 500 });
  }
}
