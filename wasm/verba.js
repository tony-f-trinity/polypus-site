let wasm;

const cachedTextDecoder = (typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8', { ignoreBOM: true, fatal: true }) : { decode: () => { throw Error('TextDecoder not available') } } );

if (typeof TextDecoder !== 'undefined') { cachedTextDecoder.decode(); };

let cachedUint8ArrayMemory0 = null;

function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

const heap = new Array(128).fill(undefined);

heap.push(undefined, null, true, false);

let heap_next = heap.length;

function addHeapObject(obj) {
    if (heap_next === heap.length) heap.push(heap.length + 1);
    const idx = heap_next;
    heap_next = heap[idx];

    heap[idx] = obj;
    return idx;
}

let WASM_VECTOR_LEN = 0;

const cachedTextEncoder = (typeof TextEncoder !== 'undefined' ? new TextEncoder('utf-8') : { encode: () => { throw Error('TextEncoder not available') } } );

const encodeString = (typeof cachedTextEncoder.encodeInto === 'function'
    ? function (arg, view) {
    return cachedTextEncoder.encodeInto(arg, view);
}
    : function (arg, view) {
    const buf = cachedTextEncoder.encode(arg);
    view.set(buf);
    return {
        read: arg.length,
        written: buf.length
    };
});

function passStringToWasm0(arg, malloc, realloc) {

    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }

    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = encodeString(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

let cachedDataViewMemory0 = null;

function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

function getObject(idx) { return heap[idx]; }

function dropObject(idx) {
    if (idx < 132) return;
    heap[idx] = heap_next;
    heap_next = idx;
}

function takeObject(idx) {
    const ret = getObject(idx);
    dropObject(idx);
    return ret;
}

const DistribuidorFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_distribuidor_free(ptr >>> 0, 1));
/**
 * A lista de produtos e a verba de uma pessoa.
 */
export class Distribuidor {

    static __wrap(ptr) {
        ptr = ptr >>> 0;
        const obj = Object.create(Distribuidor.prototype);
        obj.__wbg_ptr = ptr;
        DistribuidorFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }

    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DistribuidorFinalization.unregister(this);
        return ptr;
    }

    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_distribuidor_free(ptr, 0);
    }
    /**
     * Tira a tag de todos os produtos.
     * @param {string} tag
     */
    apagar_tag(tag) {
        const ptr0 = passStringToWasm0(tag, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
        const len0 = WASM_VECTOR_LEN;
        wasm.distribuidor_apagar_tag(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * Preço como deve aparecer no campo depois de sair dele ("1.234,56").
     * @param {number} id
     * @returns {string}
     */
    preco_campo(id) {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.distribuidor_preco_campo(retptr, this.__wbg_ptr, id);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export_2(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Projeto novo com os produtos escolhidos (recortados ou duplicados, como em `levar`). O
     * projeto começa com a maior prioridade entre eles. Devolve o id do projeto.
     * @param {string} ids
     * @param {string} nome
     * @param {boolean} copiar
     * @returns {number}
     */
    projeto_com(ids, nome, copiar) {
        const ptr0 = passStringToWasm0(ids, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(nome, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.distribuidor_projeto_com(this.__wbg_ptr, ptr0, len0, ptr1, len1, copiar);
        return ret >>> 0;
    }
    /**
     * Soma (ou tira, se negativo) centavos à verba; usado pelo Caminho das finanças para levar a
     * sobra do período. Em f64 para o JavaScript passar um número comum, não BigInt.
     * @param {number} centavos
     */
    somar_verba(centavos) {
        wasm.distribuidor_somar_verba(this.__wbg_ptr, centavos);
    }
    /**
     * Verba como aparece no campo ("2.500,00"), ou vazio.
     * @returns {string}
     */
    verba_campo() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.distribuidor_verba_campo(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export_2(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Produto novo num lugar escolhido da lista. Com `alvo` (um produto), entra logo depois
     * dele (ou antes, com `depois` falso), no mesmo projeto. Sem `alvo` (0), entra no fim do
     * projeto `projeto` (0 = avulsos). Devolve o id.
     * @param {number} alvo
     * @param {boolean} depois
     * @param {number} projeto
     * @returns {number}
     */
    adicionar_em(alvo, depois, projeto) {
        const ret = wasm.distribuidor_adicionar_em(this.__wbg_ptr, alvo, depois, projeto);
        return ret >>> 0;
    }
    /**
     * @param {number} id
     * @param {string} nome
     */
    definir_nome(id, nome) {
        const ptr0 = passStringToWasm0(nome, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
        const len0 = WASM_VECTOR_LEN;
        wasm.distribuidor_definir_nome(this.__wbg_ptr, id, ptr0, len0);
    }
    /**
     * Tags separadas por vírgula ("casa, lazer").
     * @param {number} id
     * @param {string} texto
     */
    definir_tags(id, texto) {
        const ptr0 = passStringToWasm0(texto, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
        const len0 = WASM_VECTOR_LEN;
        wasm.distribuidor_definir_tags(this.__wbg_ptr, id, ptr0, len0);
    }
    /**
     * Troca o nome de uma tag em todos os produtos. Se o novo nome já existe, as duas viram uma.
     * @param {string} antiga
     * @param {string} nova
     */
    renomear_tag(antiga, nova) {
        const ptr0 = passStringToWasm0(antiga, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(nova, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
        const len1 = WASM_VECTOR_LEN;
        wasm.distribuidor_renomear_tag(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * @param {number} id
     * @param {string} texto
     */
    definir_preco(id, texto) {
        const ptr0 = passStringToWasm0(texto, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
        const len0 = WASM_VECTOR_LEN;
        wasm.distribuidor_definir_preco(this.__wbg_ptr, id, ptr0, len0);
    }
    /**
     * @param {string} texto
     */
    definir_verba(texto) {
        const ptr0 = passStringToWasm0(texto, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
        const len0 = WASM_VECTOR_LEN;
        wasm.distribuidor_definir_verba(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * Travar guarda o valor que o produto recebe agora como mínimo garantido: ele continua na
     * divisão e pode receber mais, mas não cai abaixo disso se as prioridades mudarem ou a
     * verba diminuir. Destravar tira o mínimo.
     * @param {number} id
     */
    alternar_trava(id) {
        wasm.distribuidor_alternar_trava(this.__wbg_ptr, id);
    }
    /**
     * Define a imagem do produto (`icone:nome` ou `data:image/…`); texto vazio tira a imagem.
     * Devolve `false` se a imagem não for aceita.
     * @param {number} id
     * @param {string} imagem
     * @returns {boolean}
     */
    definir_imagem(id, imagem) {
        const ptr0 = passStringToWasm0(imagem, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.distribuidor_definir_imagem(this.__wbg_ptr, id, ptr0, len0);
        return ret !== 0;
    }
    /**
     * Ids dos produtos na ordem pedida ("manual", "nome", "preco", "prioridade" ou "valor").
     * @param {string} ordem
     * @returns {string}
     */
    ordem_produtos(ordem) {
        let deferred2_0;
        let deferred2_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(ordem, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
            const len0 = WASM_VECTOR_LEN;
            wasm.distribuidor_ordem_produtos(retptr, this.__wbg_ptr, ptr0, len0);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred2_0 = r0;
            deferred2_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export_2(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * @returns {number}
     */
    total_produtos() {
        const ret = wasm.distribuidor_total_produtos(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    total_projetos() {
        const ret = wasm.distribuidor_total_projetos(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * A verba em centavos (f64 para o JavaScript).
     * @returns {number}
     */
    verba_centavos() {
        const ret = wasm.distribuidor_verba_centavos(this.__wbg_ptr);
        return ret;
    }
    /**
     * Escolhe a cor de uma tag; uma cor desconhecida (ou vazia) volta para a automática.
     * @param {string} tag
     * @param {string} cor
     */
    definir_cor_tag(tag, cor) {
        const ptr0 = passStringToWasm0(tag, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(cor, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
        const len1 = WASM_VECTOR_LEN;
        wasm.distribuidor_definir_cor_tag(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * Põe o produto dentro de um projeto (`projeto` = 0 o deixa avulso). Um mínimo travado do
     * produto passa a valer dentro do novo projeto.
     * @param {number} produto
     * @param {number} projeto
     */
    definir_projeto(produto, projeto) {
        wasm.distribuidor_definir_projeto(this.__wbg_ptr, produto, projeto);
    }
    destravar_todos() {
        wasm.distribuidor_destravar_todos(this.__wbg_ptr);
    }
    /**
     * Desfaz o projeto. Com `apagar_produtos`, apaga também os produtos dele; senão eles
     * continuam na lista como avulsos.
     * @param {number} id
     * @param {boolean} apagar_produtos
     */
    remover_projeto(id, apagar_produtos) {
        wasm.distribuidor_remover_projeto(this.__wbg_ptr, id, apagar_produtos);
    }
    /**
     * Cria um projeto vazio (prioridade 3). Devolve o id.
     * @returns {number}
     */
    adicionar_projeto() {
        const ret = wasm.distribuidor_adicionar_projeto(this.__wbg_ptr);
        return ret >>> 0;
    }
    restaurar_exemplo() {
        wasm.distribuidor_restaurar_exemplo(this.__wbg_ptr);
    }
    /**
     * @param {number} id
     * @param {number} prioridade
     */
    definir_prioridade(id, prioridade) {
        wasm.distribuidor_definir_prioridade(this.__wbg_ptr, id, prioridade);
    }
    /**
     * @param {number} id
     * @param {string} nome
     */
    definir_nome_projeto(id, nome) {
        const ptr0 = passStringToWasm0(nome, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
        const len0 = WASM_VECTOR_LEN;
        wasm.distribuidor_definir_nome_projeto(this.__wbg_ptr, id, ptr0, len0);
    }
    /**
     * Como `alternar_trava`, para o projeto inteiro: guarda o valor que o projeto recebe agora
     * como mínimo garantido.
     * @param {number} id
     */
    alternar_trava_projeto(id) {
        wasm.distribuidor_alternar_trava_projeto(this.__wbg_ptr, id);
    }
    /**
     * @param {number} id
     * @param {number} prioridade
     */
    definir_prioridade_projeto(id, prioridade) {
        wasm.distribuidor_definir_prioridade_projeto(this.__wbg_ptr, id, prioridade);
    }
    /**
     * Lista vazia, sem verba.
     */
    constructor() {
        const ret = wasm.distribuidor_new();
        this.__wbg_ptr = ret >>> 0;
        DistribuidorFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * Todas as tags em uso, em ordem alfabética, com quantos produtos têm cada uma (JSON).
     * @returns {string}
     */
    tags() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.distribuidor_tags(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export_2(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Nomes das cores possíveis para as tags (JSON).
     * @returns {string}
     */
    cores() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.distribuidor_cores(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export_2(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Leva vários produtos (`ids` em JSON, ex.: `[3,5]`) para o fim do projeto `projeto`
     * (0 = avulsos), na ordem em que estão na lista. Com `copiar`, os originais ficam onde
     * estão e entram cópias, sem o mínimo travado (senão o mesmo dinheiro ficaria preso duas
     * vezes). Devolve os ids que ficaram no destino (JSON).
     * @param {string} ids
     * @param {number} projeto
     * @param {boolean} copiar
     * @returns {string}
     */
    levar(ids, projeto, copiar) {
        let deferred2_0;
        let deferred2_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(ids, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
            const len0 = WASM_VECTOR_LEN;
            wasm.distribuidor_levar(retptr, this.__wbg_ptr, ptr0, len0, projeto, copiar);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred2_0 = r0;
            deferred2_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export_2(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * Move o produto para antes (ou depois) do produto `alvo` e o põe no `projeto` dado
     * (0 = avulso). Com `alvo` = 0, vai para o fim. É assim que a ordem manual muda.
     * @param {number} id
     * @param {number} alvo
     * @param {boolean} depois
     * @param {number} projeto
     */
    mover(id, alvo, depois, projeto) {
        wasm.distribuidor_mover(this.__wbg_ptr, id, alvo, depois, projeto);
    }
    /**
     * Pesos de cada prioridade, da maior para a menor (JSON `[{prioridade, peso}]`).
     * @returns {string}
     */
    pesos() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.distribuidor_pesos(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export_2(deferred1_0, deferred1_1, 1);
        }
    }
    limpar() {
        wasm.distribuidor_limpar(this.__wbg_ptr);
    }
    /**
     * Uma frase sobre a lista, para confirmar a importação: "9 produtos, verba de R$ 2.500,00".
     * @returns {string}
     */
    resumo() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.distribuidor_resumo(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export_2(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Lista de exemplo, para a primeira visita.
     * @returns {Distribuidor}
     */
    static exemplo() {
        const ret = wasm.distribuidor_exemplo();
        return Distribuidor.__wrap(ret);
    }
    /**
     * @param {number} id
     */
    remover(id) {
        wasm.distribuidor_remover(this.__wbg_ptr, id);
    }
    /**
     * Abre a lista salva no navegador (CSV; listas antigas em JSON também são lidas).
     * @param {string} texto
     * @returns {Distribuidor}
     */
    static carregar(texto) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(texto, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
            const len0 = WASM_VECTOR_LEN;
            wasm.distribuidor_carregar(retptr, ptr0, len0);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return Distribuidor.__wrap(r0);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * A lista inteira em CSV (separado por `;`, valores em reais): é o que fica salvo no
     * navegador e o que se baixa como `.csv`.
     * @returns {string}
     */
    exportar() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.distribuidor_exportar(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export_2(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Lê uma planilha CSV escolhida pela pessoa e devolve a lista nova. Se o arquivo não traz a verba (planilha feita à mão), mantém a verba atual.
     * Valida tudo e devolve uma mensagem em português dizendo o que está errado.
     * @param {string} texto
     * @returns {Distribuidor}
     */
    importar(texto) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(texto, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
            const len0 = WASM_VECTOR_LEN;
            wasm.distribuidor_importar(retptr, this.__wbg_ptr, ptr0, len0);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeObject(r1);
            }
            return Distribuidor.__wrap(r0);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Produtos na ordem em que foram cadastrados, prontos para os campos.
     * @returns {string}
     */
    produtos() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.distribuidor_produtos(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export_2(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Projetos na ordem em que foram criados, prontos para os campos (JSON).
     * @returns {string}
     */
    projetos() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            wasm.distribuidor_projetos(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export_2(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Acrescenta um produto vazio (prioridade 3). Devolve o id.
     * @returns {number}
     */
    adicionar() {
        const ret = wasm.distribuidor_adicionar(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Tudo o que o painel de resultado mostra, com os textos prontos (JSON), com os itens de
     * cada grupo na ordem pedida (veja `ordem_produtos`).
     * @param {string} ordem
     * @returns {string}
     */
    resultado(ordem) {
        let deferred2_0;
        let deferred2_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16);
            const ptr0 = passStringToWasm0(ordem, wasm.__wbindgen_export_0, wasm.__wbindgen_export_1);
            const len0 = WASM_VECTOR_LEN;
            wasm.distribuidor_resultado(retptr, this.__wbg_ptr, ptr0, len0);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred2_0 = r0;
            deferred2_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export_2(deferred2_0, deferred2_1, 1);
        }
    }
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);

            } catch (e) {
                if (module.headers.get('Content-Type') != 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else {
                    throw e;
                }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);

    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };

        } else {
            return instance;
        }
    }
}

function __wbg_get_imports() {
    const imports = {};
    imports.wbg = {};
    imports.wbg.__wbindgen_error_new = function(arg0, arg1) {
        const ret = new Error(getStringFromWasm0(arg0, arg1));
        return addHeapObject(ret);
    };
    imports.wbg.__wbindgen_throw = function(arg0, arg1) {
        throw new Error(getStringFromWasm0(arg0, arg1));
    };

    return imports;
}

function __wbg_init_memory(imports, memory) {

}

function __wbg_finalize_init(instance, module) {
    wasm = instance.exports;
    __wbg_init.__wbindgen_wasm_module = module;
    cachedDataViewMemory0 = null;
    cachedUint8ArrayMemory0 = null;



    return wasm;
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (typeof module !== 'undefined') {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();

    __wbg_init_memory(imports);

    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }

    const instance = new WebAssembly.Instance(module, imports);

    return __wbg_finalize_init(instance, module);
}

async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;


    if (typeof module_or_path !== 'undefined') {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (typeof module_or_path === 'undefined') {
        module_or_path = new URL('verba_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    __wbg_init_memory(imports);

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync };
export default __wbg_init;
