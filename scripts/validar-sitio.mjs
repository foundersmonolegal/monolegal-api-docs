#!/usr/bin/env node
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const SHA256_LOGO_OFICIAL =
  "5b11aa0d2a7ad6d48e52709b25c051b3f1d463d5e8a9af5b85d0949197e2ec79";
const BYTES_LOGO_OFICIAL = 15063;

const PARADAS_DEGRADADO_OFICIAL = [
  "#59F23D",
  "#71E635",
  "#92D62C",
  "#A5CD27",
  "#ADCA25",
  "#A9C827",
  "#9DC430",
  "#89BE3F",
  "#83BC44",
  "#A9CB2F",
  "#C8D81E",
  "#E0E110",
  "#F1E807",
  "#FBEC01",
  "#FFEE00",
  "#D38E0E",
  "#BF6116",
];

const GRUPOS_REFERENCIA_ESPERADOS = [
  "1. Autenticación y cuenta",
  "2. Procesos",
  "3. Acciones sobre un proceso",
  "4. Documentos",
  "5. Registro de procesos",
  "6. Eliminación",
  "7. Notificaciones de cambios",
  "8. Cambios del día",
  "9. Resultado de la consulta y costos",
  "10. Catálogos",
];

const GUIAS_ESPERADAS = [
  "guias/registrar-procesos",
  "guias/consultar-actuaciones",
  "guias/cambios-del-dia",
  "guias/descargar-documentos",
  "guias/eliminar-procesos",
];

const PAGINAS_PROXIMAMENTE = [
  "guias/registrar-procesos",
  "guias/consultar-actuaciones",
  "guias/cambios-del-dia",
  "guias/descargar-documentos",
  "guias/eliminar-procesos",
  "referencia/autenticacion-y-cuenta/cuenta",
  "referencia/procesos/proximamente",
  "referencia/acciones-proceso/proximamente",
  "referencia/documentos/proximamente",
  "referencia/registro-procesos/proximamente",
  "referencia/eliminacion/proximamente",
  "referencia/notificaciones/proximamente",
  "referencia/cambios-del-dia/proximamente",
  "referencia/consultas-y-costos/proximamente",
  "referencia/catalogos/proximamente",
  "valores-fijos",
  "registro-de-cambios",
];

const REGEX_CORREO = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const REGEX_RADICADO = /\b\d{23}\b/g;
const REGEX_JWT =
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;

// Valores 100 % ficticios definidos en openapi/openapi.json del contrato público
const CORREOS_FICTICIOS_PERMITIDOS = new Set([
  "integraciones@firmaejemplo.co",
]);
const RADICADOS_FICTICIOS_PERMITIDOS = new Set(["11001310300120260012300"]);
const JWTS_FICTICIOS_PERMITIDOS = new Set([
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI5MDAwMSIsImV4cCI6MTgwMzI5OTQwMH0.firma_ficticia_ejemplo",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI5MDAwMiJ9.firma_ficticia_sin_exp",
]);

