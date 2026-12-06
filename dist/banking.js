export const BANKING_TYPES = {
  AGENCIA: 'Agência bancária',
  CONTA: 'Conta bancária',
  CHAVE_PIX: 'Chave Pix',
  CVV: 'Código de segurança do cartão',
};

const separator = String.raw`(?:[ \t]*[:=][ \t]*|[ \t]+-[ \t]+|[ \t]+)`;
const checkDigit = String.raw`(?:[ \t]*-[ \t]*[\dX])?`;
const pixKind = String.raw`(?:CPF|CNPJ|e-?mail|telefone|celular|EVP|aleat[oó]ria)`;
const pixFormats = [
  String.raw`[a-z\d.!#$%&'*+/=?^_\x60{|}~-]{1,64}@[a-z\d](?:[a-z\d.-]{0,251}[a-z\d])?\.[a-z]{2,63}`,
  String.raw`[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}`,
  String.raw`[a-z\d]{2}\.?[a-z\d]{3}\.?[a-z\d]{3}/?[a-z\d]{4}-?\d{2}`,
  String.raw`(?:\+?55[ .-]?)?(?:\([1-9]\d\)[ .-]?|[1-9]\d[ .-]?)9[ .-]?\d{4}[ .-]?\d{4}`,
  String.raw`\d{3}\.?\d{3}\.?\d{3}-?\d{2}`,
];

const fields = [
  {
    type: 'AGENCIA',
    header: /^(?:ag|(?:(?:num(?:ero)?|cod(?:igo)?)(?:_da)?_)?agencia(?:_bancaria)?)$/,
    prefix: String.raw`(?:ag[eê]ncia(?:[ \t]+banc[aá]ria)?${separator}|ag\.${separator}?)`,
    value: String.raw`\d{1,5}${checkDigit}`,
  },
  {
    type: 'CONTA',
    header: /^(?:cc|c_c|(?:(?:num(?:ero)?)(?:_da)?_)?conta(?:_(?:corrente|poupanca|bancaria))?)$/,
    // Plain "conta" needs an explicit separator to distinguish it from prose.
    prefix: String.raw`(?:(?:conta[ \t]+(?:corrente|poupan[cç]a|banc[aá]ria)|c/c|n[úu]mero[ \t]+da[ \t]+conta|conta(?=[ \t]*(?:[:=]|[ \t]-)))${separator}|cc\.${separator}?)`,
    value: String.raw`(?:\d{1,3}(?:\.\d{3}){1,4}|\d{1,15})${checkDigit}`,
  },
  {
    type: 'CHAVE_PIX',
    header: /^(?:chave_pix(?:_(?:cpf|cnpj|e_mail|email|telefone|celular|evp|aleatoria))?|pix_evp)$/,
    prefix: String.raw`chave[ \t]+pix(?:[ \t]*\(${pixKind}\)|[ \t]+${pixKind})?${separator}(?:${pixKind}[ \t]*[:=][ \t]*)?`,
    value: pixFormats.join('|'),
  },
  {
    type: 'CVV',
    header: /^(?:cv[vc]2?|codigo_(?:de_)?seguranca_(?:do_)?cartao)$/,
    prefix: String.raw`(?:cv[vc]2?|c[oó]digo[ \t]+de[ \t]+seguran[cç]a[ \t]+do[ \t]+cart[aã]o)${separator}`,
    value: String.raw`\d{3,4}`,
  },
].map(({ type, header, prefix, value }) => ({
  type,
  header,
  cell: new RegExp(String.raw`^\s*(${value})\s*$`, 'diu'),
  // Require a whole value in text, including any check digit, without crossing a line.
  text: new RegExp(String.raw`(?<![\p{L}\p{N}_])${prefix}["']?(${value})(?![\p{L}\p{N}_@+-]|[.,/]\d|[ \t]+\d|[ \t]*-[ \t]*[\dx])`, 'dgiu'),
}));

export function detectBankingFields(text, hint) {
  const header = hint.normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase()
    .replace(/[^a-z\d]+/g, '_').replace(/^_|_$/g, '');
  const findings = [];
  for (const field of fields) {
    const cellMatch = field.header.test(header) && field.cell.exec(text);
    const matches = cellMatch ? [cellMatch] : text.matchAll(field.text);
    for (const match of matches) {
      const [start, end] = match.indices[1];
      findings.push({ start, end, type: field.type });
    }
  }
  return findings;
}
