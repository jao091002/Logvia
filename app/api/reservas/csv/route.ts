import { obterSessao } from '@/lib/auth';
import { query } from '@/lib/db';
import { dataHora } from '@/lib/formato';
import { pode } from '@/lib/perfis';
import { COLUNAS_LISTA, FROM_RESERVAS, montarFiltroReservas, type FiltrosReserva, type ReservaLista } from '@/lib/reservas';

export const dynamic = 'force-dynamic';

const celula = (v: unknown) => {
  const t = v == null ? '' : String(v);
  // Evita injeção de fórmula ao abrir no Excel
  const seguro = /^[=+\-@]/.test(t) ? `'${t}` : t;
  return /[";\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
};

/** Exporta o histórico de reservas filtrado (respeita a visibilidade do perfil). */
export async function GET(req: Request) {
  const s = await obterSessao();
  if (!s || s.deveTrocarSenha) return new Response('Não autorizado.', { status: 401 });
  if (!pode(s.perfil, 'reservas')) return new Response('Sem permissão.', { status: 403 });
  const f = Object.fromEntries(new URL(req.url).searchParams) as FiltrosReserva;
  const { where, params } = montarFiltroReservas(s, f);
  const linhas = await query<ReservaLista>(`select ${COLUNAS_LISTA} ${FROM_RESERVAS} ${where} order by r.data_hora_saida_prevista desc limit 5000`, params);

  const cab = ['Número', 'Status', 'Condutor', 'Setor', 'Saída prevista', 'Retorno previsto', 'Destino', 'Filial', 'Distância (km)', 'Placa', 'Exceção'];
  const corpo = linhas.map((r) => [r.numero_reserva, r.status_reserva, r.condutor_nome, r.setor, dataHora(r.data_hora_saida_prevista),
    dataHora(r.data_hora_retorno_previsto), r.destino_cidade, r.filial_retirada, r.distancia_estimada_km, r.placa, r.tipo_excecao].map(celula).join(';'));
  const csv = '﻿' + [cab.join(';'), ...corpo].join('\r\n');
  return new Response(csv, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="reservas.csv"' },
  });
}
