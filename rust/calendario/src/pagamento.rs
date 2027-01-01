//! Dias de pagamento: quando cada recebimento cai em cada mês.

use crate::datas::{civil, dias_civil, dias_no_mes, util_banco, util_contagem};
use serde::{Deserialize, Serialize};

/// Como o dia de pagamento é definido.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Tipo {
    /// Um dia fixo do mês (ex.: todo dia 20).
    #[default]
    Fixo,
    /// O Nº dia útil do mês (ex.: 5º dia útil, como costuma ser o salário).
    Util,
    /// O último dia útil do mês.
    Ultimo,
}

impl Tipo {
    pub fn chave(self) -> &'static str {
        match self {
            Tipo::Fixo => "fixo",
            Tipo::Util => "util",
            Tipo::Ultimo => "ultimo",
        }
    }
    pub fn ler(t: &str) -> Option<Tipo> {
        match t.trim() {
            "fixo" => Some(Tipo::Fixo),
            "util" => Some(Tipo::Util),
            "ultimo" => Some(Tipo::Ultimo),
            _ => None,
        }
    }
}

/// O que fazer quando o dia fixo cai em fim de semana ou feriado.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Ajuste {
    /// Paga no dia útil anterior.
    #[default]
    Antecipar,
    /// Paga no dia útil seguinte.
    Adiar,
    /// Fica no dia, mesmo sem banco.
    Manter,
}

impl Ajuste {
    pub fn chave(self) -> &'static str {
        match self {
            Ajuste::Antecipar => "antecipar",
            Ajuste::Adiar => "adiar",
            Ajuste::Manter => "manter",
        }
    }
    pub fn ler(t: &str) -> Option<Ajuste> {
        match t.trim() {
            "antecipar" => Some(Ajuste::Antecipar),
            "adiar" => Some(Ajuste::Adiar),
            "manter" => Some(Ajuste::Manter),
            _ => None,
        }
    }
}

pub const MAX_DIA_UTIL: u32 = 22;

