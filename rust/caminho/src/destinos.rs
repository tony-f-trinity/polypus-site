//! Para onde vai o dinheiro do período: as visões do Resumo do Painel.
//!
//! Tudo sai dos mesmos números da cascata do Caminho (não há um segundo cálculo):
//! - **cascata**: entra → investir → gastos correntes → lazer → sobra;
//! - **fatias**: cada destino em separado (classes do Divisor, categorias das contas,
//!   comida, recompras por categoria, lazer, sobra);
//! - **saldo**: o saldo dia a dia do período (pagamentos no dia em que caem, o investimento
//!   no primeiro pagamento, recompras no dia previsto e o resto dividido por igual entre os dias);
//! - **regra**: comparação com a referência 50/30/20 (necessidades / desejos / investir);
//! - **insights**: frases que aparecem conforme as ferramentas são preenchidas;
//! - **faltam**: o que preencher para liberar mais.

use serde::Serialize;

use super::{dd_mm, moeda, Categoria, Conta, Fontes, CATEGORIAS};

#[derive(Serialize, Debug, Clone)]
pub struct Fatia {
    /// inv (investir), cor (gastos correntes), laz (lazer), hit (sobra para os objetivos).
    pub grupo: &'static str,
    pub nome: String,
    pub valor: i64,
    pub valor_texto: String,
    /// Parte da renda (vazio sem renda).
    pub pct_texto: String,
    pub detalhe: String,
}

#[derive(Serialize, Debug)]
pub struct Degrau {
    pub id: &'static str,
    pub nome: &'static str,
    /// Positivo para o que entra, negativo para o que sai.
    pub valor: i64,
    pub valor_texto: String,
    /// Quanto fica depois deste degrau.
    pub depois: i64,
    pub depois_texto: String,
}

#[derive(Serialize, Debug)]
pub struct Ponto {
    pub data: String,
    pub saldo: i64,
    pub saldo_texto: String,
    pub eventos: Vec<String>,
}

#[derive(Serialize, Debug)]
pub struct Regra {
    pub id: &'static str,
    pub nome: &'static str,
    pub inclui: &'static str,
    /// Referência, em % da renda.
    pub referencia: u32,
    /// O que acontece, em % da renda.
    pub pct: f64,
    pub pct_texto: String,
    pub valor_texto: String,
    pub detalhe: String,
}

#[derive(Serialize, Debug)]
pub struct Insight {
    /// atencao, bom ou info.
    pub tipo: &'static str,
    pub titulo: String,
    pub texto: String,
}

#[derive(Serialize, Debug)]
pub struct Falta {
    /// A etapa do Caminho onde se preenche.
    pub etapa: &'static str,
    pub texto: &'static str,
    pub libera: &'static str,
    pub opcional: bool,
}

#[derive(Serialize, Debug, Default)]
pub struct Destinos {
    pub tem_renda: bool,
    pub cascata: Vec<Degrau>,
    pub fatias: Vec<Fatia>,
    pub saldo: Vec<Ponto>,
    pub saldo_min: i64,
    pub saldo_min_texto: String,
    pub saldo_min_data: String,
    pub regra: Vec<Regra>,
    pub insights: Vec<Insight>,
    pub faltam: Vec<Falta>,
}

/// Os números do período que o cálculo do Caminho já tem.
pub struct Entrada<'a> {
    pub hoje: i64,
    pub inicio: i64,
    pub fim: i64,
    pub fator: f64,
    pub renda: i64,
    pub investe: i64,
    pub reduzido: bool,
    pub contas_mes: &'a [Conta],
    pub contas: i64,
    pub casa: i64,
    pub fora_rotina: i64,
    pub lazer: i64,
    pub hit: i64,
    pub falta: i64,
    pub recompras: &'a [cosmeticos::CompraPrevista],
    pub reserva_texto: &'a str,
    pub reserva_existe: bool,
    pub reserva_completa: bool,
    pub dividas: usize,
    pub lazer_aviso: Option<&'a str>,
}

