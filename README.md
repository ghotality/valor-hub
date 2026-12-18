<p align="center">
  <img src="icons/valor-hub-red.png" width="88" alt="">
</p>

<h1 align="center">Valor HUB</h1>

<p align="center">
  <strong>Quatro contas de <a href="https://valoridle.com.br/">Valor Idle</a> em uma única janela.</strong><br>
  Compare as equipes, acompanhe a campanha e troque de conta sem recarregar o jogo.
</p>

<p align="center">
  <a href="#como-instalar">Como instalar</a> ·
  <a href="#como-jogar">Como jogar</a> ·
  <a href="#indicadores">Indicadores</a> ·
  <a href="#dúvidas-frequentes">Dúvidas frequentes</a>
</p>

[![Painel do Valor HUB com quatro contas, heróis em pixel art, níveis, poder, fase da campanha e ganhos por hora](docs/valor-hub.png)](docs/valor-hub.png)

<p align="center">
  <sub>Prévia com equipes e valores de exemplo. Clique na imagem para ampliar.</sub>
</p>

## Como instalar

Você precisa de um PC com **Windows** e acesso à internet.

1. **Instale o [Node.js LTS](https://nodejs.org/pt/download)** com as opções padrão, incluindo o npm.
2. **Baixe o projeto.** No topo da página do repositório, clique em **Code → Download ZIP**.
3. **Extraia o ZIP.** Clique com o botão direito no arquivo baixado e escolha **Extrair tudo**.
4. **Abra a pasta extraída** e dê dois cliques em **`Valor HUB.bat`**.

Na primeira abertura, o atalho baixa os componentes necessários. Aguarde a janela do HUB aparecer. Nas próximas vezes, basta abrir o mesmo arquivo.

## Como jogar

O HUB abre as quatro abas ao iniciar. Cada uma tem seu próprio perfil. Na primeira vez, selecione **Conta 1**, entre no jogo e repita o processo nas outras abas que quiser usar.

| Objetivo | Controle |
| --- | --- |
| Jogar em uma conta | Clique na linha da conta, em **Ver conta** ou na aba correspondente. |
| Comparar as quatro contas | Clique em **HUB**. As páginas continuam abertas em segundo plano. |
| Recarregar uma página | Clique na seta circular **↻** da conta desejada. |
| Fechar uma conta | Clique no **×** da linha. Use **Reabrir conta** para voltar ao mesmo perfil. |

> [!TIP]
> **4/4** significa que as quatro páginas carregaram. Se uma delas ainda pedir login, entre pela aba correspondente.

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
<summary><strong>O que fazer se o HUB não abrir?</strong></summary>

Confira se extraiu a pasta inteira e se o arquivo `Valor HUB.bat` está ao lado das pastas `app` e `icons`. Se o Windows disser que não reconhece o comando `npm`, reinstale o Node.js com o npm e abra o atalho novamente.

</details>

<details>
<summary><strong>Por que aparece “Save local”?</strong></summary>

Enquanto o jogo carrega ou aguarda o login, o HUB pode mostrar a última gravação que conseguiu identificar naquele perfil. Os valores podem estar desatualizados. Abra a aba da conta para conferir o estado atual no jogo.

</details>

<details>
<summary><strong>Onde ficam os meus logins?</strong></summary>

Os perfis ficam no diretório de dados do aplicativo no seu computador, fora da pasta do projeto. O HUB lê a interface do jogo e o save de cada perfil para montar o painel localmente. Mantenha a pasta de dados privada.

</details>

<details>
<summary><strong>Como executar pelo terminal e testar?</strong></summary>

Abra o terminal na pasta `app` e execute um comando por vez.

**Instalar as dependências**

```sh
npm ci
```

**Abrir o HUB**

```sh
npm start
```

Use `npm start -- --start-inactive` para abrir a janela sem tirar o foco do aplicativo atual.

**Testar o painel com quatro perfis fictícios**

```sh
npm test
```

O teste verifica o isolamento das sessões, os controles e o layout sem acessar o jogo. Para gerar capturas com os dados de teste, execute `node tests/manual-desktop.cjs --preview` na raiz do projeto. O terminal informa onde as imagens foram salvas.

</details>

---

<p align="center">
  <sub>Valor HUB é um projeto independente da comunidade de <a href="https://valoridle.com.br/">Valor Idle</a>.</sub>
</p>
