import { urlArquivo } from '@/lib/arquivos';
import { dataHora, numero } from '@/lib/formato';
import { Cartao } from './ui';

export interface Checklist {
  id_checklist: number; tipo: string; data_hora: Date; km: number; nivel_combustivel: string;
  check_pneus_ok: boolean; check_lataria_ok: boolean; check_documento_ok: boolean; check_equipamentos_ok: boolean; check_limpeza_ok: boolean;
  observacao: string | null; avarias_identificadas: boolean; descricao_avaria: string | null; porteiro: string; fotos: string[];
}

export const SQL_CHECKLISTS = `
  select c.*, u.nome_completo as porteiro,
         coalesce((select array_agg(f.caminho_arquivo order by f.id_foto) from checklist_foto f where f.checklist_id = c.id_checklist), '{}') as fotos
  from checklist_veiculo c join usuario u on u.id_usuario = c.porteiro_id
  where c.reserva_id = $1 order by c.data_hora`;

const ITENS: [keyof Checklist, string][] = [
  ['check_pneus_ok', 'Pneus e estepe'], ['check_lataria_ok', 'Lataria'], ['check_documento_ok', 'CRLV'],
  ['check_equipamentos_ok', 'Triângulo, macaco e chave'], ['check_limpeza_ok', 'Limpeza'],
];
const NOMES_FOTOS = ['Frente', 'Traseira', 'Lateral esquerda', 'Lateral direita'];

/** T08/T09: checklists de saída e retorno lado a lado, para comparar as fotos. */
export function Checklists({ lista }: { lista: Checklist[] }) {
  if (lista.length === 0) return null;
  return (
    <Cartao titulo="Checklists (saída × retorno)">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {lista.map((c) => (
          <div key={c.id_checklist}>
            <h3 className="font-semibold text-marca-escuro">{c.tipo}</h3>
            <p className="text-sm text-gray-600">{dataHora(c.data_hora)} · {numero(c.km)} km · combustível {c.nivel_combustivel} · por {c.porteiro}</p>
            <ul className="mt-2 grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
              {ITENS.map(([k, r]) => (
                <li key={k}>{c[k] ? '✔' : '✖'} <span className={c[k] ? '' : 'font-semibold text-red-700'}>{r}{c[k] ? '' : ' — problema'}</span></li>
              ))}
            </ul>
            {c.observacao && <p className="mt-2 text-sm"><b>Observação:</b> {c.observacao}</p>}
            {c.avarias_identificadas && <p className="mt-1 text-sm text-red-800"><b>Avaria:</b> {c.descricao_avaria}</p>}
            <div className="mt-3 grid grid-cols-2 gap-2">
              {c.fotos.map((f, i) => (
                <a key={f + i} href={urlArquivo(f)!} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={urlArquivo(f)!} alt={`${c.tipo} — ${NOMES_FOTOS[i] ?? 'foto'}`} className="aspect-[4/3] w-full object-cover" loading="lazy" />
                  <span className="block px-2 py-1 text-xs text-gray-600">{NOMES_FOTOS[i] ?? `Foto ${i + 1}`}</span>
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Cartao>
  );
}
