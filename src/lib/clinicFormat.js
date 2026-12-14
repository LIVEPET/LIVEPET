import { formatPhone, onlyDigits } from "@/lib/phone";

// Formatos de exibição da área da clínica, iguais aos que o tutor vê.

const ISO_DATE = /(\d{4})-(\d{2})-(\d{2})(T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?/g;
const pad = (n) => String(n).padStart(2, "0");

// "2026-12-13" => "13/12/2026". Também troca datas dentro de um texto
// ("2026-12-13 · 09:00" => "13/12/2026 · 09:00"). O que não for data volta igual.
export const dateBR = (value) => {
  if (value === null || value === undefined || value === "") return "";
  return String(value).replace(ISO_DATE, (match, year, month, day, time) => {
    if (time) {
      // Data com hora: mostra o dia no fuso de quem está usando.
      const parsed = new Date(match);
      if (!Number.isNaN(parsed.getTime())) {
        return `${pad(parsed.getDate())}/${pad(parsed.getMonth() + 1)}/${parsed.getFullYear()}`;
      }
    }
    return `${day}/${month}/${year}`;
  });
};

// "11900000000" => "(11) 90000-0000". Telefone vazio, "—" ou fora do padrão
// brasileiro volta como veio, para não esconder nem estragar o dado.
export const phoneBR = (value) => {
  if (value === null || value === undefined) return "";
  const digits = onlyDigits(value);
  if (digits.length === 10 || digits.length === 11) return formatPhone(digits);
  return String(value);
};
