export interface Listing {
  sku: string;
  title: string;
  blurb: string;
}

export const LANGUAGES: Record<string, { name: string; native: string }> = {
  es: { name: "Spanish", native: "Español" },
  fr: { name: "French", native: "Français" },
  de: { name: "German", native: "Deutsch" },
  ja: { name: "Japanese", native: "日本語" },
  pt: { name: "Portuguese", native: "Português" },
  it: { name: "Italian", native: "Italiano" },
};

const colors = ["Ivory", "Sage", "Blue", "Sand", "Black", "Rose"];

const collections = [
  {
    options: ["Rose", "Lavender", "Coconut", "Almond", "Mint", "Vanilla"],
    variants: ["30 ml", "50 ml", "100 ml", "150 ml"],
    products: [
      ["Hand Cream", "A silky cream for dry hands and cuticles."],
      ["Body Oil", "Smooth over damp skin after a shower for a soft sheen."],
      ["Face Mist", "A fine, refreshing spray for a midday pick-me-up."],
      ["Body Lotion", "A light, quick-absorbing lotion for everyday use."],
      ["Cleansing Gel", "A gentle gel that lathers and rinses clean."],
      ["Bath Foam", "Pour under warm running water for a tub full of bubbles."],
    ],
  },
  {
    options: ["Cotton", "Linen", "Hemp", "Organic Cotton"],
    variants: colors,
    products: [
      ["Tea Towel", "An absorbent kitchen cloth with a hanging loop."],
      ["Cushion Cover", "A clean finish with a concealed zipper. Insert sold separately."],
      ["Table Runner", "A woven runner with neatly folded hems for everyday dining."],
      ["Napkin Set", "Four matching napkins with stitched borders."],
      ["Apron", "Adjustable ties and a deep front pocket for kitchen essentials."],
      ["Curtain Panel", "A light-filtering panel with a simple rod pocket."],
    ],
  },
  {
    options: ["Linen", "Cotton", "Silk", "Organic Cotton"],
    variants: colors,
    products: [
      ["Shirt", "A relaxed button-front shirt with a curved hem."],
      ["Dress", "An easy midi dress with side pockets and a tie waist."],
      ["Scarf", "A lightweight scarf with a narrow rolled edge."],
      ["Shorts", "Pull-on shorts with a soft drawstring waist."],
      ["Skirt", "A flared skirt with a smooth waistband and side zip."],
      ["Blouse", "A loose blouse with gathered cuffs and a soft collar."],
    ],
  },
];

export function buildCatalog(count = 400): Listing[] {
  // Interleave collections so even small chunks show a mix of products.
  return Array.from({ length: count }, (_, index) => {
    const { options, variants, products } = collections[index % collections.length];
    const position = Math.floor(index / collections.length);
    const productIndex = position % products.length;
    const [product, blurb] = products[productIndex];
    const combination = Math.floor(position / products.length);
    const option = options[(combination + productIndex) % options.length];
    const variant = variants[(Math.floor(combination / options.length) + productIndex) % variants.length];
    return {
      sku: `SKU-${String(index + 1).padStart(4, "0")}`,
      title: `${option} ${product} - ${variant}`,
      blurb,
    };
  });
}
