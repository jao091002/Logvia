'use client';

import { createContext, startTransition, useActionState, useContext, useId, useState, type ReactNode } from 'react';
import type { EstadoForm } from '@/lib/form';

type Acao = (estado: EstadoForm, fd: FormData) => Promise<EstadoForm>;
const Ctx = createContext<{ estado: EstadoForm; pendente: boolean }>({ estado: {}, pendente: false });

/**
 * Formulário com server action. Mostra o erro junto ao campo e NÃO apaga o
 * que o usuário digitou (RNF04): o envio é feito por onSubmit, sem o reset
 * automático do React.
 */
export function Formulario({ acao, children, className = 'space-y-4' }: { acao: Acao; children: ReactNode; className?: string }) {
  const [estado, executar, pendente] = useActionState(acao, {});
  return (
    <Ctx.Provider value={{ estado, pendente }}>
      <form
        noValidate
        className={className}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
          startTransition(() => executar(fd));
        }}
      >
        {estado.mensagem && (
          <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">{estado.mensagem}</div>
        )}
        {estado.sucesso && (
          <div role="status" className="rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-900">{estado.sucesso}</div>
        )}
        {children}
      </form>
    </Ctx.Provider>
  );
}

function useCampo(nome: string) {
  const { estado } = useContext(Ctx);
  return { erro: estado.erros?.[nome], valor: estado.valores?.[nome] };
}

function Rotulo({ id, rotulo, obrigatorio, ajuda, erro, children }: { id: string; rotulo: string; obrigatorio?: boolean; ajuda?: ReactNode; erro?: string; children: ReactNode }) {
  return (
    <div className="text-sm">
      <label htmlFor={id} className="mb-1 block font-medium text-gray-800">
        {rotulo} {obrigatorio && <span className="text-red-700" aria-hidden="true">*</span>}
      </label>
      {children}
      {ajuda && !erro && <p id={`${id}-ajuda`} className="mt-1 text-xs text-gray-500">{ajuda}</p>}
      {erro && <p id={`${id}-erro`} className="mt-1 text-xs font-medium text-red-700">{erro}</p>}
    </div>
  );
}

type BaseProps = { nome: string; rotulo: string; obrigatorio?: boolean; ajuda?: ReactNode; padrao?: string | number | null };

export function Campo({ nome, rotulo, obrigatorio, ajuda, padrao, tipo = 'text', ...resto }: BaseProps & { tipo?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'name' | 'type' | 'defaultValue'>) {
  const id = useId();
  const { erro, valor } = useCampo(nome);
  return (
    <Rotulo id={id} rotulo={rotulo} obrigatorio={obrigatorio} ajuda={ajuda} erro={erro}>
      <input
        id={id}
        name={nome}
        type={tipo}
        className="campo"
        defaultValue={valor ?? (padrao == null ? '' : String(padrao))}
        key={valor ?? 'inicial'}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined}
        required={obrigatorio}
        {...resto}
      />
    </Rotulo>
  );
}

export function Selecao({ nome, rotulo, obrigatorio, ajuda, padrao, opcoes, vazio = 'Selecione...' }: BaseProps & { opcoes: (string | [string | number, string])[]; vazio?: string | false }) {
  const id = useId();
  const { erro, valor } = useCampo(nome);
  return (
    <Rotulo id={id} rotulo={rotulo} obrigatorio={obrigatorio} ajuda={ajuda} erro={erro}>
      <select
        id={id}
        name={nome}
        className="campo"
        defaultValue={valor ?? (padrao == null ? '' : String(padrao))}
        key={valor ?? 'inicial'}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : undefined}
      >
        {vazio !== false && <option value="">{vazio}</option>}
        {opcoes.map((o) => {
          const [v, r] = Array.isArray(o) ? o : [o, o];
          return <option key={String(v)} value={String(v)}>{r}</option>;
        })}
      </select>
    </Rotulo>
  );
}

