---
title: "Guía del administrador"
subtitle: "El panel de administración de Lumen3D, pestaña por pestaña"
eyebrow: "IRIBHM · ULB — Lumen3D"
version: "Plataforma web 1.101.3"
date: "Diciembre de 2026"
abstract: "Todo lo que se puede hacer desde el panel de administración del sitio: gestionar e importar los conjuntos de datos, llevarlos al formato actual, personalizar el sitio público, instalar funciones y actualizar la plataforma. Escrita para quien nunca ha visto este panel y no sabe programar."
lang: es
toc-class: compact
toc-title: "Índice"
cover-image: img-es/shell-overview.png
---

# Cómo leer esta guía {.unnumbered}

::: lead
Este documento explica **todo lo que se puede hacer desde el panel de administración** del sitio.
Está escrito para alguien que **nunca ha visto este panel** y que **no sabe programar**: ningún comando, ningún archivo que editar; todo se hace con el ratón, desde un navegador.
:::

::: remember
**Dos reglas que conviene recordar antes de empezar**

1. **No se pierde nada mientras no haya hecho clic en [Guardar]{.ui}** (o en [Publicar]{.ui}). Puede hacer clic por todas partes para explorar. Las únicas excepciones, señaladas cada vez, son el ojo de visibilidad de un dataset, la adición de una imagen a la galería y las actualizaciones de datos, que actúan de inmediato.
2. **El panel nunca modifica los píxeles de sus imágenes.** Los valores del nivel nativo se conservan vóxel a vóxel. Ajusta nombres, textos, colores y visibilidad; también puede **añadir o reconstruir archivos derivados** (importación, actualización de datos, galería), siempre a petición suya.
:::

## El panel en cuatro grupos

El menú de la izquierda reparte las 17 pestañas en **cuatro grupos**, según lo que esté haciendo. Esta guía sigue el mismo orden.

| Grupo | Pestañas | Capítulos |
|---|---|---|
| **Primeros pasos** | Conexión, recorrido del panel | 1 – 2 |
| **Datos** | Datasets · Importar · Actualizaciones de datos · Integridad de datos · Tipos de datos · Estadísticas · Almacenamiento | 3 – 7 |
| **Sitio público** | Identidad · Apariencia · Páginas · Importar / exportar páginas · Aviso legal | 8 – 11 |
| **Extensiones** | Plugins (la lista y su vista *Marketplace*) | 12 – 13 |
| **Sistema** | Actualizaciones (y página *Notas de versión*) · Pipeline · Seguridad · Documentación | 14 – 17 |
| **Anexos** | Primera instalación · Si algo va mal · Glosario | A – C |

## Cómo leer esta guía

:::: cards
::: card
#### 🚀 Acabo de llegar
Capítulos **1 y 2**, y luego el **anexo B** («Si algo va mal»). Diez minutos bastan.
:::
::: card
#### 📦 Tengo datos nuevos
Capítulo **4** (Importar) y después el **3** (Datasets) para darles nombre y hacerlos públicos.
:::
::: card
#### 🛠 Mantengo el sitio
Capítulos **5**, **12 a 14**: actualizaciones de datos, plugins, versión de la plataforma.
:::
::::

Las palabras entre corchetes azules, como [Guardar]{.ui}, son **los textos exactos que aparecen en pantalla**. Los círculos rojos numerados de las capturas remiten a la tabla situada justo debajo. Todas las capturas muestran un conjunto de datos de demostración.

# 1. Conectarse al panel

::: chapter-intro
- Ningún enlace del sitio público lleva al panel: hay que **teclear su dirección**.
- Un usuario, una contraseña, y ya tiene **8 horas** de sesión.
- Tras demasiados intentos fallidos, el panel le hace **esperar 15 minutos**.
:::

## 1.1. La dirección

Al panel de administración **no** se accede desde un enlace del sitio público: a propósito no hay ningún botón «Admin» en las páginas visibles, y el panel pide a los buscadores que no lo indexen.

Para entrar, hay que **teclear la dirección a mano** en la barra del navegador:

```
https://<direccion-del-sitio>/admpan.html
```

Sustituya `<direccion-del-sitio>` por la dirección habitual del sitio. Por ejemplo, si el sitio público es `https://microscopy.example.be`, el panel está en `https://microscopy.example.be/admpan.html`.

::: tip
Guarde esta dirección en los marcadores de su navegador: así no tendrá que recordarla.
:::

## 1.2. Las credenciales

::: note
**Credenciales de acceso**

- **Usuario:** [ ]{.field-line}
- **Contraseña:** [ ]{.field-line}

*(Para completar. Comparta esta información solo con las personas que realmente deban administrar el sitio.)*
:::

En la versión PDF de esta guía puede imprimir esta página y escribir a mano, o guardar el archivo en un lugar seguro.

## 1.3. La pantalla de conexión

