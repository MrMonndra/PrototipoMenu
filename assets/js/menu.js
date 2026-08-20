/* ==========================================================================
   menu.js — vista del comensal
   Catálogo estrictamente informativo: foto, nombre, descripción, precio y
   disponibilidad. No hay carrito ni pedido. Lee del Store y se vuelve a
   dibujar cuando el panel de administración cambia algo, en esta pestaña
   o en otra.
   ========================================================================== */
(function () {
  "use strict";

  var el = UI.el;
  var icono = UI.icono;

  var dom = {
    marca: document.getElementById("marca"),
    marcaCompacta: document.getElementById("marca-compacta"),
    marcaPie: document.getElementById("marca-pie"),
    tagline: document.getElementById("tagline"),
    avisoPie: document.getElementById("aviso-pie"),
    resumen: document.getElementById("resumen-carta"),
    barra: document.getElementById("barra"),
    centinela: document.getElementById("centinela"),
    buscar: document.getElementById("buscar"),
    limpiarBusqueda: document.getElementById("limpiar-busqueda"),
    catnav: document.getElementById("catnav"),
    secciones: document.getElementById("secciones"),
    sinResultados: document.getElementById("sin-resultados"),
    cartaVacia: document.getElementById("carta-vacia"),
    resetBusqueda: document.getElementById("reset-busqueda"),
    abrirFiltros: document.getElementById("abrir-filtros"),
    contadorFiltros: document.getElementById("contador-filtros"),
    filtroDisponibles: document.getElementById("filtro-disponibles"),
    filtrosEtiquetas: document.getElementById("filtros-etiquetas"),
    limpiarFiltros: document.getElementById("limpiar-filtros"),
    detalleTitulo: document.getElementById("detalle-titulo"),
    detalleCuerpo: document.getElementById("detalle-cuerpo"),
    avisoSync: document.getElementById("aviso-sync"),
    avisoSyncTexto: document.getElementById("aviso-sync-texto")
  };

  var sheets = {
    detalle: new UI.Sheet(document.getElementById("sheet-detalle")),
    filtros: new UI.Sheet(document.getElementById("sheet-filtros"))
  };

  var estado = Store.getState();
  var filtros = { texto: "", soloDisponibles: false, etiquetas: [] };
  var detalleActual = null;
  var scrollProgramado = false;

  // Limpia la selección que guardaban versiones anteriores de la carta.
  try { localStorage.removeItem("pruebalo.seleccion.v1"); } catch (err) { /* noop */ }

  function buscarPlatillo(id) {
    return estado.platillos.filter(function (p) { return p.id === id; })[0] || null;
  }

  /* ---- Filtrado ----------------------------------------------------------- */

  function pasaFiltros(p) {
    if (filtros.soloDisponibles && p.agotado) return false;
    if (filtros.etiquetas.length) {
      var tieneTodas = filtros.etiquetas.every(function (t) {
        return p.etiquetas.indexOf(t) >= 0;
      });
      if (!tieneTodas) return false;
    }
    if (filtros.texto) {
      var aguja = UI.normalizar(filtros.texto);
      var pajar = UI.normalizar(p.nombre + " " + p.descripcion);
      if (pajar.indexOf(aguja) < 0) return false;
    }
    return true;
  }

  function filtrosActivos() {
    return (filtros.soloDisponibles ? 1 : 0) + filtros.etiquetas.length;
  }

  /* ---- Dibujado ----------------------------------------------------------- */

  function nodoEtiqueta(id) {
    return el("span", { class: "pill", text: Store.nombreEtiqueta(id) });
  }

  function nodoPlato(p) {
    var agotado = p.agotado;

    var titulo = el("div", { class: "plato__titulo-fila" }, [
      el("span", { class: "plato__nombre", text: p.nombre }),
      p.destacado && !agotado
        ? el("span", { class: "pill pill--accent" }, [icono("estrella", 11), "Recomendado"])
        : null,
      agotado ? el("span", { class: "pill pill--danger", text: "Agotado" }) : null
    ]);

    var lado = el("div", { class: "plato__lado" }, [
      // La foto es decorativa aquí: el botón ya anuncia el nombre del platillo.
      p.imagen
        ? el("img", {
            class: "plato__foto",
            src: p.imagen,
            alt: "",
            loading: "lazy",
            decoding: "async",
            onerror: function () { this.remove(); }
          })
        : null,
      el("p", { class: "plato__precio tabular", text: Store.money(p.precio) })
    ]);

    // Toda la fila abre el detalle: en un catálogo no compite con ninguna otra acción.
    var abrir = el("button", {
      class: "plato__abrir",
      type: "button",
      "aria-haspopup": "dialog",
      "aria-label": "Ver detalle de " + p.nombre,
      onclick: function () { abrirDetalle(p.id); }
    }, [
      el("div", { class: "plato__texto" }, [
        titulo,
        p.descripcion ? el("p", { class: "plato__desc", text: p.descripcion }) : null,
        p.etiquetas.length
          ? el("div", { class: "plato__tags" }, p.etiquetas.map(nodoEtiqueta))
          : null
      ]),
      lado
    ]);

    return el("li", {
      class: "plato" + (p.destacado && !agotado ? " plato--destacado" : "") + (agotado ? " plato--agotado" : ""),
      "data-id": p.id
    }, [abrir]);
  }

  function pintarCarta() {
    UI.conservarFoco(dom.secciones, dibujarCarta);
  }

  function dibujarCarta() {
    var frag = document.createDocumentFragment();
    var chips = document.createDocumentFragment();
    var visibles = 0;

    estado.categorias.forEach(function (cat) {
      var platillos = estado.platillos.filter(function (p) {
        return p.categoriaId === cat.id && pasaFiltros(p);
      });
      if (!platillos.length) return;
      visibles += platillos.length;

      chips.appendChild(el("button", {
        class: "catnav__chip",
        type: "button",
        "data-cat": cat.id,
        onclick: function () { irACategoria(cat.id); }
      }, [cat.nombre]));

      frag.appendChild(el("section", { class: "cat", id: "cat-" + cat.id, "aria-labelledby": "t-" + cat.id }, [
        el("div", { class: "cat__cabecera" }, [
          el("h2", { class: "cat__titulo", id: "t-" + cat.id, text: cat.nombre }),
          el("span", { class: "cat__linea" }),
          el("span", { class: "cat__contador", text: platillos.length + (platillos.length === 1 ? " platillo" : " platillos") })
        ]),
        el("ul", { class: "lista" }, platillos.map(nodoPlato))
      ]));
    });

    dom.secciones.replaceChildren(frag);
    dom.catnav.replaceChildren(chips);

    var hayCarta = estado.platillos.length > 0;
    dom.cartaVacia.hidden = hayCarta;
    dom.sinResultados.hidden = !hayCarta || visibles > 0;
    dom.catnav.hidden = visibles === 0;

    var agotados = estado.platillos.filter(function (p) { return p.agotado; }).length;
    dom.resumen.textContent = estado.platillos.length + " platillos" +
      (agotados ? " · " + agotados + " agotado" + (agotados === 1 ? "" : "s") : "");

    marcarChipActivo(primeraCategoriaVisible());
    actualizarPosicion();
  }

  function pintarCabecera() {
    var s = estado.settings;
    document.title = s.nombre + " — Carta";
    dom.marca.textContent = s.nombre;
    dom.marcaCompacta.textContent = s.nombre;
    dom.marcaPie.textContent = s.nombre;
    dom.tagline.textContent = s.tagline || "";
    dom.tagline.hidden = !s.tagline;
    dom.avisoPie.textContent = s.aviso || "";
    dom.avisoPie.hidden = !s.aviso;
  }

  /* ---- Navegación por categorías ------------------------------------------ */

  function alturaBarra() {
    return dom.barra.getBoundingClientRect().height;
  }

  function primeraCategoriaVisible() {
    var primera = dom.secciones.querySelector(".cat");
    return primera ? primera.id.replace("cat-", "") : null;
  }

  function marcarChipActivo(catId) {
    Array.prototype.forEach.call(dom.catnav.children, function (chip) {
      var activo = chip.getAttribute("data-cat") === catId;
      chip.setAttribute("aria-current", activo ? "true" : "false");
      if (activo) {
        var izquierda = chip.offsetLeft - 20;
        if (Math.abs(dom.catnav.scrollLeft - izquierda) > 4) {
          dom.catnav.scrollTo({ left: izquierda, behavior: UI.sinMovimiento.matches ? "auto" : "smooth" });
        }
      }
    });
  }

  function irACategoria(catId) {
    var seccion = document.getElementById("cat-" + catId);
    if (!seccion) return;
    scrollProgramado = true;
    marcarChipActivo(catId);
    var y = window.scrollY + seccion.getBoundingClientRect().top - alturaBarra() - 8;
    window.scrollTo({ top: y, behavior: UI.sinMovimiento.matches ? "auto" : "smooth" });
    setTimeout(function () { scrollProgramado = false; }, 700);
  }

  /**
   * Un único cálculo por fotograma resuelve las dos señales de posición:
   * la barra compacta y qué categoría está en pantalla.
   */
  function actualizarPosicion() {
    dom.barra.toggleAttribute("data-compacta", dom.centinela.getBoundingClientRect().top < 0);
    if (scrollProgramado) return;

    var limite = alturaBarra() + 16;
    var secciones = dom.secciones.querySelectorAll(".cat");
    var activa = null;
    Array.prototype.forEach.call(secciones, function (s) {
      if (s.getBoundingClientRect().top <= limite) activa = s;
    });
    if (!activa && secciones.length) activa = secciones[0];
    if (activa) marcarChipActivo(activa.id.replace("cat-", ""));
  }

  var pendiente = false;
  window.addEventListener("scroll", function () {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(function () {
      pendiente = false;
      actualizarPosicion();
    });
  }, { passive: true });

  /* ---- Hoja de detalle ----------------------------------------------------- */

  function abrirDetalle(id) {
    detalleActual = id;
    pintarDetalle();
    sheets.detalle.open();
  }

  function pintarDetalle() {
    var p = buscarPlatillo(detalleActual);
    if (!p) {
      sheets.detalle.close();
      return;
    }

    dom.detalleTitulo.textContent = p.nombre;

    var cuerpo = [];
    if (p.imagen) {
      cuerpo.push(el("img", {
        class: "detalle__img",
        src: p.imagen,
        alt: "",
        loading: "lazy",
        decoding: "async",
        onerror: function () { this.remove(); }
      }));
    }

    cuerpo.push(el("div", { style: "display:flex;align-items:center;gap:var(--sp-3);flex-wrap:wrap" }, [
      el("span", { class: "detalle__precio tabular", text: Store.money(p.precio) }),
      p.agotado ? el("span", { class: "pill pill--danger", text: "Agotado" }) : null,
      p.destacado && !p.agotado
        ? el("span", { class: "pill pill--accent" }, [icono("estrella", 11), "Recomendado"])
        : null
    ]));

    var cat = Store.categoriaDe(p);
    if (cat) {
      cuerpo.push(el("p", {
        style: "margin-top:var(--sp-2);font-size:var(--fs-13);color:var(--text-3)",
        text: cat.nombre
      }));
    }

    if (p.descripcion) cuerpo.push(el("p", { class: "detalle__desc", text: p.descripcion }));

    if (p.etiquetas.length) {
      cuerpo.push(el("div", { class: "detalle__tags" }, p.etiquetas.map(nodoEtiqueta)));
    }

    if (p.agotado) {
      cuerpo.push(el("div", { class: "detalle__nota" }, [
        icono("info", 18),
        el("span", { text: "Hoy no está disponible. La cocina actualiza la carta durante el servicio, así que puede volver más tarde." })
      ]));
    }

    dom.detalleCuerpo.replaceChildren.apply(dom.detalleCuerpo, cuerpo.filter(Boolean));
  }


  /* ---- Búsqueda y filtros --------------------------------------------------- */

  var buscarDiferido = UI.debounce(function (valor) {
    filtros.texto = valor.trim();
    pintarCarta();
  }, 180);

  dom.buscar.addEventListener("input", function () {
    dom.limpiarBusqueda.hidden = !this.value;
    buscarDiferido(this.value);
  });

  dom.limpiarBusqueda.addEventListener("click", function () {
    dom.buscar.value = "";
    this.hidden = true;
    filtros.texto = "";
    pintarCarta();
    dom.buscar.focus();
  });

  dom.resetBusqueda.addEventListener("click", function () {
    dom.buscar.value = "";
    dom.limpiarBusqueda.hidden = true;
    filtros = { texto: "", soloDisponibles: false, etiquetas: [] };
    dom.filtroDisponibles.checked = false;
    Array.prototype.forEach.call(dom.filtrosEtiquetas.querySelectorAll("input"), function (i) { i.checked = false; });
    actualizarContadorFiltros();
    pintarCarta();
  });

  dom.abrirFiltros.addEventListener("click", function () { sheets.filtros.open(); });

  function actualizarContadorFiltros() {
    var n = filtrosActivos();
    dom.contadorFiltros.hidden = n === 0;
    dom.contadorFiltros.textContent = n;
    dom.abrirFiltros.toggleAttribute("data-activo", n > 0);
    dom.abrirFiltros.setAttribute("aria-label", n ? "Filtros (" + n + " activos)" : "Filtros");
  }

  dom.filtroDisponibles.addEventListener("change", function () {
    filtros.soloDisponibles = this.checked;
    actualizarContadorFiltros();
    pintarCarta();
  });

  function pintarFiltrosEtiquetas() {
    dom.filtrosEtiquetas.replaceChildren.apply(dom.filtrosEtiquetas, Store.ETIQUETAS.map(function (t) {
      var input = el("input", { type: "checkbox", value: t.id });
      input.checked = filtros.etiquetas.indexOf(t.id) >= 0;
      input.addEventListener("change", function () {
        if (this.checked) filtros.etiquetas.push(t.id);
        else filtros.etiquetas = filtros.etiquetas.filter(function (x) { return x !== t.id; });
        actualizarContadorFiltros();
        pintarCarta();
      });
      return el("label", { class: "opcion" }, [input, el("span", { class: "opcion__texto", text: t.nombre })]);
    }));
  }

  dom.limpiarFiltros.addEventListener("click", function () {
    filtros.soloDisponibles = false;
    filtros.etiquetas = [];
    dom.filtroDisponibles.checked = false;
    pintarFiltrosEtiquetas();
    actualizarContadorFiltros();
    pintarCarta();
  });

  /* ---- Sincronización en vivo ------------------------------------------------ */

  var ocultarAviso;
  function mostrarAvisoSync(texto) {
    dom.avisoSyncTexto.textContent = texto;
    dom.avisoSync.setAttribute("data-visible", "");
    clearTimeout(ocultarAviso);
    ocultarAviso = setTimeout(function () {
      dom.avisoSync.removeAttribute("data-visible");
    }, 2800);
  }

  Store.subscribe(function (nuevo, info) {
    estado = nuevo;
    pintarCabecera();
    pintarCarta();
    if (detalleActual) pintarDetalle();
    if (info.remoto) mostrarAvisoSync("La carta se acaba de actualizar");
  });

  /* ---- Arranque ---------------------------------------------------------------- */

  pintarCabecera();
  pintarFiltrosEtiquetas();
  actualizarContadorFiltros();
  pintarCarta();

  actualizarPosicion();
  window.addEventListener("resize", UI.debounce(actualizarPosicion, 200));
})();
