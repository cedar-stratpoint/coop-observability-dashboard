// Goldline inventory-form extraction (P2) — the template-aware prompt the Claude
// API gets for each scanned page, plus the JSON schema it must return.
//
// Strategy (NICH-36): the PAGE is the source of truth. The reader transcribes the
// rows actually printed on the scanned page, in printed order, and the per-page
// manifest is a DICTIONARY of known codes/names used only to recognise and correct
// a printed code — never a checklist of rows to emit. (The earlier slot-filling
// rule — "emit one object for every manifest code" — invented rows for items a
// store didn't print and dropped printed items the manifest was missing; see the
// Nov 5 QA.) A printed item not in the manifest is still emitted, flagged
// off_manifest, so it is reviewed rather than lost. This module is PURE (no network,
// no SDK) so it unit-tests; the live call that sends `buildSystemPrompt()` +
// `buildManifestPrompt(page)` + the schema with the PDF lives in the server route
// and is smoke-tested on Staging with GOLDLINE_ANTHROPIC_API_KEY in the env.

// Matches the model the Coop chat uses (src/chat/config.ts), so one tier serves
// both. Sonnet is the plan's default for extraction (accuracy on messy handwriting
// at a fraction of Opus cost).
export const EXTRACT_MODEL = 'claude-sonnet-5-5';

/** The five handwritten count columns on the form, left→right (col6 is derived). */
export const COLUMN_KEYS = ['stockroom', 'drawer', 'selling_area', 'delivery', 'ending_on_hand'] as const;
export type ColumnKey = (typeof COLUMN_KEYS)[number];

// ── Phase 0: form layout versions and page kinds ───────────────────────────────
// The Nichido form has evolved. Three layouts show up in real scans; two more
// (v3, v4) are expected but not yet sampled, so anything off-template is 'unknown'
// and gets flagged for a human rather than guessed. Detection reads the PRINTED
// column headers (never the handwriting) — see buildPageClassifyPrompt. The
// extractor is still V1/V2-shaped; version-aware extraction is Phase 1.
export const FORM_VERSIONS = ['legacy', 'v1', 'v2', 'unknown'] as const;
export type FormVersion = (typeof FORM_VERSIONS)[number];

/** What a scanned page structurally is. Only 'inventory' carries item-count rows;
 *  'sales' is the page-6 report (parked, out of scope); 'blank' is a bleed-through
 *  back side to drop. */
export const PAGE_KINDS = ['inventory', 'sales', 'blank', 'unknown'] as const;
export type PageKind = (typeof PAGE_KINDS)[number];

export type ManifestItem = {code: string; product: string; /** Printed on some copies of the page only. */ optional?: boolean};

