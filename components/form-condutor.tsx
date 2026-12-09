import { salvarCondutor } from '@/app/(app)/condutores/acoes';
import { ArquivoCampo, Caixa, Campo, Enviar, Formulario, Grade, Selecao } from './form';

export interface CondutorForm {
  id_condutor?: number; numero_cnh?: string; categoria_cnh?: string; validade_cnh?: string; termo_assinado?: boolean;
  data_termo?: string | null; bloqueado_ate?: string | null; motivo_bloqueio?: string | null;
}

/** T05 — formulário de condutor */
export function FormCondutor({ c = {}, usuarios }: { c?: CondutorForm; usuarios?: [number, string][] }) {
  return (
    <Formulario acao={salvarCondutor}>
      {c.id_condutor && <input type="hidden" name="id_condutor" value={c.id_condutor} />}
      <Grade colunas={3}>
        {usuarios && <Selecao nome="usuario_id" rotulo="Usuário" opcoes={usuarios} obrigatorio
          ajuda="Usuários ativos que solicitam reserva e ainda não são condutores." />}
        <Campo nome="numero_cnh" rotulo="Número da CNH" padrao={c.numero_cnh} inputMode="numeric" maxLength={11} obrigatorio ajuda="11 dígitos." />
        <Selecao nome="categoria_cnh" rotulo="Categoria da CNH" opcoes={['B', 'AB', 'C', 'AC', 'D', 'AD', 'E', 'AE']} padrao={c.categoria_cnh} obrigatorio />
        <Campo nome="validade_cnh" rotulo="Validade da CNH" tipo="date" padrao={c.validade_cnh} obrigatorio />
      </Grade>
      <ArquivoCampo nome="arquivo_cnh" rotulo={c.id_condutor ? 'Substituir cópia da CNH' : 'Cópia da CNH'} obrigatorio={!c.id_condutor} />
      <fieldset className="space-y-3 rounded-lg border border-gray-200 p-4">
        <legend className="px-1 text-sm font-semibold">Termo de responsabilidade</legend>
        <Caixa nome="termo_assinado" rotulo="Termo assinado pelo condutor" padrao={c.termo_assinado} />
        <Campo nome="data_termo" rotulo="Data da assinatura" tipo="date" padrao={c.data_termo} ajuda="Obrigatória se o termo foi assinado." />
      </fieldset>
      <fieldset className="space-y-3 rounded-lg border border-gray-200 p-4">
        <legend className="px-1 text-sm font-semibold">Bloqueio (RN11)</legend>
        <Grade>
          <Campo nome="bloqueado_ate" rotulo="Bloqueado até" tipo="date" padrao={c.bloqueado_ate} ajuda="Deixe vazio para desbloquear." />
          <Campo nome="motivo_bloqueio" rotulo="Motivo do bloqueio" padrao={c.motivo_bloqueio} maxLength={300} />
        </Grade>
      </fieldset>
      <p className="text-sm text-gray-600">A autorização é calculada automaticamente: CNH válida + termo assinado + sem bloqueio.</p>
      <Enviar>Salvar condutor</Enviar>
    </Formulario>
  );
}
