//! Polypus · Caminho das finanças — núcleo em Rust, compilado para WebAssembly.
//!
//! Um passo a passo que distribui a renda de cada período nesta ordem:
//! 1. **Investimentos** saem primeiro (a % do Divisor de investimentos sobre a renda).
//! 2. **Gastos correntes**: contas do mês (cadastradas aqui), comida em casa (plano da semana
//!    das Receitas), comida fora de Rotina (Comer fora) e as recompras do Consumo de produtos
//!    que caem dentro do período.
//! 3. **Opcionais**: o que sobra paga a comida fora de Lazer e o resto vai para o Hit Delights.
//!
//! O período começa no próximo pagamento do Calendário e dura 5 semanas (recomendado: o salário
//! de um mês cobre 35 dias de gastos, uma semana de folga), 1 mês ou 4 semanas. A renda é sempre
//! a de um mês. Se os gastos correntes não cabem depois do investimento e a pessoa deixou,
//! o investimento do período diminui só o necessário (nunca abaixo de zero).
//!
//! O Caminho só lê o que as outras ferramentas salvaram; os botões que levam valores para elas
//! (aporte, salário, %, verba) devolvem o JSON novo para o JavaScript salvar, só com um clique.

pub mod destinos;
use calendario::datas::{civil, data_iso, dias_civil, dias_no_mes, ler_data};
use investimentos::formato::{campo, fracao, ler_centavos, moeda, LIMITE};
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

pub const FORMATO: &str = "polypus-caminho";
pub const VERSAO_FORMATO: u32 = 1;
pub const MAX_CONTAS: usize = 40;
/// Dias num mês médio (365,25 / 12).
pub const DIAS_MES: f64 = 30.4375;
/// Juros ao mês (centésimos de ponto) acima dos quais a dívida "custa mais que investir".
pub const JUROS_CARO: i64 = 200;

fn json<T: Serialize>(v: &T) -> String {
    serde_json::to_string(v).unwrap_or_else(|_| "null".into())
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Default)]
pub enum Periodo {
    #[default]
    #[serde(rename = "5semanas")]
    Semanas5,
    #[serde(rename = "mes")]
    Mes,
    #[serde(rename = "4semanas")]
    Semanas4,
}

