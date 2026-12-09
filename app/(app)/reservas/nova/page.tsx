import Link from 'next/link';
import { AreaTexto, Campo, Enviar, Formulario, Grade, Selecao } from '@/components/form';
import { Aviso, Cartao, Titulo } from '@/components/ui';
import { exigirSessao } from '@/lib/auth';
import { queryUm } from '@/lib/db';
import { data } from '@/lib/formato';
import { CATEGORIAS, FILIAIS, FINALIDADES } from '@/lib/reservas';
import { criarReserva } from '../acoes';

export const metadata = { title: 'Nova reserva' };

// T06 — Solicitar reserva
export default async function NovaReserva() {
  const s = await exigirSessao('novaReserva');
  const c = s.condutorId
    ? await queryUm<{ autorizado: boolean; validade_cnh: string; termo_assinado: boolean; bloqueado_ate: string | null; motivo_bloqueio: string | null }>(
      `select autorizado, validade_cnh, termo_assinado, bloqueado_ate, motivo_bloqueio from condutor where id_condutor = $1`, [s.condutorId])
    : undefined;

  return (
    <>
      <Titulo titulo="Nova reserva" descricao="A saída precisa ter no mínimo 2 horas de antecedência." />
      {!c ? (
        <Aviso tipo="alerta">Você ainda não tem cadastro de condutor. Para solicitar reservas, procure a Frota com sua CNH.</Aviso>
      ) : (
        <div className="space-y-4">
          {!c.autorizado && (
            <Aviso tipo="erro">
              Você não está autorizado a dirigir no momento (RN01):{' '}
              {!c.termo_assinado
                ? 'termo de responsabilidade não assinado.'
                : c.bloqueado_ate
                  ? `bloqueado até ${data(c.bloqueado_ate)} (${c.motivo_bloqueio}).`
                  : `CNH vencida em ${data(c.validade_cnh)}.`}{' '}
              <Link href="/meu-cadastro" className="link">Ver meu cadastro</Link>
            </Aviso>
          )}
          <Cartao>
            <Formulario acao={criarReserva}>
              <Grade>
                <Campo nome="saida" rotulo="Saída prevista" tipo="datetime-local" obrigatorio />
                <Campo nome="retorno" rotulo="Retorno previsto" tipo="datetime-local" obrigatorio ajuda={`Sua CNH vale até ${data(c.validade_cnh)}.`} />
                <Selecao nome="filial_retirada" rotulo="Filial de retirada" opcoes={[...FILIAIS]} padrao="Matriz" obrigatorio />
                <Campo nome="distancia_estimada_km" rotulo="Distância estimada (km)" tipo="number" inputMode="numeric" min={1} obrigatorio ajuda="Acima de 500 km exige aprovação do Gerente (RN05)." />
                <Campo nome="destino_cidade" rotulo="Cidade de destino" maxLength={80} obrigatorio />
                <Campo nome="destino_endereco" rotulo="Endereço de destino" maxLength={200} obrigatorio />
                <Selecao nome="finalidade" rotulo="Finalidade" opcoes={[...FINALIDADES]} obrigatorio />
                <Selecao nome="categoria_desejada" rotulo="Categoria desejada" opcoes={[...CATEGORIAS, 'Indiferente']} padrao="Indiferente" vazio={false} />
              </Grade>
              <AreaTexto nome="descricao_finalidade" rotulo="Descrição da finalidade" max={300} obrigatorio />
              <Grade>
                <Campo nome="qtd_passageiros" rotulo="Passageiros (além de você)" tipo="number" inputMode="numeric" min={0} max={8} padrao={0} obrigatorio />
                <Campo nome="nomes_passageiros" rotulo="Nomes dos passageiros" maxLength={300} ajuda="Obrigatório se houver passageiros. Separe por ponto e vírgula." />
              </Grade>
              <p className="text-xs text-gray-600">Saída ou retorno em fim de semana, ou duração acima de 3 dias, também exigem aprovação do Gerente administrativo (RN05).</p>
              <Enviar>Solicitar reserva</Enviar>
            </Formulario>
          </Cartao>
        </div>
      )}
    </>
  );
}
