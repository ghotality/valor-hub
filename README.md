<p align="center">
  <img src="icons/valor-hub-red.png" width="88" alt="">
</p>

<h1 align="center">Valor HUB</h1>

<p align="center">
  <strong>Quatro contas de <a href="https://valoridle.com.br/">Valor Idle</a> em uma única janela.</strong><br>
  Compare as equipes, acompanhe a campanha e troque de conta sem recarregar o jogo.
</p>

<p align="center">
  <a href="https://github.com/ghotality/valor-hub/releases/latest/download/Valor-HUB-Windows-x64.zip"><strong>⬇️ Baixar Valor HUB para Windows (64 bits)</strong></a><br>
  <sub>Versão portátil em ZIP · É só extrair e abrir</sub>
</p>

<p align="center">
  <a href="#como-instalar">Como instalar</a> ·
  <a href="#como-jogar">Como jogar</a> ·
  <a href="#indicadores">Indicadores</a> ·
  <a href="#dúvidas-frequentes">Dúvidas frequentes</a> ·
  <a href="https://discord.gg/Vjaws9aVH2">Discord</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/valor-hub-escuro.png">
  <img src="docs/valor-hub.png" alt="Quatro contas no Valor HUB com heróis em pixel art, níveis, poder, campanha e ganhos por hora">
</picture>

<p align="center">
  <sub>Equipes e valores de exemplo · <a href="docs/valor-hub.png">Tema claro</a> · <a href="docs/valor-hub-escuro.png">Tema escuro</a></sub>
</p>

## Como instalar