// Per-page item manifest, in printed order, generated from the blank templates
// (Nichido/page 1_..PAGE 6). Page 1 is enumerated from the verified scan; pages
// 2–6 are generated the same way from their templates before go-live (tracked;
// an empty manifest makes buildManifestPrompt throw so a page can't be run blind).
export const MANIFESTS: Record<number, ManifestItem[]> = {
  1: [
    {code: 'FBPP01', product: 'Salmon'}, {code: 'FBPP02', product: 'Golden Tan'},
    {code: 'FBPP03', product: 'Almond'}, {code: 'FBPP04', product: 'Sand'},
    {code: 'FBPP05', product: 'Natural'},
    {code: 'FCPP01131', product: 'Natural'}, {code: 'FCPP01132', product: 'Beige'},
    {code: 'FCPP01133', product: 'Light'},
    {code: 'TSP01201', product: 'So Natural'}, {code: 'TSP01202', product: 'Ivory Glow'},
    {code: 'TSP01203', product: 'Pink Glow'}, {code: 'TSP01204', product: 'Creamy Glow'},
    {code: 'BP01205', product: 'Go Bronze'},
    {code: 'PF09111', product: 'Light Natural'}, {code: 'PF09113', product: 'Soft Beige'},
    {code: 'PF09114', product: 'Tender Honey'}, {code: 'PF09115', product: 'Medium Tan'},
    {code: 'TWC01151', product: '#1 Light'}, {code: 'TWC01152', product: '#2 Natural'},
    {code: 'TWC01153', product: '#3 Beige'}, {code: 'TWC01154', product: '#4 Oriental'},
    {code: 'MTW01171', product: 'Matte Natural'}, {code: 'MTW01172', product: 'Matte Ivory'},
    {code: 'MTW01173', product: 'Matte Beige'}, {code: 'MTW01174', product: 'Matte Oriental'},
    {code: 'BC01192', product: 'Summer Tan'}, {code: 'BC01194', product: 'Amber'},
    {code: 'BC01195', product: 'Mocha'}, {code: 'BC01196', product: 'Classic Mint'},
    {code: 'BC01197', product: 'Choco Brown'},
    {code: 'CPFCD', product: 'Cookie Dough'}, {code: 'CPFHO', product: 'Honey Oat'},
    {code: 'CPFB', product: 'Biscuit'},
    {code: 'LQFD091', product: 'Stay Light'}, {code: 'LQFD092', product: 'True Natural'},
    {code: 'BB01L', product: 'BB 01 Light'}, {code: 'BB02S', product: 'BB 02 Skin'},
    {code: 'BB03N', product: 'BB 03 Natural'}, {code: 'BB03B', product: 'BB 03 Beige'},
    {code: '6in1PSLFBU', product: 'Buttermilk'}, {code: '6in1PSLFC', product: 'Cashew'},
    {code: '6in1PSLFBE', product: 'Beige'}, {code: '6in1PSLFBI', product: 'Biscotti'},
  ],
  2: [
    {code: 'HSGCC', product: 'HD Serum Gel Concealer Cashmere'}, {code: 'HSGCHB', product: 'HD Serum Gel Concealer Honeybutter'},
    {code: 'HSGCWO', product: 'HD Serum Gel Concealer Affogato'}, {code: 'HSGCA', product: 'HD Serum Gel Concealer Warm Oat'},
    {code: 'CH-001', product: 'Contour and Highlight Duo Stick Medium'},
    {code: 'LMU1451', product: 'Leg Make-up Copper'}, {code: 'LMU1452', product: 'Leg Make-up Bronze'},
    {code: 'TCES1731', product: 'Eye Shadow Cocoa Pearl'}, {code: 'TCES1732', product: 'Eye Shadow Bronze Eclaire'},
    {code: 'TCES1733', product: 'Eye Shadow Champagne'}, {code: 'TCES1734', product: 'Eye Shadow Raisin Wine'},
    {code: 'TCES1735', product: 'Eye Shadow Cool Silver'}, {code: 'TCES17310', product: 'Eye Shadow Sugar Berry'},
    {code: 'TCES1736', product: 'Eye Shadow Sea Shell'}, {code: 'TCES1738', product: 'Eye Shadow Gold Foil'},
    {code: 'TCES1739', product: 'Eye Shadow Carribean Blue'}, {code: 'TCES17311', product: 'Eye Shadow Caramel'},
    {code: 'TCES17312', product: 'Eye Shadow Snow'}, {code: 'TCES17313', product: 'Eye Shadow Gold Frost'},
    {code: 'TCES17314', product: 'Eye Shadow Soft Black'}, {code: 'TCES17316', product: 'Eye Shadow Iced Violet'},
    {code: 'TCES17317', product: 'Eye Shadow Electric Pink'},
    {code: 'TCPBPP01', product: 'Powder Blush Peach Pop'}, {code: 'TCPBT02', product: 'Powder Blush Tomato'},
    {code: 'TCPBSM03', product: 'Powder Blush Sugar Maple'}, {code: 'TCPBCR04', product: 'Powder Blush Cool Rum'},
    {code: 'TCPBSM05', product: 'Powder Blush Strawberry Milk'}, {code: 'TCPBPL06', product: 'Powder Blush Pink Cola'},
    {code: 'TCPBGP07', product: 'Powder Blush Guava Punch'}, {code: 'TCPBVB08', product: 'Powder Blush Verry Berry'},
    {code: 'CDSBLB01', product: 'Liquid Blush Petal Talk'}, {code: 'CDSBLB02', product: 'Liquid Blush Bloom Bouquet'},
    {code: 'CDSBLB03', product: 'Liquid Blush Poppy Pink'}, {code: 'CDSBLB04', product: 'Liquid Blush Tease Me'},
    {code: 'CDSBLB05', product: 'Liquid Blush Hush Blush'}, {code: 'CDSBLB06', product: 'Liquid Blush Love Cake'},
    {code: 'MS09113', product: 'Bare Basic Palette'}, {code: 'MS099717', product: 'Naturally Beautiful Palette'},
    {code: 'MUIS09', product: 'TCC In Style Make-up Palette'}, {code: 'MUSE', product: 'Sweet Escape Eyeshadow Palette'},
    {code: 'MUMBS02', product: 'Bombshell Eyeshadow Palette'}, {code: 'MUO03', product: 'Obsession Eyeshadow Palette'},
    {code: 'MUBBEP', product: 'Berry Blossom Eyeshadow Palette'}, {code: 'MUSEP', product: 'Sakura Eyeshadow Palette'},
    {code: 'BESP', product: 'Bejeweled Eyeshadow Palette'}, {code: 'LSESP', product: 'Love Spells Eyeshadow Palette'},
    {code: 'CPC001', product: 'Contour Palette'}, {code: 'NGFEP', product: 'Nichido Glam Face & Eye Palette 317-A'},
    {code: 'USMLLC01', product: 'Matte Lip Color O So Spice'}, {code: 'USMLLC02', product: 'Matte Lip Color Fast Play'},
    {code: 'USMLLC03', product: 'Matte Lip Color Simply Nude'}, {code: 'USMLLC04', product: 'Matte Lip Color Bespoke'},
    {code: 'USMLLC05', product: 'Matte Lip Color Dirty Talk'}, {code: 'USMLLC06', product: 'Matte Lip Color Chic Cafe'},
    {code: 'USMLLC07', product: 'Matte Lip Color Chill Pill'}, {code: 'USMLLC08', product: 'Matte Lip Color Iconic Red'},
    {code: 'USMLLC09', product: 'Matte Lip Color Catwalk'}, {code: 'USMLLC10', product: 'Matte Lip Color Smitten'},
    {code: 'MPMLSCB01', product: 'Matte Lipstick Goddess'}, {code: 'MPMLSCB02', product: 'Matte Lipstick Kiss Of An Angel'},
    {code: 'MPMLSCB03', product: 'Matte Lipstick Heart to Heart'}, {code: 'MPMLSCB04', product: 'Matte Lipstick Adore You'},
    {code: 'MPMLSCB05', product: 'Matte Lipstick Love On Fire'}, {code: 'MPMLSCB06', product: 'Matte Lipstick Sugar Rush'},
    {code: 'MPMLSCB07', product: 'Matte Lipstick Georgia'}, {code: 'MPMLSCB08', product: 'Matte Lipstick Euphoria'},
    {code: 'MPMLSCB09', product: 'Matte Lipstick Hot Red'}, {code: 'MPMLSCB10', product: 'Matte Lipstick High Spirits'},
    {code: 'MPMLSCB11', product: 'Matte Lipstick Sweet Marsala'}, {code: 'MPMLSCB12', product: 'Matte Lipstick Wine Soiree'},
    {code: 'MPMLSCB13', product: 'Matte Lipstick Malibu'},
  ],
  3: [
    {code: 'IPSLS01', product: 'Lip Stain Caramel Swirl'}, {code: 'IPSLS02', product: 'Lip Stain Honey Waffle'},
    {code: 'IPSLS03', product: 'Lip Stain Pumpkin Pie'}, {code: 'IPSLS04', product: 'Lip Stain Pink Lemonade'},
    {code: 'IPSLS05', product: 'Lip Stain Spiced Candy'}, {code: 'IPSLS06', product: 'Lip Stain Sparkling Rose'},
    {code: 'IPSLS07', product: 'Lip Stain Cherry Fizz'}, {code: 'IPSLS08', product: 'Lip Stain Frozen Berry'},
    {code: 'IPSLS09', product: 'Lip Stain Iced Praline'},
    {code: 'RELB2011', product: 'Eye Pencil Retractable Dark Brown'}, {code: 'RELB2012', product: 'Eye Pencil Retractable Black'},
    {code: 'EPWB01', product: 'Eye Pencil Plastic Dark Brown'}, {code: 'EPWB02', product: 'Eye Pencil Plastic Black'},
    {code: 'BPDB01', product: 'Brow Pencil Dark Brown'}, {code: 'BPFB02', product: 'Brow Pencil Fudge Brown'},
    {code: 'BPCB03', product: 'Brow Pencil Coco Brown'},
    {code: 'KPMNEP99', product: 'Mineral Kohl Onyx'},
    {code: 'BMEPC01', product: 'Brow Master Cocoa'}, {code: 'BMEPP02', product: 'Brow Master Pecan'},
    {code: 'BMEPG03', product: 'Brow Master Gingerbread'}, {code: 'BMEPM04', product: 'Brow Master Macadamia'},
    {code: 'BMEPBS05', product: 'Brow Master Brown Sugar'},
    {code: 'PEP091', product: 'Professional Eye Pencil 801 Black Brown'}, {code: 'PEP092', product: 'Professional Eye Pencil 802 Medium Brown'},
    {code: 'PEP093', product: 'Professional Eye Pencil 803 Brown'},
    {code: 'PLP092', product: 'Professional Lip Pencil LP02 Rose Berry'}, {code: 'PLP093', product: 'Professional Lip Pencil LP03 Blaze'},
    {code: 'PLP094', product: 'Professional Lip Pencil LP04 Rosette'}, {code: 'PLP095', product: 'Professional Lip Pencil LP05 Spice'},
    {code: 'PLP096', product: 'Professional Lip Pencil LP06 Coral Rust'},
    {code: 'ECPS091', product: 'Eye Contour Pencil Blackest Black'}, {code: 'ECPS092', product: 'Eye Contour Pencil Deep Blonde'},
    {code: 'GEP091', product: 'Gorgeous Eye Pencil Bronze Glow'}, {code: 'GEP094', product: 'Gorgeous Eye Pencil Nice Gal'},
    {code: 'GEP095', product: 'Gorgeous Eye Pencil Pink Diamond'},
    {code: 'CIEP99VT', product: 'Color Intense Eye Pencil Vivid Turquoise'},
    {code: 'MPEPTE', product: 'Minerals Precise Eye Pencil Tiger Eye'}, {code: 'MPEPC', product: 'Minerals Precise Eye Pencil Chestnut'},
    {code: 'MPEPIB', product: 'Minerals Precise Eye Pencil Intense Bronze'}, {code: 'MPEPH', product: 'Minerals Precise Eye Pencil Hazelnut'},
    {code: 'MPEPW', product: 'Minerals Precise Eye Pencil Walnut'}, {code: 'MPEPT', product: 'Minerals Precise Eye Pencil Taupe'},
    {code: 'MPEPTR', product: 'Minerals Precise Eye Pencil Truffle'}, {code: 'MPEPTN', product: 'Minerals Precise Eye Pencil Toffee Nut'},
    {code: 'MSCOL', product: 'Multi Stick Oh Lala'}, {code: 'MSCA', product: 'Multi Stick Amore'},
    {code: 'MSCPR', product: 'Multi Stick Pink Rush'},
    {code: 'LCTPFCB', product: 'Lip and Cheek Tint Cheeky Blush'}, {code: 'LCTPFPOP', product: 'Lip and Cheek Tint Pinch O Pink'},
    {code: 'LCTPFBG', product: 'Lip and Cheek Tint Beach Glow'},
    {code: 'CEB091', product: 'Eyebrow Liner Duo Coffee / Black'}, {code: 'CEB092', product: 'Eyebrow Liner Duo Coffee / Latte'},
    {code: '24/7SEPMM', product: 'Stylo Eyeliner Pen Midnight Matte'}, {code: '24/7SEPUM', product: 'Stylo Eyeliner Pen Umber Matte'},
    {code: 'EGLE', product: 'Easy Glide Liquid Eyeliner Black'},
    {code: 'TBGB02', product: 'Tinted Brow Gel Brunette'}, {code: 'TBGAB03', product: 'Tinted Brow Gel Ash Blonde'},
    {code: 'TBGE04', product: 'Tinted Brow Gel Espresso'},
    {code: 'CMS091', product: 'Eyebrow Gel Clear Mascara'}, {code: 'LCMS01', product: 'Length and Curl Mascara'},
  ],
  4: [
    {code: 'ELDF01', product: 'Eyelash Defining Mascara Black'}, {code: 'ELDF03', product: 'Eyelash Defining Mascara Brown'},
    {code: 'CELMS1', product: 'Color Eyes Lengthening Mascara'}, {code: 'CEVMS1', product: 'Color Eyes Volume Mascara'},
    {code: 'CEEMS1', product: 'Color Eyes Eyeliner Plus Mascara'}, {code: '7XMSCR', product: '7X Volume Curl Mascara'},
    {code: 'MUSS', product: 'Make-up Setting Spray'}, {code: 'SOLMWB', product: 'Overnight Lip Mask Wild Berry'},
    {code: 'HBP', product: 'Hydro Blurring Primer'},
    {code: 'SPG0161', product: 'Beauty Sponge Big Yellow'}, {code: 'PPF163', product: 'Powder Puff'},
    {code: 'BLSPG162', product: 'Latex Sponge Square Korea'}, {code: 'RLSPG162', product: 'Round Latex Sponge Korea'},
    {code: 'WSP208', product: 'Wedge Sponge 2pcs'}, {code: '3D-TSB16', product: 'Blending Sponge Oval'},
    {code: 'PROEC08', product: 'Professional Eyelash Curler'}, {code: 'PROLP08', product: 'Lashpad'},
    {code: 'CS0164', product: 'Curler Silver White Rubber'}, {code: 'SCR166', product: 'Metal Curler Rubber Refill'},
    {code: 'EXT193', product: 'Extractor Pimple Pick'}, {code: 'TZ0168', product: 'Twissor Scissor Type'},
    {code: 'TZ0169', product: 'Tweezer'}, {code: 'TZGL08', product: 'Gold Tweezer'},
    {code: 'ELB160', product: 'Eyebrow Shaver Korea'}, {code: 'SHS170', product: 'Sharpener Single'},
    {code: 'EPS001', product: 'Professional Lip and Eye Sharpener Single'}, {code: 'NCSIL8', product: 'Nail Cutter'},
    {code: 'SSCR218', product: 'Safety Scissor'}, {code: 'EARCL8', product: 'Ear Cleaner'},
    {code: 'PKB', product: 'Professional Kabuki Brush'}, {code: 'RLBP191', product: 'Ret Lip Brush Aluminum Pink or Violet'},
    {code: 'RLBS191', product: 'Ret Lip Brush Aluminum Silver'}, {code: 'LPDP0121', product: 'Loose Powder Case Pink'},
    {code: 'LPDB0121', product: 'Loose Powder Case Blue'}, {code: 'EBWC08', product: 'Eyebrow Brush w Cap Violet'},
    {code: 'LBWC08', product: 'Lip Brush w Cap Pink'},
    // Accessories below print a shared ITEM# (ACCS 288 / 150 / 125 …); codes synthesized
    // from the brush number so each row is unique (the product name carries the # to align).
    {code: 'ACCS03', product: 'Oval Paddle Brush #03 Small'}, {code: 'ACCS05', product: 'Oval Paddle Brush #05 Big'},
    {code: 'ACCS185', product: 'Stippling Brush #185'}, {code: 'ACCS193', product: 'Foundation Brush #193'},
    {code: 'ACCS181', product: 'Powder Brush #181'}, {code: 'ACCS191', product: 'Powder Blush Brush #191'},
    {code: 'ACCS521', product: 'Retractable Powder Brush #521'}, {code: 'ACCS183', product: 'Slanted Blusher Brush #183'},
    {code: 'ACCS525', product: 'Retractable Blusher Brush #525'}, {code: 'ACCS277', product: 'Lip Brush #277'},
    {code: 'ACCS233', product: 'Eye Shader Brush #233'}, {code: 'ACCS251', product: 'Angled Eyebrow Brush #251'},
    {code: 'ACCS255', product: 'Eyebrow Lash Brush with Comb #255'}, {code: 'ACCS231', product: 'Angled Shading Brush #231'},
    {code: 'ACCS235', product: 'Blending Brush #235'}, {code: 'ACCS237', product: 'Eyeliner Brush #237'},
    {code: 'ACCS253', product: 'Mascara Brush #253'},
    {code: '2IN1EBBD25', product: '2-in-1 Eyebrow Brush D25'}, {code: '2IN1ESBD28', product: '2-in-1 Eyeshadow Brush D28'},
    {code: 'RLBD278', product: 'Retractable Lip Brush D278'}, {code: 'AEBBCD235', product: 'Angled Eyebrow Brush with Cap D235'},
    {code: 'ACCSBELTBAG', product: 'Belt Bag'}, {code: 'ACCS197', product: 'Flat Brush #197'},
    {code: 'TLEA09', product: 'Eyelash Adhesive'}, {code: 'FELA', product: 'False Eyelash Applicator'},
    {code: 'SSDEEP', product: 'Soft Silicone Dual End Ear Pick'},
    {code: 'TLDL6619', product: 'Trulashes De Luxe 86619'}, {code: 'TLDL4474', product: 'Trulashes De Luxe 84474'},
    {code: 'TLDL5295', product: 'Trulashes De Luxe 85295'}, {code: 'TLDL6617', product: 'Trulashes De Luxe 86617'},
    {code: 'TLDL7035', product: 'Trulashes De Luxe 87035'}, {code: 'TLDL5255', product: 'Trulashes De Luxe 85255'},
  ],
  5: [
    {code: 'TLGL4331B', product: 'Glamour Lashes 84331 brown'}, {code: 'TLGL4552', product: 'Glamour Lashes 84552'},
    {code: 'TLGL4452', product: 'Glamour Lashes 84452'}, {code: 'TLGL4440', product: 'Glamour Lashes 84440'},
    {code: 'TLGL4453', product: 'Glamour Lashes 84453'}, {code: 'TLGL4469', product: 'Glamour Lashes 84469'},
    {code: 'TLGL4711', product: 'Glamour Lashes 84711'}, {code: 'TLGL5268', product: 'Glamour Lashes 85268'},
    {code: 'EDNH4525', product: 'Elise Diva Lashes L4525'}, {code: 'EDNH4526', product: 'Elise Diva Lashes L4526'},
    {code: 'EDNH4289', product: 'Elise Diva Lashes X4289'}, {code: 'EDNH4291', product: 'Elise Diva Lashes L4291'},
    {code: 'EDNH5127', product: 'Elise Diva Lashes XL5127'}, {code: 'EDNH4312', product: 'Elise Diva Lashes N4312'},
    {code: 'EDNH7464', product: 'Elise Diva Lashes DW7464'}, {code: 'EDNH7927', product: 'Elise Diva Lashes C7927'},
    {code: 'ELN4455', product: 'Elise Lashes N4455'}, {code: 'ELCX1313', product: 'Elise Lashes CX1313'},
    {code: 'ELI8089', product: 'Elise Lashes I8089'}, {code: 'ELF8058', product: 'Elise Lashes F8058'},
    {code: 'ELIF3125B', product: 'Individual Flare 3125 Black'},
    {code: 'EFLLF11', product: 'Elise Feather Lite Lashes F11'}, {code: 'EFLLF12', product: 'Elise Feather Lite Lashes F12'},
    {code: 'EFLLF13', product: 'Elise Feather Lite Lashes F13'}, {code: 'EFLLF14', product: 'Elise Feather Lite Lashes F14'},
    {code: 'JLLS04', product: 'Juicy Lips Lipstick Pink Champagne'},
  ],
  // Page 6 is the daily SALES REPORT (logbook + tester requests), not an inventory
  // item page — intentionally no manifest; the route treats it as out of scope.
};

