//! Polypus · Hit Delights (distribuidor de verba por prioridade) — núcleo em Rust, compilado para WebAssembly.
//!
//! Toda a regra mora aqui: a lista de produtos, a leitura e a formatação de valores em reais,
//! o algoritmo de distribuição, as travas e o resumo que a tela mostra (já com os textos
//! prontos). O JavaScript da página só desenha a tela e guarda a lista, em CSV, no localStorage.
//! O CSV é o único formato: o mesmo texto serve para salvar, exportar e importar.
//!
//! **Projetos** são contêineres que juntam vários produtos. Na divisão, cada projeto entra como
//! um item só (preço = soma dos produtos dele, com a prioridade do projeto); o valor que ele
//! recebe é depois repartido entre os seus produtos pelo mesmo algoritmo, conforme a
//! prioridade de cada produto.
//!
//! **Tags** são etiquetas livres nos produtos ("casa", "lazer"…), cada uma com uma cor. Não
//! mudam a divisão: servem para filtrar e agrupar a lista e para ver quanto cada assunto recebe.
//!
//! Cada produto pode ter uma **imagem** ilustrativa: um dos ícones da ferramenta
//! (`icone:casa`) ou uma imagem enviada pela pessoa, já reduzida, como `data:` URL.
//!
//! A **ordem** dos produtos na lista é a ordem manual (dá para arrastar); a tela também pode
//! ordenar por nome, preço, prioridade ou valor recebido.

pub mod arquivo;
pub mod distribuir;
pub mod formato;

use distribuir::{distribuir, peso, Item, PRIORIDADE_MAX};
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

/// 2: projetos (contêineres de produtos).
pub const VERSAO_FORMATO: u32 = 2;
const PRIORIDADE_NOVO: u8 = 3;

fn json<T: Serialize>(v: &T) -> String {
    serde_json::to_string(v).unwrap_or_else(|_| "null".into())
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Produto {
    #[serde(default)]
    pub id: u32,
    #[serde(default)]
    pub nome: String,
    /// Centavos.
    #[serde(default)]
    pub preco: i64,
    #[serde(default)]
    pub prioridade: u8,
    /// Valor mínimo travado em centavos, ou `null` quando não há mínimo. O produto continua
    /// na divisão e pode receber mais, mas nunca menos que isso (salvo se a verba não cobrir
    /// a soma dos mínimos).
    #[serde(default)]
    pub travado: Option<i64>,
    /// Id do projeto a que o produto pertence, ou `null` para produto avulso.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub projeto: Option<u32>,
    /// Etiquetas livres, sem repetição.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tags: Vec<String>,
    /// Imagem ilustrativa: `icone:<nome>` ou `data:image/…;base64,…`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub imagem: Option<String>,
}

/// Cor escolhida para uma tag (as demais usam uma cor automática, sempre a mesma para o nome).
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct CorTag {
    pub tag: String,
    pub cor: String,
}

/// Cores possíveis para as tags (a tela traduz cada nome numa cor, nos temas claro e escuro).
pub const CORES: [&str; 10] = ["vermelho", "laranja", "amarelo", "verde", "turquesa", "azul", "roxo", "rosa", "marrom", "cinza"];

/// Cor automática de uma tag: sempre a mesma para o mesmo nome.
pub fn cor_padrao(tag: &str) -> &'static str {
    let h = arquivo::chave(tag).bytes().fold(2166136261u32, |h, b| (h ^ b as u32).wrapping_mul(16777619));
    CORES[h as usize % CORES.len()]
}

/// Aceita só ícone da ferramenta ou imagem PNG/JPEG/WebP em base64, de até ~150 KB.
pub fn imagem_valida(texto: &str) -> Option<String> {
    let t = texto.trim();
    if let Some(nome) = t.strip_prefix("icone:") {
        let ok = !nome.is_empty() && nome.len() <= 40 && nome.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
        return ok.then(|| t.to_string());
    }
    let dados = ["data:image/png;base64,", "data:image/jpeg;base64,", "data:image/webp;base64,"].iter().find_map(|p| t.strip_prefix(p))?;
    let ok = !dados.is_empty()
        && dados.len() <= 200_000
        && dados.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'+' || b == b'/' || b == b'=');
    ok.then(|| t.to_string())
}

/// Contêiner que junta vários produtos num só projeto. Entra na divisão como um item só, com a
/// sua própria prioridade e, se travado, o seu próprio mínimo.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Projeto {
    #[serde(default)]
    pub id: u32,
    #[serde(default)]
    pub nome: String,
    #[serde(default)]
    pub prioridade: u8,
    /// Mínimo travado do projeto inteiro, em centavos.
    #[serde(default)]
    pub travado: Option<i64>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Dados {
    /// Marca que identifica o arquivo como uma lista do Hit Delights.
    #[serde(default)]
    pub formato: String,
    #[serde(default)]
    pub versao: u32,
    /// Centavos.
    #[serde(default)]
    pub verba: i64,
    #[serde(default)]
    pub projetos: Vec<Projeto>,
    #[serde(default)]
    pub produtos: Vec<Produto>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub cores_tags: Vec<CorTag>,
}

impl Dados {
    /// Corrige valores fora da faixa e refaz os ids (1, 2, 3…). Produtos que apontam para um
    /// projeto que não existe viram avulsos.
    pub(crate) fn arrumar(mut self) -> Dados {
        self.formato = arquivo::MARCA.into();
        self.versao = VERSAO_FORMATO;
        self.verba = self.verba.clamp(0, formato::LIMITE);
        let mut novos_ids = std::collections::HashMap::new();
        for (k, j) in self.projetos.iter_mut().enumerate() {
            novos_ids.entry(j.id).or_insert(k as u32 + 1);
            j.id = k as u32 + 1;
            j.prioridade = j.prioridade.min(PRIORIDADE_MAX);
            j.travado = j.travado.filter(|t| *t >= 0).map(|t| t.min(formato::LIMITE));
        }
        for (k, p) in self.produtos.iter_mut().enumerate() {
            p.projeto = p.projeto.and_then(|j| novos_ids.get(&j).copied());
            p.id = k as u32 + 1;
            p.preco = p.preco.clamp(0, formato::LIMITE);
            p.prioridade = p.prioridade.min(PRIORIDADE_MAX);
            p.travado = p.travado.filter(|t| *t >= 0).map(|t| t.min(formato::LIMITE));
            p.tags = arquivo::ler_tags(&p.tags.join(","));
            p.imagem = p.imagem.as_deref().and_then(imagem_valida);
        }
        // cores: só de tags em uso, só cores conhecidas, uma por tag
        let em_uso: Vec<String> = self.produtos.iter().flat_map(|p| p.tags.iter().map(|t| arquivo::chave(t))).collect();
        let mut cores: Vec<CorTag> = Vec::new();
        for c in std::mem::take(&mut self.cores_tags) {
            let k = arquivo::chave(&c.tag);
            if CORES.contains(&c.cor.as_str()) && em_uso.contains(&k) && !cores.iter().any(|x| arquivo::chave(&x.tag) == k) {
                cores.push(c);
            }
        }
        self.cores_tags = cores;
        self
    }
}

