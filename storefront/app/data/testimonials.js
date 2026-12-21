/**
 * MORIAH — voces de la comunidad.
 *
 * Reseñas de clientes entregadas por Rafael (2026-12-21). Antes eran textos de
 * muestra y `VERIFIED` estaba en `false`; con estas reseñas reales pasa a `true`
 * y la sección muestra estrellas.
 *
 * Reglas para agregar más:
 *   - solo reseñas reales, con permiso del cliente para publicar su nombre
 *   - no se publica `aggregateRating` en el JSON-LD del producto mientras sean
 *     pocas y no vengan de un flujo verificable (Ley 1480 de 2011, Estatuto del Consumidor)
 *   - `purchase` es la línea bajo el nombre: "Compró: X" o "Su favorito: X"
 */
export const VERIFIED = true;

export const TESTIMONIALS = [
  {
    quote:
      'Este café me sorprendió bastante. Tiene un sabor diferente a los cafés que normalmente consumo. Lo compré para traerlo a México y a todos les encantó.',
    name: 'Daniela',
    city: 'México',
    purchase: 'Su favorito: Caturra',
  },
  {
    quote:
      'Tiene un sabor muy agradable, no es fuerte en exceso y deja una sensación dulce al tomarlo. Lo preparo todas las mañanas y se ha vuelto parte de mi rutina.',
    name: 'Laura',
    city: 'Bogotá',
    purchase: 'Compró: Caturra',
  },
  {
    quote:
      'Me hizo recordar el café que preparaban en mi casa cuando era pequeño. Tiene ese aroma que se siente desde que empiezas a prepararlo.',
    name: 'Fernando',
    city: 'Barranquilla',
    purchase: 'Compró: Geisha',
  },
];
