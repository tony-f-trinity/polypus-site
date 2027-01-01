/* Polypus — conteúdo do site.
   Este é o único arquivo que você precisa editar para adicionar ou mudar ferramentas e projetos.
   As páginas Início, Serviços, Ferramentas e Projetos leem daqui.

   SERVIÇOS
     nome, braco (área), descricao
     link:      endereço do serviço. Deixe '' para mostrar "Em breve".
     inclui:    nomes das ferramentas que o serviço reúne (aparecem como etiquetas no cartão)
     destaque:  true para aparecer na página inicial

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
  servicos: [
    { nome: 'Painel Polypus', braco: 'Casa e finanças', descricao: 'As ferramentas do Polypus num só lugar: um resumo com o custo das suas receitas, o andamento dos objetivos de compra, o veredito à vista ou parcelado, o gasto mensal com produtos de consumo o calendário com as próximas compras e os dias de pagamento, a divisão do salário entre os investimentos e o gasto comendo fora, tudo guiado pelo Caminho das finanças: investir primeiro, depois os gastos correntes, depois os opcionais, e cada ferramenta numa aba, com os mesmos dados salvos.', link: 'painel.html', inclui: ['Custo e nutrição de receitas', 'Hit Delights', 'À vista ou parcelado?', 'Consumo de produtos (com contas fixas e comer fora)', 'Caminho das finanças', 'Calendário de compras e pagamentos', 'Divisor de investimentos'], destaque: true }
  ],

  ferramentas: [
    { tipo: 'Nossa', nome: 'Custo e nutrição de receitas', braco: 'Alimentação', descricao: 'Cadastre preço e tabela nutricional dos alimentos e monte receitas: o site calcula o custo por porção e a informação nutricional final. No plano da semana (meal prep), mostra quanto custa comer em casa e a lista de compras.', link: 'receitas.html', quem: 'Polypus', destaque: true },
    { tipo: 'Nossa', nome: 'Hit Delights', braco: 'Finanças', descricao: 'Objetivos de compra: informe quanto você tem guardado e os produtos que quer comprar, com preço e prioridade de 0 a 5, e o site divide o dinheiro. Quem tem mais prioridade recebe mais. Feito para compras planejadas, não para contas do mês.', link: 'verba.html', quem: 'Polypus', destaque: true },
    { tipo: 'Nossa', nome: 'À vista ou parcelado?', braco: 'Finanças', descricao: 'Informe o preço à vista e o valor das parcelas: o site compara com deixar o dinheiro no CDI e pagar cada parcela com um resgate, já descontando o IR.', link: 'parcelas.html', quem: 'Polypus', destaque: true },
    { tipo: 'Nossa', nome: 'Consumo de produtos', braco: 'Casa', descricao: 'Cosméticos, limpeza, higiene, pet, escritório… tudo o que acaba e precisa ser comprado de novo (menos comida). Cadastre preço, embalagem, quanto usa e quantas vezes: o site calcula quando comprar outro e o gasto por mês de cada produto, de cada categoria e de todos juntos. Em outras abas ficam as contas fixas do mês (aluguel, luz, internet, parcelas) e o que você gasta comendo fora (com o vale-refeição descontado e a comparação com a marmita), tudo entrando no Caminho das finanças.', link: 'cosmeticos.html', quem: 'Polypus', destaque: true },
    { tipo: 'Nossa', nome: 'Calendário de compras e pagamentos', braco: 'Finanças', descricao: 'Um calendário com o dia de comprar de novo cada produto do Consumo de produtos e os seus dias de pagamento (dia fixo, 5º dia útil, último dia útil), com feriados nacionais. Mostra quanto das compras cai em cada período entre um pagamento e outro e exporta tudo para o calendário do celular.', link: 'calendario.html', quem: 'Polypus', destaque: true },
    { tipo: 'Nossa', nome: 'Divisor de investimentos', braco: 'Finanças', descricao: 'Informe o salário e a porcentagem que vai para investimentos: o site divide o valor entre as classes (reserva, renda fixa, ações, FIIs, exterior…) pelos pesos que você escolher, ou rebalanceia, mandando o aporte para o que está abaixo da meta.', link: 'investimentos.html', quem: 'Polypus', destaque: true },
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
