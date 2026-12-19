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
| Comparar fases | Em **Menu → Melhor fase de farm**, escolha a conta e compare as estimativas de **XP**, **Ouro** ou **Baús** por hora. |
| Resgatar um código | Abra **Menu → Resgatar códigos**, digite um código e clique em **Resgatar**. Confira o resultado de cada conta em jogo e retire os prêmios no Correio. |
| Atualizar o HUB | Abra **Menu → Atualizações** para ver a versão instalada, verificar se há novidades ou mudar a preferência de download. |
| Recarregar uma página | Clique na seta circular **↻** da conta desejada. |
| Fechar uma conta | Clique no **×** da linha. Use **Reabrir conta** para voltar ao mesmo perfil. |
| Acompanhar as novidades | Clique em **Discord** no canto superior direito do HUB para entrar na comunidade. |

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

- **XP/h** usa a média de EXP por minuto exibida pelo jogo, multiplicada por 60.
- **Ouro/h** usa a média de ouro de combate por segundo do último save, multiplicada por 3.600.
- **Campanha salva** mostra a última fase gravada. As taxas são médias históricas dessa fase e aparecem a partir de 30 segundos de registro.

**Medindo…** indica que o jogo ainda está calculando a média. Um traço **—** indica que o dado está indisponível.

</details>

<details>
<summary><strong>Como o HUB recomenda uma fase de farm?</strong></summary>

Ao abrir **Melhor fase de farm**, o HUB simula todas as fases liberadas com a equipe de cada conta. Ele começa com cinco lutas por fase e chega a 20 na fase atual e nas melhores candidatas. Fases com pelo menos 80% de vitórias têm prioridade.

As estimativas incluem o tempo das derrotas, os bônus de combate, a redução de XP em fases antigas e os intervalos entre baús. Prêmios da primeira vitória ficam de fora. Os ganhos reais podem variar. Use **Recalcular** depois de trocar de equipe ou liberar novas fases.

Simular não muda a partida. Ao clicar em **Farmar na fase**, o HUB seleciona a fase no mapa e desmarca **Avançar sozinho** apenas na conta escolhida. Para retomar o avanço, marque a opção de novo no mapa.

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
