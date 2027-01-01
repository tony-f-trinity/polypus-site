//! Polypus · Calendário de compras e pagamentos — núcleo em Rust, compilado para WebAssembly.
//!
//! Junta duas coisas num calendário:
//! - os dias de pagamento que a pessoa cadastra (dia fixo, Nº dia útil ou último dia útil),
//!   com os feriados nacionais e a regra de antecipar ou adiar;
//! - as compras previstas dos produtos do Consumo de produtos (rust/cosmeticos): o dia de
//!   comprar a próxima embalagem de cada um, repetindo ciclo a ciclo.
//!
//! A tela (js/calendario.js) só desenha o que vem pronto daqui e guarda o JSON no navegador.

pub mod datas;
pub mod pagamento;

use cosmeticos::formato::{campo, ler_centavos, moeda};
use cosmeticos::{compras_previstas, ler_salvo, CompraPrevista};
use datas::{civil, curta, data_br, data_iso, dia_semana, dias_civil, dias_no_mes, falta, feriado, ler_data, MESES};
use pagamento::{Ajuste, Pagamento, Tipo, MAX_DIA_UTIL};
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

pub const MARCA: &str = "polypus-calendario";
pub const VERSAO_FORMATO: u32 = 1;
const MAX_PAGAMENTOS: usize = 20;

