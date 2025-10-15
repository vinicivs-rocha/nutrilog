import { websocketManager } from '@/lib/websocket-manager';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // Verificar se o servidor WebSocket está rodando, mas não inicializar aqui
    // A inicialização já é feita no init-websocket.ts
    const stats = websocketManager.getStats();
    return new Response(
      JSON.stringify({
        status: 'running',
        stats,
        message: 'WebSocket server is running on port 8080',
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );
  } catch (error) {
    console.error('Erro ao verificar status do WebSocket:', error);
    return new Response('Erro ao verificar status do WebSocket', {
      status: 500,
    });
  }
}
