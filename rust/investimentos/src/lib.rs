//! Polypus · Divisor de investimentos — núcleo em Rust, compilado para WebAssembly.
//!
//! Pega o salário, separa uma porcentagem dele para investir e divide esse aporte entre
//! classes de investimento, cada uma com um peso (a fatia que você quer dela na carteira).
//!
//! Dois modos:
//! - **Pelos pesos**: o aporte é dividido na proporção dos pesos.
//! - **Rebalancear**: usa quanto você já tem em cada classe e manda o aporte para as que
//!   estão abaixo da meta, na proporção do que falta a cada uma, para a carteira chegar
//!   o mais perto possível dos pesos depois do aporte.
//!
//! Os valores são centavos inteiros e a divisão fecha no centavo (maiores restos).
//! O JavaScript só desenha a tela e guarda o JSON no localStorage.

pub mod formato;

use formato::{campo, fracao, ler_centavos, moeda, pct, pct_campo, LIMITE};
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

pub const FORMATO: &str = "polypus-investimentos";
pub const VERSAO_FORMATO: u32 = 1;
/// Uma cor fixa por classe, na ordem; mais que isso deixa a barra ilegível.
pub const MAX_CLASSES: usize = 8;
/// 100% em centésimos de ponto.
pub const CEM: i64 = 10_000;

