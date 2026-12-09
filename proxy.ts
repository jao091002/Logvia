import { NextResponse, type NextRequest } from 'next/server';

// Checagem rápida: sem cookie de sessão, vai para o login. A checagem real
// (assinatura, usuário ativo e perfil) é feita no servidor em cada página e
// action, por exigirSessao() em lib/auth.ts.
const PUBLICAS = ['/login', '/esqueci-senha', '/redefinir-senha', '/api/cron'];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLICAS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  if (!req.cookies.has('svc_sessao')) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|icon.png|favicon.ico|logo-logvia.png|seed/).*)'],
};
