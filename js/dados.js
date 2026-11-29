/* Polypus — conteúdo do site.
   Este é o único arquivo que você precisa editar para adicionar ou mudar ferramentas e projetos.
   As páginas Início, Ferramentas e Projetos leem daqui.

   FERRAMENTAS
     tipo:      'Nossa' (feita pelo Polypus) ou 'Recomendada' (de outra organização)
     nome, braco (área), descricao
     link:      endereço da ferramenta. Deixe '' para mostrar "Em breve".
     quem:      quem mantém (usado nas recomendadas)
     destaque:  true para aparecer na página inicial
     situacao:  (opcional) 'Rascunho' para marcar uma ferramenta ainda em ideia

   PROJETOS
     id:        identificador fixo, sem espaços nem acentos (ex.: 'walkman'). Define o endereço
                da página do projeto (projeto.html?id=walkman) e onde as anotações ficam salvas.
                Não mude depois de criado, senão as anotações salvas deixam de aparecer.
     situacao:  'Em andamento', 'Planejado', 'Concluído' ou 'Rascunho'
     nome, braco, descricao
     inicio:    texto livre, ex.: 'mar 2026'
     atualizado: texto livre, ex.: '06 nov 2026'
     link:      (opcional) página externa do projeto. Deixe '' para usar a página própria (projeto.html).
     modelo:    arquivo 3D (.glb ou .gltf) na pasta modelos/, ex.: 'modelos/walkman.glb'.
                Deixe '' para mostrar "Modelo 3D em breve".
     imagem:    (opcional) foto ou render que aparece enquanto o modelo carrega, ex.: 'modelos/walkman.jpg'
     destaque:  true para aparecer na página inicial
*/
window.POLYPUS = {
  ferramentas: [
    { tipo: 'Nossa', nome: 'Custo e nutrição de receitas', braco: 'Alimentação', descricao: 'Cadastre preço e tabela nutricional dos alimentos e monte receitas: o site calcula o custo por porção e a informação nutricional final.', link: 'receitas.html', quem: 'Polypus', destaque: true },
    { tipo: 'Nossa', nome: 'Distribuidor de verba por prioridade', braco: 'Finanças', descricao: 'Informe quanto você tem e os produtos com preço e prioridade de 0 a 5: o site divide a verba, dando uma fatia maior do preço a quem tem mais prioridade.', link: 'verba.html', quem: 'Polypus', destaque: true },
    { tipo: 'Nossa', nome: 'À vista ou parcelado?', braco: 'Finanças', descricao: 'Informe o preço à vista e o valor das parcelas: o site compara com deixar o dinheiro no CDI e pagar cada parcela com um resgate, já descontando o IR.', link: 'parcelas.html', quem: 'Polypus', destaque: true },
    { tipo: 'Nossa', nome: 'Consumo de cosméticos', braco: 'Cuidados pessoais', descricao: 'Cadastre seus cosméticos com preço, tamanho da embalagem, quanto usa e quantas vezes: o site calcula quando comprar outro e o gasto mensal de cada um e de todos juntos.', link: 'cosmeticos.html', quem: 'Polypus', destaque: true },
    { tipo: 'Nossa', situacao: 'Rascunho', nome: 'Boletim de tarefas diário em impressora térmica', braco: 'Produtividade', descricao: 'Todo dia, imprime numa impressora térmica um boletim com as tarefas do dia. Definir fonte das tarefas, impressora e formato.', link: '', quem: 'Polypus', destaque: false },
    { tipo: 'Nossa', situacao: 'Rascunho', nome: 'Onde Abastecer', braco: 'Mobilidade', descricao: 'Compara postos de combustível pelo preço e pela distância para mostrar onde compensa abastecer. Definir fonte dos preços, combustíveis e região.', link: '', quem: 'Polypus', destaque: false },
    { tipo: 'Recomendada', nome: 'Consumer Rights Wiki', braco: 'Direitos do consumidor', descricao: 'Wiki colaborativa (em inglês) que documenta práticas abusivas de empresas contra consumidores: obsolescência programada, assinaturas forçadas, coleta de dados e produtos que deixam de funcionar.', link: 'https://consumerrights.wiki/w/Main_Page', quem: 'Consumer Action Taskforce', destaque: false }
  ],

  projetos: [
    { situacao: 'Rascunho', id: 'walkman', nome: 'Walkman', braco: 'Eletrônica', descricao: 'Tocador de música portátil próprio. Definir formato, mídia e bateria.', inicio: '', atualizado: '10 nov 2026', link: '', modelo: '', imagem: '', destaque: true },
    { situacao: 'Rascunho', id: 'computador-portatil', nome: 'Computador portátil', braco: 'Eletrônica', descricao: 'Computador portátil montado por nós. Definir peças, carcaça e alimentação.', inicio: '', atualizado: '10 nov 2026', link: '', modelo: '', imagem: '', destaque: true },
    { situacao: 'Rascunho', id: 'sistema-termico', nome: 'Sistema térmico', braco: 'Energia', descricao: 'Sistema para aquecer ou resfriar. Definir uso, escala e fonte de energia.', inicio: '', atualizado: '10 nov 2026', link: '', modelo: '', imagem: '', destaque: true },
    { situacao: 'Rascunho', id: 'bicicleta-eletrica', nome: 'Bicicleta elétrica', braco: 'Mobilidade', descricao: 'Conversão ou montagem de bicicleta elétrica. Definir motor, bateria e autonomia.', inicio: '', atualizado: '10 nov 2026', link: '', modelo: '', imagem: '', destaque: true },
    { situacao: 'Rascunho', id: 'porta-objetos', nome: 'Porta-objetos', braco: 'Móveis', descricao: 'Organizador para guardar objetos. Definir medidas, material e onde vai ficar.', inicio: '', atualizado: '10 nov 2026', link: '', modelo: '', imagem: '', destaque: false },
    { situacao: 'Rascunho', id: 'mesa', nome: 'Mesa', braco: 'Móveis', descricao: 'Mesa própria. Definir uso, medidas e material.', inicio: '', atualizado: '10 nov 2026', link: '', modelo: '', imagem: '', destaque: false },
    { situacao: 'Rascunho', id: 'sistema-de-cintos', nome: 'Sistema de Cintos', braco: 'Vestuário', descricao: 'Sistema de cintos próprio. Definir uso, fivela e material.', inicio: '', atualizado: '16 nov 2026', link: '', modelo: '', imagem: '', destaque: false },
    { situacao: 'Rascunho', id: 'self-host', nome: 'Seja dono dos seus dados: Self Host Everything', braco: 'Tecnologia', descricao: 'Hospedar nossos próprios serviços em vez de depender de nuvens de terceiros. Definir servidor, serviços e backup.', inicio: '', atualizado: '16 nov 2026', link: '', modelo: '', imagem: '', destaque: false }
  ]
};
