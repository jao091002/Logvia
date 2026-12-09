import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Enviar, Formulario, Selecao } from '@/components/form';
import { Aviso, Cartao, Dados, Selo, Titulo } from '@/components/ui';
import { urlArquivo } from '@/lib/arquivos';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';
import { dataHora, moeda } from '@/lib/formato';
import { pode } from '@/lib/perfis';
import { darCiencia, mudarStatusOcorrencia } from '../acoes';
import { filtroVisibilidadeOcorrencia } from '../visibilidade';

export const metadata = { title: 'Ocorrência' };

interface O {
  id_ocorrencia: number; numero_ocorrencia: string; tipo_ocorrencia: string; placa: string; modelo: string; veiculo_id: number;
  reserva_id: number | null; numero_reserva: string | null; condutor: string; condutor_usuario_id: number; data_hora_ocorrencia: Date;
  numero_auto_infracao: string | null; numero_boletim: string | null; descricao_ocorrencia: string; valor_ocorrencia: number | null;
  ciencia_condutor: boolean; status_ocorrencia: string;
}

export default async function DetalheOcorrencia({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  const s = await exigirSessao('ocorrencias');
  const idOcorrencia = Number((await params).id);
  const { ok } = await searchParams;
  const p: unknown[] = [idOcorrencia];
  const vis = filtroVisibilidadeOcorrencia(s, p);
  const o = await queryUm<O>(
    `select o.*, v.placa, v.modelo, r.numero_reserva, u.nome_completo condutor, c.usuario_id condutor_usuario_id
       from ocorrencia o join veiculo v on v.id_veiculo = o.veiculo_id left join reserva r on r.id_reserva = o.reserva_id
       join condutor c on c.id_condutor = o.condutor_id join usuario u on u.id_usuario = c.usuario_id
      where o.id_ocorrencia = $1 and ${vis}`, p);
  if (!o) notFound();
  const anexos = await query<{ id_anexo: number; caminho_arquivo: string }>(`select * from ocorrencia_anexo where ocorrencia_id = $1 order by id_anexo`, [idOcorrencia]);
  const ehCondutor = o.condutor_usuario_id === s.id;

  return (
    <>
      <Titulo titulo={`Ocorrência ${o.numero_ocorrencia}`} descricao={<Selo status={o.status_ocorrencia} />}
        acoes={<Link href="/ocorrencias" className="btn-secundario">Voltar</Link>} />
      {ok && <div className="mb-4"><Aviso tipo="sucesso">Ocorrência registrada. O condutor foi notificado.</Aviso></div>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Cartao titulo="Dados" className="lg:col-span-2">
          <Dados itens={[
            ['Tipo', o.tipo_ocorrencia],
            ['Veículo', <Link key="v" className="link" href={`/veiculos/${o.veiculo_id}`}>{o.placa} · {o.modelo}</Link>],
            ['Data e hora', dataHora(o.data_hora_ocorrencia)],
            ['Condutor responsável', o.condutor],
            ['Reserva (RN09)', o.reserva_id ? <Link key="r" className="link" href={`/reservas/${o.reserva_id}`}>{o.numero_reserva}</Link> : 'Sem reserva vinculada'],
            ...(o.numero_auto_infracao ? [['Auto de infração', o.numero_auto_infracao] as [string, string]] : []),
            ...(o.numero_boletim ? [['Boletim de ocorrência', o.numero_boletim] as [string, string]] : []),
            ['Valor', o.valor_ocorrencia != null ? moeda(o.valor_ocorrencia) : '—'],
            ['Ciência do condutor', o.ciencia_condutor ? 'Sim' : 'Pendente'],
            ['Descrição', <span key="d" className="whitespace-pre-line">{o.descricao_ocorrencia}</span>],
          ]} />
          {anexos.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2 text-sm font-semibold">Anexos</h3>
              <ul className="flex flex-wrap gap-2">
                {anexos.map((a, i) => <li key={a.id_anexo}><a className="btn-secundario" href={urlArquivo(a.caminho_arquivo)!} target="_blank" rel="noreferrer">Anexo {i + 1}</a></li>)}
              </ul>
            </div>
          )}
        </Cartao>
        <div className="space-y-4">
          {ehCondutor && !o.ciencia_condutor && (
            <Cartao titulo="Ciência">
              <p className="mb-3 text-sm">Confirme que você tomou conhecimento desta ocorrência.</p>
              <Formulario acao={darCiencia}>
                <input type="hidden" name="id_ocorrencia" value={o.id_ocorrencia} />
                <Enviar>Dar ciência</Enviar>
              </Formulario>
            </Cartao>
          )}
          {pode(s.perfil, 'ocorrenciasEditar') && (
            <Cartao titulo="Tratativa">
              <Formulario acao={mudarStatusOcorrencia}>
                <input type="hidden" name="id_ocorrencia" value={o.id_ocorrencia} />
                <Selecao nome="status_ocorrencia" rotulo="Status" opcoes={['Aberta', 'Em tratativa', 'Concluída']} padrao={o.status_ocorrencia} vazio={false} />
                <Enviar>Atualizar status</Enviar>
              </Formulario>
            </Cartao>
          )}
        </div>
      </div>
    </>
  );
}
