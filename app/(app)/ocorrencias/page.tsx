import Link from 'next/link';
import { Filtros, FiltroLista, FiltroTexto, Paginacao, Selo, Tabela, Titulo, Vazio } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';
import { dataHora, moeda } from '@/lib/formato';
import { pode } from '@/lib/perfis';
import { filtroVisibilidadeOcorrencia } from './visibilidade';

export const metadata = { title: 'Ocorrências' };

interface O {
  id_ocorrencia: number; numero_ocorrencia: string; tipo_ocorrencia: string; placa: string; condutor: string; data_hora_ocorrencia: Date;
  valor_ocorrencia: number | null; status_ocorrencia: string; ciencia_condutor: boolean;
}

// T11 — multas, avarias e sinistros
export default async function Ocorrencias({ searchParams }: { searchParams: Promise<{ tipo?: string; status?: string; placa?: string; pagina?: string }> }) {
  const s = await exigirSessao('ocorrencias');
  const f = await searchParams;
  const pagina = Math.max(1, Number(f.pagina) || 1);
  const p: unknown[] = [];
  const cond = [filtroVisibilidadeOcorrencia(s, p)];
  if (f.tipo) { p.push(f.tipo); cond.push(`o.tipo_ocorrencia = $${p.length}`); }
  if (f.status) { p.push(f.status); cond.push(`o.status_ocorrencia = $${p.length}`); }
  if (f.placa) { p.push(`%${f.placa}%`); cond.push(`v.placa ilike $${p.length}`); }
  const base = `from ocorrencia o join veiculo v on v.id_veiculo = o.veiculo_id join condutor c on c.id_condutor = o.condutor_id
    join usuario u on u.id_usuario = c.usuario_id where ${cond.join(' and ')}`;
  const total = (await queryUm<{ n: number }>(`select count(*)::int n ${base}`, p))!.n;
  const lista = await query<O>(`select o.*, v.placa, u.nome_completo condutor ${base} order by o.data_hora_ocorrencia desc limit 20 offset ${(pagina - 1) * 20}`, p);

  return (
    <>
      <Titulo titulo="Ocorrências" descricao="Multas, avarias e sinistros. O responsável é identificado pela reserva em uso no horário (RN09)."
        acoes={pode(s.perfil, 'ocorrenciasEditar') && <Link href="/ocorrencias/nova" className="btn-primario">Registrar ocorrência</Link>} />
      <Filtros>
        <FiltroLista nome="tipo" rotulo="Tipo" valor={f.tipo} opcoes={['Multa', 'Avaria', 'Sinistro']} />
        <FiltroLista nome="status" rotulo="Status" valor={f.status} opcoes={['Aberta', 'Em tratativa', 'Concluída']} />
        <FiltroTexto nome="placa" rotulo="Placa" valor={f.placa} />
      </Filtros>
      {lista.length === 0 ? <Vazio>Nenhuma ocorrência encontrada.</Vazio> : (
        <Tabela>
          <thead><tr><th>Número</th><th>Tipo</th><th>Veículo</th><th>Condutor</th><th>Data</th><th>Valor</th><th>Status</th><th>Ciência</th></tr></thead>
          <tbody>
            {lista.map((o) => (
              <tr key={o.id_ocorrencia}>
                <td><Link className="link" href={`/ocorrencias/${o.id_ocorrencia}`}>{o.numero_ocorrencia}</Link></td>
                <td>{o.tipo_ocorrencia}</td>
                <td>{o.placa}</td>
                <td>{o.condutor}</td>
                <td className="whitespace-nowrap">{dataHora(o.data_hora_ocorrencia)}</td>
                <td>{o.valor_ocorrencia != null ? moeda(o.valor_ocorrencia) : '—'}</td>
                <td><Selo status={o.status_ocorrencia} /></td>
                <td>{o.ciencia_condutor ? 'Sim' : 'Pendente'}</td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
      <Paginacao pagina={pagina} total={total} params={{ ...f, pagina: undefined }} />
    </>
  );
}