fn exemplo_dados() -> Dados {
    let p = |nome: &str, preco: i64, prioridade: u8, tags: &str| Produto {
        id: 0,
        nome: nome.into(),
        preco,
        prioridade,
        travado: None,
        projeto: None,
        tags: arquivo::ler_tags(tags),
        imagem: None,
    };
    let com = |icone: &str, p: Produto| Produto { imagem: Some(format!("icone:{icone}")), ..p };
    let r = |nome: &str, preco: i64, prioridade: u8, tags: &str| Produto { projeto: Some(1), ..p(nome, preco, prioridade, tags) };
    Dados {
        formato: String::new(),
        versao: VERSAO_FORMATO,
        verba: 250000,
        produtos: vec![
            com("celular", p("Celular novo", 120000, 5, "pessoal, trabalho")),
            com("oculos", p("Óculos de grau", 18000, 5, "saúde")),
            com("mesa", p("Cadeira de escritório", 65000, 4, "casa, trabalho")),
            com("remedio", p("Kit de primeiros socorros", 9000, 4, "casa, saúde")),
            com("mochila", p("Mochila para o notebook", 11000, 3, "trabalho")),
            com("tenis", p("Tênis de corrida", 42000, 2, "saúde, pessoal")),
            com("fone", p("Fone de ouvido", 25000, 2, "pessoal")),
            com("jogo", p("Jogo de videogame", 5590, 1, "lazer")),
            com("aviao", p("Viagem de fim de ano", 180000, 0, "lazer")),
            com("piso", r("Piso do banheiro", 32000, 4, "casa")),
            com("ferramentas", r("Mão de obra", 45000, 5, "casa")),
            com("torneira", r("Louças e metais", 18000, 2, "casa")),
        ],
        projetos: vec![Projeto { id: 1, nome: "Reforma do banheiro".into(), prioridade: 3, travado: None }],
        cores_tags: vec![
            CorTag { tag: "casa".into(), cor: "azul".into() },
            CorTag { tag: "trabalho".into(), cor: "cinza".into() },
            CorTag { tag: "saúde".into(), cor: "verde".into() },
            CorTag { tag: "lazer".into(), cor: "laranja".into() },
            CorTag { tag: "pessoal".into(), cor: "roxo".into() },
        ],
    }
    .arrumar()
}

// ---------- O que a tela recebe ----------

#[derive(Serialize)]
struct ProdutoCampo<'a> {
    id: u32,
    nome: &'a str,
    preco_campo: String,
    prioridade: u8,
    travado: bool,
    /// Id do projeto, ou `null` para produto avulso.
    projeto: Option<u32>,
    tags: &'a [String],
    /// Tags como aparecem no campo ("casa, lazer").
    tags_campo: String,
    imagem: Option<&'a str>,
}

#[derive(Serialize)]
struct TagCampo {
    tag: String,
    produtos: usize,
    cor: String,
    /// A cor foi escolhida pela pessoa (senão é a automática).
    escolhida: bool,
}

#[derive(Serialize)]
struct ProjetoCampo<'a> {
    id: u32,
    nome: &'a str,
    prioridade: u8,
    travado: bool,
    /// Quantos produtos o projeto tem.
    total_produtos: usize,
    /// Soma dos preços, já formatada.
    total: String,
}

#[derive(Serialize)]
struct Peso {
    prioridade: u8,
    peso: i64,
}

#[derive(Serialize)]
struct ItemVista {
    id: u32,
    /// `true` quando o item é um projeto; os produtos dele vêm em `itens`.
    projeto: bool,
    prioridade: u8,
    nome: String,
    alocado: String,
    #[serde(skip)]
    centavos: i64,
    preco: String,
    /// 0 a 1, para a largura da barra.
    fracao: f64,
    /// "travado", "ok" ou "parcial".
    estado: &'static str,
    /// Onde fica o mínimo travado na barra (0 a 1), se houver.
    marca_minimo: Option<f64>,
    etiqueta: String,
    travado: bool,
    rotulo_trava: String,
    /// Produtos de dentro de um projeto (vazio para produto avulso).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    itens: Vec<ItemVista>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    tags: Vec<String>,
    /// Na visão por tag: o projeto de onde o produto vem.
    #[serde(skip_serializing_if = "Option::is_none")]
    grupo: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    imagem: Option<String>,
    /// Para ordenar: posição na lista (ordem manual) e preço em centavos.
    #[serde(skip)]
    posicao: usize,
    #[serde(skip)]
    preco_c: i64,
}

/// Um grupo da visão por tag.
#[derive(Serialize)]
struct GrupoTag {
    /// `null` para os produtos sem tag.
    tag: Option<String>,
    soma: String,
    fracao: f64,
    itens: Vec<ItemVista>,
}

#[derive(Serialize)]
struct Faixa {
    prioridade: u8,
    peso: i64,
    soma: String,
    itens: Vec<ItemVista>,
}

#[derive(Serialize)]
struct Resultado {
    vazio: bool,
    necessario: String,
    travado: String,
    distribuido: String,
    sobra_rotulo: &'static str,
    sobra: String,
    /// Porcentagens (0 a 100) da barra geral.
    barra_travado: f64,
    barra_livre: f64,
    barra_rotulo: String,
    aviso: Option<String>,
    faixas: Vec<Faixa>,
    /// A mesma distribuição agrupada por tag (um produto com duas tags aparece nas duas).
    por_tag: Vec<GrupoTag>,
}

/// A lista de produtos e a verba de uma pessoa.
#[wasm_bindgen]
pub struct Distribuidor {
    dados: Dados,
}

#[wasm_bindgen]
impl Distribuidor {
    /// Lista vazia, sem verba.
    #[wasm_bindgen(constructor)]
    pub fn new() -> Distribuidor {
        Distribuidor { dados: Dados::default().arrumar() }
    }

    /// Lista de exemplo, para a primeira visita.
    pub fn exemplo() -> Distribuidor {
        Distribuidor { dados: exemplo_dados() }
    }

    /// Abre a lista salva no navegador (CSV; listas antigas em JSON também são lidas).
    pub fn carregar(texto: &str) -> Result<Distribuidor, JsError> {
        let dados = arquivo::ler(texto).map_err(|e| JsError::new(&e))?;
        Ok(Distribuidor { dados: dados.arrumar() })
    }

    /// A lista inteira em CSV (separado por `;`, valores em reais): é o que fica salvo no
    /// navegador e o que se baixa como `.csv`.
    pub fn exportar(&self) -> String {
        arquivo::para_csv(&self.dados)
    }

    /// Lê uma planilha CSV escolhida pela pessoa e devolve a lista nova. Se o arquivo não traz a verba (planilha feita à mão), mantém a verba atual.
    /// Valida tudo e devolve uma mensagem em português dizendo o que está errado.
    pub fn importar(&self, texto: &str) -> Result<Distribuidor, JsError> {
        self.importar_texto(texto).map_err(|e| JsError::new(&e))
    }

    /// Uma frase sobre a lista, para confirmar a importação: "9 produtos, verba de R$ 2.500,00".
    pub fn resumo(&self) -> String {
        let n = self.dados.produtos.len();
        let travados = self.dados.produtos.iter().filter(|p| p.travado.is_some()).count();
        let mut s = match n {
            0 => "nenhum produto".to_string(),
            1 => "1 produto".to_string(),
            n => format!("{n} produtos"),
        };
        match travados {
            0 => {}
            1 => s += " (1 com mínimo travado)",
            t => s += &format!(" ({t} com mínimo travado)"),
        }
        match self.dados.projetos.len() {
            0 => {}
            1 => s += ", 1 projeto",
            j => s += &format!(", {j} projetos"),
        }
        s + &format!(", verba de {}", formato::moeda(self.dados.verba))
    }

    // ---------- Verba ----------

    /// Verba como aparece no campo ("2.500,00"), ou vazio.
    pub fn verba_campo(&self) -> String {
        if self.dados.verba > 0 { formato::campo(self.dados.verba) } else { String::new() }
    }

    pub fn definir_verba(&mut self, texto: &str) {
        self.dados.verba = formato::ler_centavos(texto);
    }

