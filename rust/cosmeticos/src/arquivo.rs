//! Exportar e importar listas.
//!
//! - **JSON** (`.json`): cópia exata da lista, com a marca `"formato": "polypus-cosmeticos"`.
//! - **CSV** (`.csv`, separado por `;`, números no formato brasileiro): abre no Excel, no
//!   LibreOffice e no Google Planilhas.
//!
//! ```text
//! Antecedência (dias);7
//!
//! Produto;Preço;Embalagem;Unidade;Por uso;Vezes;Período;Aberto em;Categoria
//! Shampoo;32,90;400;ml;8;4;semana;10/10/2026;Cuidados pessoais
//! Refil do filtro de água;89,90;1;un;1;2;ano;01/10/2026;Casa e manutenção
//! ```
//!
//! Na importação o formato é detectado sozinho. No CSV a linha da antecedência e o cabeçalho
//! são opcionais; unidade vazia vira ml, período vazio vira dia e data vazia quer dizer que a
//! embalagem ainda não foi aberta; sem a coluna Categoria (planilhas antigas, só de
//! cosméticos), o produto entra em "Cuidados pessoais". Também aceita vírgula ou tabulação
//! como separador.

use crate::calculo::{Categoria, Periodo, Unidade, MAX_VEZES};
use crate::formato;
use crate::{Dados, Produto, VERSAO_FORMATO};

pub const MARCA: &str = "polypus-cosmeticos";
const MAX_PRODUTOS: usize = 5000;
const NAO_E_LISTA: &str = "Este arquivo não é uma lista da calculadora de consumo de produtos.";

// ---------- Exportar ----------

pub fn para_json(dados: &Dados) -> String {
    serde_json::to_string_pretty(dados).unwrap_or_default()
}

fn celula(texto: &str) -> String {
    let texto = texto.replace(['\r', '\n'], " ");
    // evita que a planilha trate o nome como fórmula
    let texto = if texto.starts_with(['=', '+', '-', '@']) { format!("'{texto}") } else { texto };
    if texto.contains([';', '"']) {
        format!("\"{}\"", texto.replace('"', "\"\""))
    } else {
        texto
    }
}

/// CSV com BOM (para o Excel reconhecer os acentos) e quebras de linha do Windows.
pub fn para_csv(dados: &Dados) -> String {
    let mut s = String::from("\u{feff}");
    s += &format!("Antecedência (dias);{}\r\n\r\n", dados.antecedencia);
    s += "Produto;Preço;Embalagem;Unidade;Por uso;Vezes;Período;Aberto em;Categoria\r\n";
    for p in &dados.produtos {
        let aberto = formato::ler_data(&p.aberto).map(formato::data_br).unwrap_or_default();
        s += &format!(
            "{};{};{};{};{};{};{};{};{}\r\n",
            celula(&p.nome),
            formato::campo(p.preco),
            formato::quantidade(p.embalagem),
            p.unidade.chave(),
            formato::quantidade(p.por_uso),
            p.vezes,
            p.periodo.nome(),
            aberto,
            p.categoria.nome()
        );
    }
    s
}

// ---------- Importar ----------

/// Lê um arquivo exportado (JSON ou CSV). Devolve a lista e se o arquivo trazia a
/// antecedência; o erro vem em português.
pub fn ler(texto: &str) -> Result<(Dados, bool), String> {
    let texto = texto.trim_start_matches('\u{feff}').trim();
    if texto.is_empty() {
        return Err("O arquivo está vazio.".into());
    }
    let (dados, tem_antecedencia) =
        if texto.starts_with('{') || texto.starts_with('[') { (ler_json(texto)?, true) } else { ler_csv(texto)? };
    if dados.produtos.len() > MAX_PRODUTOS {
        return Err(format!("O arquivo tem {} produtos; o limite é {MAX_PRODUTOS}.", dados.produtos.len()));
    }
    Ok((dados, tem_antecedencia))
}

fn ler_json(texto: &str) -> Result<Dados, String> {
    let valor: serde_json::Value =
        serde_json::from_str(texto).map_err(|_| "O arquivo JSON está corrompido ou incompleto.".to_string())?;
    let obj = valor.as_object().ok_or(NAO_E_LISTA)?;
    if obj.get("formato").and_then(|v| v.as_str()) != Some(MARCA) {
        return Err(NAO_E_LISTA.into());
    }
    let dados: Dados = serde_json::from_value(valor).map_err(|e| format!("A lista no arquivo tem dados inválidos ({e})."))?;
    if dados.versao > VERSAO_FORMATO {
        return Err("Este arquivo foi feito por uma versão mais nova da calculadora de consumo de produtos.".into());
    }
    Ok(dados)
}

