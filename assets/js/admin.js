/* ==========================================================================
   admin.js — panel de gestión
   CRUD completo sobre el Store. Todo cambio se escribe en localStorage y se
   propaga en el acto a cualquier pestaña que tenga la carta abierta.
   ========================================================================== */
(function () {
  "use strict";

  var el = UI.el;
  var icono = UI.icono;

  var dom = {
    cabNombre: document.getElementById("cab-nombre"),
    tabs: Array.prototype.slice.call(document.querySelectorAll(".tab")),
    paneles: {
      "panel-platillos": document.getElementById("panel-platillos"),
      "panel-categorias": document.getElementById("panel-categorias"),
      "panel-ajustes": document.getElementById("panel-ajustes")
    },

    resumen: document.getElementById("resumen"),

    buscar: document.getElementById("admin-buscar"),
    categoria: document.getElementById("admin-categoria"),
    filtroAgotados: document.getElementById("filtro-agotados"),
    lista: document.getElementById("admin-lista"),
    vacio: document.getElementById("admin-vacio"),
    sinCoincidencias: document.getElementById("admin-sin-coincidencias"),
    vacioCrear: document.getElementById("vacio-crear"),
    nuevoPlatillo: document.getElementById("nuevo-platillo"),

    listaCategorias: document.getElementById("lista-categorias"),
    formCategoria: document.getElementById("form-categoria"),
    nuevaCategoria: document.getElementById("nueva-categoria"),

    formAjustes: document.getElementById("form-ajustes"),
    setNombre: document.getElementById("set-nombre"),
    setTagline: document.getElementById("set-tagline"),
    setAviso: document.getElementById("set-aviso"),
    setMoneda: document.getElementById("set-moneda"),
    setLocale: document.getElementById("set-locale"),

    exportar: document.getElementById("exportar"),
    importar: document.getElementById("importar"),
    archivoImportar: document.getElementById("archivo-importar"),
    restablecer: document.getElementById("restablecer"),

    formPlatillo: document.getElementById("form-platillo"),
    formTitulo: document.getElementById("form-titulo"),
    errorResumen: document.getElementById("error-resumen"),
    errorResumenTexto: document.getElementById("error-resumen-texto"),
    fNombre: document.getElementById("f-nombre"),
    fDescripcion: document.getElementById("f-descripcion"),
    fPrecio: document.getElementById("f-precio"),
    fMoneda: document.getElementById("f-moneda"),
    fCategoria: document.getElementById("f-categoria"),
    campoFoto: document.getElementById("campo-foto"),
    fArchivo: document.getElementById("f-imagen-archivo"),
    fotoMarco: document.getElementById("foto-marco"),
    fotoPreview: document.getElementById("foto-preview"),
    fotoVacio: document.getElementById("foto-vacio"),
    fotoElegir: document.getElementById("foto-elegir"),
    fotoElegirTexto: document.getElementById("foto-elegir-texto"),
    fotoQuitar: document.getElementById("foto-quitar"),
    errFoto: document.getElementById("err-foto"),
    fEtiquetas: document.getElementById("f-etiquetas"),
    fDestacado: document.getElementById("f-destacado"),
    fAgotado: document.getElementById("f-agotado"),
    fPromo: document.getElementById("f-promo"),
    promoDetalle: document.getElementById("promo-detalle"),
    fPrecioPromo: document.getElementById("f-precio-promo"),
    fMonedaPromo: document.getElementById("f-moneda-promo"),
    promoCalculo: document.getElementById("promo-calculo"),
    guardarPlatillo: document.getElementById("guardar-platillo"),

    borrarTitulo: document.getElementById("borrar-titulo"),
    borrarTexto: document.getElementById("borrar-texto"),
    confirmarBorrar: document.getElementById("confirmar-borrar")
  };

  var estado = Store.getState();
  var filtros = { texto: "", categoria: "", soloAgotados: false };
  var edicionId = null;
  var borrarId = null;
  var instantanea = "";
  var fotoActual = "";   // data URL en Base64 de la foto del platillo en edición

  var sheetPlatillo = new UI.Sheet(document.getElementById("sheet-platillo"), {
    focoInicial: "#f-nombre",
    antesDeCerrar: function () {
      if (serializarFormulario() === instantanea) return true;
      return window.confirm("Tienes cambios sin guardar. ¿Cerrar de todos modos?");
    }
  });

  var sheetBorrar = new UI.Sheet(document.getElementById("sheet-borrar"), {
    focoInicial: "#confirmar-borrar"
  });

  /* ---- Pestañas ------------------------------------------------------------ */

  function activarTab(id) {
    dom.tabs.forEach(function (tab) {
      var activa = tab.id === id;
      tab.setAttribute("aria-selected", activa ? "true" : "false");
      tab.tabIndex = activa ? 0 : -1;
      dom.paneles[tab.getAttribute("aria-controls")].hidden = !activa;
    });
  }

  dom.tabs.forEach(function (tab, i) {
    tab.addEventListener("click", function () { activarTab(tab.id); });
    tab.addEventListener("keydown", function (evt) {
      var delta = evt.key === "ArrowRight" ? 1 : evt.key === "ArrowLeft" ? -1 : 0;
      if (!delta) return;
      evt.preventDefault();
      var siguiente = dom.tabs[(i + delta + dom.tabs.length) % dom.tabs.length];
      activarTab(siguiente.id);
      siguiente.focus();
    });
  });

  /* ---- Listado de platillos ------------------------------------------------ */

  function pasaFiltros(p) {
    if (filtros.categoria && p.categoriaId !== filtros.categoria) return false;
    if (filtros.soloAgotados && !p.agotado) return false;
    if (filtros.texto) {
      var pajar = UI.normalizar(p.nombre + " " + p.descripcion);
      if (pajar.indexOf(UI.normalizar(filtros.texto)) < 0) return false;
    }
    return true;
  }

  function nodoSwitch(p) {
    var boton = el("button", {
      class: "switch",
      type: "button",
      role: "switch",
      "aria-checked": p.agotado ? "false" : "true",
      "aria-label": "Disponibilidad de " + p.nombre,
      onclick: function () {
        var actualizado = Store.alternarAgotado(p.id);
        if (!actualizado) return;
        UI.toast(actualizado.agotado
          ? actualizado.nombre + " marcado como agotado"
          : actualizado.nombre + " vuelve a estar disponible");
      }
    }, [
      el("span", { class: "switch__pista", "aria-hidden": "true" }),
      el("span", { class: "switch__texto", text: p.agotado ? "Agotado" : "Disponible" })
    ]);
    return boton;
  }

  function nodoPrecioAdmin(p) {
    if (!p.promo) {
      return el("span", { class: "fila__precio tabular", text: Store.money(p.precio) });
    }
    return el("span", { class: "fila__precio fila__precio--promo tabular" }, [
      el("span", {
        class: "precio-antes",
        text: Store.money(p.precio),
        "aria-label": "Precio regular " + Store.money(p.precio)
      }),
      el("span", { text: Store.money(p.precioPromo) })
    ]);
  }

  function nodoFila(p) {
    return el("li", { class: "fila" + (p.agotado ? " fila--agotado" : ""), "data-id": p.id }, [
      el("div", { class: "fila__main" }, [
        el("div", { class: "fila__nombre" }, [
          el("span", { text: p.nombre }),
          p.promo ? el("span", { class: "pill pill--solida", text: "Promo −" + Store.descuento(p) + "%" }) : null,
          p.destacado ? el("span", { class: "pill pill--accent", text: "Destacado" }) : null
        ]),
        p.descripcion ? el("p", { class: "fila__desc", text: p.descripcion }) : null
      ]),
      el("div", { class: "fila__meta" }, [
        nodoPrecioAdmin(p),
        nodoSwitch(p),
        el("div", { class: "fila__acciones" }, [
          el("button", {
            class: "icon-btn",
            type: "button",
            "aria-label": "Editar " + p.nombre,
            "aria-haspopup": "dialog",
            onclick: function () { abrirFormulario(p.id); }
          }, [icono("editar", 20)]),
          el("button", {
            class: "icon-btn icon-btn--danger",
            type: "button",
            "aria-label": "Eliminar " + p.nombre,
            "aria-haspopup": "dialog",
            onclick: function () { pedirBorrado(p.id); }
          }, [icono("borrar", 20)])
        ])
      ])
    ]);
  }

  function pintarLista() {
    UI.conservarFoco(dom.lista, dibujarLista);
  }

  function dibujarLista() {
    var frag = document.createDocumentFragment();
    var visibles = 0;

    estado.categorias.forEach(function (cat) {
      var platillos = estado.platillos.filter(function (p) {
        return p.categoriaId === cat.id && pasaFiltros(p);
      });
      if (!platillos.length) return;
      visibles += platillos.length;

      frag.appendChild(el("section", { class: "grupo" }, [
        el("div", { class: "grupo__cabecera" }, [
          el("h2", { class: "grupo__nombre", text: cat.nombre }),
          el("span", { class: "grupo__conteo", text: platillos.length + (platillos.length === 1 ? " platillo" : " platillos") })
        ]),
        el("ul", { class: "filas" }, platillos.map(nodoFila))
      ]));
    });

    dom.lista.replaceChildren(frag);

    var hayPlatillos = estado.platillos.length > 0;
    dom.vacio.hidden = hayPlatillos;
    dom.sinCoincidencias.hidden = !hayPlatillos || visibles > 0;
  }

  function cuenta(predicado) {
    return estado.platillos.filter(predicado).length;
  }

  function dato(n, singular, plural) {
    return el("span", {}, [
      el("strong", { class: "tabular", text: String(n) }),
      " " + (n === 1 ? singular : plural)
    ]);
  }

  function pintarResumen() {
    var partes = [
      dato(estado.platillos.length, "platillo", "platillos"),
      dato(estado.categorias.length, "categoría", "categorías"),
      dato(cuenta(function (p) { return p.agotado; }), "agotado", "agotados"),
      dato(cuenta(function (p) { return p.destacado; }), "destacado", "destacados"),
      dato(cuenta(function (p) { return p.promo; }), "en promoción", "en promoción"),
      el("span", {
        text: Store.persistente
          ? "Guardado en este navegador"
          : "Sin almacenamiento: los cambios se perderán al recargar"
      })
    ];

    var nodos = [];
    partes.forEach(function (parte, i) {
      if (i) nodos.push(el("span", { class: "resumen__sep", "aria-hidden": "true", text: "/" }));
      nodos.push(parte);
    });

    dom.resumen.replaceChildren.apply(dom.resumen, nodos);
    dom.cabNombre.textContent = estado.settings.nombre;
    document.title = "Panel — " + estado.settings.nombre;
  }

  function pintarSelectorCategorias() {
    var actual = dom.categoria.value;
    dom.categoria.replaceChildren.apply(dom.categoria, [
      el("option", { value: "", text: "Todas las categorías" })
    ].concat(estado.categorias.map(function (c) {
      return el("option", { value: c.id, text: c.nombre });
    })));
    dom.categoria.value = estado.categorias.some(function (c) { return c.id === actual; }) ? actual : "";
    filtros.categoria = dom.categoria.value;
  }

  /* ---- Filtros ------------------------------------------------------------- */

  dom.buscar.addEventListener("input", UI.debounce(function () {
    filtros.texto = dom.buscar.value.trim();
    pintarLista();
  }, 180));

  dom.categoria.addEventListener("change", function () {
    filtros.categoria = this.value;
    pintarLista();
  });

  dom.filtroAgotados.addEventListener("click", function () {
    filtros.soloAgotados = !filtros.soloAgotados;
    this.setAttribute("aria-pressed", filtros.soloAgotados ? "true" : "false");
    this.classList.toggle("btn--primary", filtros.soloAgotados);
    this.classList.toggle("btn--quiet", !filtros.soloAgotados);
    pintarLista();
  });

  /* ---- Formulario de platillo ---------------------------------------------- */

  function pintarEtiquetasFormulario(seleccionadas) {
    dom.fEtiquetas.replaceChildren.apply(dom.fEtiquetas, Store.ETIQUETAS.map(function (t) {
      var input = el("input", { type: "checkbox", value: t.id, "data-etiqueta": "" });
      input.checked = (seleccionadas || []).indexOf(t.id) >= 0;
      return el("label", { class: "opcion" }, [input, el("span", { text: t.nombre })]);
    }));
  }

  function etiquetasSeleccionadas() {
    return Array.prototype.filter
      .call(dom.fEtiquetas.querySelectorAll("input"), function (i) { return i.checked; })
      .map(function (i) { return i.value; });
  }

  /* ---- Foto: subir, comprimir y guardar en Base64 ---------------------------- */

  var LADO_MAXIMO = 900;      // px del lado largo tras redimensionar
  var PESO_OBJETIVO = 220000; // caracteres del data URL (~160 KB reales)
  var PESO_ARCHIVO_MAXIMO = 20 * 1024 * 1024;

  var soportaWebp = (function () {
    var c = document.createElement("canvas");
    c.width = c.height = 1;
    return c.toDataURL("image/webp").indexOf("data:image/webp") === 0;
  })();

  function errorFoto(mensaje) {
    dom.errFoto.textContent = mensaje;
    dom.campoFoto.setAttribute("data-invalid", "");
    dom.fotoMarco.removeAttribute("data-cargando");
  }

  function limpiarErrorFoto() {
    dom.campoFoto.removeAttribute("data-invalid");
  }

  /**
   * Redimensiona en un canvas y baja la calidad hasta que el Base64 entra
   * holgado en localStorage. Una foto de móvil de 4 MB acaba en ~120 KB.
   */
  function comprimir(dataUrl, alTerminar, alFallar) {
    var img = new Image();
    img.onload = function () {
      var ancho = img.naturalWidth;
      var alto = img.naturalHeight;
      if (!ancho || !alto) return alFallar();

      var escala = Math.min(1, LADO_MAXIMO / Math.max(ancho, alto));
      var lienzo = document.createElement("canvas");
      lienzo.width = Math.max(1, Math.round(ancho * escala));
      lienzo.height = Math.max(1, Math.round(alto * escala));

      var ctx = lienzo.getContext("2d");
      var tipo = soportaWebp ? "image/webp" : "image/jpeg";
      if (tipo === "image/jpeg") {
        // JPEG no tiene transparencia: sin este relleno, los PNG salen en negro.
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      }
      ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);

      var calidad = 0.82;
      var salida = lienzo.toDataURL(tipo, calidad);
      while (salida.length > PESO_OBJETIVO && calidad > 0.4) {
        calidad -= 0.12;
        salida = lienzo.toDataURL(tipo, calidad);
      }
      alTerminar(salida, lienzo.width, lienzo.height);
    };
    img.onerror = alFallar;
    img.src = dataUrl;
  }

  function procesarArchivo(archivo) {
    if (!archivo) return;
    limpiarErrorFoto();

    if (archivo.type === "image/svg+xml") {
      errorFoto("Los SVG no sirven como foto de platillo. Usa JPG, PNG o WebP.");
      return;
    }
    if (archivo.type.indexOf("image/") !== 0) {
      errorFoto("Ese archivo no es una imagen. Elige un JPG, PNG o WebP.");
      return;
    }
    if (archivo.size > PESO_ARCHIVO_MAXIMO) {
      errorFoto("La imagen pesa más de 20 MB. Elige una más ligera.");
      return;
    }

    dom.fotoMarco.setAttribute("data-cargando", "");
    dom.fotoElegir.disabled = true;

    var lector = new FileReader();
    lector.onload = function () {
      comprimir(String(lector.result), function (dataUrl, ancho, alto) {
        fotoActual = dataUrl;
        dom.fotoElegir.disabled = false;
        pintarFoto();
        UI.toast("Foto lista: " + ancho + "×" + alto + " px, " + Math.round(dataUrl.length / 1024) + " KB");
      }, function () {
        dom.fotoElegir.disabled = false;
        errorFoto("No se pudo leer esa imagen. Si viene de un iPhone, guárdala como JPG.");
      });
    };
    lector.onerror = function () {
      dom.fotoElegir.disabled = false;
      errorFoto("No se pudo leer el archivo. Inténtalo de nuevo.");
    };
    lector.readAsDataURL(archivo);
  }

  function pintarFoto() {
    var hay = !!fotoActual;
    dom.fotoMarco.removeAttribute("data-cargando");
    dom.fotoMarco.toggleAttribute("data-con-foto", hay);
    dom.fotoPreview.hidden = !hay;
    dom.fotoVacio.hidden = hay;
    if (hay) dom.fotoPreview.src = fotoActual;
    else dom.fotoPreview.removeAttribute("src");
    dom.fotoQuitar.hidden = !hay;
    dom.fotoElegirTexto.textContent = hay ? "Cambiar foto" : "Subir foto";
  }

  dom.fotoElegir.addEventListener("click", function () { dom.fArchivo.click(); });

  dom.fArchivo.addEventListener("change", function () {
    procesarArchivo(this.files && this.files[0]);
    this.value = ""; // permite volver a elegir el mismo archivo
  });

  dom.fotoQuitar.addEventListener("click", function () {
    fotoActual = "";
    limpiarErrorFoto();
    pintarFoto();
    dom.fotoElegir.focus();
  });

  /* ---- Promoción -------------------------------------------------------------- */

  function pintarPromo() {
    var activa = dom.fPromo.checked;
    dom.promoDetalle.hidden = !activa;
    dom.fPromo.setAttribute("aria-expanded", activa ? "true" : "false");
    if (!activa) {
      dom.fPrecioPromo.closest(".field").removeAttribute("data-invalid");
      return;
    }

    var regular = Number(dom.fPrecio.value);
    var promo = Number(dom.fPrecioPromo.value);
    if (dom.fPrecioPromo.value === "" || !isFinite(promo) || !isFinite(regular) || !regular) {
      dom.promoCalculo.textContent = "Debe ser menor que el precio regular.";
      return;
    }
    if (promo >= regular) {
      dom.promoCalculo.textContent = "Ese precio no es menor que el regular (" + Store.money(regular) + ").";
      return;
    }
    var pct = Math.round((1 - promo / regular) * 100);
    dom.promoCalculo.textContent = pct + "% de descuento: de " + Store.money(regular) + " a " + Store.money(promo) + ".";
  }

  dom.fPromo.addEventListener("change", function () {
    pintarPromo();
    if (this.checked) dom.fPrecioPromo.focus();
  });
  dom.fPrecioPromo.addEventListener("input", pintarPromo);
  dom.fPrecio.addEventListener("input", pintarPromo);

  function serializarFormulario() {
    return JSON.stringify({
      nombre: dom.fNombre.value.trim(),
      descripcion: dom.fDescripcion.value.trim(),
      precio: dom.fPrecio.value,
      promo: dom.fPromo.checked,
      precioPromo: dom.fPrecioPromo.value,
      categoriaId: dom.fCategoria.value,
      imagen: fotoActual,
      etiquetas: etiquetasSeleccionadas(),
      destacado: dom.fDestacado.checked,
      agotado: dom.fAgotado.checked
    });
  }

  function limpiarErrores() {
    Array.prototype.forEach.call(dom.formPlatillo.querySelectorAll(".field"), function (f) {
      f.removeAttribute("data-invalid");
    });
    dom.errorResumen.removeAttribute("data-visible");
  }

  function marcarError(input, mensaje) {
    var campo = input.closest(".field");
    if (campo) campo.setAttribute("data-invalid", "");
    input.setAttribute("aria-invalid", "true");
    if (mensaje) {
      var salida = campo && campo.querySelector(".field__error");
      if (salida) salida.textContent = mensaje;
    }
  }

  function abrirFormulario(id) {
    edicionId = id || null;
    limpiarErrores();

    dom.fCategoria.replaceChildren.apply(dom.fCategoria, estado.categorias.map(function (c) {
      return el("option", { value: c.id, text: c.nombre });
    }));
    dom.fMoneda.textContent = estado.settings.moneda;
    dom.fMonedaPromo.textContent = estado.settings.moneda;

    var p = id ? estado.platillos.filter(function (x) { return x.id === id; })[0] : null;

    dom.formTitulo.textContent = p ? "Editar platillo" : "Nuevo platillo";
    dom.guardarPlatillo.textContent = p ? "Guardar cambios" : "Añadir a la carta";
    dom.fNombre.value = p ? p.nombre : "";
    dom.fDescripcion.value = p ? p.descripcion : "";
    dom.fPrecio.value = p ? p.precio : "";
    dom.fCategoria.value = p ? p.categoriaId : (filtros.categoria || (estado.categorias[0] || {}).id || "");
    fotoActual = p ? p.imagen : "";
    limpiarErrorFoto();
    pintarFoto();
    dom.fDestacado.checked = p ? p.destacado : false;
    dom.fAgotado.checked = p ? p.agotado : false;
    dom.fPromo.checked = p ? p.promo : false;
    dom.fPrecioPromo.value = p && p.precioPromo !== null ? p.precioPromo : "";
    pintarPromo();
    pintarEtiquetasFormulario(p ? p.etiquetas : []);

    instantanea = serializarFormulario();
    sheetPlatillo.open();
  }

  dom.nuevoPlatillo.addEventListener("click", function () { abrirFormulario(null); });
  dom.vacioCrear.addEventListener("click", function () { abrirFormulario(null); });

  dom.fNombre.addEventListener("blur", function () {
    if (this.value.trim()) {
      var campo = this.closest(".field");
      if (campo) campo.removeAttribute("data-invalid");
      this.removeAttribute("aria-invalid");
    }
  });

  dom.formPlatillo.addEventListener("submit", function (evt) {
    evt.preventDefault();
    limpiarErrores();

    var errores = [];
    var nombre = dom.fNombre.value.trim();
    var precio = Number(dom.fPrecio.value);

    if (!nombre) {
      marcarError(dom.fNombre, "Escribe cómo se llama el platillo.");
      errores.push(dom.fNombre);
    }
    if (dom.fPrecio.value === "" || !isFinite(precio) || precio < 0) {
      marcarError(dom.fPrecio, "Escribe un precio válido, mayor o igual a cero.");
      errores.push(dom.fPrecio);
    }
    if (!dom.fCategoria.value) {
      marcarError(dom.fCategoria, "Elige una categoría.");
      errores.push(dom.fCategoria);
    }
    if (dom.fPromo.checked) {
      var promo = Number(dom.fPrecioPromo.value);
      if (dom.fPrecioPromo.value === "" || !isFinite(promo) || promo < 0) {
        marcarError(dom.fPrecioPromo, "Escribe el precio de promoción o desactiva la promoción.");
        errores.push(dom.fPrecioPromo);
      } else if (isFinite(precio) && promo >= precio) {
        marcarError(dom.fPrecioPromo, "El precio de promoción debe ser menor que el regular.");
        errores.push(dom.fPrecioPromo);
      }
    }

    if (errores.length) {
      dom.errorResumenTexto.textContent = errores.length === 1
        ? "Falta un dato para poder guardar."
        : "Faltan " + errores.length + " datos para poder guardar.";
      dom.errorResumen.setAttribute("data-visible", "");
      errores[0].focus();
      return;
    }

    var datos = {
      nombre: nombre,
      descripcion: dom.fDescripcion.value.trim(),
      precio: precio,
      categoriaId: dom.fCategoria.value,
      imagen: fotoActual,
      etiquetas: etiquetasSeleccionadas(),
      destacado: dom.fDestacado.checked,
      agotado: dom.fAgotado.checked,
      promo: dom.fPromo.checked,
      precioPromo: dom.fPromo.checked ? dom.fPrecioPromo.value : null
    };

    var guardado = edicionId
      ? Store.actualizarPlatillo(edicionId, datos)
      : Store.crearPlatillo(datos);

    if (!guardado) {
      dom.errorResumenTexto.textContent = Store.ultimoError() === "cuota"
        ? "El almacenamiento del navegador está lleno. Quita la foto o usa una más ligera, y exporta un respaldo para liberar espacio."
        : "El navegador no pudo guardar el cambio. Inténtalo de nuevo.";
      dom.errorResumen.setAttribute("data-visible", "");
      dom.errorResumen.scrollIntoView({ block: "nearest" });
      return;
    }

    UI.toast(edicionId ? nombre + " actualizado en la carta" : nombre + " añadido a la carta");

    instantanea = serializarFormulario();
    sheetPlatillo.close();
  });

  /* ---- Borrado con deshacer -------------------------------------------------- */

  function pedirBorrado(id) {
    var p = estado.platillos.filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    borrarId = id;
    dom.borrarTitulo.textContent = "¿Eliminar " + p.nombre + "?";
    dom.borrarTexto.textContent = "Se quitará de la carta de inmediato. Podrás deshacerlo durante unos segundos.";
    sheetBorrar.open();
  }

  dom.confirmarBorrar.addEventListener("click", function () {
    if (!borrarId) return;
    var resultado = Store.eliminarPlatillo(borrarId);
    borrarId = null;
    sheetBorrar.close();
    if (!resultado) return;

    UI.toast(resultado.platillo.nombre + " eliminado", {
      accion: "Deshacer",
      alAccionar: function () {
        Store.restaurarPlatillo(resultado.platillo, resultado.indice);
        UI.toast(resultado.platillo.nombre + " restaurado");
      }
    });
  });

  /* ---- Categorías ------------------------------------------------------------ */

  function pintarCategorias() {
    UI.conservarFoco(dom.listaCategorias, dibujarCategorias);
  }

  function dibujarCategorias() {
    var items = estado.categorias.map(function (cat, i) {
      var usados = estado.platillos.filter(function (p) { return p.categoriaId === cat.id; }).length;

      var input = el("input", {
        class: "input cat-fila__input",
        value: cat.nombre,
        maxlength: 40,
        "aria-label": "Nombre de la categoría " + cat.nombre
      });
      input.addEventListener("change", function () {
        var limpio = this.value.trim();
        if (!limpio) {
          this.value = cat.nombre;
          UI.toast("El nombre de la categoría no puede quedar vacío");
          return;
        }
        if (limpio === cat.nombre) return;
        Store.renombrarCategoria(cat.id, limpio);
        UI.toast("Categoría renombrada a " + limpio);
      });

      return el("li", { class: "cat-fila", "data-id": cat.id }, [
        input,
        el("span", { class: "cat-fila__conteo", text: usados + (usados === 1 ? " platillo" : " platillos") }),
        el("div", { class: "cat-fila__orden" }, [
          el("button", {
            class: "icon-btn",
            type: "button",
            "aria-label": "Subir " + cat.nombre,
            disabled: i === 0 ? true : null,
            onclick: function () { Store.moverCategoria(cat.id, -1); }
          }, [icono("arriba", 18)]),
          el("button", {
            class: "icon-btn",
            type: "button",
            "aria-label": "Bajar " + cat.nombre,
            disabled: i === estado.categorias.length - 1 ? true : null,
            onclick: function () { Store.moverCategoria(cat.id, 1); }
          }, [icono("abajo", 18)])
        ]),
        el("button", {
          class: "icon-btn icon-btn--danger",
          type: "button",
          "aria-label": "Eliminar categoría " + cat.nombre,
          disabled: usados > 0 || estado.categorias.length <= 1 ? true : null,
          title: usados > 0 ? "Mueve o elimina antes sus platillos" : "Eliminar categoría",
          onclick: function () {
            var r = Store.eliminarCategoria(cat.id);
            if (!r.ok) {
              UI.toast(r.motivo === "no-vacia"
                ? "Primero mueve o elimina los platillos de esta categoría"
                : "La carta necesita al menos una categoría");
              return;
            }
            UI.toast("Categoría " + cat.nombre + " eliminada");
          }
        }, [icono("borrar", 18)])
      ]);
    });

    dom.listaCategorias.replaceChildren.apply(dom.listaCategorias, items);
  }

  dom.formCategoria.addEventListener("submit", function (evt) {
    evt.preventDefault();
    var nombre = dom.nuevaCategoria.value.trim();
    if (!nombre) {
      dom.nuevaCategoria.focus();
      return;
    }
    Store.crearCategoria(nombre);
    dom.nuevaCategoria.value = "";
    UI.toast("Categoría " + nombre + " creada");
    dom.nuevaCategoria.focus();
  });

  /* ---- Ajustes ---------------------------------------------------------------- */

  function pintarAjustes() {
    var s = estado.settings;
    if (document.activeElement && dom.formAjustes.contains(document.activeElement)) return;
    dom.setNombre.value = s.nombre;
    dom.setTagline.value = s.tagline || "";
    dom.setAviso.value = s.aviso || "";
    dom.setMoneda.value = s.moneda;
    dom.setLocale.value = s.locale;
  }

  dom.formAjustes.addEventListener("submit", function (evt) {
    evt.preventDefault();
    var campo = dom.setNombre.closest(".field");
    if (!dom.setNombre.value.trim()) {
      campo.setAttribute("data-invalid", "");
      dom.setNombre.focus();
      return;
    }
    campo.removeAttribute("data-invalid");
    Store.actualizarAjustes({
      nombre: dom.setNombre.value.trim(),
      tagline: dom.setTagline.value.trim(),
      aviso: dom.setAviso.value.trim(),
      moneda: dom.setMoneda.value,
      locale: dom.setLocale.value
    });
    UI.toast("Ajustes guardados");
  });

  /* ---- Exportar, importar, restablecer ----------------------------------------- */

  dom.exportar.addEventListener("click", function () {
    var blob = new Blob([Store.exportar()], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var fecha = new Date().toISOString().slice(0, 10);
    var enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = "menu-" + estado.settings.nombre.toLowerCase().replace(/\s+/g, "-") + "-" + fecha + ".json";
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    UI.toast("Respaldo descargado");
  });

  dom.importar.addEventListener("click", function () { dom.archivoImportar.click(); });

  dom.archivoImportar.addEventListener("change", function () {
    var archivo = this.files && this.files[0];
    if (!archivo) return;
    var input = this;

    if (!window.confirm("Importar reemplazará la carta actual por completo. ¿Continuar?")) {
      input.value = "";
      return;
    }

    var lector = new FileReader();
    lector.onload = function () {
      var r = Store.importar(String(lector.result));
      input.value = "";
      if (!r.ok) {
        UI.toast(r.motivo === "json-invalido"
          ? "El archivo no es un JSON válido"
          : "El archivo no tiene la estructura de una carta");
        return;
      }
      UI.toast("Carta importada: " + r.platillos + " platillos");
    };
    lector.onerror = function () {
      input.value = "";
      UI.toast("No se pudo leer el archivo");
    };
    lector.readAsText(archivo);
  });

  dom.restablecer.addEventListener("click", function () {
    if (!window.confirm("Esto borra la carta actual y vuelve a los datos de ejemplo. ¿Continuar?")) return;
    Store.restablecer();
    UI.toast("Carta restablecida a los datos de ejemplo");
  });

  /* ---- Sincronización ------------------------------------------------------------ */

  Store.subscribe(function (nuevo, info) {
    estado = nuevo;
    pintarResumen();
    pintarSelectorCategorias();
    pintarLista();
    pintarCategorias();
    pintarAjustes();
    if (info.remoto) UI.toast("La carta cambió en otra pestaña");
  });

  /* ---- Arranque -------------------------------------------------------------------- */

  activarTab("tab-platillos");
  pintarResumen();
  pintarSelectorCategorias();
  pintarLista();
  pintarCategorias();
  pintarAjustes();
})();
