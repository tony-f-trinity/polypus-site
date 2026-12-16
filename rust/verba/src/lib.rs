//! Polypus · Distribuidor de verba por prioridade — núcleo em Rust, compilado para WebAssembly.
//!
//! Toda a regra mora aqui: a lista de produtos, a leitura e a formatação de valores em reais,
//! o algoritmo de distribuição, as travas e o resumo que a tela mostra (já com os textos
//! prontos). O JavaScript da página só desenha a tela e guarda o JSON no localStorage.
//!
//! **Projetos** são contêineres que juntam vários produtos. Na divisão, cada projeto entra como
//! um item só (preço = soma dos produtos dele, com a prioridade do projeto); o valor que ele
//! recebe é depois repartido entre os seus produtos pelo mesmo algoritmo, conforme a
//! prioridade de cada produto.

pub mod arquivo;
pub mod distribuir;
pub mod formato;

use distribuir::{distribuir, peso, Item, PRIORIDADE_MAX};
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

/// 2: projetos (contêineres de produtos).
pub const VERSAO_FORMATO: u32 = 2;
const PRIORIDADE_NOVO: u8 = 3;

fn json<T: Serialize>(v: &T) -> String {
    serde_json::to_string(v).unwrap_or_else(|_| "null".into())
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Produto {
    #[serde(default)]
    pub id: u32,
    #[serde(default)]
    pub nome: String,
    /// Centavos.
    #[serde(default)]
    pub preco: i64,
    #[serde(default)]
    pub prioridade: u8,
    /// Valor mínimo travado em centavos, ou `null` quando não há mínimo. O produto continua
    /// na divisão e pode receber mais, mas nunca menos que isso (salvo se a verba não cobrir
    /// a soma dos mínimos).
    #[serde(default)]
    pub travado: Option<i64>,
    /// Id do projeto a que o produto pertence, ou `null` para produto avulso.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub projeto: Option<u32>,
}

/// Contêiner que junta vários produtos num só projeto. Entra na divisão como um item só, com a
/// sua própria prioridade e, se travado, o seu próprio mínimo.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Projeto {
    #[serde(default)]
    pub id: u32,
    #[serde(default)]
    pub nome: String,
    #[serde(default)]
    pub prioridade: u8,
    /// Mínimo travado do projeto inteiro, em centavos.
    #[serde(default)]
    pub travado: Option<i64>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Dados {
    /// Marca que identifica o arquivo como uma lista do Distribuidor de verba.
    #[serde(default)]
    pub formato: String,
    #[serde(default)]
    pub versao: u32,
    /// Centavos.
    #[serde(default)]
    pub verba: i64,
    #[serde(default)]
    pub projetos: Vec<Projeto>,
    #[serde(default)]
    pub produtos: Vec<Produto>,
}

impl Dados {
    /// Corrige valores fora da faixa e refaz os ids (1, 2, 3…). Produtos que apontam para um
    /// projeto que não existe viram avulsos.
    fn arrumar(mut self) -> Dados {
        self.formato = arquivo::MARCA.into();
        self.versao = VERSAO_FORMATO;
        self.verba = self.verba.clamp(0, formato::LIMITE);
        let mut novos_ids = std::collections::HashMap::new();
        for (k, j) in self.projetos.iter_mut().enumerate() {
            novos_ids.entry(j.id).or_insert(k as u32 + 1);
            j.id = k as u32 + 1;
            j.prioridade = j.prioridade.min(PRIORIDADE_MAX);
            j.travado = j.travado.filter(|t| *t >= 0).map(|t| t.min(formato::LIMITE));
        }
        for (k, p) in self.produtos.iter_mut().enumerate() {
            p.projeto = p.projeto.and_then(|j| novos_ids.get(&j).copied());
            p.id = k as u32 + 1;
            p.preco = p.preco.clamp(0, formato::LIMITE);
            p.prioridade = p.prioridade.min(PRIORIDADE_MAX);
            p.travado = p.travado.filter(|t| *t >= 0).map(|t| t.min(formato::LIMITE));
        }
        self
    }
}

fn exemplo_dados() -> Dados {
    let p = |nome: &str, preco: i64, prioridade: u8| Produto { id: 0, nome: nome.into(), preco, prioridade, travado: None, projeto: None };
    let r = |nome: &str, preco: i64, prioridade: u8| Produto { projeto: Some(1), ..p(nome, preco, prioridade) };
    Dados {
        formato: String::new(),
        versao: VERSAO_FORMATO,
        verba: 250000,
        produtos: vec![
            p("Aluguel", 120000, 5),
            p("Conta de luz", 18000, 5),
            p("Mercado do mês", 65000, 4),
            p("Farmácia", 9000, 4),
            p("Internet", 11000, 3),
            p("Tênis de corrida", 42000, 2),
            p("Fone de ouvido", 25000, 2),
            p("Assinatura de streaming", 5590, 1),
            p("Viagem de fim de ano", 180000, 0),
            r("Piso do banheiro", 32000, 4),
            r("Mão de obra", 45000, 5),
            r("Louças e metais", 18000, 2),
        ],
        projetos: vec![Projeto { id: 1, nome: "Reforma do banheiro".into(), prioridade: 3, travado: None }],
    }
    .arrumar()
}

// ---------- O que a tela recebe ----------

#[derive(Serialize)]
struct ProdutoCampo<'a> {
    id: u32,
    nome: &'a str,
    preco_campo: String,
    prioridade: u8,
    travado: bool,
    /// Id do projeto, ou `null` para produto avulso.
    projeto: Option<u32>,
}