/** Total pages in the Nichido form; items live on pages 1–5 (page 6 is the sales report). */
export const PAGE_COUNT = 6;
export const INVENTORY_PAGES = [1, 2, 3, 4, 5];

/**
 * Approximate vertical band (top + height as fractions of the page, 0–1) for an item
 * row on its printed page. The form is a fixed template and `MANIFESTS[page]` lists
 * the items in printed order, so a SKU's position is its index within the manifest,
 * mapped into the grid's content area. This is an APPROXIMATION — the printed grid
 * also has family-header rows we don't model, so the band is a few rows tall to cover
 * the drift, not a pixel-exact box. Returns null when the item isn't on the page.
 */
export function rowBandFor(itemCode: string, page: number): {top: number; height: number} | null {
  const items = MANIFESTS[page];
  if (!items) return null;
  const idx = items.findIndex((i) => i.code === itemCode);
  if (idx < 0) return null;
  // The item grid occupies roughly the middle of the page: ~14% header/title at the
  // top, ~6% total row + note at the bottom. Spread the manifest across that area.
  const GRID_TOP = 0.14;
  const GRID_BOTTOM = 0.94;
  const span = GRID_BOTTOM - GRID_TOP;
  const center = GRID_TOP + (span * (idx + 0.5)) / items.length;
  // A band a few manifest-rows tall, so the real row (shifted by unmodeled family
  // headers) falls inside it. Clamped to the page.
  const height = Math.min(0.12, Math.max(0.05, (span / items.length) * 4));
  const top = Math.max(0, Math.min(1 - height, center - height / 2));
  return {top, height};
}