fn sim() -> bool {
    true
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Pagamento {
    #[serde(default)]
    pub id: u32,
    #[serde(default)]
    pub nome: String,
    #[serde(default)]
    pub tipo: Tipo,
    /// Dia do mês (tipo Fixo) ou número do dia útil (tipo Util).
    #[serde(default)]
    pub dia: u32,
    #[serde(default)]
    pub ajuste: Ajuste,
    /// No tipo Util, o sábado conta como dia útil (regra da CLT).
    #[serde(default = "sim")]
    pub sabado: bool,
    /// Valor recebido, em centavos (0 = não informado).
    #[serde(default)]
    pub valor: i64,
}

impl Default for Pagamento {
    fn default() -> Self {
        Pagamento { id: 0, nome: String::new(), tipo: Tipo::Fixo, dia: 5, ajuste: Ajuste::Antecipar, sabado: true, valor: 0 }
    }
}

impl Pagamento {
    pub fn arrumar(&mut self) {
        self.dia = match self.tipo {
            Tipo::Fixo => self.dia.clamp(1, 31),
            Tipo::Util => self.dia.clamp(1, MAX_DIA_UTIL),
            Tipo::Ultimo => self.dia.clamp(1, 31),
        };
        self.valor = self.valor.clamp(0, cosmeticos::formato::LIMITE);
    }

    pub fn nome_ou_padrao(&self) -> String {
        if self.nome.trim().is_empty() { "Pagamento".into() } else { self.nome.trim().to_string() }
    }

    /// O dia em que o pagamento cai no mês (pode cair no mês vizinho ao antecipar ou adiar).
    pub fn data_no_mes(&self, ano: i64, mes: i64) -> i64 {
        let primeiro = dias_civil(ano, mes, 1);
        let ultimo = primeiro + dias_no_mes(ano, mes) - 1;
        match self.tipo {
            Tipo::Fixo => {
                let mut z = (primeiro + self.dia as i64 - 1).min(ultimo);
                match self.ajuste {
                    Ajuste::Antecipar => while !util_banco(z) { z -= 1 },
                    Ajuste::Adiar => while !util_banco(z) { z += 1 },
                    Ajuste::Manter => {}
                }
                z
            }
            Tipo::Util => {
                let mut n = 0;
                let mut achou = None;
                for z in primeiro..=ultimo {
                    if util_contagem(z, self.sabado) {
                        n += 1;
                        achou = Some(z);
                        if n == self.dia {
                            break;
                        }
                    }
                }
                // contando o sábado, o prazo pode cair num sábado: o dinheiro entra no dia útil de banco anterior
                let mut z = achou.unwrap_or(ultimo);
                while !util_banco(z) {
                    z -= 1;
                }
                z
            }
            Tipo::Ultimo => {
                let mut z = ultimo;
                while !util_banco(z) {
                    z -= 1;
                }
                z
            }
        }
    }

    /// Os dias de pagamento entre `de` e `ate` (inclusive).
    pub fn datas(&self, de: i64, ate: i64) -> Vec<i64> {
        if ate < de {
            return Vec::new();
        }
        let (mut a, mut m, _) = civil(de);
        // começa um mês antes: um pagamento adiado do mês anterior pode cair no intervalo
        if m == 1 { a -= 1; m = 12 } else { m -= 1 }
        let mut out = Vec::new();
        loop {
            if dias_civil(a, m, 1) > ate + 31 {
                break;
            }
            let z = self.data_no_mes(a, m);
            if (de..=ate).contains(&z) {
                out.push(z);
            }
            if m == 12 { a += 1; m = 1 } else { m += 1 }
        }
        out
    }

    /// "5º dia útil do mês · contando o sábado (CLT)".
    pub fn descricao(&self) -> String {
        match self.tipo {
            Tipo::Fixo => {
                let dia = if self.dia > 28 { format!("Todo dia {} (ou o último dia do mês)", self.dia) } else { format!("Todo dia {}", self.dia) };
                match self.ajuste {
                    Ajuste::Antecipar => format!("{dia} · antecipa se cair em fim de semana ou feriado"),
                    Ajuste::Adiar => format!("{dia} · adia se cair em fim de semana ou feriado"),
                    Ajuste::Manter => dia,
                }
            }
            Tipo::Util => {
                let base = format!("{}º dia útil do mês", self.dia);
                if self.sabado { format!("{base} · contando o sábado (CLT)") } else { format!("{base} · de segunda a sexta") }
            }
            Tipo::Ultimo => "Último dia útil do mês".into(),
        }
    }
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::datas::civil;

    fn p(tipo: Tipo, dia: u32, ajuste: Ajuste, sabado: bool) -> Pagamento {
        Pagamento { tipo, dia, ajuste, sabado, ..Default::default() }
    }

    #[test]
    fn dia_fixo_antecipa_adia_e_limita_ao_fim_do_mes() {
        // 20/02/2027 é sábado
        assert_eq!(civil(p(Tipo::Fixo, 20, Ajuste::Antecipar, true).data_no_mes(2027, 2)), (2027, 2, 19));
        assert_eq!(civil(p(Tipo::Fixo, 20, Ajuste::Adiar, true).data_no_mes(2027, 2)), (2027, 2, 22));
        assert_eq!(civil(p(Tipo::Fixo, 20, Ajuste::Manter, true).data_no_mes(2027, 2)), (2027, 2, 20));
        // dia 31 em fevereiro → 28 (domingo em 2027) → antecipa para sexta 26
        assert_eq!(civil(p(Tipo::Fixo, 31, Ajuste::Antecipar, true).data_no_mes(2027, 2)), (2027, 2, 26));
        // 25/12 é feriado: antecipa para 24
        assert_eq!(civil(p(Tipo::Fixo, 25, Ajuste::Antecipar, true).data_no_mes(2026, 12)), (2026, 12, 24));
    }

    #[test]
    fn quinto_dia_util() {
        // jan/2027: 1 (feriado, sex), 2 sáb, 3 dom, 4 seg…
        // contando sábado: 2, 4, 5, 6, 7 → dia 7
        assert_eq!(civil(p(Tipo::Util, 5, Ajuste::Antecipar, true).data_no_mes(2027, 1)), (2027, 1, 7));
        // só segunda a sexta: 4, 5, 6, 7, 8 → dia 8
        assert_eq!(civil(p(Tipo::Util, 5, Ajuste::Antecipar, false).data_no_mes(2027, 1)), (2027, 1, 8));
        // mai/2027: 1 sáb (feriado), 3 seg, 4, 5, 6, 7, 8 sáb → contando sábado o 6º é sábado 8 → paga na sexta 7
        assert_eq!(civil(p(Tipo::Util, 6, Ajuste::Antecipar, true).data_no_mes(2027, 5)), (2027, 5, 7));
        // último dia útil de jul/2027 (31 é sábado)
        assert_eq!(civil(p(Tipo::Ultimo, 1, Ajuste::Antecipar, true).data_no_mes(2027, 7)), (2027, 7, 30));
    }

    #[test]
    fn datas_no_intervalo() {
        let pg = p(Tipo::Fixo, 1, Ajuste::Adiar, true);
        // 01/01/2027 feriado → adia para 04/01 (segunda); 01/02 segunda; 01/03 segunda
        let d: Vec<_> = pg.datas(dias_civil(2027, 1, 1), dias_civil(2027, 3, 1)).into_iter().map(civil).collect();
        assert_eq!(d, vec![(2027, 1, 4), (2027, 2, 1), (2027, 3, 1)]);
        assert!(pg.datas(10, 5).is_empty());
        assert_eq!(p(Tipo::Util, 5, Ajuste::Antecipar, true).descricao(), "5º dia útil do mês · contando o sábado (CLT)");
    }
}
