//! Quanto dura uma embalagem, quando comprar outra e quanto se gasta por mês.
//!
//! Para cada produto:
//! - uso por dia   = quantidade por uso × vezes ÷ dias do período (dia 1, semana 7, mês 30,4375, ano 365,25)
//! - duração       = tamanho da embalagem ÷ uso por dia
//! - acaba em      = data em que foi aberto + duração
//! - comprar em    = acaba em − antecedência escolhida
//! - gasto por mês = preço × (uso por dia × 30,4375 ÷ tamanho da embalagem)
//!
//! O mês médio tem 365,25 ÷ 12 = 30,4375 dias, então 12 meses fecham exatamente um ano.

use serde::{Deserialize, Serialize};

pub const DIAS_ANO: f64 = 365.25;
pub const DIAS_MES: f64 = DIAS_ANO / 12.0;
pub const MAX_VEZES: u32 = 1000;

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Periodo {
    #[default]
    Dia,
    Semana,
    Mes,
    Ano,
}

impl Periodo {
    pub const TODOS: [Periodo; 4] = [Periodo::Dia, Periodo::Semana, Periodo::Mes, Periodo::Ano];

    pub fn dias(self) -> f64 {
        match self {
            Periodo::Dia => 1.0,
            Periodo::Semana => 7.0,
            Periodo::Mes => DIAS_MES,
            Periodo::Ano => DIAS_ANO,
        }
    }
    pub fn chave(self) -> &'static str {
        match self {
            Periodo::Dia => "dia",
            Periodo::Semana => "semana",
            Periodo::Mes => "mes",
            Periodo::Ano => "ano",
        }
    }
    pub fn nome(self) -> &'static str {
        match self {
            Periodo::Dia => "dia",
            Periodo::Semana => "semana",
            Periodo::Mes => "mês",
            Periodo::Ano => "ano",
        }
    }
    /// Aceita "dia", "semana", "mes"/"mês", com ou sem "por".
    pub fn ler(texto: &str) -> Option<Periodo> {
        let t = texto.trim().to_lowercase().replace('ê', "e");
        let t = t.strip_prefix("por ").unwrap_or(&t).trim();
        match t {
            "dia" | "diario" | "d" => Some(Periodo::Dia),
            "semana" | "semanal" | "s" => Some(Periodo::Semana),
            "mes" | "mensal" | "m" => Some(Periodo::Mes),
            "ano" | "anual" | "a" => Some(Periodo::Ano),
            _ => None,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Unidade {
    #[default]
    Ml,
    G,
    Un,
    /// Metros (fio dental, papel-alumínio, filme plástico…).
    M,
}

impl Unidade {
    pub const TODAS: [Unidade; 4] = [Unidade::Ml, Unidade::G, Unidade::Un, Unidade::M];

    pub fn chave(self) -> &'static str {
        match self {
            Unidade::Ml => "ml",
            Unidade::G => "g",
            Unidade::Un => "un",
            Unidade::M => "m",
        }
    }
    /// Como aparece no seletor.
    pub fn nome(self) -> &'static str {
        match self {
            Unidade::Ml => "ml",
            Unidade::G => "g",
            Unidade::Un => "unidades",
            Unidade::M => "metros",
        }
    }
    pub fn ler(texto: &str) -> Option<Unidade> {
        match texto.trim().to_lowercase().as_str() {
            "ml" | "mililitro" | "mililitros" => Some(Unidade::Ml),
            "g" | "grama" | "gramas" => Some(Unidade::G),
            "un" | "un." | "unidade" | "unidades" | "u" => Some(Unidade::Un),
            "m" | "metro" | "metros" => Some(Unidade::M),
            _ => None,
        }
    }
}

/// Para que serve o produto: organiza a lista e mostra o gasto de cada tipo de coisa.
/// Listas antigas (só de cosméticos) não têm categoria e entram como "pessoal".
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Categoria {
    #[default]
    Pessoal,
    Limpeza,
    Lavanderia,
    Casa,
    Saude,
    Bebe,
    Pet,
    Escritorio,
    Outros,
}

