//! Plano da semana (meal prep): quais receitas você vai fazer e quantas porções quer comer.
//!
//! Cozinha-se a receita inteira, então cada receita vira um número inteiro de **lotes**
//! (porções desejadas ÷ porções que a receita rende, arredondado para cima). O custo da semana
//! é o custo dos lotes — conta para cima de propósito: o que sobra vira porção extra, não
//! falta de dinheiro. A lista de compras soma os ingredientes de todos os lotes.

use crate::calculo::calcular;
use crate::formato::{chave_ordem, moeda, numero};
use crate::modelo::*;
use serde::Serialize;

/// Mais que isso numa semana não faz sentido (e evita contas absurdas).
pub const MAX_PORCOES: f64 = 1000.0;
pub const MAX_OUTROS: f64 = 1_000_000.0;

pub fn valor_ok(v: f64) -> f64 {
    if v.is_finite() { v.clamp(0.0, MAX_OUTROS) } else { 0.0 }
}

fn porcoes_ok(v: f64) -> f64 {
    if v.is_finite() { v.clamp(0.0, MAX_PORCOES) } else { 0.0 }
}

/// Tira do plano receitas que não existem mais, porções inválidas e repetições.
pub fn arrumar(d: &mut Dados) {
    let ids: Vec<u32> = d.receitas.iter().map(|r| r.id).collect();
    let mut vistos = Vec::new();
    d.plano.itens.retain_mut(|i| {
        i.porcoes = porcoes_ok(i.porcoes);
        let ok = i.porcoes > 0.0 && ids.contains(&i.receita_id) && !vistos.contains(&i.receita_id);
        if ok {
            vistos.push(i.receita_id);
        }
        ok
    });
    d.plano.outros = valor_ok(d.plano.outros);
}

pub fn definir(d: &mut Dados, receita_id: u32, porcoes: f64) {
    let porcoes = porcoes_ok(porcoes);
    if !d.receitas.iter().any(|r| r.id == receita_id) {
        return;
    }
    match d.plano.itens.iter_mut().find(|i| i.receita_id == receita_id) {
        Some(_) if porcoes <= 0.0 => d.plano.itens.retain(|i| i.receita_id != receita_id),
        Some(i) => i.porcoes = porcoes,
        None if porcoes > 0.0 => d.plano.itens.push(ItemPlano { receita_id, porcoes }),
        None => {}
    }
}

#[derive(Debug, Serialize)]
pub struct LinhaPlano {
    pub receita_id: u32,
    pub nome: String,
    /// Porções que você quer na semana.
    pub porcoes: f64,
    /// Porções que a receita rende.
    pub rende: f64,
    pub lotes: u32,
    /// Porções que sobram por cozinhar lotes inteiros.
    pub sobram: f64,
    pub custo_porcao: f64,
    /// Custo dos lotes.
    pub custo: f64,
    pub texto_lotes: String,
}

#[derive(Debug, Serialize)]
pub struct ItemCompra {
    pub alimento_id: u32,
    pub nome: String,
    pub quantidade_base: f64,
    pub unidade: Unidade,
    pub quantidade_texto: String,
    /// Custo do que é usado (proporcional à embalagem).
    pub custo: f64,
    /// Embalagens inteiras para comprar, se não tiver nada em casa.
    pub embalagens: u32,
    pub embalagem_texto: String,
}

#[derive(Debug, Serialize)]
pub struct ResultadoPlano {
    pub linhas: Vec<LinhaPlano>,
    pub outros: f64,
    pub custo_receitas: f64,
    /// Receitas + resto do mercado: o que entra no Caminho como "comida em casa" por semana.
    pub total_semana: f64,
    pub total_mes: f64,
    /// Porções planejadas na semana.
    pub refeicoes: f64,
    /// Custo médio de uma porção planejada (só as receitas).
    pub media_refeicao: f64,
    pub compras: Vec<ItemCompra>,
    /// Comprando só embalagens inteiras (sem nada em casa).
    pub custo_embalagens: f64,
    pub avisos: Vec<String>,
    pub resumo: String,
}

