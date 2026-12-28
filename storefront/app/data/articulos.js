/**
 * MORIAH — Blog "Notas de café".
 *
 * Para publicar un artículo nuevo: agrega un objeto AL INICIO de `ARTICULOS`
 * (el más reciente va primero) y haz deploy. No hace falta tocar nada más:
 * la sección del home, /blog, la página del artículo y el sitemap se
 * alimentan de este arreglo.
 *
 * Campos:
 *  - handle:    URL del artículo (/blog/<handle>). Minúsculas y guiones, único.
 *  - title:     título (también <title> y H1).
 *  - excerpt:   resumen de 1–2 frases (tarjetas, meta description).
 *  - category:  etiqueta corta ("Preparación", "Origen", "Guía").
 *  - date:      fecha ISO 'YYYY-MM-DD'.
 *  - minutes:   minutos de lectura aproximados.
 *  - img:       imagen de portada (ruta en /public/images).
 *  - cta:       opcional, {texto, boton, url} para el botón al final.
 *  - body:      bloques de contenido, en orden:
 *      {type: 'p',  text}            párrafo
 *      {type: 'h2', text}            subtítulo
 *      {type: 'h3', text}            subtítulo menor (preguntas frecuentes)
 *      {type: 'ul', items: [...]}    lista con viñetas
 *      {type: 'ol', items: [...]}    lista numerada
 *      {type: 'quote', text}         cita destacada
 *
 * En párrafos y listas se pueden poner enlaces así: [texto](/ruta o https://...).
 *
 * Tip de contenido: escribe cosas que sirvan de verdad (recetas, guías,
 * explicaciones). Evita promesas de salud o afirmaciones que no puedas
 * respaldar.
 */
