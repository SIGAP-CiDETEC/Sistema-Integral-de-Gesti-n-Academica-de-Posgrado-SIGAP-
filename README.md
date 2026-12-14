# SIGAP · Sistema Integral de Gestión Académica de Posgrado

Sistema web del **Centro de Innovación y Desarrollo Tecnológico en Cómputo (CIDETEC) del IPN** para llevar en línea el **proceso de admisión a la Maestría en Tecnología de Cómputo**, desde que el aspirante se registra hasta el dictamen final.

En producción está en el servidor institucional **https://virtual.cidetec.ipn.mx**, accesible desde la red del IPN/CIDETEC.

---

## Contenido

1. [Qué resuelve](#qué-resuelve)
2. [Cómo funciona](#cómo-funciona)
3. [Usuarios y permisos](#usuarios-y-permisos)
4. [Examen de admisión en línea](#examen-de-admisión-en-línea)
5. [Evaluación docente](#evaluación-docente)
6. [Cómo se implementó](#cómo-se-implementó)
7. [Estructura del repositorio](#estructura-del-repositorio)
8. [Ejecutar en una computadora](#ejecutar-en-una-computadora)
9. [Despliegue y actualización](#despliegue-y-actualización)
10. [Seguridad y datos personales](#seguridad-y-datos-personales)
11. [Estado y alcance](#estado-y-alcance)

---

## Qué resuelve

Antes de SIGAP, el proceso de admisión se llevaba con correos, formularios sueltos, hojas de cálculo y formatos en papel. SIGAP concentra en un solo lugar:

- el **registro** del aspirante y su **expediente** en PDF;
- la **revisión de documentos** por el Departamento de Posgrado (aprobado, observado o prórroga);
- la **entrevista colegiada**: horarios, elección de profesores y el **acta MTC-EC** en línea;
- la **evaluación**: curso propedéutico o **examen en línea**, con calificaciones por área;
- la **Comisión de Admisión**, la publicación de resultados y el dictamen;
- **notificaciones**, comunicados, reportes en CSV y una **bitácora** de todo lo que se hace.

## Cómo funciona

El aspirante avanza por seis fases. En cada una ve «lo que haces tú» y «lo que hace Posgrado».

```
1. Registro ──► 2. Documentos ──► 3. Entrevista ──► 4. Evaluación ──► 5. Resultados ──► 6. Dictamen final
   (ID temporal)   (revisión de      (3 profesores,     (propedéutico      (mínimo 8 por     (Comisión de
                    Posgrado)         acta MTC-EC)       o examen)          área; se publica)  Admisión)
```

1. **Registro.** Con la convocatoria abierta, el aspirante llena su solicitud (datos personales, procedencia, líneas de investigación) y recibe un **ID temporal** (por ejemplo, `MTC-A2701`) para entrar.
2. **Documentos.** Sube sus documentos en PDF. Posgrado aprueba cada uno, lo observa con un motivo o da una prórroga; el aspirante corrige solo lo observado.
3. **Entrevista colegiada.** Posgrado publica el horario; tres profesores del Colegio eligen la entrevista; al publicarla, el aspirante ve su cita. Un profesor llena el acta MTC-EC, que se bloquea al descargarse; los tres la firman y la suben en PDF; Posgrado la valida.
4. **Evaluación.** El aspirante elige **curso propedéutico** (los docentes capturan calificaciones por área) o **examen en línea** (el servidor califica solo).
5. **Resultados.** Se acredita con **8.0 o más en cada área**; quien no acredita un área puede tener segunda oportunidad. El aspirante solo ve sus calificaciones cuando Posgrado las publica.
6. **Dictamen final.** Posgrado prepara el informe para la Comisión de Admisión, registra su resolución y publica el resultado.

Cada acción importante se anota en la **bitácora** con quién la hizo y cuándo, y genera una **notificación** dentro del sistema (y por correo, si está configurado).

## Usuarios y permisos

| Área | Quién | Qué hace |
|---|---|---|
| Aspirante | Cada aspirante | Su registro, documentos, elección de modalidad, examen, resultados y notificaciones. Solo ve lo suyo. |
| Departamento de Posgrado | Jefatura y personal | Opera todo el proceso: expedientes, entrevistas, evaluación, examen, calificaciones, comisión, comunicados y convocatorias. |
| Profesores | Profesores del Colegio | Entrevistas y acta MTC-EC; calificaciones de su grupo del propedéutico. Solo ven a sus aspirantes asignados. |
| Subdirección Académica | Titular y personal | Seguimiento del proceso, reportes, bitácora y administración del examen en línea. |
| Coordinador del programa | Coordinador de la Maestría | Firma las actas SIP-12 de los cursos propedéuticos: descarga la que subió el docente y sube la versión con su firma. Se activa agregando el área a su cuenta. |
| Administrador | Responsable técnico | Cuentas: crear, activar o desactivar, asignar áreas y **restablecer contraseñas (solo el Administrador puede hacerlo)**. |
| UTEyCV | Control Escolar | Inscripciones (módulo disponible solo en la versión de demostración por ahora). |

Una misma cuenta puede tener varias áreas (por ejemplo, una profesora que también es responsable de la Subdirección). El **servidor** valida el área en cada petición, no solo la interfaz.

## Examen de admisión en línea

Módulo para las áreas de **Matemáticas Discretas y Continuas** y **Programación**:

- **Banco de preguntas** importado de Moodle (**GIFT** y **XML**) o capturado a mano, con los tipos de pregunta de Moodle: opción múltiple, verdadero/falso, respuesta corta, numérica, calculada, relacionar columnas, completar huecos, entre otros.
- **Configuración:** ponderación por nivel cognitivo (Recordar, Comprender, Aplicar, Analizar), preguntas por nivel, valor, duración y **horario independiente por área**.
- **Tipos de examen A, B, C…** con la misma configuración o una propia para cada tipo, y asignación del tipo a cada aspirante.
- **Integridad:** el aspirante nunca recibe las respuestas correctas; el orden de las opciones cambia; el **servidor** controla el tiempo límite; se registran incidentes (cambio de ventana, intentos de copiar).
- **Calificación automática** en el servidor al entregar; la calificación **pasa sola a Calificaciones**.
- **Ver examen:** Posgrado y Subdirección ven cada pregunta, lo que contestó el aspirante, la respuesta correcta y los puntos, para atender aclaraciones. Si un examen se **reinicia** por una falla técnica, el intento anterior se conserva.

## Evaluación docente

Encuesta que contestan los alumnos inscritos al final de cada semestre para evaluar a cada docente en cada unidad de aprendizaje (reemplaza el formulario de Microsoft Forms):

- **Unidades de aprendizaje desde el preacta:** Posgrado sube el preacta grupal (PDF) y SIGAP toma de cada acta el programa, la unidad de aprendizaje, su clave y el docente, y cuenta a los alumnos inscritos. La **Reinscripción semestral** no se toma como unidad de aprendizaje. El PDF se lee en el navegador y los nombres de los alumnos no se guardan.
- **Formulario editable** por Posgrado (secciones, preguntas, escalas de 2 a 10 puntos con sus etiquetas, Sí/No, 0 a 10, lista de opciones y texto libre), con el instrumento A26 como punto de partida. Con respuestas guardadas solo se puede corregir la redacción.
- **Enlace público** `/evaluacion-docente`: el alumno elige programa y «Asignatura - Profesor» y contesta, sin iniciar sesión. Es **anónima**: solo se guarda el curso evaluado y las respuestas.
- **Resultados** (Posgrado y Subdirección): promedio de 0 a 10 por categoría de cada unidad de aprendizaje (escala de 1 a N convertida en proporción: en la de 1 a 5, el valor × 2; Sí = 10, No = 0), evaluación global, alumnos que contestaron contra inscritos, observaciones y CSV.
- **Oficios en PDF:** informe de resultados con gráficas por programa para cada docente evaluado y oficio para quien no tuvo respuestas.
- Cuando los alumnos tengan cuenta en SIGAP con sus inscripciones, la encuesta les aparecerá en su sesión con sus propias materias en lugar del enlace.

## Cómo se implementó

### Arquitectura

```
Navegador ──HTTPS──► Nginx (443) ──/──────► sigap-front  (Next.js, 127.0.0.1:3000)
                                  └─/api/──► sigap-api    (NestJS,  127.0.0.1:4000) ──► PostgreSQL
                                                                                    ├─► /opt/sigap/archivos (PDF)
                                                                                    └─► Mailjet (correo, opcional)
```

| Capa | Tecnología | Papel |
|---|---|---|
| Interfaz | **Next.js 16**, React 19, TypeScript, Tailwind CSS | Pantallas por rol, formularios, examen, reportes CSV. |
| API | **NestJS 11**, TypeScript, `class-validator`, JWT | Autenticación, permisos, reglas del proceso, calificación del examen, bitácora y correo. |
| Datos | **PostgreSQL 15+** con **Prisma 6** (adaptador `pg`, sin motores nativos) | Información del proceso, cuentas, bitácora y configuración. |
| Archivos | Carpeta privada `STORAGE_DIR` | PDF de expedientes y actas firmadas. |
| Correo | **Mailjet** (API v3.1) | Avisos a aspirantes y recuperación de contraseña. |
| Publicación | **Nginx** + certificado TLS del CIDETEC, servicios **systemd** | HTTPS y arranque automático de front y API. |

### Decisiones de diseño

- **Front y API separados.** El front no guarda datos oficiales: todo pasa por la API, que valida permisos y reglas. Así la seguridad no depende de lo que muestre la pantalla.
- **Permisos en el servidor.** Cada ruta declara qué áreas pueden usarla con el decorador `@Areas(...)`, y los servicios filtran por objeto (un aspirante solo ve su postulación; un profesor, a sus asignados).
- **Datos flexibles donde el proceso cambia.** Las respuestas del registro (`Postulacion.respuestasRegistro`) y el avance de cada etapa (`Postulacion.estadoProceso`) se guardan en JSON, para ajustar formularios y reglas sin una migración por cada campo. Las configuraciones compartidas (convocatorias, comunicados, configuración del examen) viven en la tabla `Almacen`.
- **Examen calificado en el servidor.** Al iniciar, las preguntas se copian al intento del aspirante (los cambios posteriores al banco no alteran exámenes ya presentados). La lógica de calificación está en `sigap-backend/src/examen/calificar.ts` y es la misma que usa el front para mostrar puntajes.
- **Migraciones propias.** `npm run migrar` (`scripts/migrar.js`) aplica en orden los `migration.sql` de `prisma/migrations/`, cada uno en una transacción, y los anota en `_sigap_migraciones`. No necesita descargar binarios de Prisma, lo que permite instalar en servidores con salida a internet restringida.
- **Dos modos del front.** Con `NEXT_PUBLIC_API_URL` usa la API (modo oficial). Sin esa variable funciona como **demostración** con datos ficticios guardados en el navegador; así se presentaron los avances y así está publicada la demo en Vercel.
- **Diseño a partir del proceso real.** El sistema se construyó pantalla por pantalla a partir del análisis del proceso con la Subdirección Académica y el Departamento de Posgrado, las historias de usuario (`docs/historias-de-usuario/`) y los formatos institucionales (acta MTC-EC, SIP-02, SIP-12).

## Estructura del repositorio

```
sigap-frontend/           Interfaz (Next.js)
  src/app/                Rutas por rol: aspirante, posgrado, profesor, subdireccion, admin, uteycv…
  src/components/         Componentes (examen, expediente, posgrado, profesor, registro…)
  src/lib/                Lógica del front: api.ts, sesión, examen (GIFT/XML, tipos), reportes, menú
sigap-backend/            API (NestJS)
  src/auth/               Inicio de sesión, recuperación de contraseña, cuentas, guardia de permisos
  src/admision/           Registro, portal del aspirante, proceso, entrevistas, actas, seminario, almacén
  src/examen/             Banco, aplicación, calificación y revisión del examen en línea
  src/evaluacion-docente/ Evaluación docente: encuesta pública anónima, configuración y respuestas
  src/correo/             Envío de correos (Mailjet)
  src/carga/              Scripts de carga y mantenimiento (datos reales, cuentas, demostración)
  prisma/schema.prisma    Modelo de datos
  prisma/migrations/      Migraciones SQL
  scripts/migrar.js       Aplica las migraciones
deploy/                   Servidor: Nginx, servicios systemd, actualizar.sh y guía (README)
docs/historias-de-usuario Historias de usuario por actor
```

## Ejecutar en una computadora

Requisitos: **Node.js 20 o 22**, **PostgreSQL 15+** y Git.

**Solo la interfaz, con datos ficticios** (sin base de datos):

```bash
cd sigap-frontend
npm ci
npm run dev            # http://localhost:3000
```

**Sistema completo:**

```bash
# API
cd sigap-backend
cp .env.example .env   # DATABASE_URL, JWT_SECRET, STORAGE_DIR, CORS_ORIGIN=http://localhost:3000
npm ci
npm run build
npm run migrar
npm run start:dev      # http://localhost:4000/api/health

# Interfaz (otra terminal)
cd sigap-frontend
npm ci
NEXT_PUBLIC_API_URL=http://localhost:4000/api npm run dev
```

Para crear la primera cuenta de Administrador: `npm run crear-cuenta -- --correo tu@ipn.mx --nombre "Tu Nombre" --area ADMINISTRADOR` (desde `sigap-backend`, después de `npm run build`).

Antes de subir cambios: `npm run lint` y `npm run build` en ambas carpetas.

## Despliegue y actualización

La instalación completa en el servidor (base de datos, servicios, Nginx, certificado, carga de datos y cuentas) está en **[deploy/README.md](deploy/README.md)**.

Para actualizar el servidor después de fusionar cambios en `main`, **primero respaldar** la base de datos y los archivos, y después:

```bash
bash /opt/sigap/app/deploy/actualizar.sh
```

El script descarga el código, instala dependencias, compila, aplica migraciones, reinicia los servicios y comprueba `/api/health`.

## Seguridad y datos personales

- Contraseñas con **bcrypt**; contraseña temporal que se cambia en el primer ingreso; sesiones **JWT de 10 horas** que se invalidan al restablecer la contraseña o desactivar la cuenta.
- Límite de intentos de inicio de sesión y de solicitudes de recuperación por IP.
- Solo se aceptan **PDF**, guardados fuera de la carpeta pública y servidos únicamente a quien tiene permiso.
- **Nunca se suben al repositorio:** `.env`, datos reales de aspirantes o profesores, CSV de contraseñas, llaves del certificado, respaldos ni bancos reales de preguntas del examen.
- No usar datos personales reales en la demostración ni en equipos de desarrollo.

## Estado y alcance

- **En operación** en el servidor del CIDETEC: módulos de aspirante, Departamento de Posgrado, profesores, Subdirección Académica, Coordinador del programa y Administrador, incluidos el examen en línea, las actas SIP-12 firmadas y la evaluación docente.
- **Solo en la demostración:** UTEyCV (inscripciones) y portal del alumno.
- **Fuera del alcance de esta etapa:** integración con SICEP y Control Escolar, inscripción y reinscripción, tesis y nombramientos.

---

Desarrollado como parte del servicio social en el CIDETEC-IPN (2026).