/** The fixed system role + global guardrails (same every call — prompt-cached). */
export function buildSystemPrompt(): string {
  return [
    'You transcribe NICHIDO COSMETICS "Semi-Monthly Inventory" forms.',
    'You receive ONE scanned page as image + text. Transcribe only what is written —',
    'never infer, estimate, average, or fill a blank.',
    '',
    'THE PAGE IS THE SOURCE OF TRUTH, NOT THE REFERENCE LIST.',
    'Output one row for each item ROW actually printed on this page, reading the page from',
    'top to bottom in the order the rows are printed (keep the printed group/family order;',
    'do NOT sort by item code). The reference list you are given is a dictionary of known',
    'codes and names for this page — use it ONLY to recognise and correct a printed code,',
    'never as the list of rows to output.',
    '',
    'Rules:',
    '- Emit a row only for an item that is physically printed on this page. Do NOT add an',
    '  item just because it is in the reference list; if it is not printed here, it is not a',
    '  row. Never skip a row that IS printed. Use null for an empty count cell.',
    '- Never drop a printed row because it has no counts. A row whose only mark is "O/S"',
    '  (out of stock), or whose count cells are all blank, is still a real printed row:',
    '  keep it, read null for the empty cells, and note "O/S" in "alt" when that is the mark.',
    '- If a row is printed on the page but its code or name is NOT in the reference list,',
    '  still emit it: use the code and name exactly as printed, set "off_manifest": true,',
    '  set confidence below 0.6, and say so in "alt". Never silently drop it.',
    '- Match a printed code to the reference list when it clearly is the same item (a misread',
    '  character); keep the reference code then. When unsure, keep what is printed.',
    '- In "printed_name", transcribe the product name exactly as printed beside the code on',
    '  that row, even when it disagrees with the reference list (e.g. an older printed label).',
    '  This is only a cross-check for the code; never change the code or counts because of it.',
    '- Counts are whole numbers. An empty cell is null; only a written "0" is zero.',
    '- A mark belongs to the column it sits under; if it straddles two, pick the nearer,',
    '  lower the confidence, and add a "straddle" mark for that cell.',
    '- "alt" is shown to the person reviewing the page exactly as you write it. Write it',
    '  for them in plain words, naming columns as printed or as the page uses them',
    '  (Stockroom, Drawer, Selling area, Delivery, Ending): e.g. "Drawer could be 1" or',
    '  "O/S written, no counts". Never write column numbers ("col3"), field names, or terms',
    '  like "off_manifest" or "reference list".',
    '- Do not compute total_value; leave it null (derived downstream as ending × price).',
    '- Ignore pre-printed marks ("(Bestseller)", stars, the printed price) and the dark',
    '  family-header bars; read only handwriting in the count columns.',
    '- If a cell is struck out, erased or written over, take the final number and add an',
    '  "overwritten" mark for that cell, with what was there before in "written" if legible.',
    '- ending_on_hand is the row total: stockroom + drawer + selling_area. The delivery',
    '  column is NOT part of it (empty cells count as 0). When ending_on_hand is written and the row does not add',
    '  up, re-read the doubtful digits. If one plausible reading of a single digit makes it',
    '  add up, use it, lower the confidence, put the other reading in "alt", and add an',
    '  "unclear" mark for that cell with what it first looked like in "written". If none',
    '  does, keep what is written, set confidence below 0.6, and say so in "alt".',
    '- You may be shown an earlier, already-checked page by the same writer, with its',
    '  confirmed values, and notes on digits misread before. Use them only to learn how',
    '  this person writes; never copy values from the reference page.',
    '- Give each value a confidence 0–1. If a digit is unreadable/overwritten, take your',
    '  best reading, set confidence below 0.6, put the other candidate in "alt", and add an',
    '  "unclear" mark for that cell.',
    '- "marks" lists only those cells (field = the column key); leave it empty when every',
    '  cell in the row reads cleanly. Never mark a cell just because it is blank.',
    '- Confirm the footer page number matches the reference page number; if it does not, return',
    '  { "error": "page_mismatch" } instead of mapping rows.',
    '- The bottom TOTAL row is not a product row: put its handwritten peso amount in "page_total" (null when',
    '  none is written). If the page is not a Nichido inventory page or is',
    '  unreadable, return { "error": "..." }. Return JSON only.',
  ].join('\n');
}

