//! A lista em CSV: o único formato da ferramenta. É o que fica salvo no navegador e o que se
//! exporta e importa. Separado por `;`, valores no formato brasileiro: abre no Excel, no
//! LibreOffice e no Google Planilhas, e serve para montar a lista numa planilha.
//!
//! ```text
//! Verba;2.500,00
//!
//! Projeto;Reforma do banheiro;3;
//!
//! Tag;casa;azul
//! Tag;lazer;laranja
//!
//! Produto;Preço;Prioridade;Mínimo travado;Projeto;Tags;Imagem
//! Aluguel;1.200,00;5;;;casa, contas fixas;icone:casa
//! Viagem de fim de ano;1.800,00;0;275,37;;lazer;icone:aviao
//! Mão de obra;450,00;5;;Reforma do banheiro;casa;data:image/webp;base64,UklGR…
//! ```
//!
//! - A linha "Verba" é opcional; sem ela, a importação mantém a verba atual.
//! - As linhas "Projeto" (nome, prioridade e mínimo travado do projeto) vêm antes do cabeçalho
//!   dos produtos e são opcionais: um produto cuja coluna Projeto cita um projeto que não foi
//!   declarado cria esse projeto com prioridade 3.
//! - O cabeçalho é opcional. Depois dele (ou do primeiro produto) toda linha é um produto,
//!   mesmo que o nome seja "Verba" ou "Projeto".
//! - As linhas "Tag" (nome e cor) guardam as cores escolhidas para as tags; são opcionais.
//! - Prioridade vazia vira 3, mínimo vazio quer dizer sem trava, tags vêm separadas por vírgula.
//! - Imagem: `icone:<nome>` (um dos ícones da ferramenta) ou uma imagem pequena em `data:` URL.
//! - Também aceita vírgula ou tabulação como separador de colunas.
//!
//! Listas antigas, salvas em JSON por versões anteriores da ferramenta, ainda são lidas uma vez
//! para não se perderem; depois disso são guardadas em CSV.

use crate::distribuir::PRIORIDADE_MAX;
use crate::formato;
use crate::{imagem_valida, CorTag, Dados, Produto, Projeto, CORES, VERSAO_FORMATO};

pub const MARCA: &str = "polypus-verba";
const PRIORIDADE_PADRAO: u8 = 3;
const MAX_PRODUTOS: usize = 5000;
const CABECALHO: &str = "Produto;Preço;Prioridade;Mínimo travado;Projeto;Tags;Imagem";

// ---------- Tags ----------

/// "casa, Contas fixas,, casa" → ["casa", "Contas fixas"]: sem vazias e sem repetidas
/// (maiúsculas e acentos contam como iguais).
pub fn ler_tags(texto: &str) -> Vec<String> {
    let mut tags: Vec<String> = Vec::new();
    for t in texto.split(',') {
        let t = t.split_whitespace().collect::<Vec<_>>().join(" ");
        let t: String = t.chars().take(40).collect();
        if !t.is_empty() && !tags.iter().any(|x| chave(x) == chave(&t)) {
            tags.push(t);
        }
    }
    tags
}

// ---------- Exportar ----------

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

/// Na planilha o projeto é achado pelo nome: projeto sem nome ganha um e nomes repetidos
/// ganham um número, para que nada se misture ao ler de volta.
fn nomes_projetos(projetos: &[Projeto]) -> Vec<String> {
    let mut nomes: Vec<String> = Vec::new();
    for j in projetos {
        let base = if j.nome.trim().is_empty() { format!("Projeto {}", j.id) } else { j.nome.trim().to_string() };
        let mut nome = base.clone();
        let mut k = 2;
        while nomes.iter().any(|n| *n == nome) {
            nome = format!("{base} ({k})");
            k += 1;
        }
        nomes.push(nome);
    }
    nomes
}

