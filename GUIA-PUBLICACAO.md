# Guia: do código ao teste fechado na Play Store

App: **Raízes Família** · pacote `br.org.raizesdofuturo.familia` · versão 0.2.0 (piloto, dados de exemplo)

---

## 0. Antes de tudo: conta pessoal ou de organização

O Google exige que **apps de produtos e serviços financeiros sejam publicados por contas de Organização**. A partir de 30/09/2026, essa regra passa a valer já na criação da conta, e o Google cita como exemplos bancos, investimentos e carteiras de criptomoeda (a lista não é fechada). O Raízes Família com dinheiro de verdade, com carteira Decaf e saque Pix, entra nessa regra.

**O caminho recomendado tem duas trilhas em paralelo:**

1. **Agora, na sua conta pessoal:** publique esta versão de demonstração em **teste fechado**, com o saque pelo app desligado (`SAQUE_NO_APP: false`, que já é o padrão). Ela mostra o acompanhamento: entregas, filhos, avisos, revisão e privacidade. O saque aparece como "Sacar com a agente".
2. **Ao mesmo tempo:** abra uma conta de **Organização** em nome do Instituto Vivá, ou do CNPJ próprio do projeto quando existir. Ela exige um número D-U-N-S (gratuito, pedido pelo próprio Play Console) e verificação de documentos. A versão com dinheiro real só vai para a loja por essa conta.

> Mesmo em modo de demonstração, o Google pode considerar que o app tem recursos financeiros. Se a revisão pedir, a saída é migrar para a conta de Organização. Não tente contornar a declaração.

---

## 1. Conta de desenvolvedor

1. Acesse play.google.com/console com a conta Google que vai ser a dona do app.
2. Escolha o tipo de conta (veja o item 0), pague a taxa única de US$ 25 e conclua a verificação de identidade.
3. Contas pessoais criadas depois de 13/11/2023 precisam de um **teste fechado com pelo menos 12 testadores inscritos por 14 dias seguidos** antes de liberar a produção. Planeje isso desde já (item 6).

---

## 2. Criar a chave de assinatura (uma vez só)

A chave identifica você como dona do app. **Guarde o arquivo e as senhas em lugar seguro:** sem eles, você não consegue enviar atualizações.

No Windows, instale o [Android Studio](https://developer.android.com/studio). Depois, abra o PowerShell na pasta do projeto e rode:

```powershell
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -genkeypair -v -keystore raizes.jks -alias raizes -keyalg RSA -keysize 2048 -validity 10000
```

Ele pede uma senha e alguns dados (nome, organização, cidade). Anote a senha.

Na primeira publicação, o Play oferece a **Assinatura de apps do Google Play**: aceite. Sua chave vira a "chave de upload", e o Google guarda a chave final.

---

## 3. Gerar o .aab (escolha um caminho)

### Caminho A: GitHub Actions (não precisa instalar nada além do keytool)

1. Crie um repositório **privado** no GitHub e envie esta pasta (`raizes-familia`).
2. Em Settings > Secrets and variables > Actions, crie 4 segredos:

| Nome | Valor |
|---|---|
| `RF_KEYSTORE_BASE64` | o arquivo `raizes.jks` em base64 (comando abaixo) |
| `RF_KEYSTORE_PASSWORD` | a senha da chave |
| `RF_KEY_ALIAS` | `raizes` |
| `RF_KEY_PASSWORD` | a senha da chave (a mesma, se você não criou outra) |

   Para copiar o base64 no PowerShell:
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("raizes.jks")) | Set-Clipboard
   ```

3. Vá em Actions > "Gerar app Android (.aab)" > Run workflow.
4. Em uns 5 minutos, baixe o artefato: tem o `.aab` (para a Play Store) e o `.apk` (para instalar direto num celular de teste). O número da versão sobe sozinho a cada execução.

### Caminho B: Android Studio no seu computador

1. Instale o [Node.js 22](https://nodejs.org) e o Android Studio.
2. Na pasta do projeto, rode:
   ```powershell
   npm install
   npm run build
   npx cap sync android
   npx cap open android
   ```
3. No Android Studio: Build > Generate Signed App Bundle or APK > Android App Bundle > escolha o `raizes.jks` > release.
4. Antes de cada nova versão, aumente o `versionCode` em `android/app/build.gradle`.

Para testar sem gerar nada: rode `npm run dev` e abra o endereço no navegador do celular (mesma rede Wi-Fi).

---

## 4. Criar o app no Play Console

1. **Criar app:** nome "Raízes Família", idioma português (Brasil), tipo App, gratuito.
2. **Presença na loja:** cole os textos de `loja/ficha-da-loja.md` e envie o ícone, o gráfico de destaque e as capturas da pasta `loja/`.
3. **Conteúdo do app:** siga `loja/respostas-play-console.md` (política de privacidade, acesso para o revisor, público 18+, segurança dos dados, recursos financeiros).
4. **Política de privacidade:** publique `loja/privacidade.html` numa URL pública (por exemplo, `raizes-do-futuro-mvp.vercel.app/privacidade`, colocando o arquivo na pasta `public/` do site). Depois, atualize `politicaUrl` em `src/config.js`.

---

## 5. Enviar para o teste fechado

1. Testar e lançar > Teste > **Teste fechado** > Criar faixa.
2. Testadores: crie uma lista de e-mails (contas Google) ou use um Grupo do Google.
3. Criar versão > envie o `.aab` > notas da versão (ex.: "Primeira versão do piloto, com valores de exemplo").
4. Revise e envie. A primeira análise costuma levar alguns dias.
5. Compartilhe com os testadores o link de participação que aparece na faixa. Eles precisam aceitar pelo link e instalar pela Play Store.

---

## 6. Os 12 testadores por 14 dias

- **Quem pode entrar:** a equipe do projeto, o Instituto Vivá, as famílias do piloto que têm Android e conta Google, e parceiros. A equipe do Vivá pode ajudar as famílias a criar a conta e aceitar o convite.
- **Na prática:** o teste precisa de 12 pessoas inscritas o tempo todo durante 14 dias. Quem sai antes não conta. Convide umas 15 para ter folga.
- **Registre as observações.** No pedido de acesso à produção, o Google pergunta como foi o teste, o que você mudou com base nas opiniões e por que o app está pronto. Uma planilha simples com data, quem testou, o que achou e o que foi ajustado resolve.
- **Famílias sem conta Google ou com celular antigo:** instale o `.apk` direto no celular (ele sai do GitHub Actions). Não conta para os 12, mas serve para o piloto em campo.

---

## 7. O que ajustar antes de mostrar às famílias

Em `src/config.js`:
- `agente.nome`: o nome da agente real do Vivá. "Rose" é um exemplo.
- `whatsappAgente` e `telefoneSuporte`: os contatos reais. Sem eles, os botões ficam escondidos.
- `politicaUrl`: a URL publicada da política.

Em `src/data.js`: são os dados de exemplo. Se quiser demonstrar com os números do piloto, altere aqui.

---

## 8. Ligar o backend real
Siga `BACKEND.md` (Supabase, SMS, WhatsApp e funções do servidor). Ao ligar, refaça a seção de Segurança dos dados no Play Console e atualize a política de privacidade antes de enviar a nova versão.