/** The per-page manifest text (item codes + column meanings) for the THREE-LOCATION
 *  layouts (V1, V2). They share the same five fields and row-math (ending = stockroom
 *  + drawer + selling); only the printed Delivery-column POSITION differs — col 4
 *  (after the three counts) on V1, first (before them) on V2 — so the prompt states
 *  the right order while the returned field names stay identical. Cached per page. */
export function buildManifestPrompt(page: number, version: 'v1' | 'v2' = 'v1'): string {
  const items = MANIFESTS[page];
  if (!items || items.length === 0) {
    throw new Error(`No extraction manifest for page ${page} (generate it from the blank template first)`);
  }
  const list = items.map((i) => `${i.code} ${i.product}`).join(' · ');
  const order = version === 'v2'
    ? '  delivery (col1, FIRST) · stockroom (col2) · drawer (col3) · selling_area (col4) · ending_on_hand (col5)'
    : '  stockroom (col1) · drawer (col2) · selling_area (col3) · delivery (col4) · ending_on_hand (col5)';
  return [
    `PAGE ${page} of ${PAGE_COUNT}. Form version ${version.toUpperCase()}. Columns, left to right (handwritten int or null):`,
    order,
    '  total_value (last col) is DERIVED — leave null.',
    'ending_on_hand = stockroom + drawer + selling_area; delivery is separate (not part of it).',
    'Map each cell by its PRINTED column meaning above, not by any handwritten sub-label.',
    'Read the header: store code + name, period (MM/DD–MM/DD), beauty consultant.',
    'For each row, also return box = {y_top, y_bottom}: the fraction (0 at the page top,',
    "1 at the bottom) of where that printed item row begins and ends on THIS scan's",
    'actual layout. This only points the reviewer at the row; it must not change any count.',
    'REFERENCE — known codes and names for this page (a dictionary to recognise and correct',
    'printed codes, NOT a checklist). Output a row only for an item printed on the page, in',
    'the page\'s printed order; a printed item missing from this list is still a row',
    '(off_manifest: true). Do not output a listed item that is not printed on the page:',
    `  ${list}`,
  ].join('\n');
}