impl Categoria {
    pub const TODAS: [Categoria; 9] = [
        Categoria::Pessoal,
        Categoria::Limpeza,
        Categoria::Lavanderia,
        Categoria::Casa,
        Categoria::Saude,
        Categoria::Bebe,
        Categoria::Pet,
        Categoria::Escritorio,
        Categoria::Outros,
    ];

    pub fn chave(self) -> &'static str {
        match self {
            Categoria::Pessoal => "pessoal",
            Categoria::Limpeza => "limpeza",
            Categoria::Lavanderia => "lavanderia",
            Categoria::Casa => "casa",
            Categoria::Saude => "saude",
            Categoria::Bebe => "bebe",
            Categoria::Pet => "pet",
            Categoria::Escritorio => "escritorio",
            Categoria::Outros => "outros",
        }
    }
    pub fn nome(self) -> &'static str {
        match self {
            Categoria::Pessoal => "Cuidados pessoais",
            Categoria::Limpeza => "Limpeza",
            Categoria::Lavanderia => "Lavanderia",
            Categoria::Casa => "Casa e manutenção",
            Categoria::Saude => "Saúde",
            Categoria::Bebe => "Bebê",
            Categoria::Pet => "Pet",
            Categoria::Escritorio => "Escritório e papelaria",
            Categoria::Outros => "Outros",
        }
    }
    /// Aceita a chave, o nome (com ou sem acento) e alguns sinônimos.
    pub fn ler(texto: &str) -> Option<Categoria> {
        let t: String = texto
            .trim()
            .to_lowercase()
            .chars()
            .map(|c| match c {
                'á' | 'à' | 'â' | 'ã' => 'a',
                'é' | 'ê' => 'e',
                'í' => 'i',
                'ó' | 'ô' | 'õ' => 'o',
                'ú' => 'u',
                'ç' => 'c',
                c => c,
            })
            .collect();
        match t.as_str() {
            "pessoal" | "cuidados pessoais" | "cosmeticos" | "cosmetico" | "higiene" | "higiene pessoal" | "beleza" => Some(Categoria::Pessoal),
            "limpeza" | "limpeza da casa" => Some(Categoria::Limpeza),
            "lavanderia" | "roupas" => Some(Categoria::Lavanderia),
            "casa" | "casa e manutencao" | "manutencao" => Some(Categoria::Casa),
            "saude" | "farmacia" => Some(Categoria::Saude),
            "bebe" | "bebes" | "infantil" => Some(Categoria::Bebe),
            "pet" | "pets" | "animais" => Some(Categoria::Pet),
            "escritorio" | "escritorio e papelaria" | "papelaria" => Some(Categoria::Escritorio),
            "outros" | "outro" => Some(Categoria::Outros),
            _ => None,
        }
    }
}

/// O que o cálculo precisa de um produto.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Entrada {
    /// Centavos.
    pub preco: i64,
    /// Milésimos da unidade.
    pub embalagem: i64,
    /// Milésimos da unidade.
    pub por_uso: i64,
    pub vezes: u32,
    pub periodo: Periodo,
    /// Dia em que a embalagem foi aberta (dias desde 1970).
    pub aberto: Option<i64>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Calculo {
    /// Quantos usos cabem numa embalagem.
    pub usos: f64,
    /// Milésimos usados por dia.
    pub uso_dia: f64,
    /// Dias que uma embalagem dura.
    pub duracao: f64,
    /// Centavos por mês e por ano (sem arredondar, para somar sem perder centavos).
    pub mensal: f64,
    pub anual: f64,
    /// Centavos por uso.
    pub custo_uso: f64,
    /// Dia em que a embalagem aberta deve acabar.
    pub acaba: Option<i64>,
    /// Parte da embalagem que ainda resta hoje (0 a 1).
    pub restante: Option<f64>,
}

/// O que falta preencher para calcular (vazio = dá para calcular).
pub fn faltas(e: &Entrada) -> Vec<&'static str> {
    let mut f = Vec::new();
    if e.embalagem <= 0 {
        f.push("tamanho da embalagem");
    }
    if e.por_uso <= 0 {
        f.push("quanto usa por vez");
    }
    if e.vezes == 0 {
        f.push("quantas vezes usa");
    }
    f
}

