/* Polypus — conteúdo do site.
   Este é o único arquivo que você precisa editar para adicionar ou mudar ferramentas e projetos.
   As páginas Início, Ferramentas e Projetos leem daqui.

   FERRAMENTAS
     tipo:      'Nossa' (feita pelo Polypus) ou 'Recomendada' (de outra organização)
     nome, braco (área), descricao
     link:      endereço da ferramenta. Deixe '' para mostrar "Em breve".
     quem:      quem mantém (usado nas recomendadas)
     destaque:  true para aparecer na página inicial

   PROJETOS
     situacao:  'Em andamento', 'Planejado', 'Concluído' ou 'Rascunho'
     nome, braco, descricao
     inicio:    texto livre, ex.: 'mar 2026'
     atualizado: texto livre, ex.: '06 nov 2026'
     link:      página do projeto ('' se ainda não tiver)
     modelo:    arquivo 3D (.glb ou .gltf) na pasta modelos/, ex.: 'modelos/walkman.glb'.
                Deixe '' para mostrar "Modelo 3D em breve".
     imagem:    (opcional) foto ou render que aparece enquanto o modelo carrega, ex.: 'modelos/walkman.jpg'
     destaque:  true para aparecer na página inicial
*/
window.POLYPUS = {
  ferramentas: [
    { tipo: 'Nossa', nome: 'Custo e nutrição de receitas', braco: 'Alimentação', descricao: 'Cadastre preço e tabela nutricional dos alimentos e monte receitas: o site calcula o custo por porção e a informação nutricional final.', link: 'receitas.html', quem: 'Polypus', destaque: true },
    { tipo: 'Nossa', nome: 'Distribuidor de verba por prioridade', braco: 'Finanças', descricao: 'Informe quanto você tem e os produtos com preço e prioridade de 0 a 5: o site divide a verba, dando uma fatia maior do preço a quem tem mais prioridade.', link: 'verba.html', quem: 'Polypus', destaque: true },
    { tipo: 'Nossa', nome: 'À vista ou parcelado?', braco: 'Finanças', descricao: 'Informe o preço à vista e o valor das parcelas: o site compara com deixar o dinheiro no CDI e pagar cada parcela com um resgate, já descontando o IR.', link: 'parcelas.html', quem: 'Polypus', destaque: true }
  ],

  projetos: [
    { situacao: 'Rascunho', nome: 'Walkman', braco: 'Eletrônica', descricao: 'Tocador de música portátil próprio. Definir formato, mídia e bateria.', inicio: '', atualizado: '10 nov 2026', link: '', modelo: '', imagem: '', destaque: true },
    { situacao: 'Rascunho', nome: 'Computador portátil', braco: 'Eletrônica', descricao: 'Computador portátil montado por nós. Definir peças, carcaça e alimentação.', inicio: '', atualizado: '10 nov 2026', link: '', modelo: '', imagem: '', destaque: true },
    { situacao: 'Rascunho', nome: 'Sistema térmico', braco: 'Energia', descricao: 'Sistema para aquecer ou resfriar. Definir uso, escala e fonte de energia.', inicio: '', atualizado: '10 nov 2026', link: '', modelo: '', imagem: '', destaque: true },
    { situacao: 'Rascunho', nome: 'Bicicleta elétrica', braco: 'Mobilidade', descricao: 'Conversão ou montagem de bicicleta elétrica. Definir motor, bateria e autonomia.', inicio: '', atualizado: '10 nov 2026', link: '', modelo: '', imagem: '', destaque: true },
    { situacao: 'Rascunho', nome: 'Porta-objetos', braco: 'Móveis', descricao: 'Organizador para guardar objetos. Definir medidas, material e onde vai ficar.', inicio: '', atualizado: '10 nov 2026', link: '', modelo: '', imagem: '', destaque: false },
    { situacao: 'Rascunho', nome: 'Mesa', braco: 'Móveis', descricao: 'Mesa própria. Definir uso, medidas e material.', inicio: '', atualizado: '10 nov 2026', link: '', modelo: '', imagem: '', destaque: false }
  ]
};
