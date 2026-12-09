import Link from 'next/link';
import type { ReactNode } from 'react';

export function Titulo({ titulo, descricao, acoes }: { titulo: string; descricao?: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-marca-escuro">{titulo}</h1>
        {descricao && <p className="mt-1 text-sm text-gray-600">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  );
}

export function Cartao({ titulo, children, className = '', acoes }: { titulo?: string; children: ReactNode; className?: string; acoes?: ReactNode }) {
  return (
    <section className={`cartao p-4 sm:p-5 ${className}`}>
      {(titulo || acoes) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {titulo && <h2 className="text-base font-semibold text-gray-900">{titulo}</h2>}
          {acoes}
        </div>
      )}
      {children}
    </section>
  );
}

const estilosAviso = {
  erro: 'border-red-300 bg-red-50 text-red-900',
  sucesso: 'border-green-300 bg-green-50 text-green-900',
  info: 'border-blue-300 bg-blue-50 text-blue-900',
  alerta: 'border-amber-300 bg-amber-50 text-amber-900',
};
export function Aviso({ tipo = 'info', children }: { tipo?: keyof typeof estilosAviso; children: ReactNode }) {
  return (
    <div role={tipo === 'erro' ? 'alert' : 'status'} className={`rounded-lg border px-4 py-3 text-sm ${estilosAviso[tipo]}`}>
      {children}
    </div>
  );
}

