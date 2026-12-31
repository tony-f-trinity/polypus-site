//! O algoritmo de distribuição. Tudo em centavos inteiros, sem ponto flutuante.
//!
//! Cada item recebe uma parte proporcional ao peso da sua prioridade (peso = prioridade + 1).
//! Assim todos os itens da mesma prioridade recebem o mesmo valor, e um item de prioridade 5
//! (peso 6) recebe seis vezes o valor de um de prioridade 0 (peso 1). Essa parte fica sempre
//! entre um piso e um teto:
//!   - teto: o preço cheio. O que passaria dele volta para os outros;
//!   - piso: o mínimo travado (0 para quem não está travado). Um produto travado nunca recebe
//!     menos que o mínimo, mesmo que as prioridades mudem ou a verba diminua; se a divisão
//!     proporcional der mais que o mínimo, ele recebe mais.
//! Se a verba não cobre a soma dos mínimos, os mínimos são reduzidos na mesma proporção e os
//! demais ficam sem verba. Os centavos que sobram do arredondamento vão para quem teve a maior
//! parte fracionária (método do maior resto).

pub const PRIORIDADE_MAX: u8 = 5;

pub fn peso(prioridade: u8) -> i64 {
    prioridade.min(PRIORIDADE_MAX) as i64 + 1
}

/// O que o algoritmo precisa saber de cada produto.
#[derive(Clone, Copy, Debug)]
pub struct Item {
    pub preco: i64,
    pub prioridade: u8,
    /// Valor mínimo garantido (travado), ou `None`.
    pub minimo: Option<i64>,
}

impl Item {
    /// Mínimo efetivo: nunca acima do preço.
    pub fn piso(&self) -> i64 {
        self.minimo.map(|m| m.clamp(0, self.preco.max(0))).unwrap_or(0)
    }
}

#[derive(Debug, PartialEq)]
pub struct Distribuicao {
    /// Valor de cada item, na mesma ordem da entrada.
    pub alocado: Vec<i64>,
    /// Verba que ficou sem destino (todos completos).
    pub restante: i64,
    /// Soma dos mínimos travados (limitados ao preço).
    pub soma_minimos: i64,
    /// A verba não cobria os mínimos e eles foram reduzidos.
    pub minimo_cortado: bool,
}

/// Divide `valor` proporcionalmente às `chaves`, com o método do maior resto.
pub fn rateio(valor: i64, chaves: &[i64]) -> Vec<i64> {
    let total: i128 = chaves.iter().map(|&k| k.max(0) as i128).sum();
    if total == 0 || valor <= 0 {
        return vec![0; chaves.len()];
    }
    let mut partes = Vec::with_capacity(chaves.len());
    let mut restos = Vec::with_capacity(chaves.len());
    for (i, &k) in chaves.iter().enumerate() {
        let n = valor as i128 * k.max(0) as i128;
        partes.push((n / total) as i64);
        restos.push((n % total, i));
    }
    let sobra = valor - partes.iter().sum::<i64>();
    // maior resto primeiro; empate fica com quem veio antes
    restos.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
    for &(_, i) in restos.iter().take(sobra.max(0) as usize) {
        partes[i] += 1;
    }
    partes
}

pub fn distribuir(verba: i64, itens: &[Item]) -> Distribuicao {
    let verba = verba.max(0);
    let mut alocado = vec![0i64; itens.len()];
    let validos: Vec<usize> = (0..itens.len()).filter(|&k| itens[k].preco > 0).collect();
    let soma_minimos: i64 = validos.iter().map(|&k| itens[k].piso()).sum();

    // A verba não cobre os mínimos: reduz os mínimos na mesma proporção.
    if verba < soma_minimos {
        let com_minimo: Vec<usize> = validos.iter().copied().filter(|&k| itens[k].piso() > 0).collect();
        let chaves: Vec<i64> = com_minimo.iter().map(|&k| itens[k].piso()).collect();
        for (v, &k) in rateio(verba, &chaves).into_iter().zip(&com_minimo) {
            alocado[k] = v;
        }
        return Distribuicao { alocado, restante: 0, soma_minimos, minimo_cortado: true };
    }

    // Divisão proporcional ao peso, presa entre piso e preço. Procura o fator λ em que
    // a soma de clamp(λ × chave, piso, preço) fecha a verba: a cada passo, quem fura o piso ou o
    // teto é fixado nele (primeiro o lado que mais pesa) e o resto é redividido.
    let chave = |k: usize| peso(itens[k].prioridade) as i128;
    let mut livres = validos;
    let mut resto = verba as i128;
    loop {
        if livres.is_empty() {
            break;
        }
        let total: i128 = livres.iter().map(|&k| chave(k)).sum();
        // λ = resto / total. Comparações multiplicadas por `total` para ficar em inteiros.
        let (mut falta_piso, mut passa_teto) = (0i128, 0i128);
        let (mut baixos, mut altos) = (Vec::new(), Vec::new());
        for &k in &livres {
            let parte = resto * chave(k); // = λ × chave × total
            let piso = itens[k].piso() as i128 * total;
            let teto = itens[k].preco as i128 * total;
            if parte < piso {
                falta_piso += piso - parte;
                baixos.push(k);
            } else if parte > teto {
                passa_teto += parte - teto;
                altos.push(k);
            }
        }
        if baixos.is_empty() && altos.is_empty() {
            break;
        }
        let fixar_baixos = falta_piso >= passa_teto;
        let fixar_altos = passa_teto >= falta_piso;
        if fixar_baixos {
            for &k in &baixos {
                alocado[k] = itens[k].piso();
                resto -= alocado[k] as i128;
            }
        }
        if fixar_altos {
            for &k in &altos {
                alocado[k] = itens[k].preco;
                resto -= alocado[k] as i128;
            }
        }
        livres.retain(|k| !((fixar_baixos && baixos.contains(k)) || (fixar_altos && altos.contains(k))));
    }
    let mut restante = resto.max(0) as i64;
    if !livres.is_empty() && restante > 0 {
        let chaves: Vec<i64> = livres.iter().map(|&k| chave(k) as i64).collect();
        for (v, &k) in rateio(restante, &chaves).into_iter().zip(&livres) {
            alocado[k] = v;
        }
        restante = 0;
    }
    Distribuicao { alocado, restante, soma_minimos, minimo_cortado: false }
}