function leerTexto(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function leerDocsJson() {
  const raw = leerTexto("docs.json");
  return { raw, data: JSON.parse(raw) };
}

function extraerRutasNavegacion(nodos, salida = []) {
  for (const nodo of nodos) {
    if (typeof nodo === "string") {
      salida.push(nodo);
    } else if (nodo && typeof nodo === "object" && Array.isArray(nodo.pages)) {
      extraerRutasNavegacion(nodo.pages, salida);
    }
  }
  return salida;
}

function listarArchivosMdxEnDisco(dirAbs, baseAbs = dirAbs, salida = []) {
  for (const entrada of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    if (
      entrada.name.startsWith(".") ||
      entrada.name === "node_modules" ||
      entrada.name === "scripts" ||
      entrada.name === "snippets" ||
      entrada.name === "drafts"
    ) {
      continue;
    }
    const rutaAbs = path.join(dirAbs, entrada.name);
    if (entrada.isDirectory()) {
      listarArchivosMdxEnDisco(rutaAbs, baseAbs, salida);
    } else if (
      entrada.isFile() &&
      entrada.name.endsWith(".mdx") &&
      !entrada.name.endsWith(".draft.mdx")
    ) {
      const rel = path
        .relative(baseAbs, rutaAbs)
        .split(path.sep)
        .join("/")
        .replace(/\.mdx$/, "");
      salida.push(rel);
    }
  }
  return salida.sort();
}

function limpiarValorYamlEscalar(rawValor) {
  const limpio = rawValor.trim();
  if (
    (limpio.startsWith('"') && limpio.endsWith('"') && limpio.length >= 2) ||
    (limpio.startsWith("'") && limpio.endsWith("'") && limpio.length >= 2)
  ) {
    return limpio.slice(1, -1).trim();
  }
  return limpio.replace(/\s+#.*$/, "").trim();
}

function extraerFrontmatter(contenido, archivo) {
  const match = contenido.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  assert.ok(
    match,
    `${archivo} debe comenzar con un bloque frontmatter YAML válido`
  );
  const bloque = match[1];
  const campos = {};
  for (const linea of bloque.split(/\r?\n/)) {
    const m = linea.match(/^([A-Za-z0-9_-]+):\s*(.+?)\s*$/);
    if (m) {
      campos[m[1]] = limpiarValorYamlEscalar(m[2]);
    }
  }
  assert.ok(
    campos.title && campos.title.length > 0,
    `${archivo} debe definir frontmatter title no vacío`
  );
  assert.ok(
    campos.description && campos.description.length > 0,
    `${archivo} debe definir frontmatter description no vacío`
  );
  return campos;
}

function validarHojaCssMarca(cssRaw) {
  const cssActivo = cssRaw.replace(/\/\*[\s\S]*?\*\//g, "");

  for (const token of [
    "#9AD306",
    "#0088CC",
    "#486907",
    "#353535",
    "#606060",
    "#FFFFFF",
    "DM Sans",
  ]) {
    assert.ok(
      cssActivo.toUpperCase().includes(token.toUpperCase()),
      `estilos/monolegal.css debe aplicar activamente (fuera de comentarios) el token ${token}`
    );
  }

  const declaradas = new Set(
    [...cssActivo.matchAll(/(--monolegal-[a-z0-9-]+)\s*:/gi)].map((m) =>
      m[1].toLowerCase()
    )
  );
  assert.ok(
    declaradas.size > 0,
    "estilos/monolegal.css debe declarar tokens institucionales --monolegal-*"
  );
  for (const variable of declaradas) {
    const patronUso = new RegExp(`var\\(\\s*${variable}\\b`, "i");
    assert.ok(
      patronUso.test(cssActivo),
      `El token CSS ${variable} está declarado pero ningún componente lo usa`
    );
  }

  assert.equal(
    /main\s+a(?::not\(\.card\))?(?::not\(\[role=["']tab["']\]\))*\s*[,{]/i.test(
      cssActivo
    ),
    false,
    "estilos/monolegal.css no debe usar un selector global main a sin excluir heading-anchor"
  );
  assert.ok(
    /a\[data-component-item=["']heading-anchor["']\][\s\S]{0,300}?(?:#353535|var\(--monolegal-text-primary\))/i.test(
      cssActivo
    ),
    "Los enlaces ancla de títulos (heading-anchor) deben conservar el color de texto principal #353535"
  );
  assert.ok(
    /:not\(\[data-component-item=["']heading-anchor["']\]\)/i.test(cssActivo),
    "La regla de enlaces #0088CC debe excluir explícitamente data-component-item=\"heading-anchor\""
  );

  assert.equal(
    /Logo-monoleal-WEB\.svg[\s\S]{0,250}invert\(/i.test(cssActivo),
    false,
    "estilos/monolegal.css no debe invertir los colores del logotipo"
  );
}

function validarHigieneDatosFicticios(contenido, archivo) {
  const correos = [...contenido.matchAll(REGEX_CORREO)].map((m) =>
    m[0].toLowerCase()
  );
  const correosNoAutorizados = correos.filter(
    (correo) => !CORREOS_FICTICIOS_PERMITIDOS.has(correo)
  );
  assert.deepEqual(
    correosNoAutorizados,
    [],
    `${archivo} contiene direcciones de correo no autorizadas: ${correosNoAutorizados.join(", ")}`
  );

  const radicados = [...contenido.matchAll(REGEX_RADICADO)].map((m) => m[0]);
  const radicadosNoAutorizados = radicados.filter(
    (radicado) => !RADICADOS_FICTICIOS_PERMITIDOS.has(radicado)
  );
  assert.deepEqual(
    radicadosNoAutorizados,
    [],
    `${archivo} contiene radicados de 23 dígitos no autorizados: ${radicadosNoAutorizados.join(", ")}`
  );

  const jwts = [...contenido.matchAll(REGEX_JWT)].map((m) => m[0]);
  const jwtsNoAutorizados = jwts.filter(
    (jwt) => !JWTS_FICTICIOS_PERMITIDOS.has(jwt)
  );
  assert.deepEqual(
    jwtsNoAutorizados,
    [],
    `${archivo} contiene tokens JWT no autorizados: ${jwtsNoAutorizados.join(", ")}`
  );

  assert.equal(
    /mailto:/i.test(contenido),
    false,
    `${archivo} no debe contener enlaces mailto:`
  );
}

function validarContenidoPaginaMdx(
  contenido,
  mdxRel,
  existeDestinoFn,
  { requiereFrontmatter = true } = {}
) {
  if (requiereFrontmatter) {
    extraerFrontmatter(contenido, mdxRel);
  }

  validarHigieneDatosFicticios(contenido, mdxRel);

  const enlacesInternos = [
    ...[...contenido.matchAll(/href="(\/[^"#?]*)"/g)].map((m) => m[1]),
    ...[...contenido.matchAll(/\]\((\/[^)#?]*)\)/g)].map((m) => m[1]),
  ];
  for (const enlace of enlacesInternos) {
    const destino = enlace === "/" ? "index" : enlace.replace(/^\//, "");
    assert.ok(
      existeDestinoFn(destino),
      `Enlace interno roto en ${mdxRel}: ${enlace}`
    );
  }
}

function validarTokensYModoClaro() {
  const { raw, data: docs } = leerDocsJson();

  assert.equal(docs.theme, "mint", "docs.json debe usar el tema mint");
  assert.equal(
    docs.name,
    "Monolegal API",
    "docs.json debe titularse Monolegal API"
  );

  assert.equal(
    docs.appearance?.default,
    "light",
    "appearance.default debe ser light"
  );
  assert.equal(
    docs.appearance?.strict,
    true,
    "appearance.strict debe ser true (modo claro estricto sin selector oscuro)"
  );

  assert.equal(
    docs.background?.color?.light?.toUpperCase(),
    "#FFFFFF",
    "El fondo en modo claro debe ser #FFFFFF"
  );

  assert.equal(
    docs.colors?.primary?.toUpperCase(),
    "#9AD306",
    "colors.primary debe ser #9AD306"
  );
  assert.equal(
    docs.colors?.light?.toUpperCase(),
    "#0088CC",
    "colors.light debe ser #0088CC"
  );
  assert.equal(
    docs.colors?.dark?.toUpperCase(),
    "#486907",
    "colors.dark debe ser #486907"
  );

  assert.equal(
    docs.fonts?.family,
    "DM Sans",
    "fonts.family debe ser DM Sans"
  );

  assert.equal(
    docs.logo?.light,
    "/logo/Logo-monoleal-WEB.svg",
    "logo.light debe apuntar a /logo/Logo-monoleal-WEB.svg"
  );
  assert.equal(
    docs.logo?.dark,
    "/logo/Logo-monoleal-WEB.svg",
    "logo.dark debe apuntar a /logo/Logo-monoleal-WEB.svg"
  );
  assert.equal(
    "favicon" in docs,
    false,
    "docs.json no debe definir favicon hasta recibir el isotipo original"
  );

  assert.equal(
    docs.api?.playground?.display,
    "none",
    "api.playground.display debe estar desactivado (none)"
  );

  const enlacesNavbar = docs.navbar?.links ?? [];
  assert.ok(
    enlacesNavbar.some(
      (l) => l.href === "https://helpcenter.monolegal.co" && l.label
    ),
    "navbar.links debe incluir el enlace de soporte a https://helpcenter.monolegal.co"
  );
  assert.equal(
    "primary" in (docs.navbar ?? {}),
    false,
    "navbar no debe conservar botones demo de la plantilla"
  );

  const bloquesFooter = docs.footer?.links ?? [];
  assert.ok(
    bloquesFooter.some((b) => b.header === "© 2026 Monolegal"),
    "footer.links debe mostrar el aviso legal © 2026 Monolegal"
  );
  assert.equal(
    "socials" in (docs.footer ?? {}),
    false,
    "footer no debe incluir redes sociales demo de la plantilla"
  );
  assert.equal(
    "contextual" in docs,
    false,
    "docs.json no debe conservar el menú contextual demo de la plantilla"
  );

  assert.equal(
    /mailto:/i.test(raw),
    false,
    "docs.json no debe contener enlaces mailto:"
  );

  const rawSinSchema = raw.replace(
    /"\$schema"\s*:\s*"https:\/\/mintlify\.com\/docs\.json"/,
    ""
  );
  for (const resto of [
    "Mintlify Starter Kit",
    "mintlify.com/docs",
    "mintlify.com/blog",
    "app.mintlify.com",
    "x.com/mintlify",
    "github.com/mintlify",
    "linkedin.com/company/mintlify",
  ]) {
    assert.equal(
      rawSinSchema.includes(resto),
      false,
      `docs.json no debe contener restos de la plantilla: ${resto}`
    );
  }

  for (const eliminado of [
    "favicon.svg",
    "logo/light.svg",
    "logo/dark.svg",
    "quickstart.mdx",
    "AGENTS.md",
  ]) {
    assert.equal(
      fs.existsSync(path.join(ROOT, eliminado)),
      false,
      `El archivo de plantilla ${eliminado} debe haberse eliminado`
    );
  }

  const cssPath = path.join(ROOT, "estilos/monolegal.css");
  assert.ok(fs.existsSync(cssPath), "Debe existir estilos/monolegal.css");
  validarHojaCssMarca(fs.readFileSync(cssPath, "utf8"));
}

function validarIntegridadLogoOriginal() {
  const logoPath = path.join(ROOT, "logo/Logo-monoleal-WEB.svg");
  assert.ok(
    fs.existsSync(logoPath),
    "Debe existir logo/Logo-monoleal-WEB.svg"
  );

  const bytes = fs.readFileSync(logoPath);
  assert.equal(
    bytes.length,
    BYTES_LOGO_OFICIAL,
    `El logotipo debe tener exactamente ${BYTES_LOGO_OFICIAL} bytes`
  );

  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  assert.equal(
    sha256,
    SHA256_LOGO_OFICIAL,
    "El logotipo debe coincidir byte a byte con el activo SVG original de Monolegal"
  );

  const svg = bytes.toString("utf8");
  assert.ok(
    svg.includes('viewBox="0 0 130 59"'),
    'El logotipo debe conservar viewBox="0 0 130 59"'
  );
  assert.ok(
    svg.includes('fill="#383838"'),
    "El wordmark MONOLEGAL debe conservar #383838"
  );
  assert.ok(
    svg.includes('fill="#8EBB38"'),
    "El glifo interno debe conservar #8EBB38"
  );
  assert.ok(
    svg.includes('stroke="#3A3A3A"'),
    "La línea divisora debe conservar #3A3A3A"
  );

  const paradas = [...svg.matchAll(/stop-color="(#[0-9A-Fa-f]{6})"/g)].map((m) =>
    m[1].toUpperCase()
  );
  assert.deepEqual(
    paradas,
    PARADAS_DEGRADADO_OFICIAL,
    "El logotipo debe conservar intactas las 17 paradas del degradado oficial"
  );
}

function validarArbolCompletoNavegacionSinRutasRotas() {
  const { data: docs } = leerDocsJson();

  const idiomas = docs.navigation?.languages ?? [];
  assert.equal(
    idiomas.length,
    1,
    "Debe declararse un idioma principal en navigation.languages"
  );
  assert.equal(
    idiomas[0].language,
    "es",
    "El idioma del sitio debe ser español (es)"
  );
  assert.equal(
    idiomas[0].default,
    true,
    "El español debe ser el idioma predeterminado"
  );

  const seccionesRaiz = idiomas[0].pages ?? [];
  assert.equal(
    seccionesRaiz.length,
    9,
    "El menú raíz debe contener exactamente las 9 secciones obligatorias"
  );

  assert.equal(seccionesRaiz[0], "index", "Sección 1 debe ser index (Inicio)");
  assert.equal(
    seccionesRaiz[1],
    "primeros-pasos",
    "Sección 2 debe ser primeros-pasos"
  );
  assert.equal(
    seccionesRaiz[2],
    "autenticacion",
    "Sección 3 debe ser autenticacion"
  );
  assert.equal(
    seccionesRaiz[3],
    "procesos/vision-general",
    "Sección 4 debe ser procesos/vision-general"
  );
  assert.equal(
    seccionesRaiz[4]?.group,
    "Guías",
    "Sección 5 debe ser el grupo Guías"
  );
  assert.deepEqual(
    seccionesRaiz[4]?.pages,
    GUIAS_ESPERADAS,
    "Guías debe contener las 5 guías obligatorias"
  );

  const refGrupo = seccionesRaiz[5];
  assert.equal(
    refGrupo?.group,
    "Referencia de la API",
    "Sección 6 debe ser el grupo Referencia de la API"
  );
  const subgrupos = (refGrupo?.pages ?? []).map((g) => g.group);
  assert.deepEqual(
    subgrupos,
    GRUPOS_REFERENCIA_ESPERADOS,
    "Referencia de la API debe contener exactamente los 10 grupos de la propuesta v4"
  );

  assert.equal(
    seccionesRaiz[6],
    "valores-fijos",
    "Sección 7 debe ser valores-fijos"
  );
  assert.equal(seccionesRaiz[7], "errores", "Sección 8 debe ser errores");
  assert.equal(
    seccionesRaiz[8],
    "registro-de-cambios",
    "Sección 9 debe ser registro-de-cambios"
  );

  const todasLasRutas = extraerRutasNavegacion(seccionesRaiz);
  const rutasUnicas = new Set(todasLasRutas);
  assert.equal(
    rutasUnicas.size,
    todasLasRutas.length,
    "No debe haber rutas duplicadas en docs.json"
  );

  const mdxEnDisco = listarArchivosMdxEnDisco(ROOT);
  const huerfanos = mdxEnDisco.filter((ruta) => !rutasUnicas.has(ruta));
  assert.deepEqual(
    huerfanos,
    [],
    `No deben existir páginas MDX huérfanas fuera de docs.json: ${huerfanos.join(", ")}`
  );

  const existeDestinoEnDisco = (destino) =>
    fs.existsSync(path.join(ROOT, `${destino}.mdx`)) ||
    fs.existsSync(path.join(ROOT, destino));

  for (const ruta of todasLasRutas) {
    const mdxRel = `${ruta}.mdx`;
    const mdxAbs = path.join(ROOT, mdxRel);
    assert.ok(
      fs.existsSync(mdxAbs),
      `Falta el archivo MDX referenciado en docs.json: ${mdxRel}`
    );

    const contenido = fs.readFileSync(mdxAbs, "utf8");
    validarContenidoPaginaMdx(contenido, mdxRel, existeDestinoEnDisco);
  }

  const snippetsDir = path.join(ROOT, "snippets");
  if (fs.existsSync(snippetsDir)) {
    for (const entrada of fs.readdirSync(snippetsDir, { withFileTypes: true })) {
      if (entrada.isFile() && entrada.name.endsWith(".mdx")) {
        const snippetRel = `snippets/${entrada.name}`;
        const contenido = fs.readFileSync(
          path.join(snippetsDir, entrada.name),
          "utf8"
        );
        validarContenidoPaginaMdx(contenido, snippetRel, existeDestinoEnDisco, {
          requiereFrontmatter: false,
        });
      }
    }
  }

  for (const rutaFutura of PAGINAS_PROXIMAMENTE) {
    const contenido = leerTexto(`${rutaFutura}.mdx`);
    assert.ok(
      contenido.includes("Próximamente"),
      `La página futura ${rutaFutura}.mdx debe mostrar visiblemente "Próximamente"`
    );
  }

  const readme = leerTexto("README.md");
  assert.equal(
    readme.includes("Mintlify Starter Kit"),
    false,
    "README.md no debe conservar la marca Mintlify Starter Kit"
  );
  assert.deepEqual(
    [...readme.matchAll(REGEX_CORREO)],
    [],
    "README.md no debe contener correos personales"
  );
}

function validarControlesNoEludibles() {
  // Frontmatter YAML con comillas simples y sin comillas (variaciones válidas)
  const fmSimple = extraerFrontmatter(
    "---\ntitle: 'Valores fijos'\ndescription: Catálogo oficial sin comillas\n---\n\nContenido\n",
    "muestra-valida.mdx"
  );
  assert.equal(fmSimple.title, "Valores fijos");
  assert.equal(fmSimple.description, "Catálogo oficial sin comillas");

  assert.throws(
    () =>
      extraerFrontmatter(
        "---\ntitle: Solo título\n---\n\nSin descripción\n",
        "incompleto.mdx"
      ),
    /description/
  );

  // Detección efectiva de tokens comentados, variables CSS sin uso y títulos teñidos de azul
  const cssBase = fs.readFileSync(
    path.join(ROOT, "estilos/monolegal.css"),
    "utf8"
  );
  assert.throws(
    () => validarHojaCssMarca("/* #9AD306 #0088CC #486907 #353535 #606060 #FFFFFF DM Sans */"),
    /token/
  );
  assert.throws(
    () =>
      validarHojaCssMarca(
        `${cssBase}\n:root { --monolegal-token-muerto: #ABCDEF; }\n`
      ),
    /ningún componente lo usa/
  );
  assert.throws(
    () =>
      validarHojaCssMarca(
        `${cssBase}\nmain a:not(.card) { color: #0088CC; }\n`
      ),
    /heading-anchor/
  );

  // Detección efectiva de correos, radicados de 23 dígitos, JWT y enlaces internos rotos
  const siempreExiste = () => true;
  // Los valores 100 % ficticios del contrato sí están permitidos (sin mailto:)
  validarContenidoPaginaMdx(
    '---\ntitle: "Muestra"\ndescription: "Ficticio"\n---\nintegraciones@firmaejemplo.co 11001310300120260012300 eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI5MDAwMSIsImV4cCI6MTgwMzI5OTQwMH0.firma_ficticia_ejemplo\n',
    "ficticio-valido.mdx",
    siempreExiste
  );
  assert.throws(
    () =>
      validarContenidoPaginaMdx(
        '---\ntitle: "Prueba"\ndescription: "Desc"\n---\nEscríbenos a soporte@dominio.co\n',
        "correo.mdx",
        siempreExiste
      ),
    /correo/
  );
  assert.throws(
    () =>
      validarContenidoPaginaMdx(
        '---\ntitle: "Prueba"\ndescription: "Desc"\n---\n[Contacto](mailto:integraciones@firmaejemplo.co)\n',
        "mailto.mdx",
        siempreExiste
      ),
    /mailto/
  );
  assert.throws(
    () =>
      validarContenidoPaginaMdx(
        '---\ntitle: "Prueba"\ndescription: "Desc"\n---\nRadicado 11001310300120240012300\n',
        "radicado.mdx",
        siempreExiste
      ),
    /radicados/
  );
  assert.throws(
    () =>
      validarContenidoPaginaMdx(
        '---\ntitle: "Prueba"\ndescription: "Desc"\n---\neyJhbGciOiJub25lIn0.eyJzdWIiOiJ1c3VhcmlvX3BydWViYSJ9.firmaSinteticaDePrueba\n',
        "jwt.mdx",
        siempreExiste
      ),
    /JWT/
  );
  assert.throws(
    () =>
      validarContenidoPaginaMdx(
        '---\ntitle: "Prueba"\ndescription: "Desc"\n---\nVer [Guía](/ruta-inexistente)\n',
        "enlace-roto.mdx",
        () => false
      ),
    /Enlace interno roto/
  );
}

const pruebas = [
  ["validarTokensYModoClaro", validarTokensYModoClaro],
  ["validarIntegridadLogoOriginal", validarIntegridadLogoOriginal],
  [
    "validarArbolCompletoNavegacionSinRutasRotas",
    validarArbolCompletoNavegacionSinRutasRotas,
  ],
  ["validarControlesNoEludibles", validarControlesNoEludibles],
];

let fallos = 0;
for (const [nombre, fn] of pruebas) {
  try {
    fn();
    console.log(`PASS ${nombre}`);
  } catch (error) {
    fallos += 1;
    console.error(`FAIL ${nombre}: ${error.message}`);
  }
}

if (fallos > 0) {
  console.error(
    `\nValidación fallida (${fallos} de ${pruebas.length} pruebas).`
  );
  process.exit(1);
}

console.log(
  `\nTodas las validaciones pasaron (${pruebas.length}/${pruebas.length}).`
);
