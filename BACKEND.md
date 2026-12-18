# Ligar o app ao banco

O app usa o mesmo Supabase do painel. Por padrão ele sai **ligado ao banco**: a coleta vai para a Conferência de verdade. Só com `VITE_DEMO=sim` ele vira demonstração, com dados de exemplo e sem banco.

**Não ligue com famílias reais antes de cumprir a lista do fim desta página.**

## O que vai para o banco
| Dado | Onde fica |
|---|---|
| Nome, apelido, nome dos filhos | Só no celular |
| Telefone | Passa pela função do servidor na entrada e não é guardado. Fica só um código embaralhado, que não dá para desfazer sem o segredo do servidor |
| Fotos | Só no celular. Vai a impressão digital (SHA-256) |
| Entregas, saldo, extrato, compromissos | No banco, pelo código da família |
| Ouvidoria | No banco. A equipe não lê, só quem estiver em `app_ouvidores` |

Autorização retirada ou vencida corta o acesso: na próxima atualização os dados somem da tela.

## 1. Testar no computador
```bash
npm install
npm test
```
Cria um Postgres local com as migrações do painel (pasta `raizes-do-futuro-mvp`, dois níveis acima, ou `RAIZES_PAINEL`) e confere regras de acesso, códigos e envios. O login e a API do Supabase são imitados: o passo 2 continua necessário.

## 2. Testar num projeto Supabase separado
1. Crie um projeto novo, só de teste, na região São Paulo.
2. No SQL Editor, rode nesta ordem, do repositório do painel: `supabase/schema.sql`, as migrações `01` a `07`, a `09`, a `11` e a `12`. Depois, deste repositório, `supabase/schema-complemento.sql` e `supabase/coleta-com-ia.sql` (a coleta com IA: a família envia a própria coleta para a Conferência).
   Para as fotos irem para a coordenação (conferência e retreino da IA): rode também as migrações `08` e `10` do painel e, depois, `supabase/fotos-da-familia.sql` deste repositório. O envio só liga com `VITE_ENVIAR_FOTOS=sim` (no painel, quando o app usa o `supabase.json` dele; aqui, quando usa as variáveis de teste) e com o termo de quem coleta liberado em `src/coleta/termo.js`, que tem de ter o mesmo texto do painel.
3. Publique as funções e crie o segredo (mínimo de 32 caracteres):
   ```bash
   npx supabase login
   npx supabase link --project-ref ID_DO_PROJETO_DE_TESTE
   npx supabase secrets set FAMILIA_SEGREDO=COLE_AQUI_UM_TEXTO_ALEATORIO
   npx supabase functions deploy
   ```
   O segredo fica só no Supabase. **Se ele for trocado, todas as famílias precisam de um código de entrada novo.**
4. Crie um usuário em Authentication > Users e dê a ele o papel `validador` na tabela `papeis`.
5. No painel ligado ao mesmo projeto de teste, cadastre uma família inventada com autorização.
6. Crie `.env.local` (não vai para o git) e rode `npm run dev`:
   ```
   # (sem VITE_DEMO: liga ao banco)
   VITE_SUPABASE_URL=https://ID_DO_PROJETO_DE_TESTE.supabase.co
   VITE_SUPABASE_ANON_KEY=chave pública (anon) do projeto de teste
   ```

Roteiro: entrar em "Sou da equipe", gerar um código, entrar como família em outro navegador, registrar entrega sem internet, validar no painel, pedir revisão e responder, pedir saque e encerrar, retirar a autorização e ver os dados sumirem.

## 3. Produção
Os mesmos passos 2.2 (só o complemento; as migrações do painel já estão lá) e 2.3, no projeto de produção. Gere o app sem `VITE_DEMO` e sem as outras duas variáveis: ele lê o endereço do `supabase.json` do site. No GitHub Actions, a variável `VITE_DEMO` (Settings > Secrets and variables > Actions > Variables) só existe para gerar uma demonstração: `sim`. Vazia, o app sai ligado ao banco.

## Quem pode o quê
| | Coletor | Validador e gestor | Família |
|---|---|---|---|
| Ver a lista de famílias (código e saldo) | sim | sim | não |
| Registrar entrega (sempre pendente) | de qualquer família autorizada | de qualquer família autorizada | só a própria |
| Gerar código de acesso | não | sim | não |
| Ver e encerrar pedidos | não | sim | só criar |

O código vale 30 minutos, uma vez, e para de valer depois de 5 erros.

## O que ainda não existe
- **Saque pelo app e carteira:** `src/lib/wallet.js` continua desligado.
- **Baixa automática no saque assistido:** o app registra a entrega do dinheiro, mas o saldo só baixa quando a retirada é lançada no painel.
- **WhatsApp e SMS:** exigiriam guardar o telefone.
- **Aviso com o app fechado:** exige Firebase.
- **Valor por entrega:** o banco guarda o valor no extrato, não na entrega. O app mostra "Validada" e o dinheiro no extrato.
- **Tela para cadastrar agenda, enviar avisos e ler a ouvidoria:** por enquanto, pelo Supabase.

## Antes de usar com famílias reais
- [ ] Roteiro do passo 2 feito num projeto de teste.
- [ ] Política de privacidade atualizada e publicada. A atual diz que nada sai do celular, o que deixa de ser verdade.
- [ ] Termo de consentimento das famílias cobrindo o uso do app.
- [ ] Segurança dos dados refeita no Play Console.
- [ ] Alguém de fora da equipe de campo cadastrado em `app_ouvidores`.
- [ ] Contatos reais em `src/config.js`.