#[cfg(test)]
mod testes {
    use super::*;

    fn it(preco: i64, prioridade: u8) -> Item {
        Item { preco, prioridade, minimo: None }
    }

    #[test]
    fn rateio_fecha_a_conta() {
        let r = rateio(100, &[1, 1, 1]);
        assert_eq!(r.iter().sum::<i64>(), 100);
        assert_eq!(r, vec![34, 33, 33]);
        assert_eq!(rateio(0, &[1, 2]), vec![0, 0]);
        assert_eq!(rateio(10, &[0, 0]), vec![0, 0]);
    }

    #[test]
    fn porcentagem_proporcional_ao_peso() {
        // mesmo preço, prioridade 5 (peso 6) e 0 (peso 1): 6/7 e 1/7 da verba
        let d = distribuir(7000, &[it(10000, 5), it(10000, 0)]);
        assert_eq!(d.alocado, vec![6000, 1000]);
        assert_eq!(d.restante, 0);
    }

    #[test]
    fn mesma_prioridade_recebe_o_mesmo_valor() {
        // preços bem diferentes, mesma prioridade: valores iguais
        let d = distribuir(9000, &[it(50000, 3), it(10000, 3), it(80000, 3)]);
        assert_eq!(d.alocado, vec![3000, 3000, 3000]);
        // prioridade 5 (peso 6) recebe 6× o valor da prioridade 0 (peso 1), qualquer que seja o preço
        let d = distribuir(7000, &[it(90000, 5), it(20000, 0), it(5000, 0)]);
        assert_eq!(d.alocado, vec![5250, 875, 875]);
        // quem enche no preço para de receber; os outros da faixa continuam iguais entre si
        let d = distribuir(9000, &[it(1000, 2), it(50000, 2), it(60000, 2)]);
        assert_eq!(d.alocado, vec![1000, 4000, 4000]);
    }

    #[test]
    fn excedente_volta_para_os_outros() {
        // o barato de prioridade alta enche e o resto vai para o outro
        // 2500 × 6/7 ≥ 1000, então o primeiro enche
        let d = distribuir(2500, &[it(1000, 5), it(2000, 0)]);
        assert_eq!(d.alocado, vec![1000, 1500]);
    }

    #[test]
    fn sobra_quando_todos_completos() {
        let d = distribuir(50000, &[it(10000, 1), it(20000, 4)]);
        assert_eq!(d.alocado, vec![10000, 20000]);
        assert_eq!(d.restante, 20000);
    }

    #[test]
    fn trava_separa_antes() {
        let mut a = it(10000, 0);
        a.minimo = Some(4000);
        let d = distribuir(10000, &[a, it(100000, 5)]);
        assert_eq!(d.alocado, vec![4000, 6000]);
        assert_eq!(d.soma_minimos, 4000);
        assert!(!d.minimo_cortado);
    }

    #[test]
    fn trava_maior_que_verba_e_cortada() {
        let mut a = it(10000, 0);
        a.minimo = Some(6000);
        let mut b = it(10000, 0);
        b.minimo = Some(2000);
        let d = distribuir(4000, &[a, b, it(5000, 5)]);
        assert!(d.minimo_cortado);
        assert_eq!(d.alocado, vec![3000, 1000, 0]);
    }

