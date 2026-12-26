// Procedural SVG marketplace artwork for every SKU in RWB Market (instant, crisp, zero network deps!)
const RATINGS = {
  "WB-104821": ["4.9", "2 840", "2 990"],
  "WB-229104": ["4.7", "5 120", "4 590"],
  "WB-330912": ["4.8", "640", "3 200"],
  "WB-441028": ["4.9", "14 200", "2 190"],
  "WB-552817": ["4.6", "8 910", "890"],
  "WB-663410": ["4.5", "11 300", "1 790"],
  "WB-991045": ["4.9", "3 480", "490"],
  "WB-205619": ["4.7", "6 750", "2 490"],
  "WB-319482": ["4.8", "1 230", "1 690"],
  "WB-701204": ["4.6", "2 110", "6 990"],
  "WB-774199": ["4.8", "4 560", "3 490"],
  "WB-118743": ["4.9", "9 840", "1 850"],
  "WB-885201": ["4.7", "1 920", "7 490"],
  "WB-889310": ["4.8", "3 050", "3 890"],
  "WB-892415": ["4.9", "12 400", "2 290"],
};

function artForSku(sku, color, accent) {
  switch (sku) {
    case "WB-104821": // Sneakers
      return `<ellipse cx="64" cy="84" rx="44" ry="8" fill="#0002"/>
        <path d="M18 72 Q22 46 44 46 L68 58 Q96 60 106 72 L106 80 L18 80 Z" fill="${color}" stroke="#111" stroke-width="2.5"/>
        <path d="M18 74 L106 74 L106 82 L18 82 Z" fill="${accent}" stroke="#111" stroke-width="2"/>
        <line x1="48" y1="54" x2="62" y2="62" stroke="#fff" stroke-width="3"/>
        <line x1="56" y1="57" x2="70" y2="64" stroke="#fff" stroke-width="3"/>`;
    case "WB-229104": // Hair dryer
      return `<ellipse cx="64" cy="92" rx="34" ry="7" fill="#0002"/>
        <rect x="44" y="24" width="52" height="24" rx="10" fill="${color}" stroke="#111" stroke-width="2.5"/>
        <circle cx="92" cy="36" r="11" fill="${accent}" stroke="#111" stroke-width="2"/>
        <rect x="52" y="46" width="16" height="44" rx="6" fill="${color}" stroke="#111" stroke-width="2.5"/>
        <circle cx="60" cy="62" r="4" fill="${accent}"/>`;
    case "WB-330912": // Crystal vase
      return `<ellipse cx="64" cy="96" rx="28" ry="6" fill="#0002"/>
        <path d="M48 22 L80 22 L72 44 Q92 66 78 94 L50 94 Q36 66 56 44 Z" fill="${color}" stroke="#2b6cb0" stroke-width="2.5"/>
        <path d="M52 54 Q64 46 76 54" fill="none" stroke="#fff" stroke-width="3" opacity="0.8"/>
        <path d="M58 26 L56 88" fill="none" stroke="#fff" stroke-width="4" opacity="0.55"/>`;
    case "WB-441028": // Purple WB hoodie
      return `<path d="M40 24 Q64 14 88 24 L106 42 L94 56 L86 48 L86 92 L42 92 L42 48 L34 56 L22 42 Z" fill="${color}" stroke="#111" stroke-width="2.5"/>
        <path d="M50 26 Q64 38 78 26" fill="none" stroke="#fff" stroke-width="3"/>
        <rect x="50" y="70" width="28" height="14" rx="4" fill="#9d1785"/>
        <text x="64" y="57" text-anchor="middle" fill="#fff" font-size="16" font-weight="900">WB</text>`;
    case "WB-552817": // Face serum bottle
      return `<ellipse cx="64" cy="96" rx="24" ry="5" fill="#0002"/>
        <rect x="54" y="16" width="20" height="16" rx="4" fill="#1f2937"/>
        <rect x="58" y="30" width="12" height="10" fill="${accent}"/>
        <rect x="42" y="38" width="44" height="56" rx="10" fill="${color}" stroke="${accent}" stroke-width="2.5"/>
        <rect x="46" y="54" width="36" height="26" fill="#fff" opacity="0.85"/>
        <text x="64" y="71" text-anchor="middle" fill="${accent}" font-size="10" font-weight="900">SERUM</text>`;
    case "WB-663410": // Earbuds case
      return `<ellipse cx="64" cy="90" rx="32" ry="7" fill="#0002"/>
        <rect x="34" y="32" width="60" height="52" rx="22" fill="${color}" stroke="#111" stroke-width="2.5"/>
        <line x1="34" y1="52" x2="94" y2="52" stroke="#111" stroke-width="2"/>
        <circle cx="64" cy="66" r="3.5" fill="#22c55e"/>
        <circle cx="52" cy="44" r="5" fill="#222" opacity="0.15"/>
        <circle cx="76" cy="44" r="5" fill="#222" opacity="0.15"/>`;
    case "WB-991045": // Meme mug
      return `<ellipse cx="60" cy="94" rx="30" ry="6" fill="#0002"/>
        <path d="M84 44 Q108 44 108 62 Q108 80 84 80" fill="none" stroke="${color}" stroke-width="10"/>
        <path d="M84 44 Q108 44 108 62 Q108 80 84 80" fill="none" stroke="#111" stroke-width="2"/>
        <rect x="30" y="34" width="56" height="58" rx="6" fill="${color}" stroke="#111" stroke-width="2.5"/>
        <text x="58" y="68" text-anchor="middle" font-size="24">😎</text>`;
    case "WB-205619": // Mom fit jeans
      return `<path d="M40 18 L88 18 L92 94 L68 94 L64 48 L60 94 L36 94 Z" fill="${color}" stroke="#111" stroke-width="2.5"/>
        <line x1="40" y1="28" x2="88" y2="28" stroke="#facc15" stroke-width="2" stroke-dasharray="4 3"/>
        <circle cx="64" cy="23" r="3" fill="#facc15"/>`;
    case "WB-319482": // Desk lamp
      return `<ellipse cx="64" cy="96" rx="28" ry="6" fill="#0002"/>
        <rect x="44" y="88" width="40" height="8" rx="4" fill="#1f2937"/>
        <rect x="61" y="54" width="6" height="36" fill="#374151"/>
        <path d="M42 22 L86 22 L98 56 L30 56 Z" fill="${color}" stroke="#111" stroke-width="2.5"/>
        <ellipse cx="64" cy="56" rx="22" ry="6" fill="#fef08a"/>`;
    case "WB-701204": // Vacuum cleaner
      return `<ellipse cx="64" cy="96" rx="34" ry="6" fill="#0002"/>
        <rect x="58" y="16" width="12" height="62" rx="4" fill="${color}" stroke="#111" stroke-width="2"/>
        <rect x="48" y="28" width="32" height="24" rx="8" fill="${accent}" stroke="#111" stroke-width="2.5"/>
        <rect x="38" y="80" width="52" height="14" rx="5" fill="${color}" stroke="#111" stroke-width="2.5"/>`;
    case "WB-774199": // Frying pan set
      return `<ellipse cx="56" cy="76" rx="38" ry="16" fill="#0002"/>
        <rect x="78" y="54" width="38" height="10" rx="5" transform="rotate(-18 78 54)" fill="#1f2937"/>
        <ellipse cx="54" cy="64" rx="34" ry="18" fill="#1f2937" stroke="#64748b" stroke-width="3"/>
        <ellipse cx="54" cy="60" rx="28" ry="12" fill="#334155"/>
        <ellipse cx="54" cy="58" rx="20" ry="7" fill="#475569"/>`;
    case "WB-118743": // Cat food bag
      return `<path d="M36 22 L92 22 L98 94 L30 94 Z" fill="${color}" stroke="#111" stroke-width="2.5"/>
        <rect x="38" y="24" width="52" height="12" fill="${accent}"/>
        <text x="64" y="64" text-anchor="middle" font-size="26">🐱</text>
        <text x="64" y="84" text-anchor="middle" fill="#fff" font-size="11" font-weight="900">5 КГ КГТ</text>`;
    case "WB-885201": // Microwave
      return `<rect x="16" y="30" width="96" height="58" rx="6" fill="#e2e8f0" stroke="#111" stroke-width="2.5"/>
        <rect x="24" y="38" width="58" height="42" rx="4" fill="#1e293b"/>
        <circle cx="96" cy="48" r="6" fill="#64748b"/>
        <circle cx="96" cy="66" r="6" fill="#64748b"/>
        <rect x="24" y="88" width="12" height="6" fill="#111"/>
        <rect x="92" y="88" width="12" height="6" fill="#111"/>`;
    case "WB-889310": // Heater
      return `<rect x="26" y="24" width="76" height="62" rx="8" fill="#f8fafc" stroke="#111" stroke-width="2.5"/>
        <line x1="36" y1="36" x2="92" y2="36" stroke="#94a3b8" stroke-width="3"/>
        <line x1="36" y1="46" x2="92" y2="46" stroke="#94a3b8" stroke-width="3"/>
        <line x1="36" y1="56" x2="92" y2="56" stroke="#94a3b8" stroke-width="3"/>
        <line x1="36" y1="66" x2="92" y2="66" stroke="#ef4444" stroke-width="3"/>
        <circle cx="42" cy="92" r="5" fill="#111"/>
        <circle cx="86" cy="92" r="5" fill="#111"/>`;
    default: // Diapers megapack
      return `<rect x="24" y="22" width="80" height="72" rx="10" fill="${color}" stroke="#111" stroke-width="2.5"/>
        <rect x="24" y="42" width="80" height="24" fill="${accent}"/>
        <text x="64" y="59" text-anchor="middle" fill="#fff" font-size="14" font-weight="900">MEGA PACK</text>
        <text x="64" y="82" text-anchor="middle" fill="#111" font-size="12" font-weight="900">120 ШТ.</text>`;
  }
}

