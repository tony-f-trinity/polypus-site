/* Polypus · Distribuidor de verba — cliparts em preto e branco para ilustrar os produtos.
   Desenhos em traço, numa grade de 24×24, com a cor do texto (currentColor): ficam pretos no
   tema claro e brancos no escuro. Cada ícone tem palavras-chave para a sugestão automática a
   partir do nome do produto. No CSV o produto guarda só "icone:<id>". */

export const ICONES = [
  { id: 'casa', rotulo: 'Casa', palavras: ['casa', 'aluguel', 'moradia', 'lar', 'condominio', 'iptu', 'hipoteca'], svg: '<path d="M3 11l9-7 9 7"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>' },
  { id: 'predio', rotulo: 'Prédio', palavras: ['predio', 'apartamento', 'escritorio', 'empresa', 'condominio'], svg: '<rect x="5" y="3" width="14" height="18"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M11 21v-3h2v3"/>' },
  { id: 'lampada', rotulo: 'Luz', palavras: ['luz', 'energia', 'eletrica', 'lampada', 'eletricidade', 'ideia'], svg: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>' },
  { id: 'agua', rotulo: 'Água', palavras: ['agua', 'saneamento', 'esgoto', 'galao'], svg: '<path d="M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11z"/><path d="M9.5 14.5A2.5 2.5 0 0 0 12 17"/>' },
  { id: 'gas', rotulo: 'Gás', palavras: ['gas', 'botijao', 'fogo', 'aquecimento'], svg: '<path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .3 2 1.2 3 2.5 3.5C11 9 11.5 6 12 3z"/>' },
  { id: 'wifi', rotulo: 'Internet', palavras: ['internet', 'wifi', 'banda', 'provedor', 'fibra', 'rede'], svg: '<path d="M2.5 9a14 14 0 0 1 19 0"/><path d="M5.5 12.5a9.5 9.5 0 0 1 13 0"/><path d="M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/>' },
  { id: 'celular', rotulo: 'Celular', palavras: ['celular', 'telefone', 'smartphone', 'iphone', 'plano', 'chip'], svg: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>' },
  { id: 'computador', rotulo: 'Computador', palavras: ['computador', 'notebook', 'laptop', 'pc', 'monitor', 'teclado', 'mouse'], svg: '<rect x="4" y="5" width="16" height="11" rx="1"/><path d="M2 19h20"/>' },
  { id: 'tv', rotulo: 'TV / streaming', palavras: ['tv', 'televisao', 'streaming', 'netflix', 'assinatura', 'filme', 'serie', 'cinema'], svg: '<rect x="3" y="6" width="18" height="12" rx="1"/><path d="M8 21h8M9 2.5l3 3.5 3-3.5"/><path d="M10.5 10v4l3.5-2z"/>' },
  { id: 'fone', rotulo: 'Fone', palavras: ['fone', 'headphone', 'headset', 'audio', 'som', 'caixa de som'], svg: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1"/><rect x="17" y="14" width="4" height="6" rx="1"/>' },
  { id: 'carrinho', rotulo: 'Mercado', palavras: ['mercado', 'supermercado', 'compras', 'feira', 'carrinho', 'atacado'], svg: '<path d="M3 4h2.5l2.2 10.5h10.5L20.5 7H6.6"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>' },
  { id: 'comida', rotulo: 'Comida', palavras: ['comida', 'restaurante', 'almoco', 'jantar', 'lanche', 'delivery', 'ifood', 'refeicao'], svg: '<path d="M5 3v5a2 2 0 0 0 4 0V3M7 3v18"/><path d="M17 21V3c-2 1.5-3 4-3 7v3h3"/>' },
  { id: 'cafe', rotulo: 'Café', palavras: ['cafe', 'padaria', 'cafeteira', 'cha'], svg: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5h-2"/><path d="M8 3c-.8 1 .8 2 0 3M12 3c-.8 1 .8 2 0 3"/><path d="M3 21h15"/>' },
  { id: 'remedio', rotulo: 'Remédio', palavras: ['remedio', 'farmacia', 'medicamento', 'vitamina', 'drogaria'], svg: '<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M9.5 9.5l5 5"/>' },
  { id: 'saude', rotulo: 'Saúde', palavras: ['saude', 'medico', 'consulta', 'plano de saude', 'hospital', 'exame', 'terapia', 'dentista'], svg: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/><path d="M7 12h2.5l1.5-2.5 2 4.5 1.5-2H17"/>' },
  { id: 'haltere', rotulo: 'Academia', palavras: ['academia', 'treino', 'musculacao', 'ginastica', 'crossfit', 'esporte', 'personal'], svg: '<rect x="5" y="6" width="3" height="12" rx="1"/><rect x="16" y="6" width="3" height="12" rx="1"/><path d="M8 12h8M3 9.5v5M21 9.5v5"/>' },
  { id: 'tenis', rotulo: 'Tênis / calçado', palavras: ['tenis', 'sapato', 'calcado', 'corrida', 'chinelo', 'bota', 'sandalia'], svg: '<path d="M3 17v-6.5L7 9l2.5 2.5c1.5 1 3.5 1.2 5 1.6 3 .8 6 1.6 6 3.9v1z"/><path d="M3 20h18"/><path d="M10 12.5l1-1.5M12.5 13.2l1-1.5"/>' },
  { id: 'camiseta', rotulo: 'Roupa', palavras: ['roupa', 'camiseta', 'camisa', 'calca', 'vestido', 'blusa', 'casaco', 'uniforme'], svg: '<path d="M8 3L3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z"/>' },
  { id: 'aviao', rotulo: 'Viagem', palavras: ['viagem', 'passagem', 'aviao', 'ferias', 'voo', 'hotel', 'turismo'], svg: '<path d="M2.5 13.5l7-1.5 5-8.5h2.5L15 12l5-1 1.5-2H23l-1.5 4.5L23 18h-1.5L20 16l-5-1 2 8.5h-2.5l-5-8.5-7-1.5z" transform="scale(.92) translate(1 0)"/>' },
  { id: 'mala', rotulo: 'Mala', palavras: ['mala', 'bagagem', 'mochila', 'bolsa'], svg: '<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M9 7V4.5h6V7M9 7v13M15 7v13"/>' },
  { id: 'carro', rotulo: 'Carro', palavras: ['carro', 'veiculo', 'ipva', 'seguro', 'mecanico', 'revisao', 'oficina', 'estacionamento'], svg: '<path d="M4.5 13l1.7-4.5A2 2 0 0 1 8.1 7h7.8a2 2 0 0 1 1.9 1.5L19.5 13"/><rect x="3" y="13" width="18" height="5" rx="1"/><path d="M6 18v2M18 18v2"/><circle cx="7" cy="15.5" r=".8"/><circle cx="17" cy="15.5" r=".8"/>' },
  { id: 'onibus', rotulo: 'Transporte', palavras: ['onibus', 'transporte', 'metro', 'passe', 'trem', 'uber', 'taxi', 'bilhete'], svg: '<rect x="4" y="3" width="16" height="15" rx="2"/><path d="M4 11h16M8 21v-3M16 21v-3"/><circle cx="8" cy="14.5" r="1"/><circle cx="16" cy="14.5" r="1"/>' },
  { id: 'bicicleta', rotulo: 'Bicicleta', palavras: ['bicicleta', 'bike', 'pedal', 'ciclismo'], svg: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-7h5l3 7M10 9l3 7H6M13.5 6H16l-1 3"/>' },
  { id: 'combustivel', rotulo: 'Combustível', palavras: ['combustivel', 'gasolina', 'etanol', 'diesel', 'posto', 'abastecer'], svg: '<rect x="4" y="3" width="10" height="18" rx="1"/><path d="M4 10h10M14 8l3 2v8a1.5 1.5 0 0 0 3 0V8l-2-3"/><path d="M2.5 21h13"/>' },
  { id: 'ferramentas', rotulo: 'Ferramentas / obra', palavras: ['ferramenta', 'obra', 'mao de obra', 'conserto', 'manutencao', 'reparo', 'reforma', 'pedreiro', 'eletricista', 'encanador'], svg: '<path d="M15 4a5 5 0 0 0-4.6 6.9l-6.9 6.9a1.9 1.9 0 0 0 2.7 2.7l6.9-6.9A5 5 0 0 0 20 9l-3 1.5-2.5-2.5L16 5z"/>' },
  { id: 'piso', rotulo: 'Piso / revestimento', palavras: ['piso', 'azulejo', 'revestimento', 'porcelanato', 'ceramica', 'tijolo', 'parede'], svg: '<rect x="3" y="3" width="18" height="18"/><path d="M3 9h18M3 15h18M9 3v6M15 9v6M9 15v6"/>' },
  { id: 'pintura', rotulo: 'Pintura', palavras: ['pintura', 'tinta', 'pintor', 'rolo', 'pincel'], svg: '<rect x="4" y="3" width="14" height="6" rx="1"/><path d="M18 6h2v5h-8v3"/><rect x="10.5" y="14" width="3" height="7" rx="1"/>' },
  { id: 'torneira', rotulo: 'Louças e metais', palavras: ['torneira', 'louca', 'metais', 'pia', 'chuveiro', 'banheiro', 'vaso', 'encanamento'], svg: '<path d="M3 9h10a4 4 0 0 1 4 4v1.5h-3V13a1 1 0 0 0-1-1H3z"/><path d="M8 9V6M5.5 6h5"/><path d="M15.5 17.5v1M15.5 20.5v1"/>' },
  { id: 'sofa', rotulo: 'Móveis', palavras: ['movel', 'moveis', 'sofa', 'mesa', 'cadeira', 'armario', 'estante', 'decoracao'], svg: '<path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M3 11a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v6H3z"/><path d="M5 17v2M19 17v2"/>' },
  { id: 'cama', rotulo: 'Cama', palavras: ['cama', 'colchao', 'quarto', 'travesseiro', 'lencol'], svg: '<path d="M3 6v13M3 15h18v4M21 15v-3a2 2 0 0 0-2-2h-8v5"/><circle cx="7" cy="11.5" r="1.8"/>' },
  { id: 'eletro', rotulo: 'Eletrodoméstico', palavras: ['geladeira', 'fogao', 'maquina', 'lavar', 'microondas', 'eletrodomestico', 'freezer', 'ar condicionado'], svg: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M5 9h14M8 5.5v1.5M8 11.5v3"/>' },
  { id: 'livro', rotulo: 'Livro', palavras: ['livro', 'leitura', 'apostila', 'revista', 'livraria'], svg: '<path d="M4 4.5h6a2 2 0 0 1 2 2V20a2 2 0 0 0-2-2H4z"/><path d="M20 4.5h-6a2 2 0 0 0-2 2V20a2 2 0 0 1 2-2h6z"/>' },
  { id: 'escola', rotulo: 'Educação', palavras: ['escola', 'faculdade', 'curso', 'mensalidade', 'educacao', 'estudo', 'matricula', 'material escolar', 'aula'], svg: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c2 2 10 2 12 0v-5"/><path d="M22 9v6"/>' },
  { id: 'presente', rotulo: 'Presente', palavras: ['presente', 'aniversario', 'natal', 'lembranca', 'festa', 'casamento'], svg: '<rect x="3" y="8" width="18" height="4"/><path d="M5 12v9h14v-9M12 8v13"/><path d="M12 8C10 4 6.5 4.5 7.5 7 8 8 12 8 12 8zM12 8c2-4 5.5-3.5 4.5-1-.5 1-4.5 1-4.5 1z"/>' },
  { id: 'pet', rotulo: 'Pet', palavras: ['pet', 'cachorro', 'gato', 'racao', 'veterinario', 'petshop', 'banho e tosa'], svg: '<circle cx="5.5" cy="11" r="1.8"/><circle cx="9.5" cy="6.5" r="1.8"/><circle cx="14.5" cy="6.5" r="1.8"/><circle cx="18.5" cy="11" r="1.8"/><path d="M12 12c-3 0-5.5 4-5 6s2.5 2 5 1 4.5 1 5-1-2-6-5-6z"/>' },
  { id: 'bebe', rotulo: 'Bebê', palavras: ['bebe', 'fralda', 'mamadeira', 'enxoval', 'creche', 'berco', 'filho'], svg: '<path d="M9 8h6v11a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z"/><path d="M10 8V6.5a2 2 0 0 1 4 0V8"/><path d="M12 4.5V3M9 12h2M9 15h2"/>' },
  { id: 'musica', rotulo: 'Música', palavras: ['musica', 'show', 'instrumento', 'violao', 'spotify', 'ingresso'], svg: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>' },
  { id: 'jogo', rotulo: 'Jogos', palavras: ['jogo', 'game', 'videogame', 'console', 'playstation', 'xbox', 'nintendo', 'controle'], svg: '<path d="M7 8h10a4 4 0 0 1 4 4l.5 4a2.5 2.5 0 0 1-4.5 1.5L15.5 16h-7L7 17.5A2.5 2.5 0 0 1 2.5 16L3 12a4 4 0 0 1 4-4z"/><path d="M7 10.5v3M5.5 12h3"/><circle cx="16" cy="11" r=".8"/><circle cx="17.5" cy="13.5" r=".8"/>' },
  { id: 'guarda-sol', rotulo: 'Lazer', palavras: ['lazer', 'praia', 'passeio', 'parque', 'diversao', 'fim de semana'], svg: '<path d="M3 11a9 9 0 0 1 18 0z"/><path d="M12 11v8a2 2 0 0 1-4 0"/>' },
  { id: 'planta', rotulo: 'Planta / jardim', palavras: ['planta', 'jardim', 'vaso', 'jardinagem', 'flor', 'horta'], svg: '<path d="M7 14h10l-1.5 7h-7z"/><path d="M12 14V8"/><path d="M12 10c0-3 2-5 6-5 0 3-2 5-6 5zM12 8C12 5.5 10.5 4 7 4c0 2.5 1.5 4 5 4z"/>' },
  { id: 'dinheiro', rotulo: 'Dinheiro', palavras: ['dinheiro', 'emprestimo', 'divida', 'parcela', 'pagamento', 'pix', 'salario'], svg: '<rect x="2.5" y="6" width="19" height="12" rx="1"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v5M18 9.5v5"/>' },
  { id: 'cofrinho', rotulo: 'Poupança', palavras: ['poupanca', 'reserva', 'investimento', 'emergencia', 'economia', 'cofrinho', 'guardar'], svg: '<path d="M5 11a7 6 0 0 1 12.5-2.5H20V12l-1.6.8A6.5 6 0 0 1 16 16v3h-2.5v-1.6a8 8 0 0 1-3 0V19H8v-3a6 6 0 0 1-3-5z"/><path d="M10 7.5h3M5 11H3.5"/><circle cx="16" cy="10.5" r=".7"/>' },
  { id: 'cartao', rotulo: 'Cartão', palavras: ['cartao', 'credito', 'fatura', 'anuidade', 'banco', 'tarifa'], svg: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 9.5h19M6 15h4"/>' },
  { id: 'documento', rotulo: 'Conta / boleto', palavras: ['conta', 'boleto', 'imposto', 'taxa', 'documento', 'contador', 'cartorio', 'multa'], svg: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 11h6M9 14h6M9 17h4"/>' },
  { id: 'caixa', rotulo: 'Pacote', palavras: ['caixa', 'pacote', 'encomenda', 'mudanca', 'frete', 'entrega', 'produto'], svg: '<path d="M3 7.5l9-4.5 9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5l9 4.5 9-4.5M12 12v9"/>' },
  { id: 'estrela', rotulo: 'Desejo', palavras: ['desejo', 'sonho', 'meta', 'objetivo', 'especial'], svg: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>' },
];

const POR_ID = new Map(ICONES.map((i) => [i.id, i]));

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