impl Periodo {
    fn de(chave: &str) -> Periodo {
        match chave {
            "mes" => Periodo::Mes,
            "4semanas" => Periodo::Semanas4,
            _ => Periodo::Semanas5,
        }
    }
    fn nome(self) -> &'static str {
        match self {
            Periodo::Semanas5 => "5 semanas",
            Periodo::Mes => "1 mês",
            Periodo::Semanas4 => "4 semanas",
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Categoria {
    Moradia,
    Casa,
    Transporte,
    Assinaturas,
    Saude,
    Educacao,
    Divida,
    #[default]
    Outros,
}

pub const CATEGORIAS: [(Categoria, &str, &str); 8] = [
    (Categoria::Moradia, "moradia", "Moradia"),
    (Categoria::Casa, "casa", "Contas da casa"),
    (Categoria::Transporte, "transporte", "Transporte"),
    (Categoria::Assinaturas, "assinaturas", "Assinaturas"),
    (Categoria::Saude, "saude", "Saúde"),
    (Categoria::Educacao, "educacao", "Educação"),
    (Categoria::Divida, "divida", "Parcela de dívida"),
    (Categoria::Outros, "outros", "Outros"),
];

impl Categoria {
    fn de(chave: &str) -> Categoria {
        CATEGORIAS.iter().find(|(_, k, _)| *k == chave).map(|(c, _, _)| *c).unwrap_or_default()
    }
    fn chave(self) -> &'static str {
        CATEGORIAS.iter().find(|(c, _, _)| *c == self).map(|(_, k, _)| *k).unwrap_or("outros")
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Conta {
    #[serde(default)]
    pub id: u32,
    #[serde(default)]
    pub nome: String,
    /// Por mês, em centavos.
    #[serde(default)]
    pub valor: i64,
    #[serde(default)]
    pub categoria: Categoria,
    /// Só para dívidas: juros ao mês em centésimos de ponto (350 = 3,5% a.m.).
    #[serde(default)]
    pub juros: i64,
}

/// O que já foi feito na rotina de um período (identificado pela data de início).
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Rotina {
    #[serde(default)]
    pub inicio: String,
    #[serde(default)]
    pub feitos: Vec<String>,
}

fn sim() -> bool {
    true
}
fn seis() -> u32 {
    6
}
fn reserva_padrao() -> String {
    "Reserva de emergência".into()
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Dados {
    #[serde(default)]
    pub formato: String,
    #[serde(default)]
    pub versao: u32,
    #[serde(default)]
    pub periodo: Periodo,
    /// Diminuir o investimento do período só se não der para pagar os gastos correntes.
    #[serde(default = "sim")]
    pub reduzir: bool,
    #[serde(default)]
    pub contas: Vec<Conta>,
    /// Meta da reserva de emergência, em meses de gastos correntes.
    #[serde(default = "seis")]
    pub reserva_meses: u32,
    /// Nome da classe do Divisor de investimentos que é a reserva.
    #[serde(default = "reserva_padrao")]
    pub reserva_classe: String,
    #[serde(default)]
    pub rotina: Rotina,
}

impl Default for Dados {
    fn default() -> Self {
        Dados {
            formato: FORMATO.into(),
            versao: VERSAO_FORMATO,
            periodo: Periodo::Semanas5,
            reduzir: true,
            contas: Vec::new(),
            reserva_meses: 6,
            reserva_classe: reserva_padrao(),
            rotina: Rotina::default(),
        }
    }
}

impl Dados {
    fn arrumar(mut self) -> Dados {
        self.formato = FORMATO.into();
        self.versao = VERSAO_FORMATO;
        self.contas.truncate(MAX_CONTAS);
        for (k, c) in self.contas.iter_mut().enumerate() {
            c.id = k as u32 + 1;
            c.nome = c.nome.chars().take(60).collect();
            c.valor = c.valor.clamp(0, LIMITE);
            c.juros = c.juros.clamp(0, 100_000);
        }
        self.reserva_meses = self.reserva_meses.clamp(1, 24);
        self.reserva_classe = self.reserva_classe.chars().take(60).collect();
        self
    }
}

pub fn ler(texto: &str) -> Result<Dados, String> {
    let d: Dados = serde_json::from_str(texto).map_err(|e| format!("Arquivo inválido: {e}"))?;
    if !d.formato.is_empty() && d.formato != FORMATO {
        return Err("Este arquivo não é do Caminho das finanças.".into());
    }
    Ok(d.arrumar())
}

/// Contas comuns, com o valor em branco, para a pessoa não começar do zero.
pub const LISTA_PARTIDA: [(&str, Categoria); 10] = [
    ("Aluguel ou financiamento", Categoria::Moradia),
    ("Condomínio", Categoria::Moradia),
    ("Luz", Categoria::Casa),
    ("Água", Categoria::Casa),
    ("Gás", Categoria::Casa),
    ("Internet", Categoria::Casa),
    ("Celular", Categoria::Casa),
    ("Transporte (passe, combustível)", Categoria::Transporte),
    ("Plano de saúde", Categoria::Saude),
    ("Streaming e assinaturas", Categoria::Assinaturas),
];

/* ---------- Datas do período ---------- */

fn mais_um_mes(z: i64) -> i64 {
    let (a, m, d) = civil(z);
    let (a2, m2) = if m == 12 { (a + 1, 1) } else { (a, m + 1) };
    dias_civil(a2, m2, d.min(dias_no_mes(a2, m2)))
}

fn dd_mm(z: i64) -> String {
    let (_, m, d) = civil(z);
    format!("{d:02}/{m:02}")
}

/// Início (próximo pagamento a partir de hoje, ou hoje) e fim (inclusivo) do período.
pub fn janela(cal: Option<&calendario::Dados>, hoje: i64, periodo: Periodo) -> (i64, i64) {
    let inicio = cal
        .and_then(|c| c.pagamentos.iter().flat_map(|p| p.datas(hoje, hoje + 62)).min())
        .unwrap_or(hoje);
    let fim = match periodo {
        Periodo::Semanas5 => inicio + 34,
        Periodo::Semanas4 => inicio + 27,
        Periodo::Mes => mais_um_mes(inicio) - 1,
    };
    (inicio, fim)
}

/* ---------- Entradas lidas das outras ferramentas ---------- */

/// O que o Caminho precisa de cada ferramenta (já em centavos). `None` = nada salvo.
#[derive(Default, Debug)]
pub struct Fontes {
    pub calendario: Option<calendario::Dados>,
    pub consumo: Option<cosmeticos::Dados>,
    pub investimentos: Option<investimentos::Dados>,
    /// Comer em casa por semana (plano da semana das Receitas), centavos.
    pub casa_semana: Option<i64>,
    pub fora: Option<fora::Totais>,
}

fn vazio(t: &str) -> bool {
    t.trim().is_empty()
}

pub fn ler_fontes(cal: &str, consumo: &str, inv: &str, receitas_json: &str, fora_json: &str) -> Fontes {
    Fontes {
        calendario: if vazio(cal) { None } else { calendario::ler(cal) },
        consumo: if vazio(consumo) { None } else { cosmeticos::ler_salvo(consumo) },
        investimentos: if vazio(inv) { None } else { investimentos::ler(inv).ok() },
        casa_semana: if vazio(receitas_json) {
            None
        } else {
            receitas::formato::ler(receitas_json).ok().and_then(|d| {
                let p = receitas::plano::calcular_plano(&d);
                (!d.plano.itens.is_empty() || d.plano.outros > 0.0).then(|| (p.total_semana * 100.0).round() as i64)
            })
        },
        fora: if vazio(fora_json) { None } else { fora::ler(fora_json).ok().map(|d| fora::totais(&d)) },
    }
}

/* ---------- Resultado ---------- */

#[derive(Serialize, Debug)]
pub struct PeriodoInfo {
    pub chave: Periodo,
    pub inicio: String,
    pub fim: String,
    pub dias: i64,
    pub rotulo: String,
    pub comeca_no_pagamento: bool,
}

#[derive(Serialize, Debug)]
pub struct Etapa {
    pub n: u32,
    pub id: &'static str,
    pub titulo: &'static str,
    pub feito: bool,
    pub resumo: String,
}

#[derive(Serialize, Debug)]
pub struct PagamentoInfo {
    pub nome: String,
    pub data: String,
    /// A mesma data em AAAA-MM-DD (vazia se não houver), para o lembrete .ics.
    pub iso: String,
    pub valor: String,
}

#[derive(Serialize, Debug)]
pub struct Investir {
    pub pct_texto: String,
    pub planejado: i64,
    pub planejado_texto: String,
    /// O que de fato vai para investimentos neste período.
    pub valor: i64,
    pub valor_texto: String,
    pub reduzido: bool,
    pub reducao_texto: String,
    /// A maior % que deixa os gastos correntes caberem (centésimos de ponto).
    pub pct_cabe: i64,
    pub pct_cabe_texto: String,
    pub salario_divisor_texto: String,
    pub salario_difere: bool,
}

#[derive(Serialize, Debug)]
pub struct Parte {
    pub id: &'static str,
    pub rotulo: &'static str,
    pub valor: i64,
    pub valor_texto: String,
    pub detalhe: String,
    pub feito: bool,
}

#[derive(Serialize, Debug)]
pub struct Compra {
    pub nome: String,
    pub data: String,
    pub preco: String,
    pub atrasada: bool,
}

#[derive(Serialize, Debug)]
pub struct Reserva {
    pub classe_existe: bool,
    pub saldo_texto: String,
    pub meses: f64,
    pub meses_texto: String,
    pub meta: u32,
    pub completa: bool,
    pub falta_texto: String,
    pub texto: String,
}

#[derive(Serialize, Debug)]
pub struct ItemRotina {
    pub id: &'static str,
    pub texto: String,
    pub feito: bool,
    /// Ação de um clique que acompanha o item ("aporte", "verba") ou nenhuma.
    pub acao: Option<&'static str>,
}

#[derive(Serialize, Debug)]
pub struct Resultado {
    pub periodo: PeriodoInfo,
    pub etapas: Vec<Etapa>,
    pub renda: i64,
    pub renda_texto: String,
    pub pagamentos: Vec<PagamentoInfo>,
    pub investir: Investir,
    pub correntes: i64,
    pub correntes_texto: String,
    pub partes: Vec<Parte>,
    pub opcionais: i64,
    pub opcionais_texto: String,
    pub lazer: i64,
    pub lazer_texto: String,
    pub lazer_aviso: Option<String>,
    pub hit: i64,
    pub hit_texto: String,
    /// Falta para os gastos correntes (depois de reduzir, se permitido).
    pub falta: i64,
    pub alerta: Option<String>,
    pub compras: Vec<Compra>,
    pub reserva: Reserva,
    pub dividas: Vec<String>,
    pub rotina: Vec<ItemRotina>,
    /// Para onde vai o dinheiro: as visões e os insights do Resumo do Painel.
    pub destinos: destinos::Destinos,
}

fn escala(mensal: i64, fator: f64) -> i64 {
    (mensal as f64 * fator).round() as i64
}

pub fn calcular(d: &Dados, hoje: i64, f: &Fontes) -> Resultado {
    // período
    let (inicio, fim) = janela(f.calendario.as_ref(), hoje, d.periodo);
    let dias = fim - inicio + 1;
    let (fator, semanas) = match d.periodo {
        Periodo::Mes => (1.0, DIAS_MES / 7.0),
        _ => (dias as f64 / DIAS_MES, dias as f64 / 7.0),
    };
    let comeca_no_pagamento = inicio != hoje || f.calendario.as_ref().is_some_and(|c| c.pagamentos.iter().any(|p| p.datas(hoje, hoje).contains(&hoje)));
    let periodo = PeriodoInfo {
        chave: d.periodo,
        inicio: data_iso(inicio),
        fim: data_iso(fim),
        dias,
        rotulo: format!("{} a {} ({})", dd_mm(inicio), dd_mm(fim), d.periodo.nome()),
        comeca_no_pagamento,
    };

    // 1. renda: os pagamentos do Calendário, cada um uma vez
    let (renda, pagamentos) = match &f.calendario {
        Some(c) => {
            let lista = c
                .pagamentos
                .iter()
                .map(|p| {
                    let quando = p.datas(inicio, fim).first().copied().or_else(|| p.datas(inicio, inicio + 62).first().copied());
                    PagamentoInfo {
                        nome: if p.nome.trim().is_empty() { "Pagamento".into() } else { p.nome.clone() },
                        data: quando.map(dd_mm).unwrap_or_default(),
                        iso: quando.map(data_iso).unwrap_or_default(),
                        valor: if p.valor > 0 { moeda(p.valor) } else { "sem valor".into() },
                    }
                })
                .collect();
            (c.pagamentos.iter().map(|p| p.valor.max(0)).sum::<i64>(), lista)
        }
        None => (0, Vec::new()),
    };

    // 3. gastos correntes do período
    let contas_mes: i64 = d.contas.iter().map(|c| c.valor).sum();
    let contas = escala(contas_mes, fator);
    let casa = f.casa_semana.map(|s| (s as f64 * semanas).round() as i64).unwrap_or(0);
    let fora_rotina = f.fora.as_ref().map(|t| escala(t.rotina, fator)).unwrap_or(0);
    let fora_lazer = f.fora.as_ref().map(|t| escala(t.lazer, fator)).unwrap_or(0);
    let previstas = f
        .consumo
        .as_ref()
        .map(|c| cosmeticos::compras_previstas(c, hoje, inicio, fim))
        .unwrap_or_default();
    let recompras: i64 = previstas.iter().map(|c| c.preco).sum();
    let correntes = contas + casa + fora_rotina + recompras;
    let n_compras = previstas.len();
    // Abrir o Consumo salva uma lista vazia: só conta com algum produto com preço.
    let com_preco = f.consumo.as_ref().is_some_and(|c| c.produtos.iter().any(|p| p.preco > 0));
    let partes = vec![
        Parte {
            id: "contas",
            rotulo: "Contas do mês",
            valor: contas,
            valor_texto: moeda(contas),
            detalhe: if d.periodo == Periodo::Mes { format!("{} por mês", moeda(contas_mes)) } else { format!("{} por mês × {}", moeda(contas_mes), fator_texto(fator)) },
            feito: d.contas.iter().any(|c| c.valor > 0),
        },
        Parte {
            id: "casa",
            rotulo: "Comida em casa",
            valor: casa,
            valor_texto: moeda(casa),
            detalhe: match f.casa_semana {
                Some(s) => format!("{} por semana × {}", moeda(s), fator_texto(semanas)),
                None => "Monte o plano da semana nas Receitas".into(),
            },
            feito: f.casa_semana.is_some(),
        },
        Parte {
            id: "fora",
            rotulo: "Comida fora (rotina)",
            valor: fora_rotina,
            valor_texto: moeda(fora_rotina),
            detalhe: match &f.fora {
                Some(t) => format!("{} por mês, já sem o vale", moeda(t.rotina)),
                None => "Liste os gastos no Comer fora".into(),
            },
            // Abrir o Comer fora salva uma lista vazia: só conta com algum gasto (ou o vale).
            feito: f.fora.as_ref().is_some_and(|t| t.rotina_bruto + t.lazer_bruto > 0 || t.vale > 0),
        },
        Parte {
            id: "recompras",
            rotulo: "Recompras",
            valor: recompras,
            valor_texto: moeda(recompras),
            detalhe: match &f.consumo {
                Some(c) if !c.produtos.is_empty() && !com_preco => "Preencha o preço dos produtos no Consumo".into(),
                Some(_) if n_compras == 1 => "1 compra neste período".into(),
                Some(_) => format!("{n_compras} compras neste período"),
                None => "Cadastre os produtos no Consumo".into(),
            },
            feito: com_preco,
        },
    ];

    // 2. investimentos primeiro
    let pct = f.investimentos.as_ref().map(|i| i.pct).unwrap_or(0);
    let planejado = ((renda as i128 * pct as i128 + 5_000) / 10_000) as i64;
    let livre = renda - planejado;
    let (investe, reduzido) = if livre < correntes && d.reduzir {
        let v = (renda - correntes).clamp(0, planejado);
        (v, v < planejado)
    } else {
        (planejado, false)
    };
    let falta = (correntes - (renda - investe)).max(0);
    let pct_cabe = if renda > 0 { (((renda - correntes).max(0) as i128 * 10_000) / renda as i128) as i64 } else { 0 };
    let salario_divisor = f.investimentos.as_ref().map(|i| i.salario).unwrap_or(0);
    let investir = Investir {
        pct_texto: investimentos::formato::pct(pct),
        planejado,
        planejado_texto: moeda(planejado),
        valor: investe,
        valor_texto: moeda(investe),
        reduzido,
        reducao_texto: moeda(planejado - investe),
        pct_cabe,
        pct_cabe_texto: investimentos::formato::pct(pct_cabe / 100 * 100),
        salario_divisor_texto: moeda(salario_divisor),
        salario_difere: f.investimentos.is_some() && renda > 0 && salario_divisor != renda,
    };
    let falta_sem_investir = (correntes - renda).max(0);
    let alerta = if falta > 0 && renda > 0 && falta_sem_investir > 0 {
        Some(format!("Mesmo sem investir, faltam {} neste período. Reveja as contas do mês.", moeda(falta_sem_investir)))
    } else if falta > 0 && renda > 0 {
        Some(format!(
            "Faltam {} para os gastos correntes. Para caber, invista até {} (hoje: {}) ou reduza as contas.",
            moeda(falta),
            investir.pct_cabe_texto,
            investir.pct_texto
        ))
    } else if reduzido {
        Some(format!(
            "Investimento reduzido em {} para pagar os gastos correntes deste período (planejado: {}).",
            investir.reducao_texto, investir.planejado_texto
        ))
    } else {
        None
    };

    // 4. opcionais: primeiro o lazer de comer fora, o resto para o Hit Delights
    let opcionais = (renda - investe - correntes).max(0);
    let lazer = fora_lazer.min(opcionais);
    let hit = opcionais - lazer;
    let lazer_aviso = (fora_lazer > opcionais).then(|| {
        format!("O lazer comendo fora ({}) passa do que sobra: faltam {} para ele.", moeda(fora_lazer), moeda(fora_lazer - opcionais))
    });

    // reserva de emergência: classe do Divisor com o nome escolhido
    let correntes_mes = if fator > 0.0 { correntes as f64 / fator } else { 0.0 };
    let classe = f.investimentos.as_ref().and_then(|i| {
        let alvo = d.reserva_classe.trim().to_lowercase();
        i.classes.iter().find(|c| c.nome.trim().to_lowercase() == alvo)
    });
    let saldo = classe.map(|c| c.saldo).unwrap_or(0);
    let meses = if correntes_mes > 0.0 { saldo as f64 / correntes_mes } else { 0.0 };
    let meta_valor = (correntes_mes * d.reserva_meses as f64).round() as i64;
    let completa = classe.is_some() && correntes_mes > 0.0 && saldo >= meta_valor;
    let meses_texto = format!("{}", (meses * 10.0).floor() / 10.0).replace('.', ",");
    let reserva = Reserva {
        classe_existe: classe.is_some(),
        saldo_texto: moeda(saldo),
        meses,
        meses_texto: meses_texto.clone(),
        meta: d.reserva_meses,
        completa,
        falta_texto: moeda((meta_valor - saldo).max(0)),
        texto: if classe.is_none() {
            format!("Não há uma classe “{}” no Divisor de investimentos.", d.reserva_classe)
        } else if correntes_mes <= 0.0 {
            "Preencha os gastos correntes para saber quantos meses a reserva cobre.".into()
        } else if completa {
            format!("Reserva completa: cobre {} meses de gastos correntes (meta: {}).", meses_texto, d.reserva_meses)
        } else {
            format!(
                "Sua reserva cobre {} de {} meses. Faltam {}: no Divisor, o modo “Rebalancear” manda o aporte para ela primeiro.",
                meses_texto,
                d.reserva_meses,
                moeda((meta_valor - saldo).max(0))
            )
        },
    };

    let dividas: Vec<String> = d
        .contas
        .iter()
        .filter(|c| c.categoria == Categoria::Divida && c.juros > JUROS_CARO)
        .map(|c| {
            format!(
                "“{}” cobra {} ao mês: custa mais do que os investimentos costumam render. Vale considerar quitá-la antes.",
                if c.nome.trim().is_empty() { "Dívida" } else { c.nome.trim() },
                investimentos::formato::pct(c.juros)
            )
        })
        .collect();

    // rotina do período
    let inicio_iso = data_iso(inicio);
    let feito = |id: &str| d.rotina.inicio == inicio_iso && d.rotina.feitos.iter().any(|x| x == id);
    let rotina = vec![
        ItemRotina { id: "aporte", texto: format!("Investir {} e registrar no Divisor de investimentos", moeda(investe)), feito: feito("aporte"), acao: (investe > 0).then_some("aporte") },
        ItemRotina { id: "verba", texto: format!("Somar {} à verba do Hit Delights", moeda(hit)), feito: feito("verba"), acao: (hit > 0).then_some("verba") },
        ItemRotina {
            id: "compras",
            texto: if n_compras == 0 { "Conferir o Calendário: nenhuma recompra prevista".into() } else { format!("Conferir as {} recompras do Calendário ({})", n_compras, moeda(recompras)) },
            feito: feito("compras"),
            acao: None,
        },
        ItemRotina { id: "contas", texto: "Revisar as contas do mês, com os valores arredondados para cima".into(), feito: feito("contas"), acao: None },
    ];
    let feitos_rotina = rotina.iter().filter(|i| i.feito).count();

    let compras = previstas
        .iter()
        .take(12)
        .map(|c| Compra { nome: c.nome.clone(), data: dd_mm(c.comprar.max(hoje)), preco: moeda(c.preco), atrasada: c.atrasada })
        .collect();

    let correntes_feitos = partes.iter().filter(|p| p.feito).count();
    // A etapa só conta quando a pessoa decidiu a divisão no Divisor (o exemplo aberto não basta).
    let decidido = pct > 0 && f.investimentos.as_ref().is_some_and(|i| i.confirmado);
    let etapas = vec![
        Etapa {
            n: 1,
            id: "renda",
            titulo: "Quanto entra",
            feito: renda > 0,
            resumo: if renda > 0 { format!("{} por mês", moeda(renda)) } else { "Cadastre os dias de pagamento com o valor".into() },
        },
        Etapa {
            n: 2,
            id: "investir",
            titulo: "Investir primeiro",
            feito: decidido,
            resumo: if decidido {
                format!("{} ({})", moeda(investe), investir.pct_texto)
            } else if pct > 0 {
                format!("{} ({}), provisório: confirme no Divisor", moeda(investe), investir.pct_texto)
            } else {
                "Escolha a % do salário no Divisor".into()
            },
        },
        Etapa {
            n: 3,
            id: "correntes",
            titulo: "Gastos correntes",
            feito: partes[0].feito,
            resumo: format!("{} · {} de 4 partes preenchidas", moeda(correntes), correntes_feitos),
        },
        Etapa { n: 4, id: "opcionais", titulo: "Gastos opcionais", feito: renda > 0 && decidido && partes[0].feito, resumo: format!("{} para o Hit Delights", moeda(hit)) },
        Etapa { n: 5, id: "rotina", titulo: "Rotina do período", feito: feitos_rotina == rotina.len(), resumo: format!("{} de {} feitos", feitos_rotina, rotina.len()) },
    ];

    let destinos = destinos::calcular(
        &destinos::Entrada {
            hoje,
            inicio,
            fim,
            fator,
            renda,
            investe,
            reduzido,
            contas_mes: &d.contas,
            contas,
            casa,
            fora_rotina,
            lazer,
            hit,
            falta,
            recompras: &previstas,
            reserva_texto: &reserva.texto,
            reserva_existe: reserva.classe_existe,
            reserva_completa: reserva.completa,
            dividas: dividas.len(),
            lazer_aviso: lazer_aviso.as_deref(),
        },
        f,
    );

    Resultado {
        periodo,
        etapas,
        renda,
        renda_texto: moeda(renda),
        pagamentos,
        investir,
        correntes,
        correntes_texto: moeda(correntes),
        partes,
        opcionais,
        opcionais_texto: moeda(opcionais),
        lazer,
        lazer_texto: moeda(lazer),
        lazer_aviso,
        hit,
        hit_texto: moeda(hit),
        falta,
        alerta,
        compras,
        reserva,
        dividas,
        rotina,
        destinos,
    }
}

fn fator_texto(f: f64) -> String {
    let v = (f * 100.0).round() as i64;
    format!("{},{:02}", v / 100, v % 100)
}

/* ---------- Interface para o JavaScript ---------- */

#[derive(Serialize)]
struct ContaCampo {
    id: u32,
    nome: String,
    valor: String,
    categoria: &'static str,
    juros: String,
}

#[derive(Serialize)]
struct OpcaoCategoria {
    chave: &'static str,
    nome: &'static str,
}

#[wasm_bindgen]
pub struct Caminho {
    dados: Dados,
}

impl Default for Caminho {
    fn default() -> Self {
        Self::new()
    }
}

fn dia(hoje: &str) -> i64 {
    ler_data(hoje).unwrap_or_else(|| dias_civil(2026, 1, 1))
}

#[wasm_bindgen]
impl Caminho {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Caminho {
        Caminho { dados: Dados::default() }
    }
    pub fn carregar(texto: &str) -> Result<Caminho, JsError> {
        ler(texto).map(|dados| Caminho { dados }).map_err(|e| JsError::new(&e))
    }
    pub fn exportar(&self) -> String {
        json(&self.dados)
    }

    pub fn periodo(&self) -> String {
        json(&self.dados.periodo).trim_matches('"').to_string()
    }
    pub fn definir_periodo(&mut self, chave: &str) {
        self.dados.periodo = Periodo::de(chave);
    }
    pub fn reduzir(&self) -> bool {
        self.dados.reduzir
    }
    pub fn definir_reduzir(&mut self, sim: bool) {
        self.dados.reduzir = sim;
    }
    pub fn reserva_meses(&self) -> u32 {
        self.dados.reserva_meses
    }
    pub fn definir_reserva_meses(&mut self, m: u32) {
        self.dados.reserva_meses = m.clamp(1, 24);
    }
    pub fn reserva_classe(&self) -> String {
        self.dados.reserva_classe.clone()
    }
    pub fn definir_reserva_classe(&mut self, nome: &str) {
        self.dados.reserva_classe = nome.chars().take(60).collect();
    }

    /* Contas do mês */
    pub fn categorias() -> String {
        json(&CATEGORIAS.iter().map(|(_, chave, nome)| OpcaoCategoria { chave, nome }).collect::<Vec<_>>())
    }
    pub fn contas(&self) -> String {
        json(
            &self
                .dados
                .contas
                .iter()
                .map(|c| ContaCampo {
                    id: c.id,
                    nome: c.nome.clone(),
                    valor: if c.valor == 0 { String::new() } else { campo(c.valor) },
                    categoria: c.categoria.chave(),
                    juros: if c.juros == 0 { String::new() } else { investimentos::formato::pct_campo(c.juros) },
                })
                .collect::<Vec<_>>(),
        )
    }
    pub fn total_contas(&self) -> usize {
        self.dados.contas.len()
    }
    pub fn limite_contas() -> usize {
        MAX_CONTAS
    }
    /// Nova conta; devolve o id (0 se está no limite).
    pub fn adicionar_conta(&mut self, nome: &str, categoria: &str) -> u32 {
        if self.dados.contas.len() >= MAX_CONTAS {
            return 0;
        }
        let id = self.dados.contas.iter().map(|c| c.id).max().unwrap_or(0) + 1;
        self.dados.contas.push(Conta { id, nome: nome.chars().take(60).collect(), categoria: Categoria::de(categoria), ..Conta::default() });
        id
    }
    /// Põe as contas comuns (sem valor) que ainda não estão na lista.
    pub fn lista_partida(&mut self) -> u32 {
        let mut n = 0;
        for (nome, cat) in LISTA_PARTIDA {
            let ja = self.dados.contas.iter().any(|c| c.nome.trim().eq_ignore_ascii_case(nome));
            if !ja && self.adicionar_conta(nome, cat.chave()) != 0 {
                n += 1;
            }
        }
        n
    }
    pub fn remover_conta(&mut self, id: u32) {
        self.dados.contas.retain(|c| c.id != id);
        self.dados = std::mem::take(&mut self.dados).arrumar();
    }
    fn conta(&mut self, id: u32) -> Option<&mut Conta> {
        self.dados.contas.iter_mut().find(|c| c.id == id)
    }
    pub fn definir_conta_nome(&mut self, id: u32, t: &str) {
        if let Some(c) = self.conta(id) {
            c.nome = t.chars().take(60).collect();
        }
    }
    pub fn definir_conta_valor(&mut self, id: u32, t: &str) {
        if let Some(c) = self.conta(id) {
            c.valor = ler_centavos(t);
        }
    }
    pub fn conta_valor_campo(&mut self, id: u32) -> String {
        self.conta(id).map(|c| if c.valor == 0 { String::new() } else { campo(c.valor) }).unwrap_or_default()
    }
    pub fn definir_conta_categoria(&mut self, id: u32, chave: &str) {
        if let Some(c) = self.conta(id) {
            c.categoria = Categoria::de(chave);
        }
    }
    pub fn definir_conta_juros(&mut self, id: u32, t: &str) {
        if let Some(c) = self.conta(id) {
            c.juros = ler_centavos(t).min(100_000);
        }
    }

    /* Rotina */
    /// Marca um item da rotina do período que começa em `inicio` (ISO). Um período novo zera a lista.
    pub fn marcar(&mut self, inicio: &str, id: &str, feito: bool) {
        if self.dados.rotina.inicio != inicio {
            self.dados.rotina = Rotina { inicio: inicio.into(), feitos: Vec::new() };
        }
        self.dados.rotina.feitos.retain(|x| x != id);
        if feito {
            self.dados.rotina.feitos.push(id.chars().take(20).collect());
        }
    }

    /// Tudo calculado. Os textos são o que cada ferramenta salvou no navegador (vazio = nada).
    pub fn calcular(&self, hoje: &str, calendario_json: &str, consumo_json: &str, investimentos_json: &str, receitas_json: &str, fora_json: &str) -> String {
        let f = ler_fontes(calendario_json, consumo_json, investimentos_json, receitas_json, fora_json);
        json(&calcular(&self.dados, dia(hoje), &f))
    }
}

/* ---------- Levar valores para as outras ferramentas (só com um clique) ---------- */

/// Soma `centavos` à carteira do Divisor, dividido como o modo atual dele manda.
/// Devolve o JSON novo do Divisor, ou vazio se não deu.
#[wasm_bindgen]
pub fn caminho_registrar_aporte(investimentos_json: &str, centavos: f64) -> String {
    let Ok(mut d) = investimentos::ler(investimentos_json) else { return String::new() };
    if centavos.is_finite() && d.registrar_valor(centavos.round() as i64) {
        d.confirmado = true;
        json(&d)
    } else {
        String::new()
    }
}

/// Põe a renda do Calendário como salário do Divisor. Devolve o JSON novo, ou vazio.
#[wasm_bindgen]
pub fn caminho_salario_no_divisor(investimentos_json: &str, centavos: f64) -> String {
    match investimentos::ler(investimentos_json) {
        Ok(mut d) if centavos.is_finite() => {
            d.salario = (centavos.round() as i64).clamp(0, LIMITE);
            json(&d)
        }
        _ => String::new(),
    }
}

/// Troca a % do Divisor (centésimos de ponto). Devolve o JSON novo, ou vazio.
#[wasm_bindgen]
pub fn caminho_pct_no_divisor(investimentos_json: &str, pct: f64) -> String {
    match investimentos::ler(investimentos_json) {
        Ok(mut d) if pct.is_finite() => {
            d.pct = (pct.round() as i64).clamp(0, investimentos::CEM);
            d.confirmado = true; // foi a pessoa que escolheu, pelo Caminho
            json(&d)
        }
        _ => String::new(),
    }
}

/// Fração (0..1) → texto, reexportado para a tela.
#[wasm_bindgen]
pub fn caminho_fracao(f: f64) -> String {
    fracao(f)
}

#[cfg(test)]
mod testes {
    use super::*;
    use calendario::pagamento::{Pagamento, Tipo};

    fn cal(valores: &[(i64, i64)]) -> calendario::Dados {
        calendario::Dados {
            formato: String::new(),
            versao: 1,
            pagamentos: valores
                .iter()
                .enumerate()
                .map(|(k, &(dia, valor))| Pagamento { id: k as u32 + 1, nome: format!("P{k}"), tipo: Tipo::Fixo, dia: dia as u32, valor, ..Default::default() })
                .collect(),
        }
    }

    fn inv(pct: i64) -> investimentos::Dados {
        let mut d = investimentos::exemplo_dados();
        d.confirmado = true;
        d.pct = pct;
        d
    }

    fn dados(contas_mes: i64) -> Dados {
        Dados { contas: vec![Conta { id: 1, nome: "Aluguel".into(), valor: contas_mes, ..Conta::default() }], ..Dados::default() }
    }

    #[test]
    fn periodo_comeca_no_proximo_pagamento() {
        let hoje = dias_civil(2027, 1, 3); // domingo
        let c = cal(&[(10, 100)]);
        let (i, f) = janela(Some(&c), hoje, Periodo::Semanas5);
        assert_eq!(data_iso(i), "2027-01-08"); // dia 10 é domingo; o padrão antecipa para sexta
        assert_eq!(f - i, 34);
        let (i2, f2) = janela(Some(&c), hoje, Periodo::Mes);
        assert_eq!(f2, mais_um_mes(i2) - 1);
        let (i3, _) = janela(None, hoje, Periodo::Semanas4);
        assert_eq!(i3, hoje);
    }

    #[test]
    fn investe_primeiro_e_sobra_vai_para_o_hit() {
        let hoje = dias_civil(2027, 1, 4);
        let f = Fontes { calendario: Some(cal(&[(5, 490_000)])), investimentos: Some(inv(2000)), ..Fontes::default() };
        let mut d = dados(180_000);
        d.periodo = Periodo::Mes;
        let r = calcular(&d, hoje, &f);
        assert_eq!(r.renda, 490_000);
        assert_eq!(r.investir.valor, 98_000);
        assert_eq!(r.correntes, 180_000);
        assert_eq!(r.hit, 490_000 - 98_000 - 180_000);
        assert!(r.alerta.is_none());
        // 5 semanas: contas × 35/30,4375
        d.periodo = Periodo::Semanas5;
        let r5 = calcular(&d, hoje, &f);
        assert_eq!(r5.correntes, (180_000.0 * 35.0 / DIAS_MES).round() as i64);
    }

    #[test]
    fn investir_so_conta_com_a_divisao_confirmada() {
        let hoje = dias_civil(2027, 1, 4);
        let mut i = inv(2000);
        i.confirmado = false;
        let f = Fontes { calendario: Some(cal(&[(5, 490_000)])), investimentos: Some(i), ..Fontes::default() };
        let r = calcular(&dados(180_000), hoje, &f);
        let etapa = r.etapas.iter().find(|e| e.id == "investir").unwrap();
        assert!(!etapa.feito && etapa.resumo.contains("provisório"));
        assert_eq!(r.investir.valor > 0, true); // os números já usam a % provisória
        assert!(!r.pagamentos[0].iso.is_empty());
        // escolher a % pelo Caminho confirma
        let txt = serde_json::to_string(&f.investimentos.unwrap()).unwrap();
        assert!(investimentos::ler(&caminho_pct_no_divisor(&txt, 1500.0)).unwrap().confirmado);
    }

    #[test]
    fn listas_vazias_salvas_nao_contam_como_feitas() {
        let hoje = dias_civil(2027, 1, 4);
        let vazio_fora = serde_json::to_string(&fora::Dados::default()).unwrap();
        let vazio_consumo = serde_json::to_string(&cosmeticos::Dados::default()).unwrap();
        let f = ler_fontes("", &vazio_consumo, "", "", &vazio_fora);
        assert!(f.fora.is_some() && f.consumo.is_some());
        let r = calcular(&Dados::default(), hoje, &f);
        for id in ["fora", "recompras"] {
            assert!(!r.partes.iter().find(|p| p.id == id).unwrap().feito, "{id}");
        }
        // com os exemplos, contam
        let f2 = ler_fontes("", &serde_json::to_string(&cosmeticos::exemplo_dados(hoje)).unwrap(), "", "", &serde_json::to_string(&fora::exemplo_dados()).unwrap());
        let r2 = calcular(&Dados::default(), hoje, &f2);
        assert!(r2.partes.iter().all(|p| p.id == "casa" || p.id == "contas" || p.feito));
    }

    #[test]
    fn destinos_fecham_com_a_cascata() {
        let hoje = dias_civil(2027, 1, 4);
        let f = Fontes { calendario: Some(cal(&[(5, 490_000)])), investimentos: Some(inv(2000)), ..Fontes::default() };
        let mut d = dados(180_000);
        d.contas[0].categoria = Categoria::Moradia;
        d.contas.push(Conta { id: 2, nome: "Ônibus".into(), valor: 33_333, categoria: Categoria::Transporte, ..Conta::default() });
        let r = calcular(&d, hoje, &f);
        let x = &r.destinos;
        assert!(x.tem_renda);
        // as fatias somam a renda inteira (nada falta)
        assert_eq!(r.falta, 0);
        assert_eq!(x.fatias.iter().map(|f| f.valor).sum::<i64>(), r.renda);
        // classes do Divisor e categorias das contas aparecem separadas
        assert!(x.fatias.iter().filter(|f| f.grupo == "inv").count() > 1);
        assert!(x.fatias.iter().any(|f| f.nome == "Moradia") && x.fatias.iter().any(|f| f.nome == "Transporte"));
        // a cascata termina na sobra
        assert_eq!(x.cascata.last().unwrap().depois, r.hit);
        // o saldo dia a dia cobre o período e fecha na sobra
        assert_eq!(x.saldo.len() as i64, r.periodo.dias);
        assert_eq!(x.saldo.last().unwrap().saldo, r.hit);
        assert!(x.saldo[0].eventos.iter().any(|e| e.starts_with("Entra")) && x.saldo[0].eventos.iter().any(|e| e.starts_with("Investe")));
        // 50/30/20 soma 100%
        let soma: f64 = x.regra.iter().map(|g| g.pct).sum();
        assert!((soma - 100.0).abs() < 0.01, "{soma}");
        assert!(x.insights.iter().any(|i| i.titulo.starts_with("Você investe 20%")));
        assert!(x.insights.iter().any(|i| i.titulo.starts_with("Moradia é o maior")));
        // só fica faltando o opcional e o que não foi preenchido
        let faltam: Vec<_> = x.faltam.iter().map(|f| f.etapa).collect();
        assert_eq!(faltam, ["fora", "recompras", "casa"]);
    }

    #[test]
    fn destinos_sem_nada_pedem_o_que_preencher() {
        let r = calcular(&Dados::default(), dias_civil(2027, 1, 4), &Fontes::default());
        let x = &r.destinos;
        assert!(!x.tem_renda && x.cascata.is_empty() && x.saldo.is_empty() && x.regra.is_empty() && x.fatias.is_empty());
        assert_eq!(x.faltam.len(), 6);
        assert_eq!(x.faltam[0].etapa, "renda");
    }

    #[test]
    fn saldo_negativo_entre_dois_pagamentos() {
        // adiantamento no dia 20: o investimento sai todo no dia 5 e o dinheiro acaba antes
        let hoje = dias_civil(2027, 1, 4);
        let f = Fontes { calendario: Some(cal(&[(5, 100_000), (20, 400_000)])), investimentos: Some(inv(3000)), ..Fontes::default() };
        let mut d = dados(250_000);
        d.periodo = Periodo::Mes;
        let r = calcular(&d, hoje, &f);
        assert_eq!(r.falta, 0);
        assert!(r.destinos.saldo_min < 0);
        assert!(r.destinos.insights[0].titulo.starts_with("O saldo fica negativo"), "{:?}", r.destinos.insights[0]);
    }

    #[test]
    fn falta_vira_o_primeiro_insight() {
        let hoje = dias_civil(2027, 1, 4);
        let f = Fontes { calendario: Some(cal(&[(5, 100_000)])), investimentos: Some(inv(2000)), ..Fontes::default() };
        let r = calcular(&dados(300_000), hoje, &f);
        assert!(r.falta > 0);
        assert!(r.destinos.insights[0].titulo.starts_with("Faltam"));
        assert_eq!(r.destinos.saldo.last().unwrap().saldo, -r.falta);
        assert!(r.destinos.insights.iter().any(|i| i.titulo.starts_with("As contas fixas levam")));
    }

    #[test]
    fn reduz_so_quando_falta_e_nunca_abaixo_de_zero() {
        let hoje = dias_civil(2027, 1, 4);
        let f = Fontes { calendario: Some(cal(&[(5, 490_000)])), investimentos: Some(inv(2000)), ..Fontes::default() };
        let mut d = dados(428_000);
        d.periodo = Periodo::Mes;
        let r = calcular(&d, hoje, &f);
        // 4.900 − 4.280 = 620 cabem; planejado 980 → reduz 360
        assert_eq!((r.investir.valor, r.investir.reduzido, r.falta, r.hit), (62_000, true, 0, 0));
        assert!(r.alerta.unwrap().contains("reduzido"));
        // sem permissão: investimento fixo e alerta com a % que caberia
        d.reduzir = false;
        let r2 = calcular(&d, hoje, &f);
        assert_eq!((r2.investir.valor, r2.falta), (98_000, 36_000));
        assert!(r2.alerta.unwrap().contains("invista até 12%"));
        // nem investindo zero cabe
        d.reduzir = true;
        d.contas[0].valor = 600_000;
        let r3 = calcular(&d, hoje, &f);
        assert_eq!((r3.investir.valor, r3.falta), (0, 110_000));
        assert!(r3.alerta.unwrap().contains("Mesmo sem investir, faltam R$\u{202f}1.100,00"));
        // sem reduzir, o alerta fala do que falta mesmo investindo zero (não "invista até 0%")
        d.reduzir = false;
        let r4 = calcular(&d, hoje, &f);
        assert_eq!(r4.falta, 110_000 + 98_000);
        assert!(r4.alerta.unwrap().contains("faltam R$\u{202f}1.100,00"));
    }

    #[test]
    fn lazer_antes_do_hit_e_reserva() {
        let hoje = dias_civil(2027, 1, 4);
        let mut fora_d = fora::exemplo_dados();
        fora_d.vale = 0;
        let t = fora::totais(&fora_d);
        let f = Fontes {
            calendario: Some(cal(&[(5, 490_000)])),
            investimentos: Some(inv(1000)),
            casa_semana: Some(18_000),
            fora: Some(t),
            ..Fontes::default()
        };
        let mut d = dados(150_000);
        d.periodo = Periodo::Mes;
        let r = calcular(&d, hoje, &f);
        let fora_rotina = r.partes.iter().find(|p| p.id == "fora").unwrap().valor;
        assert_eq!(r.correntes, 150_000 + (18_000.0 * DIAS_MES / 7.0).round() as i64 + fora_rotina);
        assert_eq!(r.lazer + r.hit, r.opcionais);
        assert!(r.lazer > 0);
        // reserva: classe do exemplo do Divisor
        assert!(r.reserva.classe_existe);
        assert!(r.reserva.meses > 0.0);
        d.reserva_classe = "Não existe".into();
        assert!(!calcular(&d, hoje, &f).reserva.classe_existe);
    }

    #[test]
    fn rotina_por_periodo_e_dividas_caras() {
        let mut c = Caminho::new();
        c.marcar("2027-01-05", "aporte", true);
        c.marcar("2027-01-05", "contas", true);
        c.marcar("2027-01-05", "contas", false);
        assert_eq!(c.dados.rotina.feitos, ["aporte"]);
        c.marcar("2027-02-05", "verba", true);
        assert_eq!(c.dados.rotina.feitos, ["verba"]);
        let id = c.adicionar_conta("Cartão rotativo", "divida");
        c.definir_conta_valor(id, "300");
        c.definir_conta_juros(id, "12,5");
        let r = calcular(&c.dados, dias_civil(2027, 1, 4), &Fontes::default());
        assert_eq!(r.dividas.len(), 1);
        assert!(r.dividas[0].contains("12,5%"));
        assert_eq!(c.lista_partida(), 10);
        assert_eq!(c.lista_partida(), 0);
        assert_eq!(ler(&c.exportar()).unwrap(), c.dados);
        assert!(ler(r#"{"formato":"polypus-fora"}"#).is_err());
        let vazio = ler("{}").unwrap();
        assert!(vazio.reduzir);
        assert_eq!(vazio.reserva_meses, 6);
    }

    #[test]
    fn leva_valores_para_o_divisor() {
        let txt = serde_json::to_string(&inv(2000)).unwrap();
        let antes: i64 = inv(2000).classes.iter().map(|c| c.saldo).sum();
        let novo = caminho_registrar_aporte(&txt, 62_000.0);
        let d = investimentos::ler(&novo).unwrap();
        assert_eq!(d.classes.iter().map(|c| c.saldo).sum::<i64>(), antes + 62_000);
        assert_eq!(investimentos::ler(&caminho_salario_no_divisor(&txt, 490_000.0)).unwrap().salario, 490_000);
        assert_eq!(investimentos::ler(&caminho_pct_no_divisor(&txt, 1200.0)).unwrap().pct, 1200);
        assert_eq!(caminho_registrar_aporte("lixo", 1.0), "");
    }
}