export function renderMarketplaceCardHTML(itemDef, tierLabel = "") {
  const [rating, reviews, price] = RATINGS[itemDef.sku] || ["4.8", "1 200", "1 990"];
  const fragile = itemDef.fragility >= 0.65;
  const svg = `<svg viewBox="0 0 128 106" width="100%" height="96" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg_${itemDef.sku}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f8fafc"/>
        <stop offset="100%" stop-color="#ede9fe"/>
      </linearGradient>
    </defs>
    <rect width="128" height="106" rx="10" fill="url(#bg_${itemDef.sku})"/>
    ${artForSku(itemDef.sku, itemDef.color, itemDef.accent)}
  </svg>`;

  return `
    <div class="mp-card">
      <div class="mp-img-wrap">
        ${svg}
        <span class="mp-badge">RWB Market</span>
        ${fragile ? `<span class="mp-frag">⚠ ХРУПКОЕ</span>` : ""}
      </div>
      <div class="mp-info">
        <div class="mp-price-row">
          <span class="mp-price">${price}\u00A0₽</span>
          <span class="mp-rating">★ ${rating} <small>(${reviews})</small></span>
        </div>
        <div class="mp-title">${itemDef.name}</div>
        <div class="mp-meta">Арт. <b>${itemDef.sku}</b> · ${tierLabel || itemDef.category}</div>
        <div class="mp-reward">Награда: <b>+${itemDef.reward}\u00A0₽</b> · Штраф: <b style="color:#dc2626;">-${itemDef.fine}\u00A0₽</b></div>
      </div>
    </div>
  `;
}
