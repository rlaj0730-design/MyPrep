export type ReceiptItem = {
  name: string;
  quantity: number;
  unit: string;
  category: string;
  location: string;
  selected: boolean;
};
export const pantryCategories = [
  "채소·과일",
  "육류·생선",
  "유제품·달걀",
  "기타",
];
export function guessCategory(name: string) {
  if (/우유|치즈|요거트|버터|계란|달걀/.test(name)) return "유제품·달걀";
  if (
    /고기|닭|소고기|돼지|삼겹|목살|한우|생선|연어|고등어|참치|새우|오징어|두부/.test(
      name,
    )
  )
    return "육류·생선";
  if (
    /양파|당근|감자|고구마|파프리카|브로콜리|대파|쪽파|양배추|배추|상추|깻잎|마늘|버섯|호박|오이|토마토|사과|바나나|귤|딸기|시금치|콩나물|무$/.test(
      name,
    )
  )
    return "채소·과일";
  return "기타";
}
export function receiptItem(name: string, quantity = 1): ReceiptItem {
  return {
    name,
    quantity,
    unit: "개",
    category: guessCategory(name),
    location: "냉장",
    selected: true,
  };
}
// Receipt layouts vary. Keep every candidate editable, and never import raw OCR automatically.
export function parseReceipt(text: string): ReceiptItem[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        /[가-힣a-zA-Z]/.test(line) &&
        !/(합계|총액|부가세|과세|면세|카드|승인|거스름|현금|결제|사업자|대표|전화|주소|고객|포인트|영수증|매장|판매원|단가|상품명|수량|금액|할인|적립|교환|환불|감사|주식회사|마트|사업장|거래번호|발행|일시|https?:|www\.|total|subtotal|receipt|payment|cash|change|tax|address|tel|grocery)/i.test(
          line,
        ),
    )
    .flatMap((line) => {
      const cleaned = line
        .replace(/^\s*\d{1,14}[.)\s]+/, "")
        .replace(/[*#]/g, "")
        .trim();
      const columns = cleaned.split(/\s+/),
        firstNumber = columns.findIndex(
          (x, i) => i > 0 && /^\d[\d,.]*$/.test(x),
        );
      const name = (
        firstNumber > 0 ? columns.slice(0, firstNumber).join(" ") : cleaned
      )
        .replace(/\s+\d[\d,]*원?$/, "")
        .trim();
      if (name.length < 2 || !/[가-힣a-zA-Z]/.test(name)) return [];
      const numbers =
        firstNumber > 0
          ? columns
              .slice(firstNumber)
              .filter((x) => /^\d[\d,.]*$/.test(x))
              .map((x) => Number(x.replace(/,/g, "")))
          : [];
      const quantity =
        numbers.length >= 3 &&
        Number.isInteger(numbers[1]) &&
        numbers[1] >= 1 &&
        numbers[1] <= 99
          ? numbers[1]
          : numbers.length === 1 &&
              Number.isInteger(numbers[0]) &&
              numbers[0] >= 1 &&
              numbers[0] <= 99
            ? numbers[0]
            : 1;
      return [receiptItem(name.slice(0, 100), quantity)];
    })
    .slice(0, 50);
}