/// "12,5%" com uma casa (sem casa quando é inteiro).
pub fn pct_texto(v: f64) -> String {
    let d = (v * 10.0).round() as i64;
    if d % 10 == 0 {
        format!("{}%", d / 10)
    } else {
        format!("{},{}%", d / 10, (d % 10).abs())
    }
}

fn parte(valor: i64, renda: i64) -> f64 {
    if renda > 0 {
        valor as f64 * 100.0 / renda as f64
    } else {
        0.0
    }
}

fn escala(mensal: i64, fator: f64) -> i64 {
    (mensal as f64 * fator).round() as i64
}

pub fn calcular(e: &Entrada, f: &Fontes) -> Destinos {
    let renda = e.renda;
    let pct = |v: i64| if renda > 0 { pct_texto(parte(v, renda)) } else { String::new() };
    let fatia = |grupo: &'static str, nome: String, valor: i64, detalhe: String| Fatia {
        grupo,
        nome,
        valor,
        valor_texto: moeda(valor),
        pct_texto: pct(valor),
        detalhe,
    };

    // ---------- fatias ----------
    let mut inv: Vec<Fatia> = Vec::new();
    if e.investe > 0 {
        match f.investimentos.as_ref().filter(|i| !i.classes.is_empty()) {
            Some(i) => {
                for (c, v) in i.classes.iter().zip(i.divisao_de(e.investe)) {
                    if v > 0 {
                        let nome = if c.nome.trim().is_empty() { "Classe sem nome".to_string() } else { c.nome.clone() };
                        inv.push(fatia("inv", nome, v, "investimento".into()));
                    }
                }
            }
            None => inv.push(fatia("inv", "Investimentos".into(), e.investe, "investimento".into())),
        }
    }
    let mut cor: Vec<Fatia> = Vec::new();
    for (cat, _, nome) in CATEGORIAS.iter() {
        let mes: i64 = e.contas_mes.iter().filter(|c| c.categoria == *cat).map(|c| c.valor.max(0)).sum();
        if mes > 0 {
            let n = e.contas_mes.iter().filter(|c| c.categoria == *cat && c.valor > 0).count();
            let detalhe = if *cat == Categoria::Divida { "parcelas".to_string() } else if n == 1 { "1 conta fixa".into() } else { format!("{n} contas fixas") };
            cor.push(fatia("cor", (*nome).to_string(), escala(mes, e.fator), detalhe));
        }
    }
    // as contas do período já vêm arredondadas por conta; a soma por categoria pode diferir em centavos
    let soma_cat: i64 = cor.iter().map(|x| x.valor).sum();
    if let Some(maior) = cor.iter_mut().max_by_key(|x| x.valor) {
        maior.valor += e.contas - soma_cat;
        maior.valor_texto = moeda(maior.valor);
        maior.pct_texto = pct(maior.valor);
    }
    if e.casa > 0 {
        cor.push(fatia("cor", "Comida em casa".into(), e.casa, "plano da semana".into()));
    }
    if e.fora_rotina > 0 {
        cor.push(fatia("cor", "Comer fora (rotina)".into(), e.fora_rotina, "já sem o vale".into()));
    }
    let mut por_cat: Vec<(&'static str, i64, usize)> = Vec::new();
    for c in e.recompras {
        match por_cat.iter_mut().find(|(n, _, _)| *n == c.categoria_nome) {
            Some(x) => {
                x.1 += c.preco;
                x.2 += 1;
            }
            None => por_cat.push((c.categoria_nome, c.preco, 1)),
        }
    }
    for (nome, v, n) in por_cat {
        if v > 0 {
            cor.push(fatia("cor", format!("Recompras: {nome}"), v, if n == 1 { "1 compra".into() } else { format!("{n} compras") }));
        }
    }
    inv.sort_by(|a, b| b.valor.cmp(&a.valor));
    cor.sort_by(|a, b| b.valor.cmp(&a.valor));
    let mut fatias = inv;
    fatias.extend(cor);
    if e.lazer > 0 {
        fatias.push(fatia("laz", "Comer fora (lazer)".into(), e.lazer, "opcional".into()));
    }
    if e.hit > 0 {
        fatias.push(fatia("hit", "Sobra para os objetivos".into(), e.hit, "Hit Delights".into()));
    }

    // ---------- cascata ----------
    let correntes = e.contas + e.casa + e.fora_rotina + e.recompras.iter().map(|c| c.preco).sum::<i64>();
    let mut cascata = Vec::new();
    if renda > 0 {
        let mut resto = 0;
        let mut degrau = |id: &'static str, nome: &'static str, valor: i64| {
            resto += valor;
            cascata.push(Degrau { id, nome, valor, valor_texto: moeda(valor.abs()), depois: resto, depois_texto: moeda(resto) });
        };
        degrau("renda", "Entra", renda);
        degrau("investir", "1º Investir", -e.investe);
        degrau("correntes", "2º Gastos correntes", -correntes);
        degrau("lazer", "3º Lazer comendo fora", -e.lazer);
    }

    // ---------- saldo dia a dia ----------
    let dias = (e.fim - e.inicio + 1).max(1);
    let mut saldo = Vec::new();
    let (mut saldo_min, mut saldo_min_data) = (0i64, String::new());
    let entradas: Vec<(i64, String, i64)> = f
        .calendario
        .as_ref()
        .map(|c| {
            c.pagamentos
                .iter()
                .filter(|p| p.valor > 0)
                .filter_map(|p| p.datas(e.inicio, e.fim).first().map(|d| (*d, if p.nome.trim().is_empty() { "Pagamento".to_string() } else { p.nome.clone() }, p.valor)))
                .collect()
        })
        .unwrap_or_default();
    if renda > 0 && !entradas.is_empty() {
        let primeiro = entradas.iter().map(|x| x.0).min().unwrap_or(e.inicio);
        let diario = e.contas + e.casa + e.fora_rotina + e.lazer;
        let mut s = 0i64;
        let mut menor: Option<(i64, i64)> = None;
        for i in 0..dias {
            let dia = e.inicio + i;
            let mut ev = Vec::new();
            for (d, nome, v) in &entradas {
                if *d == dia {
                    s += v;
                    ev.push(format!("Entra {nome}: {}", moeda(*v)));
                }
            }
            if dia == primeiro && e.investe > 0 {
                s -= e.investe;
                ev.push(format!("Investe {}", moeda(e.investe)));
            }
            for c in e.recompras {
                if c.comprar.max(e.inicio) == dia {
                    s -= c.preco;
                    if c.preco > 0 {
                        ev.push(format!("Recompra {}: {}", c.nome, moeda(c.preco)));
                    }
                }
            }
            // o resto sai por igual: a soma dos dias fecha exatamente no total
            s -= diario * (i + 1) / dias - diario * i / dias;
            if menor.map_or(true, |(m, _)| s < m) {
                menor = Some((s, dia));
            }
            saldo.push(Ponto { data: dd_mm(dia), saldo: s, saldo_texto: moeda(s), eventos: ev });
        }
        if let Some((m, d)) = menor {
            saldo_min = m;
            saldo_min_data = dd_mm(d);
        }
    }

    // ---------- 50/30/20 ----------
    let mut regra = Vec::new();
    if renda > 0 {
        let desejos = e.lazer + e.hit;
        let linha = |id, nome, inclui, referencia: u32, valor: i64| {
            let p = parte(valor, renda);
            let dif = p - referencia as f64;
            Regra {
                id,
                nome,
                inclui,
                referencia,
                pct: p,
                pct_texto: pct_texto(p),
                valor_texto: moeda(valor),
                detalhe: if dif.abs() < 1.0 {
                    "na referência".into()
                } else if dif > 0.0 {
                    format!("{} pontos acima da referência", pct_texto(dif).trim_end_matches('%'))
                } else {
                    format!("{} pontos abaixo da referência", pct_texto(-dif).trim_end_matches('%'))
                },
            }
        };
        regra.push(linha("necessidades", "Necessidades", "gastos correntes", 50, correntes));
        regra.push(linha("desejos", "Desejos", "lazer e objetivos de compra", 30, desejos));
        regra.push(linha("investir", "Investir", "investimentos", 20, e.investe));
    }

    // ---------- insights ----------
    let mut atencao = Vec::new();
    let mut outros = Vec::new();
    let meses_ano = |v: i64| if e.fator > 0.0 { (v as f64 / e.fator * 12.0).round() as i64 } else { 0 };
    if renda > 0 {
        if e.falta > 0 {
            atencao.push(Insight {
                tipo: "atencao",
                titulo: format!("Faltam {}", moeda(e.falta)),
                texto: "Os gastos correntes passam do que entra depois de investir. Reduza as contas ou a porcentagem de investimento.".into(),
            });
        } else if saldo_min < 0 {
            atencao.push(Insight {
                tipo: "atencao",
                titulo: format!("O saldo fica negativo em {saldo_min_data}"),
                texto: format!(
                    "Com o investimento saindo no primeiro pagamento, as saídas passam do que já entrou (chega a −{}). Invista parte depois do próximo pagamento.",
                    moeda(-saldo_min)
                ),
            });
        }
        if e.hit == 0 && e.falta == 0 && correntes > 0 {
            atencao.push(Insight { tipo: "atencao", titulo: "Não sobra nada para os objetivos".into(), texto: "Tudo o que entra já tem destino. Para sobrar, reduza um gasto ou o lazer.".into() });
        }
        let contas_pct = parte(e.contas, renda);
        if contas_pct > 50.0 {
            atencao.push(Insight {
                tipo: "atencao",
                titulo: format!("As contas fixas levam {} da renda", pct_texto(contas_pct)),
                texto: "Mais da metade do que entra já está comprometida antes do mês começar.".into(),
            });
        }
        if let Some(t) = e.lazer_aviso {
            atencao.push(Insight { tipo: "atencao", titulo: "O lazer não cabe".into(), texto: t.to_string() });
        }
        if e.investe > 0 {
            let p = parte(e.investe, renda);
            outros.push(Insight {
                tipo: if p >= 10.0 && !e.reduzido { "bom" } else { "info" },
                titulo: format!("Você investe {} da renda", pct_texto(p)),
                texto: format!("Em 12 meses, {} investidos, sem contar o rendimento.{}", moeda(meses_ano(e.investe)), if e.reduzido { " Neste período o investimento foi reduzido para caber os gastos." } else { "" }),
            });
        }
        if e.hit > 0 {
            outros.push(Insight {
                tipo: "bom",
                titulo: format!("Sobram {} para os objetivos", moeda(e.hit)),
                texto: format!("{} da renda. Mantendo o ritmo, são {} em 12 meses para o Hit Delights.", pct_texto(parte(e.hit, renda)), moeda(meses_ano(e.hit))),
            });
        }
    }
    if e.dividas > 0 {
        atencao.push(Insight {
            tipo: "atencao",
            titulo: if e.dividas == 1 { "1 dívida com juros altos".into() } else { format!("{} dívidas com juros altos", e.dividas) },
            texto: "Os juros passam do que os investimentos costumam render: quitar antes pode valer mais do que investir.".into(),
        });
    }
    let gastos: Vec<&Fatia> = fatias.iter().filter(|x| x.grupo == "cor").collect();
    if let Some(maior) = gastos.first() {
        if correntes > 0 {
            outros.push(Insight {
                tipo: "info",
                titulo: format!("{} é o maior gasto corrente", maior.nome),
                texto: format!("{}, {} dos gastos correntes{}.", maior.valor_texto, pct_texto(parte(maior.valor, correntes)), if renda > 0 { format!(" e {} da renda", maior.pct_texto) } else { String::new() }),
            });
        }
    }
    if correntes > 0 {
        outros.push(Insight {
            tipo: "info",
            titulo: format!("Seu dia custa {}", moeda((correntes as f64 / dias as f64).round() as i64)),
            texto: format!("São os gastos correntes ({}) divididos pelos {} dias do período.", moeda(correntes), dias),
        });
    }
    if let Some(t) = f.fora.as_ref().filter(|t| t.rotina_bruto + t.lazer_bruto > 0) {
        let bruto = t.rotina_bruto + t.lazer_bruto;
        outros.push(Insight {
            tipo: "info",
            titulo: format!("Comer fora custa {} por mês", moeda(bruto)),
            texto: if t.vale > 0 {
                format!("O vale paga {}; do bolso saem {}.", moeda(t.vale_rotina + t.vale_lazer), moeda(t.rotina + t.lazer))
            } else {
                format!("Rotina {} e lazer {}.", moeda(t.rotina_bruto), moeda(t.lazer_bruto))
            },
        });
    }
    if !e.recompras.is_empty() {
        let total: i64 = e.recompras.iter().map(|c| c.preco).sum();
        let maior = e.recompras.iter().max_by_key(|c| c.preco).unwrap();
        let semana: i64 = e.recompras.iter().filter(|c| c.comprar.max(e.hoje) <= e.hoje + 6).map(|c| c.preco).sum();
        outros.push(Insight {
            tipo: "info",
            titulo: if e.recompras.len() == 1 { format!("1 recompra no período: {}", moeda(total)) } else { format!("{} recompras no período: {}", e.recompras.len(), moeda(total)) },
            texto: format!(
                "A maior é {} ({}), em {}.{}",
                maior.nome,
                moeda(maior.preco),
                dd_mm(maior.comprar.max(e.inicio)),
                if semana > 0 { format!(" Nos próximos 7 dias: {}.", moeda(semana)) } else { String::new() }
            ),
        });
    }
    if e.reserva_existe && correntes > 0 {
        outros.push(Insight { tipo: if e.reserva_completa { "bom" } else { "info" }, titulo: "Reserva de emergência".into(), texto: e.reserva_texto.to_string() });
    }
    atencao.extend(outros);

    // ---------- o que falta preencher ----------
    let mut faltam = Vec::new();
    if renda == 0 {
        faltam.push(Falta { etapa: "renda", texto: "Cadastre os dias de pagamento com o valor", libera: "a cascata, o saldo dia a dia e a regra 50/30/20", opcional: false });
    }
    if !f.investimentos.as_ref().is_some_and(|i| i.confirmado && i.pct > 0) {
        faltam.push(Falta { etapa: "investir", texto: "Escolha quanto investir no Divisor", libera: "as classes de investimento", opcional: false });
    }
    if !e.contas_mes.iter().any(|c| c.valor > 0) {
        faltam.push(Falta { etapa: "contas", texto: "Liste as contas fixas do mês", libera: "as contas por categoria", opcional: false });
    }
    if !f.fora.as_ref().is_some_and(|t| t.rotina_bruto + t.lazer_bruto > 0 || t.vale > 0) {
        faltam.push(Falta { etapa: "fora", texto: "Cadastre o que você come fora", libera: "a rotina e o lazer comendo fora", opcional: false });
    }
    if !f.consumo.as_ref().is_some_and(|c| c.produtos.iter().any(|p| p.preco > 0)) {
        faltam.push(Falta { etapa: "recompras", texto: "Cadastre os produtos que acabam, com o preço", libera: "as recompras no dia em que caem", opcional: false });
    }
    if f.casa_semana.is_none() {
        faltam.push(Falta { etapa: "casa", texto: "Monte o plano da semana nas Receitas", libera: "o custo da comida em casa", opcional: true });
    }

    Destinos {
        tem_renda: renda > 0,
        cascata,
        fatias,
        saldo_min_texto: moeda(saldo_min),
        saldo,
        saldo_min,
        saldo_min_data,
        regra,
        insights: atencao,
        faltam,
    }
}
