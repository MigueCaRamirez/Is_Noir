/**
 * Optimiza URLs de entrega de Cloudinary inyectando conversión a formato
 * moderno (WebP/AVIF), compresión inteligente y límites de resolución,
 * sin tocar el archivo master subido.
 *
 * Las transformaciones de encuadre existentes (g_..., c_fill, c_crop, etc.)
 * se respetan y no se sobrescriben.
 *
 * @param {string} url - URL de la imagen (puede ser local, https de otro host o de Cloudinary).
 * @param {object} options
 * @param {number} options.width - Ancho máximo de entrega (px). Se omite si la URL ya trae w_.
 * @param {number} options.height - Alto máximo de entrega (px). Se omite si la URL ya trae h_.
 * @param {string} options.crop - Modo de recorte (ej. 'fill', 'limit'). Se omite si la URL ya trae c_.
 * @param {string} options.quality - Calidad de entrega (default 'auto').
 * @param {string} options.format - Formato de entrega (default 'auto').
 * @returns {string} La URL optimizada o la original si no aplica.
 */
export function optimizeCloudinaryUrl(url, options = {}) {
  const value = String(url ?? '').trim();
  if (!value) return value;

  const {
    width = null,
    height = null,
    crop = null,
    quality = 'auto:best',
    format = 'auto',
  } = options;

  try {
    const parsed = new URL(value);
    if (parsed.hostname !== 'res.cloudinary.com') return value;

    const uploadMarker = '/image/upload/';
    const uploadIndex = parsed.pathname.indexOf(uploadMarker);
    if (uploadIndex === -1) return value;

    const prefix = parsed.pathname.slice(0, uploadIndex + uploadMarker.length);
    const suffix = parsed.pathname.slice(uploadIndex + uploadMarker.length);

    const segments = suffix.split('/');

    // La versión de Cloudinary empieza con v seguido de dígitos (ej. v1735689201).
    // Todo lo anterior son transformaciones; todo a partir de ahí es path del asset.
    let versionIndex = segments.length;
    for (let i = 0; i < segments.length; i++) {
      if (/^v\d+$/.test(segments[i])) {
        versionIndex = i;
        break;
      }
    }

    const existingTransformSegments = segments.slice(0, versionIndex);
    const restSegments = segments.slice(versionIndex);
    const existingTransformsStr = existingTransformSegments.join(',');

    const hasParam = (letter) => new RegExp(`${letter}_`).test(existingTransformsStr);

    const newTransforms = [...existingTransformSegments];

    if (width && !hasParam('w')) newTransforms.push(`w_${width}`);
    if (height && !hasParam('h')) newTransforms.push(`h_${height}`);

    if (crop && !hasParam('c')) {
      newTransforms.push(`c_${crop}`);
    } else if (!crop && !hasParam('c')) {
      newTransforms.push('c_limit');
    }

    if (!hasParam('f')) newTransforms.push(`f_${format}`);
    if (!hasParam('q')) newTransforms.push(`q_${quality}`);

    const transformString = newTransforms.filter(Boolean).join(',');
    const newSuffix = [transformString, ...restSegments]
      .filter(Boolean)
      .join('/');

    return `${parsed.origin}${prefix}${newSuffix}${parsed.search}${parsed.hash}`;
  } catch {
    return value;
  }
}