1. [**Baixe o ZIP do Valor HUB**](https://github.com/ghotality/valor-hub/releases/latest/download/Valor-HUB-Windows-x64.zip).
2. Clique com o botão direito no arquivo baixado e escolha **Extrair tudo → Extrair**.
3. Abra a pasta extraída, dê dois cliques em **Valor HUB.exe** e aguarde alguns segundos.

O HUB já vem pronto para usar. Você só precisa de **Windows 10 ou 11 (x64)** e internet para jogar.

> [!TIP]
> Quer abrir o HUB direto pela área de trabalho? Mova o **Valor HUB.exe** para lá. Depois de extrair, pode apagar o ZIP.

## Como jogar

O HUB abre as quatro abas ao iniciar. Na primeira vez, clique em **Entrar** e faça login nas contas que quiser usar. Nas próximas aberturas, o HUB entra sozinho quando o jogo reconhece a sessão e libera a entrada. Se a sessão expirar, faça login novamente naquela aba.

| Objetivo | Controle |
| --- | --- |
| Jogar em uma conta | Clique na linha da conta, em **Ver conta** ou na aba correspondente. |
| Comparar as quatro contas | Clique em **HUB**. As páginas continuam abertas em segundo plano. |
| Trocar o tema | Clique na lua ou no sol ao lado do Discord. O HUB lembra sua escolha ao reabrir. |
| Configurar automações | Abra **Menu → Automações**, escolha a conta e ligue as opções desejadas. Contas com VIP ativo também podem abrir baús automaticamente. |
| Reduzir o uso de recursos | Ative **Menu → Modo Ultra Leve**. A opção vale para as quatro contas e fica salva no HUB. |
| Resgatar um código | Abra **Menu → Resgatar códigos**, digite um código e clique em **Resgatar**. Confira o resultado de cada conta em jogo e retire os prêmios no Correio. |
| Atualizar o HUB | Abra **Menu → Atualizações** para ver a versão instalada, verificar se há novidades ou mudar a preferência de download. |
| Recarregar uma página | Clique na seta circular **↻** da conta desejada. |
| Fechar uma conta | Clique no **×** da linha. Use **Reabrir conta** para voltar ao mesmo perfil. |
| Acompanhar as novidades | Clique em **Discord** no canto superior direito do HUB para entrar na comunidade. |
| Acompanhar o farm fora de casa | Abra **Menu → Vincular Discord → Gerar código**. Use `/conectar` com esse código no servidor do HUB. Deixe o HUB aberto no PC e use `/contas` pelo celular para conferir a fase, o XP por hora e os recursos de cada conta. O cartão fica visível para todos no canal. |

> [!TIP]
> **4/4** significa que as quatro contas estão em jogo. O ponto verde indica uma conta em jogo. O cinza indica uma conta fora do jogo ou fechada, o amarelo indica carregamento e o vermelho sinaliza falha ao carregar.

## Indicadores

O painel consulta os dados disponíveis a cada dois segundos. Você pode ver em que fase cada equipe está, comparar o ritmo de ganho e conferir quanto espaço resta no inventário.

| No painel | O que mostra |
| --- | --- |
| 👑 **Rei e equipe** | O nível do rei fica junto ao perfil. Nos cartões dos heróis, a faixa lateral indica a raridade e o raio ⚡ identifica o poder individual. |
| 🗺️ **Atividade** | Batalha atual. Na campanha, inclui mundo, dificuldade e fase. |
| 📈 **XP/h e Ouro/h** | Estimativas de experiência e ouro de combate por hora. Compras e vendas ficam fora do cálculo. |
| 💎 **Recursos** | Ouro, diamantes, fragmentos e espaço ocupado no inventário. |
| 📦 **Baús e ovos** | Baús comuns e de masmorra, além dos ovos comuns da bandeja. Abra **Pets** na conta para incluir os ovos raros e os das incubadoras. |

<details>
<summary><strong>Como o HUB calcula as taxas por hora?</strong></summary>

- **XP/h** usa a média de EXP por minuto exibida pelo jogo, multiplicada por 60. Após pelo menos cinco minutos de farm estável, o HUB pode mostrar o ritmo medido pelo XP recebido, incluindo o intervalo entre combates. Passe o mouse sobre o valor para conferir a origem.
- **Ouro/h** usa a média de ouro de combate por segundo do último save, multiplicada por 3.600.
- **Campanha salva** mostra a última fase gravada. As taxas são médias históricas dessa fase e aparecem a partir de 30 segundos de registro.

**Medindo…** indica que o jogo ainda está calculando a média. Um traço **—** indica que o dado está indisponível.

</details>

<details>
<summary><strong>O que muda no Modo Ultra Leve?</strong></summary>

Na campanha, a conta visível mostra os heróis e inimigos em pixel art com a vida atual de cada um. O mapa, as animações e os efeitos da luta ficam desligados. Fora da campanha, o HUB mantém a tela do jogo com efeitos reduzidos. Nas contas ocultas, ele silencia o áudio e deixa de desenhar o campo de batalha. Ao minimizar o HUB, isso vale para as quatro contas. O relógio do jogo e as automações continuam ativos.

Os cartões são atualizados a cada quatro segundos enquanto a lista está visível. Ao sair da lista, o HUB pausa a leitura detalhada até você voltar. Desligue a opção para restaurar a qualidade escolhida no jogo. As contas continuam carregadas e o consumo de memória varia de acordo com o computador e o jogo.

</details>

<details>
<summary><strong>Como funcionam as automações?</strong></summary>

As opções começam desligadas e podem ser usadas juntas. Cada aba lembra as escolhas do perfil que está em jogo. Para parar, desligue a opção nessa mesma conta.

- **Equipe, skills e equipamentos** compara formações, combinações de habilidades, itens e pets. Testa o chefe e a fase anterior, considerando vitórias, tempo e sobrevivência. A análise completa roda ao ativar e a cada 10 minutos por conta, quando a campanha permite. Pode usar itens de reservas, respeitando peças fixadas e expedições.
- **Farm inteligente** avança na campanha e, após derrotas, busca XP nas últimas 50 fases e nos chefes das 100 fases anteriores a elas. Prioriza fases com pelo menos 80% de vitórias simuladas. Reavalia o destino a cada cinco minutos quando há tempo útil e usa o XP medido para corrigir estimativas. Também tenta obter o baú de ouro quando a recarga termina. A recompensa depende do jogo.
- **Com as duas opções ligadas**, o HUB pode usar skills, pets e um ídolo de XP temporários. Enquanto farma, testa a próxima tentativa contra o chefe. Ao voltar, recupera a configuração de combate e aplica as melhorias confirmadas. Desligar qualquer uma das duas opções encerra as trocas temporárias assim que a campanha estiver disponível.
- **Reservas contra o chefe** aparece em **Menu → Automações** com a equipe automática ligada, cinco titulares e reservas disponíveis. A comparação usa cópias no mesmo nível (o maior do grupo), com equipamentos, pets e pares de skills otimizados. Depois o HUB mantém os titulares nos níveis reais e testa cada reserva do nível atual até 20 acima da referência. Mostra o primeiro nível estimado com mais vitórias ou, no empate com vitórias, pelo menos 5% menos tempo por vitória. O resultado depende do chefe e da equipe da última análise. O HUB não escala ninguém para treinar, não gasta XP nem pausa o farm. Uma troca real exige aprovação da análise de combate nos níveis atuais.
- **Abrir baús automaticamente (VIP)** usa o botão **Abrir todos** do jogo para baús comuns e de masmorra. Se faltar espaço para as recompensas ou algum tipo de baú estiver em recarga, o HUB aguarda antes de abrir o lote. A opção só funciona com VIP ativo e independe do farm inteligente.
- **Venda automática** fica logo abaixo da abertura de baús VIP. Marque as raridades de **Itens** e **Heróis** separadamente e clique em **Salvar**. Se marcar apenas **Raro** em Itens, o HUB vende só itens raros dos próximos lotes automáticos. Heróis, outras raridades e o que já estava no inventário ficam de fora. A venda é definitiva. Para desligar, clique em **Limpar seleção** e depois em **Salvar**.

</details>

## Dúvidas frequentes

<details>
<summary><strong>Baixei o ZIP e não encontrei o aplicativo. O que faço?</strong></summary>

Use o [link de download do Valor HUB](https://github.com/ghotality/valor-hub/releases/latest/download/Valor-HUB-Windows-x64.zip) e extraia o arquivo **Valor-HUB-Windows-x64.zip**. Se o Windows esconder a extensão `.exe`, procure **Valor HUB** com o ícone do escudo vermelho e o tipo **Aplicativo**.

</details>

<details>
<summary><strong>Por que aparece “Save local”?</strong></summary>

Enquanto o jogo carrega ou aguarda o login, o HUB pode mostrar a última gravação que conseguiu identificar naquele perfil. Os valores podem estar desatualizados. O ponto fica cinza e a conta só entra na contagem quando o jogo mostra os dados da partida.

</details>

<details>
<summary><strong>Onde ficam os meus logins?</strong></summary>

Os perfis ficam no diretório de dados do aplicativo no seu computador, fora da pasta do projeto. O HUB lê a interface do jogo e o save de cada perfil para montar o painel localmente. Mantenha a pasta de dados privada.

</details>

<details>
<summary><strong>Quem consegue ver minhas contas no Discord?</strong></summary>

Só o Discord vinculado pode pedir o cartão. Quando você usa `/contas`, **todos no canal podem ver a imagem** com seu perfil do Discord, equipes, progresso e recursos das contas em jogo. A imagem é gerada no seu PC. Seus logins e saves ficam fora dela.

Em **Menu → Vincular Discord**, a opção **Ocultar nicks no /contas** vem ligada. O cartão mostra **Conta #1** a **Conta #4** e mantém os nomes no painel do PC. Desligue a opção para incluir os nicks do jogo nos próximos cartões. Seu nome e avatar do Discord continuam visíveis.

O código de vínculo é pessoal e vale por cinco minutos. Use-o apenas no campo de `/conectar`. Para interromper novas consultas, abra **Menu → Vincular Discord → Desvincular Discord**. As imagens já publicadas continuam no canal.

</details>

<details>
<summary><strong>Como atualizo o HUB?</strong></summary>

A **atualização automática** vem ligada. Ao abrir e a cada 30 minutos, o HUB procura uma versão estável nova no GitHub e baixa o ZIP em segundo plano. Quando estiver pronto, aparece um aviso no painel. Você pode continuar jogando.

Para instalar, abra **Menu → Atualizações** e clique em **Reiniciar e atualizar**. O HUB troca o executável e abre novamente com os mesmos perfis. Fechar a janela normalmente não instala a atualização.

Se preferir, desative a opção e use **Verificar atualizações** e **Baixar atualização** quando quiser.

**Ainda está na v1.0.2 ou em uma versão anterior?** Faça a primeira atualização manualmente. Feche o HUB, [baixe o ZIP mais recente](https://github.com/ghotality/valor-hub/releases/latest/download/Valor-HUB-Windows-x64.zip) e extraia o novo **Valor HUB.exe** no lugar do antigo. Use a mesma conta do Windows para manter os perfis. Se o jogo expirar uma sessão, entre novamente naquela conta.

</details>

---

<p align="center">
  <sub>Valor HUB é um projeto independente da comunidade de <a href="https://valoridle.com.br/">Valor Idle</a>.</sub>
</p>
