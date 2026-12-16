//! Exportar e importar listas.
//!
//! Dois formatos:
//! - **JSON** (`.json`): cópia exata da lista, com a marca `"formato": "polypus-verba"`.
//! - **CSV** (`.csv`, separado por `;`, valores no formato brasileiro): abre no Excel, no
//!   LibreOffice e no Google Planilhas, e serve para montar a lista numa planilha.
//!
//! ```text
//! Verba;2.500,00
//!
//! Projeto;Reforma do banheiro;3;
//!
//! Produto;Preço;Prioridade;Mínimo travado;Projeto
//! Aluguel;1.200,00;5;;
//! Viagem de fim de ano;1.800,00;0;275,37;
//! Mão de obra;450,00;5;;Reforma do banheiro
//! ```
//!
//! As linhas "Projeto" (nome, prioridade e mínimo travado do projeto) são opcionais: um produto
//! cuja coluna Projeto cita um projeto que não foi declarado cria esse projeto com prioridade 3.
//!
//! Na importação o formato é detectado sozinho. No CSV, a linha "Verba" é opcional, o
//! cabeçalho é opcional, a prioridade vazia vira 3 e o mínimo vazio quer dizer sem trava.
//! Também aceita vírgula ou tabulação como separador.

use crate::distribuir::PRIORIDADE_MAX;
use crate::formato;
use crate::{Dados, Produto, Projeto, VERSAO_FORMATO};

pub const MARCA: &str = "polypus-verba";
const PRIORIDADE_PADRAO: u8 = 3;
const MAX_PRODUTOS: usize = 5000;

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
    s += &format!("Verba;{}\r\n\r\n", formato::campo(dados.verba));
    for j in &dados.projetos {
        let minimo = j.travado.map(formato::campo).unwrap_or_default();
        s += &format!("Projeto;{};{};{}\r\n", celula(&nome_projeto(j)), j.prioridade, minimo);
    }
    if !dados.projetos.is_empty() {
        s += "\r\n";
    }
    s += "Produto;Preço;Prioridade;Mínimo travado;Projeto\r\n";
    for p in &dados.produtos {
        let minimo = p.travado.map(formato::campo).unwrap_or_default();
        let projeto = p.projeto.and_then(|id| dados.projetos.iter().find(|j| j.id == id)).map(nome_projeto).unwrap_or_default();
        s += &format!("{};{};{};{};{}\r\n", celula(&p.nome), formato::campo(p.preco), p.prioridade, minimo, celula(&projeto));
    }
    s
}

/// Na planilha o projeto é achado pelo nome; projeto sem nome ganha um.
fn nome_projeto(j: &Projeto) -> String {
    if j.nome.trim().is_empty() { format!("Projeto {}", j.id) } else { j.nome.trim().to_string() }
}

// ---------- Importar ----------

/// Lê um arquivo exportado (JSON ou CSV). Devolve a mensagem de erro em português.
pub fn ler(texto: &str) -> Result<Dados, String> {
    ler_com_verba(texto).map(|(d, _)| d)
}

/// Como `ler`, e diz se o arquivo trazia a verba (um CSV feito à mão pode não trazer).
pub fn ler_com_verba(texto: &str) -> Result<(Dados, bool), String> {
    let texto = texto.trim_start_matches('\u{feff}').trim();
    if texto.is_empty() {
        return Err("O arquivo está vazio.".into());
    }
    let (dados, tem_verba) =
        if texto.starts_with('{') || texto.starts_with('[') { (ler_json(texto)?, true) } else { ler_csv(texto)? };
    if dados.produtos.len() > MAX_PRODUTOS {
        return Err(format!("O arquivo tem {} produtos; o limite é {MAX_PRODUTOS}.", dados.produtos.len()));
    }
    Ok((dados, tem_verba))
}

const NAO_E_LISTA: &str = "Este arquivo não é uma lista do Distribuidor de verba.";

