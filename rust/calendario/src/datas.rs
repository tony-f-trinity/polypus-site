//! Datas do calendário: dia da semana, tamanho do mês, Páscoa, feriados nacionais e dias úteis.
//! As datas são dias desde 01/01/1970 (`i64`), como no Consumo de produtos.

pub use cosmeticos::formato::{civil, data_br, data_iso, dias_civil, ler_data};

pub const MESES: [&str; 12] = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
pub const SEMANA: [&str; 7] = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/// 0 = domingo … 6 = sábado (01/01/1970 foi quinta-feira).
pub fn dia_semana(z: i64) -> usize {
    (z + 4).rem_euclid(7) as usize
}

pub fn dias_no_mes(ano: i64, mes: i64) -> i64 {
    let (a, m) = if mes == 12 { (ano + 1, 1) } else { (ano, mes + 1) };
    dias_civil(a, m, 1) - dias_civil(ano, mes, 1)
}

/// Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher).
pub fn pascoa(ano: i64) -> i64 {
    let a = ano % 19;
    let b = ano / 100;
    let c = ano % 100;
    let d = b / 4;
    let e = b % 4;
    let f = (b + 8) / 25;
    let g = (b - f + 1) / 3;
    let h = (19 * a + b - d - g + 15) % 30;
    let i = c / 4;
    let k = c % 4;
    let l = (32 + 2 * e + 2 * i - h - k) % 7;
    let m = (a + 11 * h + 22 * l) / 451;
    let mes = (h + l - 7 * m + 114) / 31;
    let dia = (h + l - 7 * m + 114) % 31 + 1;
    dias_civil(ano, mes, dia)
}

/// Um feriado do dia: nome e se é feriado nacional (`true`) ou só ponto facultativo (`false`).
/// Feriados estaduais e municipais não entram.
pub fn feriado(z: i64) -> Option<(&'static str, bool)> {
    let (ano, mes, dia) = civil(z);
    let fixo = match (mes, dia) {
        (1, 1) => Some("Confraternização Universal"),
        (4, 21) => Some("Tiradentes"),
        (5, 1) => Some("Dia do Trabalho"),
        (9, 7) => Some("Independência do Brasil"),
        (10, 12) => Some("Nossa Senhora Aparecida"),
        (11, 2) => Some("Finados"),
        (11, 15) => Some("Proclamação da República"),
        (11, 20) if ano >= 2024 => Some("Dia da Consciência Negra"),
        (12, 25) => Some("Natal"),
        _ => None,
    };
    if let Some(n) = fixo {
        return Some((n, true));
    }
    match z - pascoa(ano) {
        -48 | -47 => Some(("Carnaval (ponto facultativo)", false)),
        -2 => Some(("Sexta-feira Santa", true)),
        60 => Some(("Corpus Christi (ponto facultativo)", false)),
        _ => None,
    }
}

/// Dia em que os bancos funcionam: segunda a sexta, fora dos feriados nacionais.
pub fn util_banco(z: i64) -> bool {
    (1..=5).contains(&dia_semana(z)) && !matches!(feriado(z), Some((_, true)))
}

/// Dia útil para contar o "Nº dia útil": com `sabado`, o sábado também conta (regra da CLT
/// para o prazo do salário); domingos e feriados nacionais nunca contam.
pub fn util_contagem(z: i64, sabado: bool) -> bool {
    if sabado {
        dia_semana(z) != 0 && !matches!(feriado(z), Some((_, true)))
    } else {
        util_banco(z)
    }
}

/// "hoje", "amanhã", "em 5 dias", "ontem", "há 3 dias".
pub fn falta(dias: i64) -> String {
    match dias {
        0 => "hoje".into(),
        1 => "amanhã".into(),
        -1 => "ontem".into(),
        d if d > 1 => format!("em {d} dias"),
        d => format!("há {} dias", -d),
    }
}

/// "05/01 · seg".
pub fn curta(z: i64) -> String {
    let (_, m, d) = civil(z);
    format!("{d:02}/{m:02} · {}", SEMANA[dia_semana(z)])
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn semana_pascoa_e_feriados() {
        assert_eq!(dia_semana(dias_civil(2026, 12, 31)), 4); // quinta
        assert_eq!(dia_semana(dias_civil(2027, 1, 3)), 0); // domingo
        assert_eq!(civil(pascoa(2026)), (2026, 4, 5));
        assert_eq!(civil(pascoa(2027)), (2027, 3, 28));
        assert_eq!(feriado(dias_civil(2027, 3, 26)), Some(("Sexta-feira Santa", true)));
        assert_eq!(feriado(dias_civil(2027, 2, 9)).map(|f| f.1), Some(false)); // Carnaval 2027
        assert_eq!(feriado(dias_civil(2023, 11, 20)), None);
        assert!(feriado(dias_civil(2026, 11, 20)).is_some());
        assert_eq!(dias_no_mes(2028, 2), 29);
        assert_eq!(dias_no_mes(2027, 2), 28);
        assert!(!util_banco(dias_civil(2027, 1, 1)));
        assert!(util_contagem(dias_civil(2027, 1, 2), true)); // sábado conta na CLT
        assert!(!util_contagem(dias_civil(2027, 1, 2), false));
        assert_eq!(falta(0), "hoje");
        assert_eq!(falta(5), "em 5 dias");
        assert_eq!(curta(dias_civil(2027, 1, 5)), "05/01 · ter");
    }
}
