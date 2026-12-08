# Especificação de Segurança — EduGestão EAD (Firestore)

## 1. Invariantes de Dados (Data Invariants)
1. **Autenticação Verificada**: Nenhuma leitura ou escrita é permitida sem `request.auth != null && request.auth.token.email_verified == true`.
2. **Isolamento de PII**: Dados pessoais de vendedores (`users/{uid}`) e alunos (`students/{studentId}`) nunca são acessíveis por usuários não autenticados ou vendedores de terceiros. Vendedores só listam e lêem alunos onde `sellerId == request.auth.uid`.
3. **Integridade de Cargos (Anti-Escalação)**: Nenhum usuário pode auto-atribuir `role: 'diretor'` ou `role: 'admin_master'` na criação ou atualização de seu perfil, exceto o Administrador Master pré-configurado (`jairosenna14@gmail.com`) ou mediante convite pré-autorizado em `team_invites/{email}`.
4. **Integridade Financeira e de Cursos**: Toda matrícula em `students` deve referenciar um `courseId` existente e ativo em `courses`, com `coursePrice` idêntico ao preço oficial do curso, `commissionRate` idêntico à taxa do vendedor em `users/{sellerId}`, `commissionStatus == 'pendente'` na criação e `commissionAmount` coerente com `coursePrice * commissionRate / 100`.
5. **Campos Imutáveis e Carimbo Temporal Estrito**: `createdAt`, `updatedAt` exigem `request.time`. `sellerId`, `courseId`, `coursePrice`, `commissionRate`, `commissionAmount` e `createdAt` são imutáveis após a criação.
6. **Bloqueio de Estado Terminal**: Matrículas com `commissionStatus == 'pago'` não podem ser alteradas por vendedores nem por diretores comuns (somente correção excepcional pelo Administrador Master).

## 2. "Dirty Dozen" — 12 Payloads Maliciosos que Devem Receber `PERMISSION_DENIED`
1. **Escalação de Privilégio no Cadastro**: Vendedor tentando criar `users/{uid}` com `role: "admin_master"` e `status: "ativo"` sem estar na allowlist de Master.
2. **Auto-Aprovação de Vendedor**: Usuário sem convite tentando criar `users/{uid}` com `role: "vendedor"` e `status: "ativo"` (regra exige `"pendente"`).
3. **Auto-Promoção em Update**: Vendedor tentando atualizar seu próprio `users/{uid}` alterando `commissionRate` de `15` para `50` ou `role` para `"diretor"`.
4. **Spoofing de Vendedor na Matrícula**: Vendedor A tentando criar um documento em `students` com `sellerId: "<uid_vendedor_B>"`.
5. **Adulteração de Preço / Comissão**: Vendedor tentando criar matrícula com `coursePrice: 10000` (diferente do curso) ou `commissionStatus: "pago"` direto na criação.
6. **Curso Inexistente ou Inativo**: Tentativa de criar matrícula em `students` com `courseId: "curso_falso_999"`.
7. **Campo Fantasma (Shadow Field)**: Payload de criação ou atualização contendo propriedade não autorizada como `isVerified: true` ou `bonusExtra: 500`.
8. **Envenenamento de ID (ID Poisoning)**: Tentativa de criar documento em `students` ou `courses` com ID contendo caracteres inválidos ou > 128 bytes.
9. **Envenenamento de Tipo e Tamanho (Value Poisoning)**: Envio de `fullName` com > 120 caracteres ou `cpf` fora do padrão `^\d{3}\.\d{3}\.\d{3}-\d{2}$`.
10. **Falsificação de Timestamp**: Envio de `createdAt` com data retroativa do cliente em vez de `request.time`.
11. **Leitura/Listagem Cruzada de PII**: Vendedor tentando listar `students` sem filtro `where("sellerId", "==", uid)` ou tentando ler `users/{outroUid}`.
12. **Edição Pós-Pagamento**: Vendedor tentando alterar `fullName` ou `notes` de uma matrícula que já possui `commissionStatus == "pago"`.