#[derive(Serialize)]
struct ProjetoCampo<'a> {
    id: u32,
    nome: &'a str,
    prioridade: u8,
    travado: bool,
    /// Quantos produtos o projeto tem.
    total_produtos: usize,
    /// Soma dos preços, já formatada.
    total: String,
}

#[derive(Serialize)]
struct Peso {
    prioridade: u8,
    peso: i64,
}

#[derive(Serialize)]
struct ItemVista {
    id: u32,
    /// `true` quando o item é um projeto; os produtos dele vêm em `itens`.
    projeto: bool,
    prioridade: u8,
    nome: String,
    alocado: String,
    #[serde(skip)]
    centavos: i64,
    preco: String,
    /// 0 a 1, para a largura da barra.
    fracao: f64,
    /// "travado", "ok" ou "parcial".
    estado: &'static str,
    /// Onde fica o mínimo travado na barra (0 a 1), se houver.
    marca_minimo: Option<f64>,
    etiqueta: String,
    travado: bool,
    rotulo_trava: String,
    /// Produtos de dentro de um projeto (vazio para produto avulso).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    itens: Vec<ItemVista>,
}

#[derive(Serialize)]
struct Faixa {
    prioridade: u8,
    peso: i64,
    soma: String,
    itens: Vec<ItemVista>,
}

#[derive(Serialize)]
struct Resultado {
    vazio: bool,
    necessario: String,
    travado: String,
    distribuido: String,
    sobra_rotulo: &'static str,
    sobra: String,
    /// Porcentagens (0 a 100) da barra geral.
    barra_travado: f64,
    barra_livre: f64,
    barra_rotulo: String,
    aviso: Option<String>,
    faixas: Vec<Faixa>,
}

/// A lista de produtos e a verba de uma pessoa.
#[wasm_bindgen]
pub struct Distribuidor {
    dados: Dados,
}

#[wasm_bindgen]
impl Distribuidor {
    /// Lista vazia, sem verba.
    #[wasm_bindgen(constructor)]
    pub fn new() -> Distribuidor {
        Distribuidor { dados: Dados::default().arrumar() }
    }

    /// Lista de exemplo, para a primeira visita.
    pub fn exemplo() -> Distribuidor {
        Distribuidor { dados: exemplo_dados() }
    }

    /// Abre a lista salva (localStorage ou arquivo exportado).
    pub fn carregar(texto: &str) -> Result<Distribuidor, JsError> {
        let dados: Dados = serde_json::from_str(texto).map_err(|e| JsError::new(&format!("Arquivo inválido: {e}")))?;
        Ok(Distribuidor { dados: dados.arrumar() })
    }

    /// JSON com tudo, para salvar no navegador ou baixar como arquivo `.json`.
    pub fn exportar(&self) -> String {
        arquivo::para_json(&self.dados)
    }

    /// Planilha CSV (separada por `;`, valores em reais) para baixar como `.csv`.
    pub fn exportar_csv(&self) -> String {
        arquivo::para_csv(&self.dados)
    }

