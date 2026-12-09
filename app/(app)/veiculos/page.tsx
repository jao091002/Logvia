import Link from 'next/link';
import { Filtros, FiltroLista, FiltroTexto, Paginacao, Selo, Titulo, Vazio } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';
import { data, hojeISO, numero } from '@/lib/formato';
import { marcasParaFiltro } from '@/lib/marcas';
import { pode } from '@/lib/perfis';
import { CATEGORIAS, FILIAIS } from '@/lib/reservas';

export const metadata = { title: 'Veículos' };

interface V {
  id_veiculo: number; placa: string; marca: string; modelo: string; categoria_veiculo: string; filial_base: string; status_veiculo: string;
  km_atual: number; vencimento_licenciamento: string; vencimento_seguro: string; capacidade_passageiros: number; ultimo_condutor: string | null;
}

// T04 — frota com cor por status (verde/vermelho/amarelo/cinza, sempre com texto)
export default async function Veiculos({ searchParams }: { searchParams: Promise<{ busca?: string; status?: string; marca?: string; categoria?: string; filial?: string; pagina?: string }> }) {
  const s = await exigirSessao('veiculos');
  const f = await searchParams;
  const pagina = Math.max(1, Number(f.pagina) || 1);
  const cond: string[] = []; const p: unknown[] = [];
  if (f.busca) { p.push(`%${f.busca}%`); cond.push(`(v.placa ilike $${p.length} or v.modelo ilike $${p.length} or v.marca ilike $${p.length})`); }
  if (f.status) { p.push(f.status); cond.push(`v.status_veiculo = $${p.length}`); }
  if (f.marca) { p.push(f.marca); cond.push(`v.marca = $${p.length}`); }
  if (f.categoria) { p.push(f.categoria); cond.push(`v.categoria_veiculo = $${p.length}`); }
  if (f.filial) { p.push(f.filial); cond.push(`v.filial_base = $${p.length}`); }
  const where = cond.length ? `where ${cond.join(' and ')}` : '';
  const total = (await queryUm<{ n: number }>(`select count(*)::int n from veiculo v ${where}`, p))!.n;
  const lista = await query<V>(`
    select v.*, (select u.nome_completo from reserva r join checklist_veiculo c on c.reserva_id = r.id_reserva and c.tipo = 'Saída'
                  join condutor cd on cd.id_condutor = r.condutor_id join usuario u on u.id_usuario = cd.usuario_id
                  where r.veiculo_id = v.id_veiculo order by c.data_hora desc limit 1) as ultimo_condutor
    from veiculo v ${where} order by v.status_veiculo = 'Inativo', v.placa limit 20 offset ${(pagina - 1) * 20}`, p);
  const hoje = hojeISO();
  const marcas = await marcasParaFiltro();

  return (
    <>
      <Titulo titulo="Veículos" descricao="Verde = disponível · Vermelho = reservado ou em uso · Amarelo = em manutenção · Cinza = inativo"
        acoes={<>
          {pode(s.perfil, 'marcasEditar') && <Link href="/marcas" className="btn-secundario">Gerenciar marcas</Link>}
          {pode(s.perfil, 'veiculosEditar') && <Link href="/veiculos/novo" className="btn-primario">Cadastrar veículo</Link>}
        </>} />
      <Filtros>
        <FiltroTexto nome="busca" rotulo="Busca" valor={f.busca} placeholder="Placa, marca ou modelo" />
        <FiltroLista nome="status" rotulo="Status" valor={f.status} opcoes={['Disponível', 'Reservado', 'Em uso', 'Em manutenção', 'Inativo']} />
        <FiltroLista nome="marca" rotulo="Marca" valor={f.marca} opcoes={marcas} />
        <FiltroLista nome="categoria" rotulo="Categoria" valor={f.categoria} opcoes={[...CATEGORIAS]} />
        <FiltroLista nome="filial" rotulo="Filial" valor={f.filial} opcoes={[...FILIAIS]} />
      </Filtros>
      {lista.length === 0 ? <Vazio>Nenhum veículo encontrado.</Vazio> : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {lista.map((v) => {
            const barra = { 'Disponível': 'bg-green-600', 'Reservado': 'bg-red-600', 'Em uso': 'bg-red-600', 'Em manutenção': 'bg-amber-500', 'Inativo': 'bg-gray-400' }[v.status_veiculo];
            const docVencido = v.vencimento_licenciamento < hoje || v.vencimento_seguro < hoje;
            return (
              <li key={v.id_veiculo}>
                <Link href={`/veiculos/${v.id_veiculo}`} className="cartao flex overflow-hidden hover:border-marca">
                  <span className={`w-2 flex-none ${barra}`} aria-hidden="true" />
                  <div className="min-w-0 flex-1 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-lg font-bold text-marca-escuro">{v.placa}</span>
                      <Selo status={v.status_veiculo} />
                    </div>
                    <p className="text-sm">{v.marca} {v.modelo} · {v.categoria_veiculo} · {v.capacidade_passageiros} lugares</p>
                    <p className="text-xs text-gray-600">{v.filial_base} · {numero(v.km_atual)} km · último condutor: {v.ultimo_condutor ?? '—'}</p>
                    <p className={`mt-1 text-xs ${docVencido ? 'font-semibold text-red-700' : 'text-gray-600'}`}>
                      Licenciamento {data(v.vencimento_licenciamento)} · Seguro {data(v.vencimento_seguro)}{docVencido && ' · documento vencido'}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Paginacao pagina={pagina} total={total} params={{ ...f, pagina: undefined }} />
    </>
  );
}
