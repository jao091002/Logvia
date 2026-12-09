import { tx } from './db';

/**
 * Rotinas automáticas (D10). Rodam no cron diário da Vercel e também quando
 * as telas de reservas e da portaria abrem, para o "Não compareceu" (1 h após
 * a saída prevista) não depender do horário do cron.
 * Executam SEM usuário logado: o histórico fica "Automático (sistema)" (D2).
 */
export async function executarRotinas() {
  const [r] = await tx(null, (q) =>
    q<{ nao_compareceu: number; autorizacao: number }>(
      `select fn_marcar_nao_compareceu() as nao_compareceu, fn_recalcular_autorizacao() as autorizacao`,
    ),
  );
  return r;
}
