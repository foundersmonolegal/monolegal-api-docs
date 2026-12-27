#!/usr/bin/env node
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const LENGUAJES_OBLIGATORIOS = [
  { id: "cURL", cabecera: "```bash cURL" },
  { id: "JavaScript", cabecera: "```javascript JavaScript" },
  { id: "Python", cabecera: "```python Python" },
  { id: "C#", cabecera: "```csharp C#" },
];

const CAMPOS_PROCESO = [
  "id",
  "radicado",
  "despacho",
  "ciudad",
  "clase",
  "demandantes",
  "demandados",
  "etiqueta",
  "etapaProcesal",
  "tieneRiesgo",
  "fechaUltimoCambio",
  "fuentes",
];

const CAMPOS_FUENTE_PROCESO = [
  "fuente",
  "activa",
  "fechaUltimaConsulta",
  "fechaUltimaActuacion",
];

const VALORES_FUENTE = [
  "rama",
  "tyba",
  "unificada",
  "estados-electronicos",
  "samai",
  "siugj",
  "publicaciones-procesales",
  "sfc",
  "desconocido",
];

const CODIGOS_ERROR_OFICIALES = [
  { http: "400", codigo: "solicitud-invalida" },
  { http: "401", codigo: "credenciales-invalidas" },
  { http: "401", codigo: "token-invalido" },
  { http: "403", codigo: "sin-permiso" },
  { http: "404", codigo: "no-encontrado" },
  { http: "409", codigo: "conflicto" },
  { http: "502", codigo: "servicio-con-error" },
  { http: "504", codigo: "tiempo-agotado" },
  { http: "500", codigo: "error-interno" },
];

const CORREOS_FICTICIOS_PERMITIDOS = new Set([
  "integraciones@firmaejemplo.co",
]);
const RADICADOS_FICTICIOS_PERMITIDOS = new Set(["11001310300120260012300"]);
const JWTS_FICTICIOS_PERMITIDOS = new Set([
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI5MDAwMSIsImV4cCI6MTgwMzI5OTQwMH0.firma_ficticia_ejemplo",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI5MDAwMiJ9.firma_ficticia_sin_exp",
]);

const REGEX_CORREO = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const REGEX_RADICADO = /\b\d{23}\b/g;
const REGEX_JWT =
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;

