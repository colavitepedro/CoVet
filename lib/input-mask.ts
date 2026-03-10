export type InputMask = "cpf" | "cpfCnpj" | "phone" | "zipCode" | "state";

function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

function lettersOnly(value: string) {
  return value.replace(/[^a-z]/gi, "");
}

function applyCpfMask(value: string) {
  const digits = digitsOnly(value).slice(0, 11);

  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

function applyCnpjMask(value: string) {
  const digits = digitsOnly(value).slice(0, 14);

  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  if (digits.length <= 8) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5)}`;
  if (digits.length <= 12) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

function applyCpfCnpjMask(value: string) {
  const digits = digitsOnly(value);
  return digits.length <= 11 ? applyCpfMask(digits) : applyCnpjMask(digits);
}

function applyPhoneMask(value: string) {
  const digits = digitsOnly(value).slice(0, 11);

  if (digits.length === 0) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function applyZipCodeMask(value: string) {
  const digits = digitsOnly(value).slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

function applyStateMask(value: string) {
  return lettersOnly(value).slice(0, 2).toUpperCase();
}

export function applyInputMask(mask: InputMask, value: string) {
  if (mask === "cpf") return applyCpfMask(value);
  if (mask === "cpfCnpj") return applyCpfCnpjMask(value);
  if (mask === "phone") return applyPhoneMask(value);
  if (mask === "zipCode") return applyZipCodeMask(value);
  return applyStateMask(value);
}

export function maskMaxLength(mask: InputMask) {
  if (mask === "cpf") return 14;
  if (mask === "cpfCnpj") return 18;
  if (mask === "phone") return 15;
  if (mask === "zipCode") return 9;
  return 2;
}

export function maskPlaceholder(mask: InputMask) {
  if (mask === "cpf") return "000.000.000-00";
  if (mask === "cpfCnpj") return "000.000.000-00 / 00.000.000/0000-00";
  if (mask === "phone") return "(00) 00000-0000";
  if (mask === "zipCode") return "00000-000";
  return "AA";
}

export function maskInputMode(mask: InputMask): "text" | "tel" | "numeric" {
  if (mask === "state") return "text";
  if (mask === "phone") return "tel";
  return "numeric";
}

export function maskAutoComplete(mask: InputMask) {
  if (mask === "phone") return "tel";
  if (mask === "zipCode") return "postal-code";
  if (mask === "state") return "address-level1";
  return "off";
}
