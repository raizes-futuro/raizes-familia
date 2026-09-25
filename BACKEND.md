# Ligar o backend real (o mesmo Supabase do painel e do site)

O app **não tem banco próprio**. Usa o Supabase do painel, lendo a URL e a chave pública do mesmo `supabase.json`. Hoje ele roda em **modo demonstração** (`DEMO: true` em `src/config.js`).

## Como o app respeita as regras do banco
| Regra do banco | O que o app faz |
|---|---|
| A família existe só como código | Nome, telefone e nome dos filhos ficam só no celular. O servidor recebe o código. |
| Arquivo fica no celular | Fotos de entrega, revisão, recibo e termo não sobem. Vai só a impressão digital (`evid_hash`, `termo_hash`). |
| Saldo nunca é editado | O app só lê: a soma do `extrato`, a mesma da view `saldo_familia`. |
| Consentimento antes de tudo | Toda leitura e gravação da família passa por `app_minha_familia()`, que exige consentimento ativo. Revogou ou venceu, o app mostra "cadastro não está ativo" na hora. |
| Contestação é o único acesso anônimo | O pedido de revisão usa esse caminho, sem login, com uma chave de leitura longa gerada no celular. |
| Coletor só registra coleta pendente | A família também: `app_registrar_coleta()` grava como `pendente` e a validação continua no painel. |
| Cadastro de família é da validadora | O cadastro feito pela agente no app vira um pedido em `app_pedidos`; a validadora cadastra no painel, colhendo o consentimento primeiro. |

## 1. Conferir as migrações
No SQL Editor, rode `supabase/exportar-estrutura.sql`. Ele devolve só a estrutura, sem dado de família. Confira se aparecem as 6 migrações: as tabelas, as views `saldos`, `saldo_familia`, `propostas_com_assinaturas` e `retencao_status`, e as funções `expurgar_familia`, `expurgar_vencidos` e `contestacao_por_chave`.

## 2. Acrescentar o complemento
Rode `supabase/schema-complemento.sql`, primeiro num branch de teste. Ele foi testado num Postgres com as tabelas descritas: grava coleta pendente sem duplicar no reenvio, devolve o resumo e corta o acesso quando o consentimento é revogado. Pode ser rodado de novo sem erro.

O que ele cria:
- `id_local` em `coletas` (única coluna nova numa tabela existente);
- `app_acesso_familia`: liga o login ao código da família. As tabelas `app_` que citam família são apagadas junto quando a família é apagada no expurgo;
- `app_familia_resumo()` e `app_registrar_coleta()`, liberadas só para usuários logados;
- as tabelas das funções que o painel não tem: códigos da agente, ouvidoria (com `app_ouvidores`, fora de `papeis`), pesquisa, agenda, preferências, avisos e pedidos.

## 3. Pontos para conferir no Table Editor
Marcados com `CONFIRMAR` em `src/lib/mapa.js`:
- a coluna de `contestacoes` que aponta a coleta contestada (o app usa `coleta_id`);
- os valores de `condicoes.status` (o app trata `ok` e `cumprida` como em dia);
- se `coletas.signature` ou `geo_lat/lng` são obrigatórios. O app da família não manda localização nem assinatura;
- de onde vem o código de coletor que o `campo.html` usa.

## 4. Login e funções
1. Authentication > Providers > Phone: ligue e configure um provedor de SMS.
2. **Primeira entrada sempre com a agente:** a validadora ou gestora gera o código no app (`gerar-codigo`); a família entra com ele (`entrar-com-codigo`), e é aí que o login fica ligado ao código da família. Depois disso, a família pode entrar por SMS.
3. Publique as funções:
```bash
supabase functions deploy entrar-com-codigo
supabase functions deploy validar-troca-pin
supabase functions deploy gerar-codigo
supabase functions deploy enviar-aviso
supabase secrets set WHATSAPP_TOKEN=... WHATSAPP_PHONE_ID=... WHATSAPP_TEMPLATE=aviso_raizes
```
4. Mude `DEMO` para `false` em `src/config.js`.

**Ainda em demonstração no modo agente:** a lista de famílias, o saldo por família e o código gerado na tela. O próximo passo é ler esses dados do painel e chamar `gerar-codigo`.

## O que falta no site
- **Página de privacidade pública:** copie `loja/privacidade.html` para `public/privacidade.html` do site. O Play Console exige essa URL.
- **Link de download:** quando o teste fechado for aprovado, coloque o link de participação na página de contato e no rodapé.

## 5. O que já está ligado no código
- **Entrar:** SMS (`auth.signInWithOtp` e `verifyOtp`) ou código da agente (`entrar-com-codigo`), em `src/lib/api.js`. Equipe vem de `papeis`; família, de `app_acesso_familia`.
- **Dados reais:** `carregarDoServidor()` chama `app_familia_resumo()` e troca os dados de exemplo pelos da família assim que ela entra com internet.
- **Fila offline:** `src/lib/extras.js` (`useSync`). Guarda no celular cada entrega, revisão, relato da ouvidoria, resposta da pesquisa, pedido e confirmação de saque, e envia quando houver internet, tentando de novo a cada 20 s. O campo `id_local` evita duplicar no banco quando um envio é repetido.
- **Fotos:** reduzidas a no máximo 1024 px e guardadas só no celular. A impressão digital SHA-256 completa vai em `coletas.evid_hash`.
- **Avisos no celular:** notificações locais (`@capacitor/local-notifications`). Para notificação push com o app fechado vinda do servidor, adicione o Firebase Cloud Messaging (`@capacitor/push-notifications`, com o arquivo `google-services.json`) e chame-o em `enviar-aviso`.
- **Extrato em PDF:** gerado no celular (`jspdf`) e compartilhado pelo sistema (`@capacitor/share`).

## 6. Carteira real e saque Pix: desligado
`CARTEIRA_REAL: false` e `src/lib/wallet.js`. Só ligue depois de:
1. publicar o app numa **conta de Organização** da Play Store;
2. integrar a carteira Decaf numa função do servidor (o app nunca guarda chave privada);
3. refazer a declaração de recursos financeiros e a segurança dos dados no Play Console.

## 7. Antes de usar com famílias reais
- Revise `schema-complemento.sql` e as regras das tabelas do painel com quem cuida da infraestrutura. As regras de acesso são o que protege os dados das crianças.
- Atualize a seção de segurança dos dados: o app passa a coletar o telefone (login) e a mostrar o histórico financeiro. Fotos e nomes continuam só no celular.
- Defina quem responde a ouvidoria, fora da equipe de campo.