/// CSV com BOM (para o Excel reconhecer os acentos) e quebras de linha do Windows.
pub fn para_csv(dados: &Dados) -> String {
    let mut s = String::from("\u{feff}");
    s += &format!("Verba;{}\r\n\r\n", formato::campo(dados.verba));
    let nomes = nomes_projetos(&dados.projetos);
    for (j, nome) in dados.projetos.iter().zip(&nomes) {
        let minimo = j.travado.map(formato::campo).unwrap_or_default();
        s += &format!("Projeto;{};{};{}\r\n", celula(nome), j.prioridade, minimo);
    }
    if !dados.projetos.is_empty() {
        s += "\r\n";
    }
    for c in &dados.cores_tags {
        s += &format!("Tag;{};{}\r\n", celula(&c.tag), c.cor);
    }
    if !dados.cores_tags.is_empty() {
        s += "\r\n";
    }
    s += CABECALHO;
    s += "\r\n";
    for p in &dados.produtos {
        let minimo = p.travado.map(formato::campo).unwrap_or_default();
        let projeto = p
            .projeto
            .and_then(|id| dados.projetos.iter().position(|j| j.id == id))
            .map(|k| nomes[k].as_str())
            .unwrap_or_default();
        s += &format!(
            "{};{};{};{};{};{};{}\r\n",
            celula(&p.nome),
            formato::campo(p.preco),
            p.prioridade,
            minimo,
            celula(projeto),
            celula(&p.tags.join(", ")),
            celula(p.imagem.as_deref().unwrap_or_default())
        );
    }
    s
}

// ---------- Importar ----------

/// Lê uma lista em CSV (ou em JSON, das versões antigas). Devolve a mensagem de erro em português.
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
        if texto.starts_with('{') || texto.starts_with('[') { (ler_json_antigo(texto)?, true) } else { ler_csv(texto)? };
    if dados.produtos.len() > MAX_PRODUTOS {
        return Err(format!("O arquivo tem {} produtos; o limite é {MAX_PRODUTOS}.", dados.produtos.len()));
    }
    Ok((dados, tem_verba))
}

const NAO_E_LISTA: &str = "Este arquivo não é uma lista do Distribuidor de verba.";

