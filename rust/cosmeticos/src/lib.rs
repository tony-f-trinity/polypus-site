//! Polypus · Consumo de produtos (cosméticos, limpeza, higiene, pet… tudo o que acaba, menos comida)
//! — núcleo em Rust, compilado para WebAssembly.
//!
//! Toda a regra mora aqui: a lista de produtos, a leitura e a formatação de valores,
//! quantidades e datas, o cálculo de duração, data de compra e gasto, e o resumo que a tela
//! mostra (já com os textos prontos). O JavaScript da página só desenha a tela, informa a
//! data de hoje e guarda o JSON no localStorage.

pub mod arquivo;
pub mod calculo;
pub mod formato;

use calculo::{calcular, faltas, Calculo, Categoria, Entrada, Periodo, Unidade, MAX_VEZES};
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

pub const VERSAO_FORMATO: u32 = 1;
pub const ANTECEDENCIA_PADRAO: u32 = 7;
pub const MAX_ANTECEDENCIA: u32 = 365;

fn json<T: Serialize>(v: &T) -> String {
    serde_json::to_string(v).unwrap_or_else(|_| "null".into())
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Produto {
    #[serde(default)]
    pub id: u32,
    #[serde(default)]
    pub nome: String,
    #[serde(default)]
    pub categoria: Categoria,
    /// Centavos.
    #[serde(default)]
    pub preco: i64,
    /// Tamanho da embalagem, em milésimos da unidade (400 ml = 400000).
    #[serde(default)]
    pub embalagem: i64,
    #[serde(default)]
    pub unidade: Unidade,
    /// Quanto se usa de cada vez, em milésimos da unidade.
    #[serde(default)]
    pub por_uso: i64,
    /// Quantas vezes se usa por período.
    #[serde(default)]
    pub vezes: u32,
    #[serde(default)]
    pub periodo: Periodo,
    /// Quando a embalagem atual foi aberta ("aaaa-mm-dd"), ou vazio.
    #[serde(default)]
    pub aberto: String,
}

impl Produto {
    fn entrada(&self) -> Entrada {
        Entrada {
            preco: self.preco,
            embalagem: self.embalagem,
            por_uso: self.por_uso,
            vezes: self.vezes,
            periodo: self.periodo,
            aberto: formato::ler_data(&self.aberto),
        }
    }
    fn nome_ou_padrao(&self) -> String {
        if self.nome.trim().is_empty() { "Sem nome".into() } else { self.nome.clone() }
    }
}

fn antecedencia_padrao() -> u32 {
    ANTECEDENCIA_PADRAO
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Dados {
    /// Marca que identifica o arquivo como uma lista desta calculadora.
    #[serde(default)]
    pub formato: String,
    #[serde(default)]
    pub versao: u32,
    /// Quantos dias antes de acabar a pessoa quer comprar o próximo.
    #[serde(default = "antecedencia_padrao")]
    pub antecedencia: u32,
    #[serde(default)]
    pub produtos: Vec<Produto>,
}

impl Default for Dados {
    fn default() -> Self {
        Dados { formato: String::new(), versao: VERSAO_FORMATO, antecedencia: ANTECEDENCIA_PADRAO, produtos: Vec::new() }
    }
}

impl Dados {
    /// Corrige valores fora da faixa e refaz os ids (1, 2, 3…).
    fn arrumar(mut self) -> Dados {
        self.formato = arquivo::MARCA.into();
        self.versao = VERSAO_FORMATO;
        self.antecedencia = self.antecedencia.min(MAX_ANTECEDENCIA);
        for (k, p) in self.produtos.iter_mut().enumerate() {
            p.id = k as u32 + 1;
            p.preco = p.preco.clamp(0, formato::LIMITE);
            p.embalagem = p.embalagem.clamp(0, formato::LIMITE_QTD);
            p.por_uso = p.por_uso.clamp(0, formato::LIMITE_QTD);
            p.vezes = p.vezes.min(MAX_VEZES);
            p.aberto = formato::ler_data(&p.aberto).map(formato::data_iso).unwrap_or_default();
        }
        self
    }
}

/// Lista de exemplo, com datas contadas a partir de hoje para mostrar todos os casos.
pub fn exemplo_dados(hoje: i64) -> Dados {
    #[allow(clippy::too_many_arguments)]
    let p = |categoria: Categoria, nome: &str, preco: i64, embalagem: i64, unidade: Unidade, por_uso: i64, vezes: u32, periodo: Periodo, dias_atras: Option<i64>| Produto {
        id: 0,
        nome: nome.into(),
        categoria,
        preco,
        embalagem,
        unidade,
        por_uso,
        vezes,
        periodo,
        aberto: dias_atras.map(|d| formato::data_iso(hoje - d)).unwrap_or_default(),
    };
    use Categoria::*;
    use Periodo::*;
    use Unidade::*;
    Dados {
        produtos: vec![
            p(Pessoal, "Shampoo", 3290, 400_000, Ml, 8_000, 4, Semana, Some(60)),
            p(Pessoal, "Condicionador", 2490, 200_000, Ml, 10_000, 4, Semana, Some(30)),
            p(Pessoal, "Protetor solar facial", 7990, 50_000, G, 1_200, 1, Dia, Some(20)),
            p(Pessoal, "Hidratante corporal", 4500, 400_000, Ml, 5_000, 1, Dia, Some(15)),
            p(Pessoal, "Desodorante roll-on", 1590, 50_000, Ml, 800, 1, Dia, Some(66)),
            p(Pessoal, "Fio dental", 1290, 50_000, M, 400, 1, Dia, Some(40)),
            p(Limpeza, "Detergente", 290, 500_000, Ml, 15_000, 2, Dia, Some(8)),
            p(Limpeza, "Papel toalha (rolos)", 1190, 2_000, Un, 1_000, 1, Semana, Some(3)),
            p(Lavanderia, "Sabão líquido para roupas", 4290, 3_000_000, Ml, 120_000, 3, Semana, Some(12)),
            p(Casa, "Refil do filtro de água", 8990, 1_000, Un, 1_000, 2, Ano, Some(90)),
            p(Casa, "Pilhas AA", 2490, 4_000, Un, 2_000, 6, Ano, None),
            p(Pet, "Areia higiênica do gato", 3490, 4_000_000, G, 300_000, 1, Semana, Some(10)),
        ],
        ..Default::default()
    }
    .arrumar()
}

// ---------- O que a tela recebe ----------

#[derive(Serialize)]
struct ProdutoCampo<'a> {
    id: u32,
    nome: &'a str,
    categoria: &'static str,
    preco: String,
    embalagem: String,
    unidade: &'static str,
    por_uso: String,
    vezes: String,
    periodo: &'static str,
    aberto: &'a str,
}

impl<'a> From<&'a Produto> for ProdutoCampo<'a> {
    fn from(p: &'a Produto) -> Self {
        let q = |m: i64| if m > 0 { formato::quantidade(m) } else { String::new() };
        ProdutoCampo {
            id: p.id,
            nome: &p.nome,
            categoria: p.categoria.chave(),
            preco: if p.preco > 0 { formato::campo(p.preco) } else { String::new() },
            embalagem: q(p.embalagem),
            unidade: p.unidade.chave(),
            por_uso: q(p.por_uso),
            vezes: if p.vezes > 0 { p.vezes.to_string() } else { String::new() },
            periodo: p.periodo.chave(),
            aberto: &p.aberto,
        }
    }
}

