/* ==========================================================================
   ui.js — piezas de interfaz compartidas por las dos vistas
   Sheet accesible (foco atrapado, Esc, arrastre para cerrar) y toasts con
   acción opcional para deshacer.
   ========================================================================== */
(function (global) {
  "use strict";

  var FOCUSABLE = [
    "a[href]", "button:not([disabled])", "input:not([disabled])",
    "select:not([disabled])", "textarea:not([disabled])", "[tabindex]:not([tabindex='-1'])"
  ].join(",");

  var sinMovimiento = global.matchMedia
    ? global.matchMedia("(prefers-reduced-motion: reduce)")
    : { matches: false };

  var abiertas = 0;

  function focusables(root) {
    return Array.prototype.filter.call(root.querySelectorAll(FOCUSABLE), function (el) {
      return el.offsetParent !== null || el === document.activeElement;
    });
  }

  function bloquearScroll(bloquear) {
    document.documentElement.style.overflow = bloquear ? "hidden" : "";
  }

  /* ---- Sheet ------------------------------------------------------------ */

  function Sheet(el, opciones) {
    this.el = el;
    this.opciones = opciones || {};
    this.panel = el.querySelector(".sheet__panel");
    this.abierta = false;
    this.ultimoFoco = null;
    this._cerrarTimer = null;

    var self = this;

    el.addEventListener("click", function (evt) {
      if (evt.target.closest("[data-sheet-close]")) {
        evt.preventDefault();
        self.close();
      }
    });

    el.addEventListener("keydown", function (evt) {
      if (evt.key === "Escape") {
        evt.stopPropagation();
        self.close();
        return;
      }
      if (evt.key !== "Tab") return;
      var lista = focusables(self.panel);
      if (!lista.length) return;
      var primero = lista[0];
      var ultimo = lista[lista.length - 1];
      if (evt.shiftKey && document.activeElement === primero) {
        evt.preventDefault();
        ultimo.focus();
      } else if (!evt.shiftKey && document.activeElement === ultimo) {
        evt.preventDefault();
        primero.focus();
      }
    });

    this._activarArrastre();
  }

  /** Arrastrar el asa hacia abajo cierra la hoja (patrón nativo en móvil). */
  Sheet.prototype._activarArrastre = function () {
    var grip = this.el.querySelector(".sheet__grip");
    if (!grip) return;
    var self = this;
    var inicio = 0;
    var delta = 0;
    var arrastrando = false;

    grip.addEventListener("pointerdown", function (evt) {
      if (global.innerWidth >= 860) return;
      arrastrando = true;
      delta = 0;
      inicio = evt.clientY;
      grip.setPointerCapture(evt.pointerId);
      self.el.setAttribute("data-dragging", "");
    });

    grip.addEventListener("pointermove", function (evt) {
      if (!arrastrando) return;
      delta = Math.max(0, evt.clientY - inicio);
      self.panel.style.transform = "translateY(" + delta + "px)";
    });

    function soltar() {
      if (!arrastrando) return;
      arrastrando = false;
      self.el.removeAttribute("data-dragging");
      self.panel.style.transform = "";
      if (delta > 110) self.close();
    }

    grip.addEventListener("pointerup", soltar);
    grip.addEventListener("pointercancel", soltar);
  };

  Sheet.prototype.open = function () {
    if (this.abierta) return;
    if (this._cerrarTimer) {
      clearTimeout(this._cerrarTimer);
      this._cerrarTimer = null;
    }
    this.abierta = true;
    this.ultimoFoco = document.activeElement;
    this.el.hidden = false;
    abiertas += 1;
    bloquearScroll(true);

    var self = this;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        self.el.setAttribute("data-open", "");
        var objetivo = self.opciones.focoInicial
          ? self.panel.querySelector(self.opciones.focoInicial)
          : null;
        (objetivo || focusables(self.panel)[0] || self.panel).focus();
      });
    });
  };

  Sheet.prototype.close = function () {
    if (!this.abierta) return;
    if (typeof this.opciones.antesDeCerrar === "function" && this.opciones.antesDeCerrar() === false) {
      return;
    }
    this.abierta = false;
    this.el.removeAttribute("data-open");
    abiertas = Math.max(0, abiertas - 1);
    if (!abiertas) bloquearScroll(false);

    var self = this;
    var espera = sinMovimiento.matches ? 0 : 320;
    this._cerrarTimer = setTimeout(function () {
      self.el.hidden = true;
      self._cerrarTimer = null;
      if (self.ultimoFoco && document.contains(self.ultimoFoco)) self.ultimoFoco.focus();
      if (typeof self.opciones.alCerrar === "function") self.opciones.alCerrar();
    }, espera);
  };

  /* ---- Toasts ----------------------------------------------------------- */

  function contenedorToasts() {
    var el = document.querySelector(".toaster");
    if (!el) {
      el = document.createElement("div");
      el.className = "toaster";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    return el;
  }

  function toast(mensaje, opciones) {
    opciones = opciones || {};
    var duracion = opciones.duracion || (opciones.accion ? 6000 : 3600);
    var cont = contenedorToasts();

    var el = document.createElement("div");
    el.className = "toast";

    var texto = document.createElement("span");
    texto.className = "toast__text";
    texto.textContent = mensaje;
    el.appendChild(texto);

    var timer;
    function salir() {
      clearTimeout(timer);
      el.setAttribute("data-leaving", "");
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, sinMovimiento.matches ? 0 : 160);
    }

    if (opciones.accion) {
      var boton = document.createElement("button");
      boton.type = "button";
      boton.className = "toast__action";
      boton.textContent = opciones.accion;
      boton.addEventListener("click", function () {
        salir();
        if (typeof opciones.alAccionar === "function") opciones.alAccionar();
      });
      el.appendChild(boton);
    }

    cont.appendChild(el);
    timer = setTimeout(salir, duracion);
    return { cerrar: salir };
  }

  /* ---- Utilidades varias ------------------------------------------------ */

  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments;
      var self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }

  // Marcas diacriticas combinantes (U+0300 a U+036F), en ASCII puro.
  var RANGO_ACENTOS = new RegExp("[" + String.fromCharCode(768) + "-" + String.fromCharCode(879) + "]", "g");

  function normalizar(texto) {
    return String(texto || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(RANGO_ACENTOS, ""); // quita acentos al buscar
  }

  /**
   * Vuelve a dibujar una lista sin perder el foco del teclado: recuerda en qué
   * fila (data-id) y en qué control estaba el usuario y lo devuelve al terminar.
   */
  function conservarFoco(contenedor, render) {
    var activo = document.activeElement;
    var ref = null;

    if (activo && contenedor.contains(activo)) {
      var fila = activo.closest("[data-id]");
      if (fila) {
        var clase = (activo.getAttribute("class") || "").split(/\s+/)[0];
        var selector = clase ? "." + clase : activo.tagName.toLowerCase();
        var iguales = Array.prototype.slice.call(fila.querySelectorAll(selector));
        ref = {
          id: fila.getAttribute("data-id"),
          selector: selector,
          indice: Math.max(0, iguales.indexOf(activo))
        };
      }
    }

    render();

    if (!ref) return;
    var destino = contenedor.querySelector('[data-id="' + ref.id + '"]');
    if (!destino) return;
    var candidatos = destino.querySelectorAll(ref.selector);
    var elegido = candidatos[ref.indice] || candidatos[0];
    if (elegido) elegido.focus();
  }

  function el(tag, props, hijos) {
    var nodo = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        if (k === "class") nodo.className = props[k];
        else if (k === "text") nodo.textContent = props[k];
        else if (k === "html") nodo.innerHTML = props[k];
        else if (k.indexOf("on") === 0 && typeof props[k] === "function") {
          nodo.addEventListener(k.slice(2).toLowerCase(), props[k]);
        } else if (props[k] !== null && props[k] !== undefined && props[k] !== false) {
          nodo.setAttribute(k, props[k] === true ? "" : props[k]);
        }
      });
    }
    (hijos || []).forEach(function (h) {
      if (h === null || h === undefined || h === false) return;
      nodo.appendChild(typeof h === "string" ? document.createTextNode(h) : h);
    });
    return nodo;
  }

  function icono(nombre, tamano) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", tamano || 20);
    svg.setAttribute("height", tamano || 20);
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    var use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#i-" + nombre);
    svg.appendChild(use);
    return svg;
  }

  global.UI = {
    Sheet: Sheet,
    toast: toast,
    debounce: debounce,
    normalizar: normalizar,
    conservarFoco: conservarFoco,
    el: el,
    icono: icono,
    sinMovimiento: sinMovimiento
  };
})(window);