    /// Lê um arquivo escolhido pela pessoa (JSON ou CSV, detectado sozinho) e devolve a lista
    /// nova. Se o arquivo não traz a verba (planilha feita à mão), mantém a verba atual.
    /// Valida tudo e devolve uma mensagem em português dizendo o que está errado.
    pub fn importar(&self, texto: &str) -> Result<Distribuidor, JsError> {
        self.importar_texto(texto).map_err(|e| JsError::new(&e))
    }

    /// Uma frase sobre a lista, para confirmar a importação: "9 produtos, verba de R$ 2.500,00".
    pub fn resumo(&self) -> String {
        let n = self.dados.produtos.len();
        let travados = self.dados.produtos.iter().filter(|p| p.travado.is_some()).count();
        let mut s = match n {
            0 => "nenhum produto".to_string(),
            1 => "1 produto".to_string(),
            n => format!("{n} produtos"),
        };
        match travados {
            0 => {}
            1 => s += " (1 com mínimo travado)",
            t => s += &format!(" ({t} com mínimo travado)"),
        }
        match self.dados.projetos.len() {
            0 => {}
            1 => s += ", 1 projeto",
            j => s += &format!(", {j} projetos"),
        }
        s + &format!(", verba de {}", formato::moeda(self.dados.verba))
    }

    // ---------- Verba ----------

    /// Verba como aparece no campo ("2.500,00"), ou vazio.
    pub fn verba_campo(&self) -> String {
        if self.dados.verba > 0 { formato::campo(self.dados.verba) } else { String::new() }
    }

    pub fn definir_verba(&mut self, texto: &str) {
        self.dados.verba = formato::ler_centavos(texto);
    }

    // ---------- Produtos ----------

    /// Pesos de cada prioridade, da maior para a menor (JSON `[{prioridade, peso}]`).
    pub fn pesos(&self) -> String {
        json(&(0..=PRIORIDADE_MAX).rev().map(|p| Peso { prioridade: p, peso: peso(p) }).collect::<Vec<_>>())
    }

    /// Produtos na ordem em que foram cadastrados, prontos para os campos.
    pub fn produtos(&self) -> String {
        json(
            &self
                .dados
                .produtos
                .iter()
                .map(|p| ProdutoCampo {
                    id: p.id,
                    nome: &p.nome,
                    preco_campo: if p.preco > 0 { formato::campo(p.preco) } else { String::new() },
                    prioridade: p.prioridade,
                    travado: p.travado.is_some(),
                    projeto: p.projeto,
                })
                .collect::<Vec<_>>(),
        )
    }

    pub fn total_produtos(&self) -> usize {
        self.dados.produtos.len()
    }

    /// Acrescenta um produto vazio (prioridade 3). Devolve o id.
    pub fn adicionar(&mut self) -> u32 {
        let id = self.dados.produtos.iter().map(|p| p.id).max().unwrap_or(0) + 1;
        self.dados.produtos.push(Produto { id, prioridade: PRIORIDADE_NOVO, ..Default::default() });
        id
    }

    pub fn remover(&mut self, id: u32) {
        self.dados.produtos.retain(|p| p.id != id);
    }

    pub fn definir_nome(&mut self, id: u32, nome: &str) {
        if let Some(p) = self.produto(id) {
            p.nome = nome.to_string();
        }
    }

    pub fn definir_preco(&mut self, id: u32, texto: &str) {
        if let Some(p) = self.produto(id) {
            p.preco = formato::ler_centavos(texto);
        }
    }

    /// Preço como deve aparecer no campo depois de sair dele ("1.234,56").
    pub fn preco_campo(&self, id: u32) -> String {
        self.dados
            .produtos
            .iter()
            .find(|p| p.id == id && p.preco > 0)
            .map(|p| formato::campo(p.preco))
            .unwrap_or_default()
    }

    pub fn definir_prioridade(&mut self, id: u32, prioridade: u8) {
        if let Some(p) = self.produto(id) {
            p.prioridade = prioridade.min(PRIORIDADE_MAX);
        }
    }

    /// Travar guarda o valor que o produto recebe agora como mínimo garantido: ele continua na
    /// divisão e pode receber mais, mas não cai abaixo disso se as prioridades mudarem ou a
    /// verba diminuir. Destravar tira o mínimo.
    pub fn alternar_trava(&mut self, id: u32) {
        let atual = self.alocacao().into_iter().find(|(i, _)| *i == id).map(|(_, v)| v).unwrap_or(0);
        if let Some(p) = self.produto(id) {
            p.travado = if p.travado.is_some() { None } else { Some(atual) };
        }
    }