fn json<T: Serialize>(v: &T) -> String {
    serde_json::to_string(v).unwrap_or_else(|_| "null".into())
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Modo {
    #[default]
    Pesos,
    Rebalancear,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Classe {
    #[serde(default)]
    pub id: u32,
    #[serde(default)]
    pub nome: String,
    /// Fatia desejada, em centésimos de ponto (2500 = 25%).
    #[serde(default)]
    pub peso: i64,
    /// Quanto já tem investido nela, em centavos.
    #[serde(default)]
    pub saldo: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Dados {
    #[serde(default)]
    pub formato: String,
    #[serde(default)]
    pub versao: u32,
    /// Salário líquido, em centavos.
    #[serde(default)]
    pub salario: i64,
    /// Parte do salário para investir, em centésimos de ponto (2000 = 20%).
    #[serde(default)]
    pub pct: i64,
    #[serde(default)]
    pub modo: Modo,
    #[serde(default)]
    pub classes: Vec<Classe>,
    /// A pessoa já decidiu a divisão (mexeu em algo ou confirmou). O exemplo e a carteira nova
    /// começam sem confirmar; dados antigos, salvos antes deste campo, contam como confirmados.
    #[serde(default = "sim")]
    pub confirmado: bool,
}

fn sim() -> bool {
    true
}

impl Dados {
    fn arrumar(mut self) -> Dados {
        self.formato = FORMATO.into();
        self.versao = VERSAO_FORMATO;
        self.salario = self.salario.clamp(0, LIMITE);
        self.pct = self.pct.clamp(0, CEM);
        self.classes.truncate(MAX_CLASSES);
        for (k, c) in self.classes.iter_mut().enumerate() {
            c.id = k as u32 + 1;
            c.nome = c.nome.chars().take(60).collect();
            c.peso = c.peso.clamp(0, CEM);
            c.saldo = c.saldo.clamp(0, LIMITE);
        }
        self
    }

    fn classe(&mut self, id: u32) -> Option<&mut Classe> {
        self.classes.iter_mut().find(|c| c.id == id)
    }

    /// O valor do salário que vai para investimentos.
    pub fn aporte(&self) -> i64 {
        ((self.salario as i128 * self.pct as i128 + CEM as i128 / 2) / CEM as i128) as i64
    }

    pub fn soma_pesos(&self) -> i64 {
        self.classes.iter().map(|c| c.peso).sum()
    }

    pub fn soma_saldos(&self) -> i64 {
        self.classes.iter().map(|c| c.saldo).sum()
    }

    /// Quanto do aporte vai para cada classe, na ordem da lista.
    pub fn divisao(&self) -> Vec<i64> {
        self.divisao_de(self.aporte())
    }

    /// Soma um aporte qualquer à carteira, dividido como o modo atual manda. Devolve se mudou algo.
    pub fn registrar_valor(&mut self, aporte: i64) -> bool {
        let valores = self.divisao_de(aporte);
        if valores.iter().all(|&v| v == 0) {
            return false;
        }
        for (c, v) in self.classes.iter_mut().zip(valores) {
            c.saldo = (c.saldo + v).min(LIMITE);
        }
        true
    }

    /// Divide um aporte qualquer (ex.: o aporte reduzido de um período apertado) do mesmo jeito.
    pub fn divisao_de(&self, aporte: i64) -> Vec<i64> {
        let aporte = aporte.max(0);
        let pesos: Vec<i64> = self.classes.iter().map(|c| c.peso).collect();
        match self.modo {
            Modo::Pesos => dividir(aporte, &pesos),
            Modo::Rebalancear => {
                let soma = self.soma_pesos();
                if soma == 0 {
                    return vec![0; pesos.len()];
                }
                let total = (self.soma_saldos() + aporte) as i128;
                let faltas: Vec<i64> = self
                    .classes
                    .iter()
                    .map(|c| {
                        let alvo = total * c.peso as i128 / soma as i128;
                        (alvo - c.saldo as i128).max(0) as i64
                    })
                    .collect();
                if faltas.iter().all(|&f| f == 0) {
                    dividir(aporte, &pesos)
                } else {
                    dividir(aporte, &faltas)
                }
            }
        }
    }
}

/// Divide `total` centavos na proporção de `pesos`, fechando exatamente no total
/// (os centavos que sobram do arredondamento vão para os maiores restos).
pub fn dividir(total: i64, pesos: &[i64]) -> Vec<i64> {
    let soma: i128 = pesos.iter().map(|&p| p.max(0) as i128).sum();
    if soma == 0 || total <= 0 {
        return vec![0; pesos.len()];
    }
    let mut partes = Vec::with_capacity(pesos.len());
    let mut restos = Vec::with_capacity(pesos.len());
    for (k, &p) in pesos.iter().enumerate() {
        let bruto = total as i128 * p.max(0) as i128;
        partes.push((bruto / soma) as i64);
        restos.push((bruto % soma, k));
    }
    let faltam = total - partes.iter().sum::<i64>();
    // maior resto primeiro; empate fica com quem vem antes na lista
    restos.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
    for &(_, k) in restos.iter().take(faltam.max(0) as usize) {
        partes[k] += 1;
    }
    partes
}

/* ---------- Modelos de partida ---------- */

const NOMES: [&str; 7] = [
    "Reserva de emergência",
    "Renda fixa pós-fixada",
    "Tesouro IPCA+",
    "Ações Brasil",
    "Fundos imobiliários",
    "Exterior",
    "Cripto",
];

/// Pesos em pontos percentuais inteiros, na ordem de `NOMES` (0 = fica de fora).
fn modelo_pesos(nome: &str) -> Option<[i64; 7]> {
    match nome {
        "conservador" => Some([30, 40, 20, 5, 5, 0, 0]),
        "moderado" => Some([15, 30, 20, 15, 10, 10, 0]),
        "arrojado" => Some([10, 15, 15, 25, 10, 20, 5]),
        _ => None,
    }
}

fn modelo(nome: &str) -> Vec<Classe> {
    let pesos = modelo_pesos(nome).unwrap_or([0; 7]);
    NOMES
        .iter()
        .zip(pesos)
        .filter(|(_, p)| *p > 0)
        .enumerate()
        .map(|(k, (n, p))| Classe { id: k as u32 + 1, nome: (*n).into(), peso: p * 100, saldo: 0 })
        .collect()
}

pub fn exemplo_dados() -> Dados {
    let mut classes = modelo("moderado");
    // um começo de carteira, para o rebalanceamento ter o que mostrar
    let saldos = [600_000, 900_000, 250_000, 300_000, 150_000, 0];
    for (c, s) in classes.iter_mut().zip(saldos) {
        c.saldo = s;
    }
    Dados { formato: FORMATO.into(), versao: VERSAO_FORMATO, salario: 500_000, pct: 2000, modo: Modo::Pesos, classes, confirmado: false }.arrumar()
}

/* ---------- O que a tela recebe ---------- */

#[derive(Serialize)]
struct ClasseCampo {
    id: u32,
    nome: String,
    peso: String,
    saldo: String,
    cor: usize,
}

#[derive(Serialize, Debug)]
pub struct Linha {
    pub id: u32,
    pub nome: String,
    pub cor: usize,
    pub valor: i64,
    pub valor_texto: String,
    /// Fatia do aporte (0..1), para a barra.
    pub fatia: f64,
    pub fatia_texto: String,
    pub meta_texto: String,
    pub saldo_texto: String,
    /// Fatia da carteira hoje e depois do aporte (0..1).
    pub agora: f64,
    pub depois: f64,
    pub agora_texto: String,
    pub depois_texto: String,
    /// Diferença para a meta depois do aporte, em pontos percentuais, já com sinal.
    pub desvio_texto: String,
    pub ano_texto: String,
}

#[derive(Serialize, Debug)]
pub struct Resultado {
    pub modo: Modo,
    pub aporte: i64,
    pub aporte_texto: String,
    pub pct_texto: String,
    pub resto_texto: String,
    pub ano_texto: String,
    pub soma_pesos_texto: String,
    pub pesos_ok: bool,
    pub aviso: Option<String>,
    pub falta: Option<String>,
    pub carteira_agora: String,
    pub carteira_depois: String,
    pub linhas: Vec<Linha>,
}

fn sinal_pp(f: f64) -> String {
    let v = (f * 1000.0).round() as i64; // décimos de ponto
    if v == 0 {
        return "na meta".into();
    }
    let s = if v > 0 { "+" } else { "−" };
    let a = v.abs();
    let num = if a % 10 == 0 { format!("{}", a / 10) } else { format!("{},{}", a / 10, a % 10) };
    format!("{s}{num} p.p.")
}

pub fn resultado(d: &Dados) -> Resultado {
    let aporte = d.aporte();
    let soma = d.soma_pesos();
    let saldos = d.soma_saldos();
    let depois_total = saldos + aporte;
    let valores = d.divisao();
    let aviso = if d.classes.is_empty() {
        None
    } else if soma == 0 {
        Some("Todas as classes estão com peso 0. Dê um peso a pelo menos uma.".into())
    } else if soma != CEM {
        Some(format!(
            "Os pesos somam {}, não 100%. A divisão usa a proporção entre eles; use “Ajustar para 100%” para corrigir.",
            pct(soma)
        ))
    } else {
        None
    };
    let falta = if d.salario == 0 {
        Some("Informe o salário para ver a divisão.".to_string())
    } else if d.pct == 0 {
        Some("Escolha a porcentagem do salário que vai para investimentos.".to_string())
    } else if d.classes.is_empty() {
        Some("Adicione uma classe de investimento, ou comece por um dos modelos.".to_string())
    } else {
        None
    };
    let linhas = d
        .classes
        .iter()
        .zip(&valores)
        .enumerate()
        .map(|(k, (c, &v))| {
            let meta = if soma > 0 { c.peso as f64 / soma as f64 } else { 0.0 };
            let agora = if saldos > 0 { c.saldo as f64 / saldos as f64 } else { 0.0 };
            let depois = if depois_total > 0 { (c.saldo + v) as f64 / depois_total as f64 } else { 0.0 };
            let fatia = if aporte > 0 { v as f64 / aporte as f64 } else { 0.0 };
            Linha {
                id: c.id,
                nome: if c.nome.trim().is_empty() { format!("Classe {}", k + 1) } else { c.nome.clone() },
                cor: k,
                valor: v,
                valor_texto: moeda(v),
                fatia,
                fatia_texto: fracao(fatia),
                meta_texto: fracao(meta),
                saldo_texto: moeda(c.saldo),
                agora,
                depois,
                agora_texto: fracao(agora),
                depois_texto: fracao(depois),
                desvio_texto: sinal_pp(depois - meta),
                ano_texto: moeda(v.saturating_mul(12)),
            }
        })
        .collect();
    Resultado {
        modo: d.modo,
        aporte,
        aporte_texto: moeda(aporte),
        pct_texto: pct(d.pct),
        resto_texto: moeda(d.salario - aporte),
        ano_texto: moeda(aporte.saturating_mul(12)),
        soma_pesos_texto: pct(soma),
        pesos_ok: soma == CEM,
        aviso,
        falta,
        carteira_agora: moeda(saldos),
        carteira_depois: moeda(depois_total),
        linhas,
    }
}

/// Lê o JSON salvo (ou exportado) e arruma os valores.
pub fn ler(texto: &str) -> Result<Dados, String> {
    let d: Dados = serde_json::from_str(texto).map_err(|e| format!("Arquivo inválido: {e}"))?;
    if !d.formato.is_empty() && d.formato != FORMATO {
        return Err("Este arquivo não é do Divisor de investimentos.".into());
    }
    Ok(d.arrumar())
}

/* ---------- Interface para o JavaScript ---------- */

#[wasm_bindgen]
pub struct Carteira {
    dados: Dados,
}

impl Default for Carteira {
    fn default() -> Self {
        Self::new()
    }
}

#[wasm_bindgen]
impl Carteira {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Carteira {
        Carteira { dados: Dados { classes: modelo("moderado"), ..Dados::default() }.arrumar() }
    }

    pub fn exemplo() -> Carteira {
        Carteira { dados: exemplo_dados() }
    }

    pub fn carregar(texto: &str) -> Result<Carteira, JsError> {
        ler(texto).map(|dados| Carteira { dados }).map_err(|e| JsError::new(&e))
    }

    pub fn exportar(&self) -> String {
        json(&self.dados)
    }

    pub fn limite_classes() -> usize {
        MAX_CLASSES
    }

    pub fn total_classes(&self) -> usize {
        self.dados.classes.len()
    }

    /* Campos gerais */
    pub fn salario_campo(&self) -> String {
        if self.dados.salario == 0 { String::new() } else { campo(self.dados.salario) }
    }
    pub fn definir_salario(&mut self, t: &str) {
        self.dados.salario = ler_centavos(t);
    }
    /// Em centavos (f64 para o JavaScript receber um número comum, não BigInt).
    pub fn salario_centavos(&self) -> f64 {
        self.dados.salario as f64
    }
    /// Usado pelo botão "usar a renda do Calendário".
    pub fn definir_salario_centavos(&mut self, c: f64) {
        self.dados.salario = if c.is_finite() { (c.round() as i64).clamp(0, LIMITE) } else { 0 };
    }
    pub fn pct_campo(&self) -> String {
        pct_campo(self.dados.pct)
    }
    /// Para o controle deslizante (0..100, inteiro).
    pub fn pct_inteiro(&self) -> u32 {
        ((self.dados.pct + 50) / 100) as u32
    }
    pub fn definir_pct(&mut self, t: &str) {
        self.dados.pct = ler_centavos(t).min(CEM);
    }
    pub fn definir_pct_inteiro(&mut self, p: u32) {
        self.dados.pct = (p as i64 * 100).clamp(0, CEM);
    }
    pub fn modo(&self) -> String {
        match self.dados.modo {
            Modo::Pesos => "pesos".into(),
            Modo::Rebalancear => "rebalancear".into(),
        }
    }
    pub fn definir_modo(&mut self, m: &str) {
        self.dados.modo = if m == "rebalancear" { Modo::Rebalancear } else { Modo::Pesos };
    }

    /* Classes */
    pub fn classes(&self) -> String {
        let v: Vec<ClasseCampo> = self
            .dados
            .classes
            .iter()
            .enumerate()
            .map(|(k, c)| ClasseCampo {
                id: c.id,
                nome: c.nome.clone(),
                peso: pct_campo(c.peso),
                saldo: if c.saldo == 0 { String::new() } else { campo(c.saldo) },
                cor: k,
            })
            .collect();
        json(&v)
    }

    /// Nova classe no fim da lista; devolve o id (0 se já está no limite).
    pub fn adicionar(&mut self) -> u32 {
        if self.dados.classes.len() >= MAX_CLASSES {
            return 0;
        }
        let id = self.dados.classes.iter().map(|c| c.id).max().unwrap_or(0) + 1;
        let falta = (CEM - self.dados.soma_pesos()).max(0);
        self.dados.classes.push(Classe { id, nome: String::new(), peso: falta, saldo: 0 });
        id
    }

    pub fn remover(&mut self, id: u32) {
        self.dados.classes.retain(|c| c.id != id);
        self.dados = std::mem::take(&mut self.dados).arrumar();
    }

    /// Sobe (-1) ou desce (+1) uma classe na lista; a cor acompanha a posição.
    pub fn mover(&mut self, id: u32, delta: i32) {
        let cs = &mut self.dados.classes;
        if let Some(k) = cs.iter().position(|c| c.id == id) {
            let alvo = k as i64 + delta as i64;
            if alvo >= 0 && (alvo as usize) < cs.len() {
                cs.swap(k, alvo as usize);
            }
        }
    }

    pub fn definir_nome(&mut self, id: u32, t: &str) {
        if let Some(c) = self.dados.classe(id) {
            c.nome = t.chars().take(60).collect();
        }
    }
    pub fn definir_peso(&mut self, id: u32, t: &str) {
        if let Some(c) = self.dados.classe(id) {
            c.peso = ler_centavos(t).min(CEM);
        }
    }
    pub fn peso_campo(&mut self, id: u32) -> String {
        self.dados.classe(id).map(|c| pct_campo(c.peso)).unwrap_or_default()
    }
    pub fn definir_saldo(&mut self, id: u32, t: &str) {
        if let Some(c) = self.dados.classe(id) {
            c.saldo = ler_centavos(t);
        }
    }
    pub fn saldo_campo(&mut self, id: u32) -> String {
        self.dados.classe(id).map(|c| if c.saldo == 0 { String::new() } else { campo(c.saldo) }).unwrap_or_default()
    }

    /// Reescala os pesos para somarem exatamente 100% (mantém a proporção entre eles).
    pub fn ajustar_pesos(&mut self) {
        let pesos: Vec<i64> = self.dados.classes.iter().map(|c| c.peso).collect();
        let soma: i64 = pesos.iter().sum();
        let novos = if soma == 0 { dividir(CEM, &vec![1; pesos.len()]) } else { dividir(CEM, &pesos) };
        for (c, p) in self.dados.classes.iter_mut().zip(novos) {
            c.peso = p;
        }
    }

    /// Troca as classes por um modelo ("conservador", "moderado", "arrojado").
    /// Quem já tinha saldo numa classe de mesmo nome continua com ele.
    pub fn aplicar_modelo(&mut self, nome: &str) -> bool {
        if modelo_pesos(nome).is_none() {
            return false;
        }
        let antigas = std::mem::take(&mut self.dados.classes);
        let mut novas = modelo(nome);
        for n in novas.iter_mut() {
            if let Some(a) = antigas.iter().find(|a| a.nome.trim().eq_ignore_ascii_case(&n.nome)) {
                n.saldo = a.saldo;
            }
        }
        self.dados.classes = novas;
        self.dados = std::mem::take(&mut self.dados).arrumar();
        true
    }

    pub fn restaurar_exemplo(&mut self) {
        self.dados = exemplo_dados();
    }

    /// A pessoa já decidiu a divisão? (o Caminho só conta a etapa "Investir" depois disso)
    pub fn confirmado(&self) -> bool {
        self.dados.confirmado
    }

    pub fn confirmar(&mut self) {
        self.dados.confirmado = true;
    }

    /* Resultado */
    pub fn resultado(&self) -> String {
        json(&resultado(&self.dados))
    }

    /// "Já investi": soma a divisão deste mês ao saldo de cada classe.
    pub fn registrar_aporte(&mut self) -> bool {
        let aporte = self.dados.aporte();
        self.dados.registrar_valor(aporte)
    }

    /// A divisão em texto simples, para copiar e colar.
    pub fn texto(&self) -> String {
        let r = resultado(&self.dados);
        if let Some(f) = r.falta {
            return f;
        }
        let mut s = format!(
            "Investir {} do salário: {} por mês\n",
            r.pct_texto, r.aporte_texto
        );
        for l in &r.linhas {
            s.push_str(&format!("• {}: {} ({})\n", l.nome, l.valor_texto, l.fatia_texto));
        }
        s.trim_end().replace('\u{202f}', " ")
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    fn dados(salario: i64, pct: i64, classes: &[(i64, i64)]) -> Dados {
        Dados {
            salario,
            pct,
            classes: classes
                .iter()
                .map(|&(peso, saldo)| Classe { id: 0, nome: "x".into(), peso, saldo })
                .collect(),
            ..Dados::default()
        }
        .arrumar()
    }

    #[test]
    fn confirmado_comeca_falso_e_dados_antigos_contam_como_confirmados() {
        assert!(!exemplo_dados().confirmado);
        assert!(!Carteira::new().confirmado());
        let antigo = ler(r#"{"salario":100000,"pct":1000,"classes":[]}"#).unwrap();
        assert!(antigo.confirmado);
        let mut c = Carteira::exemplo();
        c.confirmar();
        assert!(ler(&c.exportar()).unwrap().confirmado);
    }

    #[test]
    fn divide_fechando_no_centavo() {
        assert_eq!(dividir(100, &[1, 1, 1]), vec![34, 33, 33]);
        assert_eq!(dividir(1000, &[0, 0]), vec![0, 0]);
        assert_eq!(dividir(0, &[1, 2]), vec![0, 0]);
        let v = dividir(123_457, &[3333, 3333, 3334]);
        assert_eq!(v.iter().sum::<i64>(), 123_457);
    }

    #[test]
    fn aporte_e_pesos() {
        // R$ 5.000 × 20% = R$ 1.000, dividido 50/30/20
        let d = dados(500_000, 2000, &[(5000, 0), (3000, 0), (2000, 0)]);
        assert_eq!(d.aporte(), 100_000);
        assert_eq!(d.divisao(), vec![50_000, 30_000, 20_000]);
        let r = resultado(&d);
        assert!(r.pesos_ok && r.aviso.is_none() && r.falta.is_none());
        assert_eq!(r.resto_texto, "R$\u{202f}4.000,00");
    }

    #[test]
    fn pesos_que_nao_somam_cem_viram_proporcao() {
        let d = dados(100_000, 1000, &[(3000, 0), (1000, 0)]); // somam 40%
        assert_eq!(d.divisao(), vec![7_500, 2_500]);
        assert!(resultado(&d).aviso.unwrap().contains("40%"));
    }

    #[test]
    fn rebalancear_manda_para_quem_esta_abaixo() {
        // meta 50/50; hoje 900 x 100; aporte 200 → total 1200, alvo 600/600.
        // A primeira já passou da meta, tudo vai para a segunda.
        let mut d = dados(100_000, 20_00, &[(5000, 90_000), (5000, 10_000)]);
        d.modo = Modo::Rebalancear;
        assert_eq!(d.aporte(), 20_000);
        assert_eq!(d.divisao(), vec![0, 20_000]);

        // quando o aporte cobre tudo, fecha exatamente na meta
        let mut d = dados(100_000, 10_000, &[(5000, 10_000), (5000, 30_000)]);
        d.modo = Modo::Rebalancear;
        // total 140.000 → 70.000 cada; faltas 60.000 e 40.000
        assert_eq!(d.divisao(), vec![60_000, 40_000]);

        // carteira já na meta: cai na proporção dos pesos
        let mut d = dados(100_000, 1000, &[(5000, 50_000), (5000, 50_000)]);
        d.modo = Modo::Rebalancear;
        assert_eq!(d.divisao(), vec![5_000, 5_000]);
    }

    #[test]
    fn modelos_somam_cem_e_guardam_saldo() {
        for m in ["conservador", "moderado", "arrojado"] {
            let cs = modelo(m);
            assert_eq!(cs.iter().map(|c| c.peso).sum::<i64>(), CEM, "{m}");
            assert!(cs.len() <= MAX_CLASSES);
        }
        let mut c = Carteira::exemplo();
        c.aplicar_modelo("arrojado");
        let reserva = c.dados.classes.iter().find(|x| x.nome == "Reserva de emergência").unwrap();
        assert_eq!(reserva.saldo, 600_000);
        assert_eq!(c.dados.classes.iter().find(|x| x.nome == "Cripto").unwrap().saldo, 0);
        assert!(!c.aplicar_modelo("nenhum"));
    }

    #[test]
    fn ajusta_registra_e_carrega() {
        let mut c = Carteira::new();
        c.definir_salario("3.000,00");
        c.definir_pct("15");
        assert_eq!(c.dados.aporte(), 45_000);
        c.definir_peso(1, "50");
        c.ajustar_pesos();
        assert_eq!(c.dados.soma_pesos(), CEM);
        let antes = c.dados.soma_saldos();
        assert!(c.registrar_aporte());
        assert_eq!(c.dados.soma_saldos(), antes + 45_000);

        assert_eq!(ler(&c.exportar()).unwrap(), c.dados);
        assert!(ler(r#"{"formato":"polypus-calendario"}"#).is_err());
        assert!(ler("{}").is_ok());

        // limite de classes
        while c.adicionar() != 0 {}
        assert_eq!(c.total_classes(), MAX_CLASSES);
        c.remover(1);
        assert_eq!(c.dados.classes[0].id, 1);
        c.mover(1, 1);
        assert_eq!(c.dados.classes[1].id, 1);
    }

    #[test]
    fn pct_limitado_e_texto() {
        let mut c = Carteira::exemplo();
        c.definir_pct("150");
        assert_eq!(c.dados.pct, CEM);
        c.definir_pct_inteiro(20);
        assert_eq!(c.pct_inteiro(), 20);
        let t = c.texto();
        assert!(t.starts_with("Investir 20% do salário: R$ 1.000,00 por mês"));
        assert!(t.contains("• Reserva de emergência: R$ 150,00 (15%)"));
    }
}