/** A tiny system+user prompt that only identifies which page of the form a scan is.
 *  Returned by the model as {"page": N} where N is the footer "PAGE # N" (1–6), or 0
 *  if it's not a recognizable Nichido inventory form page. Cheap — no row reading. */
export function buildPageDetectPrompt(): string {
  return [
    'This is one scanned page of a NICHIDO COSMETICS "Semi-Monthly Inventory" form.',
    'Identify which page it is from the "PAGE # N" marker in the footer (N is 1–6).',
    'Pages 1–5 are item-count pages; page 6 is the daily Sales Report (a 31-day',
    'logbook, no item count columns).',
    'Return JSON only: {"page": N} where N is 1–6, or {"page": 0} if this is not a',
    'recognizable Nichido inventory form page.',
  ].join('\n');
}

/** Schema for the page-detect call: a single integer page 0–6. */
export const PAGE_DETECT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  // No minimum/maximum: structured outputs reject numeric bounds on 'integer'
  // (400 that failed every PDF). detectPage clamps the value to 0–6 instead.
  properties: {page: {type: 'integer'}},
  required: ['page'],
} as const;

/**
 * Phase 0 classifier prompt. A superset of page-detect: for one shuffled scan it
 * returns page number, kind, orientation, form version, and the per-page handwritten
 * header (store / period / consultant) — WITHOUT transcribing item counts. This is
 * what lets a 98-page multi-store, multi-version, rotated bundle be sorted into
 * `{store · period · version · page}` form groups before any extraction runs.
 */
