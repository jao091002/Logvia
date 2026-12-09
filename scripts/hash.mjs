// Gera o hash bcrypt de uma senha: npm run db:hash -- "MinhaSenha1"
import bcrypt from 'bcryptjs';
const senha = process.argv[2];
if (!senha) { console.error('Uso: npm run db:hash -- "senha"'); process.exit(1); }
console.log(bcrypt.hashSync(senha, 10));
