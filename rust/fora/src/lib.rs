//! Polypus · Comer fora — núcleo em Rust, compilado para WebAssembly.
//!
//! Lista os gastos com comida fora de casa (almoço no trabalho, café, delivery, restaurante),
//! cada um com valor, quantas vezes e com que frequência (por dia útil, por semana, por mês),
//! e calcula o gasto por mês. Cada gasto é **Rotina** (entra nos gastos correntes do Caminho
//! das finanças) ou **Lazer** (entra nos opcionais). O vale-refeição/alimentação abate primeiro
//! a Rotina e depois o Lazer: essa parte não sai do salário.
//!
//! Compara também um gasto de fora com uma receita feita em casa (custo por porção da
//! ferramenta de Receitas) e mostra quanto se economiza trocando algumas vezes por semana.

pub mod formato;

use formato::{campo, ler_centavos, moeda, LIMITE};
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

pub const FORMATO: &str = "polypus-fora";
pub const VERSAO_FORMATO: u32 = 1;
pub const MAX_ITENS: usize = 30;
pub const MAX_VEZES: u32 = 99;
/// Semanas num mês médio (365,25 / 12 / 7).
pub const SEMANAS_MES: f64 = 4.348_214_285_714_286;
/// Dias úteis por semana.
pub const DIAS_UTEIS_SEMANA: f64 = 5.0;