#[derive(Serialize)]
struct Opcao {
    chave: &'static str,
    nome: &'static str,
}

#[derive(Serialize)]
struct Bloco {
    rotulo: &'static str,
    valor: String,
    detalhe: String,
}

#[derive(Serialize)]
struct ItemVista {
    id: u32,
    nome: String,
    categoria: &'static str,
    categoria_nome: &'static str,
    /// "acabou", "comprar", "ok" ou "sem-data".
    estado: &'static str,
    selo: &'static str,
    /// Frase principal: "Acaba em 5 dias", "Compre em 20 dias"…
    quando: String,
    /// Datas: "Compre até 12/12/2026 · acaba por volta de 19/12/2026".
    datas: Option<String>,
    /// Parte da embalagem que resta (0 a 1), se se sabe quando foi aberta.
    restante: Option<f64>,
    restante_txt: Option<String>,
    rendimento: String,
    mensal: String,
    anual: String,
    por_uso: String,
    /// Parte do gasto mensal total (0 a 1).
    parte: f64,
    parte_txt: String,
}

/// Gasto de uma categoria, do maior para o menor.
#[derive(Serialize)]
struct GastoCategoria {
    chave: &'static str,
    nome: &'static str,
    mensal: String,
    anual: String,
    produtos: usize,
    /// Parte do gasto mensal total (0 a 1).
    parte: f64,
    parte_txt: String,
}

#[derive(Serialize)]
struct Incompleto {
    id: u32,
    nome: String,
    falta: String,
}

#[derive(Serialize)]
struct Resultado {
    vazio: bool,
    resumo: Vec<Bloco>,
    itens: Vec<ItemVista>,
    por_categoria: Vec<GastoCategoria>,
    incompletos: Vec<Incompleto>,
}

fn opcoes<T: Copy>(todas: &[T], chave: fn(T) -> &'static str, nome: fn(T) -> &'static str) -> String {
    json(&todas.iter().map(|t| Opcao { chave: chave(*t), nome: nome(*t) }).collect::<Vec<_>>())
}