    pub fn destravar_todos(&mut self) {
        self.dados.produtos.iter_mut().for_each(|p| p.travado = None);
        self.dados.projetos.iter_mut().for_each(|j| j.travado = None);
    }

    pub fn limpar(&mut self) {
        self.dados.produtos.clear();
        self.dados.projetos.clear();
    }

    // ---------- Projetos (contêineres de produtos) ----------

    /// Projetos na ordem em que foram criados, prontos para os campos (JSON).
    pub fn projetos(&self) -> String {
        json(
            &self
                .dados
                .projetos
                .iter()
                .map(|j| {
                    let dentro: Vec<&Produto> = self.dados.produtos.iter().filter(|p| p.projeto == Some(j.id)).collect();
                    ProjetoCampo {
                        id: j.id,
                        nome: &j.nome,
                        prioridade: j.prioridade,
                        travado: j.travado.is_some(),
                        total_produtos: dentro.len(),
                        total: formato::moeda(dentro.iter().map(|p| p.preco).sum()),
                    }
                })
                .collect::<Vec<_>>(),
        )
    }

    pub fn total_projetos(&self) -> usize {
        self.dados.projetos.len()
    }

    /// Cria um projeto vazio (prioridade 3). Devolve o id.
    pub fn adicionar_projeto(&mut self) -> u32 {
        let id = self.dados.projetos.iter().map(|j| j.id).max().unwrap_or(0) + 1;
        self.dados.projetos.push(Projeto { id, prioridade: PRIORIDADE_NOVO, ..Default::default() });
        id
    }

    /// Desfaz o projeto. Com `apagar_produtos`, apaga também os produtos dele; senão eles
    /// continuam na lista como avulsos.
    pub fn remover_projeto(&mut self, id: u32, apagar_produtos: bool) {
        self.dados.projetos.retain(|j| j.id != id);
        if apagar_produtos {
            self.dados.produtos.retain(|p| p.projeto != Some(id));
        } else {
            self.dados.produtos.iter_mut().filter(|p| p.projeto == Some(id)).for_each(|p| p.projeto = None);
        }
    }

    pub fn definir_nome_projeto(&mut self, id: u32, nome: &str) {
        if let Some(j) = self.projeto(id) {
            j.nome = nome.to_string();
        }
    }

    pub fn definir_prioridade_projeto(&mut self, id: u32, prioridade: u8) {
        if let Some(j) = self.projeto(id) {
            j.prioridade = prioridade.min(PRIORIDADE_MAX);
        }
    }

    /// Põe o produto dentro de um projeto (`projeto` = 0 o deixa avulso). Um mínimo travado do
    /// produto passa a valer dentro do novo projeto.
    pub fn definir_projeto(&mut self, produto: u32, projeto: u32) {
        let projeto = Some(projeto).filter(|j| self.dados.projetos.iter().any(|x| x.id == *j));
        if let Some(p) = self.produto(produto) {
            p.projeto = projeto;
        }
    }

    /// Como `alternar_trava`, para o projeto inteiro: guarda o valor que o projeto recebe agora
    /// como mínimo garantido.
    pub fn alternar_trava_projeto(&mut self, id: u32) {
        let atual = self.calcular().projetos.into_iter().find(|(i, _)| *i == id).map(|(_, v)| v).unwrap_or(0);
        if let Some(j) = self.projeto(id) {
            j.travado = if j.travado.is_some() { None } else { Some(atual) };
        }
    }

    pub fn restaurar_exemplo(&mut self) {
        self.dados = exemplo_dados();
    }

    // ---------- Resultado ----------

    /// Tudo o que o painel de resultado mostra, com os textos prontos (JSON).
    pub fn resultado(&self) -> String {
        json(&self.montar_resultado())
    }
}

impl Default for Distribuidor {
    fn default() -> Self {
        Self::new()
    }
}

