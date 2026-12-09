import Link from 'next/link';
import { urlArquivo } from '@/lib/arquivos';
import { data, dataHora, mascararCnh } from '@/lib/formato';
import { SituacaoCondutor } from './situacao-condutor';
import { Cartao, Dados, Selo } from './ui';

export interface CondutorDetalhe {
  id_condutor: number; nome_completo: string; email: string; sigla_setor: string; nome_setor: string; status_usuario: string;
  numero_cnh: string; categoria_cnh: string; validade_cnh: string; arquivo_cnh: string; termo_assinado: boolean; data_termo: string | null;
  autorizado: boolean; bloqueado_ate: string | null; motivo_bloqueio: string | null;
}
export interface Falta { id_reserva: number; numero_reserva: string; data_hora_saida_prevista: Date }

export const SQL_CONDUTOR = `select c.*, u.nome_completo, u.email, u.status_usuario, st.sigla_setor, st.nome_setor
  from condutor c join usuario u on u.id_usuario = c.usuario_id join setor st on st.id_setor = u.setor_id`;

export const SQL_NAO_COMPARECEU = `select r.id_reserva, r.numero_reserva, r.data_hora_saida_prevista from reserva r
  where r.condutor_id = $1 and r.status_reserva = 'Não compareceu' order by r.data_hora_saida_prevista desc limit 10`;

export function DadosCondutor({ c, cnhCompleta, faltas }: { c: CondutorDetalhe; cnhCompleta: boolean; faltas: Falta[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Cartao titulo="Dados do condutor" className="lg:col-span-2">
        <Dados itens={[
          ['Nome', c.nome_completo], ['E-mail', c.email], ['Setor', `${c.sigla_setor} — ${c.nome_setor}`],
          ['Número da CNH', cnhCompleta ? c.numero_cnh : mascararCnh(c.numero_cnh)], ['Categoria', c.categoria_cnh],
          ['Validade da CNH', data(c.validade_cnh)],
          ['Cópia da CNH', <a key="a" className="link" href={urlArquivo(c.arquivo_cnh)!} target="_blank" rel="noreferrer">Abrir arquivo</a>],
          ['Termo de responsabilidade', c.termo_assinado && c.data_termo ? `Assinado em ${data(c.data_termo)}` : 'Não assinado'],
          ['Bloqueio (RN11)', c.bloqueado_ate ? `Até ${data(c.bloqueado_ate)} — ${c.motivo_bloqueio}` : 'Sem bloqueio'],
          ['Situação', <SituacaoCondutor key="s" c={c} />],
        ]} />
      </Cartao>
      <Cartao titulo="Não comparecimentos">
        {faltas.length === 0 ? <p className="text-sm text-gray-500">Nenhum.</p> : (
          <ul className="space-y-2 text-sm">
            {faltas.map((f) => (
              <li key={f.id_reserva}><Link className="link" href={`/reservas/${f.id_reserva}`}>{f.numero_reserva}</Link> · {dataHora(f.data_hora_saida_prevista)} <Selo status="Não compareceu" /></li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-gray-500">RN11: 2 não comparecimentos em 30 dias bloqueiam o condutor por 30 dias.</p>
      </Cartao>
    </div>
  );
}
