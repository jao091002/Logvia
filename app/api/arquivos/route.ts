import { lerArquivo } from '@/lib/arquivos';
import { obterSessao } from '@/lib/auth';
import { queryUm } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * Entrega arquivos privados (Blob ou pasta local) somente a usuários logados (RNF05).
 * Cópia da CNH: apenas Analista de frota, Administrador ou o próprio condutor.
 */
export async function GET(req: Request) {
  const s = await obterSessao();
  if (!s) return new Response('Não autorizado.', { status: 401 });
  const caminho = new URL(req.url).searchParams.get('c') ?? '';
  if (!/^(blob|local):[a-z]+\/[\w-]+\.(pdf|jpg|png)$/.test(caminho)) return new Response('Arquivo inválido.', { status: 400 });

  if (caminho.includes(':cnh/') && !['Analista de frota', 'Administrador'].includes(s.perfil)) {
    const dono = await queryUm(`select 1 from condutor where arquivo_cnh = $1 and usuario_id = $2`, [caminho, s.id]);
    if (!dono) return new Response('Sem permissão.', { status: 403 });
  }
  const arq = await lerArquivo(caminho);
  if (!arq) return new Response('Arquivo não encontrado.', { status: 404 });
  return new Response(arq.corpo, {
    headers: { 'Content-Type': arq.mime, 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' },
  });
}