/// Resultado do cálculo em dois níveis: primeiro entre avulsos e projetos, depois dentro de
/// cada projeto.
struct Calculo {
    /// (id do produto, centavos) de cada produto com preço.
    produtos: Vec<(u32, i64)>,
    /// (id do projeto, centavos) de cada projeto com algum produto com preço.
    projetos: Vec<(u32, i64)>,
    /// Mínimo efetivo de cada projeto (o dele ou a soma dos mínimos de dentro, o maior).
    pisos_projetos: Vec<(u32, i64)>,
    /// Parte da verba garantida por mínimos travados.
    garantido: i64,
    restante: i64,
    soma_minimos: i64,
    minimo_cortado: bool,
}

fn item(p: &Produto) -> Item {
    Item { preco: p.preco, prioridade: p.prioridade, minimo: p.travado }
}

impl Distribuidor {
    fn importar_texto(&self, texto: &str) -> Result<Distribuidor, String> {
        let (mut dados, tem_verba) = arquivo::ler_com_verba(texto)?;
        if !tem_verba {
            dados.verba = self.dados.verba;
        }
        Ok(Distribuidor { dados: dados.arrumar() })
    }

    fn produto(&mut self, id: u32) -> Option<&mut Produto> {
        self.dados.produtos.iter_mut().find(|p| p.id == id)
    }

    fn projeto(&mut self, id: u32) -> Option<&mut Projeto> {
        self.dados.projetos.iter_mut().find(|j| j.id == id)
    }

    fn validos(&self) -> Vec<&Produto> {
        self.dados.produtos.iter().filter(|p| p.preco > 0).collect()
    }

    /// Produtos avulsos com preço, e cada projeto com os seus produtos com preço (projetos sem
    /// nenhum produto com preço ficam de fora).
    fn grupos(&self) -> (Vec<&Produto>, Vec<(&Projeto, Vec<&Produto>)>) {
        let validos = self.validos();
        let avulsos = validos.iter().copied().filter(|p| p.projeto.is_none()).collect();
        let projetos = self
            .dados
            .projetos
            .iter()
            .map(|j| (j, validos.iter().copied().filter(|p| p.projeto == Some(j.id)).collect::<Vec<_>>()))
            .filter(|(_, ps)| !ps.is_empty())
            .collect();
        (avulsos, projetos)
    }

    fn calcular(&self) -> Calculo {
        let (avulsos, projetos) = self.grupos();
        // primeiro nível: cada avulso e cada projeto como um item só
        let mut topo: Vec<Item> = avulsos.iter().map(|p| item(p)).collect();
        for (j, ps) in &projetos {
            let preco: i64 = ps.iter().map(|p| p.preco).sum();
            let de_dentro: i64 = ps.iter().map(|p| item(p).piso()).sum();
            // o projeto nunca pode receber menos que os mínimos dos produtos de dentro
            let minimo = match (j.travado, de_dentro) {
                (None, 0) => None,
                (t, m) => Some(t.unwrap_or(0).max(m)),
            };
            topo.push(Item { preco, prioridade: j.prioridade, minimo });
        }
        let d = distribuir(self.dados.verba, &topo);
        let garantido = topo.iter().zip(&d.alocado).map(|(i, a)| i.piso().min(*a)).sum();

        let mut c = Calculo {
            produtos: avulsos.iter().map(|p| p.id).zip(d.alocado.iter().copied()).collect(),
            projetos: Vec::new(),
            pisos_projetos: Vec::new(),
            garantido,
            restante: d.restante,
            soma_minimos: d.soma_minimos,
            minimo_cortado: d.minimo_cortado,
        };
        // segundo nível: o valor de cada projeto dividido entre os produtos dele
        for (((j, ps), &valor), it) in projetos.iter().zip(&d.alocado[avulsos.len()..]).zip(&topo[avulsos.len()..]) {
            let internos: Vec<Item> = ps.iter().map(|p| item(p)).collect();
            let di = distribuir(valor, &internos);
            c.minimo_cortado |= di.minimo_cortado;
            c.produtos.extend(ps.iter().map(|p| p.id).zip(di.alocado));
            c.projetos.push((j.id, valor));
            c.pisos_projetos.push((j.id, it.piso()));
        }
        c
    }

    /// (id, centavos) de cada produto com preço.
    fn alocacao(&self) -> Vec<(u32, i64)> {
        self.calcular().produtos
    }