/// Separa uma linha em células, respeitando aspas ("a;b" e aspas dobradas "").
fn celulas(linha: &str, sep: char) -> Vec<String> {
    let mut out = Vec::new();
    let mut atual = String::new();
    let mut aspas = false;
    let mut chars = linha.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '"' if aspas && chars.peek() == Some(&'"') => {
                atual.push('"');
                chars.next();
            }
            '"' => aspas = !aspas,
            c if c == sep && !aspas => out.push(std::mem::take(&mut atual)),
            c => atual.push(c),
        }
    }
    out.push(atual);
    out.into_iter().map(|c| c.trim().to_string()).collect()
}

fn chave(s: &str) -> String {
    s.to_lowercase()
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
        .collect()
}

fn ler_csv(texto: &str) -> Result<(Dados, bool), String> {
    let sep = if texto.contains(';') {
        ';'
    } else if texto.contains('\t') {
        '\t'
    } else {
        ','
    };
    let mut dados = Dados { versao: VERSAO_FORMATO, ..Default::default() };
    let mut viu_antecedencia = false;
    for (n, linha) in texto.lines().enumerate() {
        let n = n + 1;
        let c = celulas(linha, sep);
        if c.iter().all(|x| x.is_empty()) {
            continue;
        }
        let primeira = chave(&c[0]);
        let get = |i: usize| c.get(i).map(String::as_str).unwrap_or("");
        if primeira.starts_with("antecedencia") {
            dados.antecedencia = get(1)
                .parse::<u32>()
                .ok()
                .filter(|d| *d <= crate::MAX_ANTECEDENCIA)
                .ok_or_else(|| format!("Linha {n}: a antecedência \"{}\" deve ser um número de dias de 0 a {}.", get(1), crate::MAX_ANTECEDENCIA))?;
            viu_antecedencia = true;
            continue;
        }
        if dados.produtos.is_empty() && matches!(primeira.as_str(), "produto" | "nome" | "item") {
            continue; // cabeçalho
        }
        let qtd = |i: usize, oque: &str| -> Result<i64, String> {
            match get(i) {
                "" => Ok(0),
                t => formato::ler_milesimos_estrito(t).ok_or_else(|| format!("Linha {n}: {oque} \"{t}\" não é um número válido.")),
            }
        };
        let preco = match get(1) {
            "" => 0,
            t => formato::ler_centavos_estrito(t).ok_or_else(|| format!("Linha {n}: o preço \"{t}\" não é um valor válido."))?,
        };
        let embalagem = qtd(2, "a embalagem")?;
        let unidade = match get(3) {
            "" => Unidade::Ml,
            t => Unidade::ler(t).ok_or_else(|| format!("Linha {n}: a unidade \"{t}\" deve ser ml, g, un ou m."))?,
        };
        let por_uso = qtd(4, "a quantidade por uso")?;
        let vezes = match get(5) {
            "" => 0,
            t => t
                .parse::<u32>()
                .ok()
                .filter(|v| *v <= MAX_VEZES)
                .ok_or_else(|| format!("Linha {n}: as vezes \"{t}\" devem ser um número inteiro de 0 a {MAX_VEZES}."))?,
        };
        let periodo = match get(6) {
            "" => Periodo::Dia,
            t => Periodo::ler(t).ok_or_else(|| format!("Linha {n}: o período \"{t}\" deve ser dia, semana, mês ou ano."))?,
        };
        let aberto = match get(7) {
            "" => String::new(),
            t => formato::data_iso(formato::ler_data(t).ok_or_else(|| format!("Linha {n}: a data \"{t}\" não é válida (use dd/mm/aaaa)."))?),
        };
        let categoria = match get(8) {
            "" => Categoria::Pessoal,
            t => Categoria::ler(t).ok_or_else(|| {
                let nomes: Vec<&str> = Categoria::TODAS.iter().map(|c| c.nome()).collect();
                format!("Linha {n}: a categoria \"{t}\" não existe. Use uma destas: {}.", nomes.join(", "))
            })?,
        };
        let nome = get(0).trim_start_matches('\'').to_string();
        dados.produtos.push(Produto { id: 0, nome, categoria, preco, embalagem, unidade, por_uso, vezes, periodo, aberto });
    }
    if dados.produtos.is_empty() {
        return Err("Não encontrei produtos no arquivo. Use as colunas Produto; Preço; Embalagem; Unidade; Por uso; Vezes; Período; Aberto em; Categoria.".into());
    }
    Ok((dados, viu_antecedencia))
}