    /// Soma (ou tira, se negativo) centavos à verba; usado pelo Caminho das finanças para levar a
    /// sobra do período. Em f64 para o JavaScript passar um número comum, não BigInt.
    pub fn somar_verba(&mut self, centavos: f64) {
        if centavos.is_finite() {
            let c = centavos.round() as i64;
            self.dados.verba = (self.dados.verba + c).clamp(0, formato::LIMITE);
        }
    }

    /// A verba em centavos (f64 para o JavaScript).
    pub fn verba_centavos(&self) -> f64 {
        self.dados.verba as f64
    }

    // ---------- Produtos ----------

    /// Pesos de cada prioridade, da maior para a menor (JSON `[{prioridade, peso}]`).
    pub fn pesos(&self) -> String {
        json(&(0..=PRIORIDADE_MAX).rev().map(|p| Peso { prioridade: p, peso: peso(p) }).collect::<Vec<_>>())
    }

    /// Produtos na ordem em que foram cadastrados, prontos para os campos.
    pub fn produtos(&self) -> String {
        json(
            &self
                .dados
                .produtos
                .iter()
                .map(|p| ProdutoCampo {
                    id: p.id,
                    nome: &p.nome,
                    preco_campo: if p.preco > 0 { formato::campo(p.preco) } else { String::new() },
                    prioridade: p.prioridade,
                    travado: p.travado.is_some(),
                    projeto: p.projeto,
                    tags: &p.tags,
                    tags_campo: p.tags.join(", "),
                    imagem: p.imagem.as_deref(),
                })
                .collect::<Vec<_>>(),
        )
    }

    pub fn total_produtos(&self) -> usize {
        self.dados.produtos.len()
    }

    /// Acrescenta um produto vazio (prioridade 3). Devolve o id.
    pub fn adicionar(&mut self) -> u32 {
        let id = self.dados.produtos.iter().map(|p| p.id).max().unwrap_or(0) + 1;
        self.dados.produtos.push(Produto { id, prioridade: PRIORIDADE_NOVO, ..Default::default() });
        id
    }

    /// Produto novo num lugar escolhido da lista. Com `alvo` (um produto), entra logo depois
    /// dele (ou antes, com `depois` falso), no mesmo projeto. Sem `alvo` (0), entra no fim do
    /// projeto `projeto` (0 = avulsos). Devolve o id.
    pub fn adicionar_em(&mut self, alvo: u32, depois: bool, projeto: u32) -> u32 {
        let id = self.adicionar();
        let projeto = self.dados.produtos.iter().find(|p| p.id == alvo).map(|p| p.projeto.unwrap_or(0)).unwrap_or(projeto);
        if alvo != 0 && self.dados.produtos.iter().any(|p| p.id == alvo) {
            self.mover(id, alvo, depois, projeto);
        } else {
            let ultimo = self.ultimo_do_grupo(self.projeto_valido(projeto), id);
            self.mover(id, ultimo, true, projeto);
        }
        id
    }

    /// Leva vários produtos (`ids` em JSON, ex.: `[3,5]`) para o fim do projeto `projeto`
    /// (0 = avulsos), na ordem em que estão na lista. Com `copiar`, os originais ficam onde
    /// estão e entram cópias, sem o mínimo travado (senão o mesmo dinheiro ficaria preso duas
    /// vezes). Devolve os ids que ficaram no destino (JSON).
    pub fn levar(&mut self, ids: &str, projeto: u32, copiar: bool) -> String {
        json(&self.levar_ids(&ler_ids(ids), projeto, copiar))
    }

    /// Projeto novo com os produtos escolhidos (recortados ou duplicados, como em `levar`). O
    /// projeto começa com a maior prioridade entre eles. Devolve o id do projeto.
    pub fn projeto_com(&mut self, ids: &str, nome: &str, copiar: bool) -> u32 {
        let ids = ler_ids(ids);
        let prioridade = self.dados.produtos.iter().filter(|p| ids.contains(&p.id)).map(|p| p.prioridade).max();
        let j = self.adicionar_projeto();
        if let Some(pj) = self.projeto(j) {
            pj.nome = nome.trim().to_string();
            if let Some(pr) = prioridade {
                pj.prioridade = pr;
            }
        }
        self.levar_ids(&ids, j, copiar);
        j
    }

    pub fn remover(&mut self, id: u32) {
        self.dados.produtos.retain(|p| p.id != id);
    }

    pub fn definir_nome(&mut self, id: u32, nome: &str) {
        if let Some(p) = self.produto(id) {
            p.nome = nome.to_string();
        }
    }

    pub fn definir_preco(&mut self, id: u32, texto: &str) {
        if let Some(p) = self.produto(id) {
            p.preco = formato::ler_centavos(texto);
        }
    }

    /// Preço como deve aparecer no campo depois de sair dele ("1.234,56").
    pub fn preco_campo(&self, id: u32) -> String {
        self.dados
            .produtos
            .iter()
            .find(|p| p.id == id && p.preco > 0)
            .map(|p| formato::campo(p.preco))
            .unwrap_or_default()
    }

    /// Tags separadas por vírgula ("casa, lazer").
    pub fn definir_tags(&mut self, id: u32, texto: &str) {
        if let Some(p) = self.produto(id) {
            p.tags = arquivo::ler_tags(texto);
        }
    }

    /// Todas as tags em uso, em ordem alfabética, com quantos produtos têm cada uma (JSON).
    pub fn tags(&self) -> String {
        json(
            &self
                .contar_tags()
                .into_iter()
                .map(|(tag, produtos)| {
                    let escolhida = self.cor_escolhida(&tag);
                    TagCampo { cor: escolhida.clone().unwrap_or_else(|| cor_padrao(&tag).to_string()), escolhida: escolhida.is_some(), tag, produtos }
                })
                .collect::<Vec<_>>(),
        )
    }

    /// Nomes das cores possíveis para as tags (JSON).
    pub fn cores(&self) -> String {
        json(&CORES)
    }

    /// Escolhe a cor de uma tag; uma cor desconhecida (ou vazia) volta para a automática.
    pub fn definir_cor_tag(&mut self, tag: &str, cor: &str) {
        let k = arquivo::chave(tag);
        self.dados.cores_tags.retain(|c| arquivo::chave(&c.tag) != k);
        if CORES.contains(&cor) {
            self.dados.cores_tags.push(CorTag { tag: tag.trim().to_string(), cor: cor.to_string() });
        }
    }

    /// Troca o nome de uma tag em todos os produtos. Se o novo nome já existe, as duas viram uma.
    pub fn renomear_tag(&mut self, antiga: &str, nova: &str) {
        let nova = arquivo::ler_tags(nova).into_iter().next();
        let Some(nova) = nova else { return };
        let k = arquivo::chave(antiga);
        for p in &mut self.dados.produtos {
            if p.tags.iter().any(|t| arquivo::chave(t) == k) {
                let tags: Vec<String> = p.tags.iter().map(|t| if arquivo::chave(t) == k { nova.clone() } else { t.clone() }).collect();
                p.tags = arquivo::ler_tags(&tags.join(","));
            }
        }
        let kn = arquivo::chave(&nova);
        let cor_antiga = self.dados.cores_tags.iter().find(|c| arquivo::chave(&c.tag) == k).map(|c| c.cor.clone());
        self.dados.cores_tags.retain(|c| arquivo::chave(&c.tag) != k);
        if let Some(cor) = cor_antiga {
            if !self.dados.cores_tags.iter().any(|c| arquivo::chave(&c.tag) == kn) {
                self.dados.cores_tags.push(CorTag { tag: nova, cor });
            }
        }
    }

    /// Tira a tag de todos os produtos.
    pub fn apagar_tag(&mut self, tag: &str) {
        let k = arquivo::chave(tag);
        for p in &mut self.dados.produtos {
            p.tags.retain(|t| arquivo::chave(t) != k);
        }
        self.dados.cores_tags.retain(|c| arquivo::chave(&c.tag) != k);
    }