/** Most BA names sent to the reader (a few hundred tokens at most). */
export const BA_HINT_MAX = 200;

/**
 * The known-BA reference for the classify call: the roster's names, de-duplicated, capped. Wording
 * keeps it a dictionary, not a choice list: a different person's name is transcribed as written.
 * Empty roster = no text. Pure.
 */
export function buildBaHint(names: string[]): string {
  const seen = new Set<string>();
  const list = names
    .map((n) => n.replace(/\s+/g, ' ').trim())
    .filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()))
    .slice(0, BA_HINT_MAX);
  if (!list.length) return '';
  return [
    'REFERENCE, known Beauty Consultants (BAs) from earlier forms, as a dictionary for reading the handwritten',
    '"Beauty Consultant" name, NOT a list to choose from: when the handwriting is clearly one of these people, return',
    'that exact spelling; when it is someone else, or you cannot tell, transcribe what is written.',
    `  ${list.join(' · ')}`,
  ].join('\n');
}

export function buildPageClassifyPrompt(): string {
  return [
    'This is ONE scanned page from a NICHIDO COSMETICS "Semi-Monthly Inventory" packet.',
    'Scans arrive shuffled, rotated, and mixed across stores, periods, and form versions.',
    'Classify this single page only. Do NOT transcribe item counts.',
    '',
    'Return JSON only (match the schema):',
    '- page: the printed "PAGE # N" number (1–6), or 0 if none is visible.',
    '- kind: what is PRINTED on the page —',
    '    "inventory" — the ITEM# / PRODUCT count grid (pages 1–5).',
    '    "sales" — the page-6 Sales Report (a 31-day logbook, no item-count columns).',
    '    "blank" — effectively empty: no printed form grid and no handwriting. These forms',
    '      are scanned duplex (auto-flip), so a blank back side follows many pages — blanks',
    '      are common and EXPECTED. Faint scanner noise, a smudge, a crease, specks, or',
    '      light bleed-through from the other side still counts as blank. On a near-empty',
    '      page, choose "blank", not "unknown".',
    '    "unknown" — has real content that is none of the above, or you truly cannot tell.',
    '      Do not use "unknown" for an empty page (that is "blank").',
    '- orientation: 0 if upright, 180 if upside-down. Judge from the printed headings and',
    '  the handwritten header line reading the right way up.',
    '- version: which column layout the PRINTED template uses. Read the COLUMN HEADERS,',
    '  never the handwriting:',
    '    "legacy" — seven numbered columns including two "Deducted" columns (Beginning',
    '      Inventory, Delivery, Beginning+Delivery, Total PCS Deducted, Total Amount',
    '      Deducted, Ending Inventory, Total Amount of Ending Inventory).',
    '    "v1" — three Tagalog "Bilang sa" location counts THEN Delivery: Stockroom,',
    '      Drawer, Selling Area, Delivery, Ending Inventory, Total (Delivery is the 4th',
    '      data column, after the three counts).',
    '    "v2" — Delivery FIRST, then the three counts: Delivery, Stockroom, Drawer,',
    '      Selling Area, Ending Inventory, Total (Delivery precedes the three counts).',
    '    DECIDE v1 vs v2 BY ONE THING ONLY: the printed position of the "Delivery" column.',
    '      Read the column headers left to right. If "Delivery" is the FIRST data column it is',
    '      v2; if "Delivery" comes AFTER Stockroom, Drawer and Selling Area (the 4th data',
    '      column) it is v1. Do not infer the version from anything else. If the Delivery',
    '      position is unclear or you cannot read the headers, lower the confidence.',
    '    "unknown" — none of the above, or you cannot tell.',
    '- store_code, store_name, period_start, period_end, consultant: from the handwritten',
    '  header line at the TOP of the page. EVERY page has this header, not just page 1.',
    '  Give period_start and period_end as YYYY-MM-DD using your best reading of the',
    '  written dates (do not "fix" an impossible day — report it as written). Use null for',
    '  any field that is absent or illegible.',
    '- confidence: 0–1 for the overall classification.',
  ].join('\n');
}

