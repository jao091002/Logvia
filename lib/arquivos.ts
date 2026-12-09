import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, normalize } from 'node:path';

/**
 * Arquivos (RNF09: até 5 MB, PDF/JPG/PNG).
 * - Produção (Vercel): Vercel Blob PRIVADO (BLOB_READ_WRITE_TOKEN). Grava "blob:<caminho>".
 * - Desenvolvimento: pasta ./uploads. Grava "local:<caminho>".
 * - Dados de exemplo do seed: "/seed/..." (arquivos públicos fictícios).
 * O banco guarda só o caminho; o arquivo é servido por /api/arquivos, que exige login.
 */
export const LIMITE_BYTES = 5 * 1024 * 1024;
const PASTA_LOCAL = join(process.cwd(), 'uploads');

type Tipo = { ext: string; mime: string };

function detectarTipo(b: Uint8Array): Tipo | null {
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return { ext: 'pdf', mime: 'application/pdf' };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: 'png', mime: 'image/png' };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  return null;
}

export function arquivoInformado(v: FormDataEntryValue | null): v is File {
  return v instanceof File && v.size > 0;
}

/** Valida tamanho e formato pelo conteúdo (não pela extensão). Devolve a mensagem de erro ou null. */
export async function validarArquivo(f: File, rotulo: string, apenasImagem = false): Promise<string | null> {
  if (f.size > LIMITE_BYTES) return `${rotulo}: o arquivo passa de 5 MB.`;
  const tipo = detectarTipo(new Uint8Array(await f.slice(0, 8).arrayBuffer()));
  if (!tipo) return `${rotulo}: use PDF, JPG ou PNG.`;
  if (apenasImagem && tipo.ext === 'pdf') return `${rotulo}: envie uma foto (JPG ou PNG).`;
  return null;
}

export async function salvarArquivo(f: File, pasta: 'cnh' | 'checklist' | 'cupom' | 'ocorrencia'): Promise<string> {
  const bytes = new Uint8Array(await f.arrayBuffer());
  const tipo = detectarTipo(bytes);
  if (!tipo) throw new Error('Formato de arquivo inválido.');
  const caminho = `${pasta}/${randomUUID()}.${tipo.ext}`;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import('@vercel/blob');
    const r = await put(caminho, Buffer.from(bytes), { access: 'private', contentType: tipo.mime });
    return `blob:${r.pathname}`;
  }
  if (process.env.VERCEL) {
    throw new Error('Armazenamento de arquivos não configurado: crie um Blob Store na Vercel (BLOB_READ_WRITE_TOKEN).');
  }
  await mkdir(join(PASTA_LOCAL, pasta), { recursive: true });
  await writeFile(join(PASTA_LOCAL, caminho), bytes);
  return `local:${caminho}`;
}

/** URL para exibir/baixar o arquivo. */
export function urlArquivo(caminho: string | null | undefined) {
  if (!caminho) return null;
  if (caminho.startsWith('/')) return caminho;
  return `/api/arquivos?c=${encodeURIComponent(caminho)}`;
}

export async function lerArquivo(caminho: string): Promise<{ corpo: BodyInit; mime: string } | null> {
  if (caminho.startsWith('blob:')) {
    const { get } = await import('@vercel/blob');
    const r = await get(caminho.slice(5), { access: 'private' });
    if (!r || r.statusCode !== 200) return null;
    return { corpo: r.stream, mime: r.blob.contentType };
  }
  if (caminho.startsWith('local:')) {
    const rel = normalize(caminho.slice(6));
    if (rel.startsWith('..') || rel.includes(':')) return null;
    try {
      const corpo = await readFile(join(PASTA_LOCAL, rel));
      const tipo = detectarTipo(corpo);
      return { corpo: new Uint8Array(corpo), mime: tipo?.mime ?? 'application/octet-stream' };
    } catch {
      return null;
    }
  }
  return null;
}