fn lista_e(partes: &[&str]) -> String {
    match partes {
        [] => String::new(),
        [a] => a.to_string(),
        [resto @ .., ultimo] => format!("{} e {ultimo}", resto.join(", ")),
    }
}

fn hoje_de(texto: &str) -> i64 {
    formato::ler_data(texto).unwrap_or(0)
}

/// Os produtos que uma pessoa consome e repõe (o nome vem da primeira versão, só de cosméticos).
// ---------- Compras previstas (usado pelo Calendário, rust/calendario) ----------

/// Lê a lista que o Consumo salvou no navegador (o mesmo JSON de `exportar`). Texto inválido → `None`.
pub fn ler_salvo(texto: &str) -> Option<Dados> {
    serde_json::from_str::<Dados>(texto).ok().map(Dados::arrumar)
}

/// Uma compra prevista de um produto: o dia de comprar a próxima embalagem.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct CompraPrevista {
    pub id: u32,
    pub nome: String,
    pub categoria: &'static str,
    pub categoria_nome: &'static str,
    /// Dia de comprar (dias desde 1970).
    pub comprar: i64,
    /// Dia em que a embalagem da vez deve acabar.
    pub acaba: i64,
    /// Preço de uma embalagem, em centavos.
    pub preco: i64,
    /// A data de compra já passou e a pessoa ainda não marcou "Comprei um novo".
    pub atrasada: bool,
}

/// Máximo de compras de um mesmo produto num intervalo (produtos que acabam em horas não lotam o calendário).
const MAX_COMPRAS_PRODUTO: usize = 120;

/// Todas as compras previstas entre `de` e `ate` (inclusive), em ordem de data.
///
/// A embalagem aberta acaba em `aberto + duração`; a próxima começa quando ela acaba e dura o
/// mesmo tanto, e assim por diante. Cada compra fica `antecedencia` dias antes do fim da
/// embalagem que ela substitui. Se a embalagem já devia ter acabado antes de hoje, a compra
/// aparece como atrasada (no dia previsto, se estiver no intervalo, ou hoje) e as próximas
/// passam a contar como se uma embalagem nova fosse aberta hoje.
pub fn compras_previstas(dados: &Dados, hoje: i64, de: i64, ate: i64) -> Vec<CompraPrevista> {
    let antecedencia = dados.antecedencia as i64;
    let mut out = Vec::new();
    for p in &dados.produtos {
        let Some(c) = calcular(&p.entrada(), hoje) else { continue };
        let Some(aberto) = formato::ler_data(&p.aberto) else { continue };
        if !c.duracao.is_finite() || c.duracao <= 0.0 {
            continue;
        }
        let nova = |comprar: i64, acaba: i64, atrasada: bool| CompraPrevista {
            id: p.id,
            nome: p.nome_ou_padrao(),
            categoria: p.categoria.chave(),
            categoria_nome: p.categoria.nome(),
            comprar,
            acaba,
            preco: p.preco,
            atrasada,
        };
        let mut inicio = aberto;
        let acaba0 = aberto + c.duracao.floor() as i64;
        if acaba0 < hoje {
            // acabou e ninguém marcou a compra: fica pendente hoje (ou no dia previsto, se está à vista)
            let comprar0 = acaba0 - antecedencia;
            let dia = if comprar0 >= de { comprar0 } else { hoje };
            if (de..=ate).contains(&dia) {
                out.push(nova(dia, acaba0, true));
            }
            inicio = hoje;
        }
        let mut n = 0;
        for k in 1.. {
            let acaba = inicio + (c.duracao * k as f64).floor() as i64;
            let comprar = (acaba - antecedencia).max(inicio);
            if comprar > ate || n >= MAX_COMPRAS_PRODUTO {
                break;
            }
            if comprar >= de {
                let atrasada = comprar < hoje;
                out.push(nova(if atrasada { hoje.max(de) } else { comprar }, acaba, atrasada));
                n += 1;
            }
        }
    }
    out.sort_by(|a, b| a.comprar.cmp(&b.comprar).then(a.nome.cmp(&b.nome)));
    out
}

#[wasm_bindgen]
pub struct Necessaire {
    dados: Dados,
}

#[wasm_bindgen]
impl Necessaire {
    /// Lista vazia.
    #[wasm_bindgen(constructor)]
    pub fn new() -> Necessaire {
        Necessaire { dados: Dados::default().arrumar() }
    }

    /// Lista de exemplo, para a primeira visita (`hoje` em "aaaa-mm-dd").
    pub fn exemplo(hoje: &str) -> Necessaire {
        Necessaire { dados: exemplo_dados(hoje_de(hoje)) }
    }

