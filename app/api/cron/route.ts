import { timingSafeEqual } from 'node:crypto';
import { executarRotinas } from '@/lib/rotinas';

export const dynamic = 'force-dynamic';

/** D10 — rotinas diárias (Vercel Cron envia Authorization: Bearer CRON_SECRET). */
export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET;
  const recebido = req.headers.get('authorization') ?? '';
  const esperado = `Bearer ${segredo}`;
  if (!segredo || recebido.length !== esperado.length || !timingSafeEqual(Buffer.from(recebido), Buffer.from(esperado))) {
    return Response.json({ erro: 'Não autorizado.' }, { status: 401 });
  }
  const r = await executarRotinas();
  return Response.json({ ok: true, ...r });
}
