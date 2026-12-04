# Quanto vira em dólar?

Projeto para o Desafio 02 do HackLab Glina 2026. A pessoa informa quanto quer investir em reais e vê quantas cotas recebe, quanto paga em cada etapa e onde fica a sobra.

**[Abrir o site](https://gamaa185.github.io/Glina_Hacklab/src/web/)**, sem cadastro e sem instalar nada.

## O que o site faz

- **Recibo completo na abertura.** Cinco etapas (IOF simulado, câmbio, spread, taxa e arredondamento), cada uma com o valor antes, o valor depois e uma frase da Lina.
- **100 massinhas.** O dinheiro vira 100 massinhas. O recibo mostra quantas viraram cotas, quantas sobraram e quantas cada custo levou.
- **Números de massinha.** O resultado é modelado em rolinhos de massinha, desenhados no próprio site.
- **História em 5 telas.** A Lina conta o caminho do dinheiro com os números da própria simulação.
- **Outro dia e outra instituição.** Mostra o que muda quando o dólar, o spread ou a taxa mudam.
- **Agora explica você.** Três perguntas para saber se a pessoa entendeu o recibo.
- **Carteira Buyiticoinn.** Depois do recibo, dá para simular o Pix, guardar as cotas e testar o resgate.
- **Confira a conta.** Tabela de parâmetros, memória de cálculo, planilha e documentos fictícios.

## Como abrir

Sem instalar nada: abra `simulador-glina.html` com dois cliques. Funciona sem internet.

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

Ordem da conta na compra: o IOF simulado sai do valor em reais; o restante é trocado pelo dólar com spread; a taxa fixa sai em dólar; o que fica compra cotas inteiras. A sobra continua em dólar, no nome da pessoa. Os parâmetros estão em `src/web/dados/parametros-v1.json`.

## Testes

```powershell
node --test
node scripts/conferir-tela.mjs
```

O primeiro comando confere as contas (32 testes). O segundo usa o site no Chrome ou no Edge, do recibo ao resgate, em quatro larguras de tela (23 verificações). Use Node 22 ou mais novo.

Depois de mudar o site, rode também:

```powershell
node scripts/gerar-offline.mjs
node scripts/exportar-figma.mjs
```

O teste com uma pessoa que nunca investiu **ainda não foi feito**. O roteiro está em `docs/teste-com-pessoa.md`.

## Vídeo

O vídeo pitch tem 2 min 32 s e está na página do projeto no HackLab Glina. Foi montado com o Remotion.

## Tecnologias e componentes de terceiros

HTML, CSS e JavaScript, sem framework e sem servidor. As fontes são as do próprio aparelho, e os números de massinha são vetores do projeto.

| Componente | Uso | Licença |
|---|---|---|
| decimal.js 10.6.0 | Contas com decimais exatos | MIT, em `src/web/vendor` |
| Lina | Mascote | Kit oficial do HackLab Glina, com avisos em `src/web/assets/lina` |

## Dados fictícios

São inventados: IOF de 1%, spreads, taxas, preço da cota, os 30 dias de câmbio, as instituições Ipê, Farol e Aurora, a Buyiticoinn, o Pix, a trajetória de 12 meses e os documentos de Pessoa Alfa e Pessoa Beta. O projeto não usa dados pessoais. O que a pessoa escreve no desafio não sai da página, e a carteira fica só no navegador dela.

## Limitações

- As taxas e o imposto são didáticos. O resultado não serve para decidir um investimento.
- O resgate usa hipóteses da equipe, porque o kit do desafio só define a compra.
- Só há cotas inteiras.
- O cenário de 12 meses termina 25% acima por escolha da equipe. Uma cota de verdade pode cair.
- Receber os documentos fictícios não confirma a identidade de ninguém.
- Apagar os dados do navegador apaga a carteira.

## Uso de IA

- **Codex (OpenAI):** planejamento, motor de cálculo, comparação entre instituições, recibos de compra e resgate, planilha de conferência e documentos fictícios.
- **GitHub Copilot, no Visual Studio Code:** escrita e revisão de código, análise da estrutura do projeto e ajustes na interface.
- **Claude Code (Anthropic):** revisão da versão anterior, código da interface atual, textos, testes automáticos e exportação para o Figma.

O simulador não usa IA para calcular nem para responder.

## Licença e créditos

Projeto de integrantes da for_code, liga de programação da Escola de Química da UFRJ, para o HackLab Glina 2026.

O código está público para a avaliação do evento e não tem licença de código aberto. Os direitos seguem o item 13 do edital. Os componentes de terceiros mantêm as próprias licenças, listadas em "Tecnologias e componentes de terceiros".
