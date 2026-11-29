//! Números, quantidades e datas no formato brasileiro.
//!
//! - Dinheiro: centavos inteiros (`i64`).
//! - Quantidades (ml, g, unidades): milésimos inteiros (`i64`), então "0,5 ml" é `500`.
//! - Datas: dias desde 01/01/1970 (`i64`), sem fuso nem horário.

use crate::calculo::{DIAS_ANO, DIAS_MES};

/// Maior valor aceito num campo de dinheiro: R$ 1 trilhão. Evita estouro nas contas.
pub const LIMITE: i64 = 100_000_000_000_000;
/// Maior quantidade aceita: 1 milhão (de ml, g ou unidades).
pub const LIMITE_QTD: i64 = 1_000_000_000;

fn milhares(mut n: i64) -> String {
    let mut partes = Vec::new();
    loop {
        if n < 1000 {
            partes.push(n.to_string());
            break;
        }
        partes.push(format!("{:03}", n % 1000));
        n /= 1000;
    }
    partes.reverse();
    partes.join(".")
}

/// `123456` → `"1.234,56"`.
pub fn campo(c: i64) -> String {
    let sinal = if c < 0 { "-" } else { "" };
    let c = c.unsigned_abs() as i64;
    format!("{sinal}{},{:02}", milhares(c / 100), c % 100)
}

/// `123456` → `"R$ 1.234,56"`, com espaço estreito não separável (U+202F).
pub fn moeda(c: i64) -> String {
    if c < 0 {
        format!("-R$\u{202f}{}", campo(-c))
    } else {
        format!("R$\u{202f}{}", campo(c))
    }
}

/// `0.1234` → `"12,3%"`.
pub fn porcentagem(fracao: f64) -> String {
    let v = (fracao * 1000.0).round() as i64; // décimos de ponto percentual
    format!("{},{}%", v / 10, v % 10)
}

/// Inteiro com separador de milhar: `12345` → `"12.345"`.
pub fn inteiro(n: i64) -> String {
    if n < 0 {
        format!("-{}", milhares(-n))
    } else {
        milhares(n)
    }
}

/// Milésimos como quantidade, sem zeros sobrando: `500` → `"0,5"`, `200000` → `"200"`,
/// `1234567` → `"1.234,567"`.
pub fn quantidade(m: i64) -> String {
    let m = m.max(0);
    let i = milhares(m / 1000);
    let f = format!("{:03}", m % 1000);
    let f = f.trim_end_matches('0');
    if f.is_empty() {
        i
    } else {
        format!("{i},{f}")
    }
}

/// Lê um número digitado com até `casas` casas decimais e devolve-o multiplicado por
/// 10^casas (arredondando a casa seguinte). Aceita "1.234,56", "1234,56", "1234.56",
/// "R$ 1.234", "200 ml" e "1.234" (milhar). Vazio, inválido ou negativo → `None`.
fn ler_decimal(texto: &str, casas: u32) -> Option<i64> {
    let s: String = texto.chars().filter(|c| !c.is_whitespace() && !c.is_alphabetic() && *c != '$').collect();
    if s.is_empty() || s.starts_with('-') {
        return None;
    }
    let pontos = s.matches('.').count();
    let (inteira, fracao): (String, String) = if s.contains(',') {
        // vírgula é o decimal; pontos são milhar
        let mut it = s.splitn(2, ',');
        let i = it.next().unwrap_or("").replace('.', "");
        let f = it.next().unwrap_or("").to_string();
        (i, f)
    } else if pontos == 1 {
        let (i, f) = s.split_once('.').unwrap();
        if f.len() == 3 && !i.trim_start_matches('0').is_empty() {
            // "1.234" em português é mil duzentos e trinta e quatro (mas "0.250" é 0,25)
            (format!("{i}{f}"), String::new())
        } else {
            (i.to_string(), f.to_string())
        }
    } else {
        (s.replace('.', ""), String::new())
    };
    if !inteira.chars().all(|c| c.is_ascii_digit()) || !fracao.chars().all(|c| c.is_ascii_digit()) {
        return None;
    }
    if inteira.is_empty() && fracao.is_empty() {
        return None;
    }
    let escala = 10i64.pow(casas);
    let inteira = inteira.trim_start_matches('0');
    if inteira.len() > 13 {
        return Some(i64::MAX / 4);
    }
    let base: i64 = if inteira.is_empty() { 0 } else { inteira.parse().unwrap_or(0) };
    let d: Vec<i64> = fracao.bytes().take(casas as usize + 1).map(|b| (b - b'0') as i64).collect();
    let mut f = 0;
    for k in 0..casas as usize {
        f = f * 10 + d.get(k).copied().unwrap_or(0);
    }
    if d.get(casas as usize).copied().unwrap_or(0) >= 5 {
        f += 1;
    }
    Some(base * escala + f)
}

/// Dinheiro digitado → centavos. Vazio, inválido, zero ou negativo → 0.
pub fn ler_centavos(texto: &str) -> i64 {
    ler_centavos_estrito(texto).unwrap_or(0)
}

/// Como `ler_centavos`, mas diz quando o texto não é um valor.
pub fn ler_centavos_estrito(texto: &str) -> Option<i64> {
    ler_decimal(texto, 2).map(|c| c.clamp(0, LIMITE))
}

/// Quantidade digitada ("0,5", "200 ml", "1.000") → milésimos. Inválido → 0.
pub fn ler_milesimos(texto: &str) -> i64 {
    ler_milesimos_estrito(texto).unwrap_or(0)
}

pub fn ler_milesimos_estrito(texto: &str) -> Option<i64> {
    ler_decimal(texto, 3).map(|m| m.clamp(0, LIMITE_QTD))
}

