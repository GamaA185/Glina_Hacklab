# Telas no Figma

São 16 telas do site, em computador (1280 px) e celular (390 px). Textos e formas são editáveis.

**Todas as telas, com navegação.** No Figma Desktop, abra um arquivo e vá em Plugins, Development, Import plugin from manifest. Escolha o `manifest.json` desta pasta e execute **Quanto vira em dólar?**. As telas entram à direita do que já existe na página.

**Uma tela só.** Arraste o SVG da pasta `telas` para o Figma.

**Depois de mudar o site**, rode `node scripts/exportar-figma.mjs` na raiz do projeto. Precisa do Chrome ou do Edge instalado.
