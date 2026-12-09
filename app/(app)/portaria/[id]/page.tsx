import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Checklists, SQL_CHECKLISTS, type Checklist } from '@/components/checklists';
import { AreaTexto, ArquivoCampo, Caixa, Campo, Enviar, Formulario, Grade, Selecao } from '@/components/form';
import { Aviso, Cartao, Dados, Selo, Titulo } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { query, queryUm } from '@/lib/db';
import { dataHora, numero } from '@/lib/formato';
import { COMBUSTIVEL_NIVEIS, FOTOS } from '@/lib/reservas';
import { registrarChecklist } from '../acoes';

export const metadata = { title: 'Check-out / check-in' };

// T08 (check-out) e T09 (check-in)
export default async function RegistrarChecklist({ params }: { params: Promise<{ id: string }> }) {
  await exigirSessao('portariaRegistrar');
  const idReserva = Number((await params).id);
  const r = await queryUm<{ numero_reserva: string; status_reserva: string; placa: string; modelo: string; km_atual: number;
    condutor_nome: string; data_hora_saida_prevista: Date; data_hora_retorno_previsto: Date; destino_cidade: string; observacao_frota: string | null }>(
    `select r.numero_reserva, r.status_reserva, v.placa, v.modelo, v.km_atual, u.nome_completo as condutor_nome,
            r.data_hora_saida_prevista, r.data_hora_retorno_previsto, r.destino_cidade, r.observacao_frota
       from reserva r join veiculo v on v.id_veiculo = r.veiculo_id
       join condutor c on c.id_condutor = r.condutor_id join usuario u on u.id_usuario = c.usuario_id
      where r.id_reserva = $1`, [idReserva]);
  if (!r) notFound();
  const tipo = r.status_reserva === 'Veículo alocado' ? 'Saída' : r.status_reserva === 'Em uso' ? 'Retorno' : null;
  const anteriores = await query<Checklist>(SQL_CHECKLISTS, [idReserva]);
  const saida = anteriores.find((c) => c.tipo === 'Saída');

  return (
    <>
      <Titulo titulo={tipo === 'Retorno' ? 'Registrar retorno (check-in)' : 'Registrar saída (check-out)'}
        descricao={<span className="inline-flex items-center gap-2">{r.numero_reserva} <Selo status={r.status_reserva} /></span>}
        acoes={<Link href="/portaria" className="btn-secundario">Voltar</Link>} />
      <div className="space-y-4">
        <Cartao>
          <Dados itens={[
            ['Veículo', `${r.placa} · ${r.modelo}`],
            ['Condutor', r.condutor_nome],
            ['Destino', r.destino_cidade],
            ['Período previsto', `${dataHora(r.data_hora_saida_prevista)} → ${dataHora(r.data_hora_retorno_previsto)}`],
            [tipo === 'Retorno' ? 'Km na saída' : 'Km atual do veículo', `${numero(saida?.km ?? r.km_atual)} km`],
            ['Instruções da Frota', r.observacao_frota ?? '—'],
          ]} />
        </Cartao>

        {!tipo ? <Aviso tipo="info">Esta reserva não tem check-out ou check-in pendente.</Aviso> : (
          <Cartao titulo={`Checklist de ${tipo.toLowerCase()}`}>
            <Formulario acao={registrarChecklist}>
              <input type="hidden" name="reserva_id" value={idReserva} />
              <Grade>
                <Campo nome="km" rotulo={tipo === 'Saída' ? 'Km de saída' : 'Km de retorno'} tipo="number" inputMode="numeric" obrigatorio
                  padrao={tipo === 'Saída' ? r.km_atual : undefined}
                  ajuda={tipo === 'Saída' ? 'Deve ser igual ao km atual do veículo (RN06).' : `Deve ser maior que ${numero(saida?.km)} km (RN06).`} />
                <Selecao nome="nivel_combustivel" rotulo="Nível de combustível" opcoes={[...COMBUSTIVEL_NIVEIS]} obrigatorio
                  ajuda={tipo === 'Retorno' ? 'Abaixo de 1/2 tanque a reserva fica com pendência (RN07).' : undefined} />
              </Grade>
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-gray-800">Itens conferidos (marque os que estão OK)</legend>
                <Grade>
                  <Caixa nome="check_pneus_ok" rotulo="Pneus e estepe" padrao />
                  <Caixa nome="check_lataria_ok" rotulo="Lataria" padrao />
                  <Caixa nome="check_documento_ok" rotulo="Documento (CRLV)" padrao />
                  <Caixa nome="check_equipamentos_ok" rotulo="Triângulo, macaco e chave de roda" padrao />
                  <Caixa nome="check_limpeza_ok" rotulo="Limpeza" padrao />
                </Grade>
              </fieldset>
              <AreaTexto nome="observacao" rotulo="Observação" max={300} ajuda="Obrigatória se algum item não estiver OK." />
              {tipo === 'Retorno' && (
                <>
                  <Caixa nome="avarias_identificadas" rotulo="Foram identificadas avarias" ajuda="Abre uma ocorrência automaticamente para o condutor (RN08)." />
                  <AreaTexto nome="descricao_avaria" rotulo="Descrição da avaria" max={500} />
                </>
              )}
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-gray-800">Fotos do veículo (4 obrigatórias)</legend>
                <Grade>
                  {FOTOS.map(([campo, rotulo]) => <ArquivoCampo key={campo} nome={campo} rotulo={rotulo} apenasImagem camera obrigatorio />)}
                </Grade>
              </fieldset>
              <Enviar variante={tipo === 'Saída' ? 'primario' : 'sucesso'}>{tipo === 'Saída' ? 'Registrar saída' : 'Registrar retorno'}</Enviar>
            </Formulario>
          </Cartao>
        )}

        {anteriores.length > 0 && <Checklists lista={anteriores} />}
      </div>
    </>
  );
}