    #[test]
    fn trava_nunca_passa_do_preco() {
        let mut a = it(1000, 0);
        a.minimo = Some(5000);
        let d = distribuir(9000, &[a]);
        assert_eq!(d.alocado, vec![1000]);
        assert_eq!(d.restante, 8000);
    }

    #[test]
    fn preco_zero_fica_de_fora() {
        let d = distribuir(1000, &[it(0, 5), it(2000, 1)]);
        assert_eq!(d.alocado, vec![0, 1000]);
    }

    #[test]
    fn nunca_distribui_mais_que_a_verba() {
        let itens: Vec<Item> = (0..40).map(|k| it(1000 + k * 377, (k % 6) as u8)).collect();
        for verba in [0, 1, 999, 12345, 250000, 10_000_000] {
            let d = distribuir(verba, &itens);
            let soma: i64 = d.alocado.iter().sum();
            assert_eq!(soma + d.restante, verba.min(soma + d.restante));
            assert!(soma <= verba);
            for (a, i) in d.alocado.iter().zip(&itens) {
                assert!(*a >= 0 && *a <= i.preco);
            }
            if verba <= itens.iter().map(|i| i.preco).sum::<i64>() {
                assert_eq!(soma, verba, "verba {verba} deveria ser toda usada");
            }
        }
    }
    #[test]
    fn minimo_pode_crescer() {
        // mínimo de 100 num produto de prioridade alta: a divisão dá mais que isso
        let mut a = it(10000, 5);
        a.minimo = Some(100);
        let d = distribuir(7000, &[a, it(10000, 0)]);
        assert_eq!(d.alocado, vec![6000, 1000]);
    }

    #[test]
    fn minimo_segura_quando_prioridade_muda() {
        let mut a = it(10000, 5);
        a.minimo = Some(6000);
        // a cai para prioridade 0 e o outro sobe: sem trava ficaria com 1000
        a.prioridade = 0;
        let d = distribuir(7000, &[a, it(10000, 5)]);
        assert_eq!(d.alocado, vec![6000, 1000]);
    }

    #[test]
    fn minimo_segura_quando_verba_diminui() {
        let mut a = it(10000, 0);
        a.minimo = Some(3000);
        let b = it(10000, 5);
        for verba in [20000, 12000, 8000, 5000, 3000] {
            let d = distribuir(verba, &[a, b]);
            assert!(d.alocado[0] >= 3000, "verba {verba}: {:?}", d.alocado);
            assert_eq!(d.alocado.iter().sum::<i64>(), verba.min(20000));
        }
        assert_eq!(distribuir(3000, &[a, b]).alocado, vec![3000, 0]);
    }

    /// Solução de referência em ponto flutuante: busca binária do fator λ.
    fn referencia(verba: i64, itens: &[Item]) -> Vec<f64> {
        let f = |l: f64| -> Vec<f64> {
            itens.iter().map(|i| if i.preco <= 0 { 0.0 } else {
                (l * peso(i.prioridade) as f64).clamp(i.piso() as f64, i.preco as f64)
            }).collect()
        };
        let (mut lo, mut hi) = (0.0f64, 1.0f64);
        while f(hi).iter().sum::<f64>() < verba as f64 && hi < 1e6 { hi *= 2.0; }
        for _ in 0..200 {
            let m = (lo + hi) / 2.0;
            if f(m).iter().sum::<f64>() < verba as f64 { lo = m } else { hi = m }
        }
        f(hi)
    }

    #[test]
    fn confere_com_a_referencia() {
        let mut semente = 12345u64;
        let mut sorteio = |n: u64| { semente = semente.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407); (semente >> 33) % n };
        for _ in 0..400 {
            let n = 1 + sorteio(9) as usize;
            let itens: Vec<Item> = (0..n).map(|_| {
                let preco = 100 + sorteio(200000) as i64;
                let minimo = if sorteio(3) == 0 { Some(sorteio(preco as u64 + 500) as i64) } else { None };
                Item { preco, prioridade: sorteio(6) as u8, minimo }
            }).collect();
            let soma_min: i64 = itens.iter().map(|i| i.piso()).sum();
            let soma_preco: i64 = itens.iter().map(|i| i.preco).sum();
            let verba = soma_min + sorteio((soma_preco - soma_min + 1000) as u64) as i64;
            let d = distribuir(verba, &itens);
            assert!(!d.minimo_cortado);
            assert_eq!(d.alocado.iter().sum::<i64>() + d.restante, verba);
            let r = referencia(verba.min(soma_preco), &itens);
            for (k, i) in itens.iter().enumerate() {
                assert!(d.alocado[k] >= i.piso() && d.alocado[k] <= i.preco, "{itens:?} {d:?}");
                assert!((d.alocado[k] as f64 - r[k]).abs() <= 1.01, "item {k}: {} vs {} em {itens:?}", d.alocado[k], r[k]);
            }
        }
    }
}