export function AreaTexto({ nome, rotulo, obrigatorio, ajuda, padrao, max, linhas = 3 }: BaseProps & { max?: number; linhas?: number }) {
  const id = useId();
  const { erro, valor } = useCampo(nome);
  return (
    <Rotulo id={id} rotulo={rotulo} obrigatorio={obrigatorio} ajuda={ajuda ?? (max ? `Até ${max} caracteres.` : undefined)} erro={erro}>
      <textarea
        id={id}
        name={nome}
        rows={linhas}
        maxLength={max}
        className="campo"
        defaultValue={valor ?? (padrao == null ? '' : String(padrao))}
        key={valor ?? 'inicial'}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : undefined}
      />
    </Rotulo>
  );
}

export function Caixa({ nome, rotulo, padrao, ajuda }: { nome: string; rotulo: string; padrao?: boolean; ajuda?: string }) {
  const id = useId();
  const { erro, valor } = useCampo(nome);
  const { estado } = useContext(Ctx);
  const marcado = estado.valores ? valor === 'on' : !!padrao;
  return (
    <div className="text-sm">
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2">
        <input id={id} type="checkbox" name={nome} defaultChecked={marcado} key={String(marcado)} className="h-5 w-5 accent-[#1d4ed8]" />
        <span className="font-medium text-gray-800">{rotulo}</span>
      </label>
      {ajuda && <p className="mt-1 text-xs text-gray-500">{ajuda}</p>}
      {erro && <p className="mt-1 text-xs font-medium text-red-700">{erro}</p>}
    </div>
  );
}

/** Comprime fotos no navegador (máx. 1600 px, JPEG) — mantém o envio abaixo do limite da Vercel. */
async function comprimir(f: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(f.type)) return f;
  try {
    const bmp = await createImageBitmap(f);
    const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * escala);
    canvas.height = Math.round(bmp.height * escala);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
    if (!blob || blob.size >= f.size) return f;
    return new File([blob], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return f;
  }
}

export function ArquivoCampo({ nome, rotulo, obrigatorio, ajuda, apenasImagem, camera }: { nome: string; rotulo: string; obrigatorio?: boolean; ajuda?: string; apenasImagem?: boolean; camera?: boolean }) {
  const id = useId();
  const { erro } = useCampo(nome);
  const [info, setInfo] = useState<string>();
  return (
    <Rotulo id={id} rotulo={rotulo} obrigatorio={obrigatorio} erro={erro}
      ajuda={ajuda ?? (apenasImagem ? 'Foto JPG ou PNG, até 5 MB.' : 'PDF, JPG ou PNG, até 5 MB.')}>
      <input
        id={id}
        name={nome}
        type="file"
        accept={apenasImagem ? 'image/jpeg,image/png' : 'application/pdf,image/jpeg,image/png'}
        capture={camera ? 'environment' : undefined}
        className="campo file:mr-3 file:rounded-md file:border-0 file:bg-marca-claro file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-marca-escuro"
        aria-invalid={erro ? true : undefined}
        onChange={async (e) => {
          const input = e.currentTarget;
          const f = input.files?.[0];
          if (!f) return setInfo(undefined);
          const c = await comprimir(f);
          if (c !== f) {
            const dt = new DataTransfer();
            dt.items.add(c);
            input.files = dt.files;
          }
          setInfo(`${c.name} — ${(c.size / 1024 / 1024).toFixed(2)} MB`);
        }}
      />
      {info && <p className="mt-1 text-xs text-gray-600">{info}</p>}
    </Rotulo>
  );
}

export function Enviar({ children, variante = 'primario', className = '', nome, valor }: { children: ReactNode; variante?: 'primario' | 'secundario' | 'perigo' | 'sucesso'; className?: string; nome?: string; valor?: string }) {
  const { pendente } = useContext(Ctx);
  return (
    <button type="submit" name={nome} value={valor} disabled={pendente} className={`btn-${variante} w-full sm:w-auto ${className}`}>
      {pendente ? 'Enviando...' : children}
    </button>
  );
}

export function Grade({ children, colunas = 2 }: { children: ReactNode; colunas?: 1 | 2 | 3 }) {
  const c = { 1: '', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3' }[colunas];
  return <div className={`grid grid-cols-1 gap-4 ${c}`}>{children}</div>;
}