    /// Define a imagem do produto (`icone:nome` ou `data:image/…`); texto vazio tira a imagem.
    /// Devolve `false` se a imagem não for aceita.
    pub fn definir_imagem(&mut self, id: u32, imagem: &str) -> bool {
        let nova = if imagem.trim().is_empty() { Some(None) } else { imagem_valida(imagem).map(Some) };
        match (nova, self.produto(id)) {
            (Some(v), Some(p)) => {
                p.imagem = v;
                true
            }
            _ => false,
        }
    }

    /// Move o produto para antes (ou depois) do produto `alvo` e o põe no `projeto` dado
    /// (0 = avulso). Com `alvo` = 0, vai para o fim. É assim que a ordem manual muda.
    pub fn mover(&mut self, id: u32, alvo: u32, depois: bool, projeto: u32) {
        let Some(de) = self.dados.produtos.iter().position(|p| p.id == id) else { return };
        let projeto = Some(projeto).filter(|j| self.dados.projetos.iter().any(|x| x.id == *j));
        let mut p = self.dados.produtos.remove(de);
        p.projeto = projeto;
        let para = match self.dados.produtos.iter().position(|q| q.id == alvo) {
            Some(k) if depois => k + 1,
            Some(k) => k,
            None => self.dados.produtos.len(),
        };
        self.dados.produtos.insert(para, p);
    }

    /// Ids dos produtos na ordem pedida ("manual", "nome", "preco", "prioridade" ou "valor").
    pub fn ordem_produtos(&self, ordem: &str) -> String {
        let valores = self.calcular().produtos;
        let mut ps: Vec<(usize, &Produto)> = self.dados.produtos.iter().enumerate().collect();
        let valor = |id: u32| valores.iter().find(|(i, _)| *i == id).map(|(_, v)| *v).unwrap_or(0);
        ps.sort_by(|(ia, a), (ib, b)| comparar(ordem, (&a.nome, a.preco, a.prioridade, valor(a.id), *ia), (&b.nome, b.preco, b.prioridade, valor(b.id), *ib)));
        json(&ps.iter().map(|(_, p)| p.id).collect::<Vec<_>>())
    }

    pub fn definir_prioridade(&mut self, id: u32, prioridade: u8) {
        if let Some(p) = self.produto(id) {
            p.prioridade = prioridade.min(PRIORIDADE_MAX);
        }
    }

    /// Travar guarda o valor que o produto recebe agora como mínimo garantido: ele continua na
    /// divisão e pode receber mais, mas não cai abaixo disso se as prioridades mudarem ou a
    /// verba diminuir. Destravar tira o mínimo.
    pub fn alternar_trava(&mut self, id: u32) {
        let atual = self.alocacao().into_iter().find(|(i, _)| *i == id).map(|(_, v)| v).unwrap_or(0);
        if let Some(p) = self.produto(id) {
            p.travado = if p.travado.is_some() { None } else { Some(atual) };
        }
    }

    pub fn destravar_todos(&mut self) {
        self.dados.produtos.iter_mut().for_each(|p| p.travado = None);
        self.dados.projetos.iter_mut().for_each(|j| j.travado = None);
    }

    pub fn limpar(&mut self) {
        self.dados.produtos.clear();
        self.dados.projetos.clear();
    }

    // ---------- Projetos (contêineres de produtos) ----------

    /// Projetos na ordem em que foram criados, prontos para os campos (JSON).
    pub fn projetos(&self) -> String {
        json(
            &self
                .dados
                .projetos
                .iter()
                .map(|j| {
                    let dentro: Vec<&Produto> = self.dados.produtos.iter().filter(|p| p.projeto == Some(j.id)).collect();
                    ProjetoCampo {
                        id: j.id,
                        nome: &j.nome,
                        prioridade: j.prioridade,
                        travado: j.travado.is_some(),
                        total_produtos: dentro.len(),
                        total: formato::moeda(dentro.iter().map(|p| p.preco).sum()),
                    }
                })
                .collect::<Vec<_>>(),
        )
    }

    pub fn total_projetos(&self) -> usize {
        self.dados.projetos.len()
    }

    /// Cria um projeto vazio (prioridade 3). Devolve o id.
    pub fn adicionar_projeto(&mut self) -> u32 {
        let id = self.dados.projetos.iter().map(|j| j.id).max().unwrap_or(0) + 1;
        self.dados.projetos.push(Projeto { id, prioridade: PRIORIDADE_NOVO, ..Default::default() });
        id
    }

    /// Desfaz o projeto. Com `apagar_produtos`, apaga também os produtos dele; senão eles
    /// continuam na lista como avulsos.
    pub fn remover_projeto(&mut self, id: u32, apagar_produtos: bool) {
        self.dados.projetos.retain(|j| j.id != id);
        if apagar_produtos {
            self.dados.produtos.retain(|p| p.projeto != Some(id));
        } else {
            self.dados.produtos.iter_mut().filter(|p| p.projeto == Some(id)).for_each(|p| p.projeto = None);
        }
    }

    pub fn definir_nome_projeto(&mut self, id: u32, nome: &str) {
        if let Some(j) = self.projeto(id) {
            j.nome = nome.to_string();
        }
    }

    pub fn definir_prioridade_projeto(&mut self, id: u32, prioridade: u8) {
        if let Some(j) = self.projeto(id) {
            j.prioridade = prioridade.min(PRIORIDADE_MAX);
        }
    }

    /// Põe o produto dentro de um projeto (`projeto` = 0 o deixa avulso). Um mínimo travado do
    /// produto passa a valer dentro do novo projeto.
    pub fn definir_projeto(&mut self, produto: u32, projeto: u32) {
        let projeto = Some(projeto).filter(|j| self.dados.projetos.iter().any(|x| x.id == *j));
        if let Some(p) = self.produto(produto) {
            p.projeto = projeto;
        }
    }

    /// Como `alternar_trava`, para o projeto inteiro: guarda o valor que o projeto recebe agora
    /// como mínimo garantido.
    pub fn alternar_trava_projeto(&mut self, id: u32) {
        let atual = self.calcular().projetos.into_iter().find(|(i, _)| *i == id).map(|(_, v)| v).unwrap_or(0);
        if let Some(j) = self.projeto(id) {
            j.travado = if j.travado.is_some() { None } else { Some(atual) };
        }
    }

    pub fn restaurar_exemplo(&mut self) {
        self.dados = exemplo_dados();
    }

    // ---------- Resultado ----------

    /// Tudo o que o painel de resultado mostra, com os textos prontos (JSON), com os itens de
    /// cada grupo na ordem pedida (veja `ordem_produtos`).
    pub fn resultado(&self, ordem: &str) -> String {
        let mut r = self.montar_resultado();
        for f in &mut r.faixas {
            ordenar(&mut f.itens, ordem);
        }
        for g in &mut r.por_tag {
            ordenar(&mut g.itens, ordem);
        }
        json(&r)
    }
}

impl Default for Distribuidor {
    fn default() -> Self {
        Self::new()
    }
}

/// Resultado do cálculo em dois níveis: primeiro entre avulsos e projetos, depois dentro de
/// cada projeto.
struct Calculo {
    /// (id do produto, centavos) de cada produto com preço.
    produtos: Vec<(u32, i64)>,
    /// (id do projeto, centavos) de cada projeto com algum produto com preço.
    projetos: Vec<(u32, i64)>,
    /// Mínimo efetivo de cada projeto (o dele ou a soma dos mínimos de dentro, o maior).
    pisos_projetos: Vec<(u32, i64)>,
    /// Parte da verba garantida por mínimos travados.
    garantido: i64,
    restante: i64,
    soma_minimos: i64,
    minimo_cortado: bool,
}

