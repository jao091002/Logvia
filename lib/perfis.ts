// Perfis e matriz de permissões (SPEC seções 3 e 4). A checagem que vale é
// sempre feita no servidor (exigirSessao), nunca só no menu (RF04, RNF02).
export const PERFIS = [
  'Administrador',
  'Solicitante',
  'Gestor',
  'Analista de frota',
  'Portaria',
  'Gerente administrativo',
] as const;
export type Perfil = (typeof PERFIS)[number];

/** Perfis que solicitam reserva e, por isso, precisam de registro em condutor. */
export const PERFIS_SOLICITANTES: Perfil[] = ['Solicitante', 'Gestor', 'Analista de frota', 'Gerente administrativo'];

export const ACESSO = {
  inicio: [...PERFIS],
  notificacoes: [...PERFIS],
  novaReserva: PERFIS_SOLICITANTES,
  reservas: ['Administrador', 'Solicitante', 'Gestor', 'Analista de frota', 'Gerente administrativo'],
  aprovacoes: ['Gestor', 'Gerente administrativo'],
  alocacao: ['Analista de frota'],
  portaria: ['Portaria', 'Analista de frota'],
  portariaRegistrar: ['Portaria'],
  veiculos: [...PERFIS],
  veiculosEditar: ['Analista de frota'],
  condutores: ['Administrador', 'Analista de frota'],
  condutoresEditar: ['Analista de frota'],
  meuCadastro: PERFIS_SOLICITANTES,
  abastecimentos: PERFIS_SOLICITANTES,
  ocorrencias: ['Administrador', 'Solicitante', 'Gestor', 'Analista de frota', 'Gerente administrativo'],
  ocorrenciasEditar: ['Analista de frota'],
  painel: ['Administrador', 'Gestor', 'Analista de frota', 'Gerente administrativo'],
  setores: ['Administrador', 'Gestor', 'Analista de frota', 'Gerente administrativo'],
  setoresEditar: ['Administrador'],
  marcas: ['Administrador', 'Analista de frota'],
  marcasEditar: ['Administrador'],
  usuarios: ['Administrador', 'Analista de frota'],
  usuariosEditar: ['Administrador'],
  auditoria: ['Administrador'],
} satisfies Record<string, readonly Perfil[]>;
export type Recurso = keyof typeof ACESSO;

export function pode(perfil: Perfil, recurso: Recurso) {
  return (ACESSO[recurso] as readonly Perfil[]).includes(perfil);
}

/** Vê todas as reservas (os demais veem as próprias ou as do seu setor). */
export const VE_TODAS_RESERVAS: Perfil[] = ['Administrador', 'Analista de frota', 'Gerente administrativo'];

export interface ItemMenu {
  href: string;
  rotulo: string;
  recurso: Recurso;
  icone: string;
}

export const MENU: ItemMenu[] = [
  { href: '/', rotulo: 'Início', recurso: 'inicio', icone: 'home' },
  { href: '/reservas/nova', rotulo: 'Nova reserva', recurso: 'novaReserva', icone: 'plus' },
  { href: '/reservas', rotulo: 'Reservas', recurso: 'reservas', icone: 'list' },
  { href: '/aprovacoes', rotulo: 'Aprovações', recurso: 'aprovacoes', icone: 'check' },
  { href: '/alocacao', rotulo: 'Alocação', recurso: 'alocacao', icone: 'key' },
  { href: '/portaria', rotulo: 'Portaria', recurso: 'portaria', icone: 'gate' },
  { href: '/veiculos', rotulo: 'Veículos', recurso: 'veiculos', icone: 'car' },
  { href: '/condutores', rotulo: 'Condutores', recurso: 'condutores', icone: 'id' },
  { href: '/meu-cadastro', rotulo: 'Meu cadastro', recurso: 'meuCadastro', icone: 'user' },
  { href: '/abastecimentos', rotulo: 'Abastecimentos', recurso: 'abastecimentos', icone: 'fuel' },
  { href: '/ocorrencias', rotulo: 'Ocorrências', recurso: 'ocorrencias', icone: 'alert' },
  { href: '/painel', rotulo: 'Painel', recurso: 'painel', icone: 'chart' },
  { href: '/setores', rotulo: 'Setores', recurso: 'setores', icone: 'building' },
  { href: '/marcas', rotulo: 'Marcas', recurso: 'marcas', icone: 'tag' },
  { href: '/usuarios', rotulo: 'Usuários', recurso: 'usuarios', icone: 'users' },
  { href: '/auditoria', rotulo: 'Auditoria', recurso: 'auditoria', icone: 'shield' },
];