pub fn calcular(e: &Entrada, hoje: i64) -> Option<Calculo> {
    if !faltas(e).is_empty() {
        return None;
    }
    let embalagem = e.embalagem as f64;
    let por_uso = e.por_uso as f64;
    let uso_dia = por_uso * e.vezes.min(MAX_VEZES) as f64 / e.periodo.dias();
    let duracao = embalagem / uso_dia;
    let preco = e.preco.max(0) as f64;
    let mensal = preco * uso_dia * DIAS_MES / embalagem;
    let acaba = e.aberto.map(|a| a + duracao.floor() as i64);
    let restante = e.aberto.map(|a| ((a as f64 + duracao - hoje as f64) / duracao).clamp(0.0, 1.0));
    Some(Calculo {
        usos: embalagem / por_uso,
        uso_dia,
        duracao,
        mensal,
        anual: mensal * 12.0,
        custo_uso: preco * por_uso / embalagem,
        acaba,
        restante,
    })
}

#[cfg(test)]
mod testes {
    use super::*;

    fn e(preco: i64, embalagem: i64, por_uso: i64, vezes: u32, periodo: Periodo, aberto: Option<i64>) -> Entrada {
        Entrada { preco, embalagem, por_uso, vezes, periodo, aberto }
    }

    #[test]
    fn protetor_solar_diario() {
        // 50 g, 1,25 g por uso, 1 vez por dia: 40 usos, 40 dias
        let c = calcular(&e(8000, 50_000, 1_250, 1, Periodo::Dia, Some(100)), 110).unwrap();
        assert_eq!(c.usos, 40.0);
        assert_eq!(c.duracao, 40.0);
        assert_eq!(c.acaba, Some(140));
        assert_eq!(c.restante, Some(0.75));
        // R$ 80 a cada 40 dias → R$ 2 por dia → R$ 60,875 por mês
        assert!((c.mensal - 6087.5).abs() < 1e-6);
        assert!((c.anual - 73050.0).abs() < 1e-6);
        assert_eq!(c.custo_uso, 200.0);
    }

    #[test]
    fn por_semana_e_por_mes() {
        // 400 ml, 8 ml, 4 vezes por semana: 50 usos, 87,5 dias
        let c = calcular(&e(3290, 400_000, 8_000, 4, Periodo::Semana, None), 0).unwrap();
        assert_eq!(c.duracao, 87.5);
        assert_eq!(c.acaba, None);
        assert_eq!(c.restante, None);
        // 2 vezes por mês, 1 unidade, caixa com 6: dura 3 meses
        let c = calcular(&e(1200, 6_000, 1_000, 2, Periodo::Mes, None), 0).unwrap();
        assert!((c.duracao - 3.0 * DIAS_MES).abs() < 1e-9);
        assert!((c.mensal - 400.0).abs() < 1e-9);
    }

    #[test]
    fn restante_fica_entre_zero_e_um() {
        let c = calcular(&e(1000, 10_000, 1_000, 1, Periodo::Dia, Some(0)), 50).unwrap();
        assert_eq!(c.restante, Some(0.0));
        let c = calcular(&e(1000, 10_000, 1_000, 1, Periodo::Dia, Some(20)), 10).unwrap();
        assert_eq!(c.restante, Some(1.0));
    }

    #[test]
    fn sem_dados_nao_calcula() {
        let x = e(1000, 0, 0, 0, Periodo::Dia, None);
        assert_eq!(faltas(&x), vec!["tamanho da embalagem", "quanto usa por vez", "quantas vezes usa"]);
        assert!(calcular(&x, 0).is_none());
        // sem preço calcula a duração, com gasto zero
        let c = calcular(&e(0, 100_000, 1_000, 1, Periodo::Dia, None), 0).unwrap();
        assert_eq!(c.mensal, 0.0);
    }

    #[test]
    fn le_textos() {
        assert_eq!(Periodo::ler("Mês"), Some(Periodo::Mes));
        assert_eq!(Periodo::ler("por semana"), Some(Periodo::Semana));
        assert_eq!(Periodo::ler("anual"), Some(Periodo::Ano));
        assert_eq!(Periodo::ler("década"), None);
        assert_eq!(Unidade::ler("Unidades"), Some(Unidade::Un));
        assert_eq!(Unidade::ler("kg"), None);
        assert_eq!(Unidade::ler("Metros"), Some(Unidade::M));
    }
}