    fn montar_resultado(&self) -> Resultado {
        let validos = self.validos();
        let c = self.calcular();
        let valor_de = |id: u32| c.produtos.iter().find(|(i, _)| *i == id).map(|(_, v)| *v).unwrap_or(0);

        let necessario: i64 = validos.iter().map(|p| p.preco).sum();
        let distribuido: i64 = c.produtos.iter().map(|(_, v)| v).sum();
        let garantido = c.garantido;
        let falta = (necessario - distribuido).max(0);
        let pct = |v: i64| if necessario > 0 { v as f64 / necessario as f64 * 100.0 } else { 0.0 };
        let (pl, pa) = (pct(garantido), pct(distribuido - garantido));

        let aviso = c.minimo_cortado.then(|| {
            format!(
                "A verba ({}) é menor que a soma dos mínimos travados ({}). Os mínimos foram reduzidos na mesma proporção e os demais produtos ficaram sem verba. Aumente a verba ou destrave algum produto.",
                formato::moeda(self.dados.verba),
                formato::moeda(c.soma_minimos)
            )
        });

        let vista_produto = |p: &Produto| {
            vista(p.id, false, p.prioridade, &p.nome, p.preco, valor_de(p.id), p.travado.map(|m| m.clamp(0, p.preco)), p.travado.is_some(), Vec::new())
        };

        let (avulsos, projetos) = self.grupos();
        // (prioridade, preço, item) de cada entrada do primeiro nível
        let mut entradas: Vec<(u8, i64, ItemVista)> = avulsos.iter().map(|p| (p.prioridade, p.preco, vista_produto(p))).collect();
        for (j, ps) in &projetos {
            let preco: i64 = ps.iter().map(|p| p.preco).sum();
            let valor = c.projetos.iter().find(|(i, _)| *i == j.id).map(|(_, v)| *v).unwrap_or(0);
            let piso = c.pisos_projetos.iter().find(|(i, _)| *i == j.id).map(|(_, v)| *v).filter(|v| *v > 0);
            let mut dentro: Vec<&Produto> = ps.clone();
            dentro.sort_by(|a, b| b.prioridade.cmp(&a.prioridade).then(b.preco.cmp(&a.preco)));
            let itens = dentro.into_iter().map(vista_produto).collect();
            let nome = if j.nome.trim().is_empty() { "Projeto sem nome" } else { &j.nome };
            entradas.push((j.prioridade, preco, vista(j.id, true, j.prioridade, nome, preco, valor, piso, j.travado.is_some(), itens)));
        }

        let mut faixas = Vec::new();
        for pr in (0..=PRIORIDADE_MAX).rev() {
            let mut daqui: Vec<(i64, ItemVista)> = Vec::new();
            for (p, preco, v) in std::mem::take(&mut entradas) {
                if p == pr {
                    daqui.push((preco, v));
                } else {
                    entradas.push((p, preco, v));
                }
            }
            if daqui.is_empty() {
                continue;
            }
            daqui.sort_by(|a, b| b.0.cmp(&a.0));
            let t_nec: i64 = daqui.iter().map(|(p, _)| p).sum();
            let t_aloc: i64 = daqui.iter().map(|(_, v)| v.centavos).sum();
            faixas.push(Faixa {
                prioridade: pr,
                peso: peso(pr),
                soma: format!("{} de {}", formato::moeda(t_aloc), formato::moeda(t_nec)),
                itens: daqui.into_iter().map(|(_, v)| v).collect(),
            });
        }

        Resultado {
            vazio: validos.is_empty(),
            necessario: formato::moeda(necessario),
            travado: formato::moeda(garantido),
            distribuido: formato::moeda(distribuido),
            sobra_rotulo: if falta > 0 { "Falta" } else { "Sobra" },
            sobra: formato::moeda(if falta > 0 { falta } else { c.restante }),
            barra_travado: pl,
            barra_livre: pa,
            barra_rotulo: format!("{:.0}% do necessário coberto, {:.0}% por mínimos travados", pl + pa, pl),
            aviso,
            faixas,
        }
    }
}