fn item(p: &Produto) -> Item {
    Item { preco: p.preco, prioridade: p.prioridade, minimo: p.travado }
}

/// `[3,5]` → ids; texto inválido vira lista vazia.
fn ler_ids(texto: &str) -> Vec<u32> {
    serde_json::from_str::<Vec<u32>>(texto).unwrap_or_default()
}

impl Distribuidor {
    fn projeto_valido(&self, projeto: u32) -> Option<u32> {
        Some(projeto).filter(|j| self.dados.projetos.iter().any(|x| x.id == *j))
    }

    /// Id do último produto do grupo (projeto ou avulsos), sem contar `exceto`; 0 se vazio.
    fn ultimo_do_grupo(&self, grupo: Option<u32>, exceto: u32) -> u32 {
        self.dados.produtos.iter().rev().find(|p| p.projeto == grupo && p.id != exceto).map(|p| p.id).unwrap_or(0)
    }

    fn levar_ids(&mut self, ids: &[u32], projeto: u32, copiar: bool) -> Vec<u32> {
        let destino = self.projeto_valido(projeto);
        let escolhidos: Vec<Produto> = self.dados.produtos.iter().filter(|p| ids.contains(&p.id)).cloned().collect();
        if escolhidos.is_empty() {
            return Vec::new();
        }
        let mut prox = self.dados.produtos.iter().map(|p| p.id).max().unwrap_or(0) + 1;
        let novos: Vec<Produto> = escolhidos
            .into_iter()
            .map(|p| {
                if copiar {
                    let c = Produto { id: prox, projeto: destino, travado: None, ..p };
                    prox += 1;
                    c
                } else {
                    Produto { projeto: destino, ..p }
                }
            })
            .collect();
        if !copiar {
            self.dados.produtos.retain(|p| !ids.contains(&p.id));
        }
        // entram depois do último produto do destino (ou no fim da lista)
        let pos = self.dados.produtos.iter().rposition(|p| p.projeto == destino).map(|k| k + 1).unwrap_or(self.dados.produtos.len());
        let saida: Vec<u32> = novos.iter().map(|p| p.id).collect();
        self.dados.produtos.splice(pos..pos, novos);
        saida
    }

    fn importar_texto(&self, texto: &str) -> Result<Distribuidor, String> {
        let (mut dados, tem_verba) = arquivo::ler_com_verba(texto)?;
        if !tem_verba {
            dados.verba = self.dados.verba;
        }
        Ok(Distribuidor { dados: dados.arrumar() })
    }

    /// (tag, quantos produtos) em ordem alfabética; a grafia é a do primeiro produto que a usa.
    fn contar_tags(&self) -> Vec<(String, usize)> {
        let mut tags: Vec<(String, usize)> = Vec::new();
        for t in self.dados.produtos.iter().flat_map(|p| &p.tags) {
            match tags.iter_mut().find(|(x, _)| arquivo::chave(x) == arquivo::chave(t)) {
                Some((_, n)) => *n += 1,
                None => tags.push((t.clone(), 1)),
            }
        }
        tags.sort_by_key(|(t, _)| arquivo::chave(t));
        tags
    }

    fn cor_escolhida(&self, tag: &str) -> Option<String> {
        let k = arquivo::chave(tag);
        self.dados.cores_tags.iter().find(|c| arquivo::chave(&c.tag) == k).map(|c| c.cor.clone())
    }

    fn produto(&mut self, id: u32) -> Option<&mut Produto> {
        self.dados.produtos.iter_mut().find(|p| p.id == id)
    }

    fn projeto(&mut self, id: u32) -> Option<&mut Projeto> {
        self.dados.projetos.iter_mut().find(|j| j.id == id)
    }

    fn validos(&self) -> Vec<&Produto> {
        self.dados.produtos.iter().filter(|p| p.preco > 0).collect()
    }

    /// Produtos avulsos com preço, e cada projeto com os seus produtos com preço (projetos sem
    /// nenhum produto com preço ficam de fora).
    fn grupos(&self) -> (Vec<&Produto>, Vec<(&Projeto, Vec<&Produto>)>) {
        let validos = self.validos();
        let avulsos = validos.iter().copied().filter(|p| p.projeto.is_none()).collect();
        let projetos = self
            .dados
            .projetos
            .iter()
            .map(|j| (j, validos.iter().copied().filter(|p| p.projeto == Some(j.id)).collect::<Vec<_>>()))
            .filter(|(_, ps)| !ps.is_empty())
            .collect();
        (avulsos, projetos)
    }

    fn calcular(&self) -> Calculo {
        let (avulsos, projetos) = self.grupos();
        // primeiro nível: cada avulso e cada projeto como um item só
        let mut topo: Vec<Item> = avulsos.iter().map(|p| item(p)).collect();
        for (j, ps) in &projetos {
            let preco: i64 = ps.iter().map(|p| p.preco).sum();
            let de_dentro: i64 = ps.iter().map(|p| item(p).piso()).sum();
            // o projeto nunca pode receber menos que os mínimos dos produtos de dentro
            let minimo = match (j.travado, de_dentro) {
                (None, 0) => None,
                (t, m) => Some(t.unwrap_or(0).max(m)),
            };
            topo.push(Item { preco, prioridade: j.prioridade, minimo });
        }
        let d = distribuir(self.dados.verba, &topo);
        let garantido = topo.iter().zip(&d.alocado).map(|(i, a)| i.piso().min(*a)).sum();

        let mut c = Calculo {
            produtos: avulsos.iter().map(|p| p.id).zip(d.alocado.iter().copied()).collect(),
            projetos: Vec::new(),
            pisos_projetos: Vec::new(),
            garantido,
            restante: d.restante,
            soma_minimos: d.soma_minimos,
            minimo_cortado: d.minimo_cortado,
        };
        // segundo nível: o valor de cada projeto dividido entre os produtos dele
        for (((j, ps), &valor), it) in projetos.iter().zip(&d.alocado[avulsos.len()..]).zip(&topo[avulsos.len()..]) {
            let internos: Vec<Item> = ps.iter().map(|p| item(p)).collect();
            let di = distribuir(valor, &internos);
            c.minimo_cortado |= di.minimo_cortado;
            c.produtos.extend(ps.iter().map(|p| p.id).zip(di.alocado));
            c.projetos.push((j.id, valor));
            c.pisos_projetos.push((j.id, it.piso()));
        }
        c
    }

    /// (id, centavos) de cada produto com preço.
    fn alocacao(&self) -> Vec<(u32, i64)> {
        self.calcular().produtos
    }

