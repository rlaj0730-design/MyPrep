// 양수 Decimal을 정수 비율로 계산한다. 비용은 재료별 8자리 HALF_UP, 합산 후 2자리.
const SOURCE = 'SYNTHETIC_MYPREP_PIPELINE_V1';
const VERSION = 'MYPREP_PIPELINE_V1';
const BLOCKED = new Set(['multiple_amounts','range_or_dimensions','unbalanced_parentheses',
  'processed_state_requires_yield','soaked_state_requires_yield','invalid_quantity']);
function decimal(value) {
  if (value == null || !/^\d+(?:\.\d+)?$/.test(String(value))) return null;
  const [whole, fraction = ''] = String(value).split('.');
  return { n: BigInt(whole + fraction), d: 10n ** BigInt(fraction.length) };
}
function multiply(a, b) { return { n: a.n * b.n, d: a.d * b.d }; }
function divide(a, b) { return b.n > 0n ? { n: a.n * b.d, d: a.d * b.n } : null; }
function rounded(value, digits) {
  const scaled = value.n * 10n ** BigInt(digits);
  return scaled / value.d + ((scaled % value.d) * 2n >= value.d ? 1n : 0n);
}
function display(value, digits = 8) {
  const raw = rounded(value, digits).toString().padStart(digits + 1, '0');
  if (!digits) return raw;
  return (raw.slice(0, -digits) + '.' + raw.slice(-digits)).replace(/\.?0+$/, '') || '0';
}
function moneyFrom8(n) {
  const cents = rounded({ n, d: 100000000n }, 2);
  return (cents / 100n).toString() + '.' + (cents % 100n).toString().padStart(2, '0');
}
function unit(value) {
  const rules = { g: ['g',1,1], kg: ['g',1000,1], mg: ['g',1,1000],
    mL: ['mL',1,1], ml: ['mL',1,1], L: ['mL',1000,1], l: ['mL',1000,1], cc: ['mL',1,1] };
  if (typeof value !== 'string') return null;
  const rule = Object.hasOwn(rules, value) ? rules[value] : null;
  return rule ? { name: rule[0], factor: { n: BigInt(rule[1]), d: BigInt(rule[2]) } } : null;
}
function flags(value) {
  try {
    const result = typeof value === 'string' ? JSON.parse(value) : value;
    return Array.isArray(result) && result.every(x => typeof x === 'string') ? result : null;
  } catch { return null; }
}
function summarize(rows, baseKnown) {
  const priced = rows.filter(row => row._cost8 !== null);
  const remaining = rows.filter(row => !row.owned);
  const remainingPriced = remaining.filter(row => row._cost8 !== null);
  const sum = values => values.reduce((total, row) => total + row._cost8, 0n);
  return {
    total_lines: rows.length, owned_lines: rows.length - remaining.length,
    costed_lines: priced.length, remaining_lines: remaining.length,
    remaining_costed_lines: remainingPriced.length,
    unpriced_remaining_lines: remaining.length - remainingPriced.length,
    known_total_krw: priced.length ? moneyFrom8(sum(priced)) : null,
    known_owned_krw: priced.length ? moneyFrom8(sum(priced.filter(row => row.owned))) : null,
    remaining_cost_krw: !baseKnown || !rows.length ? null : !remaining.length ? '0.00'
      : remainingPriced.length ? moneyFrom8(sum(remainingPriced)) : null,
    is_partial: remaining.some(row => row._cost8 === null),
  };
}
function buildPreparation({ header, lines, prices, purchases, priceDate, meals, baseMeals, owned, allowAssumedBase = false }) {
  const parsedBasis = Number(header.servings_from_text);
  const base = baseMeals || (Number.isInteger(parsedBasis) && parsedBasis >= 1 && parsedBasis <= 99 ? parsedBasis : allowAssumedBase ? 1 : null);
  const ratio = base ? { n: BigInt(meals), d: BigInt(base) } : null;
  const ownedSet = new Set(owned.map(String));
  const pricesById = new Map(), purchasesById = new Map();
  for (const row of prices) {
    const key = String(row.ingredient_id);
    if (!pricesById.has(key)) pricesById.set(key, []);
    pricesById.get(key).push(row);
  }
  for (const row of purchases) {
    if (Number(row.is_default) !== 1 || row.source_note !== SOURCE) continue;
    const key = String(row.ingredient_id);
    if (!purchasesById.has(key)) purchasesById.set(key, []);
    purchasesById.get(key).push(row);
  }
  const rows = lines.map(line => {
    const id = line.ingredient_id == null ? null : String(line.ingredient_id);
    const lineFlags = flags(line.flags);
    const safe = lineFlags !== null && !lineFlags.some(f => BLOCKED.has(f));
    const baseQuantity = decimal(line.base_quantity), originalQuantity = decimal(line.quantity);
    const baseUnit = unit(line.base_unit);
    let needed = null, neededUnit = null, amountBase = null;
    if (ratio && safe) {
      if (baseQuantity && baseUnit) {
        amountBase = multiply(multiply(baseQuantity, baseUnit.factor), ratio);
        needed = amountBase; neededUnit = baseUnit.name;
      } else if (originalQuantity && typeof line.unit === 'string' && line.unit.trim()) {
        needed = multiply(originalQuantity, ratio); neededUnit = line.unit;
      }
    }
    let cost8 = null, costReason = null;
    const candidates = pricesById.get(id) || [];
    const price = candidates.length === 1 ? candidates[0] : null;
    const priceQuantity = price && decimal(price.unit_quantity), priceValue = price && decimal(price.price_krw);
    const priceUnit = price && unit(price.unit_name);
    if (!ratio) costReason = '기준 분량 확인 필요';
    else if (!safe) costReason = '원문 수량 확인 필요';
    else if (!id) costReason = '식재료 연결 확인 필요';
    else if (!amountBase) costReason = '수량 또는 단위 확인 필요';
    else if (candidates.length > 1) costReason = '가격 기준이 여러 개여서 확인 필요';
    else if (!price || !priceQuantity || priceQuantity.n <= 0n || !priceValue || priceValue.n <= 0n) costReason = '사용 가능한 가격 없음';
    else if (!priceUnit || priceUnit.name !== baseUnit.name) costReason = '재료와 가격 단위가 다름';
    else cost8 = rounded(divide(multiply(amountBase, priceValue), multiply(priceQuantity, priceUnit.factor)), 8);
    const packCandidates = purchasesById.get(id) || [];
    const pack = packCandidates.length === 1 ? packCandidates[0] : null;
    const packQuantity = pack && decimal(pack.unit_quantity), packUnit = pack && unit(pack.quantity_unit);
    const packBase = packQuantity && packQuantity.n > 0n && packUnit && amountBase &&
      packUnit.name === baseUnit?.name ? multiply(packQuantity, packUnit.factor) : null;
    return {
      line_no: line.line_no, ingredient_id: id,
      ingredient_name: line.ingredient_name || line.raw_name || '재료명 확인 필요',
      raw_text: line.raw_text, owned: ownedSet.has(String(line.line_no)),
      needed_quantity: needed ? display(needed) : null, needed_unit: neededUnit,
      quantity_status: needed ? 'scaled' : 'unavailable',
      usage_cost_krw: cost8 === null ? null : moneyFrom8(cost8), cost_reason: costReason,
      purchase_unit: pack ? { label: pack.unit_name, quantity: pack.unit_quantity,
        quantity_unit: pack.quantity_unit, assumption: true } : null,
      purchase_count: null, purchase_note: pack ? '수량·단위 확인 필요' : '구매 규격 확인 필요',
      _cost8: cost8, _amount: amountBase, _pack: packBase,
      _group: id && pack ? id + ':' + pack.purchase_unit_id : null,
    };
  });
  const groups = new Map();
  for (const row of rows) {
    if (row.owned || !row._group) continue;
    if (!groups.has(row._group)) groups.set(row._group, []);
    groups.get(row._group).push(row);
  }
  for (const group of groups.values()) {
    if (group.some(row => !row._amount || !row._pack)) continue;
    let sum = { n: 0n, d: 1n };
    for (const row of group) sum = { n: sum.n * row._amount.d + row._amount.n * sum.d, d: sum.d * row._amount.d };
    const packs = divide(sum, group[0]._pack);
    group[0].purchase_count = ((packs.n + packs.d - 1n) / packs.d).toString();
    group[0].purchase_note = null;
    for (const row of group.slice(1)) row.purchase_note = '같은 재료의 첫 항목에 합산';
  }
  const totals = summarize(rows, !!base);
  return {
    recipe_id: String(header.recipe_id), meals, baseline_meals: base,
    baseline_source: baseMeals ? 'user_input' : header.servings_status === 'sample_fixture' ? 'sample_fixture' : Number.isInteger(parsedBasis) && parsedBasis >= 1 && parsedBasis <= 99
      ? 'source_text' : base ? 'assumed_one_meal' : 'unknown',
    price_date: priceDate, data_kind: 'SYNTHETIC', source_name: SOURCE,
    price_notice: '합성 가격과 가정 구매 규격을 사용한 참고 계산이며 실제 판매 가격이 아닙니다.',
    ...totals,
    rows: rows.map(({ _cost8, _amount, _pack, _group, ...row }) => row),
  };
}
module.exports = { SOURCE, VERSION, buildPreparation, decimal, display, moneyFrom8 };