/// Uma linha do resultado: produto avulso, projeto ou produto de dentro de um projeto.
/// `piso` é o mínimo efetivo (já limitado ao preço); `travado` diz se o cadeado está fechado.
#[allow(clippy::too_many_arguments)]
fn vista(id: u32, projeto: bool, prioridade: u8, nome: &str, preco: i64, a: i64, piso: Option<i64>, travado: bool, itens: Vec<ItemVista>) -> ItemVista {
    let fracao = (a as f64 / preco as f64).clamp(0.0, 1.0);
    let (estado, etiqueta) = match piso {
        Some(m) if a >= preco => ("ok", format!("Completo · mín. {}", formato::moeda(m))),
        Some(m) => ("travado", format!("Mín. {} · {}", formato::moeda(m), formato::porcentagem(fracao))),
        None if a >= preco => ("ok", "Completo".to_string()),
        None => ("parcial", formato::porcentagem(fracao)),
    };
    let nome = if nome.trim().is_empty() { "Sem nome".to_string() } else { nome.to_string() };
    let de = if projeto { "do projeto " } else { "de " };
    ItemVista {
        id,
        projeto,
        prioridade,
        rotulo_trava: if travado {
            format!("Destravar o mínimo {de}{nome}")
        } else {
            format!("Travar {} como mínimo {de}{nome}", formato::moeda(a))
        },
        marca_minimo: piso.map(|m| m as f64 / preco as f64),
        nome,
        alocado: formato::moeda(a),
        centavos: a,
        preco: formato::moeda(preco),
        fracao,
        estado,
        etiqueta,
        travado,
        itens,
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn exemplo_usa_toda_a_verba() {
        let d = Distribuidor::exemplo();
        let soma: i64 = d.alocacao().iter().map(|(_, v)| v).sum();
        assert_eq!(soma, 250000);
        let r = d.montar_resultado();
        assert_eq!(r.faixas.first().unwrap().prioridade, 5);
        assert_eq!(r.sobra_rotulo, "Falta");
        assert!(r.aviso.is_none());
    }

    #[test]
    fn travar_guarda_o_valor_atual() {
        let mut d = Distribuidor::exemplo();
        let antes = d.alocacao().into_iter().find(|(i, _)| *i == 9).unwrap().1;
        d.alternar_trava(9);
        assert_eq!(d.dados.produtos[8].travado, Some(antes));
        // a distribuição não muda ao travar
        assert_eq!(d.alocacao().into_iter().find(|(i, _)| *i == 9).unwrap().1, antes);
        d.alternar_trava(9);
        assert_eq!(d.dados.produtos[8].travado, None);
    }

    #[test]
    fn minimo_nao_cai_com_prioridade_ou_verba() {
        let mut d = Distribuidor::exemplo();
        d.alternar_trava(1); // Aluguel
        let minimo = d.dados.produtos[0].travado.unwrap();
        let valor = |d: &Distribuidor| d.alocacao().into_iter().find(|(i, _)| *i == 1).unwrap().1;
        d.definir_prioridade(1, 0);
        assert_eq!(valor(&d), minimo);
        d.definir_verba("1.500");
        assert_eq!(valor(&d), minimo);
        // com mais verba e prioridade de volta, passa do mínimo
        d.definir_prioridade(1, 5);
        d.definir_verba("4.000");
        assert!(valor(&d) > minimo);
    }

    #[test]
    fn importar_sem_verba_mantem_a_atual() {
        let d = Distribuidor::exemplo();
        let novo = d.importar_texto("Café;12,50;5").unwrap();
        assert_eq!(novo.dados.verba, 250000);
        assert_eq!(novo.dados.produtos.len(), 1);
        let novo = d.importar_texto("Verba;10\nCafé;12,50;5").unwrap();
        assert_eq!(novo.dados.verba, 1000);
    }

    #[test]
    fn resumo_da_lista() {
        let mut d = Distribuidor::exemplo();
        d.alternar_trava(1);
        assert_eq!(d.resumo(), "12 produtos (1 com mínimo travado), 1 projeto, verba de R$\u{202f}2.500,00");
        assert_eq!(Distribuidor::new().resumo(), "nenhum produto, verba de R$\u{202f}0,00");
    }

    #[test]
    fn exportar_e_carregar_volta_igual() {
        let mut d = Distribuidor::exemplo();
        d.alternar_trava(2);
        let d2 = Distribuidor::carregar(&d.exportar()).ok().unwrap();
        assert_eq!(d.dados, d2.dados);
    }

    #[test]
    fn carregar_corrige_valores() {
        let d = Distribuidor::carregar(r#"{"verba":-5,"produtos":[{"nome":"x","preco":100,"prioridade":9,"travado":-1}]}"#).ok().unwrap();
        assert_eq!(d.dados.verba, 0);
        assert_eq!(d.dados.produtos[0].prioridade, 5);
        assert_eq!(d.dados.produtos[0].travado, None);
        assert_eq!(d.dados.produtos[0].id, 1);
    }

    #[test]
    fn projeto_entra_como_um_item_so() {
        let mut d = Distribuidor::new();
        d.definir_verba("300");
        let a = d.adicionar();
        d.definir_preco(a, "400");
        d.definir_prioridade(a, 2);
        let j = d.adicionar_projeto();
        d.definir_prioridade_projeto(j, 2);
        let (x, y) = (d.adicionar(), d.adicionar());
        d.definir_preco(x, "300");
        d.definir_preco(y, "100");
        d.definir_prioridade(x, 0);
        d.definir_prioridade(y, 5);
        d.definir_projeto(x, j);
        d.definir_projeto(y, j);
        // primeiro nível: avulso 400 e projeto 400, mesma prioridade → metade para cada
        let c = d.calcular();
        assert_eq!(c.projetos, vec![(j, 15000)]);
        let v = |id: u32| c.produtos.iter().find(|(i, _)| *i == id).unwrap().1;
        assert_eq!(v(a), 15000);
        // dentro do projeto, a prioridade de cada produto manda
        assert_eq!(v(x) + v(y), 15000);
        assert!(v(y) as f64 / 10000.0 > v(x) as f64 / 30000.0);
        let r = d.montar_resultado();
        assert_eq!(r.faixas.len(), 1);
        assert_eq!(r.faixas[0].itens.iter().filter(|i| i.projeto).count(), 1);
        assert_eq!(r.faixas[0].itens.iter().find(|i| i.projeto).unwrap().itens.len(), 2);
    }

    #[test]
    fn minimo_de_dentro_segura_o_projeto() {
        let mut d = Distribuidor::exemplo();
        d.alternar_trava(11); // Mão de obra, dentro da reforma
        let minimo = d.dados.produtos[10].travado.unwrap();
        d.definir_prioridade_projeto(1, 0);
        d.definir_verba("1.000");
        let valor = d.alocacao().into_iter().find(|(i, _)| *i == 11).unwrap().1;
        assert!(valor >= minimo);
        // trava do projeto inteiro
        let mut d = Distribuidor::exemplo();
        d.alternar_trava_projeto(1);
        let m = d.dados.projetos[0].travado.unwrap();
        d.definir_prioridade_projeto(1, 0);
        assert_eq!(d.calcular().projetos[0].1, m);
        assert_eq!(d.alocacao().iter().map(|(_, v)| v).sum::<i64>(), 250000);
    }

    #[test]
    fn remover_projeto() {
        let mut d = Distribuidor::exemplo();
        d.remover_projeto(1, false);
        assert_eq!(d.total_produtos(), 12);
        assert!(d.dados.produtos.iter().all(|p| p.projeto.is_none()));
        let mut d = Distribuidor::exemplo();
        d.remover_projeto(1, true);
        assert_eq!(d.total_produtos(), 9);
    }

    #[test]
    fn carregar_lista_antiga_e_projeto_inexistente() {
        let d = Distribuidor::carregar(r#"{"versao":1,"verba":100,"produtos":[{"nome":"x","preco":100,"prioridade":1}]}"#).ok().unwrap();
        assert!(d.dados.projetos.is_empty());
        let d = Distribuidor::carregar(r#"{"projetos":[{"id":7,"nome":"R"}],"produtos":[{"preco":1,"projeto":7},{"preco":1,"projeto":3}]}"#).ok().unwrap();
        assert_eq!(d.dados.projetos[0].id, 1);
        assert_eq!(d.dados.produtos[0].projeto, Some(1));
        assert_eq!(d.dados.produtos[1].projeto, None);
    }

    #[test]
    fn adicionar_e_editar() {
        let mut d = Distribuidor::new();
        d.definir_verba("100");
        let id = d.adicionar();
        d.definir_nome(id, "Café");
        d.definir_preco(id, "50,5");
        assert_eq!(d.preco_campo(id), "50,50");
        let r = d.montar_resultado();
        assert_eq!(r.sobra_rotulo, "Sobra");
        assert_eq!(r.sobra, "R$\u{202f}49,50");
        assert_eq!(r.faixas[0].prioridade, 3);
    }
}
