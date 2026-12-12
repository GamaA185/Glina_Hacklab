# Quanto vira em dólar?

Projeto para o Desafio 02 do HackLab Glina 2026. A pessoa informa quanto quer investir em reais e acompanha em 3D quantos dólares e cotas em dólar recebe, quanto paga em cada etapa e onde fica a sobra.

**[Abrir o site](https://gamaa185.github.io/Glina_Hacklab/src/web/)**, sem cadastro e sem instalar nada.

## O que o site faz

- **Abertura interativa em Three.js.** Campo único de aporte ao lado da moeda tátil `R$ ⇄ US$` e massinhas 3D em parallax de mouse (com sombras projetadas em 1/4 da velocidade), já mostrando o resultado em dólar e cotas na hora.
- **Jornada em 5 etapas no próprio scroll.** Ao rolar a página, as 100 massinhas 3D se separam etapa por etapa (IOF simulado, câmbio, spread, taxa fixa e arredondamento em cotas + sobra), avançando ao descer e revertendo suavemente ao subir, acompanhadas pela Lina com animação fluida em 60fps.
- **Recibo completo com números de massinha.** Todas as etapas com o valor antes, o valor depois, custo em reais, frase da Lina e as 100 massinhas fechando centavo a centavo.
- **Outro dia e outra instituição.** Mostra o que muda quando o dólar, o spread ou a taxa mudam.
- **Agora explica você.** Três perguntas para saber se a pessoa entendeu o recibo.
- **Carteira em dólar.** Depois do recibo, dá para simular a compra com Pix ou cartão (crédito à vista ou débito fictícios), guardar as cotas em dólar (com cenário fictício de 12 meses) e testar o resgate.
- **Confira a conta.** Tabela de parâmetros, memória de cálculo, planilha e documentos fictícios de KYC separados dos custos.

## Como abrir

Sem instalar nada: abra `simulador-glina.html` com dois cliques. Funciona sem internet (com Three.js e decimal.js embutidos).

Para mexer no código, rode na pasta do projeto e abra <http://localhost:8000>:

```powershell
py -m http.server 8000 --directory src/web
```

Para publicar na Vercel, use a pasta que contém `vercel.json`.

## Como conferir

| Exemplo, com R$ 10.200 | Dólar | Taxa | Cotas | Custo total | Sobra |
|---|---|---|---|---|---|
| A (kit do desafio) | R$ 5,00 | US$ 10 | 197 | R$ 350,00 | US$ 0,00 |
| B (kit do desafio) | R$ 5,50 | US$ 10 | 179 | R$ 355,00 | US$ 0,00 |
| C (criado pela equipe) | R$ 5,00 | US$ 15 | 196 | R$ 375,00 | US$ 5,00 |

Os três exemplos têm botões em **Confira a conta**. A planilha chega aos mesmos números com fórmulas próprias.

Ordem da conta na compra: o IOF simulado sai do valor em reais; o restante é trocado pelo dólar com spread; a taxa fixa sai em dólar; o que fica compra cotas inteiras em dólar. A sobra continua em dólar, no nome da pessoa. Os parâmetros estão em `src/web/dados/parametros-v1.json`.

## Testes

```powershell
node --test
node scripts/conferir-tela.mjs
```

O primeiro comando confere as contas (33 testes). O segundo usa o site no Chrome ou no Edge, do hero 3D e jornada no scroll até a carteira em dólar (Pix e cartão simulados) e o resgate, em quatro larguras de tela (25 verificações). Use Node 22 ou mais novo.

Depois de mudar o site, rode também:

```powershell
node scripts/gerar-offline.mjs
```

O teste com uma pessoa que nunca investiu **ainda não foi feito**. O roteiro está em `docs/teste-com-pessoa.md`.

## Vídeo

O vídeo pitch tem 2 min 32 s e está na página do projeto no HackLab Glina. Foi montado com o Remotion.

## Tecnologias e componentes de terceiros

HTML, CSS e JavaScript em módulos ES, sem framework e sem servidor. As fontes são as do próprio aparelho, e os números de massinha são vetores do projeto.

| Componente | Uso | Licença |
|---|---|---|
| Three.js 0.187.0 | Cena 3D interativa (moeda e 100 massinhas no scroll) | MIT, em `src/web/vendor/three-0.187.0` |
| decimal.js 10.6.0 | Contas com decimais exatos | MIT, em `src/web/vendor/decimal.js-10.6.0` |
| Lina | Mascote | Kit oficial do HackLab Glina, com avisos em `src/web/assets/lina` |

## Dados fictícios

São inventados: IOF de 1%, spreads, taxas, preço da cota em dólar, os 30 dias de câmbio, as instituições Ipê, Farol e Aurora, o Pix e o cartão simulados, a trajetória de 12 meses e os documentos de Pessoa Alfa e Pessoa Beta. O projeto não usa dados pessoais. O que a pessoa escreve no desafio não sai da página, e a carteira fica só no navegador dela.

## Limitações

- As taxas e o imposto são didáticos. O resultado não serve para decidir um investimento.
- O resgate usa hipóteses da equipe, porque o kit do desafio só define a compra.
- Só há cotas inteiras em dólar.
- O cenário de 12 meses termina 25% acima por escolha da equipe. Uma cota em dólar de verdade pode cair.
- Receber os documentos fictícios não confirma a identidade de ninguém.
- Apagar os dados do navegador apaga a carteira.

## Uso de IA

- **Codex (OpenAI):** planejamento, motor de cálculo, comparação entre instituições, recibos de compra e resgate, planilha de conferência e documentos fictícios.
- **GitHub Copilot, no Visual Studio Code:** escrita e revisão de código, análise da estrutura do projeto e ajustes na interface.
- **Claude Code (Anthropic):** revisão da versão anterior, interface, textos, testes automáticos e exportação para o Figma.
- **Antigravity (Google DeepMind):** implementação da cena Three.js em massinha 3D, jornada de scrollytelling em 5 etapas, parallax de mouse com sombras projetadas e reformulação da carteira para cotas em dólar.

O simulador não usa IA para calcular nem para responder.

## Licença e créditos

Projeto de integrantes da for_code, liga de programação da Escola de Química da UFRJ, para o HackLab Glina 2026.

O código está público para a avaliação do evento e não tem licença de código aberto. Os direitos seguem o item 13 do edital. Os componentes de terceiros mantêm as próprias licenças, listadas em "Tecnologias e componentes de terceiros".