    fn montar_resultado(&self) -> Resultado {
        let validos = self.validos();
        let c = self.calcular();
        let valor_de = |id: u32| c.produtos.iter().find(|(i, _)| *i == id).map(|(_, v)| *v).unwrap_or(0);
        let posicao = |id: u32| self.dados.produtos.iter().position(|p| p.id == id).unwrap_or(usize::MAX);

        let necessario: i64 = validos.iter().map(|p| p.preco).sum();
        let distribuido: i64 = c.produtos.iter().map(|(_, v)| v).sum();
        let garantido = c.garantido;
        let falta = (necessario - distribuido).max(0);
        let pct = |v: i64| if necessario > 0 { v as f64 / necessario as f64 * 100.0 } else { 0.0 };
        let (pl, pa) = (pct(garantido), pct(distribuido - garantido));

        let aviso = c.minimo_cortado.then(|| {
            format!(
                "A verba ({}) é menor que a soma dos mínimos travados ({}). Os mínimos foram reduzidos na mesma proporção e os demais produtos ficaram sem verba. Aumente a verba ou destrave algum produto.",
                formato::moeda(self.dados.verba),
                formato::moeda(c.soma_minimos)
            )
        });

        let vista_produto = |p: &Produto| {
            let mut v = vista(p.id, false, p.prioridade, &p.nome, p.preco, valor_de(p.id), p.travado.map(|m| m.clamp(0, p.preco)), p.travado.is_some(), Vec::new());
            v.tags = p.tags.clone();
            v.imagem = p.imagem.clone();
            v.posicao = posicao(p.id);
            v
        };
        let por_tag = self.agrupar_por_tag(&validos, &vista_produto);

        let (avulsos, projetos) = self.grupos();
        // (prioridade, preço, item) de cada entrada do primeiro nível
        let mut entradas: Vec<(u8, i64, ItemVista)> = avulsos.iter().map(|p| (p.prioridade, p.preco, vista_produto(p))).collect();
        for (j, ps) in &projetos {
            let preco: i64 = ps.iter().map(|p| p.preco).sum();
            let valor = c.projetos.iter().find(|(i, _)| *i == j.id).map(|(_, v)| *v).unwrap_or(0);
            let piso = c.pisos_projetos.iter().find(|(i, _)| *i == j.id).map(|(_, v)| *v).filter(|v| *v > 0);
            let itens = ps.iter().map(|p| vista_produto(p)).collect();
            let nome = if j.nome.trim().is_empty() { "Projeto sem nome" } else { &j.nome };
            let mut v = vista(j.id, true, j.prioridade, nome, preco, valor, piso, j.travado.is_some(), itens);
            v.posicao = ps.iter().map(|p| posicao(p.id)).min().unwrap_or(usize::MAX);
            entradas.push((j.prioridade, preco, v));
        }

        let mut faixas = Vec::new();
        for pr in (0..=PRIORIDADE_MAX).rev() {
            let mut daqui: Vec<(i64, ItemVista)> = Vec::new();
            for (p, preco, v) in std::mem::take(&mut entradas) {
                if p == pr {
                    daqui.push((preco, v));
                } else {
                    entradas.push((p, preco, v));
                }
            }
            if daqui.is_empty() {
                continue;
            }
            let t_nec: i64 = daqui.iter().map(|(p, _)| p).sum();
            let t_aloc: i64 = daqui.iter().map(|(_, v)| v.centavos).sum();
            faixas.push(Faixa {
                prioridade: pr,
                peso: peso(pr),
                soma: format!("{} de {}", formato::moeda(t_aloc), formato::moeda(t_nec)),
                itens: daqui.into_iter().map(|(_, v)| v).collect(),
            });
        }

        Resultado {
            vazio: validos.is_empty(),
            necessario: formato::moeda(necessario),
            travado: formato::moeda(garantido),
            distribuido: formato::moeda(distribuido),
            sobra_rotulo: if falta > 0 { "Falta" } else { "Sobra" },
            sobra: formato::moeda(if falta > 0 { falta } else { c.restante }),
            barra_travado: pl,
            barra_livre: pa,
            barra_rotulo: format!("{:.0}% do necessário coberto, {:.0}% por mínimos travados", pl + pa, pl),
            aviso,
            faixas,
            por_tag,
        }
    }
}

impl Distribuidor {
    /// Visão por tag: um grupo por tag em ordem alfabética, e "sem tag" no fim.
    fn agrupar_por_tag(&self, validos: &[&Produto], vista_produto: &dyn Fn(&Produto) -> ItemVista) -> Vec<GrupoTag> {
        let nome_projeto = |p: &Produto| {
            p.projeto
                .and_then(|id| self.dados.projetos.iter().find(|j| j.id == id))
                .map(|j| if j.nome.trim().is_empty() { "Projeto sem nome".to_string() } else { j.nome.clone() })
        };
        let grupo = |tag: Option<String>, ps: Vec<&Produto>| {
            let itens: Vec<ItemVista> = ps
                .iter()
                .map(|p| {
                    let mut v = vista_produto(p);
                    v.grupo = nome_projeto(p);
                    v
                })
                .collect();
            let nec: i64 = ps.iter().map(|p| p.preco).sum();
            let aloc: i64 = itens.iter().map(|v| v.centavos).sum();
            GrupoTag {
                tag,
                soma: format!("{} de {}", formato::moeda(aloc), formato::moeda(nec)),
                fracao: if nec > 0 { (aloc as f64 / nec as f64).clamp(0.0, 1.0) } else { 0.0 },
                itens,
            }
        };
        let mut grupos: Vec<GrupoTag> = self
            .contar_tags()
            .into_iter()
            .filter_map(|(tag, _)| {
                let k = arquivo::chave(&tag);
                let ps: Vec<&Produto> = validos.iter().copied().filter(|p| p.tags.iter().any(|t| arquivo::chave(t) == k)).collect();
                (!ps.is_empty()).then(|| grupo(Some(tag), ps))
            })
            .collect();
        let sem: Vec<&Produto> = validos.iter().copied().filter(|p| p.tags.is_empty()).collect();
        if !sem.is_empty() {
            grupos.push(grupo(None, sem));
        }
        grupos
    }
}

/// Compara dois itens por (nome, preço, prioridade, valor recebido, posição manual).
fn comparar(ordem: &str, a: (&str, i64, u8, i64, usize), b: (&str, i64, u8, i64, usize)) -> std::cmp::Ordering {
    let manual = a.4.cmp(&b.4);
    match ordem {
        "nome" => arquivo::chave(a.0).cmp(&arquivo::chave(b.0)).then(manual),
        "preco" => b.1.cmp(&a.1).then(manual),
        "prioridade" => b.2.cmp(&a.2).then(manual),
        "valor" => b.3.cmp(&a.3).then(manual),
        _ => manual,
    }
}

/// Ordena itens do resultado (e os produtos de dentro de cada projeto).
fn ordenar(itens: &mut [ItemVista], ordem: &str) {
    itens.sort_by(|a, b| comparar(ordem, (&a.nome, a.preco_c, a.prioridade, a.centavos, a.posicao), (&b.nome, b.preco_c, b.prioridade, b.centavos, b.posicao)));
    for i in itens.iter_mut() {
        ordenar(&mut i.itens, ordem);
    }
}