// Cores de status: sempre com texto junto (nunca só a cor).
const cores: Record<string, string> = {
  // veículo
  'Disponível': 'bg-green-100 text-green-900 ring-green-600/30',
  'Reservado': 'bg-red-100 text-red-900 ring-red-600/30',
  'Em uso': 'bg-red-100 text-red-900 ring-red-600/30',
  'Em manutenção': 'bg-amber-100 text-amber-900 ring-amber-600/40',
  'Inativo': 'bg-gray-200 text-gray-800 ring-gray-500/30',
  'Ativo': 'bg-green-100 text-green-900 ring-green-600/30',
  // reserva
  'Solicitada': 'bg-blue-100 text-blue-900 ring-blue-600/30',
  'Aguardando gerente': 'bg-amber-100 text-amber-900 ring-amber-600/40',
  'Aprovada pelo gestor': 'bg-indigo-100 text-indigo-900 ring-indigo-600/30',
  'Sem veículo disponível': 'bg-orange-100 text-orange-900 ring-orange-600/40',
  'Veículo alocado': 'bg-sky-100 text-sky-900 ring-sky-600/30',
  'Devolvida': 'bg-teal-100 text-teal-900 ring-teal-600/30',
  'Com pendência': 'bg-amber-100 text-amber-900 ring-amber-600/40',
  'Encerrada': 'bg-gray-100 text-gray-800 ring-gray-500/30',
  'Cancelada': 'bg-gray-200 text-gray-700 ring-gray-500/30',
  'Reprovada': 'bg-red-100 text-red-900 ring-red-600/30',
  'Não compareceu': 'bg-red-100 text-red-900 ring-red-600/30',
  // ocorrência
  'Aberta': 'bg-red-100 text-red-900 ring-red-600/30',
  'Em tratativa': 'bg-amber-100 text-amber-900 ring-amber-600/40',
  'Concluída': 'bg-green-100 text-green-900 ring-green-600/30',
  // condutor / vencimentos
  'Autorizado': 'bg-green-100 text-green-900 ring-green-600/30',
  'Não autorizado': 'bg-red-100 text-red-900 ring-red-600/30',
  'Vencido': 'bg-red-100 text-red-900 ring-red-600/30',
  'A vencer': 'bg-amber-100 text-amber-900 ring-amber-600/40',
};
const pontos: Record<string, string> = {
  'Disponível': '●', 'Reservado': '■', 'Em uso': '■', 'Em manutenção': '▲', 'Inativo': '○',
};
export function Selo({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${cores[status] ?? 'bg-gray-100 text-gray-800 ring-gray-400/30'}`}>
      {pontos[status] && <span aria-hidden="true">{pontos[status]}</span>}
      {status}
    </span>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-gray-300 bg-white px-4 py-8 text-center text-sm text-gray-500">{children}</p>;
}

export function Dados({ itens }: { itens: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {itens.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">{k}</dt>
          <dd className="mt-0.5 break-words text-sm text-gray-900">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Tabela com rolagem horizontal própria (a página nunca rola de lado). */
export function Tabela({ children }: { children: ReactNode }) {
  return (
    <div className="cartao overflow-x-auto">
      <table className="tabela">{children}</table>
    </div>
  );
}

export function Paginacao({ pagina, total, porPagina = 20, params }: { pagina: number; total: number; porPagina?: number; params: Record<string, string | undefined> }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
    sp.set('pagina', String(p));
    return `?${sp.toString()}`;
  };
  return (
    <nav aria-label="Paginação" className="mt-3 flex items-center justify-between text-sm text-gray-600">
      <span>{total} registro(s) · página {pagina} de {paginas}</span>
      <span className="flex gap-2">
        {pagina > 1 ? <Link className="btn-secundario" href={href(pagina - 1)}>Anterior</Link> : null}
        {pagina < paginas ? <Link className="btn-secundario" href={href(pagina + 1)}>Próxima</Link> : null}
      </span>
    </nav>
  );
}

/** Formulário GET de filtros (busca + filtros), sem JavaScript. */
export function Filtros({ children }: { children: ReactNode }) {
  return (
    <form method="get" className="cartao mb-4 grid grid-cols-1 items-end gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
      {children}
      <div className="flex gap-2">
        <button className="btn-primario flex-1" type="submit">Filtrar</button>
        <Link href="?" className="btn-secundario">Limpar</Link>
      </div>
    </form>
  );
}

export function FiltroTexto({ nome, rotulo, valor, placeholder, tipo = 'text' }: { nome: string; rotulo: string; valor?: string; placeholder?: string; tipo?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-gray-700">{rotulo}</span>
      <input className="campo" type={tipo} name={nome} defaultValue={valor} placeholder={placeholder} />
    </label>
  );
}

export function FiltroLista({ nome, rotulo, valor, opcoes }: { nome: string; rotulo: string; valor?: string; opcoes: (string | [string, string])[] }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-gray-700">{rotulo}</span>
      <select className="campo" name={nome} defaultValue={valor ?? ''}>
        <option value="">Todos</option>
        {opcoes.map((o) => {
          const [v, r] = Array.isArray(o) ? o : [o, o];
          return <option key={v} value={v}>{r}</option>;
        })}
      </select>
    </label>
  );
}

const caminhos: Record<string, string> = {
  home: 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  plus: 'M12 5v14M5 12h14',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  check: 'M20 6 9 17l-5-5',
  key: 'M15 7a4 4 0 1 1-3.9 4.9L3 20v-3h3v-3h3l1.1-1.1A4 4 0 0 1 15 7z',
  gate: 'M4 21V7l8-4 8 4v14M9 21v-8h6v8',
  car: 'M5 17h14M6 17v2M18 17v2M3 13l2-6h14l2 6v4H3z',
  id: 'M3 5h18v14H3zM7 9h4M7 13h6M15 9h2v4h-2z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  fuel: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M4 11h10M14 8l4 3v7a2 2 0 0 0 4 0V9l-3-3',
  alert: 'M12 9v4M12 17h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  building: 'M4 21V3h10v18M14 9h6v12M8 7h2M8 11h2M8 15h2',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 3.5a4 4 0 0 1 0 7M22 21a7 7 0 0 0-4-6.3',
  shield: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z',
  bell: 'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  menu: 'M3 6h18M3 12h18M3 18h18',
  tag: 'M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
};
export function Icone({ nome, className = 'h-5 w-5' }: { nome: string; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d={caminhos[nome] ?? caminhos.list} />
    </svg>
  );
}