    /// Abre a lista salva no navegador.
    pub fn carregar(texto: &str) -> Result<Necessaire, JsError> {
        let dados: Dados = serde_json::from_str(texto).map_err(|e| JsError::new(&format!("Arquivo inválido: {e}")))?;
        Ok(Necessaire { dados: dados.arrumar() })
    }

    /// JSON com tudo, para salvar no navegador ou baixar como `.json`.
    pub fn exportar(&self) -> String {
        arquivo::para_json(&self.dados)
    }

    /// Planilha CSV (separada por `;`) para baixar como `.csv`.
    pub fn exportar_csv(&self) -> String {
        arquivo::para_csv(&self.dados)
    }

    /// Lê um arquivo escolhido pela pessoa (JSON ou CSV) e devolve a lista nova. Se uma
    /// planilha não traz a antecedência, mantém a atual.
    pub fn importar(&self, texto: &str) -> Result<Necessaire, JsError> {
        let (mut dados, tem_antecedencia) = arquivo::ler(texto).map_err(|e| JsError::new(&e))?;
        if !tem_antecedencia {
            dados.antecedencia = self.dados.antecedencia;
        }
        Ok(Necessaire { dados: dados.arrumar() })
    }

    /// "8 produtos", para confirmar a importação.
    pub fn resumo(&self) -> String {
        match self.dados.produtos.len() {
            0 => "nenhum produto".into(),
            n => formato::plural(n as i64, "produto", "produtos"),
        }
    }

    // ---------- Antecedência ----------

    pub fn antecedencia(&self) -> u32 {
        self.dados.antecedencia
    }

    pub fn definir_antecedencia(&mut self, texto: &str) {
        self.dados.antecedencia = texto.trim().parse::<u32>().unwrap_or(0).min(MAX_ANTECEDENCIA);
    }

    // ---------- Produtos ----------

    /// Opções do seletor de unidade (JSON `[{chave, nome}]`).
    pub fn unidades(&self) -> String {
        opcoes(&Unidade::TODAS, Unidade::chave, Unidade::nome)
    }

    /// Opções do seletor de categoria (JSON `[{chave, nome}]`).
    pub fn categorias(&self) -> String {
        opcoes(&Categoria::TODAS, Categoria::chave, Categoria::nome)
    }

    pub fn definir_categoria(&mut self, id: u32, chave: &str) {
        if let Some(c) = Categoria::ler(chave) {
            self.com(id, |p| p.categoria = c);
        }
    }

    /// Opções do seletor de período (JSON `[{chave, nome}]`).
    pub fn periodos(&self) -> String {
        opcoes(&Periodo::TODOS, Periodo::chave, Periodo::nome)
    }

    /// Produtos na ordem em que foram cadastrados, prontos para os campos (JSON).
    pub fn produtos(&self) -> String {
        json(&self.dados.produtos.iter().map(ProdutoCampo::from).collect::<Vec<_>>())
    }

    /// Os campos de um produto, como devem aparecer depois de sair deles (JSON).
    pub fn campos(&self, id: u32) -> String {
        self.dados.produtos.iter().find(|p| p.id == id).map(|p| json(&ProdutoCampo::from(p))).unwrap_or_else(|| "null".into())
    }

    pub fn total_produtos(&self) -> usize {
        self.dados.produtos.len()
    }

    /// Acrescenta um produto aberto hoje, usado 1 vez por dia. Devolve o id.
    pub fn adicionar(&mut self, hoje: &str) -> u32 {
        let id = self.dados.produtos.iter().map(|p| p.id).max().unwrap_or(0) + 1;
        self.dados.produtos.push(Produto { id, vezes: 1, aberto: formato::data_iso(hoje_de(hoje)), ..Default::default() });
        id
    }

    pub fn remover(&mut self, id: u32) {
        self.dados.produtos.retain(|p| p.id != id);
    }

    pub fn definir_nome(&mut self, id: u32, nome: &str) {
        self.com(id, |p| p.nome = nome.to_string());
    }

    pub fn definir_preco(&mut self, id: u32, texto: &str) {
        self.com(id, |p| p.preco = formato::ler_centavos(texto));
    }

    pub fn definir_embalagem(&mut self, id: u32, texto: &str) {
        self.com(id, |p| p.embalagem = formato::ler_milesimos(texto));
    }

    pub fn definir_unidade(&mut self, id: u32, chave: &str) {
        if let Some(u) = Unidade::ler(chave) {
            self.com(id, |p| p.unidade = u);
        }
    }

    pub fn definir_por_uso(&mut self, id: u32, texto: &str) {
        self.com(id, |p| p.por_uso = formato::ler_milesimos(texto));
    }