/// Semanas num mês médio (365,25 / 12 / 7).
pub const SEMANAS_MES: f64 = 4.348_214_285_714_286;

fn quantidade(q: f64, u: Unidade) -> String {
    match u {
        Unidade::G if q >= 1000.0 => format!("{} kg", numero(q / 1000.0, 2, true)),
        Unidade::Ml if q >= 1000.0 => format!("{} L", numero(q / 1000.0, 2, true)),
        Unidade::G => format!("{} g", numero(q, 0, true)),
        Unidade::Ml => format!("{} ml", numero(q, 0, true)),
        Unidade::Un => format!("{} un", numero(q, 1, true)),
    }
}

pub fn calcular_plano(d: &Dados) -> ResultadoPlano {
    let mut linhas = Vec::new();
    let mut avisos = Vec::new();
    let mut compras: Vec<ItemCompra> = Vec::new();
    for item in &d.plano.itens {
        let Some(r) = d.receitas.iter().find(|r| r.id == item.receita_id) else { continue };
        let res = calcular(r, &d.alimentos);
        if !res.avisos.is_empty() {
            avisos.push(format!("“{}” tem ingredientes de fora da conta; abra a receita para corrigir.", r.nome));
        }
        let rende = if r.porcoes > 0.0 { r.porcoes } else { 1.0 };
        let lotes = ((item.porcoes / rende) - 1e-9).ceil().max(1.0) as u32;
        let feitas = lotes as f64 * rende;
        let sobram = (feitas - item.porcoes).max(0.0);
        let texto_lotes = format!(
            "{} {} (rende {}){}",
            lotes,
            if lotes == 1 { "lote" } else { "lotes" },
            numero(rende, 1, true),
            if sobram > 0.009 { format!(" · sobram {}", numero(sobram, 1, true)) } else { String::new() }
        );
        for ing in &res.ingredientes {
            let qtd = ing.quantidade_base * lotes as f64;
            let custo = ing.custo * lotes as f64;
            match compras.iter_mut().find(|c| c.alimento_id == ing.alimento_id) {
                Some(c) => {
                    c.quantidade_base += qtd;
                    c.custo += custo;
                }
                None => compras.push(ItemCompra {
                    alimento_id: ing.alimento_id,
                    nome: ing.nome.clone(),
                    quantidade_base: qtd,
                    unidade: ing.unidade_base,
                    quantidade_texto: String::new(),
                    custo,
                    embalagens: 0,
                    embalagem_texto: String::new(),
                }),
            }
        }
        linhas.push(LinhaPlano {
            receita_id: r.id,
            nome: r.nome.clone(),
            porcoes: item.porcoes,
            rende,
            lotes,
            sobram,
            custo_porcao: res.custo_porcao,
            custo: res.custo_total * lotes as f64,
            texto_lotes,
        });
    }
    let mut custo_embalagens = 0.0;
    for c in &mut compras {
        c.quantidade_texto = quantidade(c.quantidade_base, c.unidade);
        if let Some(a) = d.alimentos.iter().find(|a| a.id == c.alimento_id) {
            if a.qtd_embalagem > 0.0 {
                c.embalagens = ((c.quantidade_base / a.qtd_embalagem) - 1e-9).ceil().max(1.0) as u32;
                custo_embalagens += c.embalagens as f64 * a.preco;
                c.embalagem_texto = format!("{} × {} ({})", c.embalagens, quantidade(a.qtd_embalagem, a.unidade), moeda(a.preco));
            }
        }
    }
    compras.sort_by_key(|c| chave_ordem(&c.nome));
    let custo_receitas: f64 = linhas.iter().map(|l| l.custo).sum();
    let refeicoes: f64 = linhas.iter().map(|l| l.porcoes).sum();
    let outros = d.plano.outros;
    let total_semana = custo_receitas + outros;
    let media_refeicao = if refeicoes > 0.0 { custo_receitas / refeicoes } else { 0.0 };
    let resumo = if linhas.is_empty() && outros == 0.0 {
        "Ponha receitas no plano para ver quanto custa comer em casa.".to_string()
    } else {
        format!(
            "Por semana {} · {} {} planejadas · média {} por refeição",
            moeda(total_semana),
            numero(refeicoes, 1, true),
            if (refeicoes - 1.0).abs() < 1e-9 { "refeição" } else { "refeições" },
            moeda(media_refeicao)
        )
    };
    ResultadoPlano {
        linhas,
        outros,
        custo_receitas,
        total_semana,
        total_mes: total_semana * SEMANAS_MES,
        refeicoes,
        media_refeicao,
        compras,
        custo_embalagens,
        avisos,
        resumo,
    }
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::formato::{exemplo, ler};

    #[test]
    fn lotes_inteiros_e_lista_de_compras() {
        let d = exemplo();
        let p = calcular_plano(&d);
        assert_eq!(p.linhas.len(), 2);
        // marmita: 10 porções, rende 5 → 2 lotes, sem sobra
        let m = &p.linhas[0];
        assert_eq!((m.lotes, m.sobram), (2, 0.0));
        // bolo: 4 porções, rende 12 → 1 lote, sobram 8
        let b = &p.linhas[1];
        assert_eq!((b.lotes, b.sobram), (1, 8.0));
        assert!(b.texto_lotes.contains("sobram 8"));
        // frango: 750 g × 2 lotes = 1,5 kg → 2 embalagens de 1 kg
        let f = p.compras.iter().find(|c| c.nome == "Peito de frango").unwrap();
        assert!((f.quantidade_base - 1500.0).abs() < 1e-9);
        assert_eq!(f.quantidade_texto, "1,5 kg");
        assert_eq!(f.embalagens, 2);
        // óleo aparece uma vez só, somando bolo (120 ml) e marmitas (2 × 30 ml)
        let o: Vec<_> = p.compras.iter().filter(|c| c.nome.starts_with("Óleo")).collect();
        assert_eq!(o.len(), 1);
        assert!((o[0].quantidade_base - 180.0).abs() < 1e-9);
        // total = lotes + outros; custo da lista = custo das receitas
        let lista: f64 = p.compras.iter().map(|c| c.custo).sum();
        assert!((lista - p.custo_receitas).abs() < 1e-6);
        assert!((p.total_semana - (p.custo_receitas + 60.0)).abs() < 1e-9);
        assert!(p.custo_embalagens >= p.custo_receitas);
        assert_eq!(p.refeicoes, 14.0);
    }

    #[test]
    fn definir_tirar_e_arrumar() {
        let mut d = exemplo();
        definir(&mut d, 1, 0.0);
        assert_eq!(d.plano.itens.len(), 1);
        definir(&mut d, 99, 3.0); // receita que não existe
        assert_eq!(d.plano.itens.len(), 1);
        definir(&mut d, 1, 6.0);
        definir(&mut d, 1, 7.0);
        assert_eq!(d.plano.itens.iter().filter(|i| i.receita_id == 1).count(), 1);
        // arquivo com receita apagada e porção inválida: some do plano ao carregar
        d.plano.itens.push(ItemPlano { receita_id: 42, porcoes: 3.0 });
        d.plano.itens.push(ItemPlano { receita_id: 2, porcoes: -1.0 });
        d.plano.outros = -5.0;
        let d2 = ler(&serde_json::to_string(&d).unwrap()).unwrap();
        assert_eq!(d2.plano.itens.len(), 2);
        assert_eq!(d2.plano.outros, 0.0);
        // arquivo antigo, sem plano
        let antigo = r#"{"versao":1,"alimentos":[],"receitas":[]}"#;
        assert_eq!(ler(antigo).unwrap().plano, Plano::default());
    }
}