// ---------- Datas ----------

/// Dias desde 01/01/1970 (algoritmo "days from civil", de Howard Hinnant).
pub fn dias_civil(ano: i64, mes: i64, dia: i64) -> i64 {
    let y = if mes <= 2 { ano - 1 } else { ano };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let mp = (mes + 9) % 12;
    let doy = (153 * mp + 2) / 5 + dia - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe - 719468
}

/// O inverso de `dias_civil`: (ano, mês, dia).
pub fn civil(z: i64) -> (i64, i64, i64) {
    let z = z + 719468;
    let era = z.div_euclid(146097);
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (if m <= 2 { y + 1 } else { y }, m, d)
}

/// Lê "2026-11-29" (campo de data do navegador) ou "29/11/2026". Data impossível → `None`.
pub fn ler_data(texto: &str) -> Option<i64> {
    let t = texto.trim();
    let partes: Vec<&str> = if t.contains('-') { t.split('-').collect() } else { t.split('/').collect() };
    if partes.len() != 3 {
        return None;
    }
    let n: Vec<i64> = partes.iter().map(|p| p.trim().parse::<i64>().ok()).collect::<Option<_>>()?;
    let (a, m, d) = if t.contains('-') { (n[0], n[1], n[2]) } else { (n[2], n[1], n[0]) };
    if !(1900..=9999).contains(&a) || !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    let z = dias_civil(a, m, d);
    (civil(z) == (a, m, d)).then_some(z)
}

/// `"2026-11-29"`.
pub fn data_iso(z: i64) -> String {
    let (a, m, d) = civil(z);
    format!("{a:04}-{m:02}-{d:02}")
}

/// `"29/11/2026"`.
pub fn data_br(z: i64) -> String {
    let (a, m, d) = civil(z);
    format!("{d:02}/{m:02}/{a:04}")
}

pub fn plural(n: i64, um: &str, varios: &str) -> String {
    if n == 1 {
        format!("1 {um}")
    } else {
        format!("{} {varios}", inteiro(n))
    }
}

/// Uma duração em dias, como uma pessoa diria: "12 dias", "≈ 3 meses", "≈ 1 ano e 2 meses".
pub fn duracao(dias: f64) -> String {
    if dias < 1.0 {
        return "menos de 1 dia".into();
    }
    let d = dias.floor() as i64;
    if d < 60 {
        return plural(d, "dia", "dias");
    }
    if dias < DIAS_ANO - DIAS_MES / 2.0 {
        return format!("≈ {}", plural((dias / DIAS_MES).round() as i64, "mês", "meses"));
    }
    let mut anos = (dias / DIAS_ANO).floor() as i64;
    let mut meses = ((dias - anos as f64 * DIAS_ANO) / DIAS_MES).round() as i64;
    if meses == 12 {
        anos += 1;
        meses = 0;
    }
    if meses == 0 {
        format!("≈ {}", plural(anos, "ano", "anos"))
    } else {
        format!("≈ {} e {}", plural(anos, "ano", "anos"), plural(meses, "mês", "meses"))
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn dinheiro() {
        assert_eq!(campo(123456), "1.234,56");
        assert_eq!(moeda(250000), "R$\u{202f}2.500,00");
        assert_eq!(ler_centavos("1.234,56"), 123456);
        assert_eq!(ler_centavos("1234.56"), 123456);
        assert_eq!(ler_centavos("R$ 1.234"), 123400);
        assert_eq!(ler_centavos("10,005"), 1001);
        assert_eq!(ler_centavos("abc"), 0);
        assert_eq!(ler_centavos("-5"), 0);
        assert_eq!(ler_centavos("99999999999999999999"), LIMITE);
        assert_eq!(ler_centavos_estrito("R$"), None);
        assert_eq!(porcentagem(0.1234), "12,3%");
    }

    #[test]
    fn quantidades() {
        assert_eq!(ler_milesimos("0,5"), 500);
        assert_eq!(ler_milesimos("200 ml"), 200_000);
        assert_eq!(ler_milesimos("1.000"), 1_000_000);
        assert_eq!(ler_milesimos("1.5"), 1500);
        assert_eq!(ler_milesimos("0.250"), 250);
        assert_eq!(ler_milesimos("1,2345"), 1235);
        assert_eq!(ler_milesimos_estrito("g"), None);
        assert_eq!(quantidade(500), "0,5");
        assert_eq!(quantidade(200_000), "200");
        assert_eq!(quantidade(1_234_567), "1.234,567");
        assert_eq!(quantidade(1200), "1,2");
    }

    #[test]
    fn datas() {
        assert_eq!(dias_civil(1970, 1, 1), 0);
        let z = ler_data("2026-11-29").unwrap();
        assert_eq!(data_br(z), "29/11/2026");
        assert_eq!(data_iso(z), "2026-11-29");
        assert_eq!(ler_data("29/11/2026"), Some(z));
        assert_eq!(data_br(z + 33), "01/01/2027");
        assert_eq!(ler_data("2027-02-29"), None);
        assert_eq!(ler_data("2028-02-29").map(data_br).as_deref(), Some("29/02/2028"));
        assert_eq!(ler_data(""), None);
        assert_eq!(ler_data("ontem"), None);
    }

    #[test]
    fn duracoes() {
        assert_eq!(duracao(0.4), "menos de 1 dia");
        assert_eq!(duracao(1.9), "1 dia");
        assert_eq!(duracao(41.6), "41 dias");
        assert_eq!(duracao(100.0), "≈ 3 meses");
        assert_eq!(duracao(400.0), "≈ 1 ano e 1 mês");
        assert_eq!(duracao(730.5), "≈ 2 anos");
    }
}
