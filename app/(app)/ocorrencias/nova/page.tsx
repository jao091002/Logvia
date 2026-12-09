import Link from 'next/link';
import { AreaTexto, ArquivoCampo, Campo, Enviar, Formulario, Grade, Selecao } from '@/components/form';
import { Aviso, Cartao, Titulo } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';
import { dataHora } from '@/lib/formato';
import { registrarOcorrencia } from '../acoes';

export const metadata = { title: 'Registrar ocorrência' };

// T11 — passo 1: veículo + data/hora → o sistema localiza o responsável (RN09); passo 2: dados da ocorrência.
export default async function NovaOcorrencia({ searchParams }: { searchParams: Promise<{ veiculo?: string; quando?: string }> }) {
  await exigirSessao('ocorrenciasEditar');
  const f = await searchParams;
  const veiculos = await query<{ id_veiculo: number; placa: string; modelo: string }>(`select id_veiculo, placa, modelo from veiculo order by placa`);
  const localizar = f.veiculo && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(f.quando ?? '');

  const sugestao = localizar ? await queryUm<{ numero_reserva: string; id_reserva: number; nome_completo: string; saida: Date }>(
    `select r.numero_reserva, r.id_reserva, u.nome_completo, ck.data_hora saida
       from reserva r join condutor c on c.id_condutor = r.condutor_id join usuario u on u.id_usuario = c.usuario_id
       join checklist_veiculo ck on ck.reserva_id = r.id_reserva and ck.tipo = 'Saída'
      where r.id_reserva = fn_reserva_no_momento($1, ($2::timestamp at time zone 'America/Sao_Paulo'))`, [Number(f.veiculo), f.quando]) : null;
  const condutores = localizar && !sugestao ? await query<{ id_condutor: number; nome_completo: string }>(
    `select c.id_condutor, u.nome_completo from condutor c join usuario u on u.id_usuario = c.usuario_id order by u.nome_completo`) : [];

  return (
    <>
      <Titulo titulo="Registrar ocorrência" acoes={<Link href="/ocorrencias" className="btn-secundario">Voltar</Link>} />
      <Cartao titulo="1. Veículo e horário">
        <form className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
          <label className="block text-sm font-medium">Veículo
            <select name="veiculo" defaultValue={f.veiculo ?? ''} required className="campo mt-1">
              <option value="">Selecione...</option>
              {veiculos.map((v) => <option key={v.id_veiculo} value={v.id_veiculo}>{v.placa} · {v.modelo}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">Data e hora da ocorrência
            <input type="datetime-local" name="quando" defaultValue={f.quando} required className="campo mt-1" />
          </label>
          <button className="btn-secundario">Localizar responsável (RN09)</button>
        </form>
      </Cartao>

      {localizar && (
        <div className="mt-4">
          <Cartao titulo="2. Dados da ocorrência">
            <div className="mb-4">
              {sugestao
                ? <Aviso tipo="sucesso">Responsável pela RN09: <strong>{sugestao.nome_completo}</strong> — reserva {sugestao.numero_reserva} (saída {dataHora(sugestao.saida)}). A ocorrência será vinculada a ela.</Aviso>
                : <Aviso tipo="alerta">Nenhuma reserva estava em uso neste veículo nesse horário. Informe o condutor manualmente.</Aviso>}
            </div>
            <Formulario acao={registrarOcorrencia}>
              <input type="hidden" name="veiculo_id" value={f.veiculo} />
              <input type="hidden" name="data_hora_ocorrencia" value={f.quando} />
              <Grade colunas={3}>
                <Selecao nome="tipo_ocorrencia" rotulo="Tipo" opcoes={['Multa', 'Avaria', 'Sinistro']} obrigatorio />
                {!sugestao && <Selecao nome="condutor_id" rotulo="Condutor" opcoes={condutores.map((c) => [c.id_condutor, c.nome_completo])} obrigatorio />}
                <Campo nome="numero_auto_infracao" rotulo="Nº do auto de infração" maxLength={20} ajuda="Obrigatório para multa." />
                <Campo nome="numero_boletim" rotulo="Nº do boletim de ocorrência" maxLength={30} ajuda="Obrigatório para sinistro." />
                <Campo nome="valor_ocorrencia" rotulo="Valor (R$)" inputMode="decimal" />
              </Grade>
              <AreaTexto nome="descricao_ocorrencia" rotulo="Descrição" max={800} linhas={4} obrigatorio />
              <Grade colunas={3}>
                <ArquivoCampo nome="anexos" rotulo="Anexo 1" />
                <ArquivoCampo nome="anexos" rotulo="Anexo 2" />
                <ArquivoCampo nome="anexos" rotulo="Anexo 3" />
              </Grade>
              <Enviar>Registrar ocorrência</Enviar>
            </Formulario>
          </Cartao>
        </div>
      )}
    </>
  );
}