    pub fn definir_vezes(&mut self, id: u32, texto: &str) {
        let v = texto.trim().parse::<u32>().unwrap_or(0).min(MAX_VEZES);
        self.com(id, |p| p.vezes = v);
    }

    pub fn definir_periodo(&mut self, id: u32, chave: &str) {
        if let Some(per) = Periodo::ler(chave) {
            self.com(id, |p| p.periodo = per);
        }
    }

    /// Data em que a embalagem foi aberta ("aaaa-mm-dd" ou "dd/mm/aaaa"); vazio apaga.
    pub fn definir_aberto(&mut self, id: u32, texto: &str) {
        let d = formato::ler_data(texto).map(formato::data_iso).unwrap_or_default();
        self.com(id, |p| p.aberto = d);
    }

    /// "Comprei um novo": a embalagem nova começa hoje.
    pub fn comprei_novo(&mut self, id: u32, hoje: &str) {
        self.definir_aberto(id, hoje);
    }

    pub fn limpar(&mut self) {
        self.dados.produtos.clear();
    }

    pub fn restaurar_exemplo(&mut self, hoje: &str) {
        let antecedencia = self.dados.antecedencia;
        self.dados = exemplo_dados(hoje_de(hoje));
        self.dados.antecedencia = antecedencia;
    }

    // ---------- Resultado ----------

    /// Tudo o que o painel de resultado mostra, com os textos prontos (JSON).
    pub fn resultado(&self, hoje: &str) -> String {
        json(&self.montar_resultado(hoje_de(hoje)))
    }
}

impl Default for Necessaire {
    fn default() -> Self {
        Self::new()
    }
}

/// Em que pé está um produto hoje.
struct Situacao {
    estado: &'static str,
    selo: &'static str,
    quando: String,
    datas: Option<String>,
    /// Dia de comprar o próximo, para ordenar.
    comprar_em: Option<i64>,
}

fn situacao(c: &Calculo, hoje: i64, antecedencia: u32) -> Situacao {
    let Some(acaba) = c.acaba else {
        return Situacao {
            estado: "sem-data",
            selo: "Sem data",
            quando: "Informe quando abriu a embalagem para saber quando comprar".into(),
            datas: None,
            comprar_em: None,
        };
    };
    let comprar_em = acaba - antecedencia as i64;
    let datas = Some(if comprar_em >= acaba {
        format!("Acaba por volta de {}", formato::data_br(acaba))
    } else {
        format!("Compre até {} · acaba por volta de {}", formato::data_br(comprar_em), formato::data_br(acaba))
    });
    let restam = acaba - hoje;
    let (estado, selo, quando) = if restam < 0 {
        ("acabou", "Acabou", format!("Deve ter acabado há {}", formato::plural(-restam, "dia", "dias")))
    } else if comprar_em <= hoje {
        let q = match restam {
            0 => "Acaba hoje".to_string(),
            r => format!("Acaba em {}", formato::plural(r, "dia", "dias")),
        };
        ("comprar", "Comprar", q)
    } else {
        let falta = (comprar_em - hoje) as f64;
        ("ok", "Em uso", format!("Compre o próximo em {}", formato::duracao(falta)))
    };
    Situacao { estado, selo, quando, datas, comprar_em: Some(comprar_em) }
}

impl Necessaire {
    fn com(&mut self, id: u32, f: impl FnOnce(&mut Produto)) {
        if let Some(p) = self.dados.produtos.iter_mut().find(|p| p.id == id) {
            f(p);
        }
    }

