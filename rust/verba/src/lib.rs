//! Polypus · Distribuidor de verba por prioridade — núcleo em Rust, compilado para WebAssembly.
//!
//! Toda a regra mora aqui: a lista de produtos, a leitura e a formatação de valores em reais,
//! o algoritmo de distribuição, as travas e o resumo que a tela mostra (já com os textos
//! prontos). O JavaScript da página só desenha a tela e guarda o JSON no localStorage.

pub mod arquivo;
pub mod distribuir;
pub mod formato;

use distribuir::{distribuir, peso, Item, PRIORIDADE_MAX};
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

pub const VERSAO_FORMATO: u32 = 1;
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
    pub produtos: Vec<Produto>,
}

impl Dados {
    /// Corrige valores fora da faixa e refaz os ids (1, 2, 3…).
    fn arrumar(mut self) -> Dados {
        self.formato = arquivo::MARCA.into();
        self.versao = VERSAO_FORMATO;
        self.verba = self.verba.clamp(0, formato::LIMITE);
        for (k, p) in self.produtos.iter_mut().enumerate() {
            p.id = k as u32 + 1;
            p.preco = p.preco.clamp(0, formato::LIMITE);
            p.prioridade = p.prioridade.min(PRIORIDADE_MAX);
            p.travado = p.travado.filter(|t| *t >= 0).map(|t| t.min(formato::LIMITE));
        }
        self
    }
}

fn exemplo_dados() -> Dados {
    let p = |nome: &str, preco: i64, prioridade: u8| Produto { id: 0, nome: nome.into(), preco, prioridade, travado: None };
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
        ],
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
}

#[derive(Serialize)]
struct Peso {
    prioridade: u8,
    peso: i64,
}

#[derive(Serialize)]
struct ItemVista {
    id: u32,
    nome: String,
    alocado: String,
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
    }

    pub fn limpar(&mut self) {
        self.dados.produtos.clear();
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

    fn validos(&self) -> Vec<&Produto> {
        self.dados.produtos.iter().filter(|p| p.preco > 0).collect()
    }

    /// (id, centavos) de cada produto com preço.
    fn alocacao(&self) -> Vec<(u32, i64)> {
        let validos = self.validos();
        let itens: Vec<Item> = validos.iter().map(|p| Item { preco: p.preco, prioridade: p.prioridade, minimo: p.travado }).collect();
        let d = distribuir(self.dados.verba, &itens);
        validos.iter().map(|p| p.id).zip(d.alocado).collect()
    }

    fn montar_resultado(&self) -> Resultado {
        let validos = self.validos();
        let itens: Vec<Item> = validos.iter().map(|p| Item { preco: p.preco, prioridade: p.prioridade, minimo: p.travado }).collect();
        let d = distribuir(self.dados.verba, &itens);

        let necessario: i64 = validos.iter().map(|p| p.preco).sum();
        let distribuido: i64 = d.alocado.iter().sum();
        // parte de cada produto que está garantida pelo mínimo
        let garantido: i64 = validos.iter().zip(&itens).zip(&d.alocado).map(|((_, i), a)| i.piso().min(*a)).sum();
        let falta = (necessario - distribuido).max(0);
        let pct = |v: i64| if necessario > 0 { v as f64 / necessario as f64 * 100.0 } else { 0.0 };
        let (pl, pa) = (pct(garantido), pct(distribuido - garantido));

        let aviso = d.minimo_cortado.then(|| {
            format!(
                "A verba ({}) é menor que a soma dos mínimos travados ({}). Os mínimos foram reduzidos na mesma proporção e os demais produtos ficaram sem verba. Aumente a verba ou destrave algum produto.",
                formato::moeda(self.dados.verba),
                formato::moeda(d.soma_minimos)
            )
        });

        let mut faixas = Vec::new();
        for pr in (0..=PRIORIDADE_MAX).rev() {
            let mut daqui: Vec<(&Produto, i64)> =
                validos.iter().zip(&d.alocado).filter(|(p, _)| p.prioridade == pr).map(|(p, a)| (*p, *a)).collect();
            if daqui.is_empty() {
                continue;
            }
            daqui.sort_by(|a, b| b.0.preco.cmp(&a.0.preco));
            let t_nec: i64 = daqui.iter().map(|(p, _)| p.preco).sum();
            let t_aloc: i64 = daqui.iter().map(|(_, a)| a).sum();
            let itens = daqui
                .into_iter()
                .map(|(p, a)| {
                    let fracao = (a as f64 / p.preco as f64).clamp(0.0, 1.0);
                    let trav = p.travado.is_some();
                    let piso = p.travado.map(|m| m.clamp(0, p.preco)).unwrap_or(0);
                    let (estado, etiqueta) = if trav && a >= p.preco {
                        ("ok", format!("Completo · mín. {}", formato::moeda(piso)))
                    } else if trav {
                        ("travado", format!("Mín. {} · {}", formato::moeda(piso), formato::porcentagem(fracao)))
                    } else if a >= p.preco {
                        ("ok", "Completo".to_string())
                    } else {
                        ("parcial", formato::porcentagem(fracao))
                    };
                    let nome = if p.nome.trim().is_empty() { "Sem nome".to_string() } else { p.nome.clone() };
                    ItemVista {
                        id: p.id,
                        rotulo_trava: if trav {
                            format!("Destravar o mínimo de {nome}")
                        } else {
                            format!("Travar {} como mínimo de {nome}", formato::moeda(a))
                        },
                        marca_minimo: trav.then(|| piso as f64 / p.preco as f64),
                        nome,
                        alocado: formato::moeda(a),
                        preco: formato::moeda(p.preco),
                        fracao,
                        estado,
                        etiqueta,
                        travado: trav,
                    }
                })
                .collect();
            faixas.push(Faixa {
                prioridade: pr,
                peso: peso(pr),
                soma: format!("{} de {}", formato::moeda(t_aloc), formato::moeda(t_nec)),
                itens,
            });
        }

        Resultado {
            vazio: validos.is_empty(),
            necessario: formato::moeda(necessario),
            travado: formato::moeda(garantido),
            distribuido: formato::moeda(distribuido),
            sobra_rotulo: if falta > 0 { "Falta" } else { "Sobra" },
            sobra: formato::moeda(if falta > 0 { falta } else { d.restante }),
            barra_travado: pl,
            barra_livre: pa,
            barra_rotulo: format!("{:.0}% do necessário coberto, {:.0}% por mínimos travados", pl + pa, pl),
            aviso,
            faixas,
        }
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
        assert_eq!(d.resumo(), "9 produtos (1 com mínimo travado), verba de R$\u{202f}2.500,00");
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