fn json<T: Serialize>(v: &T) -> String {
    serde_json::to_string(v).unwrap_or_else(|_| "null".into())
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Freq {
    /// Vezes por dia útil (segunda a sexta).
    Dia,
    #[default]
    Semana,
    Mes,
}

impl Freq {
    fn de(chave: &str) -> Freq {
        match chave {
            "dia" => Freq::Dia,
            "mes" => Freq::Mes,
            _ => Freq::Semana,
        }
    }
    fn chave(self) -> &'static str {
        match self {
            Freq::Dia => "dia",
            Freq::Semana => "semana",
            Freq::Mes => "mes",
        }
    }
    /// Quantas vezes por semana, para `vezes` nessa frequência.
    fn por_semana(self, vezes: u32) -> f64 {
        match self {
            Freq::Dia => vezes as f64 * DIAS_UTEIS_SEMANA,
            Freq::Semana => vezes as f64,
            Freq::Mes => vezes as f64 / SEMANAS_MES,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Tipo {
    #[default]
    Rotina,
    Lazer,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Item {
    #[serde(default)]
    pub id: u32,
    #[serde(default)]
    pub nome: String,
    /// Valor de cada vez, em centavos.
    #[serde(default)]
    pub valor: i64,
    #[serde(default)]
    pub vezes: u32,
    #[serde(default)]
    pub freq: Freq,
    #[serde(default)]
    pub tipo: Tipo,
}

impl Item {
    /// Gasto por mês, em centavos (antes do vale).
    pub fn mes(&self) -> i64 {
        let semana = self.freq.por_semana(self.vezes);
        let reais = self.valor as f64 * match self.freq {
            Freq::Mes => self.vezes as f64,
            _ => semana * SEMANAS_MES,
        };
        reais.round().clamp(0.0, LIMITE as f64) as i64
    }
}

/// Troca de um gasto de fora por uma receita de casa.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Comparar {
    /// Id do gasto de fora (0 = o primeiro de Rotina).
    #[serde(default)]
    pub item: u32,
    /// Id da receita (0 = a primeira do plano da semana, ou a mais barata).
    #[serde(default)]
    pub receita: u32,
    /// Quantas vezes por semana trocar (0 = 2).
    #[serde(default)]
    pub vezes: u32,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Dados {
    #[serde(default)]
    pub formato: String,
    #[serde(default)]
    pub versao: u32,
    #[serde(default)]
    pub itens: Vec<Item>,
    /// Vale-refeição/alimentação por mês, em centavos.
    #[serde(default)]
    pub vale: i64,
    #[serde(default)]
    pub comparar: Comparar,
}

impl Dados {
    fn arrumar(mut self) -> Dados {
        self.formato = FORMATO.into();
        self.versao = VERSAO_FORMATO;
        self.vale = self.vale.clamp(0, LIMITE);
        self.itens.truncate(MAX_ITENS);
        let antigo = self.comparar.item;
        let mut novo = 0;
        for (k, i) in self.itens.iter_mut().enumerate() {
            if i.id == antigo && antigo != 0 {
                novo = k as u32 + 1;
            }
            i.id = k as u32 + 1;
            i.nome = i.nome.chars().take(60).collect();
            i.valor = i.valor.clamp(0, LIMITE);
            i.vezes = i.vezes.min(MAX_VEZES);
        }
        self.comparar.item = novo;
        self.comparar.vezes = self.comparar.vezes.min(MAX_VEZES);
        self
    }
}

pub fn ler(texto: &str) -> Result<Dados, String> {
    let d: Dados = serde_json::from_str(texto).map_err(|e| format!("Arquivo inválido: {e}"))?;
    if !d.formato.is_empty() && d.formato != FORMATO {
        return Err("Este arquivo não é do Comer fora.".into());
    }
    Ok(d.arrumar())
}

pub fn exemplo_dados() -> Dados {
    let it = |nome: &str, valor, vezes, freq, tipo| Item { id: 0, nome: nome.into(), valor, vezes, freq, tipo };
    Dados {
        itens: vec![
            it("Almoço perto do trabalho", 3000, 1, Freq::Dia, Tipo::Rotina),
            it("Café da tarde", 800, 3, Freq::Semana, Tipo::Rotina),
            it("Delivery de sexta", 5500, 1, Freq::Semana, Tipo::Lazer),
            it("Restaurante com a família", 12000, 1, Freq::Mes, Tipo::Lazer),
        ],
        vale: 60_000,
        ..Dados::default()
    }
    .arrumar()
}

/* ---------- Resultado ---------- */

#[derive(Serialize, Debug)]
pub struct Linha {
    pub id: u32,
    pub nome: String,
    pub tipo: Tipo,
    pub mes: i64,
    pub mes_texto: String,
    pub semana_texto: String,
    pub freq_texto: String,
}

#[derive(Serialize, Debug, Default)]
pub struct Totais {
    pub rotina_bruto: i64,
    pub lazer_bruto: i64,
    pub vale: i64,
    pub vale_rotina: i64,
    pub vale_lazer: i64,
    /// Vale que sobra no mês (não usado comendo fora).
    pub vale_sobra: i64,
    /// Do bolso, por mês.
    pub rotina: i64,
    pub lazer: i64,
    pub total: i64,
}

pub fn totais(d: &Dados) -> Totais {
    let soma = |t: Tipo| d.itens.iter().filter(|i| i.tipo == t).map(Item::mes).sum::<i64>();
    let rotina_bruto = soma(Tipo::Rotina);
    let lazer_bruto = soma(Tipo::Lazer);
    let vale_rotina = d.vale.min(rotina_bruto);
    let vale_lazer = (d.vale - vale_rotina).min(lazer_bruto);
    let rotina = rotina_bruto - vale_rotina;
    let lazer = lazer_bruto - vale_lazer;
    Totais {
        rotina_bruto,
        lazer_bruto,
        vale: d.vale,
        vale_rotina,
        vale_lazer,
        vale_sobra: d.vale - vale_rotina - vale_lazer,
        rotina,
        lazer,
        total: rotina + lazer,
    }
}

#[derive(Serialize, Debug)]
pub struct OpcaoReceita {
    pub id: u32,
    pub nome: String,
    pub custo_porcao: i64,
    pub texto: String,
}

#[derive(Serialize, Debug)]
pub struct Comparacao {
    pub item: u32,
    pub receita: u32,
    pub vezes: u32,
    /// Quantas vezes por semana o gasto acontece (limite para a troca).
    pub vezes_max: u32,
    pub fora: String,
    pub casa: String,
    pub economia_semana: i64,
    pub economia_mes: i64,
    pub texto: String,
}

#[derive(Serialize, Debug)]
pub struct Resultado {
    pub linhas: Vec<Linha>,
    pub totais: Totais,
    pub rotina_texto: String,
    pub lazer_texto: String,
    pub total_texto: String,
    pub bruto_texto: String,
    pub vale_texto: String,
    pub vale_aviso: Option<String>,
    pub receitas: Vec<OpcaoReceita>,
    pub receitas_exemplo: bool,
    pub comparacao: Option<Comparacao>,
}

fn freq_texto(i: &Item) -> String {
    let v = i.vezes;
    match i.freq {
        Freq::Dia if v == 1 => "todo dia útil".into(),
        Freq::Dia => format!("{v} por dia útil"),
        Freq::Semana if v == 1 => "1 por semana".into(),
        Freq::Semana => format!("{v} por semana"),
        Freq::Mes if v == 1 => "1 por mês".into(),
        Freq::Mes => format!("{v} por mês"),
    }
}

/// Receitas e o custo por porção (centavos), do JSON salvo pela ferramenta de Receitas
/// (ou do exemplo dela, quando não há nada salvo). Devolve também os ids do plano da semana.
fn receitas_de(texto: &str) -> (Vec<OpcaoReceita>, Vec<u32>, bool) {
    // Nada salvo nas Receitas (que são opcionais): nenhuma receita para comparar.
    let (dados, exemplo) = match receitas::formato::ler(texto) {
        Ok(d) if !texto.trim().is_empty() => (d, false),
        _ => (receitas::modelo::Dados::default(), false),
    };
    let mut lista: Vec<OpcaoReceita> = dados
        .receitas
        .iter()
        .map(|r| {
            let c = (receitas::calculo::calcular(r, &dados.alimentos).custo_porcao * 100.0).round() as i64;
            OpcaoReceita { id: r.id, nome: r.nome.clone(), custo_porcao: c, texto: format!("{} · {} por porção", r.nome, moeda(c)) }
        })
        .collect();
    lista.sort_by_key(|r| receitas::formato::chave_ordem(&r.nome));
    let plano = dados.plano.itens.iter().map(|i| i.receita_id).collect();
    (lista, plano, exemplo)
}

pub fn resultado(d: &Dados, receitas_json: &str) -> Resultado {
    let t = totais(d);
    let linhas = d
        .itens
        .iter()
        .map(|i| {
            let mes = i.mes();
            Linha {
                id: i.id,
                nome: if i.nome.trim().is_empty() { format!("Gasto {}", i.id) } else { i.nome.clone() },
                tipo: i.tipo,
                mes,
                mes_texto: moeda(mes),
                semana_texto: moeda((mes as f64 / SEMANAS_MES).round() as i64),
                freq_texto: freq_texto(i),
            }
        })
        .collect();
    let (receitas, plano, receitas_exemplo) = receitas_de(receitas_json);

    // comparação: gasto escolhido (ou o primeiro de Rotina) × receita escolhida (ou a do plano, ou a mais barata)
    let item = d
        .itens
        .iter()
        .find(|i| i.id == d.comparar.item)
        .or_else(|| d.itens.iter().find(|i| i.tipo == Tipo::Rotina && i.valor > 0))
        .or_else(|| d.itens.iter().find(|i| i.valor > 0));
    let receita = receitas
        .iter()
        .find(|r| r.id == d.comparar.receita)
        .or_else(|| plano.iter().find_map(|id| receitas.iter().find(|r| r.id == *id)))
        .or_else(|| receitas.iter().min_by_key(|r| r.custo_porcao));
    let comparacao = match (item, receita) {
        (Some(i), Some(r)) => {
            let vezes_max = (i.freq.por_semana(i.vezes).floor() as u32).max(1);
            let vezes = if d.comparar.vezes == 0 { 2.min(vezes_max) } else { d.comparar.vezes.min(vezes_max) };
            let dif = i.valor - r.custo_porcao;
            let economia_semana = dif * vezes as i64;
            let economia_mes = (economia_semana as f64 * SEMANAS_MES).round() as i64;
            let nome_i = if i.nome.trim().is_empty() { "o gasto de fora".to_string() } else { i.nome.clone() };
            let texto = if dif > 0 {
                format!(
                    "Trocando {} {} por semana por “{}”, você economiza {} por semana (≈ {} por mês).",
                    vezes,
                    if vezes == 1 { "vez" } else { "vezes" },
                    r.nome,
                    moeda(economia_semana),
                    moeda(economia_mes)
                )
            } else {
                format!("“{}” sai mais caro que {} ({} a mais por vez): aqui comer fora compensa.", r.nome, nome_i.to_lowercase(), moeda(-dif))
            };
            Some(Comparacao {
                item: i.id,
                receita: r.id,
                vezes,
                vezes_max,
                fora: format!("{} · {}", nome_i, moeda(i.valor)),
                casa: format!("{} · {} por porção", r.nome, moeda(r.custo_porcao)),
                economia_semana,
                economia_mes,
                texto,
            })
        }
        _ => None,
    };
    let vale_aviso = (t.vale_sobra > 0).then(|| {
        format!("Sobram {} do vale por mês: dá para usar no mercado e baixar o gasto de comer em casa.", moeda(t.vale_sobra))
    });
    Resultado {
        linhas,
        rotina_texto: moeda(t.rotina),
        lazer_texto: moeda(t.lazer),
        total_texto: moeda(t.total),
        bruto_texto: moeda(t.rotina_bruto + t.lazer_bruto),
        vale_texto: moeda(t.vale_rotina + t.vale_lazer),
        vale_aviso,
        totais: t,
        receitas,
        receitas_exemplo,
        comparacao,
    }
}

/* ---------- Interface para o JavaScript ---------- */

#[derive(Serialize)]
struct ItemCampo {
    id: u32,
    nome: String,
    valor: String,
    vezes: u32,
    freq: &'static str,
    tipo: Tipo,
}

#[wasm_bindgen]
pub struct Fora {
    dados: Dados,
}

impl Default for Fora {
    fn default() -> Self {
        Self::new()
    }
}

#[wasm_bindgen]
impl Fora {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Fora {
        Fora { dados: Dados::default().arrumar() }
    }
    pub fn exemplo() -> Fora {
        Fora { dados: exemplo_dados() }
    }
    pub fn carregar(texto: &str) -> Result<Fora, JsError> {
        ler(texto).map(|dados| Fora { dados }).map_err(|e| JsError::new(&e))
    }
    pub fn exportar(&self) -> String {
        json(&self.dados)
    }
    pub fn limite() -> usize {
        MAX_ITENS
    }
    pub fn total_itens(&self) -> usize {
        self.dados.itens.len()
    }

    pub fn itens(&self) -> String {
        let v: Vec<ItemCampo> = self
            .dados
            .itens
            .iter()
            .map(|i| ItemCampo {
                id: i.id,
                nome: i.nome.clone(),
                valor: if i.valor == 0 { String::new() } else { campo(i.valor) },
                vezes: i.vezes,
                freq: i.freq.chave(),
                tipo: i.tipo,
            })
            .collect();
        json(&v)
    }

    /// Novo gasto (1 por semana, Rotina); devolve o id (0 se está no limite).
    pub fn adicionar(&mut self) -> u32 {
        if self.dados.itens.len() >= MAX_ITENS {
            return 0;
        }
        let id = self.dados.itens.iter().map(|i| i.id).max().unwrap_or(0) + 1;
        self.dados.itens.push(Item { id, vezes: 1, ..Item::default() });
        id
    }
    pub fn remover(&mut self, id: u32) {
        self.dados.itens.retain(|i| i.id != id);
        if self.dados.comparar.item == id {
            self.dados.comparar.item = 0;
        }
        self.dados = std::mem::take(&mut self.dados).arrumar();
    }
    fn item(&mut self, id: u32) -> Option<&mut Item> {
        self.dados.itens.iter_mut().find(|i| i.id == id)
    }
    pub fn definir_nome(&mut self, id: u32, t: &str) {
        if let Some(i) = self.item(id) {
            i.nome = t.chars().take(60).collect();
        }
    }
    pub fn definir_valor(&mut self, id: u32, t: &str) {
        if let Some(i) = self.item(id) {
            i.valor = ler_centavos(t);
        }
    }
    pub fn valor_campo(&mut self, id: u32) -> String {
        self.item(id).map(|i| if i.valor == 0 { String::new() } else { campo(i.valor) }).unwrap_or_default()
    }
    pub fn definir_vezes(&mut self, id: u32, vezes: u32) {
        if let Some(i) = self.item(id) {
            i.vezes = vezes.min(MAX_VEZES);
        }
    }
    pub fn definir_freq(&mut self, id: u32, chave: &str) {
        if let Some(i) = self.item(id) {
            i.freq = Freq::de(chave);
        }
    }
    pub fn definir_tipo(&mut self, id: u32, chave: &str) {
        if let Some(i) = self.item(id) {
            i.tipo = if chave == "lazer" { Tipo::Lazer } else { Tipo::Rotina };
        }
    }
    pub fn vale_campo(&self) -> String {
        if self.dados.vale == 0 { String::new() } else { campo(self.dados.vale) }
    }
    pub fn definir_vale(&mut self, t: &str) {
        self.dados.vale = ler_centavos(t);
    }
    pub fn definir_comparar(&mut self, item: u32, receita: u32, vezes: u32) {
        self.dados.comparar = Comparar { item, receita, vezes: vezes.min(MAX_VEZES) };
    }
    pub fn restaurar_exemplo(&mut self) {
        self.dados = exemplo_dados();
    }

    /// Tudo calculado. `receitas_json` é o que a ferramenta de Receitas salvou (pode ser vazio).
    pub fn resultado(&self, receitas_json: &str) -> String {
        json(&resultado(&self.dados, receitas_json))
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn gasto_por_mes_pelas_frequencias() {
        let i = |valor, vezes, freq| Item { valor, vezes, freq, ..Item::default() };
        // R$ 30 todo dia útil: 30 × 5 × 4,348 = R$ 652,23
        assert_eq!(i(3000, 1, Freq::Dia).mes(), 65_223);
        // R$ 8 três vezes por semana: 8 × 3 × 4,348 = R$ 104,36
        assert_eq!(i(800, 3, Freq::Semana).mes(), 10_436);
        assert_eq!(i(12000, 1, Freq::Mes).mes(), 12_000);
        assert_eq!(i(5000, 0, Freq::Semana).mes(), 0);
    }

    #[test]
    fn vale_abate_rotina_primeiro() {
        let d = exemplo_dados();
        let t = totais(&d);
        assert_eq!(t.rotina_bruto, 65_223 + 10_436);
        assert_eq!(t.vale_rotina, 60_000);
        assert_eq!(t.vale_lazer, 0);
        assert_eq!(t.rotina, 75_659 - 60_000);
        assert_eq!(t.lazer, t.lazer_bruto);
        // vale maior que a rotina: o resto vai para o lazer, e o que sobra aparece
        let mut d2 = d.clone();
        d2.vale = 1_000_000;
        let t2 = totais(&d2);
        assert_eq!((t2.rotina, t2.lazer), (0, 0));
        assert_eq!(t2.vale_sobra, 1_000_000 - t2.rotina_bruto - t2.lazer_bruto);
        assert!(resultado(&d2, "").vale_aviso.is_some());
    }

    #[test]
    fn compara_com_a_marmita_do_plano() {
        let d = exemplo_dados();
        // sem nada salvo nas Receitas não há com o que comparar
        assert!(resultado(&d, "").comparacao.is_none());
        let txt = serde_json::to_string(&receitas::formato::exemplo()).unwrap();
        let r = resultado(&d, &txt);
        assert!(!r.receitas_exemplo);
        let c = r.comparacao.unwrap();
        // almoço (1º de Rotina) × marmita (no plano do exemplo das Receitas), 2 vezes por semana
        assert_eq!(c.item, 1);
        assert_eq!(c.receita, 2);
        assert_eq!((c.vezes, c.vezes_max), (2, 5));
        let marmita = r.receitas.iter().find(|x| x.id == 2).unwrap().custo_porcao;
        assert_eq!(c.economia_semana, 2 * (3000 - marmita));
        assert!(c.texto.starts_with("Trocando 2 vezes por semana"));
        // escolha explícita, com vezes acima do possível: limita
        let mut d2 = d.clone();
        d2.comparar = Comparar { item: 4, receita: 1, vezes: 9 };
        let c2 = resultado(&d2, &txt).comparacao.unwrap();
        assert_eq!((c2.item, c2.vezes), (4, 1));
    }

    #[test]
    fn ler_arrumar_e_limites() {
        let mut d = exemplo_dados();
        d.comparar.item = 3;
        d.itens.remove(0); // o item 3 vira o 2
        let volta = ler(&serde_json::to_string(&d).unwrap()).unwrap();
        assert_eq!(volta.itens[1].nome, "Delivery de sexta");
        assert_eq!(volta.comparar.item, 2);
        assert!(ler(r#"{"formato":"polypus-calendario"}"#).is_err());
        assert!(ler("{}").is_ok());
        let mut f = Fora::exemplo();
        while f.adicionar() != 0 {}
        assert_eq!(f.total_itens(), MAX_ITENS);
        f.remover(1);
        assert_eq!(f.dados.itens[0].id, 1);
        f.definir_vezes(1, 500);
        assert_eq!(f.dados.itens[0].vezes, MAX_VEZES);
    }
}
