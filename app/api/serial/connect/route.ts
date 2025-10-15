import { NextRequest, NextResponse } from 'next/server';
import { serialManager } from '@/lib/serial-manager';
import { generateToken } from '@/lib/jwt';
import { websocketManager } from '@/lib/websocket-manager';
import { SerialConfig, ApiResponse } from '@/types/serial';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      devicePath,
      config,
      clientId,
    }: {
      devicePath: string;
      config?: Partial<SerialConfig>;
      clientId?: string;
    } = body;

    if (!devicePath) {
      const response: ApiResponse = {
        success: false,
        error: 'Caminho do dispositivo é obrigatório',
      };
      return NextResponse.json(response, { status: 400 });
    }

    // Conectar à porta serial
    const connected = await serialManager.connect(devicePath, config);

    if (!connected) {
      const response: ApiResponse = {
        success: false,
        error: 'Falha ao conectar ao dispositivo',
      };
      return NextResponse.json(response, { status: 500 });
    }

    // Gerar token JWT
    const token = generateToken(devicePath);

    // Associar cliente à porta via WebSocket se clientId for fornecido
    if (clientId) {
      websocketManager.associateClientWithPort(clientId, devicePath);
    }

    // Criar resposta com cookie httpOnly
    const response: ApiResponse = {
      success: true,
      message: `Conectado ao dispositivo ${devicePath}`,
      data: {
        devicePath,
        status: 'connected',
        websocketUrl: 'ws://localhost:8080',
      },
    };

    const nextResponse = NextResponse.json(response);

    // Configurar cookie httpOnly
    nextResponse.cookies.set('serial-token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 3600, // 1 hora
      path: '/',
    });

    return nextResponse;
  } catch (error) {
    console.error('Erro na API de conexão serial:', error);

    const response: ApiResponse = {
      success: false,
      error: 'Falha ao conectar ao dispositivo',
    };
    return NextResponse.json(response, { status: 500 });
  }
}
