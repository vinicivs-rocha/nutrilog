import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { serialManager } from '@/lib/serial-manager';
import { ApiResponse } from '@/types/serial';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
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

    // Obter parâmetros de query
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '10');
    const lastOnly = searchParams.get('lastOnly') === 'true';

    let data;

    if (lastOnly) {
      // Retornar apenas o último dado
      const lastData = serialManager.getLastData(portPath);
      data = lastData ? [lastData] : [];
    } else {
      // Retornar buffer de dados
      data = serialManager.getDataBuffer(portPath, limit);
    }

    const response: ApiResponse = {
      success: true,
      message: 'Dados obtidos com sucesso',
      data: {
        devicePath: portPath,
        data,
        count: data.length,
        timestamp: Date.now(),
      },
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error('Erro na API de leitura serial:', error);
    
    const response: ApiResponse = {
      success: false,
      error: 'Falha ao obter dados do dispositivo',
    };
    return NextResponse.json(response, { status: 500 });
  }
}
