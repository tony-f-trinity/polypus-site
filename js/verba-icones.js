/* Polypus · Hit Delights — cliparts em preto e branco para ilustrar os produtos.
   Desenhos em traço, numa grade de 24×24, com a cor do texto (currentColor): ficam pretos no
   tema claro e brancos no escuro. Cada ícone tem palavras-chave para a sugestão automática a
   partir do nome do produto. No CSV o produto guarda só "icone:<id>". */

const TODOS = [
  { id: 'casa', rotulo: 'Casa', palavras: ['casa', 'aluguel', 'moradia', 'lar', 'condominio', 'iptu', 'hipoteca'], svg: '<path d="M3 11l9-7 9 7"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>' },
  { id: 'predio', rotulo: 'Prédio', palavras: ['predio', 'apartamento', 'escritorio', 'empresa', 'condominio'], svg: '<rect x="5" y="3" width="14" height="18"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M11 21v-3h2v3"/>' },
  { id: 'lampada', rotulo: 'Luz', palavras: ['luz', 'energia', 'eletrica', 'lampada', 'eletricidade', 'ideia'], svg: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>' },
  { id: 'agua', rotulo: 'Água', palavras: ['agua', 'saneamento', 'esgoto', 'galao'], svg: '<path d="M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11z"/><path d="M9.5 14.5A2.5 2.5 0 0 0 12 17"/>' },
  { id: 'gas', rotulo: 'Gás', palavras: ['gas', 'botijao', 'fogo', 'aquecimento'], svg: '<path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .3 2 1.2 3 2.5 3.5C11 9 11.5 6 12 3z"/>' },
  { id: 'wifi', rotulo: 'Internet', palavras: ['internet', 'wifi', 'banda', 'provedor', 'fibra', 'rede'], svg: '<path d="M2.5 9a14 14 0 0 1 19 0"/><path d="M5.5 12.5a9.5 9.5 0 0 1 13 0"/><path d="M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/>' },
  { id: 'celular', rotulo: 'Celular', palavras: ['celular', 'telefone', 'smartphone', 'iphone', 'plano', 'chip'], svg: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>' },
  { id: 'computador', rotulo: 'Computador', palavras: ['computador', 'notebook', 'laptop', 'pc', 'monitor'], svg: '<rect x="4" y="5" width="16" height="11" rx="1"/><path d="M2 19h20"/>' },
  { id: 'tv', rotulo: 'TV / streaming', palavras: ['tv', 'televisao', 'streaming', 'netflix', 'assinatura', 'filme', 'serie'], svg: '<rect x="3" y="6" width="18" height="12" rx="1"/><path d="M8 21h8M9 2.5l3 3.5 3-3.5"/><path d="M10.5 10v4l3.5-2z"/>' },
  { id: 'fone', rotulo: 'Fone', palavras: ['fone', 'headphone', 'headset', 'audio', 'som'], svg: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1"/><rect x="17" y="14" width="4" height="6" rx="1"/>' },
  { id: 'carrinho', rotulo: 'Mercado', palavras: ['mercado', 'supermercado', 'compras', 'feira', 'carrinho', 'atacado'], svg: '<path d="M3 4h2.5l2.2 10.5h10.5L20.5 7H6.6"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>' },
  { id: 'comida', rotulo: 'Comida', palavras: ['comida', 'restaurante', 'almoco', 'jantar', 'lanche', 'delivery', 'ifood', 'refeicao'], svg: '<path d="M5 3v5a2 2 0 0 0 4 0V3M7 3v18"/><path d="M17 21V3c-2 1.5-3 4-3 7v3h3"/>' },
  { id: 'cafe', rotulo: 'Café', palavras: ['cafe', 'padaria', 'cafeteira', 'cha'], svg: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5h-2"/><path d="M8 3c-.8 1 .8 2 0 3M12 3c-.8 1 .8 2 0 3"/><path d="M3 21h15"/>' },
  { id: 'remedio', rotulo: 'Remédio', palavras: ['remedio', 'farmacia', 'medicamento', 'vitamina', 'drogaria'], svg: '<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M9.5 9.5l5 5"/>' },
  { id: 'saude', rotulo: 'Saúde', palavras: ['saude', 'medico', 'consulta', 'plano de saude', 'hospital', 'exame', 'terapia', 'dentista'], svg: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/><path d="M7 12h2.5l1.5-2.5 2 4.5 1.5-2H17"/>' },
  { id: 'haltere', rotulo: 'Academia', palavras: ['academia', 'treino', 'musculacao', 'ginastica', 'crossfit', 'esporte', 'personal'], svg: '<rect x="5" y="6" width="3" height="12" rx="1"/><rect x="16" y="6" width="3" height="12" rx="1"/><path d="M8 12h8M3 9.5v5M21 9.5v5"/>' },
  { id: 'tenis', rotulo: 'Tênis / calçado', palavras: ['tenis', 'calcado', 'corrida'], svg: '<path d="M3 17v-6.5L7 9l2.5 2.5c1.5 1 3.5 1.2 5 1.6 3 .8 6 1.6 6 3.9v1z"/><path d="M3 20h18"/><path d="M10 12.5l1-1.5M12.5 13.2l1-1.5"/>' },
  { id: 'camiseta', rotulo: 'Roupa', palavras: ['roupa', 'camiseta', 'camisa', 'calca', 'vestido', 'blusa', 'uniforme'], svg: '<path d="M8 3L3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z"/>' },
  { id: 'aviao', rotulo: 'Viagem', palavras: ['viagem', 'passagem', 'aviao', 'ferias', 'voo', 'hotel', 'turismo'], svg: '<path d="M2.5 13.5l7-1.5 5-8.5h2.5L15 12l5-1 1.5-2H23l-1.5 4.5L23 18h-1.5L20 16l-5-1 2 8.5h-2.5l-5-8.5-7-1.5z" transform="scale(.92) translate(1 0)"/>' },
  { id: 'mala', rotulo: 'Mala', palavras: ['mala', 'bagagem', 'viagem'], svg: '<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M9 7V4.5h6V7M9 7v13M15 7v13"/>' },
  { id: 'carro', rotulo: 'Carro', palavras: ['carro', 'veiculo', 'ipva', 'seguro', 'mecanico', 'revisao', 'oficina', 'estacionamento'], svg: '<path d="M4.5 13l1.7-4.5A2 2 0 0 1 8.1 7h7.8a2 2 0 0 1 1.9 1.5L19.5 13"/><rect x="3" y="13" width="18" height="5" rx="1"/><path d="M6 18v2M18 18v2"/><circle cx="7" cy="15.5" r=".8"/><circle cx="17" cy="15.5" r=".8"/>' },
  { id: 'onibus', rotulo: 'Transporte', palavras: ['onibus', 'transporte', 'metro', 'passe', 'trem', 'uber', 'taxi', 'bilhete'], svg: '<rect x="4" y="3" width="16" height="15" rx="2"/><path d="M4 11h16M8 21v-3M16 21v-3"/><circle cx="8" cy="14.5" r="1"/><circle cx="16" cy="14.5" r="1"/>' },
  { id: 'bicicleta', rotulo: 'Bicicleta', palavras: ['bicicleta', 'bike', 'pedal', 'ciclismo'], svg: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-7h5l3 7M10 9l3 7H6M13.5 6H16l-1 3"/>' },
  { id: 'combustivel', rotulo: 'Combustível', palavras: ['combustivel', 'gasolina', 'etanol', 'diesel', 'posto', 'abastecer'], svg: '<rect x="4" y="3" width="10" height="18" rx="1"/><path d="M4 10h10M14 8l3 2v8a1.5 1.5 0 0 0 3 0V8l-2-3"/><path d="M2.5 21h13"/>' },
  { id: 'ferramentas', rotulo: 'Ferramentas / obra', palavras: ['ferramenta', 'obra', 'mao de obra', 'conserto', 'manutencao', 'reparo', 'reforma', 'pedreiro', 'eletricista', 'encanador'], svg: '<path d="M15 4a5 5 0 0 0-4.6 6.9l-6.9 6.9a1.9 1.9 0 0 0 2.7 2.7l6.9-6.9A5 5 0 0 0 20 9l-3 1.5-2.5-2.5L16 5z"/>' },
  { id: 'piso', rotulo: 'Piso / revestimento', palavras: ['piso', 'azulejo', 'revestimento', 'porcelanato', 'ceramica', 'tijolo', 'parede'], svg: '<rect x="3" y="3" width="18" height="18"/><path d="M3 9h18M3 15h18M9 3v6M15 9v6M9 15v6"/>' },
  { id: 'pintura', rotulo: 'Pintura', palavras: ['pintura', 'tinta', 'pintor', 'rolo', 'pincel'], svg: '<rect x="4" y="3" width="14" height="6" rx="1"/><path d="M18 6h2v5h-8v3"/><rect x="10.5" y="14" width="3" height="7" rx="1"/>' },
  { id: 'torneira', rotulo: 'Louças e metais', palavras: ['torneira', 'louca', 'metais', 'pia', 'chuveiro', 'banheiro', 'vaso', 'encanamento'], svg: '<path d="M3 9h10a4 4 0 0 1 4 4v1.5h-3V13a1 1 0 0 0-1-1H3z"/><path d="M8 9V6M5.5 6h5"/><path d="M15.5 17.5v1M15.5 20.5v1"/>' },
  { id: 'sofa', rotulo: 'Móveis', palavras: ['movel', 'moveis', 'sofa', 'mesa', 'cadeira', 'armario', 'estante', 'decoracao'], svg: '<path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M3 11a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v6H3z"/><path d="M5 17v2M19 17v2"/>' },
  { id: 'cama', rotulo: 'Cama', palavras: ['cama', 'colchao', 'quarto'], svg: '<path d="M3 6v13M3 15h18v4M21 15v-3a2 2 0 0 0-2-2h-8v5"/><circle cx="7" cy="11.5" r="1.8"/>' },
  { id: 'eletro', rotulo: 'Geladeira', palavras: ['geladeira', 'freezer', 'eletrodomestico', 'refrigerador'], svg: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M5 9h14M8 5.5v1.5M8 11.5v3"/>' },
  { id: 'livro', rotulo: 'Livro', palavras: ['livro', 'leitura', 'apostila', 'revista', 'livraria'], svg: '<path d="M4 4.5h6a2 2 0 0 1 2 2V20a2 2 0 0 0-2-2H4z"/><path d="M20 4.5h-6a2 2 0 0 0-2 2V20a2 2 0 0 1 2-2h6z"/>' },
  { id: 'escola', rotulo: 'Educação', palavras: ['escola', 'faculdade', 'curso', 'mensalidade', 'educacao', 'estudo', 'matricula', 'aula'], svg: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c2 2 10 2 12 0v-5"/><path d="M22 9v6"/>' },
  { id: 'presente', rotulo: 'Presente', palavras: ['presente', 'aniversario', 'natal', 'lembranca', 'festa', 'casamento'], svg: '<rect x="3" y="8" width="18" height="4"/><path d="M5 12v9h14v-9M12 8v13"/><path d="M12 8C10 4 6.5 4.5 7.5 7 8 8 12 8 12 8zM12 8c2-4 5.5-3.5 4.5-1-.5 1-4.5 1-4.5 1z"/>' },
  { id: 'pet', rotulo: 'Pet', palavras: ['pet', 'cachorro', 'racao', 'veterinario', 'petshop', 'banho e tosa'], svg: '<circle cx="5.5" cy="11" r="1.8"/><circle cx="9.5" cy="6.5" r="1.8"/><circle cx="14.5" cy="6.5" r="1.8"/><circle cx="18.5" cy="11" r="1.8"/><path d="M12 12c-3 0-5.5 4-5 6s2.5 2 5 1 4.5 1 5-1-2-6-5-6z"/>' },
  { id: 'bebe', rotulo: 'Bebê', palavras: ['bebe', 'fralda', 'enxoval', 'creche', 'berco', 'filho'], svg: '<path d="M9 8h6v11a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z"/><path d="M10 8V6.5a2 2 0 0 1 4 0V8"/><path d="M12 4.5V3M9 12h2M9 15h2"/>' },
  { id: 'musica', rotulo: 'Música', palavras: ['musica', 'show', 'spotify', 'ingresso'], svg: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>' },
  { id: 'jogo', rotulo: 'Jogos', palavras: ['jogo', 'game', 'videogame', 'console', 'playstation', 'xbox', 'nintendo', 'controle'], svg: '<path d="M7 8h10a4 4 0 0 1 4 4l.5 4a2.5 2.5 0 0 1-4.5 1.5L15.5 16h-7L7 17.5A2.5 2.5 0 0 1 2.5 16L3 12a4 4 0 0 1 4-4z"/><path d="M7 10.5v3M5.5 12h3"/><circle cx="16" cy="11" r=".8"/><circle cx="17.5" cy="13.5" r=".8"/>' },
  { id: 'guarda-sol', rotulo: 'Lazer', palavras: ['lazer', 'praia', 'passeio', 'parque', 'diversao', 'fim de semana'], svg: '<path d="M3 11a9 9 0 0 1 18 0z"/><path d="M12 11v8a2 2 0 0 1-4 0"/>' },
  { id: 'planta', rotulo: 'Planta / jardim', palavras: ['planta', 'jardim', 'vaso', 'jardinagem', 'flor', 'horta'], svg: '<path d="M7 14h10l-1.5 7h-7z"/><path d="M12 14V8"/><path d="M12 10c0-3 2-5 6-5 0 3-2 5-6 5zM12 8C12 5.5 10.5 4 7 4c0 2.5 1.5 4 5 4z"/>' },
  { id: 'dinheiro', rotulo: 'Dinheiro', palavras: ['dinheiro', 'emprestimo', 'divida', 'parcela', 'pagamento', 'pix', 'salario'], svg: '<rect x="2.5" y="6" width="19" height="12" rx="1"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v5M18 9.5v5"/>' },
  { id: 'cofrinho', rotulo: 'Poupança', palavras: ['poupanca', 'reserva', 'investimento', 'emergencia', 'economia', 'cofrinho', 'guardar'], svg: '<path d="M5 11a7 6 0 0 1 12.5-2.5H20V12l-1.6.8A6.5 6 0 0 1 16 16v3h-2.5v-1.6a8 8 0 0 1-3 0V19H8v-3a6 6 0 0 1-3-5z"/><path d="M10 7.5h3M5 11H3.5"/><circle cx="16" cy="10.5" r=".7"/>' },
  { id: 'cartao', rotulo: 'Cartão', palavras: ['cartao', 'credito', 'fatura', 'anuidade', 'banco', 'tarifa'], svg: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 9.5h19M6 15h4"/>' },
  { id: 'documento', rotulo: 'Conta / boleto', palavras: ['conta', 'boleto', 'imposto', 'taxa', 'documento', 'contador', 'cartorio', 'multa'], svg: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 11h6M9 14h6M9 17h4"/>' },
  { id: 'caixa', rotulo: 'Pacote', palavras: ['caixa', 'pacote', 'encomenda', 'mudanca', 'frete', 'entrega', 'produto'], svg: '<path d="M3 7.5l9-4.5 9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5l9 4.5 9-4.5M12 12v9"/>' },
  { id: 'estrela', rotulo: 'Desejo', palavras: ['desejo', 'sonho', 'meta', 'objetivo', 'especial'], svg: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>' },
  { id: 'fogao', rotulo: 'Fogão', palavras: ['fogao', 'cooktop', 'forno', 'cozinha'], svg: '<rect x="4" y="8" width="16" height="13" rx="1"/><rect x="7" y="13.5" width="10" height="5" rx=".5"/><circle cx="8" cy="10.8" r=".6"/><circle cx="12" cy="10.8" r=".6"/><circle cx="16" cy="10.8" r=".6"/><path d="M6 5h5M13 5h5"/>' },
  { id: 'maquina-lavar', rotulo: 'Máquina de lavar', palavras: ['maquina de lavar', 'lavadora', 'lava e seca', 'lavanderia', 'secadora'], svg: '<rect x="4" y="2.5" width="16" height="19" rx="1.5"/><path d="M4 7h16"/><circle cx="12" cy="14" r="4.5"/><path d="M9.5 14.5c1-1 2-1 2.5 0s1.5 1 2.5 0"/><circle cx="7" cy="4.8" r=".5"/>' },
  { id: 'micro-ondas', rotulo: 'Micro-ondas', palavras: ['microondas', 'micro ondas', 'micro-ondas', 'airfryer', 'fritadeira'], svg: '<rect x="2.5" y="5" width="19" height="14" rx="1.5"/><rect x="5" y="7.5" width="10" height="9" rx=".5"/><path d="M18 8v.01M18 11v.01M18 14v3"/>' },
  { id: 'ar-condicionado', rotulo: 'Ar-condicionado', palavras: ['ar condicionado', 'ar-condicionado', 'climatizador', 'ventilador', 'split'], svg: '<rect x="2.5" y="5" width="19" height="8" rx="1.5"/><path d="M5.5 10.5h13M7 16c0 1.5-1 2-1 3.5M12 16c0 1.5-1 2-1 3.5M17 16c0 1.5-1 2-1 3.5"/>' },
  { id: 'mesa', rotulo: 'Mesa / cadeira', palavras: ['mesa', 'cadeira', 'movel', 'moveis', 'estante', 'armario', 'guarda roupa', 'escrivaninha'], svg: '<path d="M2.5 8.5h19M4.5 8.5V20M19.5 8.5V20M4.5 12.5h15"/>' },
  { id: 'limpeza', rotulo: 'Limpeza', palavras: ['limpeza', 'faxina', 'diarista', 'detergente', 'sabao', 'produtos de limpeza', 'desinfetante'], svg: '<path d="M8.5 9h6l1 2.5v9a.5.5 0 0 1-.5.5h-7a.5.5 0 0 1-.5-.5v-9z"/><path d="M10 9V5.5h4.5l3 1.5M10 5.5H7.5M9.5 15h4"/>' },
  { id: 'chave', rotulo: 'Chave', palavras: ['chave', 'chaveiro', 'fechadura', 'imovel', 'entrada', 'caucao'], svg: '<circle cx="7.5" cy="12" r="4"/><path d="M11.5 12H21M18 12v3M15 12v2.5"/>' },
  { id: 'janela', rotulo: 'Janela', palavras: ['janela', 'vidro', 'vidraceiro', 'cortina', 'persiana'], svg: '<rect x="4.5" y="3.5" width="15" height="17" rx="1"/><path d="M12 3.5v17M4.5 12h15"/>' },
  { id: 'porta', rotulo: 'Porta', palavras: ['porta', 'portao', 'marceneiro'], svg: '<path d="M6 21V3.5h12V21M3.5 21h17"/><circle cx="14.5" cy="12.5" r=".8"/>' },
  { id: 'tijolo', rotulo: 'Construção', palavras: ['tijolo', 'construcao', 'alvenaria', 'muro', 'cimento', 'material de construcao', 'parede'], svg: '<rect x="3" y="5" width="18" height="14"/><path d="M3 9.7h18M3 14.3h18M9 5v4.7M15 5v4.7M6 9.7v4.6M12 9.7v4.6M18 9.7v4.6M9 14.3V19M15 14.3V19"/>' },
  { id: 'tomada', rotulo: 'Elétrica', palavras: ['tomada', 'eletrica', 'fiacao', 'interruptor', 'disjuntor', 'instalacao'], svg: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9.5 9v2.5M14.5 9v2.5M10 15.5h4"/>' },
  { id: 'escada', rotulo: 'Escada', palavras: ['escada', 'telhado', 'calha', 'forro'], svg: '<path d="M7.5 3L5 21M16.5 3L19 21M7 7h10M6.4 11.5h11.2M5.8 16h12.4"/>' },
  { id: 'seguro', rotulo: 'Seguro', palavras: ['seguro', 'seguranca', 'protecao', 'garantia', 'alarme'], svg: '<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z"/><path d="M9 12l2 2 4-4"/>' },
  { id: 'pao', rotulo: 'Padaria', palavras: ['pao', 'padaria', 'cafe da manha', 'bolacha', 'biscoito'], svg: '<path d="M4 12.5a3.8 3.8 0 0 1 1.5-7.5h13a3.8 3.8 0 0 1 1.5 7.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M9 9l-1.5 2M13 9l-1.5 2M17 9l-1.5 2"/>' },
  { id: 'fruta', rotulo: 'Hortifrúti', palavras: ['fruta', 'frutas', 'verdura', 'legume', 'hortifruti', 'sacolao', 'feira'], svg: '<path d="M12 7.5c-2-1.5-7-1.5-7 4 0 4.5 3 9 5 9 1 0 1.3-.5 2-.5s1 .5 2 .5c2 0 5-4.5 5-9 0-5.5-5-5.5-7-4z"/><path d="M12 7.5c0-2 .5-3.5 2-4.5"/>' },
  { id: 'carne', rotulo: 'Carne', palavras: ['carne', 'acougue', 'churrasco', 'frango', 'peixe', 'proteina'], svg: '<path d="M14.5 3.5a6 6 0 0 1 6 6c0 4-4.5 6-7.5 6l-3 3a1.8 1.8 0 1 1-2.5 2.5 1.8 1.8 0 1 1-2.5-2.5l3-3c-.5-4 1.5-12 6.5-12z"/><path d="M14 8a2 2 0 0 1 2 2"/>' },
  { id: 'pizza', rotulo: 'Pizza / lanche', palavras: ['pizza', 'hamburguer', 'ifood', 'fast food', 'pizzaria'], svg: '<path d="M12 21L3.5 6a16 16 0 0 1 17 0z"/><path d="M5 8.6a13 13 0 0 1 14 0"/><circle cx="10" cy="11" r="1"/><circle cx="14" cy="13.5" r="1"/>' },
  { id: 'bebida', rotulo: 'Bebidas', palavras: ['bebida', 'vinho', 'cerveja', 'bar', 'drink', 'happy hour'], svg: '<path d="M7 3h10l-.5 5a4.5 4.5 0 0 1-9 0z"/><path d="M12 12.5V20M8.5 20.5h7M7.3 6.5h9.4"/>' },
  { id: 'doce', rotulo: 'Doces', palavras: ['doce', 'sorvete', 'chocolate', 'sobremesa', 'confeitaria', 'acai'], svg: '<path d="M7.5 10a4.5 4.5 0 0 1 9 0z"/><path d="M7.5 10L12 21l4.5-11"/><path d="M9.3 12.5l4.4 2.2M10.4 16.3l2.2 1.1"/>' },
  { id: 'bolo', rotulo: 'Festa', palavras: ['bolo', 'festa', 'aniversario', 'comemoracao', 'buffet', 'confraternizacao'], svg: '<rect x="4" y="12" width="16" height="8.5" rx="1"/><path d="M4 15.5c2 1.5 4 1.5 5.3 0 1.4 1.5 4 1.5 5.4 0 1.3 1.5 3.3 1.5 5.3 0"/><path d="M8 12V9M12 12V9M16 12V9M8 6.5v-1M12 6.5v-1M16 6.5v-1"/>' },
  { id: 'dente', rotulo: 'Dentista', palavras: ['dentista', 'dente', 'ortodontia', 'aparelho', 'odontologia', 'clareamento', 'canal'], svg: '<path d="M8 3.5C5.5 3.5 4 5.5 4 8c0 3 1.5 4.5 2 7.5.4 2.5.8 5 2 5s1.6-2.5 2.2-4.5c.4-1.3 3.2-1.3 3.6 0 .6 2 1 4.5 2.2 4.5s1.6-2.5 2-5c.5-3 2-4.5 2-7.5 0-2.5-1.5-4.5-4-4.5-1.6 0-2.6 1-4 1s-2.4-1-4-1z"/>' },
  { id: 'oculos', rotulo: 'Óculos', palavras: ['oculos', 'lente', 'oculista', 'oftalmologista', 'otica', 'armacao'], svg: '<circle cx="6.5" cy="14" r="3.5"/><circle cx="17.5" cy="14" r="3.5"/><path d="M10 14c1.2-1 2.8-1 4 0M3 14l1-6.5h2M21 14l-1-6.5h-2"/>' },
  { id: 'consulta', rotulo: 'Consulta', palavras: ['consulta', 'medico', 'exame', 'checkup', 'pediatra', 'clinica'], svg: '<path d="M6 3.5H5v5a4 4 0 0 0 8 0v-5h-1"/><path d="M9 12.5v2a5 5 0 0 0 10 0v-2"/><circle cx="19" cy="10.5" r="2"/>' },
  { id: 'tesoura', rotulo: 'Cabeleireiro', palavras: ['cabelo', 'cabeleireiro', 'salao', 'barbeiro', 'barbearia', 'corte', 'tesoura', 'manicure'], svg: '<circle cx="6" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5"/><path d="M8.2 8.3L20 17M8.2 15.7L20 7"/>' },
  { id: 'perfume', rotulo: 'Beleza', palavras: ['perfume', 'beleza', 'maquiagem', 'cosmetico', 'skincare', 'creme', 'batom', 'hidratante'], svg: '<rect x="6" y="9" width="12" height="12" rx="2"/><path d="M10 9V6h4v3M12 6V3.5H9"/><circle cx="12" cy="15" r="2.5"/>' },
  { id: 'vestido', rotulo: 'Vestido', palavras: ['vestido', 'saia', 'roupa social', 'look', 'moda'], svg: '<path d="M9 3h6l-1 5 5 13H5l5-13z"/><path d="M10 8h4"/>' },
  { id: 'bolsa', rotulo: 'Bolsa', palavras: ['bolsa', 'sacola', 'carteira', 'acessorio'], svg: '<path d="M5 8h14l1.5 12.5h-17z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>' },
  { id: 'relogio', rotulo: 'Relógio', palavras: ['relogio', 'smartwatch', 'pulseira'], svg: '<circle cx="12" cy="12" r="5.5"/><path d="M12 9.5V12l1.8 1.2M9 7.3l.7-4.3h4.6l.7 4.3M9 16.7l.7 4.3h4.6l.7-4.3"/>' },
  { id: 'joia', rotulo: 'Joia', palavras: ['joia', 'anel', 'colar', 'brinco', 'alianca', 'semijoia'], svg: '<circle cx="12" cy="15" r="5.5"/><path d="M9.5 3.5h5l1.5 2-4 3.5-4-3.5z"/>' },
  { id: 'camera', rotulo: 'Câmera', palavras: ['camera', 'foto', 'fotografia', 'fotografo', 'lente'], svg: '<path d="M3 8a1 1 0 0 1 1-1h3l1.5-2.5h7L17 7h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><circle cx="12" cy="13" r="4"/>' },
  { id: 'tablet', rotulo: 'Tablet', palavras: ['tablet', 'ipad', 'kindle', 'leitor digital'], svg: '<rect x="4.5" y="2.5" width="15" height="19" rx="2"/><circle cx="12" cy="18.5" r=".6"/>' },
  { id: 'impressora', rotulo: 'Impressora', palavras: ['impressora', 'impressao', 'tinta', 'cartucho', 'toner', 'papel'], svg: '<path d="M7 9V3.5h10V9"/><rect x="3" y="9" width="18" height="8" rx="1"/><path d="M7 14h10v6.5H7z"/>' },
  { id: 'nuvem', rotulo: 'Nuvem / apps', palavras: ['nuvem', 'app', 'aplicativo', 'software', 'icloud', 'google one', 'backup', 'hospedagem', 'dominio'], svg: '<path d="M7 18.5a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5 3.8 3.8 0 0 1-.5 7.5z"/>' },
  { id: 'moto', rotulo: 'Moto', palavras: ['moto', 'motocicleta', 'scooter', 'capacete', 'motoboy'], svg: '<circle cx="5" cy="16.5" r="3"/><circle cx="19" cy="16.5" r="3"/><path d="M19 16.5L15.5 7.5h-2.5M16.3 9.6c-2 0-3 1.4-4.3 1.4H3.5l1.5 2.5"/><path d="M8.5 16.5h5.5l2.8-4.8M8.5 11v5.5"/>' },
  { id: 'metro', rotulo: 'Metrô / trem', palavras: ['metro', 'trem', 'bilhete unico', 'passagem', 'transporte publico', 'vlt'], svg: '<rect x="5.5" y="3" width="13" height="14" rx="2.5"/><path d="M5.5 10.5h13M8 21l1.5-4M16 21l-1.5-4"/><circle cx="9" cy="14" r=".7"/><circle cx="15" cy="14" r=".7"/>' },
  { id: 'estacionamento', rotulo: 'Estacionamento', palavras: ['estacionamento', 'garagem', 'vaga', 'pedagio', 'sem parar', 'zona azul'], svg: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M9.5 17V7h3.5a3 3 0 0 1 0 6H9.5"/>' },
  { id: 'pneu', rotulo: 'Pneu / revisão', palavras: ['pneu', 'revisao', 'oficina', 'mecanico', 'troca de oleo', 'alinhamento', 'ipva', 'licenciamento'], svg: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3.5v5M12 15.5v5M3.5 12h5M15.5 12h5"/>' },
  { id: 'camping', rotulo: 'Camping', palavras: ['camping', 'barraca', 'acampamento', 'trilha', 'aventura'], svg: '<path d="M3 20L12 4l9 16z"/><path d="M9 20l3-6 3 6M2 20h20"/>' },
  { id: 'mapa', rotulo: 'Passeio', palavras: ['mapa', 'passeio', 'turismo', 'excursao', 'roteiro', 'hotel', 'hospedagem', 'pousada', 'airbnb'], svg: '<path d="M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>' },
  { id: 'ingresso', rotulo: 'Ingresso', palavras: ['ingresso', 'show', 'teatro', 'evento', 'festival', 'parque', 'museu'], svg: '<path d="M3 7.5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1V10a2 2 0 0 0 0 4v2.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V14a2 2 0 0 0 0-4z"/><path d="M14.5 8v1.5M14.5 11.25v1.5M14.5 14.5V16"/>' },
  { id: 'bola', rotulo: 'Esporte', palavras: ['bola', 'futebol', 'esporte', 'clube', 'quadra', 'volei', 'basquete'], svg: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8l3 2.2-1.2 3.6h-3.6L9 10.2z"/><path d="M12 3.5V8M15 10.2l4.3-1.4M13.8 13.8l2.7 3.6M10.2 13.8l-2.7 3.6M9 10.2L4.7 8.8"/>' },
  { id: 'brinquedo', rotulo: 'Brinquedo', palavras: ['brinquedo', 'boneca', 'pelucia', 'lego', 'criancas', 'dia das criancas'], svg: '<circle cx="12" cy="13.5" r="6"/><circle cx="7" cy="7" r="2.2"/><circle cx="17" cy="7" r="2.2"/><circle cx="10" cy="12.5" r=".6"/><circle cx="14" cy="12.5" r=".6"/><path d="M10.5 15.8c1 .8 2 .8 3 0"/>' },
  { id: 'coracao', rotulo: 'Doação', palavras: ['doacao', 'caridade', 'ong', 'dizimo', 'oferta', 'ajuda', 'vaquinha'], svg: '<path d="M12 20s-8-4.7-8-10.3A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 8 2.4C20 15.3 12 20 12 20z"/>' },
  { id: 'aliancas', rotulo: 'Casamento', palavras: ['casamento', 'noivado', 'lua de mel', 'cerimonia', 'vestido de noiva'], svg: '<circle cx="9" cy="14.5" r="5"/><circle cx="15" cy="14.5" r="5"/><path d="M13.6 5.5L15 3.5l1.4 2L15 7.3z"/>' },
  { id: 'mochila', rotulo: 'Mochila', palavras: ['mochila', 'material escolar', 'estojo', 'uniforme'], svg: '<path d="M6 9a6 6 0 0 1 12 0v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z"/><path d="M10 3h4M8.5 13h7v4h-7z"/>' },
  { id: 'lapis', rotulo: 'Papelaria', palavras: ['lapis', 'caneta', 'caderno', 'papelaria', 'escrita'], svg: '<path d="M15.5 4.5l4 4L9 19l-5 1 1-5z"/><path d="M13.5 6.5l4 4"/>' },
  { id: 'maleta', rotulo: 'Trabalho', palavras: ['trabalho', 'emprego', 'negocio', 'cliente', 'escritorio', 'coworking', 'mei', 'cnpj'], svg: '<rect x="3" y="7" width="18" height="13" rx="1.5"/><path d="M9 7V4.5h6V7M3 12.5h18M11 12.5v2h2v-2"/>' },
  { id: 'grafico', rotulo: 'Investimentos', palavras: ['investimento', 'acoes', 'bolsa de valores', 'tesouro', 'cdb', 'fundo', 'previdencia', 'aposentadoria', 'rendimento'], svg: '<path d="M3.5 20.5h17M3.5 20.5V4"/><path d="M7 15.5l4-4 3 3 5.5-6"/><path d="M15.5 8.5h4v4"/>' },
  { id: 'moedas', rotulo: 'Moedas', palavras: ['moeda', 'moedas', 'troco', 'trocado', 'mesada', 'gorjeta'], svg: '<ellipse cx="12" cy="6.5" rx="6.5" ry="2.5"/><path d="M5.5 6.5v4c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5v-4M5.5 10.5v4c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5v-4M5.5 14.5v3c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5v-3"/>' },
  { id: 'calendario', rotulo: 'Mensalidade', palavras: ['mensalidade', 'mensal', 'anual', 'calendario', 'agenda', 'parcelado', 'recorrente'], svg: '<rect x="3.5" y="5" width="17" height="15.5" rx="1.5"/><path d="M3.5 10h17M8 3v4M16 3v4M7.5 14h2M11 14h2M14.5 14h2M7.5 17.5h2M11 17.5h2"/>' },
  { id: 'etiqueta', rotulo: 'Promoção', palavras: ['promocao', 'oferta', 'desconto', 'liquidacao', 'black friday', 'cupom', 'preco'], svg: '<path d="M3.5 12.5v-8a1 1 0 0 1 1-1h8l8 8-9 9z"/><circle cx="8" cy="8" r="1.5"/>' },
  { id: 'luminaria', rotulo: 'Luminária', palavras: ['luminaria', 'abajur', 'lustre', 'pendente', 'spot'], svg: '<path d="M8 3h8l3.5 8h-15z"/><path d="M12 11v8.5M8 21h8"/>' },
  { id: 'espelho', rotulo: 'Espelho', palavras: ['espelho', 'penteadeira'], svg: '<ellipse cx="12" cy="10" rx="6" ry="7.5"/><path d="M12 17.5V21M8.5 21h7M9.5 8l2-2M9.5 11l4-4"/>' },
  { id: 'quadro', rotulo: 'Quadro / decoração', palavras: ['quadro', 'decoracao', 'poster', 'moldura', 'enfeite'], svg: '<rect x="3.5" y="5" width="17" height="14" rx="1"/><path d="M3.5 16l5-5 4 4 2.5-2.5 5.5 5.5"/><circle cx="15.5" cy="9" r="1.5"/>' },
  { id: 'tapete', rotulo: 'Tapete', palavras: ['tapete', 'carpete', 'capacho', 'passadeira'], svg: '<rect x="5" y="4" width="14" height="16" rx="1"/><rect x="8.5" y="7.5" width="7" height="9"/><path d="M7.5 4V2.5M10.5 4V2.5M13.5 4V2.5M16.5 4V2.5M7.5 20v1.5M10.5 20v1.5M13.5 20v1.5M16.5 20v1.5"/>' },
  { id: 'cortina', rotulo: 'Cortina', palavras: ['cortina', 'persiana', 'blackout', 'varao'], svg: '<path d="M2.5 3.5h19"/><path d="M4.5 3.5v17h5c-2.5-5-2.5-12 .5-17M19.5 3.5v17h-5c2.5-5 2.5-12-.5-17"/>' },
  { id: 'travesseiro', rotulo: 'Travesseiro', palavras: ['travesseiro', 'almofada', 'edredom', 'lencol', 'cobertor', 'roupa de cama'], svg: '<path d="M4 7c3-2 13-2 16 0 1.5 3 1.5 7 0 10-3 2-13 2-16 0-1.5-3-1.5-7 0-10z"/><path d="M8 10.5c2.5-.8 5.5-.8 8 0"/>' },
  { id: 'panela', rotulo: 'Panelas', palavras: ['panela', 'frigideira', 'utensilio', 'cozinha', 'pressao', 'wok'], svg: '<path d="M4 10h14v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M18 12.5h3.5M2 10h2M9.5 10V8h3v2"/>' },
  { id: 'louca', rotulo: 'Louça e talheres', palavras: ['prato', 'louca', 'talher', 'talheres', 'faqueiro', 'jogo de jantar', 'copos', 'tacas'], svg: '<circle cx="12" cy="12" r="4.8"/><circle cx="12" cy="12" r="2.3"/><path d="M3 4v4.5a1.5 1.5 0 0 0 3 0V4M4.5 4v16.5M21 20.5V4c-1.6 1.5-2.2 4-2.2 7.5H21"/>' },
  { id: 'regador', rotulo: 'Regador', palavras: ['regador', 'mangueira', 'cortador de grama', 'irrigacao', 'adubo'], svg: '<path d="M6 10h10v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z"/><path d="M16 12.5l4.5-4.5M19 6.5l3 3M6 12.5H4.5A1.5 1.5 0 0 1 3 11V9.5M8.5 10a2.5 2.5 0 0 1 5 0"/>' },
  { id: 'liquidificador', rotulo: 'Liquidificador', palavras: ['liquidificador', 'mixer', 'processador', 'batedeira', 'centrifuga'], svg: '<path d="M7 3h10l-1.5 11h-7z"/><path d="M16.7 5h2.3v5h-2.9"/><rect x="7" y="14" width="10" height="7" rx="1"/><circle cx="12" cy="17.5" r="1"/>' },
  { id: 'cafeteira', rotulo: 'Cafeteira', palavras: ['cafeteira', 'maquina de cafe', 'nespresso', 'dolce gusto', 'chaleira'], svg: '<path d="M5 21h14M6 21V3h12v4H6"/><path d="M11 7v2.5"/><path d="M9 12.5h6V15a3 3 0 0 1-6 0z"/><path d="M15 13h1a1.5 1.5 0 0 1 0 3h-1"/>' },
  { id: 'airfryer', rotulo: 'Air fryer', palavras: ['airfryer', 'air fryer', 'fritadeira', 'forno eletrico'], svg: '<path d="M6 20h12l1-11a7 7 0 0 0-14 0z"/><path d="M5.6 12.5h12.8M10 16.5h4"/><circle cx="12" cy="7" r="1"/>' },
  { id: 'aspirador', rotulo: 'Aspirador', palavras: ['aspirador', 'robo aspirador', 'vassoura eletrica', 'lavadora de alta pressao'], svg: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M6 8.5h12M11.5 6h1"/>' },
  { id: 'ventilador', rotulo: 'Ventilador', palavras: ['ventilador', 'circulador', 'climatizador'], svg: '<circle cx="12" cy="9" r="6.5"/><circle cx="12" cy="9" r="1.2"/><path d="M12 7.8c-.6-1.8.2-3.6 1.8-4M13.1 9.6c1.8.4 2.8 1.9 2.3 3.5M10.9 9.6c-1.7 1-3.6.6-4.2-.9M12 15.5V20M8 20.5h8"/>' },
  { id: 'ferro', rotulo: 'Ferro de passar', palavras: ['ferro de passar', 'passar roupa', 'vaporizador', 'ferro'], svg: '<path d="M3 17h14.5a3.5 3.5 0 0 0 3.5-3.5V9H10c-4 0-7 3.5-7 8z"/><path d="M9 9V6.5h9.5A2.5 2.5 0 0 1 21 9"/><path d="M8 13.5h.01M11 13.5h.01"/>' },
  { id: 'furadeira', rotulo: 'Furadeira', palavras: ['furadeira', 'parafusadeira', 'serra', 'esmerilhadeira', 'martelo', 'caixa de ferramentas'], svg: '<rect x="3.5" y="6.5" width="11" height="5.5" rx="1"/><path d="M14.5 8h3M17.5 9.25h4M7 12l-1.2 8h4.2l1-8"/>' },
  { id: 'maquiagem', rotulo: 'Maquiagem', palavras: ['maquiagem', 'batom', 'esmalte', 'skincare', 'creme', 'cosmetico', 'rimel'], svg: '<path d="M9 21v-9h6v9z"/><path d="M10 12V7.5l4-3.5v8"/>' },
  { id: 'secador', rotulo: 'Secador / chapinha', palavras: ['secador', 'chapinha', 'prancha', 'cabelo', 'babyliss', 'modelador'], svg: '<circle cx="9" cy="8.5" r="5"/><circle cx="9" cy="8.5" r="1.5"/><path d="M14 6h6.5v5H14M9.5 13.5L8.5 21h3l1-6.5"/>' },
  { id: 'jaqueta', rotulo: 'Jaqueta', palavras: ['jaqueta', 'casaco', 'moletom', 'blusa de frio', 'agasalho', 'corta vento'], svg: '<path d="M9 3.5L4 6 3 20h4l.5-8v8h9v-8l.5 8h4L20 6l-5-2.5-3 3z"/><path d="M12 6.5V20"/>' },
  { id: 'sapato', rotulo: 'Sapato / bota', palavras: ['sapato', 'bota', 'sandalia', 'chinelo', 'salto', 'mocassim', 'sapatenis'], svg: '<path d="M3 17V8.5h4c1 3 4 4 8 4.5 4 .5 6 2 6 4z"/><path d="M3 17v2.5h18V17M7 8.5v3"/>' },
  { id: 'bone', rotulo: 'Boné / chapéu', palavras: ['bone', 'chapeu', 'touca', 'gorro', 'viseira'], svg: '<path d="M4.5 15.5a7.5 7.5 0 0 1 15 0z"/><path d="M19.5 15.5h2.5M12 8V6.5M12 8c-1.5 2-2 4.5-2 7.5"/>' },
  { id: 'teclado', rotulo: 'Teclado', palavras: ['teclado', 'keyboard'], svg: '<rect x="2.5" y="7" width="19" height="10" rx="1.5"/><path d="M6 10.5h.01M9 10.5h.01M12 10.5h.01M15 10.5h.01M18 10.5h.01M6 13.5h.01M8.5 13.5h7M18 13.5h.01"/>' },
  { id: 'mouse', rotulo: 'Mouse', palavras: ['mouse', 'mousepad'], svg: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 3v6"/>' },
  { id: 'smartwatch', rotulo: 'Smartwatch', palavras: ['smartwatch', 'relogio inteligente', 'apple watch', 'pulseira', 'galaxy watch', 'mi band'], svg: '<rect x="6.5" y="6.5" width="11" height="11" rx="2.5"/><path d="M9 6.5l.5-4h5l.5 4M9 17.5l.5 4h5l.5-4"/><path d="M12 9.5V12l1.5 1"/>' },
  { id: 'caixa-som', rotulo: 'Caixa de som', palavras: ['caixa de som', 'alto falante', 'jbl', 'soundbar', 'subwoofer'], svg: '<rect x="6" y="2.5" width="12" height="19" rx="2"/><circle cx="12" cy="14.5" r="3.5"/><circle cx="12" cy="7" r="1.2"/>' },
  { id: 'microfone', rotulo: 'Microfone', palavras: ['microfone', 'podcast', 'karaoke', 'gravacao', 'webcam'], svg: '<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v4M8.5 21.5h7"/>' },
  { id: 'pendrive', rotulo: 'Pendrive / HD', palavras: ['pendrive', 'hd externo', 'ssd', 'memoria', 'armazenamento', 'cartao de memoria'], svg: '<rect x="7" y="8" width="10" height="13.5" rx="1.5"/><path d="M9 8V2.5h6V8M10.5 5h.01M13.5 5h.01"/>' },
  { id: 'drone', rotulo: 'Drone', palavras: ['drone'], svg: '<rect x="9" y="10" width="6" height="4" rx="1"/><path d="M9 10L6 7M15 10l3-3M9 14l-3 3M15 14l3 3M3 6.5h6M15 6.5h6M3 17.5h6M15 17.5h6"/>' },
  { id: 'patinete', rotulo: 'Patinete', palavras: ['patinete', 'scooter', 'monociclo'], svg: '<circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 18h10M17 18L14 4h-3"/>' },
  { id: 'capacete', rotulo: 'Capacete', palavras: ['capacete', 'equipamento de seguranca', 'jaqueta de moto'], svg: '<path d="M3.5 16a8.5 8.5 0 0 1 17 0v1.5h-17z"/><path d="M12 7.5v3.5M3.8 13.5h7.2"/>' },
  { id: 'barco', rotulo: 'Barco / cruzeiro', palavras: ['barco', 'lancha', 'cruzeiro', 'navio', 'caiaque', 'jet ski'], svg: '<path d="M3 15h18l-3 5H6z"/><path d="M12 3v12M12 4.5l6 8.5h-6"/>' },
  { id: 'pipoca', rotulo: 'Cinema', palavras: ['pipoca', 'cinema', 'pipoqueira', 'filme no cinema'], svg: '<path d="M6 9l1.5 12h9L18 9z"/><path d="M10 9l.5 12M14 9l-.5 12"/><path d="M6 9a2 2 0 0 1 1.5-3.5A2.5 2.5 0 0 1 12 4a2.5 2.5 0 0 1 4.5 1.5A2 2 0 0 1 18 9"/>' },
  { id: 'raquete', rotulo: 'Raquete', palavras: ['raquete', 'tenis de mesa', 'ping pong', 'beach tennis', 'padel', 'badminton', 'squash'], svg: '<circle cx="14.5" cy="9.5" r="6"/><path d="M10.3 13.7L3.5 20.5M11.5 6.5l6 6M14.5 3.5v12M8.5 9.5h12"/>' },
  { id: 'skate', rotulo: 'Skate', palavras: ['skate', 'longboard', 'patins'], svg: '<path d="M2.5 10.5c0 1 .5 1.5 1.5 1.5h16c1 0 1.5-.5 1.5-1.5"/><circle cx="7" cy="15.5" r="1.5"/><circle cx="17" cy="15.5" r="1.5"/>' },
  { id: 'piscina', rotulo: 'Piscina / natação', palavras: ['piscina', 'natacao', 'boia', 'oculos de natacao', 'sunga'], svg: '<path d="M8 15V5a2 2 0 0 1 4 0M16 15V5a2 2 0 0 1 4 0M8 8h8M8 12h8"/><path d="M2.5 18.5c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0"/>' },
  { id: 'pesca', rotulo: 'Pesca', palavras: ['pesca', 'vara de pesca', 'anzol', 'molinete', 'carretilha'], svg: '<path d="M4 20.5L18 4"/><path d="M18 4v10.5a2.5 2.5 0 0 1-5 0"/><circle cx="7" cy="17" r="1.3"/>' },
  { id: 'violao', rotulo: 'Violão / guitarra', palavras: ['violao', 'guitarra', 'ukulele', 'instrumento', 'contrabaixo', 'cavaquinho'], svg: '<path d="M14.5 9.5L20 4M18.5 2.5l3 3"/><path d="M11 8a3 3 0 0 0-4.5 1.5A4 4 0 0 0 4 15a5 5 0 0 0 5 5 4 4 0 0 0 5.5-2.5A3 3 0 0 0 16 13z"/><circle cx="10" cy="14" r="1.5"/>' },
  { id: 'arte', rotulo: 'Arte / artesanato', palavras: ['arte', 'artesanato', 'desenho', 'aquarela', 'material de arte', 'croche', 'trico', 'costura'], svg: '<path d="M12 3a9 9 0 0 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2.5A3.5 3.5 0 0 0 21 11.5C21 6.8 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>' },
  { id: 'tabuleiro', rotulo: 'Jogo de tabuleiro', palavras: ['tabuleiro', 'xadrez', 'jogo de tabuleiro', 'board game', 'quebra cabeca', 'baralho', 'rpg'], svg: '<circle cx="12" cy="6" r="2.5"/><path d="M10 9.5h4l1 6H9z"/><path d="M6.5 20.5h11l-1-5h-9z"/>' },
  { id: 'trofeu', rotulo: 'Troféu / conquista', palavras: ['trofeu', 'premio', 'medalha', 'conquista', 'campeonato', 'competicao'], svg: '<path d="M8 3.5h8v6a4 4 0 0 1-8 0z"/><path d="M8 5.5H5v2a3 3 0 0 0 3 3M16 5.5h3v2a3 3 0 0 1-3 3M12 13.5V17M8.5 20.5h7l-1-3.5h-5z"/>' },
  { id: 'gato', rotulo: 'Gato', palavras: ['gato', 'gatinho', 'areia', 'arranhador', 'caixa de areia'], svg: '<path d="M5 9.5V4l4 3h6l4-3v5.5a7 7 0 0 1-14 0z"/><path d="M9.5 11.5h.01M14.5 11.5h.01M11 14.5l1 .8 1-.8"/>' },
  { id: 'peixe', rotulo: 'Aquário / peixe', palavras: ['aquario', 'peixe', 'tartaruga', 'filtro de aquario'], svg: '<path d="M3 12c3-4.5 9-5.5 13 0-4 5.5-10 4.5-13 0z"/><path d="M16 12l5-3.5v7z"/><path d="M7.5 11.3h.01"/>' },
  { id: 'carrinho-bebe', rotulo: 'Carrinho de bebê', palavras: ['carrinho de bebe', 'bebe conforto', 'cadeirinha', 'cadeira de carro', 'moises'], svg: '<path d="M12 3.5a8 8 0 0 1 8 8h-8z"/><path d="M3 6.5h2.5l1.5 5h13a5.5 5.5 0 0 1-5.5 5.5H10A3 3 0 0 1 7 14"/><circle cx="9" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/>' },
  { id: 'mamadeira', rotulo: 'Mamadeira', palavras: ['mamadeira', 'chupeta', 'bomba de leite', 'esterilizador'], svg: '<path d="M10 3.5h4l.5 3h-5z"/><path d="M8.5 6.5h7v13a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M8.5 11h3M8.5 14h3M8.5 17h3"/>' },
  { id: 'formatura', rotulo: 'Formatura / curso', palavras: ['formatura', 'diploma', 'pos graduacao', 'mba', 'certificado', 'certificacao', 'mestrado', 'vestibular'], svg: '<path d="M2.5 9L12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c3 2.5 8 2.5 11 0V11M21.5 9v5"/>' },
  { id: 'idioma', rotulo: 'Idiomas', palavras: ['idioma', 'ingles', 'espanhol', 'frances', 'intercambio', 'traducao', 'duolingo'], svg: '<path d="M3.5 4.5h10v7.5H8l-3 2.5V12H3.5z"/><path d="M13.5 8.5h7V16H19v2.5L16 16h-5v-4"/>' },
];

/** Categorias do seletor (a ordem aqui é a ordem na tela). Ícone sem categoria vai para "Outros". */
export const GRUPOS = [
  { nome: 'Casa', ids: ['casa', 'predio', 'chave', 'sofa', 'cama', 'mesa', 'planta', 'limpeza', 'seguro', 'luminaria', 'espelho', 'quadro', 'tapete', 'cortina', 'travesseiro', 'panela', 'louca', 'regador'] },
  { nome: 'Eletrodomésticos', ids: ['eletro', 'fogao', 'micro-ondas', 'maquina-lavar', 'ar-condicionado', 'liquidificador', 'cafeteira', 'airfryer', 'aspirador', 'ventilador', 'ferro'] },
  { nome: 'Reforma e obra', ids: ['ferramentas', 'tijolo', 'piso', 'pintura', 'torneira', 'tomada', 'janela', 'porta', 'escada', 'furadeira'] },
  { nome: 'Dinheiro', ids: ['cofrinho', 'dinheiro', 'moedas', 'cartao', 'grafico', 'etiqueta'] },
  { nome: 'Mercado e comida', ids: ['carrinho', 'fruta', 'pao', 'carne', 'comida', 'pizza', 'cafe', 'doce', 'bebida', 'bolo'] },
  { nome: 'Saúde e beleza', ids: ['saude', 'consulta', 'remedio', 'dente', 'oculos', 'haltere', 'tesoura', 'perfume', 'maquiagem', 'secador'] },
  { nome: 'Roupas e acessórios', ids: ['camiseta', 'vestido', 'tenis', 'bolsa', 'relogio', 'joia', 'jaqueta', 'sapato', 'bone'] },
  { nome: 'Tecnologia', ids: ['celular', 'computador', 'tablet', 'tv', 'fone', 'camera', 'impressora', 'nuvem', 'jogo', 'teclado', 'mouse', 'smartwatch', 'caixa-som', 'microfone', 'pendrive', 'drone'] },
  { nome: 'Transporte', ids: ['carro', 'moto', 'onibus', 'metro', 'bicicleta', 'combustivel', 'pneu', 'estacionamento', 'patinete', 'capacete', 'barco'] },
  { nome: 'Viagem e lazer', ids: ['aviao', 'mala', 'mapa', 'guarda-sol', 'camping', 'ingresso', 'musica', 'livro', 'pipoca'] },
  { nome: 'Esporte e hobbies', ids: ['bola', 'raquete', 'skate', 'piscina', 'pesca', 'violao', 'arte', 'tabuleiro', 'trofeu'] },
  { nome: 'Família e pets', ids: ['bebe', 'brinquedo', 'pet', 'presente', 'aliancas', 'coracao', 'gato', 'peixe', 'carrinho-bebe', 'mamadeira'] },
  { nome: 'Estudo e trabalho', ids: ['escola', 'mochila', 'lapis', 'maleta', 'formatura', 'idioma'] },
  { nome: 'Outros', ids: ['caixa', 'estrela'] },
];

/* Ícones de contas do mês (luz, água, internet…): o Hit Delights é para objetivos de compra, então
   eles saem do seletor e das sugestões, mas continuam desenhados para listas antigas que os usam. */
const SO_LISTAS_ANTIGAS = new Set(['lampada', 'agua', 'gas', 'wifi', 'documento', 'calendario']);

/** Os ícones oferecidos no seletor. */
export const ICONES = TODOS.filter((i) => !SO_LISTAS_ANTIGAS.has(i.id));

const POR_ID = new Map(TODOS.map((i) => [i.id, i]));

/** O SVG completo de um ícone, ou null se o id não existe. */
export function svgIcone(id) {
  const i = POR_ID.get(id);
  return i ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${i.svg}</svg>` : null;
}

const sem = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Ícones cujas palavras-chave aparecem no nome do produto, do melhor para o pior. */
export function sugerirIcones(nome) {
  const n = ` ${sem(nome).replace(/[^a-z0-9]+/g, ' ')} `;
  if (!n.trim()) return [];
  return ICONES
    .map((i) => ({ i, pontos: i.palavras.reduce((t, p) => t + (n.includes(` ${p}`) ? p.length : 0), 0) }))
    .filter((x) => x.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos)
    .map((x) => x.i);
}

/** Busca por rótulo ou palavra-chave. */
export function buscarIcones(texto) {
  const t = sem(texto).trim();
  if (!t) return ICONES;
  return ICONES.filter((i) => sem(i.rotulo).includes(t) || i.palavras.some((p) => p.includes(t)));
}
