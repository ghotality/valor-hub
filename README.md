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

[![Painel do Valor HUB com quatro contas, heróis em pixel art, níveis, poder, fase da campanha e ganhos por hora](docs/valor-hub.png)](docs/valor-hub.png)

<p align="center">
  <sub>Prévia com equipes e valores de exemplo. Clique na imagem para ampliar.</sub>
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
| Resgatar um código | No **HUB**, clique no presente ao lado do Discord, digite um código e clique em **Resgatar**. Confira o resultado de cada conta em jogo e retire os prêmios no Correio. |
| Recarregar uma página | Clique na seta circular **↻** da conta desejada. |
| Fechar uma conta | Clique no **×** da linha. Use **Reabrir conta** para voltar ao mesmo perfil. |
| Acompanhar as novidades | Clique em **Discord** no canto superior direito do HUB para entrar na comunidade. |

> [!TIP]
> **4/4** significa que as quatro contas estão em jogo. O ponto verde indica uma conta em jogo. O cinza indica uma conta fora do jogo ou fechada, o amarelo indica carregamento e o vermelho sinaliza falha ao carregar.

## Indicadores

O painel consulta os dados disponíveis a cada dois segundos. Você pode ver em que fase cada equipe está, comparar o ritmo de ganho e conferir quanto espaço resta no inventário.

| No painel | O que mostra |
| --- | --- |
| 👑 **Rei e equipe** | Nível do rei, poder total e heróis em campo. O raio ⚡ ao lado do nível de cada herói indica o poder individual. |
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

Feche o HUB, baixe a versão mais recente e extraia o ZIP. Substitua o **Valor HUB.exe** antigo pelo novo. No mesmo usuário do Windows, o HUB volta a usar os quatro perfis salvos. Se o jogo expirar uma sessão, entre novamente naquela conta.

</details>

---

<p align="center">
  <sub>Valor HUB é um projeto independente da comunidade de <a href="https://valoridle.com.br/">Valor Idle</a>.</sub>
</p>
