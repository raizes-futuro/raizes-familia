# Respostas para o Play Console (versão de demonstração 0.2.0)

Estas respostas valem **só para esta versão**: dados de exemplo, tudo guardado no próprio celular e nenhuma conexão com servidor. Quando o app passar a usar o Supabase, o login real ou a carteira, refaça a seção de Segurança dos dados antes de publicar a nova versão.

## Conteúdo do app (Política > Conteúdo do app)

**Política de privacidade**
Informe a URL onde você publicou `privacidade.html`. É obrigatória, mesmo sem coleta de dados.

**Acesso ao app**
Escolha "Todas ou algumas funcionalidades estão restritas" e informe as instruções para o revisor:
> Na tela de entrada, escolha "Código da agente", digite qualquer telefone com DDD e o código 1234 (família) ou 9999 (modo agente). Crie qualquer PIN de 4 números (exceto 1234 e números repetidos). Todos os valores são de demonstração e nada é enviado a servidores.

**Anúncios:** Não, o app não contém anúncios.

**Classificação do conteúdo:** responda ao questionário como app utilitário, sem violência, sem conteúdo sexual, sem apostas, sem compras. Deve resultar em "Livre".

**Público-alvo:** escolha somente **18 anos ou mais**. O app é usado pelos responsáveis, não pelas crianças. Isso evita as exigências da política de Famílias, que valem para apps voltados a crianças.

**App de notícias:** Não.

**Apps governamentais:** Não.

**Recursos financeiros:** esta é a pergunta mais delicada (veja o guia, item "Conta pessoal x organização").
- Versão de demonstração com `SAQUE_NO_APP: false`: o app só mostra o acompanhamento e não oferece serviço financeiro. Declare que o app não fornece recursos financeiros e explique no campo de observações que é um app de acompanhamento de um programa social, com valores de exemplo.
- Com `SAQUE_NO_APP: true` (saque simulado): o Google pode entender que há recurso de carteira. Nesse caso, publique numa conta de **Organização**.

**Saúde:** Não. O app mostra só se a comprovação de vacina está em dia, sem dados clínicos.

## Segurança dos dados (Política > Segurança dos dados)

| Pergunta | Resposta para a versão 0.2.0 |
|---|---|
| O app coleta ou compartilha algum dos tipos de dados exigidos? | **Não.** Os dados de exemplo, o PIN e as fotos tiradas no app ficam só no armazenamento local do celular e não são enviados a nenhum servidor. Pelas regras do Google, dado processado só no aparelho não conta como coleta. |
| Os dados são criptografados em trânsito? | Não se aplica (não há transmissão). |
| Os usuários podem pedir a exclusão dos dados? | Sim: em Ajuda, "Sair deste celular" apaga tudo o que está no aparelho. |

**Quando conectar o backend real**, a resposta muda para "Sim" e você vai declarar:
- Informações pessoais: número de telefone (gerenciamento da conta).
- Informações financeiras: histórico de transações (funcionalidade do app).
- Criptografia em trânsito: sim (HTTPS).
- Exclusão: sim, pela agente e pelo expurgo do consentimento.

Nome, nome dos filhos e fotos **não** entram na declaração: ficam só no celular. O banco recebe apenas o código da família e a impressão digital da foto.

## Faixa de teste

Crie uma faixa de **Teste fechado**, com uma lista de e-mails dos testadores (contas Google).

Em conta pessoal nova, são necessários **12 testadores inscritos continuamente por 14 dias** antes de pedir acesso à produção. Testadores que saem antes dos 14 dias não contam.
