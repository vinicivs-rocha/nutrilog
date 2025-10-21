import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';

export function EventsLog({ lines }: { lines: string[] }) {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Eventos</CardTitle>
      </CardHeader>
      <CardContent>
        <pre className="font-mono text-sm h-56 md:h-64 overflow-auto whitespace-pre-wrap">
          {lines.join('\n')}
        </pre>
      </CardContent>
    </Card>
  );
}
