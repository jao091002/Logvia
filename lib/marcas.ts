import { query } from './db';

/**
 * D18 — marcas para o formulário de veículo: as ativas e, se informada,
 * a marca atual do veículo (mesmo inativa, para não sumir na edição).
 */
export async function marcasParaFormulario(atual?: string | null) {
  const r = await query<{ nome_marca: string }>(
    `select nome_marca from marca_veiculo where status_marca = 'Ativo' or lower(nome_marca) = lower($1) order by nome_marca`, [atual ?? '']);
  return r.map((m) => m.nome_marca);
}

/** D18 — marcas para o filtro da lista de veículos: as ativas e as que têm veículo. */
export async function marcasParaFiltro() {
  const r = await query<{ nome_marca: string }>(
    `select nome_marca from marca_veiculo m
      where status_marca = 'Ativo' or exists (select 1 from veiculo v where v.marca = m.nome_marca)
      order by nome_marca`);
  return r.map((m) => m.nome_marca);
}
