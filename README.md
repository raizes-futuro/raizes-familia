# Raízes Família

App das famílias do Raízes do Futuro (Boipeba, Cairu, BA). Feito com React e Vite, empacotado para Android com Capacitor 8 (API alvo 36).

## Rodar
```bash
npm install
npm run dev        # abre no navegador
npm run build      # gera dist/
npx cap sync android && npx cap open android   # abre no Android Studio
```

## Estrutura
- `src/lib/api.js`: conversa com o Supabase do painel (o único arquivo que conhece tabelas e funções)
- `src/config.js`: modo demonstração, saque pelo app, contatos da agente e URL da política
- `src/data.js`: dados de exemplo da família
- `src/screens/`: boas-vindas e cadastro, abas (Início, Entregas, Filhos, Ajuda) e telas por cima (saque, revisão, avisos, privacidade, cálculo, agente)
- `android/`: projeto nativo gerado pelo Capacitor
- `.github/workflows/android.yml`: gera o .aab e o .apk assinados
- `loja/`: textos, imagens e respostas para o Play Console, e a política de privacidade
- `GUIA-PUBLICACAO.md`: passo a passo até o teste fechado

## Recursos do app (versão 0.2.0)

**Família**
- Entrar por código SMS ou por código da agente, PIN ao abrir e troca de PIN presencial com código da agente
- Saldo com esconder e botão Ouvir, separando trabalho, bônus e valor guardado
- Registrar entrega com foto (câmera ou galeria, com impressão digital) e fila offline que envia sozinha
- Entregas com prova, pedido de revisão com foto e acompanhamento da resposta (quem decidiu e o que foi decidido)
- Filhos com compromissos e o que falta, e minha família com vários responsáveis e pedido de mudança de quem cuida das crianças
- Agenda da ilha (mutirões, feira, encontros e pontos de coleta), com lembrete
- Extrato mensal em PDF e em áudio, para comprovar renda
- Avisos no app, com escolha entre notificação, WhatsApp e SMS
- Ouvidoria independente, que pode ser anônima e não passa pela agente
- Pesquisa rápida do mês
- Autorizações que a família controla, pedido de exclusão, aviso contra golpe e saque assistido

**Agente do Raízes** (entrar com "Código da agente"; no teste, 9999)
- Buscar e cadastrar famílias, inclusive sem celular, com leitura do termo de consentimento em voz alta
- Registrar entrega para uma família
- Confirmar saque assistido com documento e foto do recibo
- Gerar código de entrada e de troca de PIN
- Trocar o responsável pelas crianças com confirmação presencial

**Desligado de propósito:** carteira real e saque Pix (`CARTEIRA_REAL`), até a conta de Organização. Veja `BACKEND.md`.
