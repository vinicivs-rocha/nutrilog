import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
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

