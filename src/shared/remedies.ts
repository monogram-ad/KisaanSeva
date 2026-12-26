import type { RemedyEntry } from './types.ts';

export const KISAN_CALL_CENTRE = '1800-180-1551';
export const UNVERIFIED_NOTICE = 'Not yet verified by an expert — confirm with your nearest Krishi Vigyan Kendra (KVK) before taking major action.';

/**
 * Seeded remedy table for tomato, potato, wheat, rice, and cotton.
 * Strictly non-chemical steps first. No invented pesticide names or doses.
 */
export const SEEDED_REMEDIES: RemedyEntry[] = [
  // TOMATO
  {
    crop: 'tomato',
    diseaseKey: 'early_blight',
    displayName: 'Early Blight (Alternaria leaf spot)',
    aliases: ['early blight', 'alternaria', 'brown concentric spots', 'target spot', 'jhulsa'],
    nonChemicalSteps: [
      'Pick off and safely destroy (bury away from the field or compost far from beds) the lower yellowing and spotted leaves.',
      'Water only at the base/root zone in the morning so leaves stay dry.',
      'Improve airflow by staking plants and keeping recommended spacing between rows.',
      'Mulch the soil under plants with clean dry straw to prevent soil spores splashing onto leaves.',
    ],
    culturalPrevention: [
      'Avoid growing tomato or potato in the exact same plot next season (rotate with legumes or cereals).',
      'Clean tools and remove old crop residue after harvest.',
    ],
    whenToEscalate: `If dark spots spread rapidly onto stems or fruits, visit your nearest Krishi Vigyan Kendra (KVK) or call Kisan Call Centre ${KISAN_CALL_CENTRE} for a verified local treatment plan.`,
    verifiedByExpert: false,
    verificationNote: UNVERIFIED_NOTICE,
  },
  {
    crop: 'tomato',
    diseaseKey: 'late_blight',
    displayName: 'Late Blight',
    aliases: ['late blight', 'water soaked', 'white mold underside', 'pachheti jhulsa'],
    nonChemicalSteps: [
      'Immediately isolate and remove heavily affected leaves or plants and seal them in a bag away from healthy rows.',
      'Stop overhead watering and improve field drainage to reduce humidity around plants.',
      'Avoid handling wet plants, as moisture spreads the disease easily between rows.',
    ],
    culturalPrevention: [
      'Use clean, certified disease-free seedlings and ensure good morning sunlight and wind flow.',
      'Keep tomato beds away from potato fields where blight can overwinter.',
    ],
    whenToEscalate: `Late blight spreads quickly in cool, wet weather. Please contact your nearest KVK or call ${KISAN_CALL_CENTRE} right away for verified guidance.`,
    verifiedByExpert: false,
    verificationNote: UNVERIFIED_NOTICE,
  },
  {
    crop: 'tomato',
    diseaseKey: 'leaf_curl',
    displayName: 'Leaf Curl Virus',
    aliases: ['leaf curl', 'yellow leaf curl', 'tylcv', 'curling leaves', 'maroda', 'kokda'],
    nonChemicalSteps: [
      'Gently remove severely stunted, curled plants early so they do not spread the virus to healthy plants.',
      'Keep field borders free from weeds that shelter whiteflies.',
      'Use yellow sticky traps around the border to monitor and reduce whitefly numbers without chemicals.',
      'If planting new beds, protect young seedlings with fine insect-proof net.',
    ],
    culturalPrevention: [
      'Prefer locally recommended leaf-curl tolerant tomato varieties for your district next season.',
      'Inspect the underside of leaves twice a week during warm dry spells.',
    ],
    whenToEscalate: `Viral curl cannot be cured once inside the plant. Ask your nearest KVK or call ${KISAN_CALL_CENTRE} about tolerant varieties and safe vector management.`,
    verifiedByExpert: false,
    verificationNote: UNVERIFIED_NOTICE,
  },
  // POTATO
  {
    crop: 'potato',
    diseaseKey: 'late_blight',
    displayName: 'Potato Late Blight',
    aliases: ['late blight', 'dark water soaked', 'potato blight', 'pachheti jhulsa', 'phytophthora'],
    nonChemicalSteps: [
      'Remove and dispose of affected foliage away from the field and irrigation channels.',
      'Ensure furrows drain well and stop irrigating in cool, misty evenings.',
      'Hill up soil well around tubers so spores do not wash down onto developing potatoes.',
    ],
    culturalPrevention: [
      'Plant only certified, healthy seed tubers with proper spacing for airflow.',
      'Watch weather closely during cool cloudy days with high humidity.',
    ],
    whenToEscalate: `Because potato late blight moves fast in cool fog or rain, check immediately with your local KVK or Kisan Call Centre ${KISAN_CALL_CENTRE}.`,
    verifiedByExpert: false,
    verificationNote: UNVERIFIED_NOTICE,
  },
  {
    crop: 'potato',
    diseaseKey: 'early_blight',
    displayName: 'Potato Early Blight',
    aliases: ['early blight', 'alternaria', 'brown spot', 'ring spot', 'ageti jhulsa'],
    nonChemicalSteps: [
      'Remove badly spotted lower leaves and clear dropped plant debris from furrows.',
      'Irrigate steadily without stressing plants with sudden drought or waterlogging.',
      'Avoid wetting the upper foliage during late afternoon.',
    ],
    culturalPrevention: [
      'Rotate potato with non-solanaceous crops such as maize, wheat, or mustard.',
      'Maintain balanced soil nutrition with well-decomposed farmyard manure.',
    ],
    whenToEscalate: `If lesions cover more than a few lower leaves, consult your KVK or call ${KISAN_CALL_CENTRE} for locally verified advice.`,
    verifiedByExpert: false,
    verificationNote: UNVERIFIED_NOTICE,
  },
  // WHEAT
  {
    crop: 'wheat',
    diseaseKey: 'yellow_rust',
    displayName: 'Wheat Yellow / Stripe Rust',
    aliases: ['yellow rust', 'stripe rust', 'pila ratua', 'rust', 'orange stripes', 'brown rust', 'leaf rust'],
    nonChemicalSteps: [
      'Mark the affected patch and avoid walking through infected rows into healthy parts of the field.',
      'Remove volunteer wheat plants and grassy weeds along bunds after the season.',
      'Check neighbouring plants downwind carefully for yellow powdery stripes on leaves.',
    ],
    culturalPrevention: [
      'Next season, choose rust-resistant wheat varieties recommended by your state agricultural university or KVK.',
      'Avoid excessive nitrogen application, which makes leaves soft and more vulnerable.',
    ],
    whenToEscalate: `Yellow rust can spread widely by wind. Report to your local KVK or Agriculture Officer and call ${KISAN_CALL_CENTRE} promptly.`,
    verifiedByExpert: false,
    verificationNote: UNVERIFIED_NOTICE,
  },
  {
    crop: 'wheat',
    diseaseKey: 'powdery_mildew',
    displayName: 'Wheat Powdery Mildew',
    aliases: ['powdery mildew', 'white powder', 'safed churna', 'mildew'],
    nonChemicalSteps: [
      'Reduce excess shading and improve airflow where crop density is too thick.',
      'Avoid over-irrigation during cool cloudy weather.',
      'Collect and remove heavily affected lower leaves if the patch is small.',
    ],
    culturalPrevention: [
      'Keep recommended seed rate and row spacing when sowing.',
      'Select tolerant varieties from your KVK next Rabi season.',
    ],
    whenToEscalate: `If white powdery patches reach the flag leaf or earheads, consult your KVK or call ${KISAN_CALL_CENTRE}.`,
    verifiedByExpert: false,
    verificationNote: UNVERIFIED_NOTICE,
  },
  // RICE
  {
    crop: 'rice',
    diseaseKey: 'blast',
    displayName: 'Rice Blast',
    aliases: ['blast', 'rice blast', 'diamond spot', 'spindle lesion', 'jhoka', 'leaf blast'],
    nonChemicalSteps: [
      'Avoid draining fields completely during dry stress if leaf blast is active; maintain thin steady standing water.',
      'Stop adding extra urea/nitrogen fertilizer while spots are expanding.',
      'Clear grassy weeds along bunds that harbor the fungus.',
    ],
    culturalPrevention: [
      'Use clean, certified seed and recommended spacing so air moves between tillers.',
      'Rotate or select locally recommended blast-tolerant paddy varieties.',
    ],
    whenToEscalate: `If spots spread toward the neck/panicle node, contact your KVK or Kisan Call Centre ${KISAN_CALL_CENTRE} urgently.`,
    verifiedByExpert: false,
    verificationNote: UNVERIFIED_NOTICE,
  },
  {
    crop: 'rice',
    diseaseKey: 'bacterial_leaf_blight',
    displayName: 'Bacterial Leaf Blight',
    aliases: ['bacterial blight', 'blb', 'yellow wavy margin', 'leaf blight', 'dry tip'],
    nonChemicalSteps: [
      'Drain excess standing water briefly if the field is deeply flooded, and stop water flowing directly from affected plots to healthy plots.',
      'Temporarily pause top-dressing with nitrogen fertilizer.',
      'Avoid clipping seedling tips before transplanting.',
    ],
    culturalPrevention: [
      'Keep bunds clean of weeds and allow soil to dry well between seasons.',
      'Use resistant paddy varieties advised by your KVK.',
    ],
    whenToEscalate: `For confirmed severe blight, contact your nearest KVK or call ${KISAN_CALL_CENTRE} for region-approved steps.`,
    verifiedByExpert: false,
    verificationNote: UNVERIFIED_NOTICE,
  },
  {
    crop: 'rice',
    diseaseKey: 'brown_spot',
    displayName: 'Rice Brown Spot',
    aliases: ['brown spot', 'bhora dhabba', 'dark oval spots', 'sesame spot'],
    nonChemicalSteps: [
      'Check soil moisture and avoid prolonged drought stress in the paddy plot.',
      'Remove heavily spotted plant residues after harvest and incorporate organic compost to improve soil health.',
    ],
    culturalPrevention: [
      'Get a soil test done through your local KVK, as brown spot often appears in weak or nutrient-deficient soil.',
      'Use healthy certified seed next season.',
    ],
    whenToEscalate: `Consult your KVK or call ${KISAN_CALL_CENTRE} for a soil-test-based nutrition plan.`,
    verifiedByExpert: false,
    verificationNote: UNVERIFIED_NOTICE,
  },
  // COTTON
  {
    crop: 'cotton',
    diseaseKey: 'leaf_curl',
    displayName: 'Cotton Leaf Curl Virus',
    aliases: ['leaf curl', 'clcv', 'thickened veins', 'cupped leaves', 'maroda'],
    nonChemicalSteps: [
      'Uproot and destroy severely curled plants early in the season to stop spread.',
      'Remove weeds like kanghi buti and wild hibiscus near field edges that host whiteflies.',
      'Install yellow sticky traps to monitor whitefly buildup.',
    ],
    culturalPrevention: [
      'Sow locally approved tolerant cotton hybrids on the recommended sowing window.',
      'Encourage beneficial insects like ladybird beetles by avoiding unnecessary broad-spectrum sprays.',
    ],
    whenToEscalate: `Call Kisan Call Centre ${KISAN_CALL_CENTRE} or visit your local KVK for verified district guidance on cotton leaf curl.`,
    verifiedByExpert: false,
    verificationNote: UNVERIFIED_NOTICE,
  },
  {
    crop: 'cotton',
    diseaseKey: 'pink_bollworm_or_leaf_damage',
    displayName: 'Cotton Leaf / Boll Stress or Blight',
    aliases: ['bollworm', 'leaf spot', 'bacterial blight', 'angular leaf spot', 'reddening', 'laliya'],
    nonChemicalSteps: [
      'Inspect fallen squares/bolls and damaged leaves regularly and destroy heavily infested fallen bolls away from the field.',
      'Use pheromone traps strictly for monitoring pest arrival timing as advised by local KVK.',
      'Ensure proper drainage after heavy rain so roots do not suffocate.',
    ],
    culturalPrevention: [
      'Terminate the cotton crop on time after last picking to break pest cycles.',
      'Avoid stacking cotton stalks near fields for long periods.',
    ],
    whenToEscalate: `Do not apply unverified sprays. Visit your nearest KVK or call ${KISAN_CALL_CENTRE} for exact verified action thresholds.`,
    verifiedByExpert: false,
    verificationNote: UNVERIFIED_NOTICE,
  },
];

/**
 * Find the best seeded remedy for a given crop and disease label/key.
 * Returns null if no seeded entry exists (caller MUST refer to KVK / 1800-180-1551).
 */
export function findSeededRemedy(crop: string, diseaseKeyOrName: string): RemedyEntry | null {
  const normCrop = crop.trim().toLowerCase();
  const normDisease = diseaseKeyOrName.trim().toLowerCase();
  if (!normCrop || !normDisease) return null;

  const cropEntries = SEEDED_REMEDIES.filter((entry) => entry.crop === normCrop);
  if (cropEntries.length === 0) return null;

  const exact = cropEntries.find((e) => e.diseaseKey === normDisease);
  if (exact) return exact;

  const aliasMatch = cropEntries.find(
    (e) =>
      e.displayName.toLowerCase().includes(normDisease) ||
      normDisease.includes(e.diseaseKey.replaceAll('_', ' ')) ||
      e.aliases.some((alias) => normDisease.includes(alias) || alias.includes(normDisease))
  );

  return aliasMatch ?? null;
}