/** Schema for the classifier call. `page` and `orientation` are plain integers
 *  (no enum/bounds — structured outputs reject numeric bounds; the caller clamps
 *  page→0–6 and orientation→{0,180}). `kind` and `version` are string enums. */
export const PAGE_CLASSIFY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    page: {type: 'integer'},
    kind: {type: 'string', enum: ['inventory', 'sales', 'blank', 'unknown']},
    orientation: {type: 'integer'},
    version: {type: 'string', enum: ['legacy', 'v1', 'v2', 'unknown']},
    store_code: {type: ['string', 'null']},
    store_name: {type: ['string', 'null']},
    period_start: {type: ['string', 'null']},
    period_end: {type: ['string', 'null']},
    consultant: {type: ['string', 'null']},
    confidence: {type: 'number'},
  },
  required: ['page', 'kind', 'orientation', 'version', 'confidence'],
} as const;

/**
 * Turn a raw extraction/API error into a short, human-readable message for the
 * reviewer. The raw error is still logged server-side; this only shapes what the
 * UI shows (never a JSON blob or SDK stack). Pure + unit-tested.
 */
export function humanizeExtractError(raw: unknown): string {
  const s = (raw instanceof Error ? raw.message : String(raw ?? '')).toLowerCase();
  if (s.includes('manifest for page')) {
    return 'We couldn’t match this to a known Nichido inventory page (pages 1 to 5). Please upload a clear scan of an inventory page, or review this file manually.';
  }
  if (s.includes('page_mismatch')) {
    return "The form's page number didn't match what we expected. Please upload a clear scan of an inventory page (pages 1 to 5).";
  }
  if (s.includes('anthropic_api_key') || s.includes('not configured')) {
    return 'Automatic reading isn’t set up for this environment yet. The file was saved for manual review.';
  }
  if (s.includes('credit balance') || s.includes('billing')) {
    return 'Automatic reading is paused (the AI account is out of credits). The file was saved. Ask an admin to top up, then try again.';
  }
  if (s.includes('overloaded') || s.includes('529')) {
    return 'The reader is busy right now. Please try uploading again in a moment.';
  }
  if (s.includes('rate') || s.includes('429')) {
    return 'Too many requests right now. Please try again shortly.';
  }
  if (s.includes('timeout') || s.includes('timed out') || s.includes('aborted')) {
    return 'Reading this scan took too long and was stopped. Please try again, or review it manually.';
  }
  if (
    s.includes('valid json') ||
    s.includes('no text content') ||
    s.includes('expected page shape') ||
    s.includes('declined') ||
    s.includes('unreadable')
  ) {
    return 'We couldn’t read this scan reliably. Try a clearer, flat, full-page scan, or review it manually.';
  }
  // 400s, invalid_request_error, and anything else: a safe generic (raw is logged).
  return 'We couldn’t process this scan. It’s been saved. Please try again, or review it manually.';
}

/** A 200 with an empty or non-JSON text block — a transient model hiccup, not a real
 *  failure (the same page reads fine on a re-try). The reader retries only these; key,
 *  content, timeout and shape errors fail fast so they don't burn the time budget. */
export function isTransientJsonMiss(e: unknown): boolean {
  const s = e instanceof Error ? e.message : String(e);
  return s.includes('returned no text content') || s.includes('did not return valid JSON');
}

/** The JSON schema the model must return (header + one object per item). */
export const EXTRACTION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    // Only page 1 carries the store/period/consultant header; pages 2–5 have none, so
    // store_code may be empty/absent there (the reviewer fills it before commit).
    store_code: {type: ['string', 'null']},
    store_name: {type: ['string', 'null']},
    period_start: {type: ['string', 'null']},
    period_end: {type: ['string', 'null']},
    // The TOTAL box at the bottom of the page (Dec 16): Coop's own reading of the page total.
    page_total: {type: ['number', 'null']},
    consultant: {type: ['string', 'null']},
    rows: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          item_code: {type: 'string'},
          // The product name printed on the row, transcribed verbatim for cross-checking
          // the code — never used to change the code or counts.
          printed_name: {type: ['string', 'null']},
          stockroom: {type: ['integer', 'null']},
          drawer: {type: ['integer', 'null']},
          selling_area: {type: ['integer', 'null']},
          delivery: {type: ['integer', 'null']},
          ending_on_hand: {type: ['integer', 'null']},
          confidence: {type: 'number'},
          alt: {type: ['string', 'null']},
          marks: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                field: {type: 'string', enum: ['stockroom', 'drawer', 'selling_area', 'delivery', 'ending_on_hand']},
                mark: {type: 'string', enum: ['overwritten', 'unclear', 'straddle']},
                written: {type: ['string', 'null']},
              },
              required: ['field', 'mark'],
            },
          },
          // Where this printed item row sits on THIS scan, as fractions (0 = page top,
          // 1 = page bottom). Used only to point the reviewer at the row in the enlarged
          // scan; null/absent falls back to the template band. Never affects the counts.
          box: {
            type: ['object', 'null'],
            additionalProperties: false,
            properties: {
              y_top: {type: 'number'},
              y_bottom: {type: 'number'},
            },
            required: ['y_top', 'y_bottom'],
          },
          // True when this row is printed on the page but its code/name is not in the
          // reference list — kept (never dropped) and surfaced for review, not silently lost.
          off_manifest: {type: ['boolean', 'null']},
        },
        required: ['item_code', 'ending_on_hand', 'confidence'],
      },
    },
  },
  required: ['rows'],
} as const;