/// Listas salvas em JSON pelas versões anteriores (só leitura, para migrar).
fn ler_json_antigo(texto: &str) -> Result<Dados, String> {
    let valor: serde_json::Value =
        serde_json::from_str(texto).map_err(|_| "O arquivo JSON está corrompido ou incompleto.".to_string())?;
    let obj = valor.as_object().ok_or(NAO_E_LISTA)?;
    match obj.get("formato").and_then(|v| v.as_str()) {
        Some(MARCA) => {}
        Some(_) => return Err(NAO_E_LISTA.into()),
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

/// Minúsculas e sem acento, para comparar textos.
pub fn chave(s: &str) -> String {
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

fn prioridade(texto: &str, n: usize, de: &str) -> Result<u8, String> {
    match texto {
        "" => Ok(PRIORIDADE_PADRAO),
        t => t
            .parse::<u8>()
            .ok()
            .filter(|p| *p <= PRIORIDADE_MAX)
            .ok_or_else(|| format!("Linha {n}: a prioridade \"{t}\"{de} deve ser um número de 0 a 5.")),
    }
}

fn minimo(texto: &str, n: usize, de: &str) -> Result<Option<i64>, String> {
    match texto {
        "" => Ok(None),
        t => formato::ler_centavos_estrito(t).map(Some).ok_or_else(|| format!("Linha {n}: o mínimo \"{t}\"{de} não é um valor válido.")),
    }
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
    let mut viu_verba = false;
    // depois do cabeçalho (ou do primeiro produto) toda linha é produto
    let mut corpo = false;
    for (n, linha) in texto.lines().enumerate() {
        let n = n + 1;
        let c = celulas(linha, sep);
        if c.iter().all(|x| x.is_empty()) {
            continue;
        }
        let primeira = chave(&c[0]);
        let get = |i: usize| c.get(i).map(String::as_str).unwrap_or("");
        if !corpo && (primeira == "verba" || primeira.starts_with("verba ")) && get(2).is_empty() {
            if viu_verba {
                return Err(format!("Linha {n}: a verba aparece mais de uma vez."));
            }
            dados.verba = formato::ler_centavos_estrito(get(1))
                .ok_or_else(|| format!("Linha {n}: a verba \"{}\" não é um valor válido.", get(1)))?;
            viu_verba = true;
            continue;
        }
        if !corpo && primeira == "projeto" && !get(1).is_empty() {
            let nome = get(1).trim_start_matches('\'').to_string();
            if dados.projetos.iter().any(|j| j.nome == nome) {
                return Err(format!("Linha {n}: o projeto \"{nome}\" aparece mais de uma vez."));
            }
            let id = dados.projetos.len() as u32 + 1;
            let prioridade = prioridade(get(2), n, " do projeto")?;
            let travado = minimo(get(3), n, " do projeto")?;
            dados.projetos.push(Projeto { id, nome, prioridade, travado });
            continue;
        }
        if !corpo && primeira == "tag" && !get(1).is_empty() {
            let tag = get(1).trim_start_matches('\'').to_string();
            let cor = chave(get(2));
            if !CORES.contains(&cor.as_str()) {
                return Err(format!("Linha {n}: a cor \"{}\" da tag não existe. Use uma destas: {}.", get(2), CORES.join(", ")));
            }
            dados.cores_tags.push(CorTag { tag, cor });
            continue;
        }
        if !corpo && matches!(primeira.as_str(), "produto" | "nome" | "item") {
            corpo = true;
            continue; // cabeçalho
        }
        corpo = true;
        let nome = get(0).trim_start_matches('\'').to_string();
        let preco = match get(1) {
            "" => 0,
            t => formato::ler_centavos_estrito(t).ok_or_else(|| format!("Linha {n}: o preço \"{t}\" não é um valor válido."))?,
        };
        let prioridade = prioridade(get(2), n, "")?;
        let travado = minimo(get(3), n, "")?;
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
        let tags = ler_tags(get(5).trim_start_matches('\''));
        let imagem = match get(6) {
            "" => None,
            t => Some(imagem_valida(t).ok_or_else(|| format!("Linha {n}: a imagem não é um ícone da ferramenta nem uma imagem PNG, JPEG ou WebP."))?),
        };
        dados.produtos.push(Produto { id: 0, nome, preco, prioridade, travado, projeto, tags, imagem });
    }
    if dados.produtos.is_empty() && dados.projetos.is_empty() && !viu_verba {
        return Err("Não encontrei produtos nem verba no arquivo. Use as colunas Produto; Preço; Prioridade; Mínimo travado; Projeto; Tags; Imagem.".into());
    }
    Ok((dados, viu_verba))
}

#[cfg(test)]
mod testes {
    use super::*;

    fn exemplo() -> Dados {
        crate::exemplo_dados()
    }

    /// O que volta do CSV, já arrumado como a ferramenta guarda.
    fn volta(d: &Dados) -> Dados {
        ler(&para_csv(d)).map_err(|e| format!("{e}\n{}", para_csv(d))).unwrap().arrumar()
    }

    #[test]
    fn csv_guarda_tudo() {
        let mut d = exemplo();
        d.produtos[2].travado = Some(12345);
        d.produtos[0].nome = "Aluguel; \"casa\"".into();
        d.projetos[0].travado = Some(50000);
        assert_eq!(volta(&d), d);
    }

    #[test]
    fn nomes_que_parecem_palavras_chave() {
        let mut d = exemplo();
        d.produtos[0].nome = "Verba".into();
        d.produtos[1].nome = "Projeto".into();
        d.produtos[2].nome = "Produto".into();
        d.projetos[0].nome = "2027".into();
        assert_eq!(volta(&d), d);
    }

    #[test]
    fn projetos_sem_nome_ou_repetidos_nao_se_misturam() {
        let mut d = exemplo();
        d.projetos.push(Projeto { id: 2, nome: "Reforma do banheiro".into(), prioridade: 1, travado: None });
        d.projetos.push(Projeto { id: 3, nome: "".into(), prioridade: 4, travado: None });
        d.produtos[0].projeto = Some(2);
        d.produtos[1].projeto = Some(3);
        let v = volta(&d);
        assert_eq!(v.projetos.len(), 3);
        assert_eq!(v.projetos[1].nome, "Reforma do banheiro (2)");
        assert_eq!(v.projetos[2].nome, "Projeto 3");
        assert_eq!(v.produtos[0].projeto, Some(2));
        assert_eq!(v.produtos[1].projeto, Some(3));
        assert_eq!(v.produtos[11].projeto, Some(1));
    }

    #[test]
    fn projeto_vazio_e_produto_em_branco_sobrevivem() {
        let mut d = Dados { verba: 100, ..Default::default() };
        d.projetos.push(Projeto { id: 1, nome: "Novo".into(), prioridade: 3, travado: None });
        d.produtos.push(Produto { id: 1, prioridade: 3, ..Default::default() });
        let v = volta(&d);
        assert_eq!(v.projetos.len(), 1);
        assert_eq!(v.produtos.len(), 1);
        assert_eq!(v.produtos[0].nome, "");
    }

    #[test]
    fn cores_e_imagens_no_csv() {
        let mut d = exemplo();
        d.produtos[3].imagem = Some("data:image/jpeg;base64,/9j/4AAQSkZJRg==".into());
        let v = volta(&d);
        assert_eq!(v.cores_tags, d.cores_tags);
        assert_eq!(v.produtos[0].imagem.as_deref(), Some("icone:casa"));
        assert_eq!(v.produtos[3].imagem, d.produtos[3].imagem);
        assert!(ler("Tag;casa;furta-cor").unwrap_err().contains("não existe"));
        assert!(ler("Produto;Preço;P;M;Proj;Tags;Imagem\nA;1;2;;;;javascript:x").unwrap_err().contains("imagem"));
        // produto chamado "Tag" depois do cabeçalho continua produto
        let d = ler("Produto;Preço\nTag;10").unwrap();
        assert_eq!(d.produtos[0].nome, "Tag");
    }

    #[test]
    fn tags() {
        assert_eq!(ler_tags(" casa,  Contas   fixas,,Casa, "), ["casa", "Contas fixas"]);
        let d = ler("Produto;Preço;Prioridade;Mínimo;Projeto;Tags\nCafé;10;5;;;\"manhã; casa\", mercado").unwrap();
        assert_eq!(d.produtos[0].tags, ["manhã; casa", "mercado"]);
    }

    #[test]
    fn projeto_citado_so_na_coluna() {
        let d = ler("Produto;Preço\nTinta;80;4;;Pintura\nRolo;20;2;;Pintura").unwrap();
        assert_eq!(d.projetos.len(), 1);
        assert_eq!(d.projetos[0].nome, "Pintura");
        assert_eq!(d.produtos[1].projeto, Some(1));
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
        // planilha da versão anterior, sem a coluna Tags
        let d = ler("Verba;10\n\nProduto;Preço;Prioridade;Mínimo travado;Projeto\nA;1;2;;X").unwrap();
        assert_eq!(d.verba, 1000);
        assert!(d.produtos[0].tags.is_empty());
    }

    #[test]
    fn erros_com_numero_da_linha() {
        assert_eq!(ler("Produto;Preço;Prioridade\nA;10;9").unwrap_err(), "Linha 2: a prioridade \"9\" deve ser um número de 0 a 5.");
        assert_eq!(ler("A;dez;1").unwrap_err(), "Linha 1: o preço \"dez\" não é um valor válido.");
        assert_eq!(ler("Verba;abc").unwrap_err(), "Linha 1: a verba \"abc\" não é um valor válido.");
        assert_eq!(ler("Projeto;X;8").unwrap_err(), "Linha 1: a prioridade \"8\" do projeto deve ser um número de 0 a 5.");
    }

    #[test]
    fn le_listas_antigas_em_json() {
        assert!(ler(r#"{"versao":1,"verba":100,"produtos":[]}"#).is_ok());
        let d = ler(r#"{"formato":"polypus-verba","versao":2,"verba":5,"projetos":[{"id":1,"nome":"R"}],"produtos":[{"nome":"x","preco":1,"projeto":1}]}"#).unwrap();
        assert_eq!(d.produtos[0].projeto, Some(1));
        assert_eq!(ler(r#"{"formato":"outra-coisa","produtos":[]}"#).unwrap_err(), NAO_E_LISTA);
        assert!(ler("{quebrado").unwrap_err().contains("corrompido"));
        assert_eq!(ler("  ").unwrap_err(), "O arquivo está vazio.");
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