![Pantalla de conexión del panel (conjunto de demostración).](img-es/login.png){.shot width=62%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | Su **usuario** (`admin` por defecto). |
| 2 | Su **contraseña**. |
| 3 | [Iniciar sesión]{.ui} abre el panel. La tecla <kbd>Intro</kbd> hace lo mismo. |
:::

Es un formulario de verdad: el gestor de contraseñas de su navegador (Chrome, Firefox…) puede memorizar y rellenar **el usuario y la contraseña**.

Si la conexión falla, aparece un mensaje encima de los campos. Dice **por qué**:

| Mensaje | Qué significa |
|---|---|
| «Credenciales incorrectas.» | El usuario o la contraseña son erróneos. |
| «Demasiados intentos. Vuelva a intentarlo en N min.» o «Demasiados intentos. Vuelva a intentarlo más tarde.» | Demasiados fallos recientes: espere (§1.4). |
| «No se puede contactar con el servidor. Compruebe la conexión e inténtelo de nuevo.» | El servidor no respondió: red cortada o servidor detenido. |
| «El servidor no pudo procesar el inicio de sesión (HTTP {status}). Inténtelo de nuevo o revise los registros del servidor.» | Una avería del servidor, no una contraseña incorrecta. El número HTTP ayuda al proveedor de alojamiento. |
| «Inicio de sesión no disponible: el servidor no puede registrar los intentos. Compruebe los permisos de la carpeta api/.» | El servidor no puede escribir su contador de intentos: un problema de permisos (capítulo 16). |

Una contraseña correcta no sirve, por tanto, mientras el mensaje no sea «Credenciales incorrectas.»: resuelva primero el problema de red o de servidor.

## 1.4. Intentos repetidos y duración de la sesión

::: warning
**El panel se protege de los intentos repetidos.** Cada fallo se cuenta **antes** de comprobar la contraseña, por dirección: tras **10 fallos en 15 minutos**, el acceso queda bloqueado durante **15 minutos** («Demasiados intentos. Vuelva a intentarlo en N min.», en el idioma del panel; el mismo mensaje vale para el cambio de contraseña, la aprobación de un plugin y la instalación desde el marketplace). Un tope global de 200 intentos por 15 minutos protege además el sitio contra un ataque procedente de varias direcciones.
:::

- Un usuario incorrecto cuesta **el mismo tiempo** que una contraseña incorrecta: no se puede adivinar qué cuentas existen.
- La sesión dura **8 horas**; después hay que volver a iniciar sesión. También termina con cada cambio de contraseña.
- En un servidor Python, **todas** las sesiones terminan además cuando el archivo de la contraseña se sustituye o se borra en el servidor, o cuando el proveedor de alojamiento ejecuta `python dev_server.py --set-password`. Un cambio hecho en la pestaña Seguridad conserva su sesión y cierra las demás.
- El identificador de sesión **no** es legible por las páginas del sitio; desaparece al cerrar la sesión.

::: tech
Detrás de un servidor «proxy inverso», el servidor debe conocer la dirección del proxy (opción `--trusted-proxy`, variable `LUMEN_TRUSTED_PROXIES` o archivo `api/trusted-proxies.json`). Si no, todos los visitantes se parecen al proxy y comparten el mismo contador de intentos. Es un ajuste del alojamiento, que debe pedir a la persona que gestiona el servidor.
:::

::: warning
**La contraseña no está escrita en ningún sitio del servidor.** Se transforma en una huella irreversible (véase el capítulo 16). Nadie, ni siquiera el proveedor de alojamiento, puede recuperarla. **Si la pierde**, la única solución se describe en el [anexo B](#anexo-b--si-algo-va-mal).
:::

# 2. El recorrido del propietario

::: chapter-intro
- Un menú a la izquierda en **4 grupos**, una barra superior y una zona de trabajo.
- Una pastilla naranja le avisa cuando **tiene cambios sin guardar**.
- <kbd>Ctrl</kbd> + <kbd>S</kbd> guarda la pestaña abierta.
:::

Una vez conectado, la pantalla se divide en tres zonas que nunca cambian: el **menú**, la **barra superior** y la **zona de trabajo**, donde se muestra la pestaña elegida.

## 2.1. El menú de la izquierda

![Vista general del panel: el menú en cuatro grupos y la barra superior.](img-es/shell-overview.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | Grupo **Datos**: Datasets, Importar, Actualizaciones de datos, Integridad de datos, Tipos de datos, Estadísticas, Almacenamiento. |
| 2 | Grupo **Sitio público**: Identidad, Apariencia, Páginas, Importar / exportar páginas, Aviso legal. |
| 3 | Grupo **Extensiones**: Plugins. |
| 4 | Grupo **Sistema**: Actualizaciones, Pipeline, Seguridad, Documentación. |
| 5 | **Ruta de navegación**: «grupo › pestaña» abierta. |
| 6 | **Tema** claro / oscuro del panel (solo su pantalla). |
| 7 | **Idioma** del panel: francés, inglés, español, neerlandés. |
| 8 | **Cerrar sesión.** |
| 9 | [Contraer]{.ui}: pliega el menú en iconos para ganar espacio (la elección se recuerda). |
| 10 | [← Explorador]{.ui}: abre el sitio público en una pestaña nueva, práctico para comprobar el efecto de un cambio. |
:::

El botón [Contraer]{.ui} pliega el menú en iconos solos. Aparece un **pequeño punto de color** junto a [Actualizaciones]{.ui} cuando existe una nueva versión de la plataforma. Aparece otro junto a [Importar]{.ui} cuando hay una transferencia en curso.

En un teléfono, el menú se convierte en un cajón (botón [Menú]{.ui}). El panel sigue pensado para una **pantalla ancha**, en especial el editor de datasets.

::: note
**Ventana estrecha (860 px de ancho o menos).** La pestaña Datasets oculta su vista previa. Sin vista previa, [🧭 Definir la orientación]{.ui} y la vista por defecto quedan desactivados, con este recordatorio: «Amplíe la ventana para mostrar la vista previa: el sistema de referencia y la vista por defecto se definen mirando el volumen.». El lado de la muestra y los nombres de los ejes siguen siendo modificables. Al ensanchar la ventana, la vista previa vuelve.
:::

## 2.2. La barra superior

![La barra superior con la pastilla «Cambios sin guardar».](img-es/shell-topbar.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | La **ruta de navegación**: grupo y luego pestaña. |
| 2 | La pastilla naranja **«Cambios sin guardar»**. |
| 3 | El **tema** del panel. |
| 4 | El **idioma** del panel. |
| 5 | Su **nombre de usuario**. |
| 6 | **Cerrar sesión**. |
:::

## 2.3. Los cambios sin guardar

En cuanto cambia algo sin guardarlo, aparece la pastilla naranja. Es un **recordatorio**, no un error: mientras esté ahí, sus cambios solo los ve usted.

- Se calcula **pestaña por pestaña** (Datasets, Tipos de datos, Identidad, Apariencia, Aviso legal, Páginas). Ya no se enciende solo porque haya **abierto** un dataset.
- Si cambia de pestaña con cambios pendientes: «Cambios sin guardar. ¿Continuar sin guardar?». Responder que sí **descarta de verdad** los cambios. Responder que no le **deja en la pestaña**, con los cambios intactos.
- <kbd>Ctrl</kbd> + <kbd>S</kbd> (<kbd>Cmd</kbd> + <kbd>S</kbd> en Mac) **guarda la pestaña visible**: Datasets, Tipos de datos, Identidad, Apariencia, Aviso legal.

::: note
**¿Sesión caducada mientras trabaja?** El panel vuelve a mostrar la pantalla de conexión con el mensaje «Sesión caducada: se conservan sus cambios sin guardar. Inicie sesión de nuevo.». Las pestañas siguen en su sitio detrás: tras volver a conectarse, recupera su trabajo.
:::

::: note
**¿Panel abierto en dos pestañas del navegador?** Si vuelve a iniciar sesión en una, la otra conserva un identificador caducado. Un guardado rechazado por ese motivo se **reintenta una vez automáticamente** con un identificador nuevo. Si no basta: «Su sesión cambió en otra pestaña. Recargue esta página e inténtelo de nuevo.». Recargue y vuelva a hacer el cambio.
:::

Cuando hay una **importación en curso**, cerrar la sesión y los enlaces que salen del panel piden confirmación (capítulo 4). Las pestañas se cargan la primera vez que se abren: una primera visita puede tardar una fracción de segundo.

- Una pestaña que no se puede cargar muestra, arriba, «No se pudo cargar esta pestaña. Recargue la página.» y un botón [Reintentar]{.ui}, que vuelve a cargar la pestaña desde el principio.
- Los **avisos** (abajo de la pantalla) permanecen entre 3 y 8 segundos según su longitud, y no desaparecen mientras el ratón esté encima. Un **aviso de error permanece** hasta que lo cierre (cruz ✕). Como máximo hay cinco avisos visibles a la vez.

## 2.4. Las pestañas de un vistazo

| Pestaña | Para qué sirve | Frecuencia |
|---|---|---|
| **Datasets** | Nombrar, describir, orientar, mostrar u ocultar cada conjunto de datos | Habitual |
| **Importar** | Enviar la carpeta producida por el pipeline, desde el navegador | Habitual |
| **Actualizaciones de datos** | Llevar los conjuntos de datos publicados al formato de datos actual | Ocasional |
| **Integridad de datos** | Comprobar que cada conjunto de datos está completo y en el último formato (solo lectura) | Ocasional |
| **Tipos de datos** | El nombre público de las tres categorías (3D, 2D, Live) | Raro |
| **Estadísticas** | Ver la frecuentación del sitio | Ocasional |
| **Almacenamiento** | Ver qué ocupa el disco del sitio y cuánto queda libre (solo lectura) | Ocasional |
| **Identidad** | Nombre del sitio, vocabulario, pie de página, menú | Raro |
| **Apariencia** | Colores, fuente y esquinas redondeadas del sitio público | Raro |
| **Páginas** | Modificar el contenido de las páginas (inicio, acerca de…) | Habitual |
| **Importar / exportar páginas** | Trasladar páginas entre sitios, conservar varias versiones de cada página | Ocasional |
| **Aviso legal** | Texto legal | Raro |
| **Plugins** | Instalar, activar, aprobar, actualizar y desinstalar las funciones del visor | Raro |
| **Actualizaciones** | Actualizar la **plataforma**, los plugins y el paquete Pipeline | Ocasional |
| **Pipeline** | Descargar la herramienta que prepara los datos nuevos | Raro |
| **Seguridad** | Contraseña y permisos | Raro |
| **Documentación** | Leer y descargar las guías publicadas | Ocasional |

::: warning
**Dos pestañas empiezan por «Actualizaciones», y no hacen lo mismo.** [Actualizaciones de datos]{.ui} (grupo Datos) lleva al día el **formato de los conjuntos de datos** publicados. [Actualizaciones]{.ui} (grupo Sistema) actualiza **el software**: plataforma, plugins, paquete de procesamiento.
:::

# 3. Datasets — los conjuntos de datos

::: chapter-intro
- Es la pestaña que más abrirá: **describe** los conjuntos de datos y decide **cuáles son públicos**.
- Tres columnas: la **lista**, la **vista previa** (el visor de verdad) y los **ajustes**.
- Un dataset llega por la pestaña **Importar** (o por FTP); aquí se deja presentable.
:::

![La pestaña Datasets con un dataset abierto (conjunto de demostración).](img-es/tab-datasets.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | El número total de conjuntos de datos. |
| 2 | La **búsqueda**: nombre, estadio, espécimen. |
| 3 | Los **filtros** por tipo (véase §3.2). |
| 4 | El dataset seleccionado en la lista. |
| 5 | La **vista previa**: el visor de verdad, con la barra lateral de canales. |
| 6 | Los **ajustes** del dataset (columna de la derecha). |
:::

::: analogy
**Una biblioteca y sus fichas.** Los volúmenes son los libros, colocados en las estanterías por el pipeline. Esta pestaña no escribe los libros: rellena **la ficha** de cada uno (título legible, descripción, orientación, imagen de portada) y decide si está **en la estantería pública** o en el almacén.
:::

## 3.1. ¿Cómo llega un conjunto de datos hasta aquí?

Usted no **crea** un conjunto de datos desde el panel. Hay dos vías:

::: steps
1. Las imágenes brutas del microscopio las procesa el **pipeline** (capítulo 15).
2. La carpeta producida se envía al servidor: o bien por la pestaña **Importar** (arrastrar y soltar en el navegador, capítulo 4), o bien copiándola en `DATA_WEB` por FTP.
3. **Aparece de inmediato** en esta lista: no hay nada que regenerar, ningún botón en el que hacer clic.
:::

::: warning
Un dataset **publicado desde Importar** llega **oculto** del explorador público. Hay que venir aquí, abrirlo y activar [Visibilidad]{.ui} (o hacer clic en el ojo de su fila). Un dataset copiado por FTP, en cambio, es visible desde el principio.
:::

## 3.2. La columna de la izquierda: encontrar un conjunto de datos

:::::: cols-wide-right
::::: col
![La lista, con un dataset oculto (el primero).](img-es/datasets-list.png){.shot width=100%}
:::::
::::: col
::: legend
| n | qué es |
|-|----------------------|
| 1 | El **número** de conjuntos de datos. |
| 2 | La **búsqueda**: un trozo del nombre y la lista se filtra en directo; la cruz borra. |
| 3 | Los **filtros**: [Todos]{.ui}, **un filtro por tipo de datos** ([3D]{.ui}, [2D]{.ui}, [Live]{.ui}), [Ocultos]{.ui} e [Importar]{.ui}. |
| 4 | El **estadio** del embrión. |
| 5 | La insignia **oculto**: este dataset no es público. |
| 6 | El **ojo**: muestra u oculta el dataset **de inmediato**, sin pasar por [Guardar]{.ui}. |
| 7 | El **punto de color**: [Configurado]{.ui} (verde) o [Sin configurar]{.ui} (ámbar). |
:::
:::::
::::::

- Los nombres de los filtros de tipo son **los que haya elegido** en la pestaña Tipos de datos (capítulo 6). Hay **tres** tipos: el seguimiento de células es una capa de un dataset *Live*, no un tipo aparte.
- El filtro [Importar]{.ui} muestra los datasets cuya transferencia no está publicada (§3.10).
- El **punto de color no es un control de integridad**: verde significa que el dataset ya se guardó al menos una vez desde este panel (o tiene una miniatura); ámbar, que nunca se ha guardado.

::: note
El ojo cambia la visibilidad **al instante** (aviso «Dataset ocultado del explorador.» o «Dataset visible en el explorador.»). Es la única modificación de un dataset que no pasa por [Guardar]{.ui}.
:::

::: warning
**Insignia «⚠ Metadatos ilegibles».** El archivo de descripción (`metadata.json`) de este dataset está dañado, o aún se está copiando. El dataset sigue en la lista, con el nombre de su carpeta, pero un clic no lo abre: un mensaje dice «El archivo de descripción del conjunto de datos está dañado o se está subiendo. No se ha modificado nada; inténtelo de nuevo en un momento.». Si la insignia persiste, hay que reparar o volver a copiar el archivo en el servidor (por ejemplo, reimportando la carpeta).
:::

Una lista vacía muestra «No se encontró ningún dataset.». Si la lista no se puede cargar: «No se pudieron cargar los datasets. Compruebe que PHP esté activo.» y un botón [Reintentar]{.ui}.

## 3.3. La columna central: la vista previa

:::::: cols-wide-right
::::: col
![La vista previa: el visor de verdad dentro del panel.](img-es/datasets-preview.png){.shot width=100%}
:::::
::::: col
::: legend
| n | qué es |
|-|----------------------|
| 1 | El **visor 3D** (o 2D para una fotografía), tal como lo ve un visitante. |
| 2 | El nombre del dataset y sus **dimensiones** (`X×Y×Z · n canales`, o `X×Y px`). |
| 3 | [📸 Redefinir la vista previa]{.ui}: fija la vista actual como **miniatura** del dataset en el explorador. |
:::
:::::
::::::

Puede hacer girar el volumen, cambiar los colores, ajustar el contraste: exactamente igual que un visitante. La carga de un volumen grande tarda unos segundos (los datos llegan en pequeños bloques).

::: note
Solo se cargan en la vista previa los plugins que aceptan ser **incrustados** (contexto «panel»): Presentation Mode, Download Center, Screenshot y algunos más no aparecen. **No es un error** (véase el capítulo 12).
:::

::: tip
**Redefinir la vista previa**: oriente el volumen como quiere que aparezca en el explorador y haga clic. El botón pasa por «Capturando…» y luego «Guardando…»; un aviso confirma «Vista previa actualizada ✓». El botón funciona también con una **fotografía 2D**: encuádrela y haga clic.
:::

Si la vista previa no ha terminado de cargarse, o no responde en **8 segundos**, el botón se libera con «La vista previa no respondió. Espere a que termine de cargarse y vuelva a intentarlo.». Si la captura falla: «No se pudo capturar la vista previa. Vuelva a intentarlo; si sigue fallando, recargue la vista previa.».

### Lo que la vista previa guarda y lo que olvida

El panel **recupera** algunos ajustes hechos en la vista previa y los guarda cuando hace clic en [Guardar]{.ui}:

- los **ajustes de canales**: nombre, color, mín / máx / gamma, mostrado u oculto;
- el **brillo** (Exposición);
- la **orientación**, si la está definiendo (§3.8).

Todo lo demás —posición de la cámara, modo de renderizado, calidad, fondo, plano de corte— sirve para mirar y **no se conserva**.

### La calidad de renderizado

El panel **Calidad de Renderizado**, en la barra lateral del visor, decide con qué resolución y con qué calidad se muestra el volumen. Lo que elige ahí es lo que se ve.

| Formato del dataset | Lo que muestra el panel |
|---|---|
| **6** (actual) | Una lista **Resolución**, a todo lo ancho, de la más fina a la más gruesa, con su tamaño de descarga y su memoria GPU. Debajo, la casilla **Carga rápida**. |
| **5** | Dos listas, **Resolución** y **Calidad** (Exacta, ±2 niveles, ±4 niveles, WebP 80, WebP 50), y el botón **¿Cómo elegir?**. |

**Formato 6: la casilla Carga rápida** (activada por defecto)

- **Activada**: los niveles se cargan en WebP calidad 30, más ligeros.
- **Desactivada**: los mismos niveles se cargan **sin pérdida** (descargas más grandes).
- La elección se guarda en el navegador y recarga el volumen en pantalla.
- Las **exportaciones** son sin pérdida, en la resolución que se ve. Las **medidas** se toman sobre la imagen que se muestra: su precisión es la del tamaño del vóxel del nivel mostrado, no la de los datos sin compresión.

**Formato 5: el botón ¿Cómo elegir?**

Abre la ventana **Elegir resolución y calidad**: una tabla con todas las combinaciones (tamaño a descargar, tiempo de descarga, memoria GPU), el código de colores de la memoria y el **presupuesto GPU actual**. Las calidades: **Exacta** es sin pérdida; **±2 niveles** y **±4 niveles** son casi indistinguibles del original; **WebP 80** y **WebP 50** son las más ligeras.

**La memoria GPU**

- Es la memoria que ocupa un nivel una vez cargado: la misma para todas las calidades.
- **Verde**: cabe cómodamente (menos del 75 % del presupuesto). **Naranja**: cerca del presupuesto (75 a 100 %). **Rojo**: por encima; el visor muestra entonces el nivel más grueso siguiente.

::: tech
El presupuesto lo calcula el visor, sin ningún ajuste manual:

- Tarjeta reconocida (tabla de modelos NVIDIA, AMD e Intel Arc): **60 %** de su memoria dedicada, sin dejar nunca menos de **2 GiB** libres para el navegador y el sistema, y **16 GiB** como máximo.
- Tarjeta no reconocida: una estimación por clase (integrada, dedicada o por software) según la memoria que declara el navegador.
- Tras una pérdida del contexto gráfico, el presupuesto se reduce a la mitad durante la semana.
:::

**Lo que ha cambiado**

- Han desaparecido los menús **Memoria GPU** y **Compresión GPU**. Los valores que guardaba a mano una versión anterior se borran al cargar el visor. La compresión en GPU es **automática**: cuando la tarjeta la admite, el volumen se guarda comprimido en ella.
- Han desaparecido **«Zoom detail»** y **«Sin pérdida al detenerse la vista»**: la calidad elegida es la que se muestra en todo momento.
- **Al girar el volumen, la imagen no baja de calidad.**
- Con el modo **Fluorescence** (el modo por defecto, proyección máxima), la ventana, la gamma, la opacidad, los colores y el encendido de los canales responden **al instante**, sin volver a recorrer el volumen.

## 3.4. La columna de la derecha: los ajustes

:::::: cols-wide-right
::::: col
![La parte superior de la columna de la derecha: visibilidad e identificación.](img-es/datasets-config-top.png){.shot width=100%}
:::::
::::: col
::: legend
| n | qué es |
|-|----------------------|
| 1 | [Guardar]{.ui} (<kbd>Ctrl</kbd> + <kbd>S</kbd>): guarda el formulario. |
| 2 | [↺ Restablecer]{.ui}: descarta sus cambios sin guardar. |
| 3 | **Visibilidad**: el interruptor se aplica **de inmediato**. |
| 4 | **Nombre para mostrar**: el nombre que verán los visitantes. |
| 5 | **Estadio** (y **Embrión**, al lado): las etiquetas de filtrado. |
| 6 | **Descripción**: texto libre de la ficha pública. |
| 7 | **Carpeta de origen** (y **Dimensiones**): en gris, no modificables. |
:::
:::::
::::::

Encabezado de la columna: el nombre del dataset y, debajo, «tipo · identificador» (por ejemplo «3D · 3d/Embryo-E105-Em3-Pecam1»).

**Visibilidad** — una pastilla [Visible]{.ui} («Visible en el explorador público.») u [Oculto]{.ui} («No se muestra en el explorador público.»). Un dataset oculto sigue en el servidor y sigue siendo accesible por su dirección exacta, pero ya no aparece en las listas. Útil durante una comprobación, o para un artículo aún no publicado.

**Identificación**

- **Nombre para mostrar** — sustituye al nombre técnico de la carpeta. Si lo **vacía**, se conserva el nombre anterior.
- **Estadio** y **Embrión** (la etiqueta toma la palabra de su Terminología) — rellenados a partir del nombre de la carpeta; corrija si la detección se ha equivocado. El estadio numérico se recalcula al guardar.
- **Descripción** — lo que ayude a un colega: marcajes, condiciones, particularidades.
- **Carpeta de origen** y **Dimensiones** — leídas de los archivos. Para un volumen: «X × Y × Z px · n canal(es)»; para una fotografía: «X × Y px · 0,xxx µm/px» o «sin calibrar».

::: tech
[Guardar]{.ui} **fusiona** el formulario en `metadata.json` (escritura atómica, bajo bloqueo). El **tipo** y el **identificador** de un dataset nunca se modifican desde el panel. Resultado: aviso «Dataset guardado ✓» o «Error al guardar.».

Dos rechazos protegen sus datos:

- acaba de hacer clic en otro dataset y todavía no se ha cargado: «El dataset aún se está cargando, vuelve a guardar en un momento.» (el guardado, la eliminación y la captura de la miniatura esperan; el servidor también rechaza un formulario que no apunte al dataset correcto);
- el dataset se eliminó entretanto (desde otra pestaña, por ejemplo): «Este conjunto de datos ya no existe. Se ha actualizado la lista.». Su carpeta **no** se vuelve a crear.
:::

Un dataset mal formado se **rechaza** en lugar de montarse torcido: aviso «Dataset mal formado, montaje rechazado (motivo)», con un motivo entre: respuesta vacía, identificador faltante, tipo no válido, dimensiones faltantes o no válidas, canales faltantes, falta el bloque de imagen o bloque de imagen no válido.

### Eliminar un dataset: la papelera

::: note
Eliminar **no borra nada de inmediato**: el dataset se mueve a la **papelera** y se conserva **60 días**. Durante ese plazo puede restaurarlo.
:::

| Dónde | Qué hace |
|---|---|
| Icono de papelera de la fila de un dataset publicado | Lo envía a la papelera, tras confirmar («¿Eliminar «nombre»?») |
| Icono de papelera de la cabecera del editor | Lo mismo, para el dataset abierto |
| Botón [Papelera]{.ui}, con su contador | Abre la lista de datasets eliminados |

- Cada eliminación es una **entrada propia**: un mismo nombre puede aparecer varias veces.
- [Restaurar]{.ui} devuelve el dataset. Si ya existe otro con ese nombre, el panel propone restaurarlo con otro nombre («Ya existe un dataset «X» (quizá se volvió a subir). ¿Restaurar el de la papelera como «Y»?»).
- [Eliminar definitivamente]{.ui} y [Vaciar la papelera]{.ui} son las que borran definitivamente los archivos del dataset eliminado; piden confirmación («No se puede deshacer.»).
- Cada entrada indica la fecha de borrado y los días que le quedan («{d} d restantes»). Pasados 60 días, la papelera se vacía sola: se comprueba cada vez que se abre la lista, sin ninguna tarea programada.

::: warning
Un dataset **en importación** no pasa por la papelera: se descarta desde la pestaña **Importar**. Y si otro proceso está usando la carpeta (por ejemplo, una conversión en curso), la eliminación se rechaza («la carpeta está en uso por otro proceso (¿conversión en curso?)»): vuelva a intentarlo cuando termine.
:::

## 3.5. La galería de imágenes

Una galería permite adjuntar a un dataset **capturas anotadas, esquemas y figuras**. Aparecen en el visor, abajo a la derecha, como miniaturas que se amplían al hacer clic.

:::::: cols-wide-right
::::: col
![La sección «Galería de imágenes» con tres imágenes de demostración.](img-es/datasets-gallery.png){.shot width=100%}
:::::
::::: col
::: legend
| n | qué es |
|-|----------------------|
| 1 | La **zona de depósito**: arrastre imágenes, o haga clic para explorar. |
| 2 | La **leyenda** (opcional, 400 caracteres). |
| 3 | ↑ ↓: **mover** la imagen en el orden de visualización. |
| 4 | 🗑: **eliminar** la imagen (confirmación y luego «Imagen eliminada ✓»). |
| 5 | Formatos: PNG, JPEG, WebP, GIF — 8 MB como máximo. |
:::
:::::
::::::

- **40 imágenes como máximo** por dataset («Máximo 40 imágenes por dataset.»).
- Los **bytes se envían de inmediato** al añadir. El **orden** y las **leyendas** se guardan con [Guardar]{.ui}.
- Durante el envío de varias imágenes, **abrir otro dataset detiene los envíos restantes**: «Se abrió otro dataset: {count} imagen(es) sin enviar.». Vuelva al dataset y añádalas de nuevo.
- El formato se reconoce por el **contenido real** del archivo, nunca por su nombre. El tope de 8 MB sigue el límite del servidor si este es más bajo.
- Las miniaturas (320 px) las fabrica el servidor para que la lista siga siendo ligera.
- Un dataset **reimportado como sustitución conserva su galería** (capítulo 4).
- En una importación no publicada, la zona está desactivada: «Publique la importación para poder adjuntarle imágenes.».

Errores posibles: «“X”: formato no admitido (PNG, JPEG, WebP, GIF).», «“X” supera 8 MB.», «No se pudo enviar “X”: …», «No se pudo eliminar la imagen.».

## 3.6. Calibración física, visualización y rango temporal visible

:::::: cols-wide-right
::::: col
![La parte media de la columna: calibración, exposición, comienzo de la orientación.](img-es/datasets-config-bottom.png){.shot width=100%}
:::::
::::: col
::: legend
| n | qué es |
|-|----------------------|
| 1 | **Vóxel X / Y / Z**: el tamaño real de un vóxel, en µm. |
| 2 | **Visibilidad (Exposición)**: el brillo al abrir. |
| 3 | **Lado de la muestra** (§3.8). |
| 4 | [🧭 Definir la orientación]{.ui} (§3.8). |
:::
:::::
::::::

**Calibración física — el campo más importante.** Los tres valores `Vóxel X / Y / Z` (paso de 0,001) dan el tamaño real de un punto de la imagen, en micrómetros. **Todas las mediciones de los visitantes dependen de ellos**: herramienta de distancia, barra de escala, dimensiones mostradas.

::: warning
Estos valores se leen del archivo del microscopio y normalmente son correctos. **No los modifique salvo que tenga un motivo preciso para creerlos erróneos**: un valor equivocado falsea todas las mediciones publicadas, sin ningún aviso. Un campo **vacío** conserva el valor anterior. Un valor nulo, negativo o que no sea un número se **rechaza**: el campo se pone en rojo, no se guarda nada y un mensaje dice «El tamaño del vóxel debe ser un número positivo.».
:::

`Vóxel Z` suele ser mucho mayor que X e Y (por ejemplo `0,52 / 0,52 / 3,40`): es normal, la separación entre dos cortes supera la resolución en el plano.

**Parámetros de visualización** — el control deslizante **Visibilidad (Exposición)** (de 0,20× a 5,00×) ajusta el brillo al abrir; sigue al de la vista previa. Si un dataset parece demasiado oscuro, súbalo: los visitantes siempre podrán ajustarlo.

Estas dos secciones están **ocultas para una fotografía 2D** (§3.9).

### Rango temporal visible (series Live)

En un dataset **Live** (una serie temporal) aparece una sección [Rango temporal visible]{.ui} entre [Parámetros de visualización]{.ui} y [Orientación 3D]{.ui}. Elige **el primer y el último punto de tiempo a los que puede llegar un visitante**: la línea de tiempo del visor solo recorre el espacio entre ambos. Es útil para ocultar el comienzo, aún borroso, de una adquisición, o un final sin interés.

**Cómo hacerlo:**

::: steps
1. Abra la serie Live en la lista.
2. Arrastre un tirador. O haga clic en la pista vacía: el tirador más cercano salta a ese punto. Con el teclado, sobre un tirador: las flechas ±1 fotograma, <kbd>Re Pág</kbd> / <kbd>Av Pág</kbd> ±10, <kbd>Inicio</kbd> = primer fotograma, <kbd>Fin</kbd> = último. También puede teclear los números en los dos campos.
3. Mire la vista previa: **salta al fotograma** del tirador que está moviendo.
4. Haga clic en [Guardar]{.ui}.
:::

![La sección «Rango temporal visible» de una serie Live, con un rango reducido a los fotogramas 1 → 2.](img-es/datasets-time-range.png){.shot width=95%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | La **pista**: toda la adquisición; la banda iluminada es el rango visible. |
| 2 | El **tirador de comienzo** (el de fin está a su derecha): comienzo y fin del rango. |
| 3 | El campo [Primer fotograma visible]{.ui} (a su derecha, [Último fotograma visible]{.ui}). |
| 4 | La **línea de resumen**: «Fotogramas {start} → {end} · {count} de {total} puntos de tiempo visibles». |
| 5 | [Mostrar toda la serie]{.ui}: borra el rango (solo visible cuando hay un rango definido). |
| 6 | La **vista previa**, que muestra el fotograma del tirador que se mueve. |
:::

- Los tiradores no se cruzan: se permite un rango de **un solo fotograma**, pero no un rango invertido.
- Un rango que cubre toda la serie no se guarda: la línea de resumen dice entonces «Toda la serie es visible ({total} puntos de tiempo)».

::: warning
**Los números de fotograma empiezan en 0**: una serie de 4 fotogramas va de 0 a 3. Son los números que muestra el contador del visor.
:::

**Lo que cambia el rango y lo que no cambia nunca.**

- Cambia **solo la línea de tiempo del visor**: el visitante no puede reproducir, desplazarse ni abrir mediante un enlace un fotograma fuera del rango (un enlace compartido cae en el fotograma visible más cercano).
- No recorta **nada**: los bloques, las descargas (`.ims`, archivo `_web.zip`) y las exportaciones conservan toda la serie.
- La vista previa del panel, por su parte, muestra siempre toda la serie.

- El rango **sobrevive al reprocesamiento** por el pipeline y a una **nueva importación** del mismo dataset: forma parte de los campos que usted rellenó.
- El archivo TIFF y las imágenes MIP de la carpeta de descarga de una serie muestran el **primer fotograma visible** (el fotograma 0 si no hay rango). Un TIFF ya construido sobre un fotograma que ha pasado a estar oculto se rehace la próxima vez que se construyan los archivos de descarga (capítulo 15).

## 3.7. Configurar los canales

Un volumen contiene varios **canales**, uno por marcaje fluorescente. Aquí decide su aspecto **por defecto**. Los ajustes se hacen en la **barra lateral de la vista previa** y se guardan con [Guardar]{.ui}.

![Los ajustes de canales en la barra lateral de la vista previa.](img-es/datasets-channels.png){.shot width=70%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | La **casilla**: canal mostrado u oculto al abrir. |
| 2 | El **nombre** del canal: haga clic y escriba para renombrarlo. |
| 3 | El **color** de visualización. |
| 4 | El **resumen** de los ajustes (mín–máx, gamma, opacidad). |
| 5 | El **panel detallado**: histograma y controles deslizantes, mediante el chevrón. |
:::

- **El nombre.** Los canales llegan nombrados «Canal 1», «Canal 2»… Sustitúyalos por el marcaje real: `DAPI`, `GFP`, `Pecam1`.
- **El color.** Algunos se asignan según el nombre: `DAPI` pasa a azul, `GFP` a verde, `Pecam1` a magenta. Si no, colores de reserva: verde, magenta, azul, rojo.
- **Mostrado u oculto.** Desmarque un canal poco informativo (vacío, autofluorescencia): sigue disponible, pero el visitante no lo ve al principio.
- **Mín / máx / gamma.** El histograma muestra el reparto de las intensidades; los tiradores ajustan el umbral bajo, el umbral alto y el gamma. [Auto]{.ui}, [Suave]{.ui} y [Contraste]{.ui} ofrecen ajustes ya preparados; [Restab.]{.ui} vuelve al punto de partida.
- **Aislar canal** es un interruptor: una segunda pulsación restablece la visualización anterior.

::: warning
**Estos ajustes son cosméticos, no destructivos.** Cambian la *visualización*, nunca los datos. No olvide [Guardar]{.ui}: sin él, los ajustes de canales se pierden al cambiar de dataset.
:::

## 3.8. La orientación del espécimen

La sección **Orientación 3D** tiene cuatro ajustes, de arriba abajo: el **lado de la muestra**, el **marco de referencia**, los **ejes mostrados** y la **vista por defecto**.

![La sección Orientación 3D con el gizmo de ejes en la vista previa.](img-es/datasets-orientation.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | **Lado de la muestra**: dos botones de opción. |
| 2 | [🧭 Definir la orientación]{.ui}: coloca el gizmo de ejes en la vista previa. |
| 3 | **Ejes mostrados**: marcar, ocultar, renombrar. |
| 4 | **Vista por defecto**: la pose de apertura del dataset. |
| 5 | [📌 Usar la vista actual]{.ui}: captura la pose de la vista previa. |
:::

### Lado de la muestra

Dos opciones: «Al derecho — el archivo muestra la muestra vista desde arriba» (por defecto) o «Al revés — el archivo la muestra vista desde abajo (volteada al mostrarla)».

::: tip
Un stack confocal exportado de Imaris suele estar **al revés**. Elija el lado que se parezca a la muestra **vista desde arriba del microscopio**.
:::

En cuanto marca una opción, la vista previa **se tumba** (animación de aproximadamente un segundo), con la cara elegida como *superior* hacia usted: es lo que mostrará el Z-stack browser.

![La vista previa tras elegir «Al revés».](img-es/datasets-sample-side.png){.shot width=88%}

El lado lo tienen en cuenta la vista inicial, el botón de restablecimiento de la vista, la vista «3d» y el Z-stack browser. **No modifica ni el marco ni la vista por defecto**.

### Marco de referencia y ejes

El botón [🧭 Definir la orientación]{.ui} (que pasa a ser [❌ Cancelar la orientación]{.ui}) sirve para indicar dónde están el frente, la parte superior y la derecha del espécimen. Parte de la alineación ya guardada. Aparecen tres ejes de color sobre el volumen, en la vista previa (véase la figura anterior).

| Eje | Color | Mostrado |
|---|---|---|
| **Rojo 1 / Rojo 2** | rojo | R1 / R2 |
| **Verde 1 / Verde 2** | verde | G1 / G2 |
| **Azul 1 / Azul 2** | azul | B1 / B2 |

Los ejes **no imponen ninguna nomenclatura**: en la lista **Ejes mostrados**, desmarque un eje para ocultarlo o renómbrelo (12 caracteres, por ejemplo «anterior», «dorsal»). Los cambios se ven en directo en la vista previa.

**Cómo hacerlo:**

::: steps
1. Haga clic en [🧭 Definir la orientación]{.ui} (estado: «Ajuste el espécimen sobre los ejes (luego Guarde)...»).
2. Haga girar el volumen hasta que el espécimen quede alineado con los ejes.
3. Haga clic en [💾 Guardar]{.ui}. El estado pasa a «Orientación definida ✓».
:::

[❌ Cancelar la orientación]{.ui} sale sin cambiar nada. Sin orientación: «(Ninguna orientación definida)».

::: note
En el paso 3, el panel pide primero la orientación a la vista previa. Si la vista previa no responde a tiempo (volumen aún no mostrado), **no se guarda nada**, los ejes se quedan donde están y un mensaje dice «La vista previa no devolvió la orientación. Espera a que se muestre el volumen y vuelve a guardar.».
:::

### Vista por defecto

La lista **Vista por defecto** elige cómo **se abre** el dataset: «Ninguna — orientación bruta del volumen», o uno de los seis preajustes «frente a la cámara, arriba» que usan **sus nombres de ejes** (por ejemplo «Rojo 1 frente a la cámara, Verde 1 arriba»), o «Personalizada (vista capturada)».

El botón [📌 Usar la vista actual]{.ui} captura la pose hecha en la vista previa (aviso «Vista por defecto definida — guarde para aplicarla.»). Con una vista por defecto, el dataset se abre **directamente en esa pose, sin mostrar los ejes**.

Elegir una vista por defecto **mientras** define la orientación se rechaza: «Termine primero de definir la orientación (Guardar) y luego elija la vista por defecto.». Una vez guardada la orientación, la vista previa la tiene en cuenta de inmediato: la vista capturada a continuación se apoya en el nuevo sistema de referencia.

::: note
Los ajustes de orientación dependen del plugin **Orientation Axes** (capítulo 12): si falta, el panel lo indica («El plugin “Orientation Axes” no responde — instálelo para definir una vista por defecto.»). La vista se guarda como una pose *anatómica*: afinar el marco más tarde no la deja obsoleta.
:::

::: warning
Un dataset cuyo lado se cambió con la versión 1.55.7 de la plataforma tiene el marco falseado: **vuelva a definir su orientación**.
:::

## 3.9. Las fotografías 2D

Un dataset de tipo **2D** es **una fotografía calibrada** de estereomicroscopio. La vista previa abre la página 2D; la columna de la derecha se adapta.

![Una fotografía 2D abierta: sin calibración de vóxel, dimensiones en px y µm/px.](img-es/datasets-2d.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | La **vista previa 2D**: fotografía, barra de escala, panel «Espécimen». |
| 2 | **Dimensiones**: «X × Y px · 0,xxx µm/px» (o «sin calibrar»). |
:::

- **Calibración física** y **Parámetros de visualización** están **ausentes**.
- La sección se llama **Orientación**: rotación y espejo (plugin Orientation 2D), sin ejes ni vista por defecto.
- Sin canales: no se fabrica ninguno al guardar.

## 3.10. Los datasets en curso de importación

Un dataset que se está enviando aparece **en esta lista** (filtro [Importar]{.ui}), con una pastilla de estado en lugar del ojo. Abrirlo muestra un **banner de estado** en la parte superior de la columna de la derecha.

:::::: cols-wide-right
::::: col
![Un dataset «Enviando — editable».](img-es/datasets-staging-banner.png){.shot width=100%}
:::::
::::: col
::: legend
| n | qué es |
|-|----------------------|
| 1 | El **banner de estado** (icono, estado, frase de ayuda). |
| 2 | **Visibilidad**: en gris, una importación aún no es pública. |
| 3 | Los campos de identificación: **modificables** en cuanto el estado es «editable». |
| 4 | [Guardar]{.ui}. |
:::
:::::
::::::

Un dataset en importación se puede **previsualizar** en la columna central, como uno publicado.

| Estado | Lo que puede hacer en la pestaña Datasets |
|---|---|
| **Enviando — no editable** | Nada: formulario bloqueado, vista previa sustituida por un mensaje. |
| **Enviando — editable** | Editarlo todo **salvo** Visibilidad y Galería. |
| **Enviado — listo para publicar** | Lo mismo. La publicación se hace en la pestaña Importar. |
| **Interrumpido** | Nada: formulario bloqueado. |

El banner y el formulario se **actualizan solos** cuando cambia el estado. El botón [Editar]{.ui} de la pestaña Importar abre directamente el dataset correcto, aquí.

Si **publica** la importación abierta aquí (desde la pestaña Importar o desde el dock), el editor la reabre enseguida como dataset publicado. Si la **elimina**, el editor se cierra. En ambos casos, los cambios sin guardar no se trasladan: el dock pregunta antes «Cambios sin guardar. ¿Continuar sin guardar?». Guarde antes de publicar.

## 3.11. Cuando no hay ningún conjunto de datos seleccionado

![Datasets, nada seleccionado.](img-es/tab-datasets-empty.png){.shot width=80%}

Es la pantalla de inicio de la pestaña: «Ningún dataset seleccionado — Haga clic en un dataset de la lista para previsualizarlo aquí.». No hay ningún botón para «regenerar el catálogo»: la lista se recalcula cada vez que se muestra. Para eliminar un dataset publicado, véase el §3.12 (papelera).

## 3.12. Eliminar un conjunto de datos

Eliminar un dataset publicado **no lo borra de inmediato**. El icono de papelera de su fila, con la etiqueta «Eliminar (papelera, 60 días)», mueve su carpeta a la **papelera**. El dataset sale de las listas. El botón [Papelera]{.ui} de la pestaña, con un contador de entradas, abre la papelera.

::: note
**La papelera conserva cada eliminación durante 60 días**, y luego la borra para siempre. Cada entrada muestra su fecha de eliminación y los días que le quedan. Para cada entrada puede:

- [Restaurar]{.ui}: la devuelve. Si existe un dataset con el mismo nombre, el panel pide otro nombre.
- [Eliminar definitivamente]{.ui}: la borra de inmediato, tras confirmar («No se puede deshacer.»).
- [Vaciar la papelera]{.ui}: borra todas las entradas, tras confirmar.
:::

Si una restauración falla, el dataset permanece en la papelera y un mensaje da el motivo:

| Mensaje | Qué hacer |
|---|---|
| «No se pudo restaurar: espacio en disco insuficiente» | Libere espacio en el servidor y vuelva a intentarlo. |
| «No se pudo restaurar: la carpeta está en uso por otro proceso (¿conversión en curso?)» | Espere a que termine la conversión (capítulo 5) y vuelva a intentarlo. |
| «No se pudo restaurar: esta entrada de la papelera está dañada» | La entrada no se puede volver a colocar: consulte con el proveedor de alojamiento. |

::: tech
Cuando la papelera y los datos están en **dos discos distintos**, una eliminación o una restauración **copia** primero la carpeta en una carpeta oculta y luego la coloca de golpe cuando la copia está completa. En ningún momento las dos copias están incompletas a la vez. Una copia interrumpida solo se limpia tras 24 horas sin escritura.
:::

::: tip
Un dataset **todavía en importación** no tiene icono de papelera: descártelo desde la pestaña [Importar]{.ui} (capítulo 4).
:::

# 4. Importar — enviar datos desde el navegador

::: chapter-intro
- **Arrastre la carpeta** producida por el pipeline: ya no hace falta FTP.
- La transferencia se **reanuda** donde se detuvo y se **verifica** byte a byte.
- Nada es público antes de su clic en [Publicar]{.ui} (y luego en el ojo, en Datasets).
:::

::: analogy
**Un paquete con seguimiento, entregado en una consigna.** Sus archivos viajan a una zona privada del servidor, inaccesible por URL. A la llegada, el servidor **pesa y controla** el paquete. Solo usted decide después **ponerlo en la estantería** (Publicar) y luego **abrirlo al público** (el ojo).
:::

## 4.1. La pestaña vacía

![La pestaña Importar, antes de cualquier depósito.](img-es/import-empty.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | [Actualizar]{.ui}: vuelve a leer las importaciones pendientes en el servidor. |
| 2 | La **zona de depósito**: suelte aquí una carpeta (o haga clic en cualquier punto de ella). |
| 3 | [Elegir una carpeta]{.ui}: el selector de carpetas del navegador. |
| 4 | El **banner de seguridad**: zona privada, validación antes de publicar, solo los archivos esperados. |
:::

Puede soltar **todo `DATA_WEB`**, una carpeta `3d` / `2d` / `live`, o **un solo dataset**: el tipo se lee del `metadata.json` de cada dataset, a cualquier profundidad. Hay que soltar **la carpeta del dataset, no su contenido**: el nombre de la carpeta pasa a ser el identificador.

::: tip
Una carpeta soltada **al lado** de la zona se ignora: el navegador no abandona la página y la transferencia en curso no se pierde.
:::

## 4.2. Una transferencia en curso

![Dos estados de una misma transferencia: progreso global y tarjeta del dataset.](img-es/import-running.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | El **progreso global**: [Progreso]{.ui}, [Transferido]{.ui}, [Velocidad]{.ui}, [Tiempo restante]{.ui}, y la barra. |
| 2 | [Pausa]{.ui} (pasa a [Reanudar]{.ui}); al lado, [Detener]{.ui}. |
| 3 | La **tarjeta de un dataset**: nombre, tipo, bytes, número de archivos. |
| 4 | La **pastilla de estado** (véase §4.3). |
| 5 | [Editar]{.ui}: abre el dataset en la pestaña Datasets, antes del final de la transferencia. |
| 6 | El menú **«n archivo(s) ignorado(s)»**: lo que se ha rechazado en este dataset. |
:::

- [Detener]{.ui} pide confirmación: «¿Detener la transferencia? Los archivos ya enviados se conservan y la transferencia se reanudará si vuelve a arrastrar la carpeta.».
- [Detener]{.ui} funciona también mientras el panel **lee y prepara** la carpeta: la transferencia no arranca después. Una [Pausa]{.ui} solicitada en ese momento se conserva, y se propone [Reanudar]{.ui}.
- [Reintentar]{.ui} aparece si quedan archivos con error. No reenvía un dataset que haya eliminado entretanto.
- Si cae la red: «Conexión perdida: la transferencia se reanudará sola cuando vuelva la red.».
- Un archivo que haya **modificado** (aunque haya quedado más pequeño) y vuelva a arrastrar se envía de nuevo y termina con normalidad. Un archivo rechazado por su contenido vuelve a empezar desde cero: corríjalo, vuelva a arrastrar la carpeta y se reenviará.
- La mención «ya publicado» aparece si un dataset publicado lleva el mismo nombre.

## 4.3. Los cinco estados de una importación

| Estado | Qué significa | Qué hacer |
|---|---|---|
| **Enviando — no editable** | Aún no han llegado todos los archivos indispensables para abrirlo (metadatos, manifiesto, miniatura, nivel más grueso). | Esperar. |
| **Enviando — editable** | «Se puede abrir en baja resolución: ya puede renombrarlo, ajustar los canales y definir la vista previa mientras llega el resto.» | [Editar]{.ui}, [Guardar]{.ui}. |
| **Enviado — listo para publicar** | «Transferencia completa e integridad verificada. Publíquelo para moverlo a los datasets publicados.» | [Editar]{.ui}, [Verificar]{.ui}, [Publicar]{.ui}, [Eliminar]{.ui}. |
| **Interrumpido** | «Vuelva a arrastrar la misma carpeta para reanudar donde se detuvo la transferencia.» | Volver a arrastrar la **misma carpeta**. |
| **Publicado** | Movido a los datasets publicados, **oculto** del público hasta que lo active. | Ir a Datasets. |

::: warning
Una importación **interrumpida** no se guarda indefinidamente: la tarjeta muestra «purga en {d}» y, pasados **7 días** sin reanudarla, el servidor libera el espacio. Una importación «Enviado — listo para publicar», en cambio, **nunca** se purga automáticamente.
:::

::: why
**¿Por qué «editable» tan pronto?** Los archivos salen por **niveles de prioridad**: primero `metadata.json`, el manifiesto y la miniatura; luego el nivel más grueso de cada canal, los niveles intermedios, el nativo y, por último, `planes/`, `mips/` y `download/`. Tras los dos primeros niveles, un dataset se puede abrir y editar **minutos** después del comienzo de una transferencia que puede durar horas. El `metadata.json` que usted edita queda entonces **bloqueado**: el resto de la transferencia no lo sobrescribe. Una miniatura que usted haya capturado ([📸 Redefinir la vista previa]{.ui}) queda bloqueada de la misma manera: volver a arrastrar la carpeta no la sustituye por la del pipeline.
:::

## 4.4. Cuando la transferencia ha terminado

![Un dataset «Enviado — listo para publicar».](img-es/import-staged.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | La tarjeta del dataset: 100 %, todos los archivos. |
| 2 | El estado **Enviado — listo para publicar**. |
| 3 | [Editar]{.ui}: renombrar, ajustar canales y orientación. |
| 4 | [Verificar]{.ui}: lanza la validación de integridad. |
| 5 | [Publicar]{.ui}: mueve el dataset a los datasets publicados. |
| 6 | [Eliminar]{.ui}: borra los archivos ya enviados. |
:::

**[Verificar]{.ui}** vuelve a leer todo lo que ha llegado y comprueba que cada índice de ladrillos (bricks) apunta a paquetes realmente presentes. Aviso «Dataset válido ✓», o «Validación fallida: » seguido de códigos (por ejemplo `missing_pack:…`: falta un paquete; `truncated_pack:…`: un paquete está truncado; `incomplete_files`; `stray_files`; `index_hash_mismatch`).

**[Publicar]{.ui}**: aviso «Dataset publicado ✓ (oculto del explorador: actívelo en la pestaña Datasets)».

Un **segundo** clic en [Publicar]{.ui} (doble clic, o dos pestañas del panel) lo rechaza el servidor: el dataset recién publicado nunca se sustituye por una carpeta a medio llenar. Un rechazo se muestra como «Publicación rechazada: {reason}». Si el motivo es que ya hay un dataset publicado con ese nombre, el panel plantea la pregunta de sustitución que figura más abajo.

::: warning
**Publicar no hace público el dataset.** Llega **oculto**. Vaya a Datasets, ábralo y active [Visibilidad]{.ui}.
:::

**Sustituir un dataset ya publicado**: si el nombre ya existe, el panel pregunta «Ya hay un dataset publicado con este nombre. ¿Reemplazarlo? Su galería y los campos que rellenó (nombre, orientación, leyendas…) se conservan si la nueva importación no los aporta.». Tras la sustitución, un aviso enumera lo que se ha conservado (la galería, etc.). Atención: un `metadata.json` producido por el pipeline siempre contiene un nombre, así que se muestra **el nuevo nombre**. La orientación, la galería y el rango temporal visible (§3.6) sí se conservan de la versión anterior. Una modificación guardada en Datasets durante la sustitución no se pierde.

**[Eliminar]{.ui}**: «¿Eliminar definitivamente los archivos ya enviados de este dataset?» y luego «Importación eliminada.». Disponible en todos los estados salvo **Publicado**.

## 4.5. Los archivos ignorados

![Los archivos rechazados, con el motivo.](img-es/import-rejected.png){.shot width=88%}

Solo se aceptan los archivos que produce el pipeline. **Todo lo demás se rechaza antes de escribir un solo byte**: los `.php` y `.js`, los archivos ocultos, las rutas ascendentes (`../`) y los archivos fuera de una carpeta de dataset.

| Motivo mostrado | Qué significa |
|---|---|
| tipo de archivo no esperado por la plataforma | El pipeline no escribe este tipo de archivo. |
| fuera de una carpeta de dataset (sin metadata.json) | El archivo no está dentro de un dataset. |
| ruta rechazada, tamaño no válido | Nombre o tamaño inaceptable. |
| elemento(s) ilegible(s) al leer la carpeta | Hay que revisar los permisos locales. |

Son **advertencias**, no bloqueos: el resto de la importación continúa.

## 4.6. El dock flotante

En cuanto hay una importación que señalar, un pequeño **dock** se ancla abajo a la derecha, **en todas las pestañas**: puede trabajar en otra parte mientras se envía. Tiene tres tamaños, que el navegador recuerda.

:::: cols
::: col
![La burbuja.](img-es/import-dock-bubble.png){.shot width=70%}

| n | qué es |
|-|----------------------|
| 1 | Anillo de progreso y porcentaje. Un clic lo agranda. |
:::
::: col
![La barra (tamaño por defecto).](img-es/import-dock-bar.png){.shot width=88%}

| n | qué es |
|-|----------------------|
| 1 | Chevrón: reducir a burbuja. |
| 2–4 | Título de estado, barra, velocidad y tiempo restante. |
| 5 | [Detalles]{.ui}: abre el panel. |
:::
::::

![El panel: una línea por dataset, con sus botones.](img-es/import-dock-panel.png){.shot width=70%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | Título «Importación de datasets». |
| 2 | El progreso global. |
| 3 | Una **línea por dataset**: nombre, estado, barra, bytes, archivos. |
| 4 | [Editar]{.ui}, [Publicar]{.ui}, [Eliminar]{.ui}. |
| 5 | Abrir la pestaña Importar, reducir. |
:::

Títulos de estado del dock: «Transferencia en curso», «Transferencia en pausa», «Transferencia completada», «Terminado con {n} archivo(s) con error», «Conexión perdida, reanudación automática», «Importaciones pendientes»…

## 4.7. Salir durante una transferencia

![El mensaje que aparece cuando intenta salir.](img-es/import-exit-guard.png){.shot width=70%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | [Quedarse en la página]{.ui}: la transferencia continúa. |
| 2 | [Pausar y salir]{.ui}: la transferencia se pone en pausa y los archivos enviados se conservan. |
:::

Este mensaje aparece cuando hace clic en **cerrar sesión** o en un enlace que sale del panel. Cerrar o recargar la pestaña activa el cuadro de diálogo habitual del navegador; antes, la transferencia se pone en pausa. Para reanudar: **vuelva a arrastrar la misma carpeta**.

## 4.8. Bajo el capó

::: tech
- La transferencia corre en un **Web Worker**: la interfaz sigue fluida. Bloques brutos de **8 MiB**, **4 bloques en paralelo**.
- Si el servidor rechaza un bloque demasiado grande (alojamiento PHP con límites estrictos, o servidor «proxy» interpuesto, como nginx con su límite de 1 MiB por defecto), el tamaño de bloque se reduce para **toda la sesión del navegador**, sin bajar de **256 KiB**: «Tamaño de bloque reducido a {n}: vuelva a soltar la carpeta para reanudar.». Los bytes ya almacenados se conservan; [Reintentar]{.ui} reanuda.
- Cada bloque lleva una **huella SHA-256** verificada **antes** de escribir. Un **registro del servidor** recuerda los bloques recibidos: volver a arrastrar la misma carpeta reanuda **al bloque exacto**; un archivo ya completo no se reenvía.
- El registro es el mismo con los dos servidores (Python o PHP): una importación empezada con uno puede reanudarse con el otro.
- Formatos aceptados: los **formatos 2 a 6** (`planes/`, `mips/`, ladrillos v3 e `index.bin`, la matriz de los formatos 5 y 6 con sus índices por columna —`ll` y `q30` en el formato 6— y sus copias de corte `xy/`, `xz/`, `yz/`, `cuts/`, enviadas al final).
:::

## 4.9. Si algo sale mal

| Mensaje | Qué hacer |
|---|---|
| No se detectó ningún archivo en esta acción. | La carpeta está vacía o es ilegible: vuelva a soltarla. |
| No se encontró ningún dataset: la carpeta debe contener un metadata.json. | Suelte la carpeta producida por el pipeline. |
| Suelte la CARPETA del dataset, no su contenido… | Vuelva a arrastrar la carpeta superior. |
| Tipo de dataset no encontrado… | `metadata.json` debe declarar `"type"`: `3d`, `2d` o `live`. |
| Las importaciones requieren una conexión segura (HTTPS o localhost). | Abra el panel en `https://`: las huellas SHA-256 lo exigen. |
| Espacio en disco insuficiente en el servidor (… necesarios, … libres) | Libere espacio. El control se hace **antes** de enviar. |
| «X» supera el tamaño que el servidor acepta para un archivo. | Límite del servidor, a consultar con el proveedor de alojamiento. |
| Sesión expirada: vuelva a iniciar sesión y arrastre la carpeta de nuevo. | Vuelva a conectarse y arrastre de nuevo. El mensaje solo aparece tras unos 30 segundos de intentos de renovación (5 intentos): un corte breve no lo muestra. |
| Publicación rechazada: {reason} | El servidor rechazó la publicación (por ejemplo, un segundo clic en [Publicar]{.ui}). Actualice la lista; véase §4.4. |
| Fallo en {ruta} / {n} archivo(s) no se pudieron enviar. | [Reintentar]{.ui}, o vuelva a arrastrar la carpeta. |
| El servidor no responde… / El motor de transferencia no pudo iniciarse. | Compruebe la conexión, recargue la página y vuelva a arrastrar. |
| Todo está ya enviado: nada que transferir. | Información: el dataset ya está completo. |

# 5. Actualizaciones de datos — el formato de los conjuntos de datos

::: chapter-intro
- Un conjunto de datos publicado tiene un **formato** (1 a 6). El formato actual es el **6**.
- Esta pestaña los lleva al día **en el sitio**, como una actualización de software.
- Usted elige **quién trabaja**: este navegador o el servidor. Nada es obligatorio.
- Un dataset también puede convertirse **en segundo plano**, con la página cerrada (§5.11).
:::

::: analogy
**La mudanza de una biblioteca a estanterías nuevas.** Los libros (sus píxeles) no cambian; se añaden **índices** y **baldas mejor organizadas** para que salgan más deprisa. Si la mudanza se interrumpe, se retoma en la caja donde se había quedado.
:::

## 5.1. Por qué y para quién

Cada dataset volumétrico (`3d`, `live`) lleva un **formato de datos** (`formatVersion`; ausente = formato 1). Un dataset producido por el pipeline **0.23.0 o posterior** llega ya en **formato 6**, que es el valor por defecto del pipeline (`--format 6`). Un dataset de una versión anterior recibe los pasos que le faltan, hasta el 6. Las **fotografías 2D** nunca están afectadas.

::: note
**Las actualizaciones de datos no son necesarias para que el sitio funcione.** El visor siempre lee los formatos 1 a 6; el Studio recurre a los ladrillos (bricks) si falta `planes/`. **Aceleran** algunas operaciones del Studio y **mejoran** la calidad de visualización.
:::

## 5.2. Los cinco pasos

Se encadenan en orden: un dataset en formato 1 recibe los cinco.

| Paso | Título en pantalla | Qué crea | Qué aporta |
|---|---|---|---|
| **1 → 2** | Copia por planos del nivel nativo (cortes XY rápidos en el Studio) | `planes/`: un archivo por plano z, teselas PNG de 512² sin pérdida (≈ 1,3× el nivel nativo en espacio de disco). Los ladrillos no se tocan. | Un corte XY nativo lee **un plano** en lugar de una capa de 64 planos: decenas de veces menos bytes, resultado idéntico al píxel. |
| **2 → 3** | Proyecciones máximas de cada capa de ladrillos (figuras z-stack de toda la pila rápidas) | `mips/`: una proyección máxima por capa de 64 planos. | Una figura z-stack sobre toda la pila lee ~3 paquetes en lugar de unos 150. |
| **3 → 4** | Pirámide de ladrillos v3: reducida también en Z, borde de un vóxel, índice binario | **Reconstruye** `bricks/`: ladrillos 66³ con borde, niveles reducidos también en Z, `index.bin`. | Filtrado sin costuras, atlas más ligeros para 1 a 2 canales. |
| **4 → 5** | Matriz resolución × compresión: niveles a 256·2ᵏ con todos los cortes, cinco compresiones, cortes rápidos | **Reconstruye** `bricks/`: niveles de 4096, 2048… 256 vóxeles de lado que conservan todos los cortes; cada uno en cinco compresiones (sin pérdidas, ±2, ±4, ligera, muy ligera); copias para los cortes XY, XZ / YZ y oblicuos. | El visitante elige su casilla en una **tabla de calidad**; descargas más ligeras; cortes nativos rápidos en todas las direcciones; exportaciones siempre sin pérdidas; las medidas se toman sobre la imagen mostrada. |
| **5 → 6** | Una sola calidad de visualización: WebP Q30 en cada nivel, sin pérdidas para las exportaciones | **Añade** a `bricks/` la columna WebP Q30 de cada nivel, en su lugar, y **borra** las copias ±2, ±4, ligera y muy ligera del formato 5. Los ladrillos sin pérdidas y las copias de corte se conservan. | Una sola calidad a la vista y menos bytes; las exportaciones y las descargas siguen leyendo los datos exactos; las medidas se toman sobre la imagen mostrada. |

::: warning
**Los pasos 3 → 4 y 4 → 5 reconstruyen el árbol `bricks/`.** El **nivel nativo se conserva vóxel a vóxel**; los niveles más gruesos se recalculan. El árbol antiguo se elimina **después** del cambio de versión, salvo si la casilla [Conservar la versión anterior]{.ui} está marcada (se guarda entonces al lado, como `bricks.previous/`, para comparar con la herramienta *Chunk debug*; ocupa por segunda vez el espacio de los ladrillos, bórrelo una vez hecha la comparación). Para datos valiosos, guarde una copia de seguridad, como en cualquier operación sobre archivos. El paso 5 → 6 no deja copia de la versión anterior: sus copias ±2, ±4, ligera y muy ligera se borran y no se recuperan sin volver a generar el dataset con el pipeline. La casilla [Conservar la versión anterior]{.ui} no cubre este paso.
:::

::: note
**El formato 5 ocupa mucho más espacio en disco**: guarda el mismo volumen varias veces. En el dataset de demostración, 9 MB de ladrillos pasan a unos 80 MB. El panel se niega a empezar si el resultado no cabe (§5.9). El formato 6 ocupa menos que el 5: sustituye sus cuatro copias comprimidas por una sola (WebP Q30).
:::

## 5.3. Vista general de la pestaña

### El análisis al abrir

Al abrir la pestaña, y en cada clic en [Actualizar]{.ui}, el panel lee los conjuntos de datos **en pequeños grupos, uno tras otro**, mostrando por dónde va.

![El análisis en curso: la barra avanza y las listas se rellenan debajo.](img-es/tab-dataupdates-scan.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | La tarjeta **Análisis de los conjuntos de datos** y su contador: leídos / encontrados, porcentaje. |
| 2 | [Detener]{.ui}: termina el análisis de inmediato. |
| 3 | La **barra de progreso**. |
| 4 | «Leyendo …»: el conjunto de datos que se está leyendo («+ n más» cuando se leen en grupo). |
| 5 | El recuento provisional: «n por actualizar», «n al día», «n por revisar». |
| 6 | La lista **Datasets por actualizar**, que se rellena sobre la marcha. |
:::

- Una fila ya leída se **puede usar de inmediato**: no hace falta esperar al final para pulsar [Actualizar]{.ui}.
- [Actualizar todo]{.ui}, [Actualizar]{.ui} (la relectura) y la **prueba de velocidad** esperan al final del análisis («Disponible cuando termine el análisis.»).
- Al terminar, la tarjeta se reduce a una línea: «34 conjuntos de datos leídos en 6 s», con el recuento final.
- Si vuelve a la pestaña mientras una conversión está en curso, el análisis no se relanza.

::: warning
**Un análisis detenido no ha leído todo.** Tras [Detener]{.ui}, una sesión caducada o un alojamiento que ya no responde, la tarjeta dice «Análisis interrumpido tras 12 de 34 conjuntos de datos. Actualice para leer el resto.». [Actualizar todo]{.ui} queda entonces en gris. Un conjunto de datos ilegible se nombra: «No se pudo leer un conjunto de datos (…). Actualice para volver a intentarlo.».
:::

### Las tres listas

| Lista | Qué contiene |
|---|---|
| **Datasets por actualizar** | Los que tienen al menos un paso por hacer, o una reparación. |
| **Por revisar (n)** | Los que tienen un **problema** y nada que convertir, con el motivo en claro. |
| **Al día (n)** | Los que están en el último formato (panel plegable, abierto durante el análisis). |

Los motivos posibles en **Por revisar**:

| Mensaje | Qué hacer |
|---|---|
| el conjunto de datos no tiene manifiesto de bloques | Vuelva a importarlo (capítulo 4). |
| el manifiesto de bloques del conjunto de datos no es válido · los archivos de bloques del conjunto de datos son incoherentes | Ejecute **Integridad de datos** (§7.3) para ver el detalle; vuelva a importar, o restaure una copia de seguridad. |
| la carpeta de este conjunto de datos conduce fuera de la carpeta de datos | La carpeta es un enlace: coloque la carpeta real en su lugar. |
| no se pudo leer este conjunto de datos | [Actualizar]{.ui}; si persiste, consulte el registro del servidor. |

### Durante una conversión

![La pestaña durante una conversión: un dataset en este navegador, el otro en el servidor.](img-es/dupd-running.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | [Pausa]{.ui} (o [Reanudar]{.ui}); al lado [Actualizar]{.ui} y [Actualizar todo]{.ui}. |
| 2 | La **banda de las dos colas**: una pastilla por ejecutor, con su estado. |
| 3 | La **tarjeta de un dataset**: nombre, tipo, «formato 4 → 6», unidades y tamaño estimados, **pasos** numerados. |
| 4 | El **selector de ejecutor**: [Este navegador]{.ui} o [El servidor]{.ui}. |
| 5 | La zona de **progreso**: «paso i de n», barra, porcentaje, unidades hechas, **tiempo restante**, unidades por minuto. |
| 6 | La cruz: **cancelar**: «¿Descartar el progreso de esta actualización? El conjunto de datos queda como estaba.» |
:::

De arriba abajo: el encabezado y sus botones, la línea del análisis, la tarjeta **Datasets por actualizar** (con el recuadro del segundo plano, §5.11, y las listas), la tarjeta **Prueba de velocidad** y dos paneles: **Formatos de datos** e **Historial**.

[Actualizar todo]{.ui} procesa todos los datasets listos, uno por ejecutor a la vez. Deja de lado los que están **En otra pestaña** (§5.7) y los confiados al **segundo plano** (§5.11).

Todo al día: «Todos los datasets están en el formato más reciente.». Ningún volumen publicado: «Ningún conjunto de datos volumétrico publicado.».

## 5.4. ¿Este navegador o el servidor?

Dos «ejecutores» pueden hacer el trabajo:

| Ejecutor | Quién calcula | Qué hace falta |
|---|---|---|
| **Este navegador** | Su navegador descarga los ladrillos, los recompone (Web Workers) y devuelve el resultado **unidad por unidad**. | Un navegador que sepa comprimir, releer los PNG de forma idéntica y codificar WebP sin pérdida. |
| **El servidor** | El servidor convierte por sí mismo, con pequeñas peticiones limitadas en el tiempo. Adaptado a los alojamientos compartidos. | Leer y escribir WebP (GD de PHP, o Pillow de Python): sin pérdida desde el paso 3 → 4, con pérdida para 4 → 5 y 5 → 6. También zlib, NumPy en el lado de Python, al menos 128 MiB por petición y 10 s de ejecución. |

- La elección se hace **por dataset**, **antes** de empezar; queda **bloqueada durante la ejecución** y se puede modificar entre dos ejecuciones.
- Un ejecutor incapaz aparece **en gris**, con una información emergente que dice por qué (por ejemplo «el servidor no puede decodificar imágenes WebP sin pérdida»).
- Cada ejecutor tiene **su propia cola**: un dataset en el navegador y otro en el servidor se convierten **al mismo tiempo**.
- Un paso que el ejecutor elegido no sabe hacer se confía al otro. Si ninguno puede: «sin ejecutor» en rojo.
- La pastilla **★** marca el ejecutor **más rápido en la prueba de velocidad**.
- **Todo en:** [Este navegador]{.ui} / [El servidor]{.ui}, al principio de la tarjeta, ajusta todos los datasets a la vez.
- En **este navegador**, la actualización usa **hasta cuatro trabajadores** (Web Workers) en paralelo: dos si el equipo tiene menos de 8 GB de memoria, y nunca más de la mitad de sus núcleos de procesador.
- Ambos escriben en **el mismo registro** del servidor: se puede cambiar de ejecutor y reanudar.

::: tip
En un alojamiento compartido donde la opción [El servidor]{.ui} aparece en gris, **[Este navegador]{.ui} funciona siempre**: es él quien trabaja y el servidor solo almacena.
:::

::: note
**Los pasos 4 → 5 y 5 → 6 en un alojamiento PHP.** Desde la versión **1.101.0**, un servidor PHP hace **todos** los pasos por sí mismo. [Este navegador]{.ui} sigue, sin embargo, propuesto de oficio para esos dos pasos, aunque la prueba de velocidad dé ganador al servidor: la prueba convierte un bloque sencillo y no ve esa diferencia.
:::

| En PHP, pasos 4 → 5 y 5 → 6 | Este navegador | El servidor |
|---|---|---|
| **Velocidad** | La más rápida: varios trabajadores a la vez | Una unidad a la vez; unas **3 a 4 veces más lento** que un servidor Python |
| **Página cerrada** | La conversión se pone en pausa | Puede continuar en **segundo plano** (§5.11) |
| **Cuándo elegirlo** | Usted está delante de la pantalla | Gran volumen que convertir por la noche, ordenador modesto |

::: tech
Una unidad del paso 4 → 5 puede requerir cerca de un minuto de PHP, más de lo que un alojamiento compartido deja a una petición. El servidor la hace entonces **por trozos** que se guardan uno a uno: una petición cortada solo pierde el trozo en curso. Los dos ejecutores pueden turnarse sobre el mismo dataset. En el dataset de demostración E8 (un antiguo formato 1), el paso 4 → 5 tardó **339 unidades y 4 minutos** en el navegador.
:::

## 5.5. La prueba de velocidad

Un solo botón: [Lanzar la prueba (5 s)]{.ui} (y luego [Repetir]{.ui}). Durante 5 segundos (dos barras en carrera, una por ejecutor), el navegador **y** el servidor convierten **a la vez** el mismo bloque sintético (un ladrillo 64³ incluido con la plataforma). **No se lee ni se modifica ningún dataset.**

![El resultado: el más rápido pasa a ser la elección por defecto.](img-es/dupd-speedtest-result.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | [Repetir]{.ui} la prueba. |
| 2 | La puntuación de **Este navegador**. |
| 3 | La insignia **El más rápido**. |
| 4 | El **veredicto**: «El servidor es 1,2× más rápido: se propone por defecto para cada dataset.» |
:::

Si ambos son igual de rápidos: «Ambos ejecutores son igual de rápidos: elija cualquiera.». Un lado inutilizable muestra **su motivo** en lugar de una puntuación. El resultado se conserva en este navegador («Probado el …»). La prueba no está disponible durante una actualización ni durante el análisis de los conjuntos de datos.

## 5.6. Lanzar una actualización, paso a paso

::: steps
1. (Opcional) Lance la **prueba de velocidad**.
2. Para cada dataset, elija el **ejecutor** (la ★ se propone de oficio).
3. Haga clic en [Actualizar]{.ui}, o en [Actualizar todo ({n})]{.ui}.
4. **Mantenga la pestaña abierta** hasta el final: «Mantenga esta pestaña abierta: cerrarla o salir de ella pausa las actualizaciones.» Para poder cerrarla, pase por el segundo plano (§5.11).
5. Un aviso «{nombre} actualizado al formato {v}» confirma cada dataset terminado.
:::

El botón principal se llama [Reparar]{.ui} si el dataset se declara al día pero su estructura falta o no es válida (pastilla «reparación»), [Reanudar]{.ui} si un trabajo está en pausa y [Reintentar]{.ui} tras un fallo.

## 5.7. Durante la conversión

![La pestaña Actualizaciones de datos en reposo: el análisis terminado y, por dataset, su formato, su número de unidades y su tamaño.](img-es/tab-dataupdates.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | Botón [Actualizar todo ({n})]{.ui}. |
| 2 | La línea del **análisis terminado** y su recuento. |
| 3 | Casilla [Conservar la versión anterior]{.ui}. |
| 4 | Fila de dataset: formato 5 → 6, número de unidades, tamaño. |
| 5 | Ejecutor: [Este navegador]{.ui} / [El servidor]{.ui}. |
| 6 | [En segundo plano]{.ui} (§5.11) y [Actualizar]{.ui}. |
:::

Estados mostrados: **Esperando su turno** («siguiente en el servidor»), **En curso**, **Pausando…**, **En pausa** (con la causa: pestaña abandonada, página cerrada, sesión caducada, servidor inalcanzable), **Ensamblando** («Ensamblando planos x/y», «ensamblando y publicando…»), **Error** (con la causa) y **En otra pestaña** (otra pestaña de este navegador actualiza el dataset).

- **[Pausa]{.ui}** pone en pausa todas las colas; **[Reanudar]{.ui}** retoma donde se habían detenido.
- **Abandonar la pestaña**: «Hay una actualización en curso. Salir de esta pestaña la pausa (podrá reanudarla después). ¿Salir?». **No se pierde nada**: el registro del servidor permite reanudar tras una recarga, un corte o un cambio de ejecutor.
- **La barra empieza en 0 %** y solo cuenta el trabajo real: las unidades sin datos (el fondo alrededor de la muestra, las regiones sin señal) no tienen nada que calcular. Se dan por hechas desde el principio y aparecen aparte («n sin datos, ya terminadas»).
- **Reinicio automático**: si la actualización falla por una causa pasajera (un trabajador caído, un enlace perdido, una unidad que no avanza), se reanuda sola a los 10 s, 30 s, 1 min, 2 min y 5 min. Cada reinicio se anota en el historial («{nombre}: {error} — se reanuda solo en {s} s (intento {n})»). Tras **cinco fallos seguidos sin una sola unidad nueva**, la tarea queda en **Error**: entonces, [Reintentar]{.ui}. No se reintenta si el servidor agota su tiempo con una unidad, si no hay ningún ejecutor o si la sesión ha caducado.
- **Una pestaña por dataset**: un dataset solo lo actualiza **una pestaña** de este navegador. Las demás lo muestran como **En otra pestaña** y siguen la actualización allí. Cuando varias pestañas del navegador actualizan datasets, el aviso «N pestañas de este navegador actualizan datasets: comparten una sola cuota de peticiones.» indica que comparten la cuota de peticiones.
- **Tamaño**: la fila conserva el tamaño del dataset mientras dura la actualización («quedan N MB»).

::: warning
**No lance la misma actualización en varias pestañas**, y no la relance en bucle. En la versión 1.59.1, una avalancha de peticiones llevó a un proveedor de alojamiento a **bloquear la dirección** de un operador. Desde la 1.59.2, **todas** las peticiones de la pestaña pasan por un **regulador** (6 en vuelo como máximo; desde la 1.59.3, de 4 a 6 por segundo, porque cada unidad lee todos sus datos de entrada en una sola petición; reduce el ritmo y hace una pausa cuando el host responde con lentitud o devuelve 429 / 503). Puede ver: «El servidor responde con lentitud: las solicitudes se ralentizan para que no bloquee esta dirección.» o «Conexión perdida: esperando la red, no se pierde nada.». **Deje que actúe.**
:::

## 5.8. Los paneles de abajo

![Los paneles «Formatos de datos» e «Historial» desplegados.](img-es/dupd-folds.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | **Formatos de datos**: el formato más reciente y la lista de las cinco actualizaciones («1 → 2»… «5 → 6»). |
| 2 | **Historial**: las últimas operaciones (1000 como máximo), guardadas en este navegador. |
| 3 | [Borrar]{.ui}: vacía el historial. |
:::

Una línea del historial indica «formato {v} · {n} unidades · {duración} · {ejecutor}», o el **motivo del fallo**. Las conversiones hechas en segundo plano no figuran ahí: se enumeran en su propio recuadro (§5.11). Los paneles conservan su estado abierto o cerrado mientras la pestaña se actualiza.

## 5.9. Salvaguardas y errores

- **Disco**: el panel se niega a empezar si el resultado no cabe («espacio en disco insuficiente en el servidor (necesario / libre)»).
- **Datos de origen**: nunca se modifican antes del cambio final; el paso final es **reanudable** y se hace bajo el mismo bloqueo que el editor de datasets.
- **Dataset reprocesado entretanto**: «el conjunto de datos se reprocesó desde que empezó la actualización» → [Reintentar]{.ui} parte de cero. Un dataset eliminado **nunca se vuelve a crear**.
- **Servidor demasiado lento para una unidad** (alojamiento compartido): el paso pasa solo **al navegador** tras dos peticiones fallidas. Solo cuentan las peticiones que el alojamiento cortó (límite de tiempo o de memoria); un error ordinario, que el servidor sí procesó, no cuenta.
- **Límite de tamaño por petición**: una unidad más grande de lo que admite una petición de ese alojamiento (`post_max_size` en PHP) se envía en trozos; el panel lee ese límite del propio servidor. Esto vale también para los pasos 1 → 2 y 3 → 4 hechos en el navegador: un dataset en formato 1 o 3 se convierte incluso con un `post_max_size` pequeño.
- **Bloqueo**: cada actualización trabaja bajo un archivo de bloqueo en `uploads/migrations/`. Si el servidor no puede crearlo (permisos de escritura, o una **carpeta** colocada en lugar del archivo), el paso se rechaza en vez de ejecutarse sin bloqueo.
- **Interrumpida tras el cambio final**: una vez colocado el nuevo formato, [Reintentar]{.ui} termina el trabajo, y la cruz (cancelar) se rechaza («No se pudo descartar la tarea.») para no borrar nunca el árbol convertido. Pulse [Reintentar]{.ui}.
- **Alojamiento que desactiva funciones de PHP** (`link`, `chmod`, `set_time_limit`…): la conversión llega hasta el final desde la **1.101.3**. Cuando falta `link`, los archivos sin pérdida se **copian** en lugar de enlazarse: prevea un poco más de espacio durante el paso 4 → 5.
- **Cambio interrumpido**: si el servidor se cortó durante el intercambio final de carpetas, el dataset **sigue en la lista** con [Reanudar]{.ui}; un clic termina el intercambio.
- **Formato protegido**: guardar un dataset en la pestaña Datasets ya no cambia nunca su formato. Un dataset que volvió por error a su antiguo número (antes de la 1.100.1) vuelve a aparecer aquí; su actualización lleva **unos segundos**, sin reconvertir nada.

| Mensaje | Qué hacer |
|---|---|
| Sesión caducada: vuelva a iniciar sesión y reanude. | Vuelva a conectarse y pulse [Reanudar]{.ui}. |
| La actualización de {nombre} falló: … | Lea la causa; [Reintentar]{.ui}, o cambie de ejecutor. |
| Ningún ejecutor puede realizar todos los pasos de: … | Pruebe [Este navegador]{.ui}, o reprocese con el pipeline. |
| Actualización de {nombre} detenida: el servidor no puede convertir una unidad dentro de su límite de tiempo | Vuelva a lanzarla en este navegador. |
| … El servidor no puede bloquear el archivo de registro de esta actualización. Compruebe los permisos de la carpeta uploads/migrations. | Retire una posible carpeta `uploads/migrations/<…>.lock`, o ejecute **Seguridad › [Reparar permisos]{.ui}** (§16.3), y luego [Reintentar]{.ui}. |
| … una unidad convertida es mayor de lo que permite la memoria del servidor; aumente memory_limit en la configuración de PHP | Pida al alojamiento que aumente `memory_limit`, o convierta en este navegador. |
| … una unidad convertida supera lo que el servidor acepta en una petición ({limit}); aumente post_max_size en la configuración de PHP | Pida al alojamiento que aumente `post_max_size`. |
| No se pudo descartar la tarea. | Lo más probable es que la actualización ya haya pasado su cambio final: pulse [Reintentar]{.ui} para terminarla. Si no, compruebe la conexión y vuelva a intentarlo. |
| No se pudo leer el estado de las actualizaciones. | [Actualizar]{.ui}. |

## 5.10. Convertir en un ordenador y luego importar

Para un dataset muy grande, o un alojamiento demasiado lento, la conversión puede hacerse **en un ordenador** con Python (el puesto de procesamiento, por ejemplo):

::: steps
1. Copie la carpeta del dataset (por ejemplo `DATA_WEB/3d/<carpeta>`) en el ordenador, dentro de una copia de la plataforma.
2. Ejecute `python tools/convert_dataset.py DATA_WEB/3d/<carpeta>`. `--list` solo muestra los pasos pendientes; `--keep-previous` conserva el árbol antiguo.
3. Una conversión interrumpida **se reanuda** donde se paró si vuelve a ejecutar la orden.
4. Arrastre la carpeta convertida a la pestaña **Importar** (capítulo 4): acepta un dataset en formato 5 o 6 y lo verifica entero antes de dejarle publicarlo.
:::

## 5.11. Convertir en segundo plano, con la página cerrada

::: tldr
- [En segundo plano]{.ui}, en la fila de un dataset, confía toda su conversión **al servidor**.
- En un **servidor Python** no hay nada que ajustar. En un **alojamiento PHP** hace falta una **tarea programada**.
- La pestaña le dice si la página **se puede cerrar**, o todavía no.
:::

::: analogy
**Un vigilante nocturno.** Normalmente, su página abierta le dice al servidor «sigue». En segundo plano, un vigilante pasa cada pocos minutos, avanza el trabajo, anota la hora de su paso y se va. Sin vigilante, el trabajo espera.
:::

![El recuadro del segundo plano en un alojamiento PHP, con un dataset en curso.](img-es/tab-dataupdates-background.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | El **estado**: «La conversión en segundo plano está activa» o «Aún no hay conversión en segundo plano». |
| 2 | El **último paso**: «Una tarea programada pasó hace …». |
| 3 | El panel **Convertir sin dejar esta página abierta**: la puesta en marcha. |
| 4 | La **línea de comandos** para el cron del alojamiento, con [Copiar]{.ui}. |
| 5 | [Crear la dirección]{.ui}: la dirección secreta para un servicio de cron en línea. |
| 6 | Un dataset «Convirtiendo en segundo plano», su progreso y [Quitar del segundo plano]{.ui}. |
:::

### Poner en marcha la tarea (alojamiento PHP)

Basta uno de los dos métodos:

| Método | Frecuencia | Qué hacer |
|---|---|---|
| **El cron del alojamiento** (en su panel de control) | Cada **10 minutos** | Copie el comando mostrado, del tipo `php "/…/api/migrations-cron.php"`. |
| **Un servicio de cron en línea** (cron-job.org, por ejemplo) | Cada **5 minutos** | Pulse [Crear la dirección]{.ui}, cópiela y désela al servicio. |

::: tip
**Prefiera el cron del alojamiento si existe**: cada paso trabaja hasta **9 minutos**. Una llamada a la dirección secreta trabaja **25 segundos** como máximo.
:::

::: warning
**La dirección solo se muestra una vez**: cópiela enseguida. Quien la tenga solo puede hacer avanzar las conversiones en espera, nada más. [Crear una nueva dirección]{.ui} sustituye a la anterior; [Olvidar la dirección]{.ui} la elimina.
:::

### Saber si la página se puede cerrar

PHP no sabe decir si un alojamiento ofrece tareas programadas. Cada paso deja entonces un **rastro con fecha y hora**, y el recuadro lo lee:

| Qué dice el recuadro | ¿Puede cerrar la página? |
|---|---|
| «Este servidor convierte él mismo los datasets enviados a segundo plano, esté esta página abierta o no.» (servidor Python) | **Sí.** |
| «Una tarea programada pasó hace …: los datasets enviados a segundo plano siguen cuando esta página se cierra.» (un paso en los **últimos 20 minutos**) | **Sí.** |
| «Ninguna tarea programada ha pasado aún en este alojamiento. …» | **Todavía no.** Ponga en marcha la tarea. |
| «La última tarea programada pasó hace …» | **No**: la tarea se detuvo. Compruébela en el alojamiento o en el servicio de cron. |

Mientras no pase ninguna tarea, un dataset enviado a segundo plano **espera**: «n dataset(s) esperan el próximo paso de la tarea programada.».

### Enviar un dataset, recuperarlo

::: steps
1. Marque antes [Conservar la versión anterior]{.ui} si la quiere: la elección se toma al enviar.
2. Pulse [En segundo plano]{.ui} en la fila del dataset: «{nombre} se convertirá en segundo plano.».
3. Su estado pasa de «Esperando al segundo plano» a «Convirtiendo en segundo plano». La pestaña, si está abierta, se actualiza cada 30 segundos.
4. Al terminar, el recuadro indica «convertido en segundo plano (formato 6)». La mención desaparece a los **7 días**, o con la cruz.
:::

- Los datasets pasan **uno tras otro**, con todos sus pasos seguidos.
- El botón solo aparece si el servidor sabe hacer **todos** los pasos del dataset y si no está ya en curso en la página.
- [Quitar del segundo plano]{.ui} le devuelve el control. **No se pierde nada**: [Reanudar]{.ui} continúa en el mismo punto, en la página.

### Cuando un paso se detiene

- Un error detiene **solo el dataset afectado**; los demás continúan.
- Si el alojamiento corta el trabajo (memoria, tiempo), el dataset se **reintenta una vez** en el paso siguiente. Al segundo corte seguido, se **aparta** con su motivo («Conversión en segundo plano detenida»).
- [Reintentar en segundo plano]{.ui} lo devuelve a la cola y conserva las unidades ya hechas.

| Motivo mostrado | Qué hacer |
|---|---|
| el servidor se quedó sin memoria (en PHP: su memory_limit) | Pida al alojamiento que aumente `memory_limit`, o convierta en [Este navegador]{.ui}. |
| el servidor detuvo la petición en su límite de tiempo (en PHP: max_execution_time) | Inténtelo de nuevo; si no, aumente ese límite, o use [Este navegador]{.ui}. |
| el alojamiento terminó el proceso del servidor sin aviso (un límite del hosting: memoria, tiempo) | Un límite del alojamiento: use [Este navegador]{.ui}. |
| un error inesperado en el servidor | Abra **Detalles técnicos** (más abajo). |

::: tip
**Detalles técnicos**, un panel plegado bajo el mensaje, muestra lo que respondió el servidor. [Copiar]{.ui} pone ese texto en el portapapeles: envíelo a quien mantiene la plataforma. No hacen falta ni SFTP ni el registro de PHP.
:::

# 6. Tipos de datos — el nombre público de cada categoría

::: chapter-intro
- La plataforma clasifica cada dataset en una de **tres categorías**: 3D, 2D, Live.
- Usted decide la **palabra** que ve el público para cada una.
- Solo cambia **nombres mostrados**: nunca una carpeta, una dirección o un archivo.
:::

![La pestaña Tipos de datos.](img-es/tab-dataset-types.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | [Nombres por defecto]{.ui}: vacía los campos (después hay que [Guardar]{.ui}). |
| 2 | [Guardar]{.ui} (<kbd>Ctrl</kbd> + <kbd>S</kbd>), activo solo si hay una modificación. |
| 3 | El **identificador técnico** del tipo (`3d`, `2d`, `live`): no modificable. |
| 4 | El número de **conjuntos de datos** publicados de este tipo. |
| 5 | **Nombre corto (multilingüe)**: una línea por idioma (EN, FR, ES, NL). |
| 6 | **Título largo (página de inicio)**: panel plegable. |
:::

| Categoría | Qué contiene | Nombre por defecto (español) |
|---|---|---|
| **3D** (`3d`) | Un volumen fijo: pila de imágenes 3D multicanal | 3D · «Imagen 3D» |
| **2D** (`2d`) | Una fotografía calibrada de estereomicroscopio | 2D · «Imagen 2D» |
| **Live** (`live`) | Una serie temporal 4D, con el seguimiento de sus células si lo hay | Live · «Imagen en vivo» |

- **Nombre corto** — insignias, filtros, listas. **Título largo** — tarjetas grandes de la página de inicio.
- **Deje un campo vacío para conservar el nombre por defecto**: la plataforma recurre entonces a su propia traducción, en el idioma del visitante.
- [Nombres por defecto]{.ui} pregunta «¿Restaurar los nombres traducidos por defecto para todos los tipos?». **Vacía** los campos, no escribe ningún texto fijo.
- Resultado: aviso «Nombres de los tipos guardados.» (o «No se pudo guardar.»). Si el servidor rechaza el guardado, el aviso añade el código HTTP y el motivo que devuelve (por ejemplo «HTTP 403 · Invalid or missing CSRF token», es decir, sesión caducada: recargue la página, vuelva a entrar y guarde de nuevo).

::: note
**Lo que esta pestaña no cambia.** Ni las carpetas del servidor (`DATA_WEB/3d/`, `DATA_WEB/2d/`, `DATA_WEB/live/`), ni las direcciones de las páginas, ni los enlaces que sus visitantes ya hayan guardado, ni nada dentro de los datasets. **No crea** ninguna categoría: los tres tipos son los que el software sabe mostrar. El seguimiento celular **no** es un tipo: es una capa de un dataset Live.
:::

Las variables de página `{type3d}`, `{type2d}` y `{typeLive}` (capítulo 10) toman estos nombres. La pestaña solo escribe el bloque `datasetTypes` de la configuración: no sobrescribe lo que haya hecho en Identidad. Le avisa si sale con cambios sin guardar.


# 7. Estadísticas, almacenamiento e integridad

Tres pestañas del grupo **Datos** para **saber lo que ocurre**: quién consulta el sitio, cuánto espacio ocupa cada cosa y si cada dataset está completo. Estas tres pestañas **no modifican ningún dataset**.

## 7.1. Estadísticas — quién consulta qué

![La pestaña Estadísticas.](img-es/tab-stats.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | [Actualizar]{.ui}: recarga las cifras. |
| 2 | Tres **contadores** acumulados desde la instalación. |
| 3 | La pequeña curva de los **últimos 30 días**. |
| 4 | El detalle **por conjunto de datos**; haga clic en un encabezado (Dataset, Vistas, Descar.) para ordenar. |
:::

- **Visitas** — una por pestaña del navegador, en la primera página pública a la que llega el visitante, sea cual sea (inicio, explorador, visor, página 2D…); ni el panel de administración ni una página integrada en otra (panel de Comparar, vista previa de la administración, editor de páginas) cuentan. Un visitante que llega directamente a un dataset cuenta, pues, una visita y una vista.
- **Vistas de dataset** — veces que se ha abierto un conjunto de datos (volumen o fotografía 2D), una vez por pestaña: el indicador más elocuente.
- **Descargas** — descargas completas de un archivo de la carpeta `download/` de un dataset (el Download Center), contadas de la misma manera en un alojamiento Python o PHP; una reanudación parcial no se vuelve a contar. Bajo cada cifra, una línea de la pestaña recuerda su definición.

La tabla «Por dataset» da vistas, descargas y última consulta. Sin datos: «Aún no hay datos de uso.». Cambiar el nombre de un tipo no altera estas cifras. Un dataset oculto que ha recibido vistas figura en ella con su nombre mostrado, tanto en un alojamiento PHP como en Python.

- **Primera carga imposible**: la pestaña muestra «No se pudieron cargar las estadísticas.» y un botón [Reintentar]{.ui}.
- **Actualización imposible** mientras hay cifras en pantalla: se quedan donde están, y un mensaje de error repite la misma frase.

::: note
**No se recoge ningún dato personal.** Son simples contadores: ni cookie de seguimiento, ni dirección IP registrada, ni servicio externo. Nada sale del servidor. Además, el servidor limita el ritmo de las señales de estadísticas.
:::

## 7.2. Almacenamiento — ¿qué ocupa el disco? {.page}

::: chapter-intro
- Muestra la **capacidad del volumen** que aloja el sitio y cuánto queda libre.
- Separa lo **publicado**, lo **importado** y la **papelera**, el **programa** y el resto del volumen.
- Es de **solo lectura**. El recuento se guarda **10 minutos**; [Recalcular]{.ui} lo rehace.
:::

Sus textos siguen el idioma del panel, como los de las demás pestañas.

![La pestaña Almacenamiento: la barra del volumen, las tarjetas y la tabla por dataset.](img-es/tab-storage.png){.shot width=72%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | Botón [Recalcular]{.ui} |
| 2 | Barra de capacidad del volumen |
| 3 | Tarjeta **Capacidad total** |
| 4 | Tarjeta **Datos publicados** |
| 5 | Tabla **Por dataset** (encabezado y primeras filas) |
:::

### La barra del volumen

La barra reparte la capacidad del volumen en cinco partes:

| Segmento | Qué incluye |
|---|---|
| **Datos publicados** | Los datasets publicados (carpetas `3d`, `2d` y `live`) |
| **Importaciones y papelera** | Las importaciones en curso, la papelera (60 días), los diarios de importación y los datos de las actualizaciones de datos |
| **Plataforma y código** | Los archivos del programa: scripts, estilos, traducciones, configuración, documentación, pipeline e historial de Git |
| **Otros en el volumen** | Lo que ocupa el mismo disco y no pertenece a la plataforma (otros servicios del alojamiento) |
| **Disponible** | El espacio libre real del volumen |

Bajo la barra, las tarjetas detallan **Volumen de la plataforma** (capacidad total, ocupado, disponible), **Datos publicados**, **Importaciones y papelera** y **Plataforma y código**, con sus carpetas y su peso; después viene **Por dataset**.

::: note
**«Disponible»** es el espacio libre **del volumen**. Si el alojamiento aplica una cuota más estricta que el volumen, la cuota no aparece aquí.
:::

### La tabla «Por dataset»

Cada dataset publicado aparece con su **tipo**, su **tamaño**, su número de **archivos**, una barra **Parte** relativa al dataset **más grande** (no al total del disco) y el **detalle por carpeta**: sus **cuatro carpetas más grandes** (por ejemplo `bricks`, `planes`, `mips`, `download`). La lista va de mayor a menor tamaño.

::: tip
Un dataset que ocupa mucho suele deber su peso a `download/` (los originales que se ofrecen en descarga) o a una versión anterior de sus ladrillos conservada (`bricks.previous/`, §5.2). Compruébelo aquí antes de borrar nada.
:::

### Recalcular y plazos

- El recuento del sitio se hace una vez y se **guarda 10 minutos**; la cabecera de la barra indica cuándo se midió.
- [Recalcular]{.ui} fuerza un nuevo recuento. En un alojamiento grande puede tardar unos segundos («Midiendo el almacenamiento…»).
- Si la medición falla, la pestaña muestra «No se pudo medir el almacenamiento.» y un botón [Reintentar]{.ui}.
- El espacio **libre** se lee en cada apertura: siempre es el actual.
- Un archivo enlazado en dos sitios (enlace duro) se cuenta **una sola vez**, como en el disco.

## 7.3. Integridad de datos — ¿falta algo?

::: chapter-intro
- Comprueba **cada dataset**, publicado o en importación, **sin modificar nada**.
- Señala **lo que falta**, **lo que sobra** y si el dataset está en el **último formato**.
- Cada hallazgo indica **cómo corregirlo**.
- La tarjeta dice **cuándo** se hizo la comprobación: «Comprobado a las 14:32».
:::

Esta pestaña responde a una pregunta: ¿está este dataset completo y utilizable? Se lanza a petición suya y no toca ningún archivo.

![La pestaña Integridad de datos: el resumen y la tabla de datasets.](img-es/tab-integrity.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | Botón [Repetir]{.ui} |
| 2 | Casilla «Solo datasets con hallazgos» |
| 3 | Pastilla de estado «1 hallazgo(s)» (aviso) |
| 4 | Botón [Volver a comprobar]{.ui} (un dataset) |
| 5 | La hora de la comprobación: «Comprobado a las …» |
:::

### Qué se comprueba

| Comprobación | Ejemplos de lo que señala |
|---|---|
| Lo que **falta** | `metadata.json`, la miniatura, el manifiesto de bloques y su índice, **cada paquete** que nombra el manifiesto, las imágenes de galería o los archivos de seguimiento que los metadatos declaran |
| Lo que **sobra** | Archivos que ninguna importación aceptaría, restos de un intercambio interrumpido (`*.pre-swap`), carpetas de trabajo de una actualización de datos que se detuvo, imágenes de galería que los metadatos no listan, un árbol de bloques anterior conservado |
| El **formato** | Una conversión pendiente, una reparación pendiente, un árbol de bloques dañado, un dataset que las actualizaciones de datos no pueden leer |

::: note
Un dataset **en importación** se juzga con la misma validación que usa [Publicar]{.ui}, y se indica como «Importación en curso — comprobado hasta lo recibido.».
:::

### Leer el resultado

| Elemento | Qué es |
|---|---|
| Tarjetas de resumen | **Correctos**, **Avisos** y **Errores** (número de datasets), y **Último formato** (la versión actual, v6) |
| [Ejecutar la comprobación]{.ui} / [Repetir]{.ui} | Revisa todos los datasets |
| [Solo datasets con hallazgos]{.ui} | Filtra la tabla |
| Columna **Estado** | **OK**, o el número de hallazgos |
| Columna **Formato** | La versión del formato y su esquema |
| [Detalles]{.ui} | Cada hallazgo, con los archivos concernidos |
| [Volver a comprobar]{.ui} | Aparece en un dataset con avisos o errores |

Los resultados llegan **dataset por dataset**: la tabla se completa a medida que avanza la comprobación.

### Cómo corregir cada hallazgo

| Hallazgo | Qué hacer |
|---|---|
| Falta un paquete nombrado por el manifiesto, o un paquete es más corto de lo que indica | Reimporte el dataset: solo se reenvían los archivos que faltan |
| No está en el último formato (conversión pendiente) | Abra [Actualizaciones de datos]{.ui} y ejecute la conversión (capítulo 5) |
| Falta una estructura de datos o no es válida (reparación pendiente) | La reparación aparece en [Actualizaciones de datos]{.ui} y se ejecuta como una conversión |
| Faltan imágenes de galería listadas en los metadatos | Datasets › editar › Galería: quite las entradas que faltan o vuelva a subir las imágenes |
| Archivos de galería no listados en los metadatos | Guarde el dataset para reconciliar la lista, o borre los archivos sobrantes |
| Se conserva un árbol de bloques anterior | Puede eliminarse cuando el dataset esté correcto: Actualizaciones de datos › eliminar la versión anterior |
| Restos de un intercambio interrumpido (`*.pre-swap`) | Repita la conversión desde Actualizaciones de datos; borre los restos solo cuando el dataset abra bien |
| Archivos que ninguna importación aceptaría | Bórrelos por SFTP, si no los añadió a propósito |
| Importación en curso, o archivos aún no recibidos por completo | Abra [Importar]{.ui} y reanude la importación |
| Ya existe un dataset publicado con el mismo nombre | Publicar reemplazaría el publicado. Descarte la importación si es un duplicado |

::: tip
Los textos de cada hallazgo y de cada acción están en los **cuatro idiomas** del panel.
:::

### Los hallazgos ligados a las actualizaciones de datos

| Hallazgo mostrado | Qué hacer |
|---|---|
| «Una actualización de datos se detuvo antes de terminar.» (con el nombre de las carpetas) | Abra **Actualizaciones de datos**. Si el dataset figura allí, reanude su actualización. Si está al día y se abre bien, esas carpetas son restos: se pueden borrar. Es un **error** si falta la carpeta en servicio (el dataset no se abre), si no, un aviso. |
| «Una actualización de datos está trabajando en este dataset.» (información) | Nada: espere al final. |
| «Las actualizaciones de datos no pueden leer este dataset: falta bricks/manifest.json.» (error) | Reanude una actualización interrumpida si la hay; si no, vuelva a importar el dataset. |
| «La carpeta del dataset es un enlace a un lugar fuera de la carpeta de su tipo…» (error) | Coloque la carpeta en sí en su carpeta de tipo, en lugar de un enlace. |

::: note
**Cuando vuelve a esta pestaña**, las filas que una actualización ha podido cambiar (formato antiguo, actualización en curso o interrumpida) se **releen solas**: su formato mostrado es el bueno. Las demás filas conservan el resultado de la última comprobación; [Repetir]{.ui} lo relee todo.
:::

### Volver a comprobar

- [Volver a comprobar]{.ui} revisa **solo ese dataset**, en su sitio, sin rehacer toda la tabla.
- La comprobación **no mueve, no borra y no repara** ningún archivo: solo informa.

### Si la comprobación falla

- Un error de red o de servidor se muestra como un hallazgo: el mensaje da el **código HTTP** y el comienzo de la respuesta del servidor («HTTP 500: …»), tal como el servidor la escribió. Una respuesta vacía da «HTTP {status}: respuesta vacía del servidor (tiempo agotado en la pasarela o en PHP, o PHP sin memoria).»; un servidor inalcanzable, «Error de red: no se pudo contactar con el servidor.».
- Un error durante la comprobación de un dataset (hallazgo `check_failed`) solo da el **nombre del error** (por ejemplo `OSError`); el detalle queda en el registro del servidor.
- Un error fatal de PHP se muestra como «PHP stopped:» seguido del límite alcanzado: `memory_limit=…` (memoria), `max_execution_time=…s` (duración) o `fatal_error` (otra causa). Pida al alojamiento que aumente ese límite; el texto completo del error está en el registro de PHP del servidor, no en pantalla.
- Una **sesión caducada** (HTTP 401) muestra «Tu sesión ha caducado: vuelve a iniciar sesión y usa «Volver a comprobar».».
- Si no se puede cargar la **lista de datasets**, una alerta roja lo indica bajo los botones: consulte el registro del servidor y vuelva a ejecutar el diagnóstico.


# 8. Identidad — el nombre y el vocabulario del sitio

::: chapter-intro
- Cambie **por completo** el nombre del sitio, sin tocar el código.
- La **palabra** que designa sus objetos de estudio (embrión, muestra, órgano…) se usa en **todas partes**.
- Cada texto existe **por idioma**: EN, FR, ES, NL.
:::

Esto es lo que permite que la misma plataforma sirva a un laboratorio de embriología o a un instituto de neurociencias. Título real de la página: «Identidad y personalización».

![La pestaña Identidad: nombres, terminología, lema y SEO.](img-es/tab-branding.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | [Restablecer]{.ui}: vuelve a los valores por defecto («Se eliminará el contenido específico.»). |
| 2 | [Guardar]{.ui}: activo en cuanto cambia un campo. |
| 3 | Tarjeta **Identidad**: los nombres de su sitio. |
| 4 | Tarjeta **Terminología**: la palabra que designa sus objetos de estudio. |
| 5 | Tarjeta **Lema y SEO**. |
| 6 | Un campo **multilingüe**: una línea por idioma. |
:::

## 8.1. Los campos multilingües

Los campos **(multilingüe)** muestran **una línea por idioma disponible**: `EN`, `FR`, `ES`, `NL`.

::: tip
**Rellene siempre `EN` como mínimo.** Es la versión de reserva: si un visitante lee el sitio en neerlandés y `NL` está vacío, ve el texto en inglés, nunca un hueco.
:::

## 8.2. Tarjeta «Identidad»

| Campo | Para qué sirve | Ejemplo |
|---|---|---|
| **Nombre de la instancia** | El nombre completo, usado en los títulos de página | `IRIBHM Microscopy Platform` |
| **Nombre corto** | Se usa donde falta espacio | `Lumen3D` |
| **Nombre del producto** | El nombre del software en los textos | `Lumen3D` |
| **Monograma (2–3 car.)** | Las letras de la pastilla del logo | `IR` |
| **Emoji del logo** | El emoji mostrado junto al nombre | 🔬 |
| **Organización** | Su laboratorio o institución | `IRIBHM — ULB` |
| **Enlace de la organización** | La dirección de su sitio: el nombre de la organización enlaza a ella en el pie de página público | `https://…` |

## 8.3. Tarjeta «Terminología» — la más útil

Usted define **la palabra que designa lo que fotografía** («El sustantivo del objeto obtenido (muestra, órgano, embrión…).»), en **singular** y en **plural**, en cada idioma.

Esa palabra se usa después **automáticamente** en toda la interfaz pública: títulos, filtros, estadísticas, descripciones. Escriba `embrión / embriones` y el sitio hablará de embriones; escriba `muestra / muestras` y hablará de muestras. En todas partes, sin ninguna otra modificación. En el editor de Datasets, el campo se llama «Embrión» o «Muestra»… según su elección.

## 8.4. Tarjetas «Lema y SEO», «Pie de página» y «Navegación»

![Pie de página y navegación.](img-es/tab-branding-nav.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | Tarjeta **Pie de página**: el aviso de copyright (por idioma). |
| 2 | Un **enlace** del pie de página: [Etiqueta]{.ui} + dirección (`http://`, `https://`, `mailto:` o una dirección relativa de este sitio), mostrado antes de «Aviso legal»; la cruz lo quita. |
| 3 | [Añadir enlace]{.ui}. |
| 4 | Tarjeta **Navegación**. |
| 5 | Las casillas que deciden las entradas del menú público. |
:::

- **Lema** — el subtítulo mostrado bajo el nombre del sitio.
- **Descripción (SEO)** — el resumen que muestran Google y las redes sociales: bastan dos frases claras.
- **Palabras clave (SEO)** — algunos términos separados por comas.
- **Navegación** — las casillas «Mostrar “Explorar”», «Mostrar “Comparar”», «Mostrar “Acerca de”», «Mostrar “Aviso legal”». Desmarcar quita la entrada del menú **sin eliminar la página**.

::: warning
**«Aviso legal» viene marcada en una instalación nueva.** Si la desmarca, la página queda oculta: vuelva a marcarla cuando haya redactado su aviso (capítulo 11).
:::

::: note
Las **páginas personalizadas** creadas en la pestaña Páginas se añaden **solas** al menú en su primera publicación (capítulo 10): ya no hay nada que marcar aquí para ellas.
:::

::: note
**Un enlace del pie de página que no aparece.** Una dirección que empieza por otro prefijo (`javascript:`, `data:`…) o por `//` nunca se muestra en el sitio público, aunque un carácter invisible la disfrace. Corrija la dirección.
:::

::: tech
**El icono de la pestaña del navegador** (favicon) no tiene campo en esta pestaña. Para sustituir el icono suministrado, escriba `brand.favicon` en `config/instance.json`: una ruta dentro de la instalación o una dirección `http(s)://`.
:::

Restablecer pregunta «Restablecer la identidad a los valores predeterminados? Se eliminará el contenido específico.». Avisos: «Identidad guardada.» / «Identidad restablecida.». El guardado **solo reescribe las claves de esta pestaña**: una modificación hecha entretanto en Tipos de datos o Páginas no se sobrescribe. <kbd>Ctrl</kbd> + <kbd>S</kbd> guarda; aparece una advertencia si sale con cambios sin guardar.

# 9. Apariencia — los colores del sitio

::: chapter-intro
- Colores, fuente y esquinas redondeadas del **sitio público**, con **vista previa en vivo**.
- Nada se aplica antes de [Guardar]{.ui}.
- Los botones siguen siendo **legibles**: el contraste se calcula por usted.
:::

![La pestaña Apariencia.](img-es/tab-appearance.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | **Colores de marca**. |
| 2 | **Tipografía**: la fuente. |
| 3 | **Formas**: el redondeo de las esquinas. |
| 4 | **Vista previa en vivo**: aún no publicada. |
| 5 | [Guardar]{.ui}: aplica el tema al sitio público. |
| 6 | [Restablecer]{.ui}: «¿Restablecer el tema a los valores predeterminados?». |
:::

## 9.1. Los colores

| Color | Dónde aparece |
|---|---|
| **Color primario** | El dominante: botones principales, enlaces, elementos activos |
| **Color de acento** | El secundario, para los realces |
| **Éxito** | Las confirmaciones (verde por defecto) |
| **Error** | Los mensajes de error (rojo por defecto) |
| **Advertencia** | Las alertas (naranja por defecto) |

Haga clic en un cuadrado de color para abrir el selector: **la vista previa se actualiza al instante**. Los botones principales se derivan del color de la instancia y alcanzan siempre el contraste **WCAG AA**: el servidor oscurece su color lo justo para que un texto blanco sea legible sobre él (4,5 : 1), incluso sobre un naranja o un turquesa vivo, como ya muestra la vista previa; el tema guardado se aplica antes de la primera visualización.

::: tip
Mantenga Éxito / Error / Advertencia **cerca del verde / rojo / naranja**: son referencias universales.
:::

## 9.2. Tipografía y formas

- **Fuente** — Inter (predeterminada), Sistema, Grotesca, Serif, Redondeada.
- **Radio de esquinas** — Estándar, Recto, Suave, Redondo: de angular a muy redondeado, en botones y tarjetas.

## 9.3. Publicar el tema

Nada se aplica al sitio público antes de [Guardar]{.ui} («Tema guardado.» / «Error al guardar el tema.»). <kbd>Ctrl</kbd> + <kbd>S</kbd> funciona; la pestaña le avisa si sale con cambios sin guardar.

Si el servidor guarda el tema pero no puede reescribir su hoja de estilos, el mensaje lo dice: «El tema se guardó, pero no se pudo actualizar la hoja de estilos. Las páginas públicas conservan el aspecto anterior hasta que se vuelva a guardar.» Compruebe los derechos de escritura de la carpeta `config/` (§16.3). Un valor que contiene `/*` o una comilla suelta ya no estropea la hoja de estilos.

::: warning
**Compruebe el contraste.** Un color primario muy claro sobre fondo claro resulta ilegible. Tras guardar, abra el sitio público y compruebe que todo se lee, en tema claro **y** oscuro.
:::

# 10. Páginas — el editor visual, las versiones y la importación / exportación

::: chapter-intro
- Modifique el contenido de las páginas del sitio **como en un programa de maquetación**: 27 elementos, secciones, columnas, traducción, variables, sin escribir una línea de código.
- Borrador guardado solo; **nada es público antes de [Publicar]{.ui}**.
- Conserve hasta **50 versiones** de cada página, y mueva páginas de un sitio a otro (§10.9 a §10.12).
:::

Es la función más completa del panel.

## 10.1. Elegir una página

![La pestaña Páginas.](img-es/tab-pages.png){.shot width=48%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | La **página** que se va a modificar. |
| 2 | [Nueva página]{.ui}. |
| 3 | El **idioma** que está editando. |
| 4 | [Editar con el editor]{.ui}: abre el editor a pantalla completa. |
| 5 | [Eliminar]{.ui}: borra una página que usted ha creado. |
| 6 | [Exportar]{.ui}: abre la pestaña **Importar / exportar páginas** (§10.11). |
| 7 | [Importar]{.ui}: abre la misma pestaña (§10.12). |
:::

Existen dos páginas de origen: **`home`** (el inicio) y **`about`** (Acerca de). La mención *(integrada)* significa que aún usan la plantilla suministrada: desde su primera publicación, su versión toma el relevo. **No** se pueden eliminar («Las páginas integradas no se pueden eliminar (restablézcalas).»; restablézcalas desde el editor).

Las plantillas de inicio y Acerca de ya no contienen tarjeta «Tracking» ni «Wholemount»: esas categorías ya no existen.

## 10.2. El editor

El editor se abre **en su propia pestaña** para disponer de toda la pantalla.

![El editor de páginas.](img-es/editor-overview.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | **Salir**: vuelve al panel. |
| 2 | La página que se está editando. |
| 3 | El idioma editado. |
| 4 | **Deshacer / Rehacer** (<kbd>Ctrl</kbd> + <kbd>Z</kbd> / <kbd>Ctrl</kbd> + <kbd>Y</kbd>). |
| 5 | Vista previa de **ordenador / tableta / móvil**. |
| 6 | **Publicar**: hace visible la versión al público. |
| 7 | La **barra lateral**: elementos que insertar, ajustes de la selección. |
| 8 | **La página real**: su menú real, su pie de página real, su tema real. |
:::

### La barra superior

![Barra del editor.](img-es/editor-topbar.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 – 2 | **Deshacer** y **Rehacer**. |
| 3 | **Abrir**: muestra la página publicada en una pestaña nueva, para comparar. |
| 4 | **Predet.**: vuelve a la plantilla de origen. Borra su diseño. |
| 5 | **Borrador**: guarda sin publicar. |
| 6 | **Publicar**: pone su versión en línea. |
:::

::: remember
**Borrador ≠ Publicar.** Mientras no haya hecho clic en [Publicar]{.ui}, los visitantes ven la versión anterior. Puede trabajar varios días sin romper nada.
:::

### El indicador de guardado

El editor guarda **automáticamente el borrador**, nunca la versión publicada. Una pastilla indica en qué punto está:

| Pastilla | Significado |
|---|---|
| ● Sin guardar | Hay modificaciones pendientes. |
| ✓ Guardado hh:mm | El borrador está al día. |
| ⚠ Falló el guardado automático, haga clic para reintentar | Nuevo intento automático, y al volver la red. |
| 🔒 Abierta en otra pestaña, haga clic para tomar el control | Bloqueo entre dos pestañas de edición de la **misma página**, en este navegador. |
| ⚠ Modificada en otro lugar: haga clic para elegir | La página se guardó en otro lugar (otro navegador, otro equipo) desde que usted la abrió. |
| ⚠ Página ilegible, recargue antes de editar | No se pudo leer el contenido: el editor se niega a guardar, para no reemplazar la página por una página vacía. Recargue. |

- Recuperar el control de una página abierta en otra parte pide «Esta página está abierta en otra pestaña. Guardar aquí sobrescribirá sus cambios. ¿Continuar?».
- Un guardado procedente de una pestaña **obsoleta** nunca sobrescribe una versión más reciente: la pastilla pasa a «⚠ Modificada en otro lugar: haga clic para elegir». Un clic le propone dos opciones, una tras otra:
  - **sobrescribir** («Esta página se modificó en otro lugar. Guardar aquí sobrescribirá esos cambios (se conserva una copia en el historial). ¿Continuar?»): la versión del servidor se guarda primero entre las versiones de la página, con el nombre «Antes de sobrescribir» (§10.10), y después se guarda su borrador;
  - si no, **recargar** la versión del servidor («¿Recargar la versión del servidor? Se perderán los cambios de esta pestaña.»).
- Cambiar de página guarda primero la anterior; si falla: «No se pudieron guardar los últimos cambios de esta página. ¿Cambiar de página de todos modos?». Salir: «Cambios sin guardar. ¿Salir sin publicar?».

## 10.3. Añadir un elemento

La pestaña **Elementos** de la barra lateral contiene todo lo que se puede colocar en una página.

![La paleta de elementos.](img-es/editor-palette.png){.shot width=50%}

- **Haga clic** en un elemento: se añade al final de la página.
- **Arrástrelo** al lugar deseado: aparecen zonas de colocación.

El campo **Buscar un elemento…** filtra la lista: hay **27**.

**Básicos**

| Elemento | Qué es |
|---|---|
| **Título** | Un título de sección |
| **Texto** | Un párrafo |
| **Imagen** | Una imagen |
| **Icono** | Un pictograma |
| **Botón** | Un botón en el que se puede hacer clic |
| **Insignias** | Pequeñas etiquetas de color |

**Contenido**

| Elemento | Qué es |
|---|---|
| **Portada** | El gran banner de introducción |
| **Banner de acción** | Un recuadro que invita a hacer clic |
| **Tarjeta con icono** | Icono + título + texto |
| **Cita** | Una cita destacada |
| **Galería** | Varias imágenes en cuadrícula |
| **Perfil** | La ficha de una persona |
| **Cita copiable** | Una referencia con botón «copiar» |
| **Contador animado** | Una cifra que va subiendo |
| **Vídeo** | Un vídeo integrado |
| **Franja de logotipos** | Una fila de logotipos de socios |

**Listas y datos**

| Elemento | Qué es |
|---|---|
| **Acordeón / FAQ** | Preguntas que se despliegan |
| **Línea de tiempo** | Una sucesión de etapas fechadas |
| **Estadísticas** | Una fila de cifras clave |
| **Últimos datasets** | **Se rellena solo** con sus conjuntos de datos recientes |
| **Lista con iconos** | Una lista de viñetas ilustradas |
| **Pestañas** | Contenido repartido en pestañas |
| **Lista de enlaces** | Una lista de enlaces |
| **Ficha de información** | Una tabla etiqueta / valor |

**Estructura**

| Elemento | Qué es |
|---|---|
| **Separador** | Una línea horizontal |
| **Espacio** | Un espacio vacío ajustable |
| **HTML** | Código HTML libre — **reservado a usuarios avanzados** |

::: tip
**Los elementos que se rellenan solos.** *Últimos datasets* y *Estadísticas* extraen sus datos del sitio: número de conjuntos de datos, de especímenes, de células seguidas. La cifra se actualiza cuando añade datos.
:::

::: note
El elemento **HTML** se depura mediante **lista blanca**: se conservan enlaces, vídeo/audio y bordes de tabla; se eliminan scripts, gestores de eventos, SVG y enlaces peligrosos.
:::

## 10.4. Modificar un elemento existente

**Haga clic en él dentro de la página**: se rodea de verde y la barra lateral pasa a sus ajustes.

![Un elemento seleccionado.](img-es/editor-selected.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | La **ruta de navegación**: `Sección 2 › Columna 1 › Contador animado`. Cada nivel se puede pulsar. |
| 2 | Las tres pestañas de ajustes: **Contenido**, **Estilo**, **Avanzado**. |
:::

### Las minibarras de herramientas

![Barra de herramientas de un elemento.](img-es/editor-widget-toolbar.png){.shot width=60%}

**Solo se ve una barra a la vez**: la del nivel más interior bajo su cursor (elemento, luego columna, luego sección).

| Nivel | Botones |
|---|---|
| **Elemento** | ⠿ asa de movimiento · ⧉ duplicar · 🗑 eliminar |
| **Columna** | ‹ › mover · ⚙ ajustes · ⧉ · 🗑 |
| **Sección** | ⌃ ⌄ subir / bajar · ▥ añadir una columna · ⚙ ajustes · ⧉ · 🗑 |

### Las tres pestañas de ajustes

**Contenido** — lo que está escrito: textos, imágenes, enlaces, fuente de los datos. **Estilo** — colores, tamaños, espaciados, alineación, redondeos. **Avanzado** — márgenes, comportamiento al pasar el cursor, **visibilidad según el dispositivo**, CSS personalizado.

:::: cols
::: col
![Pestaña Estilo.](img-es/editor-settings-style.png){.shot width=88%}
:::
::: col
![Pestaña Avanzado.](img-es/editor-settings-advanced.png){.shot width=88%}
:::
::::

::: note
**Las imágenes de la mediateca.** En la pestaña **Contenido**, [Elegir una imagen]{.ui} abre la mediateca del sitio; «Haga clic o suelte una imagen para subirla» añade una. Formatos PNG, JPG, WebP, GIF y AVIF, **8 MB** como máximo. En un alojamiento PHP con la configuración por defecto (`post_max_size` de 8 MB), el límite práctico es de unos **6 MB**, porque la imagen viaja codificada en la petición. Más allá: «Archivo vacío o demasiado grande (8 MB como máximo).». Dos imágenes con el mismo nombre no se sobrescriben.
:::

::: tip
Para modificar un texto más deprisa, **haga doble clic** en él dentro de la página y escriba. <kbd>Intro</kbd> valida, <kbd>Esc</kbd> cancela.
:::

### Los atajos de teclado

| Atajo | Acción |
|---|---|
| <kbd>Ctrl</kbd> + <kbd>Z</kbd> | Deshacer |
| <kbd>Ctrl</kbd> + <kbd>Y</kbd> (o <kbd>Ctrl</kbd> + <kbd>Mayús</kbd> + <kbd>Z</kbd>) | Rehacer |
| <kbd>Ctrl</kbd> + <kbd>S</kbd> | Guardar un borrador |
| <kbd>Ctrl</kbd> + <kbd>D</kbd> | Duplicar el elemento seleccionado |
| <kbd>Ctrl</kbd> + <kbd>C</kbd> / <kbd>V</kbd> | Copiar / pegar un elemento |
| <kbd>Supr</kbd> (o <kbd>Retroceso</kbd>) | Eliminar el elemento |
| <kbd>Esc</kbd> | Deseleccionar |

En Mac, sustituya <kbd>Ctrl</kbd> por <kbd>Cmd</kbd>. Los atajos se desactivan mientras escribe en un campo.

## 10.5. Secciones, columnas y móvil

Una página se construye en tres niveles: **Sección** (una banda de ancho completo) › **Columna** (una división vertical) › **Elemento**.

Seis disposiciones de columnas: **1** (ancho completo), **2**, **3**, **4** columnas iguales, **⅔ ⅓** y **⅓ ⅔**. En un teléfono, las columnas **se apilan automáticamente una debajo de otra**.

![Vista previa móvil.](img-es/editor-mobile.png){.shot width=70%}

Los tres iconos (ordenador / tableta / móvil) cambian el tamaño de la vista previa. **Compruebe en móvil antes de publicar**: buena parte de los visitantes usan teléfono.

## 10.6. Fondo animado, traducción, variables

:::: cols3
::: col
![Pestaña Fondo.](img-es/editor-side-background.png){.shot width=88%}

**Fondo**: *Sin fondo*, *Ratón* (reacciona al cursor), *Pasivo* (se despliega solo). Respeta la preferencia «reducir las animaciones».
:::
::: col
![Pestaña Traducir.](img-es/editor-side-translate.png){.shot width=88%}

**Traducir** enumera **todos los textos** de la página y señala los que faltan («24 textos · 7 traducciones faltantes»).
:::
::: col
![Pestaña Variables.](img-es/editor-side-variables.png){.shot width=88%}

**Variables**: un texto definido **una vez**, reutilizado en todas partes con `{nombre}`.
:::
::::

**Método recomendado para traducir**: redacte toda la página en un idioma y luego pase a la pestaña Traducir para traducirla de una vez.

**Las variables** — cree una (nombre, por ejemplo `contacto`; valor, `microscopy@ulb.be`), escriba `{contacto}` en cualquier texto y se mostrará el valor. El día en que cambie la dirección, la corrige en **un solo sitio**. Reglas del nombre: una letra y luego letras, cifras o `_`, 32 caracteres como máximo.

Ya existen algunas variables: `{brand}` (nombre del sitio), `{specimen}` (su objeto de estudio), `{org}`, `{year}` y, para las categorías, `{type3d}`, `{type2d}`, `{typeLive}` (capítulo 6).

## 10.7. Crear una página nueva

::: steps
1. En la pestaña **Páginas**, haga clic en [Nueva página]{.ui}.
2. Responda a las **dos preguntas**: «Identificador de la página (letras, dígitos, guiones):» (minúsculas, cifras, `-`, `_`, 64 caracteres) y luego «Etiqueta del menú:».
3. Construya la página en el editor.
4. Haga clic en **Publicar**.
:::

Aviso: «Página creada.». La página se añade al menú **oculta**; pasa a ser **visible en la primera publicación**: **no hay nada que marcar en Identidad**. Queda entonces en la dirección `https://<su-sitio>/page.html?slug=protocolos` (para el identificador `protocolos`).

Errores:

- «Identificador no válido.»: el identificador no respeta las reglas.
- «Esta página ya existe.»: existe una página con ese nombre, aunque se haya creado o importado desde otra pestaña. No se sobrescribe nada.
- «Error al guardar.»: el servidor rechazó la creación; no se crea ninguna página y el editor no se abre.
- «Página guardada, pero no se pudo actualizar el menú.»: la página existe; añádala al menú desde **Identidad › Navegación**.

Eliminar pide «¿Eliminar esta página?» y borra de verdad el archivo de configuración. **Las versiones de la página, en cambio, se conservan**: una página que tenía al menos una versión guardada se puede restaurar desde la pestaña **Importar / exportar páginas** (§10.12). Una página que nunca tuvo versiones se pierde: antes de eliminar, haga clic en [Guardar el estado actual como versión]{.ui} (§10.10) si quiere poder volver atrás.

## 10.8. Procedimiento recomendado

::: steps
1. **Editar con el editor** y hacer las modificaciones.
2. **Borrador** de vez en cuando (además del guardado automático).
3. Comprobar en la **vista previa móvil**.
4. Completar la pestaña **Traducir**.
5. **Publicar** y luego **Abrir** para comprobar el resultado en línea.
:::

## 10.9. La pestaña Importar / exportar páginas

Esta pestaña del grupo **Sitio público** guarda el **historial** de cada página y hace pasar páginas de un sitio a otro. Los botones [Exportar]{.ui} e [Importar]{.ui} de la pestaña Páginas también llevan a ella.

![La pestaña Importar / exportar páginas: una tarjeta por página, con su estado.](img-es/tab-pages-io.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | La entrada **Importar / exportar páginas** del menú, entre Páginas y Aviso legal. |
| 2 | [Actualizar]{.ui}: vuelve a leer las páginas y sus versiones. |
| 3 | [Importar un archivo…]{.ui} (§10.12). |
| 4 | [Exportar…]{.ui} (§10.11). |
| 5 | La versión de este sitio: «Este sitio: v1.101.3». |
| 6 | La **zona de depósito**: suelte un archivo de páginas, o haga clic para elegir uno. |
| 7 | Una tarjeta «Sincronizada con “…”»: la página en línea es idéntica a esa versión. |
| 8 | Una tarjeta «Modificada desde “…”»: la página ha cambiado desde esa versión. |
| 9 | Una tarjeta «Página eliminada — restaurable». |
:::

Hay una tarjeta por página: el **Inicio** y **Acerca de**, cada página personalizada del menú, y las páginas eliminadas cuyo historial se conservó. Cada tarjeta da el nombre de la página, su número de versiones («Ninguna versión», «1 versión», «{n} versiones») y una pastilla de estado:

| Pastilla | Qué significa |
|---|---|
| Sincronizada con “{nombre}” | Lo que ven los visitantes es exactamente esa versión. |
| Modificada desde “{nombre}” | La página se modificó después de esa versión: piense en guardar su estado. |
| Sin versiones | La página tiene contenido, pero no se conserva ninguna versión. |
| Página predeterminada — nada guardado | Inicio o Acerca de siguen en la plantilla suministrada. |
| Página eliminada — restaurable | La página ya no existe, su historial sí (§10.12). |
| No se puede leer | No se pudo leer el contenido de la página. |

::: note
**Un servidor demasiado antiguo.** Si la pestaña muestra «Este servidor aún no conoce las versiones de páginas: actualice la plataforma (pestaña Actualizaciones) y recargue esta página.», el código del servidor es anterior a la 1.87.0: actualice (capítulo 14).
:::

## 10.10. Las versiones de una página

Una **versión** es una copia completa de una página (texto publicado, borrador, título), con un nombre y una nota. Haga clic en el nombre de una tarjeta para desplegar sus versiones.

![Una tarjeta abierta: tres versiones y el menú Más acciones.](img-es/pages-io-versions.png){.shot width=60%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | El **nombre** de la versión y su **origen**: *automática*, *importada*, *guardada* o *copia*. |
| 2 | Las insignias *activa* (la última versión activada) y *en el sitio* (idéntica a la página en línea). |
| 3 | ✓ [Activar]{.ui}: pone esa versión en línea. Los botones de fila son iconos; su nombre aparece al pasar el cursor. |
| 4 | [Editar en el editor de páginas]{.ui}. |
| 5 | El lápiz: [Renombrar]{.ui}. |
| 6 | La flecha: [Exportar esta versión]{.ui}. |
| 7 | El menú «…» [Más acciones]{.ui}: [Activar como borrador]{.ui}, [Editar la nota]{.ui}, [Actualizar desde la página en vivo]{.ui}, [Duplicar]{.ui}, [Eliminar]{.ui}. |
| 8 | Las acciones de la tarjeta: [Guardar el estado actual como versión]{.ui}, [Abrir en el editor]{.ui}, [Exportar la página]{.ui}, [Exportar con todas las versiones]{.ui}, [Eliminar el historial]{.ui}. |
:::

**Conservar el estado actual.** [Guardar el estado actual como versión]{.ui} pide «Nombre de esta versión:» (por defecto «Guardada el {fecha}»). Hágalo antes de una modificación importante: es su punto de retorno.

**Activar o activar como borrador.**

- [Activar]{.ui} pone la versión **en línea**: los visitantes la ven enseguida («“{nombre}” está ahora en vivo.»).
- [Activar como borrador]{.ui} la coloca solo en el **borrador** de la página: los visitantes no ven ningún cambio; usted la publica después desde el editor.
- Antes de cambiar la página, el servidor guarda la página en línea como versión **automática** llamada «Antes de la activación», salvo que ya sea idéntica a una versión conservada. El mensaje añade entonces «El estado anterior se conservó como versión.».

**Modificar una versión antigua.** [Editar en el editor de páginas]{.ui} coloca la versión en el borrador (el estado anterior se conserva del mismo modo) y abre el editor **en una pestaña nueva**. Si el navegador bloquea esa pestaña, permita las ventanas emergentes para este sitio. Esa pestaña nueva guarda con normalidad; una pestaña antigua del editor abierta sobre la misma página le cede el control sin guardar nada.

::: warning
**50 versiones como máximo por página.** Más allá: «Esta página ya conserva el número máximo de versiones. Elimine algunas primero.». Una activación que debe conservar una copia «Antes de la activación» se rechaza igual cuando el historial está lleno. La versión activa no se puede eliminar: active primero otra versión.
:::

- El **nombre** de una versión tiene 120 caracteres como máximo, y la **nota** 2 000. <kbd>Intro</kbd> valida un nombre, <kbd>Esc</kbd> cancela.
- Una versión creada por una plataforma **más reciente** que este sitio lleva un ⚠ delante de su número de versión; activarla pide antes una confirmación.
- [Eliminar el historial]{.ui} borra todas las versiones de la página; la página en sí queda como está.

## 10.11. Exportar páginas

::: steps
1. Haga clic en [Exportar…]{.ui}: se abre la ventana «Exportar páginas».
2. Marque las páginas que quiere llevarse.
3. Marque [Incluir todas las versiones de cada página]{.ui} para una copia de seguridad completa; si no, solo sale el estado actual.
4. Deje marcada la casilla [Incluir las imágenes de la mediateca que usan estas páginas]{.ui} y haga clic en [Descargar]{.ui}.
:::

Una sola página también se exporta desde su tarjeta ([Exportar la página]{.ui}, [Exportar con todas las versiones]{.ui}) o desde una versión ([Exportar esta versión]{.ui}).

El nombre del archivo dice de dónde viene: `<sitio>_<páginas>_<ddMMyyHHmm>.json`, en hora local. Ejemplo: `bemine.be_about_1911261445.json` es la página `about` del sitio `bemine.be`, exportada el 19/11/2026 a las 14:45. Varias páginas se escriben `home+about`, o `5-pages` cuando la lista sería demasiado larga.

- Las imágenes de la mediateca que usan las páginas viajan **dentro del archivo**. Una imagen ausente o de más de **8 MB** se deja fuera, con un mensaje que la nombra.
- Un archivo sin versiones múltiples tiene el formato `lumen-pages/1`, legible por un sitio más antiguo; con todas las versiones, es `lumen-pages/2`. Este sitio lee ambos.

## 10.12. Importar páginas

Suelte el archivo en la zona de depósito, o haga clic en [Importar un archivo…]{.ui}. Un archivo de más de **128 MB** se rechaza. El archivo se **verifica** primero: no se escribe nada hasta que haga clic en el botón de importación.

**La verificación.** Cada línea tiene un nivel: **Correcto** (✓), **Aviso** (⚠) o **Error**. Controla la estructura del archivo, su formato, la versión de la plataforma que lo creó, los elementos usados, los límites de tamaño, las imágenes (8 MB cada una como máximo), las variables y las páginas que ya existen. Las variables de marca (`{brand}`, `{brandShort}`, `{org}`, `{specimen}`) nunca se señalan.

**El veredicto.**

- **Se rechaza todo el archivo** («Este archivo no se puede importar. No se escribió nada.») si viene de una plataforma **más reciente** que este sitio, si tiene un formato más reciente, o si es ilegible. Actualice primero este sitio.
- **Se bloquea una sola página** si usa un elemento que este sitio no tiene, o un formato de página más reciente: «{n} versión(es) no se pueden importar en este sitio; las demás sí.».
- Si no: «El archivo se puede importar. {n} punto(s) que revisar.» o «Todas las comprobaciones se superaron: el archivo es compatible con este sitio.».

![Un archivo verificado: un aviso, el veredicto y lo que se importará.](img-es/pages-io-import.png){.shot width=70%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | La lista **Verificación**: un control por línea. |
| 2 | Una línea **Aviso** (aquí, imágenes ausentes del archivo). |
| 3 | El **veredicto**, a la cabeza del panel. |
| 4 | La casilla «Importar “…”» de una versión. |
| 5 | El campo **Página de destino**: importar con otro nombre. |
| 6 | La elección **Acción** (por defecto «Añadir solo como versión»). |
| 7 | Poner en línea ahora, o solo en el borrador. |
| 8 | [Importar {n} versión(es)]{.ui}. |
:::

**Elegir, versión por versión.** Bajo **Lo que se importará**, cada versión tiene su casilla, su **Página de destino** y su **Acción**:

| Página de destino | Acciones posibles |
|---|---|
| Una página que existe | «Añadir solo como versión (la página en vivo no se toca)», **la opción por defecto**; o «Reemplazar la página en vivo (se conserva el estado actual)» |
| Una página nueva | «Crear la página y poner en vivo esta versión»; o «Añadir solo como versión (la página en vivo no se toca)» |

Abajo, elija [Poner en vivo ahora la versión importada]{.ui} o [Ponerla solo en el borrador (los visitantes siguen viendo la versión actual)]{.ui}. Con el borrador, las etiquetas pasan a «Crear la página con esta versión como borrador» y «Reemplazar el borrador (la página en vivo no cambia; se conserva el estado actual)».

::: steps
1. Lea la verificación y el veredicto.
2. Desmarque lo que no quiera, cambie el destino o la acción si hace falta.
3. Haga clic en [Importar {n} versión(es)]{.ui}. Si una página debe reemplazarse, una confirmación recuerda que lo que muestra se conserva en su historial.
4. Lea el **Resultado de la importación**: una línea por versión y un mensaje de resumen.
:::

::: remember
**Una importación no destruye nada.** Una página reemplazada conserva lo que mostraba como versión automática «Antes de la importación», que puede reactivar en cualquier momento (§10.10).
:::

- Una **página nueva** se añade al menú; solo aparece en él una vez publicada. Si el menú no se puede actualizar, el resultado lo dice: añádala desde **Identidad › Navegación**.
- Una variable ya definida en este sitio conserva **el valor de este sitio**; una variable desconocida se mostrará tal cual.
- Una imagen ya presente de forma idéntica se reutiliza, no se copia por segunda vez.

### Restaurar una página eliminada

Una página eliminada en la pestaña Páginas conserva su historial. Su tarjeta lleva la pastilla «Página eliminada — restaurable» y la frase «Esta página ya no existe en el sitio; se conservó su historial. Active una versión para recuperarla.».

- Haga clic en [Restaurar la página]{.ui}: la versión activa (a falta de ella, la primera de la lista) vuelve a estar en línea, y la página recupera su sitio en el menú.
- O active otra de sus versiones (§10.10).
- [Eliminar el historial]{.ui} de una página eliminada la hace desaparecer **para siempre**: la confirmación lo recuerda.

# 11. Aviso legal

![La pestaña Aviso legal.](img-es/tab-legal.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | El selector de **Idioma**. |
| 2 | [Añadir sección]{.ui}: un **título** y un **texto**. |
| 3 | [Guardar]{.ui}: publica. |
| 4 | [Restablecer]{.ui}. |
:::

Un editor sencillo, de diseño fijo, para el texto legal. Las secciones se muestran en el orden en que las crea; cada una tiene un «Título de la sección», un «Texto…» y un botón [Eliminar]{.ui}. Sin secciones: «Sin secciones. Añada una.». Resultado: «Aviso legal guardado.». <kbd>Ctrl</kbd> + <kbd>S</kbd> guarda. [Guardar]{.ui} se activa en cuanto se añade, modifica o elimina una sección, y sigue activo hasta que se guarda, aunque cambie el idioma de edición.

**Secciones habituales:** editor del sitio, proveedor de alojamiento, propiedad intelectual, datos personales, contacto.

**Qué muestra una instalación nueva.** Una instalación recién hecha no tiene todavía `config/instance.json` ni `config/legal.json`: el sitio usa entonces los valores neutros de `config/defaults/neutral/`. Sin hacer nada más:

- el enlace **«Aviso legal»** aparece en el pie de página, porque la casilla «Mostrar «Aviso legal»» viene marcada;
- la página legal muestra seis secciones de plantilla (Editor del sitio, Protección de datos y privacidad, Cookies y almacenamiento local, Propiedad intelectual, Aviso legal y responsabilidad, Contacto), con sus marcadores entre corchetes sin rellenar;
- esta pestaña muestra esas mismas plantillas hasta que usted guarde su propio texto.

Son plantillas genéricas, no asesoramiento jurídico: rellene los corchetes y guarde, o use [Restablecer]{.ui} para volver a las plantillas.

::: warning
**Dos cosas que no hay que olvidar.** (1) La página sigue invisible mientras la casilla «Mostrar “Aviso legal”» no esté marcada en **Identidad › Navegación** (en una instalación nueva ya lo está). (2) El contenido jurídico depende de su país y de su institución: acuda al servicio competente en lugar de copiar una plantilla encontrada en línea.
:::

# 12. Plugins — las funciones del visor

::: chapter-intro
- Casi todo lo que puede hacer un visitante lo proporciona un **plugin**, un pequeño módulo independiente.
- **Por defecto, un plugin no tiene derecho a ejecutarse**: usted es quien lo autoriza.
- Todo se hace en **una sola pestaña**: la lista, la página de cada plugin y la vista **Marketplace** (capítulo 13).
:::

Es el capítulo más técnico, pero también el que da más control. Dedique tiempo a leer el §12.1: el resto se deduce de él.

## 12.1. ¿Qué es un plugin, aquí?

::: analogy
**Un banco de trabajo y sus herramientas.** El visor es un banco de trabajo mínimo. Medir una distancia, hacer una captura, ajustar un histograma, elegir un modo de renderizado: cada función es **una herramienta guardada en el banco**. Usted decide cuáles están encima.
:::

Cada plugin ocupa uno de los **cuatro emplazamientos**:

| Emplazamiento | Dónde aparece para el visitante | Ejemplos |
|---|---|---|
| **Herramientas** (barra de herramientas) | Los botones en la parte superior del visor | Medida de distancia, captura de pantalla, modo presentación, gráficos |
| **Canales** (por canal) | Los ajustes bajo cada canal de fluorescencia | Histograma, desenfoque gaussiano |
| **Modos de renderizado** (shaders) | El menú desplegable que elige cómo se dibuja el volumen | Fluorescence, Fluorescencia natural (profundidad), Structure (DVR) |
| **Vistas del Studio** | Una vista más en el Studio de figura, junto a la vista Simple | Advanced Studio (la vista [Avanzado]{.ui}) |

## 12.2. La pantalla

![La parte superior de la pestaña Plugins: los dos botones y luego una línea por plugin.](img-es/tab-plugins.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | [Marketplace]{.ui}: abre la vista donde se instalan nuevos plugins (capítulo 13). |
| 2 | [Subir un plugin personalizado]{.ui}: **envía** un plugin en `.zip` desde su ordenador (§12.10). |
| 3 | Una **tarjeta por emplazamiento**, con su contador `activos / total`. |
| 4 | El **logo**, el **nombre** y el **nivel de confianza** (§12.4). |
| 5 | Versión · autor · carpeta · **huella** del código, y luego la **descripción** en dos líneas. |
| 6 | El **interruptor** activo / inactivo. |
| 7 | [Revocar]{.ui}: retira la autorización (§12.5). Ausente en un plugin `integrado` o `dev`. |
:::

Las cuatro tarjetas: «Herramientas (barra de herramientas)», «Canales (por canal)», «Modos de renderizado (shaders)», «Vistas del Studio». **Haga clic en una línea** para abrir la página del plugin (§12.9).

Lista vacía: «Ningún plugin instalado — Los plugins se instalan bajo demanda desde el marketplace.»: pulse [Marketplace]{.ui}, arriba. Si la lista no carga: «No se pudo cargar la lista de plugins.» y [Reintentar]{.ui}.

## 12.3. Activar o desactivar un plugin

Pulse el interruptor. El cambio se guarda de inmediato y surte efecto **en la próxima carga del visor**: pida a un visitante que recargue su página, o recargue la vista previa de la pestaña Datasets. Desactivar no elimina nada: puede volver a activarlo en cualquier momento.

::: warning
**El interruptor no siempre está.** Un plugin **no fiable** no lo tiene: primero hay que aprobarlo (§12.5). Un plugin **protegido** (el último modo de renderizado activo) o **incompatible** lo tiene, en gris.
:::

::: note
**Una sola protección**: siempre debe quedar **al menos un modo de renderizado activo**. Si intenta desactivar el último: «Al menos un modo de renderizado debe permanecer activo.».
:::

**Una operación a la vez.** Mientras se esté ejecutando una instalación, una actualización o una desinstalación de plugin (en Plugins, su vista Marketplace o Actualizaciones), se rechaza una segunda: «Ya hay una operación de plugins en curso.». Espere a que termine la primera.

## 12.4. Los niveles de confianza — por qué existen

Un plugin es **código de verdad** que se ejecuta en el navegador de los visitantes. Un plugin malicioso podría mostrar cualquier cosa. Por eso la plataforma parte del principio contrario al habitual: **por defecto, un plugin no tiene derecho a ejecutarse**. Cada plugin lleva una etiqueta:

| Etiqueta | Significado | Qué implica |
|---|---|---|
| **`integrado`** | Entregado con la versión oficial del sitio, código idéntico al publicado | De confianza. Nada que hacer. |
| **`aprobado`** | Usted lo ha autorizado a ejecutarse en la página | De confianza porque **usted** lo decidió. |
| **`sandbox`** | Autorizado, pero **encerrado en un entorno aislado**: separado del resto de la página y del panel | El modo más seguro. |
| **`dev`** | Plugin local de una máquina de desarrollo lanzada con la opción `--dev-trust-local` | No existe en un sitio en producción. Sin esa opción, un clon no tiene **ningún** plugin local de confianza. |
| **`no fiable`** | **Rechazado**: el plugin no se carga en absoluto | Véase §12.5. |
| **`protegido`** | El último modo de renderizado activo | El interruptor está en gris. |
| **`incompatible`** | Pide otra versión de la plataforma | En gris; véase el capítulo 14. |
| **`actualización disponible`** | Existe una versión más reciente y compatible | Véase §12.6. |
| **`sin soporte (forzado)`** | Concebido para otra edición de la plataforma; usted eligió ejecutarlo de todos modos | Véase §14.7. |

**La huella** (el código del tipo `#06c7945439b8`, bajo cada nombre) firma el contenido exacto de los archivos. Su autorización está **ligada a esa huella precisa**: si alguien modifica un solo carácter del plugin, la huella cambia, la autorización caduca y el plugin vuelve a ser **no fiable**. Un plugin aprobado no se puede reemplazar a escondidas.

## 12.5. Aprobar un plugin no fiable

Verá este caso con todo plugin que no venga del marketplace oficial:

- un plugin que usted ha **enviado en `.zip`** (§12.10);
- un plugin de un **marketplace añadido** por usted (§13.5);
- un plugin **depositado en el servidor** por FTP;
- un plugin ya aprobado cuyo **archivo ha cambiado**.

![Un plugin no aprobado.](img-es/plugins-untrusted.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | La etiqueta roja **no fiable**: el plugin no se carga. |
| 2 | [Aprobar (aislado)]{.ui}: el plugin se ejecuta aislado. **Opción recomendada.** |
| 3 | [Aprobar (en página)]{.ui}: el plugin se ejecuta con todos los poderes de la página. |
:::

::: steps
1. Haga clic en uno de los dos botones.
2. Una ventana resume lo que está aprobando: **huella** del código y **capacidades** concedidas.
3. El panel le pide que **vuelva a teclear su contraseña**: «Confirme su contraseña de administrador para aprobar:».
4. «Plugin aprobado ✓ (recargue el visor)»: activo en la próxima carga.
:::

::: why
**¿Por qué volver a pedir la contraseña?** Aprobar es la única acción que autoriza la ejecución de código externo. Aunque alguien se sentara ante su pantalla abierta, no podría aprobar sin su contraseña.
:::

::: warning
**¿«En página» en lugar de «aislado»?** Casi nunca, salvo que haya leído el código o venga de una persona de confianza. Los plugins de **canal** y de **modo de renderizado** técnicamente no pueden ejecutarse aislados: dialogan directamente con la tarjeta gráfica. Las **vistas del Studio** (Advanced Studio) tampoco: se ejecutan siempre en la página.
:::

Mensajes: «Contraseña incorrecta.», «El contenido del plugin cambió — recargue la lista y vuelva a verificar.» (la huella cambió entretanto), «Aprobación revocada ✓» tras [Revocar]{.ui}.

Si el servidor no puede escribir su registro de autorizaciones: «No se pudo guardar la aprobación del plugin. Compruebe que el servidor puede escribir en su carpeta de datos e inténtelo de nuevo.». No se aprueba nada; pruebe **Seguridad › [Reparar permisos]{.ui}** (§16.3) y vuelva a empezar.

## 12.6. Actualizar un plugin

![La actualización desde la pestaña Plugins, con las novedades desplegadas.](img-es/plugins-update.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | El **banner** cuenta los plugins afectados. |
| 2 | [Actualizar todo]{.ui}: a partir de dos plugins; **una sola contraseña** para el lote. |
| 3 | La línea: etiqueta **actualización disponible**, recorrido `v1.0.0 → v1.1.0`, [Actualizar]{.ui}. |
| 4 | **Novedades**: lo que aporta cada versión entre la suya y la última. |
:::

**Lea las Novedades antes de pulsar**: una versión por línea plegable, la más reciente abierta. El mismo bloque existe en el marketplace y en **Actualizaciones**. Las notas de los plugins están en inglés.

- El botón solo aparece si **existe una versión más reciente Y se declara compatible** con su plataforma. Si no: «Requiere una plataforma más reciente»; actualice primero la plataforma (capítulo 14).
- La copia que funciona se **aparta, no se borra**: si algo falla después, se vuelve a colocar.
- Ocurre también cuando no se puede guardar la autorización de la nueva versión: vuelve la anterior y la actualización se señala como fallida.

::: note
**Un plugin solo se actualiza desde su fuente de origen.** Un plugin del marketplace oficial vuelve aprobado. Un plugin de un marketplace de terceros vuelve **no fiable**: su contenido ha cambiado, apruébelo de nuevo (§12.5). Un plugin enviado en `.zip` se actualiza enviando el nuevo archivo.
:::

Un lote [Actualizar todo]{.ui} se detiene con una frase clara tras una contraseña errónea, un bloqueo por intentos repetidos o un catálogo rechazado (§13.1).

## 12.7. En un panel, una vista dividida, la vista previa

Un plugin debe declarar que sabe **ser dirigido desde fuera** para cargarse cuando la página está **incrustada**: vista previa de la pestaña Datasets, paneles de la página *Comparar*, paneles de la vista dividida. Si no, solo se carga en la página completa.

Los once plugins **«solo página»** —Presentation Mode, Download Center, Decompose by Channel, Screenshot, Screenshot (sandboxed), Chunk Debug, Split View, Figure Panel Builder, Tracking Charts, Cell Distance, Advanced Studio— no aparecen, por tanto, en la vista previa. **No es un error.**

**Graphs** hace lo contrario: se carga en la página completa, en la vista previa, en cada panel de *Comparar* **y en la propia página Comparar**, donde abre un cajón bajo los paneles que superpone los datos de todos los conjuntos mostrados.

Un plugin también puede estar **limitado a ciertos tipos** de datos: los cinco plugins 2D solo se cargan en una fotografía; los cinco plugins de seguimiento, únicamente en un dataset Live que tenga seguimiento; Advanced Studio, únicamente en un volumen 3D o Live.

## 12.8. Los 30 plugins del catálogo

El catálogo cuenta con **30**: 24 herramientas, 2 ajustes de canales, 3 modos de renderizado y 1 vista del Studio. Una instalación nueva no contiene **ninguno**: se instalan bajo demanda, con el asistente (paso 5) o desde la vista Marketplace. El asistente marca de oficio los **23** plugins señalados como «recomendados»; los **7** restantes (Calibrated Grid, Chunk Debug, Display Adjustments, Figure Panel Builder, Orientation 2D, Screenshot (sandboxed), Split View) se marcan a mano.

**Modos de renderizado**

| Plugin | Qué hace para el visitante |
|---|---|
| **Fluorescence** | El renderizado por defecto: cada canal emite su color, como en un microscopio de fluorescencia |
| **Fluorescencia natural (profundidad)** | Cada fluoróforo brilla con su color; las estructuras densas tapan lo que hay detrás |
| **Structure (DVR)** | Renderizado volumétrico con profundidad y sombreado, que hace resaltar las formas |

**Canales**

| Plugin | Qué hace |
|---|---|
| **Histogram Controls** | El histograma de intensidad y los controles deslizantes mín / máx / gamma |
| **Gaussian Filter** | Un control de desenfoque para suavizar el ruido de un canal |

**Herramientas (volúmenes y series temporales)**

| Plugin | Qué hace |
|---|---|
| **Measure Distance** | Hacer clic en dos puntos para obtener la distancia real en µm |
| **Slice through Volume** | Un corte plano orientable a través del volumen |
| **Z-Stack Browser** | Recorrer los cortes: apertura plana animada, muesca 3D, recorte superior / inferior, barra de grosor ajustable, control «Rotación» |
| **Decompose by Channel** | Mostrar los canales lado a lado |
| **Download Center** | Recuperar los archivos de la carpeta `download/` y el CSV de las mediciones; en un volumen, la exportación OME-Zarr de los niveles sin pérdida; en un dataset de formato 6, además el paquete `.q30.zip` |
| **Screenshot** | Capturar la vista 3D en PNG |
| **Screenshot (sandboxed)** | La misma captura, aislada: el ejemplo de plugin aislado |
| **Presentation Mode** | Pantalla completa sin interfaz, para proyectar |
| **Orientation Axes** | El marco rojo / verde / azul 1-2, renombrables (§3.8) |
| **Toggle Grid**, **Toggle Axes**, **Hide / Show 3D Volume** | Mostrar u ocultar la cuadrícula, los ejes, el volumen |
| **Chunk Debug** | Diagnóstico técnico. **Se puede desactivar sin riesgo** en producción |

**Herramienta común a los volúmenes, las series y las fotografías**

| Plugin | Qué hace |
|---|---|
| **Graphs** (botón [Gráficos]{.ui} para el visitante) | Gráficos en directo de los datos mostrados: perfiles de intensidad, histogramas, colocalización, medidas del seguimiento celular. Exportación PNG y CSV. Funciona también en *Comparar*, un color por conjunto de datos |

**Herramientas de las fotografías 2D**

| Plugin | Qué hace |
|---|---|
| **Calibrated Grid** | Una cuadrícula calibrada en µm o mm sobre la fotografía |
| **Display Adjustments** | Brillo, contraste, gamma (solo visualización) |
| **Orientation 2D** | Rotación y espejo de la fotografía |
| **Split View** | Dos vistas lado a lado |
| **Figure Panel Builder** | Componer varias fotografías en una figura a escala común |

**Herramientas del seguimiento celular (series Live con seguimiento)**

| Plugin | Qué hace |
|---|---|
| **Tracking Trails** | Las trayectorias sobre el volumen |
| **Tracking Surface** | La superficie del embrión dentro del volumen |
| **Cell Inspector** | Métricas, linaje, vecinos de una célula |
| **Tracking Charts** | Gráficos de población, velocidad, mitosis |
| **Cell Distance** | Distancias entre células |

**Vistas del Studio**

| Plugin | Qué hace |
|---|---|
| **Advanced Studio** | Un editor de tipo ImageJ / Fiji para la figura del Studio (la vista [Avanzado]{.ui}): pilas, mediciones, filtros, macros. Requiere la plataforma **1.88.0 o posterior**; solo en un volumen 3D o Live, en página completa |

::: note
**Slice through Volume** y **Z-Stack Browser** son **exclusivos**: abrir uno cierra el otro.
:::

::: note
**Advanced Studio no pesa nada al cargar la página.** Sus archivos solo se piden la primera vez que un visitante abre el Studio. Trabaja sobre una **copia** en el navegador del visitante: los datos del servidor nunca se modifican. Lee el **TIFF original** de un conjunto de datos cuando su carpeta `download/` contiene uno (§15.3). Su manual de uso está en la documentación completa, capítulos 13A y 13B.
:::

## 12.9. La página de un plugin {.page}

Haga clic en un plugin de la lista: su página dice todo lo que el panel sabe de él.

![La página de un plugin instalado (Graphs).](img-es/plugin-page.png){.shot width=80%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | [Volver a los plugins]{.ui}. |
| 2 | El logo, el nombre, la versión, el autor, el emplazamiento y las etiquetas. |
| 3 | Las **acciones**: interruptor, [Revocar]{.ui} (o los dos botones de aprobación), [Desinstalar]{.ui}. |
| 4 | **Descripción**: qué hace el plugin, cómo usarlo, con imágenes con leyenda. |
| 5 | La **ficha de identidad** (tabla de abajo). |
| 6 | **Notas de versión**: una entrada plegable por versión, con su fecha. |
:::

| Campo de la ficha | Qué dice |
|---|---|
| **Versión**, **Publicado el**, **Instalado el** | La versión instalada, su fecha de publicación, la fecha de instalación |
| **Autor**, **Ubicación** | Quién lo escribió y dónde aparece (§12.1) |
| **Fuente** | «Marketplace oficial», «Marketplace «…»», «Plugin personalizado (enviado como .zip)» o «Depositado a mano en el servidor» |
| **Compatibilidad** | Las versiones de la plataforma admitidas, y `compatible` o el motivo del rechazo |
| **Tipos de datos**, **Contextos** | En qué conjuntos de datos y en qué páginas se carga (§12.7) |
| **Ejecución** | «Sandbox (aislado)», «In-page (confianza total)» o «Aún no aprobado: no se ejecuta» |
| **Capacidades** | Lo que un plugin en sandbox pide poder hacer |
| **Huella** | La firma de su contenido exacto (§12.4) |

Un campo sin información no se muestra. Las descripciones y las notas las escribe el autor del plugin, en inglés para los del proyecto.

### Desinstalar

[Desinstalar]{.ui} está **en la página del plugin**. El panel pregunta «¿Desinstalar «{nombre}»? Su carpeta se borra del servidor.» y luego confirma: «Plugin desinstalado.». Podrá reinstalarlo después.

- **Una sola negativa**: el **último modo de renderizado** («No se puede: último modo de render.»).
- Un plugin `integrado` no tiene este botón.
- Si el servidor no consigue retirar la carpeta (permisos de acceso): «Error al desinstalar.». Ejecute **Seguridad › [Reparar permisos]{.ui}** (§16.3) y vuelva a intentarlo. El plugin conserva entonces su aprobación.

## 12.10. Añadir un plugin personalizado (.zip)

¿Un colega le ha dado un plugin en `.zip`? Ya no hace falta FTP: envíelo desde la pestaña.

::: steps
1. Pulse [Subir un plugin personalizado]{.ui} y elija el archivo `.zip` (contiene `plugin.json` en su raíz).
2. El servidor comprueba el archivo y luego: «Plugin «{nombre}» v{versión} añadido. Apruébelo en la lista para activarlo.».
3. El plugin está ahí, pero **no fiable**: no se ejecuta.
4. Compruebe su origen y apruébelo (§12.5).
:::

**¿El plugin ya existe?** El panel pregunta: ««{ruta}» ya está instalado (v1.0.0). ¿Sustituirlo por la v1.1.0? El nuevo contenido deberá aprobarse de nuevo.». Si la sustitución falla, la copia antigua vuelve a su sitio.

| Rechazo | Qué significa |
|---|---|
| «Este archivo no es un .zip válido.» · «El archivo está vacío.» | El archivo está dañado, o no es un `.zip`. |
| «Este archivo es demasiado grande (… MB como máximo).» | El límite es de **8 MB**, o menos si el alojamiento acepta menos por petición. |
| «El paquete se rechaza: …» | El archivo contiene un fichero prohibido (un script de servidor, un fichero oculto, una ruta que sale de la carpeta) o un `plugin.json` incorrecto. |
| «Ubicación de plugin no admitida: …» | El plugin apunta a un emplazamiento que su versión no conoce. |
| «Este plugin se entrega con la plataforma: no se puede sustituir por un archivo.» | Un plugin `integrado` no se sustituye así. |

# 13. Marketplace — instalar nuevos plugins

::: chapter-intro
- El **Marketplace** es una vista de la pestaña **Plugins**: funciona como una **tienda de aplicaciones**.
- Un plugin oficial: un clic + su **contraseña**, y queda verificado, instalado y **aprobado**.
- Puede **añadir otros marketplaces**; sus plugins **nunca** se aprueban en su lugar.
:::

Para abrirlo: pestaña **Plugins**, botón [Marketplace]{.ui}. [Volver a los plugins]{.ui} lleva de vuelta a la lista.

![La vista Marketplace: las fuentes, los filtros y una tarjeta por plugin.](img-es/plugin-market.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | Las **fuentes**: [Oficial]{.ui}, y luego los marketplaces que usted ha añadido. |
| 2 | [Añadir un marketplace]{.ui} (§13.5). |
| 3 | La etiqueta **firma verificada** (o **sin firmar**) de la fuente elegida. |
| 4 | La **búsqueda** y los filtros por emplazamiento. |
| 5 | Una **tarjeta**: logo, nombre, versión, autor, fecha de publicación, descripción. |
| 6 | Las **etiquetas** de la tarjeta (§13.3). |
| 7 | Su estado o su botón: [Instalar]{.ui}, [Actualizar]{.ui} o «Instalado». |
:::

Los plugins se ordenan por emplazamiento: herramientas, canales, modos de renderizado, vistas del Studio. **Haga clic en una tarjeta** para abrir la página del plugin (§13.4). [Actualizar]{.ui} vuelve a leer el catálogo.

## 13.1. Instalar un plugin

::: steps
1. Busque la tarjeta del plugin (búsqueda o filtros).
2. Haga clic en [Instalar]{.ui}.
3. «¿Instalar este plugin? Confirme con su contraseña de administrador:».
4. «Instalando (descarga + verificación)…» y luego «Plugin instalado y aprobado ✓».
:::

El servidor comprueba que el archivo coincide **bit a bit** con lo que anuncia el catálogo. Ante la menor diferencia, la instalación se **cancela**: «Error en la actualización (verificación fallida).» (el mensaje es el mismo para una instalación).

| Rechazo | Qué significa |
|---|---|
| «Contraseña incorrecta.» · «Ya instalado.» | Vuelva a intentarlo, o no hay nada que hacer. |
| «El servidor sigue ejecutando el código de la versión … mientras que sus archivos son de la versión …. Reinícielo, o pida al proveedor que vacíe opcache, antes de instalar plugins.» | El servidor funciona con un código más antiguo que sus archivos: no se instala nada hasta que se resuelva. Véase §14.6. |
| «Este plugin apunta a la ubicación «…», que esta plataforma no admite.» | Su versión no conoce ese emplazamiento; el botón normalmente ya está en gris. Actualice la plataforma (capítulo 14). |
| «No se pudo guardar la aprobación del plugin…» | No se pudo aprobar el plugin: véase §12.5. |
| «Este plugin se instaló desde otra fuente: desinstálelo primero.» | Hay en su sitio una copia llegada de otra parte (§12.9 para desinstalarla). |
| «Ya hay una operación de plugins en curso.» | Hay otra instalación o actualización en marcha: espere a que termine. |

::: why
**Catálogo más antiguo rechazado (antirretroceso).** Cada catálogo firmado lleva un **número de serie creciente**. El servidor rechaza un catálogo más antiguo que uno ya aceptado: «Catálogo rechazado: es más antiguo (n.º …) que uno ya aceptado por este servidor (n.º …). Podría reinstalar versiones de plugins corregidas desde entonces.». No hay **nada que hacer** por su parte, y este mensaje no se puede eludir.
:::

## 13.2. Actualizar, desinstalar

- **Actualizar**: la tarjeta de un plugin instalado muestra [Actualizar]{.ui} en cuanto existe una versión más reciente **y** compatible. Para hacerlo todo de una vez, use [Actualizar todo]{.ui} en la lista de plugins (§12.6).
- **Desinstalar**: ya no está aquí, sino en la página del plugin, en la lista de plugins instalados (§12.9).

## 13.3. Las etiquetas de las tarjetas

| Etiqueta | Significado |
|---|---|
| **`sandbox`** | Se muestra en **todos** los plugins de la barra de herramientas. Cómo se ejecuta realmente un plugin se lee en su página, línea **Ejecución** (§12.9): Screenshot (sandboxed) funciona aislado; los demás, Graphs incluido, se ejecutan en la página. |
| **`confianza total`** | El plugin se ejecuta en la página, con todos sus derechos: inevitable para los modos de renderizado y los canales, que dirigen la tarjeta gráfica, y para las vistas del Studio. |
| **`compatible`** | La versión propuesta funciona con su plataforma. |
| **`incompatible`** | La versión propuesta pide otra versión, u otra edición, de la plataforma. |
| **`Instalado`** | Ya está en su sitio, en la última versión. |
| **`instalado desde otra fuente`** | Hay en su sitio una copia llegada de otro marketplace, o de un `.zip`. |

::: note
**Un plugin instalado puede llevar `incompatible`**: es su **próxima** versión la que espera una plataforma más reciente («Requiere una plataforma más reciente»). La que funciona en su sitio sigue funcionando.
:::

Mensajes posibles: «No se pudo cargar el catálogo. Inténtelo de nuevo.», «Catálogo no disponible: …» con el motivo, «No hay ningún plugin en este marketplace.», «Ningún plugin coincide con esta búsqueda.».

## 13.4. La página de un plugin, antes de instalarlo

![La página de un plugin en el marketplace.](img-es/plugin-market-page.png){.shot width=80%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | [Volver al marketplace]{.ui}. |
| 2 | La **imagen** elegida y las miniaturas de las demás. |
| 3 | [Instalar]{.ui}, [Actualizar]{.ui} o «Instalado». |
| 4 | La **ficha**: versión, fecha, autor, emplazamiento, compatibilidad, fuente. |
| 5 | **Descripción**: apartados cortos e ilustrados. |
| 6 | **Historial de versiones**: lo que cambió cada versión. |
:::

Si el plugin está instalado y existe una versión más reciente, se añade un bloque **Novedades**: solo las versiones que todavía no tiene.

## 13.5. Añadir otro marketplace

Otro laboratorio puede publicar su propio catálogo de plugins. Añada su dirección: sus plugins aparecen junto a los oficiales.

![El formulario «Añadir un marketplace».](img-es/plugin-market-add.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | **Dirección del catálogo (https://…)**: empieza por `https://`. |
| 2 | **Nombre (opcional)**: el que se muestra en la lista de fuentes. |
| 3 | **Clave pública Ed25519 (opcional)**: rellénela si el autor firma su catálogo y le da su clave. |
| 4 | [Añadir]{.ui}: pide su contraseña. |
:::

::: steps
1. Pulse [Añadir un marketplace]{.ui}, pegue la dirección y luego [Añadir]{.ui}.
2. Escriba su contraseña. El catálogo se lee y se verifica **antes** de conservarlo.
3. «Marketplace «{nombre}» añadido ({n} plugin(s)).»: pasa a ser la fuente mostrada.
4. Instale un plugin: llega **inactivo**.
5. El panel le lleva de vuelta a la lista: apruébelo a mano (§12.5).
:::

::: warning
**El panel nunca aprueba un plugin de terceros en su lugar.** Comprueba que el archivo es el que anuncia el catálogo, no que su código sea inofensivo. Añada solo el marketplace de una persona de confianza, y prefiera [Aprobar (aislado)]{.ui}.
:::

- **Con una clave**, la firma del catálogo se exige en cada lectura. **Sin clave**, lleva la etiqueta **sin firmar**: «Este catálogo no está firmado: su contenido no está garantizado. Cada plugin deberá aprobarse a mano.».
- Un plugin recuerda su fuente y **solo se actualiza desde ella**.
- [Quitar este marketplace]{.ui} lo saca de la lista; «Los plugins ya instalados se quedan.».
- La lista (veinte marketplaces como máximo) se conserva en las actualizaciones de la plataforma.

| Rechazo | Qué significa |
|---|---|
| «La dirección debe empezar por https://.» | No se acepta una dirección `http://`. |
| «Esta dirección lleva a la propia red de este servidor, no a un sitio público: se rechaza.» | Un catálogo en su red interna requiere un ajuste del servidor (variable `LUMEN_MARKETPLACE_ALLOW_PRIVATE=1`). |
| «El servidor respondió con un error (…) (no se siguen las redirecciones).» | Dé la dirección final del archivo, no un atajo. |
| «Este archivo no es un catálogo de plugins.» | La dirección lleva a una página, no al archivo del catálogo. |
| «La firma del catálogo no corresponde a la clave dada.» | Compruebe la clave con el autor. |
| «Este catálogo no da la huella del paquete: instalación rechazada.» | El catálogo está incompleto: avise a su autor. |

# 14. Actualizaciones — hacer evolucionar el sitio

::: chapter-intro
- Esta pestaña actualiza **el software**: la plataforma y los plugins, y le señala el **paquete Pipeline**.
- Antes de la instalación, un **informe de comprobación** dice qué se verá afectado.
- Una versión que no arranca se **sustituye automáticamente** por la anterior.
- El sitio sigue un **origen**: el repositorio oficial, o un *fork* que usted elige (§14.7).
:::

::: warning
**No la confunda** con la pestaña [Actualizaciones de datos]{.ui} (capítulo 5), que lleva al día el **formato** de sus conjuntos de datos.
:::

![La pestaña Actualizaciones (sitio al día).](img-es/tab-updates.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | [Comprobar]{.ui}: relanza todos los controles. |
| 2 | **Versiones instaladas**: Plataforma Web y Pipeline de preprocesamiento. |
| 3 | **Origen de las actualizaciones**: de dónde vienen las versiones (§14.7). |
| 4 | **Actualización de GitHub**: «Está actualizado.» o «Actualización disponible: vX». |
| 5 | **Actualizaciones de complementos**. |
| 6 | **Paquete de procesamiento**: ¿está al día el paquete Pipeline? |
:::

Se muestran dos números de versión, dos componentes independientes: **Plataforma Web** (el sitio: **es el que cuenta**) y **Pipeline de preprocesamiento** (la herramienta del capítulo 15, que evoluciona a su ritmo). Un valor desconocido no se muestra. En un fork, la versión lleva su nombre (`1.101.3-fork_milab`) y se añade la **Edición instalada**.

## 14.1. Lanzar una actualización de la plataforma

Cuando existe una nueva versión, se muestran sus **notas de versión**. Léalas: describen lo que cambia.

![Una actualización disponible: las notas de cada versión omitida (ejemplo: un sitio que se quedó en la 1.100.0).](img-es/updates-release-notes.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | Una **pastilla por versión** aportada; la última está marcada «se instalará». |
| 2 | Las notas de la versión elegida, en **árbol plegable** (ADDED, OPTIMIZED, FIXED, CHANGED). |
| 3 | [Mostrar los detalles]{.ui} / [Solo los títulos]{.ui}. |
| 4 | [Abrir en una página]{.ui}: la página *Notas de versión* (§14.3). |
| 5 | [Actualizar ahora]{.ui}. |
:::

Si su sitio **se ha saltado varias versiones**, cada una tiene su pastilla («4 versiones nuevas»): lee lo que aporta **cada** versión, no solo la última. Las notas están en **inglés** desde la 1.55.0 (las más antiguas están en francés).

::: steps
1. Haga clic en [Actualizar ahora]{.ui}.
2. Aparece el **informe de comprobación** (más abajo).
3. Haga clic en [Confirmar actualización]{.ui}.
4. Deje que actúe: avanza una barra de etapas.
:::

![El informe de comprobación antes de la instalación.](img-es/updates-preflight.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | El **informe**: plugins compatibles con la nueva versión, plugins puestos en cuarentena, bloqueo eventual. |
| 2 | [Confirmar actualización]{.ui}: no aparece si algo **bloquea**. |
| 3 | [Cancelar]{.ui}. |
:::

El informe indica, **antes** de instalar nada: cuántos plugins seguirán siendo compatibles; cuáles se **pondrán en cuarentena** porque aún no funcionan con la nueva versión (no se eliminan y **se reactivan solos** en cuanto una actualización los hace compatibles); y si algo bloquea. Si la propia comprobación falla, no se muestra ningún informe: aparece un mensaje de error («Error al iniciar la actualización.» seguido del motivo) y el botón [Actualizar ahora]{.ui} vuelve a poder pulsarse.

Durante la instalación, la tarjeta de progreso sigue visible aunque cambie el idioma del panel o pulse [Comprobar]{.ui}: simplemente se vuelve a dibujar en el nuevo idioma, y no se puede iniciar una segunda actualización. Los botones solo vuelven en caso de fallo o de rechazo.

Las etapas que avanzan: **Comprobaciones → Copia de seguridad → Descarga → Integridad → Preparación → Control de arranque → Plan de cambio → Conmutación → Reinicio del servidor**. El servidor se reinicia: **vuelva a iniciar sesión**. El éxito solo se anuncia cuando la **nueva versión responde de verdad**.

## 14.2. Las salvaguardas

- **Se hace una copia de seguridad completa** antes de nada.
- **El archivo descargado se verifica**, y es **obligatorio**: solo se aplica el archivo con el nombre de la versión, listado en el `SHA256SUMS` firmado (firma Ed25519, clave fijada). Nunca el zip «source» de GitHub. Si no: «Esta versión no se puede verificar (sin suma de control para su archivo) y no se aplicó.» con el motivo.
- **La nueva versión se prueba antes de ponerla en servicio.** Si no arranca: «restauración automática realizada»: el sitio sigue funcionando, nada que reparar.
- **Sus datos se conservan**: `DATA_WEB`, credenciales, estadísticas, ajustes de Identidad / Páginas / Apariencia. No se exige ningún reprocesamiento de los conjuntos de datos.
- **Los archivos abandonados se limpian**: los que la versión antigua aportaba y la nueva ya no contiene se eliminan. Sus plugins y sus datos nunca se tocan.
- **Cada versión publicada ha pasado toda la batería de pruebas** antes de construirse.

::: tech
La **primera** actualización a una versión ≥ 1.57 se verifica solo por suma de control (la clave de firma aún no estaba en la versión antigua); las siguientes verifican la firma. Las líneas `.htaccess` **fuera** del bloque `# BEGIN LUMEN3D` / `# END LUMEN3D` sobreviven a las actualizaciones; la actualización a la 1.57 sustituye **una vez** el `.htaccess` raíz (vuelva entonces a introducir una eventual línea del proveedor de alojamiento, tipo `AddHandler`).
:::

| Mensaje | Qué significa |
|---|---|
| Está actualizado. | Nada que hacer. |
| Límite de la API de GitHub alcanzado | Demasiadas comprobaciones en poco tiempo; inténtelo de nuevo en unos minutos. |
| No se pudo contactar con GitHub. | Problema de red en el lado del servidor; inténtelo de nuevo más tarde. |
| Aún no hay ninguna versión publicada en GitHub. | Todavía no se ha publicado ninguna versión. |
| El almacén de certificados de PHP no es utilizable en este alojamiento | A comunicar a la persona que gestiona el servidor (archivo `cacert.pem` que subir). |
| Actualización completada. El servidor se reinició — vuelva a iniciar sesión. | Éxito; [Entendido]{.ui} cierra la tarjeta «Última actualización». |
| La nueva versión no arrancó — restauración automática realizada. La versión anterior está en funcionamiento. | El sitio ha vuelto a la versión anterior; no hay nada que reparar. |
| El servidor no responde. Revise logs/update-pivot-*.log y recargue la página. | Recargue; comuníquelo si persiste. |
| Error al iniciar la actualización. (motivo) | La actualización no ha empezado, o se ha detenido; el motivo entre paréntesis está traducido (el detalle técnico queda en el registro del servidor). Véanse los motivos habituales más abajo. |
| El servidor ejecuta un código más antiguo que sus archivos | Banner en la parte superior de la pestaña: véase §14.6. |

Los motivos más habituales de «Error al iniciar la actualización.»:

| Motivo mostrado | Qué hacer |
|---|---|
| las comprobaciones previas han fallado | Vuelva a pulsar [Comprobar]{.ui} y reintente. |
| la descarga ha fallado · no se pudo contactar con GitHub · no se pudo descargar el archivo de la versión | Problema de red en el lado del servidor: inténtelo de nuevo más tarde. |
| no se pudo verificar la versión descargada · la firma de la versión falta o no es válida · el archivo descargado no coincide con su huella | El archivo se rechaza por seguridad: no se ha instalado nada. Inténtelo más tarde; si persiste, comuníquelo. |
| espacio en disco insuficiente | Libere espacio en el servidor y vuelva a lanzar la actualización. |
| no se pudo escribir un archivo: compruebe los permisos de la carpeta del sitio (la actualización se puede repetir) | Ejecute **Seguridad › [Reparar permisos]{.ui}** (§16.3) y vuelva a lanzarla. |
| ya hay otra actualización en curso | Espere a que termine la primera. |
| la nueva versión no superó la comprobación de arranque | Nada que reparar: la versión instalada sigue sirviendo el sitio. Comunique el mensaje. |
| error inesperado: consulte el registro del servidor | Transmita el registro a la persona que gestiona el servidor. |

## 14.3. La página «Notas de versión»

El botón [Abrir en una página]{.ui} abre, en una pestaña nueva, `admpan.html?changelog=1`: una página **sin menú**, para leer con comodidad.

![La página Notas de versión: «Nuevo en esta actualización».](img-es/changelog-page.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | [Desplegar todo]{.ui} (y [Plegar todo]{.ui}). |
| 2 | La etiqueta **nueva**: una versión por venir. |
| 3 | La etiqueta **se instalará**: la más reciente. |
| 4 | El grupo «Nuevo en esta actualización». |
:::

Si está al día: «Nada que instalar: está al día.». Cada versión, cada sección y cada entrada se pliega por separado. Durante la carga: «Cargando las notas de versión…»; en caso de fallo: «Notas de versión no disponibles.».

## 14.4. Actualizar los plugins

Una tarjeta **Actualizaciones de complementos** responde a la misma pregunta para los módulos: «{n} complemento(s) por actualizar», con [Actualizar todo]{.ui} (una sola contraseña). Un plugin cuya nueva versión exige una plataforma más reciente aparece en una segunda lista, **«Actualizaciones a la espera de la plataforma»**, con el motivo: no se oculta. Es el caso de **Advanced Studio** en un sitio anterior a la 1.88.0: actualice primero la plataforma y luego el plugin.

Bajo cada plugin, **Novedades** se despliega: lea lo que aporta la actualización antes de lanzarla. Esta tarjeta solo trata los plugins del marketplace oficial; los de otro marketplace se actualizan en la pestaña **Plugins** (§12.6).

![Actualizaciones de plugins.](img-es/updates-plugins.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | El **número** de plugins que hay que procesar. |
| 2 | Para cada uno: la versión instalada y la versión a la que se iría. |
| 3 | [Actualizar todo]{.ui}: una sola contraseña para el lote. |
| 4 | **Novedades**: las notas de las versiones por venir. |
:::

## 14.5. El paquete de procesamiento

La tarjeta **Paquete de procesamiento** compara el paquete Pipeline **instalado aquí** con el adjunto a la **última versión de GitHub**. Estados: «El paquete de procesamiento está al día.» (v0.23.3) o «Nuevo paquete de procesamiento: vX (aquí: vY)» con [Descargar el paquete]{.ui}.

Se instala **en el puesto de procesamiento, no en este servidor**: descárguelo y sustituya la carpeta que se usa allí. **No hace falta actualizar la plataforma** para obtener un paquete más reciente. Si GitHub es inalcanzable: «No se ha podido contactar con GitHub para comprobar el paquete de procesamiento.».

## 14.6. Cuando el servidor ejecuta un código más antiguo que sus archivos

Después de una actualización o de un envío de archivos por SFTP, puede ocurrir que el servidor conserve **el código antiguo en memoria**: los archivos del disco son nuevos, pero no son ellos los que responden. El panel lo detecta y muestra un banner amarillo en la parte superior de la pestaña **Actualizaciones**.

::: analogy
**Un libro ya aprendido de memoria.** PHP guarda una copia «compilada» de cada archivo (el *opcache*) para ir más rápido. Si usted cambia el libro en la estantería sin que se dé cuenta, sigue recitando la edición antigua.
:::

![El banner «código más antiguo que sus archivos» (servidor Python).](img-es/updates-stale-code.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | El título: «El servidor ejecuta un código más antiguo que sus archivos». |
| 2 | Las **dos versiones**: la del código que responde y la de los archivos. |
| 3 | El **remedio** adaptado a su servidor (aquí: reiniciar `dev_server.py`). |
| 4 | [Volver a comprobar]{.ui}. |
:::

El banner dice, por ejemplo: «El servidor sigue ejecutando el código de la versión 1.95.0 mientras que sus archivos son de la versión 1.101.3. Se rechaza la instalación de plugins hasta corregirlo.». En un alojamiento PHP, una línea «Detalles para su proveedor: …» añade los datos en bruto que hay que transmitirle. El banner desaparece durante una actualización y se recalcula en cada [Comprobar]{.ui}.

### Qué hacer, según el servidor

| Situación | Qué hace el panel | Qué hace usted |
|---|---|---|
| **Servidor Python** (`dev_server.py`) | Solo avisa: nunca se reinicia solo. | Detenga y vuelva a lanzar `dev_server.py`, y luego [Volver a comprobar]{.ui}. |
| **Alojamiento PHP**, caso habitual | El servidor se repara solo: coloca los archivos que habían quedado pendientes y vacía su copia en memoria. La pestaña vuelve a comprobar sola, hasta 4 veces con 1,5 s de intervalo. Se ofrece el botón [Intentar corregir automáticamente]{.ui}. | Nada, si el banner desaparece; si no, pulse el botón (más abajo). |
| PHP, otros procesos conservan el código antiguo | «… Si el aviso persiste, pida a su proveedor que reinicie PHP.» | Espere un poco; si no, pida al proveedor que reinicie PHP. |
| PHP no puede modificar algunos archivos (pertenecen a otra cuenta) | Los enumera, con «PHP se ejecuta como …». | Súbalos de nuevo por SFTP, o pida al proveedor que conceda al usuario de PHP permiso de escritura. |
| Una actualización se detuvo a medias (código más reciente que los archivos) | «Ejecute de nuevo la actualización (Verificar y luego actualizar)…» | [Comprobar]{.ui} y luego [Actualizar ahora]{.ui}. |

### El botón «Intentar corregir automáticamente»

::: steps
1. Pulse [Intentar corregir automáticamente]{.ui} (solo alojamiento PHP). El botón muestra «Corrigiendo…».
2. El servidor coloca los archivos pendientes, vacía el opcache donde el proveedor lo permite, renueva la fecha de los archivos correctos y, si algún archivo no se escribió, repara los permisos y **reinstala la versión presente** (descargada y verificada como una actualización).
3. La tarjeta enumera lo que se ha hecho, una línea por acción (por ejemplo «Opcache: 12 archivos vaciados»), y vuelve a comprobar. Si PHP debe releer sus archivos tras un plazo, la tarjeta lo anuncia («Comprobación automática a las 14:32.») y la pestaña vuelve a comprobar sola.
4. Éxito: «El servidor ya ejecuta el código nuevo.». Si no: «No se ha podido corregir nada desde aquí.»; pase al remedio mostrado.
:::

::: warning
**Envío por SFTP: desactive «conservar marcas de tiempo».** PHP solo vuelve a leer un archivo si su **fecha** ha cambiado. Un archivo enviado con su fecha antigua no se vuelve a leer nunca: el código antiguo sigue en servicio. En su cliente SFTP, desactive la opción que conserva las fechas de los archivos (o abra y vuelva a guardar el archivo en el administrador de archivos del proveedor).
:::

::: note
**Un sitio que se quedó en una versión anterior a la 1.84.1 no puede detectarse a sí mismo**: esa comprobación aún no existía. Si un sitio así parece ignorar una actualización, envíe **una vez** a mano la carpeta `api/` de la nueva versión (sin conservar las fechas), o pida al proveedor que vacíe el opcache. Después, cada actualización se hace con un clic.
:::

## 14.7. El origen de las actualizaciones: repositorio oficial o fork

::: tldr
- Por defecto, el sitio sigue el **repositorio oficial**. **Si nadie le ha pedido cambiarlo, déjelo así.**
- Un **fork** es una versión de la plataforma modificada y publicada por otra persona.
- [Analizar]{.ui} no cambia nada; **cambiar** reinstala todo y pide el nombre del fork y su contraseña.
:::

::: analogy
**Cambiar de taller.** El repositorio oficial es el taller del fabricante. Un fork es otro taller, que parte del mismo modelo y le añade sus propias piezas. Puede ir, pero revisará **todo** el coche a su manera.
:::

La tarjeta **Origen de las actualizaciones** muestra **Oficial** o **Fork**, el repositorio seguido y la huella de su clave.

### Analizar un fork

::: steps
1. Pulse [Actualizar desde un fork…]{.ui}.
2. Pegue la **Dirección del fork en GitHub**.
3. Pulse [Analizar]{.ui} y lea el informe. **No se instala nada.**
:::

![El informe de análisis de un fork, antes del cambio (ejemplo ficticio).](img-es/tab-updates-source.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | El nombre del fork, su repositorio, y la etiqueta «Fork de GitHub del repositorio oficial» si GitHub lo confirma. |
| 2 | **Versión a instalar**, **Instalada ahora**, **Basado en la oficial**, **Núcleo congelado**. |
| 3 | Las **huellas de las claves**: compárelas con las que el autor del fork ha publicado. |
| 4 | Los **avisos**, en rojo. |
| 5 | La confirmación: el nombre del fork y la **Contraseña de administrador**. |
| 6 | [Cambiar a este fork y reinstalar]{.ui}. |
:::

Lo que comprueba el análisis:

| Control | Por qué importa |
|---|---|
| **Firma** de la versión, con la clave que anuncia el fork | Prueba que los archivos vienen de su autor. Sin firma válida, el cambio es imposible. |
| **Núcleo congelado**: «idéntico a la versión oficial», «n elemento(s) modificado(s)» o «no comparable» | El núcleo congelado reúne las actualizaciones, la verificación de firmas, el control de plugins y la política de seguridad. Un fork no debería tocarlo. |
| **Número de versión** | Un fork **más antiguo** que su sitio podría no abrir ya conjuntos de datos convertidos desde entonces. |
| **Plugins instalados** | La lista de los que ya no se cargarán, y una alerta si no queda ningún modo de renderizado. |

::: warning
**El código del fork se ejecuta en su servidor con todos los derechos.** El análisis prueba *quién* ha publicado ese código, no que sea inofensivo. Cambie solo a un fork cuyo autor conozca.
:::

### Cambiar

Escriba el nombre del fork y su contraseña, y pulse [Cambiar a este fork y reinstalar]{.ui}. La reinstalación es **forzada**: se sustituyen todos los archivos, aunque el número de versión sea el mismo. Sus datos, sus ajustes y su contraseña se conservan.

- La versión se muestra después con el nombre del fork: `1.101.3-fork_milab`.
- Las **actualizaciones oficiales se detienen**; versiones y plugins vienen del fork.
- La casilla [Mantener activos los plugins instalados de todos modos (forzados, sin soporte del fork)]{.ui}, presente si hay plugins afectados, evita perderlos en el cambio.
- Si el fork vuelve a publicar una versión con otros archivos, la tarjeta **Actualización de GitHub** lo dice y propone [Reinstalar todos los archivos ahora]{.ui}.

**¿La reinstalación no terminó?** La tarjeta muestra **Cambio pendiente**:

| Botón | Efecto |
|---|---|
| [Reinstalar ahora]{.ui} | Relanza la reinstalación. |
| [Cancelar el cambio]{.ui} | Vuelve al origen anterior. Imposible si ya se ha sustituido parte de los archivos: relance entonces la reinstalación. |

### Los plugins de otra edición

Cada plugin está concebido para una **edición**: la oficial, o la de un fork. En otra, es `incompatible` y no se carga. Puede pasarlo por alto, plugin por plugin:

- en la **página del plugin**: [Forzar en esta plataforma (sin soporte)]{.ui}, y luego [Dejar de forzar]{.ui} para deshacerlo;
- en el **marketplace**: [Forzar la instalación (sin soporte)]{.ui}.

La etiqueta **`sin soporte (forzado)`** lo recuerda siempre. El forzado solo vale para los **archivos actuales** del plugin: si cambian, deja de valer. Un plugin que pide otra *versión* de la plataforma no se puede forzar.

### Volver al repositorio oficial

::: steps
1. Pulse [Volver al repositorio oficial…]{.ui}.
2. Lea la lista de plugins **que ya no se cargarán**, y la alerta eventual si no queda ningún modo de renderizado.
3. Escriba `official` y luego su contraseña.
4. Pulse [Volver al repositorio oficial y reinstalar]{.ui}.
:::

Se instala la última versión oficial **sea cual sea su número**. Los plugins oficiales vuelven a funcionar.

| Mensaje de la tarjeta | Qué hacer |
|---|---|
| «No es la dirección de un repositorio de GitHub…» · «Repositorio no encontrado en GitHub (privado, renombrado o eliminado).» | Compruebe la dirección. |
| «Su última versión no contiene fork.json: no es una versión de fork de Lumen3D.» | Ese repositorio no está pensado para seguirse. |
| «Su versión no está firmada…» · «La firma de su versión no corresponde a la clave que declara su fork.json.» | No insista: avise al autor del fork. |
| «El fork cambió desde el análisis: analícelo de nuevo.» | Pulse [Analizar]{.ui} y relea el informe. |
| «Aquí está instalado otro fork con el mismo nombre: vuelva primero al repositorio oficial.» | Pase por el repositorio oficial y luego cambie. |
| «Este servidor PHP no puede comprobar firmas (falta la extensión sodium)…» | Pida al proveedor que active la extensión `sodium`. |

# 15. Pipeline — preparar datos nuevos

::: chapter-intro
- Esta pestaña **no** procesa nada en el servidor: le hace **descargar un paquete**.
- El paquete se ejecuta en un **ordenador potente**, normalmente el puesto de análisis.
- La carpeta producida se envía después por la pestaña **Importar**.
:::

![La pestaña Pipeline: el recorrido de los datos y las dos ediciones.](img-es/tab-pipeline.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | El **recorrido de los datos** en cuatro etapas. |
| 2 | «Entregado con la plataforma vX»: la versión del paquete entregada con este sitio. |
| 3 | **Edición ligera** (recomendada). |
| 4 | **Edición completa** (sin conexión). |
| 5 | [Descargar]{.ui}. |
:::

**¿Por qué separarlo?** Convertir un volumen requiere muchísima memoria RAM: cuente con unos **32 GB de RAM** para un volumen de 3789 × 3789 × 178. Ningún servidor web compartido puede hacerlo.

## 15.1. El principio

| Etapa | Qué es |
|---|---|
| **Archivos brutos** | Lo que sale del microscopio: `.ims` para los volúmenes, exportación Excel para el seguimiento, `.tif` para las fotografías |
| **`RUN.bat`** | El lanzador, en un equipo Windows |
| **Conjunto de datos** | Lo que produce el paquete: volúmenes troceados, fotografía, trayectorias |
| **`DATA_WEB\`** | La carpeta del servidor: el dataset aparece enseguida en el catálogo |

El paquete contiene **dos pipelines** (volúmenes con tracking, análisis de tracking), la **importación de fotografías 2D**, ejemplos de entrada (utilizables de inmediato para familiarizarse) y un lanzador que **verifica su propia integridad** (SHA-256).

::: note
**Dos números, y es normal.** La insignia de la pestaña muestra `pipeline v0.23.3` y el lanzador `pack v0.23.3`: es la versión **del paquete**, no la del sitio. Desde la 0.23.0, el pipeline escribe **el formato 6** por defecto (`--format 6`); los formatos 4 y 5 siguen disponibles con `--format 4` y `--format 5`, **conserva la curación** hecha en el panel cuando se reprocesa un dataset (oculto, nombre, orientación…) y **publica todo o nada**.
:::

Cuando se publica una versión más reciente del paquete, aparece un **banner** en la parte superior: «Nueva versión del paquete: v… — Este servidor ofrece la v…. Descargue la nueva más abajo: no hace falta actualizar la plataforma para esto.» con [Descargar la v…]{.ui}; para la edición ligera, [Versión instalada]{.ui} mantiene accesible el paquete del servidor.

Mientras la pestaña lee el estado de los paquetes, el botón de descarga muestra «Comprobando…». Si esa lectura falla: «No se ha podido leer el estado de los paquetes de procesamiento.» con un botón [Reintentar]{.ui}. No es que falten las ediciones: solo ha fallado la lectura.

## 15.2. Qué edición elegir

Una sola pregunta: **¿tiene el equipo de procesamiento acceso a internet?**

| | **Edición ligera** *(recomendada)* | **Edición completa** *(sin conexión)* |
|---|---|---|
| Para quién | Equipo conectado a internet | Equipo aislado de la red, o entorno que hay que fijar |
| Tamaño | ~3 MB | ~70 MB (≈ 200 MB descomprimido) |
| Internet | **una sola vez**, en el primer arranque | **nunca** |
| Python | instalado por el paquete, aparte del sistema | incluido, versiones fijadas |

La edición ligera **nunca** modifica el Python ya instalado en el equipo.

::: warning
La edición completa se adjunta a la versión publicada en GitHub, no al sitio. Si no está disponible, el panel lo dice («Esta edición no está adjunta a la última versión publicada. Utilice la edición ligera, o publique el paquete completo desde el repositorio.») y la edición ligera sigue siendo descargable.
:::

## 15.3. Cómo usarlo

![La tarjeta «Uso».](img-es/tab-pipeline-usage.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | Los tres pasos de **uso**. |
| 2 | La advertencia: el nombre del archivo Excel debe contener el intervalo entre imágenes. |
:::

::: steps
1. Descomprima el archivo en el equipo de procesamiento y haga doble clic en **`RUN.bat`**.
2. Coloque los `.ims` en `input\` y las exportaciones Excel en `tracking\DATA\<muestra>\`.
3. Copie la carpeta producida en el `DATA_WEB\` del servidor, **o, sin acceso FTP, arrástrela a la pestaña Importar** (capítulo 4). Aparece enseguida en el catálogo.
:::

::: warning
**El nombre del archivo Excel debe contener el intervalo entre imágenes** (por ejemplo `30min`): el análisis lee de ahí su base de tiempos.
:::

El menú del lanzador ofrece: **[1]** Preprocesamiento de volúmenes Imaris (`.ims` → `output\`, tracking incluido); **[2]** Análisis de tracking Imaris (Excel → `tracking\OUTPUT\`); **[3]** Importación de fotografías 2D (`.tif` → `output\2d\`); **[4]** Adjuntar un tracking a un dataset ya procesado; **[5]** Solo verificar el entorno; **[0]** Salir.

::: warning
**Paquete anterior a la 0.23.3: el seguimiento de las series Live se omitía.** Con un paquete antiguo, la opción **[1]** producía series temporales **sin su seguimiento celular**, sin ningún mensaje. Descargue el paquete actual y reprocese la serie, o adjunte su seguimiento con la opción **[4]**.
:::

::: tip
**Para que los biólogos analicen las intensidades brutas.** En la opción **[1]**, el lanzador pregunta «Generer aussi les archives de telechargement (plus long) ? [o/N]» (su texto está en francés). Responda `o`: la carpeta `download/` del conjunto de datos recibe entonces, entre otras cosas, un **TIFF original** (intensidades brutas, sin sustracción del fondo). Además del Download Center, la vista Avanzada del Studio (plugin Advanced Studio) lee ese TIFF: sus tarjetas llevan la etiqueta **TIFF** en «Abrir desde la biblioteca…», y solo se descargan los cortes necesarios. Sin ese TIFF, trabaja sobre el volumen procesado (fondo sustraído, 8 bits).
:::

::: note
**Un dataset ocupado en el momento de la publicación.** Si el servidor mantiene abiertos archivos del dataset en el momento de la publicación, el pipeline espera hasta **2 minutos**. Pasado ese plazo, el dataset publicado queda intacto y la preparación terminada se conserva en `DATA_WEB\.unpublished_<type>__<carpeta>`; la consola muestra el comando que la publica sin reprocesarlo todo: `run_preprocess.py --publish-staged "<esta carpeta>"`.
:::

::: see
El detalle de lo que hace cada etapa (limpieza del ruido, pirámide, ladrillos, seguimiento) está en la **documentación completa**, capítulos 4 a 8.
:::

# 16. Seguridad — contraseña y permisos

::: chapter-intro
- Cambiar la contraseña exige la **anterior**.
- Un cambio **desconecta todas sus demás sesiones**.
- La contraseña **nunca** se almacena en claro.
:::

![La pestaña Seguridad.](img-es/tab-security.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | **Cambiar la contraseña**: actual, nueva, confirmación. |
| 2 | **Almacenamiento seguro**: cómo se guarda. |
| 3 | **Permisos de archivos**: el estado, y [Reparar permisos]{.ui}. |
| 4 | [Cambiar contraseña]{.ui}. |
:::

## 16.1. Cambiar la contraseña

Rellene los tres campos y haga clic en [Cambiar contraseña]{.ui}. Hay que conocer la anterior: así se evita que alguien que encuentre su sesión abierta le deje fuera.

- **8 caracteres como mínimo** («Contraseña demasiado corta (mínimo 8 caracteres).»).
- Otros mensajes: «Las contraseñas no coinciden.», «La contraseña actual es incorrecta.», «Error al cambiar la contraseña.» y, al final, «Contraseña modificada ✓».
- Usted **sigue conectado**, pero **se cierran todas las demás sesiones**. Las contraseñas ya almacenadas se vuelven a convertir en huella con un coste mayor en la próxima conexión.

::: tip
Procure usar **12 caracteres o más**. Una frase fácil de recordar vale más que una palabra complicada: `microscopio-embrion-2026` es mucho más sólida que `M1cr0!`.
:::

## 16.2. Cómo se almacena la contraseña

- **Nunca en claro.** El servidor solo guarda una huella irreversible (PBKDF2 con sal). A partir de la huella no se puede llegar a la contraseña.
- **El archivo de credenciales nunca se sirve.** Aunque se teclee su dirección exacta, se obtiene un error.
- **Si se elimina el archivo**, el panel vuelve a proponer la creación de una contraseña: es la puerta de emergencia (anexo B).
- **La creación inicial nunca puede sobrescribir** una contraseña existente.
- **Los intentos repetidos se frenan** (§1.4) y las sesiones duran 8 horas.

## 16.3. Reparar los permisos

Útil en algunos alojamientos compartidos, donde el sitio funciona con una cuenta del sistema distinta de la del FTP: los archivos creados por el sitio pasan a ser ilegibles o no modificables. **Síntoma:** un guardado falla sin motivo aparente.

La línea de estado dice, por ejemplo, «PHP (www-data) ≠ propietario del sitio (…)» o «PHP se ejecuta como el propietario del sitio (…)». En el primer caso, haga clic en [Reparar permisos]{.ui}: la operación es inofensiva y vuelve a aplicar los derechos correctos (aviso «{n} entradas corregidas ({failed} fallos).»). Si quedan fallos, el mensaje nombra hasta **tres** de las rutas afectadas (seguidas de «…» si hay más): transmítalas al proveedor de alojamiento. Las reservas privadas del servidor (sesiones, contadores de intentos, bloqueos, secretos) reciben derechos reservados solo al propietario (`0700` para las carpetas, `0600` para los archivos): es intencionado. En un servidor Windows: «Host Windows: los permisos POSIX no se aplican.»: nada que hacer.

# 17. Documentación — las guías de la plataforma

::: chapter-intro
- Aquí encontrará **este documento** y todos los que se publiquen.
- Vienen del **repositorio del proyecto**: una guía corregida llega **sin actualizar el sitio**.
- **Su idioma** se elige de oficio.
:::

![La pestaña Documentación.](img-es/tab-docs.png){.shot width=88%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | [Actualizar]{.ui}: vuelve a leer la lista desde el repositorio. |
| 2 | Una **tarjeta por documento**, todos los idiomas y versiones juntos. |
| 3 | El **idioma** propuesto (el suyo se elige de oficio). |
| 4 | [Leer]{.ui}: abre el documento en el panel; al lado, [Descargar]{.ui}. |
| 5 | [Versiones anteriores]{.ui}. |
:::

## 17.1. De dónde vienen estos documentos

No de esta instalación: se publican en el repositorio y se recuperan al mostrar la pestaña. Si el servidor no puede contactar con GitHub, la lista no se muestra y un banner le dice por qué («No se puede contactar con GitHub para leer la lista de documentos.»); no es una avería del sitio, solo de esa lista. Otros mensajes: «Límite de la API de GitHub alcanzado. Reinténtelo en unos minutos.», «La carpeta DOCS/ todavía no existe en el repositorio.».

La lista se guarda en memoria **diez minutos**: un documento recién publicado puede tardar un momento en aparecer. [Actualizar]{.ui} fuerza la relectura. Tras un error de GitHub, el servidor reintenta al cabo de **un minuto** (**cinco minutos** si se alcanza el límite de GitHub) y, mientras tanto, sigue mostrando la última lista leída correctamente, si la tiene.

## 17.2. Elegir el idioma y leer

Los idiomas disponibles (Français, English, Nederlands, Español, Deutsch, Italiano, Português, Multilingüe) se muestran como botones. La elección se hace en este orden: **su idioma de interfaz**, si no **el inglés**, si no **Multilingüe**, si no el primero disponible: nunca una tarjeta vacía porque falte una traducción.

[Versiones anteriores]{.ui} despliega las ediciones antiguas: un documento corregido **no sustituye** al anterior, se añade. [Leer]{.ui} muestra el documento en el panel; [Nueva pestaña]{.ui} lo abre a tamaño grande y [Cerrar]{.ui} lo cierra.

::: note
**No todos los formatos se muestran.** PDF, imágenes (`png`, `jpg`) y texto (`txt`, `md`) se leen en el panel. Los demás (Word, hoja de cálculo, archivo comprimido) no tienen botón [Leer]{.ui}: se descargan. Es una decisión de seguridad.
:::

## 17.3. Publicar un documento

Reservado a la persona que gestiona el repositorio, pero conviene saberlo para pedir lo correcto. Un documento se publica depositando un archivo en la carpeta `DOCS/` del repositorio, con un nombre que sigue una regla estricta:

```
261007 - GUIDE-ADMIN - ES.pdf
└─┬──┘   └────┬────┘   └┬┘
  │           │         └── el idioma
  │           └──────────── el identificador del documento, el mismo de una versión a otra
  └──────────────────────── la fecha AAMMDD: es el número de versión
```

- **La fecha** ordena las versiones: la más reciente se propone y las demás siguen siendo accesibles. Esta guía, fechada el **2 de noviembre de 2026**, pasa a ser «la más reciente» frente a las ediciones de octubre de 2026.
- **El identificador** debe seguir siendo **idéntico** de una versión a otra; si no, el panel ve dos documentos distintos.
- Un archivo que no sigue la regla se **señala como ignorado** («Archivos ignorados (nombre no válido)») al pie de la pestaña: un error de tecleo se nota.

# Anexo A — Primera instalación

::: chapter-intro
- Solo afecta a la **primerísima puesta en marcha** de un sitio nuevo.
- Un asistente de **5 pasos**; solo el primero es obligatorio.
- La contraseña del paso 1 sirve también para las instalaciones de plugins del paso 5.
:::

Cuando no existe ninguna cuenta de administrador, abrir `admpan.html` activa la **Instalación guiada**. Una barra de 5 segmentos muestra el avance; abajo: [Atrás]{.ui}, [Omitir]{.ui}, [Siguiente]{.ui} (y luego [Finalizar]{.ui}). Si hace clic en [Omitir]{.ui}, el asistente termina de inmediato: los valores ya introducidos se conservan, **los pasos siguientes no se hacen** (por tanto, **no se instala ningún plugin** si omite antes del paso 5: hágalo en Plugins › Marketplace).

## Paso 1 — Cuenta de administrador

![Asistente, paso 1.](img-es/wizard-1-account.png){.shot width=75%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | La **progresión** (5 segmentos). |
| 2 | **Usuario** (`admin` por defecto). |
| 3 | **Nueva contraseña**: **8 caracteres como mínimo**. |
| 4 | **Confirmar contraseña**. |
| 5 | [Siguiente]{.ui}. |
:::

Es **el único paso obligatorio**. La creación es **exclusiva**: nunca puede sobrescribir una cuenta existente («Ya existe una contraseña. Recargue la página para iniciar sesión.»). La sesión se abre a continuación: no tiene que volver a conectarse. Errores: «Contraseña demasiado corta (mínimo 8 caracteres).», «Las contraseñas no coinciden.».

## Paso 2 — Identidad

![Asistente, paso 2.](img-es/wizard-2-identity.png){.shot width=75%}

::: legend
| n | qué es |
|-|----------------------|
| 1 | **Nombre de la instancia**. |
| 2 | **Organización (opcional)**. |
| 3 | **Objeto (singular)** y **Objeto (plural)**: la palabra que designa sus objetos de estudio. |
| 4 | [Omitir]{.ui}. |
:::

Modificable después en **Identidad** (capítulo 8).

## Paso 3 — Tema

![Asistente, paso 3.](img-es/wizard-3-theme.png){.shot width=75%}

Un **color de marca** entre seis (verde preseleccionado). Se puede afinar después en **Apariencia** (capítulo 9).

## Paso 4 — Textos

![Asistente, paso 4.](img-es/wizard-4-texts.png){.shot width=75%}

El **lema** y el **pie de página**. Modificables después en **Identidad**.

## Paso 5 — Plugins

:::::: cols-wide-right
::::: col
![Asistente, paso 5.](img-es/wizard-5-plugins.png){.shot width=100%}
:::::
::::: col
::: legend
| n | qué es |
|-|----------------------|
| 1 | El grupo **Renderizado** (los modos de renderizado). |
| 2 | El grupo **Canales**. |
| 3 | El grupo **Herramientas**. |
| 4 | El grupo **Studio** (Advanced Studio). |
| 5 | Un plugin recomendado, **ya marcado**. |
| 6 | [Finalizar]{.ui}. |
:::
:::::
::::::

La lista, agrupada en **Renderizado / Canales / Herramientas / Studio**, procede del catálogo firmado («Cargando el catálogo…»). Los plugins recomendados ya están **marcados**; desmarque los que no necesite. Un plugin incompatible aparece en gris «(incompatible)». Si el catálogo es inalcanzable: «Catálogo no disponible — podrá instalar plugins más tarde desde la pestaña Catálogo.»; hoy se trata de la pestaña **Plugins**, botón [Marketplace]{.ui}.

[Finalizar]{.ui} instala la selección («Instalando plugins…», «{n} plugin(s) instalado(s).») y abre el panel. **La contraseña del paso 1 autoriza estas instalaciones**: no se pide nada dos veces.

::: note
El asistente solo escribe la marca, el objeto, la organización, el pie de página y el tema elegido.
:::

# Anexo B — Si algo va mal

::: chapter-intro
- Casi todo se **deshace** con un botón «Restablecer» o «Reset».
- Una transferencia interrumpida **se reanuda** si vuelve a arrastrar la misma carpeta.
- Los mensajes «restauración automática realizada» **no piden nada**.
:::

### «He olvidado la contraseña de administrador»

Es **imposible** recuperarla: el servidor solo guarda una huella irreversible. La solución requiere acceso a los archivos del servidor (FTP, SFTP, gestor de archivos del proveedor de alojamiento):

::: steps
1. Elimine, o mejor **renombre**, el archivo `api/admin_credential.json`.
2. Vuelva a abrir `admpan.html`: reaparece el asistente de primera instalación.
3. Cree una contraseña nueva.
:::

**No se pierde nada más**: ni datasets, ni páginas, ni ajustes. Durante ese breve lapso, cualquiera que abriera la página podría crear la cuenta en su lugar: hágalo de una sola vez.

### «Demasiados intentos. Vuelva a intentarlo en N min.»

Tras 10 fallos en 15 minutos, el acceso queda bloqueado 15 minutos; el mensaje indica la espera restante en minutos. Espere y vuelva a intentarlo con la contraseña correcta. Detrás de un proxy, véase el §1.4.

### «He modificado algo y el sitio se ha roto»

| Pestaña | Cómo volver atrás |
|---|---|
| **Identidad** | [Restablecer]{.ui} |
| **Apariencia** | [Restablecer]{.ui} |
| **Páginas** | [Predet.]{.ui} en el editor y luego **Publicar** |
| **Aviso legal** | [Restablecer]{.ui} |
| **Tipos de datos** | [Nombres por defecto]{.ui} y luego [Guardar]{.ui} |
| **Datasets** | [↺ Restablecer]{.ui} (antes de haber guardado); el ojo se vuelve a conmutar |
| **Datasets** eliminado por error | Papelera (60 días): [Restaurar]{.ui} (§3.4) |
| **Actualizaciones de datos** | La cruz **cancelar**: el dataset queda como estaba |
| **Importar** | [Eliminar]{.ui} borra los archivos enviados (nunca un dataset publicado) |

### «Un conjunto de datos no aparece en la lista»

1. Mire los filtros: [Ocultos]{.ui} e [Importar]{.ui} esconden líneas; vuelva a [Todos]{.ui}.
2. Si viene de una **importación**: [Publicar]{.ui} y luego **active la visibilidad** (un dataset publicado desde Importar está oculto por defecto).
3. Compruebe que está en `DATA_WEB/3d/`, `DATA_WEB/2d/` o `DATA_WEB/live/` (nombres de carpeta obligatorios; renombrar un *tipo* solo cambia la visualización) y que su carpeta contiene un `metadata.json`.
4. Recargue la página. **No hay ningún catálogo que regenerar**.
5. Si lo eliminó desde el panel, búsquelo en la **Papelera** (§3.4).

En un alojamiento PHP, si la pestaña está totalmente vacía, es que la respuesta de la lista no se pudo leer: pida a la persona que gestiona el servidor que compruebe `api/datasets.php?action=list`.

### «⚠ Metadatos ilegibles» en una línea de Datasets

**Causa:** el archivo `metadata.json` de ese dataset está dañado, o aún se está copiando. Un clic no lo abre, y no se modifica nada. **Solución:** espere a que termine una copia en curso y recargue. Si la insignia sigue ahí, vuelva a copiar la carpeta en el servidor o reimpórtela (§3.2).

### «Mi importación se detuvo» / «Conexión perdida»

- **Conexión perdida**: nada que hacer, la transferencia se reanuda sola cuando vuelve la red.
- **Importación interrumpida** (pestaña cerrada, avería): **vuelva a arrastrar la misma carpeta**. Se reanuda al bloque exacto. Si no se reanuda, el servidor libera el espacio a los **7 días**.
- **Espacio en disco insuficiente**: libere espacio y vuelva a arrastrar.
- **Falla una validación** (`missing_pack`, `truncated_pack`…): vuelva a arrastrar la carpeta para reenviar lo que falta y luego [Verificar]{.ui} de nuevo.

### «La opción El servidor está en gris en Actualizaciones de datos»

El alojamiento no sabe leer o escribir WebP, no tiene NumPy (servidor Python) o zlib, o limita demasiado la memoria o el tiempo. La información emergente da el motivo. **Use [Este navegador]{.ui}**: no depende de las capacidades del servidor.

Un alojamiento **PHP** también hace todos los pasos desde la **1.101.0**. Si la información emergente dice «en este servidor, esta actualización se ejecuta en el navegador», la plataforma está incompleta o es antigua: actualícela (capítulo 14).

### «Aún no hay conversión en segundo plano»

**Causa:** ninguna tarea programada ha pasado por este alojamiento en los últimos 20 minutos. **Solución:** póngala en marcha (§5.11). Si ya existe, mire qué responde la dirección en el registro del servicio de cron:

| Respuesta | Qué significa | Qué hacer |
|---|---|---|
| `"ok":true` | El paso se hizo (`"busy":true`: otro paso ya estaba trabajando). | Nada: el recuadro lo dirá. |
| `403` · `bad_token` | La dirección se sustituyó o se olvidó, o se copió mal. | Cree una nueva dirección. |
| `503` · `not_installed` | La actualización de la plataforma está incompleta, o PHP conserva el código antiguo. | Vuelva a lanzar la actualización, o vea §14.6. |
| `500` · `run_failed` | El paso se cortó. `reason` dice por qué; `fate` dice si el dataset se reintentará (`retry`) o se aparta (`failed`). | Lea el recuadro de la pestaña (§5.11). |
| `500` · `internal_error` | Un error antes del trabajo. `reason` da las palabras del servidor. | Transmita `reason` a quien mantiene la plataforma. |

### «Conversión en segundo plano detenida»: un dataset apartado

**Causa:** un error, o dos cortes seguidos por parte del alojamiento (memoria, tiempo). Los demás datasets continúan. **Solución:** lea el motivo y luego [Reintentar en segundo plano]{.ui}. Si vuelve, convierta ese dataset en [Este navegador]{.ui}: las unidades ya hechas se conservan. Para pedir ayuda, adjunte el texto de **Detalles técnicos** (§5.11).

### «Call to undefined function link()» (u otra función)

**Causa:** algunos alojamientos desactivan funciones de PHP (`link`, `chmod`, `set_time_limit`…). Antes de la **1.101.3**, la conversión se detenía en el último paso. **Solución:** actualice la plataforma (capítulo 14) y luego [Reintentar en segundo plano]{.ui} o [Actualizar]{.ui}: solo se rehace el último paso.

### Integridad de datos dice «v4», pero no se propone nada en Actualizaciones de datos

**Causa:** lo más frecuente, el resultado mostrado es anterior a la conversión. **Solución:** vuelva a la pestaña, la fila se relee sola (§7.3), o pulse [Repetir]{.ui}. Si el dataset figura en **Por revisar** (§5.3), es que tiene un problema: el motivo está escrito al lado.

### «Mi dirección ha sido bloqueada por el proveedor de alojamiento durante una actualización de datos»

Deje **una sola pestaña** abierta, no relance en bucle y espere: el regulador de red reduce el ritmo solo (6 peticiones en vuelo como máximo) y reanuda. Si el bloqueo persiste, contacte con el proveedor de alojamiento.

### «Mi dirección ha sido bloqueada al abrir el visor»

**Causa:** la versión **1.87.0** de la plataforma enviaba una ráfaga de peticiones al abrir el visor (247 para un volumen 3D), que un proveedor que bloquea los picos toma por un ataque. **Solución:** actualice la plataforma a la **1.87.1 o posterior** (capítulo 14): los archivos de los plugins quedan entonces en el navegador una semana, se piden de seis en seis como máximo, y los del Studio solo en su primera apertura. Una segunda visita ya no pide ningún archivo de plugin. Si su dirección sigue bloqueada, pida al proveedor que la desbloquee.

### «El servidor ejecuta un código más antiguo que sus archivos»

**Causa:** tras una actualización o un envío por SFTP, el servidor conserva el código antiguo en memoria. Se rechazan las instalaciones de plugins mientras dure. **Solución:** siga el remedio que muestra el banner de la pestaña Actualizaciones (§14.6).

### «El servidor no puede bloquear el archivo de registro de esta actualización»

O «El servidor no pudo bloquear esta actualización…». **Causa:** el servidor no puede crear el bloqueo de la actualización de datos en `uploads/migrations/`, por falta de permisos de escritura o porque una **carpeta** ocupa el lugar del archivo `<…>.lock`. Por seguridad, la actualización no arranca sin bloqueo. **Solución:** retire esa carpeta si existe, o ejecute **Seguridad › [Reparar permisos]{.ui}** (§16.3), y luego [Reintentar]{.ui} (§5.9).

### «Una función ha desaparecido del visor»

Mire la pestaña **Plugins**: lo más probable es que el plugin esté desactivado, o que haya pasado a **no fiable** tras una modificación de sus archivos (§12.5). En la vista previa de Datasets, los plugins «solo página» no están: es normal (§12.7).

### «Un guardado falla sin mensaje claro»

Pruebe **Seguridad › [Reparar permisos]{.ui}** (§16.3): es la causa más frecuente en los alojamientos compartidos.

### «Mi plugin enviado en .zip, o de otro marketplace, no hace nada»

**Causa:** espera su aprobación: lleva la etiqueta **no fiable**. **Solución:** apruébelo en la pestaña **Plugins** (§12.5) y recargue el visor.

### «Cambio pendiente» en Actualizaciones

**Causa:** el sitio cambió de origen, pero la reinstalación no terminó. **Solución:** [Reinstalar ahora]{.ui}, o [Cancelar el cambio]{.ui} si se propone el botón (§14.7).

### «El servidor Python se detuvo durante la actualización»

**Causa:** en un servidor **Python** que se quedó en una versión de la 1.42.5 a la 1.98.1, la actualización con un clic no podía terminar: el servidor se detenía, o volvía a la versión antigua. **Solución:** relance `dev_server.py` y luego haga instalar **una vez a mano** los archivos de una versión 1.98.2 o posterior. Después, cada actualización se hace con un clic. Los alojamientos PHP no están afectados.

### «La actualización ha fallado»

Si el mensaje dice «restauración automática realizada», **no hay nada que hacer**: el sitio ha vuelto a su versión anterior. Inténtelo de nuevo más tarde, o comunique el mensaje de error.

### «El panel es ilegible / los menús desplegables están en blanco sobre blanco»

Haga una **recarga forzada**: <kbd>Ctrl</kbd> + <kbd>Mayús</kbd> + <kbd>R</kbd> (Windows) o <kbd>Cmd</kbd> + <kbd>Mayús</kbd> + <kbd>R</kbd> (Mac). El navegador a veces conserva archivos antiguos en memoria.

### «La vista Avanzada no aparece en el Studio»

**Causas posibles:** el plugin **Advanced Studio** no está instalado o está desactivado (pestaña Plugins); la plataforma es anterior a la **1.88.0** (el marketplace lo marca `incompatible`); el Studio está abierto sobre una **fotografía 2D**, en un panel de *Comparar* o en la vista previa de Datasets, donde ese plugin no se carga (§12.7). **Botón [Avanzado]{.ui} presente pero en gris:** la figura no es un corte alineado con un eje (plano oblicuo), es una figura de *Comparar*, o es un corte de una serie estabilizada; una información emergente da el motivo. **Solución:** instale o active el plugin, actualice la plataforma, o abra la figura desde el visor en página completa, con un corte XY, XZ o YZ o el explorador de pila Z.

### «Este archivo no se puede importar. No se escribió nada.» (Importar / exportar páginas)

**Causa:** el archivo de páginas procede de una plataforma **más reciente** que este sitio, usa un formato de archivo más reciente, o es ilegible. La lista de comprobación dice cuál («… actualice primero este sitio.»). **Solución:** actualice este sitio (capítulo 14) y vuelva a importar (§10.12). Si solo están bloqueadas algunas páginas, las demás se pueden importar.

### «No se pudo cargar esta pestaña. Recargue la página.»

**Causa:** el código de la pestaña no se pudo cargar o se detuvo al abrirse (por ejemplo, tras un corte de red). **Solución:** pulse [Reintentar]{.ui} en la parte superior de la pestaña; si el mensaje vuelve, haga una recarga forzada (entrada anterior).

### «Su sesión cambió en otra pestaña. Recargue esta página e inténtelo de nuevo.»

**Causa:** volvió a iniciar sesión en otra pestaña del navegador; esta conserva un token de seguridad caducado, y el nuevo intento automático no bastó (§2.3). **Solución:** recargue la página y vuelva a hacer la modificación.

### «La propia comprobación ha fallado» (Integridad de datos)

El servidor no pudo terminar la comprobación de ese dataset; el detalle dice por qué. Si indica **HTTP 5xx** o una respuesta vacía, el alojamiento cortó la petición (límite de tiempo o de memoria). Si indica un error de PHP, es el propio límite de memoria o de tiempo de PHP. En ambos casos, use [Volver a comprobar]{.ui} **solo en ese dataset**; si persiste, pida a la persona que gestiona el alojamiento que suba `memory_limit` y `max_execution_time`. Si el detalle es **HTTP 401**, la sesión ha caducado: vuelva a iniciar sesión.

### «Error» en una actualización de datos que se reanudaba sola

Causa: el fallo se repitió cinco veces seguidas sin que se terminara una sola unidad nueva (un trabajador caído, una unidad que no avanza, un enlace perdido). Lea la causa mostrada y pulse [Reintentar]{.ui}. Si dice que el servidor no puede convertir una unidad dentro de su límite de tiempo, no se reintenta sola: use [Este navegador]{.ui} (§5.9).

### «En otra pestaña» en Actualizaciones de datos

Causa: otra pestaña de **este mismo navegador** está actualizando ese dataset, y dos pestañas no deben hacer el mismo trabajo. Siga la actualización en esa pestaña, o ciérrela: la actualización queda en pausa y se reanuda con [Reanudar]{.ui}. No se pierde nada.

### «No se pudo guardar» con «HTTP 403» (Tipos de datos, Identidad)

Causa: la sesión ha caducado, o la página se abrió con otra sesión (el token de seguridad del formulario ya no es válido). Recargue la página, vuelva a iniciar sesión y guarde de nuevo.

### «Veo la imagen comprimida y quiero medir»

Causa: la visualización usa WebP calidad 30 en el formato 6, y las calidades comprimidas en el formato 5. Las **exportaciones** leen siempre los datos sin pérdida, en la resolución que se ve. Las **medidas** se toman sobre la imagen mostrada: su precisión es la del vóxel del nivel mostrado. Para ver la imagen sin compresión, desactive [Carga rápida]{.ui} (formato 6) o elija **Exacta** (formato 5). Véase §3.3.

### «Se muestra un nivel más grueso que el que elegí»

Causa: la memoria de la tarjeta gráfica no admite el nivel elegido. El visor muestra el siguiente nivel más grueso y lo indica en el resumen («Mostrado en … : la GPU no admite …»). Es un comportamiento normal y previsto (§3.3).

# Anexo C — Pequeño glosario

::: chapter-intro
- Las palabras técnicas que aparecen en esta guía, **en una línea cada una**.
- Ordenadas por tema: datos, extensiones, páginas, seguridad.
:::

### Los datos

| Término | Qué significa aquí |
|---|---|
| **Canal** | Un marcaje fluorescente (DAPI, GFP, Pecam1…). Un conjunto de datos suele contener varios, superpuestos. |
| **Vóxel** | El equivalente de un píxel en tres dimensiones. Su tamaño real lo da la calibración (§3.6). |
| **Ladrillo (brick)** | Un pequeño cubo de volumen (64×64×64 vóxeles, o 66³ con borde en los formatos 4, 5 y 6). El sitio los carga bajo demanda para mostrar volúmenes de varios gigabytes sin descargarlo todo. |
| **LOD** | *Level of Detail*: varias resoluciones del mismo volumen. El sitio muestra primero una versión gruesa y luego afina. |
| **Tipo de conjunto de datos** | Una de las tres categorías: `3d` (volumen fijo), `2d` (fotografía calibrada), `live` (serie temporal 4D, con el seguimiento de sus células si lo hay). Son las carpetas del servidor; el nombre que ve el público se ajusta en **Tipos de datos** (capítulo 6). |
| **Formato de datos** (`formatVersion`) | El «nivel de acondicionamiento» de un dataset publicado, de 1 a 6 (actual: 6). Se lleva al día en **Actualizaciones de datos**. |
| **Planos** (`planes/`) | Formato 2: una copia del nivel nativo **plano a plano** (PNG sin pérdida), para cortes XY rápidos en el Studio. |
| **Proyecciones de capa** (`mips/`) | Formato 3: la proyección máxima de cada capa de 64 planos, para figuras z-stack rápidas. |
| **Pirámide de ladrillos v3** | Formato 4: ladrillos 66³ con borde de un vóxel, niveles reducidos también en Z, `index.bin`. Aporta el filtrado sin costuras. |
| **Matriz (formato 5)** | Formato 5: el mismo volumen a varias resoluciones (se conservan todos los cortes) y en cinco compresiones (sin pérdidas, ±2, ±4, ligera, muy ligera), más copias para cortes rápidos. El visitante elige su casilla en una tabla; las exportaciones siguen sin pérdidas; las medidas se toman sobre la imagen mostrada. |
| **Formato 6 (WebP Q30)** | El formato actual: cada nivel se guarda **dos veces**, sin pérdida (para exportaciones y descargas) y en WebP calidad 30 (para lo que se muestra). Sustituye a las cinco compresiones del formato 5. |
| **Q30** | WebP de calidad 30: la versión comprimida que el visor muestra en el formato 6. Las exportaciones no la usan. Las medidas se toman sobre la imagen mostrada, que con **Carga rápida** activada es esta versión. |
| **Carga rápida** | Casilla bajo la lista de resoluciones (formato 6). Activada, el visor carga los niveles en Q30; desactivada, los carga sin pérdida (descargas más grandes). La elección se recuerda en cada navegador. |
| **Nivel sin pérdida** | El nivel tal como se adquirió. Es el que leen las exportaciones en la resolución que se ve. |
| **Presupuesto GPU** | La memoria de la tarjeta gráfica que el visor se permite ocupar. Lo calcula el visor solo (véase §3.3); ya no se elige a mano. |
| **Lado de la muestra** | Ajuste que dice si el archivo muestra la muestra vista desde arriba («al derecho») o desde abajo («al revés»). |
| **Vista por defecto** | La pose en la que se abre un dataset, guardada desde la vista previa. |
| **Rango temporal visible** | En una serie Live, el primer y el último punto temporal a los que puede llegar el visitante en la línea de tiempo del visor. Nunca recorta los datos: las descargas y las exportaciones conservan toda la serie (§3.6). |

### Las transferencias y las actualizaciones de datos

| Término | Qué significa aquí |
|---|---|
| **Staging / importación pendiente** | La zona privada donde llegan los archivos de una importación, nunca servida por URL, antes de su clic en [Publicar]{.ui}. |
| **Ejecutor** | Quien hace el cálculo de una actualización de datos: **este navegador** o **el servidor**. Cada uno tiene su cola. |
| **Segundo plano** | La cola de datasets que el servidor convierte solo, con la página cerrada (§5.11). |
| **Tarea programada (cron)** | Una cita regular: el alojamiento, o un servicio en línea, dispara una acción cada pocos minutos. |
| **Regulador de red** | La salvaguarda que limita el número de peticiones enviadas al proveedor de alojamiento (6 en vuelo, de 4 a 6 por segundo) para evitar que bloquee su dirección. |
| **Registro** | El cuaderno que lleva el servidor de lo que ya ha llegado o se ha convertido: permite **reanudar** en el punto exacto. |

### El panel

| Término | Qué significa aquí |
|---|---|
| **Almacenamiento** | Pestaña que muestra qué ocupa el disco del sitio (datos publicados, importaciones y papelera, programa, otros archivos) y cuánto queda libre (capítulo 7). |
| **Integridad de datos** | Pestaña de solo lectura que comprueba que cada dataset tiene todos sus archivos, sin sobrantes, y que está en el último formato (capítulo 7). |
| **Papelera** | Donde van los datasets eliminados: se conservan 60 días y pueden restaurarse (§3.4). |
| **En otra pestaña** | Estado de un dataset que se actualiza en otra pestaña del mismo navegador: se sigue allí, y no se procesa dos veces. |

### Las extensiones, las páginas, la seguridad

| Término | Qué significa aquí |
|---|---|
| **Plugin** | Un módulo que añade una función al visor (§12.1). |
| **Marketplace** | La tienda de plugins, en la pestaña Plugins. La oficial está firmada; puede añadir otras (capítulo 13). |
| **Fork** | Una versión de la plataforma modificada y publicada por otra persona, que el sitio puede seguir en lugar del repositorio oficial (§14.7). |
| **Edición** | La familia de una versión o de un plugin: oficial, o la de un fork (§14.7). |
| **Núcleo congelado** | Las partes de la plataforma que un fork no debe modificar: actualizaciones, firmas, control de plugins, seguridad. |
| **Sandbox (entorno aislado)** | Un modo de ejecución aislado: el plugin funciona, pero no puede acceder al resto de la página. |
| **Vista del Studio** (emplazamiento `studio`) | El cuarto emplazamiento de plugin: una vista más en el Studio de figura. Hoy solo hay una, la vista Avanzada de Advanced Studio (§12.8). |
| **Vista Avanzada** | La vista de tipo ImageJ / Fiji del Studio, aportada por Advanced Studio. Trabaja sobre una copia en el navegador del visitante. |
| **Gráficos** (plugin Graphs) | La herramienta que traza en directo los datos mostrados (intensidades, colocalización, seguimiento), también en *Comparar* (§12.8). |
| **Código obsoleto** (banner) | El servidor sigue ejecutando el código antiguo aunque sus archivos son más recientes. Se señala en la parte superior de la pestaña Actualizaciones (§14.6). |
| **Opcache** | La copia compilada que PHP guarda de cada archivo para ir más rápido; puede retrasar que se tenga en cuenta una actualización (§14.6). |
| **Huella** | Una firma del contenido exacto de un archivo: si el archivo cambia un solo carácter, la huella cambia. |
| **Slug** | La dirección corta de una página (`protocolos` en `page.html?slug=protocolos`). |
| **Sección / Columna / Elemento** | Los tres niveles de construcción de una página (§10.5). |
| **Borrador** | Una versión guardada pero **aún no visible** para el público. |
| **Versión de página** | Una copia guardada de una página, conservada en su historial (50 como máximo por página). Se puede reactivar; antes se toma una copia de seguridad «Antes de la activación» (§10.10). |
| **Importación / exportación de páginas** | La pestaña que guarda páginas en un archivo y las vuelve a importar, en este sitio o en otro, tras una comprobación (§10.9). |
| **SEO** | Los textos que muestran los buscadores y las redes sociales. |

---

*Documento escrito para la versión **1.101.3** de la plataforma (pipeline 0.23.3, formato de datos 6). Las capturas de pantalla muestran un conjunto de datos de demostración (embriones sintéticos); los colores pueden diferir si se ha modificado el tema.*
