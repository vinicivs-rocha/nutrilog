import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    // Dynamic import para evitar problemas de build
    const { listSerialPorts } = await import('@/lib/serial');
    const devices = await listSerialPorts();
    
    return NextResponse.json({
      success: true,
      devices,
      count: devices.length,
    });
  } catch (error) {
    console.error('Erro na API de listagem de portas seriais:', error);
    
    return NextResponse.json(
      {
        success: false,
        error: 'Falha ao listar dispositivos seriais',
        devices: [],
        count: 0,
      },
      { status: 500 }
    );
  }
}

// Endpoint para conectar a um dispositivo (placeholder para futuras implementações)
export async function POST(request: NextRequest) {
  try {
    const { devicePath } = await request.json();
    
    if (!devicePath) {
      return NextResponse.json(
        {
          success: false,
          error: 'Caminho do dispositivo é obrigatório',
        },
        { status: 400 }
      );
    }
    
    // TODO: Implementar lógica de conexão real
    // Por enquanto, apenas simular uma resposta de sucesso
    return NextResponse.json({
      success: true,
      message: `Conectado ao dispositivo ${devicePath}`,
      devicePath,
      status: 'connected',
    });
  } catch (error) {
    console.error('Erro na API de conexão serial:', error);
    
    return NextResponse.json(
      {
        success: false,
        error: 'Falha ao conectar ao dispositivo',
      },
      { status: 500 }
    );
  }
}