#[cfg(test)]
mod testes {
    use super::*;

    fn exemplo() -> Dados {
        crate::exemplo_dados(formato::dias_civil(2026, 11, 29))
    }

    #[test]
    fn json_volta_igual() {
        let d = exemplo();
        assert_eq!(ler(&para_json(&d)).unwrap().0, d);
    }

    #[test]
    fn csv_volta_igual() {
        let mut d = exemplo();
        d.produtos[0].nome = "Shampoo; \"anticaspa\"".into();
        d.antecedencia = 12;
        let (volta, tem) = ler(&para_csv(&d)).unwrap();
        assert!(tem);
        assert_eq!(volta.antecedencia, 12);
        let mut esperado = d.produtos.clone();
        esperado.iter_mut().for_each(|p| p.id = 0);
        assert_eq!(volta.produtos, esperado);
    }

    #[test]
    fn csv_feito_a_mao() {
        let (d, tem) = ler("Nome,Preço,Embalagem,Unidade,Por uso,Vezes,Período\nSabonete,\"4,50\",90,g,\"1,5\",2,dia\n").unwrap();
        assert!(!tem);
        let p = &d.produtos[0];
        assert_eq!((p.preco, p.embalagem, p.unidade, p.por_uso, p.vezes, p.periodo), (450, 90_000, Unidade::G, 1500, 2, Periodo::Dia));
        assert_eq!(p.aberto, "");
        assert_eq!(p.categoria, Categoria::Pessoal); // planilha antiga, sem a coluna
        let (d, _) = ler("Produto;Preço;Embalagem;Unidade;Por uso;Vezes;Período;Aberto em;Categoria\nFio dental;12,90;50;metros;0,4;1;dia;;higiene\nFiltro;89,90;1;un;1;2;anual;;Casa e manutenção\n").unwrap();
        assert_eq!((d.produtos[0].unidade, d.produtos[0].categoria), (Unidade::M, Categoria::Pessoal));
        assert_eq!((d.produtos[1].periodo, d.produtos[1].categoria), (Periodo::Ano, Categoria::Casa));
    }

    #[test]
    fn erros_com_numero_da_linha() {
        assert_eq!(ler("A;10;100;litro").unwrap_err(), "Linha 1: a unidade \"litro\" deve ser ml, g, un ou m.");
        assert_eq!(ler("A;10;100;ml;1;2;década").unwrap_err(), "Linha 1: o período \"década\" deve ser dia, semana, mês ou ano.");
        assert!(ler("A;10;100;ml;1;2;dia;;Comida").unwrap_err().starts_with("Linha 1: a categoria \"Comida\" não existe. Use uma destas: Cuidados pessoais, Limpeza,"));
        assert_eq!(ler("Produto\nA;10;100;ml;1;2;dia;31/02/2026").unwrap_err(), "Linha 2: a data \"31/02/2026\" não é válida (use dd/mm/aaaa).");
        assert_eq!(ler("A;dez").unwrap_err(), "Linha 1: o preço \"dez\" não é um valor válido.");
    }

    #[test]
    fn recusa_outros_arquivos() {
        assert_eq!(ler(r#"{"formato":"polypus-verba","produtos":[]}"#).unwrap_err(), NAO_E_LISTA);
        assert_eq!(ler("[1,2]").unwrap_err(), NAO_E_LISTA);
        assert!(ler("{quebrado").unwrap_err().contains("corrompido"));
        assert_eq!(ler("  ").unwrap_err(), "O arquivo está vazio.");
    }

    #[test]
    fn nome_nao_vira_formula() {
        let mut d = exemplo();
        d.produtos[0].nome = "=SOMA(A1)".into();
        let csv = para_csv(&d);
        assert!(csv.contains("'=SOMA(A1)"));
        assert_eq!(ler(&csv).unwrap().0.produtos[0].nome, "=SOMA(A1)");
    }
}