fn ler_json(texto: &str) -> Result<Dados, String> {
    let valor: serde_json::Value =
        serde_json::from_str(texto).map_err(|_| "O arquivo JSON está corrompido ou incompleto.".to_string())?;
    let obj = valor.as_object().ok_or(NAO_E_LISTA)?;
    match obj.get("formato").and_then(|v| v.as_str()) {
        Some(MARCA) => {}
        Some(_) => return Err(NAO_E_LISTA.into()),
        // arquivos sem a marca (versão anterior) precisam ao menos ter a lista de produtos
        None if !obj.get("produtos").is_some_and(|p| p.is_array()) => return Err(NAO_E_LISTA.into()),
        None => {}
    }
    let dados: Dados = serde_json::from_value(valor).map_err(|e| format!("A lista no arquivo tem dados inválidos ({e})."))?;
    if dados.versao > VERSAO_FORMATO {
        return Err("Este arquivo foi feito por uma versão mais nova do Distribuidor de verba.".into());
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
    let linhas: Vec<&str> = texto.lines().collect();
    let sep = if texto.contains(';') {
        ';'
    } else if texto.contains('\t') {
        '\t'
    } else {
        ','
    };
    let mut dados = Dados { versao: VERSAO_FORMATO, ..Default::default() };
    let mut viu_verba = false;
    for (n, linha) in linhas.iter().enumerate() {
        let n = n + 1;
        let c = celulas(linha, sep);
        if c.iter().all(|x| x.is_empty()) {
            continue;
        }
        let primeira = chave(&c[0]);
        let get = |i: usize| c.get(i).map(String::as_str).unwrap_or("");
        if primeira == "verba" || primeira.starts_with("verba ") {
            if viu_verba {
                return Err(format!("Linha {n}: a verba aparece mais de uma vez."));
            }
            dados.verba = formato::ler_centavos_estrito(get(1))
                .ok_or_else(|| format!("Linha {n}: a verba \"{}\" não é um valor válido.", get(1)))?;
            viu_verba = true;
            continue;
        }
        // "Projeto;Nome;Prioridade;Mínimo" (um produto chamado "Projeto" tem um preço na 2ª coluna)
        if primeira == "projeto" && !get(1).is_empty() && formato::ler_centavos_estrito(get(1)).is_none() {
            let nome = get(1).trim_start_matches('\'').to_string();
            if dados.projetos.iter().any(|j| j.nome == nome) {
                return Err(format!("Linha {n}: o projeto \"{nome}\" aparece mais de uma vez."));
            }
            let prioridade = match get(2) {
                "" => PRIORIDADE_PADRAO,
                t => t
                    .parse::<u8>()
                    .ok()
                    .filter(|p| *p <= PRIORIDADE_MAX)
                    .ok_or_else(|| format!("Linha {n}: a prioridade \"{t}\" do projeto deve ser um número de 0 a 5."))?,
            };
            let travado = match get(3) {
                "" => None,
                t => Some(formato::ler_centavos_estrito(t).ok_or_else(|| format!("Linha {n}: o mínimo \"{t}\" do projeto não é um valor válido."))?),
            };
            let id = dados.projetos.len() as u32 + 1;
            dados.projetos.push(Projeto { id, nome, prioridade, travado });
            continue;
        }
        if dados.produtos.is_empty() && matches!(primeira.as_str(), "produto" | "nome" | "item") {
            continue; // cabeçalho
        }
        let nome = get(0).trim_start_matches('\'').to_string();
        let preco = match get(1) {
            "" => 0,
            t => formato::ler_centavos_estrito(t).ok_or_else(|| format!("Linha {n}: o preço \"{t}\" não é um valor válido."))?,
        };
        let prioridade = match get(2) {
            "" => PRIORIDADE_PADRAO,
            t => t
                .parse::<u8>()
                .ok()
                .filter(|p| *p <= PRIORIDADE_MAX)
                .ok_or_else(|| format!("Linha {n}: a prioridade \"{t}\" deve ser um número de 0 a 5."))?,
        };
        let travado = match get(3) {
            "" => None,
            t => Some(formato::ler_centavos_estrito(t).ok_or_else(|| format!("Linha {n}: o mínimo \"{t}\" não é um valor válido."))?),
        };
        let projeto = match get(4).trim_start_matches('\'') {
            "" => None,
            nome => Some(match dados.projetos.iter().find(|j| j.nome == nome) {
                Some(j) => j.id,
                None => {
                    let id = dados.projetos.len() as u32 + 1;
                    dados.projetos.push(Projeto { id, nome: nome.to_string(), prioridade: PRIORIDADE_PADRAO, travado: None });
                    id
                }
            }),
        };
        dados.produtos.push(Produto { id: 0, nome, preco, prioridade, travado, projeto });
    }
    if dados.produtos.is_empty() && !viu_verba {
        return Err("Não encontrei produtos nem verba no arquivo. Use colunas Produto; Preço; Prioridade; Mínimo travado; Projeto.".into());
    }
    Ok((dados, viu_verba))
}

#[cfg(test)]
mod testes {
    use super::*;

    fn exemplo() -> Dados {
        crate::exemplo_dados()
    }

    #[test]
    fn json_volta_igual() {
        let mut d = exemplo();
        d.produtos[2].travado = Some(12345);
        assert_eq!(ler(&para_json(&d)).unwrap(), d);
    }

    #[test]
    fn csv_volta_igual() {
        let mut d = exemplo();
        d.produtos[2].travado = Some(12345);
        d.produtos[0].nome = "Aluguel; \"casa\"".into();
        let volta = crate::Dados { produtos: ler(&para_csv(&d)).unwrap().produtos, ..d.clone() };
        let mut esperado = d.clone();
        esperado.produtos.iter_mut().for_each(|p| p.id = 0);
        assert_eq!(volta.produtos, esperado.produtos);
        assert_eq!(ler(&para_csv(&d)).unwrap().verba, d.verba);
    }

    #[test]
    fn csv_guarda_os_projetos() {
        let mut d = exemplo();
        d.projetos[0].travado = Some(50000);
        let lido = ler(&para_csv(&d)).unwrap();
        assert_eq!(lido.projetos, d.projetos);
        let reforma: Vec<&str> = lido.produtos.iter().filter(|p| p.projeto == Some(1)).map(|p| p.nome.as_str()).collect();
        assert_eq!(reforma, ["Piso do banheiro", "Mão de obra", "Louças e metais"]);
        // projeto citado só na coluna cria o projeto; produto chamado "Projeto" continua produto
        let d = ler("Projeto;12,50;5\nTinta;80;4;;Pintura\nRolo;20;2;;Pintura").unwrap();
        assert_eq!(d.produtos[0].nome, "Projeto");
        assert_eq!(d.projetos.len(), 1);
        assert_eq!(d.projetos[0].nome, "Pintura");
        assert_eq!(d.produtos[2].projeto, Some(1));
    }

    #[test]
    fn csv_feito_a_mao() {
        let d = ler("Nome,Preço\nCafé,\"12,50\"\nPão,8\n").unwrap();
        assert_eq!(d.produtos.len(), 2);
        assert_eq!(d.produtos[0].preco, 1250);
        assert_eq!(d.produtos[1].prioridade, 3);
        assert_eq!(d.verba, 0);
        let d = ler("Café\t12,50\t5\n").unwrap();
        assert_eq!(d.produtos[0].prioridade, 5);
    }

    #[test]
    fn erros_com_numero_da_linha() {
        assert_eq!(ler("Produto;Preço;Prioridade\nA;10;9").unwrap_err(), "Linha 2: a prioridade \"9\" deve ser um número de 0 a 5.");
        assert_eq!(ler("A;dez;1").unwrap_err(), "Linha 1: o preço \"dez\" não é um valor válido.");
        assert_eq!(ler("Verba;abc").unwrap_err(), "Linha 1: a verba \"abc\" não é um valor válido.");
    }

    #[test]
    fn recusa_outros_arquivos() {
        assert_eq!(ler(r#"{"versao":1,"alimentos":[],"receitas":[]}"#).unwrap_err(), NAO_E_LISTA);
        assert_eq!(ler(r#"{"formato":"outra-coisa","produtos":[]}"#).unwrap_err(), NAO_E_LISTA);
        assert_eq!(ler("[1,2]").unwrap_err(), NAO_E_LISTA);
        assert!(ler("{quebrado").unwrap_err().contains("corrompido"));
        assert_eq!(ler("  ").unwrap_err(), "O arquivo está vazio.");
        // lista salva antes da marca existir
        assert!(ler(r#"{"versao":1,"verba":100,"produtos":[]}"#).is_ok());
    }

    #[test]
    fn nome_nao_vira_formula() {
        let mut d = exemplo();
        d.produtos[0].nome = "=SOMA(A1)".into();
        let csv = para_csv(&d);
        assert!(csv.contains("'=SOMA(A1)"));
        assert_eq!(ler(&csv).unwrap().produtos[0].nome, "=SOMA(A1)");
    }
}
