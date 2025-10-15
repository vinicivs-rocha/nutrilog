import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { serialManager } from '@/lib/serial-manager';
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
    const { data }: { data: string } = body;

    if (!data) {
      const response: ApiResponse = {
        success: false,
        error: 'Dados para envio são obrigatórios',
      };
      return NextResponse.json(response, { status: 400 });
    }

    // Enviar dados para a porta serial
    const sent = await serialManager.send(portPath, data);
    
    if (!sent) {
      const response: ApiResponse = {
        success: false,
        error: 'Falha ao enviar dados para o dispositivo',
      };
      return NextResponse.json(response, { status: 500 });
    }

    const response: ApiResponse = {
      success: true,
      message: 'Dados enviados com sucesso',
      data: {
        devicePath: portPath,
        dataSent: data,
        timestamp: Date.now(),
      },
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error('Erro na API de escrita serial:', error);
    
    const response: ApiResponse = {
      success: false,
      error: 'Falha ao enviar dados para o dispositivo',
    };
    return NextResponse.json(response, { status: 500 });
  }
}
