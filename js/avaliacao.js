/* Avaliação online (visitante). Cálculo no navegador, sem envio de dados.
 * Base de preço: data/avaliacao-base.json (cidade e, quando existir, bairro). */
(function () {
  "use strict";

  var WA = "https://wa.me/5516991166681";
  var MSG = "Olá, Flávio! Fiz a avaliação online no seu site e gostaria de uma avaliação completa do meu imóvel.";

  var PADRAO = { baixo: 0.80, normal: 1.00, alto: 1.25, luxo: 1.50 };
  var CONSERV = { novo: 1.00, entre: 0.97, regular: 0.92, simples: 0.85, importantes: 0.70 };
  var VAGA_APTO = 0.03;
  var VAGAS_MAX = 4;
  var AJUSTES = { lazer: 0.03, portaria: 0.02, sol: 0.02, vista: 0.02, reformado: 0.03, doc: -0.10 };
  var FAIXA = 0.20;
  var MANUTENCAO = true;
  var TIPOS = { apartamento: "Apartamento", casa: "Casa", condominio: "Casa em condomínio fechado" };
  var ANALISE = {
    terreno: "terreno ou lote",
    chacara: "chácara ou sítio",
    comercial: "imóvel comercial"
  };

  var form = document.getElementById("aval-form");
  if (!form) return;
  var out = document.getElementById("aval-result");
  var base = null;
  var done = false;

  function $(id) { return document.getElementById(id); }
  function norm(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  }
  function brl(v) {
    return "R$\u00a0" + Math.round(v).toLocaleString("pt-BR");
  }
  function mil(v) { return Math.round(v / 1000) * 1000; }
  function num(id) {
    var v = $(id).value;
    return v === "" ? null : Number(String(v).replace(",", "."));
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }

  function loadBase() {
    return fetch("data/avaliacao-base.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("base"); return r.json(); })
      .then(function (j) { base = j; })
      .catch(function () { base = null; });
  }

  // Valor por m² para o tipo e bairro. Bairro cadastrado e preenchido vence a cidade.
  function referencia(tipoBase, bairro) {
    var b = base, cidade = Number(b.cidade[tipoBase]);
    var fonteTxt = "Base: " + b.fonte.indice + ", " + b.fonte.mes + "/" + b.fonte.ano + ", " + b.fonte.descricao;
    var nb = norm(bairro);
    if (nb && b.bairros) {
      for (var k in b.bairros) {
        if (k.charAt(0) === "_" || !Object.prototype.hasOwnProperty.call(b.bairros, k)) continue;
        var e = b.bairros[k], nomes = [k].concat(e.apelidos || []).map(norm);
        var v = Number(e[tipoBase]);
        if (nomes.indexOf(nb) !== -1 && v > 0) {
          return { m2: v, fonte: "Base: " + (e.fonte || ("valor de referência do bairro " + (e.nome || bairro))), bairro: true, url: null };
        }
      }
    }
    return { m2: cidade, fonte: fonteTxt, bairro: false, url: b.fonte.url };
  }

  function calcular(d) {
    var ref = referencia(d.tipo === "apartamento" ? "apartamento" : "casa", d.bairro);
    var f = {};
    f.padrao = PADRAO[d.padrao];
    f.conserv = CONSERV[d.conserv];
    f.idade = Math.max(0.60, 1 - 0.008 * d.idade);
    f.vagas = 1;
    if (d.tipo === "apartamento") {
      var vg = Math.min(Math.max(d.vagas, 0), VAGAS_MAX);
      f.vagas = 1 + VAGA_APTO * (vg - 1);
    }
    f.extras = 1;
    Object.keys(AJUSTES).forEach(function (k) {
      if (!d[k]) return;
      if (k === "vista" && d.tipo !== "apartamento") return;
      f.extras *= 1 + AJUSTES[k];
    });
    var oferta = Number(base.fator_oferta) > 0 ? Number(base.fator_oferta) : 1;
    var central = ref.m2 * oferta * d.area * f.padrao * f.conserv * f.idade * f.vagas * f.extras;
    return {
      ref: ref,
      fatores: f,
      central: mil(central),
      min: mil(central * (1 - FAIXA)),
      max: mil(central * (1 + FAIXA))
    };
  }

  function resumo(d) {
    var p = [TIPOS[d.tipo] || d.tipoNome];
    if (d.bairro) p.push("bairro " + d.bairro);
    if (d.area) p.push(String(d.area).replace(".", ",") + " m²");
    if (d.quartos != null) p.push(d.quartos + (d.quartos === 1 ? " quarto" : " quartos") + (d.suites ? " (" + d.suites + (d.suites === 1 ? " suíte" : " suítes") + ")" : ""));
    if (d.vagas != null && d.tipo) p.push(d.vagas + (d.vagas === 1 ? " vaga" : " vagas"));
    return p.join(", ");
  }

  function waLink(extra) {
    return WA + "?text=" + encodeURIComponent(MSG + (extra ? " " + extra : ""));
  }

  function ler() {
    var tipo = $("aval-tipo").value;
    return {
      tipo: tipo,
      tipoNome: ANALISE[tipo] || "",
      bairro: $("aval-bairro").value.trim().slice(0, 60),
      area: num("aval-area"),
      quartos: num("aval-quartos"),
      suites: num("aval-suites"),
      vagas: num("aval-vagas"),
      idade: num("aval-idade"),
      padrao: $("aval-padrao").value,
      conserv: $("aval-conserv").value,
      lazer: $("aval-lazer").checked,
      portaria: $("aval-portaria").checked,
      sol: $("aval-sol").checked,
      vista: $("aval-vista").checked,
      reformado: $("aval-reformado").checked,
      doc: $("aval-doc").checked
    };
  }

  function mostrarAnalise(d) {
    var nome = ANALISE[d.tipo];
    var extra = "Tipo de imóvel: " + nome + (d.bairro ? ", bairro " + d.bairro : "") + ".";
    out.innerHTML =
      '<p class="aval-tag">Análise individual</p>' +
      '<p class="aval-need">Para ' + esc(nome) + ', a estimativa online não é precisa o bastante. O valor depende de localização, topografia, documentação, uso permitido e potencial de cada caso, e por isso faço a análise individual.</p>' +
      '<p class="aval-disc">Conte os detalhes pelo WhatsApp e eu retorno com a avaliação.</p>' +
      '<a class="btn btn--green aval-wa" href="' + esc(waLink(extra)) + '">Receber a avaliação completa com o Flávio</a>';
  }

  function mostrar(d, r) {
    var f = r.fatores;
    var extra = "Dados informados: " + resumo(d) + ". Estimativa online: " + brl(r.min).replace("\u00a0", " ") + " a " + brl(r.max).replace("\u00a0", " ") + ".";
    var fonte = esc(r.ref.fonte);
    if (r.ref.url) fonte = '<a href="' + esc(r.ref.url) + '" target="_blank" rel="noopener noreferrer">' + fonte + "</a>";
    out.innerHTML =
      '<p class="aval-tag">Estimativa</p>' +
      '<p class="aval-label">Valor central</p>' +
      '<p class="aval-central">' + brl(r.central) + "</p>" +
      '<dl class="aval-range"><div><dt>Valor mínimo</dt><dd>' + brl(r.min) + "</dd></div>" +
      '<div><dt>Valor máximo</dt><dd>' + brl(r.max) + "</dd></div></dl>" +
      '<p class="aval-base">' + fonte + "</p>" +
      '<p class="aval-disc"><strong>Resultado estimativo, sem valor de laudo.</strong> Para uma avaliação formal, fale comigo. Esta estimativa não substitui a avaliação presencial do imóvel.</p>' +
      '<a class="btn btn--green aval-wa" href="' + esc(waLink(extra)) + '">Receber a avaliação completa com o Flávio</a>';
    window.__avalUltimo = { central: r.central, min: r.min, max: r.max, fatores: f, m2: r.ref.m2 };
  }

  function validar(d) {
    if (!d.tipo) return "Escolha o tipo de imóvel.";
    if (ANALISE[d.tipo]) return null;
    if (!(d.area >= 10 && d.area <= 5000)) return "Informe a área privativa ou construída, entre 10 e 5.000 m².";
    if (d.vagas == null || d.vagas < 0) return "Informe o número de vagas.";
    if (d.idade == null || d.idade < 0 || d.idade > 100) return "Informe a idade aparente do imóvel, em anos.";
    if (!d.padrao) return "Escolha o padrão do imóvel.";
    if (!d.conserv) return "Escolha o estado de conservação.";
    return null;
  }

  function rodar(focar) {
    var d = ler();
    var erro = validar(d);
    var box = $("aval-erro");
    if (erro) {
      box.textContent = erro;
      box.hidden = false;
      if (focar) box.focus();
      return;
    }
    box.hidden = true;
    if (ANALISE[d.tipo]) { mostrarAnalise(d); done = true; }
    else if (MANUTENCAO || !base) {
      out.innerHTML = '<p class="aval-need">Estamos atualizando a base de anúncios. Fale comigo para receber a estimativa.</p><a class="btn btn--green aval-wa" href="' + esc(waLink("")) + '">Receber a avaliação completa com o Flávio</a>';
      done = true;
    } else { mostrar(d, calcular(d)); done = true; }
    out.parentNode.classList.add("has-result");
    if (focar) {
      var alvo = out.parentNode;
      if (alvo.scrollIntoView) alvo.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    }
  }

  function tipoMudou() {
    var t = $("aval-tipo").value;
    var especial = !!ANALISE[t];
    var campos = form.querySelectorAll("[data-resid]");
    for (var i = 0; i < campos.length; i++) campos[i].hidden = especial;
    var apto = form.querySelectorAll("[data-apto]");
    for (var j = 0; j < apto.length; j++) apto[j].hidden = especial || t !== "apartamento";
    var dica = form.querySelector(".aval-hint");
    if (dica) dica.textContent = t === "apartamento" ? "Vagas: em apartamentos, cada vaga a mais ou a menos ajusta o valor." : "Vagas: informativo. Em casas, não altera o cálculo.";
    $("aval-btn").textContent = especial ? "Falar sobre este imóvel" : "Calcular estimativa";
  }

  form.addEventListener("submit", function (e) { e.preventDefault(); rodar(true); });
  form.addEventListener("change", function (e) {
    if (e.target.id === "aval-tipo") tipoMudou();
    if (done) rodar(false);
  });
  form.addEventListener("input", function (e) {
    if (done && e.target.type === "number") rodar(false);
  });
  form.addEventListener("reset", function () {
    done = false;
    setTimeout(function () {
      tipoMudou();
      $("aval-erro").hidden = true;
      out.parentNode.classList.remove("has-result");
      out.innerHTML = $("aval-placeholder").innerHTML;
    }, 0);
  });

  tipoMudou();
  loadBase();
})();