fn json<T: Serialize>(v: &T) -> String {
    serde_json::to_string(v).unwrap_or_else(|_| "null".into())
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Dados {
    #[serde(default)]
    pub formato: String,
    #[serde(default)]
    pub versao: u32,
    #[serde(default)]
    pub pagamentos: Vec<Pagamento>,
}

impl Dados {
    fn arrumar(mut self) -> Dados {
        self.formato = MARCA.into();
        self.versao = VERSAO_FORMATO;
        self.pagamentos.truncate(MAX_PAGAMENTOS);
        for (k, p) in self.pagamentos.iter_mut().enumerate() {
            p.id = k as u32 + 1;
            p.arrumar();
        }
        self
    }
}

pub fn exemplo_dados() -> Dados {
    Dados {
        formato: MARCA.into(),
        versao: VERSAO_FORMATO,
        pagamentos: vec![
            Pagamento { id: 1, nome: "Salário".into(), tipo: Tipo::Util, dia: 5, sabado: true, valor: 350_000, ..Default::default() },
            Pagamento { id: 2, nome: "Adiantamento".into(), tipo: Tipo::Fixo, dia: 20, ajuste: Ajuste::Antecipar, valor: 140_000, ..Default::default() },
        ],
    }
    .arrumar()
}

/// Lê o JSON salvo pelo Calendário (usado por outras ferramentas, como o Caminho das finanças).
pub fn ler(texto: &str) -> Option<Dados> {
    serde_json::from_str::<Dados>(texto)
        .ok()
        .filter(|d| d.formato.is_empty() || d.formato == MARCA)
        .map(Dados::arrumar)
}

fn hoje_de(texto: &str) -> i64 {
    ler_data(texto).unwrap_or_else(|| dias_civil(2026, 1, 1))
}

/// Lista do Consumo: o JSON salvo por ele, ou uma lista vazia quando não há nada salvo
/// (nada vem pré-preenchido). `consumo_exemplo` fica sempre falso; o campo continua na saída
/// para quem já o lê.
fn consumo(texto: &str, _hoje: i64) -> (cosmeticos::Dados, bool) {
    match ler_salvo(texto) {
        Some(d) if !texto.trim().is_empty() => (d, false),
        _ => (cosmeticos::Dados::default(), false),
    }
}

// ---------- O que a tela recebe ----------

#[derive(Serialize)]
struct PagamentoCampo {
    id: u32,
    nome: String,
    tipo: &'static str,
    dia: u32,
    ajuste: &'static str,
    sabado: bool,
    valor: String,
    descricao: String,
    proximo: String,
}

#[derive(Serialize, Clone)]
struct Evento {
    tipo: &'static str,
    data: String,
    data_txt: String,
    titulo: String,
    detalhe: String,
    valor: Option<String>,
    atrasada: bool,
    categoria: Option<&'static str>,
    id: u32,
}

#[derive(Serialize)]
struct CompraDia {
    nome: String,
    categoria: &'static str,
    atrasada: bool,
}

#[derive(Serialize)]
struct Dia {
    iso: String,
    dia: i64,
    fora: bool,
    hoje: bool,
    passado: bool,
    fds: bool,
    feriado: Option<&'static str>,
    nacional: bool,
    pagamentos: Vec<String>,
    compras: Vec<CompraDia>,
}

#[derive(Serialize)]
struct Totais {
    recebe: String,
    n_pagamentos: usize,
    compras: String,
    n_compras: usize,
    saldo: Option<String>,
    saldo_negativo: bool,
}

#[derive(Serialize)]
struct Mes {
    titulo: String,
    ano: i64,
    mes: i64,
    anterior: (i64, i64),
    proximo: (i64, i64),
    semanas: Vec<Vec<Dia>>,
    eventos: Vec<Evento>,
    totais: Totais,
    consumo_exemplo: bool,
}

#[derive(Serialize)]
struct CompraPeriodo {
    nome: String,
    data_txt: String,
    preco: String,
    atrasada: bool,
}

#[derive(Serialize)]
struct Periodo {
    titulo: String,
    datas: String,
    atual: bool,
    recebe: Option<String>,
    compras: Vec<CompraPeriodo>,
    total: String,
    sobra: Option<String>,
    sobra_negativa: bool,
}

#[derive(Serialize)]
struct Proximo {
    nome: String,
    data: String,
    falta: String,
    valor: Option<String>,
}

#[derive(Serialize)]
struct Resumo {
    proximo_pagamento: Option<Proximo>,
    proxima_compra: Option<Proximo>,
    atrasadas: usize,
    compras_30: usize,
    total_30: String,
    consumo_exemplo: bool,
}

fn evento_pagamento(p: &Pagamento, z: i64) -> Evento {
    Evento {
        tipo: "pagamento",
        data: data_iso(z),
        data_txt: curta(z),
        titulo: p.nome_ou_padrao(),
        detalhe: p.descricao(),
        valor: (p.valor > 0).then(|| moeda(p.valor)),
        atrasada: false,
        categoria: None,
        id: p.id,
    }
}

fn evento_compra(c: &CompraPrevista) -> Evento {
    let detalhe = if c.atrasada {
        format!("Atrasada: a embalagem deve ter acabado em {}", data_br(c.acaba))
    } else {
        format!("{} · a embalagem atual acaba por volta de {}", c.categoria_nome, data_br(c.acaba))
    };
    Evento {
        tipo: "compra",
        data: data_iso(c.comprar),
        data_txt: curta(c.comprar),
        titulo: format!("Comprar {}", c.nome),
        detalhe,
        valor: (c.preco > 0).then(|| moeda(c.preco)),
        atrasada: c.atrasada,
        categoria: Some(c.categoria),
        id: c.id,
    }
}

#[wasm_bindgen]
pub struct Calendario {
    dados: Dados,
}

#[wasm_bindgen]
impl Calendario {
    /// Sem nenhum dia de pagamento.
    #[wasm_bindgen(constructor)]
    pub fn new() -> Calendario {
        Calendario { dados: Dados { formato: MARCA.into(), versao: VERSAO_FORMATO, pagamentos: Vec::new() }.arrumar() }
    }

    /// Exemplo: salário no 5º dia útil e adiantamento no dia 20.
    pub fn exemplo() -> Calendario {
        Calendario { dados: exemplo_dados() }
    }

    /// Abre o que foi salvo no navegador.
    pub fn carregar(texto: &str) -> Result<Calendario, JsError> {
        let d: Dados = serde_json::from_str(texto).map_err(|e| JsError::new(&format!("Arquivo inválido: {e}")))?;
        Ok(Calendario { dados: d.arrumar() })
    }

    pub fn exportar(&self) -> String {
        json(&self.dados)
    }

    pub fn total_pagamentos(&self) -> usize {
        self.dados.pagamentos.len()
    }

    /// Os dias de pagamento, com os campos prontos para o formulário.
    pub fn pagamentos(&self, hoje: &str) -> String {
        let h = hoje_de(hoje);
        let lista: Vec<PagamentoCampo> = self
            .dados
            .pagamentos
            .iter()
            .map(|p| PagamentoCampo {
                id: p.id,
                nome: p.nome.clone(),
                tipo: p.tipo.chave(),
                dia: p.dia,
                ajuste: p.ajuste.chave(),
                sabado: p.sabado,
                valor: if p.valor > 0 { campo(p.valor) } else { String::new() },
                descricao: p.descricao(),
                proximo: p.datas(h, h + 400).first().map(|&z| format!("Próximo: {} ({})", curta(z), falta(z - h))).unwrap_or_default(),
            })
            .collect();
        json(&lista)
    }

    /// Acrescenta um dia de pagamento (dia 5, antecipando) e devolve o id; 0 se já há o máximo.
    pub fn adicionar(&mut self) -> u32 {
        if self.dados.pagamentos.len() >= MAX_PAGAMENTOS {
            return 0;
        }
        let id = self.dados.pagamentos.iter().map(|p| p.id).max().unwrap_or(0) + 1;
        self.dados.pagamentos.push(Pagamento { id, ..Default::default() });
        id
    }

    pub fn remover(&mut self, id: u32) {
        self.dados.pagamentos.retain(|p| p.id != id);
    }

    pub fn definir_nome(&mut self, id: u32, nome: &str) {
        self.com(id, |p| p.nome = nome.chars().take(60).collect());
    }

    pub fn definir_tipo(&mut self, id: u32, chave: &str) {
        if let Some(t) = Tipo::ler(chave) {
            self.com(id, |p| {
                p.tipo = t;
                p.arrumar();
            });
        }
    }

    /// Dia do mês (1 a 31) ou número do dia útil (1 a 22). Texto inválido não muda nada.
    pub fn definir_dia(&mut self, id: u32, texto: &str) {
        if let Ok(n) = texto.trim().parse::<u32>() {
            self.com(id, |p| {
                p.dia = n;
                p.arrumar();
            });
        }
    }

    pub fn definir_ajuste(&mut self, id: u32, chave: &str) {
        if let Some(a) = Ajuste::ler(chave) {
            self.com(id, |p| p.ajuste = a);
        }
    }

    pub fn definir_sabado(&mut self, id: u32, sabado: bool) {
        self.com(id, |p| p.sabado = sabado);
    }

    pub fn definir_valor(&mut self, id: u32, texto: &str) {
        let v = ler_centavos(texto);
        self.com(id, |p| {
            p.valor = v;
            p.arrumar();
        });
    }

    pub fn limite_dia_util(&self) -> u32 {
        MAX_DIA_UTIL
    }

    /// O mês inteiro em semanas (domingo a sábado), com pagamentos, compras e feriados de cada dia,
    /// a lista de eventos do mês e os totais. `consumo` é o JSON salvo pelo Consumo de produtos
    /// (vazio = usa o exemplo dele).
    pub fn mes(&self, ano: i32, mes: u32, hoje: &str, consumo_json: &str) -> String {
        json(&self.montar_mes(ano as i64, mes.clamp(1, 12) as i64, hoje_de(hoje), consumo_json))
    }

    /// Os próximos `quantos` períodos entre um pagamento e o seguinte, com as compras de cada um.
    pub fn periodos(&self, hoje: &str, consumo_json: &str, quantos: u32) -> String {
        json(&self.montar_periodos(hoje_de(hoje), consumo_json, quantos.clamp(1, 24) as usize))
    }

    /// Resumo curto para o Painel Polypus.
    pub fn resumo(&self, hoje: &str, consumo_json: &str) -> String {
        json(&self.montar_resumo(hoje_de(hoje), consumo_json))
    }

    /// Arquivo .ics (iCalendar) com os pagamentos e as compras dos próximos `meses` meses, para
    /// importar no Google Agenda, no calendário do celular ou no Outlook.
    pub fn ics(&self, hoje: &str, consumo_json: &str, meses: u32) -> String {
        self.montar_ics(hoje_de(hoje), consumo_json, meses.clamp(1, 24))
    }
}

impl Default for Calendario {
    fn default() -> Self {
        Self::new()
    }
}

impl Calendario {
    fn com(&mut self, id: u32, f: impl FnOnce(&mut Pagamento)) {
        if let Some(p) = self.dados.pagamentos.iter_mut().find(|p| p.id == id) {
            f(p);
        }
    }

    /// Pagamentos do intervalo, em ordem: (dia, pagamento).
    fn pagamentos_entre(&self, de: i64, ate: i64) -> Vec<(i64, &Pagamento)> {
        let mut v: Vec<(i64, &Pagamento)> = self.dados.pagamentos.iter().flat_map(|p| p.datas(de, ate).into_iter().map(move |z| (z, p))).collect();
        v.sort_by_key(|(z, p)| (*z, p.id));
        v
    }

    fn montar_mes(&self, ano: i64, mes: i64, hoje: i64, consumo_json: &str) -> Mes {
        let primeiro = dias_civil(ano, mes, 1);
        let ultimo = primeiro + dias_no_mes(ano, mes) - 1;
        let inicio = primeiro - dia_semana(primeiro) as i64;
        let fim = ultimo + (6 - dia_semana(ultimo) as i64);
        let (cons, consumo_exemplo) = consumo(consumo_json, hoje);
        let compras = compras_previstas(&cons, hoje, inicio, fim);
        let pags = self.pagamentos_entre(inicio, fim);

        let mut dias: Vec<Dia> = (inicio..=fim)
            .map(|z| {
                let f = feriado(z);
                Dia {
                    iso: data_iso(z),
                    dia: civil(z).2,
                    fora: z < primeiro || z > ultimo,
                    hoje: z == hoje,
                    passado: z < hoje,
                    fds: matches!(dia_semana(z), 0 | 6),
                    feriado: f.map(|x| x.0),
                    nacional: f.map(|x| x.1).unwrap_or(false),
                    pagamentos: pags.iter().filter(|(d, _)| *d == z).map(|(_, p)| p.nome_ou_padrao()).collect(),
                    compras: compras.iter().filter(|c| c.comprar == z).map(|c| CompraDia { nome: c.nome.clone(), categoria: c.categoria, atrasada: c.atrasada }).collect(),
                }
            })
            .collect();
        let mut semanas = Vec::new();
        while !dias.is_empty() {
            let resto = dias.split_off(7.min(dias.len()));
            semanas.push(dias);
            dias = resto;
        }

        let no_mes = |z: i64| (primeiro..=ultimo).contains(&z);
        let mut eventos: Vec<(i64, u8, Evento)> = pags.iter().filter(|(z, _)| no_mes(*z)).map(|(z, p)| (*z, 0, evento_pagamento(p, *z))).collect();
        eventos.extend(compras.iter().filter(|c| no_mes(c.comprar)).map(|c| (c.comprar, 1, evento_compra(c))));
        eventos.sort_by(|a, b| (a.0, a.1).cmp(&(b.0, b.1)));

        let recebe: i64 = pags.iter().filter(|(z, _)| no_mes(*z)).map(|(_, p)| p.valor).sum();
        let n_pagamentos = pags.iter().filter(|(z, _)| no_mes(*z)).count();
        let doms: Vec<&CompraPrevista> = compras.iter().filter(|c| no_mes(c.comprar)).collect();
        let gasto: i64 = doms.iter().map(|c| c.preco).sum();
        let saldo = (recebe > 0).then(|| recebe - gasto);

        Mes {
            titulo: format!("{} de {}", MESES[(mes - 1) as usize], ano),
            ano,
            mes,
            anterior: if mes == 1 { (ano - 1, 12) } else { (ano, mes - 1) },
            proximo: if mes == 12 { (ano + 1, 1) } else { (ano, mes + 1) },
            semanas,
            eventos: eventos.into_iter().map(|e| e.2).collect(),
            totais: Totais {
                recebe: moeda(recebe),
                n_pagamentos,
                compras: moeda(gasto),
                n_compras: doms.len(),
                saldo: saldo.map(moeda),
                saldo_negativo: saldo.map(|s| s < 0).unwrap_or(false),
            },
            consumo_exemplo,
        }
    }

    fn montar_periodos(&self, hoje: i64, consumo_json: &str, quantos: usize) -> Vec<Periodo> {
        if self.dados.pagamentos.is_empty() {
            return Vec::new();
        }
        let (cons, _) = consumo(consumo_json, hoje);
        // dias de pagamento distintos, do último antes de hoje em diante
        let todos = self.pagamentos_entre(hoje - 70, hoje + 31 * (quantos as i64 + 2));
        let mut dias: Vec<i64> = todos.iter().map(|(z, _)| *z).collect();
        dias.dedup();
        let k0 = dias.iter().rposition(|&z| z <= hoje);
        let mut inicios: Vec<Option<i64>> = Vec::new();
        match k0 {
            Some(k) => inicios.extend(dias[k..].iter().map(|&z| Some(z))),
            // nenhum pagamento recente: o primeiro período vai de hoje até o próximo pagamento
            None => {
                inicios.push(None);
                inicios.extend(dias.iter().map(|&z| Some(z)));
            }
        }
        let mut out = Vec::new();
        for w in inicios.windows(2).take(quantos) {
            let de = w[0].unwrap_or(hoje);
            let ate = w[1].unwrap_or(de) - 1;
            let atual = de <= hoje && hoje <= ate;
            // no período atual entram as compras atrasadas (que aparecem hoje)
            let compras = compras_previstas(&cons, hoje, de.max(hoje.min(de)), ate);
            let compras: Vec<&CompraPrevista> = compras.iter().filter(|c| c.comprar >= de || (atual && c.atrasada)).collect();
            let recebidos: Vec<&&Pagamento> = todos.iter().filter(|(z, _)| Some(*z) == w[0]).map(|(_, p)| p).collect();
            let recebe: i64 = recebidos.iter().map(|p| p.valor).sum();
            let total: i64 = compras.iter().map(|c| c.preco).sum();
            let titulo = match w[0] {
                Some(z) => format!("{} · {}", recebidos.iter().map(|p| p.nome_ou_padrao()).collect::<Vec<_>>().join(" + "), curta(z)),
                None => "Até o próximo pagamento".into(),
            };
            out.push(Periodo {
                titulo,
                datas: format!("{} a {}", data_br(de), data_br(ate)),
                atual,
                recebe: (recebe > 0).then(|| moeda(recebe)),
                compras: compras.iter().map(|c| CompraPeriodo { nome: c.nome.clone(), data_txt: curta(c.comprar), preco: if c.preco > 0 { moeda(c.preco) } else { "sem preço".into() }, atrasada: c.atrasada }).collect(),
                total: moeda(total),
                sobra: (recebe > 0).then(|| moeda(recebe - total)),
                sobra_negativa: recebe > 0 && recebe < total,
            });
        }
        out
    }

    fn montar_resumo(&self, hoje: i64, consumo_json: &str) -> Resumo {
        let (cons, consumo_exemplo) = consumo(consumo_json, hoje);
        let compras = compras_previstas(&cons, hoje, hoje, hoje + 30);
        let proxima = compras.iter().find(|c| !c.atrasada);
        let pag = self.pagamentos_entre(hoje, hoje + 400).into_iter().next();
        Resumo {
            proximo_pagamento: pag.map(|(z, p)| Proximo { nome: p.nome_ou_padrao(), data: curta(z), falta: falta(z - hoje), valor: (p.valor > 0).then(|| moeda(p.valor)) }),
            proxima_compra: proxima.map(|c| Proximo { nome: c.nome.clone(), data: curta(c.comprar), falta: falta(c.comprar - hoje), valor: (c.preco > 0).then(|| moeda(c.preco)) }),
            atrasadas: compras.iter().filter(|c| c.atrasada).count(),
            compras_30: compras.len(),
            total_30: moeda(compras.iter().map(|c| c.preco).sum()),
            consumo_exemplo,
        }
    }

    fn montar_ics(&self, hoje: i64, consumo_json: &str, meses: u32) -> String {
        let ate = hoje + 31 * meses as i64;
        let (cons, _) = consumo(consumo_json, hoje);
        let dia = |z: i64| data_iso(z).replace('-', "");
        let mut s = String::from("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Polypus//Calendario//PT-BR\r\nCALSCALE:GREGORIAN\r\nX-WR-CALNAME:Polypus · compras e pagamentos\r\n");
        let mut evento = |uid: String, z: i64, titulo: String, descricao: String| {
            s.push_str(&format!(
                "BEGIN:VEVENT\r\nUID:{uid}@polypus\r\nDTSTAMP:{}T000000Z\r\nDTSTART;VALUE=DATE:{}\r\nDTEND;VALUE=DATE:{}\r\nSUMMARY:{}\r\nDESCRIPTION:{}\r\nTRANSP:TRANSPARENT\r\nEND:VEVENT\r\n",
                dia(hoje),
                dia(z),
                dia(z + 1),
                ics_texto(&titulo),
                ics_texto(&descricao)
            ));
        };
        for (z, p) in self.pagamentos_entre(hoje, ate) {
            let titulo = match p.valor {
                0 => format!("Pagamento: {}", p.nome_ou_padrao()),
                v => format!("Pagamento: {} ({})", p.nome_ou_padrao(), moeda(v).replace('\u{202f}', " ")),
            };
            evento(format!("pag-{}-{}", p.id, dia(z)), z, titulo, p.descricao());
        }
        for c in compras_previstas(&cons, hoje, hoje, ate) {
            let titulo = match c.preco {
                0 => format!("Comprar {}", c.nome),
                v => format!("Comprar {} ({})", c.nome, moeda(v).replace('\u{202f}', " ")),
            };
            evento(format!("compra-{}-{}", c.id, dia(c.comprar)), c.comprar, titulo, format!("{} · a embalagem acaba por volta de {}", c.categoria_nome, data_br(c.acaba)));
        }
        s.push_str("END:VCALENDAR\r\n");
        s
    }
}

/// Escapa texto para o iCalendar (barra, vírgula, ponto e vírgula e quebra de linha).
fn ics_texto(t: &str) -> String {
    t.replace('\\', "\\\\").replace(',', "\\,").replace(';', "\\;").replace('\n', "\\n")
}

#[cfg(test)]
mod testes {
    use super::*;
    use serde_json::Value;

    const HOJE: &str = "2026-12-31";

    fn v(s: String) -> Value {
        serde_json::from_str(&s).unwrap()
    }

    #[test]
    fn mes_tem_semanas_completas_e_eventos() {
        let c = Calendario::exemplo();
        let m = v(c.mes(2027, 1, HOJE, ""));
        assert_eq!(m["titulo"], "Janeiro de 2027");
        let semanas = m["semanas"].as_array().unwrap();
        assert!(semanas.iter().all(|s| s.as_array().unwrap().len() == 7));
        // 1º/01/2027 é sexta: a 1ª semana começa no domingo 27/12/2026
        assert_eq!(semanas[0][0]["iso"], "2026-12-27");
        assert_eq!(semanas[0][5]["feriado"], "Confraternização Universal");
        // salário no 5º dia útil (contando sábado) = 07/01; adiantamento 20/01 (quarta)
        let pags: Vec<&str> = m["eventos"].as_array().unwrap().iter().filter(|e| e["tipo"] == "pagamento").map(|e| e["data"].as_str().unwrap()).collect();
        assert_eq!(pags, vec!["2027-01-07", "2027-01-20"]);
        assert_eq!(m["totais"]["recebe"], "R$\u{202f}4.900,00");
        // sem nada salvo no Consumo, nenhuma compra (nada vem pré-preenchido)
        assert_eq!(m["consumo_exemplo"], false);
        assert_eq!(m["totais"]["n_compras"].as_u64().unwrap(), 0);
        assert_eq!(m["anterior"], serde_json::json!([2026, 12]));
    }

    #[test]
    fn editar_pagamentos() {
        let mut c = Calendario::new();
        assert_eq!(c.total_pagamentos(), 0);
        let id = c.adicionar();
        c.definir_nome(id, "Freela");
        c.definir_tipo(id, "util");
        c.definir_dia(id, "40");
        c.definir_valor(id, "1.250,50");
        c.definir_sabado(id, false);
        let l = v(c.pagamentos(HOJE));
        assert_eq!(l[0]["dia"], MAX_DIA_UTIL);
        assert_eq!(l[0]["valor"], "1.250,50");
        assert_eq!(l[0]["descricao"], "22º dia útil do mês · de segunda a sexta");
        assert!(l[0]["proximo"].as_str().unwrap().starts_with("Próximo: "));
        c.definir_tipo(id, "xyz"); // ignora
        c.definir_dia(id, "abc"); // ignora
        assert_eq!(v(c.pagamentos(HOJE))[0]["tipo"], "util");
        let salvo = c.exportar();
        assert_eq!(Calendario::carregar(&salvo).ok().unwrap().exportar(), salvo);
        c.remover(id);
        assert_eq!(c.total_pagamentos(), 0);
        for _ in 0..30 {
            c.adicionar();
        }
        assert_eq!(c.total_pagamentos(), MAX_PAGAMENTOS);
    }

    #[test]
    fn periodos_entre_pagamentos() {
        let c = Calendario::exemplo();
        let p = v(c.periodos(HOJE, "", 3));
        let p = p.as_array().unwrap();
        assert_eq!(p.len(), 3);
        // hoje (31/12) está no período que começou no adiantamento de 18/12 (20/12 é domingo)
        assert_eq!(p[0]["atual"], true);
        assert_eq!(p[0]["datas"], "18/12/2026 a 06/01/2027");
        assert_eq!(p[1]["titulo"], "Salário · 07/01 · qui");
        assert_eq!(p[1]["recebe"], "R$\u{202f}3.500,00");
        // sem pagamentos não há períodos
        assert_eq!(Calendario::new().periodos(HOJE, "", 3), "[]");
    }

    #[test]
    fn resumo_e_ics() {
        let c = Calendario::exemplo();
        // sem nada salvo no Consumo: nenhuma compra
        assert!(v(c.resumo(HOJE, ""))["proxima_compra"].is_null());
        let consumo = serde_json::to_string(&cosmeticos::exemplo_dados(hoje_de(HOJE))).unwrap();
        let r = v(c.resumo(HOJE, &consumo));
        assert_eq!(r["proximo_pagamento"]["nome"], "Salário");
        assert_eq!(r["proximo_pagamento"]["falta"], "em 7 dias");
        assert!(r["proxima_compra"].is_object());
        let ics = c.ics(HOJE, &consumo, 2);
        assert!(ics.starts_with("BEGIN:VCALENDAR\r\n") && ics.ends_with("END:VCALENDAR\r\n"));
        assert!(ics.contains("DTSTART;VALUE=DATE:20270107\r\n"));
        assert!(ics.contains("SUMMARY:Pagamento: Salário (R$ 3.500\\,00)"));
        assert!(ics.contains("SUMMARY:Comprar "));
        // consumo vazio salvo pela pessoa: sem compras
        let vazio = r#"{"formato":"polypus-cosmeticos","versao":1,"antecedencia":7,"produtos":[]}"#;
        let r = v(c.resumo(HOJE, vazio));
        assert_eq!(r["consumo_exemplo"], false);
        assert!(r["proxima_compra"].is_null());
        assert_eq!(ics_texto("a,b;c"), "a\\,b\\;c");
    }
}
