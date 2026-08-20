/* ==========================================================================
   store.js — capa de datos del prototipo
   Simula la base de datos con localStorage y notifica cambios en vivo:
   - dentro de la misma pestaña, con un despachador interno de suscriptores
   - entre pestañas, con BroadcastChannel y el evento nativo "storage"
   Sustituir estas funciones por llamadas fetch() es todo lo que hará falta
   el día que exista un backend real.
   ========================================================================== */
(function (global) {
  "use strict";

  var KEY = "pruebalo.menu.v1";
  var CHANNEL_NAME = "pruebalo.sync";
  var SCHEMA_VERSION = 1;

  var ETIQUETAS = [
    { id: "vegetariano", nombre: "Vegetariano" },
    { id: "vegano", nombre: "Vegano" },
    { id: "picante", nombre: "Picante" },
    { id: "sin-gluten", nombre: "Sin gluten" },
    { id: "nuevo", nombre: "Nuevo" }
  ];

  var subscribers = [];
  var state = null;
  var channel = null;
  var ultimoError = null;

  try {
    channel = "BroadcastChannel" in global ? new BroadcastChannel(CHANNEL_NAME) : null;
  } catch (err) {
    channel = null;
  }

  /* ---- utilidades ------------------------------------------------------ */

  function uid(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  /** Devuelve el número si es un precio utilizable, o null. Vacío no es cero. */
  function precioValido(valor) {
    if (valor === null || valor === undefined || valor === "") return null;
    var n = Number(valor);
    return isFinite(n) && n >= 0 ? n : null;
  }

  function storageDisponible() {
    try {
      var probe = "__pruebalo_probe__";
      global.localStorage.setItem(probe, "1");
      global.localStorage.removeItem(probe);
      return true;
    } catch (err) {
      return false;
    }
  }

  var persistente = storageDisponible();

  /* ---- datos de ejemplo ------------------------------------------------ */

  function seed() {
    var cats = [
      { id: "cat_entradas", nombre: "Entradas" },
      { id: "cat_fuertes", nombre: "Platos fuertes" },
      { id: "cat_bebidas", nombre: "Bebidas" },
      { id: "cat_postres", nombre: "Postres" }
    ];

    function plato(categoriaId, nombre, descripcion, precio, extra) {
      var base = {
        id: uid("pla_"),
        categoriaId: categoriaId,
        nombre: nombre,
        descripcion: descripcion,
        precio: precio,
        agotado: false,
        destacado: false,
        promo: false,
        precioPromo: null,
        etiquetas: [],
        imagen: ""
      };
      if (extra) {
        Object.keys(extra).forEach(function (k) { base[k] = extra[k]; });
      }
      return base;
    }

    return {
      version: SCHEMA_VERSION,
      settings: {
        nombre: "pruebalo",
        tagline: "Cocina de barrio, sin prisas",
        moneda: "MXN",
        locale: "es-MX",
        aviso: "Los precios incluyen impuestos. Avísanos de cualquier alergia."
      },
      categorias: cats,
      platillos: [
        plato("cat_entradas", "Esquites de la casa",
          "Grano de elote salteado con epazote, mayonesa de chipotle, queso cotija y limón.", 78,
          { etiquetas: ["vegetariano", "picante"], destacado: true }),
        plato("cat_entradas", "Tostada de atún",
          "Atún curado en cítricos sobre tostada de maíz azul, aguacate y aceite de cilantro.", 132,
          { etiquetas: ["sin-gluten"] }),
        plato("cat_entradas", "Queso fundido con chorizo",
          "Mezcla de quesos oaxaca y menonita, chorizo artesanal y tortillas hechas a mano.", 145),
        plato("cat_entradas", "Sopa de tortilla",
          "Caldillo de jitomate asado, tiras de tortilla, aguacate, crema y chile pasilla.", 95,
          { etiquetas: ["vegetariano"] }),

        plato("cat_fuertes", "Tacos de birria",
          "Tres tacos dorados de res, consomé para remojar, cebolla y cilantro.", 189,
          { destacado: true, etiquetas: ["picante"] }),
        plato("cat_fuertes", "Pescado a la talla",
          "Filete de robalo con adobo de chile guajillo, arroz blanco y ensalada de nopal.", 265,
          { etiquetas: ["picante", "sin-gluten"] }),
        plato("cat_fuertes", "Enmoladas de pollo",
          "Tortillas rellenas de pollo bañadas en mole poblano, ajonjolí y cebolla morada.", 178,
          { promo: true, precioPromo: 139 }),
        plato("cat_fuertes", "Coliflor rostizada",
          "Coliflor entera al horno con pipián verde, semillas tostadas y hierbas.", 165,
          { etiquetas: ["vegano", "sin-gluten"], agotado: true }),
        plato("cat_fuertes", "Arrachera al carbón",
          "300 g de arrachera marinada, frijoles charros, guacamole y tortillas.", 298),

        plato("cat_bebidas", "Agua de horchata",
          "Arroz, canela y leche condensada. Jarra de un litro.", 65,
          { etiquetas: ["vegetariano"] }),
        plato("cat_bebidas", "Limonada de hierbabuena",
          "Limón exprimido al momento con hierbabuena fresca y un toque de miel.", 58,
          { etiquetas: ["vegano"] }),
        plato("cat_bebidas", "Michelada clara",
          "Cerveza clara, mezcla de la casa, salsas y escarchado de sal de gusano.", 89,
          { etiquetas: ["picante"], promo: true, precioPromo: 69 }),
        plato("cat_bebidas", "Café de olla",
          "Café de altura con piloncillo y canela, servido en jarrito.", 45,
          { etiquetas: ["vegano"] }),

        plato("cat_postres", "Flan de cajeta",
          "Flan napolitano con cajeta quemada y nuez garapiñada.", 88,
          { destacado: true, promo: true, precioPromo: 72 }),
        plato("cat_postres", "Churros con chocolate",
          "Seis churros recién hechos, azúcar canela y chocolate caliente para remojar.", 92,
          { etiquetas: ["vegetariano"] }),
        plato("cat_postres", "Nieve de mamey",
          "Dos bolas de nieve artesanal de mamey con galleta de amaranto.", 72,
          { etiquetas: ["sin-gluten"] })
      ]
    };
  }

  /* ---- normalización y persistencia ------------------------------------ */

  function normaliza(raw) {
    var base = seed();
    if (!raw || typeof raw !== "object") return base;

    var out = {
      version: SCHEMA_VERSION,
      settings: Object.assign({}, base.settings, raw.settings || {}),
      categorias: [],
      platillos: []
    };

    var vistas = {};
    (Array.isArray(raw.categorias) ? raw.categorias : []).forEach(function (c) {
      if (!c || typeof c.nombre !== "string" || !c.nombre.trim()) return;
      var id = typeof c.id === "string" && c.id ? c.id : uid("cat_");
      if (vistas[id]) return;
      vistas[id] = true;
      out.categorias.push({ id: id, nombre: c.nombre.trim() });
    });
    if (!out.categorias.length) out.categorias = base.categorias;

    var idsCat = out.categorias.map(function (c) { return c.id; });
    (Array.isArray(raw.platillos) ? raw.platillos : []).forEach(function (p) {
      if (!p || typeof p.nombre !== "string" || !p.nombre.trim()) return;
      var categoriaId = idsCat.indexOf(p.categoriaId) >= 0 ? p.categoriaId : idsCat[0];
      var precio = Number(p.precio);
      precio = isFinite(precio) && precio >= 0 ? precio : 0;

      // Una promoción solo existe si su precio es válido y menor que el regular.
      // Sin esta guarda, un precioPromo vacío se colaría como "gratis".
      var precioPromo = precioValido(p.precioPromo);
      var promo = p.promo === true && precioPromo !== null && precioPromo < precio;

      out.platillos.push({
        id: typeof p.id === "string" && p.id ? p.id : uid("pla_"),
        categoriaId: categoriaId,
        nombre: p.nombre.trim(),
        descripcion: typeof p.descripcion === "string" ? p.descripcion.trim() : "",
        precio: precio,
        promo: promo,
        precioPromo: promo ? precioPromo : null,
        agotado: p.agotado === true,
        destacado: p.destacado === true,
        etiquetas: Array.isArray(p.etiquetas)
          ? p.etiquetas.filter(function (t) {
              return ETIQUETAS.some(function (e) { return e.id === t; });
            })
          : [],
        imagen: typeof p.imagen === "string" ? p.imagen.trim() : ""
      });
    });

    return out;
  }

  function leerDisco() {
    if (!persistente) return null;
    try {
      var raw = global.localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      console.warn("[pruebalo] No se pudo leer localStorage:", err);
      return null;
    }
  }

  function escribirDisco() {
    if (!persistente) return true; // sin almacenamiento, el estado vive en memoria
    try {
      global.localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      console.warn("[pruebalo] No se pudo guardar en localStorage:", err);
      // Las fotos en Base64 son lo que puede llenar la cuota del navegador.
      ultimoError = (err && (err.name === "QuotaExceededError" || err.code === 22))
        ? "cuota"
        : "escritura";
      return false;
    }
  }

  function cargar() {
    var disco = leerDisco();
    if (disco) {
      state = normaliza(disco);
    } else {
      state = seed();
      escribirDisco();
    }
  }

  function notificar(motivo, remoto) {
    var snapshot = clone(state);
    subscribers.slice().forEach(function (fn) {
      try {
        fn(snapshot, { motivo: motivo, remoto: remoto === true });
      } catch (err) {
        console.error("[pruebalo] Error en suscriptor:", err);
      }
    });
  }

  /**
   * Persiste y avisa. Devuelve false si el navegador rechazó la escritura, para
   * que quien llama pueda revertir en lugar de dejar la pantalla mintiendo.
   */
  function commit(motivo) {
    ultimoError = null;
    if (!escribirDisco()) return false;
    notificar(motivo, false);
    if (channel) {
      try { channel.postMessage({ tipo: "cambio", motivo: motivo }); } catch (err) { /* noop */ }
    }
    return true;
  }

  function recargarDesdeFuera(motivo) {
    var disco = leerDisco();
    state = disco ? normaliza(disco) : seed();
    notificar(motivo || "sync", true);
  }

  /* ---- escuchas entre pestañas ----------------------------------------- */

  if (channel) {
    channel.onmessage = function (evt) {
      if (evt && evt.data && evt.data.tipo === "cambio") recargarDesdeFuera(evt.data.motivo);
    };
  }

  // Respaldo para navegadores sin BroadcastChannel. Con canal disponible no se
  // usa, para no repintar dos veces por cada cambio.
  if (!channel) {
    global.addEventListener("storage", function (evt) {
      if (evt.key === KEY) recargarDesdeFuera("storage");
    });
  }

  cargar();

  /* ---- formato de moneda ----------------------------------------------- */

  function money(valor) {
    var s = state.settings;
    var n = Number(valor) || 0;
    try {
      return new Intl.NumberFormat(s.locale || "es-MX", {
        style: "currency",
        currency: s.moneda || "MXN",
        minimumFractionDigits: n % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2
      }).format(n);
    } catch (err) {
      return "$" + n.toFixed(2);
    }
  }

  /* ---- API pública ------------------------------------------------------ */

  var Store = {
    ETIQUETAS: ETIQUETAS,
    persistente: persistente,

    getState: function () { return clone(state); },

    subscribe: function (fn) {
      if (typeof fn !== "function") return function () {};
      subscribers.push(fn);
      return function () {
        var i = subscribers.indexOf(fn);
        if (i >= 0) subscribers.splice(i, 1);
      };
    },

    nombreEtiqueta: function (id) {
      var e = ETIQUETAS.filter(function (t) { return t.id === id; })[0];
      return e ? e.nombre : id;
    },

    categoriaDe: function (platillo) {
      var c = state.categorias.filter(function (x) { return x.id === platillo.categoriaId; })[0];
      return c ? clone(c) : null;
    },

    money: money,

    /** Precio que realmente paga el comensal hoy. */
    precioActual: function (platillo) {
      return platillo.promo && platillo.precioPromo !== null ? platillo.precioPromo : platillo.precio;
    },

    /** Porcentaje de descuento redondeado, o 0 si no hay promoción. */
    descuento: function (platillo) {
      if (!platillo.promo || platillo.precioPromo === null || !platillo.precio) return 0;
      return Math.round((1 - platillo.precioPromo / platillo.precio) * 100);
    },

    /** "cuota" cuando la última escritura no cupo en el navegador. */
    ultimoError: function () { return ultimoError; },

    /* --- platillos --- */
    crearPlatillo: function (datos) {
      var respaldo = clone(state);
      var precio = Number(datos.precio) || 0;
      var promoPrecio = precioValido(datos.precioPromo);
      var promo = datos.promo === true && promoPrecio !== null && promoPrecio < precio;
      var nuevo = {
        id: uid("pla_"),
        categoriaId: datos.categoriaId,
        nombre: String(datos.nombre || "").trim(),
        descripcion: String(datos.descripcion || "").trim(),
        precio: precio,
        promo: promo,
        precioPromo: promo ? promoPrecio : null,
        agotado: datos.agotado === true,
        destacado: datos.destacado === true,
        etiquetas: Array.isArray(datos.etiquetas) ? datos.etiquetas.slice() : [],
        imagen: String(datos.imagen || "").trim()
      };
      state.platillos.push(nuevo);
      if (!commit("platillo:crear")) {
        state = respaldo;
        return null;
      }
      return clone(nuevo);
    },

    actualizarPlatillo: function (id, datos) {
      var respaldo = clone(state);
      var p = state.platillos.filter(function (x) { return x.id === id; })[0];
      if (!p) return null;
      if ("nombre" in datos) p.nombre = String(datos.nombre).trim();
      if ("descripcion" in datos) p.descripcion = String(datos.descripcion).trim();
      if ("precio" in datos) p.precio = Number(datos.precio) || 0;
      if ("categoriaId" in datos) p.categoriaId = datos.categoriaId;
      if ("agotado" in datos) p.agotado = datos.agotado === true;
      if ("destacado" in datos) p.destacado = datos.destacado === true;
      if ("promo" in datos || "precioPromo" in datos) {
        var nuevoPromo = precioValido("precioPromo" in datos ? datos.precioPromo : p.precioPromo);
        var activa = ("promo" in datos ? datos.promo === true : p.promo === true);
        p.promo = activa && nuevoPromo !== null && nuevoPromo < p.precio;
        p.precioPromo = p.promo ? nuevoPromo : null;
      } else if (p.promo && p.precioPromo !== null && p.precioPromo >= p.precio) {
        // Subir el precio regular por debajo de la promo la deja sin sentido.
        p.promo = false;
        p.precioPromo = null;
      }
      if ("etiquetas" in datos) p.etiquetas = Array.isArray(datos.etiquetas) ? datos.etiquetas.slice() : [];
      if ("imagen" in datos) p.imagen = String(datos.imagen).trim();
      if (!commit("platillo:actualizar")) {
        state = respaldo;
        return null;
      }
      return clone(p);
    },

    alternarAgotado: function (id) {
      var p = state.platillos.filter(function (x) { return x.id === id; })[0];
      if (!p) return null;
      p.agotado = !p.agotado;
      commit("platillo:agotado");
      return clone(p);
    },

    /** Devuelve { platillo, indice } para poder deshacer la eliminación. */
    eliminarPlatillo: function (id) {
      var i = -1;
      state.platillos.forEach(function (p, idx) { if (p.id === id) i = idx; });
      if (i < 0) return null;
      var removido = state.platillos.splice(i, 1)[0];
      commit("platillo:eliminar");
      return { platillo: clone(removido), indice: i };
    },

    restaurarPlatillo: function (platillo, indice) {
      var i = typeof indice === "number" ? Math.max(0, Math.min(indice, state.platillos.length)) : state.platillos.length;
      state.platillos.splice(i, 0, clone(platillo));
      commit("platillo:restaurar");
      return clone(platillo);
    },

    /* --- categorías --- */
    crearCategoria: function (nombre) {
      var limpio = String(nombre || "").trim();
      if (!limpio) return null;
      var existente = state.categorias.filter(function (c) {
        return c.nombre.toLowerCase() === limpio.toLowerCase();
      })[0];
      if (existente) return clone(existente);
      var cat = { id: uid("cat_"), nombre: limpio };
      state.categorias.push(cat);
      commit("categoria:crear");
      return clone(cat);
    },

    renombrarCategoria: function (id, nombre) {
      var c = state.categorias.filter(function (x) { return x.id === id; })[0];
      if (!c) return null;
      var limpio = String(nombre || "").trim();
      if (!limpio) return null;
      c.nombre = limpio;
      commit("categoria:renombrar");
      return clone(c);
    },

    eliminarCategoria: function (id) {
      var conPlatillos = state.platillos.some(function (p) { return p.categoriaId === id; });
      if (conPlatillos) return { ok: false, motivo: "no-vacia" };
      if (state.categorias.length <= 1) return { ok: false, motivo: "ultima" };
      state.categorias = state.categorias.filter(function (c) { return c.id !== id; });
      commit("categoria:eliminar");
      return { ok: true };
    },

    moverCategoria: function (id, delta) {
      var i = -1;
      state.categorias.forEach(function (c, idx) { if (c.id === id) i = idx; });
      var destino = i + delta;
      if (i < 0 || destino < 0 || destino >= state.categorias.length) return false;
      var tmp = state.categorias[i];
      state.categorias[i] = state.categorias[destino];
      state.categorias[destino] = tmp;
      commit("categoria:mover");
      return true;
    },

    /* --- ajustes y datos --- */
    actualizarAjustes: function (datos) {
      state.settings = Object.assign({}, state.settings, datos);
      commit("ajustes");
      return clone(state.settings);
    },

    exportar: function () {
      return JSON.stringify(state, null, 2);
    },

    importar: function (texto) {
      var parsed;
      try {
        parsed = JSON.parse(texto);
      } catch (err) {
        return { ok: false, motivo: "json-invalido" };
      }
      if (!parsed || !Array.isArray(parsed.platillos)) {
        return { ok: false, motivo: "estructura" };
      }
      state = normaliza(parsed);
      commit("importar");
      return { ok: true, platillos: state.platillos.length };
    },

    restablecer: function () {
      state = seed();
      commit("restablecer");
      return clone(state);
    }
  };

  global.Store = Store;
})(window);
