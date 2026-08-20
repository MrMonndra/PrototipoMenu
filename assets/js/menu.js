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

  function nodoPillPromo(p) {
    return el("span", { class: "pill pill--solida", text: "Promo −" + Store.descuento(p) + "%" });
  }

  function nodoPillDestacado() {
    return el("span", { class: "pill pill--accent" }, [icono("estrella", 11), "Destacado"]);
  }

  /**
   * Precio único, o precio regular tachado seguido del de promoción.
   * Los textos ocultos evitan que un lector de pantalla anuncie dos cifras
   * seguidas sin decir cuál es cuál.
   */
  function nodoPrecio(p, clase) {
    // span y no p: estos nodos viven dentro de un <button>, que solo admite
    // contenido de frase.
    if (!p.promo) return el("span", { class: clase + " tabular", text: Store.money(p.precio) });
    return el("span", { class: clase + " precio--promo tabular" }, [
      el("span", { class: "sr-only", text: "Antes " }),
      el("span", { class: "precio__antes", text: Store.money(p.precio) }),
      el("span", { class: "sr-only", text: ". Ahora " }),
      el("span", { class: "precio__ahora", text: Store.money(p.precioPromo) })
    ]);
  }

  function nodoFoto(p, clase) {
    // La foto es decorativa: el botón que la contiene ya anuncia el platillo.
    if (!p.imagen) return null;
    return el("img", {
      class: clase,
      src: p.imagen,
      alt: "",
      loading: "lazy",
      decoding: "async",
      onerror: function () { this.remove(); }
    });
  }

  function nodoPlato(p) {
    var agotado = p.agotado;

    var titulo = el("span", { class: "plato__titulo-fila" }, [
      el("span", { class: "plato__nombre", text: p.nombre }),
      p.promo && !agotado ? nodoPillPromo(p) : null,
      p.destacado && !agotado ? nodoPillDestacado() : null,
      agotado ? el("span", { class: "pill pill--danger", text: "Agotado" }) : null
    ]);

    var lado = el("span", { class: "plato__lado" }, [
      nodoFoto(p, "plato__foto"),
      nodoPrecio(p, "plato__precio")
    ]);

    // Toda la fila abre el detalle: en un catálogo no compite con ninguna otra acción.
    var abrir = el("button", {
      class: "plato__abrir",
      type: "button",
      "aria-haspopup": "dialog",
      "aria-label": "Ver detalle de " + p.nombre,
      onclick: function () { abrirDetalle(p.id); }
    }, [
      el("span", { class: "plato__texto" }, [
        titulo,
        p.descripcion ? el("span", { class: "plato__desc", text: p.descripcion }) : null,
        p.etiquetas.length
          ? el("span", { class: "plato__tags" }, p.etiquetas.map(nodoEtiqueta))
          : null
      ]),
      lado
    ]);

    // La promoción manda sobre el destacado: un solo realce por fila.
    var realce = agotado ? "" : (p.promo ? " plato--promo" : (p.destacado ? " plato--destacado" : ""));

    return el("li", {
      class: "plato" + realce + (agotado ? " plato--agotado" : ""),
      "data-id": p.id
    }, [abrir]);
  }

  /** Tarjeta del carrusel de especialidades. */
  function nodoTarjeta(p) {
    var agotado = p.agotado;
    var inicial = p.nombre.trim().charAt(0).toUpperCase();

    var medio = el("span", { class: "tarjeta__medio" }, [
      nodoFoto(p, "tarjeta__img") ||
        el("span", { class: "tarjeta__inicial", "aria-hidden": "true", text: inicial }),
      p.promo && !agotado ? el("span", { class: "tarjeta__cinta", text: "Promo −" + Store.descuento(p) + "%" }) : null,
      agotado ? el("span", { class: "tarjeta__velo" }, [el("span", { class: "pill pill--danger", text: "Agotado" })]) : null
    ]);

    return el("li", { class: "tarjeta" + (agotado ? " tarjeta--agotada" : ""), "data-id": p.id }, [
      el("button", {
        class: "tarjeta__abrir",
        type: "button",
        "aria-haspopup": "dialog",
        "aria-label": "Ver detalle de " + p.nombre,
        onclick: function () { abrirDetalle(p.id); }
      }, [
        medio,
        el("span", { class: "tarjeta__nombre", text: p.nombre }),
        nodoPrecio(p, "tarjeta__precio")
      ])
    ]);
  }

  function pintarCarta() {
    UI.conservarFoco(dom.secciones, dibujarCarta);
  }

  /** Lo agotado no ocupa el mejor sitio, pero tampoco desaparece sin aviso. */
  function disponiblesPrimero(lista) {
    return lista.slice().sort(function (a, b) {
      return (a.agotado ? 1 : 0) - (b.agotado ? 1 : 0);
    });
  }

  /**
   * Secciones a dibujar, en orden. Especialidades y Promociones van arriba y
   * solo cuando el comensal está explorando: al buscar, la carta pasa a modo
   * resultados y esas secciones estorbarían.
   */
  function armarSecciones() {
    var lista = [];
    var modoBusqueda = !!filtros.texto;

    if (!modoBusqueda) {
      var destacados = disponiblesPrimero(estado.platillos.filter(function (p) {
        return p.destacado && pasaFiltros(p);
      }));
      if (destacados.length) {
        lista.push({
          id: "destacados",
          clase: "cat--especial",
          titulo: "Nuestras especialidades",
          chip: "Especialidades",
          nota: "Lo que la cocina recomienda hoy",
          formato: "carrusel",
          platillos: destacados
        });
      }

      var promos = disponiblesPrimero(estado.platillos.filter(function (p) {
        return p.promo && pasaFiltros(p);
      }));
      if (promos.length) {
        lista.push({
          id: "promos",
          clase: "cat--especial cat--promos",
          titulo: "Promociones del día",
          chip: "Promos",
          nota: "Precios especiales, solo por hoy",
          formato: "lista",
          platillos: promos
        });
      }
    }

    estado.categorias.forEach(function (cat) {
      var platillos = estado.platillos.filter(function (p) {
        return p.categoriaId === cat.id && pasaFiltros(p);
      });
      if (!platillos.length) return;
      lista.push({
        id: cat.id,
        clase: "",
        titulo: cat.nombre,
        chip: cat.nombre,
        formato: "lista",
        platillos: platillos,
        cuenta: true
      });
    });

    return lista;
  }

  function dibujarCarta() {
    var frag = document.createDocumentFragment();
    var chips = document.createDocumentFragment();
    var visibles = 0;

    armarSecciones().forEach(function (sec) {
      if (sec.cuenta) visibles += sec.platillos.length;

      chips.appendChild(el("button", {
        class: "catnav__chip" + (sec.cuenta ? "" : " catnav__chip--especial"),
        type: "button",
        "data-cat": sec.id,
        onclick: function () { irACategoria(sec.id); }
      }, [sec.chip]));

      var cabecera = el("div", { class: "cat__cabecera" }, [
        el("h2", { class: "cat__titulo", id: "t-" + sec.id, text: sec.titulo }),
        el("span", { class: "cat__linea" }),
        sec.cuenta
          ? el("span", {
              class: "cat__contador",
              text: sec.platillos.length + (sec.platillos.length === 1 ? " platillo" : " platillos")
            })
          : null
      ]);

      var cuerpo = sec.formato === "carrusel"
        ? el("ul", { class: "carrusel" }, sec.platillos.map(nodoTarjeta))
        : el("ul", { class: "lista" }, sec.platillos.map(nodoPlato));

      frag.appendChild(el("section", {
        class: "cat " + sec.clase,
        id: "cat-" + sec.id,
        "aria-labelledby": "t-" + sec.id
      }, [
        cabecera,
        sec.nota ? el("p", { class: "cat__nota", text: sec.nota }) : null,
        cuerpo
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

    cuerpo.push(el("div", { class: "detalle__cabecera" }, [
      nodoPrecio(p, "detalle__precio"),
      p.agotado ? el("span", { class: "pill pill--danger", text: "Agotado" }) : null,
      p.promo && !p.agotado ? nodoPillPromo(p) : null,
      p.destacado && !p.agotado ? nodoPillDestacado() : null
    ]));

    if (p.promo && !p.agotado) {
      cuerpo.push(el("p", {
        class: "detalle__ahorro",
        text: "Ahorras " + Store.money(p.precio - p.precioPromo) + " sobre el precio regular."
      }));
    }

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
