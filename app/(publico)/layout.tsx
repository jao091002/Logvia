import Image from 'next/image';

export default function LayoutPublico({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-marca-escuro to-marca px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 rounded-2xl bg-white p-4 shadow-lg">
          <Image src="/logo-logvia.png" alt="Logvia Transportes e Armazenagem" width={512} height={341} priority className="mx-auto h-auto w-56" />
          <p className="mt-1 text-center text-sm font-semibold text-marca-escuro">SVC · Reserva e Controle de Veículos</p>
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-lg">{children}</div>
      </div>
    </main>
  );
}