function leerTexto(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function leerJson(relPath) {
  return JSON.parse(leerTexto(relPath));
}

function extraerFrontmatter(contenido, archivo) {
  const match = contenido.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  assert.ok(match, `${archivo} debe incluir bloque frontmatter YAML válido`);
  const campos = {};
  for (const linea of match[1].split(/\r?\n/)) {
    const m = linea.match(/^([A-Za-z0-9_-]+):\s*(.+?)\s*$/);
    if (m) {
      const val = m[2].trim();
      campos[m[1]] =
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
          ? val.slice(1, -1).trim()
          : val;
    }
  }
  return campos;
}

function extraerBloqueEtiqueta(contenido, etiqueta, archivo) {
  const regex = new RegExp(`<${etiqueta}>([\\s\\S]*?)<\\/${etiqueta}>`);
  const match = contenido.match(regex);
  assert.ok(match, `${archivo} debe contener un bloque <${etiqueta}>`);
  return match[1].trim();
}

function extraerBloquesCodigo(bloque) {
  const resultado = new Map();
  const regex = /```([^\r\n]+)\r?\n([\s\S]*?)```/g;
  for (const match of bloque.matchAll(regex)) {
    resultado.set(match[1].trim(), match[2].trim());
  }
  return resultado;
}

function validarBloquesCuatroLenguajes(contenido, etiquetaContenedor, archivo) {
  const interior = extraerBloqueEtiqueta(contenido, etiquetaContenedor, archivo);
  const bloques = extraerBloquesCodigo(interior);
  for (const lang of LENGUAJES_OBLIGATORIOS) {
    const clave = lang.cabecera.replace(/^```/, "");
    assert.ok(
      bloques.has(clave),
      `${archivo} (<${etiquetaContenedor}>) debe incluir ejemplo en ${lang.id} (${lang.cabecera})`
    );
    assert.ok(
      bloques.get(clave).length > 40,
      `${archivo} (<${etiquetaContenedor}>) tiene un bloque demasiado corto en ${lang.id}`
    );
  }
  return bloques;
}

function validarDatosFicticios(contenido, archivo) {
  const correos = [...contenido.matchAll(REGEX_CORREO)].map((m) =>
    m[0].toLowerCase()
  );
  const correosInvalidos = correos.filter(
    (c) => !CORREOS_FICTICIOS_PERMITIDOS.has(c)
  );
  assert.deepEqual(
    correosInvalidos,
    [],
    `${archivo} contiene correos no autorizados: ${correosInvalidos.join(", ")}`
  );

  const radicados = [...contenido.matchAll(REGEX_RADICADO)].map((m) => m[0]);
  const radicadosInvalidos = radicados.filter(
    (r) => !RADICADOS_FICTICIOS_PERMITIDOS.has(r)
  );
  assert.deepEqual(
    radicadosInvalidos,
    [],
    `${archivo} contiene radicados no autorizados: ${radicadosInvalidos.join(", ")}`
  );

  const jwts = [...contenido.matchAll(REGEX_JWT)].map((m) => m[0]);
  const jwtsInvalidos = jwts.filter((j) => !JWTS_FICTICIOS_PERMITIDOS.has(j));
  assert.deepEqual(
    jwtsInvalidos,
    [],
    `${archivo} contiene tokens JWT no autorizados: ${jwtsInvalidos.join(", ")}`
  );

  assert.equal(
    /mailto:/i.test(contenido),
    false,
    `${archivo} no debe contener enlaces mailto:`
  );
}

function validarContratoOpenApiObjeto(specRaw, spec) {
  assert.ok(
    typeof spec.openapi === "string" && spec.openapi.startsWith("3.0."),
    "openapi/openapi.json debe declarar versión OpenAPI 3.0.x"
  );
  assert.equal(
    spec.servers?.[0]?.url,
    "https://api.monolegal.co",
    "openapi/openapi.json debe apuntar a https://api.monolegal.co"
  );

  const rutas = Object.keys(spec.paths ?? {}).sort();
  assert.deepEqual(
    rutas,
    ["/v1/auth/token", "/v1/procesos"],
    "openapi/openapi.json debe exponer exclusivamente /v1/auth/token y /v1/procesos"
  );
  assert.ok(
    spec.paths["/v1/auth/token"]?.post,
    "Debe existir la operación POST /v1/auth/token"
  );
  assert.ok(
    spec.paths["/v1/procesos"]?.get,
    "Debe existir la operación GET /v1/procesos"
  );

  assert.equal(
    specRaw.includes("/salud"),
    false,
    "openapi/openapi.json no debe exponer /salud"
  );
  assert.equal(
    specRaw.includes("conRiesgo"),
    false,
    "openapi/openapi.json no debe exponer el parámetro conRiesgo en el Ciclo 1"
  );

  const schemas = spec.components?.schemas ?? {};
  assert.deepEqual(
    Object.keys(schemas.SolicitudToken?.properties ?? {}).sort(),
    ["email", "password"]
  );
  assert.deepEqual(
    Object.keys(schemas.RespuestaToken?.properties ?? {}).sort(),
    ["expiraEn", "token"]
  );
  assert.deepEqual(
    Object.keys(schemas.RespuestaProcesosPaginados?.properties ?? {}).sort(),
    ["pagina", "paginas", "procesos", "tamano", "total"]
  );
  assert.deepEqual(
    Object.keys(schemas.Proceso?.properties ?? {}).sort(),
    [...CAMPOS_PROCESO].sort(),
    "Proceso debe declarar exactamente los 12 campos obligatorios"
  );
  assert.deepEqual(
    Object.keys(schemas.FuenteProceso?.properties ?? {}).sort(),
    [...CAMPOS_FUENTE_PROCESO].sort(),
    "FuenteProceso debe declarar sus 4 campos obligatorios"
  );
  assert.deepEqual(
    schemas.FuenteProceso?.properties?.fuente?.enum ?? [],
    VALORES_FUENTE,
    "FuenteProceso.fuente debe incluir los 9 valores oficiales (incluido desconocido)"
  );
  assert.deepEqual(
    Object.keys(schemas.ErrorRespuesta?.properties ?? {}).sort(),
    ["codigo", "detalle", "idSolicitud", "mensaje"]
  );
  assert.deepEqual(
    schemas.ErrorRespuesta?.properties?.codigo?.enum ?? [],
    CODIGOS_ERROR_OFICIALES.map((e) => e.codigo),
    "ErrorRespuesta.codigo debe incluir exactamente los 9 códigos oficiales"
  );
}

function validarSincronizacionOpenApiConBackend() {
  const openApiRel = "openapi/openapi.json";
  const openApiAbs = path.join(ROOT, openApiRel);
  assert.ok(fs.existsSync(openApiAbs), `Debe existir ${openApiRel}`);

  const specRaw = fs.readFileSync(openApiAbs, "utf8");
  const spec = JSON.parse(specRaw);
  validarContratoOpenApiObjeto(specRaw, spec);

  const docs = leerJson("docs.json");
  const fuentesOpenApi = Array.isArray(docs.api?.openapi)
    ? docs.api.openapi
    : typeof docs.api?.openapi === "string"
      ? [docs.api.openapi]
      : [];
  assert.ok(
    fuentesOpenApi.includes("openapi/openapi.json"),
    'docs.json debe declarar "openapi/openapi.json" en api.openapi'
  );
  assert.equal(
    docs.api?.playground?.display,
    "none",
    "docs.json debe mantener el playground desactivado (none)"
  );

  const fmToken = extraerFrontmatter(
    leerTexto("referencia/autenticacion-y-cuenta/obtener-token.mdx"),
    "referencia/autenticacion-y-cuenta/obtener-token.mdx"
  );
  assert.equal(
    fmToken.openapi,
    "POST /v1/auth/token",
    'obtener-token.mdx debe declarar openapi: "POST /v1/auth/token"'
  );

  const fmProcesos = extraerFrontmatter(
    leerTexto("referencia/procesos/listar-procesos.mdx"),
    "referencia/procesos/listar-procesos.mdx"
  );
  assert.equal(
    fmProcesos.openapi,
    "GET /v1/procesos",
    'listar-procesos.mdx debe declarar openapi: "GET /v1/procesos"'
  );

  // Paridad exacta contra el OpenAPI del backend cuando el repositorio hermano está presente en el espacio de trabajo
  const backendOpenApiAbs = path.resolve(
    ROOT,
    "../Monolegal_ApiGateway/openapi/openapi.json"
  );
  if (fs.existsSync(backendOpenApiAbs)) {
    const hashDocs = crypto
      .createHash("sha256")
      .update(fs.readFileSync(openApiAbs))
      .digest("hex");
    const hashBackend = crypto
      .createHash("sha256")
      .update(fs.readFileSync(backendOpenApiAbs))
      .digest("hex");
    assert.equal(
      hashDocs,
      hashBackend,
      "openapi/openapi.json debe ser una copia íntegra byte a byte del archivo exportado por Monolegal_ApiGateway"
    );
  }
}

function validarCuatroLenguajesYEjemplosFicticios() {
  const snippetToken = leerTexto("snippets/ejemplos-obtener-token.mdx");
  const snippetProcesos = leerTexto("snippets/ejemplos-listar-procesos.mdx");
  const refToken = leerTexto(
    "referencia/autenticacion-y-cuenta/obtener-token.mdx"
  );
  const refProcesos = leerTexto("referencia/procesos/listar-procesos.mdx");
  const primerosPasos = leerTexto("primeros-pasos.mdx");
  const autenticacion = leerTexto("autenticacion.mdx");

  const bloquesSnippetToken = validarBloquesCuatroLenguajes(
    snippetToken,
    "CodeGroup",
    "snippets/ejemplos-obtener-token.mdx"
  );
  const bloquesRefToken = validarBloquesCuatroLenguajes(
    refToken,
    "RequestExample",
    "referencia/autenticacion-y-cuenta/obtener-token.mdx"
  );
  assert.deepEqual(
    [...bloquesRefToken.entries()],
    [...bloquesSnippetToken.entries()],
    "Los ejemplos de obtener-token.mdx deben coincidir exactamente con snippets/ejemplos-obtener-token.mdx"
  );

  const bloquesSnippetProcesos = validarBloquesCuatroLenguajes(
    snippetProcesos,
    "CodeGroup",
    "snippets/ejemplos-listar-procesos.mdx"
  );
  const bloquesRefProcesos = validarBloquesCuatroLenguajes(
    refProcesos,
    "RequestExample",
    "referencia/procesos/listar-procesos.mdx"
  );
  assert.deepEqual(
    [...bloquesRefProcesos.entries()],
    [...bloquesSnippetProcesos.entries()],
    "Los ejemplos de listar-procesos.mdx deben coincidir exactamente con snippets/ejemplos-listar-procesos.mdx"
  );

  // Verificación de rutas, encabezados y campos camelCase exactos en cada lenguaje
  for (const [lenguaje, codigo] of bloquesRefToken.entries()) {
    assert.ok(
      codigo.includes("https://api.monolegal.co/v1/auth/token"),
      `Ejemplo ${lenguaje} de obtener-token debe usar https://api.monolegal.co/v1/auth/token`
    );
    assert.ok(
      codigo.includes("email") && codigo.includes("password"),
      `Ejemplo ${lenguaje} de obtener-token debe enviar email y password`
    );
    assert.ok(
      codigo.includes("integraciones@firmaejemplo.co") &&
        codigo.includes("ClaveEjemplo2026!"),
      `Ejemplo ${lenguaje} de obtener-token debe usar las credenciales ficticias del contrato`
    );
  }

  for (const [lenguaje, codigo] of bloquesRefProcesos.entries()) {
    assert.ok(
      codigo.includes("https://api.monolegal.co/v1/procesos"),
      `Ejemplo ${lenguaje} de listar-procesos debe usar https://api.monolegal.co/v1/procesos`
    );
    assert.ok(
      codigo.includes("Authorization") &&
        (codigo.includes("Bearer ") ||
          codigo.includes('AuthenticationHeaderValue("Bearer"')),
      `Ejemplo ${lenguaje} de listar-procesos debe enviar Authorization con esquema Bearer`
    );
    assert.ok(
      codigo.includes("pagina") && codigo.includes("tamano"),
      `Ejemplo ${lenguaje} de listar-procesos debe incluir pagina y tamano`
    );
  }

  // Reutilización real de snippets desde la guía Primeros pasos y Autenticación
  assert.ok(
    primerosPasos.includes("/snippets/ejemplos-obtener-token.mdx") &&
      primerosPasos.includes("<EjemplosObtenerToken />"),
    "primeros-pasos.mdx debe reutilizar snippets/ejemplos-obtener-token.mdx"
  );
  assert.ok(
    primerosPasos.includes("/snippets/ejemplos-listar-procesos.mdx") &&
      primerosPasos.includes("<EjemplosListarProcesos />"),
    "primeros-pasos.mdx debe reutilizar snippets/ejemplos-listar-procesos.mdx"
  );
  assert.ok(
    autenticacion.includes("/snippets/ejemplos-obtener-token.mdx") &&
      autenticacion.includes("<EjemplosObtenerToken />"),
    "autenticacion.mdx debe reutilizar snippets/ejemplos-obtener-token.mdx"
  );

  // Validación de JSON de ResponseExample contra el contrato
  const respTokenBloques = extraerBloquesCodigo(
    extraerBloqueEtiqueta(
      refToken,
      "ResponseExample",
      "referencia/autenticacion-y-cuenta/obtener-token.mdx"
    )
  );
  const tokenOk = JSON.parse(respTokenBloques.get("json 200 OK"));
  assert.deepEqual(Object.keys(tokenOk).sort(), ["expiraEn", "token"]);

  const respProcesosBloques = extraerBloquesCodigo(
    extraerBloqueEtiqueta(
      refProcesos,
      "ResponseExample",
      "referencia/procesos/listar-procesos.mdx"
    )
  );
  const procesosOk = JSON.parse(respProcesosBloques.get("json 200 OK"));
  assert.deepEqual(Object.keys(procesosOk).sort(), [
    "pagina",
    "paginas",
    "procesos",
    "tamano",
    "total",
  ]);
  assert.equal(procesosOk.procesos.length, 1);
  assert.deepEqual(
    Object.keys(procesosOk.procesos[0]).sort(),
    [...CAMPOS_PROCESO].sort(),
    "El ejemplo de respuesta 200 OK de listar-procesos debe incluir los 12 campos de Proceso"
  );
  assert.equal(procesosOk.procesos[0].tieneRiesgo, null);
  assert.deepEqual(
    Object.keys(procesosOk.procesos[0].fuentes[0]).sort(),
    [...CAMPOS_FUENTE_PROCESO].sort()
  );
  assert.equal(procesosOk.procesos[0].fuentes[0].fechaUltimaConsulta, null);

  const procesosVacios = JSON.parse(
    respProcesosBloques.get("json 200 OK (Sin resultados)")
  );
  assert.deepEqual(procesosVacios.procesos, []);
  assert.equal(procesosVacios.total, 0);
  assert.equal(procesosVacios.paginas, 0);

  // Higiene estricta de datos ficticios en todos los archivos del Ciclo 1
  for (const archivo of [
    "primeros-pasos.mdx",
    "autenticacion.mdx",
    "procesos/vision-general.mdx",
    "errores.mdx",
    "referencia/autenticacion-y-cuenta/obtener-token.mdx",
    "referencia/procesos/listar-procesos.mdx",
    "snippets/ejemplos-obtener-token.mdx",
    "snippets/ejemplos-listar-procesos.mdx",
  ]) {
    validarDatosFicticios(leerTexto(archivo), archivo);
  }
}

function validarTextoCatalogoErrores(erroresMdx) {
  for (const campo of ["codigo", "mensaje", "detalle", "idSolicitud"]) {
    assert.ok(
      erroresMdx.includes(`\`${campo}\``),
      `errores.mdx debe documentar el campo ${campo}`
    );
  }
  assert.ok(
    erroresMdx.includes("X-Request-Id"),
    "errores.mdx debe explicar el encabezado X-Request-Id"
  );

  for (const { http, codigo } of CODIGOS_ERROR_OFICIALES) {
    const patronFila = new RegExp(`\\|\\s*\`${http}\`\\s*\\|\\s*\`${codigo}\`\\s*\\|`);
    assert.ok(
      patronFila.test(erroresMdx),
      `errores.mdx debe incluir en la tabla el código ${http} ${codigo}`
    );
  }
}

function validarCatalogoCompletoDeErrores() {
  const erroresMdx = leerTexto("errores.mdx");
  validarTextoCatalogoErrores(erroresMdx);

  const primerosPasos = leerTexto("primeros-pasos.mdx");
  const autenticacion = leerTexto("autenticacion.mdx");
  const procesosVision = leerTexto("procesos/vision-general.mdx");

  // Cobertura CA-01 en Primeros pasos, Autenticación y Procesos
  for (const termino of [
    "POST /v1/auth/token",
    "GET /v1/procesos",
    "expiraEn",
    "pagina",
    "tamano",
    "buscar",
    "X-Request-Id",
    "idSolicitud",
    "tieneRiesgo",
    "fechaUltimaConsulta",
    "23 dígitos",
    "20",
    "100",
    "solicitud-invalida",
    "procesos\": []",
  ]) {
    assert.ok(
      primerosPasos.includes(termino),
      `primeros-pasos.mdx debe explicar "${termino}"`
    );
  }

  for (const termino of [
    "POST /v1/auth/token",
    "Authorization",
    "Bearer",
    "expiraEn",
    "credenciales-invalidas",
    "token-invalido",
    "servicio-con-error",
  ]) {
    assert.ok(
      autenticacion.includes(termino),
      `autenticacion.mdx debe explicar "${termino}"`
    );
  }

  for (const campo of [...CAMPOS_PROCESO, ...CAMPOS_FUENTE_PROCESO]) {
    assert.ok(
      procesosVision.includes(`\`${campo}\``),
      `procesos/vision-general.mdx debe documentar el campo ${campo}`
    );
  }

  for (const fuente of VALORES_FUENTE) {
    assert.ok(
      procesosVision.includes(`\`${fuente}\``),
      `procesos/vision-general.mdx debe documentar el valor de fuente ${fuente}`
    );
  }
}

function validarControlesNegativosReferencia() {
  assert.throws(
    () =>
      validarBloquesCuatroLenguajes(
        "<RequestExample>\n```bash cURL\ncurl https://api.monolegal.co/v1/auth/token --data '{\"email\":\"integraciones@firmaejemplo.co\"}'\n```\n</RequestExample>",
        "RequestExample",
        "incompleto.mdx"
      ),
    /JavaScript/
  );

  assert.throws(
    () =>
      validarTextoCatalogoErrores(
        "`codigo` `mensaje` `detalle` `idSolicitud` X-Request-Id | `400` | `solicitud-invalida` |"
      ),
    /credenciales-invalidas/
  );

  assert.throws(
    () =>
      validarDatosFicticios(
        "Radicado real 05001310300120250099900",
        "radicado-no-autorizado.mdx"
      ),
    /radicados no autorizados/
  );

  const specBase = leerJson("openapi/openapi.json");
  assert.throws(
    () =>
      validarContratoOpenApiObjeto(
        `${JSON.stringify(specBase)} "/salud"`,
        specBase
      ),
    /\/salud/
  );
  assert.throws(
    () =>
      validarContratoOpenApiObjeto(
        `${JSON.stringify(specBase)} "conRiesgo"`,
        specBase
      ),
    /conRiesgo/
  );
}

const pruebas = [
  [
    "validarSincronizacionOpenApiConBackend",
    validarSincronizacionOpenApiConBackend,
  ],
  [
    "validarCuatroLenguajesYEjemplosFicticios",
    validarCuatroLenguajesYEjemplosFicticios,
  ],
  ["validarCatalogoCompletoDeErrores", validarCatalogoCompletoDeErrores],
  ["validarControlesNegativosReferencia", validarControlesNegativosReferencia],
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