/// Uma linha do resultado: produto avulso, projeto ou produto de dentro de um projeto.
/// `piso` é o mínimo efetivo (já limitado ao preço); `travado` diz se o cadeado está fechado.
#[allow(clippy::too_many_arguments)]
fn vista(id: u32, projeto: bool, prioridade: u8, nome: &str, preco: i64, a: i64, piso: Option<i64>, travado: bool, itens: Vec<ItemVista>) -> ItemVista {
    let fracao = (a as f64 / preco as f64).clamp(0.0, 1.0);
    let (estado, etiqueta) = match piso {
        Some(m) if a >= preco => ("ok", format!("Completo · mín. {}", formato::moeda(m))),
        Some(m) => ("travado", format!("Mín. {} · {}", formato::moeda(m), formato::porcentagem(fracao))),
        None if a >= preco => ("ok", "Completo".to_string()),
        None => ("parcial", formato::porcentagem(fracao)),
    };
    let nome = if nome.trim().is_empty() { "Sem nome".to_string() } else { nome.to_string() };
    let de = if projeto { "do projeto " } else { "de " };
    ItemVista {
        id,
        projeto,
        prioridade,
        rotulo_trava: if travado {
            format!("Destravar o mínimo {de}{nome}")
        } else {
            format!("Travar {} como mínimo {de}{nome}", formato::moeda(a))
        },
        marca_minimo: piso.map(|m| m as f64 / preco as f64),
        nome,
        alocado: formato::moeda(a),
        centavos: a,
        preco: formato::moeda(preco),
        fracao,
        estado,
        etiqueta,
        travado,
        itens,
        tags: Vec::new(),
        grupo: None,
        imagem: None,
        posicao: 0,
        preco_c: preco,
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn exemplo_usa_toda_a_verba() {
        let d = Distribuidor::exemplo();
        let soma: i64 = d.alocacao().iter().map(|(_, v)| v).sum();
        assert_eq!(soma, 250000);
        let r = d.montar_resultado();
        assert_eq!(r.faixas.first().unwrap().prioridade, 5);
        assert_eq!(r.sobra_rotulo, "Falta");
        assert!(r.aviso.is_none());
    }

    #[test]
    fn travar_guarda_o_valor_atual() {
        let mut d = Distribuidor::exemplo();
        let antes = d.alocacao().into_iter().find(|(i, _)| *i == 9).unwrap().1;
        d.alternar_trava(9);
        assert_eq!(d.dados.produtos[8].travado, Some(antes));
        // a distribuição não muda ao travar
        assert_eq!(d.alocacao().into_iter().find(|(i, _)| *i == 9).unwrap().1, antes);
        d.alternar_trava(9);
        assert_eq!(d.dados.produtos[8].travado, None);
    }

    #[test]
    fn minimo_nao_cai_com_prioridade_ou_verba() {
        let mut d = Distribuidor::exemplo();
        d.alternar_trava(1); // Celular novo
        let minimo = d.dados.produtos[0].travado.unwrap();
        let valor = |d: &Distribuidor| d.alocacao().into_iter().find(|(i, _)| *i == 1).unwrap().1;
        d.definir_prioridade(1, 0);
        assert_eq!(valor(&d), minimo);
        d.definir_verba("1.500");
        assert_eq!(valor(&d), minimo);
        // com mais verba e prioridade de volta, passa do mínimo
        d.definir_prioridade(1, 5);
        d.definir_verba("4.000");
        assert!(valor(&d) > minimo);
    }

    #[test]
    fn importar_sem_verba_mantem_a_atual() {
        let d = Distribuidor::exemplo();
        let novo = d.importar_texto("Café;12,50;5").unwrap();
        assert_eq!(novo.dados.verba, 250000);
        assert_eq!(novo.dados.produtos.len(), 1);
        let novo = d.importar_texto("Verba;10\nCafé;12,50;5").unwrap();
        assert_eq!(novo.dados.verba, 1000);
    }

    #[test]
    fn resumo_da_lista() {
        let mut d = Distribuidor::exemplo();
        d.alternar_trava(1);
        assert_eq!(d.resumo(), "12 produtos (1 com mínimo travado), 1 projeto, verba de R$\u{202f}2.500,00");
        assert_eq!(Distribuidor::new().resumo(), "nenhum produto, verba de R$\u{202f}0,00");
    }

    #[test]
    fn tags_e_visao_por_tag() {
        let mut d = Distribuidor::exemplo();
        d.definir_tags(6, "Saúde,  pessoal , saude");
        assert_eq!(d.dados.produtos[5].tags, ["Saúde", "pessoal"]);
        let tags: Vec<serde_json::Value> = serde_json::from_str(&d.tags()).unwrap();
        let nomes: Vec<&str> = tags.iter().map(|t| t["tag"].as_str().unwrap()).collect();
        assert_eq!(nomes, ["casa", "lazer", "pessoal", "saúde", "trabalho"]);
        let r = d.montar_resultado();
        let casa = r.por_tag.iter().find(|g| g.tag.as_deref() == Some("casa")).unwrap();
        assert_eq!(casa.itens.len(), 5);
        assert!(casa.itens.iter().any(|i| i.grupo.as_deref() == Some("Reforma do banheiro")));
        // sem tag fica no fim
        d.definir_tags(9, "");
        let r = d.montar_resultado();
        assert!(r.por_tag.last().unwrap().tag.is_none());
    }

    #[test]
    fn cores_imagens_e_ordem() {
        let mut d = Distribuidor::exemplo();
        // cor escolhida, cor automática estável
        d.definir_cor_tag("Casa", "verde");
        let tags: Vec<serde_json::Value> = serde_json::from_str(&d.tags()).unwrap();
        assert_eq!(tags[0]["cor"], "verde");
        assert_eq!(cor_padrao("Mercado"), cor_padrao("mercado"));
        d.definir_cor_tag("casa", "nao-existe");
        assert!(d.cor_escolhida("casa").is_none());
        // renomear junta tags e leva a cor
        d.definir_cor_tag("lazer", "rosa");
        d.renomear_tag("lazer", "Diversão");
        assert_eq!(d.dados.produtos[8].tags, ["Diversão"]);
        assert_eq!(d.cor_escolhida("diversao").as_deref(), Some("rosa"));
        d.apagar_tag("Diversão");
        assert!(d.dados.produtos[8].tags.is_empty());
        // imagens
        assert!(d.definir_imagem(1, "icone:casa"));
        assert!(d.definir_imagem(1, "data:image/png;base64,iVBORw0KGgo="));
        assert!(!d.definir_imagem(1, "data:image/svg+xml;base64,PHN2Zz4="));
        assert!(!d.definir_imagem(1, "javascript:alert(1)"));
        assert!(!d.definir_imagem(1, "icone:../x"));
        assert!(d.definir_imagem(1, ""));
        assert_eq!(d.dados.produtos[0].imagem, None);
        // mover: Viagem (9) para antes do Celular (1), e para dentro do projeto
        d.mover(9, 1, false, 0);
        assert_eq!(d.dados.produtos[0].id, 9);
        d.mover(9, 0, false, 1);
        assert_eq!(d.dados.produtos.last().unwrap().projeto, Some(1));
        // ordens
        let ids = |o: &str| serde_json::from_str::<Vec<u32>>(&d.ordem_produtos(o)).unwrap();
        assert_eq!(ids("preco")[0], 9);
        assert_eq!(ids("manual")[0], 1);
        assert_eq!(*ids("manual").last().unwrap(), 9);
        let r: serde_json::Value = serde_json::from_str(&d.resultado("nome")).unwrap();
        let p5: Vec<&str> = r["faixas"][0]["itens"].as_array().unwrap().iter().map(|i| i["nome"].as_str().unwrap()).collect();
        assert_eq!(p5, ["Celular novo", "Óculos de grau"]);
    }

    #[test]
    fn adicionar_em_qualquer_lugar() {
        let mut d = Distribuidor::exemplo();
        let ids = |d: &Distribuidor| d.dados.produtos.iter().map(|p| p.id).collect::<Vec<_>>();
        // depois do produto 2, avulso
        let a = d.adicionar_em(2, true, 0);
        assert_eq!(ids(&d)[..3], [1, 2, a]);
        assert_eq!(d.dados.produtos[2].projeto, None);
        // antes de um produto do projeto: entra no projeto
        let dentro = d.dados.produtos.iter().find(|p| p.projeto == Some(1)).unwrap().id;
        let b = d.adicionar_em(dentro, false, 0);
        let k = ids(&d).iter().position(|i| *i == b).unwrap();
        assert_eq!(ids(&d)[k + 1], dentro);
        assert_eq!(d.dados.produtos[k].projeto, Some(1));
        // sem alvo: fim do projeto; projeto vazio também
        let c = d.adicionar_em(0, true, 1);
        let ultimo_do_projeto = d.dados.produtos.iter().rev().find(|p| p.projeto == Some(1)).unwrap().id;
        assert_eq!(c, ultimo_do_projeto);
        let vazio = d.adicionar_projeto();
        let e = d.adicionar_em(0, true, vazio);
        assert_eq!(d.dados.produtos.iter().find(|p| p.id == e).unwrap().projeto, Some(vazio));
        // fim dos avulsos: depois do último avulso, antes dos produtos de projeto que vêm depois
        let f = d.adicionar_em(0, true, 0);
        assert_eq!(d.dados.produtos.iter().rev().find(|p| p.projeto.is_none()).unwrap().id, f);
    }

    #[test]
    fn levar_recortando_ou_duplicando() {
        let mut d = Distribuidor::exemplo();
        let total = d.dados.produtos.len();
        d.alternar_trava(1);
        assert!(d.dados.produtos[0].travado.is_some());
        // recortar 1 e 3 para o projeto 1
        let r: Vec<u32> = serde_json::from_str(&d.levar("[3,1]", 1, false)).unwrap();
        assert_eq!(r, [1, 3]); // na ordem da lista
        assert_eq!(d.dados.produtos.len(), total);
        let do_projeto: Vec<u32> = d.dados.produtos.iter().filter(|p| p.projeto == Some(1)).map(|p| p.id).collect();
        assert_eq!(&do_projeto[do_projeto.len() - 2..], [1, 3]);
        assert!(d.dados.produtos.iter().find(|p| p.id == 1).unwrap().travado.is_some()); // recortar mantém a trava
        // duplicar de volta para avulsos: originais ficam, cópias sem trava e com ids novos
        let c: Vec<u32> = serde_json::from_str(&d.levar("[1]", 0, true)).unwrap();
        assert_eq!(d.dados.produtos.len(), total + 1);
        let copia = d.dados.produtos.iter().find(|p| p.id == c[0]).unwrap();
        assert!(c[0] > total as u32 && copia.projeto.is_none() && copia.travado.is_none());
        assert_eq!(copia.nome, "Celular novo");
        assert_eq!(copia.tags, ["pessoal", "trabalho"]);
        // projeto inexistente = avulsos; ids que não existem são ignorados
        assert_eq!(d.levar("[999]", 0, false), "[]");
        assert_eq!(d.levar("lixo", 0, false), "[]");
    }

    #[test]
    fn projeto_novo_com_os_selecionados() {
        let mut d = Distribuidor::exemplo();
        let antes = d.dados.produtos.len();
        // Fone (prioridade 2) e Óculos (prioridade 5), duplicados
        let j = d.projeto_com("[7,2]", "  Presentes ", true);
        let pj = d.dados.projetos.iter().find(|x| x.id == j).unwrap();
        assert_eq!((pj.nome.as_str(), pj.prioridade), ("Presentes", 5));
        assert_eq!(d.dados.produtos.len(), antes + 2);
        let nomes: Vec<&str> = d.dados.produtos.iter().filter(|p| p.projeto == Some(j)).map(|p| p.nome.as_str()).collect();
        assert_eq!(nomes, ["Óculos de grau", "Fone de ouvido"]);
        // recortados: saem dos avulsos
        let k = d.projeto_com("[2]", "Saúde", false);
        assert_eq!(d.dados.produtos.iter().find(|p| p.id == 2).unwrap().projeto, Some(k));
        assert_eq!(d.dados.produtos.len(), antes + 2);
        // e a distribuição continua fechando
        let r = d.montar_resultado();
        assert!(!r.faixas.is_empty());
    }

    #[test]
    fn exportar_e_carregar_volta_igual() {
        let mut d = Distribuidor::exemplo();
        d.alternar_trava(2);
        let d2 = Distribuidor::carregar(&d.exportar()).ok().unwrap();
        assert_eq!(d.dados, d2.dados);
    }

    #[test]
    fn carregar_corrige_valores() {
        let d = Distribuidor::carregar(r#"{"verba":-5,"produtos":[{"nome":"x","preco":100,"prioridade":9,"travado":-1}]}"#).ok().unwrap();
        assert_eq!(d.dados.verba, 0);
        assert_eq!(d.dados.produtos[0].prioridade, 5);
        assert_eq!(d.dados.produtos[0].travado, None);
        assert_eq!(d.dados.produtos[0].id, 1);
    }

    #[test]
    fn projeto_entra_como_um_item_so() {
        let mut d = Distribuidor::new();
        d.definir_verba("300");
        let a = d.adicionar();
        d.definir_preco(a, "400");
        d.definir_prioridade(a, 2);
        let j = d.adicionar_projeto();
        d.definir_prioridade_projeto(j, 2);
        let (x, y) = (d.adicionar(), d.adicionar());
        d.definir_preco(x, "300");
        d.definir_preco(y, "100");
        d.definir_prioridade(x, 0);
        d.definir_prioridade(y, 5);
        d.definir_projeto(x, j);
        d.definir_projeto(y, j);
        // primeiro nível: avulso 400 e projeto 400, mesma prioridade → metade para cada
        let c = d.calcular();
        assert_eq!(c.projetos, vec![(j, 15000)]);
        let v = |id: u32| c.produtos.iter().find(|(i, _)| *i == id).unwrap().1;
        assert_eq!(v(a), 15000);
        // dentro do projeto, a prioridade de cada produto manda
        assert_eq!(v(x) + v(y), 15000);
        assert!(v(y) as f64 / 10000.0 > v(x) as f64 / 30000.0);
        let r = d.montar_resultado();
        assert_eq!(r.faixas.len(), 1);
        assert_eq!(r.faixas[0].itens.iter().filter(|i| i.projeto).count(), 1);
        assert_eq!(r.faixas[0].itens.iter().find(|i| i.projeto).unwrap().itens.len(), 2);
    }

    #[test]
    fn minimo_de_dentro_segura_o_projeto() {
        let mut d = Distribuidor::exemplo();
        d.alternar_trava(11); // Mão de obra, dentro da reforma
        let minimo = d.dados.produtos[10].travado.unwrap();
        d.definir_prioridade_projeto(1, 0);
        d.definir_verba("1.000");
        let valor = d.alocacao().into_iter().find(|(i, _)| *i == 11).unwrap().1;
        assert!(valor >= minimo);
        // trava do projeto inteiro
        let mut d = Distribuidor::exemplo();
        d.alternar_trava_projeto(1);
        let m = d.dados.projetos[0].travado.unwrap();
        d.definir_prioridade_projeto(1, 0);
        assert_eq!(d.calcular().projetos[0].1, m);
        assert_eq!(d.alocacao().iter().map(|(_, v)| v).sum::<i64>(), 250000);
    }

    #[test]
    fn remover_projeto() {
        let mut d = Distribuidor::exemplo();
        d.remover_projeto(1, false);
        assert_eq!(d.total_produtos(), 12);
        assert!(d.dados.produtos.iter().all(|p| p.projeto.is_none()));
        let mut d = Distribuidor::exemplo();
        d.remover_projeto(1, true);
        assert_eq!(d.total_produtos(), 9);
    }

    #[test]
    fn carregar_lista_antiga_e_projeto_inexistente() {
        let d = Distribuidor::carregar(r#"{"versao":1,"verba":100,"produtos":[{"nome":"x","preco":100,"prioridade":1}]}"#).ok().unwrap();
        assert!(d.dados.projetos.is_empty());
        let d = Distribuidor::carregar(r#"{"projetos":[{"id":7,"nome":"R"}],"produtos":[{"preco":1,"projeto":7},{"preco":1,"projeto":3}]}"#).ok().unwrap();
        assert_eq!(d.dados.projetos[0].id, 1);
        assert_eq!(d.dados.produtos[0].projeto, Some(1));
        assert_eq!(d.dados.produtos[1].projeto, None);
    }

    #[test]
    fn adicionar_e_editar() {
        let mut d = Distribuidor::new();
        d.definir_verba("100");
        let id = d.adicionar();
        d.definir_nome(id, "Café");
        d.definir_preco(id, "50,5");
        assert_eq!(d.preco_campo(id), "50,50");
        let r = d.montar_resultado();
        assert_eq!(r.sobra_rotulo, "Sobra");
        assert_eq!(r.sobra, "R$\u{202f}49,50");
        assert_eq!(r.faixas[0].prioridade, 3);
    }
}
