// Os frames usam as medidas da interface renderizada e textos nativos do Figma.
figma.showUI(__html__, { visible: false });
figma.ui.onmessage = async function (dados) {
  const fontes = await figma.listAvailableFontsAsync();
  const carregadas = new Map();
  const imagens = new Map();
  const links = [];
  const destinos = new Map();
  const rgb = function (hex) {
    const n = parseInt(hex.slice(1),16);
    return {r:((n>>16)&255)/255,g:((n>>8)&255)/255,b:(n&255)/255};
  };
  const tinta = function (hex) { return [{type:"SOLID",color:rgb(hex)}]; };
  function fonte(d) {
    const chave=d.peso+"/"+Boolean(d.redonda);
    if (carregadas.has(chave)) return carregadas.get(chave);
    const familias = (d.redonda?["Arial Rounded MT Bold","Nunito"]:[]).concat(["Segoe UI","Inter","Roboto","Arial"]);
    const estilos = d.peso>=740 ? ["Bold","SemiBold","Semi Bold","Medium","Regular"] :
      d.peso>=600 ? ["SemiBold","Semi Bold","Medium","Bold","Regular"] : ["Regular","Book","Medium"];
    let encontrada;
    for (const familia of familias) {
      for (const estilo of estilos) {
        encontrada = fontes.find(function(e){return e.fontName.family===familia && e.fontName.style===estilo;});
        if (encontrada)break;
      }
      if(encontrada)break;
    }
    if(!encontrada)encontrada=fontes[0];
    const tarefa=figma.loadFontAsync(encontrada.fontName).then(function(){return encontrada.fontName;});
    carregadas.set(chave,tarefa);return tarefa;
  }
  function posicionar(no,d,pai,origem) {
    pai.appendChild(no);no.name=d.nome;
    no.x=d.x-origem.x;no.y=d.y-origem.y;
  }
  function bordas(node,d) {
    if(!d.bordas)return;
    const mod=d.bordas.find(function(b){return b;});
    node.strokes=tinta(mod.cor);
    node.strokeAlign="INSIDE";
    node.strokeTopWeight=d.bordas[0]?d.bordas[0].esp:0;
    node.strokeRightWeight=d.bordas[1]?d.bordas[1].esp:0;
    node.strokeBottomWeight=d.bordas[2]?d.bordas[2].esp:0;
    node.strokeLeftWeight=d.bordas[3]?d.bordas[3].esp:0;
    if(mod.tracejado && d.bordas.every(function(b){return b && b.esp===mod.esp;}))node.dashPattern=[3,3];
  }
  async function montar(d,pai,origem,largura) {
    let no;
    if(d.tipo==="texto"){
      no=figma.createText();posicionar(no,d,pai,origem);no.fontName=await fonte(d);
      no.fontSize=d.tam;no.characters=d.texto;no.fills=tinta(d.cor||"#16323d");
      no.letterSpacing={value:d.espaco||0,unit:"PIXELS"};
      if(d.sublinhado)no.textDecoration="UNDERLINE";
      no.y+=(d.h-no.height)/2;
    } else if(d.tipo==="vetor"){
      no=figma.createNodeFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="'+d.w+'" height="'+d.h+'" viewBox="'+d.caixaSvg+'"><g fill="none" stroke="'+d.cor+'" stroke-width="21" stroke-linecap="round" stroke-linejoin="round">'+d.dentro+'</g></svg>');
      no.clipsContent=false;posicionar(no,d,pai,origem);
    } else if(d.tipo==="curva"){
      const pontos=d.pontos.map(function(p){return (p[0]*d.w/100)+","+(p[1]*d.h/100);}).join(" ");
      const forma=d.esp?'<polyline fill="none" stroke="'+d.cor+'" stroke-width="'+d.esp+'" points="'+pontos+'"/>':'<polygon fill="'+d.cor+'" points="'+pontos+'"/>';
      no=figma.createNodeFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="'+d.w+'" height="'+d.h+'">'+forma+'</svg>');
      no.clipsContent=false;posicionar(no,d,pai,origem);
    } else if(d.tipo==="imagem"){
      no=figma.createRectangle();posicionar(no,d,pai,origem);no.resize(d.w,d.h);
      if(!imagens.has(d.arquivo))imagens.set(d.arquivo,figma.createImage(figma.base64Decode(dados.imagens[d.arquivo])).hash);
      no.fills=[{type:"IMAGE",scaleMode:"FIT",imageHash:imagens.get(d.arquivo)}];
    } else {
      no=figma.createFrame();posicionar(no,d,pai,origem);
      no.resize(Math.max(.01,d.w),Math.max(.01,d.h));no.fills=d.fundo?tinta(d.fundo):[];
      no.cornerRadius=d.raio||0;no.clipsContent=Boolean(d.recorta);bordas(no,d);
      for(const filho of d.filhos)await montar(filho,no,d,largura);
    }
    if(d.ir)links.push({no:no,destino:largura+"-"+d.ir});
    return no;
  }
  try {
    const pagina=figma.currentPage;
    const xInicial=pagina.children.reduce(function(max,no){return Math.max(max,no.x+no.width);},-80)+80;
    let y=0;
    for(const largura of [1280,390]){
      let x=xInicial,altura=0;
      for(const t of dados.telas.filter(function(item){return item.w===largura;})){
        const tela=figma.createFrame();pagina.appendChild(tela);
        tela.name=(largura===390?"Celular / ":"Desktop / ")+t.nome;tela.x=x;tela.y=y;tela.resize(t.w,t.h);
        tela.fills=tinta(t.fundo);tela.clipsContent=true;
        destinos.set(largura+"-"+t.id,tela);
        for(const grupo of t.grupos) await montar(grupo,tela,{x:0,y:0},largura);
        x+=t.w+64;altura=Math.max(altura,t.h);
      }
      y+=altura+100;
    }
    for(const item of links){
      const destino=destinos.get(item.destino);
      if(destino)await item.no.setReactionsAsync([{trigger:{type:"ON_CLICK"},actions:[{
        type:"NODE",destinationId:destino.id,navigation:"NAVIGATE",transition:null,preserveScrollPosition:false
      }]}]);
    }
    const inicio=destinos.get("1280-recibo");
    figma.currentPage.selection=[inicio];figma.viewport.scrollAndZoomIntoView([inicio]);
    figma.closePlugin("Telas importadas. Textos, formas e navegação são editáveis.");
  } catch(e){figma.closePlugin("A importação foi interrompida: "+e.message);}
};