export const ARTICULOS = [
  {
    handle: "cafe-de-especialidad-barranquilla",
    title: "Café de especialidad en Barranquilla: una marca que nace aquí",
    excerpt: "Moriah es una marca de café de especialidad que nace en Barranquilla, con cafés de Huila y Santander. Cómo elegirlo, prepararlo en clima cálido y pedirlo.",
    category: "Guía",
    date: '2026-12-28',
    minutes: 3,
    img: "/images/origen-taza.webp",
    cta: {texto: 'Pide tu café en Barranquilla', boton: 'Ver nuestros cafés', url: '/collections/cafes'},
    body: [
      {type: 'p', text: "Moriah es una marca de café de especialidad que surge en Barranquilla. Trabajamos cafés de Huila y Santander, y aquí en la ciudad puedes pedirlo para recibirlo en casa."},
      {type: 'h2', text: "De Barranquilla, con café de Huila y Santander"},
      {type: 'p', text: "En Barranquilla no crece café, pero sí se toma, y mucho. Moriah nace aquí con una idea sencilla: un café para el alma, con origen claro, para que sepas qué hay en tu taza."},
      {type: 'h2', text: "Cómo reconocer un café de especialidad"},
      {
        type: 'ul',
        items: [
          "El empaque dice de dónde viene: región y, ojalá, finca.",
          "Nombra la variedad.",
          "Indica el proceso, por ejemplo lavado o natural.",
          "Describe las notas que puedes encontrar en la taza.",
        ],
      },
      {type: 'h2', text: "Qué café probar"},
      {type: 'p', text: "Estos tres son de Pitalito, Huila:"},
      {
        type: 'ul',
        items: [
          "[Caturra](/products/caturra): mandarina, panela y chocolate.",
          "[Bourbon Rosado](/products/bourbon-rosado): flores blancas, durazno, frutos amarillos y azúcar de caña.",
          "[Geisha](/products/geisha): jazmín, té verde, mandarina y miel ligera.",
        ],
      },
      {type: 'p', text: "Los tres son de proceso lavado. Si quieres compararlos, el [kit Tres Variedades](/products/kit-tres-origenes) trae una bolsa de 250 g de cada uno, en grano, por $148.000 con envío gratis."},
      {type: 'h2', text: "Para el calor: café frío en casa"},
      {
        type: 'ol',
        items: [
          "Mezcla 80 g de café de molienda gruesa con 1 litro de agua fría.",
          "Déjalo tapado en la nevera entre 12 y 16 horas.",
          "Cuélalo con un filtro de papel o de tela.",
          "Sírvelo con hielo, solo o rebajado con agua o leche a tu gusto.",
        ],
      },
      {type: 'p', text: "Guárdalo en la nevera y tómalo en los dos días siguientes."},
      {type: 'h2', text: "Envíos en Barranquilla y alrededores"},
      {type: 'p', text: "El envío a Barranquilla cuesta $6.000. A Soledad, Malambo, Galapa y Puerto Colombia cuesta $12.000. Es gratis en pedidos desde $100.000, antes de descuentos."},
      {type: 'h2', text: "Preguntas frecuentes"},
      {type: 'h3', text: "¿Moriah es una marca de Barranquilla?"},
      {type: 'p', text: "Sí. La marca surge en Barranquilla y trabaja con cafés de Huila y Santander."},
      {type: 'h3', text: "¿Cuánto cuesta el envío en Barranquilla?"},
      {type: 'p', text: "$6.000, y es gratis desde $100.000."},
      {type: 'h3', text: "¿Cómo pago?"},
      {type: 'p', text: "Con Nequi, PSE o tarjeta."},
      {type: 'p', text: "Mira todos los [cafés de Moriah](/collections/cafes)."},
    ],
  },
  {
    handle: "cafe-para-regalo",
    title: "Café para regalo: cómo elegir sin equivocarte",
    excerpt: "Qué café regalar según la persona: si tiene molino, cómo lo prepara y qué sabores le gustan. Con un ejemplo de kit de tres variedades de Huila.",
    category: "Guía",
    date: '2026-12-28',
    minutes: 3,
    img: "/images/kit-tres-origenes.webp",
    cta: {texto: '¿Buscas un café para regalar?', boton: 'Ver el kit', url: '/products/kit-tres-origenes'},
    body: [
      {type: 'p', text: "Para acertar con un café de regalo, averigua tres cosas: si la persona tiene molino, cómo prepara el café y qué sabores le gustan. Con eso ya sabes si comprar grano o molido y si conviene una sola bolsa o un kit para comparar."},
      {type: 'p', text: "No hace falta saber de catación. Basta con mirar su cocina."},
      {type: 'h2', text: "Primero, el molino"},
      {type: 'p', text: "El café en grano conserva mejor el aroma, pero sin molino se queda en la bolsa. Si no ves uno en la casa y no puedes preguntar, busca café molido para su método, o regala el molino junto con el café."},
      {type: 'h2', text: "Después, cómo lo prepara"},
      {
        type: 'ul',
        items: [
          "Prensa francesa: molienda gruesa.",
          "Chemex: molienda media-gruesa.",
          "V60 o cafetera de goteo: molienda media.",
          "Aeropress: molienda de fina a media-fina.",
          "Espresso: molienda fina.",
        ],
      },
      {type: 'p', text: "Hay más detalle en la [guía de molienda](/blog/molienda-del-cafe-guia-rapida)."},
      {type: 'h2', text: "Qué sabores le gustan"},
      {
        type: 'ul',
        items: [
          "Si le gusta el chocolate y la panela, busca un café con esas notas, como el [Caturra](/products/caturra), que además tiene mandarina.",
          "Si prefiere la fruta, el [Bourbon Rosado](/products/bourbon-rosado) tiene durazno y frutos amarillos, con flores blancas y azúcar de caña.",
          "Si toma té o le gusta lo floral, el [Geisha](/products/geisha) tiene jazmín, té verde, mandarina y miel ligera.",
        ],
      },
      {type: 'h2', text: "¿Una bolsa o un kit?"},
      {type: 'p', text: "Una bolsa funciona cuando ya sabes qué le gusta. El kit sirve cuando no estás seguro, o cuando quieres regalar también el rato de probar y comparar."},
      {type: 'p', text: "El [kit Tres Variedades de Moriah](/products/kit-tres-origenes) trae Bourbon Rosado, Caturra y Geisha de Pitalito, Huila, en tres bolsas de 250 g en grano. Cuesta $148.000 con envío gratis. Como viene en grano, es para alguien que tenga molino."},
      {type: 'h2', text: "Qué revisar antes de comprar cualquier kit"},
      {
        type: 'ul',
        items: [
          "Los gramos totales. Dos kits de precio parecido pueden traer cantidades muy distintas.",
          "Si es grano o molido.",
          "El origen de cada café.",
          "Las notas de cada uno. Si las tres bolsas prometen lo mismo, la comparación dice poco.",
          "El tiempo de entrega.",
        ],
      },
      {type: 'h2', text: "Para que llegue a tiempo"},
      {type: 'p', text: "Compra con margen sobre la fecha. En Moriah, los envíos a Bogotá toman de 2 a 3 días hábiles y al resto del país de 3 a 5. Los fines de semana y festivos no cuentan."},
      {type: 'p', text: "Quien lo recibe puede guardarlo cerrado en un lugar fresco, seco y sin luz. Una vez abierta cada bolsa, lo mejor es consumirla dentro de los 30 días. Por eso, con tres bolsas, conviene abrirlas de a una si no van a hacer la comparación. Aquí está la [guía para guardar el café en casa](/blog/como-guardar-tu-cafe-en-casa)."},
      {type: 'h2', text: "Preguntas frecuentes"},
      {type: 'h3', text: "¿Qué le puedo regalar a alguien a quien le gusta el café?"},
      {type: 'p', text: "Un café con origen claro que pueda preparar con lo que ya tiene. Si tiene molino y le gusta probar, un kit de varias variedades."},
      {type: 'h3', text: "¿Es mejor regalar café en grano o molido?"},
      {type: 'p', text: "En grano si tiene molino. Molido si no, ajustado a su método."},
      {type: 'h3', text: "¿Cómo acompaño el regalo?"},
      {type: 'p', text: "Con una nota corta que diga por qué lo elegiste, o con una invitación a tomar la primera taza juntos."},
      {type: 'p', text: "Si ya sabes que tiene molino, puedes ver el [kit de café para regalo](/products/kit-tres-origenes)."},
    ],
  },
  {
    handle: "cafe-bourbon-rosado",
    title: "Café Bourbon Rosado: qué es, a qué sabe y cuánto cuesta",
    excerpt: "Qué es el café Bourbon Rosado, de dónde viene, qué notas tiene y cuánto cuesta. Cómo prepararlo en casa y qué revisar antes de comprarlo.",
    category: "Origen",
    date: '2026-12-28',
    minutes: 4,
    img: "/images/cafe-bourbon-rosado.webp",
    cta: {texto: 'Prueba nuestro Bourbon Rosado', boton: 'Comprar Bourbon Rosado', url: '/products/bourbon-rosado'},
    body: [
      {type: 'p', text: "El café Bourbon Rosado es una variedad de arábica cuyas cerezas maduran en un tono rosado, entre salmón y naranja, en lugar del rojo más común. En taza se le reconoce por sus notas florales y de fruta, un dulzor claro y una acidez viva."},
      {type: 'p', text: "Se cultiva en Colombia, y el sur del Huila es una de las zonas que más se asocian con su nombre."},
      {type: 'h2', text: "De dónde viene el Bourbon Rosado"},
      {type: 'p', text: "El nombre hace pensar en un Bourbon, y durante años se explicó como un cruce natural entre Bourbon rojo y Bourbon amarillo. Hoy esa historia está en duda. En 2023, el importador Café Imports publicó análisis genéticos según los cuales la planta procedería de una variedad autóctona de Etiopía. El punto no está cerrado, como explica [este reportaje de Perfect Daily Grind](https://perfectdailygrind.com/es/2023/12/05/bourbon-rosado-nuevo-favorito-cafes-especiales/)."},
      {type: 'p', text: "Sobre su llegada a Colombia también hay relatos. En ese mismo reportaje, un caficultor cuenta que en su zona creen que se originó en el sur del Huila y que apareció en los años ochenta en San Adolfo, municipio de Acevedo. Es un testimonio, no un registro comprobado."},
      {type: 'h2', text: "A qué sabe"},
      {type: 'p', text: "No hay un solo Bourbon. Existe el rojo, el amarillo, el naranja y el rosado, y dos bolsas que digan \"Bourbon Rosado\" pueden saber muy distinto. Influyen la finca donde crece, la altura, el clima, el momento en que se recoge la cereza, el proceso y el tueste. Por eso conviene leer las notas de cada café y no quedarse con el nombre de la variedad."},
      {type: 'p', text: "En Moriah, nuestro [Bourbon Rosado](/products/bourbon-rosado) viene de Pitalito, Huila, crece a 1.680 metros y es de proceso lavado, que suele dar una taza limpia. Este es su perfil:"},
      {
        type: 'ul',
        items: [
          "Notas: flores blancas, durazno, frutos amarillos y azúcar de caña.",
          "Cuerpo: ligero y sedoso.",
          "Acidez: brillante.",
        ],
      },
      {type: 'p', text: "Acidez no quiere decir sabor agrio. En café se llama así a esa sensación fresca, parecida a la de una fruta madura. El cuerpo es el peso que sientes en la boca, y aquí es más cercano al de un té que al de un chocolate caliente."},
      {type: 'h2', text: "Cómo prepararlo en casa"},
      {type: 'p', text: "Un método filtrado, como [V60](/blog/como-preparar-cafe-en-v60) o [Chemex](/blog/como-preparar-cafe-en-chemex), deja una taza limpia y permite distinguir las notas. Si te gusta con más peso, prueba la [prensa francesa](/blog/como-preparar-cafe-en-prensa-francesa)."},
      {type: 'p', text: "Un punto de partida:"},
      {
        type: 'ol',
        items: [
          "Pesa 16 g de café para 250 ml de agua (proporción cercana a 1:16).",
          "Calienta el agua entre 92 y 96 °C. Si no tienes termómetro, déjala reposar un momento después de hervir.",
          "Muele justo antes de preparar, con molienda media para V60, un poco más gruesa para Chemex y gruesa para prensa.",
          "Prueba la taza caliente y otra vez tibia.",
        ],
      },
      {type: 'p', text: "Si sabe agrio o aguado, muele más fino. Si sabe amargo o deja la boca seca, muele más grueso. En la [guía de molienda](/blog/molienda-del-cafe-guia-rapida) está el detalle por método."},
      {type: 'h2', text: "Cuánto cuesta el café Bourbon Rosado"},
      {type: 'p', text: "El Bourbon Rosado de Moriah cuesta $45.000 la bolsa de 250 g (precio a diciembre de 2026). Eso es $18.000 por cada 100 g. Con la proporción de arriba, una bolsa rinde unas 16 tazas de 250 ml."},
      {type: 'p', text: "En el mercado vas a encontrar precios distintos. Para compararlos, mira el precio por 100 g y no el de la bolsa, porque los tamaños cambian."},
      {type: 'h2', text: "Qué revisar antes de comprarlo"},
      {
        type: 'ul',
        items: [
          "Origen: que diga región y, si es posible, finca.",
          "Proceso: lavado, natural u otro. Cambia bastante el sabor.",
          "Notas de cata del lote.",
          "Presentación: grano o molido, según si tienes molino.",
        ],
      },
      {type: 'h2', text: "Preguntas frecuentes"},
      {type: 'h3', text: "¿Qué es el café Bourbon Rosado?"},
      {type: 'p', text: "Es una variedad de arábica de cereza rosada, apreciada en el café de especialidad por su perfil floral y frutal. A pesar del nombre, su parentesco con el Bourbon está en discusión."},
      {type: 'h3', text: "¿Qué notas tiene?"},
      {type: 'p', text: "Depende del lote. El de Moriah tiene flores blancas, durazno, frutos amarillos y azúcar de caña."},
      {type: 'h3', text: "¿Es un café fuerte?"},
      {type: 'p', text: "El de Moriah es de cuerpo ligero y acidez brillante. Si buscas una taza pesada y amarga, no es lo que vas a encontrar."},
      {type: 'h3', text: "¿Cuánto cuesta?"},
      {type: 'p', text: "El de Moriah, $45.000 por 250 g."},
      {type: 'p', text: "Si quieres probarlo, está en la [ficha del Bourbon Rosado](/products/bourbon-rosado). Si prefieres ponerlo al lado de otras dos variedades, mira el [kit de tres variedades](/products/kit-tres-origenes)."},
    ],
  },
  {
    handle: 'como-preparar-cafe-en-v60',
    title: 'Cómo preparar café en V60: filtrado manual paso a paso',
    excerpt:
      'Una taza limpia en 3 minutos con 15 g de café y 250 ml de agua. La receta base para empezar y ajustar a tu gusto.',
    category: 'Preparación',
    date: '2026-10-03',
    minutes: 4,
    img: '/images/blog-como-preparar-cafe-en-v60.webp',
    body: [
      {
        type: 'p',
        text: 'El filtrado manual con V60 te da control sobre cada vertido y una taza limpia y brillante. Esta es la receta base: pocas medidas y tres minutos.',
      },
      {type: 'h2', text: 'Lo que necesitas'},
      {
        type: 'ul',
        items: [
          '15 g de café, molienda media.',
          '250 ml de agua a 93 °C.',
          'Un dripper V60 y un filtro de papel V60.',
          'Balanza y temporizador.',
        ],
      },
      {type: 'h2', text: 'Paso a paso'},
      {
        type: 'ol',
        items: [
          'Preparar: coloca el filtro en el dripper y enjuágalo sobre la taza con agua caliente.',
          'Bloom: añade 15 g de café y vierte el doble en agua (30 ml). Espera 30 segundos.',
          'Primer vertido: vierte en espiral hasta los 130 ml totales.',
          'Segundo vertido: cuando el nivel baje, continúa hasta 250 ml en movimientos constantes.',
          'Disfrutar: retira el dripper en cuanto el café deje de gotear. Sirve y disfruta.',
        ],
      },
      {type: 'h2', text: 'Cómo ajustar tu taza'},
      {
        type: 'p',
        text: 'Si te sabe agria o aguada, muele un poco más fino. Si te sabe amarga o seca, muele un poco más grueso. Cambia una sola cosa a la vez y anota el resultado.',
      },
    ],
  },
  {
    handle: 'como-preparar-cafe-en-aeropress',
    title: 'Cómo preparar café en Aeropress: receta paso a paso',
    excerpt:
      'Un método rápido que prepara una taza limpia en unos 3 minutos, con café molido fino y el Aeropress en posición invertida.',
    category: 'Preparación',
    date: '2026-10-02',
    minutes: 4,
    img: '/images/blog-como-preparar-cafe-en-aeropress.webp',
    body: [
      {
        type: 'p',
        text: 'El Aeropress es rápido, fácil de limpiar y perdona los errores. Esta receta usa el método invertido y tarda unos 3 minutos en total.',
      },
      {type: 'h2', text: 'Lo que necesitas'},
      {
        type: 'ul',
        items: [
          '18 g de café, molienda fina, casi como arena (una cucharada Aeropress redondeada).',
          '200 ml de agua a 92 °C, más 50 ml de agua para completar la taza.',
          'Un Aeropress con embudo y 2 filtros de papel.',
          'Balanza y temporizador.',
        ],
      },
      {type: 'h2', text: 'Paso a paso'},
      {
        type: 'ol',
        items: [
          'Medir y moler: pesa 18 g de café y muélelo fino, casi como arena.',
          'Preparar el Aeropress: coloca el filtro y enjuágalo con agua caliente. Arma el Aeropress en posición invertida.',
          'Agregar café: agrega el café molido al Aeropress con la ayuda del embudo.',
          'Verter el agua: vierte 200 ml de agua a 92 °C en 10 segundos. Satura bien el café molido.',
          'Sellar y esperar: coloca el émbolo y crea un sello. Espera hasta el minuto 1:15.',
          'Revolver y presionar: retira el sello, revuelve y vuelve a poner el émbolo. Presiona suavemente hasta escuchar un silbido.',
        ],
      },
      {type: 'h2', text: 'Cómo ajustar tu taza'},
      {
        type: 'p',
        text: 'Si te sabe agria o aguada, muele un poco más fino. Si te sabe amarga o seca, muele un poco más grueso. Los 50 ml de agua extra sirven para ajustar la intensidad a tu gusto.',
      },
    ],
  },
  {
    handle: 'como-preparar-cafe-en-prensa-francesa',
    title: 'Cómo preparar café en prensa francesa: receta paso a paso',
    excerpt:
      'Una taza con más cuerpo en 4 minutos: molienda gruesa, 30 g de café y 500 ml de agua.',
    category: 'Preparación',
    date: '2026-10-01',
    minutes: 3,
    img: '/images/blog-como-preparar-cafe-en-prensa-francesa.webp',
    body: [
      {
        type: 'p',
        text: 'La prensa francesa deja el café en contacto con el agua todo el tiempo y da una taza con más cuerpo y textura. Es el método más simple: solo hay que cuidar la molienda y el tiempo.',
      },
      {type: 'h2', text: 'Lo que necesitas'},
      {
        type: 'ul',
        items: [
          '30 g de café, molienda gruesa.',
          '500 ml de agua a 92 °C.',
          'Una prensa francesa y una cuchara de madera.',
          'Balanza y temporizador.',
        ],
      },
      {type: 'h2', text: 'Paso a paso'},
      {
        type: 'ol',
        items: [
          'Pre-calentar: llena la prensa con agua caliente, espera un minuto y bota el agua.',
          'Café y agua: añade 30 g de café molido grueso y vierte 500 ml de agua a 92 °C.',
          'Revolver: revuelve suavemente con una cuchara de madera.',
          'Tapar y esperar: coloca la tapa sin presionar. Espera 4 minutos exactos.',
          'Presionar y servir: presiona el émbolo lentamente y sirve de inmediato para evitar sobreextracción.',
        ],
      },
      {type: 'h2', text: 'Cómo ajustar tu taza'},
      {
        type: 'p',
        text: 'Si te sabe amarga o seca, muele un poco más grueso o sirve apenas termines de presionar. Si te sabe aguada, muele un poco más fino. Cambia una sola cosa a la vez.',
      },
    ],
  },

  {
    handle: 'como-preparar-cafe-en-chemex',
    title: 'Cómo preparar café en Chemex: receta paso a paso',
    excerpt:
      'Una taza limpia, dulce y brillante con solo tres variables: molienda, proporción y paciencia. Esta es la receta que usamos en casa.',
    category: 'Preparación',
    date: '2026-09-30',
    minutes: 5,
    img: '/images/blog-como-preparar-cafe-en-chemex.webp',
    body: [
      {
        type: 'p',
        text: 'La Chemex usa un filtro grueso que retiene los aceites y los sedimentos. El resultado es una taza muy limpia, de cuerpo ligero y acidez clara, ideal para destacar las notas de un café de especialidad.',
      },
      {type: 'h2', text: 'Lo que necesitas'},
      {
        type: 'ul',
        items: [
          '30 g de café recién molido, molienda media-gruesa (como sal de mar).',
          '500 ml de agua filtrada a 94 °C aproximadamente.',
          'Una Chemex y su filtro.',
          'Balanza y temporizador (el celular sirve).',
        ],
      },
      {type: 'h2', text: 'Paso a paso'},
      {
        type: 'ol',
        items: [
          'Dobla el filtro con la parte de tres capas hacia el pico, colócalo y enjuágalo con agua caliente. Desecha esa agua.',
          'Agrega los 30 g de café y nivela la cama con un golpecito suave.',
          'Bloom: vierte unos 60 ml de agua, cubriendo todo el café, y espera 45 segundos. Verás cómo el café "respira" y sube.',
          'Vierte el resto del agua en espirales lentas desde el centro hacia afuera, hasta completar 500 ml.',
          'Cuando termine de gotear (entre 4 y 5 minutos en total), retira el filtro y sirve.',
        ],
      },
      {type: 'h2', text: 'Cómo ajustar tu taza'},
      {
        type: 'p',
        text: 'Si te sabe agria o salada, el café quedó subextraído: muele un poco más fino. Si te sabe amarga o seca, está sobreextraído: muele un poco más grueso. Cambia una sola cosa a la vez y anota el resultado.',
      },
      {
        type: 'quote',
        text: 'La mejor receta es la que repites. Mide siempre, y tu taza será consistente.',
      },
    ],
  },
  {
    handle: 'como-guardar-tu-cafe-en-casa',
    title: 'Cómo guardar tu café para que dure fresco',
    excerpt:
      'El café tostado se apaga con el aire, la luz, el calor y la humedad. Cuatro hábitos simples para proteger su aroma.',
    category: 'Guía',
    date: '2026-09-16',
    minutes: 4,
    img: '/images/blog-como-guardar-tu-cafe-en-casa.webp',
    body: [
      {
        type: 'p',
        text: 'Después del tostado, el café empieza a perder aroma poco a poco. No se "daña" de un día para otro, pero sí se va apagando. La buena noticia: guardarlo bien es fácil.',
      },
      {type: 'h2', text: 'Los cuatro enemigos del café'},
      {
        type: 'ul',
        items: [
          'Oxígeno: mantén la bolsa bien cerrada y saca el aire antes de sellarla.',
          'Luz: guárdalo en un lugar oscuro, dentro de su empaque o un frasco opaco.',
          'Calor: lejos de la estufa, el horno o una ventana soleada.',
          'Humedad: nunca uses cucharas mojadas ni lo guardes cerca del fregadero.',
        ],
      },
      {type: 'h2', text: '¿Grano o molido?'},
      {
        type: 'p',
        text: 'El café en grano conserva su aroma más tiempo porque expone menos superficie al aire. Si tienes molino en casa, muele solo lo que vas a usar. Si lo prefieres molido, pídelo para tu método de preparación y consúmelo con calma en las primeras semanas.',
      },
      {type: 'h2', text: '¿Nevera o congelador?'},
      {
        type: 'p',
        text: 'Para el uso diario, no lo recomendamos: la humedad y los olores de la nevera se le pegan al café. Un sitio fresco, seco y oscuro de la despensa es lo mejor.',
      },
    ],
  },
  {
    handle: 'que-es-el-cafe-pacamara',
    title: 'Pacamara: la variedad que cautiva a los catadores',
    excerpt:
      'Nació de un cruce entre Pacas y Maragogipe y se cultiva con esmero en las montañas del Huila. Conoce qué la hace especial.',
    category: 'Origen',
    date: '2026-09-02',
    minutes: 4,
    img: '/images/blog-que-es-el-cafe-pacamara.webp',
    body: [
      {
        type: 'p',
        text: 'Pacamara es una variedad de café arábica creada en El Salvador, a partir del cruce de Pacas (una mutación del Bourbon) con Maragogipe. Se reconoce por el tamaño de su grano, notablemente más grande que el de otras variedades.',
      },
      {type: 'h2', text: 'Qué esperar en la taza'},
      {
        type: 'p',
        text: 'Suele describirse como un café complejo, con acidez brillante y mucha presencia de aromas. Cada lote es distinto, porque el suelo, la altura y el proceso de beneficio le dejan su huella. En nuestra bolsa de Pacamara, de Pitalito (Huila, a 1.750 msnm), encontrarás un perfil de cuerpo medio-alto y acidez balanceada.',
      },
      {type: 'h2', text: 'Por qué importa la altura'},
      {
        type: 'p',
        text: 'A mayor altura, el fruto madura más lento. Esa maduración pausada concentra azúcares y desarrolla acidez más fina, dos rasgos muy valorados en el café de especialidad.',
      },
      {
        type: 'p',
        text: 'Detrás de cada bolsa hay una familia caficultora y una tierra que da lo mejor de sí. Esa es la razón por la que contamos de dónde viene lo que te sirves.',
      },
    ],
  },
  {
    handle: 'molienda-del-cafe-guia-rapida',
    title: 'Molienda del café: guía rápida por método',
    excerpt:
      'La molienda decide cuánto sabor sale del café. Una tabla simple para acertar según tu forma de preparar.',
    category: 'Guía',
    date: '2026-08-19',
    minutes: 3,
    img: '/images/blog-molienda-del-cafe-guia-rapida.webp',
    body: [
      {
        type: 'p',
        text: 'Cuanto más fino es el molido, más rápido se extrae el café; cuanto más grueso, más lento. Elegir bien la molienda para tu método es la forma más fácil de mejorar tu taza.',
      },
      {type: 'h2', text: 'Punto de partida por método'},
      {
        type: 'ul',
        items: [
          'Aeropress: fina a media-fina, como arena.',
          'Filtrado manual (V60): media, como sal fina.',
          'Chemex: media-gruesa, como sal de mar.',
          'Prensa francesa: gruesa, como sal gruesa.',
        ],
      },
      {type: 'h2', text: 'Cómo corregir'},
      {
        type: 'p',
        text: 'Si el café sabe agrio o aguado, muele más fino. Si sabe amargo o astringente, muele más grueso. Son puntos de partida: cada café y cada molino son un poco distintos, y ahí está parte de la gracia.',
      },
    ],
  },
];

/** @param {string} handle */
export function getArticulo(handle) {
  return ARTICULOS.find((a) => a.handle === handle) ?? null;
}

/** Artículos más recientes primero (por si se agregan fuera de orden). */
export function articulosOrdenados() {
  return [...ARTICULOS].sort((a, b) => (a.date < b.date ? 1 : -1));
}

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/** '2026-09-30' → '30 de septiembre de 2026' (sin depender de la zona horaria). */
export function formatFecha(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} de ${MESES[m - 1]} de ${y}`;
}
