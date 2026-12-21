// Utilidades de contraste WCAG calculadas sobre estilos computados en el navegador.

async function measureElementContrast(locator, mode) {
  return locator.evaluate((el, kind) => {
    const parse = (value) => {
      const match = String(value).match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const parts = match[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
    };
    const clamp = (value) => Math.max(0, Math.min(255, value));
    const over = (fg, bg) => ({
      r: fg.r * fg.a + bg.r * (1 - fg.a),
      g: fg.g * fg.a + bg.g * (1 - fg.a),
      b: fg.b * fg.a + bg.b * (1 - fg.a),
      a: 1,
    });
    const srgb = (value) => {
      const c = clamp(value) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const luminance = ({ r, g, b }) => 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);
    const ratio = (a, b) => {
      const l1 = luminance(a);
      const l2 = luminance(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const parentBackground = (node) => {
      const layers = [];
      let current = node.parentElement;
      while (current && current.nodeType === 1) {
        const parsed = parse(getComputedStyle(current).backgroundColor);
        if (parsed && parsed.a > 0) layers.push(parsed);
        if (parsed && parsed.a === 1) break;
        current = current.parentElement;
      }
      let color = { r: 255, g: 255, b: 255, a: 1 };
      for (let i = layers.length - 1; i >= 0; i -= 1) color = over(layers[i], color);
      return color;
    };
    const toRgb = (c) => `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;
    const cs = getComputedStyle(el);
    const parentBg = parentBackground(el);

    if (kind === 'border') {
      const border = parse(cs.borderTopColor);
      const ownParsed = parse(cs.backgroundColor);
      const ownBg = ownParsed && ownParsed.a > 0 ? over(ownParsed, parentBg) : parentBg;
      const candidates = [parentBg, ownBg];
      return {
        ratio: border ? Math.min(...candidates.map((bg) => ratio(border, bg))) : 0,
        borderColor: cs.borderTopColor,
        borderWidth: cs.borderTopWidth,
        parentBg: toRgb(parentBg),
        ownBg: toRgb(ownBg),
      };
    }

    if (kind === 'focus') {
      const outline = parse(cs.outlineColor);
      return {
        ratio: outline ? ratio(outline, parentBg) : 0,
        width: parseFloat(cs.outlineWidth),
        style: cs.outlineStyle,
        outlineColor: cs.outlineColor,
        background: toRgb(parentBg),
        focusVisible: el.matches(':focus-visible'),
      };
    }

    const filter = cs.filter || 'none';
    const brightnessMatch = filter.match(/brightness\(([^)]+)\)/);
    const brightness = brightnessMatch ? Number(brightnessMatch[1]) : 1;
    const scale = (color) => ({
      r: clamp(color.r * brightness),
      g: clamp(color.g * brightness),
      b: clamp(color.b * brightness),
      a: color.a,
    });
    const ownParsed = parse(cs.backgroundColor);
    const ownBg = ownParsed && ownParsed.a > 0 ? over(ownParsed, parentBg) : parentBg;
    const opacity = Number(cs.opacity);
    const fgRaw = parse(cs.color);
    const fg = scale({ ...fgRaw, a: fgRaw.a * opacity });
    const bg = scale({ ...ownBg, a: opacity });
    return {
      ratio: ratio(over(fg, bg), bg),
      fg: cs.color,
      bg: cs.backgroundColor,
      effectiveBg: toRgb(bg),
      filter,
      opacity: cs.opacity,
    };
  }, mode);
}

export const measureContrast = (locator) => measureElementContrast(locator, 'text');
export const measureBorderContrast = (locator) => measureElementContrast(locator, 'border');
export const measureFocusRingContrast = (locator) => measureElementContrast(locator, 'focus');