    fn montar_resultado(&self, hoje: i64) -> Resultado {
        let antecedencia = self.dados.antecedencia;
        let mut incompletos = Vec::new();
        let mut calculados = Vec::new();
        for p in &self.dados.produtos {
            let e = p.entrada();
            match calcular(&e, hoje) {
                Some(c) => calculados.push((p, c)),
                None => incompletos.push(Incompleto {
                    id: p.id,
                    nome: p.nome_ou_padrao(),
                    falta: format!("Falta informar {}.", lista_e(&faltas(&e))),
                }),
            }
        }

        let mensal: f64 = calculados.iter().map(|(_, c)| c.mensal).sum();
        let anual: f64 = calculados.iter().map(|(_, c)| c.anual).sum();
        let cent = |v: f64| v.round() as i64;

        let mut itens: Vec<(Option<i64>, f64, ItemVista)> = calculados
            .iter()
            .map(|(p, c)| {
                let s = situacao(c, hoje, antecedencia);
                let u = p.unidade.chave();
                let usos = if c.usos < 1.0 {
                    "menos de 1 uso".to_string()
                } else {
                    formato::plural(c.usos.floor() as i64, "uso", "usos")
                };
                let consumo = formato::quantidade((c.uso_dia * calculo::DIAS_MES).round() as i64);
                let sem_preco = p.preco <= 0;
                let parte = if mensal > 0.0 { c.mensal / mensal } else { 0.0 };
                let por_uso = if sem_preco {
                    "sem preço".to_string()
                } else if c.custo_uso < 0.5 {
                    "menos de R$\u{202f}0,01 por uso".to_string()
                } else {
                    format!("{} por uso", formato::moeda(cent(c.custo_uso)))
                };
                let item = ItemVista {
                    id: p.id,
                    nome: p.nome_ou_padrao(),
                    categoria: p.categoria.chave(),
                    categoria_nome: p.categoria.nome(),
                    estado: s.estado,
                    selo: s.selo,
                    quando: s.quando,
                    datas: s.datas,
                    restante: c.restante,
                    restante_txt: c.restante.map(|r| format!("Resta ≈ {}", formato::porcentagem(r).replace(",0%", "%"))),
                    rendimento: format!("Embalagem dura {} ({usos}) · usa {consumo} {u} por mês", formato::duracao(c.duracao)),
                    mensal: if sem_preco { "—".into() } else { formato::moeda(cent(c.mensal)) },
                    anual: if sem_preco { "—".into() } else { formato::moeda(cent(c.anual)) },
                    por_uso,
                    parte,
                    parte_txt: if mensal > 0.0 && !sem_preco { format!("{} do gasto mensal", formato::porcentagem(parte)) } else { String::new() },
                };
                (s.comprar_em, c.mensal, item)
            })
            .collect();
        // quem precisa ser comprado antes vem primeiro; sem data no fim, do mais caro ao mais barato
        itens.sort_by(|a, b| match (a.0, b.0) {
            (Some(x), Some(y)) => x.cmp(&y),
            (Some(_), None) => std::cmp::Ordering::Less,
            (None, Some(_)) => std::cmp::Ordering::Greater,
            (None, None) => b.1.total_cmp(&a.1),
        });

        let agora: Vec<&ItemVista> = itens.iter().map(|i| &i.2).filter(|i| matches!(i.estado, "acabou" | "comprar")).collect();
        let valor_agora: i64 =
            calculados.iter().filter(|(p, _)| agora.iter().any(|i| i.id == p.id)).map(|(p, _)| p.preco).sum();
        let proxima = itens.iter().find(|i| i.2.estado == "ok").and_then(|i| i.0.map(|d| (d, &i.2)));

        let resumo = vec![
            Bloco {
                rotulo: "Gasto por mês",
                valor: formato::moeda(cent(mensal)),
                detalhe: format!("{} por dia", formato::moeda(cent(mensal / calculo::DIAS_MES))),
            },
            Bloco {
                rotulo: "Gasto por ano",
                valor: formato::moeda(cent(anual)),
                detalhe: formato::plural(calculados.len() as i64, "produto", "produtos"),
            },
            Bloco {
                rotulo: "Comprar agora",
                valor: formato::moeda(valor_agora),
                detalhe: match agora.len() {
                    0 => "nada por enquanto".into(),
                    n => formato::plural(n as i64, "produto", "produtos"),
                },
            },
            Bloco {
                rotulo: "Próxima compra",
                valor: proxima.map(|(d, _)| formato::data_br(d)).unwrap_or_else(|| "—".into()),
                detalhe: proxima.map(|(_, i)| i.nome.clone()).unwrap_or_default(),
            },
        ];

        let mut por_categoria: Vec<GastoCategoria> = Categoria::TODAS
            .iter()
            .filter_map(|&cat| {
                let deles: Vec<&Calculo> = calculados.iter().filter(|(p, _)| p.categoria == cat).map(|(_, c)| c).collect();
                if deles.is_empty() {
                    return None;
                }
                let m: f64 = deles.iter().map(|c| c.mensal).sum();
                let parte = if mensal > 0.0 { m / mensal } else { 0.0 };
                Some(GastoCategoria {
                    chave: cat.chave(),
                    nome: cat.nome(),
                    mensal: formato::moeda(cent(m)),
                    anual: formato::moeda(cent(m * 12.0)),
                    produtos: deles.len(),
                    parte,
                    parte_txt: formato::porcentagem(parte),
                })
            })
            .collect();
        por_categoria.sort_by(|a, b| b.parte.total_cmp(&a.parte));

        Resultado {
            vazio: calculados.is_empty(),
            resumo,
            itens: itens.into_iter().map(|i| i.2).collect(),
            por_categoria,
            incompletos,
        }
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    const HOJE: &str = "2026-11-29";

    fn resultado(n: &Necessaire) -> serde_json::Value {
        serde_json::from_str(&n.resultado(HOJE)).unwrap()
    }

    #[test]
    fn exemplo_mostra_todos_os_casos() {
        let n = Necessaire::exemplo(HOJE);
        let r = resultado(&n);
        let estados: Vec<&str> = r["itens"].as_array().unwrap().iter().map(|i| i["estado"].as_str().unwrap()).collect();
        assert_eq!(estados.first(), Some(&"acabou"));
        assert!(estados.contains(&"comprar"));
        assert!(estados.contains(&"ok"));
        assert_eq!(estados.last(), Some(&"sem-data"));
        assert!(r["incompletos"].as_array().unwrap().is_empty());
        // desodorante: acabou; condicionador: acaba em 5 dias
        assert_eq!(r["itens"][0]["nome"], "Desodorante roll-on");
        assert_eq!(r["itens"][0]["quando"], "Deve ter acabado há 4 dias");
        assert_eq!(r["itens"][1]["nome"], "Condicionador");
        assert_eq!(r["itens"][1]["quando"], "Acaba em 5 dias");
        assert_eq!(r["resumo"][2]["valor"], "R$\u{202f}40,80");
    }

    #[test]
    fn soma_os_gastos() {
        let mut n = Necessaire::new();
        let a = n.adicionar(HOJE);
        n.definir_preco(a, "80");
        n.definir_embalagem(a, "50");
        n.definir_por_uso(a, "1,25");
        n.definir_vezes(a, "1");
        let b = n.adicionar(HOJE);
        n.definir_preco(b, "12");
        n.definir_embalagem(b, "6");
        n.definir_unidade(b, "un");
        n.definir_por_uso(b, "1");
        n.definir_vezes(b, "2");
        n.definir_periodo(b, "mes");
        let r = resultado(&n);
        // 60,875 + 4,00 = 64,875 → R$ 64,88 por mês; × 12 = R$ 778,50
        assert_eq!(r["resumo"][0]["valor"], "R$\u{202f}64,88");
        assert_eq!(r["resumo"][1]["valor"], "R$\u{202f}778,50");
        assert_eq!(r["itens"][0]["datas"], "Compre até 01/01/2027 · acaba por volta de 08/01/2027");
        assert_eq!(r["itens"][0]["por_uso"], "R$\u{202f}2,00 por uso");
        assert_eq!(r["itens"][0]["rendimento"], "Embalagem dura 40 dias (40 usos) · usa 38,047 ml por mês");
        assert_eq!(r["resumo"][3]["valor"], "01/01/2027");
    }

    #[test]
    fn incompletos_ficam_de_fora() {
        let mut n = Necessaire::new();
        let a = n.adicionar(HOJE);
        n.definir_nome(a, "Perfume");
        n.definir_preco(a, "300");
        n.definir_vezes(a, "0");
        let r = resultado(&n);
        assert_eq!(r["vazio"], true);
        assert_eq!(r["incompletos"][0]["falta"], "Falta informar tamanho da embalagem, quanto usa por vez e quantas vezes usa.");
        assert_eq!(r["resumo"][0]["valor"], "R$\u{202f}0,00");
    }

    #[test]
    fn comprei_novo_recomeca_hoje() {
        let mut n = Necessaire::exemplo(HOJE);
        let id = 5; // desodorante, que já acabou
        n.comprei_novo(id, HOJE);
        let r = resultado(&n);
        let item = r["itens"].as_array().unwrap().iter().find(|i| i["id"] == id).unwrap().clone();
        assert_eq!(item["estado"], "ok");
        assert_eq!(item["restante"], 1.0);
    }

    #[test]
    fn campos_voltam_formatados() {
        let mut n = Necessaire::new();
        let a = n.adicionar(HOJE);
        n.definir_embalagem(a, "1000");
        n.definir_por_uso(a, "0.5");
        n.definir_aberto(a, "31/12/2026");
        let c: serde_json::Value = serde_json::from_str(&n.campos(a)).unwrap();
        assert_eq!(c["embalagem"], "1.000");
        assert_eq!(c["por_uso"], "0,5");
        assert_eq!(c["aberto"], "2026-12-31");
        n.definir_aberto(a, "");
        assert_eq!(serde_json::from_str::<serde_json::Value>(&n.campos(a)).unwrap()["aberto"], "");
    }

    #[test]
    fn categorias_ano_e_metros() {
        let mut n = Necessaire::new();
        let a = n.adicionar(HOJE);
        n.definir_nome(a, "Refil do filtro");
        n.definir_categoria(a, "casa");
        n.definir_preco(a, "90");
        n.definir_embalagem(a, "1");
        n.definir_unidade(a, "un");
        n.definir_por_uso(a, "1");
        n.definir_vezes(a, "2");
        n.definir_periodo(a, "ano");
        let b = n.adicionar(HOJE);
        n.definir_categoria(b, "Cuidados pessoais");
        n.definir_preco(b, "15");
        n.definir_embalagem(b, "50");
        n.definir_unidade(b, "m");
        n.definir_por_uso(b, "0,5");
        n.definir_vezes(b, "1");
        let r = resultado(&n);
        // filtro: 2 × R$ 90 por ano = R$ 15,00 por mês; fio dental: 100 dias, 30,4375 dias por mês → R$ 4,57
        let cat = r["por_categoria"].as_array().unwrap();
        assert_eq!(cat.len(), 2);
        assert_eq!((cat[0]["chave"].as_str(), cat[0]["mensal"].as_str()), (Some("casa"), Some("R$\u{202f}15,00")));
        assert_eq!(cat[1]["nome"], "Cuidados pessoais");
        assert_eq!(cat[1]["mensal"], "R$\u{202f}4,57");
        let filtro = r["itens"].as_array().unwrap().iter().find(|i| i["id"] == a).unwrap().clone();
        assert_eq!(filtro["categoria_nome"], "Casa e manutenção");
        assert!(filtro["rendimento"].as_str().unwrap().starts_with("Embalagem dura ≈ 6 meses"), "{}", filtro["rendimento"]);
        let fio = r["itens"].as_array().unwrap().iter().find(|i| i["id"] == b).unwrap().clone();
        assert!(fio["rendimento"].as_str().unwrap().ends_with("m por mês"), "{}", fio["rendimento"]);
        // categoria desconhecida não muda nada
        n.definir_categoria(b, "comida");
        assert_eq!(serde_json::from_str::<serde_json::Value>(&n.campos(b)).unwrap()["categoria"], "pessoal");
        // listas antigas (sem categoria) entram como cuidados pessoais
        let velha = Necessaire::carregar(r#"{"formato":"polypus-cosmeticos","versao":1,"produtos":[{"nome":"Shampoo","preco":3290}]}"#).unwrap();
        assert_eq!(velha.dados.produtos[0].categoria, Categoria::Pessoal);
    }

    #[test]
    fn compras_previstas_repetem_e_atrasam() {
        let h = formato::ler_data(HOJE).unwrap();
        let mut d = Dados::default().arrumar();
        d.antecedencia = 2;
        // dura 10 dias, aberto hoje: compra em h+8, h+18, h+28…
        d.produtos.push(Produto { id: 1, nome: "Sabonete".into(), preco: 500, embalagem: 10_000, unidade: Unidade::Un, por_uso: 1_000, vezes: 1, periodo: Periodo::Dia, aberto: formato::data_iso(h), ..Default::default() });
        // acabou há 5 dias: atrasada hoje, e a próxima conta a partir de hoje
        d.produtos.push(Produto { id: 2, nome: "Detergente".into(), preco: 300, embalagem: 10_000, unidade: Unidade::Un, por_uso: 1_000, vezes: 1, periodo: Periodo::Dia, aberto: formato::data_iso(h - 15), ..Default::default() });
        // sem data de abertura: fica de fora
        d.produtos.push(Produto { id: 3, nome: "Sem data".into(), embalagem: 10_000, por_uso: 1_000, vezes: 1, ..Default::default() });
        let d = d.arrumar();
        let c = compras_previstas(&d, h, h, h + 30);
        let datas: Vec<(u32, i64, bool)> = c.iter().map(|x| (x.id, x.comprar - h, x.atrasada)).collect();
        assert_eq!(datas, vec![(2, 0, true), (2, 8, false), (1, 8, false), (2, 18, false), (1, 18, false), (2, 28, false), (1, 28, false)]);
        assert_eq!(c[2].acaba - h, 10);
        // olhando só o passado não inventa compras
        assert!(compras_previstas(&d, h, h - 60, h - 1).iter().all(|x| x.id == 2));
        // produto que dura menos de um dia não lota o calendário
        let mut d2 = d.clone();
        d2.produtos[0].vezes = 50;
        assert!(compras_previstas(&d2.arrumar(), h, h, h + 3650).iter().filter(|x| x.id == 1).count() <= MAX_COMPRAS_PRODUTO);
        assert!(ler_salvo("lixo").is_none());
        assert_eq!(ler_salvo(&arquivo::para_json(&d)).unwrap().produtos.len(), 3);
    }

    #[test]
    fn carrega_o_que_salvou() {
        let mut n = Necessaire::exemplo(HOJE);
        n.definir_antecedencia("15");
        let volta = Necessaire::carregar(&n.exportar()).unwrap();
        assert_eq!(volta.dados, n.dados);
        assert_eq!(volta.antecedencia(), 15);
    }
}
